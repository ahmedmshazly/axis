# Architecture · decision record and target

## Current implementation
```
React UI (src/app.mjs) -- pure domain (src/domain.mjs)
  | local mode -> browser localStorage (preview only)
  | cloud mode -> Firebase Auth -> Bearer token -> Express /api/v1/workspace
                                                -> Firebase Admin -> Firestore
```
The React component factory accepts a React runtime; a no-install demonstration can reuse it, and modern Vite uses React 18. Production local demo mode fails closed. CSS custom properties + native components keep dependencies small. Native HTML drag/drop is desktop-first; keyboard/touch status selection is available. The bundled preview React 16 is a constrained offline artifact, not production dependency. Source is executable JavaScript plus TypeScript contract definitions, not full strict TypeScript implementation.

## Cross-app dependency: the app imports the site's motion layer

`src/main.tsx` imports `web/src/motion/motion.css`, and `tsconfig.json` includes
`web/src/motion/**/*`. The app therefore depends on files inside the website's
source tree: `web/src/motion/` is load-bearing for the app build, and moving or
renaming that directory breaks the app before it breaks the site.

The dependency runs one way only. The app builds from the repo root, which
contains `web/`. The site builds from root directory `web`, which never needs
the app's source. CI builds both, so a move fails loudly in CI rather than in a
deploy.

## ADR-001: persistence adapter
V0 chooses a bounded, single document `users/{uid}/private/workspace` with `{workspace, revision}`. Express GET reads it, PUT validates payload and transactionally increments revision only when expected revision matches. A 650KB JSON limit, 500 tasks and 100 projects guard size; actual Firestore size accounting still must be checked. Full snapshot writes are simple but inefficient and do not scale. Concurrent clients get 409 instead of silently overwriting. Client currently serializes writes by rejecting edits while a save is pending; this is a prototype compromise and must become a robust queued mutation system. No realtime multi-device listeners or offline cloud sync yet. No local demo data in cloud accounts by default.

**Target**: per-user collections projects, sections, tasks, resources, settings; task references optional and validated; transactional mutations; stable fractional rank keys with collision resolution; query indexes derived from measured access patterns; shared data-access interfaces, granular API or carefully secured direct Firebase SDK access; no competing remote sources of truth. Choose one authoritative mutation route per entity. If enabling client direct access, replace deny-all rules with ownership/schema checks and emulator isolation tests before enabling. Admin SDK bypasses Rules, so authorization still required in Express.

## ADR-002: platform
React + Vite + strict TypeScript target, Node.js 22 + Express, Firebase Auth and Firestore. Recommended frontend refactor: feature modules, React Router for URL state, CSS tokens/Tailwind if useful, Radix/headless accessible primitives, Motion for React for coordinated layout motion, dnd-kit for keyboard/touch sorting; Zod shared validation, React Hook Form only for complex forms. Choose verified compatible releases; do not add dependencies purely for trend. Use React state first; only add Zustand or TanStack Query for justified use. Preserve existing workflows during refactor.

## API contract
GET /api/v1/health: public process-only check (does not check DB). GET /api/v1/workspace: bearer token, response `{workspace,revision}`. PUT same path: `{workspace,revision}` -> `{revision}`. 400 malformed/invalid fields or relationships, 401 invalid/revoked token, 403 unauthorized account/origin, 409 stale revision, 413 oversized, 500 unexpected. Never accept UID supplied by request body. Firebase ID token checked with revocation; exact UID from deployment env. No cross-origin CORS configured; same-origin hosting proxy required. Add rate limiting, request IDs, readiness, error telemetry without content and tested auth before production.

## Data contract
See `src/contracts.ts`, `src/domain.mjs` and backend Zod schemas. Calendar fields `due`,`scheduled`,`target` are YYYY-MM-DD or empty; `createdAt`,`updatedAt`,`completedAt`,`archivedAt` are ISO instants/null. Task status enum independent of nullable `important` and `urgent`. Checklists and links embedded for V0, bounded on server. V0 project section records embedded. Migration to per-entity storage must preserve stable IDs and export format; add migration and rollback tests. Local validation is currently less strict than API validation; unify into shared schema.

## Planned feature tree
`app/`, `features/{board,projects,tasks,inbox,focus,search,auth,settings}`, `components/{ui,layout}`, `domain/`, `data/`, `styles/`, `tests/`. API modules: `auth`, `workspace`, `validation`, `persistence`, `errors`, `health`. Do not split into microservices.

## Methodology
Spec first -> user journeys -> design alternatives -> prototype -> vertical slice -> browser interaction + screenshot -> test -> critique -> refactor -> retest -> release gates. Keep a small decision log and traceability table. Preserve local demo as separate fixture-driven development mode.
