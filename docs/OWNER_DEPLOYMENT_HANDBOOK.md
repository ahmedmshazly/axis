# Axis — owner deployment handbook (OD-100)

**Status: NO-GO / owner-deferred.** The delivery operation is complete; software release acceptance is not. This handbook is the current entry point, and supersedes conflicting historical advice. It provides a conditional recovery and self-deployment procedure, not authorization to bypass blockers. No production changes were made in Part 100. The owner controls every later release decision.

## 1. Preserve and inspect

Extract into an empty directory; retain the original ZIP and its checksum as a rollback/reference input, not as a proven deployable artifact. Verify the extracted tree using `python3 evidence/operation-direction/part-100/verify-package.py`. Review the current acceptance register and findings before any installation. Copy the tree into a disposable development branch or separate local working copy. The archive does not include Git history; reconcile the intended source against the actual repository and review the diff. Do not replace the production branch wholesale, commit unreviewed historical logs, or push to main. Both checked-in Vercel configurations enable main deployment. Verify actual auto-deployment and branch protection before any push, even a preview push.

| Location | Purpose |
|---|---|
| `src/`, `public/`, `index.html` | Application and PWA assets |
| `api/`, `firebase/`, `firebase.json` | API, authorization and database configuration |
| `web/`, `media/` | Public marketing site, prerender source and media |
| `package.json`, `package-lock.json`, `web/package.json`, `.nvmrc` | Shared install and runtime contracts |
| `.github/workflows/ci.yml`, `Dockerfile`, `vercel.json`, `web/vercel.json` | Candidate CI, container and hosting definitions; not verified live settings |
| `tests/`, `scripts/`, `web/scripts/` | Test, generation, preview and operational tools |
| `docs/`, `prompts/`, `evidence/operation-direction/` | Specifications, historical instructions, approved designs, evidence and release registers |

## 2. Close critical findings before any production release

Use the full `part-099/findings.csv` and `acceptance-register-final-qa.csv` as the worklist (paths below). Do not treat packaging as closure. In particular:

- Q99-01: resolve the install/runtime incompatibility and all failing tests. Part 97 observed registry DNS failure and 26 incompatible lockfile entries on Node 22.16.0; Part 99 again observed 450 passes/42 failures. No complete build/typecheck is certified.
- Q99-02, Q99-06, Q99-07: repair `public/sw.js` healthy-shell replacement, cache namespace cleanup and offline static-miss response. Re-run the included isolated worker probe and add real installed-worker regression tests: successful and unsuccessful navigation, offline, lifecycle/update, unrelated cache preservation and missing assets. Validate actual built shell and service-worker cache behavior before accepting.
- Q99-03: correct release provenance. Testing PR head alone does not prove the merged tree. Test the exact merge candidate or enforce a tested fast-forward; require all relevant CI jobs against that tree and bind both deployables to artifact digests. The synthetic gate probe in Part 99 is a reproduction, not an authorization tool.
- Q99-04: establish mounted data integrity, isolation, recovery, accessibility and performance acceptance; static evidence is insufficient.
- Q99-05: verify actual host, legal text and publication dates, support, backup/rollback, and billing boundaries. The owner must decide GO for the exact accepted candidate. The previous design approval is not release approval.
- Q99-08/09/11: fix parsed-origin billing URL validation before any billing activation; enforce coordinated engine constraints in CI/host; review auth frame origins against actual isolated Firebase projects. Keep live billing off. Review all other P1 and P2 items and record their closure or justified deferral without weakening mandatory acceptance.

Authoritative registers (relative to package root):
- `evidence/operation-direction/part-099/findings.csv` (15 findings, closure evidence required).
- `evidence/operation-direction/part-099/acceptance-register-final-qa.csv` (50 rows; 41 inherited + 9 new).
- `evidence/operation-direction/part-098/release-gates-current.csv` (14 gates; only two source-only passes).

## 3. Recover a reproducible build in isolation

Do not simply use the checked-in Node 22 runtime. Part 97 found 18 Firebase entries requiring >=24.12.0, six entries requiring ^22.22.2 or ^24.15.0 or >=26, and two requiring >=22.19. Its semver-only comparison suggests Node 24.15.0 could work after changing the root and web Node 22 declarations; it was not installed or tested. Choose an actual supported, patched runtime with verified host, CI, container, Firebase SDK/CLI and dependency compatibility. Either align to a compatible Node 24 patch or deliberately select a Node-22-compatible dependency set and regenerate/review the lockfile. Coordinate root/web engines, `.nvmrc`, CI, Docker and hosting settings. No manual integrity-field edits, engine bypass, TLS disablement or untrusted registry mirrors.

In a disposable candidate with no production credentials or data, confirm official registry access and the exact Node/npm versions. After runtime/lockfile remediation, execute these commands from the root, stop on any failure, save exit codes and logs, and repeat on the changed candidate:

```sh
node --version
npm --version
npm ping
npm ci --engine-strict --no-audit --no-fund
npm run check
npm test
npm run typecheck
npm run build
npm run check --workspace web
npm run check:seo --workspace web
npm run typecheck --workspace web
npm run build --workspace web
npm audit --audit-level=high
npx --no-install playwright install --with-deps chromium firefox webkit
npm run test:e2e
```

