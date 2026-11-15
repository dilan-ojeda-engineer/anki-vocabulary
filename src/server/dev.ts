import { resolve } from 'node:path';
import { homedir } from 'node:os';
import { AnkiConnectClient } from '../integrations/anki/client';
import { CredentialStore, windowsSecretProtection } from './credential-store';
import { SpeechSettingsService } from './speech-settings';
import { startLocalWebServer } from './local-server';

const rawPort = process.env.LOCAL_WEB_PORT ?? '43110';
const port = Number(rawPort);
if (!Number.isSafeInteger(port) || port < 1 || port > 65535)
  throw new Error('LOCAL_WEB_PORT must be an integer from 1 to 65535.');

const ankiEndpoint =
  process.env.ANKI_CONNECT_URL ?? 'http://127.0.0.1:8765/api/v1';
const localAppData =
  process.env.LOCALAPPDATA ?? resolve(homedir(), 'AppData', 'Local');
const speechSettings = new SpeechSettingsService(
  new CredentialStore(
    process.env.LOCAL_WEB_CREDENTIAL_DIR ??
      resolve(localAppData, 'AnkiVocabularyStudioCredentials'),
    await windowsSecretProtection(),
  ),
);
await speechSettings.initialize(process.env.ELEVENLABS_API_KEY);
const server = await startLocalWebServer({
  port,
  dataDirectory:
    process.env.LOCAL_WEB_DATA_DIR ??
    resolve(localAppData, 'AnkiVocabularyStudio'),
  anki: new AnkiConnectClient(ankiEndpoint),
  speechSettings,
});
console.log(`Local web workspace ready at ${server.url}`);
// Read-only account verification; never generates speech or enables paid fallback.
void speechSettings.action({ action: 'check' });

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    void server.stop().finally(() => process.exit(0));
  });
