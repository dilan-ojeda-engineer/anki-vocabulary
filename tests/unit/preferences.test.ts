import { afterEach, expect, it, vi } from 'vitest';

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

/** A fake /api/preferences that keeps what it is sent. */
function fakeServer(saved: Record<string, string | null>) {
  const posts: unknown[] = [];
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      const change = JSON.parse(String(init.body)) as Record<string, string>;
      posts.push(change);
      Object.assign(saved, change);
    }
    return new Response(JSON.stringify(saved), {
      status: 200,
      headers: { 'X-Workspace-Token': 'token' },
    });
  });
  return { fetch, posts };
}

// The module keeps a cache, so each test loads a fresh copy.
async function preferences() {
  vi.resetModules();
  return import('../../src/web/src/preferences');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('loads saved preferences and saves changes to the server', async () => {
  const server = fakeServer({ importFormat: 'json', lastDeck: null });
  vi.stubGlobal('fetch', server.fetch);
  vi.stubGlobal('localStorage', memoryStorage());
  const module = await preferences();
  expect(module.readImportFormat()).toBe('paste');
  await module.loadPreferences();
  expect(module.readImportFormat()).toBe('json');
  module.saveImportFormat('csv');
  module.saveLastDeck('English::Test');
  expect(module.readImportFormat()).toBe('csv');
  expect(module.readLastDeck()).toBe('English::Test');
  await vi.waitFor(() => expect(server.posts).toHaveLength(2));
  expect(server.posts).toEqual([
    { importFormat: 'csv' },
    { lastDeck: 'English::Test' },
  ]);
});

it('moves preferences left in browser storage to the server once', async () => {
  const server = fakeServer({ importFormat: null, lastDeck: null });
  const storage = memoryStorage({
    'anki-vocabulary-studio.import-format': 'tsv',
    'anki-vocabulary-studio.last-deck': 'Old deck',
  });
  vi.stubGlobal('fetch', server.fetch);
  vi.stubGlobal('localStorage', storage);
  const module = await preferences();
  await module.loadPreferences();
  expect(server.posts).toEqual([{ importFormat: 'tsv', lastDeck: 'Old deck' }]);
  expect(module.readImportFormat()).toBe('tsv');
  expect(storage.values.size).toBe(0);
});

it('falls back to defaults when the server or browser storage is unavailable', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('', { status: 503 })),
  );
  vi.stubGlobal('localStorage', {
    getItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  });
  const module = await preferences();
  await module.loadPreferences();
  expect(module.readImportFormat()).toBe('paste');
  expect(module.readLastDeck()).toBeNull();
  expect(() => module.saveLastDeck('Other')).not.toThrow();
});
