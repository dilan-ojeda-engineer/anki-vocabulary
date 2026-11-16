import type { BatchTotals } from './cardStatus';
import { DisabledReason, StatusMessage } from './StatusMessage';
import type { BatchAudio } from './useBatchAudio';

/** Counts and the two batch actions; neither sends without a later confirmation. */
export function BatchBar({
  totals,
  batch,
  generateReason,
  sendReason,
  sending,
  onSend,
}: {
  totals: BatchTotals;
  batch: BatchAudio;
  generateReason: string | null;
  sendReason: string | null;
  sending: boolean;
  onSend: () => void;
}) {
  const { preview } = batch;
  return (
    <div className="batch-bar" role="region" aria-label="Batch actions">
      {preview ? (
        <div
          className="card-side"
          role="region"
          aria-label="Batch audio preview"
        >
          <h3>Generate missing and retry failed</h3>
          <p>
            {preview.cards} card(s) · {preview.clips} clips ·{' '}
            {preview.characters} new characters
          </p>
          <p>
            {preview.provider} · {preview.voice}. Provider report:{' '}
            {preview.allowance.used} used / {preview.allowance.limit} limit (
            {preview.allowance.tier}).
          </p>
          {preview.deferred ? (
            <p>
              {preview.deferred} more card(s) need audio; they run in the next
              batch.
            </p>
          ) : null}
          <div className="review-actions">
            <button type="button" onClick={() => void batch.confirm()}>
              Confirm batch generation
            </button>
            <button type="button" className="secondary" onClick={batch.cancel}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      <div className="batch-row">
        <strong>Batch</strong>
        <p className="batch-summary">
          {totals.review} to review · {totals.missing} missing clips ·{' '}
          {totals.failed} failed · {totals.ready} ready to send
        </p>
        <div className="batch-actions">
          {batch.running ? (
            <button
              type="button"
              className="on-chrome small"
              onClick={batch.stop}
            >
              Stop after this card
            </button>
          ) : null}
          <div className="action-with-reason">
            <button
              type="button"
              className="on-chrome small"
              disabled={batch.busy || !!generateReason || !!preview}
              aria-describedby={
                generateReason ? 'batch-generate-reason' : undefined
              }
              onClick={() => void batch.prepare()}
            >
              Generate missing and retry failed
            </button>
            <DisabledReason
              id="batch-generate-reason"
              reason={
                batch.busy
                  ? null
                  : generateReason && `Generate: ${generateReason}`
              }
            />
          </div>
          <div className="action-with-reason">
            <button
              type="button"
              className="inverse small"
              disabled={sending || !!sendReason}
              aria-describedby={sendReason ? 'batch-send-reason' : undefined}
              onClick={onSend}
            >
              Send ready cards
            </button>
            <DisabledReason
              id="batch-send-reason"
              reason={sending ? null : sendReason && `Send: ${sendReason}`}
            />
          </div>
        </div>
      </div>
      <StatusMessage notice={batch.notice} />
    </div>
  );
}
