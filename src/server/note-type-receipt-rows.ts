import { randomUUID } from 'node:crypto';
import { readSetting, writeSetting } from './database';
import type { Database } from './database';
import { mappedReceiptSchema } from './mapped-receipts';
import type { MappedReceipt } from './mapped-receipts';

const namespaceKey = 'delivery.namespace.note-types';

/** Keeps this workspace's Anki media names apart from others; made on first use. */
export function noteTypeNamespace(db: Database): string {
  const saved = readSetting(db, namespaceKey);
  if (saved) return saved;
  const created = randomUUID();
  writeSetting(db, namespaceKey, created);
  return created;
}

/**
 * Receipts of note-type cards, in the order they were first saved, each with
 * its unconfirmed update if there is one. A malformed row fails closed.
 */
export function readNoteTypeReceipts(db: Database): MappedReceipt[] {
  const rows = db
    .prepare(
      `SELECT deliveries.*, cards.target FROM deliveries
       LEFT JOIN cards ON cards.id = deliveries.card_id
       WHERE deliveries.structure_id IS NOT NULL ORDER BY deliveries.rowid`,
    )
    .all() as Record<string, unknown>[];
  const cardIds = db.prepare(
    'SELECT anki_card_id FROM delivered_anki_cards WHERE card_id = ? ORDER BY position',
  );
  const pending = db.prepare(
    `SELECT note_updates.*, note_type_structures.fingerprint FROM note_updates
     JOIN note_type_structures ON note_type_structures.id = note_updates.structure_id
     WHERE note_updates.card_id = ? AND note_updates.state = 'writing'
     ORDER BY note_updates.created_at DESC, note_updates.rowid DESC LIMIT 1`,
  );
  return rows.map((row) => {
    const update = pending.get(row.card_id as string) as
      Record<string, unknown> | undefined;
    return mappedReceiptSchema.parse({
      cardId: row.card_id,
      label:
        typeof row.target === 'string' && row.target ? row.target : '(empty)',
      ankiProfile: row.anki_profile,
      deckId: row.deck_id,
      deckName: row.deck_name,
      noteTypeId: row.note_type_id,
      noteTypeName: row.note_type_name,
      mappingId: row.structure_id,
      fingerprint: row.fingerprint,
      revision: row.revision,
      contentHash: row.content_hash,
      fieldsHash: row.fields_hash,
      payloadHash: row.payload_hash,
      state: row.state,
      noteId: row.note_id,
      cardIds: (
        cardIds.all(row.card_id as string) as { anki_card_id: string }[]
      ).map((card) => card.anki_card_id),
      audioCount: row.audio_count,
      ...(update
        ? {
            pending: {
              updateId: update.id,
              beforeHash: update.before_hash,
              identityHash: update.identity_hash,
              afterHash: update.after_hash,
              payloadHash: update.payload_hash,
              revision: update.revision,
              contentHash: update.content_hash,
              mappingId: update.structure_id,
              fingerprint: update.fingerprint,
              audioCount: update.audio_count,
            },
          }
        : {}),
      updatedAt: row.updated_at,
    });
  });
}

/** How an earlier unconfirmed update ended. */
export type SettledUpdate = {
  updateId: string;
  state: 'complete' | 'not-applied';
};

/**
 * Saves a receipt, replacing the card's earlier one. Its pending update is
 * saved as 'writing'; `settled` closes an earlier pending update.
 */
export function writeNoteTypeReceipt(
  db: Database,
  receipt: MappedReceipt,
  settled?: SettledUpdate,
) {
  db.prepare(
    `INSERT INTO deliveries (card_id, anki_profile, deck_id, deck_name,
       note_type_id, note_type_name, structure_id, fingerprint, revision,
       content_hash, fields_hash, payload_hash, state, intent, reason, note_id,
       audio_count, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'omit', '', ?, ?, ?)
     ON CONFLICT (card_id) DO UPDATE SET anki_profile = excluded.anki_profile,
       deck_id = excluded.deck_id, deck_name = excluded.deck_name,
       note_type_id = excluded.note_type_id,
       note_type_name = excluded.note_type_name,
       structure_id = excluded.structure_id, fingerprint = excluded.fingerprint,
       revision = excluded.revision, content_hash = excluded.content_hash,
       fields_hash = excluded.fields_hash, payload_hash = excluded.payload_hash,
       state = excluded.state, note_id = excluded.note_id,
       audio_count = excluded.audio_count, updated_at = excluded.updated_at`,
  ).run(
    receipt.cardId,
    receipt.ankiProfile,
    receipt.deckId,
    receipt.deckName,
    receipt.noteTypeId,
    receipt.noteTypeName,
    receipt.mappingId,
    receipt.fingerprint,
    receipt.revision,
    receipt.contentHash,
    receipt.fieldsHash,
    receipt.payloadHash,
    receipt.state,
    receipt.noteId,
    receipt.audioCount,
    receipt.updatedAt,
  );
  db.prepare('DELETE FROM delivered_anki_cards WHERE card_id = ?').run(
    receipt.cardId,
  );
  const card = db.prepare(
    'INSERT INTO delivered_anki_cards (card_id, anki_card_id, position) VALUES (?, ?, ?)',
  );
  receipt.cardIds.forEach((id, position) =>
    card.run(receipt.cardId, id, position),
  );
  const now = new Date().toISOString();
  if (settled)
    db.prepare(
      'UPDATE note_updates SET state = ?, updated_at = ? WHERE id = ?',
    ).run(settled.state, now, settled.updateId);
  const pending = receipt.pending;
  if (pending)
    db.prepare(
      `INSERT INTO note_updates (id, card_id, anki_profile, deck_id, note_type_id,
         note_id, revision, content_hash, before_hash, identity_hash, after_hash,
         payload_hash, audio_count, state, reason, created_at, updated_at,
         structure_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'writing',
         'Not sure the update was applied yet.', ?, ?, ?)
       ON CONFLICT (id) DO NOTHING`,
    ).run(
      pending.updateId,
      receipt.cardId,
      receipt.ankiProfile,
      receipt.deckId,
      receipt.noteTypeId,
      receipt.noteId!,
      pending.revision,
      pending.contentHash,
      pending.beforeHash,
      pending.identityHash,
      pending.afterHash,
      pending.payloadHash,
      pending.audioCount,
      now,
      now,
      pending.mappingId,
    );
}

/** Drops a receipt for a note Anki refused, so nothing was created. */
export function deleteNoteTypeReceipt(db: Database, cardId: string) {
  db.prepare('DELETE FROM deliveries WHERE card_id = ?').run(cardId);
}
