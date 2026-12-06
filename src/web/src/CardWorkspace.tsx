import { useMemo, useState } from 'react';
import { mappedCardLabel } from '../../shared/mapped-cards';
import type { MappedWorkspace } from '../../shared/mapped-cards';
import { latestMapping } from '../../shared/mappings';
import type { Mapping } from '../../shared/mappings';
import { BatchBar } from './BatchBar';
import { CardList } from './CardList';
import type { Filter } from './CardList';
import { CardDetail } from './CardDetail';
import { batchTotals, cardStage, matchesSearch } from './cardStatus';
import type { BatchTotals, Card, CardStage } from './cardStatus';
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

/** The note type's newest structure, when it is newer than this one. */
function newerMapping(
  mappings: readonly Mapping[],
  mapping: Mapping,
): Mapping | null {
  const newest = latestMapping(
    mappings,
    mapping.ankiProfile,
    mapping.noteTypeId,
  );
  return newest && newest.id !== mapping.id ? newest : null;
}

/** The card list beside the selected card's detail, with the batch bar and sending. */
export function CardWorkspace({
  workspace,
  mappings,
  onChange,
  audioRefreshVersion,
  onAudioChanged,
  onDirtyChange,
  dirty,
  active,
  deckId,
  ankiConnected,
}: {
  workspace: MappedWorkspace;
  /** Saved structures; a card shows only once its structure is known. */
  mappings: readonly Mapping[];
  onChange: (next: MappedWorkspace) => void;
  audioRefreshVersion: number;
  onAudioChanged: () => void;
  onDirtyChange: (dirty: boolean) => void;
  /** The open card has unsaved edits (tracked by App). */
  dirty: boolean;
  active: boolean;
  deckId: string;
  ankiConnected: boolean | null;
}) {
  const mappingOf = (card: Card) =>
    mappings.find((mapping) => mapping.id === card.mappingId);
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
      matchesSearch(card.fields, mappingOf(card)?.noteTypeName ?? '', query) &&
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
  // One send covers at most 50 cards; the rest wait for the next one.
  const ready = workspace.cards
    .filter((card) => stages.get(card.id) === 'ready')
    .slice(0, 50);
  const mapping = selected ? mappingOf(selected) : undefined;
  const order = visible.map((card) => card.id);
  const position = selected ? order.indexOf(selected.id) : -1;
  const batch = useBatchAudio({
    candidates: workspace.cards.filter(
      (card) => stages.get(card.id) === 'audio',
    ),
    cards: workspace.cards,
    audio,
    mappingOf,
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
        describe={(card) => {
          const own = mappingOf(card);
          return own
            ? {
                label: mappedCardLabel(own, card.fields),
                noteType: own.noteTypeName,
              }
            : { label: '(structure missing)', noteType: '' };
        }}
      />
      <div className="workspace-detail">
        {selected && mapping ? (
          <CardDetail
            card={selected}
            mapping={mapping}
            newest={newerMapping(mappings, mapping)}
            position={position}
            count={order.length}
            onStep={(offset) => {
              const next = order[position + offset];
              if (next) setSelectedId(next);
            }}
            stage={stages.get(selected.id)}
            shortcutsActive={active}
            onChange={onChange}
            audioRefreshVersion={audioRefreshVersion}
            onAudioChanged={onAudioChanged}
            onDirtyChange={onDirtyChange}
          />
        ) : (
          <section aria-label="Card detail">
            <h2 id="review-heading">No cards yet</h2>
            <p>
              Choose + Import cards, pick a note type, and paste cards to begin.
            </p>
          </section>
        )}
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
