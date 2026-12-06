import type { MappedAudioPreflight } from '../../shared/mapped-cards';

/** What a confirmed generation will do; nothing is requested before Confirm. */
export function BatchPreview({
  preflight,
  replacement,
  busy,
  onConfirm,
  onCancel,
}: {
  preflight: MappedAudioPreflight;
  replacement: boolean;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="card-side" role="region" aria-label="Audio batch preview">
      <h4>Audio batch preview</h4>
      {replacement ? (
        <p>
          This requests a fresh rendition and uses allowance even when a cached
          clip exists. The previous clip is kept for comparison.
        </p>
      ) : null}
      <p>
        {preflight.clipCount} clips · voice {preflight.voiceName}
      </p>
      <p>
        {preflight.uncachedCharacters} uncached speech characters; exact cached
        clips will be reused.
      </p>
      <p>
        Provider report: {preflight.allowance.tier} · {preflight.allowance.used}{' '}
        used / {preflight.allowance.limit} limit. Usage may update after
        requests.
      </p>
      <button
        type="button"
        disabled={busy || !preflight.clipCount}
        onClick={onConfirm}
      >
        Confirm generation
      </button>
      <button
        type="button"
        className="secondary"
        disabled={busy}
        onClick={onCancel}
      >
        Cancel
      </button>
    </div>
  );
}

/** Generate all missing, Include all clips, and Clear. */
export function AudioActions({
  busy,
  speech,
  allIncluded,
  noneIncluded,
  onGenerateMissing,
  onIncludeAll,
  onClear,
}: {
  busy: boolean;
  speech: boolean;
  allIncluded: boolean;
  noneIncluded: boolean;
  onGenerateMissing: () => void;
  onIncludeAll: () => void;
  onClear: () => void;
}) {
  return (
    <div className="review-actions">
      <button
        type="button"
        className="secondary small"
        disabled={busy || !speech}
        onClick={onGenerateMissing}
      >
        Generate all missing
      </button>
      <button
        type="button"
        className="secondary small"
        disabled={busy || allIncluded}
        onClick={onIncludeAll}
      >
        Include all clips
      </button>
      <button
        type="button"
        className="secondary small"
        disabled={busy || noneIncluded}
        onClick={onClear}
      >
        Clear
      </button>
    </div>
  );
}

export function SpeechUnavailable() {
  return (
    <div role="status" className="status warning">
      <p>
        Speech generation is unavailable because this server session has no key.
        Saved clips can still play.
      </p>
      <details>
        <summary>Restore speech generation</summary>
        <p>
          Open <a href="#speech-settings-heading">Speech settings</a>, paste
          your key, and choose Validate and save key. Generation becomes
          available without restarting the server.
        </p>
      </details>
    </div>
  );
}
