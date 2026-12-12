// The Decisions queue, as a pure function so it can be tested without a
// DOM. A row qualifies when the next move is yours AND there is something to
// decide: a gate an agent cannot pass, an agent's completion nobody has
// checked, a blocked task, or a question with options. Work that is merely
// yours to do belongs on the board, not in a queue.
import { effectiveActor, gateOutstanding, isAgentOwnedActor, toCheck, turnOf } from '../../domain.mjs';

/**
 * @typedef {'gate'|'check'|'blocked'|'question'} Kind
 * @typedef {{task: import('../../schema.js').Task, project?: import('../../schema.js').Project, kind: Kind, question: string, options: string[], since: string}} Decision
 */

/**
 * @param {import('../../schema.js').Task[]} tasks
 * @param {Map<string, import('../../schema.js').Project>} projects
 * @returns {Decision[]}
 */
export function decisionsFor(tasks, projects) {
  /** @type {Decision[]} */
  const out = [];
  for (const t of tasks) {
    if (t.archivedAt || t.inbox) continue;
    const p = t.projectId ? projects.get(t.projectId) : undefined;
    const agentOwned = isAgentOwnedActor(effectiveActor(t, p));
    if (toCheck(t)) {
      out.push({
        task: t,
        project: p,
        kind: 'check',
        question: `An agent says this is done: ${t.title}`,
        options: ['I checked it', 'Not done — send it back'],
        since: t.completedAt ?? t.updatedAt,
      });
      continue;
    }
    if (gateOutstanding(t, p)) {
      out.push({
        task: t,
        project: p,
        kind: 'gate',
        question: t.title,
        options: t.decisionOptions?.length ? t.decisionOptions : ['Approve', 'Not yet'],
        since: t.updatedAt,
      });
      continue;
    }
    if (turnOf(t, p) === 'blocked') {
      out.push({ task: t, project: p, kind: 'blocked', question: t.title, options: t.decisionOptions ?? [], since: t.updatedAt });
      continue;
    }
    if (agentOwned && t.decisionOptions?.length && t.decisionAnswer == null) {
      out.push({ task: t, project: p, kind: 'question', question: t.title, options: t.decisionOptions, since: t.updatedAt });
      continue;
    }
    // A task parked because HE has to decide is a decision, not a status. Until
    // now only agent work could queue, so 29 tasks waiting on his answer showed
    // as 0 while their titles said "decision". The selector is the turn, the
    // same rule the badge uses, plus the reason the task gives for waiting: the
    // reason IS the question, in the words whoever parked it wrote.
    //
    // No keyword matching on purpose. The live reasons read "he has to name the
    // account" and "it commits him to a price"; a word list would catch some,
    // miss others, and a miss here looks exactly like "you have nothing to
    // decide", which is the silent-loss shape this queue exists to prevent.
    if (turnOf(t, p) === 'me' && t.status === 'waiting' && t.decisionAnswer == null) {
      out.push({
        task: t,
        project: p,
        kind: 'question',
        question: (t.waitingReason || '').trim() || t.title,
        options: t.decisionOptions?.length ? t.decisionOptions : ['Decided', 'Not yet'],
        since: t.updatedAt,
      });
    }
  }
  // Oldest first: the thing that has been waiting longest is the thing most
  // likely to be the one you have been avoiding.
  return out.sort((a, b) => (a.since < b.since ? -1 : a.since > b.since ? 1 : 0));
}
