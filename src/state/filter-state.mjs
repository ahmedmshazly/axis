// One filter, everywhere (docs/FILTERS.md). This file is the only place that
// decides what a filter means. Board, Matrix, Projects, Goals, Inbox, Focus,
// Decisions, Tower and Archive all call matchEntity, so two pages cannot
// disagree about what "mine" or "overdue" is: if they do, it is one bug in one
// function rather than a design flaw.
//
// Pure: no React, no imports from features/, no localStorage. The URL is the
// source of truth for filter state, so a link he copies means what he saw.
import { dateOf, effectiveActor, effectiveGoalForTask, effectiveOversight, effectiveOwners, isAgentOwnedActor, planDateOf, quadrant, today as todayFn, turnOf } from '../domain.mjs';

export const FILTER_KEYS = ['project', 'goal', 'priority', 'q', 'status', 'turn', 'owner', 'oversight', 'gate', 'verification', 'date', 'flag'];

export const DEFAULT_FILTERS = Object.freeze({
  project: 'all',
  goal: 'all',
  priority: 'all',
  q: '',
  status: [],
  turn: [],
  owner: [],
  oversight: [],
  gate: [],
  verification: [],
  date: [],
  flag: [],
  view: 'board',
  lens: 'workflow',
  show: { backlog: true, done: true },
  slice: null,
});

const LIST_VALUES = {
  status: ['backlog', 'todo', 'progress', 'waiting', 'done'],
  turn: ['me', 'agent', 'outside', 'unassigned', 'blocked', 'check'],
  oversight: ['watched', 'gated', 'alone'],
  gate: ['money', 'people', 'send', 'account', 'safety'],
  verification: ['claimed', 'verified', 'none'],
  date: ['overdue', 'today', 'week', 'none', 'any'],
  flag: ['pinned', 'checklist', 'links', 'recurring', 'no-goal', 'inbox'],
};
const SCALARS = { priority: ['all', 'q1', 'q2', 'q3', 'q4', 'none'], view: ['board', 'matrix'], lens: ['workflow', 'turn'] };

const isDefault = (k, v) => {
  const d = DEFAULT_FILTERS[k];
  if (Array.isArray(d)) return v.length === 0;
  if (k === 'show') return v.backlog === d.backlog && v.done === d.done;
  return v === d;
};

/**
 * URL -> state. Never throws: an unknown value falls back to that key's default
 * and is named in `ignored`, because a filter he typed that quietly did nothing
 * is the same defect as a filter he forgot (docs/FILTERS.md §6.4).
 */
export function parseFilters(params) {
  const ignored = [];
  const out = { ...DEFAULT_FILTERS, show: { ...DEFAULT_FILTERS.show }, status: [], turn: [], owner: [], oversight: [], gate: [], verification: [], date: [], flag: [] };
  const get = (k) => (params && typeof params.get === 'function' ? params.get(k) : null);
  for (const key of Object.keys(SCALARS)) {
    const raw = get(key);
    if (raw == null || raw === '') continue;
    if (SCALARS[key].includes(raw)) out[key] = raw;
    else ignored.push({ key, value: raw });
  }
  for (const key of ['project', 'goal']) {
    const raw = get(key);
    if (raw) out[key] = raw;
  }
  const q = get('q');
  if (q) out.q = q;
  for (const key of Object.keys(LIST_VALUES)) {
    const raw = get(key);
    if (!raw) continue;
    const values = String(raw).split(',').map((v) => v.trim()).filter(Boolean);
    const ok = values.filter((v) => LIST_VALUES[key].includes(v));
    const bad = values.filter((v) => !LIST_VALUES[key].includes(v));
    for (const b of bad) ignored.push({ key, value: b });
    out[key] = ok;
  }
  const owner = get('owner');
  if (owner) out.owner = String(owner).split(',').map((v) => v.trim()).filter(Boolean);
  const show = get('show');
  if (show) {
    const parts = String(show).split(',');
    if (parts.includes('backlog')) out.show.backlog = true;
    if (parts.includes('done')) out.show.done = true;
    if (parts.includes('-backlog')) out.show.backlog = false;
    if (parts.includes('-done')) out.show.done = false;
  }
  const slice = get('slice');
  if (slice === 'today') out.slice = 'today';
  else if (slice) ignored.push({ key: 'slice', value: slice });
  return { ...out, ignored };
}

