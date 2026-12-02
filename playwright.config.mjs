import { defineConfig } from '@playwright/test';

const previewURL = 'http://127.0.0.1:4187';
const liveURL = process.env.SITE_TEST_URL;

export default defineConfig({
  testDir: './checks',
  timeout: 45_000,
  expect: { timeout: 12_000 },
  workers: 2,
  use: { baseURL: liveURL || previewURL, reducedMotion: 'reduce' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: liveURL ? undefined : {
    command: 'python3 -m http.server 4187 --bind 127.0.0.1 --directory dist',
    url: previewURL,
    stderr: 'ignore',
  },
});
