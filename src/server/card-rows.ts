import type { Database } from './database';

/** A card's approval, or null; the caller's schema checks its shape. */
export function readApproval(db: Database, id: string) {
  const row = db
    .prepare('SELECT * FROM approvals WHERE card_id = ?')
    .get(id) as Record<string, unknown> | undefined;
  return row
    ? {
        revision: row.revision,
        contentHash: row.content_hash,
        approvedAt: row.approved_at,
      }
    : null;
}

/** A card's audio choice, or null. */
export function readSelection(db: Database, id: string) {
  const row = db
    .prepare('SELECT * FROM audio_selections WHERE card_id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  const items = db
    .prepare(
      'SELECT placement_id FROM audio_selection_items WHERE card_id = ? ORDER BY rowid',
    )
    .all(id) as { placement_id: string }[];
  return {
    revision: row.revision,
    contentHash: row.content_hash,
    placementIds: items.map((item) => item.placement_id),
  };
}

/** A card's approval and audio choice, as the card stores them. */
type Reviewed = {
  id: string;
  approval: {
    revision: number;
    contentHash: string;
    approvedAt: string;
  } | null;
  audioSelection: {
    revision: number;
    contentHash: string;
    placementIds: readonly string[];
  } | null;
};

export function writeApproval(db: Database, card: Reviewed) {
  db.prepare('DELETE FROM approvals WHERE card_id = ?').run(card.id);
  if (card.approval)
    db.prepare(
      'INSERT INTO approvals (card_id, revision, content_hash, approved_at) VALUES (?, ?, ?, ?)',
    ).run(
      card.id,
      card.approval.revision,
      card.approval.contentHash,
      card.approval.approvedAt,
    );
}

export function writeSelection(db: Database, card: Reviewed) {
  db.prepare('DELETE FROM audio_selections WHERE card_id = ?').run(card.id);
  if (!card.audioSelection) return;
  db.prepare(
    'INSERT INTO audio_selections (card_id, revision, content_hash) VALUES (?, ?, ?)',
  ).run(card.id, card.audioSelection.revision, card.audioSelection.contentHash);
  const insert = db.prepare(
    'INSERT INTO audio_selection_items (card_id, placement_id) VALUES (?, ?)',
  );
  for (const placementId of card.audioSelection.placementIds)
    insert.run(card.id, placementId);
}

/** Position for a new card: after every card already saved. */
export function nextPosition(db: Database): number {
  const row = db
    .prepare('SELECT COALESCE(MAX(position) + 1, 0) AS next FROM cards')
    .get() as { next: number };
  return row.next;
}

/** Cards whose content Clear sent cards removes: sent exactly as they are, with no send or update in progress. */
export function clearableCardIds(db: Database): string[] {
  const rows = db
    .prepare(
      `SELECT cards.id FROM cards
       JOIN deliveries ON deliveries.card_id = cards.id
       WHERE cards.kind = 'note-type' AND cards.cleared_at IS NULL
         AND deliveries.state = 'complete'
         AND deliveries.revision = cards.revision
         AND deliveries.content_hash = cards.content_hash
         AND NOT EXISTS (
           SELECT 1 FROM note_updates WHERE note_updates.card_id = cards.id
             AND note_updates.state IN ('pending', 'writing', 'ambiguous', 'conflict'))
       ORDER BY cards.position`,
    )
    .all() as { id: string }[];
  return rows.map((row) => row.id);
}

/**
 * Deletes the content of the given cards: field values, approval, audio
 * choice, clips, and audio files no other clip still uses.
 * The cards keep their target, revision, and hash; receipts are untouched.
 */
export function clearCards(db: Database, ids: readonly string[]) {
  const used = db.prepare(
    `SELECT DISTINCT audio_key FROM audio_clips
     WHERE card_id = ? AND audio_key IS NOT NULL`,
  );
  const candidates = new Set<string>();
  const now = new Date().toISOString();
  for (const id of ids) {
    for (const row of used.all(id) as { audio_key: string }[])
      candidates.add(row.audio_key);
    for (const table of [
      'card_field_values',
      'approvals',
      'audio_selections',
      'audio_clips',
    ])
      db.prepare(`DELETE FROM ${table} WHERE card_id = ?`).run(id);
    db.prepare(
      'UPDATE cards SET original_text = NULL, cleared_at = ? WHERE id = ?',
    ).run(now, id);
  }
  const stillUsed = db.prepare('SELECT 1 FROM audio_clips WHERE audio_key = ?');
  for (const key of candidates)
    if (!stillUsed.get(key))
      db.prepare('DELETE FROM audio_files WHERE key = ?').run(key);
}
