import { z } from 'zod';
import { importFormatSchema } from './card-import';
import { textFields } from './mappings';
import type { Mapping } from './mappings';

const hashSchema = z.string().regex(/^[a-f0-9]{64}$/);

/** A text field's value. */
export const mappedValueSchema = z.string().max(20_000);
export type MappedValue = z.infer<typeof mappedValueSchema>;
export const mappedFieldsSchema = z.record(
  z.string().max(200),
  mappedValueSchema,
);
export type MappedFields = z.infer<typeof mappedFieldsSchema>;

export const mappedCardSchema = z.strictObject({
  id: z.uuid(),
  profileVersion: z.literal('mapped-1'),
  mappingId: z.uuid(),
  originalText: z.string(),
  /** Every text field of the structure, in field order, including empty ones. */
  fields: mappedFieldsSchema,
  included: z.boolean(),
  revision: z.number().int().positive(),
  contentHash: hashSchema,
  approval: z
    .strictObject({
      revision: z.number().int().positive(),
      contentHash: hashSchema,
      approvedAt: z.iso.datetime(),
    })
    .nullable(),
  audioSelection: z
    .strictObject({
      revision: z.number().int().positive(),
      contentHash: hashSchema,
      placementIds: z.array(z.string().min(1).max(300)),
    })
    .nullable(),
  importedAt: z.iso.datetime(),
});
export type MappedCard = z.infer<typeof mappedCardSchema>;

export const mappedWorkspaceSchema = z.strictObject({
  version: z.literal(1),
  cards: z.array(mappedCardSchema),
});
export type MappedWorkspace = z.infer<typeof mappedWorkspaceSchema>;

export const mappedImportRequestSchema = z.strictObject({
  mappingId: z.uuid(),
  /** Card text with field-name headings, JSON, CSV, or TSV. */
  format: importFormatSchema,
  text: z.string().min(1).max(2_000_000),
});
export const mappedImportSaveSchema = mappedImportRequestSchema.extend({
  selected: z.array(z.number().int().positive()).max(10_000),
});
export const mappedCardUpdateSchema = z.strictObject({
  expectedRevision: z.number().int().positive(),
  fields: mappedFieldsSchema,
  included: z.boolean(),
});
/** Deletes a card from the app, for this revision only. */
export const mappedCardDeleteSchema = z.strictObject({
  expectedRevision: z.number().int().positive(),
});
/** Clear sent cards is confirmed in the browser before it is sent. */
export const mappedClearSchema = z.strictObject({ confirmed: z.literal(true) });
export const mappedClearCountSchema = z.strictObject({
  clearable: z.number().int().nonnegative(),
});
export const mappedClearResultSchema = z.strictObject({
  cleared: z.number().int().nonnegative(),
});
export const mappedCardPreviewRequestSchema = z.strictObject({
  templateIndex: z.number().int().nonnegative().max(100),
});
export const mappedCardMoveSchema = z.strictObject({
  fromMappingId: z.uuid(),
  toMappingId: z.uuid(),
});
export type MappedImportRequest = z.infer<typeof mappedImportRequestSchema>;
export type MappedCardUpdate = z.infer<typeof mappedCardUpdateSchema>;

/**
 * Reads values keyed by field name into the structure's text fields.
 * Returns problems for unknown keys, sound fields, and values that are not
 * text. Missing fields become empty; text is trimmed and keeps inner lines.
 */
export function readMappedFields(
  mapping: Mapping,
  input: unknown,
): { fields: MappedFields | null; issues: string[] } {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    return {
      fields: null,
      issues: ['Each card must be an object keyed by field names.'],
    };
  const issues: string[] = [];
  const record = input as Record<string, unknown>;
  const text = textFields(mapping);
  for (const key of Object.keys(record)) {
    if (!mapping.fields.some((item) => item.name === key))
      issues.push(`“${key}” is not a field of this note type.`);
    else if (!text.some((item) => item.name === key))
      issues.push(`“${key}” holds sound filled in by the app. Remove it.`);
  }
  const fields: MappedFields = {};
  for (const field of text) {
    const value = record[field.name] ?? '';
    if (typeof value !== 'string') issues.push(`“${field.name}” must be text.`);
    else fields[field.name] = value.trim();
  }
  return { fields: issues.length ? null : fields, issues };
}

