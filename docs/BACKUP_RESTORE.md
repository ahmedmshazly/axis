# Axis · Firestore backup & restore — 2026-12-09

The cloud workspace is a single Firestore document,
`users/<uid>/private/workspace`, stored as `{workspace, revision}`. These
scripts back it up and restore it with the Firebase Admin SDK
(`firebase-admin` 14.6.0, devDependency). They are ops scripts, not part
of the app bundle.

## Backup — `scripts/backup-workspace.mjs`
Read-only. Writes a timestamped JSON file under `backups/` (gitignored,
never committed).

```sh
FIREBASE_SERVICE_ACCOUNT_JSON='<service-account key JSON>' \
AXIS_OWNER_UID='<firebase auth uid>' \
[GOOGLE_CLOUD_PROJECT=axis-ahmdmshazly] \
node scripts/backup-workspace.mjs [--out <path>]
```

The key is read from the environment only — the same value the Vercel API
uses (env var `FIREBASE_SERVICE_ACCOUNT_JSON`). Never put it in a file
under the repo. The backup file records `formatVersion`, `projectId`,
`uid`, `backedUpAt`, and the doc (`workspace` + `revision`).

## Restore — `scripts/restore-workspace.mjs`

```sh
FIREBASE_SERVICE_ACCOUNT_JSON='<service-account key JSON>' \
AXIS_OWNER_UID='<firebase auth uid>' \
node scripts/restore-workspace.mjs --file <backup.json> [--dry-run] [--force]
```

Safety, in order: without `--force` it is a dry run (validates, prints,
writes nothing); the backup's uid and project must match the target;
the workspace must pass `validateWorkspace` (schemaVersion 1); the
restore bumps the revision to `max(current, backup) + 1` and then reads
the doc back to verify revision and task count before reporting success.

**Restore only while the app is closed in every session.** The API's
PUT is a revision transaction: a session holding a stale revision fails
its next save. The bump is deliberate — it makes a stale session fail
loudly and reload instead of silently overwriting the restored doc —
but it means an open session will see a save error until it reloads.

## Testing
Tested against the local Firestore emulator (no live data touched):
see `docs/EMULATOR_TESTS.md` for the emulator setup and the backup/restore
round-trip result. The live backup path was not run from this VM: it
needs the real service-account key, which is never copied into the VM
or chat. A live backup is a read-only operation; run it from any machine
holding the key with the command above.
