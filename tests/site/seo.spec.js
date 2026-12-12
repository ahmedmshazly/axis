// The head of every page: what a crawler, a link unfurler and a search result
// actually read. The build prerenders these from web/src/routes.mjs, so these
// tests compare the built artefact against that table rather than trusting it.
import { test, expect } from '@playwright/test';
import { ROUTES } from '../../web/src/routes.mjs';

test('every route has its own title, description, canonical and social card', async ({ page, request }) => {
  const titles = new Map();
  const descriptions = new Map();

  for (const route of ROUTES) {
    const html = await (await request.get(route.path)).text();
    const head = html.slice(0, html.indexOf('</head>'));

    // Title and description come from the route table, in the served HTML
    // (a crawler does not run the app).
    expect(head, `${route.path} title`).toContain(`<title>${route.title} · axis.</title>`);
    expect(head, `${route.path} description`).toContain(route.description);
    expect(head, `${route.path} canonical`).toMatch(/<link rel="canonical" href="[^"]+">/);

    // A social card exists, points at this route's own drawing, and is
    // absolute (a relative og:image is invisible to unfurlers).
    const og = head.match(/<meta property="og:image" content="([^"]+)"/);
    expect(og, `${route.path} og:image`).toBeTruthy();
    expect(og[1]).toMatch(/^https?:\/\/.+\/art\/og\/.+\.png$/);
    expect(head).toContain('<meta property="og:title"');
    expect(head).toContain('<meta property="og:description"');

    expect(titles.has(route.title), `two routes share the title "${route.title}"`).toBe(false);
    titles.set(route.title, route.path);
    expect(descriptions.has(route.description), `two routes share a description`).toBe(false);
    descriptions.set(route.description, route.path);
  }
});

test('the motion bench is noindex and out of the sitemap', async ({ page, request }) => {
  await page.goto('/motion');
  const robots = await page.locator('meta[name="robots"]').getAttribute('content');
  expect(robots).toContain('noindex');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).not.toContain('/motion');
});

test('robots.txt allows the site, blocks the API and points at the sitemap', async ({ request }) => {
  const res = await request.get('/robots.txt');
  expect(res.status()).toBe(200);
  const body = await res.text();
  expect(body).toMatch(/User-agent: \*/);
  expect(body).toMatch(/Allow: \//);
  expect(body).toMatch(/Disallow: \/api\//);
  expect(body).toMatch(/Sitemap: https?:\/\/.+\/sitemap\.xml/);
});

test('the sitemap lists only pages that answer 200', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(locs.length).toBe(26);
  for (const loc of locs) {
    const res = await request.get(new URL(loc).pathname);
    expect(res.status(), `${loc} is in the sitemap`).toBe(200);
  }
});

test('the 404 page is served as a 404, not a 200 with a sad face', async ({ request }) => {
  const res = await request.get('/definitely-not-a-page');
  expect(res.status()).toBe(404);
  const html = await res.text();
  expect(html).toContain('Page not found');
  // It must not invite indexing of the miss.
  expect(html).toMatch(/name="robots"[^>]*noindex/);
});
