# The words

Status: **Part 54 source checkpoint delivered; acceptance open.** The original proposal below is retained as historical evidence. The current resolution in section 8 governs where it differs.

Written 12 Dec 2026 from the code on `main` (`09c0e57`): the strings below are
quoted from the files that render them, so each "before" can be found with a
grep. This was the original pre-implementation baseline, not the status of the current application.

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
| owners editor | `Edit owners` / `Owner name` / `Add to draft` / `Save owners` / `Cancel` | `Add who answers for this` |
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


**Part 43 naming resolution (2026-12-13):** Control Tower → Agent activity explicitly approved and implemented in current source. The old route `/tower` and device-local key `axis.towerSeen` stay intact. The final page copy and section semantics are specified in `AGENT_ACTIVITY.md`; earlier rows above are historical proposal context.


## 8. Part 54 — current governing language system

### Source of truth and boundaries

`src/copy.mjs` is the shared English dictionary, with the requested `src/copy.ts` entry point. It is deliberately dependency-free for the filter grammar, title map and isolated tests. `priorityName` renders a complete label; `visibilityLabel` expresses current state. Shared action, filter, empty-state, save and error phrases are reused in feature source. User-written task/project/goal text, schema values, command-parser aliases, URLs, the `/tower` compatibility route and persistence keys are not rewritten. The marketing content guide remains separate and the website layout/design approval gate is intact.

| Issue | Current decision |
|---|---|
| Creation | Add task / Add project / Add goal; capture into Inbox unless context explicitly chooses Board. |
| Responsibility | Who does this = performing actor; Owned by = named accountability; Next move = responsibility reading. Preserve actual distinct blocked, waiting and To check states. |
| Filter scope | Any project / Any goal / Any priority; keep the existing matching/denominator count and Matrix context, update immediately (Part 52 approval). |
| Priority | Words before code in labels, menus and headings. Compact Matrix navigation retains the adjacent small code as a visual index, with both words and code in the accessible name. Unclassified = priority not yet classified; Not set = unset nullable answer. |
| Dates | Start, Expected, Deadline retain Part 37 definitions; expected is not overdue and no date is invented. Do not revive the older Due/Planned proposal. |
| Agent activity | Approved name used in the page, shell, document title and lookup; no implication of live telemetry or execution. |
| Empty states | Board/Inbox offer capture; projects/goals offer creation; filtered collections clear filters; Focus, Decisions and Agent activity offer Board; Archive offers Board or a filter change; archived-only goals reveal their recovery shelf; project links offer Add link or Archive for read-only projects. |
| Recovery | Cloud acknowledgement only reports a cloud save; queued and failed changes retain recovery wording. Invalid or newer backups explicitly report no import; render failures do not guarantee unsaved work is safe. |
| Deletion | Clear local workspace is a replace-with-empty operation with short undo, not sample-only removal; account-local deletion is a different irreversible action. Restore task/project and Delete task/project distinguish their target. |
| Localisation | Shared English dictionary and source inventory support later translation; no claim of completed Arabic localisation. |

### Enforcement and evidence

`npm run check` invokes `scripts/check-copy.mjs` after the existing syntax and token checks. It uses TypeScript syntax trees, checks prohibited literal terms, qualified priority codes, named navigation actions, explicit EmptyState actions, short literal notices and simple bare count spans. The project navigation count is an intentional contextual exception (adjacent PROJECTS label); other compact counts carry visually hidden nouns where needed. Unit fixtures prove acceptance and rejection cases. This is a bounded source gate, not proof of semantic correctness of arbitrary computed prose, all toast call chains, runtime accessibility, or every conditional action. Review the inventory in `evidence/operation-direction/part-054/copy-inventory.json` alongside the surface specs. Screen-specific contextual prose remains colocated where it depends on domain state; completing a full translation extraction and reviewing every dynamic sentence is an open acceptance item, not claimed done. Old evidence and selectors are retained or migrated as appropriate. Actual mounted keyboard, screen reader and mobile validation remain open under the known dependency blockers.
