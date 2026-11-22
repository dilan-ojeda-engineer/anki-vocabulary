import { useState } from 'react';
import type {
  MappedUpdatePreview,
  MappedUpdateResult,
} from '../../shared/mapped-update';
import { MappedRequestError, sendMappedUpdate } from './api';
import { StatusMessage } from './StatusMessage';

/** The field changes an update would write, and the explicit confirmation. */
export function MappedUpdateReview({
  preview,
  onDone,
  onCancel,
}: {
  preview: MappedUpdatePreview;
  onDone: (result: MappedUpdateResult) => void;
  onCancel: () => void;
}) {
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      onDone(await sendMappedUpdate(preview.previewId));
    } catch (failure) {
      setError(
        failure instanceof MappedRequestError
          ? failure.message
          : 'The update did not finish. Load the notes again; the app checks the note first.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mapped-update-review">
      <h3>Compare your changes</h3>
      <div className="table-scroll">
        <table className="mapping-table">
          <thead>
            <tr>
              <th scope="col">Field</th>
              <th scope="col">Current Anki value</th>
              <th scope="col">After the update</th>
            </tr>
          </thead>
          <tbody>
            {preview.changes.map((change) => (
              <tr key={change.field}>
                <th scope="row">{change.field}</th>
                <td>
                  <code>{change.current || '(empty)'}</code>
                </td>
                <td>
                  <code>{change.next || '(empty)'}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="card-meta">
        {preview.newClips
          ? `${preview.newClips} new audio clip(s) are added to Anki's media. `
          : ''}
        The note is changed in place: its cards, deck, and review history stay
        the same. Fields the app doesn’t manage are left unchanged.
      </p>
      <StatusMessage
        role="alert"
        notice={error ? { tone: 'error', text: error } : null}
      />
      <label>
        <input
          type="checkbox"
          checked={reviewed}
          onChange={(event) => setReviewed(event.target.checked)}
        />
        I reviewed the changes and listened to the changed audio.
      </label>
      <div className="review-actions">
        <button
          type="button"
          disabled={busy || !reviewed}
          onClick={() => void confirm()}
        >
          Update in Anki
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel update
        </button>
      </div>
    </div>
  );
}
