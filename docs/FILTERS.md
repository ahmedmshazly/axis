# One filter, everywhere

Status: **design, ready to build.** Nothing here is implemented. This is the
document the build reads: the state shape, the module boundary, the four
surfaces (rest, detail, chips, plain English), the opening slice, the states,
and the order to build it in.

Written 12 Dec 2026 against the code on `main` at `09c0e57` and the live board
on `app.axis.lenu.me` (188 tasks in view, 211 active, 29 archived, 17 projects,
21 goals). Every count and every project name quoted here was read off that
board, not remembered.

---

## 0. The failure this is designed against

Three filter bars that look the same and behave differently.

Today there is exactly one filter bar, in `BoardView.tsx`, and its state lives
in the URL search params (`project`, `goal`, `priority`, `view`, `lens`,
`backlog`, `done`, `q`). The board and the matrix already share it because they
are one component. Every other page — Projects, Goals, Inbox, Focus, Decisions,
Agent activity, Archive — has no filters at all, or has a search box that means
something slightly different.

So the risk is not that three bars will be written by three people. It is that
adding filters to Projects and Goals creates three *implementations* of "what
is filtered", and the moment they disagree, a filter he set on the board is
invisible on Goals, the Goals page shows 17 projects while the sidebar says 21,
and he cannot tell whether the difference is a filter or missing work.

The rule that prevents it: **one store, one shape, one serializer, one chip
renderer, one matcher.** A page does not own a filter; it declares which keys
it can honour. A page that cannot honour a set filter says so on screen.

---

## 1. The state

One plain object. No class, no context-per-page, no derived filter state
anywhere else.

```ts
type FilterState = {
  // The three at rest. Same keys the URL already uses.
  project: 'all' | 'personal' | string;      // project id
  goal:    'all' | 'none' | string;          // goal id
  priority:'all' | 'q1' | 'q2' | 'q3' | 'q4' | 'none';
  q:       string;                            // text search, or a resolved slice

  // The detail set. Closed until opened; every one of them is off by default.
  status:      Status[];        // empty = all five
  turn:        Turn[];          // the lane: me | agent | outside | unassigned | blocked | check
  owner:       string[];        // a person or agent name, or 'none'. No panel row: it is
                                // set from the name printed on a card, or from the ask box
                                // (see 3.2.1 for why a name is not a lane)
  oversight:   Oversight[];     // watched | gated | alone
  gate:        Gate[];          // money | people | send | account | safety
  verification:('claimed'|'verified'|'none')[];
  date:        ('overdue'|'today'|'week'|'none'|'any')[];  // see §1.1
  flag:        ('pinned'|'checklist'|'links'|'recurring'|'no-goal'|'inbox')[];

  // Not filters. Carried in the same object because they belong to the same
  // view and are restored with it.
  view: 'board' | 'matrix';
  lens: 'workflow' | 'turn';
  show: { backlog: boolean; done: boolean };
  slice: null | 'today';        // the opening slice, §5
};
```

Defaults: `project/goal/priority = 'all'`, `q = ''`, every array empty,
`view = 'board'`, `lens = 'workflow'`, `show = {backlog: true, done: true}`,
`slice = null`. A field at its default is never written to the URL and never
rendered as a chip.

### 1.1 Why `date` is a list and not one value

He will want "overdue" and "this week" together, and he will want "overdue" to
exclude things with no date at all rather than quietly include them. So:
`date` is a list, values inside one key are OR, keys are AND. `'none'` means
"has no date set" and is only ever added by him, never implied.

**Forward compatibility, stated once.** The dates work landing in parallel adds
`expectedDate` and `deadline` to the task. This filter binds to `deadline` for
`overdue`/`today`/`week` and treats `expectedDate` as a plan date that never
makes anything overdue (a plan date is not a promise). When that work lands,
the only change here is which field `date` reads, in one function,
`dateOf(task)`. Do not add a second date filter.

---

