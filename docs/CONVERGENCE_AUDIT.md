# Project Axis — Operation Convergence Audit & Release Handoff

Date: 2026-12-13  
Baseline commit (`origin/main`): `0d8d47c` (`docs(copy,visuals): the six page defects, and the registry's bundle rule`)  
Reference package: `Axis-Operation-Direction-FINAL-OD100.zip` (bit-exact verified: `PASS: 3740 files match`; forked from `26dadc7`, 10 commits behind `0d8d47c`)  
Integration branch: `convergence/od100-main`  
Runtime: Node.js `v24.21.0` (`engines.node: "24.x"`, enforced via `--engine-strict`)

---

## 1. Executive Summary

Operation Convergence integrated the approved visual direction, architecture, components, public website, and backend improvements from **OD-100** into the live **Axis** production repository (`0d8d47c`) while preserving every newer production refinement, resolving all 12 independent QA findings (`Q99-01`..`Q99-12`), fixing 22 latent strict-TypeScript errors, fixing 10+ additional accessibility, focus-management, sync, and responsive defects discovered during mounted verification, and executing the complete automated, emulator, accessibility, and performance verification suite on Node 24 LTS.

The resulting repository is a single coherent product — not two design systems stitched together — with **zero axe-core violations across 26 light/dark views**, **950/950 unit tests**, **32/32 site-contract tests**, **5/5 Firebase Auth + Firestore emulator security suites**, and full mounted Playwright end-to-end verification across the application, website, and 27 prerendered static routes.

---

## 2. Comparative Feature & Architecture Convergence Matrix

