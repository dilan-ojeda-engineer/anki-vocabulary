import { z } from 'zod';

const ankiIdSchema = z.string().regex(/^[1-9][0-9]*$/);

/**
 * Why a note type can or cannot be mapped (MAPPED_NOTE_TYPES.md):
 * English Coach types use their own profile, and cloze is unsupported.
 */
export const noteTypeSupportSchema = z.enum([
  'built-in',
  'unsupported',
  'mappable',
]);

/** One note type of the connected collection, read only. */
export const noteTypeInfoSchema = z.strictObject({
  id: ankiIdSchema,
  name: z.string(),
  kind: z.enum(['normal', 'cloze']),
  support: noteTypeSupportSchema,
  fields: z.array(z.string()).readonly(),
  templates: z.array(z.strictObject({ name: z.string() })).readonly(),
  /** SHA-256 hex of kind, fields, and templates; CSS is excluded. */
  fingerprint: z.string().regex(/^[0-9a-f]{64}$/),
});

export const noteTypeListSchema = z.strictObject({
  profile: z.string().min(1),
  noteTypes: z.array(noteTypeInfoSchema).readonly(),
});

export type NoteTypeInfo = z.infer<typeof noteTypeInfoSchema>;
export type NoteTypeList = z.infer<typeof noteTypeListSchema>;

/** Plain-text sample values for a preview, keyed by field name. */
export const noteTypePreviewRequestSchema = z.strictObject({
  noteTypeId: ankiIdSchema,
  templateIndex: z.number().int().nonnegative().max(100),
  values: z.record(z.string().max(200), z.string().max(10_000)),
});

export const noteTypePreviewSchema = z.strictObject({
  templateName: z.string(),
  /** Same-origin URLs of the sandboxed front and back documents. */
  frontUrl: z.string().regex(/^\/api\/note-types\/preview\/[0-9a-f-]{36}$/),
  backUrl: z.string().regex(/^\/api\/note-types\/preview\/[0-9a-f-]{36}$/),
  /** Template features this preview cannot show. */
  notShown: z.array(z.string()).readonly(),
});

export type NoteTypePreviewRequest = z.infer<
  typeof noteTypePreviewRequestSchema
>;
export type NoteTypePreview = z.infer<typeof noteTypePreviewSchema>;
