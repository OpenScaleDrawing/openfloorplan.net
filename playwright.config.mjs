// Browser tests of the converter and viewer pages, against a preview build
// served by `wrangler dev` with the real _headers and _redirects. Run with
// `bun run e2e`, which builds the preview first. Not part of `bun run check`.
import { defineConfig, devices } from '@playwright/test';

export const PORT = 8788;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.mjs',
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'off' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // The at-limit inputs run on the desktop project only.
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: '**/limits.e2e.mjs' },
  ],
  webServer: {
    command: `bun x wrangler dev --port ${PORT} --ip 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/converters/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
