import { useCallback, useEffect, useState } from 'react';
import type { LocalWebStatus } from '../../shared/local-web';
import type { Workspace } from '../../shared/card-import';
import { getLocalWebStatus, getWorkspace } from './api';
import { AppHeader } from './AppHeader';
import { CardWorkspace } from './CardWorkspace';
import { DeliveryReceipts } from './DeliveryReceipts';
import { ExistingNotesPanel } from './ExistingNotesPanel';
import { ImportPanel } from './ImportPanel';
import { NavigationRail } from './NavigationRail';
import { NoteTypesView } from './NoteTypesView';
import { CardsModeSwitch } from './CardsModeSwitch';
import type { CardsMode } from './CardsModeSwitch';
import { MappedCardWorkspace } from './MappedCardWorkspace';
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
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [audioRefreshVersion, setAudioRefreshVersion] = useState(0);
  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [updateNavigationBlocked, setUpdateNavigationBlocked] = useState(false);
  const [cardDirty, setCardDirty] = useState(false);
  const [workspaceError, setWorkspaceError] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importNotice, setImportNotice] = useState<Notice | null>(null);
  // A new object on every navigation, so focus moves even within one view.
  const [navigation, setNavigation] = useState<{
    view: View;
    focusId: string | null;
  }>({ view: 'cards', focusId: null });
  const view = navigation.view;
  const mapped = useMappedCards();
  const [cardsMode, setCardsMode] = useState<CardsMode>('english-coach');

  const refresh = useCallback(async () => {
    if (updateNavigationBlocked) return;
    setLoading(true);
    setFailed(false);
    try {
      setStatus(await getLocalWebStatus());
      setSelectedDeckId('');
      setEditingDeckId(null);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [updateNavigationBlocked]);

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
    let cancelled = false;
    void getWorkspace()
      .then((data) => {
        if (!cancelled) {
          setWorkspace(data);
          setWorkspaceError(false);
        }
      })
      .catch(() => {
        if (!cancelled) setWorkspaceError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (navigation.focusId)
      document.getElementById(navigation.focusId)?.focus();
  }, [navigation]);

  async function retryWorkspace() {
    setWorkspaceError(false);
    try {
      setWorkspace(await getWorkspace());
    } catch {
      setWorkspaceError(true);
    }
  }

  const navigationBlocked = cardDirty || updateNavigationBlocked;
  function navigate(next: View, focusId = `${next}-view-heading`) {
    if (navigationBlocked) return;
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
  const noteOpenForUpdate =
    editingDeckId !== null && editingDeckId === selectedDeckId;

  return (
    <div className="app-shell">
      <AppHeader
        title={viewLabels[view]}
        headingId={`${view}-view-heading`}
        connection={chip}
        onOpenConnection={() => navigate('settings', 'connection-heading')}
        decks={anki?.status === 'connected' ? anki.decks : null}
        selectedDeckId={selectedDeckId}
        onSelectDeck={(id) => {
          setSelectedDeckId(id);
          setEditingDeckId(null);
        }}
        deckLocked={updateNavigationBlocked}
        // Not navigate(): the panel, not a view heading, takes focus.
        onImport={() => {
          if (navigationBlocked) return;
          setNavigation({ view: 'cards', focusId: null });
          setImportNotice(null);
          setImportOpen(true);
        }}
        navigationBlocked={navigationBlocked}
      />
      <ImportPanel
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onSaved={(saved, count) => {
          setWorkspace(saved);
          setImportOpen(false);
          setImportNotice({
            tone: 'success',
            text: `Saved ${count} card(s). They are in the list as To review; approve each one to unlock audio.`,
          });
          setCardsMode('english-coach');
        }}
        ankiConnected={ankiConnected}
        onMappedSaved={(saved, count) => {
          mapped.setWorkspace(saved);
          setImportOpen(false);
          setImportNotice({
            tone: 'success',
            text: `Saved ${count} mapped card(s). They are in the list as To review; approve each one.`,
          });
          setCardsMode('mapped');
        }}
      />
      <div className="app-body">
        <NavigationRail
          view={view}
          onNavigate={(next) => navigate(next)}
          blockedReason={
            navigationBlocked
              ? 'Save or discard your edits before switching views.'
              : null
          }
        />
        <main>
          <div className="view cards-view" hidden={view !== 'cards'}>
            <div className="view-notices">
              <StatusMessage notice={importNotice} />
              <WorkspaceStatus
                loaded={!!workspace}
                failed={workspaceError}
                onRetry={() => void retryWorkspace()}
              />
              <CardsModeSwitch
                available={mapped.available}
                mode={cardsMode}
                onMode={setCardsMode}
                blocked={cardDirty}
              />
              {noteOpenForUpdate ? (
                <p className="status">
                  A delivered note is open for updating in In Anki. Finish or
                  close it there to review pending cards.
                </p>
              ) : null}
            </div>
            {workspace ? (
              <div
                className="workspace-frame mode-frame"
                hidden={cardsMode === 'mapped'}
              >
                {/* Stays mounted while a note is open, so a running batch or send continues. */}
                <div className="workspace-frame" hidden={noteOpenForUpdate}>
                  <CardWorkspace
                    workspace={workspace}
                    onChange={setWorkspace}
                    audioRefreshVersion={audioRefreshVersion}
                    onAudioChanged={bumpAudio}
                    onDirtyChange={setCardDirty}
                    dirty={cardDirty}
                    active={view === 'cards' && !noteOpenForUpdate}
                    deckId={deckId}
                    ankiConnected={ankiConnected}
                  />
                </div>
              </div>
            ) : null}
            <MappedCardWorkspace
              shown={cardsMode === 'mapped'}
              workspace={mapped.workspace}
              mappings={mapped.mappings}
              onChange={mapped.setWorkspace}
              onDirtyChange={setCardDirty}
              dirty={cardDirty}
              deckId={deckId}
              ankiConnected={ankiConnected}
            />
          </div>

          <div className="view" hidden={view !== 'noteTypes'}>
            <NoteTypesView
              active={view === 'noteTypes'}
              ankiConnected={ankiConnected}
              onMappingsChanged={() => void mapped.reload()}
            />
          </div>

          <div className="view" hidden={view !== 'anki'}>
            {workspace ? (
              <ExistingNotesPanel
                key={selectedDeckId}
                ankiConnected={ankiConnected}
                workspace={workspace}
                deckId={deckId}
                onChange={setWorkspace}
                onEditing={(editing) =>
                  setEditingDeckId(editing ? selectedDeckId : null)
                }
                audioRefreshVersion={audioRefreshVersion}
                onAudioChanged={bumpAudio}
                onNavigationBlocked={setUpdateNavigationBlocked}
              />
            ) : (
              <p>Loading workspace…</p>
            )}
            <MappedNotesPanel
              available={mapped.available}
              ankiConnected={ankiConnected}
            />
            <DeliveryReceipts active={view === 'anki'} />
          </div>

          <div className="view" hidden={view !== 'settings'}>
            <SettingsView
              active={view === 'settings'}
              detail={detail}
              loading={loading}
              blocked={updateNavigationBlocked}
              onReconnect={() => void refresh()}
              onSpeechChanged={bumpAudio}
              onCardsCleared={() => void retryWorkspace()}
              workspace={workspace}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
