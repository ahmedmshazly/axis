# Dates, and the hierarchy that carries them

Status: **model agreed, fields and rollup built with the task page; subtask
creation follows.** This is the design for what he asked at 19:08 on 12 Dec: not
every task has a hard deadline, but every task has an expected date that comes
from the plan, the same for projects and goals, and a task can hold subtasks with
their own detail.

The rule underneath all of it: **a date he typed and a date the plan computed are
different things, and the interface must never let him confuse them.**

## Two dates, never one

`due` today means whichever of the two the writer had in mind. That is the same
defect as the Waiting status acting as a second owner: one field, two meanings,
and the loser is whichever meaning is not being read. So there are two.

| Field | Required | Means | Moves? | On the page |
| --- | --- | --- | --- | --- |
| `expectedDate` | yes, on every entity | the plan date: when this is expected to happen | yes, freely | neutral ink, the word "Expected" |
| `deadline` | no | a fixed commitment: missing it is a failure, not a slip | only deliberately, and the change is worth a sentence | the word "Deadline", the overdue colour |
| `startDate` | no | when work may begin; only meaningful against the other two | yes | quiet, before the other two |

Three consequences, stated so nobody has to infer them:

- An entity with an `expectedDate` and no `deadline` is **not** overdue when the
  expected date passes. It is late against the plan, which is a different word
  and a different colour.
- Nothing in the interface ever falls back from one to the other. A task with no
  deadline has no deadline; it does not quietly borrow the expected date, which
  is exactly how a plan date turns into a promise nobody made.
- `startDate` after `expectedDate`, or `deadline` before `expectedDate`, is a
  validation error on the field, not a silent swap.

## Rollup, and typed beats computed

An entity with no date of its own is not undated: it takes one from the work
under it.

- A **project** with no `expectedDate` takes the latest `expectedDate` among its
  tasks that are not done.
- A **goal** with no `expectedDate` takes the latest among its projects.
- A date set by hand always wins over the rollup. That is the "typed beats
  computed" rule, and it is one rule, not three.
- `deadline` never rolls up. A commitment belongs to the thing that made it; a
  goal is not late because one task under it had a bad week.
- A rolled-up date renders **as computed**: same value, quieter, with the words
  "from its tasks" (or "from its projects") and the count that decided it. He
  must be able to tell at a glance whether he typed it.
- A rollup that changes because a child moved is the one date change worth
  showing him, because it changes a promise he may not have been looking at.

## The hierarchy is the product

- **A subtask is a task with a parent.** Not a second type, not a checklist item.
  It gets dates, owners, status, description, links and its own detail for free,
  because it is the same object one level down.
- `parentId` on a task (null at top level) and a `type` field on every entity so a
  fourth kind can exist later without a migration. **Only the four we have ship
  tonight:** goal, project, task, subtask. No types he has not asked for.
- **Depth is four: goal → project → task → subtask.** A subtask of a subtask is
  refused by the schema with a plain sentence, not by an empty picker. If he ever
  wants more, that is a decision with a reason, not a default that creeps.
- Deleting a parent does not orphan children silently: the delete confirmation
  names how many subtasks go with it, the same way the owner editor names the
  cascade.
- Progress on a parent is derived from its subtasks, never stored: "3 of 7". A
  parent with subtasks does not also carry a hand-set percentage, because two
  numbers that can disagree is the pattern this codebase keeps paying for.

## What ships with the page, and what does not

Ships now, because the page would otherwise be rebuilt:

- The three fields on task, project and goal, with the validation above.
- Rollup for display, computed in one function, used by the page, the card and
  the export so they cannot disagree.
- The page shape that holds subtasks: a block on the task page, parent progress
  in the fact strip, and room for a subtask to open the same page one level down.

Follows tomorrow: creating and reordering subtasks, the subtask page rendering,
and the board's treatment of a parent with open children.

## Migration, in order

1. Deploy the schema carrying the new fields (the API validates against the
   deployed schema, so a field cannot be written before its code is live).
2. Backfill in one PATCH from a fresh snapshot: `due` → `expectedDate`,
   `scheduled` → `startDate`, a project's `target` → `expectedDate`, a goal's
   `targetDate` → `expectedDate`. **`deadline` is left empty.**

   The first draft of this doc mapped `due` to `deadline`, on the grounds that
   `due` had been read as a deadline everywhere. That is wrong, and it is wrong
   in the one field where being wrong is expensive: nothing on this board was
   ever declared a commitment by him. A date he typed into `due` was a plan date,
   and mapping it to `deadline` would invent a promise he never made, in the
   field whose whole meaning is "missing this is a failure". A plan date that
   quietly becomes a commitment is the same defect as a plan date that quietly
   becomes a promise to somebody else. He promotes any of them to a deadline
   himself, in one click, on the page.
3. Read back and count before and after, as with the owners write. No deletes,
   no import, no whole-document replace, baseline stashed in the browser first.
