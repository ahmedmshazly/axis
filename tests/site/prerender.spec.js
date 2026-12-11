// The acceptance test for the prerender fix: does a reader with JavaScript
// switched off see the page?
//
// The site is a React SPA, so without prerendered body copy every route serves
// the same empty shell to crawlers, link unfurlers and anyone with JS off. The
// build writes a real head per route (title, description, canonical, og tags)
// but the body is still client-rendered, so this test fails today.
//
// It fails on purpose, one route at a time, and it is the proof the fix
// landed: when the prerender writes the page's own words into its HTML, these
// go green without being edited. It runs in its own project
// (`npm run test:e2e:prerender`) so a red result here points at exactly one
// thing and does not mask the rest of the suite.
import { test, expect } from '@playwright/test';
import { ROUTES } from '../../web/src/routes.mjs';

// The heading each route must show with JavaScript off, and a sentence of its
// own copy that must appear in the same response. Same h1s the rendered site
// shows (tests/site/routes.spec.js); the sentence is the page's lede, which is
// the first thing a reader sees.
const MUST_RENDER = {
  '/': { h1: 'A list holds everything and decides nothing.', sentence: 'Capture' },
  '/about': { h1: 'Built by one person, for his own day.', sentence: 'Axis' },
  // The changelog's own copy: the line that says where its entries come from.
  '/changelog': { h1: 'Changelog', sentence: 'Every entry comes from the repository history' },
  '/contact': { h1: 'One address, one reader.', sentence: 'Ahmed' },
  '/demo': { h1: 'The board, with nothing at stake.', sentence: 'board' },
  '/faq': { h1: 'Questions, answered plainly.', sentence: 'Axis' },
  '/features': { h1: 'Eight parts, one loop.', sentence: 'Inbox' },
  '/features/board': { h1: 'The board', sentence: 'column' },
  '/features/export': { h1: 'Export', sentence: 'JSON' },
  '/features/inbox': { h1: 'The Inbox', sentence: 'Inbox' },
  '/features/local-mode': { h1: 'Local mode', sentence: 'browser' },
  '/features/matrix-focus': { h1: 'Matrix and Focus', sentence: 'Focus' },
  '/features/projects': { h1: 'Projects', sentence: 'project' },
  '/features/recurrence': { h1: 'Recurrence', sentence: 'recurring' },
  '/features/search': { h1: 'Search', sentence: 'task' },
  '/how-it-works': { h1: 'Six steps, and then it repeats.', sentence: 'Capture' },
  '/motion': { h1: 'The motion language', sentence: 'motion' },
  '/pricing': { h1: 'Free, and Pro when you need more room.', sentence: '$6' },
  '/privacy': { h1: 'Privacy', sentence: 'browser' },
  '/security': { h1: 'Security', sentence: 'sign' },
  '/solutions': { h1: 'One person, three kinds of week.', sentence: 'Axis' },
  '/solutions/freelancers': { h1: 'For freelancers.', sentence: 'project' },
  '/solutions/solo': { h1: 'For one person\'s own work.', sentence: 'work' },
  '/solutions/students': { h1: 'For study.', sentence: 'course' },
  '/terms': { h1: 'Terms', sentence: 'Axis' },
  '/writing': { h1: 'Notes from the same territory.', sentence: 'Ahmed' },
};

test.describe('with JavaScript off', () => {
  test.use({ javaScriptEnabled: false });

  for (const route of ROUTES) {
    const must = MUST_RENDER[route.path];

    test(`${route.path} shows its heading and its copy without JavaScript`, async ({ page }) => {
      expect(must, `${route.path} needs an entry in MUST_RENDER`).toBeTruthy();
      const response = await page.goto(route.path);
      expect(response?.status()).toBe(200);

      // The heading is in the served HTML, not assembled later.
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(must.h1);

      // And so is real copy: the page's own words, not an empty main.
      const body = (await page.locator('main').innerText()).trim();
      expect(body.length, `${route.path} body copy with JavaScript off`).toBeGreaterThan(200);
      expect(body, `${route.path} must carry its own sentence`).toContain(must.sentence);
      expect(body).not.toContain('Loading…');
    });
  }
});
