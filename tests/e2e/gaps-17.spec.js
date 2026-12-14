// Slice 17 — Gap closure (DESIGN_SYSTEM.md §5 G-02/G-04/G-13/G-15;
// PHASE3_PLAN.md §3 row 17): onboarding first-run state + fictional
// fixtures (F-04/G-13), capture Status-vs-Inbox contradiction (F-09/G-15),
// silent validation (F-13/G-04), mobile toast-over-footer (G-02).
// Runs against the built bundle in local mode (D-28).
import { test, expect } from '@playwright/test';

// The cloud two-fast-edits flow (G-04) needs a live cloud save, so it is
// gated on AXIS_PREVIEW_E2E like the Slice 15 live auth tests (D-33).
const LIVE = process.env.AXIS_PREVIEW_E2E === '1';

function rectsOverlap(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

async function openCapture(page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Capture a task' })).toBeVisible();
}

test('F-09/G-15: Inbox checked forces Status to Backlog, disabled, with helper text', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openCapture(page);
  const inbox = page.getByRole('checkbox', { name: 'Capture into Inbox' });
  const status = page.getByRole('combobox', { name: 'Task status', exact: true });
  // Board capture defaults to Inbox checked: Status is Backlog + disabled.
  await expect(inbox).toBeChecked();
  await expect(status).toContainText('Backlog');
  await expect(status).toBeDisabled();
  await expect(page.getByText('Inbox tasks start in Backlog')).toBeVisible();
  // The helper text is wired to the control (aria-describedby).
  const describedBy = await status.getAttribute('aria-describedby');
  expect(describedBy).toBeTruthy();
  await expect(page.locator('[id="' + describedBy + '"]')).toHaveText('Inbox tasks start in Backlog');
  // Uncheck: Status becomes editable again; pick To do.
  await inbox.uncheck();
  await expect(page.getByText('Inbox tasks start in Backlog')).toHaveCount(0);
  await expect(status).toBeEnabled();
  await status.click();
  await page.getByRole('option', { name: 'To do', exact: true }).click();
  await expect(status).toContainText('To do');
  // Check again: back to forced Backlog, disabled, helper visible.
  await inbox.check();
  await expect(status).toContainText('Backlog');
  await expect(status).toBeDisabled();
  await expect(page.getByText('Inbox tasks start in Backlog')).toBeVisible();
  // Creating with Inbox checked stores Backlog, not the displayed-then-
  // hidden To do: the rule is enforced at creation, not just in the UI.
  await page.getByLabel('Task title').fill('Garden task in Inbox');
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Capture a task' })).toHaveCount(0);
  await page.goto('/inbox');
  await expect(page.getByRole('button', { name: 'Garden task in Inbox', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('F-13/G-04: empty capture title shows an inline error, keeps the modal open, then saves', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openCapture(page);
  // The capture modal defaults "Capture into Inbox" on (m.inbox ?? true),
  // which would file the task in the Inbox instead of the board; uncheck
  // it so the created task appears on the board. The checked path is
  // covered by the F-09 test above.
  await page.getByLabel('Capture into Inbox').uncheck();
  const title = page.getByLabel('Task title');
  await title.fill('   ');
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  // Inline error: role="alert", input marked aria-invalid + describedby,
  // value kept, modal still open, nothing created.
  // NOTE (drawer.spec.js G-04): role="alert" is naming-prohibited —
  // locate by role scoped to the dialog and assert on the text, never on
  // a name matcher.
  const alert = page.locator('.modal').getByRole('alert');
  await expect(alert).toContainText('Enter a title. A task needs a name.');
  await expect(alert).toBeVisible();
  await expect(title).toHaveAttribute('aria-invalid', 'true');
  const describedBy = await title.getAttribute('aria-describedby');
  expect(describedBy).toBeTruthy();
  await expect(page.locator('[id="' + describedBy + '"]')).toHaveText('Enter a title. A task needs a name.');
  await expect(title).toHaveValue('   ');
  await expect(page.getByRole('dialog', { name: 'Capture a task' })).toBeVisible();
  await expect(page.locator('.sticky-card, .task-card', { hasText: 'a task needs a name' })).toHaveCount(0);
  // Typing a valid title clears the error; submit creates the task.
  await title.fill('Water the seedlings');
  await expect(page.locator('.modal').getByRole('alert')).toHaveCount(0);
  await expect(title).toHaveAttribute('aria-invalid', 'false');
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Capture a task' })).toHaveCount(0);
  await expect(page.locator('.sticky-card, .task-card', { hasText: 'Water the seedlings' })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('F-13/G-04: empty project name shows an inline error and keeps the modal open', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/projects');
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add project', exact: true }).first().click();
  await expect(page.getByRole('dialog', { name: 'Create a project' })).toBeVisible();
  const name = page.getByLabel('Name');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(page.locator('.modal').getByRole('alert')).toContainText('Enter a name. A project needs one.');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveValue('');
  await expect(page.getByRole('dialog', { name: 'Create a project' })).toBeVisible();
  await name.fill('Herb Garden');
  await expect(page.locator('.modal').getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Herb Garden', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('F-13/G-04: empty section name shows an inline error and keeps the modal open', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/projects/garden');
  await expect(page.getByRole('heading', { name: 'Garden Renovation', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add section', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'New section' })).toBeVisible();
  const name = page.getByLabel('Section name');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.modal').getByRole('alert')).toContainText('Enter a name. A section needs one.');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('dialog', { name: 'New section' })).toBeVisible();
  await name.fill('Compost');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'New section' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Compost', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('F-13/G-04: link with empty name and bad URL shows both inline errors; valid input saves', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/projects/garden');
  await expect(page.getByRole('heading', { name: 'Garden Renovation', exact: true })).toBeVisible();
  // "Add link" lives on the Resources tab, not the default Work tab.
  await page.getByRole('tab', { name: 'Links', exact: true }).click();
  await page.getByRole('button', { name: 'Add link', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Add resource' })).toBeVisible();
  const url = page.getByLabel('URL');
  // A mistyped URL errors live, wired as an inline alert on the field.
  await url.fill('notaurl');
  await expect(page.locator('.modal').getByRole('alert').filter({ hasText: 'Use a valid HTTP or HTTPS URL.' })).toBeVisible();
  await expect(url).toHaveAttribute('aria-invalid', 'true');
  // Submit with both fields bad: both errors, modal stays open, input kept.
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.modal').getByRole('alert').filter({ hasText: 'Enter a name. A resource needs one.' })).toBeVisible();
  await expect(page.locator('.modal').getByRole('alert').filter({ hasText: 'Use a valid HTTP or HTTPS URL.' })).toBeVisible();
  await expect(url).toHaveValue('notaurl');
  await expect(page.getByRole('dialog', { name: 'Add resource' })).toBeVisible();
  // Fix both: errors clear, save closes the modal and adds the link.
  await page.getByLabel('Name').fill('Seed catalogue');
  await url.fill('https://example.com/seeds');
  await expect(page.locator('.modal').getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Add resource' })).toHaveCount(0);
  // The new link shows in two places (the Work tab's context sidebar
  // stays mounted, plus the Resources list) — scope to the Resources
  // panel so the assertion is not ambiguous.
  await expect(page.locator('#project-tabs-panel-resources').getByText('Seed catalogue')).toBeVisible();
  expect(errors).toEqual([]);
});

test('D-126: no welcome panel on a fresh workspace; the board opens on the work', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  // The panel that used to sit above the board is gone in every mode.
  await expect(page.locator('.first-run')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Welcome to Axis' })).toHaveCount(0);
  // Local mode is the fixture, not a new account: no checklist in the strip.
  await expect(page.locator('.focus-checklist')).toHaveCount(0);
  await expect(page.locator('.board-guide summary')).toBeVisible();
  await expect(page.locator('.board-guide')).not.toHaveAttribute('open','');
  await page.locator('.board-guide summary').click();
  await expect(page.locator('.focus-strip')).toBeVisible();
  // The fixture work is untouched.
  await expect(page.locator('.sticky-card, .task-card', { hasText: 'Review the irrigation layout' })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('D-126: an emptied workspace shows no panel; the empty board keeps its one action', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await expect(page.locator('.first-run')).toHaveCount(0);
  // Clear the samples: the board becomes a real empty state, and it
  // survives a reload.
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Clear local workspace', exact: true }).click();
  await page.getByRole('checkbox', { name: /I understand this deletes everything here/ }).check();
  await page.getByRole('button', { name: 'Clear local workspace', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Workspace cleared');
  await page.goto('/board');
  await expect(page.locator('.first-run')).toHaveCount(0);
  // The strip says the workspace is empty in one line, with no panel above it.
  await expect(page.locator('.focus-strip')).toContainText('No tasks yet');
  const empty = page.locator('.empty-state');
  await expect(empty.getByRole('heading', { name: 'No tasks yet', exact: true })).toBeVisible();
  await expect(empty).toContainText('Add a task to your Inbox or Board. A title is enough.');
  await empty.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Capture a task' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.locator('.first-run')).toHaveCount(0);
  await expect(page.locator('.empty-state').getByRole('heading', { name: 'No tasks yet', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('F-04/G-13: the seeded workspace is fictional — no real product, person or link', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  const body = await page.locator('main').innerText();
  for (const leak of ['Trace', 'ahmdmshazly', 'Career', 'Research', 'Content studio']) {
    expect(body).not.toContain(leak);
  }
  await page.goto('/projects/garden');
  await expect(page.getByRole('heading', { name: 'Garden Renovation', exact: true })).toBeVisible();
  // Fixture links go to example.com only.
  const hrefs = await page.locator('.link-row a').evaluateAll((els) => els.map((a) => a.getAttribute('href')));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) expect(href).toMatch(/^https:\/\/example\.com\//);
  expect(errors).toEqual([]);
});

test.describe('G-02 mobile toast', () => {
  test.use({ viewport: { width: 360, height: 800 } });
  test('toast never covers the drawer footer at 360px', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
    // 'Review the irrigation layout' is in To do — the column the
    // mobile board shows by default (mobileStatus 'todo').
    await page.getByRole('button', { name: 'Review the irrigation layout', exact: true }).first().click();
    await page.locator('.drawer').waitFor();
    const archive = page.locator('.drawer-footer').getByRole('button', { name: 'Archive task', exact: true });
    await expect(archive).toBeVisible();
    // Trigger a toast while the drawer stays open: change the task status.
    await page.locator('.drawer-status-bar').getByRole('button', { name: 'In progress', exact: true }).click();
    const toast = page.locator('.toast');
    await expect(toast).toBeVisible();
    await expect(toast).toContainText('Moved to In progress');
    await expect(toast).toHaveClass(/toast-left/);
    const toastBox = await toast.boundingBox();
    const archiveBox = await archive.boundingBox();
    expect(toastBox).not.toBeNull();
    expect(archiveBox).not.toBeNull();
    expect(rectsOverlap(toastBox, archiveBox)).toBe(false);
    // The Archive button is clickable at its centre while the toast is up.
    const hit = await page.evaluate(() => {
      const a = [...document.querySelectorAll('.drawer-footer button')].find((b) => b.textContent.trim() === 'Archive task');
      const r = a.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === a;
    });
    expect(hit).toBe(true);
    // Focus the Archive button: still no overlap.
    await archive.focus();
    const toastBox2 = await toast.boundingBox();
    const archiveBox2 = await archive.boundingBox();
    expect(rectsOverlap(toastBox2, archiveBox2)).toBe(false);
    await archive.click();
    await expect(page.locator('.drawer')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('G-02 mobile toast at 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('toast never covers the drawer footer at 390px', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
    await page.getByRole('button', { name: 'Review the irrigation layout', exact: true }).first().click();
    await page.locator('.drawer').waitFor();
    const archive = page.locator('.drawer-footer').getByRole('button', { name: 'Archive task', exact: true });
    await page.locator('.drawer-status-bar').getByRole('button', { name: 'In progress', exact: true }).click();
    const toast = page.locator('.toast');
    await expect(toast).toBeVisible();
    const toastBox = await toast.boundingBox();
    const archiveBox = await archive.boundingBox();
    expect(rectsOverlap(toastBox, archiveBox)).toBe(false);
    await archive.focus();
    expect(rectsOverlap(await toast.boundingBox(), await archive.boundingBox())).toBe(false);
    expect(errors).toEqual([]);
  });
});

// G-04, cloud half (Slice 18, D-48 — the hold is retired): two fast edits
// while a cloud save is in flight — the second is QUEUED into the next
// batch, never refused, and BOTH persist. The plan's Slice 17 acceptance
// already allows "queued OR explicitly held" — this is the queue option.
// Needs the live preview project (D-33); the same contract is covered
// without the live project by the mocked test in `tests/e2e/auth.spec.js`
// ("cloud: two fast drawer edits both persist (mocked workspace API)").
// The local half (commit's boolean return) is covered by unit tests.
test.describe('G-04 cloud (live only)', () => {
  test.skip(!LIVE, 'axis-preview Firebase project is not set up yet (D-33); live e2e is pending');
  test('G-04 cloud: two fast drawer edits — both persist, second queued after the batch', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await page.getByRole('button', { name: 'Refine the garden timeline layout', exact: true }).first().click();
  await page.locator('.drawer').waitFor();
  // First edit starts a cloud save (2 s debounce); the second lands
  // while the first batch is still pending — it is queued, not refused:
  // no hold toast, the drawer stays open, and both edits persist.
  const title = page.getByLabel('Task title');
  await title.fill('Refine the garden timeline layout, revised');
  await page.getByLabel('Description').click();
  const desc = page.getByLabel('Description');
  await desc.fill('A second edit made while the first save is still in flight.');
  await page.getByLabel('Task title').click();
  // Neither edit is refused: no hold message, drawer still open, both
  // fields keep their text.
  // The pending-write notice used to live in a status strip above the page.
  // It is now the footer's own line, which is a polite live region, so a
  // screen reader still hears that a write is pending. Guard the same thing
  // against the new home: the region is live, no refusal copy appears, and
  // no error banner interrupts the edit.
  await expect(page.getByTestId('workspace-footer')).toHaveAttribute('aria-live', 'polite');
  // Presence, not just absence: while the write is in flight the live region
  // must carry the words a person hears. Assert the words themselves, not a
  // class or a role, because the words are what reaches the person.
  await expect(page.getByTestId('workspace-footer')).toContainText('Saving to cloud');
  await expect(page.getByTestId('workspace-footer')).not.toContainText('A cloud write is pending');
  await expect(page.locator('.error-banner')).toHaveCount(0);
  await expect(page.locator('.drawer')).toBeVisible();
  await expect(desc).toHaveValue('A second edit made while the first save is still in flight.');
  // Both edits persist: reload and read them back from the cloud doc.
  await page.waitForTimeout(5000);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await page.getByRole('button', { name: 'Refine the garden timeline layout, revised', exact: true }).first().click();
  await page.locator('.drawer').waitFor();
  await expect(page.getByLabel('Description')).toHaveValue('A second edit made while the first save is still in flight.');
  expect(errors).toEqual([]);
  });
});
