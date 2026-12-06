import { useState } from 'react';
import type { MappedWorkspace } from '../../shared/mapped-cards';
import type {
  MappedDeliveryItem,
  MappedDeliveryPreview,
} from '../../shared/mapped-delivery';
import {
  MappedRequestError,
  prepareMappedDelivery,
  sendMappedDelivery,
} from './api';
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
  workspace: MappedWorkspace;
  deckId: string;
  /** Saved receipts, read by the card progress hook. */
  receipts: readonly MappedDeliveryItem[];
  /** Called after every send attempt; the caller re-reads receipts. */
  onSent: () => void;
}) {
  const [preview, setPreview] = useState<{
    result: MappedDeliveryPreview;
    ids: string[];
    signature: string;
  } | null>(null);
  const [outcome, setOutcome] = useState<MappedDeliveryItem[]>([]);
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
      const result = await prepareMappedDelivery({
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
          error instanceof MappedRequestError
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
      const result = await sendMappedDelivery(visible.previewId);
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
          error instanceof MappedRequestError
            ? error.message
            : 'Delivery was interrupted. Send ready cards again; the app checks Anki first and never sends twice.',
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
