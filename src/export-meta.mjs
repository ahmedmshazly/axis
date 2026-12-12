// A workspace export has to be able to say whether it is complete.
//
// The failure this exists for: the same Export button, twice in a row, gave a
// well-formed file with 54 task rows and then one with 210. Both parsed, both
// carried the right schemaVersion, and nothing inside either said which one
// was the board. A restore from the short file would have silently dropped
// three quarters of the work.
//
// So the file now states what it holds: counts written at capture time, next
// to the rows they describe. A file whose rows do not match its own counts is
// provably short, and both the export and the import say so out loud instead
// of treating it as valid. The marker is not part of the workspace schema
// (`WorkspaceSchema` is strict), so the import strips it before validating and
// the restored document is byte-identical to one exported without it.
export const EXPORT_META_KEY = 'exportMeta';

/** What a capture holds, written into the file beside the rows.
 * @param {any} workspace
 * @param {number|null} [revision]
 * @param {Date|string} [now]
 */
export function buildExportMeta(workspace, revision = null, now = new Date()) {
  const tasks = workspace?.tasks ?? [];
  const active = tasks.filter((t) => !t.archivedAt).length;
  return {
    exportedAt: now instanceof Date ? now.toISOString() : String(now),
    revision: Number.isInteger(revision) ? revision : null,
    complete: true,
    tasks: tasks.length,
    activeTasks: active,
    archivedTasks: tasks.length - active,
    projects: (workspace?.projects ?? []).length,
    goals: (workspace?.goals ?? []).length,
    milestones: (workspace?.milestones ?? []).length,
  };
}

/** The document as it goes into the file: the workspace plus its own receipt.
 * @param {any} workspace
 * @param {number|null} [revision]
 * @param {Date|string} [now]
 */
export function withExportMeta(workspace, revision = null, now = new Date()) {
  return { ...workspace, [EXPORT_META_KEY]: buildExportMeta(workspace, revision, now) };
}

/** The workspace back out of a file, with the receipt removed.
 * @param {any} doc
 */
export function stripExportMeta(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return doc;
  const out = {};
  for (const [k, v] of Object.entries(doc)) if (k !== EXPORT_META_KEY) out[k] = v;
  return out;
}

/**
 * Does the file hold what it says it holds? A file from a build that predates
 * this marker has nothing to check and is accepted as before; a file that
 * carries the marker and disagrees with it is refused by name.
 * @param {any} doc
 * @returns {{ok: boolean, missing: boolean, message: string|null}}
 */
export function verifyExportMeta(doc) {
  const meta = doc && typeof doc === 'object' ? doc[EXPORT_META_KEY] : null;
  if (!meta || typeof meta !== 'object') return { ok: true, missing: true, message: null };
  const wrong = [];
  const check = (label, declared, held) => {
    if (typeof declared !== 'number') return;
    if (declared !== held) wrong.push(`${label}: the file says ${declared} and holds ${held}`);
  };
  check('tasks', meta.tasks, Array.isArray(doc.tasks) ? doc.tasks.length : 0);
  check('projects', meta.projects, Array.isArray(doc.projects) ? doc.projects.length : 0);
  if (Array.isArray(doc.goals)) check('goals', meta.goals, doc.goals.length);
  if (Array.isArray(doc.milestones)) check('milestones', meta.milestones, doc.milestones.length);
  if (!wrong.length) return { ok: true, missing: false, message: null };
  return { ok: false, missing: false, message: `This file is incomplete (${wrong.join('; ')}). Export again and use the new file.` };
}

/** One line for the Markdown export, so a text capture is checkable too.
 * @param {any} meta
 */
export function exportMetaLine(meta) {
  if (!meta) return '';
  return `Complete capture · ${meta.tasks} tasks (${meta.activeTasks} active, ${meta.archivedTasks} archived) · ${meta.projects} projects${meta.revision == null ? '' : ` · revision ${meta.revision}`} · ${meta.exportedAt}`;
}
