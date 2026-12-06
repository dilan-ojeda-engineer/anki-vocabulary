import { randomUUID } from 'node:crypto';
import {
  AnkiConnectError,
  type AnkiConnectClient,
} from '../integrations/anki/client';
import { noteCreatedSchema } from '../integrations/anki/schemas';
import { sourceTag } from '../shared/mapped-delivery';
import type {
  MappedDeliveryItem,
  MappedDeliveryPreview,
  MappedDeliveryRequest,
} from '../shared/mapped-delivery';
import { storeMedia } from './anki-media';
import {
  findTagged,
  normalDeck,
  readCollection,
  readNote,
} from './mapped-anki-lookup';
import type { Collection, Note } from './mapped-anki-lookup';
import {
  failed,
  itemFor,
  mappedReceiptSchema,
  newReceipt,
  named,
  notAttempted,
  refusedByAnki,
  toItem,
} from './mapped-receipts';
import type { MappedReceipt } from './mapped-receipts';
import { dataRootOf, writeDatabase } from './database';
import { SerialQueue } from './serial-queue';
import {
  buildPayload,
  fieldNames,
  fieldsDigest,
  sameFields,
} from './mapped-payload';
import type { Payload } from './mapped-payload';
import type { MappedAudioService } from './mapped-audio-service';
import { MappedCardError } from './mapped-card-store';
import type { ApprovedMappedCard, MappedCardStore } from './mapped-card-store';
import {
  deleteNoteTypeReceipt,
  noteTypeNamespace,
  readNoteTypeReceipts,
  writeNoteTypeReceipt,
} from './note-type-receipt-rows';
import type { SettledUpdate } from './note-type-receipt-rows';

/** The saved receipts and the namespace that keeps media names apart. */
type Manifest = { namespace: string; receipts: MappedReceipt[] };

type Inspection = {
  item: MappedDeliveryItem;
  payload: Payload;
  found: Note | null;
};
type Preview = {
  expires: number;
  consumed: boolean;
  collection: Collection;
  request: MappedDeliveryRequest;
  deckName: string;
  hashes: Map<string, string>;
  /** The confirmed preview's items, so a failed card keeps its name. */
  items: MappedDeliveryItem[];
  result: MappedDeliveryItem[] | null;
};

/**
 * Creates notes of the owner's note types; receipts are in the database and
 * keep hashes, not field values. One note per
 * approved card, tagged anki-vocabulary and av-source::<card id>; the note
 * type is never edited. Receipts are saved per card, and an interrupted
 * creation is reconciled by tag search before any retry.
 */
export class MappedDeliveryService {
  private readonly queue = new SerialQueue();
  private readonly dataDirectory: string;
  private readonly previews = new Map<string, Preview>();

  constructor(
    directory: string,
    private readonly cards: MappedCardStore,
    private readonly audio: MappedAudioService,
    private readonly anki: AnkiConnectClient,
  ) {
    this.dataDirectory = dataRootOf(directory);
  }

  /** Runs work while no delivery runs, so receipts change one at a time. */
  exclusive<T>(work: () => Promise<T>): Promise<T> {
    return this.queue.run(work);
  }

  /** What the card would write to Anki now, with its media file names. */
  async payloadFor(
    approved: ApprovedMappedCard,
    manifest?: Manifest,
  ): Promise<Payload> {
    const { namespace } = manifest ?? (await this.manifest());
    return buildPayload(
      approved,
      await this.audio.deliveryClips(approved),
      namespace,
    );
  }

  /**
   * Replaces a card's receipt; call inside exclusive(). `settled` records how
   * an earlier unconfirmed update ended.
   */
  async saveReceipt(receipt: MappedReceipt, settled?: SettledUpdate) {
    await this.save(receipt, settled);
  }

  async receipts(): Promise<readonly MappedReceipt[]> {
    return (await this.manifest()).receipts;
  }

  async status(): Promise<{ items: MappedDeliveryItem[] }> {
    return { items: (await this.receipts()).map(toItem) };
  }

