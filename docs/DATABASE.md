# Database — schema design

**Version:** 0.3

**Date:** November 22, 2026

**Status:** Draft 1 approved by the owner on November 22, 2026, and implemented for review by AV-059 on November 23, 2026 for English Coach cards, audio, delivery, updates, speech voices, and preferences. AV-060 (November 23, 2026, for review) moved the note-type structures, cards, audio clips, receipts, and updates into the same tables and added migration 2. AV-065 (December 6, 2026, for review) deleted English Coach from the app with migration 3; the English Coach parts below are history. Changes found while implementing are listed under Implementation notes.

**Scope:** Where the local web app keeps its data once JSON files are retired: one SQLite file, `app.db`, in the data folder (`%LOCALAPPDATA%\AnkiVocabularyStudio` by default). It covers English Coach cards and cards for the owner's own note types, which share one set of tables, together with structure validation, audio, speech accounts, sending to Anki, updates, and preferences.

## Decisions

- **One database, no app data files.** The JSON stores, the audio cache, and the browser preferences move into `app.db`. SQLite is the version built into Node (`node:sqlite`), so nothing extra is installed.
- **Speech keys stay outside the database.** Each speech account's secret stays Windows-encrypted in the credentials folder, one entry per account. A copy or backup of `app.db` therefore never contains a key. Account details (provider, label) are in the database.
- **Several speech accounts and providers,** such as ElevenLabs, Fish Audio and others, each with their own voices. A voice is never edited: a change makes a new row, so every clip records exactly which voice made it.
- **Real tables.** Field values are rows, not JSON text inside a column.
- **Card content is temporary.** A card's field values, pasted text, approval, audio choice and audio are kept while it is worked on, and after it is sent, **until the owner chooses Clear sent cards**.
  - Clearing keeps only the card's **target** (its first-field value, used for the duplicate check), its Anki note ID, and **hashes**. A hash is a SHA-256 fingerprint of the values written to Anki: the same values give the same hash, and the text can't be recovered from it.
  - Anki is the record of what is in a note. To change a cleared note, the app reads it back from Anki into a new draft.
- **Shared tables** for English Coach and note-type cards (`cards.kind`), so a feature such as audio, sending, updating or clearing is built once.
- **Duplicates follow Anki's rule:** a card whose note type and first-field value match an existing note updates that note in place, instead of creating a second one.

## Conventions

- Every table is `STRICT`, and foreign keys are on (`PRAGMA foreign_keys = ON`).
- App IDs are UUID text. Anki IDs are text, because they exceed JavaScript's safe integer range.
- Times are ISO-8601 UTC text. Booleans are `INTEGER` restricted to 0 or 1.
- The schema version is `PRAGMA user_version`. Migrations run in order at startup, each in one transaction. A database from a newer app version is refused.
- Every row read is checked with the app's Zod schemas, and bad data fails closed.

## Diagram

```mermaid
erDiagram
  SPEECH_ACCOUNTS ||--o{ VOICES : has
  VOICES ||--o{ VOICE_SETTINGS : has
  VOICES ||--o{ AUDIO_FILES : made
  NOTE_TYPE_STRUCTURES ||--|{ STRUCTURE_FIELDS : has
  NOTE_TYPE_STRUCTURES ||--|{ STRUCTURE_TEMPLATES : has
  NOTE_TYPE_STRUCTURES ||--o{ CARDS : validates
  CARDS ||--o{ CARD_FIELD_VALUES : "draft, cleared"
  CARDS ||--o| APPROVALS : "draft, cleared"
  CARDS ||--o| AUDIO_SELECTIONS : "draft, cleared"
  AUDIO_SELECTIONS ||--o{ AUDIO_SELECTION_ITEMS : lists
  CARDS ||--o{ AUDIO_CLIPS : "draft, cleared"
  AUDIO_FILES ||--o{ AUDIO_CLIPS : "reused by"
  CARDS ||--o| DELIVERIES : kept
  DELIVERIES ||--o{ DELIVERED_ANKI_CARDS : made
  CARDS ||--o{ NOTE_UPDATES : kept
```

`settings` stands alone. "Draft, cleared" marks the content that **Clear sent cards** deletes.

## Tables

### Settings, speech accounts, and voices