/** state -> URL. Only non-default values, in a fixed key order, so URLs diff. */
export function serializeFilters(s) {
  const p = new URLSearchParams();
  for (const key of ['project', 'goal', 'priority', 'q', 'status', 'turn', 'owner', 'oversight', 'gate', 'verification', 'date', 'flag', 'view', 'lens']) {
    const v = s[key];
    if (isDefault(key, v)) continue;
    p.set(key, Array.isArray(v) ? v.join(',') : String(v));
  }
  const showBits = [...(s.show?.backlog === false ? ['-backlog'] : []), ...(s.show?.done === false ? ['-done'] : [])];
  if (showBits.length) p.set('show', showBits.join(','));
  if (s.slice) p.set('slice', s.slice);
  return p;
}

const inList = (list, value) => list.length === 0 || list.includes(value);
const DAY = 86400000;
const dayOf = (d) => (d ? String(d).slice(0, 10) : null);

/**
 * The single matcher: AND across keys, OR inside a key, empty means "no opinion".
 * `ctx` carries what inheritance needs: the project and goal the entity sits in,
 * and today's date so a date filter is a function of the data, not of the clock.
 */
export function matchEntity(entity, s = DEFAULT_FILTERS, ctx = {}) {
  if (!entity) return false;
  const today = ctx.today ?? todayFn();
  const project = ctx.project ?? null;
  const goal = ctx.goal ?? null;

  if (s.project && s.project !== 'all') {
    if (s.project === 'personal') {
      if (entity.projectId) return false;
    } else if (entity.projectId !== s.project) return false;
  }
  if (s.goal && s.goal !== 'all') {
    const taskGoal = entity.projectId != null || entity.goalId !== undefined ? effectiveGoalForTask(entity, project) : goal;
    const id = taskGoal?.id ?? null;
    if (s.goal === 'none' ? id != null : id !== s.goal) return false;
  }
  if (s.priority && s.priority !== 'all') {
    const q = quadrant(entity) ?? 'none';
    if (s.priority !== q) return false;
  }
  if (s.q) {
    const needle = s.q.toLowerCase();
    const hay = `${entity.title ?? entity.name ?? ''} ${entity.description ?? ''}`.toLowerCase();
    if (!hay.includes(needle)) return false;
  }
  if (!inList(s.status, entity.status)) return false;
  if (s.turn.length) {
    const lane = turnOf(entity, project) === 'none' ? (entity.status === 'done' && entity.verification === 'claimed' ? 'check' : 'none') : turnOf(entity, project);
    if (!s.turn.includes(lane)) return false;
  }
  if (s.owner.length) {
    const owned = effectiveOwners(entity, project, goal);
    const names = owned.owners.map((o) => o.name);
    const hit = s.owner.some((want) => (want === 'none' ? names.length === 0 : names.includes(want)));
    if (!hit) return false;
  }
  if (s.oversight.length) {
    const o = effectiveOversight(entity, project);
    if (!inList(s.oversight, o ?? 'none')) return false;
  }
  if (s.gate.length) {
    if (!inList(s.gate, entity.gate ?? 'none')) return false;
  }
  if (s.verification.length) {
    const v = entity.verification ?? 'none';
    if (!inList(s.verification, v)) return false;
  }
  if (s.date.length) {
    // Only the deadline makes anything overdue; a plan date slipping is late
    // against the plan and is not what this filter means (docs/DATES.md).
    const deadline = dateOf(entity);
    const plan = planDateOf(entity);
    const todayDay = dayOf(today);
    const weekEnd = dayOf(new Date(Date.parse(`${todayDay}T00:00:00Z`) + 7 * DAY));
    const hit = s.date.some((want) => {
      if (want === 'any') return Boolean(deadline || plan);
      if (want === 'none') return !deadline && !plan;
      if (!deadline) return false;
      const d = dayOf(deadline);
      if (want === 'overdue') return d < todayDay && entity.status !== 'done';
      if (want === 'today') return d === todayDay;
      if (want === 'week') return d >= todayDay && d <= weekEnd;
      return false;
    });
    if (!hit) return false;
  }
  if (s.flag.length) {
    const flags = {
      pinned: Boolean(entity.pinned),
      checklist: Boolean(entity.checklist?.length),
      links: Boolean(entity.links?.length),
      recurring: Boolean(entity.recurrence),
      'no-goal': !entity.goalId && !entity.goalOptOut,
      inbox: Boolean(entity.inbox),
    };
    if (!s.flag.some((f) => flags[f])) return false;
  }
  return true;
}

