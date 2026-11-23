import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { audioCacheKey } from '../../src/server/audio-cache';
import { AudioService } from '../../src/server/audio-service';
import { closeDatabase, withDatabase } from '../../src/server/database';
import { migrations } from '../../src/server/database-schema';
import { DeliveryService } from '../../src/server/delivery-service';
import { PreferencesStore } from '../../src/server/preferences';
import { contentHash, WorkspaceStore } from '../../src/server/workspace';
import { englishCoachFieldsFixture } from '../../src/shared/fixtures/workflow';
import { fakeAnki, wave } from '../helpers/fake-anki';
import { fakeSpeech } from '../helpers/mapped-fixtures';
import { sql, tamper } from '../helpers/database';
import { removeFolder } from '../helpers/temp';
import { startApi } from '../helpers/api-server';

const folders: string[] = [];
// Saved cards need four examples; the shared fixture has three.
const fields = {
  ...englishCoachFieldsFixture,
  examples: [...englishCoachFieldsFixture.examples, 'The timing felt awkward.'],
};
afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => removeFolder(folder)));
});
async function folder() {
  const directory = await mkdtemp(join(tmpdir(), 'anki-database-'));
  folders.push(directory);
  return directory;
}

/** Strips comments and spacing so the two copies of the schema compare by content. */
const normalize = (text: string) =>
  text
    .replace(/--[^\n]*/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([(),;])\s*/g, '$1')
    .trim();

it('keeps the migration identical to the schema in docs/DATABASE.md', async () => {
  const doc = await readFile('docs/DATABASE.md', 'utf8');
  const documented = [...doc.matchAll(/```sql\n([\s\S]*?)```/g)]
    .map((match) => match[1])
    .join('\n');
  expect(normalize(migrations.join('\n'))).toBe(normalize(documented));
});

it('creates every table once and refuses a database from a newer version', async () => {
  const directory = await folder();
  const tables = sql(
    directory,
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  ).map((row) => row.name);
  expect(tables).toHaveLength(17);
  expect(tables).toContain('cards');
  closeDatabase(directory);
  // Opening again does not migrate twice.
  expect(sql(directory, 'PRAGMA user_version')[0]!.user_version).toBe(
    migrations.length,
  );
  withDatabase(directory, (db) =>
    db.exec(`PRAGMA user_version = ${migrations.length + 1}`),
  );
  closeDatabase(directory);
  expect(() => withDatabase(directory, () => undefined)).toThrow(
    'newer version',
  );
  // Opens the file three times; slow on Windows under a full run.
}, 30_000);

/** A data folder as the app left it before the database. */
async function legacyFolder() {
  const directory = await folder();
  const id = randomUUID();
  const hash = contentHash(fields);
  const speech = fakeSpeech();
  const key = audioCacheKey(
    String(fields.target),
    speech.provider.configuration,
  );
  const bytes = wave();
  const checksum = createHash('sha256').update(bytes).digest('hex');
  await writeFile(
    join(directory, 'workspace.json'),
    JSON.stringify({
      version: 4,
      cards: [
        {
          id,
          profileVersion: 'av005-5',
          originalText: 'pasted',
          originalFields: fields,
          fields,
          included: true,
          revision: 1,
          contentHash: hash,
          approval: {
            revision: 1,
            contentHash: hash,
            approvedAt: '2026-11-20T00:00:00.000Z',
          },
          audioSelection: {
            revision: 1,
            contentHash: hash,
            placementIds: ['target'],
          },
          importedAt: '2026-11-20T00:00:00.000Z',
        },
      ],
    }),
  );
  await mkdir(join(directory, 'audio', 'artifacts'), { recursive: true });
  await writeFile(join(directory, 'audio', 'artifacts', `${key}.wav`), bytes);
  await writeFile(
    join(directory, 'audio', 'artifacts', `${key}.json`),
    JSON.stringify({
      version: 1,
      key,
      checksum,
      bytes: bytes.length,
      format: 'wav',
    }),
  );
  await writeFile(
    join(directory, 'audio', 'audio.json'),
    JSON.stringify({
      version: 1,
      records: [
        {
          cardId: id,
          revision: 1,
          contentHash: hash,
          placementId: 'target',
          requestKey: key,
          artifactKey: key,
          text: String(fields.target),
          configuration: speech.provider.configuration,
          state: 'complete',
          purpose: 'standard',
          error: null,
        },
      ],
    }),
  );
  const receipt = {
    id,
    target: String(fields.target),
    revision: 1,
    state: 'complete',
    intent: 'create',
    reason: 'Created and verified.',
    noteId: '100',
    audioCount: 1,
    contentHash: hash,
    profile: 'User 1',
    deckId: '2',
    deckName: 'English::Test',
    modelId: '10',
    payloadHash: 'p',
    fields: { AvSourceId: id, Meaning: 'secret meaning text' },
  };
  await mkdir(join(directory, 'delivery'));
  await writeFile(
    join(directory, 'delivery', 'delivery.json'),
    JSON.stringify({ version: 1, namespace: randomUUID(), entries: [receipt] }),
  );
  await writeFile(
    join(directory, 'delivery', 'updates.json'),
    JSON.stringify({
      version: 1,
      entries: [
        {
          updateId: randomUUID(),
          sourceId: id,
          noteId: '100',
          target: receipt.target,
          state: 'complete',
          reason: 'Updated.',
          deckId: '2',
          profile: 'User 1',
          modelId: '10',
          before: {
            note: {
              id: '100',
              noteType: { id: '10', name: 'English Coach' },
              fields: receipt.fields,
              tags: [],
              cardIds: ['200'],
              modifiedAt: '2026-11-20T00:00:00Z',
            },
            cards: [],
          },
          after: receipt.fields,
          receipt,
        },
      ],
    }),
  );
  return { directory, id, key, speech };
}

