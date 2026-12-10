# Axis · work with direction.

**Start here.** A functional personal productivity prototype and production-oriented ERN/Firebase handoff, built for Ahmed. The board is where work happens; projects are where work is organized. Importance and urgency never replace workflow status.

## Run immediately (no npm install)

Requires Node.js 22 for the local server.

```bash
npm run preview
```

Open http://127.0.0.1:4173 in your browser. This is local-only, binds to loopback and uses localStorage. First launch contains fictional sample data (Garden Renovation, Book Club, Language Practice, Home Studio — no real products or people). Settings → Clear sample data gives you an empty workspace. Export JSON before clearing or importing. Prefer the localhost server for durable use.

## Normal modern development

```bash
npm install
npm run dev
npm test
npm run check
npm run typecheck
npm run build
```

The frontend is React 18 + Vite + TypeScript (strict) throughout, with Radix UI Primitives for the overlay components and hand-built DatePicker/Table/drag-and-drop/ComboBox/command palette (`src/components/ui/`). `npm run typecheck` covers `src/`; `npm run check` enforces the design-system grep rules (no hex colour outside `tokens.css`, among others).

## Cloud configuration

Read `docs/DEPLOYMENT.md` before setting `.env`. The cloud path is Google Sign-In via Firebase Auth (email verification + password reset included), an Express API with ID-token verification and per-user ownership (any verified UID owns exactly its own document — no allow-list), and Firestore via Admin SDK behind that API. The client never writes to Firestore directly (ownership-scoped rules: read own, writes denied). Cloud writes are debounced, coalesced delta PATCHes with idempotency keys (plus a snapshot PUT for restore/import), under a per-user 200 writes/day budget (HTTP 429 + `Retry-After`). Local mode is the default when no cloud config is present; production runs in cloud mode. See `docs/DELIVERY.md` for the deployment record and `ascend/` (Project Ascend) for the commercial-transformation work.

## Features in the local build

- Five-column unified board with HTML drag/drop and persisted ordering, task completion and guarded one-step undo.
- Four independent priority quadrants, priority filters, project filter and alternate matrix view (edit quadrant in task details).
- Project portfolio, individual project workspaces, sections, project resources, notes, progress, target dates and status.
- Task detail drawer: project/section, status, priority, due/scheduled dates, checklist, links, wait reason, focus pin.
- Capture, Inbox, promotion to board, deterministic Focus, global search, archive/restore, JSON export/import, light/dark and compact density, mobile column switcher.
- Original SVG/PNG brand assets, responsive CSS and reduced-motion support.

## Where to look

- `prompts/MUSE_MASTER_PROMPT.md`: give Muse this prompt with the entire ZIP.
- `docs/SRS.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, `docs/DEPLOYMENT.md`, `docs/QA_AND_GAPS.md`: product and engineering direction.
- `src/`: actual React UI, pure domain logic, design tokens, Firebase adapter, TypeScript contracts.
- `api/`: Express/Firebase Admin integration starter.
- `public/brand/`: v2 brand assets (Phase 2 identity, dot at (32,27)); `media/`: captured application screenshots and visual references.
- `tests/`: runnable domain tests; `scripts/browser-smoke.py`: browser checks against the inline preview (Python Playwright + Chromium).

## Status

Working local prototype, not a verified production release. See QA report for exact test evidence, constraints and next steps. Do not deploy until the production gates are met. Trace's public case study and repository informed the visual principles; colors and assets here are independently designed approximations, not copied or verified against the exact Trace design-token source.

**2026-12-09 delivery update:** the production Vite build renders in local
mode and in cloud mode (see `docs/DELIVERY.md` for the full record, test
evidence and limits). Deployed to Vercel as the `axis` project with the
Express API as serverless functions; Firebase project `axis-ahmdmshazly`
(Spark, Firestore `europe-west1`) holds the live workspace, and
`axis.ahmdmshazly.me` is the live custom domain. Cloud sync is implemented
and emulator-tested (multi-user isolation 47/47, backup/restore + migration
21/21); the commercial transformation (Project Ascend) is in progress on
branch `ascend/phase-3` and production stays frozen until it lands.
