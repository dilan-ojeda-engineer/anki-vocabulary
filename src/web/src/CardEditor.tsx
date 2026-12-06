import { useRef, useState } from 'react';
import {
  mappedCardLabel,
  mappedCardText,
  missingRequired,
} from '../../shared/mapped-cards';
import type { MappedWorkspace } from '../../shared/mapped-cards';
import type { Mapping } from '../../shared/mappings';
import {
  approveMappedCard,
  deleteMappedCard,
  getMappedCards,
  MappedRequestError,
  moveMappedCards,
  updateMappedCard,
  WorkspaceConflictError,
} from './api';
import { CardAudio } from './CardAudio';
import { DetailNotices, EditPanel } from './CardDetailParts';
import { useEditorFocus, useUnsavedGuard } from './cardEditorHooks';
import { CardHeader } from './CardHeader';
import { CardPreviewColumn } from './CardPreviewColumn';
import { useCardKeys } from './cardShortcuts';
import { approveBlocker, editorStatus, isApproved } from './cardStatus';
import type { Card, CardStage } from './cardStatus';
import { draftFrom } from './mappedDraft';
import type { MappedDraft } from './mappedDraft';
import type { Notice } from './StatusMessage';

export type DetailProps = {
  card: Card;
  mapping: Mapping;
  /** The note type's newest structure, when it is not this card's. */
  newest: Mapping | null;
  /** -1 when a filter or search hides the open card. */
  position: number;
  count: number;
  onStep: (offset: -1 | 1) => void;
  stage: CardStage | undefined;
  shortcutsActive: boolean;
  onChange: (next: MappedWorkspace) => void;
  audioRefreshVersion: number;
  onAudioChanged: () => void;
  onDirtyChange: (dirty: boolean) => void;
};

function failureText(failure: unknown, fallback: string): string {
  return failure instanceof MappedRequestError ? failure.message : fallback;
}

/** Previous and Next: within the list, and only while no edits are unsaved. */
function stepsAllowed(position: number, count: number, dirty: boolean) {
  return {
    canPrevious: position > 0 && !dirty,
    canNext: position >= 0 && position < count - 1 && !dirty,
  };
}

