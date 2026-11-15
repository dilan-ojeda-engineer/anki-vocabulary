import { stageLabels, stageTones } from './cardStatus';
import type { AudioSummary, Card, CardStage } from './cardStatus';
import { audioLabel } from './cardStatus';
import { DisabledReason } from './StatusMessage';

export type Filter = CardStage | 'all';

const filters: Filter[] = [
  'all',
  'review',
  'audio',
  'ready',
  'sent',
  'changed',
];
const listBlockedId = 'card-list-blocked-reason';

/** Search, status filters with live counts, and the cards that match. */
export function CardList({
  cards,
  stages,
  audio,
  counts,
  filter,
  onFilter,
  query,
  onQuery,
  selectedId,
  onSelect,
  blocked,
}: {
  cards: readonly Card[];
  stages: ReadonlyMap<string, CardStage>;
  audio: ReadonlyMap<string, AudioSummary>;
  counts: Record<Filter, number>;
  filter: Filter;
  onFilter: (filter: Filter) => void;
  query: string;
  onQuery: (query: string) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  blocked: boolean;
}) {
  return (
    <div className="card-list">
      <h2 id="card-list-heading">Card list</h2>
      <p>{counts.all} card(s) saved locally</p>
      <label>
        Search cards
        <input
          type="search"
          className="search-input"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
      </label>
      <div className="filter-group" role="group" aria-label="Filter cards">
        {filters.map((item) => (
          <button
            key={item}
            type="button"
            className="secondary filter-button"
            aria-pressed={filter === item}
            onClick={() => onFilter(item)}
          >
            {item === 'all' ? 'All' : stageLabels[item]} ({counts[item]})
          </button>
        ))}
      </div>
      {cards.length ? (
        <ul className="card-rows" aria-labelledby="card-list-heading">
          {cards.map((card) => {
            const stage = stages.get(card.id) ?? 'review';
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
                    {String(card.fields.target)}
                  </span>
                  <span className={`stage-badge ${stageTones[stage]}`}>
                    {stageLabels[stage]}
                  </span>
                  <span className="card-row-audio">
                    {audioLabel(card, audio.get(card.id))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>{counts.all ? 'No cards match.' : 'Import cards to begin.'}</p>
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
