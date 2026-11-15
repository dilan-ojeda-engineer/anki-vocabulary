import { resolve } from 'node:path';

// Starts the local web app with disposable data, so checks and previews never
// touch the owner's workspace, credential store, or speech key.
const sandbox = resolve('.tools/web-sandbox');
process.env.LOCAL_WEB_PORT ??= '43120';
process.env.LOCAL_WEB_DATA_DIR = resolve(sandbox, 'data');
process.env.LOCAL_WEB_CREDENTIAL_DIR = resolve(sandbox, 'credentials');
delete process.env.ELEVENLABS_API_KEY;

console.log(`Sandbox data folder: ${sandbox}`);
await import('./dev');
