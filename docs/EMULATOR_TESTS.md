# Axis · Emulator tests — 2026-12-09

## Setup (free, local)
- Java 21 (OpenJDK, `default-jre-headless` via apt) + `firebase-tools`
  14.x (devDependency). Start only Firestore for now:
  `npx firebase emulators:start --only firestore --project axis-ahmdmshazly`
  (Firestore on 127.0.0.1:8080, UI on 4000).
- **Gotcha — IPv6 localhost:** this VM resolves `localhost` to `::1`
  first, and the Firestore emulator's internal channels then fail with
  `UNAVAILABLE: Network closed for unknown reason` (every request 503).
  Fix: start the emulator with
  `JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true"`. Without it the
  emulator reports "All emulators ready" but serves nothing — do not
  trust the ready message alone; verify with a real write.
- Clients connect with `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`; the
  Admin SDK then needs no credentials. The repo's deny-all rules
  (`firebase/firestore.rules`) are loaded by the emulator, so direct
  client REST access is denied (403) while the Admin SDK bypasses rules.
- `firestore-debug.log` is written to the repo root by the emulator;
  it is gitignored (via `*.log`).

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

## Slice 9 — two-account isolation (to be filled in by that slice)
