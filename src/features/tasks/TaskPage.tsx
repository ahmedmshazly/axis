// One task, as a page. The drawer was a form pretending to be a page: nine
// labelled controls stacked in a column, which reads as a wall on a phone and
// squeezes the ownership block on a desktop. This reads in one order and no
// other: the title, one sentence saying what this is, a strip of facts written
// as sentences, the work, then what happened. Every fact is editable, but the
// control only appears when he clicks the fact.
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { GATES, OVERSIGHTS, STATUSES, addChecklistItem, effectiveActor, effectiveOwners, effectiveOversight, fieldWriterLabel, gateOutstanding, isOverdue, lastActivity, ownersLabel, ownersSourceLabel, planDateOf, quadrant, safeUrl, taskGoalChoice, today, turnLabel, turnOf } from '../../domain.mjs';
import { useAxis } from '../../state/axis.js';
import { Button, DatePicker, Select, TextArea, TextInput } from '../../components/ui/index.js';
import { OwnersEditor, type Owner } from '../owners/OwnersEditor.js';
import { labelQ } from '../../components/format.js';
import type { Task } from '../../schema.js';

const PAIRS = (list: string[][]) => list.map(([v, l]) => [v, l] as readonly [string, string]);

/** A fact on the page: read as words, edited only when he clicks it. */
function Fact({ label, children, onEdit, editLabel, by }: { label: string; children: React.ReactNode; onEdit?: () => void; editLabel?: string; by?: string | null }) {
  return (
    <div className="fact">
      <span className="fact-label">{label}</span>
      {onEdit ? (
        <button type="button" className="fact-value fact-editable" onClick={onEdit} aria-label={editLabel ?? `Change ${label.toLowerCase()}`}>
          {children}
        </button>
      ) : (
        <span className="fact-value">{children}</span>
      )}
      {by ? <span className="fact-by">{`last written by ${by}`}</span> : null}
    </div>
  );
}

