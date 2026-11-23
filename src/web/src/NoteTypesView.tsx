import { useState } from 'react';
import { currentMapping, latestMapping } from '../../shared/mappings';
import type { Mapping } from '../../shared/mappings';
import type { NoteTypeInfo } from '../../shared/note-types';
import { MappingEditor } from './MappingEditor';
import { describeField } from './mappingDraft';
import { useNoteTypes } from './useNoteTypes';
import { StatusMessage } from './StatusMessage';
import type { Tone } from './StatusMessage';
import { TemplatePreview } from './TemplatePreview';

type Status = 'built-in' | 'unsupported' | 'mapped' | 'stale' | 'unmapped';

const statusLabels: Record<Status, string> = {
  'built-in': 'Built in',
  unsupported: 'Not supported',
  mapped: 'Structure saved',
  stale: 'Changed in Anki – review',
  unmapped: 'No structure yet',
};
const statusTones: Record<Status, Tone> = {
  'built-in': 'info',
  unsupported: 'warning',
  mapped: 'success',
  stale: 'warning',
  unmapped: 'info',
};
const statusNotes: Record<Status, string> = {
  'built-in':
    'English Coach note type created by this app. It uses its own built-in profile, so it has no structure to set.',
  unsupported: 'Cloze note types are not supported, so they cannot be used.',
  mapped: 'Structure saved. You can import cards for it in Cards.',
  stale:
    'This note type changed in Anki since its structure was saved. Review the structure and save it again before its cards can be approved, voiced, sent, or updated.',
  unmapped:
    'Set which fields are required and which need audio to prepare cards for it.',
};

type MappingState = { current: Mapping | null; latest: Mapping | null };

function statusOf(noteType: NoteTypeInfo, mapping: MappingState): Status {
  if (noteType.support !== 'mappable') return noteType.support;
  if (mapping.current) return 'mapped';
  return mapping.latest ? 'stale' : 'unmapped';
}

function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`stage-badge ${statusTones[status]}`}>
      {statusLabels[status]}
    </span>
  );
}