  /** Checks every card against Anki and the receipts. Writes nothing. */
  async prepare(
    request: MappedDeliveryRequest,
  ): Promise<MappedDeliveryPreview> {
    return this.queue.run(async () => {
      const collection = await readCollection(this.anki);
      const deck = await normalDeck(this.anki, collection, request.deckId);
      const manifest = await this.manifest();
      const hashes = new Map<string, string>();
      const noteTypes = new Map<string, string[]>();
      const items: MappedDeliveryItem[] = [];
      for (const ref of request.cards) {
        const checked = await this.checked(ref, async (approved) => {
          noteTypes.set(approved.noteType.name, approved.mapping.templates);
          const inspection = await this.inspect(approved, manifest, collection);
          hashes.set(ref.id, inspection.payload.hash);
          return inspection.item;
        });
        items.push(checked);
      }
      this.dropExpired();
      const previewId = randomUUID();
      this.previews.set(previewId, {
        expires: Date.now() + 300_000,
        consumed: false,
        collection,
        request,
        deckName: deck.name,
        hashes,
        items,
        result: null,
      });
      return {
        previewId,
        profile: collection.profile,
        deckId: deck.id,
        deckName: deck.name,
        noteTypes: [...noteTypes].map(([name, templates]) => ({
          name,
          templates,
        })),
        tags: ['anki-vocabulary', sourceTag('<card id>')],
        items,
      };
    });
  }

  /** Sends a confirmed preview once; sending it again returns the same result. */
  async send(previewId: string): Promise<{ items: MappedDeliveryItem[] }> {
    return this.queue.run(async () => {
      const preview = this.previews.get(previewId);
      if (!preview || preview.expires < Date.now())
        throw new MappedCardError('Delivery preview expired; prepare again.');
      if (preview.result) return { items: preview.result };
      if (preview.consumed)
        throw new MappedCardError('This delivery is already running.');
      preview.consumed = true;
      const items: MappedDeliveryItem[] = [];
      let stopped = false;
      for (const ref of preview.request.cards) {
        if (stopped) {
          items.push(named(preview.items, notAttempted(ref.id, ref.revision)));
          continue;
        }
        try {
          items.push(await this.sendCard(preview, ref));
        } catch (error) {
          items.push(named(preview.items, failed(ref.id, ref.revision, error)));
          stopped = error instanceof AnkiConnectError;
        }
      }
      preview.result = items;
      return { items };
    });
  }

  private async sendCard(
    preview: Preview,
    ref: MappedDeliveryRequest['cards'][number],
  ): Promise<MappedDeliveryItem> {
    return this.cards.withApprovedCard(ref.id, ref, async (approved) => {
      const { collection } = preview;
      await normalDeck(this.anki, collection, preview.request.deckId);
      const manifest = await this.manifest();
      const inspection = await this.inspect(approved, manifest, collection);
      if (inspection.payload.hash !== preview.hashes.get(ref.id))
        throw new MappedCardError(
          'The card or its audio changed; prepare and confirm again.',
        );
      const receipt = newReceipt(
        approved,
        {
          profile: collection.profile,
          deckId: preview.request.deckId,
          deckName: preview.deckName,
        },
        inspection.payload,
      );
      if (inspection.item.intent === 'reconcile' && inspection.found)
        return this.adopt(receipt, inspection.found);
      if (inspection.item.intent !== 'create') return inspection.item;
      return this.create(receipt, inspection.payload, collection);
    });
  }

