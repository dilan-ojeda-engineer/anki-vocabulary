import { useEffect, useRef, useState } from 'react';
import type { Workspace } from '../../shared/card-import';
import { approveCard, getAudioReview, WorkspaceConflictError } from './api';
import { isApproved } from './cardStatus';
import type { Card } from './cardStatus';
import { focusCard } from './focusCard';
import type { FocusLine } from './focusCard';
import { DisabledReason, StatusMessage } from './StatusMessage';
import type { Notice } from './StatusMessage';

/** Generated clips for an approved card, by placement, read each time focus review opens. */
function useClips(card: Card, open: boolean) {
  const [loaded, setLoaded] = useState<{
    key: string;
    clips: ReadonlyMap<string, string>;
  } | null>(null);
  const approved = isApproved(card);
  const key = `${card.id}:${card.revision}:${card.contentHash}`;
  useEffect(() => {
    if (!approved || !open) return;
    let current = true;
    void getAudioReview(card.id, {
      expectedRevision: card.revision,
      expectedContentHash: card.contentHash,
    })
      .then((review) => {
        if (!current) return;
        setLoaded({
          key,
          clips: new Map(
            review.items
              .filter(
                (item) => item.audioState === 'complete' && item.artifactKey,
              )
              .map((item) => [item.placementId, item.artifactKey!]),
          ),
        });
      })
      .catch(() => {
        /* Sentences stay readable without players. */
      });
    return () => {
      current = false;
    };
  }, [approved, open, key, card.id, card.revision, card.contentHash]);
  // Another card's clips never show while this card's are loading.
  return approved && loaded?.key === key
    ? loaded.clips
    : new Map<string, string>();
}

function Line({ line, clip }: { line: FocusLine; clip: string | undefined }) {
  return (
    <p className="focus-line">
      <span>{line.text}</span>
      {clip ? (
        <audio
          controls
          preload="none"
          src={`/api/audio/${clip}`}
          aria-label={`Play: ${line.text}`}
        />
      ) : null}
    </p>
  );
}

/**
 * Focus review: one card full screen, rendered like the Anki card. Approval
 * goes through the same server check as the workspace; editing happens in the
 * workspace editor (Edit closes this view).
 */
export function FocusReview({
  open,
  card,
  position,
  count,
  onStep,
  onChange,
  onEdit,
  onClose,
}: {
  open: boolean;
  card: Card;
  /** -1 when a filter hides the card. */
  position: number;
  count: number;
  onStep: (offset: -1 | 1) => void;
  onChange: (next: Workspace) => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const clips = useClips(card, open);
  const layout = focusCard(card.fields);
  const approved = isApproved(card);
  const approveReason = !layout
    ? 'Fix the card fields first.'
    : !card.included
      ? 'Include this card to approve it.'
      : null;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  async function approve() {
    if (busy || approved || approveReason) return;
    setBusy(true);
    setNotice(null);
    try {
      onChange(
        await approveCard(card.id, {
          expectedRevision: card.revision,
          expectedContentHash: card.contentHash,
        }),
      );
      setNotice({ tone: 'success', text: 'Approved for this exact revision.' });
    } catch (error) {
      setNotice(
        error instanceof WorkspaceConflictError
          ? {
              tone: 'warning',
              text: 'This card changed elsewhere. Close focus review and refresh it.',
            }
          : { tone: 'error', text: 'Approval failed. Try again.' },
      );
    } finally {
      setBusy(false);
      // The Approve button was disabled while busy; keep focus inside the dialog.
      headingRef.current?.focus();
    }
  }

  function step(offset: -1 | 1) {
    setNotice(null);
    onStep(offset);
    // The pressed button may now be disabled; keep focus inside the dialog.
    headingRef.current?.focus();
  }

  function handleKey(event: KeyboardEvent) {
    if (busy || event.target instanceof HTMLAudioElement) return;
    if (event.key === 'ArrowLeft' && position > 0) step(-1);
    else if (
      event.key === 'ArrowRight' &&
      position >= 0 &&
      position < count - 1
    )
      step(1);
    else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void approve();
    }
  }

  return (
    <dialog
      ref={ref}
      className="focus-dialog"
      aria-labelledby="focus-heading"
      onClose={onClose}
      onKeyDown={(event) => {
        // Keys here belong to focus review, not to the workspace behind it.
        event.stopPropagation();
        handleKey(event.nativeEvent);
      }}
    >
      <div className="focus-toolbar">
        <h2 id="focus-heading" ref={headingRef} tabIndex={-1}>
          Focus review · {String(card.fields.target)}
        </h2>
        <span>
          {position < 0
            ? 'Hidden by the current filter'
            : `Card ${position + 1} of ${count}`}{' '}
          · Revision {card.revision}
        </span>
        <button
          type="button"
          className="secondary"
          onClick={() => ref.current?.close()}
        >
          Close
        </button>
      </div>
      {layout ? (
        <div className="focus-card">
          <article aria-label="Front" className="focus-side">
            {layout.front.map((line, index) => (
              <Line
                key={index}
                line={line}
                clip={
                  line.placementId ? clips.get(line.placementId) : undefined
                }
              />
            ))}
          </article>
          <article aria-label="Back" className="focus-side">
            {layout.back.map((section) => (
              <div key={section.heading}>
                <h3>{section.heading}:</h3>
                {section.lines.map((line, index) => (
                  <Line
                    key={index}
                    line={line}
                    clip={
                      line.placementId ? clips.get(line.placementId) : undefined
                    }
                  />
                ))}
              </div>
            ))}
          </article>
        </div>
      ) : (
        <p className="status warning">
          This card has invalid fields. Edit it to fix them.
        </p>
      )}
      <StatusMessage notice={notice} />
      {!approved ? (
        <p className="card-meta">Approve this revision to unlock audio.</p>
      ) : null}
      <div className="review-actions focus-actions">
        <button
          type="button"
          className="secondary"
          disabled={busy || position <= 0}
          onClick={() => step(-1)}
        >
          <span aria-hidden="true">←</span> Previous
        </button>
        <button
          type="button"
          disabled={busy || approved || !!approveReason}
          onClick={() => void approve()}
        >
          {approved ? 'Approved' : 'Approve this revision'}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy || position < 0 || position >= count - 1}
          onClick={() => step(1)}
        >
          Next <span aria-hidden="true">→</span>
        </button>
        <button type="button" className="secondary" onClick={onEdit}>
          Edit
        </button>
      </div>
      <DisabledReason reason={busy || approved ? null : approveReason} />
      <p className="card-meta">
        Keys: ← → change card · Ctrl+Enter approve · Esc close
      </p>
    </dialog>
  );
}