```sql
-- Preferences and app facts, one value per key: 'import.format', 'deck.last',
-- 'delivery.namespace.english-coach', 'delivery.namespace.note-type', ...
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;

-- No secret here: each account's key is Windows-encrypted outside the database.
CREATE TABLE speech_accounts (
  id         TEXT PRIMARY KEY,
  provider   TEXT NOT NULL,          -- 'elevenlabs', 'fish-audio', ...
  label      TEXT NOT NULL,          -- the owner's name for it
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at TEXT NOT NULL
) STRICT;

-- Never edited: a change makes a new row.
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

-- Provider-specific options such as stability or speed.
CREATE TABLE voice_settings (
  voice_id TEXT NOT NULL REFERENCES voices (id) ON DELETE CASCADE,
  name     TEXT NOT NULL,
  value    TEXT NOT NULL,
  PRIMARY KEY (voice_id, name)
) STRICT;
```

### Note type structures

The owner's structure validation for one of their note types. Every save adds a new version, and older versions are kept for the cards and receipts that use them.

```sql
CREATE TABLE note_type_structures (
  id             TEXT PRIMARY KEY,
  anki_profile   TEXT NOT NULL,
  note_type_id   TEXT NOT NULL,      -- Anki's ID
  note_type_name TEXT NOT NULL,
  fingerprint    TEXT NOT NULL,      -- SHA-256 of fields and templates; detects changes made in Anki
  saved_at       TEXT NOT NULL
) STRICT;
CREATE INDEX structures_by_note_type
  ON note_type_structures (anki_profile, note_type_id, saved_at);

-- In Anki's field order.
CREATE TABLE structure_fields (
  structure_id TEXT NOT NULL REFERENCES note_type_structures (id) ON DELETE CASCADE,
  position     INTEGER NOT NULL,
  name         TEXT NOT NULL,
  required     INTEGER NOT NULL CHECK (required IN (0, 1)),
  needs_audio  INTEGER NOT NULL CHECK (needs_audio IN (0, 1)),
  sound_field  TEXT,                 -- where the sound goes; NULL with needs_audio = 1 means this field
  PRIMARY KEY (structure_id, position),
  UNIQUE (structure_id, name)
) STRICT;

-- Card template names, fixed by the fingerprint.
CREATE TABLE structure_templates (
  structure_id TEXT NOT NULL REFERENCES note_type_structures (id) ON DELETE CASCADE,
  position     INTEGER NOT NULL,
  name         TEXT NOT NULL,
  PRIMARY KEY (structure_id, position)
) STRICT;
```

### Cards

```sql
-- Kept for good; holds no content once cleared.
CREATE TABLE cards (
  id             TEXT PRIMARY KEY,
  kind           TEXT NOT NULL CHECK (kind IN ('english-coach', 'note-type')),
  structure_id   TEXT REFERENCES note_type_structures (id),
  format_version TEXT NOT NULL,      -- 'av005-5', 'mapped-2', ...
  position       INTEGER NOT NULL,   -- order in the card list
  target         TEXT NOT NULL,      -- first-field value, normalized; duplicate check
  original_text  TEXT,               -- pasted text; NULL once cleared
  included       INTEGER NOT NULL CHECK (included IN (0, 1)),
  revision       INTEGER NOT NULL CHECK (revision > 0),
  content_hash   TEXT NOT NULL,
  imported_at    TEXT NOT NULL,
  cleared_at     TEXT,               -- set by Clear sent cards
  CHECK ((kind = 'note-type') = (structure_id IS NOT NULL))
) STRICT;
CREATE INDEX cards_by_target ON cards (kind, structure_id, target);

-- Draft content, deleted when cleared. A list field has one row per item; an
-- empty field or empty list has no rows. 'original' keeps the imported value.
CREATE TABLE card_field_values (
  card_id    TEXT NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
  version    TEXT NOT NULL CHECK (version IN ('current', 'original')),
  field_name TEXT NOT NULL,
  item       INTEGER NOT NULL DEFAULT 0,
  value      TEXT NOT NULL,
  PRIMARY KEY (card_id, version, field_name, item)
) STRICT;

-- Approval of one exact revision.
CREATE TABLE approvals (
  card_id      TEXT PRIMARY KEY REFERENCES cards (id) ON DELETE CASCADE,
  revision     INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  approved_at  TEXT NOT NULL
) STRICT;

-- Which clips the owner chose for one revision.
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
```

### Audio

