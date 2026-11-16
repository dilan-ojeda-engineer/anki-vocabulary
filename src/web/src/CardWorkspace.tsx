import { useMemo, useState } from 'react';
import type { Workspace } from '../../shared/card-import';
import { BatchBar } from './BatchBar';
import { CardList } from './CardList';
import type { Filter } from './CardList';
import { CardReview } from './CardReview';
import { batchTotals, cardStage, matchesSearch } from './cardStatus';
import type { BatchTotals, CardStage } from './cardStatus';
import { SendPanel } from './SendPanel';
import { useBatchAudio } from './useBatchAudio';
import { useCardProgress } from './useCardProgress';
import { useDelivery } from './useDelivery';

const unsavedReason = 'Save or discard your edits first.';

function generateReason(dirty: boolean, totals: BatchTotals) {
  if (dirty) return unsavedReason;
  return totals.missing + totals.failed ? null : 'No clips need generating.';
}

function sendReason(
  dirty: boolean,
  ankiConnected: boolean | null,
  deckId: string,
  ready: number,
) {
  if (dirty) return unsavedReason;
  if (ankiConnected === false)
    return 'Anki is not running. Start Anki, then refresh it in Settings.';
  if (ankiConnected === null) return 'Checking the Anki connection…';
  if (!deckId) return 'Choose a destination deck in the header.';
  return ready ? null : 'No cards are ready to send.';
}

/** The card list beside the selected card's detail, with the batch bar and sending. */
export function CardWorkspace({
  workspace,
  onChange,
  audioRefreshVersion,
  onAudioChanged,
  onDirtyChange,
  dirty,
  active,
  deckId,
  ankiConnected,
}: {
  workspace: Workspace;
  onChange: (next: Workspace) => void;
  audioRefreshVersion: number;
  onAudioChanged: () => void;
  onDirtyChange: (dirty: boolean) => void;
  /** The open card has unsaved edits (tracked by App). */
  dirty: boolean;
  active: boolean;
  deckId: string;
  ankiConnected: boolean | null;
}) {
  const [deliveryVersion, setDeliveryVersion] = useState(0);
  const { receipts, audio } = useCardProgress(
    workspace,
    audioRefreshVersion,
    deliveryVersion,
    active,
  );
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const stages = useMemo(
    () =>
      new Map<string, CardStage>(
        workspace.cards.map((card) => [
          card.id,
          cardStage(card, audio.get(card.id), receipts),
        ]),
      ),
    [workspace, audio, receipts],
  );
  const counts: Record<Filter, number> = {
    all: workspace.cards.length,
    review: 0,
    audio: 0,
    ready: 0,
    sent: 0,
    changed: 0,
  };
  for (const stage of stages.values()) counts[stage]++;
  const visible = workspace.cards.filter(
    (card) =>
      matchesSearch(card, query) &&
      (filter === 'all' || stages.get(card.id) === filter),
  );
  // The open card stays open when a filter or search hides it, so edits never jump away.
  const selected =
    workspace.cards.find((card) => card.id === selectedId) ??
    visible[0] ??
    workspace.cards[0];
  // Remember the shown card right away (React's adjust-state-during-render pattern).
  if (selected && selected.id !== selectedId) setSelectedId(selected.id);

  const totals = batchTotals(workspace.cards, stages, audio);
  const ready = workspace.cards.filter(
    (card) => stages.get(card.id) === 'ready',
  );
  const batch = useBatchAudio({
    candidates: workspace.cards.filter(
      (card) => stages.get(card.id) === 'audio',
    ),
    cards: workspace.cards,
    audio,
    onChange,
    onAudioChanged,
  });
  const delivery = useDelivery({
    workspace,
    deckId,
    receipts,
    onSent: () => setDeliveryVersion((value) => value + 1),
  });

  return (
    <div className="card-workspace">
      <CardList
        cards={visible}
        stages={stages}
        audio={audio}
        counts={counts}
        filter={filter}
        onFilter={setFilter}
        query={query}
        onQuery={setQuery}
        selectedId={selected?.id ?? null}
        onSelect={setSelectedId}
        blocked={dirty}
      />
      <div className="workspace-detail">
        <CardReview
          workspace={workspace}
          cardId={selected?.id}
          order={visible.map((card) => card.id)}
          onSelect={setSelectedId}
          stage={selected ? stages.get(selected.id) : undefined}
          shortcutsActive={active}
          onChange={onChange}
          audioRefreshVersion={audioRefreshVersion}
          onAudioChanged={onAudioChanged}
          onDirtyChange={onDirtyChange}
        />
        <SendPanel delivery={delivery} />
        <BatchBar
          totals={totals}
          batch={batch}
          generateReason={generateReason(dirty, totals)}
          sendReason={sendReason(dirty, ankiConnected, deckId, ready.length)}
          sending={delivery.busy}
          onSend={() =>
            void delivery
              .prepare(ready)
              .then(() => document.getElementById('delivery-heading')?.focus())
          }
        />
      </div>
    </div>
  );
}
