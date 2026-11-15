import type { DeliveryItem, DeliveryPreview } from '../../shared/delivery';
import { DisabledReason, StatusMessage } from './StatusMessage';
import type { Delivery } from './useDelivery';

/** Why Confirm send is unavailable. */
function sendReason(preview: DeliveryPreview, reviewed: boolean) {
  if (!preview.items.some((item) => item.intent !== 'omit'))
    return 'Nothing in this preview can be sent.';
  return reviewed ? null : 'Confirm that you reviewed the cards and audio.';
}

function DeliveryItems({ items }: { items: readonly DeliveryItem[] }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>
          <b>{item.target}</b> · revision {item.revision} · {item.intent} ·{' '}
          {item.state}
          <p>
            {item.reason} {item.noteId ? `Anki note ${item.noteId}.` : ''}{' '}
            {item.audioCount} audio placements.
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Send confirmation, last result, and saved receipts. Opened from the batch bar. */
export function SendPanel({ delivery }: { delivery: Delivery }) {
  const { preview, busy, reviewed } = delivery;
  return (
    <section aria-labelledby="delivery-heading">
      <h2 id="delivery-heading" tabIndex={-1}>
        Send cards to Anki
      </h2>
      <p>
        Send ready cards from the bar below. Nothing reaches Anki until you
        confirm. To change a delivered note, use In Anki.
      </p>
      {preview ? (
        <div
          className="card-side"
          role="region"
          aria-label="Anki delivery preview"
        >
          <h3>Confirm destination and items</h3>
          <p>
            Profile: {preview.profile} · Deck: {preview.deckName} · ID:{' '}
            {preview.deckId}
          </p>
          <p>Note type: {preview.noteType}</p>
          <DeliveryItems items={preview.items} />
          <label>
            <input
              type="checkbox"
              checked={reviewed}
              disabled={busy}
              onChange={(event) => delivery.setReviewed(event.target.checked)}
            />
            I reviewed these cards and listened to their selected audio.
          </label>
          <div className="review-actions">
            <button
              type="button"
              disabled={busy || !!sendReason(preview, reviewed)}
              onClick={() => void delivery.send()}
            >
              Confirm send to Anki
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={delivery.cancel}
            >
              Cancel
            </button>
          </div>
          <DisabledReason
            reason={busy ? null : sendReason(preview, reviewed)}
          />
        </div>
      ) : null}
      {busy ? (
        <p role="status">
          Working on delivery… Do not resend while this request is pending.
        </p>
      ) : null}
      <StatusMessage notice={delivery.notice} />
      {delivery.outcome.length ? (
        <div>
          <h3>Last delivery result</h3>
          <DeliveryItems items={delivery.outcome} />
        </div>
      ) : null}
      <details>
        <summary>Saved delivery receipts ({delivery.receipts.length})</summary>
        {delivery.receipts.length ? (
          <DeliveryItems items={delivery.receipts} />
        ) : (
          <p>No saved delivery intent yet.</p>
        )}
      </details>
    </section>
  );
}
