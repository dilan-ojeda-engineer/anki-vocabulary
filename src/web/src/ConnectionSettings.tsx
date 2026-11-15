import { DisabledReason, StatusMessage } from './StatusMessage';
import type { Notice } from './StatusMessage';

/** Settings → Anki connection: the full status and a manual refresh. */
export function ConnectionSettings({
  detail,
  loading,
  blocked,
  onRefresh,
}: {
  detail: Notice;
  loading: boolean;
  blocked: boolean;
  onRefresh: () => void;
}) {
  return (
    <section aria-labelledby="connection-heading">
      <div className="section-heading">
        <h2 id="connection-heading" tabIndex={-1}>
          Anki connection
        </h2>
        <button
          type="button"
          className="secondary"
          onClick={onRefresh}
          disabled={loading || blocked}
        >
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <StatusMessage notice={detail} />
      <DisabledReason
        reason={
          blocked ? 'Save or discard your note edits before refreshing.' : null
        }
      />
      <p>Refreshing only reads Anki. Nothing is sent automatically.</p>
    </section>
  );
}