/** The settings of a current structure, in field order. */
function MappingSummary({ mapping }: { mapping: Mapping }) {
  return (
    <>
      <h3>Saved structure</h3>
      <ul>
        {mapping.fields.map((field) => (
          <li key={field.name}>
            {field.name}: {describeField(field, mapping.fields)}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Read-only details of one note type. */
function NoteTypeDetail({
  noteType,
  status,
  mapping,
  onEdit,
}: {
  noteType: NoteTypeInfo;
  status: Status;
  mapping: MappingState;
  onEdit: (() => void) | null;
}) {
  const cards = noteType.templates.length;
  return (
    <section aria-labelledby="note-type-detail-heading">
      <div className="section-heading">
        <h2 id="note-type-detail-heading">{noteType.name}</h2>
        <StatusBadge status={status} />
      </div>
      <p className="card-meta">{statusNotes[status]}</p>
      <h3>Fields in order</h3>
      <ol>
        {noteType.fields.map((field) => (
          <li key={field}>{field}</li>
        ))}
      </ol>
      <h3>Card templates</h3>
      <ul>
        {noteType.templates.map((template) => (
          <li key={template.name}>{template.name}</li>
        ))}
      </ul>
      <p>
        Up to {cards} card{cards === 1 ? '' : 's'} per note, one per template.
        Anki makes a card only when its front has content.
      </p>
      <h3>Structure fingerprint</h3>
      <p className="card-meta">
        <code title={noteType.fingerprint}>
          {noteType.fingerprint.slice(0, 16)}
        </code>{' '}
        Changes when fields or templates change; styling does not change it.
      </p>
      {mapping.current ? <MappingSummary mapping={mapping.current} /> : null}
      {onEdit ? (
        <div className="review-actions">
          <button type="button" onClick={onEdit}>
            {status === 'unmapped'
              ? 'Set up fields'
              : status === 'stale'
                ? 'Review structure'
                : 'Edit structure'}
          </button>
        </div>
      ) : null}
    </section>
  );
}

/** The note types to choose from, each with its status. */
function NoteTypeRows({
  rows,
  selectedId,
  onSelect,
}: {
  rows: readonly { noteType: NoteTypeInfo; status: Status }[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <ul className="card-rows" aria-label="Note types">
      {rows.map(({ noteType, status }) => (
        <li key={noteType.id}>
          <button
            type="button"
            className="card-row"
            aria-current={noteType.id === selectedId ? 'true' : undefined}
            onClick={() => onSelect(noteType.id)}
          >
            <span className="card-row-title">{noteType.name}</span>
            <StatusBadge status={status} />
            <span className="card-row-audio">
              {noteType.fields.length} fields · {noteType.templates.length}{' '}
              template(s)
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const unavailable = {
  tone: 'warning',
  text: 'Anki is unavailable. Start Anki, then reconnect in Settings to see its note types.',
} as const;
const readFailed = {
  tone: 'warning',
  text: 'Note types could not be read from Anki. Check that Anki is running, then reload.',
} as const;

type Row = { noteType: NoteTypeInfo; mapping: MappingState; status: Status };

/** The selected note type: details, mapping editor, and preview. */
function NoteTypePanel({ row, onSaved }: { row: Row; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const { noteType, mapping, status } = row;
  return (
    <div>
      <StatusMessage
        notice={
          saved
            ? {
                tone: 'success',
                text: 'Structure saved in the app. Nothing in Anki changed.',
              }
            : null
        }
      />
      <NoteTypeDetail
        noteType={noteType}
        status={status}
        mapping={mapping}
        onEdit={
          noteType.support === 'mappable' && !editing
            ? () => {
                setEditing(true);
                setSaved(false);
              }
            : null
        }
      />
      {editing ? (
        <MappingEditor
          noteType={noteType}
          previous={mapping.latest}
          stale={status === 'stale'}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setSaved(true);
            onSaved();
          }}
        />
      ) : null}
      {noteType.kind === 'normal' ? (
        <TemplatePreview noteType={noteType} />
      ) : null}
    </div>
  );
}

/** Lists the connected collection's note types, previews them, and maps their fields. */
export function NoteTypesView({
  active,
  ankiConnected,
  onMappingsChanged,
}: {
  active: boolean;
  /** A mapping was saved, so other views can pick it up. */
  onMappingsChanged: () => void;
  /** null while the connection is still unknown. */
  ankiConnected: boolean | null;
}) {
  const { list, mappings, failed, loading, reload } = useNoteTypes(
    active,
    ankiConnected,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  if (ankiConnected === false) return <StatusMessage notice={unavailable} />;
  const profile = list?.profile ?? '';
  const rows: Row[] = (list?.noteTypes ?? []).map((noteType) => {
    const mapping = {
      current: currentMapping(mappings, profile, noteType),
      latest: latestMapping(mappings, profile, noteType.id),
    };
    return { noteType, mapping, status: statusOf(noteType, mapping) };
  });
  const selected =
    rows.find((row) => row.noteType.id === selectedId) ?? rows[0];
  return (
    <>
      <div className="section-heading">
        <p className="card-meta">
          {list
            ? `${rows.length} note type(s) in ${profile}. Nothing here changes Anki.`
            : 'Note types in your Anki collection. Nothing here changes Anki.'}
        </p>
        <button
          type="button"
          className="secondary"
          disabled={loading || !ankiConnected}
          onClick={reload}
        >
          Reload note types
        </button>
      </div>
      <StatusMessage notice={failed ? readFailed : null} />
      {loading && !list ? <p>Loading note types…</p> : null}
      {selected ? (
        <div className="note-types">
          <NoteTypeRows
            rows={rows}
            selectedId={selected.noteType.id}
            onSelect={setSelectedId}
          />
          <NoteTypePanel
            key={selected.noteType.id}
            row={selected}
            onSaved={() => {
              reload();
              onMappingsChanged();
            }}
          />
        </div>
      ) : null}
      {list && !rows.length ? <p>This collection has no note types.</p> : null}
    </>
  );
}
