import { useState } from 'react';
import { managedRoles, voicedRoles } from '../../shared/mappings';
import type { FieldRole, Mapping } from '../../shared/mappings';
import type { NoteTypeInfo } from '../../shared/note-types';
import { MappedRequestError, saveMapping } from './api';
import { draftResult, initialRows, roleLabels } from './mappingDraft';
import type { DraftRow } from './mappingDraft';
import { DisabledReason, StatusMessage } from './StatusMessage';

const roles = Object.keys(roleLabels) as FieldRole[];
const saveReasonId = 'mapping-save-reason';

/** One field: its role, whether it is required, and what an audio field voices. */
function MappingRow({
  row,
  first,
  sources,
  onChange,
}: {
  row: DraftRow;
  first: boolean;
  sources: readonly string[];
  onChange: (row: DraftRow) => void;
}) {
  const managed = row.role !== '' && managedRoles.includes(row.role);
  return (
    <tr>
      <th scope="row">{row.name}</th>
      <td>
        <select
          aria-label={`Role for ${row.name}`}
          value={row.role}
          onChange={(event) =>
            onChange({ ...row, role: event.target.value as FieldRole | '' })
          }
        >
          {row.role === '' ? <option value="">Choose a role…</option> : null}
          {roles.map((role) => (
            <option key={role} value={role}>
              {roleLabels[role]}
            </option>
          ))}
        </select>
      </td>
      <td>
        {managed ? (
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
        ) : (
          '—'
        )}
      </td>
      <td>
        {row.role === 'audio' ? (
          <select
            aria-label={`${row.name} voices`}
            value={row.source}
            onChange={(event) =>
              onChange({ ...row, source: event.target.value })
            }
          >
            <option value="">Choose a field…</option>
            {sources.map((source) => (
              <option key={source} value={source}>
                {source}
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

/** Assigns a role to each field and saves the mapping in the app, not in Anki. */
export function MappingEditor({
  noteType,
  previous,
  stale,
  onSaved,
  onCancel,
}: {
  noteType: NoteTypeInfo;
  /** The newest saved mapping, used to fill in roles by field name. */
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
  const { fields, issues } = draftResult(noteType.fields, rows);
  const sources = rows
    .filter((row) => row.role !== '' && voicedRoles.includes(row.role))
    .map((row) => row.name);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await saveMapping({
          noteTypeId: noteType.id,
          fingerprint: noteType.fingerprint,
          fields,
        }),
      );
    } catch (failure) {
      setError(
        failure instanceof MappedRequestError
          ? failure.message
          : 'The mapping could not be saved. Check that Anki is running, then try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="mapping-heading">
      <h2 id="mapping-heading">What each field means</h2>
      {stale ? (
        <StatusMessage
          notice={{
            tone: 'warning',
            text: 'This note type changed in Anki. Roles are filled in from the old mapping where field names still match. Review every row and save a new mapping version; cards using the old version stay blocked until then.',
          }}
        />
      ) : null}
      <p className="card-meta">
        The app never guesses a role from a field’s name. Every field needs one
        role. Saving changes nothing in Anki.
      </p>
      <div className="table-scroll">
        <table className="mapping-table">
          <thead>
            <tr>
              <th scope="col">Field</th>
              <th scope="col">Role</th>
              <th scope="col">Required</th>
              <th scope="col">Audio for</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <MappingRow
                key={row.name}
                row={row}
                first={index === 0}
                sources={sources}
                onChange={(next) =>
                  setRows(rows.map((item, at) => (at === index ? next : item)))
                }
              />
            ))}
          </tbody>
        </table>
      </div>
      {issues.length ? (
        <ul className="mapping-issues" aria-label="Mapping checks">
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
          {previous ? 'Save new mapping version' : 'Save mapping'}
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
