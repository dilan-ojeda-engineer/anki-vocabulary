import { defineConfig } from '@playwright/test';

// Local web browser tests (AV-040). Each test starts its own loopback server
// with a temporary data folder, fake Anki, and a fake speech provider. The
// installed Microsoft Edge is used, so no Playwright browser download is needed.
export default defineConfig({
  testDir: './tests/e2e-web',
  workers: 1,
  timeout: 60_000,
  reporter: 'list',
  use: { channel: 'msedge', trace: 'retain-on-failure' },
});
