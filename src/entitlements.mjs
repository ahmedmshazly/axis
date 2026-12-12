// Pure entitlement helpers (Phase 5, D-84/D-85). No I/O: the API
// (`api/_app.mjs`) and the lazy account portal route share these exact
// functions, so plan resolution and usage math cannot drift between them.
// It imports only the pure `domain.mjs` / `workspace-doc.mjs` modules
// (caps + write limit) — never the reverse direction.
//
// Placement note (D-84): the caps constants live in `src/domain.mjs`
// (already in the entry bundle — zero new board first-paint bytes) and are
// re-exported here, so there is exactly one source for the numbers. This
// module must never be imported by `domain.mjs` or any entry-chunk module.
import { PLAN_CAPS, DEFAULT_DONE_AGE_DAYS } from './domain.mjs';
import { DAILY_WRITE_LIMIT } from './workspace-doc.mjs';

export { PLAN_CAPS, DEFAULT_DONE_AGE_DAYS, DAILY_WRITE_LIMIT };

// The trial length (D-04: 14-day no-card trial).
export const TRIAL_DAYS = 14;
export const TRIAL_DURATION_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;

// The 14-day trial window starting at `now`. Returns ISO strings.
export function trialWindow(now = new Date()) {
  const start = now instanceof Date ? now : new Date(now);
  return {
    trialStartedAt: start.toISOString(),
    trialEndsAt: new Date(start.getTime() + TRIAL_DURATION_MS).toISOString(),
  };
}

// Effective plan for a stored `meta` at `now`. A trial past its
// `trialEndsAt` reads as `'free'` — expiry never rewrites the doc, and
// `trialUsed` stays true (the stored meta is untouched). `'pro'` is never
// set by a Phase 5 endpoint (only billing, Phase 7, may set it), but when
// present it is honoured. Anything unrecognised reads as `'free'`.
export function resolvePlan(meta, now = new Date()) {
  const m = meta && typeof meta === 'object' ? meta : {};
  if (m.plan === 'pro') return 'pro';
  if (m.plan === 'trial') {
    const ends = m.trialEndsAt ? Date.parse(m.trialEndsAt) : NaN;
    if (Number.isFinite(ends) && new Date(now).getTime() < ends) return 'trial';
    return 'free';
  }
  return 'free';
}

// Owner unlimited override (2026-12-12, at the owner's request): the
// founder's own account is not a free account and has no usage caps.
// Keyed ONLY to the verified email on the Firebase ID token (checked
// server-side in api/_app.mjs) — never to a stored plan value, so no
// admin/billing write can grant or revoke it, and a billing webhook
// downgrading the stored plan cannot take it away. Everyone else
// resolves exactly as before.
export const UNLIMITED_OWNER_EMAILS = Object.freeze(['ahmdmshazly@gmail.com']);
export function isUnlimitedAccount(account) {
  if (!account || account.emailVerified !== true || typeof account.email !== 'string') return false;
  return UNLIMITED_OWNER_EMAILS.includes(account.email.trim().toLowerCase());
}
// Effective plan including the owner override. `account` is the
// verified identity ({email, emailVerified}) or null.
export function effectivePlan(meta, account = null, now = new Date()) {
  if (isUnlimitedAccount(account)) return 'unlimited';
  return resolvePlan(meta, now);
}

