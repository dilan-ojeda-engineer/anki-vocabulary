import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base } from '@playwright/test';
import { startLocalWebServer } from '../../src/server/local-server';
import { CredentialStore } from '../../src/server/credential-store';
import { SpeechSettingsService } from '../../src/server/speech-settings';
import { SpeechFailure } from '../../src/server/audio-cache';
import { fakeAnki, wave } from '../helpers/fake-anki';

/** Controls for the fakes behind one disposable local web server. */
export type FakeWorld = {
  anki: ReturnType<typeof fakeAnki>['state'];
  /** delayMs slows each fake clip so tests can act while a batch runs. */
  speech: { calls: number; failNext: number; delayMs: number };
};

// Plain identity "encryption": the fake key is not a secret and never leaves the temp folder.
const plainProtection = {
  available: true,
  encrypt: (bytes: Uint8Array) => bytes,
  decrypt: (bytes: Uint8Array) => bytes,
};

export const test = base.extend<{ world: FakeWorld }>({
  // Automatic, so every test gets a fresh server even when it never touches the fakes.
  world: [
    async ({ page }, use) => {
      const directory = await mkdtemp(join(tmpdir(), 'av040-web-'));
      const { client, state } = fakeAnki();
      const world: FakeWorld = {
        anki: state,
        speech: { calls: 0, failNext: 0, delayMs: 0 },
      };
      const provider = {
        configuration: {
          providerId: 'fake',
          modelId: 'browser-test',
          modelVersion: '1',
          voiceId: 'fixture',
          voiceVersion: '1',
          settings: {},
          format: 'wav' as const,
        },
        synthesize: async () => {
          world.speech.calls++;
          if (world.speech.delayMs)
            await new Promise((resolve) =>
              setTimeout(resolve, world.speech.delayMs),
            );
          if (world.speech.failNext > 0) {
            world.speech.failNext--;
            throw new SpeechFailure('temporary');
          }
          return wave(world.speech.calls);
        },
      };
      const speechSettings = new SpeechSettingsService(
        new CredentialStore(join(directory, 'credentials'), plainProtection),
        async () => ({ tier: 'free', used: 0, limit: 10000, canExtend: false }),
        () => provider,
      );
      await speechSettings.initialize('fake-session-key-av040');
      const server = await startLocalWebServer({
        port: 0,
        dataDirectory: join(directory, 'data'),
        anki: client,
        speechSettings,
      });
      await page.goto(server.url);
      try {
        await use(world);
      } finally {
        await page.close();
        await server.stop();
        // Windows can briefly hold files the stopped server just wrote.
        await rm(directory, {
          recursive: true,
          force: true,
          maxRetries: 5,
          retryDelay: 100,
        });
      }
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
