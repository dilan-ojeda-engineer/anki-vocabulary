import { randomUUID } from 'node:crypto';
import type { AnkiConnectClient } from '../integrations/anki/client';
import { noteSchema } from '../integrations/anki/schemas';
import { sourceTag } from '../shared/mapped-delivery';
import type {
  MappedNote,
  MappedUpdatePreview,
  MappedUpdateResult,
} from '../shared/mapped-update';
import type { MappedCard } from '../shared/mapped-cards';
import { storeMedia } from './anki-media';
import { readCollection, readNote } from './mapped-anki-lookup';
import type { Collection, Note } from './mapped-anki-lookup';
import { MappedCardError } from './mapped-card-store';
import type { ApprovedMappedCard, MappedCardStore } from './mapped-card-store';
import type { MappedDeliveryService } from './mapped-delivery-service';
import { digest } from './digest';
import { fieldNames, fieldsDigest, sameFields } from './mapped-payload';
import type { Payload } from './mapped-payload';
import type { MappedReceipt } from './mapped-receipts';
import type { MappingService } from './mapping-service';

const isApprovedCard = (card: MappedCard) =>
  card.included &&
  card.approval?.revision === card.revision &&
  card.approval.contentHash === card.contentHash;

type Inspected = {
  note: MappedNote;
  anki: Note | null;
  payload: Payload | null;
  approved: ApprovedMappedCard | null;
};
type Preview = {
  expires: number;
  cardId: string;
  revision: number;
  contentHash: string;
  payloadHash: string;
};

/**
 * Updates delivered notes of mapped note types in place, from their saved,
 * approved cards. Identity is the receipt's note ID and note type; the
 * av-source tag is not needed and never re-added. Notes edited in Anki are
 * never overwritten, and notes and cards are never deleted or recreated.
 */
export class MappedUpdateService {
  private readonly previews = new Map<string, Preview>();

  constructor(
    private readonly cards: MappedCardStore,
    private readonly mappings: MappingService,
    private readonly delivery: MappedDeliveryService,
    private readonly anki: AnkiConnectClient,
  ) {}

  /** Delivered notes of this profile with what an update would do. */
  async list(): Promise<{ notes: MappedNote[] }> {
    return this.delivery.exclusive(async () => {
      const collection = await readCollection(this.anki);
      const notes: MappedNote[] = [];
      for (const receipt of await this.delivery.receipts())
        if (
          receipt.state === 'complete' &&
          receipt.ankiProfile === collection.profile
        )
          notes.push((await this.inspect(receipt, collection)).note);
      return { notes };
    });
  }

  async prepare(cardId: string): Promise<MappedUpdatePreview> {
    return this.delivery.exclusive(async () => {
      const collection = await readCollection(this.anki);
      const { note, anki, payload, approved } = await this.inspect(
        await this.receiptOf(cardId),
        collection,
      );
      if (note.state !== 'ready' || !anki || !payload || !approved)
        throw new MappedCardError(note.reason);
      const changes = Object.entries(payload.fields).flatMap(
        ([field, next]) => {
          const current = anki.fields[field] ?? '';
          return current === next ? [] : [{ field, current, next }];
        },
      );
      const previewId = randomUUID();
      this.previews.set(previewId, {
        expires: Date.now() + 300_000,
        cardId,
        revision: approved.card.revision,
        contentHash: approved.card.contentHash,
        payloadHash: payload.hash,
      });
      return {
        previewId,
        cardId,
        label: note.label,
        noteId: note.noteId,
        changes,
        newClips: payload.clips.filter(
          (clip) => !anki.fields[clip.audioField]?.includes(clip.filename),
        ).length,
      };
    });
  }

