// The owners migration: what it proposes, what it refuses, and what it will
// never write. Pure functions only, so the dry run and the apply cannot drift.
//
// The rule the whole thing rests on: nothing is inferred from a description, a
// project or a date. The only signal is the name in the title, because that is
// the one place somebody already said who the work is for. A title with no
// recognised name produces NO proposal — an unassigned task is an honest state
// now that the board has a lane for it, and a wrong owner is worse.

/** The prefixes the census found on his board, and what each one means. */
export const PREFIXES = [
  { pattern: /^\s*ahmed\s+decision\s*:/i, owners: [{ kind: 'person', name: 'Ahmed' }], actor: 'me', note: 'Ahmed has to decide this' },
  { pattern: /^\s*muse\s*:/i, owners: [{ kind: 'agent', name: 'Muse' }], actor: 'agent', note: 'Muse does this' },
  { pattern: /^\s*ahmed\s*:/i, owners: [{ kind: 'person', name: 'Ahmed' }], actor: 'me', note: 'Ahmed does this' },
];

/** The prefix a title carries, or null. Order matters: "Ahmed decision:" first. */
export function matchPrefix(title) {
  for (const prefix of PREFIXES) if (prefix.pattern.test(title ?? '')) return prefix;
  return null;
}

/**
 * Proposals for a whole workspace. Never mutates its input, never invents an
 * owner, and never proposes anything for an entity that already has one — a
 * value somebody set is not the migration's to overwrite.
 */
export function proposeOwners(workspace) {
  const proposals = [];
  const ambiguous = [];
  const alreadySet = [];
  const seen = new Set();
  for (const task of workspace.tasks ?? []) {
    if (seen.has(task.id)) throw new Error(`duplicate task id: ${task.id}`);
    seen.add(task.id);
    if (task.owners?.length) {
      alreadySet.push({ id: task.id, title: task.title });
      continue;
    }
    const prefix = matchPrefix(task.title);
    if (!prefix) {
      ambiguous.push({ id: task.id, title: task.title });
      continue;
    }
    proposals.push({ id: task.id, title: task.title, owners: prefix.owners, actor: prefix.actor, note: prefix.note });
  }
  const projects = (workspace.projects ?? []).map((project) => {
    if (project.owners?.length) return { id: project.id, name: project.name, skipped: 'already has owners' };
    const names = new Set();
    const actors = new Set();
    for (const task of workspace.tasks ?? []) {
      if (task.projectId !== project.id) continue;
      const prefix = matchPrefix(task.title);
      if (!prefix) continue;
      for (const owner of prefix.owners) names.add(`${owner.kind}:${owner.name}`);
      actors.add(prefix.actor);
    }
    if (names.size === 0) return { id: project.id, name: project.name, skipped: 'no task names an owner' };
    if (names.size > 1) return { id: project.id, name: project.name, skipped: `tasks disagree (${[...names].join(', ')})` };
    const [kind, name] = [...names][0].split(':');
    return { id: project.id, name: project.name, owners: [{ kind, name }], actor: actors.size === 1 ? [...actors][0] : null };
  });
  return { proposals, ambiguous, alreadySet, projects };
}

/** The dry run's report, as lines: census, proposals, refusals, write count. */
export function censusReport(workspace, { ambiguousSample = 40 } = {}) {
  const { proposals, ambiguous, alreadySet, projects } = proposeOwners(workspace);
  const tasks = workspace.tasks ?? [];
  const active = tasks.filter((t) => !t.archivedAt).length;
  const counts = {};
  for (const task of tasks) {
    const prefix = matchPrefix(task.title);
    const key = prefix ? prefix.note : 'no prefix';
    counts[key] = (counts[key] ?? 0) + 1;
  }
  const lines = [
    `tasks ${tasks.length} (${active} active, ${tasks.length - active} archived) · projects ${(workspace.projects ?? []).length} · goals ${(workspace.goals ?? []).length} · milestones ${(workspace.milestones ?? []).length}`,
    '',
    'census by title prefix:',
    ...Object.entries(counts).map(([k, v]) => `  ${k}: ${v}`),
    '',
    `proposals: ${proposals.length} task${proposals.length === 1 ? '' : 's'}`,
    ...proposals.slice(0, 20).map((p) => `  ${p.id}  ${p.title}  ->  ${p.owners.map((o) => `${o.name} (${o.kind})`).join(', ')}`),
    proposals.length > 20 ? `  … ${proposals.length - 20} more` : '',
    '',
    `ambiguous (left unassigned on purpose): ${ambiguous.length}`,
    ...ambiguous.slice(0, ambiguousSample).map((a) => `  ${a.id}  ${a.title}`),
    ambiguous.length > ambiguousSample ? `  … ${ambiguous.length - ambiguousSample} more` : '',
    '',
    `already owned (never overwritten): ${alreadySet.length}`,
    '',
    'projects:',
    ...projects.map((p) => `  ${p.name}  ${p.skipped ? `skipped: ${p.skipped}` : `-> ${p.owners.map((o) => o.name).join(', ')}${p.actor ? ` (actor ${p.actor})` : ''}`}`),
    '',
    `projected writes: 1 patch carrying ${proposals.length + projects.filter((p) => p.owners).length} entities`,
  ];
  return { lines: lines.filter((l) => l !== ''), proposals, ambiguous, alreadySet, projects };
}
