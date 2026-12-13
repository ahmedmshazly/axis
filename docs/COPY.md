# The words

Status: **design, ready to build.** The rules, then every control in the app
with its replacement text.

Written 12 Dec 2026 from the code on `main` (`09c0e57`): the strings below are
quoted from the files that render them, so each "before" can be found with a
grep. Nothing here is implemented yet.

---

## 0. What he asked for, in his words

"he wants to understand everything, every action, every list, every button,
easily and intuitively from its text."

That is one requirement with one test: **a control's own words tell him what
happens when he uses it, without a tooltip, without a guess, without opening
it.** Everything below is that test applied.

---

## 1. The rules

Five. They are short on purpose: a rule nobody can remember is a rule nobody
applies. Each one has a mechanical check at the end of this file.

### R1. A button starts with a verb, and names what it does to what.

`New task` → `Add task`. `Open` → `Open task`. `Focus` → `Open Focus`.
`Delete` → `Delete task`.

The verb is the action; the noun is the thing. A button that is only a noun
(`Focus`, `Matrix`) makes him guess whether it navigates, filters or saves.

**Scope:** inside a menu whose trigger already names the thing (`Goal menu for
Axis Goals shipped and adopted`), the bare verb is correct — `Pause`,
`Archive`, `Delete` — because the trigger supplied the object. Everywhere else,
name both.

### R2. An empty state names the next action, not the absence.

`Nothing archived yet.` → says what to do about it. An empty state that only
describes the void leaves him to work out what fills it, which is the moment he
stops trusting the screen.

The shape is fixed: **one line of what is missing and why, one line of what to
do, one button that does it.**

### R3. No acronym or code without the words beside it.

`Q1` alone is a code. `Q1 · Do now` is fine, in that order, everywhere. The
same rule covers `WIP`, `SLA`, `EOD`, `N/A` and `n/a`: write the words.

The exception that proves it: `188 tasks` needs no code, `Ctrl K` is a
keyboard shortcut and names its key.

### R4. One word per thing, everywhere.

Two words for one thing is how a person concludes the two things are different.
The glossary in §2 is the list, and it is closed: a new word for an existing
thing is a bug, not a style choice.

### R5. Every sentence says what happened, what it means, and what to do next.

This is the rule for toasts, errors and inline notices. `Saved` fails it
(nothing about what, nothing about what next). `Saved. 12 tasks exported to
axis-2026-12-12.json.` passes.

Corollary, from `src/auth-messages.mjs` — the code already does this and it is
the model for the rest: **never show a raw code, always show the sentence, and
when there is no sentence, name the flow that failed.**

---

## 2. The glossary — one word per thing

| the thing | the word | never call it |
|---|---|---|
| a unit of work | **task** | card, item, row, ticket, to-do |
| a group of work with one outcome | **project** | board, list, folder |
| the outcome a project serves | **goal** | objective, OKR, target |
| a step inside a goal | **milestone** | checkpoint, subgoal (a subgoal is a goal with a parent) |
| a board column | **lane** | column, stage, bucket |
| the board / the matrix | **Board**, **Matrix** | kanban, grid, quadrant view |
| the axis the board is read on | **lens** (`Workflow`, `Next move`) | view, mode, grouping |
| the person or agent who does a task | **Who does this** | assignee, owner |
| whose turn it is | **Next move** | turn, actor, status, "whose move" |
| the people who answer for work existing | **Owned by** | assignee, responsible, accountable |
| parked on someone else | **Waiting** | blocked, paused, on hold, pending |
| finished by an agent, not yet looked at | **To check** | review, verify, pending |
| no owner anywhere up the chain | **Unassigned** | nobody, empty, unowned |
| importance + urgency | **Priority** (`Do now`, `Plan`, `Simplify`, `Reconsider`) | quadrant, Q1–Q4 alone, Eisenhower |
| the four priority words in order | **Do now · Plan · Simplify · Reconsider** | urgent/important as a pair, "urgent quadrant" |
| removing work from view without deleting it | **Archive** | hide, stash, park |
| putting it back | **Restore** | unarchive, recover |
| permanent removal | **Delete** | remove, trash (Delete is undoable; say so) |

