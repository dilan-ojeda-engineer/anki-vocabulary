import { useState } from 'react';
import { mappingIssues, soundFields } from '../../shared/mappings';
import type { Mapping, MappingField } from '../../shared/mappings';
import type { NoteTypeInfo } from '../../shared/note-types';
import { MappedRequestError, saveMapping } from './api';
import { changeRow, initialRows } from './mappingDraft';
import { DisabledReason, StatusMessage } from './StatusMessage';

const saveReasonId = 'mapping-save-reason';
const thisField = '';

/** One field: Required, Needs audio, and where its sound goes. */
function MappingRow({
  row,
  first,
  holder,
  choices,
  onChange,
}: {
  row: MappingField;
  first: boolean;
  /** The field whose sound this field holds, if any. */
  holder: string | null;
  /** Fields that can hold this field's sound. */
  choices: readonly string[];
  onChange: (row: MappingField) => void;
}) {
  if (holder)
    return (
      <tr>
        <th scope="row">{row.name}</th>
        <td>—</td>
        <td>—</td>
        <td>Holds {holder}’s sound</td>
      </tr>
    );
  return (
    <tr>
      <th scope="row">{row.name}</th>
      <td>
        <label>
          <input
            type="checkbox"
            checked={row.required}
            onChange={(event) =>
              onChange({ ...row, required: event.target.checked })
            }
          />
          Required{first ? ' (first field)' : ''}
        </label>
      </td>
      <td>
        <label>
          <input
            type="checkbox"
            checked={row.needsAudio}
            onChange={(event) =>
              onChange({ ...row, needsAudio: event.target.checked })
            }
          />
          Needs audio
        </label>
      </td>
      <td>
        {row.needsAudio ? (
          <select
            aria-label={`Sound for ${row.name} goes in`}
            value={row.soundField ?? thisField}
            onChange={(event) =>
              onChange({
                ...row,
                soundField: event.target.value || null,
              })
            }
          >
            <option value={thisField}>
              {first ? 'Choose a field…' : 'This field'}
            </option>
            {choices.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        ) : (
          '—'
        )}
      </td>
    </tr>
  );
}

/** Fields that may hold `row`'s sound: any other field that is free. */
function soundChoices(rows: readonly MappingField[], row: MappingField) {
  return rows
    .filter(
      (other) =>
        other.name !== row.name &&
        !other.required &&
        !other.needsAudio &&
        !rows.some(
          (item) =>
            item !== row && item.needsAudio && item.soundField === other.name,
        ),
    )
    .map((other) => other.name);
}

/** Sets what each field needs and saves the structure in the app, not in Anki. */
export function MappingEditor({
  noteType,
  previous,
  stale,
  onSaved,
  onCancel,
}: {
  noteType: NoteTypeInfo;
  /** The newest saved structure, used to keep settings by field name. */
  previous: Mapping | null;
  stale: boolean;
  onSaved: (mapping: Mapping) => void;
  onCancel: () => void;
}) {
  const [rows, setRows] = useState(() =>
    initialRows(noteType.fields, previous),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const issues = mappingIssues(noteType.fields, rows);
  const sound = soundFields(rows);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await saveMapping({
          noteTypeId: noteType.id,
          fingerprint: noteType.fingerprint,
          fields: rows,
        }),
      );
    } catch (failure) {
      setError(
        failure instanceof MappedRequestError
          ? failure.message
          : 'The structure could not be saved. Check that Anki is running, then try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="mapping-heading">
      <h2 id="mapping-heading">What each field needs</h2>
      {stale ? (
        <StatusMessage
          notice={{
            tone: 'warning',
            text: 'Changed in Anki – review. Settings are kept for fields whose names still match; other fields start unticked. Check every row and save a new structure version; cards using the old version stay blocked until then.',
          }}
        />
      ) : null}
      <p className="card-meta">
        Cards are checked against these settings. A field that needs audio gets
        one sound clip, in the field you choose. Saving changes nothing in Anki.
      </p>
      <div className="table-scroll">
        <table className="mapping-table">
          <thead>
            <tr>
              <th scope="col">Field</th>
              <th scope="col">Required</th>
              <th scope="col">Needs audio</th>
              <th scope="col">Sound goes in</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <MappingRow
                key={row.name}
                row={row}
                first={index === 0}
                holder={
                  sound.has(row.name)
                    ? (rows.find(
                        (item) =>
                          item.needsAudio && item.soundField === row.name,
                      )?.name ?? null)
                    : null
                }
                choices={soundChoices(rows, row)}
                onChange={(next) => setRows(changeRow(rows, index, next))}
              />
            ))}
          </tbody>
        </table>
      </div>
      {issues.length ? (
        <ul className="mapping-issues" aria-label="Structure checks">
          {issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      ) : null}
      <StatusMessage
        notice={error ? { tone: 'error', text: error } : null}
        role="alert"
      />
      <div className="review-actions">
        <button
          type="button"
          disabled={busy || issues.length > 0}
          aria-describedby={issues.length ? saveReasonId : undefined}
          onClick={() => void save()}
        >
          {previous ? 'Save new structure version' : 'Save structure'}
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <DisabledReason
        id={saveReasonId}
        reason={issues.length ? 'Fix the checks above to save.' : null}
      />
    </section>
  );
}
