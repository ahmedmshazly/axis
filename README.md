# Axis — Work with direction.

Personal and agent-aware productivity workspace (`https://app.axis.lenu.me/`) paired with its public website workspace (`web/`). The board is where work happens; projects organize work; goals give outcomes; importance and urgency stay independent from workflow status.

## Requirements

- **Node.js 24 LTS** (`24.x`; enforced via `.nvmrc`, `package.json` `engines.node`, CI, and `npm ci --engine-strict`).
- **Java 21+** only if running the isolated Firebase Auth + Firestore emulator suites (`npm run test:isolation`, etc.).

## Quick Start

### Preview the built app locally (no install required if `dist/` exists)

```bash
npm run preview
```

Opens `http://127.0.0.1:4173` in local mode (loopback only, persisted in `localStorage` with fictional sample data — Garden Renovation, Book Club, Language Practice, Home Studio). Use **Settings → Clear sample data** for a blank workspace, and export JSON before clearing or importing.

### Development & Verification

```bash
npm ci --engine-strict
npm run dev                     # Vite dev server for the app
npm --workspace web run dev     # Vite dev server for the public site

npm run check                   # Syntax, design-token/copy gates, brand assets
node scripts/brand-assets.mjs --check
npm --workspace web run check
npm --workspace web run check:seo
npm run typecheck
npm --workspace web run typecheck
npm test                        # Node unit & contract tests (950+ tests)
node --test web/scripts/site-contract.test.mjs

npm run build                   # Production app bundle + service worker
npm --workspace web run build   # Prerendered 27-route public website

npm run test:e2e:app            # Playwright app end-to-end suite
npm run test:e2e:site           # Playwright public website suite
npm run test:e2e:prerender      # Prerendered static-route suite
```

### Firebase Emulator Suites (Backend & Security)

```bash
npm run test:isolation          # Multi-user isolation & ownership enforcement
npm run test:backup-restore     # Backup, restore, and v1→v2 migration
npm run test:account            # Account lifecycle & export/delete contracts
npm run test:admin              # Admin endpoints & authorization gates
npm run test:billing            # Sandbox-only Polar billing & entitlements
```

## Architecture & Capabilities

- **Frontend (`src/`)**: React 18 + Vite + strict TypeScript, Radix UI primitives (`Dialog`, `Popover`, `DropdownMenu`, `Select`), hand-built accessible `DatePicker`, `ComboBox`, `SortableTable`, keyboard/pointer drag-and-drop, and `Ctrl/⌘K` command palette.
- **Core Workflows**:
  - Unified 5-column Kanban board + Eisenhower priority matrix + compact/comfortable density + deterministic drag-and-drop.
  - Unified filter system with structured filters and natural-language `AskBox` across Board, Matrix, Inbox, Focus, Projects, Goals, and Archive.
  - Full-page Task workspace (`/task/:id`) with one-level subtasks, date roll-ups, checklists, recurrence, links, accountability owners, and keyboard prev/next stepping — alongside the quick-inspect `TaskDrawer`.
  - Capture, Inbox triage, Focus, Goals & Milestones, Projects & Templates, Archive & Undo, Decisions & Agent Activity (`/decisions`, `/tower`), JSON & Markdown export, Light/Dark/System themes, and reduced-motion support.
- **Backend (`api/`)**: Express 5 + Firebase Admin SDK serverless API (`api/_app.mjs`), verified ID tokens, per-user Firestore ownership, coalesced delta `PATCH` + snapshot `PUT` with idempotency keys, concurrent rebase & hierarchy protection, and per-user daily write budgets.
- **Billing Posture**: Pro entitlements ($6/mo or $48/yr proposed, 14-day trial once per eligible account) are wired strictly to **Polar sandbox** (`https://sandbox-api.polar.sh/v1`) with strict URL/TLS validation. Live payments are disabled.
- **Public Website (`web/`)**: 27 prerendered static routes (`/` through feature pages, interactive `/demo`, `/pricing`, `/how-it-works`, `/security`, `/privacy`, `/terms`, `/changelog`, `/about`, `/contact`), deterministic SVG editorial illustrations, and strict CSP hashes.

## Cloud Configuration

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/CONVERGENCE_AUDIT.md](docs/CONVERGENCE_AUDIT.md), and [.env.example](.env.example) before configuring cloud deployment. Local mode is the default when `VITE_AXIS_MODE` is unset; production deploys in cloud mode (`https://app.axis.lenu.me/`).

## Documentation

- [docs/CONVERGENCE_AUDIT.md](docs/CONVERGENCE_AUDIT.md) — Operation Convergence comparative audit, convergence matrix, verification evidence, migration & rollback procedures.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/SRS.md](docs/SRS.md) — Product, visual, and engineering specifications.
