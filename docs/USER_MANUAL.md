# Anki Vocabulary Studio — User manual

**Manual version:** 1.8

**Date:** December 5, 2026

**Application version:** `0.1.0-dev.0` (local web app)

This manual explains how to use the local web app to prepare cards for the note types in your Anki collection, add audio, send them to Anki, and update notes you have already sent. Every feature section lists what you need **before you start**, the **steps**, and the **result** you can expect afterwards.

## Contents

- [Part 1 — Getting started](#part-1--getting-started)
  - [1. About this manual](#1-about-this-manual)
  - [2. What the app does](#2-what-the-app-does)
  - [3. Before you start](#3-before-you-start)
  - [4. Start and stop the app](#4-start-and-stop-the-app)
  - [5. A tour of the screen](#5-a-tour-of-the-screen)
- [Part 2 — Your first five cards](#part-2--your-first-five-cards)
- [Part 3 — Working with cards](#part-3--working-with-cards)
  - [6. Import cards](#6-import-cards)
  - [7. Review and edit a card](#7-review-and-edit-a-card)
  - [7a. Delete a card](#7a-delete-a-card)
  - [8. Approve a card](#8-approve-a-card)
  - [9. Focus review](#9-focus-review)
  - [10. Prepare and review audio for one card](#10-prepare-and-review-audio-for-one-card)
  - [11. Generate audio for many cards](#11-generate-audio-for-many-cards)
  - [12. Send cards to Anki](#12-send-cards-to-anki)
- [Part 4 — Notes already in Anki](#part-4--notes-already-in-anki)
  - [13. Find delivered notes](#13-find-delivered-notes)
  - [14. Update a note in Anki](#14-update-a-note-in-anki)
  - [15. When a note was changed in Anki](#15-when-a-note-was-changed-in-anki)
- [Part 5 — Settings](#part-5--settings)
  - [16. Anki connection](#16-anki-connection)
  - [17. Speech key](#17-speech-key)
  - [18. Cards and review, data, shortcuts, and About](#18-cards-and-review-data-shortcuts-and-about)
- [Part 6 — Reference](#part-6--reference)
  - [19. How your notes look in Anki](#19-how-your-notes-look-in-anki)
  - [20. Troubleshooting](#20-troubleshooting)
  - [21. Privacy and your data](#21-privacy-and-your-data)
  - [22. Current limits](#22-current-limits)
  - [23. Glossary](#23-glossary)
- [Part 7 — Your own note types](#part-7--your-own-note-types)
  - [24. Browse and preview note types](#24-browse-and-preview-note-types)
  - [25. Set a note type's structure](#25-set-a-note-types-structure)
  - [26. Cards for your note types](#26-cards-for-your-note-types)
  - [29. Update mapped notes in Anki](#29-update-mapped-notes-in-anki)

---

## Part 1 — Getting started

### 1. About this manual

This manual is for the learner who uses the app. Developer setup and project rules are in [README.md](../README.md) and [DEVELOPMENT.md](DEVELOPMENT.md).

Conventions:

- **Bold text** is a label you see on screen, such as a button, heading, or status.
- **Before you start** lists the conditions that must be true. If one is missing, the related button is disabled and the app shows the reason underneath it.
- **Result** describes what has changed afterwards: in the app, on your computer, and in Anki. It also says what has _not_ changed.

### 2. What the app does

The app is a workspace on your own computer for cards of the note types in your Anki collection:

1. You **import** card text that you prepared, for a note type whose structure you saved in **Note types** ([Part 7](#part-7--your-own-note-types)).
2. You **review**, edit, and **approve** each card.
3. You **generate audio** for the sentences you choose, using your ElevenLabs free allowance.
4. You **send** approved cards with their audio to an Anki deck you choose.
5. Later, you can **update** a note you already sent, without losing its study history.

Three rules hold everywhere in the app:

- **It runs locally.** The app is served only on your computer (`127.0.0.1`), and your cards are saved in a local folder.
- **Nothing reaches Anki without your confirmation.** Every send and every update has its own preview and a confirmation checkbox. No keyboard shortcut sends anything.
- **Approval belongs to one exact version of a card.** Any change to the content removes approval, so what reaches Anki is always what you approved.

### 3. Before you start

| You need                                                                | Needed for                                  |
| ----------------------------------------------------------------------- | ------------------------------------------- |
| Windows with Node.js 26.13.x and npm 11.20.0, and `npm install` run once | Running the app                             |
| Anki Desktop with the AnkiConnect add-on, running                       | Importing and approving cards, the card template preview, choosing a deck, sending, updating notes |
| An ElevenLabs API key with free allowance left                          | Generating new audio (saved audio plays without it) |
| Card text in a supported format                                         | Importing cards                             |

Importing and approving check the note type in Anki, so Anki must be running for them. Saved cards can be read, edited, and voiced while Anki is closed.

### 4. Start and stop the app

**Before you start:** Node.js and npm are installed, and you ran `npm install` in the project folder.

**Steps:**

1. Open PowerShell in the project folder and run:

   ```powershell
   npm run dev:web
   ```

2. Open `http://127.0.0.1:43110` in your browser.
3. To stop the app, press `Ctrl+C` in PowerShell.

**Result:** The app opens your workspace from `%LOCALAPPDATA%\AnkiVocabularyStudio`. The header shows whether Anki is connected. Starting the app writes nothing to Anki.

**Practice safely.** To try things out without touching your real cards, run the sandbox instead. It uses disposable data in `.tools/web-sandbox`, no speech key, and the address `http://127.0.0.1:43120`:

```powershell
npm run dev:web:sandbox
```

To practise sending without touching your real Anki collection, close Anki and run `npm run anki:test`. It opens Anki with the disposable test profile **User 1**. See [README.md](../README.md#run-the-local-web-foundation) for details.

### 5. A tour of the screen

- **Navigation rail** (left): **Cards**, **Note types**, **In Anki**, and **Settings**.
- **Header** (top): the current view's title; the **Anki status** chip (click it to open the Anki connection settings); the **Destination deck** picker; and **+ Import cards**.
- **Cards view**: the **Card list** with search and filters on one side, the card detail on the other, and the **batch bar** at the bottom. Cards of every note type are in this one list; each row shows its note type's name.
- **Note types view**: your Anki note types, their preview, and their structure: which fields are required and which need audio ([section 24](#24-browse-and-preview-note-types)).
- **Status messages** use colours for information, success, warning, and error.
- **Disabled buttons explain themselves.** A short reason appears under a blocked button, for example _Choose a destination deck in the header._

**Unsaved edits lock navigation.** While a card has unsaved edits, you can't switch cards, views, or open import. The app says _Save or discard your edits before switching views._ Save or discard first.

---

## Part 2 — Your first five cards

This is the whole workflow in short. Each step links to its full section.

1. Start the app and Anki ([section 4](#4-start-and-stop-the-app)), then choose a deck in the header ([section 16](#16-anki-connection)).
2. Save your speech key once in **Settings › Speech** ([section 17](#17-speech-key)).
3. Once per note type: in **Note types**, save its structure ([section 25](#25-set-a-note-types-structure)).
4. Choose **+ Import cards**, choose the note type, paste five cards, choose **Preview import**, then **Save selected cards** ([section 6](#6-import-cards)).
5. Open each card, check it, and choose **Approve this revision** ([sections 7](#7-review-and-edit-a-card) and [8](#8-approve-a-card)).
6. In the batch bar, choose **Generate missing and retry failed**, check the totals, and choose **Confirm batch generation** ([section 11](#11-generate-audio-for-many-cards)).
7. Listen to the clips in each card's **Audio** section ([section 10](#10-prepare-and-review-audio-for-one-card)).
8. Choose **Send ready cards**, review the preview, tick the confirmation, and choose **Confirm send to Anki** ([section 12](#12-send-cards-to-anki)).
9. Study the new cards in Anki.

---

## Part 3 — Working with cards

### 6. Import cards

Use this to add new cards to your workspace.

**Before you start:**

- No card has unsaved edits.
- Anki is running: the panel lists the note types in Anki, and cards are checked against the note type's saved structure.
- The note type shows **Structure saved** in **Note types** ([section 25](#25-set-a-note-types-structure)).
- A file must be UTF-8 and no larger than 2 MB.

**Steps:**

1. Choose **+ Import cards** in the header.
2. In **Note type**, choose the note type of your cards. The list shows every note type in Anki, read again each time the panel opens. Only note types with **Structure saved** can be chosen; the others are greyed out with their status: _No structure yet_ or _Changed in Anki – review_ (set up or review the structure, [section 25](#25-set-a-note-types-structure)), or _Not supported_ (cloze).
3. Choose the **Input format**: **Official card text (separate cards with ---)**, **JSON array**, **CSV**, or **TSV**. It starts with your default from Settings, and choosing a file sets it from the file name. Every format uses the note type's field names, and every value is text: in **Official card text**, each field starts with its name and a colon (like `Word:`) and cards are separated by `---`; a **JSON array** has one object per card keyed by field names; **CSV** and **TSV** name the columns with field names in the first row. Leave out fields that hold another field's sound. The panel lists the required fields, and the placeholder shows each format with your field names. Details: [IMPORT_FORMATS.md](IMPORT_FORMATS.md#your-own-note-types).
4. Paste the text into **Card text or file contents**, or use **Or choose a UTF-8 file**.
5. Choose **Preview import**. Each card is checked against the saved structure: a key that isn't a field, a field that holds sound, a value that isn't text, or an empty required field marks it **Needs attention**.
6. Tick the cards you want and choose **Save selected cards**.

**Result:**

- The selected cards are saved in your local workspace and appear in the card list as **To review**, with their note type's name.
- Invalid cards are not saved.
- Each card keeps its **Original imported source**, so you can always see what you pasted.
- Anki is unchanged.

### 7. Review and edit a card

Use this to check a card's content, correct it, or exclude it.

**Before you start:**

- The card is saved in your workspace.
- No other card has unsaved edits.

**Steps:**

1. In the **Card list**, find the card. **Search cards** matches the text of every field and the note type's name. The filters **All**, **To review**, **Audio**, **Ready**, **Sent**, and **Changed after sending** each show their count.
2. Select the card. Its header shows _Card N of M_, the note type, and the revision. Under **Card preview**, **Fields** lists each field and its text.
3. To see the card as Anki shows it, choose a **Card template** under **Template preview** and choose **Preview saved card**. Anki must be running; without it, use the **Fields** list.
4. Choose **Edit fields** (or press `E`). There is a box for every field except those that hold another field's sound, each marked _required_ or _optional_ and _needs audio_. While you type, the preview is titled **Live preview** and **Fields** follows your edits.
5. Untick **Include this card** if you do not want to send it. Excluded cards show **Excluded**.
6. Choose **Save changes** (`Ctrl+S`), or **Discard edits** to throw your changes away. **Close editor** leaves edit mode.
7. Optional: **Copy card text** copies the card as card text, one `Field: text` line per field, the same format **+ Import cards** reads.

**Result:**

- Saving creates a new revision of the card.
- If the content changed, **approval is removed** and audio made for the old text no longer counts. The card shows **Edited** or **Needs approval**, and changed text needs new matching audio.
- Anki is unchanged.

**Good to know:** If the same card changed in another browser tab, the app keeps your unsaved draft and offers **Refresh saved card and discard draft**; copy your draft first if you need it.

**Older structures:** after you save a new structure version for a note type ([section 25](#25-set-a-note-types-structure)), a card on the old one shows _This card uses an older structure of …_ and **Move cards to the newest structure**. Values carry over by field name and each card needs approval again.

### 7a. Delete a card

Use this to remove a card you don't want from the app.

**Before you start:**

- The card has no unsaved edits.
- The card isn't being sent or updated in Anki at that moment.

**Steps:**

1. Open the card and choose **Delete card**.
2. Read the confirmation: _Delete "…" from the app? Its text, approval, and clips are removed. Nothing changes in Anki; a note already sent stays there._
3. Choose **Confirm delete**, or **Cancel**.

**Result:**

- The card, its revisions, approval, and clips are removed from the app. Audio files no other card uses are deleted.
- Anki is unchanged. If the card was sent, its note stays in Anki, and the app keeps its delivery receipt, so the same card is never sent twice.
- In **In Anki**, a sent note whose card you deleted stays listed with _Deleted from the app; the note in Anki is unchanged._ It can't be updated from the app.

### 8. Approve a card

Approval says "this exact text is ready for audio and Anki".

**Before you start:**

- Anki is running: approval checks that the note type hasn't changed since its structure was saved.
- The card is saved, with no unsaved edits.
- Every required field has text, and at least one card template front would show something.
- **Include this card** is ticked.

**Steps:**

1. Open the card.
2. Choose **Approve this revision** (`Ctrl+Enter`).

**Result:**

- The card shows **Approved**, with the message _Approved for this exact revision._
- Audio generation for this card is now unlocked.
- Any later content edit removes approval again, and you'll need to re-approve.
- Anki is unchanged.

### 9. Focus review

Use focus review to go through cards one at a time, shown full screen as they look in Anki.

**Before you start:**

- At least one card is saved.
- No card has unsaved edits.
- Anki is running, to show the card template. Without it, focus review lists the fields and their text.

**Steps:**

1. Open a card and choose **Focus review**. The card shows its **Front** and **Back**, made with the note type's first card template.
2. Use **Previous** and **Next** (`←` / `→`) to move between cards in the current filter.
3. Choose **Approve this revision** (`Ctrl+Enter`) to approve, or **Edit** to correct the card.
4. Choose **Close** (or press `Esc`) to leave.

**Result:** Cards are approved or edited exactly as in sections [7](#7-review-and-edit-a-card) and [8](#8-approve-a-card). Nothing is sent to Anki.

### 10. Prepare and review audio for one card

Use this to choose which clips go to Anki and to generate them.

**Before you start:**

- The card is **approved** for its current revision.
- A speech key is saved in Settings ([section 17](#17-speech-key)), and your ElevenLabs free allowance covers the request.
- To only listen to existing clips, you don't need a key.

**Steps:**

1. Open the card and go to its **Audio** section. Each field that needs audio and has text gets one clip. It shows the field and where the sound goes, for example _Word → Word audio_, or _Sentence (sound in this field)_.
2. Ticked clips go to Anki; all are ticked at first. Untick the ones you don't want. **Include all clips** ticks all of them, and **Clear** unticks them all.
3. Choose **Generate all missing**, or **Generate this item** for a single clip.
4. Check the **Audio batch preview**: number of clips, voice, new characters, and your reported free allowance.
5. Choose **Confirm generation**, or **Cancel**.
6. Listen to each clip. If one failed, choose **Retry this item**. To replace a clip you don't like, choose **Generate replacement**; the previous clip stays below it to compare. If the replacement fails, the current clip is kept.

**Result:**

- Clips are saved locally and linked to this exact card revision.
- Clips with exactly the same text and voice are reused from the cache instead of being generated again.
- If generation stops partway, finished clips are kept, and the rest need an explicit retry.
- The app never switches to a paid service. If the free allowance can't cover the request, nothing is generated.
- After an edit and re-approval, or a replacement, the previous clip appears for comparison.
- A card with no ticked clips is ready to send without audio.
- Anki is unchanged.

The voice is Sarah (`eleven_multilingual_v2`, MP3). How the key is stored is described in [SPEECH_SETTINGS.md](SPEECH_SETTINGS.md).

### 11. Generate audio for many cards

The batch bar at the bottom of **Cards** generates audio for all your approved cards at once.

**Before you start:**

- At least one saved card is approved.
- A speech key is saved, and the free allowance covers the whole batch.

**Steps:**

1. In the batch bar, choose **Generate missing and retry failed**.
2. Review the combined totals. Clips with identical speech are counted once.
3. Choose **Confirm batch generation**, or **Cancel**.
4. While it runs, you can choose **Stop after this card**.
5. Listen to the results in each card's **Audio** section.

**Result:**

- Missing and failed clips are generated for the approved cards.
- New clips are ticked to go to Anki unless you unticked them. You can untick them in the card detail.
- If the batch exceeds your free allowance, it is refused. Generate audio for fewer cards from their detail instead.
- If a quota or configuration error pauses the batch, completed clips are saved and nothing is sent to a paid service.
- If you close the browser, the current request may still finish. Run the batch again to pick up the remaining clips.
- Anki is unchanged.

### 12. Send cards to Anki

Use this to create new Anki notes from your ready cards.

**Before you start:**

- Anki is running and connected ([section 16](#16-anki-connection)).
- A destination deck is chosen in the header. Filtered decks can't receive new notes.
- At least one card is **Ready**: approved, included, and all its selected audio generated for the current revision.
- No card has unsaved edits.

**Steps:**

1. In the batch bar, choose **Send ready cards**. (From a card's detail, **Go to sending** takes you there.)
2. Under **Confirm destination and cards**, check the Anki profile and deck, each note type and its card templates, the tags the app adds, and the list of cards.
3. Tick **I reviewed these cards and listened to their selected audio.**
4. Choose **Confirm send to Anki**, or **Cancel**.
5. Wait for **Last delivery result**. Don't resend while the app says _Working on delivery…_

**Result:**

- Each card becomes one note of its note type, with its audio, in the chosen deck, tagged `anki-vocabulary` and `av-source::` followed by the card's ID. Your note types are not changed.
- The app saves a **delivery receipt** for each card, and the card shows **Sent**.
- Sending the same card again is safe. If nothing changed, the result is "unchanged" and Anki is not written to.
- If a send is interrupted (for example, Anki doesn't answer), choose **Send ready cards** again. The app first looks for the card's tag in Anki, so no duplicate notes are created.
- Like Anki itself, the app cannot add a second note of the same note type with the same first field: the result lists it as **Not sent** with _Anki refused this note. Another note of this type may already have the same first field._ Change the card, approve it again, and send.
- One send covers up to 50 ready cards; send again for the rest.
- If you edit a card after sending it, it shows **Changed after sending**. To change the note in Anki, use [section 29](#29-update-mapped-notes-in-anki).

---

## Part 4 — Notes already in Anki

### 13. Find delivered notes

Use the **In Anki** view to see notes the app has sent.

**Before you start:**

- Anki is running and connected.
- The deck that holds the notes is chosen in the header.

**Steps:**

1. Choose **In Anki** in the navigation rail.
2. Choose **Load supported notes from deck**.
3. Use **Search notes** to filter the list. Each row shows the target word and its Anki note number.
4. Under **Delivery receipts**, see what was sent and when.

**Result:** You see the supported English Coach notes in that deck. This is read-only; Anki is unchanged. Notes of your own mapped note types are listed separately under **Mapped note types** ([section 29](#29-update-mapped-notes-in-anki)).

### 14. Update a note in Anki

Use this to correct a note's text or replace an audio clip, while keeping the same Anki note and its study history.

**Before you start:**

- The note was sent by this app (old or new layout) and appears in the list from [section 13](#13-find-delivered-notes). If you cleared the card ([section 18](#18-cards-and-review-data-shortcuts-and-about)), loading the note brings it back as a draft with the values from Anki, and its current audio plays from Anki.
- Any Anki editor window for this note is saved and closed.
- If the note was edited directly in Anki, resolve that first ([section 15](#15-when-a-note-was-changed-in-anki)).
- A speech key is needed only if you generate new audio.

**Steps:** the note detail shows the four steps **Edit card**, **Prepare audio**, **Review changes**, and **Update in Anki**.

1. **Edit card.** Select the note in the list. Change the fields and choose **Save and continue**.
2. **Prepare audio.** For each clip, the app says whether it needs new audio (_Text changed — generate matching audio._) or can stay (_Keep existing audio — spoken text is unchanged._). Choose **Generate updated audio** or **Replace audio**, then **Confirm audio generation**. Compare the **Current clip** with the **Proposed clip** before replacing.
3. **Review changes.** Choose **Review changes**. Under **Compare your changes**, check each field's **Current Anki value** against **Your saved value**, and listen to the changed audio.
4. **Update in Anki.** Tick **I reviewed the changes and listened to the changed audio.**, then choose **Update in Anki**, or **Cancel update**.

**Back to pending cards** returns to the list. **Reload note from Anki** refreshes the note, and **Reload Anki snapshot** refreshes Anki details and playback links.

**Result:**

- The same Anki note is updated in place. Its cards, scheduling, and review history are kept, and the note keeps its layout.
- Unchanged clips are kept automatically, and only the clips you replaced change.
- The app saves an update receipt, shown under **Saved update results**.
- If nothing differs, the app says _Everything already matches Anki. No update is needed._
- If Anki didn't answer during the update, choose **Reconcile update**. The app checks the note and finishes safely without applying the change twice.

More detail: [UPDATE_CARD_GUIDE.md](UPDATE_CARD_GUIDE.md).

### 15. When a note was changed in Anki

If you edited a note directly in Anki, the app notices that the note no longer matches what it sent.

**Before you start:** the note is open in the **In Anki** view, and the app reports that it was edited outside the app.

**Steps:**

1. Open **Use the Anki text instead of my saved draft**.
2. Choose **Use Anki text**. This replaces your locally saved draft with the text currently in Anki.
3. Review it, then choose **Save and continue** in step 1 and continue with [section 14](#14-update-a-note-in-anki).

**Result:** Your draft now matches Anki, and you can update the note again. Until you resolve it, sending or updating that note stays blocked, so a change made in Anki is never silently overwritten.

---

## Part 5 — Settings

### 16. Anki connection

**Before you start:** Anki Desktop is running with the AnkiConnect add-on.

**Steps:**

1. Open **Settings › Anki connection**, or click the Anki status chip in the header.
2. Check the **AnkiConnect address**.
3. Choose **Reconnect** if you started Anki after the app.
4. Choose a deck in the header's **Select a deck** picker.

**Result:** The header shows Anki as connected, the decks are listed, and sending and **In Anki** become available. Reconnecting and choosing a deck don't change Anki. There is no default deck: choose it each time. The picker may suggest the deck you used last.

### 17. Speech key

**Before you start:**

- You have an ElevenLabs API key.
- Windows encryption is available. If not, the app says keys can't be saved on this device.

**Steps:**

1. Open **Settings › Speech**.
2. Paste the key and choose **Validate and save key**.
3. Choose **Check connection and allowance** at any time to see the account status and free allowance.
4. To change the key, paste a new one in the replacement field and validate it again. To remove it, choose **Remove key**.

**Result:**

- The key is checked with ElevenLabs, stored with Windows encryption outside your card workspace, and used straight away. It is reused after restarts, with no server restart needed.
- If validation fails, no key is saved and your previous key is kept.
- **Remove key** removes it from the running app. Existing clips are kept and still play.

### 18. Cards and review, data, shortcuts, and About

**Before you start:** nothing.

**Settings sections:**

- **Cards & review:** set the **Default import format**. Each import starts with it, and you can still change it there. This section also shows the **Note type**: _Chosen at each import from the note types in Anki whose structure you saved in Note types_.
- **Data & storage:** your **Workspace folder** and the numbers of **Saved cards**, **Approved cards**, and **Cards in Anki**. Everything is saved in one database file, `app.db`, in that folder. The speech key is never shown. This section also has **Clear sent cards** (below).
- **Keyboard shortcuts:**

  | Keys         | Action                                   |
  | ------------ | ---------------------------------------- |
  | `←` / `→`    | Previous or next card                    |
  | `E`          | Edit the open card                       |
  | `Ctrl+S`     | Save card changes                        |
  | `Ctrl+Enter` | Approve the open card                    |
  | `Esc`        | Leave a field, or close the import panel |

  Single-key shortcuts don't fire while you're typing in a field. No shortcut sends anything to Anki.

- **About:** the app version.

**Result:** The default import format is saved in this browser only. Nothing is sent to Anki.

---

## Part 6 — Reference

**Clear sent cards** (in **Data & storage**):

Once cards are in Anki, the app no longer needs its own copy of their text and audio. Clearing deletes that copy; the notes in Anki keep everything.

1. Check **Sent cards ready to clear**. A card counts only when it is in Anki exactly as it is in the app, with no update in progress, so unsent edits are never lost.
2. Choose **Clear sent cards**, read the confirmation, and choose **Confirm clear**, or **Cancel**.

**Result:** _Cleared N sent card(s). Their notes and audio in Anki are unchanged._ The cleared cards leave the **Cards** list. They still appear in **In Anki**, and the app still knows which note each one is, so it never sends them twice. To change a cleared card, load its note in **In Anki** ([section 14](#14-update-a-note-in-anki)): the app reads the note back from Anki as a new draft. The button is disabled with _No sent cards to clear._ when there is nothing to clear.

### 19. How your notes look in Anki

- A new note is a note of the card's own note type: each field gets the card's text, and each clip goes in the field its structure names. The app adds the tags `anki-vocabulary` and `av-source::` followed by the card's ID, and changes nothing else in your note type.
- English Coach notes sent by earlier versions use the app's English Coach note type (layout version 1 or 2). They can still be found and updated in place in **In Anki** ([Part 4](#part-4--notes-already-in-anki)) until a later version.

Details: [ANKI_NOTE_STRUCTURE.md](ANKI_NOTE_STRUCTURE.md).

### 20. Troubleshooting

| What you see                                                                   | Why                                                          | What to do                                                                                                                 |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| _Anki is not running. Start Anki, then refresh it in Settings._                | Anki is closed, or AnkiConnect is missing or unreachable     | Start Anki, check the address in **Settings › Anki connection**, and choose **Reconnect**                                  |
| _Choose a destination deck in the header._                                     | No deck chosen                                               | Pick a deck in the header                                                                                                  |
| _No cards are ready to send._                                                  | Cards aren't approved, or selected audio is missing or stale | Approve the cards and generate their selected audio                                                                        |
| _Open Speech settings and validate/save your ElevenLabs key._                  | No usable speech key                                         | Follow [section 17](#17-speech-key)                                                                                        |
| _Available free allowance could not cover this request. No paid fallback was used._ | Not enough free allowance                                    | Generate fewer clips, or wait for the allowance to renew                                                                   |
| _ElevenLabs rate-limited the account check._                                   | Too many requests in a short time                            | Wait, then check again                                                                                                     |
| _Audio preview expired. Prepare this batch again._                             | The preview is out of date                                   | Start the batch again                                                                                                      |
| _Delivery was interrupted. Send ready cards again to reconcile before retrying._ | Anki didn't answer during a send                             | Choose **Send ready cards** again; no duplicates are created                                                               |
| _This card changed in another tab._                                            | The same card was saved somewhere else                       | Copy your draft if you need it, then choose **Refresh saved card**                                                         |
| The note was edited outside the app                                            | The note was changed directly in Anki                        | Follow [section 15](#15-when-a-note-was-changed-in-anki)                                                                   |
| _Save or discard your edits before switching views._                           | Unsaved edits                                                | Save or discard them                                                                                                       |
| _File is larger than 2 MB._                                                    | The import file is too large                                 | Split the file                                                                                                             |
| The **Template preview** or focus review shows no card | Anki is closed | Start Anki; the **Fields** list shows the card's text meanwhile |
| A note type is greyed out in **Note type** when importing                      | It has no structure yet, changed in Anki since its structure was saved, or is a cloze note type | In **Note types**, set up or review its structure ([section 25](#25-set-a-note-types-structure)); cloze note types are not supported |
| _The saved key could not be unlocked._                                         | The encrypted key can't be read on this account or device    | Replace or remove the key                                                                                                  |

### 21. Privacy and your data

- The app is available only on your own computer (`127.0.0.1`).
- Cards, revisions, clips, receipts, and preferences are saved in one database file, `app.db`, in your workspace folder (**Settings › Data & storage**). Earlier versions kept them in separate files; on first start the app moves them into `app.db` and keeps each old file, renamed with `.imported` at the end, as a backup.
- For sent cards, the app records fingerprints (hashes) of what it wrote to Anki, never a copy of the text. After **Clear sent cards**, it keeps only each sent card's first field, its Anki note ID, and those fingerprints, not the text or audio.
- The speech key is stored with Windows encryption in `%LOCALAPPDATA%\AnkiVocabularyStudioCredentials`, separately from the workspace. It is never shown or written to cards. Leave that folder out when you back up your workspace.
- Only two outside services are contacted: Anki on your computer (through AnkiConnect), and ElevenLabs when you confirm audio generation or an account check.

### 22. Current limits

- **Clear sent cards** clears English Coach cards only. Cards for your own note types are kept in full until a later version.
- Cards are made for note types whose structure you saved ([Part 7](#part-7--your-own-note-types)). Cloze note types are not supported. Each field that needs audio gets one clip for its whole text, and the template preview cannot show scripts, media, hints, or type-in answers.
- Importing, approving, and the template preview need Anki running.
- English Coach cards made by earlier versions are no longer shown in **Cards**; Part 4 still updates English Coach notes already in Anki until a later version.
- Notes sent with the older layout are not converted to the new layout, and no conversion is planned. They keep working: you can still load and update them in the In Anki view.
- There is one speech provider (ElevenLabs) and one voice (Sarah).
- The app doesn't generate card text; you import cards you prepared.

### 23. Glossary

| Term             | Meaning                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------- |
| Card             | One vocabulary item in your workspace, before or after sending                                |
| Note             | The Anki record created from a card; Anki makes the study cards from it                       |
| Revision         | A saved version of a card. Each content change makes a new revision                           |
| Approval         | Your confirmation that one exact revision is ready. Edits remove it                           |
| Clip             | One audio file for one sentence or word                                                       |
| Allowance        | The free amount of speech your ElevenLabs account can generate                                |
| Delivery receipt | The app's record of what it sent to Anki for a card                                           |
| Reconcile        | Checking Anki after an interrupted send or update, so work is finished without duplicates     |
| Layout           | The set and order of fields in the app's Anki note type (version 1 or version 2)               |
| Sandbox          | A practice copy of the app with disposable data (`npm run dev:web:sandbox`)                   |
| Structure | Which fields of your own note type are required and which need audio, and where each sound goes; saved in the app, not in Anki |
| Fingerprint | A summary of a note type's fields and templates; when it changes, the structure needs a review |

---

## Part 7 — Your own note types

The app prepares cards for the note types in your Anki collection. You tell the app which of its fields are required and which need audio (its **structure**); cards are checked against it. The app never changes the note type itself. Cloze note types are not supported. The design is in [MAPPED_NOTE_TYPES.md](MAPPED_NOTE_TYPES.md).

### 24. Browse and preview note types

**Before you start:** Anki is running and connected ([section 16](#16-anki-connection)).

**Steps:**

1. Choose **Note types** in the navigation rail. The list shows every note type with its status: **Built in** (English Coach), **Not supported** (cloze), **No structure yet**, **Structure saved**, or **Changed in Anki – review**.
2. Select a note type to see its **Fields in order**, its **Card templates**, how many cards a note makes (_Up to N cards per note, one per template_), and its **Structure fingerprint**.
3. To preview, choose a **Card template**, type values in the field boxes, and choose **Show preview**. The **Front** and **Back** appear side by side.
4. Choose **Reload note types** after changing a note type in Anki.

**Result:** Nothing in Anki changes. The preview uses your template and its styling but runs no template scripts, loads nothing from the internet, and shows audio, images, hints, and type-in answers as labels such as _[audio]_. The text under the preview lists what it cannot show.

### 25. Set a note type's structure

**Before you start:** the note type shows **No structure yet** or **Changed in Anki – review**.

**Steps:**

1. In **Note types**, select the note type and choose **Set up fields** (**Review structure** after a change in Anki, **Edit structure** otherwise).
2. The table **What each field needs** lists every field in Anki's order. For each field, tick **Required** if a card must fill it in, and **Needs audio** if it should get a sound clip.
3. For each field that needs audio, choose in **Sound goes in** where the clip goes: **This field** (the sound follows the field's text) or another field. A field you pick there shows _Holds Word's sound_ (for example) and has no settings of its own.
4. Fix anything listed under the table, then choose **Save structure** (**Save new structure version** after a change).

**Rules the app checks:** the first field is required, can't hold another field's sound, and can't use **This field**: Anki rejects a note whose first field is empty, and uses the first field's text to spot duplicate notes, so a sound clip there would hide duplicates. To give the first field audio, pick another field in **Sound goes in**; if no field is free, add one (for example _WordAudio_) to the note type in Anki first. A field that holds another field's sound can't be required or need audio itself, and it holds only one field's sound.

**Result:** _Structure saved in the app. Nothing in Anki changed._ The note type shows **Structure saved**. If the note type later changes in Anki (fields or templates, not styling), it shows **Changed in Anki – review** and its cards can't be approved, voiced, sent, or updated until you save the structure again. The editor keeps your settings for fields whose names still match; a new field starts with nothing ticked.

**After updating from version 1.4 of the app:** structures saved earlier with roles are converted the first time the app starts: a field voiced by an audio field now **Needs audio**, with its sound going in that audio field, and list fields become text with one entry per line. Unsent cards need approval again, and their audio needs generating again (clips with the same text and voice are reused). Sent cards still show **Sent**.

### 26. Cards for your note types

Cards of every note type are prepared in the one **Cards** view: import ([section 6](#6-import-cards)), review and edit ([section 7](#7-review-and-edit-a-card)), delete ([section 7a](#7a-delete-a-card)), approve ([section 8](#8-approve-a-card)), focus review ([section 9](#9-focus-review)), audio ([sections 10](#10-prepare-and-review-audio-for-one-card) and [11](#11-generate-audio-for-many-cards)), and sending ([section 12](#12-send-cards-to-anki)). If Anki doesn't answer during a send, the card shows **Not sure it was sent** in the send result; send again and the app records the note it finds instead of creating a second one. Anki's tag sidebar lists one `av-source` tag per card you send.

### 29. Update mapped notes in Anki

**Before you start:** the note was sent by the app, and you edited and approved its card again in **Cards** (it shows **Changed after sending**), with its audio ready.

**Steps:**

1. Choose **In Anki** and then **Load mapped notes**. Each note shows **Up to date**, **Can update**, **Card needs approval**, **Edited in Anki**, **Changed in Anki – review**, **Not found in Anki**, or **Check in Anki**.
2. For a note that shows **Can update**, choose **Review changes**. **Compare your changes** lists each field's **Current Anki value** and the value **After the update**.
3. Tick **I reviewed the changes and listened to the changed audio.**, then choose **Update in Anki**, or **Cancel update**.

**Result:** The same note is updated in place; its cards, deck, and review history stay the same. Every field of the structure is written. A note whose fields were edited in Anki shows **Edited in Anki** and cannot be updated, so your edit is never overwritten. If you removed the `av-source` tag, the note is still found by its note ID and the tag is not added back. If Anki didn't answer, load the notes again: the app checks the note and records the update only if it was applied.
