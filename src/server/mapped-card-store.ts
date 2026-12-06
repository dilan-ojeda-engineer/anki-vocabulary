import { randomUUID } from 'node:crypto';
import {
  mappedWorkspaceSchema,
  missingRequired,
  readMappedFields,
} from '../shared/mapped-cards';
import type {
  MappedCard,
  MappedCardUpdate,
  MappedFields,
  MappedImportRequest,
  MappedWorkspace,
} from '../shared/mapped-cards';
import type { ImportPreview } from '../shared/card-import';
import { textFields } from '../shared/mappings';
import type { Mapping } from '../shared/mappings';
import { withDatabase, writeDatabase } from './database';
import { clearableCardIds, clearCards } from './card-rows';
import { SerialQueue } from './serial-queue';
import {
  readNoteTypeCards,
  removeNoteTypeCard,
  writeNoteTypeCards,
} from './note-type-card-rows';
import { ankiFieldValues, makesACard, mappedContentHash } from './mapped-anki';
import { mappedImportItems } from './mapped-import';
import type { MappedImportItem } from './mapped-import';
import type { MappingService } from './mapping-service';
import type { NoteTypeDetail } from './note-type-service';

export class MappedCardError extends Error {
  constructor(
    message: string,
    readonly code: 'blocked' | 'stale' | 'not-found' = 'blocked',
  ) {
    super(message);
    this.name = 'MappedCardError';
  }
}

export type ApprovedMappedCard = {
  card: MappedCard;
  mapping: Mapping;
  noteType: NoteTypeDetail;
};

/** The first field's value identifies the card's note in Anki. */
function firstFieldValue(mapping: Mapping, fields: MappedFields): string {
  return fields[mapping.fields[0]!.name]?.trim() ?? '';
}

/** The card's values converted to another mapping's fields, by field name. */
function carryOver(target: Mapping, fields: MappedFields): MappedFields {
  return Object.fromEntries(
    textFields(target).map((field) => [field.name, fields[field.name] ?? '']),
  );
}

/**
 * Cards of the owner's note types, kept in the database. The approval
 * authority for them: approval covers the exact revision, mapping, and
 * fingerprint, and any edit clears it.
 */
export class MappedCardStore {
  private readonly queue = new SerialQueue();

  constructor(
    private readonly directory: string,
    private readonly mappings: MappingService,
  ) {}

  /** Reads and verifies every card; a mismatch fails closed. */
  async read(): Promise<MappedWorkspace> {
    const workspace = withDatabase(this.directory, readNoteTypeCards);
    const { mappings } = await this.mappings.list();
    const ids = new Set<string>();
    for (const card of workspace.cards) {
      const mapping = mappings.find((item) => item.id === card.mappingId);
      if (!mapping) throw new Error('Saved card points at a missing mapping.');
      if (card.contentHash !== mappedContentHash(mapping, card.fields))
        throw new Error('Saved card content hash does not match.');
      if (
        card.approval &&
        (card.approval.revision !== card.revision ||
          card.approval.contentHash !== card.contentHash ||
          !card.included)
      )
        throw new Error('Saved card approval does not match its revision.');
      if (ids.has(card.id)) throw new Error('Duplicate saved card identity.');
      ids.add(card.id);
    }
    return workspace;
  }

