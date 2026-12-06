import { useEffect, useRef, useState } from 'react';
import type {
  MappedAudioPreflight,
  MappedAudioReview,
} from '../../shared/mapped-cards';
import {
  generateMappedAudio,
  MappedRequestError,
  prepareMappedAudio,
  WorkspaceConflictError,
} from './api';
import { mappedCardLabel } from '../../shared/mapped-cards';
import type { Mapping } from '../../shared/mappings';
import type { AudioSummary, Card } from './cardStatus';
import type { Notice } from './StatusMessage';

/**
 * At most this many cards per run. Each card holds a server preview until it
 * runs, and the server caps pending previews.
 */
const maxCardsPerRun = 50;

type Planned = {
  card: Card;
  /** The clips to generate for this card. */
  placementIds: string[];
  preview: MappedAudioPreflight;
};

export type BatchPreview = {
  cards: number;
  clips: number;
  characters: number;
  allowance: MappedAudioPreflight['allowance'];
  voice: string;
  /** Cards left for a later run because of the per-run limit. */
  deferred: number;
};

/** New speech characters in a batch; text repeated across cards counts each time, so it never undercounts. */
function newCharacters(planned: readonly Planned[]) {
  return planned.reduce(
    (sum, entry) => sum + entry.preview.uncachedCharacters,
    0,
  );
}

/** A quota or configuration problem pauses the rest of the run. */
function blocked(review: MappedAudioReview, placementIds: readonly string[]) {
  return review.items.some(
    (item) =>
      placementIds.includes(item.placementId) &&
      (item.state === 'paused' ||
        item.error === 'quota' ||
        item.error === 'configuration'),
  );
}

const refOf = (card: Card) => ({
  expectedRevision: card.revision,
  expectedContentHash: card.contentHash,
});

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
  mappingOf,
  onAudioChanged,
}: {
  candidates: readonly Card[];
  /** All cards, read again during the run to skip cards edited meanwhile. */
  cards: readonly Card[];
  audio: ReadonlyMap<string, AudioSummary>;
  mappingOf: (card: Card) => Mapping | undefined;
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

  const label = (card: Card) => {
    const mapping = mappingOf(card);
    return mapping ? mappedCardLabel(mapping, card.fields) : '(unknown)';
  };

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
        const placementIds = audio.get(card.id)!.pending;
        const result = await prepareMappedAudio(card.id, refOf(card), {
          mode: 'explicit',
          placementIds,
        });
        if (result.clipCount)
          entries.push({ card, placementIds, preview: result });
      }
      const allowance = entries.at(-1)?.preview.allowance;
      if (
        allowance &&
        newCharacters(entries) > allowance.limit - allowance.used
      )
        throw new MappedRequestError(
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
          error instanceof MappedRequestError
            ? error.message
            : 'Could not prepare the batch. Check speech settings, the free allowance, and approvals.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function runOne(entry: Planned): Promise<Outcome> {
    const now = latest.current.find((card) => card.id === entry.card.id);
    if (!sameRevision(now, entry.card)) return { kind: 'skipped' };
    // A fresh preview rechecks the allowance and cannot have expired.
    const choice = {
      mode: 'explicit' as const,
      placementIds: entry.placementIds,
    };
    const fresh = await prepareMappedAudio(
      entry.card.id,
      refOf(entry.card),
      choice,
    );
    const result = await generateMappedAudio(
      entry.card.id,
      refOf(entry.card),
      fresh.id,
      choice,
    );
    if (blocked(result, entry.placementIds))
      throw new MappedRequestError(
        'Paused after a quota or configuration error. Completed clips are saved; nothing was sent to a paid service.',
      );
    return {
      kind: 'done',
      failed: result.items.filter(
        (item) =>
          entry.placementIds.includes(item.placementId) &&
          item.state !== 'complete',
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
          text: `Generating audio for card ${index + 1} of ${queue.length}: ${label(entry.card)}`,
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
              text: `${error instanceof MappedRequestError ? error.message : 'Audio generation stopped after a request failure.'} Audio for ${totals.done} card(s) is saved.`,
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