| Capability / System | Classification | Disposition & Engineering Outcome |
|---|---|---|
| **Runtime, CI, Docker & Vercel Contract (`Q99-01`, `Q99-09`, `Q99-03`)** | Known defect / Conflicting | Aligned `package.json`, `web/package.json`, `.nvmrc`, `Dockerfile`, `.github/workflows/ci.yml`, and `vercel.json` to **Node 24 LTS (`24.x`)** with `npm ci --engine-strict`. Reordered CI `e2e-gate` to depend on `verify`, `website`, and `api-emulator`; hardened `scripts/e2e-gate.mjs` with `--require-fast-forward` ancestry and `HEAD^{tree}` recording/verification. |
| **Service Worker & Offline Shell (`Q99-02`, `Q99-06`, `Q99-07`)** | Known defect | Fixed `public/sw.js` to validate same-origin `2xx` HTML responses before updating cached shell (`event.waitUntil`), scoped cache cleanup strictly to `axis-shell-` prefix, and returned explicit `503` offline `Response` rather than rejecting fetch promises. Added `tests/sw.test.mjs`. |
| **Polar Billing Sandbox Guard (`Q99-08`)** | Known defect | Hardened `src/polar.mjs` with strict `new URL()` validation rejecting userinfo, query/hash, non-`/v1` paths, non-HTTPS production origins, and redirects (`redirect: 'error'`). Live billing remains disabled. Expanded `tests/polar.test.mjs`. |
| **Schema, Domain & Task Subtask Hierarchy** | Shared + New Gap Closed | Adopted OD-100's `src/date-model.mjs`, `src/task-hierarchy.mjs`, `src/schema.{mjs,ts}`, `src/goals-progress.mjs`, and `src/domain.mjs` (extending `actorSignature(t, p, g = null)`). Closed newly discovered subtask-hierarchy sync/rebase gaps: `src/cloud-diff.mjs` preserves `['goalId','milestoneId','goalOptOut','parentId','subtaskOrder']` on omit and adds `omitsSavedHierarchy`; `api/_app.mjs` blocks hierarchy clobber on stale-client `PUT`; `src/goals.mjs` clears `parentId`/`subtaskOrder` on legacy backup import; `src/cloud-rebase.mjs` detaches subtasks whose parent was concurrently deleted (`repairTaskHierarchyRefs`). Added `tests/hierarchy-sync.test.mjs`. |
| **Project vs. Goal Visual Identity (`0d8d47c`)** | Conflicting | Combined OD-100's privacy-safe workspace-derived identity registry (`src/identity/*`, zero private IDs/titles in public bundle) with `main`'s `0d8d47c` container geometry: **projects render in a rounded square** (`data-kind="project"`), **goals render as a bare mark** (`data-kind="goal"`, no enclosing ring). |
| **Brand System, Tokens, Typography & Light/Dark Themes** | OD-100 adoption | Adopted OD-100's complete brand asset suite (`public/brand/*`, `scripts/brand-assets.mjs`), warm parchment + deep pine editorial tokens (`src/styles/tokens.css`), light-first default (`resolveTheme`), reduced-motion tokens, and strict zero-hex-outside-tokens gate. |
| **Unified Filters & AskBox** | Shared (Integrated Best of Both) | Adopted OD-100's unified multi-route filter system (`src/features/filters/*`) and retired duplicate pre-OD-100 `FilterPanel`, while porting all 4 of `main`'s post-`26dadc7` refinements: in-flow 3-column desktop `.filter-detail`, question-phrased legends, dual-count `mine` footer, expanded safe Ask synonyms, and comma-list URL fallback. |
| **Task Workspace (`/task/:id`) & Quick Drawer (`TaskDrawer`)** | Shared (Integrated Best of Both) | Adopted OD-100's two-column `/task/:id` editor + subtask management + quick drawer, and integrated 5 convergence upgrades: human-formatted `<time dateTime={iso}>{dateLabel(iso)}</time>` dates (fixing `0d8d47c` defect #6), capitalized recurrence frequency, `fieldWriterLabel` hints on `status`/`goalId`/`oversight`/`gate`, guarded `ArrowLeft`/`ArrowRight` stepping on `/task/:id`, and hybrid Delete/Archive behavior (Delete returns to `taskSource?.path ?? '/board'` with undo toast; Archive stays inspectable inline with immediate Restore). |
| **Board, Matrix, Inbox, Focus, Projects, Goals, Decisions, Agent Activity, Archive, Settings, Account, Admin** | Shared + OD-100 Adoption | Upgraded every app surface to the OD-100 component and layout system, kept Goals UI strings out of the board entry bundle (`GoalsView.tsx` lazy chunk), preserved `2eee94d` deterministic drag-and-drop and sidebar badge semantics, and fixed mounted defects found in E2E & axe audits. |
| **Public Website (`web/`)** | OD-100 Adoption + Copy Scrub | Adopted OD-100's 27-route prerendered website, deterministic SVG art library (`130` files), interactive `/demo`, `/pricing`, feature/solution pages, and trust docs. Scrubbed leaked internal QA/checkpoint disclaimers from public pages while keeping honest product boundaries (sandbox-only billing, no third-party audit, no automated retention job). Dated Privacy & Terms `13 December 2026`. |
| **Historical Docs & Evidence Footprint (`Q99-10`)** | Outdated / Redundant | Retained OD-100's `docs/` specifications without committing the 175 MB / 2,917-file `evidence/operation-direction/` archive. Rewrote `README.md`, `START-HERE.txt`, and `.env.example` for Node 24 LTS and `https://app.axis.lenu.me/`. |

---

## 3. Defects Found & Fixed Beyond OD-100

