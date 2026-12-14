import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
// Slice 6: no hex colour literal may live outside src/styles/tokens.css
// (DESIGN_SYSTEM.md Appendix A grep check; PHASE3_PLAN.md §4 Slice 6 row).
// Scans every CSS/JS/TS source file under src/ except tokens.css itself.
const HEX = /#[0-9a-fA-F]{3,8}\b/g;
const bad = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.(css|mjs|js|ts|tsx)$/.test(e.name)) continue;
    if (path.resolve(p) === path.resolve('src/styles/tokens.css')) continue;
    const hits = fs.readFileSync(p, 'utf8').match(HEX);
    if (hits) bad.push(`${p}: ${[...new Set(hits)].join(', ')}`);
  }
})('src');
if (bad.length) {
  console.error('Hex literal outside src/styles/tokens.css:\n' + bad.join('\n'));
  process.exit(1);
}
for (const f of ['src/domain.mjs','src/horizon.mjs','src/theme.mjs','src/export-markdown.mjs','src/schema.mjs','src/goals.mjs','src/goals-progress.mjs','src/features/goals/goals-shell.mjs','src/cloud-diff.mjs','src/cloud-rebase.mjs','src/workspace-doc.mjs','src/doc-migration.mjs','src/entitlements.mjs','src/account-api.mjs','src/admin-api.mjs','src/audit.mjs','src/admin.mjs','src/billing.mjs','src/polar.mjs','api/server.mjs','api/_app.mjs','api/v1/router.mjs','scripts/preview.mjs','scripts/build-sw.mjs','scripts/audit-a11y.mjs','scripts/benchmark-perf.mjs','scripts/backup-workspace.mjs','scripts/restore-workspace.mjs','scripts/migrate-v1-to-v2.mjs','scripts/test-backup-restore.mjs','scripts/test-isolation.mjs','scripts/test-account.mjs','scripts/test-admin.mjs','scripts/test-billing.mjs']) {
  const r = spawnSync(process.execPath, ['--check', f], {stdio: 'inherit'});
  if (r.status !== 0) process.exit(1);
}
console.log('Source syntax checks passed');

const copy = spawnSync(process.execPath, ['scripts/check-copy.mjs'], {stdio:'inherit'});
if (copy.status !== 0) process.exit(1);