export function TaskPage() {
  const { id } = useParams();
  const { data, patchTask, navigateTo, move, askDelete } = useAxis();
  const [editing, setEditing] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');

  const index = data.tasks.findIndex((x) => x.id === id);
  const t: Task | undefined = index >= 0 ? data.tasks[index] : undefined;
  const order = useMemo(
    () => data.tasks.filter((x) => !x.archivedAt && !x.inbox).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [data.tasks],
  );
  const position = order.findIndex((x) => x.id === id);
  const prev = position > 0 ? order[position - 1] : null;
  const next = position >= 0 && position < order.length - 1 ? order[position + 1] : null;

  useEffect(() => {
    setEditing(null);
  }, [id]);

  // Arrow keys walk the list he came from, so the page costs one click and then
  // nothing: open the board, open a task, walk the whole column.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.key === 'ArrowLeft' && prev) navigateTo(`/task/${prev.id}`);
      if (e.key === 'ArrowRight' && next) navigateTo(`/task/${next.id}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prev, next, navigateTo]);

  if (!t) {
    return (
      <div className="page narrow">
        <h1>That task is not here</h1>
        <p className="subtitle">It may have been deleted or archived. Nothing else changed.</p>
        <Button className="button" onClick={() => navigateTo('/board')}>
          Back to the board
        </Button>
      </div>
    );
  }

  const p = data.projects.find((x) => x.id === t.projectId);
  const directGoal = t.goalId != null ? (data.goals || []).find((g) => g.id === t.goalId) : undefined;
  const danglingGoal = t.goalId != null && directGoal == null;
  const projectGoal = p?.goalId != null ? (data.goals || []).find((g) => g.id === p.goalId) : undefined;
  const goal = directGoal ?? projectGoal ?? undefined;
  const goalChoice = t.goalOptOut ? 'none' : t.goalId ?? (projectGoal ? 'inherit' : 'none');
  const goalOptions: Array<readonly [string, string]> = [
    ...(danglingGoal && t.goalId ? ([[t.goalId, 'Goal unavailable']] as Array<readonly [string, string]>) : []),
    ['none', t.goalOptOut ? 'No goal (overrides the project)' : 'No goal'],
    ...(projectGoal ? ([[('inherit'), `From project: ${projectGoal.title}`]] as Array<readonly [string, string]>) : []),
    ...(data.goals || []).filter((g) => !g.archivedAt).sort((a, b) => a.order - b.order).map((g) => [g.id, g.title] as readonly [string, string]),
  ];
  const owned = effectiveOwners(t, p, goal ?? undefined);
  const ownerSource = ownersSourceLabel(owned.from, p, goal ?? undefined);
  const actor = effectiveActor(t, p);
  const oversight = effectiveOversight(t, p);
  const turn = turnOf(t, p);
  const q = quadrant(t);
  const patch = (v: Partial<Task>, m?: string) => patchTask(t.id, v, m);

  const sentence = (t.description || '').split(/\n/).find((line) => line.trim().length > 0) ?? '';
  const waiting = t.status === 'waiting' ? t.waitingReason || 'Waiting, with no reason recorded.' : null;
  const activity = lastActivity(t);

  return (
    <div className="page task-page">
      <div className="task-page-nav">
        <Button className="text-button back-link" icon="back" onClick={() => navigateTo('/board')}>
          Board
        </Button>
        <span className="task-page-pos muted">
          {position >= 0 ? `${position + 1} of ${order.length}` : ''}
        </span>
        <span className="task-page-step">
          <Button className="text-button" disabled={!prev} onClick={() => prev && navigateTo(`/task/${prev.id}`)}>
            Previous
          </Button>
          <Button className="text-button" disabled={!next} onClick={() => next && navigateTo(`/task/${next.id}`)}>
            Next
          </Button>
        </span>
      </div>

      {editing === 'title' ? (
        <TextInput
          className="task-page-title-input"
          aria-label="Task title"
          value={titleDraft}
          autoFocus
          onChange={(v) => setTitleDraft(v)}
          onBlur={() => {
            const v = titleDraft.trim();
            if (v && v !== t.title) patch({ title: v });
            setEditing(null);
          }}
        />
      ) : (
        // The heading stays a heading: the whole title is the control, but a
        // page whose only h1 has role="button" is not a page a screen reader can
        // navigate, and the tests could not find the heading either.
        <h1 className="task-page-title">
          <button
            type="button"
            className="task-page-title-button"
            onClick={() => {
              setTitleDraft(t.title);
              setEditing('title');
            }}
          >
            {t.title}
          </button>
        </h1>
      )}

      <p className="task-page-sentence">{sentence || 'No description yet, so there is nothing here saying why this matters.'}</p>

      <section className="task-page-facts" aria-label="The state of this task">
        <Fact label="Owned by">
          <OwnersEditor
            label=""
            owners={(t.owners ?? null) as Owner[] | null}
            inherited={owned.from && owned.from !== 'task' ? (owned.owners as Owner[]) : []}
            inheritedFrom={ownerSource}
            fallbackFrom={p?.owners?.length ? `from ${p.name}` : goal?.owners?.length ? `from ${goal.title}` : null}
            onChange={(nextOwners) =>
              patch({ owners: nextOwners }, nextOwners ? `Owners updated: ${ownersLabel(nextOwners) ?? 'none'}` : 'No owners of its own again, so the project covers it')
            }
          />
        </Fact>
        <Fact label="Next move">
          {turnLabel(turn)}
          {waiting ? <span className="fact-note">{waiting}</span> : null}
        </Fact>
        <Fact label="Status" onEdit={() => setEditing('status')} by={fieldWriterLabel(t, 'status')}>
          {t.status}
        </Fact>
        {editing === 'status' ? (
          <Select value={t.status} onChange={(v) => { move(t.id, v as Task['status']); setEditing(null); }} options={STATUSES} aria-label="Task status" />
        ) : null}
        <Fact label="Oversight" onEdit={() => setEditing('oversight')} by={fieldWriterLabel(t, 'oversight')}>
          {oversight ? OVERSIGHTS.find(([v]) => v === oversight)?.[1] ?? oversight : actor === 'me' ? 'None, because no agent runs this' : 'Not set'}
        </Fact>
        {editing === 'oversight' ? (
          <Select
            value={t.oversight ?? ''}
            onChange={(v) => { patch({ oversight: (v || null) as Task['oversight'] }); setEditing(null); }}
            options={[['', 'Not set'], ...PAIRS(OVERSIGHTS)]}
            aria-label="Oversight"
          />
        ) : null}
        <Fact label="Gate" onEdit={() => setEditing('gate')} by={fieldWriterLabel(t, 'gate')}>
          {t.gate ? GATES.find(([v]) => v === t.gate)?.[1] ?? t.gate : 'No gate: nothing stops an agent here'}
          {gateOutstanding(t, p) ? <span className="fact-note">Waiting on you to pass it</span> : null}
        </Fact>
        {editing === 'gate' ? (
          <Select
            value={t.gate ?? ''}
            onChange={(v) => { patch({ gate: (v || null) as Task['gate'] }); setEditing(null); }}
            options={[['', 'No gate'], ...PAIRS(GATES)]}
            aria-label="Gate"
          />
        ) : null}
        <Fact label="Ranks">{q === 'none' ? 'Not ranked yet' : labelQ(q)}</Fact>
        <Fact label="Expected" onEdit={() => setEditing('expected')} by={fieldWriterLabel(t, 'expectedDate')}>
          {planDateOf(t) || 'No date in the plan yet'}
        </Fact>
        {editing === 'expected' ? (
          <DatePicker
            value={t.expectedDate ?? t.due ?? ''}
            onChange={(v) => { patch({ expectedDate: v || null, due: '' }); setEditing(null); }}
            aria-label="Expected date"
          />
        ) : null}
        <Fact label="Deadline" onEdit={() => setEditing('deadline')} by={fieldWriterLabel(t, 'deadline')}>
          {t.deadline ? `${t.deadline}${isOverdue(t, today()) ? ' · overdue' : ''}` : 'No deadline. This is a plan date, not a promise'}
        </Fact>
        {editing === 'deadline' ? (
          <DatePicker value={t.deadline ?? ''} onChange={(v) => { patch({ deadline: v || null }); setEditing(null); }} aria-label="Deadline" />
        ) : null}
        <Fact label="Starts" onEdit={() => setEditing('start')}>
          {t.startDate ?? t.scheduled ?? 'Not set'}
        </Fact>
        {editing === 'start' ? (
          <DatePicker value={t.startDate ?? t.scheduled ?? ''} onChange={(v) => { patch({ startDate: v || null, scheduled: '' }); setEditing(null); }} aria-label="Start date" />
        ) : null}
        <Fact label="Project">{p ? p.name : 'No project'}</Fact>
        <Fact label="Goal" onEdit={() => setEditing('goal')} by={fieldWriterLabel(t, 'goalId')}>
          {directGoal
            ? directGoal.title
            : danglingGoal
              ? 'Goal unavailable'
              : projectGoal
                ? `From project: ${projectGoal.title}`
                : 'No goal — this task stands alone.'}
        </Fact>
        {editing === 'goal' ? (
          <Select
            value={goalChoice}
            onChange={(v) => {
              if (v === 'inherit') patch(taskGoalChoice(t, p ?? null, { type: 'inherit' }));
              else if (v === 'none') patch(taskGoalChoice(t, p ?? null, { type: 'none' }));
              else patch(taskGoalChoice(t, p ?? null, { type: 'goal', goalId: v }));
              setEditing(null);
            }}
            options={goalOptions}
            aria-label="Goal"
          />
        ) : null}
      </section>

      <section className="task-page-work" aria-label="The work">
        <h2>The work</h2>
        {editing === 'description' ? (
          <TextArea
            aria-label="Description"
            value={descDraft}
            rows={6}
            autoFocus
            onChange={(v) => setDescDraft(v)}
            onBlur={() => {
              if (descDraft !== t.description) patch({ description: descDraft }, 'Description updated');
              setEditing(null);
            }}
          />
        ) : (
          <button
            type="button"
            className="task-page-desc"
            onClick={() => {
              setDescDraft(t.description || '');
              setEditing('description');
            }}
            aria-label="Edit the description"
          >
            {t.description ? t.description : 'No description yet. Click to write one.'}
          </button>
        )}
        {t.checklist.length ? (
          <ul className="task-page-checklist">
            {t.checklist.map((c) => (
              <li key={c.id} className={c.done ? 'is-done' : ''}>
                {c.title}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="task-page-history" aria-label="What happened">
        <h2>What happened</h2>
        <p className="muted">
          {activity.byAgent ? `Last touched by an agent on ${activity.at.slice(0, 10)}.` : `Last touched by you on ${activity.at.slice(0, 10)}.`}
        </p>
      </section>
    </div>
  );
}
