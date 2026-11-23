import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { cardSchema, noteSchema } from '../integrations/anki/schemas';
import { speechConfigurationSchema } from '../shared/contracts/speech';
import { ensureVoice, insertAudioFile, insertClip } from './audio-rows';
import { writeCoachCards } from './card-rows';
import { writeSetting } from './database';
import type { Database } from './database';
import { writeCoachReceipts, writeCoachUpdate } from './delivery-rows';
import { digest } from './digest';
import { identityHash } from './note-update-service';
import { parseLegacyWorkspace } from './workspace';

/**
 * One-time import of the JSON files kept before the database (docs/DATABASE.md).
 * It runs inside the first migration's transaction: malformed data throws, so
 * nothing is half-imported. The files are renamed `*.imported` afterwards.
 * The note-type files are imported by migration 2 (note-type-import.ts).
 */
export const legacyFiles = {
  workspace: 'workspace.json',
  audio: join('audio', 'audio.json'),
  artifacts: join('audio', 'artifacts'),
  delivery: join('delivery', 'delivery.json'),
  updates: join('delivery', 'updates.json'),
};

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const clipSchema = z.strictObject({
  cardId: z.uuid(),
  revision: z.number().int().positive(),
  contentHash: hash,
  placementId: z.string(),
  requestKey: hash,
  artifactKey: hash.nullable(),
  text: z.string().min(1),
  configuration: speechConfigurationSchema,
  state: z.enum(['complete', 'failed', 'paused']),
  purpose: z.enum(['standard', 'replacement']).default('standard'),
  error: z.string().nullable(),
});
const receiptSchema = z.object({
  id: z.uuid(),
  target: z.string(),
  revision: z.number().int().positive(),
  state: z.enum([
    'pending',
    'creating',
    'ambiguous',
    'complete',
    'failed',
    'blocked',
  ]),
  intent: z.enum(['create', 'omit', 'unchanged', 'reconcile']),
  reason: z.string(),
  noteId: z.string().nullable(),
  audioCount: z.number().int().nonnegative(),
  contentHash: z.string(),
  profile: z.string(),
  deckId: z.string(),
  deckName: z.string(),
  modelId: z.string().nullable(),
  payloadHash: z.string(),
  fields: z.record(z.string(), z.string()),
});
const updateSchema = z.object({
  updateId: z.uuid(),
  sourceId: z.uuid(),
  noteId: z.string(),
  target: z.string(),
  state: z.enum([
    'pending',
    'writing',
    'complete',
    'ambiguous',
    'conflict',
    'not-applied',
  ]),
  reason: z.string(),
  deckId: z.string(),
  profile: z.string(),
  modelId: z.string(),
  before: z.strictObject({ note: noteSchema, cards: z.array(cardSchema) }),
  after: z.record(z.string(), z.string()),
  receipt: receiptSchema,
});
const artifactSchema = z.strictObject({
  version: z.literal(1),
  key: hash,
  checksum: hash,
  bytes: z.number().int().positive().max(20_000_000),
  format: z.enum(['mp3', 'wav']),
});

function readJson(dataDirectory: string, name: string): unknown {
  const path = join(dataDirectory, name);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined;
}

function importCards(db: Database, raw: unknown) {
  writeCoachCards(db, parseLegacyWorkspace(raw).cards);
}

/** Audio files: bytes plus text and voice when a clip record names them. */
function importArtifacts(
  db: Database,
  directory: string,
  clips: z.infer<typeof clipSchema>[],
) {
  if (!existsSync(directory)) return;
  for (const name of readdirSync(directory).filter((file) =>
    file.endsWith('.json'),
  )) {
    const parsed = artifactSchema.safeParse(
      JSON.parse(readFileSync(join(directory, name), 'utf8')),
    );
    // A broken cache entry was never usable; it was a cache miss before too.
    if (!parsed.success) continue;
    const record = parsed.data;
    const media = join(directory, `${record.key}.${record.format}`);
    if (!existsSync(media)) continue;
    const bytes = readFileSync(media);
    if (createHash('sha256').update(bytes).digest('hex') !== record.checksum)
      continue;
    const clip = clips.find((item) => item.artifactKey === record.key);
    insertAudioFile(db, {
      key: record.key,
      voiceId: clip ? ensureVoice(db, clip.configuration) : null,
      text: clip?.text ?? null,
      format: record.format,
      checksum: record.checksum,
      bytes,
    });
  }
}

function importClips(db: Database, clips: z.infer<typeof clipSchema>[]) {
  const known = db.prepare('SELECT 1 FROM audio_files WHERE key = ?');
  for (const clip of clips)
    insertClip(db, {
      ...clip,
      // A clip whose file is gone shows as needing audio, as it did before.
      artifactKey:
        clip.artifactKey && known.get(clip.artifactKey)
          ? clip.artifactKey
          : null,
    });
}

function importDelivery(db: Database, raw: unknown) {
  const manifest = z
    .object({ namespace: z.uuid(), entries: z.array(receiptSchema) })
    .parse(raw);
  writeSetting(db, 'delivery.namespace.english-coach', manifest.namespace);
  writeCoachReceipts(
    db,
    manifest.entries.map(({ fields, ...entry }) => ({
      ...entry,
      fieldsHash: digest(fields),
    })),
  );
}

function importUpdates(db: Database, raw: unknown) {
  const journal = z.object({ entries: z.array(updateSchema) }).parse(raw);
  for (const entry of journal.entries)
    writeCoachUpdate(db, {
      updateId: entry.updateId,
      sourceId: entry.sourceId,
      noteId: entry.noteId,
      target: entry.target,
      state: entry.state,
      reason: entry.reason,
      deckId: entry.deckId,
      profile: entry.profile,
      modelId: entry.modelId,
      revision: entry.receipt.revision,
      contentHash: entry.receipt.contentHash,
      beforeHash: digest(entry.before),
      identityHash: identityHash(entry.before),
      afterHash: digest(entry.after),
      payloadHash: entry.receipt.payloadHash,
      audioCount: entry.receipt.audioCount,
    });
}

/** Imports every earlier file found. Returns whether there was anything to import. */
export function importLegacyFiles(
  db: Database,
  dataDirectory: string,
): boolean {
  const workspace = readJson(dataDirectory, legacyFiles.workspace);
  const audio = readJson(dataDirectory, legacyFiles.audio);
  const delivery = readJson(dataDirectory, legacyFiles.delivery);
  const updates = readJson(dataDirectory, legacyFiles.updates);
  const artifacts = join(dataDirectory, legacyFiles.artifacts);
  if (workspace !== undefined) importCards(db, workspace);
  const clips =
    audio === undefined
      ? []
      : z.object({ records: z.array(clipSchema) }).parse(audio).records;
  importArtifacts(db, artifacts, clips);
  importClips(db, clips);
  if (delivery !== undefined) importDelivery(db, delivery);
  if (updates !== undefined) importUpdates(db, updates);
  return Object.values(legacyFiles).some((name) =>
    existsSync(join(dataDirectory, name)),
  );
}

/** Renames imported files so they are kept as a backup but never read again. */
export function keepAsBackup(
  dataDirectory: string,
  files: Readonly<Record<string, string>>,
) {
  for (const name of Object.values(files)) {
    const path = join(dataDirectory, name);
    if (existsSync(path)) renameSync(path, `${path}.imported`);
  }
}