// The words a chip shows. A chip that reads "whose move me" is a chip that
// makes him translate, which is the thing this pass exists to remove.
const CHIP_LABELS = {
  turn: { me: 'Mine', agent: 'Agent', outside: 'Outside', unassigned: 'Unassigned', blocked: 'Blocked', check: 'To check' },
  status: { todo: 'To do', progress: 'In progress', waiting: 'Waiting', backlog: 'Backlog', done: 'Done' },
  oversight: { watched: 'Watched', gated: 'Gated', alone: 'Alone' },
  gate: { money: 'Money', people: 'Real people', send: 'Sending', account: 'Account', safety: 'Safety' },
  verification: { claimed: 'Claimed', verified: 'Verified', none: 'Not checked' },
  date: { overdue: 'Overdue', today: 'Today', week: 'This week', none: 'No date', any: 'Any date' },
  flag: { pinned: 'Pinned', checklist: 'Checklist', links: 'Links', recurring: 'Repeats', 'no-goal': 'No goal', inbox: 'Inbox' },
};

/** state -> chips. The renderer has no logic of its own (docs/FILTERS.md §3.3). */
export function describeFilters(s, ctx = {}) {
  const chips = [];
  const nameOf = (kind, id) => {
    if (kind === 'project') return id === 'personal' ? 'Personal' : (ctx.projects?.find?.((p) => p.id === id)?.name ?? id);
    return ctx.goals?.find?.((g) => g.id === id)?.title ?? id;
  };
  if (s.project !== 'all') chips.push({ key: 'project', value: s.project, label: nameOf('project', s.project), verb: 'in' });
  if (s.goal !== 'all') chips.push({ key: 'goal', value: s.goal, label: s.goal === 'none' ? 'No goal' : nameOf('goal', s.goal), verb: 'serving' });
  if (s.priority !== 'all') chips.push({ key: 'priority', value: s.priority, label: s.priority === 'none' ? 'Not ranked' : s.priority.toUpperCase(), verb: 'ranked' });
  if (s.q) chips.push({ key: 'q', value: s.q, label: `"${s.q}"`, verb: 'matching' });
  for (const key of ['turn', 'status', 'owner', 'oversight', 'gate', 'verification', 'date', 'flag']) {
    for (const value of s[key] ?? []) {
      const label = CHIP_LABELS[key]?.[value] ?? value;
      const verb = key === 'turn' ? 'whose move' : key === 'owner' ? 'owned by' : key === 'date' ? 'dates' : key;
      chips.push({ key, value, label, verb });
    }
  }
  return chips;
}

