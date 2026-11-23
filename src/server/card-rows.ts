import { workspaceSchema } from '../shared/card-import';
import type { Workspace } from '../shared/card-import';
import { coachFields } from '../shared/card-display';
import { flag } from './database';
import type { Database } from './database';

type Card = Workspace['cards'][number];
type FieldValues = Record<string, unknown>;
type Version = 'current' | 'original';

/** `item = -1` marks a field that is present but empty: null text or an empty list. */
const emptyItem = -1;
const listFields = new Set(
  coachFields
    .filter((field) => field.kind !== 'text')
    .map((field) => field.key),
);

function fieldRows(values: FieldValues) {
  const rows: { name: string; item: number; value: string }[] = [];
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) continue;
    if (value === null || (Array.isArray(value) && value.length === 0))
      rows.push({ name, item: emptyItem, value: '' });
    else if (Array.isArray(value))
      value.forEach((entry, item) =>
        rows.push({ name, item, value: String(entry) }),
      );
    else rows.push({ name, item: 0, value: String(value) });
  }
  return rows;
}

/** Rebuilds field values in the profile's field order, exactly as saved. */
function fieldValues(
  rows: { field_name: string; item: number; value: string }[],
) {
  const byName = new Map<string, typeof rows>();
  for (const row of rows)
    byName.set(row.field_name, [...(byName.get(row.field_name) ?? []), row]);
  const values: FieldValues = {};
  for (const { key } of coachFields) {
    const own = byName.get(key);
    if (!own) continue;
    byName.delete(key);
    const isList = listFields.has(key);
    if (own.some((row) => row.item === emptyItem))
      values[key] = isList ? [] : null;
    else if (isList)
      values[key] = [...own]
        .sort((a, b) => a.item - b.item)
        .map((row) => row.value);
    else values[key] = own[0]!.value;
  }
  if (byName.size) throw new Error('Saved card has an unknown field.');
  return values;
}

/** English Coach cards that still hold their content, in list order. */
export function readCoachCards(db: Database): Workspace {
  const cards = db
    .prepare(
      `SELECT * FROM cards WHERE kind = 'english-coach' AND cleared_at IS NULL
       ORDER BY position`,
    )
    .all() as Record<string, unknown>[];
  const values = db.prepare(
    `SELECT field_name, item, value FROM card_field_values
     WHERE card_id = ? AND version = ? ORDER BY field_name, item`,
  );
  const read = (id: string, version: Version) =>
    fieldValues(values.all(id, version) as never);
  return workspaceSchema.parse({
    version: 4,
    cards: cards.map((card) => {
      const id = String(card.id);
      return {
        id,
        profileVersion: card.format_version,
        originalText: card.original_text,
        originalFields: read(id, 'original'),
        fields: read(id, 'current'),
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

/** Saves the given cards (new or changed) with their values, approval, and audio choice. */
export function writeCoachCards(db: Database, cards: readonly Card[]) {
  const upsert = db.prepare(
    `INSERT INTO cards (id, kind, structure_id, format_version, position, target,
       original_text, included, revision, content_hash, imported_at, cleared_at)
     VALUES (?, 'english-coach', NULL, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
     ON CONFLICT (id) DO UPDATE SET format_version = excluded.format_version,
       target = excluded.target, original_text = excluded.original_text,
       included = excluded.included, revision = excluded.revision,
       content_hash = excluded.content_hash`,
  );
  const insertValue = db.prepare(
    `INSERT INTO card_field_values (card_id, version, field_name, item, value)
     VALUES (?, ?, ?, ?, ?)`,
  );
  for (const card of cards) {
    upsert.run(
      card.id,
      card.profileVersion,
      nextPosition(db),
      String(card.fields.target ?? ''),
      card.originalText,
      flag(card.included),
      card.revision,
      card.contentHash,
      card.importedAt,
    );
    db.prepare('DELETE FROM card_field_values WHERE card_id = ?').run(card.id);
    for (const [version, values] of [
      ['current', card.fields],
      ['original', card.originalFields],
    ] as const)
      for (const row of fieldRows(values))
        insertValue.run(card.id, version, row.name, row.item, row.value);
    writeApproval(db, card);
    writeSelection(db, card);
  }
}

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

/** The approval and audio choice every card kind has. */
type Reviewed = Pick<Card, 'id' | 'approval' | 'audioSelection'>;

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

/** English Coach cards whose content can be cleared: sent exactly as they are, with no update in progress. */
export function clearableCardIds(db: Database): string[] {
  const rows = db
    .prepare(
      `SELECT cards.id FROM cards
       JOIN deliveries ON deliveries.card_id = cards.id
       WHERE cards.kind = 'english-coach' AND cards.cleared_at IS NULL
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

/** A cleared card's identity, or null if the card is not cleared. */
export function readClearedCard(db: Database, id: string) {
  const row = db
    .prepare(
      `SELECT id, format_version, revision, imported_at FROM cards
       WHERE id = ? AND kind = 'english-coach' AND cleared_at IS NOT NULL`,
    )
    .get(id) as
    | {
        id: string;
        format_version: string;
        revision: number;
        imported_at: string;
      }
    | undefined;
  return row
    ? {
        id: row.id,
        profileVersion: row.format_version,
        revision: row.revision,
        importedAt: row.imported_at,
      }
    : null;
}

/** Brings a cleared card back as a draft, with values read from its Anki note. */
export function restoreClearedCard(
  db: Database,
  card: Workspace['cards'][number],
) {
  db.prepare('UPDATE cards SET cleared_at = NULL WHERE id = ?').run(card.id);
  writeCoachCards(db, [card]);
}
