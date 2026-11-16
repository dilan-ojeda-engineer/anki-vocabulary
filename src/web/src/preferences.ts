import type { ImportRequest } from '../../shared/card-import';

// Browser-storage preferences. Storage may be missing or blocked, so every
// read falls back to a default and every write may silently do nothing.
// Preferences never hold secrets and never authorize delivery.

const keys = {
  importFormat: 'anki-vocabulary-studio.import-format',
  lastDeck: 'anki-vocabulary-studio.last-deck',
};

const importFormats: readonly ImportRequest['format'][] = [
  'paste',
  'json',
  'csv',
  'tsv',
];

function read(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    /* Browser storage is optional. */
  }
}

/** The format each import starts with; the panel still shows and allows changing it. */
export function readImportFormat(): ImportRequest['format'] {
  const stored = read(keys.importFormat);
  return importFormats.find((format) => format === stored) ?? 'paste';
}

export function saveImportFormat(format: ImportRequest['format']) {
  write(keys.importFormat, format);
}

/** The last deck name, shown only as a hint; never preselected for delivery. */
export function readLastDeck(): string | null {
  return read(keys.lastDeck);
}

export function saveLastDeck(name: string) {
  write(keys.lastDeck, name);
}
