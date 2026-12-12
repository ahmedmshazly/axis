// Every route of the public site, asserted on the thing itself.
//
// The list comes from web/src/routes.mjs, which is generated from the
// content frontmatter and is the same table the build prerenders from. If a
// page is added to the site and not here, the table-driven loop still covers
// it (title, canonical, description, one heading, real copy); the EXPECTED
// map is what pins each page's own words, so a page that loses its body, its
// heading or its whole self fails instead of passing on a 200.
//
// Nothing here asserts absence alone. Every check names something that must be
// present: a heading with exact text, a description with exact text, a
// canonical, and a body with at least the copy it had when this was written.
import { test, expect } from '@playwright/test';
import { ROUTES } from '../../web/src/routes.mjs';

// h1 and a floor on the visible body text, measured from the built site on
// 2026-12-11. The floor is 70% of what the page actually rendered, so ordinary
// copy edits pass and a page that loses a section (or renders only its shell)
// fails.
const EXPECTED = {
  '/': { h1: 'A list holds everything and decides nothing.', minChars: 2500 },
  '/about': { h1: 'Built by one person, for his own day.', minChars: 1580 },
  '/changelog': { h1: 'Changelog', minChars: 3200 },
  '/contact': { h1: 'One address, one reader.', minChars: 850 },
  '/demo': { h1: 'The board, with nothing at stake.', minChars: 860 },
  '/faq': { h1: 'Questions, answered plainly.', minChars: 2950 },
  '/features': { h1: 'Nine parts, one loop.', minChars: 1410 },
  '/features/board': { h1: 'The board', minChars: 1080 },
  '/features/export': { h1: 'Export', minChars: 900 },
  '/features/goals': { h1: 'Goals', minChars: 1000 },
  '/features/inbox': { h1: 'The Inbox', minChars: 875 },
  '/features/local-mode': { h1: 'Local mode', minChars: 1230 },
  '/features/matrix-focus': { h1: 'Matrix and Focus', minChars: 1530 },
  '/features/projects': { h1: 'Projects', minChars: 1030 },
  '/features/recurrence': { h1: 'Recurrence', minChars: 820 },
  '/features/search': { h1: 'Search', minChars: 760 },
  '/how-it-works': { h1: 'Six steps, and then it repeats.', minChars: 2400 },
  '/motion': { h1: 'The motion language', minChars: 4000 },
  '/pricing': { h1: 'Free, and Pro when you need more room.', minChars: 1800 },
  '/privacy': { h1: 'Privacy', minChars: 3450 },
  '/security': { h1: 'Security', minChars: 2490 },
  '/solutions': { h1: 'One person, three kinds of week.', minChars: 950 },
  '/solutions/freelancers': { h1: 'For freelancers.', minChars: 1080 },
  '/solutions/solo': { h1: "For one person's own work.", minChars: 945 },
  '/solutions/students': { h1: 'For study.', minChars: 1050 },
  '/terms': { h1: 'Terms', minChars: 2890 },
  '/writing': { h1: 'Notes from the same territory.', minChars: 740 },
};

test('the route table, the expected map and the sitemap agree', async ({ request }) => {
  const paths = ROUTES.map((r) => r.path);
  // Every route the build knows about has an entry here: a new page cannot
  // slip in untested.
  expect(Object.keys(EXPECTED).sort()).toEqual([...paths].sort());
  // And the sitemap is generated from the same table, minus noindex routes.
  const res = await request.get('/sitemap.xml');
  expect(res.status()).toBe(200);
  const xml = await res.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  const indexable = ROUTES.filter((r) => !r.noindex).map((r) => r.path);
  expect(locs.sort()).toEqual([...indexable].sort());
  expect(locs).toHaveLength(26);
  expect(locs).not.toContain('/motion');
});

for (const route of ROUTES) {
  const expected = EXPECTED[route.path];

  test(`${route.path} renders its own page, not the shell`, async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(String(e.message)));
    const consoleErrors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });

    const response = await page.goto(route.path);
    expect(response?.status(), `${route.path} must answer 200`).toBe(200);

    // Exactly one h1, and it is this page's own heading.
    const h1s = page.getByRole('heading', { level: 1 });
    await expect(h1s).toHaveCount(1);
    await expect(h1s).toHaveText(expected.h1);

    // The head carries this page's title, description and canonical, from the
    // same table the build used.
    await expect(page).toHaveTitle(expected.title ?? `${route.title} · axis.`);
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    expect(description, `${route.path} description`).toBe(expected.description ?? route.description);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(new URL(canonical).pathname, `${route.path} canonical`).toBe(route.path);

    // The page has real copy, at least as much as it had when this was
    // written (70% of it): a page that renders only its frame fails here.
    const bodyText = (await page.locator('main').innerText()).trim();
    expect(bodyText.length, `${route.path} body copy`).toBeGreaterThan(expected.minChars);
    expect(bodyText).not.toContain('Loading…');

    // The site chrome is on the page: the masthead, the footer and the way
    // back to the app.
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
    await expect(page.locator('.ed-footer')).toBeVisible();
    await expect(page.locator('.masthead-start')).toHaveAttribute('href', /^https:\/\/axis\.ahmdmshazly\.me/);

    expect(pageErrors, `${route.path} page errors`).toEqual([]);
    expect(consoleErrors, `${route.path} console errors`).toEqual([]);
  });
}

test('an unknown path answers 404 with the not-found page', async ({ page }) => {
  const response = await page.goto('/no-such-page-xyz');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
  await expect(page).toHaveTitle('Page not found · axis.');
  // The way out is present and real.
  const home = page.getByRole('link', { name: /home|back|Axis/ }).first();
  await expect(home).toBeVisible();
});

test('client-side navigation moves between pages without a reload', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => { window.__navMarker = 'kept'; });
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link').first().click();
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('A list holds everything and decides nothing.');
  // No reload: a value set on window survives.
  expect(await page.evaluate(() => window.__navMarker)).toBe('kept');
});

// The only check that compares what is served with what is rendered.
//
// The build prerenders a title and a description per route; the page also sets
// its own at runtime. When the two disagree, a crawler and a reader are told
// different stories about the same URL, and nothing else in the suite would
// notice: each side is individually correct. This is how the home page was
// found serving "A task board for one person" while the browser showed "Axis: a
// task board for one person", because home.tsx carried its own copy of the
// string.
//
// One test per route, so a failure names the route and not "the site".
const KNOWN_HEAD_DRIFT = {};

for (const route of ROUTES) {
  test(`${route.path} serves the title and description it renders`, async ({ page, request }) => {
    const served = await (await request.get(route.path)).text();
    const head = served.slice(0, served.indexOf('</head>'));
    const servedTitle = (head.match(/<title>([^<]*)<\/title>/) || [])[1];
    const servedDescription = (head.match(/<meta name="description" content="([^"]*)"/) || [])[1];
    expect(servedTitle, `${route.path} must serve a title at all`).toBeTruthy();

    await page.goto(route.path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const runtimeTitle = await page.title();
    const runtimeDescription = await page.locator('meta[name="description"]').getAttribute('content');

    const drift = KNOWN_HEAD_DRIFT[route.path] || {};
    expect(runtimeTitle, `${route.path} title: served "${servedTitle}"`).toBe(drift.title ?? servedTitle);
    expect(runtimeDescription, `${route.path} description: served "${servedDescription}"`).toBe(
      drift.description ?? servedDescription,
    );
  });
}
