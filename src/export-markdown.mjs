import {childProgress,taskPlan} from './task-hierarchy.mjs';
import { workspacePlans } from './features/dates/date-contract.mjs';
// Markdown export (Slice 14, D-24). Pure functions: a workspace object in,
// a Markdown document out. The document mirrors the workspace — every
// project (with its sections), every task (with status, priority, due date,
// description, checklist and links), plus archived tasks in their own
// section — so a reader can check the export against the board line by line.
// JSON export is untouched; this is the second format D-10 requires.
import { QUADRANTS, STATUSES, actorIsInherited, actorLabel, effectiveActor, effectiveGoalForTask, effectiveOversight, effectiveOwners, oversightLabel, ownersLabel, ownersSourceLabel, quadrant, planDateOf, today, turnBucketOf, turnLabel } from './domain.mjs';

const STATUS_LABEL = Object.fromEntries(STATUSES);
const QUADRANT_LABEL = Object.fromEntries(QUADRANTS.map(([value, label]) => [value, label]));

/** One line of user text, made safe inside Markdown: no raw newlines, no accidental link/bracket syntax. */
function mdText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/\s*\n\s*/g, ' ');
}

function taskMeta(t, project, showActor, goal) {
  const parts = [STATUS_LABEL[t.status] ?? t.status, QUADRANT_LABEL[quadrant(t)] ?? 'Unclassified'];
  // Actor & autonomy (slice 1): who does this, and whether it was inherited.
  // The export is a record someone checks line by line, so an inherited
  // value says so rather than passing itself off as a choice.
  if (showActor) {
    const actor = effectiveActor(t, project,goal);
    if (actor) {
      const oversight = effectiveOversight(t, project,goal);
      parts.push(`Who: ${actorLabel(actor)}${oversight ? ` (${oversightLabel(oversight).toLowerCase()})` : ''}${actorIsInherited(t, project) ? ' — from project' : ''}`);
    }
    parts.push(`Next move: ${turnLabel(turnBucketOf(t,project,goal) ?? (t.status==='backlog'?'Not started':'none'))}`);
    if (t.gate) parts.push(`Gate: ${t.gate}`);
    // Owners are a different question from the actor: who answers for it.
    // Inherited owners say where they came from, like the actor line does.
    const owned = effectiveOwners(t, project, goal);
    const names = ownersLabel(owned.owners);
    if (names) parts.push(`Owned by ${names}${owned.from === 'task' ? '' : ` (${ownersSourceLabel(owned.from, project, goal) ?? 'inherited'})`}`);
    if (t.verification) parts.push(t.verification === 'verified' ? 'Checked' : 'Claimed, not checked');
  }
  if (planDateOf(t)) parts.push(`Expected ${planDateOf(t)}`);
  if (t.deadline) parts.push(`Deadline ${t.deadline}`);
  if (t.startDate||t.scheduled) parts.push(`Start ${t.startDate||t.scheduled}`);
  if (t.pinned) parts.push('Pinned');
  if (t.waitingReason) parts.push(`Waiting: ${mdText(t.waitingReason)}`);
  return parts.join(' · ');
}

function taskLines(t, indent, project, showActor, goal, tasks=[]) {
  const lines = [`${indent}- [${t.status === 'done' ? 'x' : ' '}] ${mdText(t.title)}: ${taskMeta(t, project, showActor,goal)}`];
  const parent=tasks.find(p=>p.id===t.parentId);if(t.parentId)lines.push(`${indent}  - Parent task: ${mdText(parent?.title??t.parentId)}`);
  const children=childProgress(tasks,t.id);if(children.total||children.archived)lines.push(`${indent}  - Subtasks: ${children.done} of ${children.total} done${children.archived?` · ${children.archived} archived`:""}`);
  const plan=taskPlan(t,tasks);if(plan.from==='children')lines.push(`${indent}  - Expected: ${plan.date} (computed from ${plan.count} ${plan.count===1?'subtask':'subtasks'})`);
  if (t.description) lines.push(`${indent}  - ${mdText(t.description)}`);
  for (const item of t.checklist ?? []) lines.push(`${indent}  - [${item.done ? 'x' : ' '}] ${mdText(item.title)}`);
  for (const link of t.links ?? []) lines.push(`${indent}  - [${mdText(link.title)}](${link.url})`);
  return lines;
}

export function markdownFilename(date = today()) {
  return `axis-${date}.md`;
}

