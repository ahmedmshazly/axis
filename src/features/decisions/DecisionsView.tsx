// Decisions (slice 3): only the work that is actually waiting on you, with
// the question and its options in front of you.
//
// This is deliberately NOT called "Decision Inbox": /inbox is the capture
// inbox, and two things called Inbox in one app is a support ticket waiting
// to happen.
//
// A row qualifies when the next move is yours AND there is something to
// decide: a gate an agent cannot pass, an agent's completion nobody has
// checked, a blocked task, or a question with options. Tasks that are simply
// yours to work on are on the board, not here — this view is a queue, and a
// queue that holds everything is a list.
import { useEffect, useMemo, useRef } from 'react';
import { GATES } from '../../domain.mjs';
import type { Project, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Button } from '../../components/ui/index.js';
import { EmptyState, PageTitle } from '../../components/rows.js';

import { decisionsFor } from './decisions.mjs';

// The queue's shape, mirroring the JSDoc in decisions.mjs (which owns the
// logic and the tests).
const GATE_LABEL: Record<string, string> = Object.fromEntries(GATES);

type Kind = 'gate' | 'check' | 'blocked' | 'question';
interface Decision { task: Task; project?: Project; kind: Kind; question: string; options: string[]; since: string; }

export function DecisionsView() {
  const { data, patchTask, move, openDetail, navigateTo } = useAxis();
  const showActor = data.settings?.actorModel === 'on';
  const listRef = useRef<HTMLDivElement | null>(null);
  const projects = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data.projects]);
  const decisions = useMemo(() => decisionsFor(data.tasks, projects), [data.tasks, projects]);

  // The view is only reachable with the feature on; with it off, send the
  // reader somewhere real instead of showing an empty queue.
  useEffect(() => {
    if (!showActor) navigateTo('/board');
  }, [showActor, navigateTo]);

  const answer = (d: Decision, choice: string) => {
    const t = d.task;
    if (d.kind === 'check') {
      if (choice === 'I checked it') patchTask(t.id, { verification: 'verified' }, 'Marked as checked');
      else patchTask(t.id, { status: 'progress', verification: null, turnOverride: 'agent' }, 'Sent back to the agent');
      return;
    }
    if (d.kind === 'gate') {
      // The chosen option is the answer. Only the default pair has a decline
      // in a known position ("Approve" / "Not yet"), so only the default pair
      // can keep the item yours; a task's own options are all approvals with
      // different terms, and matching on the word "Not yet" would misfire on
      // an option that merely happened to say it.
      const isDefaultPair = d.options.length === 2 && d.options[0] === 'Approve';
      const keep = isDefaultPair && choice === d.options[1];
      patchTask(t.id, { gate: keep ? t.gate : null, decisionAnswer: choice, turnOverride: keep ? 'me' : 'agent' }, keep ? 'Kept for you' : `Approved: ${choice}`);
      return;
    }
    if (d.kind === 'question') {
      patchTask(t.id, { decisionAnswer: choice, turnOverride: null }, `Answered: ${choice}`);
      return;
    }
    // Blocked: the answer is the decision, and the task goes back to ready.
    patchTask(t.id, { decisionAnswer: choice, turnOverride: null, status: t.status === 'waiting' ? 'todo' : t.status }, `Answered: ${choice}`);
  };

  if (!showActor) return null;

  return (
    <div className="page decisions-page">
      <PageTitle title="Waiting on you" sub="Only what needs a decision. Everything else is on the board." />
      {decisions.length === 0 ? (
        <EmptyState
          title="Nothing is waiting on you."
          sub="When an agent needs an approval, finishes something nobody has checked, or a task gets blocked, it appears here with the question and your options."
          action={
            <Button className="button" onClick={() => navigateTo('/board')}>
              Back to the board
            </Button>
          }
        />
      ) : (
        <>
          <p className="decisions-count" aria-live="polite">{`${decisions.length} ${decisions.length === 1 ? 'decision' : 'decisions'} waiting`}</p>
          <div className="decisions-list" ref={listRef}>
            {decisions.map((d) => (
              <article key={`${d.task.id}-${d.kind}`} className={`decision-row decision-${d.kind}`}>
                <div className="decision-main">
                  <span className="decision-kind">{d.kind === 'check' ? 'CHECK' : d.kind === 'gate' ? 'APPROVAL' : d.kind === 'blocked' ? 'BLOCKED' : 'QUESTION'}</span>
                  <button type="button" className="decision-question" onClick={() => openDetail(d.task.id)} dir="auto">
                    {d.question}
                  </button>
                  <span className="decision-meta">
                    {d.project ? d.project.name : 'Personal'} · asked {d.since.slice(0, 10)}
                    {d.kind === 'gate' && d.task.gate ? ` · ${GATE_LABEL[d.task.gate] ?? d.task.gate}` : ''}
                    {d.task.agentName ? ` · ${d.task.agentName}` : ''}
                  </span>
                </div>
                <div className="decision-actions">
                  {d.options.map((choice) => (
                    <Button key={choice} className={`button ${choice === d.options[0] ? 'primary' : ''}`} onClick={() => answer(d, choice)}>
                      {choice}
                    </Button>
                  ))}
                  {d.kind === 'blocked' ? (
                    <Button className="button subtle" onClick={() => openDetail(d.task.id)}>
                      Open
                    </Button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
