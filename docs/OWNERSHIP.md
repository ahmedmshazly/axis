# Owners, on every task, project and goal

Status: **design agreed, not built.** This is the operating summary for the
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
