# Axis — pre-release acceptance and readiness (OD-97)

**Step 27/30 · Part 97 · NO-GO.** Readiness assessment delivered, acceptance not achieved. This is not a production release or independent final QA. The exact Part 96 archive and its 812 source-manifest entries verified before checks; the source manifest still matches after checks. No runtime contract, application code, website code, lockfile, hosting configuration or production resource was changed. The original registry and OD-61 design approval continue to govern scope.

## 1. Decision and evidence

| Gate group | Fresh outcome |
|---|---|
| Identity | 3,679 prior archive files matched byte-for-byte; 812 current source-manifest entries verified. ZIP contains no Git history; no commit SHA or CI run certified. |
| Registry / install | npm ping failed EAI_AGAIN. Offline, engine-strict npm ci dry-run failed EBADENGINE on @firebase/ai. This is a preflight, not an install. |
| Source checks | Root check, website check (130 generated art files), website SEO (27 routes / 54 title and description values) exit zero. |
| Regression | 450 passed, 42 failed, zero cancelled/skipped (492 tests). All failing labels match Part 96. 41 ERR_MODULE_NOT_FOUND, one ERR_UNKNOWN_FILE_EXTENSION; dependency-enabled tests may reveal other defects. Isolated integration/site/demo/routing suite: 68/68 passed, overlapping the full suite. |
| Typecheck / builds | Both typechecks fail; both build commands fail with missing Vite. Website route/art/media pre-build commands complete; output not built/prerendered. |
| Playwright | Discovery command failed (installed command is not the project Playwright test runner). No mounted interaction, browser-matrix or JS-off acceptance obtained. |
| Emulator / container | Not executed; dependency/runtime prerequisites unavailable. No Docker executable discovered. No cloud credentials requested or used. |
| Release | No release authority, source commit provenance, preview environment or current rollback proof. No production action. |

`part-097/release-gates.csv` contains 14 gates: two source-only passes, five blocked, five open, one not authorized, one not executed. The two passes are deliberately **PASS_SOURCE**, not production acceptance. `acceptance-register-current.csv` carries every one of the 41 Part 96 rows verbatim, with an additional gate mapping and disposition. None is closed on the strength of this preflight. The raw commands, exit codes and logs are included. Missing evidence remains a release blocker, not a waived check.

## 2. Resolve the environment before attempting acceptance

Observed Node v22.16.0 / npm 10.9.2. The lockfile contains 981 package entries. Using npm's installed semver implementation against each declared Node engine, 26 entries reject the actual runtime: 18 Firebase entries require >=24.12.0; six packages require ^22.22.2 or ^24.15.0 or >=26; two require at least 22.19. The root and web package, .nvmrc, CI, Docker and historical host target currently specify Node 22. The semver-only comparison in `runtime-options.json` shows:

- 22.22.2: 18 Firebase incompatibilities remain; retaining Node 22 requires a deliberately selected compatible dependency set and a regenerated lockfile, with reviewed API/security differences.
- 24.12.0: eight engine conflicts remain (including root/web). Merely satisfying the Firebase minimum is insufficient.
- 24.15.0: only the root/web Node 22 declarations reject this hypothetical version. It is the promising direction *if* the actual supported host, CI runner, container, Firebase SDK/CLI and all security/functional tests agree. It is not an installed, verified or mandated runtime. Choose a supported patched version in that compatible range, not an arbitrary upgrade.

Obtain reliable access to the official npm registry in a clean development/CI environment. Check the actual host runtime options and organizational restrictions first. Choose a coordinated Node/runtime and lockfile solution, review exact dependency changes, and update root/web engines, .nvmrc, CI setup, Docker and deployment settings consistently if the chosen strategy requires them. Use an isolated branch; no main-branch push. Do not disable engine-strict, hand-edit integrity fields, reuse another project's dependency tree, turn off TLS, use unverified mirrors, or skip failing tests. Retest the entire candidate after any dependency or environment change.

## 3. Acceptance runbook for the recovered environment

Use a clean candidate checkout with no production environment values, service accounts, merchant keys or real user data. Verify the chosen Node/npm versions and clean install using `npm ci --engine-strict --no-audit --no-fund` (the audit step below is separate). Capture logs and exact tool versions. Run the following in order; stop on any nonzero exit, investigate, and restart the affected sequence on the exact new candidate.

