import { useCallback, useEffect, useState } from 'react';
import type { LocalWebStatus } from '../../shared/local-web';
import { getLocalWebStatus } from './api';
import { AppHeader } from './AppHeader';
import { CardWorkspace } from './CardWorkspace';
import { ImportPanel } from './ImportPanel';
import { NavigationRail } from './NavigationRail';
import { NoteTypesView } from './NoteTypesView';
import { useMappedCards } from './useMappedCards';
import { MappedNotesPanel } from './MappedNotesPanel';
import { viewLabels } from './views';
import type { View } from './views';
import { SettingsView } from './SettingsView';
import { StatusMessage } from './StatusMessage';
import type { Notice } from './StatusMessage';

/** A short status for the header and the full guidance for Settings. */
function connectionNotices(
  status: LocalWebStatus | null,
  loading: boolean,
  failed: boolean,
): { chip: Notice; detail: Notice } {
  if (failed)
    return {
      chip: { tone: 'error', text: 'Local server error' },
      detail: {
        tone: 'error',
        text: 'The local server returned an invalid response.',
      },
    };
  if (loading || !status)
    return {
      chip: { tone: 'info', text: 'Checking Anki…' },
      detail: { tone: 'info', text: 'Checking the local server and Anki…' },
    };
  if (status.anki.status === 'connected') {
    const text = `Connected to Anki ${status.anki.ankiVersion} · ${status.anki.profile}`;
    return {
      chip: { tone: 'success', text },
      detail: { tone: 'success', text },
    };
  }
  return {
    chip: { tone: 'warning', text: 'Anki is unavailable' },
    detail: {
      tone: 'warning',
      text: 'Anki is unavailable. Start Anki with the supported AnkiConnect add-on, then refresh.',
    },
  };
}

/** Shown only while the saved workspace loads or when loading failed. */
function WorkspaceStatus({
  loaded,
  failed,
  onRetry,
}: {
  loaded: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  if (failed)
    return (
      <p role="alert" className="status error">
        Saved workspace could not be loaded. You can still preview cards.{' '}
        <button type="button" className="secondary" onClick={onRetry}>
          Retry loading saved cards
        </button>
      </p>
    );
  return loaded ? null : <p>Loading workspace…</p>;
}

export function App() {
  const [status, setStatus] = useState<LocalWebStatus | null>(null);
  const [selectedDeckId, setSelectedDeckId] = useState('');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [audioRefreshVersion, setAudioRefreshVersion] = useState(0);
  const [cardDirty, setCardDirty] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importNotice, setImportNotice] = useState<Notice | null>(null);
  // A new object on every navigation, so focus moves even within one view.
  const [navigation, setNavigation] = useState<{
    view: View;
    focusId: string | null;
  }>({ view: 'cards', focusId: null });
  const view = navigation.view;
  const mapped = useMappedCards();

  const refresh = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setStatus(await getLocalWebStatus());
      setSelectedDeckId('');
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getLocalWebStatus()
      .then((nextStatus) => {
        if (!cancelled) setStatus(nextStatus);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (navigation.focusId)
      document.getElementById(navigation.focusId)?.focus();
  }, [navigation]);

  function navigate(next: View, focusId = `${next}-view-heading`) {
    if (cardDirty) return;
    // The import notice belongs to the moment after saving.
    setImportNotice(null);
    setNavigation({ view: next, focusId });
  }
  const bumpAudio = () => setAudioRefreshVersion((value) => value + 1);

  const anki = status?.anki;
  // null while the status is unknown, so no reason blames Anki prematurely.
  const ankiConnected = loading || failed ? null : anki?.status === 'connected';
  const deckId = ankiConnected ? selectedDeckId : '';
  const { chip, detail } = connectionNotices(status, loading, failed);

  return (
    <div className="app-shell">
      <AppHeader
        title={viewLabels[view]}
        headingId={`${view}-view-heading`}
        connection={chip}
        onOpenConnection={() => navigate('settings', 'connection-heading')}
        decks={anki?.status === 'connected' ? anki.decks : null}
        selectedDeckId={selectedDeckId}
        onSelectDeck={setSelectedDeckId}
        // Not navigate(): the panel, not a view heading, takes focus.
        onImport={() => {
          if (cardDirty) return;
          setNavigation({ view: 'cards', focusId: null });
          setImportNotice(null);
          setImportOpen(true);
        }}
        navigationBlocked={cardDirty}
      />
      <ImportPanel
        open={importOpen}
        onClose={() => setImportOpen(false)}
        ankiConnected={ankiConnected}
        onMappedSaved={(_saved, count) => {
          // Reloads cards and structures: a structure saved in another tab would otherwise be missing.
          void mapped.reload();
          setImportOpen(false);
          setImportNotice({
            tone: 'success',
            text: `Saved ${count} card(s). They are in the list as To review; approve each one.`,
          });
        }}
      />
      <div className="app-body">
        <NavigationRail
          view={view}
          onNavigate={(next) => navigate(next)}
          blockedReason={
            cardDirty
              ? 'Save or discard your edits before switching views.'
              : null
          }
        />
        <main>
          <div className="view cards-view" hidden={view !== 'cards'}>
            <div className="view-notices">
              <StatusMessage notice={importNotice} />
              <WorkspaceStatus
                loaded={!!mapped.workspace}
                failed={mapped.failed}
                onRetry={() => void mapped.reload()}
              />
            </div>
            {mapped.workspace ? (
              <div className="workspace-frame">
                <CardWorkspace
                  workspace={mapped.workspace}
                  mappings={mapped.mappings}
                  onChange={mapped.setWorkspace}
                  audioRefreshVersion={audioRefreshVersion}
                  onAudioChanged={bumpAudio}
                  onDirtyChange={setCardDirty}
                  dirty={cardDirty}
                  active={view === 'cards'}
                  deckId={deckId}
                  ankiConnected={ankiConnected}
                />
              </div>
            ) : null}
          </div>

          <div className="view" hidden={view !== 'noteTypes'}>
            <NoteTypesView
              active={view === 'noteTypes'}
              ankiConnected={ankiConnected}
              onMappingsChanged={() => void mapped.reload()}
            />
          </div>

          <div className="view" hidden={view !== 'anki'}>
            <MappedNotesPanel ankiConnected={ankiConnected} />
          </div>

          <div className="view" hidden={view !== 'settings'}>
            <SettingsView
              active={view === 'settings'}
              detail={detail}
              loading={loading}
              onReconnect={() => void refresh()}
              onSpeechChanged={bumpAudio}
              onCardsCleared={() => void mapped.reload()}
              workspace={mapped.workspace}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
