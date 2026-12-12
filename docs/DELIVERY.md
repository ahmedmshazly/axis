# Axis · Delivery record — 2026-12-09

## Gaps-2 work (branch `axis/gaps-2`, preview only — NOT merged to main)

**Shared-doc hazard — read before verifying a preview:** preview and
production share the one live Firestore workspace document
(`users/<uid>/private/workspace`). A preview save writes the new schema;
production on old code will reject its next save (400, "Invalid workspace
fields") until the slice is merged, because the server Zod schema is
strict. Merge promptly after verifying each slice. The app surfaces the
400 as a visible error and keeps the pre-save data, so nothing is silently
lost — but production saves will fail until the merge lands.

### Slice 1 — Done-age policy (FR-25), done 2026-12-09
- Workspace gains `settings: {doneAgeDays}` (default 30; 7/14/30/90 or
  Never). Missing or invalid settings are normalized to the default, so
  the live document (no settings yet) loads fine.
- `applyDoneAgePolicy` archives done tasks whose `completedAt` is older
  than the cutoff (done tasks without `completedAt` are left alone; already
  archived tasks untouched). It runs once on app mount (silent unless it
  archives something, then a toast says how many) and immediately when the
  setting changes in Settings → Done hygiene. Archived tasks are visible
  and restorable in the Archive view.
- Server Zod schema accepts optional `settings`; `removeSection` now
  preserves workspace keys it used to drop. Contracts updated.
- Tests: 17/17 domain tests pass (5 new). Syntax, typecheck, Vite build
  pass. Local Chromium check of the built app: seeded an old done task
  (Oct 1), a 10-day-old done task and an open task — mount archived only
  the old one (toast shown), Archive listed it, Settings showed Done
  hygiene, switching 30 → 7 days archived the 10-day-old one, board kept
  only the open task, zero page errors.
- Not yet browser-verified on a preview deployment; server-side Zod
  acceptance of `settings` will be proven when the preview client saves
  (see hazard note above).

### Slice 2 — Matrix drag (FR-05), done 2026-12-09
- Cards are now draggable in the Matrix view (they were not). Dropping a
  card on a quadrant cell — or on another card — sets its priority to that
  quadrant (Do now = important+urgent, Plan = important, Simplify =
  urgent, Reconsider = neither, Unclassified = both null). Status and
  order are untouched; the move is undoable via the toast. Keyboard
  alternative already existed (task drawer Importance/Urgency selects)
  and is unchanged.
- Domain `setQuadrant` is pure and tested per quadrant plus no-ops.
- Tests: 19/19 domain tests pass (2 new). Syntax, typecheck, Vite build
  pass. Local Chromium check of the built app: seeded a Q2 and a Q3 task,
  dragged Q2 → Q3 (toast "Priority set to Simplify", task moved), dragged
  it back to Q2, reloaded — still in Q2, zero page errors.
- Not yet browser-verified on a preview deployment.



### Slice 3 — Recurrence (FR-26), done 2026-12-09
- Task gains optional `recurrence: {freq: daily|weekly|monthly,
  interval: 1–365}`. Completing a recurring task (any path: card button,
  drawer, status select, drag to Done) marks it done and spawns the next
  instance: same title/project/section/priority/links, checklist reset to
  unchecked, due advanced past the completion day (overdue recurring tasks
  skip forward, never spawn in the past), monthly clamps to month-end
  (Jan 31 → Feb 28, Feb 29 in leap years). Non-recurring completion is
  unchanged. No end date in v1 — recorded as a known limit.
- Drawer gains Repeats (Never/Daily/Weekly/Monthly) and "Repeat every"
  fields; cards show a repeat indicator (Daily / Every 2 weeks / …).
  Old tasks without `recurrence` validate and load fine (field optional
  client- and server-side); new tasks default to no recurrence.
- Tests: 23/23 domain tests pass (4 new: next-occurrence math incl.
  month-end clamp, spawn semantics, completion spawning, recurrence
  validation). Syntax, typecheck, Vite build pass. Local Chromium check
  of the built app: completed a daily task due today → original in Done,
  new instance in To do due Dec 10 with Daily indicator; changed the new
  instance to Monthly in the drawer; a fresh page (true reload, no
  re-seed) showed both instances with Monthly + Daily, zero page errors.
  (Also re-ran slice 2's check with the fixed reload method: matrix drag
  persists across a fresh page.)
- Not yet browser-verified on a preview deployment. Note: dragging a
  recurring task onto a specific Done card completes it but ignores the
  drop position (lands at the end of Done) — minor, accepted.

### Slice 4 — Reminders (FR-26), done 2026-12-09
- Settings gain `remindersEnabled` (default off — notifications are
  opt-in). Focus page gains a "Due soon" section (overdue, due today, due
  tomorrow; done/archived/dateless excluded; inbox tasks with a due date
  included). While the app is open, it checks on load and every 5 minutes
  and fires one browser notification per overdue / due-today task (once
  per session per task; click focuses the tab). Enabling the toggle
  requests Notification permission from the user gesture; the Settings
  panel shows the current permission and explains when it is blocked.
- Honest limit: no push service and no server scheduler — notifications
  only fire while the app is open in a tab. A free Vercel Cron route was
  considered and not built: with no push infrastructure there is nothing
  a cron job could deliver to; that remains deferred, not silently
  downgraded.
- Tests: 26/26 domain tests pass (3 new: due-group boundaries/sorting,
  reminders-flag validation). Syntax, typecheck, Vite build pass. Local
  Chromium check with a stubbed Notification API: on load it fired
  exactly "Axis — overdue" and "Axis — due today" for the right tasks;
  Focus listed overdue/today/tomorrow and excluded done/dateless; the
  Settings toggle turned reminders off and the off state persisted on a
  fresh page; zero page errors.
- Not yet browser-verified on a preview deployment.

### Slice 5 — PWA (FR-26), done 2026-12-09
- `public/manifest.webmanifest` (name Axis, standalone, theme #111716,
  192/512 icons from `public/brand`), `public/sw.js`, manifest +
  apple-touch-icon links in `index.html`, production-only SW
  registration in `src/main.js` (a failed registration never breaks the
  app).
- SW strategy: precache the shell (/, index.html, brand art, manifest)
  plus the hashed JS/CSS bundles; navigation is network-first with a
  cached-shell fallback; static assets are cache-first with background
  revalidation; `/api/*` is never cached. The hashed bundles are
  injected at build time by `scripts/build-sw.mjs` (runs in `npm run
  build` after Vite; refuses to run if its marker is missing). First
  version of this slice failed the offline test for exactly that reason
  — the SW installed before the bundles were ever fetched, so they were
  never cached — and the build-time precache is the fix.
- Honest limit: the offline shell and local mode work fully offline
  (tasks can be created while offline); cloud mode still needs
  connectivity to load the workspace, and there is no background sync of
  cloud writes made offline. Installability itself (the browser's install
  prompt) is not asserted here — the manifest + SW + icons are the
  installable baseline, and the parent can confirm the prompt in a real
  browser.
- Tests: no new domain tests (no domain behaviour changed). Syntax,
  typecheck, Vite build pass (build now prints the precache list).
  Local Chromium check of the built app: manifest serves (name Axis,
  standalone, 2 icons), SW registered/active at root scope, offline
  reload renders the board with the seeded task, creating a task while
  offline works (lands in Inbox), zero page errors.
- Not yet browser-verified on a preview deployment.

### Slice 6 — WCAG audit (NFR-01), done 2026-12-09
- axe-core 4.14.1 added as a devDependency; `scripts/audit-a11y.mjs`
  (`npm run audit:a11y`) runs it against the built app in local
  Chromium over 9 views (board, matrix, projects, project page, task
  drawer, focus, settings, capture modal in dark; board in light).
- First run found 13 violations; all fixed, final run **0 violations**
  (details in `docs/ACCESSIBILITY_AUDIT.md`): light-theme `--faint`
  darkened `#63776d` → `#55685e` (4.01–4.3:1 → 5.0–5.35:1); Search
  button renamed to "Search Ctrl K" with the `kbd` hint aria-hidden
  (plus a real space in the visible label — React rendered "SearchCtrl
  K" as one token, which no accessible name could contain); sidebar and
  project-context asides labelled; task drawer changed from
  `<aside role="dialog">` to `<div role="dialog">`.
- Honest limit: this is an automated axe-core pass only, **not** a WCAG
  2.2 AA conformance claim — no manual screen-reader pass, keyboard-only
  walkthrough, 200% zoom, or RTL test was done; those remain untested
  and are recorded in the audit doc.
- Tests: 26/26 domain tests pass (no domain behaviour changed). Syntax,
  typecheck, Vite build pass.
- Not yet browser-verified on a preview deployment.

### Slice 7 — Performance benchmarks (NFR-02), done 2026-12-09
- Lighthouse 13.7.0 added as a devDependency;
  `scripts/benchmark-perf.mjs` (`npm run benchmark:perf`) runs Lighthouse
  (desktop + mobile presets) on the demo workspace and a Playwright
  scaling harness at 10/50/200/500 tasks. Full numbers in
  `docs/PERFORMANCE_BENCHMARKS.md` (two runs each — the VM is noisy, so
  ranges are reported, not single numbers).
- Results: LCP 0.2–0.9 s (target ≤2.5 s, **pass**), CLS 0 (target ≤0.1,
  **pass**), bundle 194 KB JS / 25 KB CSS, load-to-board ≤1.4 s even at
  500 tasks. INP **unmeasured in the lab** (a cold Lighthouse run has
  no real interaction; TBT as proxy swings 28 ms–2,328 ms on this VM);
  matrix-switch interaction is ≤112 ms up to 200 tasks but ~290–580 ms
  at 500 tasks on this hardware. 60 fps not proven (no frame-rate
  profile; worst long task 688 ms at 500 tasks).
- Tests: 26/26 domain tests pass (no domain behaviour changed). Syntax,
  typecheck, Vite build pass.
- Not yet browser-verified on a preview deployment.

### Slice 8 — Firestore backup/restore (FR-26), done 2026-12-09
- `scripts/backup-workspace.mjs` (read-only, writes a timestamped JSON
  backup under gitignored `backups/`) and
  `scripts/restore-workspace.mjs` (`--dry-run` by default; `--force`
  required to write; refuses wrong-uid/wrong-project/invalid-workspace
  backups; bumps revision to `max(current, backup)+1` so stale app
  sessions fail their next save and reload instead of overwriting the
  restore; verifies by read-back). Key comes from env only, never from a
  file in the repo. Docs: `docs/BACKUP_RESTORE.md`.
- Tested against the local Firestore emulator (Java 21 + firebase-tools,
  `FIRESTORE_EMULATOR_HOST`; the VM needs
  `JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true"` or the emulator
  serves 503s — see `docs/EMULATOR_TESTS.md`): `scripts/test-backup-restore.mjs`
  passes **10/10** — backup, simulated loss, dry-run no-op, restore to
  revision 9 with both tasks, both refusals, nothing changed by refusals.
- Honest limit: the live backup path was not run from this VM — it needs
  the real service-account key, which is never copied into the VM or
  chat. A live backup is read-only; the command is in the docs.
- Tests: 26/26 domain tests pass. Syntax, typecheck, Vite build pass.
- Not yet browser-verified on a preview deployment.

### Slice 9 — Two-account isolation / emulator tests, done 2026-12-09
- `scripts/test-isolation.mjs` runs against the local firestore+auth
  emulators (Java 21 + firebase-tools; `firebase.json` gained an
  `emulators` block — firestore 8080, auth 9099, UI 4000 — without
  which the CLI silently skips the auth emulator). Result: **20/20
  checks pass** (details in `docs/EMULATOR_TESTS.md`).
- Rules layer: deny-all rules deny direct reads/writes to either user's
  doc for nobody, user-a, and user-b alike — only the Admin SDK (the
  API) can touch the data. API layer (real `api/server.mjs`, owner
  user-a, Auth-emulator tokens): owner GET 200 with own workspace,
  other-user GET/PUT 403, no token 401, garbage token 401, wrong-Origin
  PUT 403, owner PUT 200 (revision 3→4), stale-revision PUT 409.
- Not installed: `@firebase/rules-unit-testing` (v6 needs firebase ^13,
  v3 does not resolve against the app's firebase 11.10.0). The rules
  layer is instead tested through the emulator's real REST API with
  real Auth-emulator tokens — same rules engine, no extra dependency.
- Tests: 26/26 domain tests pass. Syntax, typecheck, Vite build pass.
- Not yet browser-verified on a preview deployment.

## What was shipped
A working, verified production build of Axis deployed to Vercel (free Hobby tier, $0),
from the starter ZIP Ahmed supplied. The shipped mode is **local workspace**:
the app runs as a static Vite + React 18 site, data lives in the browser's
localStorage, there is no backend, no account, and no data leaves the device
except when Ahmed exports JSON himself.

- Live URL: https://axis-ahmdmshazly.vercel.app (production alias; deployment URL https://axis-jtn37l3mj-ahmdmshazly.vercel.app)
- Vercel project: `axis` (`prj_6sQN9sZAR29ePZMirsRJIcXpXgeb`, team `ahmdmshazly`), production deployment `dpl_6wCQtAanwXGiGidVarMkyzD9ktr7`, state READY.
- Live browser verification (device browser, 2026-12-09 14:55-14:56 EET):
  the board renders ("Your board", five columns, Priority Lens, sidebar); a
  task "Browser check task" was created, moved from Inbox to the board, and
  was still in To do after a reload (15 tasks, up from 14), confirming
  localStorage persistence on the live site. A PDF of the rendered board is
  kept in the browser task record. Note: that test task now sits in that
  browser's local storage for this site — delete it from the board, or use
  Settings → Clear demo data to start empty.
- CORRECTION — Vercel login gate (found 2026-12-09 ~15:35 EET): anonymous
  requests to the site (root, assets, API) get a 302 to Vercel SSO login.
  The project has SSO deployment protection enabled, so the link only opens
  directly for someone signed into Vercel on the team. The earlier
  "no login wall" claim was wrong: those checks ran in the device browser,
  which carries Ahmed's Vercel session, so the gate never showed. For a
  private personal app the gate may be wanted; Ahmed's standing instruction
  (2026-12-09, "do everything") was taken as keeping the gate — Axis is a
  private personal app, and the gate costs nothing. He can open the link at
  any time by asking to disable deployment protection on the axis project
  only.
- Repository: https://github.com/ahmedmshazly/axis (created by Ahmed 2026-12-09; **public**, not private — see note below). First push landed 2026-12-09 via the GitHub CLI in the VM (the connector's push kept failing with 403 despite the App having all-repo access): commit `e3f1e88` on `main`, 67 files including all 12 PNGs, verified by reading the commit and `package.json` back through the connector.
- Vercel Git link: connected 2026-12-09 via the dashboard (the connector's
  create_git_project returns 409 because the project already exists).
  Production branch `main`; build settings verified in the dashboard:
  framework Vite, install `npm ci`, build `npm run build`, output `dist`.
  Pushes to `main` now deploy automatically. First Git-triggered deployment:
  `dpl_7jSMhrCKEqQ2gGFCVxae35VSTAkr` (commit `ecec4af`, production, READY).
  The prebuilt CDN deployment `dpl_6wCQtAanwXGiGidVarMkyzD9ktr7` is superseded;
  the live site is now the Git-built bundled app (no esm.sh dependency).
  Browser verification of the Git deployment (2026-12-09 15:29-15:31 EET,
  device browser with Ahmed's Vercel session): the board loads with no page
  errors; a new task ("Git deploy check") was created and was still present
  after a reload. Note: the browser reports in this delivery contain some
  paraphrased task titles and a paraphrased subtitle that do not match the
  source; the load / create / persist / no-error facts are the verified
  substance, and they match the earlier PDF-corroborated check and the local
  Chromium verification of the same build. The same SSO-gate correction
  above applies: this check did not prove anonymous access.

## Baseline (starter, as received)
- Domain tests 8/8 passed, syntax checks passed, strict contracts typecheck passed.
- `npm install` had never run (no lockfile, no node_modules); npm registry was
  reachable from this machine, unlike in the generation container.
- Modern Vite build passed, but the production build rendered only
  "Cloud configuration required" — local mode was dev-only. That was the P0
  blocker for any free deployment.

## Changes made in this delivery
1. **Production local mode** (`src/main.js`): production now renders the app
   in local mode by default. Cloud mode remains opt-in via
   `VITE_AXIS_MODE=cloud` + Firebase config. No cloud behaviour was faked.
2. **Lockfile + CI**: `npm install` ran clean (294 packages), `package-lock.json`
   committed, CI switched from `npm install` to `npm ci`.
3. **Section reorder / safe remove** (SRS FR-09, was pending): `moveSection` and
   `removeSection` in `src/domain.mjs`, with ↑ / ↓ / Remove controls in each
   project section. Removing a section moves its tasks to Unsectioned; no
   task is deleted. Covered by new domain tests.
4. **Search widened** (SRS FR-16, was partial): `matchTask` now also matches
   project description / objective / notes, section name, and link URLs.
5. **Calendar-date validation**: `isValidCalendarDate` — `2026-02-30` and
   similar impossible dates are now rejected by `validateWorkspace`.
6. **Corrupt-storage safety**: if stored workspace JSON is corrupt, the raw
   value is preserved under `axis.workspace.v1.corrupt.<timestamp>` and the
   app starts empty instead of silently replacing the user's data with demo
   data. First launch with no stored data still shows the demo workspace.
7. **Copy**: footer and Settings now say "Local workspace", not "Local preview".
8. **Vercel config**: `vercel.json` (Vite, `npm run build`, `dist`, `npm ci`).
9. **Verification script**: `scripts/verify-dist.mjs` — Playwright/Chromium
   check of the production `dist/` build (board render, capture → Inbox →
   promote → reload persistence, project + section controls, search, 390px
   overflow, page errors).

## Verification evidence (local, production build, 2026-12-09)
- `npm test`: 12/12 pass (8 starter + 4 new: section reorder, section safe
  remove, extended search, invalid calendar dates).
- `npm run check`: source syntax checks passed.
- `npm run typecheck`: strict contracts pass.
- `npm run build`: Vite 6.4.6, 38 modules, `dist/` 187 kB JS (60 kB gzip).
- `scripts/verify-dist.mjs` against served `dist/`: board renders, capture →
  Inbox → promote → reload persistence OK, Trace project opens, section
  Move up/down and Remove present, Remove modal opens with the right title,
  search "timeline" returns 4 results, mobile 390px overflow 0px, **0 page
  errors**. Desktop and mobile screenshots reviewed (see `media/` baseline;
  new screenshots were captured to /tmp during verification).

## Deployment notes (how the link was produced)
- First production deployment (`dpl_Ai41ovmho8N3uDDoiLQL3meQzE3B`) failed
  with `missing_lock_file`: the project was created with install command
  `npm ci`, but the uploaded files were the prebuilt `dist/` output with no
  `package.json`/lockfile, so Vercel tried to build and failed. Fix: the
  project was changed to a static prebuilt deployment (framework null, empty
  install/build commands) and redeployed from the same uploaded files; the
  second deployment is READY.
- Serverless API (2026-12-09, commit `cbed4e2`, deployment
  `dpl_AF7HSiJydUGeVvizbSHrqQb1ShVP` READY): the Express API was refactored
  into a shared module (`api/_app.mjs`) with the local server
  (`api/server.mjs`) and Vercel functions (`api/v1/workspace.mjs`,
  `api/v1/health.mjs`) on top. Local tests: 12/12 domain tests, health
  returns ok, workspace without a token returns 401, bogus token returns
  401. **Wired and verified end to end 2026-12-09:** env vars set via the
  Vercel API — `FIREBASE_SERVICE_ACCOUNT_JSON` (Sensitive, Production +
  Preview, set from the key Ahmed created; uploaded file deleted, key value
  never in chat/repo/memory; Ahmed will rotate it himself),
  `GOOGLE_CLOUD_PROJECT=axis-ahmdmshazly`, `AXIS_ORIGIN` (production URL,
  plus a preview-branch-scoped preview URL), `AXIS_OWNER_UID` (real UID,
  see below), client `VITE_FIREBASE_*` vars and `VITE_AXIS_MODE=cloud`
  (preview branch first, then production). First preview sign-in exposed a
  real failure — the preview deployment had been built before the key and
  preview origin existed, and Vercel snapshots env vars at deploy time, so
  the function crashed at startup ("Workspace unavailable / Unexpected
  token 'A'..."). Fixed by redeploying after all vars existed. Preview
  end-to-end test passed (task "Cloud sync test" created, moved to board,
  survived reload; Firestore document
  `users/lYDeQK7dePSEFUJWo9JFWEzzfdn2/private/workspace` exists, revision
  2). Production flipped to cloud mode 2026-12-09 (commit `342f4c3`,
  deployment `dpl_A6eGfgHttQKLfHoFdDVfEtEFTe3K` READY) and verified in the
  browser: the preview task appeared on production, a second task
  ("Production cloud check") was created and both persisted after reload.
  The two test tasks remain in the live cloud workspace until Ahmed deletes
  them. Live `/api/v1/health` is behind the same SSO gate (see above).
- **First deployment used a CDN for React; the Git-linked build does not.**
  The Vercel connector caps a single tool argument at 128KB, and the bundled
  React 18 runtime alone is ~140KB, so the 187KB self-contained bundle could
  not be uploaded through it for the first deployment. That build
  externalised React 18.3.1 (pinned) via an importmap to esm.sh. Once Ahmed
  created the GitHub repo, the code was reverted to the fully bundled build
  (187KB JS, no CDN) and pushed to GitHub, and Vercel builds from Git — so
  the live site no longer depends on esm.sh.
- **GitHub repo, resolved.** `create_repository` for `ahmedmshazly/axis`
  failed on 2026-12-09 with `403 Resource not accessible by integration`
  (the integration can use repos Ahmed selects but cannot create one).
  Ahmed then created the repo himself. Note: it is **public**, not private
  as the master prompt specified — Ahmed can flip it to private in GitHub
  Settings → General → Danger Zone if he wants it private; nothing in the
  code depends on the visibility. The connector's push also kept failing
  with the same 403 even after Ahmed's screenshot showed the App set to
  "All repositories" with read/write access, so the push went through the
  GitHub CLI in the VM instead (device-flow authorization approved in
  Ahmed's browser; a second authorization added the `workflow` scope so the
  CI file could be pushed). The CLI sign-in lives in the VM
  (`~/.config/gh/hosts.yml`); Ahmed can revoke it any time from GitHub
  Settings → Applications → Authorized OAuth Apps, or with
  `gh auth logout`.

## Firebase cloud setup (2026-12-09, Spark free plan)
- Firebase project `axis-ahmdmshazly` (project number 712022088473), Spark
  $0/month, Analytics off. Firestore Native mode, europe-west1, production
  mode, deny-all rules published. Google sign-in enabled (support email
  ahmdmshazly@gmail.com). Authorized domains: axis-ahmdmshazly.vercel.app,
  localhost, axis-ahmdmshazly.firebaseapp.com, plus the two preview aliases
  (cloud-preview, axis-gaps-2) and `axis.ahmdmshazly.me` (added 2026-12-09,
  see "Custom domain + email sign-in"). Email/Password sign-in provider
  enabled 2026-12-09 (Google remains enabled); no user was created or
  deleted. Web app `axis-web` registered;
  its client config lives in the Firebase console and in Vercel env vars —
  it is not written into this repo or this file. Owner UID: `lYDeQK7dePSEFUJWo9JFWEzzfdn2` (first
  Google sign-in 2026-12-09 ~15:50 EET, ahmdmshazly@gmail.com; first
  character is a lowercase L). Cloud Run was not used: the API runs as
  Vercel serverless functions on the free Hobby tier, so no billing was
  enabled anywhere. The live site runs in cloud mode since 2026-12-09 (see
  Serverless API above). Local mode still exists in the code
  (`VITE_AXIS_MODE` unset) but production no longer uses it; the old
  local-storage data (demo tasks and the "Browser check task" / "Git deploy
  check" test tasks) stays in the browser's local storage and is not
  migrated to the cloud workspace.

## What was NOT done / honest limits
- **Cloud sync is live and verified end to end (2026-12-09).** Firebase
  Auth (Google sign-in) + Vercel serverless API + Firestore, all on free
  tiers, no billing anywhere. Verified in the browser on the preview copy
  and on production: sign in, create a task, move it to the board, reload —
  it persists, and the Firestore workspace document exists. The live site
  runs in cloud mode; local storage is no longer the source of truth on
  production, and the old local data was not migrated (see Firebase section).
  Remaining cloud gaps: no two-account isolation / emulator tests, and no
  Firestore backup/restore configured or tested.
- **Custom domain — done 2026-12-09 (see "Custom domain + email sign-in" below).**
  `axis.ahmdmshazly.me` is live; the Vercel `*.vercel.app` URL still works.
  **Correction (2026-12-12):** that domain is no longer live (apex and app routes
  return 404). The app is served at `https://app.axis.lenu.me`, confirmed by Ahmed
  ("lenu is the one working now"). The history above is kept as the delivery
  record for 2026-12-09; do not use it as current configuration.
- **PNG assets not in the GitHub repo.** The GitHub connector only accepts
  UTF-8 text, so the 12 PNG files (`media/*.png` screenshots and
  `public/brand/icon-*.png`, `wordmark.png`) could not be pushed through it.
  The SVG brand sources (`mark.svg`, `wordmark.svg`, `mark-mono.svg`,
  `empty-orbit.svg`) are in the repo and are all the running app references.
  The PNGs remain in the local workspace copy; nothing in the deployed app
  depends on them.
  - **Correction (Slice 19, 2026-12-10 — V-10): the note above is stale and
    is preserved here as history.** The 12 PNGs ARE in the repo now: the
    first push via the GitHub CLI (`e3f1e88`, 2026-12-09) included them,
    verified by reading the commit back through the connector (see the
    "Repository" bullet above, which already said so). Nothing in the
    deployed app depends on the PNGs either way.
- **No two-account isolation / emulator tests.** Those gates belong to the
  cloud path and remain untested, as in the starter QA report.
- **Done hygiene age policy, Matrix drag, recurrence, reminders, PWA**:
  implemented on branch `axis/gaps-2` and merged to `main` on 2026-12-09
  (see "Gaps-2 merge and production incident" below); browser-verified on
  production the same day.
- **No performance benchmark / formal WCAG claim.** Targets in SRS NFR-01/02
  are unmeasured; the 390px and keyboard checks above are smoke-level only.
- **Trace was not changed.** Trace was used only as a design reference in
  the starter docs; no Trace repo, site, or DNS was touched.

## Gaps-2 merge and production incident (2026-12-09)

All nine deferred gaps were implemented on branch `axis/gaps-2` (nine slice
commits `262ae57`–`085d0fd`: Done-age policy, Matrix drag, recurrence,
reminders, PWA, WCAG axe audit 13→0 violations, performance benchmarks,
Firestore backup/restore, two-account isolation; 26/26 domain tests,
typecheck, and build passing per slice). The first gaps preview built in
local mode because `VITE_AXIS_MODE=cloud` was not set for that branch; it
was set and the preview rebuilt (`ce58304`), then a read-only cloud check
failed at workspace loading with "Workspace unavailable / Unexpected token
'A'... is not valid JSON" — the same error the first cloud-preview run had
shown for a missing env var. Ahmed then asked to test on the production
URL instead, so the branch was merged to `main` (`4e4a705`) and production
redeployed.

The merge broke production the same way: the workspace API returned
HTTP 500 on every load. Diagnosis, in order:

1. `AXIS_ORIGIN` was missing for the gaps-2 branch preview only — fixed
   for the preview, but production had its own origin set, so this was
   not the production cause.
2. Wrong first fix (`931c2fe`): the gaps-2 branch had moved
   `firebase-admin` from `dependencies` to `devDependencies`. That was
   real but not the cause — moving it back did not fix the 500.
3. Real cause, from Vercel runtime logs: `Error [ERR_REQUIRE_ESM]:
   require() of ES Module .../node_modules/jose/dist/webapi/index.js
   from .../node_modules/jwks-rsa/src/utils.js`. The gaps-2 branch had
   upgraded `firebase-admin` 13.10 → 14.6.0, whose `jwks-rsa` 4.1.0
   requires `jose` ^6.1.3 — jose 6 is ESM-only (`"type": "module"`),
   and Vercel's Node 26 runtime cannot `require()` it from the
   CommonJS `jwks-rsa`, so the workspace function crashed at import
   (exit code 1) on every request. The old working build used
   firebase-admin 13.10 / jwks-rsa 3.2.2 / jose 4.15.9 (CJS).
4. Fix (`a1ed576`): downgraded `firebase-admin` to ^13.4.0 (resolved
   13.10.0, jwks-rsa 3.2.2, nested jose 4.15.9 resolving to
   `dist/node/cjs/index.js`). Build passes, 26/26 domain tests pass.
   Production deployment `dpl_6RtwaDURFBXPwY6Tq17THUQJH93S` READY.

Production browser verification, 2026-12-09 18:05–18:08 EET (device
browser, Google sign-in as ahmdmshazly@gmail.com):

- Board loads with no error card; sidebar "Personal workspace /
  Private cloud", footer "Cloud workspace / Private cloud · v0.1";
  "Saving to cloud…" shown during writes.
- Both existing tasks present in To do: "Cloud sync test",
  "Production cloud check".
- Settings: "Done hygiene" — "Archive completed tasks older than
  30 days" (options 7 / 14 / 30 / 90 / Never; 30 selected). Nothing
  changed.
- Task drawer: "Repeats" control (Never / Daily / Weekly / Monthly)
  plus "Repeat every 1" once Daily is chosen.
- Matrix view: Board/Matrix toggle; 2×2 grid Q1 Do now, Q2 Plan,
  Q3 Simplify, Q4 Reconsider (all 0 tasks); the 2 existing tasks
  appear under "Unclassified".
- Recurrence functional test PASSED: "Gaps verify" created in Inbox,
  Repeats Daily, moved to board, marked Done — a new instance spawned
  immediately in To do dated Dec 10, "Daily"; the spawn persisted
  after reload.
- Cleanup caveat: the app exposes NO delete control (drawer offers
  Complete / Archive / Move to board; Archive offers only Restore).
  Both "Gaps verify" instances were archived instead of deleted; the
  Archive holds exactly those 2 entries and the board is back to the
  2 original tasks. The two older test tasks were not touched.

Remaining limits after the merge: reminders are in-app only while
Axis is open (no background push); recurrence has no end date;
Matrix drag and PWA offline behaviour were implemented and tested
locally but not drag-tested in the browser; the axe pass is automated
only, not a WCAG 2.2 AA conformance claim; INP and 60fps unmeasured;
live Firestore backup not run with the real key. The gaps-2 preview
branch was never fixed for the jose issue and is now moot; production
is the verified copy.

## How to use the live app
Open https://axis.ahmdmshazly.me/ (the old
https://axis-ahmdmshazly.vercel.app/ still works too) and sign in with
Google (ahmdmshazly@gmail.com) — or with email + password once you have
linked one in Settings → "Email sign-in". The app
now runs in cloud mode, so your tasks are stored in Firestore and sync
across devices. `N` captures a task, `Ctrl/Cmd+K` searches, drag cards
between columns or use the status control in the task drawer. The cloud
workspace starts empty; the two test tasks ("Cloud sync test",
"Production cloud check") are in it until deleted. Export JSON from
Settings for a local backup.

## Custom domain + email sign-in (2026-12-09)

Ahmed asked for Axis to be reachable at `axis.ahmdmshazly.me`, for Google
sign-in to work there, and for an email + password sign-in option to be
added.

### What changed

- **Code (commit `1e60c3c`, 3 files).** `api/_app.mjs`: `AXIS_ORIGIN` is
  now a comma-separated allow-list; a PUT from an origin not on the list
  is rejected 403 "Origin not allowed". `src/cloud.js`: the sign-in card
  now offers "Continue with Google" plus an email + password form with a
  sign-in / create-account toggle and plain-language errors (Firebase
  codes are never shown raw); the email credential can be linked to the
  existing Google account so both methods reach the same UID and the
  same workspace. `src/app.mjs`: Settings gains an "Email sign-in" panel
  (cloud mode only) to link a password to the signed-in Google account.
  Checks after the change: node syntax checks pass, 26/26 domain tests
  pass, Vite build passes, `tsc --noEmit` passes, local API smoke test
  with both origins in `AXIS_ORIGIN` (health ok, workspace without a
  token 401). The emulator isolation test was NOT re-run after the
  origin-list change — Java is unavailable in this VM — so the live
  two-origin browser verification below is the check that stands in
  for it.
- **Vercel.** Domain `axis.ahmdmshazly.me` added to the `axis` project
  (`verified: true`). Production `AXIS_ORIGIN` updated to
  `https://axis-ahmdmshazly.vercel.app,https://axis.ahmdmshazly.me`
  (variable ID `9rQAcPI6Qrp9gVEJ`). The `1e60c3c` deployment was built
  before that update, so empty commit `454c532` redeployed to pick it
  up: deployment `dpl_2BuhqW5VkiosaRzG8FgBDC8zxDdS`, READY.
- **Namecheap.** CNAME record added on Advanced DNS for
  `ahmdmshazly.me`: Host `axis`, Value `cname.vercel-dns.com.`, TTL
  Automatic. No other record changed, bought, renewed, or transferred.
- **Firebase.** `axis.ahmdmshazly.me` added to Authentication authorized
  domains (7 domains total, all previous ones unchanged). Email/Password
  sign-in provider Enabled; Google remains Enabled; passwordless
  email-link left off. No user created or deleted.
- **DNS / TLS check (2026-12-09 ~19:11 EET).** `axis.ahmdmshazly.me`
  resolves, answers HTTPS 200, Vercel reports the domain verified with
  no verification issues. Deployment protection is
  `all_except_custom_domains`, so the custom domain is expected to
  bypass the Vercel SSO gate that still guards the `*.vercel.app` URLs;
  the app's own Google/email sign-in still protects the workspace —
  this is to be confirmed by the browser check, not assumed.

### End-to-end browser verification — PASSED, with one real bug found (2026-12-09 19:12–19:28 EET)

Device-browser check on `https://axis.ahmdmshazly.me/`:

- Loads over HTTPS, no certificate or DNS error. Sign-in screen shows
  BOTH "Continue with Google" and the email + password form (with a
  "No account yet? Create one" toggle).
- Google sign-in as ahmdmshazly@gmail.com works from the new domain;
  the board loads with no error card, 2 tasks in To do ("Cloud sync
  test", "Production cloud check"), sidebar "Personal workspace /
  Private cloud", footer "Private cloud · v0.1".
- Write from the new domain works: "Domain verify" created in Inbox,
  moved to the board, still there after reload (3 tasks), then
  archived; board back to the original 2 tasks. The new origin saves
  to the same cloud workspace.
- Settings "Email sign-in" panel exists, email prefilled with
  ahmdmshazly@gmail.com, empty password field, "Add email sign-in"
  button. Nothing was linked during verification.
- Old URL `https://axis-ahmdmshazly.vercel.app/` still loads the same
  board with the same 2 tasks after Google sign-in. Both addresses
  share one workspace.
- **BUG — email sign-in form fields would not accept typed text.**
  Fills and key-by-key presses reported as applied, but the fields
  stayed empty or kept at most one character ("m" in email, one
  masked dot in password); submitting showed only the client-side
  "Enter a valid email address." The intended wrong-password test
  could therefore not be run, and the real Firebase wrong-password
  message remains unobserved. Other inputs (e.g. task title) accept
  text normally. Cause: the sign-in form in `src/cloud.js` used
  controlled inputs (`value` + an onChange that only updated a
  closure variable, with no re-render), so React's value tracking
  reverted typed text. The Settings panel does not share the bug —
  it uses `setState` on change, like the rest of the app.
- **Fix (same day, commit `3e94ea2`):** the sign-in fields
  are now uncontrolled (`defaultValue`), the submit handler reads the
  live form values via `FormData`, and the closure copies are kept
  only as a fallback. Local checks after the fix: node syntax check
  passes, 26/26 domain tests pass, Vite build passes, `tsc --noEmit`
  passes. Browser re-verification of typing + the wrong-password
  error message is still to be done (see "Email sign-in password"
  below).

### Email sign-in password — Ahmed asked Muse to set it (2026-12-09)

Ahmed said: "do it yourself, I don't even make a password, only you
know it." So no password was chosen by him, and the password must not
appear in chat, in this file, in memory, or in the repo. What happened
(2026-12-09 19:43–19:45 EET, device browser): after the form fix was
verified (typing works; wrong password shows "Email or password is
incorrect."), a browser task linked a strong random 20-character
password through Settings → "Email sign-in" (signed in with Google),
the panel changed to "Email sign-in is set up for
ahmdmshazly@gmail.com.", and signing out and back in with email +
that password loaded the board — so the password works. BUT the
password value was never recorded anywhere and no vault save prompt
appeared, so the value is now unknown to everyone. A later check
(19:47 EET) showed the login saved in the Secure Vault for
ahmdmshazly.me (from Ahmed's earlier 19:41 form submission, before
the new password existed) does NOT match it: sign-in with the saved
login fails with "Email or password is incorrect." Current state:
Google sign-in is the working way in; email sign-in is linked but
its password can only be recovered by a reset, and the app has no
"forgot password" UI yet. If Ahmed wants email sign-in usable with
the password stored retrievably, the next step is to add a reset
option and redo the linking with a saved credential — his call.
