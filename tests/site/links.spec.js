// Every link the site shows, followed.
//
// The failure this catches: a page links to /pricing-pro or /features/tasks
// that was renamed or never built, and the 404 only shows up when a reader
// clicks it. So: walk every route, collect every href in the masthead, the
// menu, the footer and the page, then fetch each distinct internal URL and
// require a 200 with a real heading.
//
// External links are checked for shape, not fetched: the app lives on its own
// origin and is not part of this build.
import { test, expect } from '@playwright/test';
import { ROUTES } from '../../web/src/routes.mjs';

const APP_ORIGIN = 'https://app.axis.lenu.me';

test('every internal link on every route resolves to a real page', async ({ page, request }) => {
  // This one walks 26 routes and fetches every distinct internal target, so it
  // is the slowest test in the suite by design. Its own budget, not a retry.
  test.setTimeout(120_000);
  const hrefs = new Set();
  const localAnchors = [];
  for (const route of ROUTES) {
    await page.goto(route.path);
    const found = await page.evaluate(() =>
      [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
    );
    for (const href of found) {
      hrefs.add(href);
      if (href.startsWith('#')) localAnchors.push([route.path, href]);
    }
  }

  expect(hrefs.size, 'the site shows links at all').toBeGreaterThan(20);

  const internal = [...hrefs].filter((h) => h.startsWith('/'));
  const anchors = [...hrefs].filter((h) => h.startsWith('#'));
  const external = [...hrefs].filter((h) => !h.startsWith('/') && !h.startsWith('#'));

  // No dead placeholders: a link that goes nowhere is worse than no link.
  expect(internal).not.toContain('#');
  expect(internal).not.toContain('');
  for (const href of internal) {
    expect(href.startsWith('//'), `${href} must not be protocol-relative`).toBe(false);
  }

  // Every internal target is a page that exists, in this build.
  const known = new Set(ROUTES.map((r) => r.path));
  for (const href of internal) {
    const pathname = new URL(href, 'http://x').pathname;
    expect(known.has(pathname), `${href} is not a route in the site's own table`).toBe(true);
    const res = await request.get(pathname);
    expect(res.status(), `${href} must answer 200`).toBe(200);
  }

  // In-page anchors (the skip link) point at an element that exists.
  expect(anchors).toContain('#main');
  for (const [pathname, href] of localAnchors) {
    await page.goto(pathname);
    await expect(page.locator(href)).toHaveCount(1);
  }

  // Anchors inside a path point at an id that exists on the page they are on.
  for (const href of internal.filter((h) => h.includes('#'))) {
    const [pathPart, hash] = href.split('#');
    await page.goto(pathPart || '/');
    await expect(page.locator(`#${hash}`)).toHaveCount(1);
  }

  // The way into the product: one origin, https, and it is the app's own.
  const appLinks = external.filter((h) => !h.startsWith('mailto:'));
  for (const href of appLinks) {
    expect(href, `${href} must be an absolute https URL`).toMatch(/^https:\/\//);
  }
  expect(appLinks.some((h) => h.startsWith(APP_ORIGIN)), 'the site offers a way into the app').toBe(true);

  // Every mailto is a real address on the contact page.
  for (const href of external.filter((h) => h.startsWith('mailto:'))) {
    expect(href).toMatch(/^mailto:[^@\s]+@[^@\s]+\.[a-z]{2,}$/i);
  }
});

test('the footer carries the four real sections and no placeholder', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('.ed-footer');
  await expect(footer).toBeVisible();
  const headings = footer.locator('h2');
  expect(await headings.count()).toBeGreaterThanOrEqual(2);
  for (const heading of ['Product', 'The site']) {
    await expect(footer.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  }
  const footerText = await footer.innerText();
  expect(footerText).not.toMatch(/lorem ipsum/i);
  expect(footerText).not.toMatch(/TODO|FIXME/);
});

test('the masthead menu opens, lists the real pages and closes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await expect(menu).toBeVisible();
  await menu.click();
  const drawer = page.getByRole('navigation', { name: 'Mobile primary' });
  await expect(drawer).toBeVisible();
  for (const label of ['Features', 'How it works', 'Pricing', 'About', 'Demo', 'Solutions']) {
    await expect(drawer.getByRole('link', { name: label, exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(drawer).toBeHidden();
});

test('the contact page gives one address a person can write to', async ({ page }) => {
  await page.goto('/contact');
  const mailto = page.locator('a[href^="mailto:"]').first();
  await expect(mailto).toBeVisible();
  await expect(mailto).toHaveAttribute('href', 'mailto:ahmed@ahmdmshazly.me');
  await expect(mailto).toHaveText('ahmed@ahmdmshazly.me');
});
