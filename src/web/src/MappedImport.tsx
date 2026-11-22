import { useState } from 'react';
import type { ReactNode } from 'react';
import type { ImportPreview } from '../../shared/card-import';
import { mappedCardLabel } from '../../shared/mapped-cards';
import type { MappedFields, MappedWorkspace } from '../../shared/mapped-cards';
import type { Mapping } from '../../shared/mappings';
import {
  MappedRequestError,
  previewMappedImport,
  saveMappedImport,
} from './api';
import { ImportPreviewList } from './ImportCards';
import { DisabledReason, StatusMessage } from './StatusMessage';

function placeholder(mapping: Mapping): string {
  const example = Object.fromEntries(
    mapping.fields.flatMap((field) => {
      if (!('required' in field)) return [];
      const list = field.role === 'list' || field.role === 'example';
      return [[field.name, list ? ['…', '…'] : '…']];
    }),
  );
  return JSON.stringify([example], null, 2);
}

/** JSON keyed by the mapping's field names: preview each entry, save the valid ones. */
export function MappedImport({
  mapping,
  cardType,
  onSaved,
}: {
  mapping: Mapping;
  cardType: ReactNode;
  onSaved: (workspace: MappedWorkspace, count: number) => void;
}) {
  const [source, setSource] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  async function run(work: () => Promise<void>) {
    setWorking(true);
    setError('');
    try {
      await work();
    } catch (failure) {
      setError(
        failure instanceof MappedRequestError
          ? failure.message
          : 'The cards could not be checked or saved. Check that Anki is running, then try again.',
      );
    } finally {
      setWorking(false);
    }
  }

  const inspect = () =>
    run(async () => {
      const next = await previewMappedImport({
        mappingId: mapping.id,
        text: source,
      });
      setPreview(next);
      setSelected(
        next.entries
          .filter((entry) => !entry.issues.length)
          .map((entry) => entry.index),
      );
    });
  const save = () =>
    run(async () => {
      const saved = await saveMappedImport(
        { mappingId: mapping.id, text: source },
        selected,
      );
      onSaved(saved, selected.length);
      setSource('');
      setPreview(null);
    });

  return (
    <div className="import-panel">
      <h2 id="import-heading-mapped" tabIndex={-1}>
        Import cards
      </h2>
      <p>
        Paste a JSON array with one object per card. Keys are the note type’s
        field names. Examples and list fields take a list of strings; other
        fields take a string. Leave out audio fields and fields the app doesn’t
        manage.
      </p>
      {cardType}
      <label>
        JSON
        <textarea
          rows={12}
          value={source}
          onChange={(event) => {
            setSource(event.target.value);
            setPreview(null);
          }}
          placeholder={placeholder(mapping)}
        />
      </label>
      <button
        type="button"
        disabled={working || !source.trim()}
        onClick={() => void inspect()}
      >
        Preview import
      </button>
      <DisabledReason
        reason={working || source.trim() ? null : 'Paste JSON first.'}
      />
      <StatusMessage
        role="alert"
        notice={error ? { tone: 'error', text: error } : null}
      />
      {preview ? (
        <ImportPreviewList
          preview={preview}
          selected={selected}
          onSelect={setSelected}
          working={working}
          onSave={() => void save()}
          labelOf={(fields) => mappedCardLabel(mapping, fields as MappedFields)}
        />
      ) : null}
    </div>
  );
}