## 2. The module boundary

New file, pure, no React, no imports from `features/`:

```
src/state/filter-state.mjs
```

It exports exactly five things, and nothing else anywhere may decide what a
filter means:

| export | contract |
|---|---|
| `DEFAULT_FILTERS` | the object above, frozen |
| `parseFilters(params: URLSearchParams): FilterState` | URL → state. Unknown or malformed values fall back to the default for that key and are reported in `.ignored` (see §6.4). Never throws. |
| `serializeFilters(s: FilterState): URLSearchParams` | state → URL. Writes only non-default values, in a fixed key order, so a URL is stable and diffable. |
| `matchEntity(entity, s, ctx): boolean` | the single matcher. One function, one branch per key, AND across keys, OR inside a key. `ctx` carries the projects/goals maps needed for inheritance (`effectiveActor`, `effectiveGoalForTask`, `effectiveOwners`). |
| `describeFilters(s, ctx): Chip[]` | state → the chips to render, in a fixed order, each `{key, value, label, verb, remove}`. The chip renderer has no logic of its own. |

`matchEntity` is the only place `status`, `turn`, `owner` etc. are interpreted.
Board, Matrix, Projects, Goals, Inbox, Focus, Decisions, Tower and Archive all
call it. If two pages disagree about what "mine" means, it is one bug in one
function, not a design flaw.

React binding, thin:

```
src/state/use-filters.tsx
```

A context that holds `FilterState` + `set(patch)`, writes the URL with
`setParams(replace: true)` and localStorage on every change, and exposes
`supports: FilterKey[]` set by the page that mounts it. Nothing else.

### 2.1 What replaces today's code

- `BoardView.tsx` keeps its layout and its drag machinery. Its `useSearchParams`
  reads, its `updateParams` and its seven `params.get` calls are deleted and
  replaced by `useFilters()`. Its `all`/`filtered`/`matrixTasks` memos become
  `matchEntity` calls.
- The existing rule that a tile's count is what you get when you click it
  (`lensCounts(all)`) is preserved: counts come from `matchEntity` over the same
  set the lanes render, so a tile can never say 98 while the board says 158.
- `settledQuery` (the 150ms debounce) moves into the store, unchanged, because
  the reason it exists is still true: a controlled input driven straight from
  the URL drops keystrokes.

---

## 3. The four surfaces

### 3.1 At rest: the three controls

Exactly what is there now, in the same order, with the same words:

```
[ All projects ▾ ] [ All goals ▾ ] [ All priorities ▾ ]   [ Search or describe ▾ ]   188 tasks   [ Filters ]
```

The three stay as `Select`s. They are the daily drivers and a select is the
smallest control that does the job. Their option lists do not change: "All
projects / Personal / …", "All goals / No goal / …" with subgoals indented,
"All priorities / Do now / Plan / Simplify / Reconsider".

New beside them: **`Filters`**, one button, which carries a count when the
detail set is in use — `Filters · 3`. The count is the number of active detail
*keys*, not values: `status` + `gate` reads `Filters · 2`. A count he cannot
reconcile is worse than no count.

The board's own `Board | Matrix`, `Workflow | Whose move`, `Hide backlog`,
`Hide done` stay exactly where they are. They are view controls, not filters,
and mixing them into `Filters` would make the panel the place where the
columns disappear.

### 3.2 On demand: the panel

`Filters` opens a popover anchored to the button (the app's existing
`Popover`, not a drawer: it must not cover the board it is filtering).

