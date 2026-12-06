/**
 * Schema migrations for app.db, in order. Keep each migration identical to
 * the SQL in docs/DATABASE.md; a unit test compares them. Never edit a
 * released migration: add a new one.
 */
export const migrations: readonly string[] = [
  `
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;

CREATE TABLE speech_accounts (
  id         TEXT PRIMARY KEY,
  provider   TEXT NOT NULL,
  label      TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at TEXT NOT NULL
) STRICT;

CREATE TABLE voices (
  id             TEXT PRIMARY KEY,
  account_id     TEXT NOT NULL REFERENCES speech_accounts (id),
  name           TEXT NOT NULL,
  provider_voice TEXT NOT NULL,
  voice_version  TEXT,
  model          TEXT,
  model_version  TEXT,
  format         TEXT NOT NULL CHECK (format IN ('mp3', 'wav')),
  created_at     TEXT NOT NULL
) STRICT;

CREATE TABLE voice_settings (
  voice_id TEXT NOT NULL REFERENCES voices (id) ON DELETE CASCADE,
  name     TEXT NOT NULL,
  value    TEXT NOT NULL,
  PRIMARY KEY (voice_id, name)
) STRICT;

CREATE TABLE note_type_structures (
  id             TEXT PRIMARY KEY,
  anki_profile   TEXT NOT NULL,
  note_type_id   TEXT NOT NULL,
  note_type_name TEXT NOT NULL,
  fingerprint    TEXT NOT NULL,
  saved_at       TEXT NOT NULL
) STRICT;
CREATE INDEX structures_by_note_type
  ON note_type_structures (anki_profile, note_type_id, saved_at);

CREATE TABLE structure_fields (
  structure_id TEXT NOT NULL REFERENCES note_type_structures (id) ON DELETE CASCADE,
  position     INTEGER NOT NULL,
  name         TEXT NOT NULL,
  required     INTEGER NOT NULL CHECK (required IN (0, 1)),
  needs_audio  INTEGER NOT NULL CHECK (needs_audio IN (0, 1)),
  sound_field  TEXT,
  PRIMARY KEY (structure_id, position),
  UNIQUE (structure_id, name)
) STRICT;

CREATE TABLE structure_templates (
  structure_id TEXT NOT NULL REFERENCES note_type_structures (id) ON DELETE CASCADE,
  position     INTEGER NOT NULL,
  name         TEXT NOT NULL,
  PRIMARY KEY (structure_id, position)
) STRICT;

CREATE TABLE cards (
  id             TEXT PRIMARY KEY,
  kind           TEXT NOT NULL CHECK (kind IN ('english-coach', 'note-type')),
  structure_id   TEXT REFERENCES note_type_structures (id),
  format_version TEXT NOT NULL,
  position       INTEGER NOT NULL,
  target         TEXT NOT NULL,
  original_text  TEXT,
  included       INTEGER NOT NULL CHECK (included IN (0, 1)),
  revision       INTEGER NOT NULL CHECK (revision > 0),
  content_hash   TEXT NOT NULL,
  imported_at    TEXT NOT NULL,
  cleared_at     TEXT,
  CHECK ((kind = 'note-type') = (structure_id IS NOT NULL))
) STRICT;
CREATE INDEX cards_by_target ON cards (kind, structure_id, target);

CREATE TABLE card_field_values (
  card_id    TEXT NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
  version    TEXT NOT NULL CHECK (version IN ('current', 'original')),
  field_name TEXT NOT NULL,
  item       INTEGER NOT NULL DEFAULT 0,
  value      TEXT NOT NULL,
  PRIMARY KEY (card_id, version, field_name, item)
) STRICT;

CREATE TABLE approvals (
  card_id      TEXT PRIMARY KEY REFERENCES cards (id) ON DELETE CASCADE,
  revision     INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  approved_at  TEXT NOT NULL
) STRICT;

CREATE TABLE audio_selections (
  card_id      TEXT PRIMARY KEY REFERENCES cards (id) ON DELETE CASCADE,
  revision     INTEGER NOT NULL,
  content_hash TEXT NOT NULL
) STRICT;

CREATE TABLE audio_selection_items (
  card_id      TEXT NOT NULL REFERENCES audio_selections (card_id) ON DELETE CASCADE,
  placement_id TEXT NOT NULL,
  PRIMARY KEY (card_id, placement_id)
) STRICT;

CREATE TABLE audio_files (
  key        TEXT PRIMARY KEY,
  voice_id   TEXT REFERENCES voices (id),
  text       TEXT,
  format     TEXT NOT NULL CHECK (format IN ('mp3', 'wav')),
  checksum   TEXT NOT NULL,
  size       INTEGER NOT NULL CHECK (size > 0 AND size <= 20000000),
  bytes      BLOB NOT NULL,
  created_at TEXT NOT NULL
) STRICT;

CREATE TABLE audio_clips (
  id           INTEGER PRIMARY KEY,
  card_id      TEXT NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
  revision     INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  placement_id TEXT NOT NULL,
  purpose      TEXT NOT NULL DEFAULT 'standard' CHECK (purpose IN ('standard', 'replacement')),
  request_key  TEXT NOT NULL,
  audio_key    TEXT REFERENCES audio_files (key),
  state        TEXT NOT NULL CHECK (state IN ('complete', 'failed', 'paused')),
  error        TEXT
) STRICT;
CREATE INDEX audio_clips_by_card ON audio_clips (card_id, placement_id);

CREATE TABLE deliveries (
  card_id        TEXT PRIMARY KEY,
  anki_profile   TEXT NOT NULL,
  deck_id        TEXT NOT NULL,
  deck_name      TEXT NOT NULL,
  note_type_id   TEXT,
  note_type_name TEXT NOT NULL,
  structure_id   TEXT REFERENCES note_type_structures (id),
  fingerprint    TEXT,
  revision       INTEGER NOT NULL,
  content_hash   TEXT NOT NULL,
  fields_hash    TEXT NOT NULL,
  payload_hash   TEXT NOT NULL,
  state          TEXT NOT NULL CHECK (state IN ('pending', 'creating', 'ambiguous', 'complete', 'failed', 'blocked')),
  intent         TEXT NOT NULL CHECK (intent IN ('create', 'update-existing', 'reconcile', 'unchanged', 'omit')),
  reason         TEXT NOT NULL,
  note_id        TEXT,
  audio_count    INTEGER NOT NULL DEFAULT 0,
  updated_at     TEXT NOT NULL
) STRICT;
CREATE INDEX deliveries_by_note ON deliveries (anki_profile, note_id);

CREATE TABLE delivered_anki_cards (
  card_id      TEXT NOT NULL REFERENCES deliveries (card_id) ON DELETE CASCADE,
  anki_card_id TEXT NOT NULL,
  position     INTEGER NOT NULL,
  PRIMARY KEY (card_id, anki_card_id)
) STRICT;

CREATE TABLE note_updates (
  id           TEXT PRIMARY KEY,
  card_id      TEXT NOT NULL,
  anki_profile TEXT NOT NULL,
  deck_id      TEXT NOT NULL,
  note_type_id TEXT NOT NULL,
  note_id      TEXT NOT NULL,
  revision     INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  before_hash  TEXT NOT NULL,
  identity_hash TEXT NOT NULL,
  after_hash   TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  audio_count  INTEGER NOT NULL DEFAULT 0,
  state        TEXT NOT NULL CHECK (state IN ('pending', 'writing', 'complete', 'ambiguous', 'conflict', 'not-applied')),
  reason       TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
) STRICT;
CREATE INDEX note_updates_by_card ON note_updates (card_id, created_at);
`,
  // 2 (AV-060): an update of a note-type card records the structure version it wrote.
  `
ALTER TABLE note_updates
  ADD COLUMN structure_id TEXT REFERENCES note_type_structures (id);
`,
  // 3 (AV-065): English Coach leaves the app. Its cards, history, and the audio
  // only its clips used are deleted; the kind check stays (a rebuild would be needed).
  `
DELETE FROM deliveries WHERE structure_id IS NULL;
DELETE FROM note_updates WHERE structure_id IS NULL;
CREATE TEMP TABLE english_coach_audio AS
  SELECT DISTINCT audio_clips.audio_key AS key FROM audio_clips
  JOIN cards ON cards.id = audio_clips.card_id
  WHERE cards.kind = 'english-coach' AND audio_clips.audio_key IS NOT NULL;
DELETE FROM cards WHERE kind = 'english-coach';
DELETE FROM audio_files
  WHERE key IN (SELECT key FROM english_coach_audio)
    AND key NOT IN (SELECT audio_key FROM audio_clips WHERE audio_key IS NOT NULL);
DROP TABLE english_coach_audio;
DELETE FROM settings WHERE key = 'delivery.namespace.english-coach';
`,
];
