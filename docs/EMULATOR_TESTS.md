# Axis · Emulator tests — 2026-12-09

## Setup (free, local)
- Java 21 (OpenJDK). The VM's `apt-get update` hung (no progress in
  10+ minutes, empty log, though deb.debian.org answers in ~1.5 s), so
  Slice 18 installed a user-space Temurin 21 JRE instead:
  `~/workspace/.tools/jdk-21.0.13.1+2-jre` (downloaded from
  api.adoptium.net, `bin/java -version` → 21.0.13.1). `firebase-tools`
  14.x (devDependency). Start Firestore + Auth:
  `JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true" npx firebase emulators:start --only firestore,auth --project axis-ahmdmshazly`
  (Firestore on 127.0.0.1:8080, Auth on 127.0.0.1:9099, UI on 4000).
  The system `apt` install (`default-jre-headless`, started in the
  background 2026-12-10 00:58) was still stuck on `apt-get update`
  when Slice 18 finished; if it ever completes, `java -version` will
  work system-wide and the Temurin copy becomes redundant — do not
  remove it until the system Java is confirmed.
- **Gotcha — IPv6 localhost:** this VM resolves `localhost` to `::1`
  first, and the Firestore emulator's internal channels then fail with
  `UNAVAILABLE: Network closed for unknown reason` (every request 503).
  Fix: start the emulator with
  `JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true"`. Without it the
  emulator reports "All emulators ready" but serves nothing — do not
  trust the ready message alone; verify with a real write.
- Clients connect with `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`; the
  Admin SDK then needs no credentials. The repo's rules
  (`firebase/firestore.rules`) are loaded by the emulator, so direct
  client REST access is governed by them (see Slice 18 below).
- `firestore-debug.log` is written to the repo root by the emulator;
  it is gitignored (via `*.log`).
- **Gotcha — killing the emulators:** `pkill -f "emulators:start"`
  matches the shell running the pkill itself (the pattern is in its
  own command line) and SIGTERMs your own session. Kill by PID
  instead (`pgrep -f firebase`, then `kill <pid>`).

## Slice 8 — backup/restore round-trip
`scripts/test-backup-restore.mjs` (run with `FIRESTORE_EMULATOR_HOST`
set, emulator running). Result 2026-12-09: **10/10 checks pass.**
Seeded a workspace (2 tasks, 1 project, revision 7) → backup wrote
`/tmp/test-backup.json` with the right format/uid/revision → simulated
loss (empty workspace, revision 8) → dry-run restore wrote nothing →
`--force` restore brought back both tasks at revision 9
(`max(8,7)+1`) with content matching the seed → wrong-uid backup
refused → invalid-workspace backup refused → refusals changed nothing.
The live backup path was not run from this VM: it needs the real
service-account key, which is never copied into the VM or chat
(see `docs/BACKUP_RESTORE.md`).

## Slice 18 — backup/restore + migration, v2 envelope
`scripts/test-backup-restore.mjs` extended. Result 2026-12-10:
**21/21 checks pass** (the original 10 plus 11 new). New coverage:
backup carries the v2 envelope normalised from a v1 doc; migration
dry-run writes nothing; migration `--force` writes `docVersion: 2`
with revision unchanged, usage + meta (`firstRunSeen: true` for an
existing doc), `archivedAt: null` on ALL projects including the
archived one, and the content hash unchanged; migration re-run reports
already migrated and changes nothing; a v1 backup restores with the
envelope backfilled (`firstRunSeen: true`) at revision 21
(`max(9,20)+1`); a v2 backup restores preserving its envelope
(`firstRunSeen: false` stays false) at revision 22 (`max(21,7)+1`).

## Slice 18 — multi-user isolation, delta writes, budget, idempotency
`scripts/test-isolation.mjs` extended (the Slice 9 owner model is
gone: no `AXIS_OWNER_UID` anywhere — the API server starts without
it). Run with `FIRESTORE_EMULATOR_HOST` and
`FIREBASE_AUTH_EMULATOR_HOST` set, firestore+auth emulators running:
```sh
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/test-isolation.mjs
```
Result 2026-12-10: **47/47 checks pass.** Three users (user-a holds a
v1 doc, user-b a v2 doc, user-c a v2 doc with its write counter seeded
at 199/200).
- Rules layer (ownership-scoped `firebase/firestore.rules`, via direct
  REST): nobody cannot read user-a's doc (403); user-a CAN read own doc
  (200), user-b CAN read own doc; neither can read the other's (403);
  neither can write any doc directly (403, own or other's); nobody can
  touch paths outside `users/<uid>/private/` (403).
- API layer (the real `api/server.mjs` on port 18080): v1 doc GET 200
  with `firstRunSeen: false` (default); v2 doc GET 200 with
  `firstRunSeen: true` from meta; no-token / garbage-token 401;
  first-run-seen POST 200, GET then reports true, revision and usage
  unchanged, second POST idempotent; PUT writes only the caller doc
  (no way to address another uid — the body schema is strict, an extra
  `uid` field is rejected, not honoured); wrong-Origin PUT/PATCH 403;
  stale PUT 409; PATCH delta 200, revision +1, only the renamed task
  changed, the other task and the project byte-identical; PATCH
  cross-tenant lands only on the caller doc; PATCH stale baseRevision
  409, invalid entity 400, empty changes 400; idempotent replay
  returns the stored revision without re-applying and without charging
  the budget twice; write 200/200 succeeds, write 201/200 is 429 with
  `Retry-After: 82083` (seconds to UTC midnight) and the doc unchanged;
  reads still work over budget; PUT is also budget-enforced (429).

## Slice 9 — two-account isolation
`scripts/test-isolation.mjs` (run with `FIRESTORE_EMULATOR_HOST` and
`FIREBASE_AUTH_EMULATOR_HOST` set, firestore+auth emulators running).
Result 2026-12-09: **20/20 checks pass.**
- Rules layer (deny-all `firebase/firestore.rules`, via direct REST):
  nobody, user-a, and user-b alike get 403 reading or writing either
  user's workspace doc — direct client access is denied for everyone,
  including the owner; only the Admin SDK (the API) can touch the data.
- API layer (the real `api/server.mjs` on port 18080, owner `user-a`,
  tokens minted through the Auth emulator): owner GET 200 with the
  owner's workspace; other-user GET 403; no token 401; garbage token
  401; other-user PUT 403 with the owner's doc unchanged; wrong-Origin
  PUT 403; owner PUT 200 (revision 3→4) and the new task visible on
  the next GET; stale-revision PUT 409.
- The Auth emulator needs an `emulators` block in `firebase.json`
  (added: firestore 8080, auth 9099, UI 4000) — without it the CLI
  silently skips auth ("Not starting the auth emulator") while still
  reporting "All emulators ready".
- `@firebase/rules-unit-testing` was NOT installed: v6 needs firebase
  ^13 and v3 does not resolve against the app's firebase 11.10.0.
  The rules layer is instead tested through the emulator's real REST
  API with real Auth-emulator tokens, which exercises the same rules
  engine.
