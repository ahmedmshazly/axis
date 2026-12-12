// ActorMark (slice 1): the one mark that says who owns a task.
//
// Budget: the card already carries a project dot, a priority pill, a goal
// chip, a date, a recurrence mark, a checklist count and a link count. This
// adds ONE mark. Actor type is carried by shape (solid, ring, ring+bar, two
// rings, dashed), never by hue, so it survives greyscale, the dark theme and
// prefers-contrast. Colour is spent once, on the thing that means "this is
// waiting on you".
//
// Inherited values render one step quieter and always say where they came
// from: a value you did not choose must never look like a value you chose.
import { actorIsInherited, effectiveActor, effectiveOversight, effectiveOwners, oversightLabel, ownersLabel, ownersSourceLabel } from '../../domain.mjs';
import type { Project, Task } from '../../schema.js';

export interface ActorMarkProps {
  task: Task;
  project?: Project;
  /** The goal the task effectively belongs to, for owner inheritance. */
  goal?: { id?: string; title?: string; owners?: Task['owners'] } | null;
  /** 'card' on the board, 'row' in tables, 'chip' in the project header. */
  size?: 'card' | 'row' | 'chip';
}

export function ActorMark({ task, project, goal, size = 'card' }: ActorMarkProps) {
  const actor = effectiveActor(task, project);
  const oversight = effectiveOversight(task, project);
  const inherited = actorIsInherited(task, project);
  const gate = task.gate;
  const label = actor ? `${actor === 'me' ? 'Me' : actor === 'agent' ? 'Agent' : actor === 'paired' ? 'Both' : 'Outside'}${oversight ? `, ${oversightLabel(oversight)}` : ''}` : 'Unassigned';
  const source = inherited && project ? `From project: ${project.name}` : undefined;
  // Owners are who answers for it; the actor is who does it. They are allowed
  // to disagree, so both are named: "Agent · Muse" reads as an agent doing work
  // Muse answers for. An inherited owner line says where it came from.
  const owned = effectiveOwners(task, project, goal ?? undefined);
  const ownerNames = ownersLabel(owned.owners);
  const ownerSource = ownersSourceLabel(owned.from, project, goal ?? undefined);
  const ownerTitle = ownerNames ? `Owned by ${ownerNames}${ownerSource ? ` (${ownerSource})` : ''}` : 'No owner';
  const title = [label, source, gate ? `Gate: ${gate}` : null, ownerTitle].filter(Boolean).join(' · ');
  const shape = actor ? (actor === 'me' ? 'solid' : actor === 'paired' ? 'pair' : actor === 'outside' ? 'dashed' : oversight === 'watched' ? 'watched' : oversight === 'gated' ? 'gated' : 'ring') : 'unset';
  return (
    <span
      className={`actor-mark actor-${shape} actor-size-${size}${inherited ? ' is-inherited' : ''}${gate ? ' has-gate' : ''}`}
      data-actor={actor ?? 'none'}
      data-oversight={oversight ?? 'none'}
      title={title}
      aria-label={title}
    >
      <span className="actor-ring" aria-hidden="true" />
      <span className="actor-word">{actor ? (actor === 'me' ? 'Me' : actor === 'agent' ? 'Agent' : actor === 'paired' ? 'Both' : 'Outside') : 'Unassigned'}</span>
      {ownerNames ? (
        <span className={`actor-owners${owned.from && owned.from !== 'task' ? ' is-inherited' : ''}`} title={ownerTitle}>
          · {ownerNames}
        </span>
      ) : null}
      {gate ? (
        <span className="actor-gate" aria-hidden="true" title={`Gate: ${gate}`}>
          {gate === 'money' ? '$' : gate === 'people' ? 'p' : gate === 'send' ? '→' : gate === 'account' ? 'a' : '!'}
        </span>
      ) : null}
    </span>
  );
}
