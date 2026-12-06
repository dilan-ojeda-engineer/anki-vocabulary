import { useEffect, useState } from 'react';
import type {
  MappedAudioItem,
  MappedAudioPreflight,
  MappedAudioReview,
  MappedWorkspace,
} from '../../shared/mapped-cards';
import {
  generateMappedAudio,
  getMappedCards,
  MappedRequestError,
  prepareMappedAudio,
  reviewMappedAudio,
  selectMappedAudio,
  WorkspaceConflictError,
} from './api';
import type { MappedAudioChoice } from './api';
import type { Card } from './cardStatus';
import {
  AudioActions,
  BatchPreview,
  SpeechUnavailable,
} from './CardAudioParts';
import { StatusMessage } from './StatusMessage';
import type { Notice } from './StatusMessage';

const clipUrl = (key: string) => `/api/mapped-cards/audio/${key}`;

function itemAction(item: MappedAudioItem): {
  label: string;
  choice: MappedAudioChoice;
} {
  const placementIds = [item.placementId];
  if (item.state === 'complete')
    return {
      label: 'Generate replacement',
      choice: { mode: 'replacement', placementIds },
    };
  const retry = item.state === 'failed' || item.state === 'paused';
  return {
    label: retry ? 'Retry this item' : 'Generate this item',
    choice: { mode: 'explicit', placementIds },
  };
}

/** One clip: its text, where the sound goes, players, and its own action. */
function ClipItem({
  item,
  busy,
  speech,
  onInclude,
  onPrepare,
}: {
  item: MappedAudioItem;
  busy: boolean;
  speech: boolean;
  onInclude: (include: boolean) => void;
  onPrepare: (choice: MappedAudioChoice) => void;
}) {
  const action = itemAction(item);
  return (
    <li>
      <label>
        <input
          type="checkbox"
          checked={item.selected}
          disabled={busy}
          onChange={(event) => onInclude(event.target.checked)}
        />{' '}
        {item.sourceField}
        {item.audioField === item.sourceField
          ? ' (sound in this field)'
          : ` → ${item.audioField}`}
      </label>
      <p className="clip-text">{item.text}</p>
      <p className={`clip-state ${item.state}`}>
        {item.state} · {item.characterCount} characters
      </p>
      {item.error ? (
        <p role="status" className="status error">
          Audio issue: {item.error}
        </p>
      ) : null}
      {item.artifactKey ? (
        <div>
          <audio
            controls
            preload="none"
            src={clipUrl(item.artifactKey)}
            aria-label={`Current ${item.sourceField} audio`}
          />
        </div>
      ) : null}
      {item.previousKey ? (
        <div>
          <p>Previous clip — compare before replacing</p>
          <pre>{item.previousText}</pre>
          <audio
            controls
            preload="none"
            src={clipUrl(item.previousKey)}
            aria-label={`Previous ${item.sourceField} audio`}
          />
        </div>
      ) : null}
      <button
        type="button"
        className="secondary small"
        disabled={busy || !speech}
        onClick={() => onPrepare(action.choice)}
      >
        {action.label}
      </button>
    </li>
  );
}

