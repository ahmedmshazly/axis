// Control Tower (slice 4): the aggregate trust view. One page, four
// sections, no new data — the board answers "whose move is it", this
// answers "what have agents claimed that I have never checked".
//
// "Since you last looked" is device-local (localStorage), not a document
// write: opening a page must not spend the 200-writes-a-day budget or dirty
// the workspace.
import { useEffect, useMemo, useState } from 'react';
import type { Project, Task } from '../../schema.js';
import { lastActivity } from '../../domain.mjs';
import { useAxis } from '../../state/axis.js';
import { Button } from '../../components/ui/index.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { finishedSince, towerOf } from './tower.mjs';

const SEEN_KEY = 'axis.towerSeen';

function useSeen(): [string | null, () => void] {
  const [seen, setSeen] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SEEN_KEY);
    } catch {
      return null;
    }
  });
  const mark = () => {
    const now = new Date().toISOString();
    try {
      localStorage.setItem(SEEN_KEY, now);
    } catch {
      /* storage unavailable: the section simply does not show */
    }
    setSeen(now);
  };
  return [seen, mark];
}

function Row({ task, note, action }: { task: Task; note: string; action?: React.ReactNode }) {
  const { openDetail } = useAxis();
  return (
    <div className="tower-row">
      <button type="button" className="tower-title" onClick={() => openDetail(task.id)} dir="auto">
        {task.title}
      </button>
      <span className="tower-note">{note}</span>
      {action}
    </div>
  );
}

export function ControlTowerView() {
  const { data, patchTask, navigateTo } = useAxis();
  const showActor = data.settings?.actorModel === 'on';
  const [seen, markSeen] = useSeen();
  const projects = useMemo(() => new Map<string, Project>(data.projects.map((p) => [p.id, p])), [data.projects]);
  const tower = useMemo(() => towerOf(data.tasks, projects, data.settings ?? {}, new Date()), [data.tasks, projects, data.settings]);
  const finished = useMemo(() => finishedSince(data.tasks, seen), [data.tasks, seen]);

  useEffect(() => {
    if (!showActor) navigateTo('/board');
  }, [showActor, navigateTo]);

  if (!showActor) return null;

  const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : 'unknown');

  return (
    <div className="page tower-page">
      <PageTitle title="Control Tower" sub="What agents are doing, what they claim, and what has gone quiet." />

      <section className="tower-section" aria-labelledby="tower-running">
        <h2 id="tower-running">Running now <span className="tower-count">{tower.running.length}</span></h2>
        {tower.running.length === 0 ? (
          <p className="tower-empty">No agent is working on anything right now.</p>
        ) : (
          tower.running.map((t) => {
            const { at, byAgent } = lastActivity(t);
            return <Row key={t.id} task={t} note={`${byAgent ? 'agent last touched it' : 'no agent activity since your edit'} ${day(at)}`} />;
          })
        )}
      </section>

      <section className="tower-section" aria-labelledby="tower-waiting">
        <h2 id="tower-waiting">Waiting on you <span className="tower-count">{tower.waiting.length}</span></h2>
        {tower.waiting.length === 0 ? (
          <p className="tower-empty">Nothing is waiting on you.</p>
        ) : (
          <>
            <p className="tower-hint">
              <Button className="text-button" onClick={() => navigateTo('/decisions')}>
                Open the Decisions queue
              </Button>
            </p>
            {tower.waiting.slice(0, 8).map((t) => <Row key={t.id} task={t} note={`${t.projectId ? projects.get(t.projectId)?.name ?? 'Project' : 'Personal'} · last change ${day(t.updatedAt)}`} />)}
          </>
        )}
      </section>

      <section className="tower-section" aria-labelledby="tower-unverified">
        <h2 id="tower-unverified">Claimed, not checked <span className="tower-count">{tower.unverified.length}</span></h2>
        {tower.unverified.length === 0 ? (
          <p className="tower-empty">Every finished task has been checked. This is the section to keep empty.</p>
        ) : (
          <>
            <p className="tower-hint">An agent saying done is not the same as checked. Oldest first.</p>
            {tower.unverified.map((t) => (
              <Row
                key={t.id}
                task={t}
                note={`claimed ${day(t.completedAt ?? t.updatedAt)}${t.agentName ? ` by ${t.agentName}` : ''}`}
                action={
                  <Button className="button" onClick={() => patchTask(t.id, { verification: 'verified' }, 'Marked as checked')}>
                    I checked it
                  </Button>
                }
              />
            ))}
          </>
        )}
      </section>

      <section className="tower-section" aria-labelledby="tower-stale">
        <h2 id="tower-stale">Gone quiet <span className="tower-count">{tower.stale.length}</span></h2>
        {tower.stale.length === 0 ? (
          <p className="tower-empty">No agent task has gone past the {data.settings?.staleAfterHours ?? 72}-hour threshold.</p>
        ) : (
          tower.stale.map((t) => {
            const { at, byAgent } = lastActivity(t);
            return (
              <Row
                key={t.id}
                task={t}
                note={`${byAgent ? 'no agent activity since' : 'no agent has reported; last edit'} ${day(at)}`}
                action={
                  <Button className="text-button" onClick={() => patchTask(t.id, { agentActivityAt: null }, 'Pinged the agent')}>
                    Ping
                  </Button>
                }
              />
            );
          })
        )}
      </section>

      <section className="tower-section" aria-labelledby="tower-finished">
        <h2 id="tower-finished">Finished since you last looked <span className="tower-count">{finished.length}</span></h2>
        {finished.length === 0 ? (
          <p className="tower-empty">{seen ? 'Nothing finished since your last visit.' : 'This is your first visit, so there is nothing to compare against yet.'}</p>
        ) : (
          finished.map((t) => <Row key={t.id} task={t} note={`${t.verification === 'verified' ? 'checked' : 'claimed'} ${day(t.completedAt)}`} />)
        )}
        <p className="tower-hint">
          <Button className="text-button" onClick={markSeen}>
            Mark this visit as seen
          </Button>
        </p>
      </section>
    </div>
  );
}
