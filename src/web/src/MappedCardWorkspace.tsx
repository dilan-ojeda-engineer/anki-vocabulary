import { useState } from 'react';
import { mappedCardLabel } from '../../shared/mapped-cards';
import type { MappedCard, MappedWorkspace } from '../../shared/mapped-cards';
import type { MappedDeliveryItem } from '../../shared/mapped-delivery';
import { latestMapping } from '../../shared/mappings';
import type { Mapping } from '../../shared/mappings';
import { MappedCardDetail } from './MappedCardDetail';
import { MappedCardList } from './MappedCardList';
import { isApproved } from './mappedDraft';
import { MappedSendPanel } from './MappedSendPanel';
import { DisabledReason, StatusMessage } from './StatusMessage';
import { useMappedDelivery } from './useMappedDelivery';

const sendReasonId = 'mapped-send-reason';

/** Approved, included cards with no sent note yet. */
function readyCards(
  cards: readonly MappedCard[],
  receipts: readonly MappedDeliveryItem[],
) {
  return cards.filter(
    (card) =>
      card.included &&
      isApproved(card) &&
      !receipts.some(
        (receipt) => receipt.cardId === card.id && receipt.state === 'complete',
      ),
  );
}

function sendReason(
  dirty: boolean,
  ankiConnected: boolean | null,
  deckId: string,
  ready: number,
): string | null {
  if (dirty) return 'Save or discard your edits first.';
  if (!ankiConnected)
    return 'Anki is not running. Start Anki, then refresh it in Settings.';
  if (!deckId) return 'Choose a destination deck in the header.';
  return ready ? null : 'No approved cards are waiting to be sent.';
}

function matches(
  card: MappedCard,
  mapping: Mapping | undefined,
  needle: string,
) {
  return (
    !needle ||
    (!!mapping &&
      `${mappedCardLabel(mapping, card.fields)} ${mapping.noteTypeName}`
        .toLowerCase()
        .includes(needle))
  );
}

/** The note type's newest mapping, when it is newer than this one. */
function newerMapping(
  mappings: readonly Mapping[],
  mapping: Mapping | undefined,
): Mapping | null {
  if (!mapping) return null;
  const newest = latestMapping(
    mappings,
    mapping.ankiProfile,
    mapping.noteTypeId,
  );
  return newest && newest.id !== mapping.id ? newest : null;
}

function MappedSendBar({
  ready,
  reason,
  busy,
  error,
  onSend,
}: {
  ready: number;
  reason: string | null;
  busy: boolean;
  error: string;
  onSend: () => void;
}) {
  return (
    <div className="batch-bar" role="region" aria-label="Send mapped cards">
      <span className="batch-summary">
        {ready} approved card(s) waiting to be sent
      </span>
      <StatusMessage notice={error ? { tone: 'error', text: error } : null} />
      <div className="action-with-reason">
        <button
          type="button"
          disabled={busy || !!reason}
          aria-describedby={reason ? sendReasonId : undefined}
          onClick={onSend}
        >
          Send ready cards
        </button>
        <DisabledReason id={sendReasonId} reason={reason} />
      </div>
    </div>
  );
}

/** Cards of mapped note types: the list beside the selected card's detail, and sending. */
export function MappedCardWorkspace({
  shown,
  workspace,
  mappings,
  onChange,
  onDirtyChange,
  dirty,
  deckId,
  ankiConnected,
}: {
  shown: boolean;
  workspace: MappedWorkspace | null;
  mappings: readonly Mapping[];
  onChange: (next: MappedWorkspace) => void;
  onDirtyChange: (dirty: boolean) => void;
  dirty: boolean;
  deckId: string;
  ankiConnected: boolean | null;
}) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const delivery = useMappedDelivery(deckId);
  if (!shown || !workspace) return null;
  const mappingOf = (card: MappedCard) =>
    mappings.find((mapping) => mapping.id === card.mappingId);
  const needle = query.trim().toLowerCase();
  const visible = workspace.cards.filter((card) =>
    matches(card, mappingOf(card), needle),
  );
  const selected =
    workspace.cards.find((card) => card.id === selectedId) ??
    visible[0] ??
    workspace.cards[0];
  const mapping = selected ? mappingOf(selected) : undefined;
  const newest = newerMapping(mappings, mapping);
  const ready = readyCards(workspace.cards, delivery.receipts);
  const reason = sendReason(dirty, ankiConnected, deckId, ready.length);

  return (
    <div className="workspace-frame">
      <div className="card-workspace">
        <MappedCardList
          cards={visible}
          total={workspace.cards.length}
          mappings={mappings}
          receipts={delivery.receipts}
          query={query}
          onQuery={setQuery}
          selectedId={selected?.id ?? null}
          onSelect={setSelectedId}
          blocked={dirty}
        />
        <div className="workspace-detail">
          {selected && mapping ? (
            <MappedCardDetail
              key={selected.id}
              card={selected}
              mapping={mapping}
              newest={newest}
              onChange={onChange}
              onDirtyChange={onDirtyChange}
            />
          ) : null}
          {delivery.preview ? (
            <MappedSendPanel
              key={delivery.preview.previewId}
              preview={delivery.preview}
              onCancel={delivery.close}
              onSent={delivery.refresh}
            />
          ) : null}
          <MappedSendBar
            ready={ready.length}
            reason={reason}
            busy={delivery.busy}
            error={delivery.error}
            onSend={() => void delivery.prepare(ready)}
          />
        </div>
      </div>
    </div>
  );
}
