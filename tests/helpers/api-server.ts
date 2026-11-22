import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApiHandler } from '../../src/server/http';
import { NoteTypeService } from '../../src/server/note-type-service';
import { NoteTypePreviewService } from '../../src/server/note-type-preview';
import { MappingService } from '../../src/server/mapping-service';

const origin = 'http://allowed.test';
const token = 'test-token';

/** Serves createApiHandler on a free loopback port for route tests. */
export async function startApi(
  options: Omit<
    Parameters<typeof createApiHandler>[0],
    'expectedHosts' | 'expectedOrigins' | 'readStatus' | 'sessionToken'
  >,
) {
  const hosts = new Set<string>();
  const handler = createApiHandler({
    ...options,
    expectedHosts: hosts,
    expectedOrigins: new Set([origin]),
    sessionToken: token,
    readStatus: async () => ({
      server: { status: 'ready' },
      anki: { status: 'unavailable', reason: 'not-running-or-unreachable' },
    }),
  });
  const server = createServer((request, response) => {
    void handler(request, response);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  hosts.add(`127.0.0.1:${port}`);
  const base = `http://127.0.0.1:${port}`;
  return {
    base,
    get: (path: string) => fetch(`${base}${path}`),
    send: (path: string, body: unknown, method = 'POST', withToken = true) =>
      fetch(`${base}${path}`, {
        method,
        headers: {
          Origin: origin,
          'Content-Type': 'application/json',
          ...(withToken ? { 'X-Workspace-Token': token } : {}),
        },
        body: JSON.stringify(body),
      }),
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/** The note-type, preview, and mapping services over one fake Anki. */
export function noteTypeServices(
  anki: ConstructorParameters<typeof NoteTypeService>[0],
  directory: string,
) {
  const noteTypes = new NoteTypeService(anki);
  return {
    noteTypes,
    preview: new NoteTypePreviewService(noteTypes),
    mappings: new MappingService(directory, noteTypes),
  };
}
