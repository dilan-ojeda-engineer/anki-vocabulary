import { z } from 'zod';

const ankiId = z.string().regex(/^[1-9][0-9]*$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);

export const mappedDeliveryRequestSchema = z.strictObject({
  deckId: ankiId,
  cards: z
    .array(
      z.strictObject({
        id: z.uuid(),
        revision: z.number().int().positive(),
        contentHash: hash,
      }),
    )
    .min(1)
    .max(50),
});
export const mappedDeliveryConfirmSchema = z.strictObject({
  previewId: z.uuid(),
  reviewed: z.literal(true),
});

/** One card's delivery as the browser sees it. */
export const mappedDeliveryItemSchema = z.strictObject({
  cardId: z.uuid(),
  label: z.string(),
  revision: z.number().int().positive(),
  noteTypeName: z.string(),
  state: z.enum([
    'pending',
    'creating',
    'ambiguous',
    'complete',
    'failed',
    'blocked',
  ]),
  intent: z.enum(['create', 'reconcile', 'unchanged', 'omit']),
  reason: z.string(),
  noteId: ankiId.nullable(),
  cardIds: z.array(ankiId),
  audioCount: z.number().int().nonnegative(),
});
export type MappedDeliveryItem = z.infer<typeof mappedDeliveryItemSchema>;

export const mappedDeliveryPreviewSchema = z.strictObject({
  previewId: z.uuid(),
  profile: z.string(),
  deckId: ankiId,
  deckName: z.string(),
  noteTypes: z.array(
    z.strictObject({ name: z.string(), templates: z.array(z.string()) }),
  ),
  /** Tags each new note gets; the card ID completes the av-source tag. */
  tags: z.array(z.string()),
  items: z.array(mappedDeliveryItemSchema),
});
export type MappedDeliveryPreview = z.infer<typeof mappedDeliveryPreviewSchema>;

export const mappedDeliveryResultSchema = z.strictObject({
  items: z.array(mappedDeliveryItemSchema),
});
export const mappedDeliveryStatusSchema = mappedDeliveryResultSchema;
export type MappedDeliveryRequest = z.infer<typeof mappedDeliveryRequestSchema>;

/** The note tag that lets the app find a note again after a lost reply. */
export const sourceTag = (cardId: string) => `av-source::${cardId}`;