```
┌ Filters ────────────────────────────────────────────────── Clear all ┐
│                                                                      │
│ Whose move          ( Mine ) ( Agent ) ( Outside )                   │
│                     ( Unassigned ) ( Blocked ) ( To check )          │
│ ─────────────────────────────────────────────────────────────────    │
│ How it is watched   ( Watched ) ( Gated ) ( Alone )                  │
│ What it cannot      ( Money ) ( People ) ( Send ) ( Account )        │
│   pass without you    ( Safety )                                     │
│ ─────────────────────────────────────────────────────────────────    │
│ Status              ( Backlog ) ( To do ) ( In progress )            │
│                     ( Waiting ) ( Done )                             │
│ Priority            ( Do now ) ( Plan ) ( Simplify )                 │
│                     ( Reconsider ) ( Not set )                       │
│ Also has            ( Pinned ) ( A checklist ) ( Links )             │
│                     ( Repeats ) ( No goal ) ( Still in the inbox )   │
│ Dates               ( Overdue ) ( Today ) ( This week ) ( No date )  │
│ Project             [ Any project ▾ ]                                │
│ Goal                [ Any goal ▾ ]                                   │
│                                                                      │
└───────────────────────────────────────── 12 of 188 tasks ───────────┘
```

Rules for the panel:

1. **Every row is a question, written as one.** The label is on the row, not a
   heading above a group of rows: "Whose move", "How it is watched", "What it
   cannot pass without you". If a row's label cannot be written as a question he
   would ask out loud, the row is wrong.
2. **One row per question, and no two rows may share a word.** That is why there
   is no actor row (see §3.2.1): `Me` next to `Mine`, or `Agent` next to
   `Agent`, is twenty chips in a heap and teaches the opposite of what the panel
   is for.
3. **Every control is a multi-select chip, not a dropdown**, except project and
   goal: 17 projects as 17 chips is a scroll, so those two rows hold the same
   `Select` the bar holds, bound to the same state.
4. **The count updates as he clicks**, at the bottom, from the same matcher the
   board uses. This is the panel's whole value: he sees the board narrow while
   the panel is open, behind it.
5. **No Apply button.** The panel filters as it goes. `Done` closes it.
6. **A hairline separates the three bands** (who, what, when) instead of a
   heading over each. The rows already say what they are; a heading above them
   would be the second label for the same thing.
7. **Unsupported on this page**: a row the page cannot honour is shown, greyed,
   with the reason in its title ("Goals are not filtered by what they can pass").
   It is never hidden, because a filter he cannot see is one he cannot remove.

#### 3.2.1 Why there is no "who does this" row

The actor (`me` / `agent` / `paired` / `outside`) and the lane (`Mine` / `Agent`
/ `Outside` / `Unassigned` / `Blocked` / `To check`) are not two questions. The
lane is derived from the owner, and the actor falls back to the owner, so the
pair reads as the same thing spelled two ways. Putting both in the panel is the
confusion this design exists to prevent, in the one place it would have created
it.

So the panel filters the **lane**, because the lane is what the board shows and
what he is looking at when he filters. It does not filter the actor, and that is
a decision with a cost worth stating:

- A task owned by Ahmed with an explicit actor of `outside` sits in Outside, not
  in Mine. Filtering Mine therefore returns the lanes he sees, not the fields.
  That is the honest set for a filter: it matches the screen.
- `paired` is inside the Agent lane. Its "Who does this" is on the card and in
  the drawer, where a field belongs.

**Ownership by name is still filterable, and it is not a panel row.** A name is
a standing fact ("who answers for this"), not a lane, so it is set where the
name is printed: clicking `Owned by Muse` on a card, or typing a name in the ask
box (§4). It becomes a chip like any other, removable like any other. The panel
holds every question the board answers with a row of chips; a name is not one of
those rows, and inventing one would put `Muse` next to `Agent` and start the
confusion again.

### 3.3 Visible: the chip row

One row, under the toolbar, rendered by `describeFilters`. It appears only when
something is set.

```
Project: Lenu site rebuild ×   Goal: Lenu first paying customers in Sohag ×   Next move: Mine ×
Priority: Do now ×   Search: "deploy" ×                             Clear all
```

1. One chip per *value*, so `status: backlog + done` is two chips and each can
   go on its own. The parent's rule: any active filter is visible as something
   he can remove one at a time.
