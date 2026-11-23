import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { withDatabase } from '../../src/server/database';
import { mappedContentHash } from '../../src/server/mapped-anki';
import { MappedCardStore } from '../../src/server/mapped-card-store';
import { fieldsDigest } from '../../src/server/mapped-payload';
import { MappingService } from '../../src/server/mapping-service';
import { readNoteTypeReceipts } from '../../src/server/note-type-receipt-rows';
import type { NoteTypeService } from '../../src/server/note-type-service';
import { sql } from '../helpers/database';
import { wordSentenceFields } from '../helpers/mapped-fixtures';
import { removeFolder } from '../helpers/temp';

const folders: string[] = [];
afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => removeFolder(folder)));
});

const mappingId = randomUUID();
const sentId = randomUUID();
const draftId = randomUUID();
const hash = (char: string) => char.repeat(64);
const now = '2026-11-22T10:00:00.000Z';

/** A structure saved before AV-060, in the role format (DEC-030). */
const oldMapping = {
  id: mappingId,
  name: 'Word + sentence',
  ankiProfile: 'Disposable',
  noteTypeId: '1700000000001',
  noteTypeName: 'Word + sentence',
  fingerprint: hash('f'),
  fields: [
    { name: 'Word', role: 'target', required: true },
    { name: 'Definition', role: 'text', required: true },
    { name: 'Sentence', role: 'example', required: false },
    { name: 'Word audio', role: 'audio', source: 'Word' },
    { name: 'Sentence audio', role: 'audio', source: 'Sentence' },
    { name: 'Notes', role: 'ignored' },
  ],
  templates: ['Recognition', 'Recall'],
  savedAt: now,
};
const oldCard = (id: string, word: string) => ({
  id,
  profileVersion: 'mapped-1',
  mappingId,
  originalText: `{"Word":"${word}"}`,
  fields: {
    Word: word,
    Definition: 'able to recover quickly',
    Sentence: ['She stayed resilient.', 'Towns can be resilient.'],
  },
  included: true,
  revision: 1,
  contentHash: hash('c'),
  approval: { revision: 1, contentHash: hash('c'), approvedAt: now },
  audioSelection: {
    revision: 1,
    contentHash: hash('c'),
    placementIds: ['3:0'],
  },
  importedAt: now,
});
/** Every field as it was written to Anki. */
const sentFields = {
  Word: 'resilient',
  Definition: 'able to recover quickly',
  Sentence: 'She stayed resilient.<br>Towns can be resilient.',
  'Word audio': '[sound:av_word.wav]',
  'Sentence audio': '[sound:av_one.wav][sound:av_two.wav]',
  Notes: '',
};
const receipt = {
  cardId: sentId,
  label: 'resilient',
  ankiProfile: 'Disposable',
  deckId: '2',
  deckName: 'English',
  noteTypeId: '1700000000001',
  noteTypeName: 'Word + sentence',
  mappingId,
  fingerprint: hash('f'),
  revision: 1,
  contentHash: hash('c'),
  fields: sentFields,
  payloadHash: hash('p'),
  state: 'complete',
  noteId: '1800000000001',
  cardIds: ['1900000000001', '1900000000002'],
  audioCount: 3,
  pending: {
    fields: { ...sentFields, Definition: 'recovers quickly' },
    payloadHash: hash('q'),
    revision: 1,
    contentHash: hash('c'),
    mappingId,
    fingerprint: hash('f'),
    audioCount: 3,
  },
  updatedAt: now,
};

async function oldFolder() {
  const directory = await mkdtemp(join(tmpdir(), 'note-type-import-'));
  folders.push(directory);
  await mkdir(join(directory, 'audio'));
  await mkdir(join(directory, 'delivery'));
  const write = (file: string, value: unknown) =>
    writeFile(join(directory, file), JSON.stringify(value));
  await write('mappings.json', { version: 1, mappings: [oldMapping] });
  await write('mapped-cards.json', {
    version: 1,
    cards: [oldCard(sentId, 'resilient'), oldCard(draftId, 'thrive')],
  });
  await write(join('audio', 'mapped-audio.json'), { version: 1, records: [] });
  await write(join('delivery', 'mapped-delivery.json'), {
    version: 1,
    namespace: randomUUID(),
    receipts: [receipt],
  });
  return directory;
}

const services = (directory: string) => {
  const mappings = new MappingService(directory, {} as NoteTypeService);
  return { mappings, cards: new MappedCardStore(directory, mappings) };
};

it('converts role mappings, cards, and receipts once, keeping the files as a backup', async () => {
  const directory = await oldFolder();
  const { mappings, cards } = services(directory);
  // Roles become Required / Needs audio: an audio field holds its source's sound.
  const [mapping] = (await mappings.list()).mappings;
  expect(mapping).toMatchObject({ id: mappingId, fields: wordSentenceFields });

  // Lists become one line per entry; approval and audio choice are dropped.
  const saved = (await cards.read()).cards;
  expect(saved.map((card) => card.id)).toEqual([sentId, draftId]);
  expect(saved[0]).toMatchObject({
    fields: {
      Word: 'resilient',
      Definition: 'able to recover quickly',
      Sentence: 'She stayed resilient.\nTowns can be resilient.',
      Notes: '',
    },
    approval: null,
    audioSelection: null,
    contentHash: mappedContentHash(mapping!, saved[0]!.fields),
  });

  // The receipt keeps hashes only; the unchanged card still counts as sent.
  const [converted] = withDatabase(directory, readNoteTypeReceipts);
  const names = mapping!.fields.map((field) => field.name);
  expect(converted).toMatchObject({
    cardId: sentId,
    label: 'resilient',
    contentHash: saved[0]!.contentHash,
    fieldsHash: fieldsDigest(sentFields, names),
    pending: {
      afterHash: fieldsDigest(receipt.pending.fields, names),
      contentHash: saved[0]!.contentHash,
      mappingId,
    },
  });
  expect(
    sql(directory, 'SELECT state, structure_id FROM note_updates'),
  ).toEqual([{ state: 'writing', structure_id: mappingId }]);

  for (const file of [
    'mappings.json',
    'mapped-cards.json',
    join('audio', 'mapped-audio.json'),
    join('delivery', 'mapped-delivery.json'),
  ]) {
    expect(existsSync(join(directory, file))).toBe(false);
    expect(existsSync(join(directory, `${file}.imported`))).toBe(true);
  }
});

it('fails closed on a malformed note-type file and leaves it in place', async () => {
  const directory = await oldFolder();
  await writeFile(join(directory, 'mapped-cards.json'), '{"cards":[{}]}');
  const { mappings } = services(directory);
  await expect(mappings.list()).rejects.toThrow();
  expect(existsSync(join(directory, 'mapped-cards.json'))).toBe(true);
  // Nothing is half-imported: opening again fails the same way.
  await expect(mappings.list()).rejects.toThrow();
});
