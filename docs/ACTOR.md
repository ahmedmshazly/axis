# Who does the work — the actor model

Status: **built behind a kill switch that is off by default.** Slices 0–4 of the
design are in the tree; the migration of existing tasks is not, and nothing has
been deployed or enabled.

The full design, the six contracts it was tested against, the six directions
that lost, and the open questions live in `ACTOR_AUTONOMY_FEATURE_DESIGN.md`
(kept outside the repo). This file is the operating summary: what the fields
mean, what the switch does, and what is not built.

## The four questions a task answers

| Question | Field | Values |
|---|---|---|
| Who does it | `actor` | `me` · `agent` · `paired` · `outside` · `null` (inherit) |
| How free is it | `oversight` | `watched` · `gated` · `alone` · `null` (inherit) |
| Whose move | `turn` (derived) | `me` · `agent` · `outside` · `blocked` · `none` |
| What proves it | `verification` | `claimed` · `verified` · `null` |

Plus `gate` (`money` · `people` · `send` · `account` · `safety`), `agentActivityAt`,
`agentName`, and — for decisions — `decisionOptions` (max 4) and `decisionAnswer`.

A project carries the same contract for the work inside it: `actor`, `oversight`,
`cadence` (`silent` · `milestone` · `exceptions`). A task with no `actor` of its
own **inherits** the project's, and the UI says so. Nothing is ever written onto
a task by inference: unset is a real state and shows as *Unassigned*.

## The rules the code enforces

Validation (`src/schema.mjs`) rejects, normalisation (`src/domain.mjs`) repairs:

- oversight or a gate on work whose effective actor is `me` or `outside` (V-A1/V-A2)
- `verification` on a task that is not done (V-A3)
- `turnOverride` on a done task (V-A4)
- `cadence`/`oversight` on a project with no agent (V-A5)
- `agentActivityAt` that is not an instant (V-A6)
- `decisionAnswer` that is not one of `decisionOptions` (V-A11)

Two rules that look like errors and are the contracts: `oversight: alone` with a
gate (EGSTATS working quietly until it needs to spend), and a verified completion
that carried a gate (the gate did its job).

## Whose move, derived

`turnOf` (`src/domain.mjs`) is the single source. In order: done → settled;
override wins next; backlog is nobody's move; nothing resolvable → unassigned,
never an invented owner; otherwise the actor's move, and with no explicit actor
the owner is the actor (a person owner means his move, an agent owner the
agent's).

`status: 'waiting'` does **not** move the turn. It used to: waiting on an agent
task read as "the agent stopped, so it is yours" and waiting on your own task as
"you are waiting on the world". On the real board of 12 Dec that inverted the
owner on 54 of 61 waiting tasks, because the agent lane parks work as `waiting`
while writing a reason that names the human ("Ahmed: he must submit it"). A lane
that contradicts the name printed on the same card is worse than no lane, so the
owner decides, and waiting is a status the card and the drawer show. Work a third
party really owes is expressed with an explicit actor (`outside`).

A gate does **not** move the turn by itself: an agent drafts until it stops or
claims done, and that is the moment the gate catches it.

## The kill switch

`settings.actorModel` — `'off'` by default, one switch in Settings.

Off hides every surface (marks, lens, drawer block, project contract, Decisions,
Agent activity, sidebar counts) and renders the board exactly as before. It
deletes nothing: the values stay in the document and in every export, so turning
it back on is instant. Off **hides, it does not forbid** — an agent can still
write the fields while it is off.

## Surfaces

- **Board** — a mark per card; a `Workflow | Whose move` lens that swaps the five
  columns for Mine / Agent / Outside / Blocked / To check.
- **Drawer** — an Ownership block under the status control, with the completion
  line that separates *an agent finished this* from *checked*.
- **Project page** — the operating contract as chips, three selects, and a
  sentence that says what they mean together.
- **Decisions** (`/decisions`) — only work that needs a decision, oldest first,
  answerable in one click.
- **Agent activity** (`/tower`) — claims to check, waiting on you, gone quiet, with agents, and completions since a device-local mark. See `AGENT_ACTIVITY.md` for current semantics.
- **Export** — Who / Gate / Claimed-or-Checked per task, with inherited values
  marked as inherited.

## Not built

- **The migration of existing tasks** (design slice 5). It waits for the board to
  be stable. It writes project contracts and *proposes* actors from the
  `Muse:` / `Ahmed decision:` title prefixes; it never writes a task actor
  without confirmation.
- **Writer attribution** (slice 6). The app cannot tell an agent's click from
  yours, so `verification: verified` is a convention plus a timestamp, not a
  proof. See §8.4 of the design.
- **The daily digest** (slice 7, `cadence` in-app only for now).
- **Agent names as a roster** — `agentName` is free text, trimmed, no settings UI.

## Tests

- `tests/actor-schema.test.mjs` — the fields, defaults, V-A rules, kill switch.
- `tests/actor-turn.test.mjs` — `turnOf` against an independent decision-table
  oracle over the full cross product, plus the lens buckets.
- `tests/actor-card.test.mjs` — every schema field classified for the mark, and
  the card's memo comparator checked prop by prop.
- `tests/actor-decisions.test.mjs` — what belongs in the queue and what does not.
- `tests/actor-tower.test.mjs` — the four sections and their exclusions.
