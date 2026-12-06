import { useEffect, useState } from 'react';
import type { ImportFormat } from '../../shared/card-import';
import type { AppInfo } from '../../shared/local-web';
import type { MappedDeliveryItem } from '../../shared/mapped-delivery';
import type { MappedWorkspace } from '../../shared/mapped-cards';
import { getAppInfo, getMappedDeliveryStatus } from './api';
import { isApproved } from './cardStatus';
import { ClearSentCards } from './ClearSentCards';
import { ConnectionSettings } from './ConnectionSettings';
import { readImportFormat, saveImportFormat } from './preferences';
import { SpeechSettings } from './SpeechSettings';
import type { Notice } from './StatusMessage';

const categories = [
  { id: 'connection-heading', label: 'Anki connection' },
  { id: 'speech-settings-heading', label: 'Speech' },
  { id: 'cards-settings-heading', label: 'Cards & review' },
  { id: 'data-settings-heading', label: 'Data & storage' },
  { id: 'shortcut-settings-heading', label: 'Keyboard shortcuts' },
  { id: 'about-heading', label: 'About' },
];

const formatLabels: Record<ImportFormat, string> = {
  paste: 'Official card text',
  json: 'JSON array',
  csv: 'CSV',
  tsv: 'TSV',
};

/** App facts and receipts, read whenever Settings is shown. */
function useSettingsData(active: boolean) {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [receipts, setReceipts] = useState<MappedDeliveryItem[] | null>(null);
  useEffect(() => {
    if (!active) return;
    let current = true;
    void getAppInfo()
      .then((value) => {
        if (current) setInfo(value);
      })
      .catch(() => {
        /* Shown as unavailable below. */
      });
    void getMappedDeliveryStatus()
      .then((value) => {
        if (current) setReceipts(value.items);
      })
      .catch(() => {
        /* Counts fall back to unknown. */
      });
    return () => {
      current = false;
    };
  }, [active]);
  return { info, receipts };
}

function CardsSettings() {
  const [format, setFormat] = useState(readImportFormat);
  return (
    <section aria-labelledby="cards-settings-heading">
      <h2 id="cards-settings-heading" tabIndex={-1}>
        Cards &amp; review
      </h2>
      <label>
        Default import format
        <select
          value={format}
          aria-describedby="default-format-help"
          onChange={(event) => {
            const next = event.target.value as ImportFormat;
            setFormat(next);
            saveImportFormat(next);
          }}
        >
          {Object.entries(formatLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <p id="default-format-help" className="card-meta">
        Each import starts with this format and still lets you change it.
      </p>
      <dl className="settings-facts">
        <dt>Note type</dt>
        <dd>
          Chosen at each import from the note types in Anki whose structure you
          saved in Note types
        </dd>
      </dl>
      <p>
        There is no default destination deck. Choose the deck in the header each
        time; sending still needs its own confirmation.
      </p>
    </section>
  );
}

function DataSettings({
  info,
  workspace,
  receipts,
  active,
  onCardsCleared,
}: {
  info: AppInfo | null;
  workspace: MappedWorkspace | null;
  receipts: MappedDeliveryItem[] | null;
  active: boolean;
  onCardsCleared: () => void;
}) {
  const cards = workspace?.cards ?? [];
  const sent = receipts
    ? new Set(
        receipts
          .filter((item) => item.state === 'complete')
          .map((item) => item.cardId),
      ).size
    : null;
  return (
    <section aria-labelledby="data-settings-heading">
      <h2 id="data-settings-heading" tabIndex={-1}>
        Data &amp; storage
      </h2>
      <dl className="settings-facts">
        <dt>Workspace folder</dt>
        <dd>{info?.dataDirectory ?? 'Unavailable'}</dd>
        <dt>Saved cards</dt>
        <dd>{workspace ? cards.length : 'Unknown'}</dd>
        <dt>Approved cards</dt>
        <dd>{workspace ? cards.filter(isApproved).length : 'Unknown'}</dd>
        <dt>Cards in Anki</dt>
        <dd>{sent ?? 'Unknown'}</dd>
      </dl>
      <p>
        Your data is saved in one database file, app.db, in this folder. Speech
        keys are stored separately with Windows encryption and are never shown
        here.
      </p>
      <ClearSentCards active={active} onCleared={onCardsCleared} />
    </section>
  );
}

function ShortcutSettings() {
  const shortcuts = [
    ['← / →', 'Previous or next card'],
    ['E', 'Edit the open card'],
    ['Ctrl+S', 'Save card changes'],
    ['Ctrl+Enter', 'Approve the open card'],
    ['Esc', 'Leave a field, or close the import panel'],
  ];
  return (
    <section aria-labelledby="shortcut-settings-heading">
      <h2 id="shortcut-settings-heading" tabIndex={-1}>
        Keyboard shortcuts
      </h2>
      <p>
        In Cards, from the card list or detail. No shortcut sends anything to
        Anki.
      </p>
      <dl className="settings-facts">
        {shortcuts.map(([keys, action]) => (
          <div key={keys}>
            <dt>
              <kbd>{keys}</kbd>
            </dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function AboutSettings({ info }: { info: AppInfo | null }) {
  return (
    <section aria-labelledby="about-heading">
      <h2 id="about-heading" tabIndex={-1}>
        About
      </h2>
      <dl className="settings-facts">
        <dt>Version</dt>
        <dd>{info?.version ?? 'Unavailable'}</dd>
      </dl>
      <p>
        Anki Vocabulary Studio runs only on this computer. It is not affiliated
        with Anki or ElevenLabs. Speech is generated with your own ElevenLabs
        account, and that plan&apos;s terms, including any attribution
        conditions for free-plan audio, apply to the clips you create.
      </p>
    </section>
  );
}

/** Settings: categories for connection, speech, cards, data, shortcuts, and About. */
export function SettingsView({
  active,
  detail,
  loading,
  onReconnect,
  onSpeechChanged,
  onCardsCleared,
  workspace,
}: {
  active: boolean;
  detail: Notice;
  loading: boolean;
  onReconnect: () => void;
  onSpeechChanged: () => void;
  onCardsCleared: () => void;
  workspace: MappedWorkspace | null;
}) {
  const { info, receipts } = useSettingsData(active);
  return (
    <>
      <nav aria-label="Settings categories" className="settings-nav">
        <ul>
          {categories.map((category) => (
            <li key={category.id}>
              <a
                href={`#${category.id}`}
                onClick={(event) => {
                  event.preventDefault();
                  const target = document.getElementById(category.id);
                  target?.scrollIntoView({ block: 'start' });
                  target?.focus({ preventScroll: true });
                }}
              >
                {category.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <ConnectionSettings
        detail={detail}
        ankiEndpoint={info?.ankiEndpoint ?? null}
        loading={loading}
        onReconnect={onReconnect}
      />
      <SpeechSettings onChanged={onSpeechChanged} />
      <CardsSettings />
      <DataSettings
        info={info}
        workspace={workspace}
        receipts={receipts}
        active={active}
        onCardsCleared={onCardsCleared}
      />
      <ShortcutSettings />
      <AboutSettings info={info} />
    </>
  );
}
