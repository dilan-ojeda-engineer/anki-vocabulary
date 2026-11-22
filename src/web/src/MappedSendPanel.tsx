import { useState } from 'react';
import type {
  MappedDeliveryItem,
  MappedDeliveryPreview,
} from '../../shared/mapped-delivery';
import { MappedRequestError, sendMappedDelivery } from './api';
import { StatusMessage } from './StatusMessage';

const intentLabels: Record<MappedDeliveryItem['intent'], string> = {
  create: 'New note',
  reconcile: 'Record the note found in Anki',
  unchanged: 'Already in Anki',
  omit: 'Not sent',
};

function ItemRows({ items }: { items: readonly MappedDeliveryItem[] }) {
  return (
    <ul className="delivery-items" aria-label="Cards to send">
      {items.map((item) => (
        <li key={item.cardId}>
          <strong>{item.label}</strong> · revision {item.revision} ·{' '}
          {intentLabels[item.intent]}
          {item.audioCount ? ` · ${item.audioCount} clip(s)` : ''}
          {item.noteId ? ` · Anki note ${item.noteId}` : ''}
          {item.reason ? (
            <span
              className={`card-meta ${item.state === 'blocked' || item.state === 'failed' ? 'issue' : ''}`}
            >
              {' '}
              {item.reason}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** The explicit confirmation before mapped notes are created, then the result. */
export function MappedSendPanel({
  preview,
  onCancel,
  onSent,
}: {
  preview: MappedDeliveryPreview;
  onCancel: () => void;
  onSent: () => void;
}) {
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<MappedDeliveryItem[] | null>(null);
  const [error, setError] = useState('');
  const sending = preview.items.filter(
    (item) => item.intent === 'create' || item.intent === 'reconcile',
  ).length;

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      setResult((await sendMappedDelivery(preview.previewId)).items);
      onSent();
    } catch (failure) {
      setError(
        failure instanceof MappedRequestError
          ? failure.message
          : 'Delivery did not finish. Prepare again; the app checks Anki first and never sends twice.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="send-panel" aria-labelledby="mapped-send-heading">
      <h2 id="mapped-send-heading" tabIndex={-1}>
        {result ? 'Last delivery result' : 'Confirm destination and cards'}
      </h2>
      <dl className="send-summary">
        <dt>Anki profile and deck</dt>
        <dd>
          {preview.profile} · {preview.deckName}
        </dd>
        {preview.noteTypes.map((noteType) => (
          <div key={noteType.name}>
            <dt>Note type</dt>
            <dd>
              {noteType.name}: up to {noteType.templates.length} card(s) per
              note ({noteType.templates.join(', ')}). Anki makes a card only
              when its front has content.
            </dd>
          </div>
        ))}
        <dt>Tags added</dt>
        <dd>
          <code>anki-vocabulary</code> and <code>av-source::</code> followed by
          the card’s ID. The av-source tag lets the app find the note again if
          Anki’s reply is lost.
        </dd>
        <dt>Not changed</dt>
        <dd>Your note type, its templates, and your other notes.</dd>
      </dl>
      <ItemRows items={result ?? preview.items} />
      <StatusMessage
        role="alert"
        notice={error ? { tone: 'error', text: error } : null}
      />
      {result ? (
        <button type="button" className="secondary" onClick={onCancel}>
          Close
        </button>
      ) : (
        <>
          <label>
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(event) => setReviewed(event.target.checked)}
            />
            I reviewed these cards and listened to their selected audio.
          </label>
          <div className="review-actions">
            <button
              type="button"
              disabled={busy || !reviewed || !sending}
              onClick={() => void confirm()}
            >
              {busy ? 'Working on delivery…' : 'Confirm send to Anki'}
            </button>
            <button type="button" className="secondary" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </>
      )}
    </section>
  );
}