// Server enforcement predicate (D-84/D-85), pure so the unit tests and
// the API share it exactly. Compares the MERGED workspace against the
// STORED doc, never the request alone. A new id that would push the
// workspace over its plan cap is refused (returns a plain-language
// message); edits to existing entities, completes, archives and deletes
// are always allowed — including on a workspace already over its cap
// after a trial expired or a downgrade. Settings: changing `doneAgeDays`
// away from the stored value on the free plan is refused unless the new
// value is the default (30); a stored non-default value is
// grandfathered — keeping it is not a change. Returns the error message,
// or null when the write is allowed.
export function planCapViolation(stored, merged, plan) {
  if (plan === 'unlimited') return null;
  const caps = PLAN_CAPS[plan] || PLAN_CAPS.free;
  const label = plan === 'pro' ? 'Pro' : plan === 'trial' ? 'Trial' : 'Free';
  const storedTaskIds = new Set((stored?.tasks || []).map((t) => t.id));
  const newActiveTasks = (merged?.tasks || []).filter((t) => !t.archivedAt && !storedTaskIds.has(t.id)).length;
  const mergedActiveTasks = (merged?.tasks || []).filter((t) => !t.archivedAt).length;
  if (newActiveTasks > 0 && mergedActiveTasks > caps.activeTasks) {
    return `Your ${label} plan allows up to ${caps.activeTasks} active tasks. Archive or delete some tasks${plan === 'free' ? ', or start a free trial to add more' : ''}.`;
  }
  // D-100: archived projects do not occupy a slot — the over-cap message
  // promises archiving frees one, so enforcement must agree with it.
  const storedProjectIds = new Set((stored?.projects || []).map((p) => p.id));
  const mergedActiveProjects = (merged?.projects || []).filter((p) => p.status !== 'archived');
  const newActiveProjects = mergedActiveProjects.filter((p) => !storedProjectIds.has(p.id)).length;
  if (newActiveProjects > 0 && mergedActiveProjects.length > caps.projects) {
    return `Your ${label} plan allows up to ${caps.projects} projects. Archive or delete a project${plan === 'free' ? ', or start a free trial to add more' : ''}.`;
  }
  // `doneAgeDays` is an integer or null (never auto-archive) when
  // present; a missing value reads as the default 30. Null is a real
  // choice, not a missing value — it must not collapse to 30 here.
  const doneAgeValue = (settings) => {
    const v = settings?.doneAgeDays;
    return v === null || Number.isInteger(v) ? v : DEFAULT_DONE_AGE_DAYS;
  };
  const storedDoneAge = doneAgeValue(stored?.settings);
  const mergedDoneAge = doneAgeValue(merged?.settings);
  if (plan === 'free' && mergedDoneAge !== storedDoneAge && mergedDoneAge !== DEFAULT_DONE_AGE_DAYS) {
    return 'Changing how long completed tasks are kept needs a Pro plan. Your Free plan keeps completed tasks for 30 days.';
  }
  return null;
}

// Usage summary for a workspace + meta (+ the doc's write counter when
// known). `activeTasks` counts non-archived tasks only — archived tasks
// do not consume the active-task cap (D-84). `projects` counts
// non-archived projects only (D-100): an archived project is not a slot,
// so the displayed usage always matches the create gate. `writesToday`
// is 0 when no counter is supplied or the stored day is not today.
export function usageSummary(workspace, meta, usage = null, now = new Date(), account = null) {
  const plan = effectivePlan(meta, account, now);
  const caps = PLAN_CAPS[plan] || PLAN_CAPS.free;
  const tasks = Array.isArray(workspace?.tasks) ? workspace.tasks : [];
  const projects = Array.isArray(workspace?.projects) ? workspace.projects : [];
  const today = (now instanceof Date ? now : new Date(now)).toISOString().slice(0, 10);
  const writesToday =
    usage && typeof usage === 'object' && usage.day === today && Number.isInteger(usage.writes) && usage.writes >= 0
      ? usage.writes
      : 0;
  return {
    activeTasks: tasks.filter((t) => !t.archivedAt).length,
    projects: projects.filter((p) => p.status !== 'archived').length,
    // Unlimited caps serialise as null (Infinity is not JSON); the
    // client renders null as "Unlimited".
    taskCap: plan === 'unlimited' ? null : caps.activeTasks,
    projectCap: plan === 'unlimited' ? null : caps.projects,
    writesToday,
    writesLimit: plan === 'unlimited' ? null : DAILY_WRITE_LIMIT,
  };
}
