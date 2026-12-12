# The queue, in order

What is being built next and why, so nothing lives only in a chat. Each item
names the defect or request behind it and the rule that decides it.

## 1. Task, project and goal pages (in progress)

A page per entity, full width, its own address, next and previous through the
list he came from, arrow keys. The drawer and the modal go. A page reads in this
order and no other: the title in his words, one plain sentence saying what it is
and why it matters, a strip of facts written as sentences, then the work, then
what happened most recent first. **No select box is visible until he clicks a
fact**, and no empty labelled control is rendered for a value that is not set.

Carries, in the same commit: owners (already built), oversight and gate as
native roles in the same block, and the date fields and rollup from
`docs/DATES.md`. Subtask creation and the subtask page follow the day after.

## 2. The writer map

`stampFieldWriters` exists in `src/domain.mjs` and nothing calls it. Wire it into
`commit` in `src/state/axis.tsx` with his name, and show "last written by" on
each field on the page, saying "unknown" when it was never recorded. This is the
last piece of what he asked for on 12 Dec: a stale overwrite has to be visible
instead of silent.

## 3. The banner must compare, not overwrite

**Defect, 12 Dec 19:14, found by the board agent.** After a patch landed, the open
tab showed the save-failed banner: a change did not reach the server, put it back
to keep it or dismiss to throw it away. The tab held revision 721, the server was
at 722 with four cards newly completed. **Put it back would have restored the 721
snapshot over the newer server and undone those four cards**, and it was
presented as the safe choice. It was dismissed instead, so nothing was lost.

The rule is the same one the 409 retry already follows: compare, do not overwrite.

- When the banner appears, read the server's revision.
- If the server has moved past the local snapshot, "Put it back" is no longer the
  primary action. Say what actually differs, and offer to keep his changes on top
  of the current board, which is the field-level merge from the 409 path applied
  to this second door into the same room.
- If the server has not moved, the banner behaves as it does today, because then
  restoring really is safe.

## 3b. Copy defects seen on the live task page (fold into the copy pass)

Found on the first page he opens, 12 Dec, so they are written down rather than
remembered:

- **An empty fact renders as a label and a blank.** STARTS showed the word with
  nothing beside it, which reads as a bug rather than as "not set". Rule: a fact
  with no value is omitted, or says in words why it is empty.
- **The deadline sentence explains itself on a task with no dates at all.** "No
  deadline. This is a plan date, not a promise" appeared under "No date in the
  plan yet". The explanation belongs where a date exists to explain, or in a
  tooltip, never on every empty task.
- **Capitalisation is inconsistent down the strip**: "Settled" and "Plan" beside
  "done". One rule, applied everywhere.
- **The add-owner row is always visible**, so a block that is otherwise sentences
  carries a name field, a kind select and a button. It should be one "Add an
  owner" that opens the row.

## 3c. A new route needs a vercel.json rewrite

`/task/:id` worked in the dev server all evening and returned Vercel's 404 on
the deployed origin, because the rewrites are an explicit list, not a catch-all.
Caught only by opening the live URL. Any new route ships with its rewrite, and
the check is a `curl -o /dev/null -w '%{http_code}'` against the deployed origin
before the screenshot, not the dev server.

## 4. Filters, plain text, visuals (next day, with a design pass)

His brief of 12 Dec 18:57, in his order: one filter system shared by the board,
the matrix and the home pages, simple at rest and detailed on demand, sticky
across lenses and reloads, and always saying when a filter is on so a forgotten
filter can never look like missing work. Then a plain-English box that resolves
into the same filter state and shows what it understood as chips, and a slice the
board proposes rather than waits to be asked for. Then the copy rules in
`docs/COPY.md` applied everywhere. Then a glyph, a colour and a short name for
every project and goal, illustration in the same language, and motion with a
written budget: only where it explains a change, never looping, reduced-motion
respected. Each stage gets a live screenshot on his real board before the next
one starts.