/** The open card: header actions, editor, preview, and audio. */
export function CardEditor({
  card,
  mapping,
  newest,
  position,
  count,
  onStep,
  stage,
  shortcutsActive,
  onChange,
  audioRefreshVersion,
  onAudioChanged,
  onDirtyChange,
  onOpenFocus,
  editRequest,
  focusOnOpen,
  onFocused,
}: DetailProps & {
  onOpenFocus: () => void;
  editRequest: number;
  focusOnOpen: boolean;
  onFocused: () => void;
}) {
  const saved = draftFrom(mapping, card.fields);
  const [draft, setDraft] = useState<MappedDraft>(saved);
  const [included, setIncluded] = useState(card.included);
  const [message, setMessage] = useState<Notice | null>(null);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const dirty =
    JSON.stringify(draft) !== JSON.stringify(saved) ||
    included !== card.included;
  const missing = missingRequired(mapping, draft);
  const approved = isApproved(card);
  const reason = approveBlocker(dirty, included, missing, !!newest);
  const showFields = editing || dirty;
  const label = mappedCardLabel(mapping, card.fields);
  // Edits hide what the saved card's stage offers until they are saved.
  const savedStage = dirty ? undefined : stage;
  const { canPrevious, canNext } = stepsAllowed(position, count, dirty);
  // A card on an older structure shows Approve, disabled with the reason.
  const showApprove = !approved || dirty || !!newest;

  useUnsavedGuard(dirty, onDirtyChange);
  const openEditor = useEditorFocus({
    rootRef,
    headingRef,
    showFields,
    onShowFields: () => setEditing(true),
    editRequest,
    focusOnOpen,
    onFocused,
  });

  /** Runs a request that returns the saved cards; a stale revision offers a refresh. */
  async function run(
    work: () => Promise<MappedWorkspace>,
    done: Notice | null,
    fallback: string,
  ) {
    setBusy(true);
    setMessage(null);
    setConflict(false);
    try {
      onChange(await work());
      setMessage(done);
    } catch (failure) {
      if (failure instanceof WorkspaceConflictError) {
        setConflict(true);
        setMessage({
          tone: 'warning',
          text: dirty
            ? 'This card changed in another tab. Your unsaved edits are still here. Copy them before refreshing the saved card.'
            : 'This card changed in another tab. Refresh the saved card to see it.',
        });
      } else
        setMessage({ tone: 'error', text: failureText(failure, fallback) });
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(
      () =>
        updateMappedCard(card.id, {
          expectedRevision: card.revision,
          fields: draftFrom(mapping, draft),
          included,
        }),
      { tone: 'success', text: 'Saved.' },
      'Could not save. Your unsaved edits are still here.',
    );
  const approve = () =>
    run(
      () =>
        approveMappedCard(card.id, {
          expectedRevision: card.revision,
          expectedContentHash: card.contentHash,
        }),
      { tone: 'success', text: 'Approved for this exact revision.' },
      'Approval failed. Check the local server and try again.',
    );

  async function copy() {
    try {
      await navigator.clipboard.writeText(mappedCardText(mapping, card.fields));
      setMessage({ tone: 'success', text: 'Card text copied.' });
    } catch {
      setMessage({
        tone: 'error',
        text: 'Clipboard access failed. Select and copy the field text instead.',
      });
    }
  }

  useCardKeys(shortcutsActive, rootRef, headingRef, (action) => {
    if (busy) return;
    if (action === 'save' && dirty) void save();
    else if (action === 'approve' && !approved && !reason) void approve();
    else if (action === 'edit') openEditor();
    else if (action === 'previous' && canPrevious) onStep(-1);
    else if (action === 'next' && canNext) onStep(1);
  });

  return (
    <section
      ref={rootRef}
      aria-label="Card detail"
      className="review-section card-detail"
    >
      <CardHeader
        headingRef={headingRef}
        label={label}
        noteTypeName={mapping.noteTypeName}
        revision={card.revision}
        position={position}
        count={count}
        canPrevious={canPrevious}
        canNext={canNext}
        stage={stage}
        savedStage={savedStage}
        status={editorStatus(approved, dirty, included, missing.length)}
        dirty={dirty}
        busy={busy}
        showApprove={showApprove}
        approveDisabled={!!reason || busy}
        approveReason={reason}
        showEdit={!showFields}
        onStep={onStep}
        onEdit={openEditor}
        onOpenFocus={onOpenFocus}
        onApprove={() => void approve()}
        onDelete={() =>
          void run(
            () => deleteMappedCard(card.id, card.revision),
            null,
            'The card could not be deleted. Try again.',
          )
        }
      />
      <DetailNotices
        noteTypeName={mapping.noteTypeName}
        olderStructure={!!newest}
        stage={savedStage}
        dirty={dirty}
        busy={busy}
        message={message}
        conflict={conflict}
        onMove={() =>
          newest &&
          void run(
            () => moveMappedCards(mapping.id, newest.id),
            {
              tone: 'success',
              text: 'Cards moved to the newest structure. Review and approve each one again.',
            },
            'The cards could not be moved. Check that Anki is running.',
          )
        }
        onRefresh={() =>
          void run(
            getMappedCards,
            {
              tone: 'info',
              text: 'Saved card refreshed. Review the current revision before approving.',
            },
            'Could not refresh the saved card. Try again.',
          )
        }
      />
      <div className="detail-columns">
        <div className="detail-column">
          {showFields ? (
            <EditPanel
              mapping={mapping}
              draft={draft}
              included={included}
              busy={busy}
              dirty={dirty}
              onDraft={setDraft}
              onIncluded={setIncluded}
              onSave={() => void save()}
              onDiscard={() => {
                setDraft(saved);
                setIncluded(card.included);
                setMessage({ tone: 'info', text: 'Unsaved edits discarded.' });
                headingRef.current?.focus();
              }}
              onClose={() => {
                setEditing(false);
                headingRef.current?.focus();
              }}
            />
          ) : null}
          <CardPreviewColumn
            card={card}
            mapping={mapping}
            fields={draftFrom(mapping, draft)}
            live={showFields}
            copyDisabled={dirty || busy}
            onCopy={() => void copy()}
          />
        </div>
        <div className="detail-column">
          {approved && !dirty && !newest ? (
            <CardAudio
              card={card}
              onChange={onChange}
              refreshVersion={audioRefreshVersion}
              onGenerated={onAudioChanged}
            />
          ) : (
            <div className="audio-selection">
              <h3>Audio</h3>
              <p className="status">Approve this revision to unlock audio.</p>
            </div>
          )}
        </div>
      </div>
      {shortcutsActive ? (
        <p className="shortcut-help">
          Keys: ← → change card · E edit · Ctrl+S save · Ctrl+Enter approve ·
          Esc leave field
        </p>
      ) : null}
    </section>
  );
}
