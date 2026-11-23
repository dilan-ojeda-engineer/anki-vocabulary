import type { MappedCard, MappedFields } from '../../shared/mapped-cards';
import type { Tone } from './StatusMessage';
import type { MappedDeliveryItem } from '../../shared/mapped-delivery';
import { textFields } from '../../shared/mappings';
import type { Mapping } from '../../shared/mappings';

/** Editor text per text field, in field order. */
export type MappedDraft = Record<string, string>;

/** The structure's text fields with their values; missing ones are empty. */
export function draftFrom(
  mapping: Mapping,
  fields: Readonly<Record<string, string>>,
): MappedFields {
  return Object.fromEntries(
    textFields(mapping).map((field) => [field.name, fields[field.name] ?? '']),
  );
}

/** Approved for exactly its current revision. */
export function isApproved(card: MappedCard): boolean {
  return (
    card.approval?.revision === card.revision &&
    card.approval.contentHash === card.contentHash
  );
}

/** A card's place in the workflow, as the list shows it. */
export function mappedStage(
  card: MappedCard,
  receipt?: MappedDeliveryItem,
): { label: string; tone: Tone } {
  if (receipt?.state === 'complete')
    return receipt.revision === card.revision
      ? { label: 'Sent', tone: 'info' }
      : { label: 'Changed after sending', tone: 'warning' };
  if (receipt?.state === 'ambiguous' || receipt?.state === 'creating')
    return { label: 'Not sure it was sent', tone: 'warning' };
  if (!card.included) return { label: 'Excluded', tone: 'info' };
  if (isApproved(card)) return { label: 'Approved', tone: 'success' };
  return { label: 'To review', tone: 'info' };
}
