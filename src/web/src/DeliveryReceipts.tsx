import { useEffect, useState } from 'react';
import type { DeliveryItem } from '../../shared/delivery';
import { getDeliveryStatus } from './api';
import { DeliveryItems } from './DeliveryItems';
import { StatusMessage } from './StatusMessage';

/** Saved delivery receipts, re-read whenever the In Anki view is shown. */
export function DeliveryReceipts({ active }: { active: boolean }) {
  const [receipts, setReceipts] = useState<DeliveryItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!active) return;
    let current = true;
    void getDeliveryStatus()
      .then((status) => {
        if (!current) return;
        setReceipts(status.items);
        setFailed(false);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [active]);

  return (
    <section aria-labelledby="delivery-receipts-heading">
      <h2 id="delivery-receipts-heading">Delivery receipts</h2>
      <StatusMessage
        notice={
          failed
            ? {
                tone: 'error',
                text: 'Saved delivery receipts could not be loaded.',
              }
            : null
        }
      />
      {receipts?.length ? (
        <DeliveryItems items={receipts} />
      ) : receipts ? (
        <p>No cards have been sent to Anki yet.</p>
      ) : null}
    </section>
  );
}
