# Owners, on every task, project and goal

Status: **source implementation refined in Operation Direction Part 36; mounted acceptance open.** The historical operating summary below describes the original decisions for the
feature he asked for at 18:15 on 12 Dec: every task, project and goal shows who
owns it, and a task or project or goal can have more than one owner.

## The question this answers, and the one it must not blur

The actor model already answers *whose move is it*: one `actor`, one
`oversight`, one `gate`, and `turnOf` derives the next move from them. Ownership
answers a different, standing question: *who is accountable for this existing at
all*. A task can be nobody's move and still have two owners. A task can be the
agent's move and be owned by Ahmed alone.

So they are two fields, and the interface has to make the difference obvious or
one of them is noise:

- `actor` — **who does it**. One value. Drives the Turn lens, Decisions, the
  Tower.
- `owners` — **who answers for it**. A list. Standing, not a state.

The rule for the interface: the word "who does this" belongs to the actor, the
word "owned by" belongs to the owners, and no surface uses "owner" to mean the
actor or "assigned" to mean the owners. A card shows both, and they are allowed
to disagree, because they often will.

## Three shapes considered

**A. Owners are the actor, renamed and pluralised.** One field, `owners`, and
`turnOf` derives the move from the first owner. *Rejected:* `turnOf` needs one
answer and ownership needs many; a two-owner task would have to pick one to
decide whose move it is, which is exactly the ambiguity this feature is meant to
remove. It also deletes a distinction the user already benefits from.

**B. `owners` as a list of names on the entity, with inheritance and a per-field
writer map.** `owners: [{kind: 'person'|'agent', name}]` on tasks, projects and
goals. A task with no owners shows its project's, marked as inherited; a project
with none shows its goal's. Each entity also carries `fieldWriters`, a map from
field name to `{who, at}`, written by whoever changed that field. *Chosen.*

**C. Owners as ids into a people/agents roster, with a join table.** Correct at
scale, and the wrong first step: there is no roster today, `agentName` is free
text, and introducing ids means migrating every existing free-text name before
anything can render. It also needs a settings surface he has to visit, which is
the thing he does not do. B can grow into C: names today, ids when a roster
exists, with the render path unchanged.

## Why B, in one line

It is the only one of the three that shows who is accountable on a card without
a new screen, without a roster he has to fill in, and without changing what
`turnOf` means.

## The lane follows the owner

`turnOf` reads the owner when no explicit actor is set, so a card's lane and the
name printed on it agree: a person owner sits in Mine, an agent owner in Agent, a
task with nothing up the chain in Unassigned. `status: 'waiting'` is shown on the
card (and its reason in the title and the drawer) but it no longer moves the turn;
see `docs/ACTOR.md`. An explicit actor still wins, which is how a task owned by
Ahmed but owed by a third party lands in Outside.

## Inheritance, never blank

- Task with no owners → its project's owners, shown quieter, with the source
  named in the title and in the drawer ("from Lenu first paying customers").
- Project with no owners → its goal's owners, same rule.
- Nothing up the chain → the card says **Unassigned** in the same shape the
  actor mark already uses for a null actor. An empty owner field reads as
  "nobody is responsible", which is worse than an honest Unassigned.
- Nothing is ever written onto a child by inference. Inherited is a render-time
  fact, not a stored one, for the same reason `oversight` is not copied onto 144
  tasks by the migration.

## The half that makes a stale overwrite visible

The server stores whole entities and keeps no history, and that is not changing
tonight. But the client already knows which fields it changed: that is the delta
it sends. So each entity carries `fieldWriters: { [field]: { who, at } }`, and
every commit the app makes stamps only the fields that commit actually changed.

What that buys, with no write-path change on the server:

- A field whose value differs from what this device last synced, whose
  `fieldWriters` entry names somebody else, is shown in the drawer as *written by
  Muse at 17:58* rather than silently presented as current.
- A field with no entry is shown as **not recorded**, never as the current
  device's. The app cannot attribute a write that arrived without a map, and it
  must not invent one. That is the honest limit of a client-side map, and it is
  also the reason the other lane's client should write the same map: until it
  does, its writes show as not recorded, which is itself the signal.
- The map is written on the fields a commit changed, so it survives the
  field-level merge in `rebaseOntoFresh`: the merge already keeps their
  untouched fields and our changed ones, and the map rides with them.

Deliberately not in the map: `updatedAt` (a writer is not an event), any derived
field, and anything the migration writes (slice 5 must not claim authorship for
fields it proposes).

## Where it shows

- **Card** — one line, next to the actor mark: `Owned by Muse + Ahmed`, inherited
  values quieter. At card size the mark keeps its shape grammar; owners are text,
  not another badge.
- **Drawer** — an Owners block beside the Ownership block: the owners as chips
  with add/remove, the source when inherited, and, for the fields this task has,
  a "last written by" line each, including *not recorded*.
