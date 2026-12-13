// Onboarding (Phase 5, §14): first-run copy + getting-started checklist.
// Pure module — no React, no storage — so the checklist derivation and the
// mode-branched copy are unit-testable without a browser, and the cloud
// branch can be asserted without a live account (the gated cloud e2e is
// parent-owned; the mocked-cloud e2e in tests/e2e/onboarding.spec.js
// exercises the same branch through the real panel).
//
// The checklist is derived from LIVE workspace data only — no new storage,
// no flags — so progress survives reloads by construction: whatever the
// workspace holds, the checklist shows. Steps:
//   (a) capture your first task      — any task exists
//   (b) organise it                  — any task has a project or a planning date or deadline
//   (c) complete a task              — any task is done
// A step is done exactly when its condition holds of the current tasks;
// nothing is ever marked done from a separate record.

import { recordedPlanDate } from './date-model.mjs';
/** @typedef {import('./schema.js').Task} Task */

/**
 * The first-run panel copy branches on MODE, never on a guess (D-47
 * wrinkle, fixed Phase 5): a genuinely new cloud account has an EMPTY
 * workspace, so "sample workspace" copy is false for it; the sample copy
 * is only true for the local fixture.
 * @param {boolean} remote true in cloud mode, false in local mode
 * @returns {{ body: string }}
 */
export function firstRunCopy(remote) {
  return remote
    ? { body: 'Your workspace is empty. Capture your first task.' }
    : { body: 'This is a sample workspace. Explore it freely, then clear the samples in Settings and make it yours.' };
}

/**
 * Derive the three getting-started steps from the live task list.
 * @param {Task[]} tasks
 * @returns {Array<{ id: string, label: string, done: boolean }>}
 */
export function deriveChecklist(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  return [
    { id: 'capture', label: 'Capture your first task', done: list.length > 0 },
    { id: 'organise', label: 'Organise it: give it a project or a planning date or deadline', done: list.some((t) => !!t.projectId || !!recordedPlanDate(t) || !!t.deadline) },
    { id: 'complete', label: 'Complete a task', done: list.some((t) => t.status === 'done') },
  ];
}
