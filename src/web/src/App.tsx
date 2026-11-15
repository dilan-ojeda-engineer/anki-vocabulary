import { useCallback, useEffect, useState } from 'react';
import type { LocalWebStatus } from '../../shared/local-web';
import type { Workspace } from '../../shared/card-import';
import { getLocalWebStatus, getWorkspace } from './api';
import { AppHeader } from './AppHeader';
import { CardReview } from './CardReview';
import { ConnectionSettings } from './ConnectionSettings';
import { DeliveryPanel } from './DeliveryPanel';
import { ExistingNotesPanel } from './ExistingNotesPanel';
import { ImportCards } from './ImportCards';
import { NavigationRail } from './NavigationRail';
import type { View } from './NavigationRail';
import { QueueAudio } from './QueueAudio';
import { SpeechSettings } from './SpeechSettings';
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

function SavedCards({
  workspace,
  failed,
  onRetry,
}: {
  workspace: Workspace | null;
  failed: boolean;
  onRetry: () => void;
}) {
  return (
    <>
      {failed ? (
        <p role="alert" className="status error">
          Saved workspace could not be loaded. You can still preview cards.{' '}
          <button type="button" className="secondary" onClick={onRetry}>
            Retry loading saved cards
          </button>
        </p>
      ) : null}
      <section aria-labelledby="saved-heading">
        <h2 id="saved-heading">Saved pending cards</h2>
        <p>
          {workspace
            ? `${workspace.cards.length} card(s) saved locally`
            : failed
              ? 'Saved cards are unavailable.'
              : 'Loading workspace…'}
        </p>
        <ul>
          {workspace?.cards.map((card) => (
            <li key={card.id}>{String(card.fields.target)}</li>
          ))}
        </ul>
      </section>
    </>
  );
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
  // A new object on every navigation, so focus moves even within one view.
  const [navigation, setNavigation] = useState<{
    view: View;
    focusId: string | null;
  }>({ view: 'cards', focusId: null });
  const view = navigation.view;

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
    if (!navigationBlocked) setNavigation({ view: next, focusId });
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
        connection={chip}
        onOpenConnection={() => navigate('settings', 'connection-heading')}
        decks={anki?.status === 'connected' ? anki.decks : null}
        selectedDeckId={selectedDeckId}
        onSelectDeck={(id) => {
          setSelectedDeckId(id);
          setEditingDeckId(null);
        }}
        deckLocked={updateNavigationBlocked}
        onImport={() => navigate('cards', 'import-heading')}
        navigationBlocked={navigationBlocked}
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
          <div className="view" hidden={view !== 'cards'}>
            <h1 id="cards-view-heading" tabIndex={-1}>
              Cards
            </h1>
            <ImportCards onSaved={setWorkspace} />
            <SavedCards
              workspace={workspace}
              failed={workspaceError}
              onRetry={() => void retryWorkspace()}
            />
            {workspace ? (
              <>
                <QueueAudio workspace={workspace} onUpdated={bumpAudio} />
                {noteOpenForUpdate ? (
                  <p className="status">
                    A delivered note is open for updating in In Anki. Finish or
                    close it there to review pending cards.
                  </p>
                ) : (
                  <CardReview
                    workspace={workspace}
                    onChange={setWorkspace}
                    audioRefreshVersion={audioRefreshVersion}
                    onAudioChanged={bumpAudio}
                    onDirtyChange={setCardDirty}
                  />
                )}
                <DeliveryPanel
                  workspace={workspace}
                  ankiConnected={ankiConnected}
                  deckId={deckId}
                />
              </>
            ) : null}
          </div>

          <div className="view" hidden={view !== 'anki'}>
            <h1 id="anki-view-heading" tabIndex={-1}>
              In Anki
            </h1>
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
          </div>

          <div className="view" hidden={view !== 'settings'}>
            <h1 id="settings-view-heading" tabIndex={-1}>
              Settings
            </h1>
            <ConnectionSettings
              detail={detail}
              loading={loading}
              blocked={updateNavigationBlocked}
              onRefresh={() => void refresh()}
            />
            <SpeechSettings onChanged={bumpAudio} />
          </div>
        </main>
      </div>
    </div>
  );
}
