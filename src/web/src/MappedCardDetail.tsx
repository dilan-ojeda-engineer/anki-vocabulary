import { useState } from 'react';
import {
  managedFields,
  mappedCardLabel,
  missingRequired,
} from '../../shared/mapped-cards';
import type { MappedCard, MappedWorkspace } from '../../shared/mapped-cards';
import type { Mapping } from '../../shared/mappings';
import {
  approveMappedCard,
  MappedRequestError,
  moveMappedCards,
  updateMappedCard,
  WorkspaceConflictError,
} from './api';
import { roleLabels } from './mappingDraft';
import { draftFrom, fieldsFrom, isApproved, isListRole } from './mappedDraft';
import type { MappedDraft } from './mappedDraft';
import { MappedCardPreview } from './MappedCardPreview';
import { MappedAudioSection } from './MappedAudioSection';
import { DisabledReason, StatusMessage } from './StatusMessage';
import type { Notice } from './StatusMessage';

const approveReasonId = 'mapped-approve-reason';

function failureText(failure: unknown): string {
  if (failure instanceof MappedRequestError) return failure.message;
  if (failure instanceof WorkspaceConflictError)
    return 'This card changed elsewhere. Reload the page and review it again.';
  return 'The request failed. Check that Anki is running, then try again.';
}

/** Editing controls built from the mapping, in field order. */
function MappedFieldsEditor({
  mapping,
  draft,
  onDraft,
}: {
  mapping: Mapping;
  draft: MappedDraft;
  onDraft: (draft: MappedDraft) => void;
}) {
  const ignored = mapping.fields.filter((field) => field.role === 'ignored');
  return (
    <div className="mapped-fields">
      {managedFields(mapping).map((field) => {
        const list = isListRole(field.role);
        const meta = `${roleLabels[field.role]}${field.required ? ' · required' : ''}`;
        return (
          <label key={field.name} className={list ? 'wide' : undefined}>
            {field.name} <span className="card-meta">{meta}</span>
            <textarea
              rows={list ? 3 : 1}
              value={draft[field.name] ?? ''}
              onChange={(event) =>
                onDraft({ ...draft, [field.name]: event.target.value })
              }
            />
          </label>
        );
      })}
      {ignored.length ? (
        <p className="card-meta wide">
          {ignored.map((field) => field.name).join(', ')} isn’t managed by the
          app and is left empty. Editing any field clears approval.
        </p>
      ) : null}
    </div>
  );
}

/** Shown when the card's mapping is no longer the note type's newest one. */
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
        This card uses an older mapping of {noteTypeName}. Move the cards of
        that mapping to the newest one; values carry over by field name and
        approval is cleared.
      </p>
      <button type="button" disabled={busy} onClick={onMove}>
        Move cards to the newest mapping
      </button>
    </div>
  );
}

function approveReason(
  card: MappedCard,
  dirty: boolean,
  missing: string[],
): string | null {
  if (dirty) return 'Save or discard your edits first.';
  if (!card.included) return 'Include this card to approve it.';
  return missing.length ? missing.join(' ') : null;
}

/** One mapped card: fields, approval, preview, and moving to a newer mapping. */
export function MappedCardDetail({
  card,
  mapping,
  newest,
  onChange,
  onDirtyChange,
}: {
  card: MappedCard;
  mapping: Mapping;
  /** The note type's newest mapping, when it is not this card's. */
  newest: Mapping | null;
  onChange: (workspace: MappedWorkspace) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const saved = draftFrom(mapping, card.fields);
  const [draft, setDraft] = useState(saved);
  const [included, setIncluded] = useState(card.included);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  // A new saved revision replaces the draft (React's adjust-state-during-render pattern).
  const [shown, setShown] = useState(`${card.revision}:${card.mappingId}`);
  if (shown !== `${card.revision}:${card.mappingId}`) {
    setShown(`${card.revision}:${card.mappingId}`);
    setDraft(saved);
    setIncluded(card.included);
  }
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(saved) ||
    included !== card.included;
  const missing = missingRequired(mapping, card.fields);

  async function run(work: () => Promise<MappedWorkspace>, done: Notice) {
    setBusy(true);
    setNotice(null);
    try {
      onChange(await work());
      onDirtyChange(false);
      setNotice(done);
    } catch (failure) {
      setNotice({ tone: 'error', text: failureText(failure) });
    } finally {
      setBusy(false);
    }
  }

  const edit = (next: MappedDraft, nextIncluded = included) => {
    setDraft(next);
    setIncluded(nextIncluded);
    onDirtyChange(
      JSON.stringify(next) !== JSON.stringify(saved) ||
        nextIncluded !== card.included,
    );
  };
  const reason = approveReason(card, dirty, missing);
  const approved = isApproved(card);

  return (
    <section className="card-detail" aria-labelledby="mapped-card-heading">
      <div className="section-heading">
        <div>
          <h2 id="mapped-card-heading">
            {mappedCardLabel(mapping, card.fields)}
          </h2>
          <p className="card-meta">
            {mapping.noteTypeName} · revision {card.revision}
          </p>
        </div>
        <span className={`stage-badge ${approved ? 'success' : ''}`}>
          {approved ? `Approved revision ${card.revision}` : 'Needs approval'}
        </span>
      </div>
      {newest ? (
        <MoveNotice
          noteTypeName={mapping.noteTypeName}
          busy={busy}
          onMove={() =>
            void run(() => moveMappedCards(mapping.id, newest.id), {
              tone: 'success',
              text: 'Cards moved to the newest mapping. Review and approve each one again.',
            })
          }
        />
      ) : null}
      <StatusMessage notice={notice} />
      <MappedFieldsEditor mapping={mapping} draft={draft} onDraft={edit} />

      <label>
        <input
          type="checkbox"
          checked={included}
          onChange={(event) => edit(draft, event.target.checked)}
        />
        Include this card
      </label>
      <div className="review-actions">
        <button
          type="button"
          disabled={busy || !dirty}
          onClick={() =>
            void run(
              () =>
                updateMappedCard(card.id, {
                  expectedRevision: card.revision,
                  fields: fieldsFrom(mapping, draft),
                  included,
                }),
              {
                tone: 'info',
                text: 'Saved. Approve this revision when it is ready.',
              },
            )
          }
        >
          Save changes
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy || !dirty}
          onClick={() => edit(saved, card.included)}
        >
          Discard edits
        </button>
        <button
          type="button"
          disabled={busy || approved || !!reason || !!newest}
          aria-describedby={reason ? approveReasonId : undefined}
          onClick={() =>
            void run(
              () =>
                approveMappedCard(card.id, {
                  expectedRevision: card.revision,
                  expectedContentHash: card.contentHash,
                }),
              { tone: 'success', text: 'Approved for this exact revision.' },
            )
          }
        >
          Approve this revision
        </button>
      </div>
      <DisabledReason id={approveReasonId} reason={approved ? null : reason} />
      {approved && !newest ? (
        <MappedAudioSection
          key={card.revision}
          card={card}
          onChange={onChange}
        />
      ) : null}
      <MappedCardPreview
        cardId={card.id}
        revision={card.revision}
        templates={mapping.templates}
      />
    </section>
  );
}
