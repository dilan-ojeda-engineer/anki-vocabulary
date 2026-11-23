import { useEffect, useState } from 'react';
import { clearSentCards, getClearableCount } from './api';
import { DisabledReason, StatusMessage } from './StatusMessage';
import type { Notice } from './StatusMessage';

/**
 * Clear sent cards: deletes the app's copy of the text and audio of cards that
 * are in Anki exactly as they are here. Asks for confirmation first.
 */
export function ClearSentCards({
  active,
  onCleared,
}: {
  active: boolean;
  onCleared: () => void;
}) {
  const [count, setCount] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!active) return;
    let current = true;
    void getClearableCount()
      .then((value) => {
        if (current) setCount(value);
      })
      .catch(() => {
        if (current) setCount(null);
      });
    return () => {
      current = false;
    };
  }, [active, version]);

  async function clear() {
    setBusy(true);
    try {
      const cleared = await clearSentCards();
      setNotice({
        tone: 'success',
        text: `Cleared ${cleared} sent card(s). Their notes and audio in Anki are unchanged.`,
      });
      onCleared();
    } catch {
      setNotice({
        tone: 'error',
        text: 'Sent cards could not be cleared. Nothing was deleted.',
      });
    } finally {
      setBusy(false);
      setConfirming(false);
      setVersion((value) => value + 1);
    }
  }

  const reason =
    count === null
      ? 'Sent cards could not be counted.'
      : count === 0
        ? 'No sent cards to clear.'
        : null;
  return (
    <div className="clear-sent">
      <p>
        <strong>Sent cards ready to clear:</strong> {count ?? 'Unknown'}
      </p>
      <p className="card-meta">
        A card can be cleared when it is in Anki exactly as it is here, with no
        update in progress. Clearing deletes the app&apos;s copy of its text and
        audio; the note in Anki keeps everything. To change a cleared card
        later, load its note in In Anki.
      </p>
      {confirming ? (
        <div className="confirm-panel" role="group" aria-label="Confirm clear">
          <p>
            Delete the app&apos;s copy of {count} sent card(s)? This cannot be
            undone here. The notes in Anki are not changed.
          </p>
          <button
            type="button"
            className="danger"
            disabled={busy}
            onClick={() => void clear()}
          >
            Confirm clear
          </button>{' '}
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="action-with-reason">
          <button
            type="button"
            className="danger"
            disabled={!!reason}
            aria-describedby={reason ? 'clear-sent-reason' : undefined}
            onClick={() => {
              setNotice(null);
              setConfirming(true);
            }}
          >
            Clear sent cards
          </button>
          <DisabledReason id="clear-sent-reason" reason={reason} />
        </div>
      )}
      <StatusMessage notice={notice} />
    </div>
  );
}
