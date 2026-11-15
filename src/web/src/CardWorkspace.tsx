import { useMemo, useState } from 'react';
import type { Workspace } from '../../shared/card-import';
import { CardList } from './CardList';
import type { Filter } from './CardList';
import { CardReview } from './CardReview';
import { cardStage, matchesSearch } from './cardStatus';
import type { CardStage } from './cardStatus';
import { useCardProgress } from './useCardProgress';

/** The card list beside the selected card's detail. */
export function CardWorkspace({
  workspace,
  onChange,
  audioRefreshVersion,
  onAudioChanged,
  deliveryVersion,
  onDirtyChange,
  dirty,
  active,
}: {
  workspace: Workspace;
  onChange: (next: Workspace) => void;
  audioRefreshVersion: number;
  onAudioChanged: () => void;
  deliveryVersion: number;
  onDirtyChange: (dirty: boolean) => void;
  /** The open card has unsaved edits (tracked by App). */
  dirty: boolean;
  active: boolean;
}) {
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
    </div>
  );
}
