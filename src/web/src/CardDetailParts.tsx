import { useState } from 'react';
import type { MappedFields } from '../../shared/mapped-cards';
import { soundFields, textFields } from '../../shared/mappings';
import type { Mapping } from '../../shared/mappings';
import { focusReasonId } from './cardEditorHooks';
import type { CardStage } from './cardStatus';
import { DisabledReason, StatusMessage } from './StatusMessage';
import type { Notice } from './StatusMessage';
import type { MappedDraft } from './mappedDraft';

/** A text box per text field of the structure, in field order. */
function FieldsEditor({
  mapping,
  draft,
  busy,
  onDraft,
}: {
  mapping: Mapping;
  draft: MappedDraft;
  busy: boolean;
  onDraft: (draft: MappedDraft) => void;
}) {
  const sound = [...soundFields(mapping.fields)];
  return (
    <div className="field-list">
      {textFields(mapping).map((field) => {
        const meta = [
          field.required ? 'required' : 'optional',
          field.needsAudio ? 'needs audio' : '',
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <label key={field.name}>
            {field.name} <span className="card-meta">{meta}</span>
            <textarea
              rows={2}
              disabled={busy}
              value={draft[field.name] ?? ''}
              onChange={(event) =>
                onDraft({ ...draft, [field.name]: event.target.value })
              }
            />
          </label>
        );
      })}
      {sound.length ? (
        <p className="card-meta">
          {sound.join(', ')} {sound.length === 1 ? 'holds' : 'hold'} sound
          filled in by the app.
        </p>
      ) : null}
    </div>
  );
}

/** Edit fields: Include this card, a box per field, and Save / Discard / Close. */
export function EditPanel({
  mapping,
  draft,
  included,
  busy,
  dirty,
  onDraft,
  onIncluded,
  onSave,
  onDiscard,
  onClose,
}: {
  mapping: Mapping;
  draft: MappedDraft;
  included: boolean;
  busy: boolean;
  dirty: boolean;
  onDraft: (draft: MappedDraft) => void;
  onIncluded: (included: boolean) => void;
  onSave: () => void;
  onDiscard: () => void;
  onClose: () => void;
}) {
  return (
    <div className="edit-panel">
      <h3>Edit fields</h3>
      <label>
        <input
          type="checkbox"
          disabled={busy}
          checked={included}
          onChange={(event) => onIncluded(event.target.checked)}
        />{' '}
        Include this card
      </label>
      <FieldsEditor
        mapping={mapping}
        draft={draft}
        busy={busy}
        onDraft={onDraft}
      />
      <p className="card-meta">
        Saving creates a new revision and removes approval. Changed text also
        marks its clips as no longer current.
      </p>
      <div className="review-actions">
        <button
          type="button"
          className="small"
          disabled={!dirty || busy}
          onClick={onSave}
        >
          Save changes
        </button>
        <button
          type="button"
          className="secondary small"
          disabled={busy}
          onClick={dirty ? onDiscard : onClose}
        >
          {dirty ? 'Discard edits' : 'Close editor'}
        </button>
      </div>
    </div>
  );
}

/** The card's text fields and values, readable without Anki. */
export function FieldValues({
  mapping,
  fields,
}: {
  mapping: Mapping;
  fields: MappedFields;
}) {
  return (
    <article className="card-side">
      <h4>Fields</h4>
      <dl className="field-values">
        {textFields(mapping).map((field) => (
          <div key={field.name}>
            <dt>{field.name}</dt>
            <dd>{fields[field.name] || '—'}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

/** Shown when the card's structure is no longer the note type's newest one. */
function MoveNotice({
  noteTypeName,
  busy,
  onMove,
}: {
  noteTypeName: string;
  busy: boolean;
  onMove: () => void;
}) {
  return (
    <div className="status warning" role="status">
      <p>
        This card uses an older structure of {noteTypeName}. Move the cards of
        that structure to the newest one; values carry over by field name and
        approval is cleared.
      </p>
      <button type="button" disabled={busy} onClick={onMove}>
        Move cards to the newest structure
      </button>
    </div>
  );
}

/** Delete card, with a confirmation that says Anki is not touched. */
export function DeleteCard({
  label,
  disabled,
  onDelete,
}: {
  label: string;
  disabled: boolean;
  onDelete: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button
        type="button"
        className="danger small"
        disabled={disabled}
        onClick={() => setAsking(true)}
      >
        Delete card
      </button>
    );
  return (
    <div className="status warning" role="alertdialog" aria-label="Delete card">
      <p>
        Delete “{label}” from the app? Its text, approval, and clips are
        removed. Nothing changes in Anki; a note already sent stays there.
      </p>
      <div className="review-actions">
        <button
          type="button"
          className="danger small"
          disabled={disabled}
          onClick={() => {
            setAsking(false);
            onDelete();
          }}
        >
          Confirm delete
        </button>
        <button
          type="button"
          className="secondary small"
          onClick={() => setAsking(false)}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The next step for the card's stage; never sends anything itself. */
export function MainAction({ stage }: { stage: CardStage | undefined }) {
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

/** Previous and Next; both wait while edits are unsaved. */
export function CardNavigation({
  canPrevious,
  canNext,
  onStep,
}: {
  canPrevious: boolean;
  canNext: boolean;
  onStep: (offset: -1 | 1) => void;
}) {
  return (
    <div className="review-navigation" role="group" aria-label="Change card">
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
  );
}

/** Approve this revision, with the reason when it cannot run. */
export function ApproveAction({
  disabled,
  busy,
  reason,
  onApprove,
}: {
  disabled: boolean;
  busy: boolean;
  reason: string | null;
  onApprove: () => void;
}) {
  return (
    <div className="action-with-reason">
      <button
        type="button"
        className="small"
        disabled={disabled}
        onClick={onApprove}
      >
        Approve this revision
      </button>
      {busy ? null : reason ? (
        <DisabledReason reason={reason} />
      ) : (
        <p className="card-meta">Checks this exact revision.</p>
      )}
    </div>
  );
}

/** Notices under the header (stage is undefined while edits are unsaved): older structure, sent state, unsaved edits, results, and a stale card. */
export function DetailNotices({
  noteTypeName,
  olderStructure,
  stage,
  dirty,
  busy,
  message,
  conflict,
  onMove,
  onRefresh,
}: {
  noteTypeName: string;
  olderStructure: boolean;
  stage: CardStage | undefined;
  dirty: boolean;
  busy: boolean;
  message: Notice | null;
  conflict: boolean;
  onMove: () => void;
  onRefresh: () => void;
}) {
  return (
    <>
      {olderStructure ? (
        <MoveNotice noteTypeName={noteTypeName} busy={busy} onMove={onMove} />
      ) : null}
      <StageNotice stage={stage} />
      {dirty ? (
        <p role="status" className="status warning">
          Unsaved edits. Save or discard before changing cards.
        </p>
      ) : null}
      <DisabledReason
        id={focusReasonId}
        reason={
          dirty ? 'Save or discard your edits to open focus review.' : null
        }
      />
      <StatusMessage notice={message} />
      {conflict ? (
        <div className="review-actions">
          <button type="button" disabled={busy} onClick={onRefresh}>
            {dirty
              ? 'Refresh saved card and discard draft'
              : 'Refresh saved card'}
          </button>
        </div>
      ) : null}
    </>
  );
}
