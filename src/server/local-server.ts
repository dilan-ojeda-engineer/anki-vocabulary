import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createServer as createViteServer } from 'vite';
import { readAnkiStatus } from './anki-status';
import type { AnkiConnectClient } from '../integrations/anki/client';
import { DeliveryService } from './delivery-service';
import { NoteUpdateService } from './note-update-service';
import { NoteTypeService } from './note-type-service';
import { NoteTypePreviewService } from './note-type-preview';
import { MappingService } from './mapping-service';
import { MappedCardStore } from './mapped-card-store';
import { MappedAudioService } from './mapped-audio-service';
import { mappedAudioRoutes } from './mapped-audio-routes';
import { MappedDeliveryService } from './mapped-delivery-service';
import { MappedUpdateService } from './mapped-update-service';
import { closeDatabase } from './database';
import { PreferencesStore } from './preferences';
import { createApiHandler } from './http';
import { WorkspaceStore } from './workspace';
import { AudioService } from './audio-service';
import type { SpeechSettingsService } from './speech-settings';

const host = '127.0.0.1';

export type LocalWebServerOptions = {
  /** 0 picks a free port. */
  port: number;
  dataDirectory: string;
  anki: AnkiConnectClient;
  speechSettings: SpeechSettingsService;
};

async function readAppVersion(): Promise<string> {
  try {
    const parsed = JSON.parse(
      // Found from this module, so the start folder does not matter.
      await readFile(new URL('../../package.json', import.meta.url), 'utf8'),
    ) as {
      version?: unknown;
    };
    return typeof parsed.version === 'string' ? parsed.version : 'unknown';
  } catch {
    return 'unknown';
  }
}

/** Builds the services and serves the API and React UI on loopback only. */
export async function startLocalWebServer(options: LocalWebServerOptions) {
  const { anki, dataDirectory, speechSettings } = options;
  const workspace = new WorkspaceStore(dataDirectory);
  const audio = new AudioService(
    resolve(dataDirectory, 'audio'),
    workspace,
    () => speechSettings.provider(),
    () => speechSettings.readAllowance(),
  );
  const delivery = new DeliveryService(
    resolve(dataDirectory, 'delivery'),
    workspace,
    audio,
    anki,
  );
  const notes = new NoteUpdateService(
    resolve(dataDirectory, 'delivery'),
    delivery,
    workspace,
    audio,
    anki,
  );
  const noteTypes = new NoteTypeService(anki);
  const preview = new NoteTypePreviewService(noteTypes);
  const mappings = new MappingService(dataDirectory, noteTypes);
  const mappedCards = new MappedCardStore(dataDirectory, mappings);
  const mappedAudio = new MappedAudioService(
    resolve(dataDirectory, 'audio'),
    mappedCards,
    {
      provider: () => speechSettings.provider(),
      readAllowance: () => speechSettings.readAllowance(),
    },
  );
  const mappedDelivery = new MappedDeliveryService(
    resolve(dataDirectory, 'delivery'),
    mappedCards,
    mappedAudio,
    anki,
  );
  // Filled once the port is known; requests cannot arrive before that.
  const expectedHosts = new Set<string>();
  const expectedOrigins = new Set<string>();
  const api = createApiHandler({
    expectedHosts,
    expectedOrigins,
    readStatus: () => readAnkiStatus(anki),
    workspace,
    audio,
    speechSettings,
    delivery,
    notes,
    noteTypes: { noteTypes, preview, mappings },
    preferences: new PreferencesStore(dataDirectory),
    keepAudio: () => mappedAudio.audioKeys(),
    mappedCards: {
      cards: mappedCards,
      mappings,
      preview,
      extra: mappedAudioRoutes(mappedAudio, (work) =>
        speechSettings.withCredentials(work),
      ),
      media: (key) => mappedAudio.media(key),
      delivery: mappedDelivery,
      updates: new MappedUpdateService(
        mappedCards,
        mappings,
        mappedDelivery,
        anki,
      ),
    },
    sessionToken: randomUUID(),
    info: {
      version: await readAppVersion(),
      ankiEndpoint: anki.endpoint,
      dataDirectory: resolve(dataDirectory),
    },
  });
  const server = createServer((request, response) => {
    // handle() catches its own errors, so the returned promise never rejects.
    void handle(request, response);
  });
  // Live reload shares this server's port, so several servers can run at once.
  const vite = await createViteServer({
    configFile: resolve('vite.local-web.config.ts'),
    server: { middlewareMode: true, ws: { server } },
    appType: 'spa',
  });
  async function handle(
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    try {
      if (await api(request, response)) return;
      vite.middlewares(request, response, () => {
        response.writeHead(404, {
          'Content-Type': 'text/plain; charset=utf-8',
        });
        response.end('Not found');
      });
    } catch {
      if (!response.headersSent)
        response.writeHead(500, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
      response.end(JSON.stringify({ error: 'local-server-failure' }));
    }
  }

  try {
    await new Promise<void>((resolveListen, reject) => {
      server.once('error', reject);
      server.listen(options.port, host, () => resolveListen());
    });
  } catch (error) {
    await vite.close();
    throw error;
  }
  const port = (server.address() as AddressInfo).port;
  const url = `http://${host}:${port}`;
  expectedHosts.add(`${host}:${port}`).add(`localhost:${port}`);
  expectedOrigins.add(url).add(`http://localhost:${port}`);

  async function stop(): Promise<void> {
    await vite.close();
    server.closeAllConnections();
    await new Promise<void>((resolveClose, reject) =>
      server.close((error) => (error ? reject(error) : resolveClose())),
    );
    closeDatabase(dataDirectory);
  }
  return { url, stop };
}
