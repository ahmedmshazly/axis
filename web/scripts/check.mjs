import fs from 'node:fs';
import path from 'node:path';

// Phase 4 (D-63): no hex colour literal may live in web/src outside the
// imported tokens.css (which lives in src/, not web/src, so nothing under
// web/src may contain a hex literal at all). Mirrors the core app's
// scripts/check.mjs rule for src/.
const HEX = /#[0-9a-fA-F]{3,8}\b/g;
const bad = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      walk(p);
      continue;
    }
    if (!/\.(css|js|ts|tsx)$/.test(e.name)) continue;
    const hits = fs.readFileSync(p, 'utf8').match(HEX);
    if (hits) bad.push(`${p}: ${[...new Set(hits)].join(', ')}`);
  }
})('src');
if (bad.length) {
  console.error('Hex literal under web/src:\n' + bad.join('\n'));
  process.exit(1);
}
console.log('Web source checks passed (no hex literals under web/src)');
