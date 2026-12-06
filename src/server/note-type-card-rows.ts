import { mappedWorkspaceSchema } from '../shared/mapped-cards';
import type { MappedCard, MappedWorkspace } from '../shared/mapped-cards';
import {
  clearCards,
  nextPosition,
  readApproval,
  readSelection,
  writeApproval,
  writeSelection,
} from './card-rows';
import { flag } from './database';
import type { Database } from './database';

/** Cards of the owner's note types, in list order; a malformed row fails closed. */
export function readNoteTypeCards(db: Database): MappedWorkspace {
  const cards = db
    .prepare(
      `SELECT * FROM cards WHERE kind = 'note-type' AND cleared_at IS NULL
       ORDER BY position`,
    )
    .all() as Record<string, unknown>[];
  const values = db.prepare(
    `SELECT field_name, value FROM card_field_values
     WHERE card_id = ? AND version = 'current' ORDER BY rowid`,
  );
  return mappedWorkspaceSchema.parse({
    version: 1,
    cards: cards.map((card) => {
      const id = String(card.id);
      const rows = values.all(id) as { field_name: string; value: string }[];
      return {
        id,
        profileVersion: card.format_version,
        mappingId: card.structure_id,
        originalText: card.original_text,
        fields: Object.fromEntries(
          rows.map((row) => [row.field_name, row.value]),
        ),
        included: card.included === 1,
        revision: card.revision,
        contentHash: card.content_hash,
        approval: readApproval(db, id),
        audioSelection: readSelection(db, id),
        importedAt: card.imported_at,
      };
    }),
  });
}

/**
 * Saves the given cards (new or changed). `target` is the first field's
 * value, which identifies the card's note in Anki.
 */
export function writeNoteTypeCards(
  db: Database,
  cards: readonly { card: MappedCard; target: string }[],
) {
  const upsert = db.prepare(
    `INSERT INTO cards (id, kind, structure_id, format_version, position, target,
       original_text, included, revision, content_hash, imported_at, cleared_at)
     VALUES (?, 'note-type', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
     ON CONFLICT (id) DO UPDATE SET structure_id = excluded.structure_id,
       target = excluded.target, included = excluded.included,
       revision = excluded.revision, content_hash = excluded.content_hash`,
  );
  const insertValue = db.prepare(
    `INSERT INTO card_field_values (card_id, version, field_name, item, value)
     VALUES (?, 'current', ?, 0, ?)`,
  );
  for (const { card, target } of cards) {
    upsert.run(
      card.id,
      card.mappingId,
      card.profileVersion,
      nextPosition(db),
      target,
      card.originalText,
      flag(card.included),
      card.revision,
      card.contentHash,
      card.importedAt,
    );
    db.prepare('DELETE FROM card_field_values WHERE card_id = ?').run(card.id);
    for (const [name, value] of Object.entries(card.fields))
      insertValue.run(card.id, name, value);
    writeApproval(db, card);
    writeSelection(db, card);
  }
}

/**
 * Deletes a card's content: field values, approval, audio choice, clips, and
 * audio files no other clip uses. A card with a delivery receipt keeps its
 * row (first field, revision, hash), as Clear sent cards does, so its note is
 * never sent twice; any other card's row goes too. Returns false, changing
 * nothing, while the card is being sent or its note is being updated.
 */
export function removeNoteTypeCard(db: Database, id: string): boolean {
  const busy = db
    .prepare(
      `SELECT 1 FROM deliveries WHERE card_id = ?
         AND state IN ('pending', 'creating', 'ambiguous')
       UNION SELECT 1 FROM note_updates WHERE card_id = ?
         AND state IN ('pending', 'writing', 'ambiguous', 'conflict')`,
    )
    .get(id, id);
  if (busy) return false;
  clearCards(db, [id]);
  const sent = db.prepare('SELECT 1 FROM deliveries WHERE card_id = ?').get(id);
  if (!sent)
    db.prepare("DELETE FROM cards WHERE id = ? AND kind = 'note-type'").run(id);
  return true;
}
