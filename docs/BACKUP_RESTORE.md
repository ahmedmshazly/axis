# Axis · Firestore backup & restore — 2026-12-10 (Slice 18)

The cloud workspace is a single Firestore document,
`users/<uid>/private/workspace`, stored in the v2 envelope
`{workspace, revision, usage, meta, docVersion: 2}` (Slice 18, D-39).
These scripts back it up and restore it with the Firebase Admin SDK
(`firebase-admin` 13.10.0, devDependency — exact-pinned, Slice 18,
D-45). They are ops scripts, not part of the app bundle.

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
`uid`, `backedUpAt`, and the whole doc: `workspace`, `revision`, and the
v2 envelope fields `usage`, `meta`, `docVersion`, `recentKeys`. A v1 doc
(missing the envelope) is normalised on read, so its backup already
carries the v2 envelope (usage defaults to today / 0 writes,
`meta.firstRunSeen: false`, `recentKeys: []`).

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
the doc back to verify revision, task count, and `docVersion === 2`
before reporting success.

**v1 backups stay restorable onto v2 code.** A v1 backup file (doc
without envelope fields) is backfilled on restore: `usage` defaults to
today / 0 writes, `recentKeys: []`, and `meta.firstRunSeen: true` — a v1
backup was taken from an account that already existed, so the first-run
panel must not reappear for it. A v2 backup's envelope is preserved
as-is (a `firstRunSeen: false` in the backup stays false). Project
`archivedAt` is NOT backfilled on restore — it is optional in the
schema, so a v1 workspace parses as-is; the migration script owns the
`archivedAt: null` backfill.

## Migration — `scripts/migrate-v1-to-v2.mjs`
v1 doc → v2 doc shape (adds `usage`, `meta`, `docVersion: 2`, and
`archivedAt: null` on every project, including already-archived ones —
no date is invented). Same safety discipline as restore: dry-run by
default, `--force` applies; uid/project refusal; idempotent (a re-run
reports "Already migrated" and changes nothing); counts + content hash
(validated before/after; the hash ignores project `archivedAt`, which
the migration legitimately adds) and a read-back verify. It never
deletes anything — the v1 contents are preserved in place plus new
fields, and the pre-migration backup file is the rollback source.

```sh
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
node scripts/migrate-v1-to-v2.mjs --uid <firebase auth uid> [--dry-run] [--force]
```

Run it ONLY against a copy, the emulator, or the preview project —
NEVER production. It does not bump the revision.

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
