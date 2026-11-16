import { useEffect, useId, useRef, useState } from 'react';
import type { Workspace } from '../../shared/card-import';
import {
  cardSides,
  cardText,
  coachFieldSchema,
  coachFields,
} from '../../shared/card-display';
import {
  approveCard,
  getWorkspace,
  updateCard,
  WorkspaceConflictError,
} from './api';
import { DisabledReason, StatusMessage } from './StatusMessage';
import type { Tone } from './StatusMessage';
import type { Notice } from './StatusMessage';
import { AudioSelection } from './AudioSelection';
import { FocusReview } from './FocusReview';
import { cardShortcut, isTyping } from './cardShortcuts';
import { isApproved, stageLabels } from './cardStatus';
import type { CardStage } from './cardStatus';

type Card = Workspace['cards'][number];

/** List fields as editable text, one item per line. */
function listDraftsFor(fields: Record<string, unknown>) {
  return Object.fromEntries(
    coachFields
      .filter((field) => field.kind === 'text-list')
      .map((field) => [field.key, (fields[field.key] as string[]).join('\n')]),
  );
}

export function CardReview({
  workspace,
  cardId,
  order,
  onSelect,
  stage,
  shortcutsActive = false,
  onChange,
  audioRefreshVersion,
  onAudioChanged,
  onDirtyChange,
  updateMode = false,
}: {
  workspace: Workspace;
  cardId?: string | undefined;
  /** Card ids for Previous/Next, usually the filtered list. */
  order?: readonly string[];
  onSelect?: (id: string) => void;
  stage?: CardStage | undefined;
  shortcutsActive?: boolean;
  onChange: (next: Workspace) => void;
  audioRefreshVersion: number;
  onAudioChanged?: (() => void) | undefined;
  onDirtyChange?: ((dirty: boolean) => void) | undefined;
  updateMode?: boolean;
}) {
  const [focusOnOpen, setFocusOnOpen] = useState(false);
  const [focusReview, setFocusReview] = useState(false);
  // Each request opens the card's editor once, with the cursor in its first field.
  const [editRequest, setEditRequest] = useState(0);
  const card =
    workspace.cards.find((item) => item.id === cardId) ?? workspace.cards[0];
  if (!card)
    return (
      <section aria-label="Card detail">
        <h2 id="review-heading">No cards yet</h2>
        <p>Import a card to begin individual review.</p>
      </section>
    );
  const ids = order ?? workspace.cards.map((item) => item.id);
  const position = ids.indexOf(card.id);
  const step = (offset: -1 | 1) => {
    const next = ids[position + offset];
    if (!next) return;
    setFocusOnOpen(true);
    onSelect?.(next);
  };
  return (
    <>
      {!updateMode ? (
        <FocusReview
          open={focusReview}
          card={card}
          position={position}
          count={ids.length}
          onStep={step}
          onChange={onChange}
          onEdit={() => {
            setFocusReview(false);
            setEditRequest((value) => value + 1);
          }}
          onClose={() => setFocusReview(false)}
        />
      ) : null}
      <CardEditor
        key={`${card.id}:${card.revision}`}
        card={card}
        position={position}
        count={ids.length}
        onStep={step}
        onOpenFocus={updateMode ? undefined : () => setFocusReview(true)}
        editRequest={editRequest}
        focusOnOpen={focusOnOpen && !focusReview}
        onFocused={() => setFocusOnOpen(false)}
        stage={stage}
        shortcutsActive={shortcutsActive && !updateMode && !focusReview}
        onChange={onChange}
        audioRefreshVersion={audioRefreshVersion}
        onAudioChanged={onAudioChanged}
        onDirtyChange={onDirtyChange}
        updateMode={updateMode}
      />
    </>
  );
}