Two words in the current app break R4 outright and are the first fixes:

- **"Whose move" vs "Next move"** — the lens says *Whose move*, the drawer says
  *Next move*, for the same derived value. Pick **Next move** for both: it
  describes the task, and it survives being printed on a card.
- **"Owner" vs "Who does this"** — `docs/OWNERSHIP.md` already separates them
  and the interface must not blur them: *Who does this* is one value (the
  actor), *Owned by* is a list. Neither ever appears as the other.

---

## 3. The worst offenders, ranked

Ten, worst first, each with the replacement. These are the ones that make him
stop and work something out.

| # | where | before | after | why it fails |
|---|---|---|---|---|
| 1 | every lane, every count | `188 tasks` (with filters on) | `12 of 188 tasks` | On 12 Dec the counter and the lanes disagreed because the counter counted rows the lanes hid. The number never says what it is counting. The "of" form makes both true at once. |
| 2 | board toolbar | `Hide backlog` / `Hide done` | `Backlog: shown` / `Done: shown` (click to hide) | The label describes an action that has already happened. While backlog is hidden the control still says "Hide backlog", so it is wrong in the state it created. |
| 3 | board toolbar | `All priorities` | `Any priority` | "All" implies the list is exhaustive of priorities that exist; it means "no priority filter". Same for `All projects` → `Any project`, `All goals` → `Any goal`. |
| 4 | sidebar | `Control Tower` | `Agent activity` (page keeps one line: "What agents are doing, what they claim, and what has gone quiet.") | A metaphor he has to learn. The page answers one question and its name should be that question. **Reversible: if he prefers the name, keep it and put the sentence under the heading.** |
| 5 | empty states, 6 of 8 | `Nothing here yet` / `Nothing archived yet.` / `Your inbox is empty` | see §5 | Describes the absence, not the next action (R2). |
| 6 | card menu, task page | `Open` | `Open task` | Names nothing it acts on; in a list of five cards, five identical "Open"s. |
| 7 | toasts | `Saved` | `Saved. Your board is up to date.` (and on failure, §6) | Says nothing about what was saved or whether it reached the server, which is the one thing he wants to know. |
| 8 | toast | `Undo expired after another edit` | `Too late to undo: another change replaced it.` | "Expired" is about a timer; he needs to know why his undo is gone. |
| 9 | priority tiles | `Q1 16 Do now` (code first) | `Do now 16 · Q1` (words first, code as the aside) | R3 read strictly: the code leads, so the eye lands on the code. |
| 10 | app error | `Something went wrong on this screen` | `This screen could not be drawn.` + what is safe + `Try again` | "Something went wrong" is the sentence people write when they do not know. The screen already knows more than that (it says the work is safe) and should lead with it. |

---

## 4. Every control, before and after

Grouped by surface, in the order he meets them. `—` means the text is already
right and stays.

### 4.1 The shell

| element | before | after |
|---|---|---|
| primary CTA | `New task` | `Add task` |
| topbar search | `Search` + `Ctrl K` | `Search` + `Ctrl K` (—) |
| sidebar, Board | `Board` + count | `Board` + count (—) |
| sidebar, Inbox | `Inbox` + count | `Inbox` + count (—) |
| sidebar, Projects | `Projects` | `Projects` (—) |
| sidebar, Decisions | `Decisions` + count | `Decisions` + count (—) |
| sidebar, Control Tower | `Control Tower` | `Agent activity` |
| sidebar, Focus | `Focus` | `Focus` (—) |
| sidebar, Goals | `Goals` | `Goals` (—) |
| sidebar, Archive | `Archive` | `Archive` (—) |
| sidebar footer | `Stored on this device` / `Cloud workspace` | `Saved on this device` / `Saved to your cloud` |
| theme toggle (aria) | `Toggle theme` | `Switch to dark theme` / `Switch to light theme` |
| project create | aria `Create project` | `Add project` |
| workspace tag | `Personal workspace` | — |

### 4.2 The board

