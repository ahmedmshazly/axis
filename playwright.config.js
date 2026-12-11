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
  // Per-test timeout, 60 s. The default 30 s is shorter than a cold start
  // under parallel load: the sign-in helpers wait up to 30 s for the first
  // heading AFTER `goto` returns, and on CI (run 48769961064) the
  // coalescing test died on the 30 s test timeout before that wait could
  // succeed — the heading would have had to appear within ~25 s of test
  // start. 60 s gives `goto` + the 30 s heading budget room; a genuinely
  // stuck mount still fails at the heading wait, not at 60 s. The product
  // assertions keep the 5 s expect timeout.
  timeout: 60_000,
  // Workers are pinned in CI, not left to Playwright's default (50% of the
  // runner's cores), because the suite's failures were load timeouts, not
  // product defects: at 4 workers on a small VM the app suite failed 7
  // tests with 15 s startup timeouts in the sign-in helpers, a different
  // test each run, and the CI red on b8cbf17 was the same shape
  // (auth.spec.js:442, startup timeout in openAuthCard). 2 is the CI
  // default (50% of a 4-vCPU ubuntu-latest runner) made explicit, so a
  // runner change cannot silently change the parallelism the suite was
  // proved at. Never raise this to paper over a slow test: fix the test
  // or the app.
  workers: process.env.CI ? 2 : undefined,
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
