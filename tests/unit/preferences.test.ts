import { afterEach, expect, it, vi } from 'vitest';
import {
  readImportFormat,
  readLastDeck,
  saveImportFormat,
  saveLastDeck,
} from '../../src/web/src/preferences';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('stores and reads the import format and last deck', () => {
  vi.stubGlobal('localStorage', memoryStorage());
  expect(readImportFormat()).toBe('paste');
  saveImportFormat('csv');
  expect(readImportFormat()).toBe('csv');
  saveLastDeck('English::Test');
  expect(readLastDeck()).toBe('English::Test');
});

it('falls back to defaults for unknown values or missing storage', () => {
  const storage = memoryStorage();
  storage.setItem('anki-vocabulary-studio.import-format', 'xlsx');
  vi.stubGlobal('localStorage', storage);
  expect(readImportFormat()).toBe('paste');

  vi.stubGlobal('localStorage', undefined);
  expect(readImportFormat()).toBe('paste');
  expect(readLastDeck()).toBeNull();
  expect(() => saveImportFormat('json')).not.toThrow();
});

it('ignores blocked storage', () => {
  vi.stubGlobal('localStorage', {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  });
  expect(readImportFormat()).toBe('paste');
  expect(() => saveLastDeck('Other')).not.toThrow();
});
