import { useState } from 'react';
import type { LocalWebStatus } from '../../shared/local-web';
import type { Notice } from './StatusMessage';
import { readLastDeck, saveLastDeck } from './preferences';

type Deck = Extract<
  LocalWebStatus['anki'],
  { status: 'connected' }
>['decks'][number];

// The reason shown by NavigationRail while navigation is blocked.
const blockedReasonId = 'navigation-blocked-reason';
/** Fixed header: the view's title, live Anki status, destination deck, and Import. */
export function AppHeader({
  title,
  headingId,
  connection,
  onOpenConnection,
  decks,
  selectedDeckId,
  onSelectDeck,
  deckLocked,
  onImport,
  navigationBlocked,
}: {
  title: string;
  /** Navigation moves focus here, so it changes with the view. */
  headingId: string;
  connection: Notice;
  onOpenConnection: () => void;
  decks: readonly Deck[] | null;
  selectedDeckId: string;
  onSelectDeck: (deckId: string) => void;
  deckLocked: boolean;
  onImport: () => void;
  navigationBlocked: boolean;
}) {
  const [lastDeck, setLastDeck] = useState(readLastDeck);
  const hint =
    !selectedDeckId && decks?.some((deck) => deck.name === lastDeck)
      ? `Last used: ${lastDeck}`
      : null;
  return (
    <header className="app-header">
      <h1 id={headingId} tabIndex={-1} className="view-title">
        {title}
      </h1>
      <div role="status" className={`status-chip ${connection.tone}`}>
        <button
          type="button"
          className="chip-button"
          aria-disabled={navigationBlocked || undefined}
          aria-describedby={
            navigationBlocked
              ? `connection-chip-help ${blockedReasonId}`
              : 'connection-chip-help'
          }
          onClick={onOpenConnection}
        >
          <span className="status-dot" aria-hidden="true" />
          {connection.text}
        </button>
      </div>
      <span id="connection-chip-help" className="visually-hidden">
        Opens the Anki connection settings.
      </span>
      {decks ? (
        <label className="deck-picker">
          Deck
          <select
            aria-label="Destination deck"
            value={selectedDeckId}
            disabled={deckLocked}
            onChange={(event) => {
              const deck = decks.find((item) => item.id === event.target.value);
              if (deck) {
                saveLastDeck(deck.name);
                setLastDeck(deck.name);
              }
              onSelectDeck(event.target.value);
            }}
            aria-describedby="deck-help"
          >
            <option value="" disabled>
              Select a deck
            </option>
            {decks.map((deck) => (
              <option
                key={deck.id}
                value={deck.id}
                disabled={deck.kind === 'filtered'}
              >
                {deck.name}
                {deck.kind === 'filtered' ? ' (filtered)' : ''}
              </option>
            ))}
          </select>
          <span id="deck-help" className={hint ? undefined : 'visually-hidden'}>
            {hint ? `${hint}. ` : ''}
            Filtered decks cannot receive new notes. Sending always needs a
            separate preview and confirmation.
          </span>
        </label>
      ) : null}
      <span className="header-spacer" />
      <button
        type="button"
        className="small"
        aria-disabled={navigationBlocked || undefined}
        aria-describedby={navigationBlocked ? blockedReasonId : undefined}
        onClick={onImport}
      >
        <span aria-hidden="true">+</span> Import cards
      </button>
    </header>
  );
}