/** Required fields left empty; a card with any cannot be approved. */
export function missingRequired(
  mapping: Mapping,
  fields: MappedFields,
): string[] {
  return textFields(mapping)
    .filter((field) => field.required && !fields[field.name]?.trim())
    .map((field) => `${field.name} is required but empty.`);
}

/** The card list shows the first field's value. */
export function mappedCardLabel(
  mapping: Mapping,
  fields: MappedFields,
): string {
  return fields[mapping.fields[0]!.name]?.trim() || '(empty)';
}

/**
 * The card as card text, one "Field: value" heading per text field, the same
 * format the importer reads back.
 */
export function mappedCardText(mapping: Mapping, fields: MappedFields): string {
  return textFields(mapping)
    .map((field) => `${field.name}: ${fields[field.name] ?? ''}`.trimEnd())
    .join('\n');
}

const placementIdSchema = z.string().regex(/^[0-9]{1,3}$/);

/** One clip: a field that needs audio, placed in its sound field or itself. */
export const mappedAudioItemSchema = z.strictObject({
  /** The index of the field that needs audio. */
  placementId: placementIdSchema,
  /** Where the sound goes; the same as sourceField for "This field". */
  audioField: z.string(),
  sourceField: z.string(),
  text: z.string().min(1),
  characterCount: z.number().int().positive(),
  state: z.enum(['missing', 'complete', 'failed', 'paused']),
  artifactKey: hashSchema.nullable(),
  error: z.string().nullable(),
  /** Included in delivery; all clips are until the user changes it. */
  selected: z.boolean(),
  /** An earlier clip of this field, kept to compare before replacing. */
  previousKey: hashSchema.nullable(),
  previousText: z.string().nullable(),
});
export const mappedAudioReviewSchema = z.strictObject({
  cardId: z.uuid(),
  revision: z.number().int().positive(),
  contentHash: hashSchema,
  voiceName: z.string(),
  speechConfigured: z.boolean(),
  items: z.array(mappedAudioItemSchema),
});
export const mappedAudioPreflightSchema = z.strictObject({
  id: z.uuid(),
  clipCount: z.number().int().nonnegative(),
  uncachedCharacters: z.number().int().nonnegative(),
  allowance: z.strictObject({
    tier: z.string(),
    used: z.number().nonnegative(),
    limit: z.number().nonnegative(),
  }),
  voiceName: z.string(),
});
/**
 * Which clips to generate: every included clip still missing, the listed
 * ones, or a fresh replacement of one finished clip.
 */
export const mappedAudioRequestSchema = z.strictObject({
  expectedRevision: z.number().int().positive(),
  expectedContentHash: hashSchema,
  mode: z.enum(['missing', 'explicit', 'replacement']).default('missing'),
  placementIds: z.array(placementIdSchema).max(500).default([]),
});
export const mappedAudioGenerateSchema = mappedAudioRequestSchema.extend({
  preflightId: z.uuid(),
});
export type MappedAudioRequest = z.input<typeof mappedAudioRequestSchema>;
export const mappedAudioSelectionSchema = z.strictObject({
  expectedRevision: z.number().int().positive(),
  expectedContentHash: hashSchema,
  placementIds: z.array(placementIdSchema).max(500),
});
export type MappedAudioItem = z.infer<typeof mappedAudioItemSchema>;
export type MappedAudioReview = z.infer<typeof mappedAudioReviewSchema>;
export type MappedAudioPreflight = z.infer<typeof mappedAudioPreflightSchema>;

/**
 * The clips a card needs: one per field that needs audio and has text, in
 * field order. An empty field makes no clip.
 */
export function mappedAudioPlan(mapping: Mapping, fields: MappedFields) {
  return mapping.fields.flatMap((field, fieldIndex) => {
    const text = fields[field.name]?.trim() ?? '';
    if (!field.needsAudio || !text) return [];
    return [
      {
        placementId: String(fieldIndex),
        audioField: field.soundField ?? field.name,
        sourceField: field.name,
        text,
        characterCount: [...text].length,
      },
    ];
  });
}
