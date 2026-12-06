import type { RefObject } from 'react';
import {
  ApproveAction,
  CardNavigation,
  DeleteCard,
  MainAction,
} from './CardDetailParts';
import { stageLabels } from './cardStatus';
import type { CardStage } from './cardStatus';
import { focusReasonId } from './cardEditorHooks';

/** The open card's title, badge, and actions. */
export function CardHeader({
  headingRef,
  label,
  noteTypeName,
  revision,
  position,
  count,
  canPrevious,
  canNext,
  stage,
  savedStage,
  status,
  dirty,
  busy,
  showApprove,
  approveDisabled,
  approveReason,
  showEdit,
  onStep,
  onEdit,
  onOpenFocus,
  onApprove,
  onDelete,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  label: string;
  noteTypeName: string;
  revision: number;
  /** -1 when a filter or search hides the open card. */
  position: number;
  count: number;
  canPrevious: boolean;
  canNext: boolean;
  stage: CardStage | undefined;
  /** The saved card's stage; undefined while edits are unsaved. */
  savedStage: CardStage | undefined;
  status: { label: string; tone: string };
  dirty: boolean;
  busy: boolean;
  showApprove: boolean;
  approveDisabled: boolean;
  approveReason: string | null;
  showEdit: boolean;
  onStep: (offset: -1 | 1) => void;
  onEdit: () => void;
  onOpenFocus: () => void;
  onApprove: () => void;
  onDelete: () => void;
}) {
  const where =
    position < 0
      ? 'Hidden by the current filter'
      : `Card ${position + 1} of ${count}`;
  return (
    <div className="detail-header">
      <div className="detail-title">
        <p className="card-meta">
          {where} · {noteTypeName} · revision {revision}
          {stage ? ` · ${stageLabels[stage]}` : ''}
        </p>
        <h2 ref={headingRef} tabIndex={-1}>
          {label}
        </h2>
      </div>
      <span className={`review-status ${status.tone}`}>{status.label}</span>
      <div className="detail-actions">
        <CardNavigation
          canPrevious={canPrevious}
          canNext={canNext}
          onStep={onStep}
        />
        {showEdit ? (
          <button type="button" className="secondary small" onClick={onEdit}>
            Edit fields
          </button>
        ) : null}
        <button
          type="button"
          className="secondary small"
          disabled={dirty}
          aria-describedby={dirty ? focusReasonId : undefined}
          onClick={onOpenFocus}
        >
          Focus review
        </button>
        <MainAction stage={savedStage} />
        {showApprove ? (
          <ApproveAction
            disabled={approveDisabled}
            busy={busy}
            reason={approveReason}
            onApprove={onApprove}
          />
        ) : null}
        <DeleteCard
          label={label}
          disabled={busy || dirty}
          onDelete={onDelete}
        />
      </div>
    </div>
  );
}
