# Deployment and operations · not executed

## 1. Local and emulator
Use Node 22 (pinned: `engines: {node: "22.x"}` + `.nvmrc`, D-45). `npm ci`, run `npm run check`, `npm test`, `npm run typecheck`, `npm run build`. Emulator integration exists and is tested: `npm run test:isolation` (47/47 — multi-user isolation against the firestore+auth emulators, Slice 18) and `npm run test:backup-restore` (backup/restore + migration round-trip, 21/21). Start the emulators first (`npx firebase emulators:start --only firestore,auth --project <project>`; firestore :8080, auth :9099) with `FIRESTORE_EMULATOR_HOST` / `FIREBASE_AUTH_EMULATOR_HOST` set. Do not use production data. CI has an `api-emulator` job that boots the API and proves `verifyIdToken` on the deployed Node version (written in Slice 18; runs in CI, not from the VM).

## 2. Cloud preparation (as built — corrected Slice 19, V-10)
The live deployment is Vercel (project `axis`) serving the Vite build, with the Express API as Vercel serverless functions (`api/v1/*`) and Firebase `axis-ahmdmshazly` (Spark, Firestore Native `europe-west1`). There is no Cloud Run service, no Dockerfile deploy, and no Firebase Hosting rewrite — the `firebase.json` hosting section predates the Vercel move and its Cloud Run rewrite to the non-existent `axis-api` service was removed in Slice 19. Firebase Hosting is not the host, so the headers in `firebase.json` do not apply to production; the API's headers come from Helmet (`api/_app.mjs`) and Vercel's defaults — see `vercel.json` for the SPA's response headers (CSP, Slice 19).

Auth: Google + Email/Password, with email verification, password reset, and resend (Slice 15). Any verified UID owns exactly its own doc `users/{uid}/private/workspace` — there is NO owner allow-list any more (Slice 18, D-42: `AXIS_OWNER_UID` is gone from the API; it survives only as a parameter name of the backup/restore/migration scripts, where it means "the uid whose backup this is"). Firestore rules are ownership-scoped (read own doc, direct writes denied, D-43) — NOT deny-all any more. Writes go through the API with a per-user 200/day budget (HTTP 429 + `Retry-After`, D-40) and delta PATCH with idempotency keys (D-41); reads are snapshot-per-open plus the debounced coalesced delta writes (hybrid model, D-08/D-41).

Environment (Vercel dashboard, never committed): production vars on the production scope; preview vars branch-scoped to `ascend/phase-3` pointing at the separate `axis-preview` Firebase project (D-33 — previews must never share the production Firestore document, V-13). `FIREBASE_SERVICE_ACCOUNT_JSON` is a Sensitive var; locally and in the emulator the API uses Application Default Credentials instead (see `.env.example`). `AXIS_ORIGIN` is the comma-separated allow-list for state-changing requests (PUT/PATCH; GET is token-only, D-44). `AXIS_ADMIN_UIDS` is the comma-separated allow-list of Firebase Auth UIDs allowed into `/api/v1/admin/*` (D-104); **it must be set on the Production scope or the founder console is closed to everyone, the founder included** — that was the state of production on 2026-12-10 until it was added with the founder's own uid `lYDeQK7dePSEFUJWo9JFWEzzfdn2` (the only account in the production Auth project; the uid in the earlier preview-project note does not exist here). Adding a UID to this list is an admin grant, so it is a founder decision, never a default. Env vars snapshot at deploy time — a var added after a build needs a redeploy.

For local API testing `AXIS_ORIGIN=http://localhost:5173`, run `npm run api` in one terminal and `npm run dev` in another. Vite proxies `/api` to port 8080. Note the port collision: the Firestore emulator also defaults to 8080, so the API and the emulator cannot both sit on 8080 — the isolation script spawns the API on 18080 instead. Build the frontend with `VITE_AXIS_MODE=cloud` and the public client config for cloud mode; local mode is the default when no cloud config is present. The app is served at `https://app.axis.lenu.me` — that is the live domain, confirmed by Ahmed on 2026-12-12 ("lenu is the one working now"). The older custom domain `axis.ahmdmshazly.me` is NOT live: it returns 404 at the apex and on app routes, so do not treat it as a deployment or put it in the Firebase authorized-domains list. Verify routing/redirects/auth domain configuration. Do not deploy the preview directory.

## 3. Release checks
Check HTTPS, account access and denied second account, database persistence, revision conflict, import/export, mobile, keyboard, reduced-motion, no private content in logs, API error statuses, budget alerts and rollback. Add real DB readiness probe, rate limits and metrics, error reporting with redaction. Store deployment version and commit. Review costs and limit scaling; budget alerts are not hard caps.

## 4. Backup, recovery, rollback
The Admin-SDK backup/restore scripts exist and are emulator-tested (`scripts/backup-workspace.mjs`, `scripts/restore-workspace.mjs`, `npm run test:backup-restore` 21/21 — backup/restore round-trip + v1→v2 migration, Slice 18). The v1→v2 migration script (`scripts/migrate-v1-to-v2.mjs`) is dry-run by default, idempotent, and hash-validated; it is run against a copy / the isolated preview project, never production without a separate explicitly-approved cutover step. The live production backup (P-06, 2026-12-09) is recorded in `ascend/phase-zero/preservation/PRESERVATION_LOG.md`. Scheduled Firestore backups/exports with retention are still NOT configured (V-14) — the in-app JSON/Markdown export and the scripts above are the current backup story. Test restore in an isolated project; validate entity counts, referential integrity, access rules, and sample tasks. Keep the previous frontend release. Document migration compatibility and rollback before a schema change; do not restore over live data without approval and a verified backup.

## 5. Official documentation to verify
https://firebase.google.com/docs/auth/web/google-signin
https://firebase.google.com/docs/auth/admin/verify-id-tokens
https://firebase.google.com/docs/firestore/manage-data/transactions
https://firebase.google.com/docs/firestore/quotas
https://firebase.google.com/docs/hosting/cloud-run
https://firebase.google.com/docs/emulator-suite
These are reference links for Muse; no claim that deployment steps were executed here.

## A new route also needs a rewrite

`vercel.json` lists routes explicitly rather than catching everything to
`index.html`. A new path therefore works in the dev server and returns
`404 NOT_FOUND` on the deployed origin until it is added to `rewrites`. Check the
live origin, not the dev server:

    curl -s -o /dev/null -w '%{http_code}' https://app.axis.lenu.me/task/<id>

Caught this way on 12 Dec with `/task/:id`, after the deploy had already gone out.
