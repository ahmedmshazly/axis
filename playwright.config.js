// Playwright: two deployables, one runner.
//
// `app`  — the product, built from the repository root and served on :4173.
// `site` — the public website, built from web/ and served on :4174 the way
//          Vercel serves it (prerendered directory per route, real 404).
//
// Both projects build from source before they run, so what is tested is what
// ships. Run everything with `npm run test:e2e`, or one side with
// `npx playwright test --project=site`.
import { defineConfig, devices } from '@playwright/test';

const APP_URL = 'http://127.0.0.1:4173';
const SITE_URL = 'http://127.0.0.1:4174';

export default defineConfig({
  // A red test means a real defect: no retries to paper over a flake. If
  // something is genuinely flaky, the fix belongs in the test or the app.
  retries: 0,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  expect: { timeout: 5000 },
  webServer: [
    {
      command: 'npm run build && npm run preview',
      url: APP_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: 'npm --workspace web run build && node scripts/preview-site.mjs',
      url: SITE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
  projects: [
    {
      name: 'app',
      testDir: './tests/e2e',
      use: { ...devices['Desktop Chrome'], baseURL: APP_URL, browserName: 'chromium' },
    },
    {
      name: 'site',
      testDir: './tests/site',
      // The no-JavaScript prerender check is the acceptance test for a fix that
      // has not landed yet. It runs in its own project so a red result points
      // at exactly one thing and never hides the rest of the site suite.
      testIgnore: /prerender\.spec\.js/,
      use: { ...devices['Desktop Chrome'], baseURL: SITE_URL, browserName: 'chromium' },
    },
    {
      name: 'prerender',
      testDir: './tests/site',
      testMatch: /prerender\.spec\.js/,
      use: { ...devices['Desktop Chrome'], baseURL: SITE_URL, browserName: 'chromium' },
    },
  ],
});