- **Project page** — owners in the contract chips row, same editor.
- **Goal page** — owners in the header, same editor.
- **Export** — an `Owned by` line per task, with inherited marked, in the same
  way the actor line already does it.

## Not in this slice

- No roster, no ids, no settings surface.
- No permissions: an owner is a statement, not an access grant.
- No notification on ownership change.
- No server-side field merge, and no history beyond the per-field map.
- No change to `turnOf`, Decisions or the Tower: they keep reading the actor.

## Three decisions taken after seeing it live (12 Dec, 18:17)

**1. Unassigned is its own lane, and the fallback is gone.** Seen on his real
board: 158 tasks, no actors, and the Turn lens showed Mine 100 with every card
marked Unassigned. That is not "nobody is responsible"; it says "Ahmed owns a
hundred tasks he has never heard of", and it is wrong in both directions. So:

- `turnOf` stops inventing an owner. A task with no effective actor returns a
  new turn value, `unassigned`, instead of falling through to `me`.
- The Turn lens gets a sixth lane, **Unassigned**, with its own count, between
  Outside and Blocked. A card is Mine only when it is actually his.
- The sidebar Mine count, Decisions, the Tower and the export all follow the same
  rule, because they all read `turnOf`.
- The rule this replaces — "nothing resolvable → yours, because hiding work is
  worse than showing it" — was a reasonable guess before there was data. There is
  data now, and an invented owner is worse than an empty lane.

**2. Slice 5 is this job, not a job before it.** Project contracts and task
actors are the same subject as owners, so they go in together: one migration that
writes project contracts, task actors and owners, one switch flip, no
half-owned board in between. The two preconditions the migration was waiting for
are met: the board is settled, and the aggregate-numbers defect is understood and
fixed (143 + 15 = 158, live).

**3. The feature populates, it does not only display.** 158 tasks, 16 projects
and 16 goals with no owner anywhere is the Unassigned board again. The migration
therefore proposes owners from what each task already says:

- The title prefixes are the first signal. The census of what they actually are,
  and how many tasks each accounts for, is the first thing the dry run prints.
- A proposal is written only for a prefix that maps unambiguously to one owner.
- Everything ambiguous is collected into ONE list, with the proposed reading
  against each, for him to settle in one pass. Never a guess per task, never a
  question per task.

**4. Unknown attribution says unknown.** The per-field map attributes only what
this app writes. A field whose last writer is not recorded reads "last writer
unknown" in plain words, in the drawer. Half the value is real value: our writes
are attributed, and a revert by us or by him becomes visible.


## Operation Direction Part 36 — current editor contract

This section supersedes the historical editor interaction and status above. All four
existing consumers (task drawer, task page, project Context, goal Context) use the
same entity-bound `OwnersEditor` and the same latest-record guarded commit. The
read state exposes effective typed names, their inheritance source, and a compact
Edit owners action. Editing is a local draft: Add to draft / Remove / Save owners /
Cancel. A new explicit list replaces, not appends to, the inherited list. The
optional **Use inherited names as explicit** action is a deliberate user choice,
never automatic copying. Clearing the explicit list stores null and restores live
inheritance; no separate forced-unassigned sentinel exists. Project and goal edits
preserve all child records. Eight names, maximum 60 UTF-16 code units each; overlong
names rejected instead of silently truncated, case-insensitive uniqueness per kind,
trimmed and collapsed whitespace on new additions. Existing name-based identities
remain compatible; names do not confer access.

Draft preconditions include target identity, raw relationships, fallback source and
names, current explicit owners and writer entry, archive state, explicit actor and
actor capability. The provider's existing commit accepts a functional updater and
rejects an unchanged snapshot; only owners and updatedAt are patched before writer
stamping. A rejected or stale draft remains visible for reload/discard. Local
acceptance is not cloud acknowledgement or remote compare-and-swap. Inherited facts
are not falsely attributed to the child: the writer line describes the explicit
owner field and says last writer unknown when absent. Dirty drafts install a browser
unload warning; protection against every SPA navigation/drawer closure remains open.

Standing accountability remains visible when actor mode is off. The actor-only
controls and Next move lens remain capability-dependent. Owner changes do not write
actor, oversight, gate, verification or override. Derived responsibility can change
when no explicit actor is set. The task page and drawer constrain oversight/gate
editing to the schema's explicit agent/paired actor rule; project actor defaults
remain separate. The drawer warns that changing to a non-agent actor clears local
oversight and gate under the existing actor-change command. No migration/backfill,
permission change, new roster, server history, or external notification was performed.

See `evidence/operation-direction/part-036/README.md` for visual and test evidence.
Parts 39–40 consume this editor; 92–97 retain mounted accessibility, save, undo,
account isolation, conflict and performance gates. Historical migration proposals
above are not authority to run a production migration in this project.
