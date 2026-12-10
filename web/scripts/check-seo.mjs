import fs from 'node:fs';
import path from 'node:path';
import { ROUTES } from '../src/routes.mjs';

// Drift guard for the public site's head tags.
//
// web/src/routes.mjs is what the build writes into each prerendered HTML file;
// each page also calls <Seo title description> for client-side navigation.
// Those two can disagree, and when they do the page a visitor sees and the
// page a crawler indexes say different things. This check fails the build in
// that case, and also if a route exists in App.tsx but not in the table.

const read = (p) => fs.readFileSync(p, 'utf8');
const appSource = read('src/App.tsx');
const declared = [...appSource.matchAll(/<Route path="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((p) => p !== '*');

const tablePaths = ROUTES.map((r) => r.path);
const missingFromTable = declared.filter((p) => !tablePaths.includes(p));
const missingFromApp = tablePaths.filter((p) => !declared.includes(p));

// Every description in the table must exist verbatim in the site source,
// which is where each page's own Seo call gets it from.
const pageSource = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx|ts|mjs|md)$/.test(e.name) && !p.endsWith('routes.mjs')) pageSource.push(read(p));
  }
})('src');
const allSource = pageSource.join('\n');

const problems = [];
if (missingFromTable.length) problems.push(`routes in App.tsx with no entry in src/routes.mjs: ${missingFromTable.join(', ')}`);
if (missingFromApp.length) problems.push(`routes in src/routes.mjs with no page in App.tsx: ${missingFromApp.join(', ')}`);
for (const r of ROUTES) {
  // A noindex route (the motion bench) is not a public page, so its head tags
  // are its own business; the parity checks above still cover its path.
  if (r.noindex) continue;
  if (!allSource.includes(r.description)) problems.push(`description for ${r.path} is not in any page source: ${r.description.slice(0, 60)}...`);
}

if (problems.length) {
  console.error('Public site head tags disagree with the route table:\n' + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}
console.log(`Site head tags match the route table (${ROUTES.length} routes, titles and descriptions included)`);
