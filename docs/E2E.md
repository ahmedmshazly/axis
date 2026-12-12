# End-to-end tests

Two deployables, one runner: Playwright drives a local **production build** of
each, never a live URL.

| Project | What it builds | Serves on | Tests |
| --- | --- | --- | --- |
| `app` | repository root (`vite build` + service worker) | `127.0.0.1:4173` (`scripts/preview.mjs`) | `tests/e2e` |
| `site` | `web/` (prerender + sitemap) | `127.0.0.1:4174` (`scripts/preview-site.mjs`) | `tests/site` |
| `prerender` | `web/` again, JavaScript off | `127.0.0.1:4174` | `tests/site/prerender.spec.js` |

The site project and the prerender project share one static server
(`scripts/preview-site.mjs`), which maps `/pricing` to `web/dist/pricing/index.html`
and answers `404.html` for anything else, the way Vercel does. It is deliberately
not `vite preview`: a preview server answers the home page for any path it cannot
map, which would make both a route test and a no-JavaScript test measure the
wrong page in both directions.

## How to run

```bash
npm run test:e2e              # everything: app, site and prerender (the gate runs this)
npm run test:e2e:app          # product only
npm run test:e2e:site         # public website only
npm run test:e2e:prerender    # the no-JavaScript acceptance test only
```

Each command builds what it tests first, so a green run describes what would
ship. Playwright starts and stops both servers itself.

## What it costs

Measured on this machine, 4-6 workers, including the builds. Counts are
executed tests from `npx playwright test --list` on this SHA, not `test(`
occurrences (route loops generate cases, so grep undershoots):

| Suite | Tests | Wall clock |
| --- | --- | --- |
| app | 155 | ~3 min 30 s |
| site | 131 | ~1 min 20 s |
| prerender | 26 | ~20 s |
| `npm run test:e2e` together | 312 | ~5 min 10 s |

CI pins 2 workers (see `playwright.config.js`): the suite's failures were
load timeouts, and 2 is the CI default made explicit.

CI adds `npm ci` (~60 s cold, cached after) and the browser download.

## The merge gate

`scripts/e2e-gate.mjs`, wired into `.github/workflows/ci.yml` as the
`e2e-gate` job.

- The test job checks out the pull request's **head** commit (not GitHub's merge
  ref), so the SHA it records is the SHA under review. On a push event there
  is no pull request and it checks out the pushed commit.
- After the suite it records the head commit and the base commit the run was
  measured against to `e2e-tested-sha.txt`, and uploads that as an artifact.
  The base comes from the PR event on pull_request, and from origin/main's tip
  at record time on push.
- The gate job downloads the artifact and compares **both** against the current
  head and base: the PR's head/base on pull_request, the pushed commit and the
  current origin/main tip on push. A main that moved since the run fails the
  gate.
- **No branch name is read anywhere.** The inputs are commit SHAs and nothing
  else.

The gate runs on push as well as pull_request, so a SHA-push merge is gated
exactly like a PR merge. The merger must still re-verify `git ls-remote
origin main` equals the recorded base immediately before pushing, because
main could move between the gate going green and the push.

Two SHAs, because two things can move under a green run:

| Attack | Result |
| --- | --- |
| Nothing moved | PASS |
| Stale artifact pointing at an older head | FAIL - "the tests ran on ... but this pull request now points at ..." |
| A commit pushed after the artifact was written (branch moved) | FAIL - same comparison |
| Head unchanged, base moved | FAIL - "the tests ran against base ... but this pull request now targets ..." |
| Artifact does not record a base | FAIL - a moved base cannot be ruled out |
| No artifact at all (red suite, or upload lost) | FAIL - the gate `needs` the suite |

All six were exercised against the real script on 2026-12-11. The base case is
the one a head-only gate lets through: the same head SHA can merge cleanly into
a new base and produce a tree nobody ran.

Locally:

```bash
npm run e2e:record-sha
node scripts/e2e-gate.mjs --pr-sha "$(git rev-parse HEAD)" --base-sha "$(git rev-parse HEAD~1)"   # PASS
node scripts/e2e-gate.mjs --pr-sha 0000000000000000000000000000000000000000 --base-sha "$(git rev-parse HEAD~1)"  # FAIL
```

