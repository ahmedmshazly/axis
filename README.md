# Axis · work with direction.

**Start here.** A functional personal productivity prototype and production-oriented ERN/Firebase handoff, built for Ahmed. The board is where work happens; projects are where work is organized. Importance and urgency never replace workflow status.

## Run immediately (no npm install)

Requires Node.js 22 for the local server, but an optional single-file preview is also provided.

```bash
npm run preview
```

Open http://127.0.0.1:4173 in your browser. This is local-only, binds to loopback and uses localStorage. First launch contains synthetic demonstration data. Settings → Clear demo data gives you an empty workspace. Export JSON before clearing or importing. `preview/standalone.html` can be opened directly as a convenience; file-origin browser storage behavior varies, and if storage is blocked the standalone uses temporary in-memory storage. Prefer the localhost server for durable use. Do not upload the preview or old vendored React runtime to public hosting.

## Normal modern development

```bash
npm install
npm run dev
npm test
npm run check
npm run typecheck
npm run build
```

The npm registry was inaccessible during generation, so no lockfile or installed dependencies are included. Generate and commit a lockfile after checking stable dependency versions and audits. Normal frontend uses React 18 + Vite; implementation is JS ES modules with separate strict TypeScript data contracts. The no-install preview uses an available React 16.0.0 distribution strictly for loopback demonstration. Migrate/refactor the shared UI to typed functional components and current compatible libraries before public release. `npm run typecheck` checks the contracts, not the whole JS UI.

## Cloud configuration

Read `docs/DEPLOYMENT.md` before setting `.env`. The cloud path is Google Sign-In via Firebase Auth, an Express API with ID-token verification and an exact UID allowlist, and Firestore via Admin SDK. The client cannot access Firestore directly (deny-all rules). Cloud writes use a revision check and a capped single-document workspace as a deliberately small, replaceable V0 persistence adapter. It is NOT the intended scalable final model. Production builds refuse to expose local demo mode without cloud configuration. No credentials, cloud resources, DNS or deployments were created.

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

**2026-12-09 delivery update:** the production Vite build now renders in local
mode (see `docs/DELIVERY.md` for the full record, test evidence and limits).
Deployed to Vercel free tier as a static local-workspace app — no backend, no
account, data stays in the browser. Firebase cloud sync remains unverified
starter code only; it was not deployed and no Firebase project, credentials,
billing, or custom domain were created.