```sh
npm run check
npm test
npm run typecheck
npm run build
npm run check --workspace web
npm run check:seo --workspace web
npm run typecheck --workspace web
npm run build --workspace web
npm audit --audit-level=high
# Install matching Playwright browsers in the isolated runner.
npx --no-install playwright install --with-deps chromium firefox webkit
npm run test:e2e
```

The inherited Playwright projects use Chromium; installing other browsers alone does not exercise them. Run separately configured cross-browser cases and real mobile checks, record full route coverage, keyboard focus, AT reading order/announcements, native dialog interactions, 200% zoom, reduced motion, forced colors, target exceptions and actual composed contrast. Close R92/R93 on mounted evidence, not prior mockups. Run production-build performance and realistic 10/50/200/500-task checks and retain actual results; distinguish lab metrics from field data. Recheck all 28 website routes, prerender/JS-off, actual 404, metadata, demo isolation and guide/feature navigation.

For backend acceptance, follow the existing CI emulator invocation and test scripts in a disposable local runner. They contain the literal historical project ID `axis-ahmdmshazly`; never infer safety from that name. Require loopback Firestore/Auth emulator variables, verify endpoints are locally served before use, remove all production credentials and block non-loopback cloud traffic during tests. Use synthetic data only. Run isolation, backup/restore, account, admin and billing suites; confirm denied cross-account access, revision conflicts, idempotency, write budget, schema/data integrity, actual recovery, and test-only webhook behavior. The inherited mock webhook suite cannot establish actual provider compatibility. Do not run restore/migrate on production. Build/boot Docker against the emulators after coordinated runtime resolution. Verify backup and rollback in preview; keep production backup material private and separately authorized.

## 4. Release control and stop conditions

**Do not push or merge main as an acceptance experiment.** Both checked-in Vercel configurations enable main deployments. Actual host settings and branch protection are unverified. Use an isolated non-production branch and explicitly verified preview target, independent Firebase project/config and no live billing credentials; confirm whether preview deployment itself needs authority. Do not modify host auto-deploy settings from this ZIP. Verify the candidate head and base in the actual repository, full CI results for app/site/emulators, tested-SHA gate and exact artifact hashes. A green SHA gate is necessary but not sufficient: owner/legal approval, operational configuration, accessibility and performance evidence remain separate. Record current base before merge; if head/base or artifacts change, rerun the relevant acceptance. Store a release record binding both app and website candidate artifacts and previous deployable versions. Confirm database rules, auth domains, region/retention, CSP emitted assets and live headers, redacted logs, budgets, legal effective dates, historical release claims and mailbox delivery under appropriate separate authority. Keep billing sandbox-only; no paid activation, real payments, customer communication or production data mutation is implied.

A release is **NO-GO** if any mandatory requirement is missing, failed, stale, unreviewed, or lacks exact candidate provenance, or if explicit release authority is absent. In Step 28 (Part 98), record a blocked release disposition if prerequisites remain unmet; do not perform deployment merely to progress the ledger. Even an owner approval of deployment cannot substitute for mandatory acceptance. If all pre-release prerequisites later pass, seek/record explicit authority for the exact candidate and approved rollback procedure before any production action. Live smoke is subsequent to such a release, not an invented pre-release pass. Confirm URLs/headers and route health with harmless requests, use only approved synthetic operations, stop and rollback on critical security, data integrity, billing or availability regression; do not perform unapproved real operations. If smoke is blocked, record the incomplete outcome and consult owner before further action.

## 5. Handoff

Current local evidence and readiness tooling: `evidence/operation-direction/part-097/`. `run-local-checks.py` runs only local checks/build attempts; `build-readiness.py` regenerates the captured assessment and verifies source hashes. The latter is intentionally tied to this blocked snapshot, not a general-purpose deployment authorization script. Earlier source manifest remains valid for the integrated Part 96 source; historical visual/test evidence is preserved. Part 97 adds only assessment artifacts and ledger updates. Next: Step 28 / Part 98 controlled release and live verification (separate approval and mandatory acceptance). Part 99 independent QA and Part 100 final collection remain separate. Do not present delivery progress as production readiness.
