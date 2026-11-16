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
/** Fixed header: live Anki status, destination deck, and Import. */
export function AppHeader({
  connection,
  onOpenConnection,
  decks,
  selectedDeckId,
  onSelectDeck,
  deckLocked,
  onImport,
  navigationBlocked,
}: {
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
      <p className="app-name">Anki Vocabulary Studio</p>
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
          {connection.text}
        </button>
      </div>
      <span id="connection-chip-help" className="visually-hidden">
        Opens the Anki connection settings.
      </span>
      {decks ? (
        <label className="deck-picker">
          Destination deck
          <select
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
      <button
        type="button"
        className="secondary"
        aria-disabled={navigationBlocked || undefined}
        aria-describedby={navigationBlocked ? blockedReasonId : undefined}
        onClick={onImport}
      >
        Import
      </button>
    </header>
  );
}
