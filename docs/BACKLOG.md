# Development backlog

**Version:** 0.7

**Date:** December 6, 2026

**Status:** AV-028 through AV-036, the first local-web implementation sequence, were accepted by the owner on November 15, 2026. AV-037, the first of the deferred local-web follow-ups, was accepted on November 21, 2026; AV-038 was discarded by the owner on November 22, 2026, without being started, and AV-039 remains deferred. On November 22, 2026 AV-039 was broken into AV-050 through AV-058; AV-050's decisions were accepted by the owner on December 4, 2026; AV-051 through AV-058 were implemented for review on November 22, 2026, and on December 4, 2026 the owner marked them replaced by AV-059 to AV-064. On November 22, 2026 the owner clarified the AV-039 requirements; the rework is AV-059 to AV-064. AV-059 (SQLite storage) and AV-060 (structure validation) were accepted by the owner on December 4, 2026; The AV-039 branch work (AV-050 to AV-060) was merged to `main` on December 4, 2026, at the owner's request; AV-061 (import by note type) was accepted by the owner and merged to `main` on December 5, 2026; AV-062 (one Cards page) was merged to `main` on December 6, 2026, at the owner's request, and accepted by the owner on December 6, 2026; AV-066 was deferred by the owner on December 6, 2026 (notes already sent to Anki aren't updated for now); AV-065 was merged to `main` and accepted by the owner on December 6, 2026. AV-063 was deferred by the owner on December 6, 2026 (a duplicate first field keeps showing **Not sent**, because notes already in Anki aren't updated for now). AV-064 was run, merged to `main`, and accepted by the owner on December 6, 2026. AV-067 (duplicate first-field warning before sending) was merged to `main` on December 6, 2026 and awaits owner acceptance. AV-040 through AV-049, the Option B UI redesign, were accepted on November 16, 2026. AV-001 through AV-027 remain historical Electron-first records and must not be started automatically. Listing a task does not assign it or authorize work; the user selects each task explicitly.

The owner accepted the [local web direction and initial requirements](LOCAL_WEB_PLAN.md) on November 2, 2026. The current backlog divides that workflow into small reviewable outcomes. It preserves the old IDs instead of reusing AV-006 through AV-027, so commits and evidence remain unambiguous.

## Current local-web task inventory

| ID | Outcome | Priority / phase | State | Owner / reviewer | Dependencies |
|---|---|---|---|---|---|
| AV-028 | Read-only loopback web foundation with Anki status and deck discovery | P0 / foundation | Done; accepted by the owner on November 15, 2026 | Unassigned / Unassigned | Reuses AV-002 tooling and AV-004 Anki contracts |
| AV-029 | Paste/import English Coach cards and save the pending queue locally for offline use | P0 / import | Done; accepted by the owner on November 15, 2026 | Unassigned / Unassigned | AV-028; accepted import fixtures and local store requirements |
| AV-030 | Review, edit, include/exclude, copy, and preview cards one by one | P0 / review | Done; accepted by the owner on November 15, 2026 | Unassigned / Unassigned | AV-029; English Coach profile/template |
| AV-031 | Enforce exact-revision content approval outside React and invalidate it on edits | P0 / safety | Done; accepted by the owner on November 15, 2026 | Unassigned / Unassigned | AV-030; relevant AV-003 contracts |
| AV-032 | Extract and select target/front/additional-example audio items | P0 / audio preparation | Done; accepted by the owner on November 15, 2026 | Unassigned / Unassigned | AV-031; English Coach audio-field rules |
| AV-033 | Generate, cache, play, compare, and retry audio individually or in batches | P0 / audio | Done; accepted by the owner on November 15, 2026 | Unassigned / Unassigned | AV-032; selected TTS provider/voice and confirmed allowance |
| AV-034 | Create approved English Coach notes with audio in an explicitly selected Anki deck | P0 / delivery | Done; accepted by the owner on November 15, 2026 | Unassigned / Unassigned | AV-028, AV-031, AV-033; disposable Anki profile |
| AV-035 | Load supported notes and safely update fields or replace one audio placement in place | P0 / update | Done; accepted by the owner on November 15, 2026 | Unassigned / Unassigned | AV-034; stable identity and reconciliation evidence from AV-004 |
| AV-036 | Demonstrate and accept the complete five-card local workflow | P0 / acceptance gate | Done; accepted by the owner on November 15, 2026 | Unassigned / Unassigned | AV-029 through AV-035 |

Only one of these tasks should be treated as the active implementation task unless the team explicitly coordinates parallel work. A task becomes Done only after its acceptance evidence is reviewed and accepted; a passing implementation review alone is not product acceptance.

## Deferred local-web follow-ups

The owner requested these future tasks on November 3, 2026, after the [Anki note structure review](ANKI_NOTE_STRUCTURE.md). They do not block the existing AV-034 acceptance or start AV-035 automatically. Their implementation order and human assignments remain to be selected.

| ID | Outcome | Priority / phase | State | Owner / reviewer | Dependencies |
|---|---|---|---|---|---|
| AV-037 | Define and implement a smaller versioned English Coach note layout for new notes, with legacy compatibility | P2 / usability | Done; accepted by the owner on November 21, 2026 | Unassigned / Unassigned | AV-034, AV-035; note structure review |
| AV-038 | Preview and migrate supported existing notes to the smaller layout while preserving identity and scheduling | P2 / compatibility | Discarded by the owner on November 22, 2026; not started | Unassigned / Unassigned | AV-037; disposable studied-note fixtures |
| AV-039 | Select Anki note/card templates and adapt editing, preview, and audio controls through saved field mappings | P2 / flexibility | Done; closed by the owner on December 6, 2026. Broken into AV-050 through AV-058, reworked as AV-059 to AV-066 (AV-051 to AV-058 replaced December 4, 2026): AV-059 to AV-062, AV-064, and AV-065 accepted; AV-063 and AV-066 deferred | Unassigned / Unassigned | AV-035; explicit mapping/identity design for supported and arbitrary note types |

### AV-037 — Simplify Anki note metadata

- Finalize and version the recommended layout: retain teaching/audio fields plus `AvSourceId` and `AvProfileVersion`; keep revision/hash tracking in app storage and omit `AvContent` from new notes.
- Preserve the exact official learning structure and audio placements. Document which internal fields remain visible in Anki's editor.
- Continue recognizing existing layouts for supported loading, identity searches, receipt comparisons, and reconciliation. Do not silently alter or reject all existing notes merely because new notes use a newer layout.
- Review field order for editor usability. If `AvSourceId` moves away from the first field, verify native duplicate behavior and maintain source-identity protection before adopting that order.
- Verify new-note creation, repeat/restarted delivery, ambiguous-response reconciliation, manual Anki edits, and legacy compatibility with fake providers and disposable Anki data. Re-read actual teaching/audio fields rather than trusting old snapshots or stored metadata as proof of approval.
- Exclude conversion of existing notes; that is AV-038. Specification and schema changes require review before implementation is accepted.

Implementation evidence on November 16, 2026 (the owner approved the design before implementation):
- Layouts: `anki-template.ts` defines layout v1 (unchanged) and layout v2. Layout v2 is `AvSourceId`, then the teaching fields, then the audio fields, then `AvProfileVersion`, on its own note type `AV_EnglishCoach_v2_<workspace>` tagged `english-coach-v2`. Templates, CSS, sort field, and audio placement are unchanged. `coachFieldsFromNote` reads teaching content back from the fields. The layout, the field-order decision (keep `AvSourceId` first), and the editor-visible fields are documented in [ANKI_NOTE_STRUCTURE.md](ANKI_NOTE_STRUCTURE.md#layout-v2-av-037).
- Delivery (`delivery-service.ts`): finds the owned note types of both layouts and verifies each exactly. New notes are created on v2. An existing note is compared against its own layout's payload, so repeat delivery and lost-response reconciliation work for both layouts. Saved receipts must point at an owned note type that exists. A v1 receipt no longer blocks v2 creation, and an unknown or missing note type still blocks.
- In Anki updates (`note-update-service.ts`): accept notes of either layout, read content from the teaching fields instead of `AvContent` (checked against the receipt's content hash, the profile version, and an exact re-encoding), and patch a note within its own layout. Nothing is migrated.
- Tests: the fake Anki supports several note types. New tests cover v2 note fields, tag, and note type; a legacy v1 note recognised as unchanged while a second card is created on a new v2 note type; a note on an unowned note type blocked; a v1 note loaded and updated in place, keeping its layout; a tampered v1 `AvContent` still rejected; and exact round-trips of escaped text, line breaks, a null optional field, and five examples for both layouts. Existing delivery, reconciliation, external-edit, and update tests now run on v2 notes.
- Review: a code review found no critical issues. Its fixes are applied: list items containing line breaks now read back exactly, a found note must still be on the note type its receipt names, and a golden test pins the v1 payload to the exact pre-AV-037 output. The simplify pass added one `currentLayout` constant, a layout-free `teachingFields`, and one escape table for both directions.
- Checks: `npm run check` passed (typecheck, lint, format, 215 unit tests with coverage, both builds). `npm run test:e2e:web` passed 36 of 36. Fake-provider and fake-Anki checks only. No sandbox send was made, because the sandbox reads the locally running Anki.
- Live isolated Anki check on November 16, 2026, at the owner's request. The running process was confirmed as `Anki.exe -b …\.tools\anki-av004 -p "User 1"` (Anki 26.09.3, disposable profile `User 1`, deck `AV004::4e77c223`); no learner collection was used. Audio was diagnostic tones, not speech. The harness is `.tools/av037-live.ts` (ignored), and its evidence is in `.tools/av037-live-fef028d2-0168-4f74-9e6e-ed80285ec35b/evidence.json`.
  - New note: the preview wrote nothing. Sending created note 1794816251980 on `AV_EnglishCoach_v2_…`, with the exact v2 field order, no `AvRevision`, `AvContentHash`, or `AvContent`, the tags `anki-vocabulary` and `english-coach-v2`, and six audio fields. `cards.render` showed the front, the back headings, and no repeated front sentence.
  - Restart: after rebuilding the services from disk without speech, a repeat delivery was `unchanged`. It made no Anki writes, and the card's identity and scheduling were identical.
  - Lost response: a `notes.create` response was dropped after Anki committed note 1794816257663. The item was `ambiguous`, and after a restart it reconciled (`reconcile`, then complete) with no second create and exactly one note for that identity. That card's chunks include a line break inside a list item, and the note later loaded back exactly.
  - Manual edit: a `Meaning` edit made directly in Anki blocked delivery ("different content") and loading ("edited outside the app"). After the edit was reverted, delivery was `unchanged` again.
  - Legacy v1 notes (`.tools/av037-legacy.ts`, read-only, on copies of earlier run folders): the five v1 notes from the accepted AV-036 run were `unchanged` and loaded exactly from their teaching fields. The older AV-034/AV-035 `awkward` note (1793713181278) was blocked for delivery in both of its older run folders, which is expected because AV-035 later updated it in place. It loaded exactly from the AV-035 folder and was blocked as edited from the AV-034 folder. The same check with the pre-AV-037 code gave identical results for all seven notes, so this is not a regression. Neither legacy run wrote to Anki.
  - Totals for the run: 2 notes created, 8 media files stored, 1 note type created (v2), and 2 field edits (the manual edit and its revert). Nothing was deleted.
- Acceptance: the owner reviewed the schema change and accepted AV-037 on November 21, 2026.

### AV-038 — Migrate existing Anki notes safely

**Discarded:** the owner discarded this task on November 22, 2026, before it started. Existing layout v1 notes stay on v1 and keep loading, delivering, and updating as AV-037 describes. The criteria below are kept as a record only; do not implement them without a new task.

- Show a migration preview with the old/new model versions, affected notes, field mappings, and omitted metadata before explicit confirmation.
- Validate identity, supported layout, actual teaching/audio fields, delivery receipts, and external-edit conflicts. Block unresolved or unsupported notes instead of guessing a mapping.
- Convert supported notes in place using the reviewed layout mapping. Preserve source identity, Anki note/card IDs, deck placement, learning content, audio references, and scheduling; never delete/recreate studied notes to simplify fields.
- Preserve original input and revision/hash evidence in app-owned records. Update receipt/layout information consistently, reconcile interrupted outcomes, and report per-note success/failure without blindly retrying conversion.
- Verify a studied disposable note before/after migration, including scheduling and content/audio rendering. Repeat and restart recovery must neither duplicate cards nor migrate the same note twice.
- Keep the legacy layout available until migration and recovery evidence is accepted. Do not automatically convert every note of a shared model as an incidental effect of a single-card action.

### Deferred AV-039 — Selectable note types and dynamic UI

- List available note types from the connected collection, show their fields and card templates, and let the user explicitly select a note type and preview template. A note type and one of its card templates are separate selections; selecting a deck does not select its structure.
- Build field-editing controls from the selected structure, preserving field order and empty/optional values. Generic fields use plain editing by default; require explicit mappings/settings for list controls, required values, vocabulary targets, examples, and audio destinations rather than guessing semantics from names.
- Let the user review and save a reusable mapping. Bind it to the collection, note-type identity, and a structure fingerprint; detect changed fields/templates and require remapping rather than silently applying an old mapping.
- Preview the selected template with the mapped values and audio placements. Define an isolation/sanitization boundary for third-party template HTML/CSS/scripts so it cannot access app credentials, privileged commands, or unrelated workspace data. Do not run imported template scripts in the application's trusted UI.
- Use profile-specific validation and approval for mapped arbitrary structures. Preserve the official English Coach contract for that built-in profile; do not apply its headings or mandatory fields to every note type.
- Preserve note/card identity, external-edit detection, exact-revision approval, audio cache matching, per-item receipts, and ambiguous-creation reconciliation. Agree the identity mechanism for arbitrary note types without silently adding internal fields or editing shared models.
- Show when a note type creates multiple cards. Deliver one note with its intended templates without multiplying notes per card type or deleting existing cards during an update.
- Test at least English Coach and a different mapped note type, multiple templates, mapping reuse after restart, changed layouts, missing audio mappings, unsupported structures, and malicious template content using fake providers/disposable Anki data.
- This is future design/implementation work. AV-035 continues to support only the existing app-owned English Coach layout; documenting AV-039 does not start arbitrary-note editing or model migration.
- On November 22, 2026 the owner asked to break AV-039 into [AV-050 through AV-058](#av-039-breakdown--selectable-note-types). AV-039 remains the umbrella outcome; its criteria above are met only when AV-058 is accepted.

## AV-039 breakdown — selectable note types

The owner approved this breakdown on November 22, 2026. It divides AV-039 into reviewable steps: a design decision first, then read-only features, then writes to Anki. Each task keeps the app usable at the end, and English Coach delivery and update behavior stay unchanged throughout. Listing these tasks does not assign them or start work; the user selects each one explicitly.

| ID | Outcome | Priority / phase | State | Owner / reviewer | Dependencies |
|---|---|---|---|---|---|
| AV-050 | Decide identity, mapping, fingerprint, approval, preview isolation, and content source for mapped note types | P2 / design gate | Done; accepted by the owner and merged to `main` on December 4, 2026 (field roles since superseded by DEC-031) | Unassigned / Unassigned | AV-037 |
| AV-051 | Read-only note-type browser with fields, templates, cards per note, and structure fingerprint | P2 / read-only | Replaced by AV-059 to AV-064 (owner, December 4, 2026); was in review: implemented November 22, 2026 with fake Anki and fake speech; real Anki not yet run | Unassigned / Unassigned | AV-050 |
| AV-052 | Isolated preview of a selected card template | P2 / read-only | Replaced by AV-059 to AV-064 (owner, December 4, 2026); was in review: implemented November 22, 2026 with fake Anki and fake speech; real Anki not yet run | Unassigned / Unassigned | AV-051 |
| AV-053 | Field mapping editor and saved mappings bound to collection, note type, and fingerprint | P2 / mapping | Replaced by AV-059 to AV-064 (owner, December 4, 2026); was in review: implemented November 22, 2026 with fake Anki and fake speech; real Anki not yet run | Unassigned / Unassigned | AV-051 |
| AV-054 | Generic profile: editing controls, validation, and exact-revision approval built from a saved mapping | P2 / review | Replaced by AV-059 to AV-064 (owner, December 4, 2026); was in review: implemented November 22, 2026 with fake Anki and fake speech; real Anki not yet run | Unassigned / Unassigned | AV-052, AV-053 |
| AV-055 | Audio for mapped example and audio-destination fields | P2 / audio | Replaced by AV-059 to AV-064 (owner, December 4, 2026); was in review: implemented November 22, 2026 with fake Anki and fake speech; real Anki not yet run | Unassigned / Unassigned | AV-054 |
| AV-056 | Create new notes of a mapped note type with receipts and reconciliation | P2 / delivery | Replaced by AV-059 to AV-064 (owner, December 4, 2026); was in review: implemented November 22, 2026 with fake Anki and fake speech; real Anki not yet run | Unassigned / Unassigned | AV-054, AV-055; disposable Anki profile |
| AV-057 | Load and update existing notes of a mapped note type in place | P2 / update | Replaced by AV-059 to AV-064 (owner, December 4, 2026); was in review: implemented November 22, 2026 with fake Anki and fake speech; real Anki not yet run | Unassigned / Unassigned | AV-056 |
| AV-058 | Demonstrate and accept English Coach plus one other mapped note type end to end | P2 / acceptance gate | Replaced by AV-059 to AV-064 (owner, December 4, 2026); was in review: run on the disposable real Anki profile with fake speech on November 22, 2026 | Unassigned / Unassigned | AV-050 through AV-057 |

AV-052 and AV-053 can proceed in parallel once AV-051 lands. Nothing after AV-050 starts until the owner accepts its decisions.

**Replaced:** on December 4, 2026 the owner marked AV-051 to AV-058 replaced by AV-059 to AV-064, which rework them for the clarified requirements. Their code stays on the branch as the base for that rework; they are not accepted separately, and their evidence below is kept as a record.

**Branch:** on November 22, 2026 the owner decided that AV-050 through AV-058 are all developed on one branch, `feat/AV-039-mapped-note-types`, as an exception to the one-branch-per-task rule in [CONTRIBUTING.md](../CONTRIBUTING.md#branching-and-review). Create it from `main` when the first of these tasks starts, and switch to it, not a new per-task branch, for each later task. Each task still gets its own commits naming its ID, and its own evidence and owner acceptance.

### Proposed AV-050 — Mapped note-type design decision

- Record the decisions in [DECISIONS.md](DECISIONS.md) and the affected specifications; this task changes no code.
- **Identity:** choose how a note of a user-owned note type is recognised without silently adding fields or editing a shared model. Compare at least the app receipt alone (collection, Anki note ID, content hash), an app-added tag, and an opt-in identity field added only with explicit consent. State how each one recovers an ambiguous creation after a lost Anki response.
- **Mapping:** define the saved mapping format, the field roles (plain, list, required, vocabulary target, example, audio destination), and what makes a mapping stale.
- **Fingerprint:** define which parts of a note type (fields, their order, templates, styling) form the structure fingerprint and which changes require remapping.
- **Approval:** define the exact revision that approval covers for a mapped note, keeping approval enforced outside React.
- **Preview isolation:** choose the boundary for third-party template HTML, CSS, and scripts (for example a sandboxed frame without scripts) and record which Anki template features it cannot show.
- **Content source:** decide where content for non–English Coach notes comes from (manual entry, JSON import shaped by the mapping, or a per-profile prompt). Prefer the smallest option that serves the owner.
- Identify which later tasks a decision changes, and update their criteria before they start.

Proposal on November 22, 2026, on `feat/AV-039-mapped-note-types` (documentation only, no code): the decisions are in [MAPPED_NOTE_TYPES.md](MAPPED_NOTE_TYPES.md) and summarised as [DEC-030](DECISIONS.md#dec-030--mapped-note-types-design). In short: receipt plus an `av-source::<card id>` note tag (used for recovery) for identity, no note-type edits; six field roles in a server-saved mapping; a fingerprint of kind, fields, and templates (not CSS); approval that covers the mapping and fingerprint; a separately served, script-free, network-blocked sandboxed preview; JSON import keyed by field names; cloze unsupported. The criteria of AV-051 through AV-057 below now name these decisions. A review found no critical issues; its fixes are applied: the preview is served as its own document (the app's content security policy would block inline styles in a `srcdoc` frame), recovery is by tag search only (`notes.create` has no operation handle), updates need only the receipt's note ID, and stale-mapping, first-field, and audio rules are defined. Accepted by the owner on December 4, 2026; by then the field roles had been replaced by DEC-031 (AV-060), and AV-063 is planned to replace the `av-source` tag identity.

### Proposed AV-051 — Note-type browser

- List the connected collection's note types with their fields in order, card templates, and how many cards a note of each type creates.
- Compute and show the structure fingerprint defined in AV-050 (kind, field names in order, template names and HTML; not CSS). Show cloze note types as unsupported and English Coach note types as built in; neither can be mapped. Show "up to N cards" per note, one per template.
- Add the Note types navigation item, as AV-042 planned, only now that it has a working view.
- Read only: no note, model, or media write. Anki being unavailable shows the existing status, not an empty list.

### Proposed AV-052 — Isolated template preview

- Select a note type and one of its card templates as separate choices, and preview front and back with sample or entered field values.
- Render inside the AV-050 isolation boundary: the server substitutes values using the supported template subset and serves the page as its own document with a `sandbox` content security policy that blocks scripts and all network requests, shown in a `sandbox=""` frame. Confirm in a real browser that template CSS applies. Template content cannot reach app commands, credentials, workspace data, or the network. Show what the preview cannot display.
- Test with malicious template content (scripts, event handlers, external resources, style escapes) and record what is blocked.
- Read only.

### Proposed AV-053 — Field mapping editor

- Let the user assign a role from AV-050 (`text`, `list`, `target`, `example`, `audio`, `ignored`) and the required flag to each field, review the mapping, and save it. Each `audio` field names one `target` or `example` source, and the first field must be a required managed field. Field names alone never assign a role. Saving a changed mapping creates a new mapping ID.
- Bind each mapping to the collection, note-type identity, and structure fingerprint. When the fingerprint changes, mark the mapping stale and require remapping rather than applying it.
- Mappings survive a restart and live in the server-owned workspace, not the browser.
- Read only for Anki.

### Proposed AV-054 — Generic profile

- Build field-editing controls from a saved mapping, preserving field order and empty optional values. Plain fields use plain editing; list and required behavior come only from the mapping.
- Validate mapped cards with the generic profile and enforce exact-revision approval outside React; edits clear approval.
- Import cards from JSON keyed by the mapping's field names, as chosen in AV-050. Saved cards record their profile and mapping ID (a workspace schema migration), and the content hash covers the mapping ID and fingerprint.
- English Coach keeps its own profile, headings, and mandatory fields. Its tests stay green.

### Proposed AV-055 — Audio for mapped fields

- Derive audio items from fields mapped as examples or vocabulary targets, and place clips in the `audio` field that names that source, in entry order.
- Reuse audio only on exact valid cache matches, as for English Coach.
- Block delivery when a selected audio item has no destination mapping, with a reason next to the action.
- Fake speech provider only in ordinary tests.

### Proposed AV-056 — Create notes of a mapped type

- Show the note type, the number of cards each note creates, and the destination deck before the explicit delivery confirmation.
- Create one note per approved card with its intended templates, using the identity chosen in AV-050: tag it `av-source::<card id>` and `anki-vocabulary`, say so in the confirmation, and never edit the note type. Never multiply notes per card template. Record the actual card IDs.
- Save per-item receipts and reconcile an ambiguous creation before any retry: by tag search (`notes.create` returns no operation handle); act only on zero or one exact match. Receipts store the note and card IDs, note-type ID, mapping ID, fingerprint, and payload.
- Verify on a disposable Anki profile; record fake and real Anki results separately.

### Proposed AV-057 — Update notes of a mapped type

- Load delivered notes of a mapped type with their receipts, rechecking the receipt's note ID and note type, a current mapping, and current fields. Leave `ignored` fields unchanged. A removed tag is reported as a warning, not silently re-added.
- Detect edits made in Anki and block or show a conflict instead of overwriting them.
- Update fields and audio placements in place. Never delete or recreate notes or cards, and keep scheduling unchanged.

### Implementation evidence for AV-051 through AV-057

Implemented on November 22, 2026 on `feat/AV-039-mapped-note-types` (committed as `b0005e1`), on the owner's instruction to build AV-039 using the proposed DEC-030 design; AV-050 itself still awaits the owner's acceptance. Each task is ready for review, not Done.

- **Checks run:** `npm run check` passed (typecheck, lint, format, 257 unit tests with function coverage 96.8%, both builds). `npm run test:e2e:web` passed 45 browser tests against fake Anki and fake speech, including new specs for the note-type browser, the sandboxed preview (template CSS applies; scripts, outside requests, and link navigation are blocked by the policy), mapping, mapped cards, mapped audio, sending, and updating. `npm run test:e2e` (Electron) was not run; no Electron code changed.
- **Not run:** no real Anki or real speech provider was used. AnkiConnect's real responses for `noteTypes.get` on user note types, Anki's handling of an empty first field and its duplicate check, real tag search, and real `notes.update` on a mapped note remain unverified until AV-058 on the disposable profile. No independent peer review.
- **AV-051:** `NoteTypeService` reads note types (read only) and computes the fingerprint; Note types view in the rail.
- **AV-052:** `template-render.ts` implements the supported template subset; `NoteTypePreviewService` serves each side as its own document with the sandbox content security policy, shown in `iframe sandbox=""`. Malicious-content tests cover scripts, event handlers, external images and CSS, links, and refresh tags.
- **AV-053:** `MappingService` saves `mappings.json`; identical saves keep the ID, changes get a new one, old ones stay. Saved mappings also record the template names (fixed by the fingerprint) so card previews need no extra lookup.
- **AV-054:** mapped cards are stored in `mapped-cards.json` by `MappedCardStore`, not in `workspace.json`. This keeps English Coach cards and their schema untouched, so no workspace migration was needed; each mapped card records `profileVersion: "mapped-1"` and its mapping ID. Cards view switches between **English Coach cards** and **Mapped note type cards** instead of mixing both in one list. Approval enforces the current mapping, required fields, and a non-empty template front.
- **AV-055:** `MappedAudioService` (`mapped-audio.json`) shares the audio cache, so only exact text-and-voice matches are reused; preflight plus confirmation and the free-allowance rule as for English Coach. A missing audio destination cannot occur, because the mapping rules require one source per audio field.
- **AV-056:** `MappedDeliveryService` (`mapped-delivery.json`) creates one note per card with the `anki-vocabulary` and `av-source::<card id>` tags, records note and card IDs, and reconciles ambiguous creation by tag search (zero: create; one exact match: record; more: blocked).
- **AV-057:** `MappedUpdateService` lists delivered mapped notes, detects Anki edits on managed fields, leaves ignored fields and removed tags alone, updates in place with `notes.update`, and settles a lost update reply by comparing the note with the pending update.

### AV-058 evidence — real Anki on the disposable profile

Run on November 22, 2026 on `feat/AV-039-mapped-note-types` (committed as `b0005e1`), against the isolated collection opened with `npm run anki:test` (`.tools/anki-av004`, profile User 1, deck `AV004::4e77c223`). The script `.tools/av058-live.ts` (ignored by Git) drives the app's real services with the real AnkiConnect client, a fresh disposable data folder per run (`.tools/av058-live-<run id>/evidence.json`), and **fake speech only**; no real speech provider, owner workspace, or credential store was used. Each run creates its own note types, so runs never reuse earlier state. The final run passed 49 of 49 checks (runs `20549e03…` and `fb9dd113…`). Ready for the owner's review, not Done.

- **Real Anki evidence (mapped note type with two templates, `AV058 Word + sentence <run>`):** real `noteTypes.get` parses every note type in the collection (13 before the runs, plus two per run; English Coach built in; Cloze and Image Occlusion not supported; the rest mappable); preview renders the real templates and CSS; Cloze and English Coach cannot be mapped; a mapping with an audio field that voices nothing, or with an unmanaged first field, is refused; the mapping is reused after a restart and an identical save keeps its ID. Import flags a missing required field; an edit clears approval; fake speech made each clip once and later reused the cache with no new call. Delivery created one note per card with two cards (one per template) in the chosen deck, both tags, sound tags with stored media, and an empty unmanaged field; real tag search finds exactly that note; sending again creates nothing. Anki rejects an empty first field (`validationFailed`). A lost `notes.create` reply left the card **Not sure it was sent**, and the resend adopted the note found by tag, with one note only. After a real review answer, an update changed only `Definition` in place: same note and card IDs, scheduling and review history identical, the unmanaged field kept, and the removed `av-source` tag not added back. A note edited in Anki shows **Edited in Anki**. After `noteTypes.editStructure` added a field, the mapping is out of date, approval is refused, delivered notes list as out of date, a remap saves a new version beside the old one, and cards move to it.
- **English Coach on the same collection:** one card imported, approved, audio generated with fake speech, delivered with the built-in note type, and a repeat send was unchanged; the mapped notes were unaffected.
- **Fixed from real Anki:** (1) `NoteTypeService.list` read every note type at once; real AnkiConnect refused connections past its small backlog (`ECONNREFUSED`), so the Note types view would show Anki as unavailable. It now reads them one at a time. (2) Anki refuses a second note of the same type with the same first field (`validationFailed`), and the app reported this as **Not sure it was sent**. It now drops the in-progress receipt and reports _Anki refused this note…_ as **Not sent**. Fake Anki now applies the same duplicate rule, with a unit test. [USER_MANUAL.md](USER_MANUAL.md) section 28 describes it (manual 1.3).
- **Checks run after the fixes:** `npm run check` passed (258 unit tests, function coverage 96.8%).
- **Not run:** malicious template content was created in real Anki and reached the same sandboxed preview documents, but script blocking in a browser was verified only by the existing fake-Anki browser test, not in a browser against real Anki. `npm run test:e2e:web` was not rerun after these fixes, and no new browser tests were written (owner's instruction of November 22, 2026). `npm run test:e2e` (Electron) was not run. No real speech, no linguistic review, and no independent peer review. The web UI was not clicked through against real Anki; the run exercised the same server services the routes call.

### Proposed AV-058 — Mapped note-type acceptance

- On a disposable Anki profile, run English Coach and one other mapped note type with two card templates through mapping, review, approval, audio, delivery, and update.
- Cover mapping reuse after restart, a changed note-type layout, a missing audio mapping, an unsupported structure, and malicious template content.
- Record fake-provider checks, real Anki evidence, and unrun scenarios separately. Update [USER_MANUAL.md](USER_MANUAL.md) for the finished feature. AV-039 is Done only when the owner accepts this task.


## AV-039 rework — clarified requirements and SQLite (AV-059 to AV-064)

On November 22, 2026, after reviewing AV-050 to AV-058, the owner clarified what AV-039 must do:
- **Import cards:** the owner picks a note type; the pasted cards are checked against that note type's structure; note types the app can't use are shown disabled.
- **Cards:** a card's fields are shown dynamically from its note type.
- **Note types:** the owner sets a structure validation for each note type, with only **Required** and **Needs audio** per field. It can be updated, and it always follows Anki's fields.
- **Duplicates:** a card whose first field matches an existing note of the same note type updates that note in place.
- **Storage:** the app moves to a SQLite database first.

These tasks rework AV-050 to AV-058 accordingly. Each task is on its own branch. AV-059 and AV-060 were stacked on `feat/AV-039-mapped-note-types` and merged to `main` on December 4, 2026; AV-061 onward branch from `main`. Each starts only with the owner's approval.

| ID | Outcome | Priority / phase | State | Owner / reviewer | Dependencies |
|---|---|---|---|---|---|
| AV-059 | Move all app data into one SQLite database, and add **Clear sent cards** | P2 / storage | Done; accepted by the owner and merged to `main` on December 4, 2026. Schema draft 1 approved November 22, 2026; implemented November 23, 2026 for English Coach cards, audio, delivery, updates, and preferences (mapped stores move in AV-060); fake Anki and fake speech only | Unassigned / Unassigned | AV-058 |
| AV-060 | Structure validation per note type: **Required** and **Needs audio** per field, replacing the DEC-030 roles | P2 / note types | Done; accepted by the owner and merged to `main` on December 4, 2026. Implemented November 23, 2026 on `feat/AV-060-structure-validation` (DEC-031), with the note-type stores moved into the database; fake Anki and fake speech only | Unassigned / Unassigned | AV-059 |
| AV-061 | Import cards by note type, with note types that can't be used shown disabled and cards checked against the structure | P2 / import | Done; accepted by the owner and merged to `main` on December 5, 2026. Implemented December 4, 2026 on `feat/AV-061-import-by-note-type`; fake Anki and fake speech only | Unassigned / Unassigned | AV-060 |
| AV-062 | One **Cards** page for every note type: the current English Coach **Cards** page, made to show each card's fields from its note type's structure. It keeps that page's whole workflow for every card: the filters, the Audio panel (**Generate all missing**, **Include all clips**, **Clear**, **Generate replacement** with the previous clip to compare), clip progress in the list, and the card preview. Each card can be removed from the app with **Delete card**, after a confirmation; nothing changes in Anki. The **English Coach cards** / **Mapped note type cards** split and the separate mapped page go away (owner's direction, December 5, 2026) | P2 / cards | Implemented December 5, 2026 on branch `feat/AV-062-one-cards-page`; committed as `469c557` and merged to `main` on December 6, 2026 (see AV-062 evidence); accepted by the owner on December 6, 2026. Plan approved December 5, 2026 ([CARDS_REWORK_PLAN.md](CARDS_REWORK_PLAN.md)); on December 6, 2026 the owner had AV-062 merged to `main` on its own, with a new branch for each later task | Unassigned / Unassigned | AV-060 |
| AV-063 | A duplicate first field updates the existing Anki note in place, replacing the `av-source` tag identity | P2 / delivery | Deferred by the owner on December 6, 2026: notes already in Anki aren't updated for now, so a card whose first field is already in Anki stays **Not sent** | Unassigned / Unassigned | AV-059, AV-060 |
| AV-064 | Real-Anki acceptance of the reworked flow on the disposable profile | P2 / acceptance gate | Run December 6, 2026 on `test/AV-064-real-anki-acceptance` (the reworked flow on the disposable real Anki collection, with fake speech); committed as `a3b03ef` and merged to `main` on December 6, 2026 (see AV-064 evidence); accepted by the owner on December 6, 2026 | Unassigned / Unassigned | AV-059 to AV-062, AV-065 (AV-063 deferred) |
| AV-065 | Delete English Coach from the app completely: its profile, card text format, Anki template code (including the code that creates note types), and its cards and their history in the app. There is no replacement; the app shows only the note types that are in Anki (owner, December 5, 2026; [DEC-032](DECISIONS.md#dec-032--the-app-never-creates-note-types-or-decks-in-anki)). Nothing is deleted in Anki. Plan: [CARDS_REWORK_PLAN.md](CARDS_REWORK_PLAN.md) | P2 / note types | Implemented December 6, 2026 on branch `feat/AV-065-delete-english-coach`, committed as `c1711f3` and merged to `main` on December 6, 2026 (see AV-065 evidence); accepted by the owner on December 6, 2026 | Unassigned / Unassigned | AV-061 |
| AV-066 | One **In Anki** page for every note type: the current **Update existing Anki notes** steps (load, prepare audio, compare your changes, update in Anki), made to work for every note type with a saved structure. **Mapped note types** and **Load mapped notes** go away (owner, December 5, 2026). Plan: [CARDS_REWORK_PLAN.md](CARDS_REWORK_PLAN.md) | P2 / In Anki | Deferred by the owner on December 6, 2026: notes already sent to Anki aren't updated for now. Not started; **In Anki** stays as it is | Unassigned / Unassigned | AV-062 |
| AV-067 | Before sending, the send preview marks a card whose first field is already in Anki (same note type), or repeats another new card's first field in the same send, as **Not sent** with the reason, using Anki's own duplicate search; the other cards are sent as usual. Found in the AV-064 run | P2 / delivery | Implemented December 6, 2026 on branch `feat/AV-067-duplicate-warning`, committed as `3984928` and merged to `main` on December 6, 2026 (see AV-067 evidence); awaits owner acceptance | Unassigned / Unassigned | AV-064 |

**AV-059 schema decisions so far** (details in [DATABASE.md](DATABASE.md)):
- **One database, no app data files.** The audio is stored in the database. Speech keys stay Windows-encrypted outside it, one per account.
- **Several speech accounts and providers.**
- **Real tables** for field values.
- **Card content is temporary:** field values and audio are kept until the owner chooses **Clear sent cards**. After that, only the target value, the Anki note ID and hashes remain, and a cleared note is read back from Anki to change it. Clear sent cards is a new user-facing feature, so its manual section is written when it is built.

**AV-059 evidence** (November 23, 2026, branch `feat/AV-059-sqlite-storage`, committed as `cc0e679`). Accepted by the owner on December 4, 2026; the gaps listed under **Not run** were not closed before acceptance.

- **Built:**
  - `database.ts` and migration 1 (identical to [DATABASE.md](DATABASE.md), checked by a unit test);
  - the English Coach cards, audio clips, audio cache, delivery receipts, and note updates now stored in tables;
  - preferences in `settings`, moved from browser storage once;
  - voices and a default account per speech provider;
  - a one-time import of the earlier files, kept as `*.imported`;
  - **Clear sent cards** in **Settings › Data & storage**, with confirmation;
  - loading a cleared note in **In Anki** restores it as a draft from Anki.
- **Hash-only design:** receipts and updates keep no field values, and English Coach update recovery settles from hashes. Five `note_updates` columns were added to make that possible; DATABASE.md's Implementation notes lists every change from draft 1.
- **Checks run:**
  - `npm run check` passed: 267 unit tests, function coverage 95.8%. New tests cover:
    - the schema and doc sync, and refusing a newer database;
    - the import, including failing closed on a malformed file;
    - failing closed on a damaged row;
    - preferences, and the clear and preference routes;
    - clearing a sent card and restoring it from Anki to update in place;
    - never clearing unsent edits.
  - The existing `npm run test:e2e:web` (45 browser tests) passed; no new browser tests were written (owner's instruction).
  - The sandbox showed the new Settings section and imported its old files.
- **Not run:**
  - real Anki;
  - real speech;
  - the Electron tests;
  - clearing in the browser (the sandbox had no sent cards);
  - an independent review.
- **Owner's real data:** the first start of `npm run dev:web` imports the owner's workspace into `app.db` and renames the old files `*.imported`.

**AV-060 evidence** (November 23, 2026, branch `feat/AV-060-structure-validation`, committed as `53136b2`, with the first-field message fix in `9f8b669`). Accepted by the owner on December 4, 2026; the gaps listed under **Not run** were not closed before acceptance. Decision: [DEC-031](DECISIONS.md#dec-031--structure-validation-instead-of-field-roles).

- **Built:**
  - per field only **Required**, **Needs audio**, and **Sound goes in** (**This field** or another field), checked by the server and explained in the editor on the **Note types** page (**What each field needs**);
  - every field is text; a field that needs audio gets one clip; a field holding another field's sound has no text box on the Cards page;
  - a note type changed in Anki shows **Changed in Anki – review**, and the editor keeps settings by field name;
  - the note-type structures, cards, audio clips, receipts, and updates moved from JSON files into `app.db`, with migration 2 (`note_updates.structure_id`); receipts and updates keep hashes only;
  - the old role-format files are converted once and kept as `*.imported`;
  - **Clear sent cards** no longer needs a list of audio to keep, since all clips are in the database.
- **Checks run:**
  - `npm run check` passed: 270 unit tests, function coverage 96.6%. New or rewritten tests cover the structure rules, the editor's row changes, "This field" sound placement, one clip per field, sound fields refusing text, receipts holding only hashes, the conversion of each old file, and failing closed on a malformed file or damaged row. Two tests that reopen the database got a 30-second timeout; they timed out on Windows only when the whole suite ran.
  - `npm run test:e2e:web`: 45 existing browser tests, with their steps updated to the new editor and labels. After one expected-text fix the changed spec passed again (2 of 2); no new browser tests were written (owner's instruction).
  - Sandbox (`dev:web:sandbox`, reading the disposable Anki collection, nothing sent): saved a structure for an AV-058 test note type; the database was at version 2 with the expected `structure_fields` rows.
- **Not run:** real Anki sending or updating, real speech, the Electron tests, the converted import against the owner's real data, and an independent review.
- **Owner's real data:** the first start of `npm run dev:web` with this version converts any saved note-type structures and cards; unsent cards of those note types need approval and audio again.
- **Follow-ups:** **Clear sent cards** still covers English Coach cards only (moved to note-type cards by AV-065). The **Cards** and **In Anki** pages still say "mapped" (**Mapped note type cards**, **Load mapped notes**); AV-061 and AV-062 rework those screens.

**AV-061 evidence** (December 4, 2026, branch `feat/AV-061-import-by-note-type`, committed as `2ae9a6e` and merged to `main` on December 5, 2026). Accepted by the owner on December 5, 2026.

- **Built:**
  - **+ Import cards** has a **Note type** list (was **Card type**): **English Coach (built in)**, then every note type read from Anki, read again each time the panel opens. Only a note type whose saved structure matches Anki today can be chosen; the others are greyed out with their status (_No structure yet_, _Changed in Anki – review_, _Not supported_) and a line saying how to fix them. Without Anki, only English Coach is offered, with the same warning as **Note types**.
  - Before, the list offered only note types with a saved structure, including one that had changed in Anki, which then failed on preview.
  - Every input format works for a note type with a saved structure (owner's decision, [DEC-032](DECISIONS.md#dec-032--the-app-never-creates-note-types-or-decks-in-anki)): **Official card text** with the field names as headings (`Word:`), **JSON array**, and **CSV** / **TSV** with a header row of field names, plus **Or choose a UTF-8 file**. The server reads them in `mapped-import.ts` and checks every card against the structure as before: unknown fields, sound fields, values that aren't text, empty required fields. The import request now carries the format. **Input format**, the text box, and the file chooser are one part (`ImportSource.tsx`) shared with English Coach. The panel text lists the required fields, and the placeholder shows each format with the note type's field names. Documented in [IMPORT_FORMATS.md](IMPORT_FORMATS.md#your-own-note-types).
  - The status rules and Anki notices moved from `NoteTypesView.tsx` to `noteTypeStatus.ts`, shared with Import. **Note types** now also reads its list again each time it is shown.
  - User manual 1.7: sections 6 and 26, and a troubleshooting row.
- **Checks run:**
  - `npm run check` passed: 275 unit tests (new `import-choices.test.ts`, and tests of card text, CSV, and TSV in `mapped-cards.test.ts`, including saving what was previewed), function coverage 96.7%.
  - `npm run test:e2e:web`: 45 passed. Existing specs got the **Note type** label, and one locator was scoped to the view because the closed Import panel now holds the same Anki notice. No new browser tests (owner's instruction).
  - Sandbox (`dev:web:sandbox`, reading the disposable Anki collection, nothing saved): 9 note types listed, only the one with a saved structure selectable; preview flagged an empty required field and an unknown field. In card text, a valid card previewed by name, an empty required field and text before the first field name were flagged.
  - A cleanup pass and an independent AI code review (verdict: ready, optional fixes); its fix for a choice that became unusable was applied.
  - A second cleanup pass and AI code review covered the input formats. Applied fixes:
    - Bold markers are dropped only around a heading, never inside a value.
    - CSV and TSV header rows match field names in any letter case, skip blank lines before them, and name the column that is wrong.
    - Input with no cards says "No cards found in the text."
    - A preview answer that arrives after the text changed is no longer shown or saved.
    - Card and row splitting moved to `delimited-text.ts`, shared by both importers without depending on the English Coach module, with one message for a row with the wrong number of columns.
- **Not run:** real Anki sending, real speech, the Electron tests, the read-failure path with **Reload note types** in a browser, a CSV or TSV import in the browser, and a human review.

**AV-062 evidence** (December 5, 2026, branch `feat/AV-062-one-cards-page`, committed as `469c557` and merged to `main` on December 6, 2026). Accepted by the owner on December 6, 2026.

- **Built:**
  - **Cards** is one page for the cards of every note type. The **English Coach cards** / **Mapped note type cards** buttons and the separate mapped page are gone. The page keeps the whole English Coach workflow, now on note-type cards (`/api/mapped-cards`):
    - **Search cards** (field text and the note type's name), the filters **All / To review / Audio / Ready / Sent / Changed after sending**, and each card's stage, note type, and clip bar.
    - Header: **Previous** / **Next**, **Edit fields**, **Focus review**, **Approve this revision**, and new **Delete card**.
    - **Copy card text** (`Field: value`), the template preview, and **Move cards to the newest structure**.
    - The **Audio** panel: **Generate all missing**, **Include all clips**, **Clear**, per-clip **Generate this item** / **Retry this item** / **Generate replacement** with the previous clip to compare. The batch bar and **Send ready cards** work as before.
  - **Delete card** asks for confirmation, then removes the card from the app: its fields, approval, and clips, plus audio files no other clip uses. Delivery receipts are kept, so a sent note is never sent twice. A stale revision is refused. Nothing changes in Anki.
  - Audio modes on the server: missing, explicit, and replacement. A replacement asks for a fresh rendition and keeps the previous clip (`mapped-audio-records.ts`).
  - **Focus review** shows the Front and Back rendered from the note type's templates; without Anki it lists the fields.
  - **+ Import cards › Note type** no longer offers **English Coach (built in)**.
  - The card detail is split into `CardDetail`, `CardEditor`, `CardHeader`, `CardDetailParts`, `CardPreviewColumn`, and `cardEditorHooks`; the audio panel into `CardAudio` and `CardAudioParts`. Removed: `CardsModeSwitch`, `MappedCardWorkspace`, `MappedCardList`, `MappedCardDetail`, `MappedAudioSection`, `MappedSendPanel`, `useMappedDelivery`, `focusCard`, and unused English Coach send/plan functions in `api.ts`.
  - A sent card is now recognised from its receipt whatever the receipt's intent. Before, saved receipts never counted as sent.
  - User manual 1.8: the intro, sections 2, 3, 5, 6–12 (new 7a **Delete a card**), 18–20, 22, and a single section 26, **Cards for your note types**, which replaces sections 26–28. [MAPPED_NOTE_TYPES.md](MAPPED_NOTE_TYPES.md) updated.
- **Checks run:**
  - `npm run check` passed: 277 unit tests (delete, audio modes and a failed replacement, In Anki after a delete, card stages for note-type cards, card text round-trip), function coverage 96.6%.
  - `npm run test:e2e:web`: 40 passed, 5 skipped. The specs that drove the English Coach **Cards** page now use the fake `Word + sentence` note type; the mapped specs got the new labels. No new browser tests (owner's instruction). The five skipped tests are the English Coach **In Anki** tests (`test.fixme`); AV-066 rewrites them.
  - Sandbox (`dev:web:sandbox`, disposable data, no speech key; it read the running Anki's note types, and nothing was sent to Anki):
    - imported two cards for `AV058 Word + sentence`;
    - searched by note type, edited and saved (revision 2), and approved;
    - **Focus review** with → and Ctrl+Enter;
    - the **Audio** panel showed 0/2 clips and the missing-key warning;
    - **Delete card** with its confirmation.
    - No console errors. In the built-in browser pane the template preview frames stayed blank because the pane blocks them; the preview endpoint answered 200.
  - A cleanup pass: dead code and CSS removed, one pending audio batch state, clips ticked at once for every selection change, header values computed once.
  - An independent AI code review (verdict: ready with fixes). Applied:
    - **In Anki** stopped loading note-type notes once a sent card was deleted. Such a note is now listed as _Deleted from the app; the note in Anki is unchanged._ New unit test.
    - A failed **Generate replacement** replaced the finished clip with a failed one. Now the current clip is kept and the failure is reported. Unit test extended.
    - Clip ticks that failed to save now go back to the saved ones.
    - **Focus review** disables **Approve this revision** for a card on an older structure.
    - A conflict on **Delete card** no longer mentions unsaved edits.
  - Review items left open:
    - After **Delete card**, the first card in the list opens, not the next one.
    - The delete confirmation doesn't move focus into itself.
    - **Generate all missing clips** in the batch bar sends each card's cached clip list, so one stale card can fail the whole plan.
    - The previous clip isn't labelled with its revision.
- **Known limits:**
  - Import, approval, the template preview, and audio review need Anki running.
  - English Coach cards stay in the database, hidden, until AV-065.
  - **In Anki** is unchanged; AV-066, which would rebuild it, was deferred on December 6, 2026.
  - After a move, delete, or save, the success message isn't shown, because the card detail is rebuilt from the saved card.
- **Not run:** real speech, real Anki sending (AV-064), the Electron tests, and a human review.

**AV-065 evidence** (December 6, 2026, branch `feat/AV-065-delete-english-coach`, committed as `c1711f3` and merged to `main` on December 6, 2026). Accepted by the owner on December 6, 2026.

- **Built:**
  - English Coach is gone from the app: its profile, card text reader, Anki template code (including the code that created note types and decks in Anki), the English Coach workspace, audio, delivery, and update services with their routes, its UI (**Update existing Anki notes** and the English Coach **Delivery receipts** on **In Anki**), the text experiment, and their tests. Nothing is deleted or created in Anki.
  - Migration 3 runs once, in one transaction. It deletes English Coach receipts and updates, its cards with their values, approvals, audio choices, and clips, the audio files only those clips used, and the English Coach delivery setting. Note-type cards, receipts, and shared audio are kept. Import step 0 (the English Coach JSON files) imports nothing any more.
  - **Settings › Data & storage** counts note-type cards and receipts.
  - **Clear sent cards** stays (owner, December 6), now for note-type cards (`/api/mapped-cards/clear`). It removes each card that was sent exactly as it is and has no update in progress, the same as **Delete card**. Receipts are kept, and Anki is untouched.
  - **Note types:** a note type named `AV_EnglishCoach_…` is listed like any other; there is no **Built in** status.
  - User manual 1.9: Part 4 is one section, **13. Update a note in Anki**. Data & storage, **Clear sent cards**, sections 19, 21, 22, and 24, and troubleshooting are updated. History banners were added to the English Coach design docs. AGENTS.md, ARCHITECTURE.md, DATABASE.md, README.md, TEXT_FEASIBILITY.md, and [DEC-032](DECISIONS.md#dec-032--the-app-never-creates-note-types-or-decks-in-anki) are updated.
- **Checks run:**
  - `npm run check` passed: 182 unit tests, function coverage 96.06%. New tests cover migration 3 (English Coach rows and the audio only they used are deleted; note-type cards, receipts, and shared audio are kept) and **Clear sent cards** (over HTTP with confirmation and the session token; it keeps an edited card and a card with an update in progress).
  - `npm run test:e2e:web`: 40 passed. The five skipped English Coach browser tests were removed; no new browser tests were written (owner's instruction).
  - Sandbox (`dev:web:sandbox`) on a version-2 database holding one English Coach card and one note-type card: the first start moved it to version 3 and the English Coach card was gone. **Cards** and **In Anki** show no English Coach. **Data & storage** shows 1 saved, 1 approved, and 0 in Anki. **Clear sent cards** says "No sent cards to clear". **Note types** shows no **Built in**.
  - A code review (subagent) found no critical issues. Its doc and test points are fixed.
- **Known limits:**
  - The sandbox collection has no `AV_EnglishCoach_*` note type, so its listing is checked only by a unit test.
  - The `cards.kind` check still allows `english-coach`, because changing it would mean rebuilding the table.
  - English Coach-era audio files that no clip referenced stay in `app.db`.
- **Not run:** the migration on the owner's real data, real Anki sending, real speech, the Electron tests, and a human review.

**AV-064 evidence** (December 6, 2026, branch `test/AV-064-real-anki-acceptance`, committed as `a3b03ef` and merged to `main` on December 6, 2026). Accepted by the owner on December 6, 2026.

- **Setup:**
  - The real local web app (`.tools/av064-server.ts`, git-ignored) ran against the disposable Anki collection (`.tools/anki-av004`, User 1, Anki 26.09.3), with **fake speech** and its own data folder. Before starting, it checked that the only Anki running was the disposable one.
  - The walkthrough used the real screens in a browser.
  - Nothing was created in Anki except the test notes. It used the existing note type `AV058 Word + sentence 20549e03` and deck `AV004::4e77c223`.
- **Walked through and passed:**
  - **Note types:** the real collection's eight note types are listed, and **Cloze** and **Image Occlusion** show **Not supported**. A structure was saved for AV058 Word + sentence: Word and Sentence need audio, into Word audio and Sentence audio, and Definition is required. "Nothing in Anki changed."
  - **Template preview:** it renders the real template and CSS. The server serves it with `Content-Security-Policy: sandbox; default-src 'none'`.
  - **+ Import cards:** only note types with a saved structure can be chosen. Five cards in **Official card text**; the card with no Definition was flagged and could not be selected, and four were saved.
  - **Cards:**
    - **Edit fields** made revision 2 and cleared approval. **Preview saved card** showed the edited fields.
    - **Approve this revision** worked, also with **Ctrl+Enter** after **→**.
    - **Delete card** asked for confirmation, then removed the card; nothing changed in Anki.
  - **Generate missing and retry failed:** it showed the summary (3 cards, 6 clips, 105 characters) and generated every clip with fake speech after confirmation.
  - **Send ready cards:** the preview listed the profile, deck, note type, both templates, and tags. After **I reviewed…** and **Confirm send to Anki**:
    - The note whose reply the test server dropped after Anki saved it came back as "Not sure the note was created". On the next send it was "Found in Anki by its tag… recorded", with one note only.
    - The other note was "Created and verified in Anki".
    - The card whose Word was already in Anki (`cope-20549e03`) was **Not sent**: "Anki refused this note…". The existing note was unchanged, and there was still one note.
  - **In Anki itself (read through AnkiConnect):** each new note is in `AV004::4e77c223`, with two cards (Recognize, Recall), the tags `anki-vocabulary` and `av-source::<card id>`, and `[sound:…]` in Word audio and Sentence audio. Their sound files are in Anki's media.
  - **Settings › Data & storage:** it counted 3 saved, 3 approved, and 2 in Anki. **Clear sent cards** showed 2, asked for confirmation, and cleared them, so 1 saved remained. The notes and audio in Anki were unchanged.
  - **In Anki › Load mapped notes** listed both notes as **Up to date**, "Deleted from the app; the note in Anki is unchanged."
- **Defect found and fixed:** a card that failed to send, for example one Anki refused as a duplicate, was listed as **Saved card · · revision 1 · Not sent**. It now keeps the name and note type its preview showed (`named` in `mapped-receipts.ts`, kept from the confirmed preview). The unit test for a refused note now checks the name. The fix was confirmed live: `cope-20549e03 · AV058 Word + sentence 20549e03 · revision 1 · Not sent`.
- **Checks run:** `npm run check` passed (182 unit tests, function coverage 96.08%); `npm run test:e2e:web` 40 passed. A code review (subagent) found no important issues.
- **Not run or not covered:**
  - Real speech (ElevenLabs), because it needs your authorization.
  - Updating a note in place, because AV-063 and AV-066 are deferred and notes already in Anki aren't updated for now.
  - An `AV_EnglishCoach_*` note type, which isn't in the disposable collection; a unit test covers it.
  - The migration on your real data, the Electron tests, and a human review.
- **Noticed, not changed:**
  - After a send, the batch bar still shows the earlier "Generated audio for 3 of 3 card(s)…" message.
  - The send preview lists a card whose first field is already in Anki as "Ready to create"; Anki's refusal shows only after sending.
  - A card that fails its approval check while the send preview is prepared is still listed as **Saved card**, because the app can't read it there (code review, not seen in the run).

**AV-067 evidence** (December 6, 2026, branch `feat/AV-067-duplicate-warning`, committed as `3984928`. Not yet reviewed or accepted by the owner.

- **Built:**
  - **Send ready cards › Confirm destination and cards** lists these cards as **Not sent**, each with its reason:
    - a card whose first field is already in a note of the same note type in Anki: _A note of this type in Anki already has this Word, and Anki allows only one._ The note type's first field is named instead of Word.
    - a second new card in the same send with the same first field: _Another card in this send has the same Word…_
  - The check uses Anki's own duplicate search (`dupe:<note type id>,<first field as written>`), the same rule Anki applies when it refuses a note. Quotes and backslashes are escaped.
  - Confirming sends the other cards as usual. A card the confirmed preview listed as **Not sent** is never sent, even when the card before it fails.
  - The per-card decision moved from `mapped-delivery-service.ts` to the new `mapped-delivery-inspect.ts`, with its behaviour unchanged, to stay within the 400-line limit.
  - The fake Anki answers `dupe:` searches.
  - User manual 1.10: **Send ready cards** steps and result, and a troubleshooting row.
  - AV-039 was closed in the backlog (owner, December 6, 2026).
- **Checks run:**
  - `npm run check` passed: 185 unit tests, function coverage 96.14%. New tests cover:
    - a word already in Anki is blocked in the preview and the rest are sent;
    - a repeated word in one send is blocked;
    - a card listed as **Not sent** is never sent after the card before it fails.
    - The Anki-refusal test is kept, with the duplicate search made to miss.
  - `npm run test:e2e:web`: 40 passed. No new browser tests were written (owner's instruction).
  - A code review (subagent) found one important issue, a confirmed **Not sent** card that could still be sent. It was fixed, with the third test above; its comment fixes were applied too.
- **Real Anki** (disposable collection, fake speech, `.tools/av064-server.ts`):
  - Anki's duplicate search matches the field as written, for example `tom &amp; jerry &lt;x&gt;…`; the plain text did not match. It is case-sensitive and doesn't expand `*` or `_`.
  - In the send preview, `cope-20549e03`, `tom & jerry <x> "q" [y]`, and the second `brave-av067` showed **Not sent** with their reasons. After confirming, only one `brave-av067` note was created, and the existing notes stayed single.
  - One probe note tagged `av067-probe` was added to the disposable collection.
- **Not covered:**
  - Two cards whose first fields differ only in HTML markup in one send: Anki still refuses the second while sending, and it is shown as failed.
  - Unicode normalization differences.
  - Real speech, and a human review.

## Proposed UI redesign (Option B)

On November 14–15, 2026 the owner reviewed a walkthrough of the current single-page UI and several layout options in a private design canvas (<https://claude.ai/artifact/B2oPGe2LZX7eZ6WzrSsajJ>). The owner asked to draft backlog tasks from **Option B, the card workspace**: a navigation rail (Cards, In Anki, Settings), a fixed header (Anki status, destination deck, Import), a card list beside a card detail area (preview, fields, approval, and that card's audio), and a batch bar for batch audio and sending. The clickable mockup simulates behavior; it is design evidence, not an implementation or acceptance result.

The walkthrough found the problems these tasks address: a page roughly 5–10 screens long, sections in an order that does not match the workflow, the destination deck far from Send, review navigation far from Approve, warnings styled like success, unexplained disabled buttons, placeholders that look like content, and bold field text.

The redesign changes the React layer in `src/web/src`. It keeps the existing server API, exact-revision approval, separate delivery confirmation, receipts, and reconciliation unchanged. The mockup also shows Note types, Deck tools, `.apkg` export, Piper, and voice groups; those belong to AV-037–AV-039 or to deferred [local web plan](LOCAL_WEB_PLAN.md#deferred-from-the-first-vertical-slice) items, not to these tasks. Do not show a control before its feature exists.

| ID | Outcome | Priority / phase | State | Owner / reviewer | Dependencies |
|---|---|---|---|---|---|
| AV-040 | Browser regression tests for the local-web workflow before the layout changes | P1 / UI safety net | Done; accepted by the owner on November 16, 2026 | Dilan Ojeda / Unassigned | AV-036 |
| AV-041 | Visual foundations: tokens, status styles, button variants, disabled reasons, field typography | P1 / UI | Done; accepted by the owner on November 16, 2026 | Dilan Ojeda / Unassigned | AV-040 |
| AV-042 | Application shell with navigation rail and fixed header | P1 / UI | Done; accepted by the owner on November 16, 2026 | Dilan Ojeda / Unassigned | AV-040, AV-041 |
| AV-043 | Card workspace: card list, card detail, editing, and approval | P1 / UI | Done; accepted by the owner on November 16, 2026 | Dilan Ojeda / Unassigned | AV-042 |
| AV-044 | Per-card audio section and batch bar with send confirmation | P1 / UI | Done; accepted by the owner on November 16, 2026 | Dilan Ojeda / Unassigned | AV-043 |
| AV-045 | Import panel opened from the header | P1 / UI | Done; accepted by the owner on November 16, 2026 | Dilan Ojeda / Unassigned | AV-042 |
| AV-046 | In Anki view for loading and updating delivered notes | P1 / UI | Done; accepted by the owner on November 16, 2026 | Dilan Ojeda / Unassigned | AV-042, AV-043 |
| AV-047 | Settings section for connection, speech, and app preferences | P1 / UI | Done; accepted by the owner on November 16, 2026 | Dilan Ojeda / Unassigned | AV-042 |
| AV-048 | Focus review mode for one card at a time | P2 / UI | Done; accepted by the owner on November 16, 2026 | Dilan Ojeda / Unassigned | AV-043 |
| AV-049 | Match the Option B mockup's layout and visual design | P1 / UI | Done; accepted by the owner on November 16, 2026 | Dilan Ojeda / Unassigned | AV-042 through AV-048 |

AV-045 and AV-047 can proceed in parallel with AV-043 once AV-042 lands, if the team coordinates the shared shell. Each task keeps the workflow usable at the end; none may leave a feature unreachable between tasks.

**Acceptance (November 16, 2026):** The owner accepted AV-040 through AV-049, closing the Option B redesign. Dilan Ojeda is recorded as the author. The send confirmation stays an inline panel rather than the mockup's modal. Limitations recorded in each task's evidence remain as stated (for example, no independent peer review and fake-provider checks only); acceptance does not turn them into verified behavior.

### Proposed AV-040 — Local-web browser regression tests

- Add browser tests for the local web app, with a script that actually exists (for example `test:e2e:web`), using a disposable data directory, fake Anki, and a fake speech provider. The existing Electron `tests/e2e/desktop.spec.ts` remains unchanged.
- Cover import with one invalid entry, review and edit, approval and its invalidation by an edit, audio generation including one controlled failure and retry, delivery preview and explicit confirmation, repeated delivery without duplicates, loading and updating one delivered note, and work while Anki is unavailable.
- Assert user-visible outcomes through accessible roles and labels rather than layout details, so the tests survive the redesign.
- Record the passing baseline against the current UI before AV-041 begins. No real provider or Anki collection is used.

Baseline recorded on November 15, 2026 against the current single-page UI: `npm run test:e2e:web` passed 7 of 7 tests in Microsoft Edge with fake Anki and a fake speech provider (`tests/e2e-web/workflow.spec.ts`). These are fake-provider checks only; no real Anki collection, speech provider, or linguistic review was involved. `src/server/local-server.ts` now holds the server wiring that `dev.ts` and the tests share; Vite live reload now uses the app's own port instead of a fixed separate one, and a manual sandbox check confirmed hot updates after a stylesheet edit. The owner asked for the merge on November 15, 2026; no independent human peer review is recorded, and acceptance remains open.

### Proposed AV-041 — Visual foundations

- Define colors, spacing, and type as CSS custom properties, structured so a dark theme can be added without rewriting components.
- Provide distinct success, warning, error, and information styles. Unavailable Anki, a missing key, and quota failures must not use the success style. Text meets 4.5:1 contrast.
- Provide primary, secondary, and danger button variants without position-based styling. Destructive actions such as removing a key use the danger variant.
- Show a short reason next to disabled primary actions (for example "Save your changes first" or "Anki is not running") and use a normal cursor instead of a wait cursor.
- Use normal-weight text in fields, placeholders clearly lighter than content, visible keyboard focus, and inline checkbox labels.
- Change presentation only; AV-040 tests remain green.

Implementation evidence on November 15, 2026: tokens and the status, button, disabled-reason, and field styles are in `src/web/src/styles.css`; messages carry a tone through `src/web/src/StatusMessage.tsx`. `tests/unit/web-contrast.test.ts` checks 20 text pairs at 4.5:1 or better and field borders and the focus ring at 3:1. The browser tests (now 8) pass with added checks for the Anki-unavailable warning, the reconnected success style, disabled reasons, and a partial audio failure during a note update that is not shown as success. Fake-provider checks and a sandbox visual check only; no real Anki writes or speech. Server commands, approval, and delivery are unchanged. A dark theme is not included; the Appearance setting belongs to AV-047. The owner asked for the merge on November 15, 2026; no independent human peer review is recorded, and acceptance remains open.

### Proposed AV-042 — Application shell and navigation rail

- Add a navigation rail with Cards, In Anki, and Settings. It stays visible while the page scrolls. At phone width it becomes a bottom bar without horizontal page scrolling.
- Add a fixed header with the live Anki status (opening connection settings), the destination deck selector, and Import. A remembered deck stays a hint; delivery still requires an explicit live destination.
- Show only the active view. Remove developer task labels and the "Next workspace step" box from the UI.
- Block navigation while a card or note has unsaved edits and explain why, matching today's update-flow protection.
- Move existing panels behind the new views without changing server commands, approval checks, or delivery confirmation. Add Note types and Deck tools rail items only when AV-039 and AV-038 deliver them.
- AV-040 tests pass after updating only navigation steps; keyboard and screen-reader navigation of the rail is verified.

Implementation evidence on November 15, 2026:
- New components: `AppHeader.tsx`, `NavigationRail.tsx`, `ConnectionSettings.tsx`, and `ImportCards.tsx` (the import section moved from `App.tsx` with the same behavior; two small helpers extracted, and the saved-workspace retry stayed in `App.tsx`). Inactive views stay mounted but hidden.
- The 8 AV-040 browser tests pass. Their only changes are navigation steps in `tests/e2e-web/steps.ts` (open In Anki, refresh from Settings) and one reason text that now says "in the header". The test fixture also retries temporary-folder cleanup, which Windows occasionally needs.
- `tests/e2e-web/shell.spec.ts` adds 9 tests: keyboard rail navigation with `aria-current` and focus on the view heading; header status and Import; navigation blocked by unsaved edits with its reason; the remembered deck stays a hint; no developer labels; a bottom bar at 375 px with no horizontal page scroll; the header and rail staying in view while desktop content scrolls; a reload or close with unsaved card edits asks first; unsaved note edits in In Anki block the rail, Import, and the deck.
- A sandbox visual check covered desktop and phone widths.
- Decision: on wider screens the shell is a two-row grid in which only the content scrolls, so the header and rail stay in place whatever the header height. At phone width the page scrolls normally, the header scrolls away, and the rail is a fixed bottom bar. The remembered deck is stored in browser storage as a name, never preselected.
- Blocked rail items and header buttons use `aria-disabled` rather than `disabled`, so they stay focusable and announce the reason through `aria-describedby`. Unsaved card edits now ask before a reload or close, matching the update flow.
- Open for owner confirmation: at phone width the header scrolls away instead of staying fixed, and the header status reflects the last check (startup or Refresh) rather than polling Anki.
- Fake-provider checks only. The owner asked for the merge on November 15, 2026; no independent human peer review is recorded, and acceptance and the two open confirmations remain open.

### Proposed AV-043 — Card workspace list and detail

- Show a card list with search, status filters with live counts (To review, Audio, Ready, Sent), each card's status, and a compact indicator of audio readiness.
- Show the selected card's detail: title, revision, note type, status, Anki-style preview, and the main action for its state.
- Edit fields with a live preview. Saving creates a new revision and clears approval, and changed text marks its clips as no longer current, as today.
- Approve only a saved, valid revision through the existing server check. Show the reason when approval is unavailable.
- Provide Previous/Next and keyboard shortcuts (←/→, E, Ctrl+S, Ctrl+Enter, Esc). No shortcut sends to Anki.
- Verify with AV-040 plus tests for filters, unsaved-edit protection, and approval invalidation.

Implementation evidence on November 15, 2026:
- New: `CardWorkspace.tsx` (list beside detail), `CardList.tsx` (search, filters with live counts, rows with status and audio readiness), `cardStatus.ts` (stage rules), `cardShortcuts.ts` (key mapping), and `useCardProgress.ts`.
- Stages: To review means not approved for the current revision or excluded. Audio means approved, but the selected clips are not all generated. Ready means every selected clip is generated. Sent means Anki has the current revision: a completed delivery receipt, or a completed In Anki update, which records the revision it wrote. At the owner's request (November 15, 2026), a sent card that is edited later moves to a separate "Changed after sending" stage with its own filter and count. It says that Anki still has the sent version and that In Anki updates it, and it never offers a send the server would reject. After an In Anki update it returns to Sent.
- `useCardProgress.ts` reads delivery receipts and approved cards' audio reviews (read-only). It asks again only for cards whose revision or selection changed, or whose selected clips are unfinished when audio work happens. Bursts are coalesced into one round after 300 ms, summaries for older content are ignored, and receipts are re-read whenever Cards becomes visible. A failed review shows "Audio status unavailable". A bulk read-only summary endpoint would remove the per-card requests; that would be a separate server task.
- The detail shows the title, revision, note type, and stage, and a main action: Prepare audio or Go to sending, both of which only move focus. Sent cards show a notice.
- Previous and Next follow the filtered list. The open card stays open when a filter hides it. Rows cannot be switched while edits are unsaved, and the list says why.
- Shortcuts work only while Cards is visible and focus is in the card list or detail (not Import, the header, or Send), and arrow keys are left to audio players and text fields. Focus moves to the new card after Previous or Next. No shortcut sends anything.
- The AV-040 browser tests pass with one step change (the review region is now "Card detail"). `card-workspace.spec.ts` adds 8 tests (counts through review, audio, ready, and sent; search; unsaved-edit protection; approval invalidation; shortcuts without sending; shortcuts inactive in other views; keys outside the workspace and on audio players; a sent card edited later appearing under "Changed after sending" and returning to Sent after an In Anki update). `tests/unit/card-status.test.ts` covers the stage and shortcut rules.
- Known behavior kept from before: saving reopens the editor on the new revision, so the brief "Saved." message is replaced by the new revision number. Excluded cards count under To review and show "Excluded". The main content width is now 1200 px for every view.
- Fake-provider checks only. The owner asked for the merge on November 15, 2026; no independent human peer review is recorded, and acceptance remains open.

### Proposed AV-044 — Per-card audio and batch bar

- In the card detail, list that card's clips compactly with play, generate, and retry, and the voice used. Before approval, show one "approve to unlock audio" message instead of a status on every clip.
- Add a batch bar showing cards to review, missing and failed clips, and cards ready to send. Its actions are "generate missing and retry failed", showing characters and reported allowance, and "send ready cards".
- Batch audio continues while the user reviews other cards, shows progress, preserves successes on partial failure, and never switches provider or enters a paid path.
- Sending opens a confirmation panel showing deck, Anki profile, note type, and the exact items. Delivery still happens only after explicit confirmation, with revalidation before each write.
- Disabled batch actions state why (for example Anki not running, nothing ready, or unsaved edits).
- AV-040 duplicate-free delivery, partial-failure, and retry scenarios pass.

Implementation evidence on November 15, 2026:
- New: `BatchBar.tsx`, `useBatchAudio.ts`, `SendPanel.tsx`, and `useDelivery.ts`. They replace `QueueAudio.tsx` and `DeliveryPanel.tsx`.
- The bar shows cards to review, missing and failed clips, and cards ready to send.
- "Generate missing and retry failed" previews cards, clips, new characters, provider, voice, and the reported allowance. It then generates card by card with progress and Stop. Each card is prepared again just before it runs, so previews cannot expire mid-run and the allowance is rechecked. One run covers at most 50 cards (the rest wait for the next run) to stay under the server's limit on pending previews. The run keeps successes, reports failed clips, skips only a card that changed during the run, and pauses on quota, configuration, or request errors. It uses the same provider and allowance checks as before, so there is no paid fallback.
- The owner decided (November 15, 2026) that clips generated by the batch are included automatically for a card with no clips chosen yet. The card becomes Ready once they are all generated, and they can be unticked in the card detail. Auto-include re-checks the card just before writing and skips it if the user has chosen clips or a choice is still saving, so it never overwrites the user's selection.
- "Send ready cards" opens the confirmation with profile, deck, note type, and the exact items. Sending still needs the review checkbox and Confirm, and the server revalidates before each write. Disabled actions state why: unsaved edits, Anki not running, no deck, nothing ready, or nothing to generate.
- The card workspace stays mounted while a note is open in In Anki, so a running batch or send continues.
- The card detail lists its clips compactly with include, play, and generate or retry, plus "Generate all missing", "Include all clips", and "Clear", and shows the voice once. Before approval it shows one "Approve this revision to unlock audio." message.
- Browser tests: the AV-040 scenarios pass with steps that use the bar. The repeat-delivery scenario now loses Anki's response after the note is written, then sends the still-ready card again. It reconciles to one note with a single `notes.create`, because a Sent card is no longer offered for sending.
- `batch-bar.spec.ts` adds 7 tests: counts and auto-include; a failed clip kept and retried; the batch continuing while another card is reviewed, and Stop; disabled reasons; the confirmation contents with Cancel sending nothing; a selection made on a queued card during the run being kept; and a batch continuing while a delivered note is open in In Anki. The fake speech provider gained an optional delay for these.
- Fake-provider checks only. The owner asked for the merge on November 15, 2026; no independent human peer review is recorded, and acceptance remains open.

### Proposed AV-045 — Import panel

- Open import from the header as a panel over the workspace with paste, file selection, and format choice.
- Keep AV-029 behavior: per-entry preview and errors, selection of valid entries, original source preserved, and no model, audio, or Anki operation.
- After saving, close the panel, confirm how many cards were saved, and show them in the list as needing approval.
- AV-040 import scenarios pass.

Implementation evidence on November 15, 2026:
- New: `ImportPanel.tsx`, a modal dialog opened from the header's Import button. Focus starts on its heading, and Esc or Close closes it. It stays mounted, so an unsaved draft survives closing.
- `ImportCards.tsx` keeps the AV-029 behavior and now reports how many cards were saved. After saving, the panel closes and Cards shows "Saved N card(s). They are in the list as To review…"; the notice clears on navigation. The inline import section left the Cards view.
- Browser test steps open the panel first; the shell, workflow, and keyboard tests are adjusted.
- Checks: `npm test` passed (194 unit tests), and typecheck and lint passed. At the owner's request before the redesign presentation, only unit tests were run; the browser tests (`npm run test:e2e:web`), including the AV-040 import scenarios, were not run for this change.
- A reviewer checked the test updates by reading them. The owner asked for the merge on November 15, 2026 without the browser tests being run; no independent human peer review is recorded, and acceptance remains open.
- Browser tests run afterwards on November 15, 2026 at the owner's request: `npm run test:e2e:web` passed 34 of 34 on `main` with AV-040 through AV-047, after one test fix. The rail keyboard test assumed an exact number of Shift+Tab presses, but the scrolling content area is now also a keyboard stop.

### Proposed AV-046 — In Anki view

- List the supported English Coach notes in the selected deck, with search, using the existing AV-035 loading and identity checks.
- Open a note in the detail area in update mode: edit fields, prepare or replace audio, compare current and proposed content and clips, confirm review, then update.
- Keep identity, scheduling, studied-note protection, external-edit conflict detection, and old media unchanged. Unsupported or conflicting notes stay blocked with a stated reason.
- Show saved update results and delivery receipts in this view.
- AV-040 update scenarios pass, including a conflict.

Implementation evidence on November 15, 2026:
- New: `NoteList.tsx` (search by target word or note number; rows show the open note and are blocked with a stated reason while busy or edits are unsaved), `DeliveryReceipts.tsx` (delivery receipts in In Anki, re-read when the view opens), and `DeliveryItems.tsx` (the receipt list, now shared with the send panel).
- `ExistingNotesPanel.tsx` shows the list beside the open note's update flow. The flow itself is unchanged: identity, scheduling, studied-note protection, conflict detection, old media, and saved update results. The list still loads with the read-only "Load supported notes from deck" button.
- Checks: `npm test` passed (194 unit tests), and typecheck and lint passed. At the owner's request before the redesign presentation, only unit tests were run. The browser tests, including the AV-040 update and conflict scenarios and a new search-and-receipts test, were not run.
- A reviewer checked the change and the test updates by reading them. A sandbox screenshot showed the In Anki view (without delivered notes, so the list was not shown). The owner asked for the merge on November 15, 2026 without the browser tests being run; no independent human peer review is recorded, and acceptance remains open.
- Browser tests run afterwards on November 15, 2026 at the owner's request: `npm run test:e2e:web` passed 34 of 34 on `main` with AV-040 through AV-047, after one test fix. The rail keyboard test assumed an exact number of Shift+Tab presses, but the scrolling content area is now also a keyboard stop.

### Proposed AV-047 — Settings section

- Add Settings with categories for Anki connection, Speech, Cards & review, Data & storage, Keyboard shortcuts, and About. Add Appearance only when AV-041 tokens support a theme switch.
- Anki connection shows status, Anki version, and profile, a Reconnect action, and the AnkiConnect address (read-only unless configuration is added separately). It states that nothing is sent automatically after reconnecting.
- Speech moves the existing key save, check, and remove actions with the same encryption and no-display rules. Additional providers, voice choice, and voice groups appear only when their deferred tasks exist.
- Cards & review stores import defaults (format and note type) that each import still shows. It never stores a default destination deck that authorizes delivery.
- Data & storage shows the workspace location and counts read-only. Backup, restore, and clean-up actions appear only when separately implemented. About shows the application version and required notices.
- Preferences persist on the local server or in browser storage with safe fallbacks. Secrets never enter preferences or logs.

Implementation evidence on November 15, 2026:
- New: `SettingsView.tsx` with category links and six sections (Anki connection, Speech, Cards & review, Data & storage, Keyboard shortcuts, About), and `preferences.ts`, which stores browser preferences with safe fallbacks and never holds secrets. The remembered deck moved onto it.
- No Appearance section yet; it waits for a theme switch.
- A new read-only `GET /api/info` returns the app version, the AnkiConnect address, and the workspace folder. It is validated by `appInfoSchema` and carries no credentials.
- Anki connection shows status with version and profile, the read-only address, and Reconnect (renamed from Refresh), and states that nothing is sent automatically.
- Speech keeps the existing key actions unchanged.
- Cards & review stores the default import format, which the import panel starts with and still shows. The note type is shown as English Coach, the only supported type. No default deck is stored.
- Data & storage shows the workspace folder and saved, approved, and sent card counts, read-only. Keyboard shortcuts lists the card keys. About shows the version and notices (not affiliated with Anki or ElevenLabs; the user's ElevenLabs plan terms apply to generated audio).
- Checks: `npm test` passed (197 unit tests, including the info route and preferences fallbacks), and typecheck and lint passed. At the owner's request before the redesign presentation, only unit tests were run; the browser tests, including a new Settings test and the renamed Reconnect step, were not run.
- The note type is shown as a fixed fact (English Coach, the only profile) rather than a stored default; the owner can still ask for a stored setting. The owner asked for the merge on November 15, 2026 without the browser tests being run; no independent human peer review is recorded, and acceptance remains open.
- Browser tests run afterwards on November 15, 2026 at the owner's request: `npm run test:e2e:web` passed 34 of 34 on `main` with AV-040 through AV-047, after one test fix. The rail keyboard test assumed an exact number of Shift+Tab presses, but the scrolling content area is now also a keyboard stop.

### Proposed AV-048 — Focus review mode

- Open the selected card full screen, rendered like the Anki card, with Previous, Next, and Approve, and Esc to return.
- Edits and approval use the same save and server approval paths as the workspace. No separate state counts as approval.
- Clips can be played from their sentences once approved.
- Verify keyboard-only use and that leaving focus mode keeps the selected card and unsaved-edit protection.

Implementation evidence on November 15, 2026:
- New: `FocusReview.tsx`, a full-screen modal opened by "Focus review" in the card detail, and `focusCard.ts`, which lays the card out like the Anki note and links each spoken sentence to its clip.
- Focus review offers Previous, Next (following the list's filter), Approve, Edit, and Close, with ←/→, Ctrl+Enter, and Esc. Approve calls the same server approval check as the workspace; there is no separate approval state.
- Focus review does not edit. Edit closes it and puts the cursor in the card's fields, so changes use the normal save path. It cannot be opened while the card has unsaved edits, and says why.
- Once approved, each spoken sentence with a generated clip has a player.
- Leaving keeps the card shown in focus review selected. Workspace shortcuts pause while it is open.
- Checks: `npm test` passed (199 unit tests, including the layout), and typecheck and lint passed. At the owner's request, `npm run test:e2e:web` then passed 36 of 36, including two new tests (keyboard use and return to the same card; unsaved-edit block and Edit). That run first found a real bug: focus review read the audio once while closed, so clips generated afterwards had no players. It now loads clips each time it opens.
- The owner asked for the merge on November 16, 2026; no independent human peer review is recorded, and acceptance remains open.

### Proposed AV-049 — Match the Option B layout and visual design

On November 16, 2026 the owner compared the running app with the clickable Option B board (`OptionB.dc.html` on the [design canvas](https://claude.ai/artifact/B2oPGe2LZX7eZ6WzrSsajJ)) and decided that the UI must look like the mockup. AV-042 through AV-048 delivered Option B's behavior, but their criteria did not require its layout, so existing panels moved into the shell with little restyling. A side-by-side check at 1280 px found these differences, which this task removes:

- **Navigation rail:** a narrow dark rail (about 76 px, `#20332c`) with the app mark at the top and an icon above each label (Cards, In Anki, Settings). The active item uses the light success surface. It replaces the wide light text sidebar. At phone width it remains the AV-042 bottom bar.
- **Header:** the active view's name, the Anki status pill (opening connection settings), "Deck" with its selector next to the status, a spacer, and a primary "+ Import cards" button.
- **Cards view structure:** no page heading and no boxed panels. The card list is a full-height white column (about 240–280 px) with a right border beside the detail area. Search, filter chips with counts, and rows follow the mockup. Each row shows the target, its status pill, and a six-segment clip bar (generated, failed, or not yet) instead of "No clips selected".
- **Card detail header:** one row with a small meta line ("Card N of M · English Coach · revision R") above the target as a large heading, then the status pill and Edit fields, Focus review, and Approve revision (with its reason below) on the right.
- **Fields:** by default the detail shows the read-only Anki-style preview. "Edit fields" opens the editor with a live preview, Save changes, and Discard. Saving still creates a new revision and clears approval. The full set of English Coach fields stays editable; only its placement changes.
- **Detail columns:** the preview on the left and that card's audio on the right, side by side on wide screens and stacked on narrow ones.
- **Audio rows:** compact rows with the placement label, its text, and either a play button or a status pill (Missing, Failed, After approval). Per-clip generate and retry, include controls, and the voice stay available without making each row a separate box.
- **Batch bar:** a dark full-width bar fixed to the bottom of the detail area, in one row on wide screens: "Batch", the summary, then the generate and send actions, with the send reason below the send button. It no longer floats over the content as a white box.
- **Visual tokens:** colors, radii, spacing, and type match the mockup's palette (Inter, `#2f6a55` accent, `#20332c` dark surfaces, `#f3f5f0` page) through the AV-041 tokens. Contrast stays at 4.5:1 for text.

Keep unchanged:
- Server API, exact-revision approval, separate send confirmation, receipts, and reconciliation.
- Controls that exist today but are not drawn in the mockup, placed to fit its layout: Previous/Next, include/exclude for the card, clip selection, copy card text, the "Changed after sending" filter, disabled reasons, and the unsaved-edit protection.
- No control before its feature exists: Note types, Deck tools, the voice picker, the template selector, `.apkg` export, and Appearance stay out until their tasks deliver them.
- The In Anki, Settings, Import, Send, and Focus review views take the same rail, header, tokens, and panel style; their content stays as AV-045 to AV-048 built it.

Verification:
- Sandbox screenshots of Cards, Focus review, In Anki, Settings, Import, and Send at 1280 px and at phone width, placed beside the matching mockup state for owner comparison.
- The existing browser tests (`npm run test:e2e:web`) pass after updating only steps whose labels or regions change; `tests/unit/web-contrast.test.ts` covers any new color pairs.
- The owner decides whether the result matches the mockup. Passing tests alone do not show that it does.

Implementation evidence on November 16, 2026:
- Rail and header: `NavigationRail.tsx` draws the dark rail with the app mark and an icon above each label. While edits are unsaved, the reason appears as a callout beside the rail. `AppHeader.tsx` holds the active view's name as the page's only `h1`, which is where navigation moves focus. It also has the status pill, "Deck" with its selector, and a primary "+ Import cards" button. View names live in the new `views.ts`.
- Cards: `CardList.tsx` is a full-height column. Each row shows a decorative clip bar built by `clipSegments` in `cardStatus.ts`, beside the existing audio text. In `CardReview.tsx`, the card detail opens with one header row: meta line, target, status, Previous/Next, Edit fields, Focus review, the main action, and Approve with its reason. The preview shows by default. Edit fields, the E key, and Focus review's Edit open the fields. They stay open while there are unsaved edits or invalid fields. Include this card moved into the editor, and the Approve reason says so. Copy card text sits in the preview heading. The preview is on the left and the card's audio on the right, in compact rows with state pills.
- `BatchBar.tsx` is a dark, single-row bar fixed to the foot of the detail column, which scrolls on its own.
- `styles.css` adds dark chrome tokens, 10 px button corners, a `small` button size, and a shared side gutter. `web-contrast.test.ts` checks the new pairs.
- The In Anki update flow keeps its always-open fields, now headed "Fields".
- Decisions: field borders keep the darker AV-041 token, because the mockup's lighter border would fall below 3:1. Filter chips keep their "(n)" counts. The send confirmation stays an inline panel below the card rather than the mockup's modal; this is open for owner decision. Controls for unbuilt features (Note types, Deck tools, voice picker, template selector, `.apkg` export, Appearance) are still left out.
- Checks: `npm test` passed (210 unit tests, including clip segments and the new contrast pairs). Typecheck, lint, format check, and the web build passed. A sandbox check covered Cards, the editor, the blocked-navigation callout, In Anki, and Settings at 1280 px, and Cards at 375 px with no sideways scrolling. A code review found no critical issues. Its fixes are applied: the focus ring inside the batch preview, the Include hint, a conflict no longer forcing the editor open, focus after Discard, a labelled Previous/Next group, and the hover state of blocked rail items.
- Browser tests run afterwards on November 16, 2026 at the owner's request: `npm run test:e2e:web` passed 36 of 36. Only their steps changed: "Import cards", opening Edit fields before typing, the new meta text, and the scrolling detail column.
- Still open: the side-by-side screenshots against the mockup. Fake-provider and sandbox checks only. No real speech; the sandbox only read status and decks from the local Anki. Acceptance remains with the owner.

## Current local-web acceptance criteria

### AV-028 — Read-only local web foundation

- `npm run dev:web` starts a browser application and server bound only to loopback; every HTTP/WebSocket listener opened by the command is verified as loopback-only.
- The browser shows sanitized server/Anki status and refreshes it without receiving the Anki collection session or credentials.
- With a disposable Anki profile, list and sort existing normal, filtered, and nested decks when the required AnkiConnect capabilities are available.
- Reject unexpected request hosts/origins and all mutation methods; this task exposes no card, media, or Anki write command.
- Runtime schemas reject invalid provider/Anki and browser/server boundary data. Automated checks and both historical Electron and local-web builds remain green.
- Record unavailable-Anki and connected-Anki results separately. AV-028 remains open until a human owner accepts it.

**AV-028 evidence (November 2, 2026):** Commit `609f642` passed `npm run check` (69 tests, typecheck, lint, formatting, Electron and web builds). With Anki unavailable, `GET /api/status` returned HTTP 200 with an `unavailable` state. A Chrome browser smoke test rendered the foundation screen. An exact process-scoped listener check found only `127.0.0.1:43110` and `127.0.0.1:24678`; a foreign HTTP Host returned 403. Code review found and then verified the fix for Vite's WebSocket loopback binding.

**Live connected check (November 2, 2026):** Started Anki 26.09.3 from the isolated `.tools/anki-av004` base and opened the disposable `User 1` profile. The installed add-on listened on `127.0.0.1:8765`, matching the web server default. The local API returned `connected`, the expected disposable profile, three sorted normal decks including one nested deck, and no collection session in its JSON. Chrome rendered the connected state and all three deck options. This was read-only; no note or media operation was invoked. The profile had no filtered deck, so filtered-deck discovery was not observed live. Human acceptance remains pending.

### AV-029 — Card paste/import

- Paste one or more cards in the official English Coach text structure and preview detected card boundaries before adding them to the queue.
- Import documented UTF-8 TSV, CSV, and structured JSON fixtures; show row/card errors without discarding other valid entries.
- Preserve the exact original source text for comparison. Import performs no model, audio, media, clipboard, or Anki write operation.
- Validate the profile structure at runtime, including required headings, conditional sections, and the agreed four-to-five additional examples.
- Freeze representative valid, invalid, multiline, quoted, and non-ASCII fixtures in the task evidence before declaring the formats supported.
- Save the original source, parsed cards, validation findings, and stable local source IDs in a server-owned, versioned store outside the repository. Choose and document a store with atomic writes and recovery from an interrupted save.
- Reopen the browser and restart the local server with Anki closed; the same pending queue must return without another import. A malformed or interrupted save must not silently replace good work.

**AV-029 implementation evidence (November 2, 2026):** The import panel accepts pasted official card text or UTF-8 `.txt`, `.json`, `.csv`, and `.tsv` files using [documented formats](IMPORT_FORMATS.md). It reports each card's validation issues, lets the user select valid entries, and stores them in a server-owned version-1 JSON workspace. Each write uses a temporary file and rename; a malformed existing workspace fails closed. `npm run check` passed (75 tests, typecheck, lint, format, Electron and web builds). A local API smoke test previewed one valid and one invalid card, saved only the valid card, then recovered it from the same isolated store after the server restarted; Chrome rendered the recovered pending card. A subsequent isolated run pointed AnkiConnect at an unavailable test port and still loaded the pending card. Tests used fixture content and a disposable local store. The store protects against interrupted process writes; power-loss durability is unverified. No linguistic review or production Anki write is claimed.

### AV-030 — Card review and preview

- Navigate imported cards individually; edit fields, include/exclude an item, discard unsaved edits, and retain the rest of the queue.
- Show clear `Ready`, `Needs attention`, and `Edited` states and prevent structurally invalid cards from advancing.
- Render accurate English Coach front/back previews with the official heading order and no unintended Spanish content outside the prompt-defined pronunciation tip/translation fields.
- Copy the reviewed official card text without changing application or Anki state.
- Provide keyboard-accessible controls and a usable narrow-screen layout. Verify behavior with fixtures rather than a live text provider.
- Persist committed edits and inclusion state through browser/server restarts while Anki is unavailable; clearly distinguish unsaved form edits.

**AV-030 implementation evidence (November 2, 2026):** The local workspace now reads AV-029 version-1 records into a version-2 review model without rewriting them on read. Individual saves persist edited fields, inclusion, an incremented revision, and the original imported fields/source; stale revisions conflict. Browser checks on an isolated store with AnkiConnect unavailable edited a meaning, recovered it after a server restart, retained include/exclude after reload, and copied the official card text. A second check confirmed that typing a new list item preserves its newline and that a two-tab stale-save conflict leaves the losing draft visible. The user's five-card Markdown attachment exposed an AV-029 paste-parser gap: bold headings, blank front lines, and long dash separators. After the fix, the running API preview returned five structurally valid cards without saving or modifying the attachment. Fixture tests cover migration, invalid/stale edits, heading order, and the Markdown import shape. `npm run check` passed (79 tests, typecheck, lint, formatting, Electron and web builds). No linguistic review, human acceptance, or Anki mutation is claimed.

### AV-031 — Exact-revision approval

- Create a deterministic revision identity from all deliverable card content and record explicit approval on the local server, not solely in browser state.
- Reject audio or delivery commands for invalid, excluded, unapproved, or stale revisions.
- Editing any card field creates a new revision and clears content approval; reverting content does not silently manufacture approval.
- Return a clear conflict that lets the browser refresh when its displayed revision is stale.
- Cover approval, invalidation, replay, and tampered-command cases with controlled tests.
- Recover the recorded approval and exact revision after a server restart; no browser-only approval state counts.

**AV-031 implementation evidence (November 2–3, 2026):** The local server now computes a deterministic SHA-256 identity from validated English Coach fields, records explicit approval for the current revision, and provides a serialized `withApprovedCard` action boundary for future audio or delivery work. Any content or inclusion edit increments the revision and clears approval; reverting content does not restore it. The browser offers an approval action for a saved, valid, included revision and a refresh action after a stale-revision conflict. Version-1 and version-2 workspaces load into the version-3 model without inventing approval. Controlled tests cover persistence across a store restart, idempotent replay, serialized approved action versus edit, stale hash/revision conflicts, excluded and unapproved cards, and tampered content on disk or in a proposed card. The HTTP test confirms mutation requires the session token and stale approval requests return 409. A November 3 live check found a version-2 Node process still serving the hot-reloaded version-3 browser UI, which prevented workspace loading and disabled import preview. Restarting the server restored version-3 workspace loading; import preview is now available independently of saved-workspace loading, with a separate session token from `/api/status` and a retry action for saved cards. A controlled test covers preview while workspace data is unreadable. The live browser preview control responded to input without saving a card; browser file selection itself was not observed because the automation extension blocked file upload. `npm run check` passed (86 tests, typecheck, lint, formatting, Electron and web builds). Audio and Anki delivery commands do not yet exist, so integration of their future command handlers with this guard remains for AV-033/AV-034. No human card-content approval or Anki mutation is claimed.

### AV-032 — Audio extraction and selection

- For an approved English Coach revision, extract only `target`, `frontExample`, and every `examples` item as distinct placements.
- Do not select meanings, headings, category, irregular forms, IPA, pronunciation guidance, chunks, usage notes, alternatives, or Spanish translation by default.
- Show source placement, exact text, include control, character count, and current/stale/missing status before generation.
- Support selecting one, several, or all missing placements without rewriting or correcting their text.
- Reject extraction/generation preparation when approval refers to a different revision.

**AV-032 implementation evidence (November 3, 2026):** The `av005-5` profile now selects `target`, `frontExample`, and every `examples` item for audio; historical profile selectors remain unchanged. Server extraction returns stable placement IDs, front/back source, exact saved field text, speech text with only display bold markers and surrounding quotation marks removed, character count, and missing or invalid status. Markup-only speech text leaves just that item invalid; its saved source remains visible and other placements remain selectable. The local server requires exact saved approval before returning a plan or saving a selection. Selected placement IDs are stored with revision and content hash in workspace version 4; version-3 approved cards load with no invented selection, and edits clear both approval and selection. Controlled tests cover field exclusion, one/several/all selections, restart recovery, stale or invalid requests, and HTTP origin/session guards. `npm run check` passed (91 tests, typecheck, lint, formatting, Electron and web builds). An isolated browser check with a disposable card showed six missing placements, selected all six, and recovered the selection after reload. The main local server was restarted and returned version 4 with the user's five saved cards intact. Current/stale audio statuses cannot appear yet because no audio associations exist before AV-033; audio generation, playback, and Anki writes were not performed. Human acceptance remains pending.

### AV-033 — Audio generation and review

- Generate one item, selected items, or all missing items through a server-side TypeScript adapter; provider keys never reach React, logs, cards, exports, or Git.
- Before a batch, show the selected provider, voice, format, clip count, characters, and only allowance information the provider actually reports.
- Cache only exact text/provider/model/voice/settings/format matches. Preserve successes during partial failure and retry only missing or explicitly selected failures.
- Play every proposed clip before delivery and allow comparison where a replacement is proposed. Changed source text makes the old association stale.
- Use fake providers for ordinary tests and separately record real listening evidence, actual model/voice/format, allowance authorization, and human voice-quality decision.
- Store successful audio artifacts and associations locally so they remain playable after browser/server restart without Anki running. The selected provider may still require internet access.

**AV-033 work in progress (November 3, 2026):** An internal TypeScript artifact cache and injected speech-provider interface have controlled tests for exact configuration matching, concurrent request reuse, restart recovery, integrity checks, partial failure recovery, and quota pause. The owner selected ElevenLabs first and Fish Audio next (DEC-027). An ElevenLabs adapter has simulated HTTP tests for exact text/settings, credentials confined to request headers, media response handling, and sanitized failure classification. `npm run check` passed with 96 tests. After the account endpoint confirmed Free tier and available allowance with extensions disabled, two real diagnostic samples were generated for River and Sarah using `eleven_multilingual_v2`; see [listening evidence](evidence/AV-033-listening.md). Human listening and voice acceptance remain pending. These components are not yet connected to application commands or playback. Persisted card associations, replacement comparison, UI integration, and code review remain outstanding; AV-033 is not ready for acceptance.

**Implementation update:** Sarah is the initial voice (DEC-028). Generation commands now require exact approval, a bound five-minute batch preview, and verified free allowance without extensions. The service persists per-item results and prior artifact references, reuses exact cache matches, pauses after quota/configuration errors, and recovers missing or corrupt media through explicit retry. The UI supports individual/selected/all-incomplete generation, current and previous audio playback, and failure recovery. `npm run check` passed with 102 tests, including HTTP guards, preflight replay/tampering, stale revisions, duplicate-text allowance counting, cache repair, and restart recovery. Code review findings were fixed and re-reviewed without remaining blockers. A disposable fixture generated one real Sarah target clip; the browser decoded and played its 1.021678-second MP3 before and after a server restart. Real batch generation, full card listening quality, Anki playback/delivery, and human product acceptance are not claimed. Individual voice selection, voice groups, and Fish Audio remain future improvements.

**Queue and session update:** Whole-list controls prepare selected or all incomplete audio across saved approved cards, show aggregate totals with exact request deduplication, and stop future cards on relevant quota/configuration errors. A two-card fake-provider browser run completed 12 placements with 7 synthesis calls; both cards showed all clips complete. A regression ensures unrelated historical failures do not stop a selected queue batch. Saved audio is playable without a configured key; new generation remains disabled. The active local server retains the key only in its process, and the saved Windows user variable was removed to honor the owner's temporary-use request. Closing that server requires configuring a key again for future generation. No real whole-list generation or Anki delivery is claimed.

### AV-034 — Create notes in Anki

- Require an explicit existing destination deck and revalidate the active collection/session, deck, approval, and audio readiness immediately before writing.
- Show per-item create/omit intent, note type, destination, validation, and audio readiness before confirmation.
- Create the app-owned versioned English Coach note type/notes, upload uniquely named media, and use dedicated audio fields without changing source sentence fields.
- Persist stable source identity and per-item receipts; repeat delivery does not duplicate notes or request unnecessary audio.
- Reconcile ambiguous creation by source identity before retrying and report partial success accurately. Verify in a disposable Anki profile.
- Keep pending delivery intent and per-item receipts across disconnects. Reconnection never triggers an automatic send; show the current profile and destination for explicit confirmation, then revalidate before writing.

**AV-034 implementation evidence (November 3, 2026):** The local server now prepares an explicit profile/deck/item preview bound to exact card and audio payloads, then revalidates before sending. Stable source identity and per-item intents/receipts are persisted before creation; ambiguous creation is reconciled or blocked rather than blindly retried. An app-owned versioned model uses separate source and audio fields, no repeated front audio on the back, and verified uniquely named media. Fake tests cover source/layout/session conflicts, omissions, partial success, mid-batch disconnects, lost responses, and repeat/restart behavior. The full check passes 116 tests plus typecheck, lint, formatting, and both builds. A live isolated Anki 26.09.3 check created one note with six diagnostic clips in an existing nested deck; repeating after service restart created no additional note or media and preserved card identity/scheduling. Browser preview, confirmation, receipts, and reload behavior were checked against that fixture. Review findings were fixed and re-reviewed. See [detailed evidence](evidence/AV-034-anki-delivery.md). Human acceptance, speech-quality/client listening, and five-card acceptance remain pending; existing-note updates are blocked for AV-035.

**Owner-authorized credential follow-up (November 3, 2026):** Repeated temporary-key setup blocked audio testing. Persistent [speech settings](SPEECH_SETTINGS.md) now provide Windows-encrypted per-user storage, automatic startup/account verification, and runtime replacement/removal. The owner entered a key successfully; live restart reuse and automatic account verification were confirmed. This work remains part of the current workflow follow-up; AV-035 is not started. Human card/audio listening acceptance remains pending.

### AV-035 — Load and safely update notes/audio

- Load only supported English Coach notes from the chosen deck and show field-level before/after differences.
- Update an existing note in place without deleting/recreating it; retain note/card identity and studied scheduling evidence.
- For one audio placement, play the current and proposed clips, require confirmation, upload a uniquely named replacement, and change only that reference.
- Do not automatically overwrite or delete the old media file. Block unresolved collection or cross-mode identity reuse.
- Re-read the note and relevant identity/scheduling data after the update and record real disposable-profile evidence.

**Implementation update:** The existing-note UI and backend load verified app-owned notes, restore fields only through an explicit local-draft action, show approved field/audio differences, and patch existing notes with before/after identity and scheduling checks. Fresh audio retains original media; ordinary batches preserve successful replacements, while failed replacements keep retry intent across restart. A persistent update journal supports explicit reconciliation of ambiguous outcomes. Owner testing exposed partial-selection audio loss during content updates; the November 4 fix preserves unchanged existing audio and blocks changed speech until its updated clip is ready. The owner-authorized guided update UI now provides Edit card → Prepare audio → Review changes → Update in Anki, automatically preserves unchanged clips, and replaces manual placement selection with per-clip actions. Editing contexts and playback now survive long preparation sessions; final write previews still expire and revalidate. Final checks passed 155 tests and both builds; peer-review findings were fixed and re-reviewed. Live updates to an existing disposable studied fixture preserved note/card identity, scheduling, and review history across content and single-audio changes, repeat confirmation, and service reconstruction; a further live regression preserved five clips while replacing one. See [AV-035 evidence and limitations](evidence/AV-035-note-updates.md). The owner-authorized restoration recovered the affected card's original text and six clips with no synthesis calls; the owner verified the update workflow and authorized commit/merge. Broader listening and the AV-036 milestone remain separate.

### AV-036 — Five-card acceptance workflow

- Import at least five English Coach cards, expose invalid input, and review/edit every valid card with accurate previews.
- Approve exact revisions, demonstrate that an edit clears approval, and extract the target/front/additional-example audio placements only.
- Generate and listen to one clip and all missing clips, including a controlled partial failure and resume.
- Create selected notes in an existing nested deck, repeat delivery without duplicates, then load one note and replace one clip without changing identity or scheduling.
- Record automated, fake-provider, real-provider, real-Anki, linguistic, and voice-review evidence separately. Product-owner acceptance is required to close the gate.
- Demonstrate offline import/edit/audio preparation and recovery after a server restart, then reconnect Anki and confirm that no queued item is sent until the user explicitly initiates delivery.

**AV-036 evidence update (November 4, 2026):** A repeatable integrated test covers five valid cards plus an invalid entry, offline review/edit/approval, correct speech extraction, single/missing audio generation, injected quota failure and restart/resume, reconnect without automatic sending, duplicate-free nested-deck delivery, and one immutable clip replacement on a studied fixture. Final checks passed 156 tests and both builds. An isolated real run generated 30 current Sarah clips (14 cache matches, 16 new requests/681 characters), created five notes in the existing disposable nested deck, repeated delivery unchanged, and replaced one target clip for seven additional characters while preserving identity/scheduling/history and old media. The real offline check denied transport while Anki stayed open; physical process closure is not claimed. AI editorial review and code review are recorded separately from the owner's November 4 approval: all five cards look correct and useful, and all 30 current clips are clear and match the text. See [AV-036 acceptance evidence](evidence/AV-036-five-card-workflow.md). Commit and merge are authorized by the owner; final board disposition remains with the owner. No next task is started.

**Acceptance (November 15, 2026):** The owner accepted AV-028 through AV-036, closing the five-card local workflow milestone. Limitations recorded in each task's evidence remain as stated (for example, filtered-deck discovery and physical Anki closure were not observed live); acceptance does not convert them into verified behavior.

## Historical Electron-first backlog

This section is retained as design and feasibility history, not as the current issue-board baseline. Dilan, Bulma, and Trunks are confirmed full-stack developers. The owners/reviewers below were proposed initial assignments and were not confirmed merely by appearing here. See [DELIVERY_PLAYBOOK.md](DELIVERY_PLAYBOOK.md). Rows are not remote issues or assignments sent to people.

The readiness pass is documented in [PROTOTYPE_PLAN.md](PROTOTYPE_PLAN.md): proposed configuration, open decisions, and AP-01–AP-13 acceptance scenarios. [AI_EVALUATION.md](AI_EVALUATION.md) fixes the five prototype inputs and defines additional learning/response cases. The integrated five-item demo and linguistic review remain pending; task-specific execution evidence is linked above.

Priority `P0` means establish this prerequisite or resolve a critical risk early; `P1` means required for the desktop release; `P2` means future work. It does not mean every P0 item can start simultaneously. `Ready` requires the working-agreement criteria; items below start in Backlog until refined and prerequisites checked.

### Historical task inventory

| ID | Outcome | Priority / phase | Proposed owner | Reviewer | Dependencies |
|---|---|---|---|---|---|
| AV-001 | Team kickoff, roles, hosting choice, availability, and MVP decisions recorded | P0 / kickoff | Dilan | Bulma + Trunks | Availability/role confirmation and product-owner input |
| AV-002 | Git/app skeleton, reproducible tooling, first CI checks, contributor setup | P0 / foundation | Dilan | Trunks | AV-001 hosting/setup choices; local work may proceed before remote setup |
| AV-003 | Minimal profile/draft/approval/provider/delivery contracts and fixtures | P0 / foundation | Bulma | Dilan + Trunks | Existing specifications; align with AV-002 before code integration |
| AV-004 | Anki deck listing, identity, update, and ambiguous-send recovery experiment | P0 / feasibility | Trunks | Bulma | AV-002, agreed identity contract from AV-003, disposable Anki profile |
| AV-005 | Text-model experiment and reviewed evaluation examples | P0 / feasibility | Bulma | Dilan | AV-003, recorded provider/model choice, own free-tier account |
| AV-006 | ElevenLabs sentence-file experiment and allowance/error evidence | P0 / feasibility | Trunks | Dilan | AV-002, own account/key, selected available voice |
| AV-007 | Piper Windows installation/voice experiment | P0 / feasibility | Dilan | Trunks | AV-002, runtime/voice installation and licensing review |
| AV-008 | Early packaged-Windows/native/WASM/export feasibility | P0 / feasibility | Dilan | Trunks | AV-002; coordinate export fields with AV-003 |
| AV-009 | Paste/file input preview, target/context parsing, duplicate review | P1 / prototype | Dilan | Bulma | AV-003; fake services acceptable |
| AV-010 | Local persistence, draft revisions, profile snapshots, initial migrations | P1 / prototype | Bulma | Trunks | AV-003, storage result from AV-008 |
| AV-011 | Generation adapter, validation, saved drafts, classified errors | P1 / prototype | Bulma | Trunks | AV-005, AV-010 |
| AV-012 | Card preview/edit/reject/approve interface | P1 / prototype | Dilan | Bulma | AV-003; begin with fixtures, integrate AV-011 |
| AV-013 | Approval enforcement, revision invalidation, durable job transitions | P1 / prototype | Bulma | Dilan | AV-010, AV-012 command integration |
| AV-014 | Hosted sentence-audio adapter, exact cache, playback/status | P1 / prototype | Trunks | Bulma | AV-006, AV-013 |
| AV-015 | Existing-deck selector and recoverable direct send | P1 / prototype | Trunks | Dilan | AV-004, AV-010, AV-013; required media from AV-014 |
| AV-016 | Integrated five-word demo and product acceptance | P0 / prototype gate | Dilan | Bulma + Trunks | AV-009 through AV-015 |
| AV-017 | Piper adapter through the shared speech interface | P1 / MVP | Dilan | Trunks | AV-007, AV-013, shared audio/cache contract from AV-014 |
| AV-018 | Package export with stable identities and embedded media | P1 / MVP | Trunks | Bulma | AV-008, AV-010, AV-013, AV-014; integrate AV-017 media |
| AV-019 | Provider/Anki settings, encrypted keys, setup diagnostics | P1 / MVP | Bulma | Trunks | AV-002, AV-003; prototype uses documented controlled configuration |
| AV-020 | Usable 50-item batch UI, progress, failed-item resume | P1 / MVP | Dilan | Bulma | AV-016, AV-017, AV-019; pair with Bulma on processing changes |
| AV-021 | Interrupted processing/delivery, duplicate and scheduling regression checks | P1 / reliability | Bulma | Trunks | AV-016, AV-018, AV-020 |
| AV-022 | Backup/restore, data migrations, media-retention behavior | P1 / reliability | Bulma | Dilan | AV-010, AV-017, AV-018 |
| AV-023 | Release candidate: Windows packaging, setup guide, notices, release evidence | P1 / pilot | Trunks | Dilan | AV-017 through AV-022 |
| AV-024 | Clean-machine and actual mobile pilot, product sign-off | P1 / release gate | Dilan | Bulma + Trunks | AV-023, named pilot user and supported mobile clients |
| AV-025 | Versioned release delivery and support/triage handover | P1 / release | Rotating release coordinator | Other two developers | AV-024 acceptance and release checklist |
| AV-026 | Custom prompts, fields, layout/audio selectors, profile sharing/editor | P2 / future | Bulma | Dilan | Desktop release evidence and separate scoped design |
| AV-027 | Hosted web application, per-user storage/auth/jobs, desktop-data migration | P2 / future | Trunks | Bulma | Desktop release evidence, hosting budget and separate scoped design |

AV-026/027 are roadmap epics, not Ready implementation tickets. Split them into small issues when those phases are planned. Redistribute owners as capacity and skills become known; do not use this table as a workload estimate.

### Historical initial parallel-work proposal

After kickoff, Dilan establishes the development skeleton while Bulma refines shared contracts and evaluation fixtures. Trunks prepares the Anki test environment and experiment plan. Merge the minimum shared contracts before consumers depend on them.

After foundation, Trunks runs AV-004, Bulma runs AV-005, and Dilan runs AV-007. Trunks completes the hosted-speech experiment next and Dilan completes packaging feasibility, or they pair/reassign work if it becomes the bottleneck. Do not start several active tickets per person to make the board look busy.

During the first workflow, Dilan builds the preview against fixtures, Bulma implements saved drafts and approval, and Trunks integrates speech and Anki against the agreed commands. AV-016 is a shared demonstration, with Dilan responsible for assembling the acceptance evidence. Tests and reviews remain part of each feature ticket, not deferred entirely to AV-021.

### Historical acceptance criteria

### AV-001 — Kickoff

- Record Dilan, Bulma, and Trunks as the full-stack team; confirm availability, product owner, technical coordinator, and task/reviewer appointments.
- Record repository hosting/visibility and the review/board policy, including any account-plan limitations.
- Record the prototype text provider/model (Groq with GPT-OSS 120B is currently a recommendation, not a confirmed selection), front/back interpretation, audio coverage, local-runtime assumption, and actual mobile clients where known.
- Identify the first Ready items and unresolved decisions with an owner. No invented delivery dates.
- Use the prototype plan's open-item register to record choices without treating provisional defaults as confirmed decisions. This task remains open until the actual team/decision work is performed.

### AV-002 — Foundation

- A fresh checkout on each developer's Windows setup installs the same locked dependencies and starts the skeleton using documented commands.
- Strict TypeScript, formatting/linting, and a build check work; ordinary automated checks need no provider keys.
- Git excludes credentials, personal app data, voice downloads, and generated audio/decks. Example configuration contains placeholders only.
- Remote CI/review rules are configured when hosting is available, or the missing enforcement is explicitly recorded. A local successful command is not evidence that remote CI exists.

### AV-003 — Shared contracts

- Define the minimum profile, vocabulary input, draft revision, approval command, speech request/artifact, destination, and delivery-receipt shapes.
- Fixtures demonstrate English Coach and a small alternate field layout without adding the future custom-profile editor.
- Dilan/Trunks can use the fixtures and typed commands without inventing incompatible fields. Validation errors and stale-revision errors have explicit contracts.
- Separate learning fields from corrections, hidden source identity, provider metadata, approval, and media state. Include immutable profile version and exact draft revision in relevant commands/receipts.

### AV-004 — Anki feasibility

- List actual decks in a disposable profile and verify an existing nested destination.
- Create an app-owned note with saved audio and verify playback. No direct collection-file writes.
- Repeat sending the same source identity without increasing the matching-note count.
- Simulate losing the local receipt after external creation; reconcile before retrying and retain one matching note.
- Update a studied note's content without deleting it, and compare scheduling before/after. Record supported Anki/add-on versions and collection-pairing limitations.

### AV-005 — Text-model feasibility

- Use P01–P05 and the additional learning cases in [AI_EVALUATION.md](AI_EVALUATION.md); preserve their IDs and input/context. Record expectation review separately from model execution.
- Check required fields and array counts automatically; review meaning, examples, translations, and pronunciation separately.
- Save the prompt/profile version, model, validation failures, correction notes, latency, and observed usage. Record quota behavior without enabling paid fallback.
- Decide whether the candidate is suitable, needs prompt changes, or should be replaced. Evidence of a valid JSON response alone is insufficient.
- Attach raw-versus-edited findings, unrun cases, and an actual candidate decision; run controlled response-error fixtures without consuming unnecessary hosted calls.

### AV-006/007 — Speech feasibility

- Each engine produces locally saved sentence audio that plays in Anki; hosted clips do not depend on temporary URLs.
- Identify the actual voice/model/format and listen for acceptable American English. Record Windows setup requirements and applicable notices.
- For hosted speech, demonstrate clear handling of authentication/quota/service errors. For Piper, demonstrate startup, model lookup, and actionable failure reporting on the tested environment.

### AV-008 — Packaging/export feasibility

- Build/run a minimal Windows package with the proposed SQLite native module and sql.js WASM asset.
- Import a sample package with media into a disposable Anki profile, repeat the import, then update a studied note and compare identity/scheduling.
- Record the exporter/runtime versions and limitations. A successful development build alone does not pass this experiment.

### AV-009 — Input preview

- Paste P01–P05 and correctly separate original text, selected target, and context; do not lose the original misspelling.
- Support UTF-8 text and CSV with target/optional context; show invalid rows and let the user correct/exclude them before submitting. Respect the 50-item first-release batch limit.
- Require a target for F01 sentence-only input and flag potential duplicates after correction, while retaining Q06/Q07 as distinct contextual notes.
- Display escaped text and preserve quotation marks/non-ASCII context. Parsing alone makes no provider, speech, or Anki write request.
- Demonstrate the input-preview outcome with fixtures and retain entered items after a failed submission.

### AV-010 — Persistence and revisions

- Save original inputs, immutable profile version/snapshot, draft fields, proposed corrections, and generation metadata, with stable source-note identity.
- Save revisions and approval as separate state; closing/reopening the app reconstructs the exact draft/approval state without regenerating content.
- Apply the initial migration on an empty workspace and verify reads/writes in the packaged runtime proven by AV-008.
- Persist per-item job/media/delivery references without storing provider key values in SQLite or holding write transactions across external requests.
- Use temporary test databases to verify revision and identity behavior; do not touch a learner's live workspace.

### AV-011 — Generation and validation

- Build requests from the archived teaching requirements via a separately versioned operational prompt and the selected profile's schema. Retain target/context and record model/profile/settings.
- Validate response types, required text, array bounds, and conditional sections before making a draft approvable; F04/F06 stay failed/incomplete.
- Store each successful draft independently. Authentication, quota, timeout, refusal, and response-validation failures produce actionable per-item states.
- Bound structural repair/retry and record attempts; never silently change to a paid model/provider or call a structurally valid card linguistically verified.
- Prove orchestration with fake providers and attach representative real-provider evidence from AV-005; no API keys are exposed to the renderer.

### AV-012 — Review and edit interface

- Render complete front/back cards, corrections, validation findings, and distinct draft/approval/audio statuses; preserve the selected profile's required heading order.
- Let the user edit, regenerate one item, reject, or approve selected revisions without acting on unselected drafts.
- Use typed worker commands for approval. Editing the sentence demonstrates AP-04; a stale revision receives a clear conflict rather than silently approving changed content.
- Keep malformed drafts blocked and show failed generation without discarding other cards. Provide keyboard-accessible controls and a readable narrow preview.
- Verify this interaction against fixtures, then integrated generated drafts. Review buttons alone do not establish worker enforcement.

### AV-013 — Approval and durable jobs

- Enforce exact revision/profile approval outside React; invalid, rejected, unapproved, or stale revisions cannot create speech/delivery work.
- Content edits clear approval; sentence changes invalidate relevant audio associations, while exact unchanged clips can be reused after reapproval.
- Separate approval from queued/running/complete/failed/paused job state; persist each state transition and recover interrupted work.
- Repeated commands do not enqueue duplicate jobs. Database transitions remain atomic; external operations use per-item receipts/reconciliation rather than a fictitious cross-system transaction.
- Cover AP-02/03/04/11 with controlled checks and integrate those checks into the five-word workflow.

### AV-014 — Hosted audio and cache

- From an approved English Coach revision, extract only the configured front/additional sentence texts; omit headings, IPA, Spanish guidance, and display markup.
- Save supported local audio files and reference them beside the correct sentences. Front audio is not inadvertently repeated on the back through the template.
- Cache exact text/provider/model/voice/settings/format matches; identical requests reuse clips. Changed text or settings require the appropriate new clip.
- Keep partial successes on failure, classify quota/auth/network errors, and resume only unfinished work. Voice playback/quality is reviewed using the selected real voice.
- Link fake-provider cache/error evidence with real hosted files from AV-006; never assume a timeout consumed no allowance.

### AV-015 — Deck selection and direct send

- Refresh actual decks and show connection status, full selected destination, approved note count, and omissions before sending.
- Revalidate the destination and current paired collection/profile before writing; AP-09 does not insert into a silent default deck.
- Upload required local media, use the app-owned profile note type, and create/update only the exact approved complete revisions.
- Persist source identity, external IDs, and per-item receipts. Prove AP-05/06/07/08: intended counts, repeat-send deduplication, ambiguous completion recovery, and studied-note scheduling preservation.
- Block unsupported profile/mode identity reuse under AP-13. Keep connection keys protected and offer actionable per-item failures rather than blanket success after a partial send.
- Provide real Anki evidence, including installed versions, and distinguish that evidence from simulated connection fixtures.

### AV-016 — Five-word workflow

- Enter five targets/context items and produce reviewable drafts; invalid drafts remain blocked.
- Approve selected revisions, generate their sentence audio, choose an actual existing deck, and send only those selected cards.
- Demonstrate that editing an approved sentence clears approval and blocks further delivery until reapproved.
- Verify the intended note count, final deck placement, audio, and same-mode repeat-send behavior in the test profile.
- Product owner reviews card usefulness and usability; attach evidence and resulting adjustments. Document prototype shortcuts and schedule their production replacements.
- Use the fixed P01–P05 inputs and the [prototype acceptance checklist](PROTOTYPE_PLAN.md#prototype-acceptance-scenarios). Report all AP-01–AP-13 results, distinguishing real integrations from controlled fault tests; unresolved blockers keep the gate open.
- This first integrated hosted/direct path does not close the remaining Piper/export/packaging/reliability release work.

### Historical release criteria and issue format

AV-017 through AV-025 are required before desktop release; refine their criteria using the [project test scenarios](PROJECT.md#required-test-scenarios) and [release checklist](DELIVERY_PLAYBOOK.md#9-quality-and-release-responsibility). A passing five-word prototype does not complete the release milestone.

Use the [contribution issue format](../CONTRIBUTING.md#work-item-format) when transferring these rows into the live board. Include the human owner and reviewer, readiness, acceptance evidence, and links to dependencies. Do not mark any ticket complete merely because a document lists it.
