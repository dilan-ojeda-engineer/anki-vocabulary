import { useRef } from 'react';
import type { ImportRequest } from '../../shared/card-import';

export type ImportFormat = ImportRequest['format'];

function formatForFile(name: string): ImportFormat {
  const extension = name.toLowerCase().split('.').pop();
  return extension === 'json' || extension === 'csv' || extension === 'tsv'
    ? extension
    : 'paste';
}

/**
 * Input format, the pasted text, and a file to read it from. A file sets the
 * format from its name; changing anything ends a file read still running.
 */
export function ImportSource({
  format,
  onFormat,
  source,
  onSource,
  placeholders,
  onError,
}: {
  format: ImportFormat;
  onFormat: (format: ImportFormat) => void;
  source: string;
  onSource: (text: string) => void;
  placeholders: Record<ImportFormat, string>;
  /** A file problem to show, or '' once a file was read. */
  onError: (message: string) => void;
}) {
  const fileReadVersion = useRef(0);

  function readFile(file: File) {
    const readVersion = ++fileReadVersion.current;
    if (file.size > 2_000_000) {
      onError('File is larger than 2 MB.');
      return;
    }
    onFormat(formatForFile(file.name));
    void file
      .text()
      .then((text) => {
        if (fileReadVersion.current !== readVersion) return;
        onSource(text);
        onError('');
      })
      .catch(() => {
        if (fileReadVersion.current === readVersion)
          onError('Could not read this file.');
      });
  }

  return (
    <>
      <label>
        Input format
        <select
          value={format}
          onChange={(event) => {
            fileReadVersion.current++;
            onFormat(event.target.value as ImportFormat);
          }}
        >
          <option value="paste">
            Official card text (separate cards with ---)
          </option>
          <option value="json">JSON array</option>
          <option value="csv">CSV</option>
          <option value="tsv">TSV</option>
        </select>
      </label>
      <label>
        Card text or file contents
        <textarea
          rows={12}
          value={source}
          onChange={(event) => {
            fileReadVersion.current++;
            onSource(event.target.value);
          }}
          placeholder={placeholders[format]}
        />
      </label>
      <label>
        Or choose a UTF-8 file
        <input
          type="file"
          accept=".txt,.json,.csv,.tsv,text/plain,application/json,text/csv"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) readFile(file);
          }}
        />
      </label>
    </>
  );
}
