import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { MappedCard, MappedFields } from '../shared/mapped-cards';
import { textFields } from '../shared/mappings';
import type { Mapping, MappingField } from '../shared/mappings';
import { writeSetting } from './database';
import type { Database } from './database';
import { digest } from './digest';
import { mappedContentHash } from './mapped-anki';
import { fieldNames, fieldsDigest } from './mapped-payload';
import { writeNoteTypeCards } from './note-type-card-rows';
import { writeNoteTypeReceipt } from './note-type-receipt-rows';
import { insertStructure } from './structure-rows';

/**
 * One-time import of the note-type files kept before AV-060, in the old role
 * format (DEC-030), converted to Required / Needs audio (docs/DATABASE.md).
 * It runs inside migration 2's transaction; malformed data throws.
 */
export const noteTypeFiles = {
  mappings: 'mappings.json',
  cards: 'mapped-cards.json',
  audio: join('audio', 'mapped-audio.json'),
  delivery: join('delivery', 'mapped-delivery.json'),
};

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const ankiId = z.string().regex(/^[1-9][0-9]*$/);
const name = z.string().min(1).max(200);
const oldFieldSchema = z.union([
  z.strictObject({
    name,
    role: z.enum(['text', 'list', 'target', 'example']),
    required: z.boolean(),
  }),
  z.strictObject({ name, role: z.literal('audio'), source: name }),
  z.strictObject({ name, role: z.literal('ignored') }),
]);
const oldMappingSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().min(1),
  ankiProfile: z.string().min(1),
  noteTypeId: ankiId,
  noteTypeName: z.string(),
  fingerprint: hash,
  fields: z.array(oldFieldSchema).min(1),
  templates: z.array(z.string()).min(1),
  savedAt: z.iso.datetime(),
});
const oldCardSchema = z.object({
  id: z.uuid(),
  mappingId: z.uuid(),
  originalText: z.string(),
  fields: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  included: z.boolean(),
  revision: z.number().int().positive(),
  contentHash: hash,
  importedAt: z.iso.datetime(),
});
const oldValues = z.record(z.string(), z.string());
const oldReceiptSchema = z.object({
  cardId: z.uuid(),
  ankiProfile: z.string(),
  deckId: ankiId,
  deckName: z.string(),
  noteTypeId: ankiId,
  noteTypeName: z.string(),
  mappingId: z.uuid(),
  fingerprint: z.string(),
  revision: z.number().int().positive(),
  contentHash: z.string(),
  fields: oldValues,
  payloadHash: z.string(),
  state: z.enum(['creating', 'ambiguous', 'complete']),
  noteId: ankiId.nullable(),
  cardIds: z.array(ankiId),
  audioCount: z.number().int().nonnegative(),
  pending: z
    .object({
      fields: oldValues,
      payloadHash: z.string(),
      revision: z.number().int().positive(),
      contentHash: z.string(),
      mappingId: z.uuid(),
      fingerprint: z.string(),
      audioCount: z.number().int().nonnegative(),
    })
    .optional(),
  updatedAt: z.iso.datetime(),
});

/** An audio field voicing X becomes "X needs audio, its sound goes in that field". */
function convertFields(
  fields: z.infer<typeof oldFieldSchema>[],
): MappingField[] {
  return fields.map((field) => {
    const voicedBy = fields.find(
      (item) => item.role === 'audio' && item.source === field.name,
    );
    return {
      name: field.name,
      required: 'required' in field && field.required,
      needsAudio: !!voicedBy,
      soundField: voicedBy?.name ?? null,
    };
  });
}

/** List values become one line per entry; approval and audio choice are dropped. */
function convertCard(
  card: z.infer<typeof oldCardSchema>,
  mapping: Mapping,
): MappedCard {
  const fields: MappedFields = Object.fromEntries(
    Object.entries(card.fields).map(([key, value]) => [
      key,
      Array.isArray(value) ? value.join('\n') : value,
    ]),
  );
  const values: MappedFields = Object.fromEntries(
    textFields(mapping).map((field) => [field.name, fields[field.name] ?? '']),
  );
  return {
    id: card.id,
    profileVersion: 'mapped-1',
    mappingId: mapping.id,
    originalText: card.originalText,
    fields: values,
    included: card.included,
    revision: card.revision,
    contentHash: mappedContentHash(mapping, values),
    approval: null,
    audioSelection: null,
    importedAt: card.importedAt,
  };
}

