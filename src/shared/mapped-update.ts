import { z } from 'zod';

const ankiId = z.string().regex(/^[1-9][0-9]*$/);

/** A delivered mapped note and whether it can be updated from its card. */
export const mappedNoteSchema = z.strictObject({
  cardId: z.uuid(),
  label: z.string(),
  noteTypeName: z.string(),
  deckName: z.string(),
  noteId: ankiId,
  cardIds: z.array(ankiId),
  state: z.enum([
    'up-to-date',
    'ready',
    'needs-approval',
    'edited',
    'stale',
    'missing',
    'unsure',
  ]),
  reason: z.string(),
  /** The av-source tag was removed in Anki; a warning only, never re-added. */
  tagMissing: z.boolean(),
});
export type MappedNote = z.infer<typeof mappedNoteSchema>;
export const mappedNoteListSchema = z.strictObject({
  notes: z.array(mappedNoteSchema),
});

export const mappedUpdatePrepareSchema = z.strictObject({ cardId: z.uuid() });
export const mappedUpdateSendSchema = z.strictObject({
  previewId: z.uuid(),
  reviewed: z.literal(true),
});
export const mappedUpdatePreviewSchema = z.strictObject({
  previewId: z.uuid(),
  cardId: z.uuid(),
  label: z.string(),
  noteId: ankiId,
  changes: z.array(
    z.strictObject({
      field: z.string(),
      current: z.string(),
      next: z.string(),
    }),
  ),
  newClips: z.number().int().nonnegative(),
});
export type MappedUpdatePreview = z.infer<typeof mappedUpdatePreviewSchema>;
export const mappedUpdateResultSchema = z.strictObject({
  cardId: z.uuid(),
  noteId: ankiId,
  state: z.enum(['complete', 'unsure']),
  reason: z.string(),
});
export type MappedUpdateResult = z.infer<typeof mappedUpdateResultSchema>;
