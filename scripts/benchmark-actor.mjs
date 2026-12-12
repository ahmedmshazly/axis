// The actor model's cost at scale, measured rather than assumed.
//
// Weakness 4 in the author's handoff: "turnBucket calls turnOf across the
// filtered set once per column per render; fine now, but measure it at 500
// tasks." Measured, on a 500-task board and again at 1500:
//
//   tasks=500   turnOf over every task 0.12 ms · lens counts 0.13 ms
//               turn lens columns, five filter passes 0.22 ms
//               the same columns in one pass 0.07 ms
//   tasks=1500  five filter passes 0.33 ms · one pass 0.20 ms
//
// Against a 16 ms frame both are noise, so the board keeps the simpler shape:
// one filter per column, which is also the shape the Workflow lens uses. The
// single pass stays here as the measured alternative, and the script prints
// both, so a future board ten times this size has the number before it needs
// the change. Run it with `node scripts/benchmark-actor.mjs [tasks]`.
import { lensCounts, turnBucketOf, turnOf } from '../src/domain.mjs';

const N = Number(process.argv[2] || 500);
const STATUSES = ['backlog', 'todo', 'progress', 'waiting', 'done'];
const ACTORS = ['me', 'agent', 'paired', 'outside', null];
const OVERSIGHT = ['watched', 'gated', 'alone', null];
const COLUMNS = ['me', 'agent', 'outside', 'blocked', 'check'];

const projects = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, status: 'active', actor: 'agent', oversight: 'gated', cadence: 'milestone', agentName: 'Muse' }));
const tasks = Array.from({ length: N }, (_, i) => ({
  id: `t${i}`, title: `Task ${i}`, status: STATUSES[i % 5], order: i * 1024,
  actor: ACTORS[i % 5], oversight: OVERSIGHT[i % 4], gate: i % 7 === 0 ? 'money' : null,
  verification: i % 3 === 0 ? 'claimed' : null, turnOverride: null, agentName: i % 2 ? 'Muse' : null,
  projectId: i % 21 === 20 ? null : `p${i % 20}`, important: i % 3 !== 0, urgent: i % 4 === 0,
  updatedAt: '2026-12-10T00:00:00.000Z', completedAt: i % 5 === 4 ? '2026-12-11T00:00:00.000Z' : null,
  archivedAt: null, inbox: false, description: '', checklist: [], links: [],
}));
const byId = new Map(projects.map((p) => [p.id, p]));
const projectOf = (t) => (t.projectId ? byId.get(t.projectId) : undefined);

function time(label, fn, reps = 20) {
  fn();
  const t0 = performance.now();
  for (let i = 0; i < reps; i++) fn();
  const ms = (performance.now() - t0) / reps;
  console.log(`${label}: ${ms.toFixed(2)} ms per render`);
  return ms;
}

const fivePasses = () => {
  const out = {};
  for (const v of COLUMNS) out[v] = tasks.filter((t) => turnBucketOf(t, projectOf(t)) === v).sort((a, b) => a.order - b.order);
  return out;
};
const onePass = () => {
  const out = {};
  for (const v of COLUMNS) out[v] = [];
  for (const t of tasks) {
    const b = turnBucketOf(t, projectOf(t));
    if (b && out[b]) out[b].push(t);
  }
  for (const v of COLUMNS) out[v].sort((a, b) => a.order - b.order);
  return out;
};

console.log(`tasks=${N} projects=${projects.length}`);
time('turnOf over every task', () => tasks.map((t) => turnOf(t, projectOf(t))));
time('lens counts, one pass', () => lensCounts(tasks));
const a = time('turn lens columns, five filter passes (what the board does)', fivePasses);
const b = time('turn lens columns, one pass (the alternative)', onePass);
const ids = (o) => JSON.stringify(Object.fromEntries(COLUMNS.map((v) => [v, o[v].map((t) => t.id)])));
console.log(`both shapes agree: ${ids(fivePasses()) === ids(onePass())}; five passes cost ${(a / b).toFixed(1)}x the single pass`);