```sql
-- Shared: the same text and voice reuse one file. Replaces audio/artifacts.
CREATE TABLE audio_files (
  key        TEXT PRIMARY KEY,       -- SHA-256 of text + voice
  voice_id   TEXT REFERENCES voices (id), -- NULL only for audio imported from before the database
  text       TEXT,                   -- NULL only for audio imported from before the database
  format     TEXT NOT NULL CHECK (format IN ('mp3', 'wav')),
  checksum   TEXT NOT NULL,          -- SHA-256 of the bytes
  size       INTEGER NOT NULL CHECK (size > 0 AND size <= 20000000),
  bytes      BLOB NOT NULL,
  created_at TEXT NOT NULL
) STRICT;

-- A card's clip history: retries are added, never overwritten, and the latest
-- record for a placement and revision counts. Its text and voice come from its file.
CREATE TABLE audio_clips (
  id           INTEGER PRIMARY KEY,
  card_id      TEXT NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
  revision     INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  placement_id TEXT NOT NULL,
  purpose      TEXT NOT NULL DEFAULT 'standard' CHECK (purpose IN ('standard', 'replacement')),
  request_key  TEXT NOT NULL,
  audio_key    TEXT REFERENCES audio_files (key), -- NULL until generated
  state        TEXT NOT NULL CHECK (state IN ('complete', 'failed', 'paused')),
  error        TEXT
) STRICT;
CREATE INDEX audio_clips_by_card ON audio_clips (card_id, placement_id);
```

### Sending and updating

These tables hold hashes, not field values.

```sql
-- The receipt: what was sent, where, and the outcome. Kept for good. No foreign
-- key to cards: a receipt is kept even when its local card is missing.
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
  fields_hash    TEXT NOT NULL,      -- hash of the field values written to Anki
  payload_hash   TEXT NOT NULL,      -- fields + audio, to confirm a prepared send
  state          TEXT NOT NULL CHECK (state IN ('pending', 'creating', 'ambiguous', 'complete', 'failed', 'blocked')),
  intent         TEXT NOT NULL CHECK (intent IN ('create', 'update-existing', 'reconcile', 'unchanged', 'omit')),
  reason         TEXT NOT NULL,
  note_id        TEXT,               -- Anki note ID, once known
  audio_count    INTEGER NOT NULL DEFAULT 0,
  updated_at     TEXT NOT NULL
) STRICT;
CREATE INDEX deliveries_by_note ON deliveries (anki_profile, note_id);

-- The Anki cards the note made, one per template.
CREATE TABLE delivered_anki_cards (
  card_id      TEXT NOT NULL REFERENCES deliveries (card_id) ON DELETE CASCADE,
  anki_card_id TEXT NOT NULL,
  position     INTEGER NOT NULL,
  PRIMARY KEY (card_id, anki_card_id)
) STRICT;

-- Every update of a note already in Anki; enough to settle an unconfirmed
-- update after a restart without keeping any field values.
CREATE TABLE note_updates (
  id           TEXT PRIMARY KEY,
  card_id      TEXT NOT NULL,
  anki_profile TEXT NOT NULL,
  deck_id      TEXT NOT NULL,
  note_type_id TEXT NOT NULL,
  note_id      TEXT NOT NULL,
  revision     INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  before_hash  TEXT NOT NULL,        -- the note and its cards in Anki just before the update
  identity_hash TEXT NOT NULL,       -- card IDs, tags, and scheduling, which must not change
  after_hash   TEXT NOT NULL,        -- the field values the update writes
  payload_hash TEXT NOT NULL,        -- the receipt's payload after the update
  audio_count  INTEGER NOT NULL DEFAULT 0,
  state        TEXT NOT NULL CHECK (state IN ('pending', 'writing', 'complete', 'ambiguous', 'conflict', 'not-applied')),
  reason       TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
) STRICT;
CREATE INDEX note_updates_by_card ON note_updates (card_id, created_at);
```

**Migration 2 (AV-060).** An update of a card for one of your own note types records the structure version it wrote, so a lost reply can be settled against the right fields. English Coach updates leave it NULL.

```sql
ALTER TABLE note_updates
  ADD COLUMN structure_id TEXT REFERENCES note_type_structures (id);
```

**Migration 3 (AV-065).** English Coach is deleted from the app. Its receipts and updates (`structure_id` NULL), its cards with their values, approvals, audio choices, and clips, and the audio files that only its clips used are deleted, with its delivery setting. Notes already in Anki are not touched. The `cards.kind` check still allows `english-coach`, because changing it would mean rebuilding the table; no code writes that kind any more.

```sql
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
```

## Rules the schema supports