2. Chip anatomy: `Key: value ×`. The key word is the same word the panel uses,
   the value word is the same word the control shows. Never `q=deploy`; never
   `priority=q1`; always `Priority: Do now`.
3. The whole chip is a button (remove), and it is also a link to the control
   that set it — clicking the body of the chip opens the panel at that group
   with the control focused, so a filter he does not recognise leads him to the
   thing that set it. This is the "explain it from its own text" requirement
   applied to filters: the chip is the explanation and the way back.
4. Keyboard: the row is one tab stop group; `Delete` or `Backspace` on a focused
   chip removes it, focus moves to the next chip, and the count is announced.
5. `Clear all` appears only when there are two or more chips.

### 3.4 Plain English: the ask box

The search box becomes **"Search or describe what you want"**. Same input, one
new capability. Placeholder text is the only hint; there is no second box.

```
┌──────────────────────────────────────────────────────────────────┐
│ ⌕ everything Muse has not started                            ⏎  │
└──────────────────────────────────────────────────────────────────┘
  Understood as:  Owned by: Muse ×   Status: Backlog ×        3 tasks
                  [ Not what I meant — open Filters ]
```

Behaviour:

1. **Enter resolves.** Typing does not. A sentence being parsed while he types
   would make the board jump under his hands.
2. **What it understood is shown as chips before it applies.** The chips are
   the same chips as §3.3, built by the same `describeFilters`, and they are
   removable. So the sentence and the controls converge on one state and cannot
   disagree: the sentence *sets* the state, it does not shadow it.
3. **The resolved clauses replace the detail filters, and merge with the three
   selects.** A phrase about projects sets `project`; a phrase that says nothing
   about projects leaves `project` alone. The rule: a phrase sets the keys it
   names, and never resets a key it does not name.
4. **A residual text token becomes the search.** "lenu site this week" resolves
   project + date; "lenu site deploy" leaves `deploy` as `q`. Both are shown.
5. **It never silently returns the whole board.** See §4.3: a sentence that
   resolves to nothing is a refusal with the reason, not a fallback to "no
   filter".
6. **Esc** clears the box and the chips it produced, restoring the state from
   before the phrase. One keypress to undo a sentence.

---

## 4. The grammar

Deterministic, offline, no model. This is not a taste decision: `docs/SRS.md`
§1 says "Intelligence must be explainable and optional, not an LLM dependency",
and a filter that cannot be explained in chips cannot be trusted with the board.

The parser has three parts: a lexicon built from the workspace, a clause
grammar, and a resolver that turns clauses into `FilterState`.

### 4.1 The lexicon is his data, not a word list

Built at call time from the workspace:

| source | gives |
|---|---|
| `projects[].name` | project names and their short forms (§4.4) |
| `goals[].title` | goal names, and subgoal → parent |
| `tasks[].owners[].name`, `agentName` | owner names (Muse, Ahmed, …) |
| `STATUSES`, `QUADRANTS`, `ACTORS`, `OVERSIGHTS`, `GATES` | the vocabulary words the app already renders, lowercased |
| fixed date words | today, tomorrow, this week, next week, overdue, late, no date |

Consequence: a project he creates tomorrow is askable the moment it exists.
Nothing in this file has to be updated.

### 4.2 The clause grammar

A phrase is split on `and` / `,` / `;` into clauses. Each clause is matched
against one of these shapes, first match wins, in this order:

| shape | example | resolves to |
|---|---|---|
| `what is waiting on <owner>` | what is waiting on me | `turn: me` |
| `everything <owner> has not started` | everything Muse has not started | `owner: Muse`, `status: backlog` |
| `everything <owner> <verb>` | everything Muse finished | `owner: Muse`, `status: done` |
| `<owner> work` / `my work` | axis work this week | `project`, `owner` |
| `<project> <date>` | lenu site this week | `project`, `date: week` |
| `blocked` / `waiting` / `unassigned` / `to check` | blocked | `turn` |
| `money` / `people` / `send` / `account` / `safety` | money gates | `gate` |
| `<quadrant words>` | do now, important not urgent | `priority` |
| `<status words>` | not started, in progress, done | `status` |
| `overdue` / `today` / `this week` / `no date` | overdue | `date` |
| `<anything else>` | deploy | `q` (text search) |

