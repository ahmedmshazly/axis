// The acceptance test for the prerender fix: does a reader with JavaScript
// switched off see the page?
//
// The site is a React SPA, so without prerendered body copy every route serves
// the same empty shell to crawlers, link unfurlers and anyone with JS off. The
// build writes a real head per route (title, description, canonical, og tags)
// and the prerender writes the page's own words into its HTML, so these pass:
// the fix landed on d95f564 and all 26 routes pass. It runs in its own project
// (`npm run test:e2e:prerender`) so a red result here points at exactly one
// thing and does not mask the rest of the suite.
import { test, expect } from '@playwright/test';
import { ROUTES } from '../../web/src/routes.mjs';

// The heading each route must show with JavaScript off, and a sentence of its
// own copy that must appear in the same response. Same h1s the rendered site
// shows (tests/site/routes.spec.js); the sentence is the page's lede, which is
// the first thing a reader sees.
const MUST_RENDER = {
  '/': { h1: 'Know what to do next.', sentence: 'Capture' },
  '/about': { h1: 'A place to decide what comes next.', sentence: 'Axis began as a personal workspace' },
  // The changelog's own copy: the line that says where its entries come from.
  '/changelog': { h1: 'Changes, with a record.', sentence: 'Historical development notes' },
  '/contact': { h1: 'One address, one reader.', sentence: 'Ahmed' },
  '/demo': { h1: 'Try the working loop.', sentence: 'Capture' },
  '/faq': { h1: 'Questions, answered plainly.', sentence: 'All answers are visible' },
  '/features': { h1: 'Nine parts. One working loop.', sentence: 'Inbox' },
  '/features/board': { h1: 'See where work stands.', sentence: 'workflow' },
  '/features/export': { h1: 'Take a copy of your work.', sentence: 'JSON' },
  '/features/goals': { h1: 'Give the work a reason.', sentence: 'milestone' },
  '/features/inbox': { h1: 'Capture a thought before sorting it.', sentence: 'Inbox' },
  '/features/local-mode': { h1: 'Start without an account.', sentence: 'browser' },
  '/features/matrix-focus': { h1: 'Separate priority from progress.', sentence: 'Focus' },
  '/features/projects': { h1: 'Keep related work together.', sentence: 'project' },
  '/features/recurrence': { h1: 'Repeat the work, not the setup.', sentence: 'repeating task' },
  '/features/search': { h1: 'Find work across your workspace.', sentence: 'command palette' },
  '/how-it-works': { h1: 'Six steps, and then it repeats.', sentence: 'Capture' },
  '/motion': { h1: 'State first. Motion second.', sentence: 'motion' },
  '/pricing': { h1: 'Free to work. Pro for more room.', sentence: '$6' },
  '/privacy': { h1: 'Privacy', sentence: 'browser' },
  '/security': { h1: 'Security', sentence: 'sign' },
  '/solutions': { h1: 'One person, three kinds of week.', sentence: 'Axis' },
  '/solutions/freelancers': { h1: 'For freelancers.', sentence: 'project' },
  '/solutions/solo': { h1: 'For one person\'s own work.', sentence: 'work' },
  '/solutions/students': { h1: 'For study.', sentence: 'course' },
  '/terms': { h1: 'Terms', sentence: 'Axis' },
  '/writing': { h1: 'Notes on dependable systems.', sentence: 'Three pieces from Ahmed' },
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