/** The Audio panel of an approved card: choose clips, generate after a confirmed preview. */
export function CardAudio({
  card,
  onChange,
  refreshVersion,
  onGenerated,
}: {
  card: Card;
  onChange: (workspace: MappedWorkspace) => void;
  refreshVersion: number;
  onGenerated: () => void;
}) {
  const ref = {
    expectedRevision: card.revision,
    expectedContentHash: card.contentHash,
  };
  const [review, setReview] = useState<MappedAudioReview | null>(null);
  // The prepared batch waiting for Confirm, with the choice it was prepared for.
  const [pending, setPending] = useState<{
    preflight: MappedAudioPreflight;
    choice: MappedAudioChoice;
  } | null>(null);
  const [message, setMessage] = useState<Notice | null>(null);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void reviewMappedAudio(card.id, {
      expectedRevision: card.revision,
      expectedContentHash: card.contentHash,
    })
      .then((next) => {
        if (!cancelled) setReview(next);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof WorkspaceConflictError) setConflict(true);
        setMessage({
          tone: 'error',
          text: 'Audio items could not be loaded. Refresh the saved card and try again.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [card.id, card.revision, card.contentHash, refreshVersion]);

  /** Runs one audio request; a stale card offers Refresh saved card. */
  async function run(work: () => Promise<void>, fallback: string) {
    setBusy(true);
    setMessage(null);
    try {
      await work();
    } catch (error) {
      if (error instanceof WorkspaceConflictError) setConflict(true);
      setPending(null);
      setMessage({
        tone: 'error',
        text: error instanceof MappedRequestError ? error.message : fallback,
      });
    } finally {
      setBusy(false);
    }
  }

  /** Shows the new ticks at once, then saves them; the saved choice comes back with the cards. */
  const saveSelection = (placementIds: string[]) => {
    if (review)
      setReview({
        ...review,
        items: review.items.map((item) => ({
          ...item,
          selected: placementIds.includes(item.placementId),
        })),
      });
    return run(async () => {
      setPending(null);
      try {
        onChange(await selectMappedAudio(card.id, ref, placementIds));
      } catch (error) {
        // Show the ticks that are saved, not the ones that failed.
        setReview(review);
        throw error;
      }
    }, 'Audio selection could not be saved. Try again.');
  };

  const prepare = (next: MappedAudioChoice) =>
    run(async () => {
      setPending(null);
      setPending({
        preflight: await prepareMappedAudio(card.id, ref, next),
        choice: next,
      });
    }, 'Could not prepare audio. Check the speech key, free allowance, and current card revision.');

  const generate = (id: string, choice: MappedAudioChoice) =>
    run(async () => {
      setReview(await generateMappedAudio(card.id, ref, id, choice));
      setPending(null);
      setMessage({
        tone: 'info',
        text: 'Audio batch finished. Listen to each clip before sending. Failed or paused clips can be retried one by one.',
      });
      onGenerated();
    }, 'Audio request failed. Prepare again to keep finished clips and retry the rest.');

  const refreshCard = () =>
    run(async () => {
      onChange(await getMappedCards());
      setConflict(false);
      setMessage({
        tone: 'info',
        text: 'Saved card refreshed. Review its approval before choosing audio.',
      });
    }, 'Could not refresh the saved card. Try again.');

  const items = review?.items ?? [];
  const ids = (list: MappedAudioItem[]) => list.map((item) => item.placementId);
  const include = (item: MappedAudioItem, on: boolean) =>
    void saveSelection(
      ids(items.filter((entry) => (entry === item ? on : entry.selected))),
    );
  const chosen = items.filter((item) => item.selected);
  const speech = !!review?.speechConfigured;

  return (
    <div className="audio-selection" aria-labelledby="audio-selection-heading">
      <h3 id="audio-selection-heading" tabIndex={-1}>
        Audio
      </h3>
      {review ? (
        <p className="card-meta">
          Voice: {review.voiceName}. Ticked clips go to Anki; listen to each
          before sending.
        </p>
      ) : null}
      <StatusMessage notice={message} role="alert" />
      {review ? (
        <>
          <AudioActions
            busy={busy}
            speech={speech}
            allIncluded={chosen.length === items.length}
            noneIncluded={chosen.length === 0}
            onGenerateMissing={() => void prepare({ mode: 'missing' })}
            onIncludeAll={() => void saveSelection(ids(items))}
            onClear={() => void saveSelection([])}
          />
          {!speech ? <SpeechUnavailable /> : null}
          {pending ? (
            <BatchPreview
              preflight={pending.preflight}
              replacement={pending.choice.mode === 'replacement'}
              busy={busy}
              onConfirm={() =>
                void generate(pending.preflight.id, pending.choice)
              }
              onCancel={() => setPending(null)}
            />
          ) : null}
          {busy ? (
            <p role="status">
              Working on audio… Finished clips are saved one by one.
            </p>
          ) : null}
          {items.length ? (
            <ul className="audio-items compact" aria-label="Audio clips">
              {items.map((item) => (
                <ClipItem
                  key={item.placementId}
                  item={item}
                  busy={busy}
                  speech={speech}
                  onInclude={(on) => include(item, on)}
                  onPrepare={(next) => void prepare(next)}
                />
              ))}
            </ul>
          ) : (
            <p>This card has no text in a field that needs audio.</p>
          )}
          <p role="status">
            {chosen.length} of {items.length} clips included
          </p>
        </>
      ) : !message ? (
        <p>Loading audio items…</p>
      ) : null}
      {conflict ? (
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => void refreshCard()}
        >
          Refresh saved card
        </button>
      ) : null}
    </div>
  );
}