During mounted verification on Node `v24.21.0`, the following real defects (absent or unexecuted in OD-100's offline Node 22 sandbox) were identified and fixed:

1. **22 Strict TypeScript Errors in `src/`**: Fixed real bug `s.title` → `s.name` in `src/features/capture/CaptureDialog.tsx`, added missing `filterScope` prop to `AxisProps`, removed invalid `title` prop in `AuthFrame.tsx`, and typed strict parameters across `CommandPalette`, `SortableTable`, `ActorMark`, `BoardView`, `AskBox`, `use-filters`, `TaskDrawer`, `ControlTowerView`, and `task-hierarchy.mjs`.
2. **Subtask-Hierarchy Sync & Rebase Protection**: Added preserve-on-omit + `omitsSavedHierarchy` guard (`src/cloud-diff.mjs`, `api/_app.mjs`), legacy backup `parentId: null` normalization (`src/goals.mjs`), and concurrent parent-deletion repair (`src/cloud-rebase.mjs`).
3. **`taskPlan()` Default Crash**: Fixed `src/task-hierarchy.mjs` when called without a `tasks` array (`tasks = []`).
4. **Lazy Nested-Dialog Focus Restoration Bug (`Dialog.tsx`, `DrawerImpl.tsx`)**: `DialogImpl` was lazy-loaded after `DrawerImpl` marked `.drawer` `inert`, causing `document.activeElement` to blur to `<body>` before focus capture. Moved synchronous trigger-focus capture to outer `Dialog.tsx` and switched `DrawerImpl` inert toggling to `useLayoutEffect`.
5. **Accessible Labeling on `<select>` Inside `<label>`**: Fixed `web/src/pages/demo.tsx` and `src/features/owners/OwnersEditor.tsx` to use explicit sibling `<label htmlFor>` + `<select id>` pairs so accessible names do not concatenate selected option text.
6. **WCAG 2.5.3 (`label-content-name-mismatch`) & Heading Order (`heading-order`)**: Fixed sidebar theme toggle (`Shell.tsx`), Board priority tiles & Matrix map buttons (`BoardView.tsx`), Project section actions (`ProjectPage.tsx`), and `/task/:id` `<h2>` Work/Checklist headings (`TaskDrawer.tsx`) — achieving **0 axe-core violations across 26 light/dark views**.
7. **Mobile Navigation Modal Containment (`Shell.tsx`)**: Set `inert` and `aria-hidden="true"` on `.topbar` while the mobile navigation drawer is open, eliminating duplicate `Close navigation` controls in the accessibility tree.
8. **Admin Drawer Scrolling (`AdminUsers.tsx`)**: Wrapped drawer content in `.drawer-body` so actions stay scrollable within the viewport.
9. **Mobile Touch Target & Chip Overflow (`ask-final.css`, `task-card.css`, `Q99-12`)**: Enforced `44px` minimum height on `.ask-form input` for mobile/coarse pointers and `120px` truncated `.goal-chip` max-width at phone widths (`<=640px`).
10. **Reduced-Motion Consistency (`buttons.css`, `layout.css`)**: Ensured all `.button` controls (including `.topbar .button`) transition via `var(--m-respond)` and drop cleanly to `0s` when reduced motion is enabled via setting or OS media query.
11. **Goals Bundle Isolation (`copy.mjs`, `GoalsView.tsx`)**: Moved `GOALS_EMPTY` out of `src/copy.mjs` into the lazy `GoalsView.tsx` chunk so zero Goals UI strings ship in the board entry bundle.

---

## 4. Verification Results (Node `v24.21.0`)

| Gate | Command | Result |
|---|---|---|
| Static, Copy & Brand Checks | `npm run check && node scripts/brand-assets.mjs --check` | **PASS** (146 files, 1,217 UI strings, brand SVGs matched) |
| Website Static, Art & SEO Checks | `npm --workspace web run check && npm --workspace web run check:seo` | **PASS** (130 art files, 27 routes, 54 head tags) |
| TypeScript Strict Check (App + Web) | `npm run typecheck && npm --workspace web run typecheck` | **PASS** (0 errors) |
| Unit & Contract Tests (App + API) | `npm test` | **PASS** (`950 / 950` passed, 0 failed) |
| Site Contract Tests | `node --test web/scripts/site-contract.test.mjs` | **PASS** (`32 / 32` passed, 0 failed) |
| Production Builds | `npm run build && npm --workspace web run build` | **PASS** (26 precached SW assets; 27 prerendered site routes) |
| Firebase Emulator Security & API Suites | `test:isolation`, `test:backup-restore`, `test:account`, `test:admin`, `test:billing` | **PASS** (all 5 suites exit 0 against isolated Auth + Firestore emulators) |
| Accessibility Audit (`axe-core`) | `npm run audit:a11y` | **PASS** (`26` views across light + dark themes: **0 violations**, `PAGE ERRORS: []`) |
| Performance Benchmark | `npm run benchmark:perf` | Desktop Lighthouse `0.79` (LCP `1.1s`, CLS `0.014`); Mobile Lighthouse `0.76` (LCP `5.6s` lab-throttled, CLS `0.076`); Scaling `10→500` tasks load-to-board `589–1027ms`, matrix switch `139–394ms` |
| Full Mounted E2E (`app` + `site` + `prerender`) | `npm run test:e2e:all` | **PASS** (`646` passed, `0` failed, `3` skipped in `6.7m`) |

### Verified Build Artifact Digests

- `dist/` tree SHA-256: `94968a8d29ac5a0ae295ada2894a490ae05921e63538d2cfbf645079ab36edf6`
- `web/dist/` tree SHA-256: `7d3e3437a5fc193bf74934aaca81149d68125727fc7c083be59e003f7204b5c2`
- `dist/index.html` SHA-256: `d6229add2ab4181a96542269f0823a1fdd8edf059b87e48448a3f28c27ccea95`
- `dist/sw.js` SHA-256: `d34f7dc93e0a1cd4483d34bfff0a4fcacade16d5a468e2b047e46cfad7c86502`
- `web/dist/index.html` SHA-256: `bec4525abd0a95ebbb375042ceb5f8bdeae5be89ffd8875b5ff1fb7623ba1346`

---

## 5. Data Migration, Deployment & Rollback Procedures

### Data Compatibility & Migration
- Existing Firestore workspaces (`schemaVersion: 1` or `2`) remain fully compatible with zero destructive schema migrations required.
- Legacy tasks without `expectedDate`, `deadline`, `parentId`, `subtaskOrder`, or `owners` normalize cleanly on read and import (`src/schema.mjs`, `src/goals.mjs`).
- Server-side `api/_app.mjs` deploys atomically with the frontend on the `axis` Vercel project; older cached browser tabs that omit newer identity or subtask-hierarchy fields cannot overwrite saved fields (`omitsSavedIdentity`, `omitsSavedHierarchy`, and `applyDelta` preserve-on-omit).

### Deployment Checklist
1. Ensure Vercel projects `axis` (`app.axis.lenu.me`, root `.`) and `axis-site` (root `web`) accept Node `24.x` (`package.json` `engines.node: "24.x"` overrides Vercel project defaults; verify build logs confirm Node 24.x).
2. Keep `POLAR_API_BASE` unset or pointed strictly to `https://sandbox-api.polar.sh/v1` — live payments remain disabled.
3. Merge `convergence/od100-main` into `main` (fast-forward) and push `origin main`. Both `vercel.json` and `web/vercel.json` auto-deploy `main` only (`"git":{"deploymentEnabled":{"main":true,"**":false}}`).
4. Post-deploy smoke verification:
   - `GET https://app.axis.lenu.me/api/v1/health` returns `200 OK`
   - Verify CSP headers match `index.html` / `web/index.html` inline script SHA-256 hashes
   - Verify sign-in, workspace load, task edit/save, and `/pricing` + `/demo` on the public website.

### Rollback Procedure
- **Instant Vercel Rollback**: Promote the previous production deployment in Vercel (`vercel rollback` or Vercel Dashboard → Deployments → Promote) for `axis` and `axis-site`.
- **Git Rollback**: Baseline pre-convergence production commit is **`0d8d47c`**. Revert or reset `main` to `0d8d47c` and push to redeploy the prior release; no Firestore schema downgrade is needed because added fields are strictly additive and optional.

---

## 6. Remaining Limitations & Transparent Disclosures

- **Billing**: Live Polar billing is intentionally disabled; Pro pricing ($6/mo, $48/yr) and 14-day trial operate in sandbox/entitlement mode until explicitly enabled by the owner.
- **Entry Bundle Size**: `dist/assets/index-*.js` is ~646 kB uncompressed (~204 kB gzipped), primarily due to Firebase Auth/Firestore client SDK + core React/Radix/board code. Mobile lab-throttled Lighthouse LCP is `5.6s` (desktop LCP `1.1s`). Further code-splitting of Firebase Auth/cloud modules behind dynamic `import()` when `VITE_AXIS_MODE=cloud` is a worthwhile follow-up optimization.
- **Security Audit & Automated Retention**: As honestly stated on `/security` and `/privacy`, Axis has not undergone a third-party penetration test and has no automated server-side deletion/retention cron beyond user-initiated account deletion.
- **External Credentials & Host Verification**: Production Firebase service-account rotation, custom domain DNS verification, and live-account sign-in remain owner-only operations.
