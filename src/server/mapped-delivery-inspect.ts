import type { AnkiConnectClient } from '../integrations/anki/client';
import type { MappedDeliveryItem } from '../shared/mapped-delivery';
import { findTagged, firstFieldTaken } from './mapped-anki-lookup';
import type { Collection, Note } from './mapped-anki-lookup';
import { itemFor, toItem } from './mapped-receipts';
import type { MappedReceipt } from './mapped-receipts';
import { fieldNames, fieldsDigest } from './mapped-payload';
import type { Payload } from './mapped-payload';
import type { ApprovedMappedCard } from './mapped-card-store';

/** What sending the card would do now, and what it would write. */
export type Inspection = {
  item: MappedDeliveryItem;
  payload: Payload;
  found: Note | null;
};

/**
 * Decides, from the receipts and Anki, whether a card is created, recorded
 * (found by its tag after an interrupted send), unchanged, or blocked.
 * Writes nothing.
 */
export async function inspectCard(
  anki: AnkiConnectClient,
  approved: ApprovedMappedCard,
  {
    receipts,
    collection,
    payloadFor,
  }: {
    receipts: readonly MappedReceipt[];
    collection: Collection;
    payloadFor: () => Promise<Payload>;
  },
): Promise<Inspection> {
  const sent = receipts.find(
    (entry) => entry.cardId === approved.card.id && entry.state === 'complete',
  );
  // An edit after sending is an update (In Anki), never a second note.
  if (sent && sent.contentHash !== approved.card.contentHash)
    return {
      item: {
        ...toItem(sent),
        state: 'blocked',
        reason: 'Already sent. Update it from In Anki instead.',
      },
      payload: { fields: {}, clips: [], hash: '' },
      found: null,
    };
  const payload = await payloadFor();
  const base = itemFor(approved, payload.clips.length);
  const receipt = receipts.find((entry) => entry.cardId === approved.card.id);
  const blocked = (reason: string): Inspection => ({
    item: { ...base, state: 'blocked', intent: 'omit', reason },
    payload,
    found: null,
  });
  if (receipt && receipt.ankiProfile !== collection.profile)
    return blocked('This card was already sent to another Anki profile.');
  if (receipt?.state === 'complete')
    return receipt.payloadHash === payload.hash
      ? {
          item: {
            ...toItem(receipt),
            intent: 'unchanged',
            reason: 'Already in Anki; nothing changed.',
          },
          payload,
          found: null,
        }
      : blocked('Already sent. Update it from In Anki instead.');
  const tagged = await findTagged(
    anki,
    {
      cardId: approved.card.id,
      noteTypeId: approved.mapping.noteTypeId,
      noteTypeName: approved.noteType.name,
    },
    collection,
  );
  if (tagged.length)
    return byTag(tagged, approved, { receipt, base, payload, blocked });
  const first = firstFieldOf(approved, payload);
  if (
    await firstFieldTaken(
      anki,
      approved.mapping.noteTypeId,
      first.value,
      collection,
    )
  )
    return blocked(
      `A note of this type in Anki already has this ${first.name}, and Anki allows only one. Change the card, approve it, and send again.`,
    );
  return {
    item: {
      ...base,
      intent: 'create',
      reason: receipt
        ? 'Not found in Anki after an interrupted send; it will be created.'
        : 'Ready to create.',
    },
    payload,
    found: null,
  };
}

/** What a tag-found note is checked against, and how to block. */
type TagCheck = {
  receipt: MappedReceipt | undefined;
  base: MappedDeliveryItem;
  payload: Payload;
  blocked: (reason: string) => Inspection;
};

/** A note carrying the card's tag: record it if it is the one this app sent. */
function byTag(
  tagged: Note[],
  approved: ApprovedMappedCard,
  { receipt, base, payload, blocked }: TagCheck,
): Inspection {
  const [found] = tagged;
  if (tagged.length > 1 || !found)
    return blocked(
      'More than one note has this card’s tag; resolve it in Anki.',
    );
  return receipt &&
    fieldsDigest(found.fields, fieldNames(approved.mapping)) ===
      receipt.fieldsHash
    ? {
        item: {
          ...base,
          intent: 'reconcile',
          reason:
            'Found in Anki by its tag; it will be recorded, not sent again.',
        },
        payload,
        found,
      }
    : blocked(
        'A note with this card’s tag already exists and differs; resolve it in Anki.',
      );
}

/** The note type's first field and the HTML this card writes there. */
function firstFieldOf(approved: ApprovedMappedCard, payload: Payload) {
  const name = approved.mapping.fields[0]?.name ?? '';
  return { name, value: payload.fields[name] ?? '' };
}

/**
 * Blocks a second new card in one send with the same first field as an
 * earlier one, since Anki would refuse it. `seen` collects the first fields.
 */
export function blockRepeatedFirstField(
  seen: Set<string>,
  approved: ApprovedMappedCard,
  inspection: Inspection,
): MappedDeliveryItem {
  if (inspection.item.intent !== 'create') return inspection.item;
  const first = firstFieldOf(approved, inspection.payload);
  // The written HTML, not Anki's stripped text: a rare markup-only difference
  // is still refused by Anki while sending and shown as failed.
  const key = `${approved.mapping.noteTypeId}\n${first.value}`;
  if (!seen.has(key)) {
    seen.add(key);
    return inspection.item;
  }
  return {
    ...inspection.item,
    state: 'blocked',
    intent: 'omit',
    reason: `Another card in this send has the same ${first.name}, and Anki allows only one. Change one of them, approve it, and send again.`,
  };
}
