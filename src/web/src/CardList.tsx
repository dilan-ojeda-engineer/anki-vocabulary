import { stageLabels, stageTones } from './cardStatus';
import type { AudioSummary, Card, CardStage } from './cardStatus';
import { audioLabel, clipSegments } from './cardStatus';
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

/**
 * One segment per clip that counts for the card: generated, failed, then still
 * to make. Decorative; the audio label beside it says the same in words.
 */
function ClipBar({
  card,
  audio,
}: {
  card: Card;
  audio: AudioSummary | undefined;
}) {
  const segments = clipSegments(card, audio);
  if (!segments.length) return null;
  return (
    <span className="clip-bar" aria-hidden="true">
      {segments.map((state, index) => (
        <i key={index} className={state} />
      ))}
    </span>
  );
}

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
  describe,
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
  /** The card's first field and its note type's name. */
  describe: (card: Card) => { label: string; noteType: string };
}) {
  return (
    <div className="card-list">
      <h2 id="card-list-heading" className="visually-hidden">
        Card list
      </h2>
      <input
        type="search"
        className="search-input"
        aria-label="Search cards"
        placeholder="Search cards"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
      />
      <p className="card-meta">{counts.all} card(s) saved locally</p>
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
            const summary = audio.get(card.id);
            const current = card.id === selectedId;
            const locked = blocked && !current;
            const { label, noteType } = describe(card);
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
                  <span className="card-row-title">{label}</span>
                  <ClipBar card={card} audio={summary} />
                  <span className="card-row-status">
                    <span className={`stage-badge ${stageTones[stage]}`}>
                      {stageLabels[stage]}
                    </span>
                    <span className="card-row-audio">
                      {audioLabel(card, summary)}
                    </span>
                    <span className="card-row-audio">{noteType}</span>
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
