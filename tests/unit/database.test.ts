import { mkdtemp } from 'node:fs/promises';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { closeDatabase, withDatabase } from '../../src/server/database';
import { migrations } from '../../src/server/database-schema';
import { MappedAudioService } from '../../src/server/mapped-audio-service';
import { PreferencesStore } from '../../src/server/preferences';
import { sql, tamper } from '../helpers/database';
import { removeFolder } from '../helpers/temp';
import { startApi } from '../helpers/api-server';
import {
  fakeSpeech,
  mappedSetup,
  wordSentenceJson,
} from '../helpers/mapped-fixtures';

const folders: string[] = [];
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
/** A note-type card with generated clips, then English Coach rows as an older version left them. */
async function databaseWithEnglishCoach() {
  const world = await mappedSetup();
  folders.push(world.directory);
  const speech = fakeSpeech();
  const audio = new MappedAudioService(
    join(world.directory, 'audio'),
    world.cards,
    {
      provider: () => speech.provider,
      readAllowance: async () => speech.allowance,
    },
  );
  const saved = await world.cards.add(
    { mappingId: world.mapping.id, format: 'json', text: wordSentenceJson },
    [1],
  );
  const card = saved.cards[0]!;
  const ref = { expectedRevision: 1, expectedContentHash: card.contentHash };
  await world.cards.approve(card.id, ref);
  const preflight = await audio.prepare(card.id, ref);
  await audio.generate(card.id, { ...ref, preflightId: preflight.id });
  const shared = String(
    sql(world.directory, 'SELECT key FROM audio_files')[0]!.key,
  );
  const now = new Date().toISOString();
  const hash = 'a'.repeat(64);
  const statements: [string, ...(string | number | Uint8Array)[]][] = [
    [
      `INSERT INTO audio_files (key, voice_id, text, format, checksum, size, bytes, created_at)
       VALUES ('coach-only', NULL, 'awkward', 'wav', ?, 3, ?, ?)`,
      hash,
      new Uint8Array([1, 2, 3]),
      now,
    ],
    [
      `INSERT INTO cards (id, kind, structure_id, format_version, position, target,
         original_text, included, revision, content_hash, imported_at, cleared_at)
       VALUES ('coach-card', 'english-coach', NULL, 'av005-5', 99, 'awkward', 'awkward', 1, 1, ?, ?, NULL)`,
      hash,
      now,
    ],
    [
      `INSERT INTO cards (id, kind, structure_id, format_version, position, target,
         original_text, included, revision, content_hash, imported_at, cleared_at)
       VALUES ('coach-cleared', 'english-coach', NULL, 'av005-5', 100, 'drop', NULL, 1, 1, ?, ?, ?)`,
      hash,
      now,
      now,
    ],
    [
      `INSERT INTO card_field_values (card_id, version, field_name, item, value)
       VALUES ('coach-card', 'current', 'target', 0, 'awkward')`,
    ],
    [
      `INSERT INTO approvals (card_id, revision, content_hash, approved_at)
       VALUES ('coach-card', 1, ?, ?)`,
      hash,
      now,
    ],
    [
      `INSERT INTO audio_clips (card_id, revision, content_hash, placement_id, request_key, audio_key, state)
       VALUES ('coach-card', 1, ?, 'target', 'r1', 'coach-only', 'complete'),
              ('coach-card', 1, ?, 'frontExample', 'r2', ?, 'complete')`,
      hash,
      hash,
      shared,
    ],
    [
      `INSERT INTO deliveries (card_id, anki_profile, deck_id, deck_name, note_type_id,
         note_type_name, structure_id, fingerprint, revision, content_hash, fields_hash,
         payload_hash, state, intent, reason, note_id, audio_count, updated_at)
       VALUES ('coach-cleared', 'User 1', '1', 'Default', '5', 'AV_EnglishCoach_v2_x',
         NULL, NULL, 1, ?, ?, ?, 'complete', 'create', 'Sent.', '77', 0, ?)`,
      hash,
      hash,
      hash,
      now,
    ],
    [
      `INSERT INTO note_updates (id, card_id, anki_profile, deck_id, note_type_id, note_id,
         revision, content_hash, before_hash, identity_hash, after_hash, payload_hash,
         audio_count, state, reason, created_at, updated_at, structure_id)
       VALUES ('coach-update', 'coach-cleared', 'User 1', '1', '5', '77', 1, ?, ?, ?, ?, ?,
         0, 'complete', 'Updated.', ?, ?, NULL)`,
      hash,
      hash,
      hash,
      hash,
      hash,
      now,
      now,
    ],
    [
      `INSERT INTO settings (key, value) VALUES ('delivery.namespace.english-coach', 'x')`,
    ],
    ['PRAGMA user_version = 2'],
  ];
  for (const [query, ...params] of statements)
    tamper(world.directory, query, ...params);
  closeDatabase(world.directory);
  return { directory: world.directory, card, shared };
}

it('migration 3 deletes English Coach cards, history, and the audio only they used', async () => {
  const { directory, card, shared } = await databaseWithEnglishCoach();
  const count = (query: string) =>
    Number(sql(directory, `SELECT COUNT(*) AS n FROM ${query}`)[0]!.n);
  // Opening the database runs migration 3.
  expect(sql(directory, 'PRAGMA user_version')[0]!.user_version).toBe(3);
  expect(count("cards WHERE kind = 'english-coach'")).toBe(0);
  expect(count("card_field_values WHERE card_id LIKE 'coach-%'")).toBe(0);
  expect(count("approvals WHERE card_id LIKE 'coach-%'")).toBe(0);
  expect(count("audio_clips WHERE card_id LIKE 'coach-%'")).toBe(0);
  expect(count('deliveries WHERE structure_id IS NULL')).toBe(0);
  expect(count('note_updates WHERE structure_id IS NULL')).toBe(0);
  expect(count("settings WHERE key = 'delivery.namespace.english-coach'")).toBe(
    0,
  );
  // Audio only English Coach used is gone; audio a note-type clip uses stays.
  expect(count("audio_files WHERE key = 'coach-only'")).toBe(0);
  expect(count(`audio_files WHERE key = '${shared}'`)).toBe(1);
  // The note-type card and its clips are untouched.
  expect(count(`cards WHERE id = '${card.id}'`)).toBe(1);
  expect(count(`audio_clips WHERE card_id = '${card.id}'`)).toBeGreaterThan(0);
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

it('serves preferences over HTTP, with the session token', async () => {
  const directory = await folder();
  const api = await startApi({ preferences: new PreferencesStore(directory) });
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
      (
        await api.send(
          '/api/preferences',
          { lastDeck: 'English' },
          'POST',
          false,
        )
      ).status,
    ).toBe(403);
    expect(
      await (
        await api.send('/api/preferences', { lastDeck: 'English' })
      ).json(),
    ).toEqual({ importFormat: null, lastDeck: 'English' });
  } finally {
    await api.stop();
  }
});