## What is covered

**App** (155): capture, inbox promote, pointer and keyboard drag, Move to…,
complete with undo, archive and restore, delete behind confirmation, board
filters and their URLs, search and the command palette, the task drawer and its
focus trap, checklist, recurrence and end dates, project pages and tabs,
import/export, settings, account, plan and billing states, admin (mocked),
onboarding, deep links, the `/ui` component harness, axe, 390px touch targets,
500-task render and search bounds, and the save-failure banner for a 500 and
for a 409 that outlives the adapter's rebase.

**Site** (131): every route in `web/src/routes.mjs` asserts its own h1, title,
description, canonical, social card and a floor of real body copy; every
internal link on every page is fetched and must answer 200; the demo board is
driven (capture, refuse an empty capture, sort, complete, reset, reload loses
nothing saved, no request leaves the origin); the pricing table's nine rows are
checked cell by cell and the page is proven to take no payment; the sitemap,
robots.txt, noindex on `/motion` and the real 404; the footer and the phone
menu; and no sideways scroll on any route at 390px and 360px.

## What is not covered, and why

- **Live cloud**: Firebase Auth, Firestore, real Google sign-in. Needs
  credentials and a real project. Covered instead by the emulator suites
  (`test:isolation`, `test:backup-restore`, `test:account`, `test:admin`,
  `test:billing`) and by mocked API routes in `tests/e2e`.
- **Payments**: no real Polar checkout. No test spends money.
- **Email delivery**: sends are mocked; whether a message arrives is not
  asserted anywhere.
- **Live URLs**: Vercel is not deploying `main`, so nothing tests
  `axis.ahmdmshazly.me` or `axis-site-zeta.vercel.app`.
- **Cross-browser**: chromium only. WebKit and Firefox would triple the time.
- **Visual regression**: no screenshot baselines. Layout is checked by
  overflow, touch-target and font-size assertions, not by pixel diff.
- **Load**: no concurrency or soak testing beyond the 500-task bounds.

## Mutation proof: does each test actually fail?

Eight cases, run against the real build: break the thing, watch the test go red,
put it back. One line each, with the assertion that failed.

| # | What was broken | Test that went red | The assertion that failed |
| --- | --- | --- | --- |
| 1 | Pricing heading: "more room" to "more space" | site: `/pricing renders its own page` | `toHaveText(h1)` |
| 2 | Pricing row renamed: "Active tasks" to "Live tasks" | site: `the two plans are both named, with their prices` | `Active tasks row` count |
| 3 | Demo empty-capture message: "Give it a title first." to "Give it a title." | site: `an empty capture is refused` | `toHaveText(notice)` |
| 4 | Footer "Pricing" link pointed at `/pricing-old` | site: `every internal link on every route resolves` | `/pricing-old is not a route in the site's own table` |
| 5 | Board heading "Your board" to "Your tasks" | app: `root redirects to board` | `toBeVisible(heading "Your board")` |
| 6 | `role="alert"` removed from the save-failure banner | app: `a 409 that outlives the rebase` | `toHaveAttribute("role", "alert")` |
| 7 | `.ed-wrap { min-width: 1200px }` on the site | site: `/pricing has no sideways scroll at 390px` | **did not go red at first** - see below |
| 8 | The page CTA's `href` changed from the app URL to `/checkout` | site: `there is no checkout on the site` | `toHaveAttribute("href", /^https:\/\/axis/)` |

**Case 7 is the important one.** The first run of that mutation passed. The
sideways-scroll test compared `documentElement.scrollWidth` with its client
width, and an `overflow: hidden` ancestor clamps that number, so a page whose
content was 1200px wide inside a 390px window still looked like it fit. The test
could not have caught the defect it was written for. It now also asserts that no
element's right edge passes the viewport, and the same mutation goes red with
the offending elements named (`div.ed-wrap right=1200`). That is the "test that
passes hardest when the feature is absent" failure mode, caught by trying to
break it.

Case 8 needed two attempts: the first edit injected a `<button>` into JSX text
and broke the build, so the run measured the previous `dist` and reported green.
A mutation that does not build is not a mutation. The second version changes the
shared CTA's `href`, builds, and goes red.

## Found while building this suite