/** @param {import('./schema.js').Workspace} ws */
export function workspaceToMarkdown(ws, date = today()) {
  const tasks = ws.tasks ?? [];
  const projects = ws.projects ?? [];
  const goals = ws.goals ?? [];
  const milestones = ws.milestones ?? [];
  const plans=workspacePlans(ws);
  const active = tasks.filter((t) => !t.archivedAt);
  const archived = tasks.filter((t) => t.archivedAt);
  const lines = [
    '# Axis workspace export',
    '',
    `Exported ${date} · ${active.length} active task${active.length === 1 ? '' : 's'} · ${projects.length} project${projects.length === 1 ? '' : 's'}${tasks.length === active.length ? '' : ` · ${tasks.length - active.length} archived`}`,
    'Every non-archived task is listed, including the inbox and tasks in archived projects, which the board hides: the board can show fewer rows than this file holds.',
    '',
  ];
  // Actor & autonomy: the export says who does the work only when the
  // feature is on, so an export from a workspace with it off reads exactly
  // as it did before the feature existed.
  const showActor = ws.settings?.actorModel === 'on';
  const byProject = new Map();
  for (const t of active) {
    const key = t.projectId ?? '';
    if (!byProject.has(key)) byProject.set(key, []);
    byProject.get(key).push(t);
  }
  const projectTasks = (projectId) => (byProject.get(projectId) ?? []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const p of [...projects].sort((a, b) => a.name.localeCompare(b.name))) {
    const ts = projectTasks(p.id);
    lines.push(`## ${mdText(p.name)}`, '');
    const plan=plans.projects.get(p.id);if(plan?.date)lines.push(`Expected: ${plan.date}${plan.from==='children'?` (computed from ${plan.count} task${plan.count===1?'':'s'})`:''}`,'');if(p.deadline)lines.push(`Deadline: ${p.deadline}`,'');if(p.startDate)lines.push(`Start: ${p.startDate}`,'');
    if (p.description) lines.push(`> ${mdText(p.description)}`, '');
    for (const link of p.links ?? []) lines.push(`- [${mdText(link.title)}](${link.url})`);
    if ((p.links ?? []).length) lines.push('');
    if (!ts.length) {
      lines.push('No tasks yet.', '');
      continue;
    }
    const sections = p.sections ?? [];
    const unsectioned = ts.filter((t) => !t.sectionId || !sections.some((s) => s.id === t.sectionId));
    for (const s of sections) {
      const inSection = ts.filter((t) => t.sectionId === s.id);
      if (!inSection.length) continue;
      lines.push(`### ${mdText(s.name)}`, '');
      for (const t of inSection) lines.push(...taskLines(t, '', p, showActor,effectiveGoalForTask(t,projects,goals).goal,tasks));
      lines.push('');
    }
    if (unsectioned.length) {
      if (sections.length) lines.push('### Unsectioned', '');
      for (const t of unsectioned) lines.push(...taskLines(t, '', p, showActor,effectiveGoalForTask(t,projects,goals).goal,tasks));
      lines.push('');
    }
  }
  // Slice 5.2: the Goals section sits after Projects and before the
  // task-only sections, mirroring the workspace order. Milestones are
  // counts, never a percentage; linked tasks are the directly linked
  // ones — tasks that inherit a goal through their project are listed
  // under that project above, and re-deriving the effective goal here
  // would duplicate `resolveTaskGoal` (see `src/goals.mjs`). No goals
  // means no section, so a v1 export is byte-identical to before.
  if (goals.length) {
    const milestonesByGoal = new Map();
    for (const m of milestones) {
      if (!milestonesByGoal.has(m.goalId)) milestonesByGoal.set(m.goalId, []);
      milestonesByGoal.get(m.goalId).push(m);
    }
    const directTasks = (goalId) =>
      tasks.filter((t) => t.goalId === goalId && !t.archivedAt).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const goalLines = (g, indent) => {
      const ms = milestonesByGoal.get(g.id) ?? [];
      const done = ms.filter((m) => m.achievedAt != null).length;
      const progress = ms.length === 0 ? 'No milestones set' : `${done} of ${ms.length} milestones achieved`;
      const out = [`${indent}- ${mdText(g.title)} (${g.lifecycle}) — ${progress}`];
      if (g.successCriterion) out.push(`${indent}  - Success: ${mdText(g.successCriterion)}`);
      const plan=plans.goals.get(g.id);if(plan?.date)out.push(`${indent}  - Expected: ${plan.date}${plan.from==='children'?` (computed from ${plan.count} project${plan.count===1?'':'s'})`:''}`);if(g.deadline)out.push(`${indent}  - Deadline: ${g.deadline}`);if(g.startDate)out.push(`${indent}  - Start: ${g.startDate}`);
      for (const t of directTasks(g.id)) out.push(`${indent}  - Linked task: ${mdText(t.title)} (${STATUS_LABEL[t.status] ?? t.status})`);
      return out;
    };
    const topLevel = goals.filter((g) => g.parentId == null && !g.archivedAt).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const archivedGoals = goals.filter((g) => g.archivedAt != null).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    lines.push('## Goals', '');
    const rendered = new Set();
    for (const g of topLevel) {
      rendered.add(g.id);
      lines.push(...goalLines(g, ''));
      for (const sub of goals.filter((x) => x.parentId === g.id && !x.archivedAt).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
        rendered.add(sub.id);
        lines.push(...goalLines(sub, '  '));
      }
    }
    // A live subgoal whose parent is archived is still live — archiving
    // a parent does not cascade (contracts §5.1) — and neither is a goal
    // with a dangling parent. Both would otherwise vanish from the
    // export with no warning. List whatever is left, flat, under its
    // own heading instead of dropping it.
    const others = goals.filter((g) => !g.archivedAt && !rendered.has(g.id)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    if (others.length) {
      lines.push('### Other goals', '');
      for (const g of others) lines.push(...goalLines(g, ''));
    }
    if (archivedGoals.length) {
      lines.push('### Archived goals', '');
      for (const g of archivedGoals) lines.push(...goalLines(g, ''));
    }
    lines.push('');
  }
  const personal = projectTasks('');
  if (personal.length) {
    lines.push('## Personal', '');
    for (const t of personal) lines.push(...taskLines(t, '', undefined, showActor,effectiveGoalForTask(t,projects,goals).goal,tasks));
    lines.push('');
  }
  if (archived.length) {
    lines.push('## Archived', '');
    for (const t of [...archived].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) lines.push(...taskLines(t, '', projects.find((x) => x.id === t.projectId), showActor,effectiveGoalForTask(t,projects,goals).goal,tasks));
    lines.push('');
  }
  return lines.join('\n');
}
