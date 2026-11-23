import { mkdtemp } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { startLocalWebServer } from '../../src/server/local-server';
import { CredentialStore } from '../../src/server/credential-store';
import { SpeechSettingsService } from '../../src/server/speech-settings';
import { fakeAnki } from '../helpers/fake-anki';
import { removeFolder } from '../helpers/temp';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function start(port = 0) {
  const directory = await mkdtemp(join(tmpdir(), 'local-server-'));
  cleanups.push(() => removeFolder(directory));
  const unavailable = {
    available: false,
    encrypt: () => new Uint8Array(),
    decrypt: () => new Uint8Array(),
  };
  const server = await startLocalWebServer({
    port,
    dataDirectory: join(directory, 'data'),
    anki: fakeAnki().client,
    speechSettings: new SpeechSettingsService(
      new CredentialStore(join(directory, 'credentials'), unavailable),
    ),
  });
  cleanups.push(server.stop);
  return server;
}

function get(url: string, path: string, host?: string) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const target = new URL(path, url);
    const call = request(
      target,
      { headers: host ? { Host: host } : {} },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (body += chunk));
        response.on('end', () =>
          resolve({ status: response.statusCode ?? 0, body }),
        );
      },
    );
    call.on('error', reject);
    call.end();
  });
}

it('serves the API and UI on its loopback port and rejects other hosts', async () => {
  const server = await start();
  expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);

  const status = await get(server.url, '/api/status');
  expect(status.status).toBe(200);
  expect(JSON.parse(status.body)).toMatchObject({
    anki: { status: 'connected' },
  });
  const port = new URL(server.url).port;
  expect(
    (await get(server.url, '/api/status', `localhost:${port}`)).status,
  ).toBe(200);
  expect(
    (await get(server.url, '/api/status', `attacker.test:${port}`)).status,
  ).toBe(403);

  const info = await get(server.url, '/api/info');
  expect(info.status).toBe(200);
  const parsed = JSON.parse(info.body) as Record<string, unknown>;
  expect(parsed).toEqual({
    version: expect.stringMatching(/^\d+\.\d+\.\d+/),
    ankiEndpoint: 'http://127.0.0.1:8765/api/v1',
    dataDirectory: expect.stringMatching(/data$/),
  });
  // Settings info carries exactly these facts and no credentials.
  expect(Object.keys(parsed).sort()).toEqual([
    'ankiEndpoint',
    'dataDirectory',
    'version',
  ]);

  const page = await get(server.url, '/');
  expect(page.status).toBe(200);
  expect(page.body).toContain('<div id="root">');
}, 30_000);

it('fails to start on a port that is already in use', async () => {
  const first = await start();
  await expect(start(Number(new URL(first.url).port))).rejects.toThrow();
}, 30_000);