1. **No prerendered body text, on all 26 site routes - fixed.** When this suite
   was written `/how-it-works` was 3,043 bytes with no body copy, so a crawler or
   a reader without JavaScript got an empty page. `tests/site/prerender.spec.js`
   was the acceptance test: 26 routes, 26 red. On d95f564 all 26 pass with
   JavaScript off, each asserting its own h1 and a sentence of its own copy, and
   the project now runs inside the gated `npm run test:e2e` with no
   continue-on-error. The only failure left when it went green was mine: my
   chosen sentence for `/changelog` was the word "Axis", which that page's copy
   does not contain.
2. **The served head and the browser's head disagreed on two routes - fixed.**
   `/contact` (the served description names the address, the page's own `Seo`
   call does not) and `/motion` (the long description vs the table's short one).
   Both are fixed on d95f564. `KNOWN_HEAD_DRIFT` is empty and the test is a
   plain test: it passes on every route today and fails on a third drift.
3. **The site's phone menu button was 36px tall - fixed.** Under the 44px
   minimum the app itself enforces (G-05). The test asserts the standard now,
   with no annotation: every control at least 44px at 390px wide, menu closed and
   open, on `/`, `/pricing`, `/faq` and `/demo`, inline sentence links and the
   demo's row-sized inputs excluded by the same reasoning. Green on d95f564.
4. ~~A hard reload can show a stale switch after a put-back.~~ **Closed: not a
   defect, and not mine either.** The commercial lane reproduced the sequence
   with a mock that actually applies the write: after the failed save the switch
   is on locally and the server is off; after the reload the banner is up and
   the switch reads off because the app is showing the server's copy, which is
   correct; after `Put it back` the server holds the value from exactly one
   PATCH and the banner clears; after a second hard reload the switch is still
   on. The false reading comes from a mock that acknowledges a write with a new
   revision and never merges the delta, so the app looks saved while the server's
   copy stays off. Every mock in this suite that returns a revision merges the
   delta through `applyDelta` in `tests/e2e/auth.spec.js`; a fixture that lies
   produces findings worse than no findings.

## Withdrawn finding: the 409 kept-copy defect

I first reported that after a 409 the app never offered the kept copy back, and
pinned it with `test.fail()`. That was wrong, and it was wrong in my test, not
in the app: the test called `page.unroute('**/api/v1/workspace')` before
reloading, which also removed the shared mock and let a queued flush land, save
the change and clear the draft. With the 409 kept mounted across the reload - the
state a person is actually in - the draft banner appears, `Put it back` saves it,
and the banner clears. Both tests now pass with no annotation, and the conflict
copy on 022a2b6 says exactly what happens ("A copy is kept on this device:
reload to see the latest, then put it back").

The second harness fault in the same test: `page.unroute(pattern)` removes every
handler for that pattern, not just the one you registered, so it also unmounted
the shared mock. It is a boolean flag on the handler now.

## Still to do

Nothing on the list above is unproven. Open work belongs to other lanes: the
prerender fix (all 26 routes), the two head drifts, the phone tap targets, and
the stale-switch-after-reload question in item 4.

## Two ways this suite can lie (found 2026-12-12)

Both were found while writing `tests/e2e/stale-chunk.spec.js`, and both are
generic: they can make any test pass or fail for a reason that is not the
product.

1. **A stale preview server.** `playwright.config.js` uses
   `reuseExistingServer` outside CI, so if a `scripts/preview.mjs` from an
   earlier run is still listening on 4173 (or the site preview on 4174), the
   suite reuses it and tests a `dist/` that is not the working tree. A
   "fail-before" check then passes against the fixed bundle. If a run behaves
   impossibly well, check those two ports first; `CI=1` forces a fresh build
   and no reuse.
2. **The service worker.** It precaches every asset and serves them
   cache-first, and its own fetches are not intercepted by `page.route`. A
   test that intercepts an asset URL can therefore never see its own 404.
   Block it with `test.use({ serviceWorkers: 'block' })` in any spec whose
   subject is a failed asset load. `claims.spec.js` keeps it on deliberately,
   because the worker is the thing under test there.

Also: do not assert a reload by counting navigations. `framenavigated` fires
for the initial `about:blank`, so a correct run and a reload loop can count
the same. Count the request the reload is supposed to make instead.
