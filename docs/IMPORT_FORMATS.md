# AV-029 English Coach import formats

> **History (December 6, 2026, AV-065):** English Coach was deleted from the app. The English Coach sections below (Official card text, JSON, CSV and TSV) are kept as a record; only [Your own note types](#your-own-note-types) describes the app. The app now prepares cards only for the note types in your Anki collection ([USER_MANUAL.md](USER_MANUAL.md), [MAPPED_NOTE_TYPES.md](MAPPED_NOTE_TYPES.md)).

The local workspace accepts UTF-8 text, JSON, CSV, and TSV. Paste content or choose a file in the import panel. Preview reports each detected card and its structural issues; only valid selected cards can be saved. Saving does not call Anki or an AI provider.

## Official card text

Use the exact front and back headings from [CARD_SPEC.md](CARD_SPEC.md). Put the target, a quoted front example, and `What does this expression mean?` as the first three nonempty lines. Follow with the back headings in order. `Irregular Forms:` is omitted when inapplicable. Put one `- ` bullet per item under `More examples:`, `Common collocations/chunks:`, and `Natural alternatives:`. Separate multiple cards with a line containing three or more dashes, such as `---` or `-------`. Markdown bold markers around targets, headings, or inline emphasis and blank lines are accepted; the original source retains them while parsed learning fields use plain text.

```text
awkward
“I felt awkward asking for help.”
What does this expression mean?
Meaning:
Feeling uncomfortable in a social situation.
Category:
Adjective
Pronunciation tip:
Native English:
/ˈɔkwɚd/ — Stress the first syllable.
For Spanish speakers:
Keep the first syllable stressed; avoid adding a final vowel.
More examples:
- There was an awkward pause.
- I felt awkward at first.
- That was an awkward question.
- The timing felt awkward.
Common collocations/chunks:
- feel awkward
- an awkward silence
- an awkward moment
Common mistake and usage note:
Use awkward for an uncomfortable situation; embarrassed describes how a person may feel.
Natural alternatives:
- uncomfortable
- uneasy
Spanish Translation:
Incómodo en esta situación social.
```

## JSON

Supply an array of field objects. Each object has `target`, `frontExample`, `meaning`, `category`, `irregularForms` (string or `null`), `nativePronunciation`, `spanishPronunciation`, `examples`, `chunks`, `usageNote`, `alternatives`, and `spanishTranslation`. The three list fields are arrays of strings. `examples` needs 4–5 items, `chunks` 3–6, and `alternatives` 2–4. The two pronunciation fields are written in English; `spanishTranslation` contains the contextual Spanish equivalent.

## CSV and TSV

The first row contains the same field keys as JSON, once each, in any order. Every later row is one card. Encode the three list fields as JSON arrays inside their cells. CSV follows standard double-quote escaping; TSV uses tab separators and the same quoted-cell behavior. An empty `irregularForms` cell becomes `null`. Quoted multiline cells are supported. The original source row is retained for comparison.

Invalid cards remain visible in preview with field-level issues. They are not added to the saved queue. This is structural validation only; the learner still reviews English quality before approval in a later task.

For JSON, each card retains the exact supplied JSON document as its original source, because formatting and escape sequences cannot be reconstructed from parsed objects. The preview shows the selected card's parsed fields separately from that source.

## Your own note types

For a note type with a saved structure ([USER_MANUAL.md section 26](USER_MANUAL.md#26-import-and-review-mapped-cards)), every format uses the note type's field names instead of the English Coach keys above. Every value is text; there are no list fields. Leave out fields that hold another field's sound. A field left out is empty, and an empty required field marks the card **Needs attention**.

- **Official card text:** each field starts on a line with its name and a colon, like `Word:`. Its text follows on the same line or the lines after, up to the next field name. Names match in any letter case, and `**` bold markers around a name are ignored (bold inside the text is kept). A line with a colon that isn't a field name is text. Text before the first field name, or the same field twice, is an error. Separate cards with a line of three or more dashes.
- **JSON:** an array of objects (or one object) keyed by field names, each value a string.
- **CSV and TSV:** the first row names the columns with field names (any letter case), once each, in any order; not every field needs a column. Every later row is one card. Quoting works as above, including multiline cells.

```text
Word: resilient
Definition:
able to recover quickly
Sentence:
She stayed resilient.
---
Word: thrive
Definition: to grow well
```