  /** Checks cards in any input format against a current mapping. Writes nothing. */
  async previewImport(input: MappedImportRequest): Promise<ImportPreview> {
    const { mapping } = await this.mappings.requireCurrent(input.mappingId);
    let items: MappedImportItem[];
    try {
      items = mappedImportItems(
        input.format,
        input.text,
        // All fields, so a sound field's heading or column gets its own clear message.
        mapping.fields.map((field) => field.name),
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'The text could not be read.';
      return {
        entries: [
          {
            index: 1,
            originalText: input.text,
            fields: null,
            issues: [{ path: '', message }],
          },
        ],
      };
    }
    return {
      entries: items.map((item, at) => {
        const read = item.error
          ? { fields: null, issues: [item.error] }
          : readMappedFields(mapping, item.input);
        const issues = read.fields
          ? missingRequired(mapping, read.fields)
          : read.issues;
        return {
          index: at + 1,
          originalText: item.originalText,
          fields: issues.length ? null : read.fields,
          issues: issues.map((message) => ({ path: '', message })),
        };
      }),
    };
  }

  async add(
    input: MappedImportRequest,
    selected: readonly number[],
  ): Promise<MappedWorkspace> {
    const preview = await this.previewImport(input);
    const { mapping } = await this.mappings.requireCurrent(input.mappingId);
    const chosen = new Set(selected);
    const added = preview.entries.filter((entry) => chosen.has(entry.index));
    if (
      chosen.size !== selected.length ||
      added.length !== selected.length ||
      added.some((entry) => !entry.fields)
    )
      throw new MappedCardError('Only valid entries can be saved.');
    return this.change((cards) => {
      const now = new Date().toISOString();
      return [
        ...cards,
        ...added.map((entry) => {
          const fields = entry.fields as MappedFields;
          return {
            id: randomUUID(),
            profileVersion: 'mapped-1' as const,
            mappingId: mapping.id,
            originalText: entry.originalText,
            fields,
            included: true,
            revision: 1,
            contentHash: mappedContentHash(mapping, fields),
            approval: null,
            audioSelection: null,
            importedAt: now,
          };
        }),
      ];
    });
  }

  /** Saves edits as a new revision; any content change clears approval. */
  async update(id: string, input: MappedCardUpdate): Promise<MappedWorkspace> {
    const mapping = await this.cardMapping(id);
    const read = readMappedFields(mapping, input.fields);
    if (!read.fields) throw new MappedCardError(read.issues.join(' '));
    const fields = read.fields;
    return this.changeCard(id, input.expectedRevision, (card) => {
      if (
        mappedContentHash(mapping, fields) === card.contentHash &&
        input.included === card.included
      )
        return card;
      return {
        ...card,
        fields,
        included: input.included,
        revision: card.revision + 1,
        contentHash: mappedContentHash(mapping, fields),
        approval: null,
        audioSelection: null,
      };
    });
  }

  /**
   * Approves the exact revision, only with a current mapping, no empty
   * required field, and at least one template front that has content.
   */
  async approve(
    id: string,
    input: { expectedRevision: number; expectedContentHash: string },
  ): Promise<MappedWorkspace> {
    const mapping = await this.cardMapping(id);
    const { noteType } = await this.mappings.requireCurrent(mapping.id);
    return this.changeCard(id, input.expectedRevision, (card) => {
      if (card.contentHash !== input.expectedContentHash)
        throw new MappedCardError('Stale card revision.', 'stale');
      if (!card.included)
        throw new MappedCardError('Excluded cards cannot be approved.');
      const missing = missingRequired(mapping, card.fields);
      if (missing.length) throw new MappedCardError(missing.join(' '));
      if (!makesACard(noteType, ankiFieldValues(mapping, card.fields)))
        throw new MappedCardError(
          'No card template front has content with these values, so Anki would make no card.',
        );
      if (card.approval) return card;
      return {
        ...card,
        approval: {
          revision: card.revision,
          contentHash: card.contentHash,
          approvedAt: new Date().toISOString(),
        },
      };
    });
  }

  /**
   * Runs work for an approved card whose revision and hash are as expected
   * and whose mapping is current. Audio and delivery run inside this.
   */
  async withApprovedCard<T>(
    id: string,
    expected: { revision: number; contentHash: string },
    action: (approved: ApprovedMappedCard) => Promise<T> | T,
  ): Promise<T> {
    return this.queue.run(async () => {
      const card = await this.find(id);
      if (
        card.revision !== expected.revision ||
        card.contentHash !== expected.contentHash
      )
        throw new MappedCardError('Stale card revision.', 'stale');
      const { mapping, noteType } = await this.mappings.requireCurrent(
        card.mappingId,
      );
      if (
        !card.included ||
        card.approval?.revision !== card.revision ||
        card.approval.contentHash !== card.contentHash ||
        card.contentHash !== mappedContentHash(mapping, card.fields)
      )
        throw new MappedCardError(
          'Card requires approval of its current revision.',
        );
      return action({ card, mapping, noteType });
    });
  }

  /**
   * Deletes the card from the app, for the expected revision only. Anki is
   * not touched; a sent card's receipt stays so its note is never sent twice.
   */
  async remove(id: string, expectedRevision: number): Promise<MappedWorkspace> {
    return this.queue.run(async () => {
      const current = await this.read();
      const card = current.cards.find((item) => item.id === id);
      if (!card) throw new MappedCardError('Card not found.', 'not-found');
      if (card.revision !== expectedRevision)
        throw new MappedCardError('Stale card revision.', 'stale');
      const removed = writeDatabase(this.directory, (db) =>
        removeNoteTypeCard(db, id),
      );
      if (!removed)
        throw new MappedCardError(
          'This card is being sent or its note is being updated in Anki. Finish that first, then delete it.',
        );
      return {
        ...current,
        cards: current.cards.filter((item) => item.id !== id),
      };
    });
  }

  /** How many cards Clear sent cards would remove now. */
  clearableCount(): number {
    return withDatabase(this.directory, (db) => clearableCardIds(db).length);
  }

  /**
   * Clear sent cards: removes every card sent exactly as it is, as Delete card
   * does. Receipts stay, so a cleared card is never sent again; Anki is untouched.
   * Run it with sending paused, so a card being sent is not cleared.
   */
  async clearSent(): Promise<number> {
    return this.queue.run(async () =>
      writeDatabase(this.directory, (db) => {
        const ids = clearableCardIds(db);
        clearCards(db, ids);
        return ids.length;
      }),
    );
  }

  /** Moves cards from a stale mapping to the note type's new one; approval is cleared. */
  async move(fromMappingId: string, toMappingId: string) {
    const from = await this.mappings.get(fromMappingId);
    const { mapping: to } = await this.mappings.requireCurrent(toMappingId);
    if (
      from.id === to.id ||
      from.ankiProfile !== to.ankiProfile ||
      from.noteTypeId !== to.noteTypeId
    )
      throw new MappedCardError(
        'Cards can only move to a newer structure of the same note type.',
      );
    return this.change((cards) =>
      cards.map((card) => {
        if (card.mappingId !== from.id) return card;
        const fields = carryOver(to, card.fields);
        return {
          ...card,
          mappingId: to.id,
          fields,
          revision: card.revision + 1,
          contentHash: mappedContentHash(to, fields),
          approval: null,
          audioSelection: null,
        };
      }),
    );
  }

  /** Saves a new audio selection, bound to the approved revision. */
  async saveAudioSelection(
    id: string,
    expected: { revision: number; contentHash: string },
    placementIds: readonly string[],
  ): Promise<MappedWorkspace> {
    return this.changeCard(id, expected.revision, (card) => {
      if (card.contentHash !== expected.contentHash)
        throw new MappedCardError('Stale card revision.', 'stale');
      return {
        ...card,
        audioSelection: {
          revision: card.revision,
          contentHash: card.contentHash,
          placementIds: [...placementIds],
        },
      };
    });
  }

  async card(id: string): Promise<{ card: MappedCard; mapping: Mapping }> {
    const card = await this.find(id);
    return { card, mapping: await this.mappings.get(card.mappingId) };
  }

  private async find(id: string): Promise<MappedCard> {
    const card = (await this.read()).cards.find((item) => item.id === id);
    if (!card) throw new MappedCardError('Card not found.', 'not-found');
    return card;
  }

  private async cardMapping(id: string): Promise<Mapping> {
    return (await this.card(id)).mapping;
  }

  private async changeCard(
    id: string,
    expectedRevision: number,
    edit: (card: MappedCard) => MappedCard,
  ): Promise<MappedWorkspace> {
    return this.change((cards) => {
      const card = cards.find((item) => item.id === id);
      if (!card) throw new MappedCardError('Card not found.', 'not-found');
      if (card.revision !== expectedRevision)
        throw new MappedCardError('Stale card revision.', 'stale');
      return cards.map((item) => (item.id === id ? edit(item) : item));
    });
  }

  private async change(
    edit: (cards: MappedCard[]) => MappedCard[],
  ): Promise<MappedWorkspace> {
    return this.queue.run(async () => {
      const current = await this.read();
      const cards = edit(current.cards);
      const changed = cards.filter((card) => !current.cards.includes(card));
      if (!changed.length) return current;
      const { mappings } = await this.mappings.list();
      const next = mappedWorkspaceSchema.parse({ version: 1, cards });
      writeDatabase(this.directory, (db) =>
        writeNoteTypeCards(
          db,
          changed.map((card) => {
            const mapping = mappings.find((item) => item.id === card.mappingId);
            if (!mapping)
              throw new Error('Card points at a missing structure.');
            return { card, target: firstFieldValue(mapping, card.fields) };
          }),
        ),
      );
      return next;
    });
  }
}