| element | before | after |
|---|---|---|
| page title | `Your board` / `A little clarity goes a long way.` | — |
| focus strip heading | `Start here` / `Your next best moves` | — |
| focus strip button | `Focus` | `Open Focus` |
| focus strip empty | `No actionable tasks yet.` | `Nothing to start with yet. Add a task and it lands here first.` |
| lens heading | `PRIORITY LENS · Filter your work, not your workflow` | `PRIORITY` · `Filter the work, not the workflow` |
| priority tile | `Q1 16 Do now Important + urgent` | `Do now 16 · Q1` / `Important and urgent` |
| unclassified note | `15 tasks have no importance or urgency set, so no tile counts them. They are on the board.` | — (this one is the model: it explains the gap and reassures) |
| clear priority | `Clear filter` | `Clear priority filter` |
| project select | `All projects` | `Any project` |
| goal select | `All goals` | `Any goal` |
| priority select | `All priorities` | `Any priority` |
| search placeholder | `Search tasks` | `Search or describe what you want` |
| count | `188 tasks` | `188 tasks` / `12 of 188 tasks` (filtered) |
| count, searching | `3 results for 'deploy'` | `3 tasks matching "deploy"` |
| view switch | `Board` / `Matrix` (aria `Board view`) | `Board` / `Matrix` (—, aria stays) |
| lens switch | `Workflow` / `Whose move` | `Workflow` / `Next move` |
| hide toggles | `Hide backlog` / `Hide done` | `Backlog: shown` / `Done: shown` |
| mobile lane picker | `Lane` | `Lane` (—) |
| lane headers | `Backlog 15`, `To do 48`, … | — |
| lane add | `+` (aria `Add task to Backlog`) | — (aria already names it) |
| lane, To check drop refusal | `To check is what an agent leaves behind. Verify the task in its drawer instead.` | `"To check" is not a lane you can drop into. Open the task and mark it checked.` |

### 4.3 The card

| element | before | after |
|---|---|---|
| project label | truncated `Axis Goals shipped…` | the short name from the visual system (`Axis`, `Lenu customers`, …) — see `docs/VISUALS.md` §2 |
| complete button (aria) | `Complete {title}` / `Reopen {title}` | — |
| drag handle (aria) | `Reorder {title}` | — |
| menu trigger (aria) | `More actions for {title}` | `Task actions for {title}` |
| menu items | `Open`, `Move to To do`, `Move to Do now`, `Delete` | `Open task`, `Move to To do`, `Move to Do now`, `Delete task` |
| waiting chip | `Waiting` (title = reason) | `Waiting: {reason}` truncated to 40 chars, full text in the title |
| actor mark | `Me` / `Agent` / `Unassigned` | — |
| owners line | `Owned by Muse + Ahmed` | — |
| goal chip | `{goal}` (aria `Show only tasks for {goal}`) | `{goal}` (—) |

### 4.4 The task page / drawer

| element | before | after |
|---|---|---|
| title field | `Title` | — |
| status | `Status` | — |
| section | `Add a section to this project first` | — |
| priority | `Importance` / `Urgency` with `Unclassified` | `Important` / `Urgent`, `Not set` |
| dates | `Due`, `Scheduled` | `Due`, `Planned` (a plan date is not a promise; the dates work names it `expectedDate`) |
| waiting | `Wait reason` | `Waiting on` |
| ownership block | `WHO DOES THIS` / `Next move: Agent` / `What may not pass without you` | — (this block is the model for the whole app) |
| owners editor | `Add an owner` | `Add who answers for this` |
| links | `Resources` | `Links` |
| delete | `Delete` | `Delete task` |
| close (aria) | `Close dialog` | `Close task` |

### 4.5 Projects, goals, inbox, focus, decisions, agent activity, archive