Negation is one word: `not` before a value flips it inside its key (`not
started` is a status word, not a negation; `not done` is `status: backlog, todo,
progress, waiting`). Only `not` is supported. No "except", no "without", no
nested conditions. When he needs those, the panel is one click away, and the
panel is the honest place for them.

### 4.3 When it cannot resolve

Three outcomes, all visible, none of them silent:

1. **Resolved, with a text remainder** → chips + search chip + count.
2. **Resolved to nothing, and the phrase looks like a sentence** (contains any
   of: what, is, are, everything, all, this, not, has, have, who, me, my,
   week, today) → refuse:
   ```
   I could not turn "what is waiting on the client" into a filter.
   Nothing changed. Try "what is waiting on me", or open Filters.
   ```
   The board does not change at all. This is the "never silently returns the
   whole board" rule, and it is the important one: a refusal is a sentence he
   can act on, a silent reset is a board he cannot trust.
3. **Resolved to nothing, and the phrase looks like words** → it is a search.
   `q` is set, the chip says `Search: "…"`, and the count line says
   `0 tasks for "…"` with the empty state of §6.3. That is a legitimate
   interpretation of typing three words, and calling it a failed sentence would
   be worse.

### 4.4 Ambiguity asks, it does not guess

"lenu" matches three projects: *Lenu first paying customers in Sohag*, *Lenu site
rebuild (riwa benchmark)*, *LENU brand renaissance and website transformation*.
Guessing one is the wrong answer, and picking the first is a guess.

```
Which Lenu?
[ Lenu first paying customers in Sohag ]  [ Lenu site rebuild (riwa benchmark) ]
[ LENU brand renaissance and website transformation ]
```

The three chips are the answer; one click applies that one. The phrase stays in
the box until he picks or Escapes. Same for a goal name that matches two goals.

Matching order inside the lexicon: exact → whole-word → prefix → contains. A
tier that returns more than one candidate stops and asks; it never falls
through to a looser tier to get a single answer, because that is how a filter
silently means something else.

### 4.5 The worked examples, on his real board

| he types | understood as | why |
|---|---|---|
| `what is waiting on me` | Next move: Mine | the app's own word for it is "Mine"; "waiting on me" is how he says it |
| `axis work this week` | Project: Axis Goals shipped and adopted · Dates: This week | "axis" matches one project exactly; "work" adds nothing, so it is dropped, not searched |
| `everything Muse has not started` | Owned by: Muse · Status: Backlog | "Muse" is an owner name in the workspace |
| `money gates` | Gate: Money | gate vocabulary |
| `unassigned` | Next move: Unassigned | one word, one lane |
| `overdue` | Dates: Overdue | date vocabulary |
| `lenu` | **asks** | three projects match |
| `deploy` | Search: "deploy" | words, not a sentence |

---

## 5. The opening slice

He opens the board on a phone at 09:00. Today it opens on 188 tasks in five
lanes, and the first thing he has to do is filter.

The board opens on a **proposal**, visible, one click from off:

```
┌ Showing your next moves · 9 tasks ──────────────────── Show everything ┐
```

1. **It is a filter, not a mode.** It is `slice: 'today'` in the same state, it
   appears as a chip (`Today's slice ×`), and it is removed like any other
   filter. There is no separate code path for "the default view".
2. **It is deterministic.** In order, first rule that yields at least one task:
   1. `date: overdue` + `turn: me`
   2. `date: today` + `turn: me`
   3. `turn: me` + `status: todo, progress`
   4. `turn: me`
   Nothing else. No scoring, no "smart".
