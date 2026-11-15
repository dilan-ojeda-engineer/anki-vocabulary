import { useEffect, useRef, useState } from 'react';
import type { Workspace } from '../../shared/card-import';
import type { DeliveryItem } from '../../shared/delivery';
import { getAudioReview, getDeliveryStatus } from './api';
import { audioSignature, isApproved, summarizeAudio } from './cardStatus';
import type { AudioSummary, Card } from './cardStatus';

type Entry = AudioSummary & { signature: string };

/** Re-check only cards whose content or selection changed, or whose clips are unfinished. */
function needsReview(
  card: Card,
  entry: Entry | undefined,
  audioChanged: boolean,
) {
  if (!entry || entry.signature !== audioSignature(card)) return true;
  return (
    audioChanged &&
    (entry.unavailable ||
      (entry.selected > 0 && entry.complete < entry.selected))
  );
}

/**
 * Delivery receipts and per-card audio readiness for the card list.
 * Reads only. Each audio review is a server request, so unchanged and
 * finished cards are not asked again.
 */
export function useCardProgress(
  workspace: Workspace,
  audioVersion: number,
  deliveryVersion: number,
  /** Receipts are read again whenever the view shows, e.g. after an In Anki update. */
  visible: boolean,
) {
  const [receipts, setReceipts] = useState<DeliveryItem[]>([]);
  const [entries, setEntries] = useState<ReadonlyMap<string, Entry>>(new Map());
  const entriesRef = useRef(entries);
  const lastAudioVersion = useRef(audioVersion);
  const audioPending = useRef(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void getDeliveryStatus()
      .then((status) => {
        if (active) setReceipts(status.items);
      })
      .catch(() => {
        /* Without receipts no card shows as Sent; delivery still revalidates. */
      });
    return () => {
      active = false;
    };
  }, [deliveryVersion, visible]);

  useEffect(() => {
    if (lastAudioVersion.current !== audioVersion) {
      lastAudioVersion.current = audioVersion;
      audioPending.current = true;
    }
    let active = true;
    // Coalesce bursts (clicking several clips) into one round of reviews, which
    // queue on the server behind audio and selection requests.
    const timer = setTimeout(() => {
      const audioChanged = audioPending.current;
      audioPending.current = false;
      const targets = workspace.cards.filter(
        (card) =>
          isApproved(card) &&
          needsReview(card, entriesRef.current.get(card.id), audioChanged),
      );
      if (targets.length) void review(targets, audioChanged);
    }, 300);
    async function review(targets: Card[], audioChanged: boolean) {
      const results = await Promise.all(
        targets.map(async (card): Promise<[string, Entry]> => {
          const signature = audioSignature(card);
          try {
            const review = await getAudioReview(card.id, {
              expectedRevision: card.revision,
              expectedContentHash: card.contentHash,
            });
            return [card.id, { ...summarizeAudio(card, review), signature }];
          } catch {
            return [
              card.id,
              { selected: 0, complete: 0, unavailable: true, signature },
            ];
          }
        }),
      );
      if (!active) {
        // A newer run replaces this one; keep the audio change for it.
        if (audioChanged) audioPending.current = true;
        return;
      }
      const next = new Map(entriesRef.current);
      for (const [id, entry] of results) next.set(id, entry);
      entriesRef.current = next;
      setEntries(next);
    }
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [workspace, audioVersion]);

  // Only summaries for each card's current content count; older ones are ignored.
  const audio = new Map<string, AudioSummary>();
  for (const card of workspace.cards) {
    const entry = entries.get(card.id);
    if (entry && entry.signature === audioSignature(card))
      audio.set(card.id, entry);
  }
  return { receipts, audio };
}