| element | before | after |
|---|---|---|
| Projects empty | `No projects yet` / `Give the work that needs more than a task a place of its own. Start one above, or pick a template.` | keep the second line; title → `No projects yet` stays, and the action button says `Add project` (present in the header, so the empty state points at it: `Add project above`) |
| Projects meta | `17 projects · 197 tasks` | `17 projects · 197 tasks` (—) |
| Goals empty | `No goals yet` / long sentence | `No goals yet` + `Add goal` button in the empty state (not only in the header) |
| Goals card | `No milestones set` / `Add a milestone` | `No milestones yet` / `Add milestone` |
| Goals card | `2 of 10 tasks done` | `2 of 10 tasks done` (—) |
| Inbox empty | `Your inbox is empty` / `Nothing waiting for you. Anything you capture lands here first, before it has a place.` | `Inbox is empty` / `Capture a task and it lands here first, before it has a place.` + `Add task` |
| Focus empty | `Nothing pressing` / `Nothing is due or urgent right now. When something is, it appears here first.` | `Nothing pressing` / `When something is due or urgent, it appears here first.` + `Open board` |
| Decisions empty | `Nothing is waiting on you.` | `No decisions waiting on you.` + `Open board` |
| Decisions heading | `Waiting on you` | `Waiting on you` (—) |
| Agent activity | `Control Tower` / `What agents are doing, what they claim, and what has gone quiet.` | `Agent activity` / same sentence (—) |
| Archive empty | `Nothing archived yet.` / `Archived work will appear here, with a date and a way to put it back.` | `Nothing archived yet.` / `Archiving a task moves it here. It keeps its date and can be restored.` |
| Archive restore | `Restore` | `Restore task` |

### 4.6 Settings and account

| element | before | after |
|---|---|---|
| appearance | `Light` / `Dark` / `System` | — |
| density | `Compact` / `Comfortable` | — |
| done hygiene | `Done hygiene` | `How long finished tasks stay visible` |
| actor switch | `Who does the work` | — |
| export | `Export` | `Export workspace as JSON` |
| import | `Import` | `Restore from a JSON file` |
| clear data | `Clear sample data` | `Delete the sample tasks` |

### 4.7 Toasts

| before | after |
|---|---|
| `Saved` | `Saved. Your board is up to date.` |
| `Workspace exported: 210 tasks (181 active, 29 archived), 17 projects` | — (this is the model) |
| `Workspace exported as Markdown` | `Exported as Markdown.` |
| `Local data deleted` | `Deleted the local workspace. This cannot be undone.` |
| `Undo expired after another edit` | `Too late to undo: another change replaced it.` |
| `This backup was made by a newer version of Axis` | `This backup was made by a newer version of Axis, so it was not imported. Update Axis, then try again.` |
| `This file is incomplete.` | `That file is missing {n} rows it says it has, so nothing was imported.` |

### 4.8 Errors

| before | after |
|---|---|
| `Something went wrong on this screen` | `This screen could not be drawn.` |
| `Your saved data couldn't be read.` | — (says what happened, what was kept, and offers both ways forward) |
| `Network error. Check your connection and try again.` | — |
| `Too many attempts. Try again later.` | `Too many sign-in attempts. Wait a few minutes, then try again.` |
| `This account has been disabled.` | `This account is disabled. Contact the person who set it up.` |

---

## 5. Empty states, in full

The shape (R2): what is missing, why it matters, what to do, one button. Written
out so the build does not have to invent them.

| screen | title | line | button |
|---|---|---|---|
| Board, nothing at all | `No tasks yet` | `Add a task and it appears here. A title is enough.` | `Add task` |
| Board, filtered to nothing | `Nothing matches these filters` | `{narrowest filter} is the narrowest one.` | `Remove it` |
| Inbox | `Inbox is empty` | `Capture a task and it lands here first, before it has a place.` | `Add task` |
| Projects | `No projects yet` | `A project holds work that shares one outcome. Add one above, or start from a template.` | `Add project` |
| Goals | `No goals yet` | `A goal is the outcome your projects serve. Add one, then link a project to it.` | `Add goal` |
| Focus | `Nothing pressing` | `When something is due or urgent, it appears here first.` | `Open board` |
| Decisions | `No decisions waiting on you` | `When an agent needs an approval, or finishes something nobody has checked, it appears here.` | `Open board` |
| Agent activity | `No agents running` | `When an agent is working, waiting on you, or has gone quiet, it shows up here.` | `Open board` |
| Archive | `Nothing archived yet` | `Archiving a task moves it here. It keeps its date and can be restored.` | `Open board` |
| Project links | `No links yet` | `Keep the pages this work needs beside it.` | `Add link` |
| Project notes | `No notes yet` | `Notes stay with the project, not with one task.` | `Add note` |

