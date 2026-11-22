import { useEffect, useState } from 'react';
import type {
  MappedDeliveryItem,
  MappedDeliveryPreview,
} from '../../shared/mapped-delivery';
import type { MappedCard } from '../../shared/mapped-cards';
import {
  getMappedDeliveryStatus,
  MappedRequestError,
  prepareMappedDelivery,
} from './api';

/** Mapped delivery receipts, and the preview waiting for confirmation. */
export function useMappedDelivery(deckId: string) {
  const [receipts, setReceipts] = useState<readonly MappedDeliveryItem[]>([]);
  const [version, setVersion] = useState(0);
  const [preview, setPreview] = useState<MappedDeliveryPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void getMappedDeliveryStatus()
      .then((status) => {
        if (!cancelled) setReceipts(status.items);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [version]);

  async function prepare(cards: readonly MappedCard[]) {
    setBusy(true);
    setError('');
    try {
      setPreview(
        await prepareMappedDelivery({
          deckId,
          cards: cards.map((card) => ({
            id: card.id,
            revision: card.revision,
            contentHash: card.contentHash,
          })),
        }),
      );
    } catch (failure) {
      setError(
        failure instanceof MappedRequestError
          ? failure.message
          : 'Sending could not be prepared. Check Anki and the deck, then try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return {
    receipts,
    preview,
    busy,
    error,
    prepare,
    close: () => setPreview(null),
    refresh: () => setVersion((value) => value + 1),
  };
}
