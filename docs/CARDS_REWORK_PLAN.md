# Plan: one Cards page for every note type (AV-062, AV-065)

**Status:** Approved by the owner on December 5, 2026. Each task still starts only with the owner's approval.

## Already decided

- The app never creates note types, decks, or anything else in Anki ([DEC-032](DECISIONS.md#dec-032--the-app-never-creates-note-types-or-decks-in-anki)).
- **English Coach is deleted from the app completely** (owner, December 5, 2026). The app offers no English Coach note type, profile, card format, or cards. Nothing replaces it, and nothing is deleted in Anki.
- **The app shows only the note types that are in Anki.** You can use a note type once its structure is saved in **Note types**.
- There is one **Cards** page for every note type. It is today's **Cards** page, showing each card's fields from its note type's structure and keeping its whole workflow. The **English Coach cards** / **Mapped note type cards** switch and the mapped page go away.
- Every import format uses the note type's field names (AV-061).
- Approval stays required before audio or sending. Clips stay optional.

## 1. What AV-065 removes from the app

- The English Coach profile: its fixed fields, labels, and checks.
- The English Coach card text reader: the layout with the word, the quoted example, `What does this expression mean?`, and headings like `Native English:`.
- The Anki template code, including the code that would create `AV_EnglishCoach_v2_<workspace>` in Anki. That note type isn't in your Anki, so there is nothing to do there.
- **English Coach (built in)** in **+ Import cards › Note type**.
- Your English Coach cards in the app, for example `streamline` and `drop`, with their approvals, clips, and send history. Anything already sent stays in Anki as it is. Audio files no other card uses are deleted from the app's database.
- The documents about English Coach ([CARD_SPEC.md](CARD_SPEC.md), [ANKI_NOTE_STRUCTURE.md](ANKI_NOTE_STRUCTURE.md), [AI_GENERATION.md](AI_GENERATION.md), and the prompts in [prompts/](prompts/)) are marked as history. The English Coach rules in [AGENTS.md](../AGENTS.md) are removed.

## 2. The one Cards page (AV-062)

**Proposal:** today's **Cards** page becomes the only one, and the mapped page is removed.

| Part of the page | After the change |
|---|---|
| Card list | Every card, each with its note type's name under it. The filters (**To review**, **Audio**, **Ready**, **Sent**, **Changed after sending**) and the clip progress stay. **Search cards** matches a card's field text and its note type's name. |
| Card editing | One box per field of the card's structure, marked **Required** where needed. |
| **Card preview** | The Front and Back as Anki shows them, from the note type's own card templates in the existing safe preview. **Copy card text** copies the card as field-name card text. |
| **Audio** panel | **Generate all missing**, **Include all clips**, **Clear**, and **Generate replacement** with the previous clip to compare, for every field marked **Needs audio**. |
| Send bar | **Send ready cards** sends every ready card to its own note type and the deck chosen in the header. |
| **Delete card** (new) | An open card gets a **Delete card** button. It asks you to confirm, then removes the card from the app only: its text, approval, and clips that no other card uses. Nothing changes in Anki, and a card already sent stays there. This is how unwanted or duplicate cards, sent or not, leave the list (owner, December 5, 2026). |
| **+ Import cards** | **Note type** lists only the note types in Anki. **Official card text** becomes **Card text (separate cards with ---)**. |

**Decided (owner, December 5, 2026):** no **Note type** filter (a menu that shows only one note type's cards) for now. Each card already shows its note type, and typing a note type's name in **Search cards** narrows the list to its cards. The filter can be added later if the list gets long.

## 3. The In Anki page

**Today:** **In Anki** has two parts:
- **Update existing Anki notes**, for English Coach, with steps 1–4: load, prepare audio, compare your changes, update in Anki.
- **Mapped note types**, with **Load mapped notes**.

**Proposal:** the same approach as **Cards**. The update steps 1–4 become the only part and work for every note type with a saved structure. **Mapped note types** goes away. To keep tasks small, this would be a new task, AV-066.

## 4. Order and tasks

~~All of the work below goes on one branch from `main`, merged only when everything is done.~~ Changed by the owner on December 6, 2026: AV-062 was merged to `main` on its own, and each later task gets its own branch from `main`.

1. **AV-062:** the **Cards** page works for any note type structure and replaces the mapped page.
2. ~~**AV-066 (new):** the **In Anki** page works for any note type structure and replaces **Mapped note types**.~~ Deferred by the owner on December 6, 2026: notes already sent to Anki aren't updated for now, and **In Anki** stays as it is. The next tasks were AV-065, then AV-063 (since deferred) and AV-064, each started on the owner's approval.
3. **AV-065:** delete English Coach from the app (section 1). Built and merged to `main` on December 6, 2026 (`c1711f3`); awaits owner acceptance. **Clear sent cards** stays, now for note-type cards (owner, December 6).
4. After that: ~~**AV-063** (a duplicate first field updates the existing note in place)~~ deferred by the owner on December 6, 2026, then **AV-064** (real-Anki check of the whole flow), started December 6, 2026.

## Owner decisions (December 5, 2026)

1. ~~Removing your English Coach cards at the end of the branch~~ **Decided:** delete them, without building anything around them. You can clear them now with **Settings › Data & storage › Clear sent cards**. Any that the app can't find in Anki, and so can't clear, are deleted by AV-065 (section 1).
2. ~~A **Note type** filter on **Cards**~~ **Decided:** use **Search cards** for now (section 2).
3. **Approved:** **In Anki** works the same way for every note type, as new task AV-066 (section 3). **Deferred** on December 6, 2026 (see section 4).
4. **Approved:** the order in section 4. ~~Everything on one branch merged at the end~~: changed on December 6, 2026 to one branch per task, each merged to `main` when done.
