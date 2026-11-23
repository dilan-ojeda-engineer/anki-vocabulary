import type { ImportRequest } from '../../shared/card-import';
import type { Preferences } from '../../shared/preferences';
import { getPreferences, savePreferences } from './api';

// Preferences are saved by the server (the settings table). They are loaded
// once at startup into this cache, so reading them stays synchronous. Saving
// is best effort: a failed save keeps the value for this session only.
// Preferences never hold secrets and never authorize delivery.

let cache: Preferences = { importFormat: null, lastDeck: null };

/** Earlier versions kept preferences in browser storage; they are moved once. */
const browserKeys = {
  importFormat: 'anki-vocabulary-studio.import-format',
  lastDeck: 'anki-vocabulary-studio.last-deck',
} as const;
const importFormats: readonly ImportRequest['format'][] = [
  'paste',
  'json',
  'csv',
  'tsv',
];

function readBrowser(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function forgetBrowser(key: string) {
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    /* Browser storage is optional. */
  }
}

/** Moves values left in browser storage to the server, then forgets them. */
async function moveBrowserPreferences(saved: Preferences) {
  const format = importFormats.find(
    (value) => value === readBrowser(browserKeys.importFormat),
  );
  const deck = readBrowser(browserKeys.lastDeck);
  const change = {
    ...(!saved.importFormat && format ? { importFormat: format } : {}),
    ...(!saved.lastDeck && deck ? { lastDeck: deck } : {}),
  };
  if (Object.keys(change).length) cache = await savePreferences(change);
  forgetBrowser(browserKeys.importFormat);
  forgetBrowser(browserKeys.lastDeck);
}

/** Loads saved preferences; the app still works with defaults if this fails. */
export async function loadPreferences() {
  try {
    cache = await getPreferences();
    await moveBrowserPreferences(cache);
  } catch {
    /* Defaults apply. */
  }
}

/** The format each import starts with; the panel still shows and allows changing it. */
export function readImportFormat(): ImportRequest['format'] {
  return cache.importFormat ?? 'paste';
}

export function saveImportFormat(format: ImportRequest['format']) {
  cache = { ...cache, importFormat: format };
  void savePreferences({ importFormat: format }).catch(() => undefined);
}

/** The last deck name, shown only as a hint; never preselected for delivery. */
export function readLastDeck(): string | null {
  return cache.lastDeck;
}

export function saveLastDeck(name: string) {
  cache = { ...cache, lastDeck: name };
  void savePreferences({ lastDeck: name }).catch(() => undefined);
}
