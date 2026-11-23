import { randomUUID } from 'node:crypto';
import { readSetting, writeSetting } from './database';
import type { Database } from './database';

/** An English Coach delivery receipt, as DeliveryService keeps it. Field values are not stored. */
export type CoachReceipt = {
  id: string;
  target: string;
  revision: number;
  state:
    'pending' | 'creating' | 'ambiguous' | 'complete' | 'failed' | 'blocked';
  intent: 'create' | 'omit' | 'unchanged' | 'reconcile';
  reason: string;
  noteId: string | null;
  audioCount: number;
  contentHash: string;
  profile: string;
  deckId: string;
  deckName: string;
  modelId: string | null;
  payloadHash: string;
  fieldsHash: string;
};

const namespaceKey = 'delivery.namespace.english-coach';

/** The namespace that keeps this workspace's Anki media names apart; made on first use. */
export function coachNamespace(db: Database): string {
  const saved = readSetting(db, namespaceKey);
  if (saved) return saved;
  const created = randomUUID();
  writeSetting(db, namespaceKey, created);
  return created;
}

/** English Coach receipts in the order they were first saved. */
export function readCoachReceipts(db: Database): CoachReceipt[] {
  const rows = db
    .prepare(
      `SELECT deliveries.*, cards.target FROM deliveries
       LEFT JOIN cards ON cards.id = deliveries.card_id
       WHERE deliveries.structure_id IS NULL ORDER BY deliveries.rowid`,
    )
    .all() as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.card_id),
    target: typeof row.target === 'string' ? row.target : '',
    revision: Number(row.revision),
    state: row.state as CoachReceipt['state'],
    intent: row.intent as CoachReceipt['intent'],
    reason: String(row.reason),
    noteId: row.note_id === null ? null : String(row.note_id),
    audioCount: Number(row.audio_count),
    contentHash: String(row.content_hash),
    profile: String(row.anki_profile),
    deckId: String(row.deck_id),
    deckName: String(row.deck_name),
    modelId: row.note_type_id === null ? null : String(row.note_type_id),
    payloadHash: String(row.payload_hash),
    fieldsHash: String(row.fields_hash),
  }));
}

/** Saves receipts; an existing receipt for the same card is replaced in place. */
export function writeCoachReceipts(
  db: Database,
  receipts: readonly CoachReceipt[],
) {
  const upsert = db.prepare(
    `INSERT INTO deliveries (card_id, anki_profile, deck_id, deck_name,
       note_type_id, note_type_name, structure_id, fingerprint, revision,
       content_hash, fields_hash, payload_hash, state, intent, reason, note_id,
       audio_count, updated_at)
     VALUES (?, ?, ?, ?, ?, 'English Coach', NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (card_id) DO UPDATE SET anki_profile = excluded.anki_profile,
       deck_id = excluded.deck_id, deck_name = excluded.deck_name,
       note_type_id = excluded.note_type_id, revision = excluded.revision,
       content_hash = excluded.content_hash, fields_hash = excluded.fields_hash,
       payload_hash = excluded.payload_hash, state = excluded.state,
       intent = excluded.intent, reason = excluded.reason,
       note_id = excluded.note_id, audio_count = excluded.audio_count,
       updated_at = excluded.updated_at`,
  );
  const now = new Date().toISOString();
  for (const receipt of receipts)
    upsert.run(
      receipt.id,
      receipt.profile,
      receipt.deckId,
      receipt.deckName,
      receipt.modelId,
      receipt.revision,
      receipt.contentHash,
      receipt.fieldsHash,
      receipt.payloadHash,
      receipt.state,
      receipt.intent,
      receipt.reason,
      receipt.noteId,
      receipt.audioCount,
      now,
    );
}

/** A saved English Coach note update: hashes only, no field values. */
export type CoachUpdate = {
  updateId: string;
  sourceId: string;
  noteId: string;
  target: string;
  state:
    | 'pending'
    | 'writing'
    | 'complete'
    | 'ambiguous'
    | 'conflict'
    | 'not-applied';
  reason: string;
  deckId: string;
  profile: string;
  modelId: string;
  revision: number;
  contentHash: string;
  /** The note and its cards in Anki just before the update. */
  beforeHash: string;
  /** Card IDs, tags, and scheduling before the update; an update must not change them. */
  identityHash: string;
  /** The field values the update writes. */
  afterHash: string;
  payloadHash: string;
  audioCount: number;
};

export function readCoachUpdates(db: Database): CoachUpdate[] {
  const rows = db
    .prepare(
      `SELECT note_updates.*, cards.target FROM note_updates
       LEFT JOIN cards ON cards.id = note_updates.card_id
       WHERE note_updates.structure_id IS NULL
       ORDER BY note_updates.created_at, note_updates.rowid`,
    )
    .all() as Record<string, unknown>[];
  return rows.map((row) => ({
    updateId: String(row.id),
    sourceId: String(row.card_id),
    noteId: String(row.note_id),
    target: typeof row.target === 'string' ? row.target : '',
    state: row.state as CoachUpdate['state'],
    reason: String(row.reason),
    deckId: String(row.deck_id),
    profile: String(row.anki_profile),
    modelId: String(row.note_type_id),
    revision: Number(row.revision),
    contentHash: String(row.content_hash),
    beforeHash: String(row.before_hash),
    identityHash: String(row.identity_hash),
    afterHash: String(row.after_hash),
    payloadHash: String(row.payload_hash),
    audioCount: Number(row.audio_count),
  }));
}

export function writeCoachUpdate(db: Database, update: CoachUpdate) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO note_updates (id, card_id, anki_profile, deck_id, note_type_id,
       note_id, revision, content_hash, before_hash, identity_hash, after_hash,
       payload_hash, audio_count, state, reason, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET state = excluded.state,
       reason = excluded.reason, updated_at = excluded.updated_at`,
  ).run(
    update.updateId,
    update.sourceId,
    update.profile,
    update.deckId,
    update.modelId,
    update.noteId,
    update.revision,
    update.contentHash,
    update.beforeHash,
    update.identityHash,
    update.afterHash,
    update.payloadHash,
    update.audioCount,
    update.state,
    update.reason,
    now,
    now,
  );
}
