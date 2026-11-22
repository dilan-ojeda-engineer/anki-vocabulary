import { useEffect, useState } from 'react';
import type {
  MappedAudioItem,
  MappedAudioPreflight,
  MappedAudioReview,
  MappedCard,
  MappedWorkspace,
} from '../../shared/mapped-cards';
import {
  generateMappedAudio,
  MappedRequestError,
  prepareMappedAudio,
  reviewMappedAudio,
  selectMappedAudio,
} from './api';
import { StatusMessage } from './StatusMessage';
import type { Notice, Tone } from './StatusMessage';

const stateLabels: Record<MappedAudioItem['state'], [string, Tone]> = {
  missing: ['Missing', 'warning'],
  complete: ['Ready', 'success'],
  failed: ['Failed', 'warning'],
  paused: ['Paused', 'warning'],
};

function failureText(failure: unknown) {
  return failure instanceof MappedRequestError
    ? failure.message
    : 'Audio could not be loaded or generated. Check the connection and try again.';
}

/** One clip: what it voices, where it goes, and whether it is sent. */
function ClipRow({
  item,
  numbered,
  busy,
  onInclude,
}: {
  item: MappedAudioItem;
  /** Several clips voice the same field, so each shows its entry number. */
  numbered: boolean;
  busy: boolean;
  onInclude: (include: boolean) => void;
}) {
  const [label, tone] = stateLabels[item.state];
  return (
    <li className="mapped-clip">
      <span className={`stage-badge ${tone}`}>{label}</span>
      <span className="mapped-clip-what">
        <strong>
          {item.sourceField}
          {numbered ? ` ${item.entryIndex + 1}` : ''}
        </strong>{' '}
        → {item.audioField}
        <span className="card-meta"> “{item.text}”</span>
      </span>
      {item.artifactKey ? (
        <audio
          controls
          preload="none"
          src={`/api/mapped-cards/audio/${item.artifactKey}`}
          aria-label={`Play ${item.text}`}
        />
      ) : null}
      <label>
        <input
          type="checkbox"
          checked={item.selected}
          disabled={busy}
          onChange={(event) => onInclude(event.target.checked)}
        />
        Include
      </label>
    </li>
  );
}

/** Audio for an approved mapped card: generate after a confirmed summary, choose clips to send. */
export function MappedAudioSection({
  card,
  onChange,
}: {
  card: MappedCard;
  onChange: (workspace: MappedWorkspace) => void;
}) {
  const ref = {
    expectedRevision: card.revision,
    expectedContentHash: card.contentHash,
  };
  const [review, setReview] = useState<MappedAudioReview | null>(null);
  const [preflight, setPreflight] = useState<MappedAudioPreflight | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const selection = JSON.stringify(card.audioSelection?.placementIds ?? null);

  useEffect(() => {
    let cancelled = false;
    void reviewMappedAudio(card.id, {
      expectedRevision: card.revision,
      expectedContentHash: card.contentHash,
    })
      .then((next) => {
        if (!cancelled) setReview(next);
      })
      .catch((failure: unknown) => {
        if (!cancelled)
          setNotice({ tone: 'warning', text: failureText(failure) });
      });
    return () => {
      cancelled = true;
    };
  }, [card.id, card.revision, card.contentHash, selection]);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setNotice(null);
    try {
      await work();
    } catch (failure) {
      setNotice({ tone: 'error', text: failureText(failure) });
    } finally {
      setBusy(false);
    }
  }

  const items = review?.items ?? [];
  const pending = items.filter(
    (item) => item.selected && item.state !== 'complete',
  ).length;
  const include = (item: MappedAudioItem, on: boolean) => {
    if (!review) return;
    const next = items.map((entry) =>
      entry === item ? { ...entry, selected: on } : entry,
    );
    // Shown at once; the saved selection comes back with the workspace.
    setReview({ ...review, items: next });
    void run(async () => {
      const ids = next
        .filter((entry) => entry.selected)
        .map((entry) => entry.placementId);
      onChange(await selectMappedAudio(card.id, ref, ids));
    });
  };

  return (
    <div className="mapped-audio">
      <h3>Audio</h3>
      <p className="card-meta">
        Clips come from the fields your mapping voices and go into the audio
        field that names them.
      </p>
      <StatusMessage notice={notice} />
      {items.length ? (
        <ul className="mapped-clips" aria-label="Audio clips">
          {items.map((item) => (
            <ClipRow
              key={item.placementId}
              item={item}
              numbered={
                items.filter((entry) => entry.sourceField === item.sourceField)
                  .length > 1
              }
              busy={busy}
              onInclude={(on) => include(item, on)}
            />
          ))}
        </ul>
      ) : review ? (
        <p>This card has no text in a voiced field.</p>
      ) : null}
      {preflight ? (
        <div className="status info" role="status">
          <p>
            Generate {preflight.clipCount} clip(s) with {preflight.voiceName}:{' '}
            {preflight.uncachedCharacters} new character(s); free allowance{' '}
            {preflight.allowance.used} of {preflight.allowance.limit} used.
          </p>
          <div className="review-actions">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  setReview(
                    await generateMappedAudio(card.id, ref, preflight.id),
                  );
                  setPreflight(null);
                })
              }
            >
              Confirm generation
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => setPreflight(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : pending ? (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(async () =>
              setPreflight(await prepareMappedAudio(card.id, ref)),
            )
          }
        >
          Generate {pending} missing clip(s)
        </button>
      ) : null}
    </div>
  );
}
