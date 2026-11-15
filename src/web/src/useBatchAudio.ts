import { useEffect, useRef, useState } from 'react';
import type { Workspace } from '../../shared/card-import';
import type {
  AudioBatchRequest,
  AudioPreflight,
} from '../../shared/audio-generation';
import { hasBlockingAudioFailure } from '../../shared/audio-generation';
import {
  AudioRequestError,
  generateAudio,
  prepareAudio,
  selectAudio,
  selectionInFlight,
  WorkspaceConflictError,
} from './api';
import { currentSelection } from './cardStatus';
import type { AudioSummary, Card } from './cardStatus';
import type { Notice } from './StatusMessage';

/**
 * At most this many cards per run. Each card holds a server preview until it
 * runs, and the server caps pending previews.
 */
const maxCardsPerRun = 50;

type Planned = {
  card: Card;
  /** Clips to include afterwards, only if the card still has none chosen then. */
  includeAfter: AudioSummary['scope'] | null;
  request: AudioBatchRequest;
  preview: AudioPreflight;
};

export type BatchPreview = {
  cards: number;
  clips: number;
  characters: number;
  allowance: AudioPreflight['allowance'];
  provider: string;
  voice: string;
  /** Cards left for a later run because of the per-run limit. */
  deferred: number;
};

/** New speech characters in a batch, counting identical text once. */
function newCharacters(planned: readonly Planned[]) {
  const unique = new Map(
    planned
      .flatMap((entry) => entry.preview.uncachedRequests)
      .map((entry) => [entry.key, entry.characterCount]),
  );
  return [...unique.values()].reduce((sum, count) => sum + count, 0);
}

function sameRevision(a: Card | undefined, b: Card) {
  return !!a && a.revision === b.revision && a.contentHash === b.contentHash;
}

type Outcome = { kind: 'done'; failed: number } | { kind: 'skipped' };

/**
 * "Generate missing and retry failed" for every approved card that needs audio.
 * Each card is prepared again right before it runs, so allowance is checked
 * then and previews never expire mid-run. Successes are kept; quota or
 * configuration problems pause the run; a card edited meanwhile is skipped.
 */
