import { useEffect, useRef, useState } from 'react';
import type { MappedWorkspace } from '../../shared/mapped-cards';
import { mappedCardLabel, missingRequired } from '../../shared/mapped-cards';
import type { Mapping } from '../../shared/mappings';
import type { NoteTypePreview } from '../../shared/note-types';
import {
  approveMappedCard,
  MappedRequestError,
  previewMappedCard,
  WorkspaceConflictError,
} from './api';
import { FieldValues } from './CardDetailParts';
import { approveBlocker, isApproved } from './cardStatus';
import type { Card } from './cardStatus';
import { DisabledReason, StatusMessage } from './StatusMessage';
import type { Notice } from './StatusMessage';
import { PreviewFrames } from './TemplatePreview';

/**
 * The card rendered with its note type's first template, read each time focus
 * review opens. Without Anki it is null and the field values show instead.
 */
function useTemplatePreview(card: Card, open: boolean) {
  const [loaded, setLoaded] = useState<{
    key: string;
    preview: NoteTypePreview | null;
  } | null>(null);
  const key = `${card.id}:${card.revision}`;
  useEffect(() => {
    if (!open) return;
    let current = true;
    void previewMappedCard(card.id, 0)
      .then((preview) => {
        if (current) setLoaded({ key, preview });
      })
      .catch(() => {
        if (current) setLoaded({ key, preview: null });
      });
    return () => {
      current = false;
    };
  }, [open, key, card.id]);
  // Another card's preview never shows while this card's is loading.
  return loaded?.key === key ? loaded : null;
}

/**
 * Focus review: one card full screen, rendered like the Anki card. Approval
 * goes through the same server check as the workspace; editing happens in the
 * workspace editor (Edit closes this view).
 */
export function FocusReview({
  open,
  card,
  mapping,
  olderStructure,
  position,
  count,
  onStep,
  onChange,
  onEdit,
  onClose,
}: {
  open: boolean;
  card: Card;
  mapping: Mapping;
  /** The card's note type has a newer saved structure; approval waits for a move. */
  olderStructure: boolean;
  /** -1 when a filter hides the card. */
  position: number;
  count: number;
  onStep: (offset: -1 | 1) => void;
  onChange: (next: MappedWorkspace) => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const loaded = useTemplatePreview(card, open);
  const approved = isApproved(card);
  const missing = missingRequired(mapping, card.fields);
  const approveReason = approveBlocker(
    false,
    card.included,
    missing,
    olderStructure,
  );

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
        await approveMappedCard(card.id, {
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
          : {
              tone: 'error',
              text:
                error instanceof MappedRequestError
                  ? error.message
                  : 'Approval failed. Try again.',
            },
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
          Focus review · {mappedCardLabel(mapping, card.fields)}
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
      {loaded?.preview ? (
        <PreviewFrames preview={loaded.preview} />
      ) : loaded ? (
        <>
          <p className="status warning">
            The card template could not be shown. Check that Anki is running;
            the field values are below.
          </p>
          <FieldValues mapping={mapping} fields={card.fields} />
        </>
      ) : (
        <p>Loading the card preview…</p>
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