  async send(previewId: string): Promise<MappedUpdateResult> {
    return this.delivery.exclusive(async () => {
      const preview = this.previews.get(previewId);
      if (!preview || preview.expires < Date.now())
        throw new MappedCardError('Update preview expired; prepare it again.');
      this.previews.delete(previewId);
      const collection = await readCollection(this.anki);
      const receipt = await this.receiptOf(preview.cardId);
      const { note, anki, payload, approved } = await this.inspect(
        receipt,
        collection,
      );
      if (
        note.state !== 'ready' ||
        !anki ||
        !payload ||
        !approved ||
        payload.hash !== preview.payloadHash ||
        approved.card.revision !== preview.revision
      )
        throw new MappedCardError(
          'The card, its audio, or the note changed; prepare the update again.',
        );
      return this.apply(receipt, { approved, payload, anki }, collection);
    });
  }

  private async apply(
    receipt: MappedReceipt,
    {
      approved,
      payload,
      anki,
    }: { approved: ApprovedMappedCard; payload: Payload; anki: Note },
    collection: Collection,
  ): Promise<MappedUpdateResult> {
    const noteId = receipt.noteId!;
    const fields = payload.fields;
    for (const clip of payload.clips)
      await storeMedia(this.anki, clip, collection.session);
    const pending: NonNullable<MappedReceipt['pending']> = {
      updateId: randomUUID(),
      // The note matched the receipt when this update was prepared.
      beforeHash: receipt.fieldsHash,
      identityHash: digest({ cardIds: anki.cardIds, tags: anki.tags }),
      afterHash: fieldsDigest(fields, fieldNames(approved.mapping)),
      payloadHash: payload.hash,
      revision: approved.card.revision,
      contentHash: approved.card.contentHash,
      mappingId: approved.mapping.id,
      fingerprint: approved.mapping.fingerprint,
      audioCount: payload.clips.length,
    };
    await this.delivery.saveReceipt({ ...receipt, pending });
    try {
      await this.anki.call(
        'notes.update',
        { id: noteId, patch: { fields }, session: collection.session },
        noteSchema,
        true,
      );
      const after = await readNote(this.anki, noteId, collection);
      if (!sameFields(after, fields))
        throw new MappedCardError('The update could not be verified.');
      await this.delivery.saveReceipt(finalized(receipt, pending), {
        updateId: pending.updateId,
        state: 'complete',
      });
      return {
        cardId: receipt.cardId,
        noteId,
        state: 'complete',
        reason:
          'Updated in place in Anki; its cards and review history are unchanged.',
      };
    } catch {
      return {
        cardId: receipt.cardId,
        noteId,
        state: 'unsure',
        reason:
          'Not sure the update was applied. Load the notes again; the app checks the note before anything else.',
      };
    }
  }

  /** Rechecks the note in Anki against its receipt, then the card behind it. */
  private async inspect(
    receipt: MappedReceipt,
    collection: Collection,
  ): Promise<Inspected> {
    const base: MappedNote = {
      cardId: receipt.cardId,
      label: receipt.label,
      noteTypeName: receipt.noteTypeName,
      deckName: receipt.deckName,
      noteId: receipt.noteId!,
      cardIds: receipt.cardIds,
      state: 'up-to-date',
      reason: '',
      tagMissing: false,
    };
    const result = (
      state: MappedNote['state'],
      reason: string,
      extra: Partial<Inspected> = {},
    ): Inspected => ({
      anki: null,
      payload: null,
      approved: null,
      ...extra,
      note: { ...base, ...(extra.note ?? {}), state, reason },
    });
    let anki: Note;
    try {
      anki = await readNote(this.anki, receipt.noteId!, collection);
    } catch {
      return result('missing', 'This note was not found in Anki.');
    }
    if (anki.noteType.id !== receipt.noteTypeId)
      return result('missing', 'This note’s note type changed in Anki.');
    const sent = await this.settle(receipt, anki);
    if (!sent)
      return result(
        'unsure',
        'This note matches neither what was sent nor the last update. Check it in Anki.',
      );
    const note = {
      ...base,
      tagMissing: !anki.tags.includes(sourceTag(receipt.cardId)),
    };
    if (!(await this.matches(anki, sent.mappingId, sent.fieldsHash)))
      return result(
        'edited',
        'This note was edited in Anki. Updating is blocked so your edit isn’t overwritten.',
        { note },
      );
    return this.checkCard(sent, note, anki);
  }

