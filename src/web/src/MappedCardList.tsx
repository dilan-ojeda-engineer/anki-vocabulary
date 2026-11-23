import { mappedCardLabel } from '../../shared/mapped-cards';
import type { MappedCard } from '../../shared/mapped-cards';
import type { MappedDeliveryItem } from '../../shared/mapped-delivery';
import type { Mapping } from '../../shared/mappings';
import { mappedStage } from './mappedDraft';
import { DisabledReason } from './StatusMessage';

const listBlockedId = 'mapped-list-blocked-reason';

/** Search and the mapped cards that match, each with its stage. */
export function MappedCardList({
  cards,
  total,
  mappings,
  receipts,
  query,
  onQuery,
  selectedId,
  onSelect,
  blocked,
}: {
  cards: readonly MappedCard[];
  total: number;
  mappings: readonly Mapping[];
  receipts: readonly MappedDeliveryItem[];
  query: string;
  onQuery: (query: string) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  blocked: boolean;
}) {
  return (
    <div className="card-list">
      <h2 id="mapped-list-heading" className="visually-hidden">
        Mapped card list
      </h2>
      <input
        type="search"
        className="search-input"
        aria-label="Search mapped cards"
        placeholder="Search cards"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
      />
      <p className="card-meta">{total} mapped card(s) saved locally</p>
      {cards.length ? (
        <ul className="card-rows" aria-labelledby="mapped-list-heading">
          {cards.map((card) => {
            const mapping = mappings.find((item) => item.id === card.mappingId);
            const stage = mappedStage(
              card,
              receipts.find((receipt) => receipt.cardId === card.id),
            );
            const current = card.id === selectedId;
            const locked = blocked && !current;
            return (
              <li key={card.id}>
                <button
                  type="button"
                  className="card-row"
                  aria-current={current ? 'true' : undefined}
                  aria-disabled={locked || undefined}
                  aria-describedby={locked ? listBlockedId : undefined}
                  onClick={() => {
                    if (!locked) onSelect(card.id);
                  }}
                >
                  <span className="card-row-title">
                    {mapping
                      ? mappedCardLabel(mapping, card.fields)
                      : 'Unknown structure'}
                  </span>
                  <span className="card-row-status">
                    <span className={`stage-badge ${stage.tone}`}>
                      {stage.label}
                    </span>
                    <span className="card-row-audio">
                      {mapping?.noteTypeName}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>
          {total
            ? 'No cards match.'
            : 'Map a note type in Note types, then import cards for it.'}
        </p>
      )}
      <DisabledReason
        id={listBlockedId}
        reason={
          blocked ? 'Save or discard your edits before switching cards.' : null
        }
      />
    </div>
  );
}
