// Markdown export (Slice 14, D-24). Pure functions: a workspace object in,
// a Markdown document out. The document mirrors the workspace — every
// project (with its sections), every task (with status, priority, due date,
// description, checklist and links), plus archived tasks in their own
// section — so a reader can check the export against the board line by line.
// JSON export is untouched; this is the second format D-10 requires.
import { QUADRANTS, STATUSES, quadrant, today } from './domain.mjs';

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

function taskMeta(t) {
  const parts = [STATUS_LABEL[t.status] ?? t.status, QUADRANT_LABEL[quadrant(t)] ?? 'Unclassified'];
  if (t.due) parts.push(`Due ${t.due}`);
  if (t.scheduled) parts.push(`Scheduled ${t.scheduled}`);
  if (t.pinned) parts.push('Pinned');
  if (t.waitingReason) parts.push(`Waiting: ${mdText(t.waitingReason)}`);
  return parts.join(' · ');
}

function taskLines(t, indent) {
  const lines = [`${indent}- [${t.status === 'done' ? 'x' : ' '}] ${mdText(t.title)} — ${taskMeta(t)}`];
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
  const active = tasks.filter((t) => !t.archivedAt);
  const archived = tasks.filter((t) => t.archivedAt);
  const lines = [
    '# Axis workspace export',
    '',
    `Exported ${date} · ${active.length} active task${active.length === 1 ? '' : 's'} · ${projects.length} project${projects.length === 1 ? '' : 's'}`,
    '',
  ];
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
      for (const t of inSection) lines.push(...taskLines(t, ''));
      lines.push('');
    }
    if (unsectioned.length) {
      if (sections.length) lines.push('### Unsectioned', '');
      for (const t of unsectioned) lines.push(...taskLines(t, ''));
      lines.push('');
    }
  }
  const personal = projectTasks('');
  if (personal.length) {
    lines.push('## Personal', '');
    for (const t of personal) lines.push(...taskLines(t, ''));
    lines.push('');
  }
  if (archived.length) {
    lines.push('## Archived', '');
    for (const t of [...archived].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) lines.push(...taskLines(t, ''));
    lines.push('');
  }
  return lines.join('\n');
}
