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
import { actorIsInherited, oversightIsInherited, effectiveActor, effectiveOversight, effectiveOwners, oversightLabel, ownersLabel, ownersSourceLabel, ownerKey } from '../../domain.mjs';
import type { Project, Task } from '../../schema.js';

export interface ActorMarkProps {
  task: Task;
  project?: Project;
  /** The goal the task effectively belongs to, for owner inheritance. */
  goal?: { id?: string; title?: string; owners?: Task['owners'] } | null;
  /** 'card' on the board, 'row' in tables, 'chip' in the project header. */
  size?: 'card' | 'row' | 'chip';
  onOwnerFilter?: (key:string)=>void;
}

export function ActorMark({ task, project, goal, size = 'card' }: ActorMarkProps) {
  const actor = effectiveActor(task, project, goal ?? null);
  const oversight = effectiveOversight(task, project, goal ?? null);
  const inherited = actorIsInherited(task, project);
  const gate = task.gate;
  const label = actor ? `${actor === 'me' ? 'Me' : actor === 'agent' ? 'Agent' : actor === 'paired' ? 'Both' : 'Outside'}${oversight ? `, ${oversightLabel(oversight)}` : ''}` : 'Unassigned';
  const ownerFallback = task.actor==null && project?.actor==null ? effectiveOwners(task,project,goal ?? undefined) : null;
  const source = inherited && project ? `From project: ${project.name}` : ownerFallback?.from ? `From ${ownerFallback.from} owners` : undefined;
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
      className={`actor-mark actor-${shape} actor-size-${size}${inherited ? ' is-inherited' : ''}${gate ? ' has-gate' : ''}${size === 'card' && (oversight || source || gate) ? ' has-detail' : ''}`}
      data-actor={actor ?? 'none'}
      data-oversight={oversight ?? 'none'}
      title={title}
      aria-label={title}
    >
      <span className="actor-ring" aria-hidden="true" />
      <span className="actor-word">{actor ? (actor === 'me' ? 'Me' : actor === 'agent' ? 'Agent' : actor === 'paired' ? 'Both' : 'Outside') : 'Unassigned'}</span>
      {size === 'card' && oversight ? <span className="actor-detail">{oversightLabel(oversight)}{oversightIsInherited(task, project, goal ?? null) && !inherited && project ? ` from ${project.name}` : ''}</span> : null}
      {size === 'card' && source ? <span className="actor-detail" dir="auto">{source}</span> : null}
      {size === 'card' && gate ? <span className="actor-detail">Gate: {gate}</span> : gate ? (
        <span className="actor-gate" aria-hidden="true" title={`Gate: ${gate}`}>
          {gate === 'money' ? '$' : gate === 'people' ? 'p' : gate === 'send' ? '→' : gate === 'account' ? 'a' : '!'}
        </span>
      ) : null}
    </span>
  );
}

/**
 * The owners, on their own line under the meta row. The mark cannot carry them:
 * the meta row is ~120 px in a lane and "Muse + Atlas" needs more than the two
 * letters it was being given, which made the one fact this feature exists to
 * show unreadable on the card. The line wraps rather than truncating, so a
 * long name costs a line of card height and keeps its letters.
 */
export function OwnersLine({ task, project, goal, size, onOwnerFilter }: ActorMarkProps) {
  const owned = effectiveOwners(task, project, goal ?? undefined);
  const names = ownersLabel(owned.owners);
  if(onOwnerFilter)return <span className={`card-owners${owned.from&&owned.from!=='task'?' is-inherited':''}`}>Owned by: {owned.owners.length?owned.owners.map((o:{kind:string;name:string},i:number)=><span className="owner-filter-item" key={`${ownerKey(o)}-${i}`}>{i>0?' + ':''}<button type="button" className="owner-filter-link" aria-label={`Filter owner ${o.name} (${o.kind})`} title={`${o.name} (${o.kind})`} onClick={()=>onOwnerFilter(ownerKey(o))}>{o.name}{owned.owners.some((other:{kind:string;name:string})=>other.kind!==o.kind&&other.name.trim().toLowerCase()===o.name.trim().toLowerCase())?` (${o.kind})`:null}</button></span>):<button type="button" className="owner-filter-link" onClick={()=>onOwnerFilter('none')}>Unassigned</button>}{owned.from&&owned.from!=='task'?<small>{ownersSourceLabel(owned.from,project,goal??undefined)}</small>:null}</span>;
  if (!names) return size === 'card' ? <span className="card-owners">Owned by: Unassigned</span> : null;
  const source = ownersSourceLabel(owned.from, project, goal ?? undefined);
  return (
    <span className={`card-owners${owned.from && owned.from !== 'task' ? ' is-inherited' : ''}`} title={`Owned by ${names}${source ? ` (${source})` : ''}`}>
      {`Owned by ${names}`}
      {source ? <> <small>{source}</small></> : null}
    </span>
  );
}
