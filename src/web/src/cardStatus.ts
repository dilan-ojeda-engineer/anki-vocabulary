import type { Workspace } from '../../shared/card-import';
import type { AudioReview } from '../../shared/audio-generation';
import type { DeliveryItem } from '../../shared/delivery';

export type Card = Workspace['cards'][number];
export type CardStage = 'review' | 'audio' | 'ready' | 'sent' | 'changed';
export type PlacementId = NonNullable<
  Card['audioSelection']
>['placementIds'][number];

export type AudioSummary = {
  selected: number;
  complete: number;
  /** Clips that count for this card: its selection, or every valid clip before any is chosen. */
  scope: PlacementId[];
  /** Clips in scope that still need generating (missing, stale, failed, or paused). */
  pending: PlacementId[];
  failed: number;
  /** The audio review request failed; readiness is unknown. */
  unavailable?: boolean;
};

export const emptySummary: AudioSummary = {
  selected: 0,
  complete: 0,
  scope: [],
  pending: [],
  failed: 0,
};

/** Badge colors reuse the shared status tones. */
export const stageTones: Record<CardStage, 'info' | 'warning' | 'success'> = {
  review: 'info',
  audio: 'warning',
  ready: 'success',
  sent: 'success',
  changed: 'warning',
};

export const stageLabels: Record<CardStage, string> = {
  review: 'To review',
  audio: 'Audio',
  ready: 'Ready',
  sent: 'Sent',
  changed: 'Changed after sending',
};

type Stamp = { revision: number; contentHash: string } | null;

function isCurrent(stamp: Stamp, card: Card): boolean {
  return (
    stamp?.revision === card.revision && stamp.contentHash === card.contentHash
  );
}

/** The clips chosen for the card's current revision; empty when none are chosen. */
export function currentSelection(card: Card): PlacementId[] {
  return isCurrent(card.audioSelection, card)
    ? (card.audioSelection?.placementIds ?? [])
    : [];
}

/** Approval counts only for the exact saved revision; the server checks it again. */
export function isApproved(card: Card): boolean {
  return isCurrent(card.approval, card);
}

/** Selected clips for the current revision, and how many are generated. */
export function summarizeAudio(card: Card, review: AudioReview): AudioSummary {
  const selection = currentSelection(card);
  const complete = review.items.filter(
    (item) =>
      selection.includes(item.placementId) && item.audioState === 'complete',
  ).length;
  const valid = review.items.filter((item) => item.audioState !== 'invalid');
  const inScope = selection.length
    ? valid.filter((item) => selection.includes(item.placementId))
    : valid;
  const pending = inScope.filter((item) => item.audioState !== 'complete');
  return {
    selected: selection.length,
    complete,
    scope: inScope.map((item) => item.placementId),
    pending: pending.map((item) => item.placementId),
    failed: pending.filter(
      (item) => item.audioState === 'failed' || item.audioState === 'paused',
    ).length,
  };
}

/**
 * The latest revision Anki has, or null. A completed In Anki update records the
 * card's current revision, so an updated note counts as sent again.
 */
export function sentRevision(
  card: Card,
  receipts: readonly DeliveryItem[],
): number | null {
  const revisions = receipts
    .filter(
      (receipt) =>
        receipt.id === card.id &&
        receipt.state === 'complete' &&
        receipt.intent !== 'omit',
    )
    .map((receipt) => receipt.revision);
  return revisions.length ? Math.max(...revisions) : null;
}

export function cardStage(
  card: Card,
  audio: AudioSummary | undefined,
  receipts: readonly DeliveryItem[],
): CardStage {
  // Delivered cards never go back to sending; later edits reach Anki through In Anki.
  const sent = sentRevision(card, receipts);
  if (sent !== null) return sent === card.revision ? 'sent' : 'changed';
  if (!card.included || !isApproved(card)) return 'review';
  if (!audio || !audio.selected || audio.complete < audio.selected)
    return 'audio';
  return 'ready';
}

/** Identifies the content and selection an audio summary was read for. */
export function audioSignature(card: Card): string {
  return [
    card.revision,
    card.contentHash,
    ...(card.audioSelection?.placementIds ?? []),
  ].join(':');
}

/** A short audio readiness label for the card list. */
export function audioLabel(card: Card, audio: AudioSummary | undefined) {
  if (!card.included) return 'Excluded';
  if (!isApproved(card)) return 'Audio after approval';
  if (!audio) return 'Checking audio…';
  if (audio.unavailable) return 'Audio status unavailable';
  if (!audio.selected) return 'No clips selected';
  const failed = audio.failed ? ` · ${audio.failed} failed` : '';
  return `${audio.complete}/${audio.selected} clips${failed}`;
}

export type ClipSegment = 'complete' | 'failed' | 'missing';

/** The clip bar in the card list: generated clips first, then failed, then the rest. */
export function clipSegments(
  card: Card,
  audio: AudioSummary | undefined,
): ClipSegment[] {
  if (!card.included || !isApproved(card) || !audio || audio.unavailable)
    return [];
  const complete = audio.scope.length - audio.pending.length;
  const missing = audio.pending.length - audio.failed;
  return [
    ...Array<ClipSegment>(complete).fill('complete'),
    ...Array<ClipSegment>(audio.failed).fill('failed'),
    ...Array<ClipSegment>(missing).fill('missing'),
  ];
}

export function matchesSearch(card: Card, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return Object.values(card.fields).some((value) =>
    (Array.isArray(value) ? value.join('\n') : String(value ?? ''))
      .toLowerCase()
      .includes(needle),
  );
}

export type BatchTotals = {
  review: number;
  missing: number;
  failed: number;
  ready: number;
};

/** Counts for the batch bar: cards to review, clips to generate, cards to send. */
export function batchTotals(
  cards: readonly Card[],
  stages: ReadonlyMap<string, CardStage>,
  audio: ReadonlyMap<string, AudioSummary>,
): BatchTotals {
  const totals = { review: 0, missing: 0, failed: 0, ready: 0 };
  for (const card of cards) {
    const stage = stages.get(card.id);
    if (stage === 'review') totals.review++;
    if (stage === 'ready') totals.ready++;
    const summary = audio.get(card.id);
    if (stage !== 'audio' || !summary) continue;
    totals.failed += summary.failed;
    totals.missing += summary.pending.length - summary.failed;
  }
  return totals;
}
