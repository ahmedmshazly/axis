# Project Axis — Operation Renaissance / Verdant Execution Ledger

**Branch:** `verdant/operation-renaissance`  
**Base Commit:** `5dd7252` (`main`)  
**Handover Verification:** `tools/verify.py` -> `Checked 14629 files; 0 errors. PASS`  
**Status:** **VERIFIED & READY FOR REVIEW** (no production deploy, no remote push, no external actions taken)

---

## 1. Architectural & Creative Strategy

### Design Read
Axis is a dual-surface product:
1. **Operate mode (`src/` — Application):** Calm, high-clarity personal & agent-aware task workspace. Everyday screens stay content-first, fast, keyboard-accessible, and optically crisp.
2. **Persuade & Read mode (`web/` — 27-route Public Website):** Expressive, warm editorial brand storytelling grounded in real product honesty, genuine Verdant product captures, and zero invented claims.

### Canonical Verdant Foundation Decisions
- **Single Token Source (`src/styles/tokens.css`):** Adopted Pack 01 primitives + Pack 08 semantic roles across Light (default), Dark (`html[data-theme="dark"]`), and Print, synced to `web/src/art/palette.mjs` (`STATIC.light`/`STATIC.dark`). Zero hex literals exist anywhere outside `src/styles/tokens.css` (enforced by `scripts/check.mjs` and `web/scripts/check.mjs`).
  - **Light:** Canvas `#F4F1E9`, Paper/Card `#FFFDFA`, Surface `#F9F5EC`, Lane/Soft `#EDEFE6`, Hover `#E5ECE1`, Deep Forest Shell (`--shell`) `#0B3028`, Evergreen Action `#17634C` (white ink), Ember Accent `#F47838` (ink `#182B25`), Ember Deep Link `#A83D12`, Stone Border `#DDDCD4`, Strong Border `#829187`, Ink `#182B25`, Slate Muted `#586760`.
  - **Dark:** Canvas `#0B211C`, Shell `#071A16`, Surface `#15362D`, Raised Card `#204237`, Lane/Soft `#102C25`, Hover `#264C3E`, Text `#F9F5EC`, Muted `#BCCBC1`, Placeholder/Faint `#B6CABD` (WCAG AA on all 7 dark surfaces), Action `#C3E1C5` (`#0B3028` ink), Accent `#FFAA70` (`#0B3028` ink), Border `#426054`, Strong Border `#829C8C`.
  - **Quadrants (paired tinted surface + accessible foreground + border, never color-only):**
    - Light: Q1 `#F9E5DA`/`#963B20`, Q2 `#E1EDE0`/`#245C40`, Q3 `#F6EBCF`/`#76521A`, Q4 `#EBE5F0`/`#624B79`.
    - Dark: Q1 `#482C24`/`#FFB99A`, Q2 `#264838`/`#BDE2B8`, Q3 `#443B23`/`#F8D996`, Q4 `#3A324B`/`#D9C4F1`.
  - **`--sidebar` vs `--shell` Architecture:** Preserved `--sidebar` as Paper (`#FFFDFA` / `#15362D`) for overlays, drawers, modals, and secondary cards that reference it, while introducing dedicated `--shell*` tokens for the Deep Forest app sidebar and website closing/footer bands.