// The ask box (docs/FILTERS.md §3.2.1): a phrase in his words, resolved to the
// same filter state the controls set, so the two can never disagree.
//
// It refuses rather than guessing. A phrase it cannot read returns
// `understood: false` with the words it did not know, and changes nothing,
// because a miss that silently shows the whole board is the same defect as a
// filter he forgot he set.
const TURN_WORDS = [
  // Not the bare word "me": in "show me the ones I started" it is a pronoun,
  // and a box that reads it as Mine would narrow the board for the wrong reason.
  [['mine', 'my', 'on me', 'for me', 'assigned to me', 'waiting on me'], 'me'],
  [['muse', 'agent', 'agents', 'muse\'s'], 'agent'],
  [['outside', 'someone else', 'third party'], 'outside'],
  [['unassigned', 'nobody', 'no owner'], 'unassigned'],
  [['blocked'], 'blocked'],
  [['to check', 'unchecked'], 'check'],
];
const STATUS_WORDS = [
  [['waiting', 'parked'], 'waiting'],
  [['in progress', 'progress', 'started'], 'progress'],
  [['to do', 'todo', 'not started'], 'todo'],
  [['done', 'finished', 'complete'], 'done'],
  [['backlog'], 'backlog'],
];
const DATE_WORDS = [
  [['overdue', 'late'], 'overdue'],
  [['today'], 'today'],
  [['this week', 'week'], 'week'],
  [['no date', 'undated'], 'none'],
];
const FLAG_WORDS = [
  [['pinned'], 'pinned'],
  [['repeating', 'recurring', 'repeats'], 'recurring'],
  [['with links', 'links'], 'links'],
  [['with a checklist', 'checklist'], 'checklist'],
];

function wordsIn(phrase, table) {
  const hits = [];
  for (const [words, value] of table) {
    for (const w of words) {
      const re = new RegExp(`(^|\\s)${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`, 'i');
      const m = re.exec(phrase);
      if (!m) continue;
      // "everything Muse has NOT STARTED" is not a request for the started ones.
      // A hit that follows "not" is skipped rather than inverted: this box
      // narrows, and guessing an exclusion from one word would surprise him.
      const before = phrase.slice(0, m.index).trimEnd().toLowerCase();
      if (/(^|\s)not$/.test(before)) continue;
      hits.push(value);
      break;
    }
  }
  return hits;
}

/**
 * @returns {{understood: boolean, filters: object, unknown: string[], ambiguous: Array<{word: string, options: Array<{id: string, label: string}>}>}}
 */
export function resolveAsk(phrase, ctx = {}) {
  const text = String(phrase ?? '').trim();
  const filters = { turn: [], status: [], date: [], flag: [], project: 'all', owner: [] };
  if (!text) return { understood: false, filters, unknown: [], ambiguous: [] };

  filters.turn = wordsIn(text, TURN_WORDS);
  filters.status = wordsIn(text, STATUS_WORDS);
  filters.date = wordsIn(text, DATE_WORDS);
  filters.flag = wordsIn(text, FLAG_WORDS);

  const projects = ctx.projects ?? [];
  const matchedProjects = projects.filter((p) => {
    const name = String(p.name ?? '').toLowerCase();
    return name.length > 2 && text.toLowerCase().includes(name.split(/\s+/)[0]);
  });
  const ambiguous = [];
  if (matchedProjects.length === 1) filters.project = matchedProjects[0].id;
  else if (matchedProjects.length > 1) {
    ambiguous.push({
      word: text,
      options: matchedProjects.map((p) => ({ id: p.id, label: p.name })),
    });
  }

  const understood =
    filters.turn.length + filters.status.length + filters.date.length + filters.flag.length > 0 ||
    filters.project !== 'all' ||
    ambiguous.length > 0;

  // Whatever is left over is named rather than swallowed: the words he used
  // that this box does not know yet.
  const known = [...TURN_WORDS, ...STATUS_WORDS, ...DATE_WORDS, ...FLAG_WORDS].flatMap(([words]) => words);
  const unknown = understood
    ? []
    : text
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 2 && !known.some((k) => k.includes(w)) && !projects.some((p) => String(p.name).toLowerCase().includes(w)));
  return { understood, filters, unknown, ambiguous };
}
