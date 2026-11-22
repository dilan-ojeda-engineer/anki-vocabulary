import { z } from 'zod';
import type { Mapping, MappingField } from './mappings';

const hashSchema = z.string().regex(/^[a-f0-9]{64}$/);

/** A managed field's value: lists and examples hold entries, the rest text. */
export const mappedValueSchema = z.union([
  z.string().max(20_000),
  z.array(z.string().max(5_000)).max(50),
]);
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
  /** Every managed field of the mapping, in field order, including empty ones. */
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
export const mappedCardPreviewRequestSchema = z.strictObject({
  templateIndex: z.number().int().nonnegative().max(100),
});
export const mappedCardMoveSchema = z.strictObject({
  fromMappingId: z.uuid(),
  toMappingId: z.uuid(),
});
export type MappedImportRequest = z.infer<typeof mappedImportRequestSchema>;
export type MappedCardUpdate = z.infer<typeof mappedCardUpdateSchema>;

type ManagedField = Extract<MappingField, { required: boolean }>;

export function managedFields(mapping: Mapping): ManagedField[] {
  return mapping.fields.filter(
    (field): field is ManagedField => 'required' in field,
  );
}

const isList = (field: ManagedField) =>
  field.role === 'list' || field.role === 'example';

/** Entries are trimmed and blank lines dropped; text keeps its inner lines. */
function normalizeValue(field: ManagedField, value: unknown) {
  if (isList(field)) {
    if (
      !Array.isArray(value) ||
      value.some((entry) => typeof entry !== 'string')
    )
      return null;
    return (value as string[])
      .map((entry) => entry.trim())
      .filter((entry) => entry !== '');
  }
  return typeof value === 'string' ? value.trim() : null;
}

/**
 * Reads values keyed by field name into the mapping's managed fields.
 * Returns problems for unknown keys, app-filled or unmanaged fields, and
 * wrongly shaped values. Missing fields become empty.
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
  for (const key of Object.keys(record)) {
    const field = mapping.fields.find((item) => item.name === key);
    if (!field) issues.push(`“${key}” is not a field of this note type.`);
    else if (field.role === 'audio')
      issues.push(`“${key}” is filled in by the app. Remove it.`);
    else if (field.role === 'ignored')
      issues.push(`“${key}” is not managed by the app. Remove it.`);
  }
  const fields: MappedFields = {};
  for (const field of managedFields(mapping)) {
    const raw = record[field.name] ?? (isList(field) ? [] : '');
    const value = normalizeValue(field, raw);
    if (value === null)
      issues.push(
        isList(field)
          ? `“${field.name}” must be a list of text entries.`
          : `“${field.name}” must be text.`,
      );
    else fields[field.name] = value;
  }
  return { fields: issues.length ? null : fields, issues };
}

/** Required fields left empty; a card with any cannot be approved. */
export function missingRequired(
  mapping: Mapping,
  fields: MappedFields,
): string[] {
  return managedFields(mapping)
    .filter((field) => field.required)
    .filter((field) => {
      const value = fields[field.name];
      return Array.isArray(value) ? !value.length : !value?.trim();
    })
    .map((field) => `${field.name} is required but empty.`);
}

/** The card list shows the target field, or the first field without one. */
export function mappedCardLabel(
  mapping: Mapping,
  fields: MappedFields,
): string {
  const field =
    mapping.fields.find((item) => item.role === 'target') ?? mapping.fields[0]!;
  const value = fields[field.name];
  const text = Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
  return text.trim() || '(empty)';
}

const placementIdSchema = z.string().regex(/^[0-9]{1,3}:[0-9]{1,3}$/);

/** One clip: an entry of a voiced field, placed in the audio field that names it. */
export const mappedAudioItemSchema = z.strictObject({
  /** "<audio field index>:<entry index>"; entries count from 0. */
  placementId: placementIdSchema,
  audioField: z.string(),
  sourceField: z.string(),
  entryIndex: z.number().int().nonnegative(),
  text: z.string().min(1),
  characterCount: z.number().int().positive(),
  state: z.enum(['missing', 'complete', 'failed', 'paused']),
  artifactKey: hashSchema.nullable(),
  error: z.string().nullable(),
  /** Included in delivery; all clips are until the user changes it. */
  selected: z.boolean(),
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
export const mappedAudioGenerateSchema = z.strictObject({
  expectedRevision: z.number().int().positive(),
  expectedContentHash: hashSchema,
  preflightId: z.uuid(),
});
export const mappedAudioSelectionSchema = z.strictObject({
  expectedRevision: z.number().int().positive(),
  expectedContentHash: hashSchema,
  placementIds: z.array(placementIdSchema).max(500),
});
export type MappedAudioItem = z.infer<typeof mappedAudioItemSchema>;
export type MappedAudioReview = z.infer<typeof mappedAudioReviewSchema>;
export type MappedAudioPreflight = z.infer<typeof mappedAudioPreflightSchema>;

/**
 * The clips a card needs: each entry of a target or examples field that an
 * audio field names, in entry order. Empty entries make no clip.
 */
export function mappedAudioPlan(mapping: Mapping, fields: MappedFields) {
  return mapping.fields.flatMap((field, fieldIndex) => {
    if (field.role !== 'audio') return [];
    const value = fields[field.source] ?? '';
    const entries = Array.isArray(value) ? value : [value];
    return entries.flatMap((entry, entryIndex) => {
      const text = entry.trim();
      return text
        ? [
            {
              placementId: `${fieldIndex}:${entryIndex}`,
              audioField: field.name,
              sourceField: field.source,
              entryIndex,
              text,
              characterCount: [...text].length,
            },
          ]
        : [];
    });
  });
}