---

## 6. What makes this stick

Rules that live in a document rot. Two mechanical checks, both cheap:

1. **One dictionary.** Every string above goes in `src/copy.ts` as a keyed
   object (`COPY.empty.board.title`, `COPY.action.addTask`). No feature file
   holds a literal sentence. This is also what makes Arabic possible: whole
   sentences translate, concatenated fragments do not, and the app already
   ships IBM Plex Sans Arabic for exactly that reason.
2. **`scripts/check-copy.mjs`, wired into `npm run check`** (which already runs
   design-system greps). It fails on:
   - a `Q[1-4]` that is not followed by its words within the same string;
   - the strings `Something went wrong`, `Nothing here yet`, `An error occurred`;
   - a `Button` whose text is a single noun from a small list (`Focus`,
     `Matrix`, `Board`) without an `aria-label` that names the action;
   - an `EmptyState` with no `action` prop;
   - a toast under 12 characters (`Saved`, `Done`, `OK`);
   - a count rendered without a noun (`{n}` alone in a count span).

That is the difference between a copy pass and a copy system: the next feature
cannot reintroduce the pattern without failing a check.

---

## 7. What I rejected

**A. Rename nothing, add tooltips.** Tooltips are the confession that the words
failed. They are also unreachable on touch and invisible to a screen reader's
browse mode.

**B. Sentence-case everything, including the uppercase eyebrows**
(`PRIORITY LENS`, `WORKSPACE`, `PROJECTS`). The eyebrows are a typographic
device that separates nav groups and section heads, and changing them is a
visual decision, not a copy one. Kept, and the rule says uppercase lives only
there.

**C. Drop the "Q1" codes entirely.** They are useful shorthand once learned, and
`docs/DESIGN_SYSTEM.md` already requires the words beside them. R3 demotes the
code to the aside rather than deleting it.

**D. Rename "To check".** It is the most precise phrase in the app: an agent
finished and nobody looked. "Review" would import a whole review workflow that
does not exist.

**E. Rewrite the auth messages.** They already obey R5 and are the model quoted
in §1. Left alone except for the two flat sentences in §4.8.

**F. One long voice guide.** The app has `web/src/content/voice-guide.md` for the
marketing site. The product needs rules plus a table, not a tone essay: he reads
the screen, not the manual.

## 5. The task page, as it stands today

Six defects from the first read of the live-shaped page. They are listed here so
the copy pass starts from them. None is fixed yet.

1. **Repeats is said three times.** The fact reads "Every day, until
   2026-12-27", then the editor adds "REPEAT EVERY 1 day" and "REPEAT ENDS
   2026-12-27" underneath. One fact, one place: show the sentence, and show the
   two raw fields only while he is editing them.
2. **"IMPORTANCE No" and "URGENCY No".** A boolean leaking into a sentence. They
   are answers to a question, so render them as the answer ("Important",
   "Not important") or as a control he can see, not as a label beside "No". A
   fact he can click must not look like one he cannot.
3. **"STATUS todo".** The stored word. It reads "To do" everywhere else in the
   app, and the page should not be the one place that shows the database.
4. **"STARTS" is a label with no value.** An empty fact row is worse than no
   row: give it a value ("Not scheduled") or do not draw it.
5. **The description appears twice**, once as the sentence under the title and
   again under "THE WORK". Pick one. The sentence is the promise; the work is
   the detail, so the work section should hold the full text and the sentence
   should be its first line only if the two ever differ.
6. **"EXPECTED 2026-12-20" is a raw ISO date** beside prose everywhere else.
   Dates he reads should read as dates ("20 December", or "in 7 days" when the
   distance is the useful part).