  private async create(
    receipt: MappedReceipt,
    payload: Payload,
    collection: Collection,
  ): Promise<MappedDeliveryItem> {
    for (const clip of payload.clips)
      await storeMedia(this.anki, clip, collection.session);
    // Reconcile again immediately before creating; never a blind retry.
    if ((await findTagged(this.anki, receipt, collection)).length)
      throw new MappedCardError(
        'A note with this card’s tag appeared in Anki; prepare again to reconcile.',
      );
    await this.save({ ...receipt, state: 'creating' });
    try {
      const created = await this.anki.call(
        'notes.create',
        {
          noteType: { id: receipt.noteTypeId },
          deck: { id: receipt.deckId },
          fields: payload.fields,
          tags: ['anki-vocabulary', sourceTag(receipt.cardId)],
          session: collection.session,
        },
        noteCreatedSchema,
        true,
      );
      const note = await readNote(this.anki, created.noteId, collection);
      if (!sameFields(note, payload.fields))
        throw new MappedCardError('Created note could not be verified.');
      const done: MappedReceipt = {
        ...receipt,
        state: 'complete',
        noteId: created.noteId,
        cardIds: created.cardIds,
      };
      await this.save(done);
      return {
        ...toItem(done),
        intent: 'create',
        reason: 'Created and verified in Anki.',
      };
    } catch (error) {
      if (refusedByAnki(error)) {
        // Anki rejected the note outright, so nothing was created.
        await this.forget(receipt.cardId);
        throw new MappedCardError(
          'Anki refused this note. Another note of this type may already have the same first field. Change the card, approve it, and send again.',
        );
      }
      const ambiguous: MappedReceipt = { ...receipt, state: 'ambiguous' };
      await this.save(ambiguous);
      return {
        ...toItem(ambiguous),
        intent: 'omit',
        reason:
          'Not sure the note was created. Prepare again; the app checks Anki by the card’s tag first and never sends twice.',
      };
    }
  }

  private async adopt(
    receipt: MappedReceipt,
    note: Note,
  ): Promise<MappedDeliveryItem> {
    const done: MappedReceipt = {
      ...receipt,
      state: 'complete',
      noteId: note.id,
      cardIds: note.cardIds,
    };
    await this.save(done);
    return {
      ...toItem(done),
      intent: 'reconcile',
      reason: 'Found in Anki by its tag after an interrupted send; recorded.',
    };
  }

  /** What sending this card would do now, by its receipt and its tag in Anki. */
  private async inspect(
    approved: ApprovedMappedCard,
    manifest: Manifest,
    collection: Collection,
  ): Promise<Inspection> {
    const sent = manifest.receipts.find(
      (entry) =>
        entry.cardId === approved.card.id && entry.state === 'complete',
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
    const payload = await this.payloadFor(approved, manifest);
    const base = itemFor(approved, payload.clips.length);
    const receipt = manifest.receipts.find(
      (entry) => entry.cardId === approved.card.id,
    );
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
      this.anki,
      {
        cardId: approved.card.id,
        noteTypeId: approved.mapping.noteTypeId,
        noteTypeName: approved.noteType.name,
      },
      collection,
    );
    if (tagged.length > 1)
      return blocked(
        'More than one note has this card’s tag; resolve it in Anki.',
      );
    const [found] = tagged;
    if (found)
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

  private async checked(
    ref: MappedDeliveryRequest['cards'][number],
    work: (approved: ApprovedMappedCard) => Promise<MappedDeliveryItem>,
  ): Promise<MappedDeliveryItem> {
    try {
      return await this.cards.withApprovedCard(ref.id, ref, work);
    } catch (error) {
      if (error instanceof AnkiConnectError) throw error;
      return { ...failed(ref.id, ref.revision, error), state: 'blocked' };
    }
  }

  private dropExpired() {
    for (const [id, preview] of this.previews)
      if (preview.expires < Date.now()) this.previews.delete(id);
  }

  /** The namespace is saved on first use, so media file names stay stable. */
  private async manifest(): Promise<Manifest> {
    return writeDatabase(this.dataDirectory, (db) => ({
      namespace: noteTypeNamespace(db),
      receipts: readNoteTypeReceipts(db),
    }));
  }

  private async forget(cardId: string) {
    writeDatabase(this.dataDirectory, (db) =>
      deleteNoteTypeReceipt(db, cardId),
    );
  }

  private async save(receipt: MappedReceipt, settled?: SettledUpdate) {
    const updated = mappedReceiptSchema.parse({
      ...receipt,
      updatedAt: new Date().toISOString(),
    });
    writeDatabase(this.dataDirectory, (db) =>
      writeNoteTypeReceipt(db, updated, settled),
    );
  }
}