export function useBatchAudio({
  candidates,
  cards,
  audio,
  onChange,
  onAudioChanged,
}: {
  candidates: readonly Card[];
  /** All cards, read again during the run to respect the latest selection. */
  cards: readonly Card[];
  audio: ReadonlyMap<string, AudioSummary>;
  onChange: (workspace: Workspace) => void;
  onAudioChanged: () => void;
}) {
  const [planned, setPlanned] = useState<{
    entries: Planned[];
    deferred: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const stopRequested = useRef(false);
  const latest = useRef(cards);
  useEffect(() => {
    latest.current = cards;
  }, [cards]);

  // A plan is shown only while every planned card is unchanged and still needs audio.
  const current =
    planned &&
    planned.entries.every((entry) =>
      sameRevision(
        candidates.find((card) => card.id === entry.card.id),
        entry.card,
      ),
    )
      ? planned
      : null;
  const preview: BatchPreview | null = current?.entries.length
    ? {
        cards: current.entries.length,
        clips: current.entries.reduce((sum, e) => sum + e.preview.clipCount, 0),
        characters: newCharacters(current.entries),
        allowance: current.entries.at(-1)!.preview.allowance,
        provider: current.entries[0]!.preview.configuration.providerId,
        voice: current.entries[0]!.preview.voiceName,
        deferred: current.deferred,
      }
    : null;

  async function prepare() {
    setBusy(true);
    setNotice(null);
    setPlanned(null);
    try {
      const needing = candidates.filter(
        (card) => audio.get(card.id)?.pending.length,
      );
      const entries: Planned[] = [];
      for (const card of needing.slice(0, maxCardsPerRun)) {
        const summary = audio.get(card.id)!;
        const request: AudioBatchRequest = {
          expectedRevision: card.revision,
          expectedContentHash: card.contentHash,
          placementIds: summary.pending,
          mode: 'explicit',
        };
        const result = await prepareAudio(card.id, request);
        if (result.clipCount)
          entries.push({
            card,
            includeAfter: summary.selected ? null : summary.scope,
            request,
            preview: result,
          });
      }
      const allowance = entries.at(-1)?.preview.allowance;
      if (
        allowance &&
        newCharacters(entries) > allowance.limit - allowance.used
      )
        throw new AudioRequestError(
          'This batch exceeds the reported free allowance. Generate audio for fewer cards from their detail.',
        );
      if (!entries.length)
        setNotice({ tone: 'info', text: 'No clips need generating.' });
      setPlanned({
        entries,
        deferred: Math.max(0, needing.length - maxCardsPerRun),
      });
    } catch (error) {
      setNotice({
        tone: 'error',
        text:
          error instanceof AudioRequestError
            ? error.message
            : 'Could not prepare the batch. Check speech settings, the free allowance, and approvals.',
      });
    } finally {
      setBusy(false);
    }
  }

  /** Includes the clips only if the card still has none chosen for this revision. */
  async function includeIfNoneChosen(entry: Planned) {
    const now = latest.current.find((card) => card.id === entry.card.id);
    if (!entry.includeAfter?.length || !sameRevision(now, entry.card)) return;
    // Skip when the user has chosen clips, or a choice of theirs is still saving.
    if (currentSelection(now!).length || selectionInFlight(entry.card.id))
      return;
    try {
      onChange(
        await selectAudio(entry.card.id, {
          expectedRevision: entry.card.revision,
          expectedContentHash: entry.card.contentHash,
          placementIds: entry.includeAfter,
        }),
      );
    } catch {
      /* The card changed meanwhile; its clips stay for the user to choose. */
    }
  }

  async function runOne(entry: Planned): Promise<Outcome> {
    const now = latest.current.find((card) => card.id === entry.card.id);
    if (!sameRevision(now, entry.card)) return { kind: 'skipped' };
    // A fresh preview rechecks the allowance and cannot have expired.
    const fresh = await prepareAudio(entry.card.id, entry.request);
    const result = await generateAudio(entry.card.id, {
      ...entry.request,
      preflightId: fresh.id,
    });
    await includeIfNoneChosen(entry);
    if (hasBlockingAudioFailure(result, entry.request))
      throw new AudioRequestError(
        'Paused after a quota or configuration error. Completed clips are saved; nothing was sent to a paid service.',
      );
    return {
      kind: 'done',
      failed: result.items.filter(
        (item) =>
          entry.request.placementIds.includes(item.placementId) &&
          item.audioState !== 'complete',
      ).length,
    };
  }

  function summaryNotice(totals: {
    done: number;
    count: number;
    failedClips: number;
    skipped: number;
    stoppedEarly: boolean;
    deferred: number;
  }): Notice {
    const parts = [
      `Generated audio for ${totals.done} of ${totals.count} card(s).`,
    ];
    if (totals.failedClips)
      parts.push(
        `${totals.failedClips} clip(s) failed; successes are kept. Use Generate missing and retry failed again.`,
      );
    if (totals.skipped)
      parts.push(
        `${totals.skipped} card(s) skipped because they changed during the batch.`,
      );
    if (totals.stoppedEarly) parts.push('Stopped on request.');
    if (totals.deferred)
      parts.push(
        `${totals.deferred} more card(s) need audio; run the batch again.`,
      );
    parts.push('Listen to the clips before sending.');
    const clean =
      !totals.failedClips &&
      !totals.skipped &&
      !totals.stoppedEarly &&
      !totals.deferred;
    return { tone: clean ? 'success' : 'warning', text: parts.join(' ') };
  }

  async function confirm() {
    if (!current || busy) return;
    const { entries: queue, deferred } = current;
    setPlanned(null);
    setBusy(true);
    setRunning(true);
    stopRequested.current = false;
    const totals = {
      done: 0,
      count: queue.length,
      failedClips: 0,
      skipped: 0,
      stoppedEarly: false,
      deferred,
    };
    try {
      for (const [index, entry] of queue.entries()) {
        if (stopRequested.current) {
          totals.stoppedEarly = true;
          break;
        }
        setNotice({
          tone: 'info',
          text: `Generating audio for card ${index + 1} of ${queue.length}: ${String(entry.card.fields.target)}`,
        });
        try {
          const outcome = await runOne(entry);
          if (outcome.kind === 'skipped') totals.skipped++;
          else {
            totals.done++;
            totals.failedClips += outcome.failed;
          }
        } catch (error) {
          if (!(error instanceof WorkspaceConflictError)) {
            // Quota, configuration, or request problems stop the whole run.
            setNotice({
              tone: 'error',
              text: `${error instanceof AudioRequestError ? error.message : 'Audio generation stopped after a request failure.'} Audio for ${totals.done} card(s) is saved.`,
            });
            return;
          }
          totals.skipped++;
        } finally {
          onAudioChanged();
        }
      }
      setNotice(summaryNotice(totals));
    } finally {
      setBusy(false);
      setRunning(false);
    }
  }

  return {
    preview,
    busy,
    running,
    notice,
    prepare,
    confirm,
    cancel: () => setPlanned(null),
    stop: () => {
      stopRequested.current = true;
    },
  };
}

export type BatchAudio = ReturnType<typeof useBatchAudio>;