- **Canonical Brand Geometry (Pack 01):** Replaced the legacy `a.` glyph with the **Folded Ember Ribbon "A" mark** and outlined **Axis** wordmark across `Shell.tsx`, `AuthFrame.tsx`, `web/src/SiteLayout.tsx`, `web/src/art/mark.mjs`, `scripts/brand-assets.mjs`, favicons, Apple touch icons, PWA icons, and all 130 generated web/brand art assets.
- **Iconography (Pack 05):** Upgraded `src/components/icons.tsx` to Pack 05's unified 24px optical grid (`currentColor` inline SVGs), keeping all 31 existing keys and adding 18 semantic workflow/priority/status glyphs (`grab`, `subtasks`, `blocked`, `waiting`, `do-now`, `plan`, `simplify`, `reconsider`, etc.).
- **Contextual Artwork & Companions (Packs 02, 03, 04, 06):** Curated **316 KB** into `public/verdant/` and **548 KB** into `web/public/verdant/` (a **99.7% reduction** from the 273 MB handover archive).
- **Motion System (Pack 07):** Integrated `--motion-micro: 120ms`, `--motion-fast: 200ms`, `--motion-medium: 240ms`, `--motion-spatial: 280ms`, `--ease-enter: cubic-bezier(.16,1,.3,1)`, `--ease-settle: cubic-bezier(.2,.75,.25,1)`, tactile press (`scale(.98)`), preserved FLIP card motion, and honored `prefers-reduced-motion: reduce` and `html[data-motion="reduced"]`.
- **Build Hygiene (`vite.config.js`):** Added `excludeHandoverMedia()` plugin so handover `.zip` volumes and `MASTER-IMPLEMENTATION-PROMPT.md` in `public/media/` are never emitted into `dist/` (total `dist/` is **2.2 MB**; `web/dist/` is **4.2 MB**).

---

## 2. Asset Adoption Register

| Pack | Asset Family | Adopted Files | Target Path | Weight & Hygiene | Status |
|---|---|---|---|---|---|
| 01 | Brand mark, lockups & platform icons | `axis-horizontal-primary.svg`, `axis-horizontal-reverse.svg`, `axis-mark-primary.svg`, `axis-mark-reverse.svg`, `axis-mark-micro.svg`, favicons/PWA PNGs | `public/verdant/brand/`, `public/brand/`, `web/public/verdant/brand/`, `web/public/art/`, `web/src/art/mark.mjs` | Regenerated 130 SVGs + PNGs; verified by `brand-assets.mjs --check` & `render.mjs --check` | **verified** |
| 02 | Seed companion | 10 contextual SVG states (light & dark): `welcome`, `focused`, `inbox`, `archive`, `searching`, `resting`, `concerned`, `goals`, `project`, `celebrating` | `public/verdant/seed/{light,dark}/`, `web/public/verdant/seed/{light,dark}/` | Theme-paired static SVGs (`aria-hidden="true"`); selective placement on Auth & Website closing CTA | **verified** |
| 03 | Environmental landscapes | `dawn-valley`, `grove-path`, `summit-ridge`, `stillness-lake` (800px WebP for app; 1600px hero-right WebP for web, light & dark) | `public/verdant/env/{light,dark}/`, `web/public/verdant/env/{light,dark}/` | Selective use on Focus header, Auth left panel, Website closing CTA; disabled in `forced-colors`/`print` | **verified** |
| 04 | Materials | `sidebar-canopy`, `dawn-glow`, `grove-glow`, `focus-vignette`, `paper-wash` (light & dark SVG) | `public/verdant/materials/{light,dark}/`, `web/public/verdant/materials/{light,dark}/` | Deep Forest sidebar canopy, Dawn/Grove banner glows, website hero atmosphere | **verified** |
| 05 | Icons | Curated 24px optical `currentColor` paths from `axis-icons.svg` (49 total icon names) | `src/components/icons.tsx` | Zero external sprite dependency; crisp inline SVG inheriting `currentColor` | **verified** |
| 06 | Dimensional product illustrations | `empty-*` (board, inbox, focus, projects, goals, decisions, tower, archive, filtered, unresolved) + web `feature/*` (`inbox`, `local-mode`, `account`, etc., light & dark) | `public/verdant/empty/{light,dark}/`, `web/public/verdant/feature/{light,dark}/`, `src/components/StateFigure.tsx` | Theme-paired dimensional SVGs beside live copy and real actions | **verified** |
| 07 | Motion tokens | `120/200/240/280ms`, enter/exit/settle curves, press/hover choreography | `src/styles/tokens.css`, `src/styles/base.css`, `src/styles/buttons.css`, `src/styles/task-card.css` | Honors OS `prefers-reduced-motion` & `data-motion="reduced"`; preserves modal/progress contracts | **verified** |
| 08 | Design system & UI patterns | Semantic light/dark palette, Deep Forest sidebar, tinted priority chips, recessed lanes, elevated Paper cards | `src/styles/tokens.css`, `src/styles/*.css`, `src/components/Shell.tsx`, `src/features/board/TaskCard.tsx` | 0 WCAG contrast violations across 26 app views | **verified** |
| 09 | Commercial narrative & genuine captures | Editorial Verdant website + 6 regenerated live Verdant app captures (`01-board` through `07-mobile-projects`) | `media/*.png`, `web/src/SiteLayout.tsx`, `web/src/pages/home.tsx`, `web/src/styles/*.css` | 100% genuine captures of the transformed Verdant app; 27 prerendered routes verified | **verified** |

