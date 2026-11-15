import { useState } from 'react';
import type { Workspace } from '../../shared/card-import';
import type { DeliveryItem, DeliveryPreview } from '../../shared/delivery';
import { DeliveryRequestError, prepareDelivery, sendDelivery } from './api';
import type { Card } from './cardStatus';
import type { Notice } from './StatusMessage';

function signatureOf(deckId: string, cards: readonly Card[]) {
  return JSON.stringify([
    deckId,
    cards.map((card) => [
      card.id,
      card.revision,
      card.contentHash,
      card.included,
      card.approval,
      card.audioSelection,
    ]),
  ]);
}

/**
 * Delivery preview, explicit confirmation, and receipts. The server binds the
 * preview to the exact revisions and revalidates each item before writing.
 */
export function useDelivery({
  workspace,
  deckId,
  receipts,
  onSent,
}: {
  workspace: Workspace;
  deckId: string;
  /** Saved receipts, read by the card progress hook. */
  receipts: readonly DeliveryItem[];
  /** Called after every send attempt; the caller re-reads receipts. */
  onSent: () => void;
}) {
  const [preview, setPreview] = useState<{
    result: DeliveryPreview;
    ids: string[];
    signature: string;
  } | null>(null);
  const [outcome, setOutcome] = useState<DeliveryItem[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  // The preview disappears if the deck or any previewed card changes.
  const previewed = preview
    ? workspace.cards.filter((card) => preview.ids.includes(card.id))
    : [];
  const visible =
    preview && preview.signature === signatureOf(deckId, previewed)
      ? preview.result
      : null;

  async function prepare(cards: readonly Card[]) {
    setBusy(true);
    setNotice(null);
    setPreview(null);
    setReviewed(false);
    setOutcome([]);
    try {
      const result = await prepareDelivery({
        deckId,
        cards: cards.map((card) => ({
          id: card.id,
          revision: card.revision,
          contentHash: card.contentHash,
        })),
      });
      setPreview({
        result,
        ids: cards.map((card) => card.id),
        signature: signatureOf(deckId, cards),
      });
    } catch (error) {
      setNotice({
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
    setNotice(null);
    try {
      const result = await sendDelivery(visible.previewId);
      setOutcome(result.items);
      setNotice({
        tone: result.items.every((item) => item.state === 'complete')
          ? 'success'
          : 'warning',
        text: 'Delivery attempt finished. Check each item below; unresolved items require a new preview and reconciliation.',
      });
    } catch (error) {
      setNotice({
        tone: 'error',
        text:
          error instanceof DeliveryRequestError
            ? error.message
            : 'Delivery was interrupted. Send ready cards again to reconcile before retrying.',
      });
    } finally {
      setPreview(null);
      setReviewed(false);
      onSent();
      setBusy(false);
    }
  }

  return {
    preview: visible,
    receipts,
    outcome,
    reviewed,
    setReviewed,
    busy,
    notice,
    prepare,
    send,
    cancel: () => {
      setPreview(null);
      setReviewed(false);
    },
  };
}

export type Delivery = ReturnType<typeof useDelivery>;