function readJson(dataDirectory: string, file: string): unknown {
  const path = join(dataDirectory, file);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined;
}

/** Imports and converts every note-type file found. Returns whether there was any. */
export function importNoteTypeFiles(
  db: Database,
  dataDirectory: string,
): boolean {
  const read = (file: string) => readJson(dataDirectory, file);
  const mappings = z
    .object({ mappings: z.array(oldMappingSchema) })
    .parse(read(noteTypeFiles.mappings) ?? { mappings: [] })
    .mappings.map((old) => ({ ...old, fields: convertFields(old.fields) }));
  for (const mapping of mappings) insertStructure(db, mapping);
  const structure = (id: string) => {
    const found = mappings.find((mapping) => mapping.id === id);
    if (!found) throw new Error('A saved card points at a missing mapping.');
    return found;
  };

  const oldCards = z
    .object({ cards: z.array(oldCardSchema) })
    .parse(read(noteTypeFiles.cards) ?? { cards: [] }).cards;
  const cards = oldCards.map((old) => ({
    old,
    card: convertCard(old, structure(old.mappingId)),
  }));
  writeNoteTypeCards(
    db,
    cards.map(({ card }) => ({
      card,
      target:
        card.fields[structure(card.mappingId).fields[0]!.name]?.trim() ?? '',
    })),
  );

  const delivery = read(noteTypeFiles.delivery);
  if (delivery !== undefined) {
    const manifest = z
      .object({ namespace: z.uuid(), receipts: z.array(oldReceiptSchema) })
      .parse(delivery);
    writeSetting(db, 'delivery.namespace.note-types', manifest.namespace);
    for (const receipt of manifest.receipts)
      importReceipt(db, receipt, cards, structure);
  }
  // Old clips name entries of list fields, which no longer exist; the audio
  // files stay in the database, so generating again reuses exact matches.
  return Object.values(noteTypeFiles).some((file) =>
    existsSync(join(dataDirectory, file)),
  );
}

function importReceipt(
  db: Database,
  receipt: z.infer<typeof oldReceiptSchema>,
  cards: { old: z.infer<typeof oldCardSchema>; card: MappedCard }[],
  structure: (id: string) => Mapping,
) {
  const converted = cards.find((entry) => entry.old.id === receipt.cardId);
  // A card unchanged since sending (or updating) still counts as sent.
  const hashOf = (contentHash: string) =>
    converted?.old.contentHash === contentHash
      ? converted.card.contentHash
      : contentHash;
  const fieldsHash = fieldsDigest(
    receipt.fields,
    fieldNames(structure(receipt.mappingId)),
  );
  const { pending } = receipt;
  writeNoteTypeReceipt(db, {
    cardId: receipt.cardId,
    label: '',
    ankiProfile: receipt.ankiProfile,
    deckId: receipt.deckId,
    deckName: receipt.deckName,
    noteTypeId: receipt.noteTypeId,
    noteTypeName: receipt.noteTypeName,
    mappingId: receipt.mappingId,
    fingerprint: receipt.fingerprint,
    revision: receipt.revision,
    contentHash: hashOf(receipt.contentHash),
    fieldsHash,
    payloadHash: receipt.payloadHash,
    state: receipt.state,
    noteId: receipt.noteId,
    cardIds: receipt.cardIds,
    audioCount: receipt.audioCount,
    updatedAt: receipt.updatedAt,
    ...(pending && receipt.noteId
      ? {
          pending: {
            updateId: randomUUID(),
            beforeHash: fieldsHash,
            identityHash: digest({ cardIds: receipt.cardIds }),
            afterHash: fieldsDigest(
              { ...receipt.fields, ...pending.fields },
              fieldNames(structure(pending.mappingId)),
            ),
            payloadHash: pending.payloadHash,
            revision: pending.revision,
            contentHash: hashOf(pending.contentHash),
            mappingId: pending.mappingId,
            fingerprint: pending.fingerprint,
            audioCount: pending.audioCount,
          },
        }
      : {}),
  });
}
