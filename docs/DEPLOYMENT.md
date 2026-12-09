# Deployment and operations · not executed

## 1. Local and emulator
Use Node 22. `npm install`, commit the generated lockfile after review, run `npm run check`, `npm test`, `npm run typecheck`, `npm run build`. For local cloud integration, install Firebase CLI using official instructions, create an isolated project or emulator configuration and add explicit Auth/Firestore emulator integration to client/Admin SDK. Test credentials, token verification, revision conflicts, denied users, malformed and oversized requests and restore. Do not use production data. Current preview does not need any of this.

## 2. Cloud preparation
Only with Ahmed's authorization: create dedicated Firebase project, enable Firestore and Google provider, configure allowed auth domains, sign in with approved account and obtain exact UID from Firebase console. Use separate service account with only required Auth and Firestore privileges; use ADC via workload identity, not exported service account key. Do not reuse Trace infrastructure or modify its DNS. Choose suitable region and billing plan after checking current official pricing and constraints; example region europe-west1 is provisional. Billing may be required for Cloud Run and Hosting rewrite; get approval before enabling.

Copy `.env.example` to `.env` locally, set public client config and server-only env (do not commit). For local API testing `AXIS_ORIGIN=http://localhost:5173`, run `npm run api` in one terminal and `npm run dev` in another. Vite proxies `/api` to port 8080. Cloud run deploy: build from Dockerfile after generating lockfile; change to npm ci in release Dockerfile, review dependencies. Configure environment `GOOGLE_CLOUD_PROJECT`, `AXIS_OWNER_UID`, `AXIS_ORIGIN` and proper service account; do not override injected PORT. Cloud Run must be reachable by Hosting rewrite; application endpoints still verify Firebase auth. Do not make database accessible publicly. Deploy deny-all Firestore rules and indexes using official CLI. Build frontend with `VITE_AXIS_MODE=cloud` and public config, then deploy hosting. Review same-origin headers/CSP for Firebase Google popup (do not assume default Helmet headers cover Hosting SPA). Custom domain `axis.ahmdmshazly.me` optional and requires DNS authorization. Verify routing/redirects/auth domain configuration. Do not deploy preview directory.

## 3. Release checks
Check HTTPS, account access and denied second account, database persistence, revision conflict, import/export, mobile, keyboard, reduced-motion, no private content in logs, API error statuses, budget alerts and rollback. Add real DB readiness probe, rate limits and metrics, error reporting with redaction. Store deployment version and commit. Review costs and limit scaling; budget alerts are not hard caps.

## 4. Backup, recovery, rollback
Personal JSON export is portable but is not a tested operational backup. Configure scheduled Firestore backups/exports with retention, restricted bucket and cost approval. Test restore in isolated project; validate entity counts, referential integrity, access rules, and sample tasks. Keep previous frontend release and Cloud Run revision. Document migration compatibility and rollback before schema change; do not restore over live data without approval and verified backup.

## 5. Official documentation to verify
https://firebase.google.com/docs/auth/web/google-signin
https://firebase.google.com/docs/auth/admin/verify-id-tokens
https://firebase.google.com/docs/firestore/manage-data/transactions
https://firebase.google.com/docs/firestore/quotas
https://firebase.google.com/docs/hosting/cloud-run
https://firebase.google.com/docs/emulator-suite
These are reference links for Muse; no claim that deployment steps were executed here.
