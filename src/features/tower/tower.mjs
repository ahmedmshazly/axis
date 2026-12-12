// The Control Tower, as a pure function: the aggregate view of agent work,
// answering one question the board cannot — what have agents claimed that I
// have never checked?
//
// Four sections, no new data: running, waiting on you, claimed-but-unverified
// (the debt ledger, oldest first), and stale. Everything is derived, so the
// page never writes.
import { effectiveActor, isAgentOwnedActor, isStale, lastActivity, needsMe, toCheck, turnOf } from '../../domain.mjs';

/**
 * @typedef {{running: import('../../schema.js').Task[], waiting: import('../../schema.js').Task[], unverified: import('../../schema.js').Task[], stale: import('../../schema.js').Task[]}} Tower
 */

/**
 * @param {import('../../schema.js').Task[]} tasks
 * @param {Map<string, import('../../schema.js').Project>} projects
 * @param {{staleAfterHours?: number}} settings
 * @param {Date} now
 * @returns {Tower}
 */
export function towerOf(tasks, projects, settings, now = new Date()) {
  const live = tasks.filter((t) => !t.archivedAt && !t.inbox);
  const projectOf = (t) => (t.projectId ? projects.get(t.projectId) : undefined);
  const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
  // A `waiting` task is parked, not running: the agent has stopped and the
  // card says why. That used to fall out of `turnOf` for free; now that the
  // lane follows the owner it has to be said here.
  const running = live
    .filter((t) => isAgentOwnedActor(effectiveActor(t, projectOf(t))) && t.status !== 'done' && t.status !== 'waiting' && turnOf(t, projectOf(t)) === 'agent')
    .sort(byOrder);
  const waiting = live.filter((t) => needsMe(t, projectOf(t))).sort(byOrder);
  const unverified = live
    .filter((t) => toCheck(t))
    // Oldest claim first: the one you have been avoiding is the one that has
    // been sitting longest.
    .sort((a, b) => ((a.completedAt ?? a.updatedAt) < (b.completedAt ?? b.updatedAt) ? -1 : 1));
  const stale = live
    .filter((t) => isStale(t, projectOf(t), settings, now))
    .sort((a, b) => (lastActivity(a).at < lastActivity(b).at ? -1 : 1));
  return { running, waiting, unverified, stale };
}

/**
 * Work that finished (claimed or verified) since the last visit. Device-local
 * "last looked" timestamp: no document write, so opening the page cannot
 * spend the daily save budget or dirty the workspace.
 * @param {import('../../schema.js').Task[]} tasks
 * @param {string|null} since ISO instant
 */
export function finishedSince(tasks, since) {
  if (!since) return [];
  return tasks
    .filter((t) => t.status === 'done' && !t.archivedAt && t.completedAt && t.completedAt > since)
    .sort((a, b) => ((a.completedAt ?? '') < (b.completedAt ?? '') ? 1 : -1));
}
