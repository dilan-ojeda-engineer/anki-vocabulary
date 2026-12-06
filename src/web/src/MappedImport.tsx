import { useState } from 'react';
import type { ReactNode } from 'react';
import type { ImportPreview } from '../../shared/card-import';
import { mappedCardLabel } from '../../shared/mapped-cards';
import type {
  MappedFields,
  MappedImportRequest,
  MappedWorkspace,
} from '../../shared/mapped-cards';
import { textFields } from '../../shared/mappings';
import type { Mapping } from '../../shared/mappings';
import {
  MappedRequestError,
  previewMappedImport,
  saveMappedImport,
} from './api';
import { ImportPreviewList } from './ImportPreviewList';
import { ImportSource } from './ImportSource';
import type { ImportFormat } from '../../shared/card-import';
import { readImportFormat } from './preferences';
import { DisabledReason, StatusMessage } from './StatusMessage';

/** An example of each input format, built from the note type's text fields. */
function placeholders(mapping: Mapping): Record<ImportFormat, string> {
  const names = textFields(mapping).map((field) => field.name);
  const card = names.map((name) => `${name}:\n…`).join('\n');
  const row = (separator: string) =>
    `${names.join(separator)}\n${names.map(() => '…').join(separator)}`;
  return {
    paste: `${card}\n\n---\n\nNext card begins here…`,
    json: JSON.stringify(
      [Object.fromEntries(names.map((name) => [name, '…']))],
      null,
      2,
    ),
    csv: row(','),
    tsv: row('<TAB>'),
  };
}

/** The first field is always required, so the list is never empty. */
function requiredFields(mapping: Mapping): string {
  return textFields(mapping)
    .filter((field) => field.required)
    .map((field) => field.name)
    .join(', ');
}

/** Cards for a note type with a saved structure, in any input format: preview each entry, save the valid ones. */
export function MappedImport({
  mapping,
  cardType,
  onSaved,
}: {
  mapping: Mapping;
  cardType: ReactNode;
  onSaved: (workspace: MappedWorkspace, count: number) => void;
}) {
  const [format, setFormat] = useState<ImportFormat>(readImportFormat);
  const [source, setSource] = useState('');
  // The request each preview answers, so a late answer for older text is never shown or saved.
  const [previewed, setPreviewed] = useState<{
    input: MappedImportRequest;
    preview: ImportPreview;
  } | null>(null);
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
      const input = { mappingId: mapping.id, format, text: source };
      const next = await previewMappedImport(input);
      setPreviewed({ input, preview: next });
      setSelected(
        next.entries
          .filter((entry) => !entry.issues.length)
          .map((entry) => entry.index),
      );
    });
  const preview =
    previewed?.input.format === format && previewed.input.text === source
      ? previewed.preview
      : null;
  const save = () =>
    run(async () => {
      if (!previewed) return;
      const saved = await saveMappedImport(previewed.input, selected);
      onSaved(saved, selected.length);
      setFormat(readImportFormat());
      setSource('');
      setPreviewed(null);
    });

  return (
    <div className="import-panel">
      <h2 id="import-heading-mapped" tabIndex={-1}>
        Import cards
      </h2>
      <p>
        Paste cards or choose a file. Every format uses the note type’s field
        names: as headings in card text (the name, a colon, then the text), as
        keys in JSON, and as the first row in CSV and TSV. Every value is text;
        leave out fields that hold another field’s sound.
      </p>
      <p className="card-meta">
        Cards are checked against the note type’s saved structure. Required:{' '}
        {requiredFields(mapping)}.
      </p>
      {cardType}
      <ImportSource
        format={format}
        onFormat={(next) => {
          setFormat(next);
          setPreviewed(null);
        }}
        source={source}
        onSource={(text) => {
          setSource(text);
          setPreviewed(null);
        }}
        placeholders={placeholders(mapping)}
        onError={setError}
      />
      <button
        type="button"
        disabled={working || !source.trim()}
        onClick={() => void inspect()}
      >
        Preview import
      </button>
      <DisabledReason
        reason={
          working || source.trim()
            ? null
            : 'Paste card text or choose a file first.'
        }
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
