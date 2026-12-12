# QA and handoff status

## Evidence
- `npm test`: 8/8 pure domain tests passed (quadrants, move, order, completion count, focus, safe URL, relationship validation, Cairo date boundary).
- `npm run check`: source syntax checks passed.
- Global `tsc --noEmit`: strict contracts checked, not the entire JS application.
- Chromium + Python Playwright: rendered standalone preview, tested navigation to Projects and project detail, task detail priority editing, capture -> Inbox -> board, simulated remount persistence, theme toggle and 390px mobile page overflow/navigation. No page errors in successful run. Browser network policy blocked localhost navigation and test URL navigation, so actual test used `page.set_content` and a storage fallback (in-memory if browser blocks about:blank storage). Local server HTTP should still be tested normally on user's machine; remount is not proof of cross-reload durable storage on every browser. Screenshots are genuine browser renderings. Synthetic fixture only.
- npm and GitHub clone failed DNS in generation container; no modern npm/Vite build, dependencies, lockfile, emulator, Firebase Auth, live backend or production deployment tested. Cloud integration is source starter only.

## Known gaps / P0 before deploy
1. Install compatible dependencies, commit lockfile, migrate JS UI to strict TypeScript feature components, run Vite build and verify. Replace old preview runtime for long-term use or discard preview after modern build works.
2. Replace capped full-snapshot Firestore document with granular storage or document why bounded mode is enough; introduce queued writes, conflict UI, draft recovery and retry. No real-time multi-device sync or offline cloud writes yet. Server JSON size cap is not a proof of Firestore binary size.
3. Strengthen local/import schemas to match server, enforce actual calendar validity, stable timestamps and nested IDs; handle corrupted storage without overwriting it. Harden error flow: remote save currently blocks subsequent edits while pending and closes some dialogs before confirmation; preserve drafts and avoid losing text. Undo is immediate guarded snapshot only, not history.
4. Test Auth, UID allowlist, token revocation, direct Firestore denial, API origin, malformed request, conflict, transaction and deploy rollback. Add rate limit, readiness and validated hosting security headers.
5. Improve mobile/touch sorting, keyboard reorder and native drag/drop testing; Matrix currently supports viewing/editing priority via task drawer, not dragging across quadrants. Add recent Done cutoff and section delete/reorder; no recurrence or reminders yet.
6. Add true URL routing, search notes/sections/resource names comprehensively, project sort/filter, multi-project filter if useful, better focus explanations, compact completion history, accessible overlay behavior. Verify screen reader, focus trapping, contrast, target sizes, zoom, RTL and reduced motion. No formal WCAG claim or frame-rate benchmark.
7. Inspect actual Trace tokens, review brand fit and naming, compare designs with screenshots. Do not clone or modify Trace. Check open source licenses, dependencies, pricing and security.

## Release verdict
Local functional prototype, useful for exploring workflows and product direction. Not production-ready, not deployed. Cloud, security, performance and recovery gates require independent verification. Muse should improve existing code rather than regenerate unrelated scaffolding.

**Correction (2026-12-12):** the verdict above is the 2026-12-09 snapshot and its
"not deployed" is no longer true. Axis runs in cloud mode at
`https://app.axis.lenu.me` and is in daily use; `axis.ahmdmshazly.me` is not live
and is not the app's domain. The gates it lists have since been covered by the
suite in `tests/` and by `docs/E2E.md`, and the remaining open items are tracked
there rather than here.

## 2026-12-09 delivery update (see docs/DELIVERY.md)
Closed in this delivery: modern npm install + lockfile committed, Vite
production build verified, production local mode (was dev-only), section
reorder/safe remove (FR-09), wider search (FR-16), calendar-date validation,
corrupt-storage preservation, Vercel config, dist verification script.
Still open: Firebase cloud path, two-account isolation, emulator tests,
Done age policy, Matrix drag, recurrence/reminders/PWA, performance
benchmark, formal WCAG claim, custom domain. None of those are claimed
as done in the delivery record.
