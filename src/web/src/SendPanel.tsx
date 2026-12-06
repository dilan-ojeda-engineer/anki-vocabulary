import type {
  MappedDeliveryItem,
  MappedDeliveryPreview,
} from '../../shared/mapped-delivery';
import { DisabledReason, StatusMessage } from './StatusMessage';
import type { Delivery } from './useDelivery';

const intentLabels: Record<MappedDeliveryItem['intent'], string> = {
  create: 'New note',
  reconcile: 'Record the note found in Anki',
  unchanged: 'Already in Anki',
  omit: 'Not sent',
};

/** Delivery items or receipts: card, revision, what happens, and the outcome. */
function DeliveryRows({ items }: { items: readonly MappedDeliveryItem[] }) {
  return (
    <ul className="delivery-items">
      {items.map((item) => (
        <li key={item.cardId}>
          <strong>{item.label}</strong> · {item.noteTypeName} · revision{' '}
          {item.revision} · {intentLabels[item.intent]}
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

/** Why Confirm send is unavailable. */
function sendReason(preview: MappedDeliveryPreview, reviewed: boolean) {
  if (
    !preview.items.some(
      (item) => item.intent === 'create' || item.intent === 'reconcile',
    )
  )
    return 'Nothing in this preview can be sent.';
  return reviewed ? null : 'Confirm that you reviewed the cards and audio.';
}

/** Where the cards go and what the app adds, before anything is sent. */
function Destination({ preview }: { preview: MappedDeliveryPreview }) {
  return (
    <dl className="send-summary">
      <dt>Anki profile and deck</dt>
      <dd>
        {preview.profile} · {preview.deckName}
      </dd>
      {preview.noteTypes.map((noteType) => (
        <div key={noteType.name}>
          <dt>Note type</dt>
          <dd>
            {noteType.name}: up to {noteType.templates.length} card(s) per note
            ({noteType.templates.join(', ')}). Anki makes a card only when its
            front has content.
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
      <dd>Your note types, their templates, and your other notes.</dd>
    </dl>
  );
}

/** Send confirmation, last result, and saved receipts. Opened from the batch bar. */
export function SendPanel({ delivery }: { delivery: Delivery }) {
  const { preview, busy, reviewed } = delivery;
  return (
    <section aria-labelledby="delivery-heading" className="send-panel">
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
          <h3>Confirm destination and cards</h3>
          <Destination preview={preview} />
          <DeliveryRows items={preview.items} />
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
          <DeliveryRows items={delivery.outcome} />
        </div>
      ) : null}
      <details>
        <summary>Saved delivery receipts ({delivery.receipts.length})</summary>
        {delivery.receipts.length ? (
          <DeliveryRows items={delivery.receipts} />
        ) : (
          <p>No saved delivery intent yet.</p>
        )}
      </details>
    </section>
  );
}
