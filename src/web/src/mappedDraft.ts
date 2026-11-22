import { managedFields } from '../../shared/mapped-cards';
import type { MappedCard, MappedFields } from '../../shared/mapped-cards';
import type { Tone } from './StatusMessage';
import type { MappedDeliveryItem } from '../../shared/mapped-delivery';
import type { Mapping } from '../../shared/mappings';

/** Editor text per managed field; lists are one entry per line. */
export type MappedDraft = Record<string, string>;

export const isListRole = (role: string) =>
  role === 'list' || role === 'example';

export function draftFrom(mapping: Mapping, fields: MappedFields): MappedDraft {
  return Object.fromEntries(
    managedFields(mapping).map((field) => {
      const value = fields[field.name] ?? '';
      return [field.name, Array.isArray(value) ? value.join('\n') : value];
    }),
  );
}

/** The draft as values to save: list fields split into entries. */
export function fieldsFrom(mapping: Mapping, draft: MappedDraft): MappedFields {
  return Object.fromEntries(
    managedFields(mapping).map((field) => {
      const text = draft[field.name] ?? '';
      return [field.name, isListRole(field.role) ? text.split('\n') : text];
    }),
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
