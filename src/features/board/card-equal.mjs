// The TaskCard memo comparator, in a plain module so it can be unit-tested
// without a DOM or a TSX transform. `TaskCard.tsx` imports this and nothing
// else implements the comparison.
//
// Why this file exists (Actor & autonomy, slice 1): the card is `React.memo`
// with a hand-written comparator, so a prop that is not compared is a prop
// that silently stops repainting. `tests/actor-card.test.mjs` enumerates the
// props and fails when one is added without a decision here.
import { actorSignature } from '../../domain.mjs';

export const COMPARED_PROPS = [
  'task',
  'project',
  'view',
  'dragging',
  'dropTarget',
  'highlight',
  'goalId',
  'goalLabel',
  'showActor',
];

/** Props compared through a field of their own rather than by identity. */
export const COMPARED_PARTIAL_PROPS = { drag: ['active', 'dropTarget'] };

/** Props the card receives that the comparator deliberately ignores: its
 * callbacks. The card only calls them from event handlers, so a new identity
 * must not repaint 500 cards; they are listed here so that a prop added to
 * `TaskCardProps` cannot be left out of the comparison by accident. */
export const IGNORED_PROPS = ['move', 'setQuadrant', 'openDetail', 'askDelete', 'onGoalFilter'];

export function taskCardEqual(prev, next) {
  for (const key of COMPARED_PROPS) {
    if (prev[key] !== next[key]) return false;
  }
  for (const [key, fields] of Object.entries(COMPARED_PARTIAL_PROPS)) {
    for (const field of fields) {
      if (prev[key]?.[field] !== next[key]?.[field]) return false;
    }
  }
  // The mark's own inputs, as one signature. Entity identity above already
  // covers them; this is the guard that a field added to the schema is
  // classified in MARK_TASK_FIELDS / MARK_IGNORED_TASK (see the test).
  return actorSignature(prev.task, prev.project) === actorSignature(next.task, next.project);
}