The expected build outputs are root `dist/` (application) and `web/dist/` (website including prerender). There is no supplied compiled output. Preview locally only after successful builds: `npm run preview` (127.0.0.1:4173) and, in another terminal, `node scripts/preview-site.mjs` (127.0.0.1:4174). Use `npm run dev` or `npm run dev --workspace web` for development. Verify local mode/config before opening an app; never copy historical production settings into test runners. The Playwright suite's existing projects are Chromium; additional cross-browser projects and real devices must be explicitly exercised. Run actual production-build performance and accessibility checks per Parts 95/97, not just isolated benchmarks.

For backend and security acceptance: use disposable Firestore/Auth emulators, Java 21 per existing CI, verified loopback endpoints and synthetic records. Remove real credentials and prevent non-loopback cloud traffic. Review the inherited emulator invocation in `.github/workflows/ci.yml` and scripts before executing it: its historical project ID is not proof of isolation. With verified emulator variables run `npm run test:isolation`, `npm run test:backup-restore`, `npm run test:account`, `npm run test:admin`, and `npm run test:billing`. Exercise revision conflicts, authorization, recovery, idempotency, write budget, schema compatibility and backup/restore only in isolation. Never run migrate/restore on live records as a smoke test. Verify Docker build and boot against the isolated environment. See `docs/PRE_RELEASE_READINESS.md` for the complete acceptance sequence.

## 4. Prepare host and environment configuration

The intended deployment shape in this archive is separate Vercel application/API and website projects, with Firebase Auth and Firestore. Verify that this matches your real provider setup; historical domain/project names and auth origins are not current verified settings. No new cloud accounts or changes are implied by this document.

| Target | Source / build entry | Output / settings to confirm |
|---|---|---|
| Application + serverless API | Root project; `npm run build` (checked-in root hosting build also invokes website build) | `dist`; root `vercel.json` rewrites API and app routes; verify API bundling, CSP, auth frame origins, runtime and API authorization |
| Public website | `web/` workspace; `npm run build --workspace web` from root | `web/dist`; if configured with `web` as host root use corresponding `dist` output; validate workspace-root install and source/media access, static prerender, sitemap and real HTTP 404 |
| Firebase | `firebase/firestore.rules`, `firebase/firestore.indexes.json` | Verify actual project, rules/index diffs, region, auth settings and least-privilege service account. Do not automatically deploy Firebase Hosting merely because `firebase.json` includes it. |

Set explicit independent preview and production configurations in the actual provider dashboards. Start with `.env.example` only as a variable inventory; its AXIS_ORIGIN example is outdated. Validate all settings against code and actual target.

- Public application identifiers: `VITE_AXIS_MODE`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
- Server configuration: `GOOGLE_CLOUD_PROJECT`, `AXIS_ORIGIN` (exact intended allow-list), `AXIS_ADMIN_UIDS` only for deliberately approved admin identities, and `FIREBASE_SERVICE_ACCOUNT_JSON` as a sensitive host secret if needed. Never put private values in `VITE_*`, the source tree, archive or test logs. Confirm token enforcement and isolated Firebase configuration.
- Website build: explicitly set `SITE_URL` or `VITE_SITE_URL`, and `APP_URL` or `VITE_APP_URL`; verify canonical and app links (source fallback `https://app.axis.lenu.me/` is not a live verification).
- Keep live payment credentials absent. Billing is sandbox-only; do not enable paid checkout or real provider events during acceptance. No real outbound communication or payments are part of this package. Mailbox delivery and policy review are owner tasks.

## 5. Release checklist (conditional)

1. Resolve applicable P0/P1 issues, install cleanly, pass all required tests/builds/typechecks, and document the exact candidate commit and artifact hashes for both deployables. Close all applicable pre-release gates and acceptance rows with evidence; keep post-release smoke pending until release.
2. Review exact merged tree provenance; ensure current base, CI, host deployment target and actual artifacts match. If the base, source, dependency lock or artifact changes, invalidate stale acceptance and repeat. A green inherited SHA check alone is insufficient.
3. Verify isolated preview on its own project/origins with synthetic data; run actual mounted routes, cross-browser, AT, responsive, offline, API and security checks. Confirm app/site artifacts, actual HTTP 404, JS-off prerender, security headers, sitemap and demo isolation.
4. Review policy text/effective dates, deployed region/retention/security claims, naming/clearance, legal review and support mailbox under separate authority. Confirm budget limits, redacted observability, backup and rehearsed rollback for app, site and schema. Never expose private backups in the repository.
5. Explicitly record owner GO for the exact tested candidate, deployment order and rollback plan. Use actual verified host procedure to promote only that candidate, not an untested rebuild or arbitrary main push. No automatic deployment command is supplied because provider configuration, access and exact runtime remain unverified.
6. After authorized deployment, record app/site deployment IDs, SHA and artifact digests. Check HTTPS, navigation/API and metadata, actual headers, 404 and prerender using harmless requests and approved synthetic operations. Observe critical logs, data integrity and authorization. Stop and roll back to previously rehearsed compatible versions on critical failure; do not blindly restore production data. Record evidence and disposition for the live-smoke gate. Until these checks pass, do not claim release accepted.

**Stop rule:** if a required check fails, a mandatory gate is unresolved, the exact artifact cannot be identified, a rollback is unproven or you lack authority, do not promote. The owner-directed NO-GO stays in effect until evidence supports a new decision. This package does not execute any of these operations.