---

## 3. Surface & Workflow Execution Ledger

| Surface / Route | Transformation Summary | Verification Evidence | Status |
|---|---|---|---|
| **Design Tokens, Brand & Icons** (`tokens.css`, `palette.mjs`, `mark.mjs`, `icons.tsx`, `StateFigure.tsx`) | Canonical Verdant palette (light/dark/print), Folded Ember Ribbon "A" mark, 49 Pack 05 optical icons, Pack 06 dimensional empty states | `npm run check`, `brand-assets.mjs --check`, `web check`, `palette-contract`, `typography-contract`, `brand-assets` tests PASS | **verified** |
| **App Shell** (`Shell.tsx`, `layout.css`, `overlays.css`, `modal.css`) | 228px Deep Forest sidebar (`#0B3028`/`#071A16`) with Sidebar Canopy glow, reverse Folded Ribbon lockup, 3px Ember active bar, single-line footer controls, dark-mode project glyph polish, warm Paper topbar & Deep Forest toasts | Light/dark/mobile screenshots inspected; `shell-navigation`, `keyboard`, `palette-final` PASS; 0 axe violations | **verified** |
| **Board & Task Cards** (`/board`, `BoardView.tsx`, `TaskCard.tsx`, `board.css`, `board-final.css`, `task-card.css`) | Warm recessed lanes, elevated Paper cards with hover lift, tinted Q1–Q4 priority badges, Pack 05 `grab` handle, inline checklist/subtask progress bar, optical 20px completion circle inside 44px mobile hit target, Dawn Glow Start-here strip, fixed WCAG 2.5.3 `aria-label` mismatch on priority tiles | Light/dark/390px screenshots inspected; `board`, `board-final`, `goals-finishing` E2E PASS; 0 axe violations | **verified** |
| **Priority Matrix** (`/board?view=matrix`, `matrix-final.css`, `BoardView.tsx`) | Soft semantic quadrant fills (light & dark), crisp floating Paper cards, refined quadrant map navigation, fixed WCAG 2.5.3 `aria-label` mismatch on `#matrix-nav-*` | Desktop & 390px mobile screenshots inspected; `matrix-final` E2E PASS; 0 axe violations | **verified** |
| **Task Drawer, Task Page & Capture** (`drawer.css`, `modal.css`, `task-page-final.css`, `forms.css`) | Elevated Paper surfaces, refined borders & focus rings, smooth tactile controls, preserved unsaved-draft guard & keyboard shortcuts | Drawer light screenshot inspected; `drawer`, `drawer-final`, `capture-final`, `task-page-actions` PASS; 0 axe violations | **verified** |
| **Focus** (`/focus`, `focus.css`) | Pack 03 Grove landscape banner (light & dark), Ember `#01` lead focus card, elevated Date watch cards, Pack 06 empty state | Light & dark screenshots inspected; `focus-screen`, `recurrence-focus` PASS; 0 axe violations | **verified** |
| **Inbox** (`/inbox`, `inbox-final.css`) | Dawn Glow capture header, semantic triage rows, Pack 06 dimensional inbox empty state | Light screenshot inspected; `inbox-archive` PASS; 0 axe violations | **verified** |
| **Projects Portfolio & Detail** (`/projects`, `/projects/:id`, `portfolio-final.css`, `project-detail-final.css`) | Grove Glow overview banner, botanical top-accented project cards, evergreen progress bars, elevated detail tabs | Light & dark screenshots inspected; `projects`, `portfolio-final`, `project-detail-final` PASS; 0 axe violations | **verified** |
| **Goals Portfolio & Detail** (`/goals`, `/goals/:id`, `goal-portfolio-final.css`, `goal-detail-final.css`) | Summit-accented outcome cards, truthful direct/rollup metrics, Pack 06 goals empty state | Light & dark screenshots inspected; full Goals E2E suite (`goals*`, 60/60 `goals-finishing`) PASS; 0 axe violations | **verified** |
| **Decisions, Activity, Archive, Settings, Account, Admin** (`archive-final.css`, `preferences-final.css`) | Calm grouped Paper panels, Pack 06 dimensional empty states (`decisions`, `tower`, `archive`), clear status badges | 26-view `audit-a11y.mjs` PASS (0 violations across light & dark) | **verified** |
| **Auth & Onboarding** (`AuthFrame.tsx`, `auth-onboarding-final.css`) | Deep Forest + Pack 03 Dawn landscape left panel, Folded Ribbon lockup, Seed welcome companion, Paper auth card | Auth screenshot inspected; `auth`, `onboarding` E2E PASS | **verified** |
| **Public Website (27 routes)** (`web/src/*`, `media/*`) | Theme-paired Folded Ribbon lockups, Evergreen CTAs, Dawn Glow hero + verified Verdant board capture, Pack 06 Capture/Local/Account illustrations, real Projects capture (`02-projects.png`), Deep Forest Grove closing CTA with Seed flowing seamlessly into Deep Forest footer, Verdant display type across all 27 routes | Full-page light & dark screenshots inspected; `site-contract` 32/32 PASS; `test:e2e:site` 160/160 PASS; `test:e2e:prerender` 27/27 PASS; 14-view web `axe-core` audit = 0 violations | **verified** |

