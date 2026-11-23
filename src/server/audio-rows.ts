import { createHash } from 'node:crypto';
import { speechConfigurationSchema } from '../shared/contracts/speech';
import type { SpeechConfiguration } from '../shared/contracts/speech';
import type { Database } from './database';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');

/** A voice is identified by its exact speech configuration, so equal setups share one row. */
export function voiceIdFor(input: SpeechConfiguration): string {
  const configuration = speechConfigurationSchema.parse(input);
  return sha(
    JSON.stringify({
      ...configuration,
      settings: Object.fromEntries(
        Object.entries(configuration.settings).sort(([a], [b]) =>
          a.localeCompare(b),
        ),
      ),
    }),
  );
}

/**
 * Returns the voice row for a configuration, adding it (and a default account
 * for its provider) the first time it is used.
 */
export function ensureVoice(db: Database, input: SpeechConfiguration): string {
  const configuration = speechConfigurationSchema.parse(input);
  const id = voiceIdFor(configuration);
  if (db.prepare('SELECT 1 FROM voices WHERE id = ?').get(id)) return id;
  const now = new Date().toISOString();
  const accountId = `default-${configuration.providerId}`;
  db.prepare(
    `INSERT INTO speech_accounts (id, provider, label, is_default, created_at)
     VALUES (?, ?, ?, (SELECT COUNT(*) = 0 FROM speech_accounts), ?)
     ON CONFLICT (id) DO NOTHING`,
  ).run(accountId, configuration.providerId, configuration.providerId, now);
  db.prepare(
    `INSERT INTO voices (id, account_id, name, provider_voice, voice_version,
       model, model_version, format, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    accountId,
    configuration.voiceId,
    configuration.voiceId,
    configuration.voiceVersion,
    configuration.modelId,
    configuration.modelVersion,
    configuration.format,
    now,
  );
  const setting = db.prepare(
    'INSERT INTO voice_settings (voice_id, name, value) VALUES (?, ?, ?)',
  );
  for (const [name, value] of Object.entries(configuration.settings))
    setting.run(id, name, JSON.stringify(value));
  return id;
}

/** The speech configuration a voice row was made from. */
export function voiceConfiguration(
  db: Database,
  voiceId: string,
): SpeechConfiguration | null {
  const voice = db
    .prepare(
      `SELECT voices.*, speech_accounts.provider FROM voices
       JOIN speech_accounts ON speech_accounts.id = voices.account_id
       WHERE voices.id = ?`,
    )
    .get(voiceId) as Record<string, string | null> | undefined;
  if (!voice) return null;
  const settings = db
    .prepare('SELECT name, value FROM voice_settings WHERE voice_id = ?')
    .all(voiceId) as { name: string; value: string }[];
  return speechConfigurationSchema.parse({
    providerId: voice.provider,
    modelId: voice.model,
    modelVersion: voice.model_version,
    voiceId: voice.provider_voice,
    voiceVersion: voice.voice_version,
    settings: Object.fromEntries(
      settings.map((row) => [row.name, JSON.parse(row.value) as unknown]),
    ),
    format: voice.format,
  });
}

export type AudioFileRow = {
  key: string;
  voiceId: string | null;
  text: string | null;
  format: 'mp3' | 'wav';
  checksum: string;
  bytes: Uint8Array;
};

export function readAudioFile(db: Database, key: string) {
  const row = db.prepare('SELECT * FROM audio_files WHERE key = ?').get(key) as
    Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    key: String(row.key),
    voiceId: row.voice_id === null ? null : String(row.voice_id),
    format: row.format as 'mp3' | 'wav',
    checksum: String(row.checksum),
    size: Number(row.size),
    bytes: row.bytes as Uint8Array,
  };
}

/** Saves an audio file. A key is content-addressed, so a damaged copy is replaced by the fresh one. */
export function insertAudioFile(db: Database, file: AudioFileRow) {
  db.prepare(
    `INSERT INTO audio_files (key, voice_id, text, format, checksum, size, bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET format = excluded.format,
       checksum = excluded.checksum, size = excluded.size, bytes = excluded.bytes,
       voice_id = COALESCE(audio_files.voice_id, excluded.voice_id),
       text = COALESCE(audio_files.text, excluded.text)`,
  ).run(
    file.key,
    file.voiceId,
    file.text,
    file.format,
    file.checksum,
    file.bytes.length,
    file.bytes,
    new Date().toISOString(),
  );
}

/** One clip record, as the audio services keep their history. */
export type ClipRecord = {
  cardId: string;
  revision: number;
  contentHash: string;
  placementId: string;
  requestKey: string;
  artifactKey: string | null;
  text: string | null;
  configuration: SpeechConfiguration | null;
  state: 'complete' | 'failed' | 'paused';
  purpose: 'standard' | 'replacement';
  error: string | null;
};

/** Every clip record of one card kind, oldest first, with text and voice from its audio file. */
export function readClips(
  db: Database,
  kind: 'english-coach' | 'note-type',
): ClipRecord[] {
  const rows = db
    .prepare(
      `SELECT audio_clips.*, audio_files.text AS file_text, audio_files.voice_id
       FROM audio_clips
       JOIN cards ON cards.id = audio_clips.card_id AND cards.kind = ?
       LEFT JOIN audio_files ON audio_files.key = audio_clips.audio_key
       ORDER BY audio_clips.id`,
    )
    .all(kind) as Record<string, unknown>[];
  const voices = new Map<string, SpeechConfiguration | null>();
  const voice = (id: unknown) => {
    if (typeof id !== 'string') return null;
    if (!voices.has(id)) voices.set(id, voiceConfiguration(db, id));
    return voices.get(id)!;
  };
  return rows.map((row) => ({
    cardId: String(row.card_id),
    revision: Number(row.revision),
    contentHash: String(row.content_hash),
    placementId: String(row.placement_id),
    requestKey: String(row.request_key),
    artifactKey: row.audio_key === null ? null : String(row.audio_key),
    text: typeof row.file_text === 'string' ? row.file_text : null,
    configuration: voice(row.voice_id),
    state: row.state as ClipRecord['state'],
    purpose: row.purpose as ClipRecord['purpose'],
    error: row.error === null ? null : String(row.error),
  }));
}

export function insertClip(db: Database, clip: ClipRecord) {
  db.prepare(
    `INSERT INTO audio_clips (card_id, revision, content_hash, placement_id,
       purpose, request_key, audio_key, state, error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    clip.cardId,
    clip.revision,
    clip.contentHash,
    clip.placementId,
    clip.purpose,
    clip.requestKey,
    clip.artifactKey,
    clip.state,
    clip.error,
  );
}
