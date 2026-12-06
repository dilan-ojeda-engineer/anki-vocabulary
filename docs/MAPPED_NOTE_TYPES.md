# Mapped note types — design

**Version:** 0.1

**Date:** November 22, 2026

**Status:** Proposed by AV-050 for the owner's review; recorded as [DEC-030](DECISIONS.md#dec-030--mapped-note-types-design). Implemented for review by AV-051 through AV-057 on November 22, 2026 (fake Anki and fake speech only); see Implementation notes at the end.

**Superseded in part (November 23, 2026):** the field roles below were replaced by structure validation, **Required** and **Needs audio** per field, in [DEC-031](DECISIONS.md#dec-031--structure-validation-instead-of-field-roles) (AV-060). The saved mappings, cards, audio, and receipts now live in the database ([DATABASE.md](DATABASE.md)), not in JSON files. The sections on identity, the fingerprint, approval, and preview isolation still apply.

**Scope:** How the app works with an Anki note type the user owns, rather than the app-owned English Coach note types described in [ANKI_NOTE_STRUCTURE.md](ANKI_NOTE_STRUCTURE.md). English Coach keeps its own profile, layouts, identity field, and behavior unchanged.

## Summary

| Question         | Decision                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Identity         | Receipt (collection, note ID, payload hash) as the authority, plus one app-added note tag `av-source::<card id>` for recovery. |
| Mapping          | A saved JSON record giving each field exactly one role; bound to Anki profile, note-type ID, and structure fingerprint.        |
| Fingerprint      | SHA-256 of the note-type kind, field names in order, and template names and HTML in order. CSS is excluded.                    |
| Approval         | The content hash also covers the profile version, mapping ID, and fingerprint. Enforced by the server as today.                |
| Preview          | Server-rendered subset of Anki template syntax, served as its own sandboxed document that blocks scripts and network requests.      |
| Content source   | Import keyed by the note type's field names: JSON, and since AV-061 also card text with field-name headings, CSV, and TSV ([DEC-032](DECISIONS.md#dec-032--the-app-never-creates-note-types-or-decks-in-anki)). No manual blank-card entry and no prompt in this phase. |
| Unsupported      | Cloze note types, and English Coach note types (they use their own profile).                                                   |

## Identity

The app must recognise a note it created in a note type it does not own, without editing that note type, and must recover a note creation whose Anki response was lost (the `ambiguous` receipt state).

### Options compared

| Option                                                             | Changes in Anki                                                  | Normal recognition                     | Recovery after a lost `notes.create` response                                                                                                                                                                                                            |
| ------------------------------------------------------------------ | ---------------------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Receipt alone (collection, Anki note ID, payload hash)          | None                                                             | Note ID from the receipt               | None that is safe. `notes.create` is synchronous and returns no operation handle, so a lost response leaves the note ID unknown. The only fallback is matching field content, which can match the user's own notes. The item must stay blocked for manual resolution. |
| B. Receipt plus an app-added tag `av-source::<card id>`            | One tag on each created note. The note type is not changed.      | Note ID from the receipt; tag confirms | Search `tag:av-source::<card id>` within the note type. Zero notes: not created, retry allowed. One note: adopt it after an exact field check. More than one: blocked.                                                                    |
| C. Opt-in identity field added to the note type with consent       | A new field on the user's note type, on every note of that type  | Search the field                       | Same as B, by searching the field.                                                                                                                                                                                                                       |

### Decision: B

- The receipt is the authority. It stores the Anki profile, note ID, card IDs, note-type ID, mapping ID, fingerprint, and payload (field values and their hash).
- **Updates** (AV-057) identify a note by the receipt's note ID and note-type ID only. The tag is not required: if the user removed it, the app shows a warning and does not add it back.
- **Recovery** of an `ambiguous` creation uses the tag only. `notes.create` is synchronous and returns no operation handle, so tag search is the one recovery path. Search `note:<note-type name> tag:av-source::<card id>` with a limit of 2, then keep only notes whose note-type ID matches and whose tag list contains that exact tag (Anki's `tag:` search ignores case and also matches child tags). Zero notes: not created, a retry is allowed. One note: adopt it after its fields match the receipt payload exactly. More than one: blocked. No retry happens before this check.
- Each created note gets the tag `av-source::<card id>` and the existing `anki-vocabulary` tag. Tags change the note, not the note type, so a shared note type, its templates, and other notes are untouched. The delivery confirmation (AV-056) says which tags are added. Known cost: Anki's browser sidebar lists one `av-source` child tag per delivered card.
- Option A is rejected because a lost response cannot be recovered safely. Option C is rejected for now because it edits a note type the user may share and changes every note of that type; it can be revisited if tags prove unreliable.

## Mapping

A mapping tells the app what each field of a note type means. Field names alone never assign a role.

### Field roles

Each field has exactly one role:

| Role      | Editing control          | Written to Anki as                                                  | Notes                                                                                |
| --------- | ------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `text`    | Plain text box           | Escaped text, line breaks as `<br>`                                 | The default for a new mapping.                                                       |
| `list`    | One entry per line       | Escaped entries joined by `<br>`                                    |                                                                                      |
| `target`  | Plain text box           | Escaped text                                                        | The vocabulary target. At most one per mapping. Can be voiced.                       |
| `example` | One entry per line       | Escaped entries joined by `<br>`                                    | Each entry can be voiced.                                                            |
| `audio`   | None (filled by the app) | `[sound:…]` tags of the selected clips, in entry order              | Names exactly one `target` or `example` field as its source.                         |
| `ignored` | None                     | Empty on create; left unchanged on update                           | For fields the app should not manage.                                                |

`text`, `list`, `target`, and `example` fields can be marked **required**; a card with an empty required field cannot be approved. Every field of the note type must appear in the mapping exactly once.

Further rules, checked when a mapping is saved:

- **First field:** Anki rejects a note whose first field is empty, so the first field must have the `text`, `list`, `target`, or `example` role and be required.
- **Audio:** each `target` or `example` field is voiced only if exactly one `audio` field names it; two `audio` fields cannot name the same source. A `target` or `example` field that no `audio` field names produces no audio items, so a missing destination is prevented at save time. A single field holding audio for several sources is not supported in this phase.
- **Lists:** entries are trimmed and blank lines dropped. List values are never parsed back out of Anki; edits made in Anki are detected by comparing fields with the receipt payload.
- **Card label:** the card list shows the `target` field, or the first field when the mapping has no `target`.

Before approval, the server also checks that at least one card template's front renders non-empty with the card's values, using the preview renderer. AV-056 confirms on a disposable Anki profile that Anki accepts such notes, and records how Anki's duplicate check on the first field behaves.

### Saved format

Mappings are stored by the server in the workspace data folder (`mappings.json`), not in the browser:

```json
{
  "version": 1,
  "mappings": [
    {
      "id": "uuid",
      "name": "Basic (and reversed card)",
      "ankiProfile": "User 1",
      "noteTypeId": "1700000000000",
      "noteTypeName": "Basic (and reversed card)",
      "fingerprint": "sha256 hex",
      "fields": [
        { "name": "Front", "role": "target", "required": true },
        { "name": "Back", "role": "text", "required": true },
        { "name": "Example", "role": "example", "required": false },
        { "name": "Audio", "role": "audio", "source": "Example" }
      ],
      "savedAt": "2026-11-22T00:00:00.000Z"
    }
  ]
}
```

`fields` is in the note type's field order. Saving a changed mapping creates a new ID, so a card and its approval always point at the exact mapping they were reviewed with.

### Stale mappings

A mapping is **stale** when, for its Anki profile and note-type ID, the current fingerprint differs or the note type no longer exists. A stale mapping cannot be used to approve, generate audio, deliver, or update. Remapping starts prefilled with the old roles for fields whose names still match, and the user must review and save it.

What a stale mapping means for existing work:

- **Old mappings are kept**, read only, because cards and receipts still point at them.
- **Prepared cards** move to the new mapping only when the user chooses to move them. Values carry over by field name for fields that still exist, and approval is cleared, so each card is reviewed again.
- **Delivered notes** become updatable again once a current mapping is saved for their note type. AV-057 loads them with that mapping and compares the note's fields with the receipt payload by field name to detect edits made in Anki.

Bound to the Anki profile name, as receipts are today: per [DEC-017](DECISIONS.md#dec-017--ankiconnect-protocol-for-the-feasibility-adapter), the app has no persistent collection identity, so a renamed profile or a different collection with the same profile name is not detected beyond the existing session checks.

## Structure fingerprint

The fingerprint is the SHA-256 hex digest of this canonical JSON, built from `noteTypes.get`:

```json
{
  "kind": "normal",
  "fields": ["Front", "Back", "Example", "Audio"],
  "templates": [{ "name": "Card 1", "questionHtml": "…", "answerHtml": "…" }]
}
```

- **Requires remapping:** renaming, adding, removing, or reordering fields; adding, removing, renaming, or reordering templates; any change to template front or back HTML; changing the note-type kind.
- **Does not require remapping:** CSS, the note-type name, the sort field, and deck or field display options. The preview always uses the current CSS.
- Template HTML is included because it decides which fields appear and how many cards a note creates.

## Approval

- A mapped card's content hash is the SHA-256 of `{ profileVersion: "mapped-1", mappingId, fingerprint, fields }`, where `fields` holds every mapped field's value in field order, including empty values. `audio` and `ignored` fields are not part of the reviewed content.
- Approval stores the revision and that hash, exactly as for English Coach. Editing a field, changing the card's mapping, or a fingerprint change clears approval.
- `WorkspaceStore` checks approval before audio generation and delivery, so browser state never counts as approval. The audio selection is bound to the approved revision, as today.

## Preview isolation

Third-party template HTML, CSS, and scripts must not reach app commands, the session token, credentials, workspace data, or the network.

- **Rendering:** the server substitutes field values into the template. Values are escaped as they will be written to Anki. Supported syntax: `{{Field}}`, `{{#Field}}…{{/Field}}`, `{{^Field}}…{{/Field}}`, `{{FrontSide}}`, and the `text:` filter. Other filters and special fields render as a visible placeholder such as `[hint: not shown in preview]`.
- **Frame:** the server serves the rendered page as its own document at a read-only preview URL, with the response header `Content-Security-Policy: sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:`. The UI shows it in `<iframe sandbox="" src="…">`. Together these give the page an opaque origin (no access to the app's page, cookies, or session token), no scripts, forms, popups, or top-level navigation, and no network requests, including CSS `@import` and remote fonts or images. A `srcdoc` frame is not used because it inherits the app page's policy, whose `style-src 'self'` would block the template's inline CSS.
- **Navigation:** links or `<meta http-equiv="refresh">` in a template could still navigate the frame itself. The app page's policy (`default-src 'self'`, which also governs frames) blocks other sites, and an app page loaded inside the sandboxed frame cannot run scripts. AV-052 tests link clicks and refresh tags.
- **Cannot be shown:** template scripts and anything that depends on them; Anki media files (images, fonts, audio) — `[sound:…]` tags show as a placeholder; `{{type:}}` answer input; `{{tts}}`; `hint:` interaction; cloze; Anki's night-mode and platform classes; and add-on template features.
- Preview is read only and never calls Anki. A preview that differs from Anki's real rendering is shown with the note "Preview approximates Anki; scripts and media are not shown."

## Content source

- **Decision:** JSON import. The JSON is an array of objects keyed by the mapping's field names. `list` and `example` fields take an array of strings; other fields take a string. Unknown keys, missing required values, and values for `audio` or `ignored` fields are import issues, reported per entry as the current importer does.
- The user chooses a saved, current mapping before importing; the cards keep that mapping's ID.
- Rejected for this phase: manual blank-card entry (useful for one-off notes, but not needed to prepare batches) and a per-profile generation prompt (the app does not generate text, see [DEC-024](DECISIONS.md#dec-024--pause-av-005-without-adopting-a-text-provider)). Either can be added later.

## Effect on later tasks

| Task   | Change from these decisions                                                                                                                                                       |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AV-051 | Show the fingerprint defined above. Show cloze note types as unsupported and English Coach note types as built in; neither can be mapped. Show "up to N cards" per note (one per template). |
| AV-052 | Implement the rendering subset and the separately served sandboxed preview document above; list the features that cannot be shown. Confirm in a real browser that template CSS applies and that scripts, network requests, and navigation stay blocked.                                                                             |
| AV-053 | Use the six roles, the required flag, and one source per `audio` field, with the first-field and audio rules. Save to `mappings.json`; a changed mapping gets a new ID and old mappings are kept read only. Prefill remapping by field name.                 |
| AV-054 | Saved cards gain a profile and mapping ID (a workspace schema migration). Use the `mapped-1` content hash. Import from JSON keyed by field names. Check before approval that a template front renders non-empty. Let the user move prepared cards to a new mapping, clearing approval.                                  |
| AV-055 | Audio items come from `target` and `example` fields; clips go to the `audio` field that names that source, in entry order.                                                        |
| AV-056 | Add the `av-source::<card id>` and `anki-vocabulary` tags and show them in the confirmation. Recover ambiguous creation by tag search. Store the receipt contents listed under Identity, including the actual card IDs. Confirm Anki's handling of an empty first field and duplicates. |
| AV-057 | Load only notes with a receipt. Recheck note ID and note type, and require a current mapping; report a missing tag as a warning; compare current fields to the receipt's payload to detect edits made in Anki. Leave `ignored` fields unchanged. |

## Implementation notes

Recorded on November 22, 2026, where the implementation refines the decisions above:

- **Card storage:** mapped cards live in their own file, `mapped-cards.json`, rather than in `workspace.json`. English Coach cards and their schema are unchanged, so no workspace migration was needed. Audio records and receipts also have their own files: `audio/mapped-audio.json` and `delivery/mapped-delivery.json`.
- **Cards view:** ~~a switch shows either English Coach cards or mapped note type cards, rather than one mixed list.~~ Replaced by AV-062 (December 5, 2026): one **Cards** page lists the cards of every note type, with the full review, audio, focus review, and send workflow, plus **Delete card**. English Coach cards are no longer shown ([CARDS_REWORK_PLAN.md](CARDS_REWORK_PLAN.md)).
- **Saved format:** each mapping also stores its template names, in order (`templates`); they are fixed by the fingerprint.
- **Audio placement IDs:** `<audio field index>:<entry index>`.
- **Receipts:** an update in progress is saved as `pending` before `notes.update`; when a reply is lost, the note is compared with the pending values (applied: recorded) or the previous values (not applied: dropped).
- **Update readiness:** a delivered note can be updated when at least one managed field would change; `ignored` fields are never written or compared.