- **Edited in Anki:** the app hashes the note's current managed values in Anki and compares the result with `deliveries.fields_hash`, or with the latest completed `note_updates.after_hash`. When they differ, the note shows **Edited in Anki** and is never overwritten.
- **Lost reply:** before creating a note, the app searches Anki for the card's note type and `cards.target`. A note found there is recorded, not created again.
- **Clear sent cards:** this is allowed only for cards whose delivery is `complete` and that have no update `pending` or `writing`. One transaction:
  - deletes `card_field_values`, `approvals`, `audio_selections` (and their items, by cascade) and `audio_clips`;
  - deletes every `audio_files` row that no clip uses any more;
  - sets `original_text = NULL` and `cleared_at`.
- **Changing a cleared note:**
  1. The app reads the note from Anki.
  2. It checks the note's hash against the last hash recorded.
  3. It writes the values back into `card_field_values` as a new draft, with a new revision and `cleared_at = NULL`.
- **Never deleted:** a sent card and its `deliveries` row, the record of what is in Anki.
- **Structure changed in Anki:** when the fingerprint no longer matches, saving again adds a new structure version. Draft cards move to it; sent and cleared cards keep the version they were sent with.

## Workflows and the tables they touch

The example below follows a note type "My Vocab" (Word, Meaning, Sentence, Word audio) and two cards, "resilient" and "thrive". Each row below is one step: R = read, I = insert, U = update, D = delete.

| # | Workflow step | Tables | What happens in Anki |
|---|---|---|---|
| 1 | Add a speech account and a voice | I `speech_accounts`, I `voices`, I `voice_settings` | Nothing (the key is saved Windows-encrypted outside the database). |
| 2 | Save the structure of "My Vocab" | I `note_type_structures`, I `structure_fields` (×4), I `structure_templates` (×2) | Reads note types only. |
| 3 | Import two cards (a third, missing Meaning, is refused) | R structures, I `cards` (×2), I `card_field_values`, U `settings` (`import.format`) | Checks the fingerprint only. |
| 4 | Approve both cards | R `cards`, I `approvals` (×2) | Nothing. |
| 5 | Edit card 1, which clears its approval | U `card_field_values`, U `cards` (revision 2, new hash), D `approvals` | Nothing. |
| 6 | Generate audio | I `audio_selections`, I `audio_selection_items`, I `audio_files` (×2), I `audio_clips` (×2) | Nothing; the speech provider makes 2 clips. |
| 7 | Send card 1; the reply is lost | R card, values and audio; I `deliveries` (`ambiguous`, `create`) | Search `Word:resilient` finds 0 notes; store the media; `notes.create`; the reply is lost. |
| 8 | Send card 1 again | U `deliveries` (`complete`, `reconcile`, `note_id`), I `delivered_anki_cards` (×2) | Search `Word:resilient` finds 1 note; nothing is created. |
| 9 | Send card 2, a duplicate of a note made by hand | I `deliveries` (`update-existing`), I `note_updates`, I `delivered_anki_cards` | Search `Word:thrive` finds 1 note; `notes.update` changes it in place. |
| 10 | Load notes (card 2 was edited in Anki) | R `deliveries`, R `note_updates` | `notes.get`; the hashes differ, so it shows **Edited in Anki**. |
| 11 | Edit card 1 after sending, then update Anki | U `card_field_values`, U `cards`, U `approvals`, U `audio_selections`, I `audio_clips` (reuses the audio file), I `note_updates`, U `deliveries.fields_hash` | `notes.get` (the hash matches), then `notes.update`. |
| 12 | Clear sent cards | D `card_field_values`, `approvals`, `audio_selection_items`, `audio_selections`, `audio_clips`, unused `audio_files`; U `cards` (`original_text = NULL`, `cleared_at`) | Nothing; the notes and their audio stay in Anki. |
| 13 | Change a cleared card 1 | R `deliveries`, I `card_field_values` (read back from Anki), U `cards` (new revision, `cleared_at = NULL`) | `notes.get` (read only). |
| 14 | "My Vocab" gains a field in Anki | I `note_type_structures` (new version), I `structure_fields`, I `structure_templates`, U draft `cards.structure_id` | Reads note types only. |

## Where today's data goes (one-time import)

On first start with `app.db`, the existing files are imported in one transaction. Each file is then renamed `*.imported` and kept as a backup.

Since AV-065 (December 6, 2026) the English Coach files (`workspace.json`, `audio/audio.json`, `delivery/delivery.json`, `delivery/updates.json`) and the shared `audio/artifacts/*` are no longer imported: an install that never had `app.db` leaves them in place, unread, and audio for note-type cards from those files is generated again. The rows below for those files are history.

