import fs from 'node:fs';
import path from 'node:path';
import { ROUTES } from '../src/routes.mjs';

// Drift guard for the public site's head tags.
//
// Two things carry a page's title and description: the route table in
// src/routes.mjs, which the build writes into each prerendered file, and the
// page itself, which sets the same tags again in the browser. When they
// disagree the served page and the tab say different things: a crawler indexes
// one, the visitor reads the other. This compares them route by route.
//
// A page carries its head in one of three ways, and each is followed to its
// source rather than trusted:
//   - <Seo>, <EdPage> or <PageShell> with title and description props
//   - <DocPage raw={x}> where x is a content file, whose frontmatter is the head
//   - routeHead('/x'), which reads the table itself
// Anything else is reported as unchecked. That is the point: the home page kept
// a stale title literal while the old version of this script printed a clean
// line, because it never looked at the page's own title at all.

const read = (p) => fs.readFileSync(p, 'utf8');
const appSource = read('src/App.tsx');

const pairs = [...appSource.matchAll(/<Route\s+path="([^"]+)"\s+element=\{<([A-Za-z0-9_]+)/g)]
  .map((m) => ({ path: m[1], component: m[2] }))
  .filter((p) => p.path !== '*');

const tablePaths = ROUTES.map((r) => r.path);
const declared = pairs.map((p) => p.path);
const missingFromTable = declared.filter((p) => !tablePaths.includes(p));
const missingFromApp = tablePaths.filter((p) => !declared.includes(p));

const sources = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith('.tsx')) sources.push([p, read(p)]);
  }
})('src');

function componentBody(name) {
  const anchor = new RegExp(`export function ${name}\\s*\\(`);
  for (const [file, text] of sources) {
    const m = text.match(anchor);
    if (!m) continue;
    const rest = text.slice(m.index);
    const nextTop = rest.slice(1).search(/\nexport (function|const|default) /);
    return { file, text, body: nextTop === -1 ? rest : rest.slice(0, nextTop + 1) };
  }
  return null;
}

function attr(text, name) {
  const literal = text.match(new RegExp(`\\b${name}="([^"]*)"`));
  if (literal) return { value: literal[1] };
  const braced = text.match(new RegExp(`\\b${name}=\\{([^}]*)\\}`));
  if (!braced) return null;
  const expr = braced[1].trim();
  const quoted = expr.match(/^'([^']*)'$/) || expr.match(/^"([^"]*)"$/);
  return quoted ? { value: quoted[1] } : { expr };
}

function frontmatter(file) {
  const raw = read(file);
  const fm = raw.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fm) return null;
  const meta = {};
  for (const line of fm[1].split('\n')) {
    const m = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    if (m) meta[m[1]] = m[2].trim();
  }
  return meta;
}

// Where the page's own head tags come from, or null when it has none.
function headSource(found) {
  const seo = found.body.match(/<Seo\b[\s\S]*?\/>/);
  if (seo) return { kind: 'props', text: seo[0] };
  const shell = found.body.match(/<(EdPage|PageShell)\b[\s\S]*?>/);
  if (shell) return { kind: 'props', text: shell[0] };
  const doc = found.body.match(/<(?:DocPage|FeatureDetail|SolutionDetail)\b[\s\S]*?\/>/);
  if (doc) {
    const binding = doc[0].match(/raw=\{([A-Za-z0-9_]+)\}/);
    if (!binding) return { kind: 'unchecked', why: 'DocPage is called without a raw content file' };
    const imp = found.text.match(new RegExp(`import ${binding[1]} from '([^']+)'`));
    if (!imp) return { kind: 'unchecked', why: `cannot find the import of ${binding[1]}` };
    const file = path.resolve(path.dirname(found.file), imp[1].replace(/\?raw$/, ''));
    const meta = frontmatter(file);
    if (!meta) return { kind: 'unchecked', why: `${imp[1]} has no frontmatter` };
    return { kind: 'frontmatter', file, meta };
  }
  return null;
}

function resolveExpr(expr, fileText, routePath) {
  const direct = expr.match(/routeHead\(\s*'([^']*)'\s*\)/);
  if (direct) return direct[1] === routePath ? { ok: true } : { ok: false, why: `routeHead('${direct[1]}') is not this route` };
  const field = expr.match(/^([A-Za-z0-9_]+)\.(title|description)$/);
  if (field) {
    const decl = fileText.match(new RegExp(`const ${field[1]} = routeHead\\(\\s*'([^']*)'\\s*\\)`));
    if (decl) return decl[1] === routePath ? { ok: true } : { ok: false, why: `${field[1]} reads routeHead('${decl[1]}'), not this route` };
  }
  return { ok: false, why: `it is ${expr}, which this check cannot verify` };
}

const problems = [];
if (missingFromTable.length) problems.push(`routes in App.tsx with no entry in src/routes.mjs: ${missingFromTable.join(', ')}`);
if (missingFromApp.length) problems.push(`routes in src/routes.mjs with no page in App.tsx: ${missingFromApp.join(', ')}`);

let compared = 0;
for (const row of ROUTES) {
  const pair = pairs.find((p) => p.path === row.path);
  if (!pair) continue;
  const found = componentBody(pair.component);
  if (!found) {
    problems.push(`${row.path}: no component named ${pair.component} in src`);
    continue;
  }
  const source = headSource(found);
  if (source === null) {
    problems.push(`${row.path}: ${pair.component} (${found.file}) sets no title or description, so the tab and the served head keep whatever the previous page left behind`);
    continue;
  }
  if (source.kind === 'unchecked') {
    problems.push(`${row.path}: ${pair.component} cannot be checked: ${source.why}`);
    continue;
  }
  for (const key of ['title', 'description']) {
    if (source.kind === 'frontmatter') {
      const value = source.meta[key] ?? '';
      if (value !== row[key]) problems.push(`${row.path}: ${key} in ${source.file} is "${value}" but the route table says "${row[key]}"`);
      else compared += 1;
      continue;
    }
    const got = attr(source.text, key);
    if (got === null) {
      problems.push(`${row.path}: ${pair.component} passes no ${key}`);
      continue;
    }
    if (got.value !== undefined) {
      if (got.value !== row[key]) problems.push(`${row.path}: ${key} in ${found.file} is "${got.value}" but the route table says "${row[key]}"`);
      else compared += 1;
      continue;
    }
    const resolved = resolveExpr(got.expr, found.text, row.path);
    if (resolved.ok) compared += 1;
    else problems.push(`${row.path}: ${key} in ${found.file} cannot be checked: ${resolved.why}`);
  }
}

// A table description that exists nowhere in the source was typed by hand.
const allSource = sources.map(([, t]) => t).join('\n') + read('src/routes.mjs');
for (const r of ROUTES) {
  if (r.noindex) continue;
  if (!allSource.includes(r.description)) problems.push(`description for ${r.path} is not in any page source: ${r.description.slice(0, 60)}...`);
}

if (problems.length) {
  console.error('Public site head tags disagree with the route table:\n' + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}
console.log(`Site head tags match the route table: ${ROUTES.length} routes, ${compared} title and description values compared against each page's own source.`);