it('imports the earlier files once, keeps them as a backup, and stores no sent field values', async () => {
  const { directory, id, key, speech } = await legacyFolder();
  const workspace = new WorkspaceStore(directory);
  const card = (await workspace.read()).cards[0]!;
  expect(card).toMatchObject({
    id,
    fields,
    approval: { revision: 1 },
    audioSelection: { placementIds: ['target'] },
  });
  const audio = new AudioService(
    join(directory, 'audio'),
    workspace,
    speech.provider,
    async () => speech.allowance,
  );
  const review = await audio.review(id, 1, card.contentHash);
  expect(
    review.items.find((item) => item.placementId === 'target'),
  ).toMatchObject({
    audioState: 'complete',
    artifactKey: key,
  });
  expect((await audio.media(key))?.bytes).toEqual(wave());
  const delivery = new DeliveryService(
    join(directory, 'delivery'),
    workspace,
    audio,
    fakeAnki().client,
  );
  expect((await delivery.status()).items).toEqual([
    expect.objectContaining({ id, state: 'complete', noteId: '100' }),
  ]);
  // Receipts and updates keep hashes only.
  const saved = JSON.stringify([
    sql(directory, 'SELECT * FROM deliveries'),
    sql(directory, 'SELECT * FROM note_updates'),
  ]);
  expect(saved).not.toContain('secret meaning text');
  expect(sql(directory, 'SELECT COUNT(*) AS n FROM note_updates')[0]!.n).toBe(
    1,
  );
  for (const name of [
    'workspace.json',
    join('audio', 'audio.json'),
    join('audio', 'artifacts'),
    join('delivery', 'delivery.json'),
    join('delivery', 'updates.json'),
  ]) {
    expect(existsSync(join(directory, name))).toBe(false);
    expect(existsSync(join(directory, `${name}.imported`))).toBe(true);
  }
  // A restart reads the database; nothing is imported again.
  closeDatabase(directory);
  expect((await new WorkspaceStore(directory).read()).cards).toHaveLength(1);
});

it('fails closed on a malformed earlier file and imports it once fixed', async () => {
  const directory = await folder();
  const file = join(directory, 'workspace.json');
  await writeFile(file, '{invalid');
  await expect(new WorkspaceStore(directory).read()).rejects.toThrow();
  expect(existsSync(file)).toBe(true);
  await writeFile(file, JSON.stringify({ version: 4, cards: [] }));
  expect((await new WorkspaceStore(directory).read()).cards).toEqual([]);
  expect(existsSync(`${file}.imported`)).toBe(true);
});

it('fails closed on a damaged saved row instead of hiding it', async () => {
  const { directory } = await legacyFolder();
  const workspace = new WorkspaceStore(directory);
  await workspace.read();
  tamper(
    directory,
    "UPDATE card_field_values SET field_name = 'unknown' WHERE field_name = 'meaning'",
  );
  await expect(workspace.read()).rejects.toThrow();
});

it('saves preferences in the settings table', async () => {
  const directory = await folder();
  const preferences = new PreferencesStore(directory);
  expect(preferences.read()).toEqual({ importFormat: null, lastDeck: null });
  expect(preferences.update({ importFormat: 'json' })).toEqual({
    importFormat: 'json',
    lastDeck: null,
  });
  preferences.update({ lastDeck: 'English::Verbs' });
  closeDatabase(directory);
  expect(new PreferencesStore(directory).read()).toEqual({
    importFormat: 'json',
    lastDeck: 'English::Verbs',
  });
});

it('serves preferences and Clear sent cards over HTTP, with confirmation and the session token', async () => {
  const directory = await folder();
  const workspace = new WorkspaceStore(directory);
  const speech = fakeSpeech();
  const audio = new AudioService(
    join(directory, 'audio'),
    workspace,
    speech.provider,
    async () => speech.allowance,
  );
  const api = await startApi({
    workspace,
    delivery: new DeliveryService(
      join(directory, 'delivery'),
      workspace,
      audio,
      fakeAnki().client,
    ),
    preferences: new PreferencesStore(directory),
  });
  try {
    const preferences = await api.get('/api/preferences');
    expect(preferences.headers.get('x-workspace-token')).toBe('test-token');
    expect(await preferences.json()).toEqual({
      importFormat: null,
      lastDeck: null,
    });
    expect(
      (await api.send('/api/preferences', { importFormat: 'xml' })).status,
    ).toBe(400);
    expect(
      await (
        await api.send('/api/preferences', { lastDeck: 'English' })
      ).json(),
    ).toEqual({ importFormat: null, lastDeck: 'English' });

    expect(await (await api.get('/api/cards/clear')).json()).toEqual({
      clearable: 0,
    });
    expect((await api.send('/api/cards/clear', {})).status).toBe(400);
    expect(
      (await api.send('/api/cards/clear', { confirmed: true }, 'POST', false))
        .status,
    ).toBe(403);
    expect(
      await (await api.send('/api/cards/clear', { confirmed: true })).json(),
    ).toEqual({ cleared: 0 });
    expect((await api.send('/api/cards/clear', {}, 'PATCH')).status).toBe(405);
  } finally {
    await api.stop();
  }
});
