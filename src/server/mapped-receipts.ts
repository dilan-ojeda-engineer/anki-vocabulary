import { z } from 'zod';
import { AnkiConnectError } from '../integrations/anki/client';
import type { MappedDeliveryItem } from '../shared/mapped-delivery';
import { MappedCardError } from './mapped-card-store';
import type { ApprovedMappedCard } from './mapped-card-store';
import { mappedCardLabel } from '../shared/mapped-cards';
import { fieldsDigest } from './mapped-payload';

const ankiId = z.string().regex(/^[1-9][0-9]*$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);

export const mappedReceiptSchema = z.strictObject({
  cardId: z.uuid(),
  label: z.string(),
  ankiProfile: z.string(),
  deckId: ankiId,
  deckName: z.string(),
  noteTypeId: ankiId,
  noteTypeName: z.string(),
  mappingId: z.uuid(),
  fingerprint: z.string(),
  revision: z.number().int().positive(),
  contentHash: z.string(),
  /** Hash of the structure's fields as written to Anki (fieldsDigest); no values are kept. */
  fieldsHash: hash,
  payloadHash: z.string(),
  state: z.enum(['creating', 'ambiguous', 'complete']),
  noteId: ankiId.nullable(),
  cardIds: z.array(ankiId),
  audioCount: z.number().int().nonnegative(),
  /** An update sent to Anki whose outcome is not confirmed yet. */
  pending: z
    .strictObject({
      updateId: z.uuid(),
      /** The note's fields and its card IDs and tags just before the update. */
      beforeHash: hash,
      identityHash: hash,
      /** The fields the update writes, by its structure. */
      afterHash: hash,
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
export type MappedReceipt = z.infer<typeof mappedReceiptSchema>;

export function toItem(receipt: MappedReceipt): MappedDeliveryItem {
  return {
    cardId: receipt.cardId,
    label: receipt.label,
    revision: receipt.revision,
    noteTypeName: receipt.noteTypeName,
    state: receipt.state,
    intent: 'omit',
    reason:
      receipt.state === 'complete'
        ? 'In Anki.'
        : 'Not sure it was sent. Prepare again to check Anki first.',
    noteId: receipt.noteId,
    cardIds: receipt.cardIds,
    audioCount: receipt.audioCount,
  };
}

export function failed(
  cardId: string,
  revision: number,
  error: unknown,
): MappedDeliveryItem {
  return {
    cardId,
    label: 'Saved card',
    revision,
    noteTypeName: '',
    state: 'failed',
    intent: 'omit',
    reason:
      error instanceof MappedCardError || error instanceof Error
        ? publicReason(error)
        : 'Delivery failed.',
    noteId: null,
    cardIds: [],
    audioCount: 0,
  };
}

/** Names a failed item after its card, as the confirmed preview showed it. */
export function named(
  shown: MappedDeliveryItem[],
  item: MappedDeliveryItem,
): MappedDeliveryItem {
  const card = shown.find((each) => each.cardId === item.cardId);
  return card
    ? { ...item, label: card.label, noteTypeName: card.noteTypeName }
    : item;
}

export function publicReason(error: Error): string {
  if (error instanceof MappedCardError) return error.message;
  if (error instanceof AnkiConnectError)
    return 'Anki did not answer. Prepare again; the app checks Anki first and never sends twice.';
  if (error.message === 'Card requires approval of its current revision.')
    return 'Approve the current revision first.';
  return 'Delivery failed. Check Anki and prepare again.';
}

export function notAttempted(
  cardId: string,
  revision: number,
): MappedDeliveryItem {
  return {
    ...failed(cardId, revision, new MappedCardError('')),
    state: 'pending',
    reason:
      'Not attempted because Anki stopped answering. Prepare again before sending.',
  };
}

/** The item for a card that has no receipt yet. */
export function itemFor(
  approved: ApprovedMappedCard,
  audioCount: number,
): MappedDeliveryItem {
  return {
    cardId: approved.card.id,
    label: mappedCardLabel(approved.mapping, approved.card.fields),
    revision: approved.card.revision,
    noteTypeName: approved.noteType.name,
    state: 'pending',
    intent: 'create',
    reason: '',
    noteId: null,
    cardIds: [],
    audioCount,
  };
}

/** A receipt for a note about to be created; saved before notes.create. */
export function newReceipt(
  approved: ApprovedMappedCard,
  destination: { profile: string; deckId: string; deckName: string },
  payload: { fields: Record<string, string>; hash: string; clips: unknown[] },
): MappedReceipt {
  const { card, mapping, noteType } = approved;
  return {
    cardId: card.id,
    label: mappedCardLabel(mapping, card.fields),
    ankiProfile: destination.profile,
    deckId: destination.deckId,
    deckName: destination.deckName,
    noteTypeId: mapping.noteTypeId,
    noteTypeName: noteType.name,
    mappingId: mapping.id,
    fingerprint: mapping.fingerprint,
    revision: card.revision,
    contentHash: card.contentHash,
    fieldsHash: fieldsDigest(payload.fields, Object.keys(payload.fields)),
    payloadHash: payload.hash,
    state: 'creating',
    noteId: null,
    cardIds: [],
    audioCount: payload.clips.length,
    updatedAt: new Date().toISOString(),
  };
}

/** Anki answered with a validation error: the note was definitely not created. */
export function refusedByAnki(error: unknown): boolean {
  return (
    error instanceof AnkiConnectError &&
    error.code === 'REMOTE' &&
    error.remoteType === 'validationFailed'
  );
}
