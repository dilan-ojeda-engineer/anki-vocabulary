import { useEffect, useState } from 'react';
import type { Workspace } from '../../shared/card-import';
import type { DeliveryItem, DeliveryPreview } from '../../shared/delivery';
import {
  getDeliveryStatus,
  prepareDelivery,
  sendDelivery,
  DeliveryRequestError,
} from './api';
import { DisabledReason, StatusMessage } from './StatusMessage';
import type { Notice } from './StatusMessage';

/** Why Preview is unavailable; null while the connection is still unknown. */
function previewReason(
  ankiConnected: boolean | null,
  deckId: string,
  selectedCount: number,
): string | null {
  if (ankiConnected === null) return null;
  if (!ankiConnected)
    return 'Anki is not running. Start Anki, then refresh it in Settings.';
  if (!deckId) return 'Choose a destination deck in the header.';
  return selectedCount ? null : 'Select at least one card.';
}

/** Why Confirm send is unavailable. */
function sendReason(preview: DeliveryPreview, reviewed: boolean) {
  if (!preview.items.some((item) => item.intent !== 'omit'))
    return 'Nothing in this preview can be sent.';
  return reviewed ? null : 'Confirm that you reviewed the cards and audio.';
}

export function DeliveryPanel({
  workspace,
  deckId,
  ankiConnected,
  onSent,
}: {
  workspace: Workspace;
  deckId: string;
  ankiConnected: boolean | null;
  /** Called after a send attempt so card statuses can refresh. */
  onSent?: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<DeliveryPreview | null>(null);
  const [previewSignature, setPreviewSignature] = useState('');
  const [receipts, setReceipts] = useState<DeliveryItem[]>([]);
  const [outcome, setOutcome] = useState<DeliveryItem[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Notice | null>(null);
  const signature = JSON.stringify([
    deckId,
    selected,
    workspace.cards.map((card) => [
      card.id,
      card.revision,
      card.contentHash,
      card.included,
      card.approval,
      card.audioSelection,
    ]),
  ]);
  const visible = signature === previewSignature ? preview : null;
  useEffect(() => {
    let cancelled = false;
    void getDeliveryStatus()
      .then((data) => {
        if (!cancelled) setReceipts(data.items);
      })
      .catch(() => {
        if (!cancelled)
          setMessage({
            tone: 'error',
            text: 'Saved delivery receipts could not be loaded.',
          });
      });
    return () => {
      cancelled = true;
    };
  }, []);
  async function prepare() {
    setBusy(true);
    setMessage(null);
    setPreview(null);
    setReviewed(false);
    setOutcome([]);
    try {
      const result = await prepareDelivery({
        deckId,
        cards: workspace.cards
          .filter((card) => selected.includes(card.id))
          .map((card) => ({
            id: card.id,
            revision: card.revision,
            contentHash: card.contentHash,
          })),
      });
      setPreview(result);
      setPreviewSignature(signature);
      setReceipts((await getDeliveryStatus()).items);
    } catch (error) {
      setMessage({
        tone: 'error',
        text:
          error instanceof DeliveryRequestError
            ? error.message
            : 'Could not prepare delivery. Check Anki and the saved revisions.',
      });
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    if (!visible || !reviewed || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await sendDelivery(visible.previewId);
      setOutcome(result.items);
      setPreview(null);
      setReviewed(false);
      setReceipts((await getDeliveryStatus()).items);
      setMessage({
        tone: result.items.every((item) => item.state === 'complete')
          ? 'success'
          : 'warning',
        text: 'Delivery attempt finished. Check each item below; unresolved items require a new preview and reconciliation.',
      });
    } catch (error) {
      setPreview(null);
      setReviewed(false);
      setMessage({
        tone: 'error',
        text:
          error instanceof DeliveryRequestError
            ? error.message
            : 'Delivery was interrupted. Refresh saved receipts and prepare again to reconcile before retrying.',
      });
    } finally {
      onSent?.();
      setBusy(false);
    }
  }
  async function refreshReceipts() {
    setBusy(true);
    try {
      setReceipts((await getDeliveryStatus()).items);
      setMessage({
        tone: 'info',
        text: 'Saved delivery receipts refreshed. Reconnection never sends automatically.',
      });
    } catch {
      setMessage({ tone: 'error', text: 'Saved receipts are unavailable.' });
    } finally {
      setBusy(false);
    }
  }
  function items(values: DeliveryItem[]) {
    return (
      <ul>
        {values.map((item) => (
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
  return (
    <section aria-labelledby="delivery-heading">
      <h2 id="delivery-heading" tabIndex={-1}>
        Send cards to Anki
      </h2>
      <p>
        Choose saved cards and an existing normal deck in the header. Previewing
        does not change Anki. To change a delivered note, use In Anki.
      </p>
      <button
        type="button"
        className="secondary"
        disabled={busy}
        onClick={() => {
          setSelected(
            workspace.cards
              .filter((card) => card.included)
              .map((card) => card.id),
          );
          setReviewed(false);
        }}
      >
        Select included cards
      </button>
      <ul>
        {workspace.cards.map((card) => (
          <li key={card.id}>
            <label>
              <input
                type="checkbox"
                checked={selected.includes(card.id)}
                disabled={busy}
                onChange={(event) => {
                  setSelected((prior) =>
                    event.target.checked
                      ? [...prior, card.id]
                      : prior.filter((id) => id !== card.id),
                  );
                  setReviewed(false);
                }}
              />
              {String(card.fields.target)} · revision {card.revision}
              {!card.included ? ' · excluded' : ''}
              {!card.approval ? ' · needs approval' : ''}
            </label>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={busy || !deckId || !selected.length}
        onClick={() => void prepare()}
      >
        Preview Anki delivery
      </button>
      <DisabledReason
        reason={
          busy ? null : previewReason(ankiConnected, deckId, selected.length)
        }
      />
      {visible ? (
        <div
          className="card-side"
          role="region"
          aria-label="Anki delivery preview"
        >
          <h3>Confirm destination and items</h3>
          <p>
            Profile: {visible.profile} · Deck: {visible.deckName} · ID:{' '}
            {visible.deckId}
          </p>
          <p>Note type: {visible.noteType}</p>
          {items(visible.items)}
          <label>
            <input
              type="checkbox"
              checked={reviewed}
              disabled={busy}
              onChange={(event) => setReviewed(event.target.checked)}
            />
            I reviewed these cards and listened to their selected audio.
          </label>
          <div className="review-actions">
            <button
              type="button"
              disabled={
                busy ||
                !reviewed ||
                !visible.items.some((item) => item.intent !== 'omit')
              }
              onClick={() => void send()}
            >
              Confirm send to Anki
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setPreview(null);
                setReviewed(false);
              }}
            >
              Cancel
            </button>
          </div>
          <DisabledReason
            reason={busy ? null : sendReason(visible, reviewed)}
          />
        </div>
      ) : null}
      {busy ? (
        <p role="status">
          Working on delivery… Do not resend while this request is pending.
        </p>
      ) : null}
      <StatusMessage notice={message} />
      {outcome.length ? (
        <div>
          <h3>Last delivery result</h3>
          {items(outcome)}
        </div>
      ) : null}
      <h3>Saved delivery intent and receipts</h3>
      <button
        type="button"
        className="secondary"
        disabled={busy}
        onClick={() => void refreshReceipts()}
      >
        Refresh delivery receipts
      </button>
      {receipts.length ? items(receipts) : <p>No saved delivery intent yet.</p>}
    </section>
  );
}
