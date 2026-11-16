import type { DeliveryItem } from '../../shared/delivery';

/** Delivery items or receipts: target, revision, intent, state, and outcome. */
export function DeliveryItems({ items }: { items: readonly DeliveryItem[] }) {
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