3. **It never hides the total.** The strip carries the slice's count and the
   button says `Show everything`; the count line under the toolbar always reads
   `9 of 188 tasks` while a slice or any filter is on.
4. **Dismissal is remembered for the day.** `axis.filters.slice.dismissed` holds
   a date. Once he clicks `Show everything`, the slice does not return until
   tomorrow. He is never argued with.
5. **It never fires on a filtered URL.** A link with filters is an explicit
   request; the slice does not override it.

Why a proposal and not a default: a hidden default is a board that lies about
how much work exists. A visible one is a board that says "start here, and here
is everything else" in one line.

---

## 6. The states

Every state below is a real screen to design, not an edge case to survive.

### 6.1 Nothing set
The three selects, the ask box, the count (`188 tasks`), no chip row, no slice
strip (if dismissed).

### 6.2 One or more filters set
Chip row present. Count reads `12 of 188 tasks` — the "of" form is mandatory
whenever any filter is on, because `12 tasks` alone is the number that has
already burned him: the counter and the lanes disagreed on 12 Dec because the
counter counted hidden rows. The "of" form makes both numbers true at once.

### 6.3 Empty result
```
        [ figure: the filter, drawn as three chips stacked ]
        Nothing matches these filters.
        Project: Lenu site rebuild × is the narrowest one.
        [ Remove it ]   [ Clear all filters ]
```
The empty state names the filter most likely to be the cause (the one that
removed the most tasks when applied alone, computed by the store, not guessed)
and the action that fixes it. It never says "No tasks found".

### 6.4 Malformed URL
`/board?priority=q9` → the filter is dropped, the board renders, and one quiet
line sits above the columns: `"q9" is not a priority, so that filter was
ignored.` No error screen. A shared link with one bad value still shows the
work.

### 6.5 A page that cannot honour a filter
Chip greyed, with `Not used on this page` in its title, and one line in the
count: `3 filters · 1 not used on Goals`. Navigating back to the board restores
it, because it was never removed.

---

## 7. Persistence

Two stores, one truth.

| where | what | when |
|---|---|---|
| URL search params | every non-default value, fixed order | on every change, `replace: true` |
| `localStorage['axis.filters.v1']` | the same object + `savedAt` | on every change, debounced 300ms |

Precedence on load: **URL wins if it carries any filter key; otherwise
localStorage.** A pasted link is an explicit instruction and must not be
overridden by his last session. An empty `/board` (the sidebar link) restores
his last filters, which is the change from today's behaviour where the sidebar
link resets everything.

What survives what:

| change | filters | why |
|---|---|---|
| Board ↔ Matrix | kept | same work, two projections |
| Workflow ↔ Whose move lens | kept | the lens changes the axis, not the set |
| Page → page | kept, minus keys the page cannot honour (§6.5) | one filter everywhere |
| Reload | kept | the whole point |
| New tab, `/board` typed | kept (localStorage) | "filters stay where he put them" |
| New tab, link with `?project=…` | the link's | explicit beats remembered |
| Workspace switch (local ↔ cloud) | kept, per workspace key | two workspaces, two filter sets |

Storage key includes the workspace: `axis.filters.v1` for the local workspace,
`axis.filters.v1.<uid>` for cloud, so a filter set on the sample board cannot
follow him into his real one.

---

## 8. Accessibility

- The count is the only `aria-live="polite"` region for filter changes (the rule
  `BoardView` already follows), and it announces `12 of 188 tasks`.
- The chip row is a `ul` of buttons with `aria-label="Remove filter: Project
  Lenu site rebuild"`; the visible text is inside the accessible name (WCAG
  2.5.3, the same rule the priority tiles follow).
- The panel is a `Popover` with focus trapped, `Esc` closes, focus returns to
  `Filters`. Each group is a `fieldset` with a `legend` — "Who", "What", "When",
  "Where" — and each chip is `aria-pressed`.
