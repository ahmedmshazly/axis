# Slice 7 — Foundation B: JSX/TS migration + single shared schema + router — log

## What this slice did

Converted the whole UI from the one-class `src/app.mjs` (~43 KB, `h`/`el`/`btn`
helpers) into `*.tsx` feature modules, with TypeScript `strict: true` across
`src/`, React 18.3.1 (no React 19 upgrade), one shared Zod schema consumed as
typed props by every component, and React Router with real URLs. Behaviour is
unchanged — a structural migration, not a redesign: every view, interaction
and token value survived, verified by pixel comparison against the Slice 6
baseline (§7).

## Files

| File | Change |
|---|---|
| `src/schema.mjs` (new) | THE single shared schema: `StatusSchema`, `ProjectStatusSchema`, `AccentSchema`, `ResourceSchema`, `SectionSchema`, `ChecklistItemSchema`, `RecurrenceSchema`, `TaskSchema`, `ProjectSchema`, `SettingsSchema`, `WorkspaceSchema`, `WorkspacePayloadSchema`; `isValidCalendarDate`/`safeUrl` live here (the schemas need them; `domain.mjs` importing this file would otherwise be a cycle) and `validateWorkspace` (Zod `safeParse` + relationship checks, first-issue → legacy message, returns input unchanged on success — callers rely on object identity for the undo path). |
| `src/schema.ts` (new) | Typed view of the shared schema — all types via `z.infer` (`Status`, `ProjectStatus`, `Accent`, `Priority = boolean \| null`, `Resource`, `Section`, `ChecklistItem`, `Recurrence`, `Task`, `Project`, `Settings`, `Workspace`, `WorkspacePayload`) plus `WorkspaceResponse`/`WorkspaceAdapter` carried over unchanged from `contracts.ts`. The ONLY place component code gets workspace types from. |
| `src/domain.mjs` | Rewired to the shared schema: `STATUSES`/`PROJECT_STATES`/`COLORS` derive from the schema enums; `isValidCalendarDate`/`safeUrl`/`validateWorkspace` re-exported; local definitions removed. JSDoc `@typedef` + `@param`/`@returns` annotations on the Workspace/Task-returning functions (`task`, `project`, `focus`, `dueGroups`, `moveTask`, `completeTask`, `setQuadrant`, `deleteTask`, `deleteProject`, `removeSection`, `moveSection`, `normalizeWorkspace`, `applyDoneAgePolicy`, `emptyWorkspace`, `demoWorkspace`, `addChecklistItem`, `nextOccurrence`, `spawnRecurrence`, `defaultSettings`) so TS sees the same canonical types the components use instead of the imprecise types inferred from the `.mjs` (see §3). Demo fixture rows typed as `[string, string \| null, Status, boolean \| null, boolean \| null, number?]` tuples. |
| `src/components/icons.tsx` (new) | `Icon({name, size=17})`, all 29 paths verbatim from `icons.mjs`, `aria-hidden` by default, stroke 1.65. |
| `src/components/controls.tsx` (new) | `Button`, `Field` (clones child with `aria-label`), `TextInput`, `TextArea`, `SelectInput`. Render the exact DOM the old helpers produced. One behaviour contract preserved from the class's `btn()`: `className: opts.className \|\| 'button'` — a falsy className (including `''`) becomes `'button'`. Found by the visual diff (§7): the view-switch's unselected button lost its `.button` min-height and the board toolbar lost 7px. |
| `src/components/format.ts` (new) | `pretty`, `statusLabel`, `labelQ`, `dateLabel`, `boolOpts`, `boolVal`, `parseBool`, unchanged from the class. |
| `src/components/rows.tsx` (new) | `LinkRow`, `EmptyState`, `PageTitle` (the old `title()` helper). |
| `src/components/Menus.tsx` (new) | `TaskMenu`, `ProjectMenu` (Open + Delete via `askDelete`). |
| `src/components/Shell.tsx` (new) | `Sidebar` (NavLinks with `end`; inbox count always shown, incl. 0; project nav with dot + favourite ★; theme toggle), `Topbar` (breadcrumb from pathname; project name on project pages; New task uses pathname-derived `projectId`, `inbox=!projectId`), `CorruptError` (exact copy incl. curly apostrophe in "couldn't"). |
| `src/components/Modals.tsx` (new) | All nine dialog types (capture, project, editProject, section, section-remove, link, replace, search, confirm-delete). Capture Status select still clears `inbox` on change (F-09 is Slice 17's rebuild); search has no footer action; confirm-delete uses `role="alertdialog"` + `aria-describedby="confirm-delete-desc"`. |
| `src/state/axis.tsx` (new) | `AxisProvider` + `useAxis()` + `AxisProps` + `ModalState` (discriminated by `type`) + `AxisContextValue`. Direct translation of the class: state fields, refs for latest values, `commit` (validates via shared schema, localStorage write when not remote, remote save with revert-on-error, undo via `dataRef.current === next` check, "A cloud write is pending" guard), `notify`, `patchTask`/`patchProject`/`move`/`setQuadrant`/`moveSection`, `navigateTo` (closes detail/menu, then `navigate(path)`), `openModal`/`closeModal` (30ms focus timeout; confirm-delete focuses `.modal-footer.cancel-btn`), `modalPatch`, `openCapture`, `createTask`/`createProject` (read modal from `modalRef`, NOT from a `setModal` updater — side effects inside an updater were caught and fixed during development), `openDetail`/`closeDetail` (drawer-close focus via `useEffect` on `detail`), `toggleMenu`/`closeMenu`, `askDelete`, `confirmDelete` (project branch compares `window.location.pathname` to `/projects/${id}` instead of the class's `projectId` state), `toggleTheme`, `setDensity`, `exportData`, `restoreCorrupt`, `startFresh`, `importData`, `checkReminders`, mount effect, keydown effect (re-registers on `[modal, detail, menuFor]` so it never sees stale state). The class's `createTask` early return on blank title (leaving the modal open) is preserved. |
| `src/features/board/TaskCard.tsx`, `BoardView.tsx` (new) | HTML5 DnD kept (Slice 9 replaces it). G-17: filters live in URL search params (`project`, `priority`, `view`, `backlog`, `done`; only non-default values written; `/board` alone = all defaults, matching the class's `nav()` filter reset). `mobileStatus` stays local state. |
| `src/features/projects/ProjectsView.tsx`, `ProjectPage.tsx` (new) | Grid + project cards; hero, summary, Work/Resources/Notes tabs (local `tab` state reset on `id` change via `useEffect`), section rows with `TaskRow`, context sidebar. The duplicate `aria-label="Status"` is PRESERVED (drawer Status select + project-page context Status select) — Slice 8's G-18 fix, not this slice's. Edit-project modal is opened with explicit fields only (`id, name, description, objective, target, color`) — NOT a whole-project spread, because `Project['status']` is not assignable to `ModalState['status']` (task `Status`); the modal action constructs the patch from editable fields only. |
| `src/features/focus/FocusView.tsx`, `src/features/inbox/InboxView.tsx`, `src/features/archive/ArchiveView.tsx` (new) | Direct translations of the `simplePage()` branches. |
| `src/features/settings/SettingsView.tsx` (new) | All sections; email-sign-in form state moved here from App state (only Settings uses it); Theme select's odd behaviour preserved (onChange ignores the value and toggles); Clear demo data uses `emptyWorkspace()`; done-age select commits `applyDoneAgePolicy`. |
| `src/features/tasks/TaskDrawer.tsx` (new) | Full drawer incl. checklist form with the Slice 1 `namedItem('item')` fix, `stamp()` for archive. Recurrence interval patch is `t.recurrence ? { ...t.recurrence, interval: n } : null` (spreading `Recurrence \| null` widens `freq` to optional and fails typecheck). |
| `src/App.tsx` (new) | `BrowserRouter` + `AxisProvider` + Shell; routes `/board`, `/inbox`, `/focus`, `/projects`, `/projects/:id`, `/archive`, `/settings`; `/` → `/board`; unknown paths → `/board` (the class had no 404 — an unknown view fell through to Settings; the redirect is the router equivalent of "land somewhere sane"). Drawer, modals, toast render above the routed view, as the class rendered them above the view switch. |
| `src/main.tsx` (new) | From `main.js`: `createRoot`, cloud-mode dynamic import of `./cloud.js` → `mountCloud(root, App)`, else `root.render(<App />)`, SW registration in PROD only. |
| `src/cloud.tsx` (new) | Typed conversion of `cloud.js` — same flows, same copy, same plain-language error mapping. Only change is mechanical: `createElement` calls are JSX and the shell renders the routed `App` instead of the `createApp(React)` factory. Sign-in fields stay uncontrolled (`defaultValue` + form-read on submit) — the 2026-12-09 device-browser bug was controlled inputs whose `value` React reverted, so typed text vanished. Do not "fix" this back to controlled inputs. |
| `src/vite-env.d.ts` (new) | `/// <reference types="vite/client" />` (for `import.meta.env`). |
| `src/app.mjs`, `src/icons.mjs`, `src/contracts.ts`, `src/main.js`, `src/cloud.js` (deleted) | Replaced by the files above. `contracts.ts` was imported by nothing. |
| `api/_app.mjs` | Server unified on the shared schema: imports the shared schemas and composes its payload schema via `.extend()` + `.strict()`, layering only transport limits (`id` regex, `short` max 500, `text` max 20000, `time` datetime, `date` regex-only for due/scheduled/target so `'2026-02-30'` still passes Zod and is caught by the relationship validator exactly as before, array caps, complete-settings requirement). |
| `index.html` | Script src `/src/main.js` → `/src/main.tsx`. |
| `tsconfig.json` | `include: ["src/**/*"]`, added `"jsx": "react-jsx"`, `"allowJs": true`. `strict: true`, `noEmit`, `skipLibCheck`, NodeNext module/resolution kept. |
| `package.json`, `package-lock.json` | `react-router-dom` `7.18.7` (`--save-exact`). See §2. |
| `playwright.config.js` | webServer command `npm run build && npm run preview` (the preview now serves `dist/`, see below). |
| `vercel.json` | SPA fallback rewrite added: `{ "source": "/((?!api/).*)", "destination": "/index.html" }`. See §5. |
| `scripts/preview.mjs` | Rewritten: serves `dist/` with SPA fallback (a path with no file extension serves `dist/index.html` so deep links load; a missing file WITH an extension is a real 404). Keeps `PORT` env (default 4173) and 127.0.0.1 bind. |
| `scripts/check.mjs` | `node --check` list: removed `src/app.mjs`, `src/icons.mjs`, `src/main.js`, `src/cloud.js`; added `src/schema.mjs` (`.tsx` is covered by `typecheck`). |
| `scripts/audit-a11y.mjs` | Light-theme step now navigates back to the board before the reload: with real routes a reload stays on the current route (`/settings`), it no longer always reboots to the board as the old class did. |
| `scripts/browser-smoke.py` | Rewritten against the built preview (goto `/` on :4173, link roles for nav, `page.reload()` for persistence instead of `ReactDOM.unmountComponentAtNode`/`mountAxis()`); builds first. |
| `scripts/verify-dist.mjs` | Projects nav click `getByRole('button')` → `getByRole('link')`. |
| `preview/` (deleted), `scripts/make-standalone.mjs` (deleted) | RETIRED. The preview harness loaded `src/app.mjs` raw in the browser via vendored React 16; TSX cannot be loaded raw, so the harness is replaced by serving `dist/` (see `scripts/preview.mjs`). `make-standalone.mjs` concatenated `app.mjs` and cannot bundle TSX. |
| `tests/e2e/flows.spec.js` | Sidebar nav clicks `getByRole('button', {name: 'Projects'})` → `getByRole('link', …)` (nav items are now links; `.nav-item` locators unchanged). |
| `tests/e2e/routes.spec.js` (new) | Deep-link suite (G-17): `/` → `/board` redirect; direct nav to `/board`, `/settings`, `/projects/trace`; refresh persistence on `/projects/:id` and on a filtered board URL; board URL with filters (`?project=trace&priority=q1`) pasted in a new tab → same view + filters; unknown route → `/board`. |

## 1. Router version decision

**`react-router-dom` 7.18.7, pinned exact.** Latest 7.x stable at install time.
Peers are `react >=18`, `react-dom >=18` (verified via `npm view` for both
7.11.0 and 7.18.7 before installing), so React 18.3.1 is supported — no React
19 upgrade. Install completed with exit 0; `git diff --stat` for the package
files was clean: `package-lock.json` +68 lines only, no registry re-resolution
churn, no other dependency upgraded. The package is resolvable in the shared
symlinked `node_modules` (verified: `node_modules/react-router-dom/package.json`
exists; build passes).

## 2. Schema unification — strictness decisions

Base schemas match what the client loader accepted before, with two deliberate
tightenings where the old client validator was silent but the server already
rejected the data on PUT (so no syncable workspace can contain it): text fields
must be strings, flags must be booleans, objects are `.strict()`. Data
violating the schema is a named corrupt-data error with the Restore path
(F-02), never silent loss.

Deliberately NOT in the base schemas (they stay API transport limits in
`api/_app.mjs`): title/text/link length maxima, array caps (500 tasks / 100
projects), the `^[\w-]{1,128}$` identifier shape, ISO-datetime format for
`createdAt`/`updatedAt`.

Two loader leniencies the server does not share, both intentional: `settings`
may be `null` and `doneAgeDays` may be absent; the loader tolerates partial
settings and `normalizeWorkspace` fills defaults.

**A/B verification (server):** old inline Zod (extracted from
`HEAD:api/_app.mjs`) vs new composition, plus old vs new `validateWorkspace`,
44/44 cases match (demo, empty, no-settings, settings-null,
settings-no-doneAge, title empty/spaces/501/500, desc-20001, id-space, id-129,
due-feb30/mon13/garbage, recur-0/366/hourly, doneAge-366/neg/str, settings-str,
reminders-str, task/project/workspace extra keys, missing-project,
missing-section, no-projectId-field, no-createdAt, createdAt-date-only,
task/project favorite-str, desc-number, checklist-empty-title, link-ftp,
tasks-501, links-101, status-bad, color-bad, revision-neg/float, no-revision,
payload-extra-key). A/B scripts lived in `/tmp/ab/` (ephemeral; the result is
what matters).

## 3. TypeScript notes (things the next slice should know)

- **Import extensions (NodeNext):** TS/TSX modules are imported with the
  `.js` extension (`from './a.js'` for `a.tsx`); `.mjs` files use `.mjs`.
  Vite resolves `.js` → `.tsx`/`.ts`. Verified by experiment before the
  migration; the real build confirms it.
- **TS infers `z.infer` types from a `.mjs` Zod schema with `allowJs: true`.**
  That is what makes one schema usable by Node tests (Node 22 in CI cannot
  import `.ts`), Vite, and the API server.
- **Import-path trap:** from `src/components/*.tsx`, siblings are `./x.js`
  and `src/` is `../…`; from `src/features/*/*.tsx`, `src/components/` is
  `../../components/…`. An early draft used `../controls.js` from feature
  files (wrong — that resolves to `src/features/controls.js`) and
  `../../domain.mjs` from `src/components/Modals.tsx` (wrong — one level too
  many). Typecheck catches these immediately.
- **`domain.mjs` needs JSDoc annotations** for its Workspace/Task-returning
  functions (see file table). Without them, TS infers imprecise types from
  the `.mjs` (`schemaVersion: number` instead of `1`, `tasks: never[]`,
  duplicate structural `Workspace` types that are not assignable to the
  canonical `schema.ts` `Workspace`), and 24 typecheck errors follow. The
  annotations are type-only; runtime behaviour is unchanged.
- **`Button`'s class contract:** see the file table — `className || 'button'`,
  replicating the class's `btn()` helper. Do not "simplify" this to a default
  parameter: an explicit `''` must still become `'button'`.

## 4. Dropped dead state

- `search` (board search filter) was always `''` — nothing ever set it.
- `queryOpen` was never read.
Both dropped. `matchTask(t, '', ps)` is kept in the board filter so the Slice
16 search slot keeps its input in the same place.

## 5. Vercel SPA fallback

Vercel's Vite preset does **not** auto-add SPA fallback — Vercel's own docs
say deep linking "won't work out of the box" for a Vite SPA. Added an explicit
rewrite to `vercel.json`: `{ "source": "/((?!api/).*)", "destination": "/index.html" }`.
The negative lookahead keeps `/api/*` serverless functions out of the
fallback so a missing endpoint 404s honestly instead of serving the app HTML.
Live-preview verification belongs to the coordinator: the preview is
SSO-gated and this agent cannot curl it.

## 6. Evidence

All commands run in the worktree `~/workspace/axis-p3-foundation-b`
(branch `ascend/p3-slice7`), Node v24.22.1, npm 10.9.4. Port 4173 was checked
free (`ss -ltn | grep 4173`) before every e2e/a11y run; no sibling server was
touched and no temporary playwright config was needed.

| Check | Result |
|---|---|
| `npm test` | **29/29 pass, 0 fail** |
| `npm run check` | green ("Source syntax checks passed") |
| `npm run typecheck` | green, 0 errors |
| `npm run build` | green; **JS 93.07 KB gzip** (≤110 KB), **CSS 7.07 KB gzip** (≤15 KB), `dist/index.html` 0.70 KB gzip. React Router added ~28.6 KB gzip over the Slice 6 baseline (64.47 KB). The build prints two harmless Rollup warnings: `"use client"` directives in `react-router` are ignored when bundled. |
| Fonts | **59,582 bytes gzip** (`gzip -9 -n` of Inter Latin var + Plex Mono Latin 400/500/600), ≤60,000 — PASS. Slice 6 recorded 59,581; the 1-byte difference is the measurement (no-name gzip headers vs Slice 6's method). `public/fonts/` is byte-identical to the baseline (`git status` clean). |
| `npm run audit:a11y` | **0 violations across 9 views** (board-dark, matrix-dark, projects-dark, project-dark, drawer-dark, focus-dark, settings-dark, capture-modal-dark, board-light), **PAGE ERRORS: []**. Required one audit-script fix first (§ file table: reload stays on the current route). |
| `npm run test:e2e` | **15 passed / 1 failed** — the 1 failure is the pre-existing duplicate `aria-label="Status"` failure (`project task priority stays independent`, strict-mode violation resolving to 2 elements: project-context Status select + drawer Status select). Identical to baseline; Slice 8's G-18 fix. All 6 new `routes.spec.js` tests pass. |
| No hex outside `tokens.css` | `npm run check` green (it enforces this). |
| No `react-aria-components` | Not installed; no surface imports it. |

## 7. Visual checks

Script: `ascend/phase-3/slice-7-visual-check.mjs` (untracked evidence, this
worktree). Screenshots: `ascend/phase-3/screenshots/slice-7/` — board at all
7 plan widths (360/390/768/1024/1280/1440/1920, dark; light at 390/768/1280)
plus routed views (`/projects`, `/projects/trace`, `/settings`, `/inbox`,
`/focus`, `/archive`) at 390/768/1280, dark + light — 46 screenshots.

- **Overflow:** 0px at every width/theme/route **except** `/projects/trace`
  at 390px: **21px overflow, dark + light**, from the "Add section task"
  `icon-button` in a `.section-head` (right edge 411 vs viewport 390).
  **Pre-existing, not a Slice 7 regression:** measured the Slice 6 baseline
  (`origin/ascend/phase-3` @ `b309fe8`, old harness on :4183) at 390px —
  identical 21px overflow from the same button. Slice 6 only ever measured
  the board at 390, so it was never caught. Left as-is (out of scope for a
  structural migration); the project-page slice should pick it up.
- **Pixel-equivalence vs Slice 6 baseline:** board screenshots compared with
  PIL/numpy. After the Button fix below, **all 7 widths are pixel-identical
  to the baseline except known text-AA noise**: 360/390/768/1024/1440/1920
  dark and 390/768 light are 0.00% changed (maxdiff 0–2); 1280 dark/light
  match a *fresh* baseline screenshot taken from the Slice 6 code at 0.00%
  (maxdiff 0). The stored Slice 6 1280 screenshots differ from both the
  fresh baseline and Slice 7 by 15.01%/15.00% (strong >30: 0.761%/0.973%,
  confined to the kanban cards region, geometry identical to 0.01px) — the
  stored 1280 files are the outlier, not this slice: they were evidently
  captured with different font rasterization in the Slice 6 run. Layout and
  content are unchanged at every width.
- **The 7px toolbar regression found and fixed by this diff:** the first
  comparison showed the Slice 7 board 7px shorter than baseline (1170 vs
  1177) at every width, with content shifted up 7px below y≈434. Root cause:
  `.board-toolbar` was 36px tall instead of 43px. The old `btn()` helper was
  `className: opts.className || 'button'`, so the view-switch's unselected
  button (passed `''`) still carried `.button` (`min-height: 35px`) and
  stretched its sibling to 35px inside the padded `.view-switch` (35+8=43).
  My `Button` used a default parameter, so `''` stayed `''` (unstyled, 28px
  → container 36). Fix: `Button` now renders `className || 'button'`,
  replicating the helper exactly. After the fix the toolbar is 43px and the
  page is 1177px at 1280, matching the baseline. The same pattern applies to
  the project-tabs buttons (`.project-tabs button` shares the
  `.view-switch button` rule) — they get the same fix for free.

## 8. Deferred items / known caveats

- **`/projects/trace` 390px 21px overflow** — pre-existing (see §7); for the
  project-page slice.
- **Duplicate `aria-label="Status"`** — preserved deliberately; Slice 8's
  G-18 fix. The e2e failure is expected until then.
- **Vercel SPA rewrite needs live-preview verification** by the coordinator
  (preview is SSO-gated) — see §5.
- **Server Zod transport limits stay in `api/_app.mjs`** (length maxima,
  array caps, id shape, datetime format) — deliberately not in the shared
  base schema; see §2.
- **FOUC contract unchanged:** the inline head script still applies the
  theme; nothing moved theme application into a `useEffect`/mount-only path.
  (Not re-measured this slice — the script and `tokens.css` are untouched.)
- **`@import` order in `src/styles.css` is the cascade** — not reordered.
- **React Router "use client" warnings** in the build output are harmless
  (Rollup ignoring directives when bundling `react-router`).
- **Service worker:** `public/sw.js` is unchanged; the dist preview serves
  hashed assets with `Cache-Control: no-store`, and Playwright's fresh
  contexts mean the SW never served stale content in any check here.

## 9. Slice 8 handover

- **Component boundaries / prop types:** every component takes typed props
  from `src/schema.ts` (`Task`, `Project`, `Section`, `Status`, … — all
  `z.infer` of the shared schema). Actions come from `useAxis()` context
  (`src/state/axis.tsx`: `patchTask`, `patchProject`, `move`, `setQuadrant`,
  `moveSection`, `openDetail`, `openModal`, `createTask`, `createProject`,
  `askDelete`, `confirmDelete`, `toggleTheme`, …). There is no state
  library; the pure domain layer is `src/domain.mjs` (single source of
  domain truth).
- **Where the hand-built five plug in:** this slice built no Radix wrappers
  and no `components/ui` — that is Slice 8's job. The components to replace
  with Radix-based primitives are the hand-rolled ones in
  `src/components/controls.tsx` (`Button`, `Field`, `TextInput`, `TextArea`,
  `SelectInput`), `src/components/Menus.tsx`, and `src/components/Modals.tsx`;
  the hand-built five (in D-26 order: calendar → drag-and-drop →
  ComboBox/Command Palette → sortable Table) replace the HTML5 DnD in
  `src/features/board/BoardView.tsx` + `TaskCard.tsx` (DnD kept as-is here),
  the native `<select>`s, the search modal in `Modals.tsx`, and any
  table-like lists. Keep the `Button` class contract (`className || 'button'`)
  when wrapping — the 7px toolbar regression in §7 is what happens when the
  unselected view-switch button loses `.button`.
- **Duplicate "Status" label** (drawer + project-page context) is Slice 8's
  G-18 fix; the e2e test currently fails on it by design.
- **Schema:** `src/schema.mjs` is the single source; `src/schema.ts` is its
  typed view. Do not reintroduce a second schema definition anywhere
  (contracts / client validator / server Zod are all the same schema now).
- **Preview harness:** `scripts/preview.mjs` now serves `dist/` with SPA
  fallback; `playwright.config.js` builds first. `preview/` and
  `scripts/make-standalone.mjs` are gone for good — do not resurrect them.
- **Routes:** `/board`, `/inbox`, `/focus`, `/projects`, `/projects/:id`,
  `/archive`, `/settings`, `/` → `/board`, unknown → `/board`. Board
  filters live in URL search params (`project`, `priority`, `view`,
  `backlog`, `done`). G-17 deep-link tests live in `tests/e2e/routes.spec.js`.
