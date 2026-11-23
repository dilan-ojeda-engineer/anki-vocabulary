import { useState } from 'react';
import type {
  MappedNote,
  MappedUpdatePreview,
} from '../../shared/mapped-update';
import {
  listMappedNotes,
  MappedRequestError,
  prepareMappedUpdate,
} from './api';
import { MappedUpdateReview } from './MappedUpdateReview';
import { StatusMessage } from './StatusMessage';
import type { Notice, Tone } from './StatusMessage';

const stateLabels: Record<MappedNote['state'], [string, Tone]> = {
  'up-to-date': ['Up to date', 'success'],
  ready: ['Can update', 'info'],
  'needs-approval': ['Card needs approval', 'warning'],
  edited: ['Edited in Anki', 'error'],
  stale: ['Changed in Anki – review', 'warning'],
  missing: ['Not found in Anki', 'error'],
  unsure: ['Check in Anki', 'warning'],
};

function failureText(failure: unknown) {
  return failure instanceof MappedRequestError
    ? failure.message
    : 'Mapped notes could not be loaded. Check that Anki is running, then try again.';
}

/** One delivered note: its state, and the update review when it can be updated. */
function NoteRow({
  note,
  busy,
  onReview,
}: {
  note: MappedNote;
  busy: boolean;
  onReview: () => void;
}) {
  const [label, tone] = stateLabels[note.state];
  return (
    <li className="mapped-note">
      <div className="section-heading">
        <span>
          <strong>{note.label}</strong>{' '}
          <span className="card-meta">
            {note.noteTypeName} · {note.deckName} · Anki note {note.noteId} ·{' '}
            {note.cardIds.length} card(s)
          </span>
        </span>
        <span className={`stage-badge ${tone}`}>{label}</span>
      </div>
      <p className="card-meta">{note.reason}</p>
      {note.tagMissing ? (
        <p className="card-meta">
          The av-source tag was removed in Anki. The note is still found by its
          note ID, and the tag isn’t added back.
        </p>
      ) : null}
      {note.state === 'ready' ? (
        <button type="button" disabled={busy} onClick={onReview}>
          Review changes
        </button>
      ) : null}
    </li>
  );
}

/** Delivered notes of mapped note types, updated in place from their cards. */
export function MappedNotesPanel({
  available,
  ankiConnected,
}: {
  /** Shown once a note type is mapped or mapped cards exist. */
  available: boolean;
  ankiConnected: boolean | null;
}) {
  const [notes, setNotes] = useState<MappedNote[] | null>(null);
  const [preview, setPreview] = useState<MappedUpdatePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setNotice(null);
    try {
      await work();
    } catch (failure) {
      setNotice({ tone: 'error', text: failureText(failure) });
    } finally {
      setBusy(false);
    }
  }
  const load = () => run(async () => setNotes((await listMappedNotes()).notes));

  if (!available) return null;
  return (
    <section aria-labelledby="mapped-notes-heading">
      <div className="section-heading">
        <h2 id="mapped-notes-heading">Mapped note types</h2>
        <button
          type="button"
          className="secondary"
          disabled={busy || !ankiConnected}
          onClick={() => void load()}
        >
          Load mapped notes
        </button>
      </div>
      <p className="card-meta">
        Notes this app sent for your own note types. To change one, edit and
        approve its card in Cards, then update it here.
      </p>
      <StatusMessage notice={notice} />
      {notes && !notes.length ? <p>No mapped notes have been sent.</p> : null}
      {notes?.length ? (
        <ul className="mapped-notes" aria-label="Mapped notes in Anki">
          {notes.map((note) => (
            <NoteRow
              key={note.cardId}
              note={note}
              busy={busy}
              onReview={() =>
                void run(async () =>
                  setPreview(await prepareMappedUpdate(note.cardId)),
                )
              }
            />
          ))}
        </ul>
      ) : null}
      {preview ? (
        <MappedUpdateReview
          key={preview.previewId}
          preview={preview}
          onCancel={() => setPreview(null)}
          onDone={(result) => {
            setPreview(null);
            setNotice({
              tone: result.state === 'complete' ? 'success' : 'warning',
              text: result.reason,
            });
            void listMappedNotes()
              .then((next) => setNotes(next.notes))
              .catch(() => undefined);
          }}
        />
      ) : null}
    </section>
  );
}
