import { useState } from 'react';
import { DisabledReason } from './StatusMessage';

type ListedNote = { sourceId: string; noteId: string; target: string };

const blockedId = 'note-list-blocked-reason';

/** Delivered notes in the selected deck, with search; opening one loads it for updating. */
export function NoteList({
  notes,
  openNoteId,
  onOpen,
  blocked,
}: {
  notes: readonly ListedNote[];
  openNoteId: string | null;
  onOpen: (noteId: string) => void;
  /** Busy or unsaved edits: other notes cannot be opened. */
  blocked: boolean;
}) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? notes.filter(
        (note) =>
          note.target.toLowerCase().includes(needle) ||
          note.noteId.includes(needle),
      )
    : notes;
  if (!notes.length) return null;
  return (
    <div className="card-list">
      <label>
        Search notes
        <input
          type="search"
          className="search-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {shown.length ? (
        <ul className="card-rows" aria-label="Notes in Anki">
          {shown.map((note) => {
            const current = note.noteId === openNoteId;
            const locked = blocked && !current;
            return (
              <li key={note.noteId}>
                <button
                  type="button"
                  className="card-row"
                  aria-label={`Load ${note.target}`}
                  aria-current={current ? 'true' : undefined}
                  aria-disabled={locked || undefined}
                  aria-describedby={locked ? blockedId : undefined}
                  onClick={() => {
                    if (!locked) onOpen(note.noteId);
                  }}
                >
                  <span className="card-row-title">{note.target}</span>
                  <span className="card-row-audio">
                    Anki note {note.noteId}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>No notes match.</p>
      )}
      <DisabledReason
        id={blockedId}
        reason={
          blocked && shown.some((note) => note.noteId !== openNoteId)
            ? 'Save or discard your edits, or wait, before opening another note.'
            : null
        }
      />
    </div>
  );
}
