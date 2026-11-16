import { DisabledReason, StatusMessage } from './StatusMessage';
import type { Notice } from './StatusMessage';

/** Settings → Anki connection: status, version and profile, address, and Reconnect. */
export function ConnectionSettings({
  detail,
  ankiEndpoint,
  loading,
  blocked,
  onReconnect,
}: {
  /** Status text, including the Anki version and profile when connected. */
  detail: Notice;
  ankiEndpoint: string | null;
  loading: boolean;
  blocked: boolean;
  onReconnect: () => void;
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
          onClick={onReconnect}
          disabled={loading || blocked}
        >
          {loading ? 'Reconnecting…' : 'Reconnect'}
        </button>
      </div>
      <StatusMessage notice={detail} />
      <DisabledReason
        reason={
          blocked
            ? 'Save or discard your note edits before reconnecting.'
            : null
        }
      />
      <dl className="settings-facts">
        <dt>AnkiConnect address</dt>
        <dd>{ankiEndpoint ?? 'Loading…'}</dd>
      </dl>
      <p>
        Reconnecting only reads Anki. Nothing is sent automatically afterwards;
        sending always needs its own confirmation. The address is set when the
        app starts (ANKI_CONNECT_URL) and cannot be changed here.
      </p>
    </section>
  );
}