| Today | Goes to |
|---|---|
| `workspace.json`, `mapped-cards.json` | `cards`, `card_field_values`, `approvals`, `audio_selections`, `audio_selection_items` |
| `mappings.json` | `note_type_structures`, `structure_fields`, `structure_templates` |
| `audio/audio.json`, `audio/mapped-audio.json`, `audio/artifacts/*` | `audio_clips`, `audio_files` |
| `delivery/delivery.json`, `delivery/mapped-delivery.json` | `deliveries` and `delivered_anki_cards`; the hashes are computed from the stored field values, which are then not kept |
| `delivery/updates.json` and mapped pending updates | `note_updates` (hashes only) |
| Browser preferences | `settings` (read once from the browser) |
| `AnkiVocabularyStudioCredentials\elevenlabs.dpapi` | a `speech_accounts` row; the key itself stays encrypted outside the database |

The note-type files (`mappings.json`, `mapped-cards.json`, `audio/mapped-audio.json`, `delivery/mapped-delivery.json`) are imported by migration 2, inside its transaction, and renamed `*.imported` once it commits. They were saved in the old role format (DEC-030) and are converted ([DEC-031](DECISIONS.md#dec-031--structure-validation-instead-of-field-roles)):

- an `audio` field voicing X becomes X with `needs_audio = 1` and `sound_field` = that field; other roles keep `required`;
- list values become one line per entry, so content hashes are recomputed; approvals, audio choices, and clips of these cards are dropped (their audio files stay, so generating again reuses exact matches);
- receipts keep `fields_hash` only, and a card unchanged since sending keeps counting as sent; an unconfirmed update becomes a `note_updates` row in state `writing`.

## Open points

1. **The `original` field values:** they are kept only to show what changed since import. If that view isn't needed, drop them and halve the draft rows.
2. **The English Coach update snapshot:** today `delivery/updates.json` keeps a full copy of the note and its cards before each update. This draft keeps hashes only. Before AV-059 is built, confirm that nothing in `note-update-service.ts` needs the full copy. Closed: English Coach updates and `note-update-service.ts` were removed by AV-065.
3. **Database size:** audio lives inside `app.db`. Clear sent cards keeps it small, and SQLite handles files of hundreds of megabytes without trouble.

## Implementation notes (AV-059)

Found while building AV-059 and reflected in the SQL above:

- **One open connection per data folder.** Opening the file took about 140 ms on Windows, against about 0.1 ms for a write on an open connection, so `database.ts` keeps the connection open and the server closes it when it stops. The journal is WAL with `synchronous = NORMAL`: an app crash loses nothing; a power cut can lose the last write. That is safe here because sending always checks Anki before creating a note.
- **Present-but-empty field values.** A row with `item = -1` and an empty value marks a field that is present but empty (null text or an empty list). An absent field has no rows. Saved values come back exactly, so content hashes still match.
- **Voices** are identified by a hash of their exact speech configuration, so equal setups share one row. Each provider gets a default account the first time it is used (`default-<provider>`). Choosing between several accounts in the app is not built yet; the existing ElevenLabs key still lives in the credentials folder.
- **`audio_files.voice_id` and `text` may be NULL** only for audio imported from before the database whose clip records did not name them (the mapped note-type clips).
- **`audio_clips` has no unique constraint.** It is a history: a retry adds a record, and the latest record counts.
- **No foreign key from `deliveries` or `note_updates` to `cards`.** A receipt must be kept, and reported, even when its local card is missing.
- **`note_updates` has five more columns** (`deck_id`, `note_type_id`, `identity_hash`, `payload_hash`, `audio_count`). With them, an unconfirmed English Coach update is settled after a restart from hashes only. The full copy of the note is kept in memory only while a preview is open.
- **Audio for a cleared card plays from Anki.** When the app no longer has a clip, it reads the audio from Anki's media, after checking the note's fields against the receipt's hash.
- **A damaged audio file is replaced** when the same clip is generated again, as the earlier file cache did.

## Implementation notes (AV-060)

- **Note-type receipts compare by structure.** `deliveries.fields_hash` for a note-type card is the hash of the structure's fields in order, so a field added to the note type later doesn't make a note look edited. The **Edited in Anki** check and a lost reply are settled against the structure version recorded on the receipt or the update.
- **An unconfirmed note-type update** is a `note_updates` row in state `writing` with `structure_id` set (migration 2). It ends as `complete` or `not-applied` when the app sees the note in Anki. Its `identity_hash` covers the note's card IDs and tags.
- **Delivery namespace** for note-type media names is the setting `delivery.namespace.note-types`.
- **Clear sent cards** clears note-type cards since AV-065 (before that, English Coach cards only). Audio files are deleted only when no clip of any card kind uses them.