- The ask box is a `combobox` with `aria-expanded` false until a phrase
  resolves; the resolved chips are announced once (`aria-live="polite"`,
  `12 tasks, 2 filters`), and the refusal message is `role="status"`, not
  `role="alert"` (it is not an error; it is an answer).
- Nothing in the panel or the chip row animates under `prefers-reduced-motion`
  (see `docs/VISUALS.md` §5).

---

## 9. What I rejected, and why

**A. Keep filters in the URL only.** Already true today, and it is why the
sidebar link resets them. The URL is the shareable form, not the storage.

**B. Per-page filter state (board has one, projects another).** It is the
smallest change and it produces exactly the failure in §0: the same three words
in the same three places meaning different things, and no way for him to know
which page is currently filtered.

**C. Put everything in the panel, drop the three selects.** Cleaner to build,
one surface. Rejected because project, goal and priority are used every day and
a select is one click where the panel is two. The three stay, and they are
*also* in the panel so there is one vocabulary.

**D. Saved filter presets ("My week", "Blocked").** Tempting, and it is a
second vocabulary he has to maintain, name and remember — the opposite of
"understand it from its text". The ask box covers the same ground without
anything to name, and the opening slice covers the daily case. Presets are a
later feature, and only if he asks.

**E. An LLM for the ask box.** Rejected on SRS §1 and on trust: a filter he
cannot read back in chips is a filter he has to verify. The grammar in §4
covers his seven real phrasings; when it does not, it says so and opens the
panel.

**F. Auto-apply the opening slice as the board's default.** Rejected in §5: a
hidden default is indistinguishable from missing work.

**G. Hide unsupported filters on other pages.** Rejected in §6.5: a filter he
cannot see is one he cannot remove, and its effect on the next page is then a
surprise.

**H. A "who does this" row beside the lane row.** Rejected in §3.2.1: the two
rows share three words (`Me`/`Mine`, `Agent`/`Agent`, `Outside`/`Outside`) and
the lane is derived from the actor, so the pair reads as one question spelled
twice. The lane is what the board shows, so the lane is what the panel filters.
Ownership by name is set where the name is printed, not in a lookalike row.

---

## 10. Build order

Each step is shippable and verifiable on its own. Do not start step 3 before
step 2 is green in the browser.

1. **`filter-state.mjs` + tests.** Parse, serialize, `matchEntity`,
   `describeFilters`, the malformed-URL path, and a table test that every
   current `BoardView` filter (project, goal, priority, q, backlog, done)
   produces the identical set through the new matcher as through the old code
   on a captured workspace. *Proof: unit tests plus a fixture comparison, not a
   screenshot.*
2. **Board + Matrix on the store.** Delete the seven `params.get` calls, keep
   the drag and the windowing, keep the debounce. Nothing visible changes
   except persistence across reload and the `of` count form. *Proof: the
   existing e2e board specs pass unchanged, plus one new test: set a filter,
   reload, the filter is still on.*
3. **Chip row.** `describeFilters` → the row, remove-one, clear-all, keyboard,
   the `of` count. *Proof: a browser test that removes each chip type and sees
   the count rise.*
4. **The panel.** Groups, multi-select chips, live count, the three selects
   mirrored, `Filters · n`. *Proof: click through every control once and read
   the count each time.*
5. **Other pages.** Projects, Goals, Inbox, Focus, Decisions, Tower, Archive
   mount the store with their `supports` list, and render the greyed chip for
   what they cannot honour. *Proof: set a project filter on the board, walk
   every page, the chip is visible everywhere and the work matches.*
6. **The ask box.** Lexicon, grammar, the three outcomes, ambiguity chips, Esc.
   *Proof: the seven worked examples in §4.5 typed into the real box on the
   real board, plus three refusals.*
7. **The opening slice.** Rules, strip, dismissal for the day, the chip.
   *Proof: tomorrow morning's first open.*

Steps 1–2 are the ones that prevent the failure in §0. If only two ship
tonight, ship those two.
