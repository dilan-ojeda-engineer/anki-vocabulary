# Operational refinement av005-2

> **History (December 6, 2026, AV-065):** English Coach was deleted from the app. This prompt is kept as a record. The app now prepares cards only for the note types in your Anki collection ([USER_MANUAL.md](USER_MANUAL.md), [MAPPED_NOTE_TYPES.md](MAPPED_NOTE_TYPES.md)).

This revision follows observed av005-1 output defects. All teaching and transport requirements remain; check these points before returning the single JSON response:

- Determine the base verb of verb-based expressions and inflected targets. An unchanged past form is still irregular: never use null merely because base, past, and participle look the same. Supply all three irregular forms when applicable.
- Do not invent learner errors or categorical bans. If unsure about a restriction, provide a safe, useful pattern or register note instead. Keep usage claims consistent with the card's examples.
- Give complete natural sentences with actual inflected words. Never insert optional endings like `verb(ed)`, alternative word choices in parentheses, or grammar placeholders into examples. Provide past-time practice when useful.
- Keep the examples, chunks, and alternatives focused on the supplied sense. Do not substitute unrelated phrasal-verb senses for an inflected verb's requested context. Chunks must be usable phrases, not isolated derivatives.
- Pronunciation guidance must agree with IPA. Do not replace consonants in Spanish-friendly approximations, and do not define vowel differences solely as duration. Omit an approximation if it would be misleading; explain the sound plainly instead. Avoid unsupported fixed stress rules for phrases.
- Use plain text inside field strings. No Markdown emphasis, embedded section headings, literal backslashes before quotes, or invented technical notation.
- Review Spanish meaning and pronunciation guidance separately: translation must fit context, while sound guidance must preserve the English sounds.