---

## 4. Critique & Refinement Log (Issues Caught & Fixed)

1. **Zero-Hex Gate Compliance (`layout.css`):** Caught hex values inside a CSS comment -> removed hex literals from comments so `scripts/check.mjs` stays strictly green.
2. **Dark Mode Contrast (`tokens.css`):** Raised dark `--placeholder`/`--faint` to `#B6CABD` to achieve >=4.5:1 WCAG AA contrast across all 7 dark surfaces in `palette-contract.test.mjs`.
3. **Double SVG Rendering (`StateFigure.tsx` & `editorial.css`):** Resolved CSS specificity collision where `.state-figure img` and `.masthead-mark img` overrode `.verdant-art-dark` / `.site-brand-dark`, which caused both light and dark SVGs to show simultaneously.
4. **Sidebar Wrapping & Dark Project Glyphs (`layout.css`):** Widened sidebar to `228px`, prevented `Comfortable` toggle from mid-word wrapping (`white-space: nowrap`), and added dark surface styling for `.sidebar .identity-glyph[data-kind="project"]`.
5. **Mobile Owner Underline (`task-card.css`):** Replaced floating `border-bottom` on `.card-owners button` with clean `text-decoration: underline dotted`.
6. **Website Homepage Missing `account.svg` & Footer Seam (`home.css`, `editorial.css`, `home.tsx`):** Added Pack 06 `account.svg` (light/dark), removed the white band between `.home-close` and `.ed-footer`, removed `decoding="async"` on `/media/02-projects.png`, and fixed `.home-quadrants small` light-mode contrast (4 `axe-core` contrast violations -> 0).
7. **Goals E2E Finishing Contracts (`tokens.css`, `task-card.css`, `goal-portfolio-final.css`):** Restored `@media(max-width:640px) .task-card .goal-chip { max-width: 120px }`, immediate `.progress-track > div` (`transition: none`), and `--motion-fast: 200ms` -> 60/60 `goals-finishing.spec.js` PASS.
8. **Pre-Existing App WCAG 2.5.3 Accessibility Defect (`BoardView.tsx`):** Fixed `label-content-name-mismatch` on `.priority-tile` (5 nodes) and `#matrix-nav-*` (4 nodes) so accessible names begin with the exact visible text -> brought 26-view `audit-a11y.mjs` to **0 total violations**.

