import type { Workspace } from '../../shared/card-import';
import type { AudioReview } from '../../shared/audio-generation';
import type { DeliveryItem } from '../../shared/delivery';

export type Card = Workspace['cards'][number];
export type CardStage = 'review' | 'audio' | 'ready' | 'sent' | 'changed';
export type AudioSummary = {
  selected: number;
  complete: number;
  /** The audio review request failed; readiness is unknown. */
  unavailable?: boolean;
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

/** Approval counts only for the exact saved revision; the server checks it again. */
export function isApproved(card: Card): boolean {
  return isCurrent(card.approval, card);
}

/** Selected clips for the current revision, and how many are generated. */
export function summarizeAudio(card: Card, review: AudioReview): AudioSummary {
  const selection = isCurrent(card.audioSelection, card)
    ? (card.audioSelection?.placementIds ?? [])
    : [];
  const complete = review.items.filter(
    (item) =>
      selection.includes(item.placementId) && item.audioState === 'complete',
  ).length;
  return { selected: selection.length, complete };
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
  return `${audio.complete}/${audio.selected} clips`;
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