  /** The saved card, or null once Delete card removed it from the app. */
  private async savedCard(cardId: string): Promise<MappedCard | null> {
    try {
      return (await this.cards.card(cardId)).card;
    } catch (error) {
      if (error instanceof MappedCardError && error.code === 'not-found')
        return null;
      throw error;
    }
  }

  /** What the card would change, if it is approved with a current mapping. */
  private async checkCard(
    receipt: MappedReceipt,
    note: MappedNote,
    anki: Note,
  ): Promise<Inspected> {
    const done = (state: MappedNote['state'], reason: string, more = {}) => ({
      note: { ...note, state, reason },
      anki,
      payload: null,
      approved: null,
      ...more,
    });
    const card = await this.savedCard(receipt.cardId);
    // Delete card keeps the receipt; the note stays listed but can't be updated.
    if (!card)
      return done(
        'up-to-date',
        'Deleted from the app; the note in Anki is unchanged.',
      );
    try {
      await this.mappings.requireCurrent(card.mappingId);
    } catch {
      return done(
        'stale',
        'The note type changed. Save its structure again and move the card to it to update this note.',
      );
    }
    if (!isApprovedCard(card))
      return card.contentHash === receipt.contentHash
        ? done('up-to-date', 'Matches what the app sent.')
        : done(
            'needs-approval',
            'The card changed; approve its new revision to update the note.',
          );
    try {
      return await this.cards.withApprovedCard(
        card.id,
        card,
        async (approved) => {
          const payload = await this.delivery.payloadFor(approved);
          // Only managed fields are written, so only they count as a change.
          const changed = !sameFields(anki, payload.fields);
          return changed
            ? done('ready', 'Ready to update in place.', { payload, approved })
            : done('up-to-date', 'Matches what the app sent.');
        },
      );
    } catch (error) {
      return done(
        'needs-approval',
        error instanceof MappedCardError
          ? error.message
          : 'The card is not ready.',
      );
    }
  }

  /**
   * Resolves an update whose reply was lost: the note shows either the update
   * (recorded now) or the previous values (dropped). Anything else is unsure.
   */
  private async settle(
    receipt: MappedReceipt,
    anki: Note,
  ): Promise<MappedReceipt | null> {
    const { pending } = receipt;
    if (!pending) return receipt;
    if (await this.matches(anki, pending.mappingId, pending.afterHash)) {
      const done = finalized(receipt, pending);
      await this.delivery.saveReceipt(done, {
        updateId: pending.updateId,
        state: 'complete',
      });
      return done;
    }
    if (!(await this.matches(anki, receipt.mappingId, receipt.fieldsHash)))
      return null;
    const cleared = { ...receipt };
    delete cleared.pending;
    await this.delivery.saveReceipt(cleared, {
      updateId: pending.updateId,
      state: 'not-applied',
    });
    return cleared;
  }

  /** True when the note's fields, as the structure lists them, have this hash. */
  private async matches(anki: Note, structureId: string, hash: string) {
    const structure = await this.mappings.get(structureId);
    return fieldsDigest(anki.fields, fieldNames(structure)) === hash;
  }

  private async receiptOf(cardId: string): Promise<MappedReceipt> {
    const receipt = (await this.delivery.receipts()).find(
      (entry) => entry.cardId === cardId && entry.state === 'complete',
    );
    if (!receipt?.noteId)
      throw new MappedCardError('This card has no note in Anki yet.');
    return receipt;
  }
}

function finalized(
  receipt: MappedReceipt,
  pending: NonNullable<MappedReceipt['pending']>,
): MappedReceipt {
  const next: MappedReceipt = {
    ...receipt,
    fieldsHash: pending.afterHash,
    payloadHash: pending.payloadHash,
    revision: pending.revision,
    contentHash: pending.contentHash,
    mappingId: pending.mappingId,
    fingerprint: pending.fingerprint,
    audioCount: pending.audioCount,
  };
  delete next.pending;
  return next;
}