---

## 5. Final Verification Evidence

| Check / Gate | Command | Verified Result |
|---|---|---|
| App Static & Copy Gate | `npm run check` | **PASS** (146 files, 1213 literal UI strings, zero hex literals) |
| App Brand Asset Verification | `node scripts/brand-assets.mjs --check` | **PASS** (App & mirrored SVGs verified) |
| App TypeScript | `npm run typecheck` | **PASS** (0 errors) |
| Web Static & Art Check | `npm --workspace web run check` | **PASS** (zero hex literals; 130 files verified in `web/public/art`) |
| Web SEO Check | `npm --workspace web run check:seo` | **PASS** (27 routes, 54 title/description values verified) |
| Web TypeScript | `npm --workspace web run typecheck` | **PASS** (0 errors) |
| App Unit & Contract Tests | `npm test` | **PASS** (**948/948**) |
| Web Contract Tests | `node --test web/scripts/site-contract.test.mjs` | **PASS** (**32/32**) |
| App Production Build | `npm run build` | **PASS** (`dist/` = **2.2 MB**, zero handover zips bundled) |
| Web Production Build + Prerender | `npm --workspace web run build` | **PASS** (**27 routes** prerendered, `web/dist/` = **4.2 MB**) |
| App E2E Suite | `npm run test:e2e:app` + final targeted rerun | **PASS** (full suite 459/461 -> fixed 2 in `goals-finishing.spec.js` -> final rerun of `board`, `board-final`, `matrix-final`, `goals-finishing`: **82/82 PASS**) |
| Web E2E Suite | `npm run test:e2e:site` | **PASS** (**160/160**) |
| Web Prerender E2E (JS Off) | `npm run test:e2e:prerender` | **PASS** (**27/27**) |
| App Accessibility Audit (26 views, light & dark) | `node scripts/audit-a11y.mjs` | **PASS** (**26 views, 0 violations, 0 page errors**) |
| Web Accessibility Audit (14 views, light & dark) | `axe-core` across 7 key routes x 2 themes | **PASS** (**14 views, 0 violations**) |
| Performance Benchmark (Lighthouse + Scaling) | `node scripts/benchmark-perf.mjs` | **Desktop:** score `0.97`, LCP `1.2 s`, CLS `0.018`, TBT `96 ms`, transfer `963 KB`. **Mobile:** score `0.75`, CLS `0.0004`, TBT `162 ms`, transfer `945 KB`. **500-task scaling:** load-to-board `789 ms`, matrix switch `344 ms` |

---

## 6. Release Checklist & Notes

- [x] All work isolated on development branch `verdant/operation-renaissance` (from latest `main` `5dd7252`).
- [x] Zero production deployment, zero remote push, zero external communication, zero spend.
- [x] Existing user files in `public/media/` (`Axis-Verdant-Pack-10-Volume-0{1..4}-of-04.zip`, `MASTER-IMPLEMENTATION-PROMPT.md`) left completely untouched on disk, excluded from Git, and excluded from `dist/` via `vite.config.js`.
- [x] **Known note on Mobile Lighthouse LCP (`5.9 s` in simulated slow-4G lab run):** Caused by the existing app's single main JS bundle (>500 kB minified, pre-existing before Verdant) rather than Verdant assets (total page transfer is `945 KB`, CLS is `0.0004`). Route-level code-splitting in `src/` can be pursued as a follow-up optimization if desired.
- [x] **Next step for owner:** Review the commit on `verdant/operation-renaissance`, test interactively via `npm run dev` / `npm --workspace web run dev`, and merge/deploy when ready.