function CardEditor({
  card,
  position,
  count,
  onStep,
  onOpenFocus,
  editRequest,
  focusOnOpen,
  onFocused,
  stage,
  shortcutsActive,
  onChange,
  audioRefreshVersion,
  onAudioChanged,
  onDirtyChange,
  updateMode,
}: {
  card: Card;
  /** -1 when a filter or search hides the open card. */
  position: number;
  count: number;
  onStep: (offset: -1 | 1) => void;
  /** Opens focus review; absent in the In Anki update flow. */
  onOpenFocus?: (() => void) | undefined;
  /** A new value opens the editor with the cursor in the first field. */
  editRequest: number;
  focusOnOpen: boolean;
  onFocused: () => void;
  stage: CardStage | undefined;
  shortcutsActive: boolean;
  onChange: (next: Workspace) => void;
  audioRefreshVersion: number;
  onAudioChanged?: (() => void) | undefined;
  onDirtyChange?: ((dirty: boolean) => void) | undefined;
  updateMode: boolean;
}) {
  const [fields, setFields] = useState<Record<string, unknown>>(() =>
    structuredClone(card.fields),
  );
  const [listDrafts, setListDrafts] = useState(() =>
    listDraftsFor(card.fields),
  );
  const [included, setIncluded] = useState(card.included);
  const [message, setMessage] = useState<Notice | null>(null);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  // In Cards the fields open on request; the In Anki update flow always shows them.
  const [editing, setEditing] = useState(false);
  const focusFieldRef = useRef(false);
  const seenEditRequest = useRef(editRequest);
  const validation = coachFieldSchema.safeParse(fields);
  const dirty =
    JSON.stringify(fields) !== JSON.stringify(card.fields) ||
    JSON.stringify(listDrafts) !== JSON.stringify(listDraftsFor(card.fields)) ||
    included !== card.included;
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    // Same protection as the update flow: reloading or closing asks first.
    const protectDraft = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', protectDraft);
    return () => window.removeEventListener('beforeunload', protectDraft);
  }, [dirty]);
  const edited =
    JSON.stringify(card.fields) !== JSON.stringify(card.originalFields);
  const approved = isApproved(card);
  const status: { label: string; tone: Tone } = !validation.success
    ? { label: 'Needs attention', tone: 'warning' }
    : !included
      ? { label: 'Excluded', tone: 'info' }
      : approved && !dirty
        ? { label: 'Approved', tone: 'success' }
        : edited || dirty
          ? { label: 'Edited', tone: 'warning' }
          : { label: 'Needs approval', tone: 'info' };
  const sides = validation.success ? cardSides(validation.data) : null;
  const canSave =
    (dirty || (updateMode && !approved)) && validation.success && !busy;
  const canApprove =
    !dirty && validation.success && included && !approved && !busy;
  const canPrevious = position > 0 && !dirty;
  const canNext = position < count - 1 && !dirty;
  const rootRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Unique per editor: the Cards and In Anki editors can both be mounted.
  const headingId = useId();
  // Unsaved or invalid drafts keep the fields open.
  const showFields = updateMode || editing || dirty || !validation.success;

  function focusFirstField() {
    rootRef.current
      ?.querySelector<HTMLElement>('.field-list textarea')
      ?.focus();
  }

  /** Shows the fields if needed and puts the cursor in the first one. */
  function openEditor() {
    if (showFields) {
      focusFirstField();
      return;
    }
    focusFieldRef.current = true;
    setEditing(true);
  }

  function resetDraft() {
    setFields(structuredClone(card.fields));
    setListDrafts(listDraftsFor(card.fields));
    setIncluded(card.included);
  }

  useEffect(() => {
    if (editRequest === seenEditRequest.current) return;
    seenEditRequest.current = editRequest;
    openEditor();
  });

  // Runs after each render: once the editor is shown, put the cursor in it.
  useEffect(() => {
    if (!focusFieldRef.current || !showFields) return;
    focusFieldRef.current = false;
    focusFirstField();
  });

  function changeField(
    key: string,
    value: string,
    isList: boolean,
    nullable: boolean,
  ) {
    if (isList) setListDrafts((prior) => ({ ...prior, [key]: value }));
    setFields((prior) => ({
      ...prior,
      [key]: isList
        ? value
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
        : nullable && !value.trim()
          ? null
          : value,
    }));
  }

  async function save() {
    if (!validation.success) return;
    setBusy(true);
    setMessage(null);
    setConflict(false);
    let saved: Workspace | null = null;
    try {
      const next = await updateCard(card.id, {
        expectedRevision: card.revision,
        fields: validation.data,
        included: updateMode ? true : included,
      });
      saved = next;
      const current = next.cards.find((item) => item.id === card.id)!;
      onChange(
        updateMode
          ? await approveCard(card.id, {
              expectedRevision: current.revision,
              expectedContentHash: current.contentHash,
            })
          : next,
      );
      setListDrafts(listDraftsFor(validation.data));
      setMessage({ tone: 'success', text: 'Saved.' });
    } catch (error) {
      if (saved) onChange(saved);
      if (error instanceof WorkspaceConflictError) {
        setConflict(true);
        setMessage({
          tone: 'warning',
          text: 'This card changed in another tab. Your unsaved draft is still here. Copy it before refreshing the saved card.',
        });
      } else {
        setMessage({
          tone: 'error',
          text: 'Could not save. Your unsaved edits are still here.',
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!validation.success || dirty) return;
    try {
      await navigator.clipboard.writeText(cardText(card.fields));
      setMessage({ tone: 'success', text: 'Card text copied.' });
    } catch {
      setMessage({
        tone: 'error',
        text: 'Clipboard access failed. Select and copy the preview text instead.',
      });
    }
  }

  async function approve() {
    if (dirty || !validation.success || !included || approved) return;
    setBusy(true);
    setMessage(null);
    setConflict(false);
    try {
      onChange(
        await approveCard(card.id, {
          expectedRevision: card.revision,
          expectedContentHash: card.contentHash,
        }),
      );
      setMessage({
        tone: 'success',
        text: 'Approved for this exact revision.',
      });
    } catch (error) {
      if (error instanceof WorkspaceConflictError) {
        setConflict(true);
        setMessage({
          tone: 'warning',
          text: 'This card changed in another tab. Refresh the saved card before approving it.',
        });
      } else {
        setMessage({
          tone: 'error',
          text: 'Approval failed. Check the local server and try again.',
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function refreshConflictedCard() {
    if (busy) return;
    setBusy(true);
    try {
      onChange(await getWorkspace());
      setConflict(false);
      setMessage({
        tone: 'info',
        text: 'Saved card refreshed. Review the current revision before approving.',
      });
    } catch {
      setMessage({
        tone: 'error',
        text: 'Could not refresh the saved card. Try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function copyConflictedDraft() {
    if (!validation.success || busy) return;
    try {
      await navigator.clipboard.writeText(
        JSON.stringify({ fields: validation.data, included }, null, 2),
      );
      setMessage({
        tone: 'success',
        text: 'Unsaved draft copied as JSON. Refresh when you are ready to discard it here.',
      });
    } catch {
      setMessage({
        tone: 'error',
        text: 'Clipboard access failed. Your unsaved draft remains visible.',
      });
    }
  }

  useEffect(() => {
    if (!focusOnOpen) return;
    headingRef.current?.focus();
    onFocused();
  }, [focusOnOpen, onFocused]);

  // Re-registered each render so the handler sees current state.
  useEffect(() => {
    if (!shortcutsActive) return;
    function onKey(event: KeyboardEvent) {
      // Only from the card list or detail, so keys in Import, the header, or Send do nothing here.
      const scope = rootRef.current?.closest('.card-workspace');
      const inScope =
        event.target === document.body ||
        (event.target instanceof Node && !!scope?.contains(event.target));
      if (!inScope) return;
      const action = cardShortcut(event, isTyping(event.target));
      if (!action) return;
      if (action === 'leave-field') {
        if (rootRef.current?.contains(event.target as Node))
          headingRef.current?.focus();
        return;
      }
      event.preventDefault();
      if (action === 'save' && canSave) void save();
      else if (action === 'approve' && canApprove) void approve();
      else if (action === 'previous' && canPrevious) onStep(-1);
      else if (action === 'next' && canNext) onStep(1);
      else if (action === 'edit') openEditor();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const approveReason = busy
    ? null
    : dirty
      ? 'Save your changes first.'
      : !validation.success
        ? 'Fix the fields marked above first.'
        : !included
          ? 'Open Edit fields and tick Include this card to approve it.'
          : null;

  // Cards uses compact buttons; the In Anki update flow keeps full-size ones.
  const size = updateMode ? '' : ' small';
  const copyButton = (
    <button
      type="button"
      className={`secondary${size}`}
      disabled={dirty || !validation.success || busy}
      onClick={() => void copy()}
    >
      Copy card text
    </button>
  );

  // Built only while shown.
  const fieldEditor = showFields ? (
    <div className={updateMode ? undefined : 'edit-panel'}>
      <h3>{updateMode ? 'Fields' : 'Edit fields'}</h3>
      {!updateMode ? (
        <label>
          <input
            type="checkbox"
            disabled={busy}
            checked={included}
            onChange={(event) => setIncluded(event.target.checked)}
          />{' '}
          Include this card
        </label>
      ) : (
        <p>
          Save and continue confirms that this text is ready for audio. Nothing
          is sent to Anki yet.
        </p>
      )}
      <div className="field-list">
        {coachFields.map((field) => {
          const value = fields[field.key];
          const text = Array.isArray(value)
            ? (listDrafts[field.key] ?? '')
            : typeof value === 'string'
              ? value
              : '';
          return (
            <label key={field.key}>
              {field.label}
              <textarea
                disabled={busy}
                rows={field.kind === 'text-list' ? 5 : 2}
                value={text}
                onChange={(event) =>
                  changeField(
                    field.key,
                    event.target.value,
                    field.kind === 'text-list',
                    field.kind === 'text' && field.nullable,
                  )
                }
              />
              {field.kind === 'text-list' ? (
                <span>One item per line</span>
              ) : null}
            </label>
          );
        })}
      </div>
      {!updateMode ? (
        <p className="card-meta">
          Saving creates a new revision and removes approval. Changed text also
          marks its clips as no longer current.
        </p>
      ) : null}
      <div className="review-actions">
        <button
          type="button"
          className={updateMode ? undefined : 'small'}
          disabled={!canSave}
          onClick={() => void save()}
        >
          {updateMode ? 'Save and continue' : 'Save changes'}
        </button>
        {updateMode || dirty || !validation.success ? (
          <button
            type="button"
            className={`secondary${size}`}
            disabled={!dirty || busy}
            onClick={() => {
              resetDraft();
              setMessage({ tone: 'info', text: 'Unsaved edits discarded.' });
              // The pressed button is replaced; keep focus in the card.
              headingRef.current?.focus();
            }}
          >
            Discard edits
          </button>
        ) : (
          <button
            type="button"
            className="secondary small"
            disabled={busy}
            onClick={() => {
              setEditing(false);
              headingRef.current?.focus();
            }}
          >
            Close editor
          </button>
        )}
        {updateMode ? copyButton : null}
      </div>
    </div>
  ) : null;

  const preview = (
    <div className="card-preview">
      <div className="column-heading">
        <h3>{showFields && !updateMode ? 'Live preview' : 'Card preview'}</h3>
        {!updateMode ? copyButton : null}
      </div>
      {sides ? (
        <>
          <article className="card-side">
            <h4>Front</h4>
            <pre>{sides.front}</pre>
          </article>
          <article className="card-side">
            <h4>Back</h4>
            <pre>{sides.back}</pre>
          </article>
        </>
      ) : (
        <p className="issue">Fix the fields to restore the preview.</p>
      )}
      {!validation.success ? (
        <ul className="issue">
          {validation.error.issues.map((issue, i) => (
            <li key={i}>
              {issue.path.join('.')}: {issue.message}
            </li>
          ))}
        </ul>
      ) : null}
      <details>
        <summary>Original imported source</summary>
        <pre>{card.originalText}</pre>
      </details>
    </div>
  );

  return (
    <section
      ref={rootRef}
      {...(updateMode
        ? { 'aria-labelledby': headingId }
        : { 'aria-label': 'Card detail' })}
      className={updateMode ? 'review-section' : 'review-section card-detail'}
    >
      <div className="detail-header">
        <div className="detail-title">
          {!updateMode ? (
            <p className="card-meta">
              {position < 0
                ? 'Hidden by the current filter'
                : `Card ${position + 1} of ${count}`}{' '}
              · English Coach · revision {card.revision}
              {stage ? ` · ${stageLabels[stage]}` : ''}
            </p>
          ) : null}
          <h2 id={headingId} ref={headingRef} tabIndex={-1}>
            {updateMode ? '1. Edit card' : String(card.fields.target)}
          </h2>
        </div>
        <span className={`review-status ${status.tone}`}>{status.label}</span>
        {!updateMode ? (
          <div className="detail-actions">
            <div
              className="review-navigation"
              role="group"
              aria-label="Change card"
            >
              <button
                type="button"
                className="secondary small"
                disabled={!canPrevious}
                onClick={() => onStep(-1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="secondary small"
                disabled={!canNext}
                onClick={() => onStep(1)}
              >
                Next
              </button>
            </div>
            {!showFields ? (
              <button
                type="button"
                className="secondary small"
                onClick={openEditor}
              >
                Edit fields
              </button>
            ) : null}
            {onOpenFocus ? (
              <button
                type="button"
                className="secondary small"
                disabled={dirty}
                aria-describedby={dirty ? 'focus-review-reason' : undefined}
                onClick={onOpenFocus}
              >
                Focus review
              </button>
            ) : null}
            <MainAction stage={dirty ? undefined : stage} />
            {!approved || dirty ? (
              <div className="action-with-reason">
                <button
                  type="button"
                  className="small"
                  disabled={!canApprove}
                  onClick={() => void approve()}
                >
                  Approve this revision
                </button>
                {approveReason ? (
                  <DisabledReason reason={approveReason} />
                ) : (
                  <p className="card-meta">Checks this exact revision.</p>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      {!updateMode ? (
        <>
          <StageNotice stage={dirty ? undefined : stage} />
          {dirty ? (
            <p role="status" className="status warning">
              Unsaved edits. Save or discard before changing cards.
            </p>
          ) : null}
          <DisabledReason
            id="focus-review-reason"
            reason={
              dirty ? 'Save or discard your edits to open focus review.' : null
            }
          />
        </>
      ) : null}
      <StatusMessage notice={message} />
      {conflict ? (
        <div className="review-actions">
          {dirty ? (
            <button
              type="button"
              className="secondary"
              disabled={busy || !validation.success}
              onClick={() => void copyConflictedDraft()}
            >
              Copy unsaved draft
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => void refreshConflictedCard()}
          >
            {dirty
              ? 'Refresh saved card and discard draft'
              : 'Refresh saved card'}
          </button>
        </div>
      ) : null}
      {updateMode ? (
        <div className="review-grid">
          {fieldEditor}
          {preview}
        </div>
      ) : (
        <div className="detail-columns">
          <div className="detail-column">
            {fieldEditor}
            {preview}
          </div>
          <div className="detail-column">
            {approved && !dirty ? (
              <AudioSelection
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
      )}
      {!updateMode && shortcutsActive ? (
        <p className="shortcut-help">
          Keys: ← → change card · E edit · Ctrl+S save · Ctrl+Enter approve ·
          Esc leave field
        </p>
      ) : null}
    </section>
  );
}

/** The next step for the card's stage; never sends anything itself. */
function MainAction({ stage }: { stage: CardStage | undefined }) {
  const focus = (id: string) => document.getElementById(id)?.focus();
  if (stage === 'audio')
    return (
      <button
        type="button"
        className="small"
        onClick={() => focus('audio-selection-heading')}
      >
        Prepare audio
      </button>
    );
  if (stage === 'ready')
    return (
      <button
        type="button"
        className="small"
        onClick={() => focus('delivery-heading')}
      >
        Go to sending
      </button>
    );
  return null;
}

/** What a delivered card's state means for Anki. */
function StageNotice({ stage }: { stage: CardStage | undefined }) {
  if (stage === 'changed')
    return (
      <p className="status warning">
        Changed after sending. Anki still has the sent version; use In Anki to
        update that note.
      </p>
    );
  if (stage === 'sent')
    return <p className="status success">Sent to Anki for this revision.</p>;
  return null;
}
