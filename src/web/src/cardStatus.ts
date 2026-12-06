import type {
  MappedAudioReview,
  MappedCard,
  MappedFields,
} from '../../shared/mapped-cards';
import type { MappedDeliveryItem } from '../../shared/mapped-delivery';

export type Card = MappedCard;
export type CardStage = 'review' | 'audio' | 'ready' | 'sent' | 'changed';

/** What approval and audio choices are checked against: the exact saved revision. */
type Revisioned = {
  revision: number;
  contentHash: string;
  approval: { revision: number; contentHash: string } | null;
};

export type AudioSummary = {
  /** Clips that will go to Anki. */
  selected: number;
  complete: number;
  /** Selected clips still to generate (missing, failed, or paused). */
  pending: string[];
  failed: number;
  /** The audio review request failed; readiness is unknown. */
  unavailable?: boolean;
};

export const emptySummary: AudioSummary = {
  selected: 0,
  complete: 0,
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

/** Approval counts only for the exact saved revision; the server checks it again. */
export function isApproved(card: Revisioned): boolean {
  return (
    card.approval?.revision === card.revision &&
    card.approval.contentHash === card.contentHash
  );
}

/** The selected clips of a card's audio review, and how many are generated. */
export function summarizeAudio(review: MappedAudioReview): AudioSummary {
  const selected = review.items.filter((item) => item.selected);
  const pending = selected.filter((item) => item.state !== 'complete');
  return {
    selected: selected.length,
    complete: selected.length - pending.length,
    pending: pending.map((item) => item.placementId),
    failed: pending.filter(
      (item) => item.state === 'failed' || item.state === 'paused',
    ).length,
  };
}

/**
 * The latest revision Anki has, or null. A complete receipt means the note is
 * in Anki (saved receipts carry no send plan, so their intent is not read). A
 * completed In Anki update records the card's current revision, so an updated
 * note counts as sent again.
 */
export function sentRevision(
  card: Card,
  receipts: readonly MappedDeliveryItem[],
): number | null {
  const revisions = receipts
    .filter(
      (receipt) => receipt.cardId === card.id && receipt.state === 'complete',
    )
    .map((receipt) => receipt.revision);
  return revisions.length ? Math.max(...revisions) : null;
}

/** Clips are optional: an approved card is ready once every selected clip is generated. */
export function cardStage(
  card: Card,
  audio: AudioSummary | undefined,
  receipts: readonly MappedDeliveryItem[],
): CardStage {
  // Delivered cards never go back to sending; later edits reach Anki through In Anki.
  const sent = sentRevision(card, receipts);
  if (sent !== null) return sent === card.revision ? 'sent' : 'changed';
  if (!card.included || !isApproved(card)) return 'review';
  if (!audio || audio.unavailable || audio.complete < audio.selected)
    return 'audio';
  return 'ready';
}

/** Identifies the content and selection an audio summary was read for. */
export function audioSignature(card: Card): string {
  return [
    card.revision,
    card.contentHash,
    ...(card.audioSelection?.placementIds ?? ['all']),
  ].join(':');
}

/** A short audio readiness label for the card list. */
export function audioLabel(card: Card, audio: AudioSummary | undefined) {
  if (!card.included) return 'Excluded';
  if (!isApproved(card)) return 'Audio after approval';
  if (!audio) return 'Checking audio…';
  if (audio.unavailable) return 'Audio status unavailable';
  if (!audio.selected) return 'No clips';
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
  const missing = audio.pending.length - audio.failed;
  return [
    ...Array<ClipSegment>(audio.complete).fill('complete'),
    ...Array<ClipSegment>(audio.failed).fill('failed'),
    ...Array<ClipSegment>(missing).fill('missing'),
  ];
}

/** Search matches any field's text or the note type's name. */
export function matchesSearch(
  fields: MappedFields,
  noteTypeName: string,
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [...Object.values(fields), noteTypeName].some((value) =>
    value.toLowerCase().includes(needle),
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

/** The badge on the open card's header. */
export function editorStatus(
  approved: boolean,
  dirty: boolean,
  included: boolean,
  missing: number,
): { label: string; tone: 'info' | 'warning' | 'success' } {
  if (!included) return { label: 'Excluded', tone: 'info' };
  if (missing) return { label: 'Needs attention', tone: 'warning' };
  if (approved && !dirty) return { label: 'Approved', tone: 'success' };
  if (dirty) return { label: 'Edited', tone: 'warning' };
  return { label: 'Needs approval', tone: 'info' };
}

/** Why Approve this revision is disabled, or null when it can run. */
export function approveBlocker(
  dirty: boolean,
  included: boolean,
  missing: readonly string[],
  olderStructure: boolean,
): string | null {
  if (dirty) return 'Save your changes first.';
  if (!included)
    return 'Open Edit fields and tick Include this card to approve it.';
  if (olderStructure) return 'Move the card to the newest structure first.';
  return missing.length ? missing.join(' ') : null;
}
