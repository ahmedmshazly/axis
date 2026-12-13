// Project templates (Phase 5, §14): small starting points a new account
// can apply from the first-run panel or the Projects view. Same shape
// discipline as `fixtureWorkspace` in `src/domain.mjs` — neutral fictional
// content only, `example.com` links only, built with the `project()` /
// `task()` factories so every template validates against the shared schema.
//
// Each template is a pure `build()` returning `{ project, tasks }` with
// FRESH ids on every call (via `uid()`), so applying the same template
// twice creates two distinct projects, never an id collision. Applying is
// the caller's job and goes through the normal `commit` path (undoable,
// validated — never a raw write); this module only builds the data.
//
// The module is loaded LAZILY (dynamic import from the template picker),
// never eagerly on board paint — template content must not cost
// first-paint bytes (D-32/D-35).
import { dateOffset, project as makeProject, task as makeTask, uid } from './domain.mjs';

/** @typedef {import('./schema.js').Project} Project */
/** @typedef {import('./schema.js').Task} Task */
/** @typedef {{ id: string, name: string, description: string, taskCount: number, build: () => { project: Project, tasks: Task[] } }} Template */

function sectionId(projectId, slug) {
  return `${projectId}-${slug}`;
}

/** @param {Project} p @param {Array<[string, string, string, number | null, boolean | null, boolean | null]>} rows @returns {Task[]} */
function templateTasks(p, rows) {
  return rows.map(([title, sectionSlug, status, dueOffset, important, urgent], i) =>
    makeTask({
      id: uid(),
      title,
      projectId: p.id,
      sectionId: sectionId(p.id, sectionSlug),
      status,
      important,
      urgent,
      due: dueOffset === null ? '' : dateOffset(dueOffset),
      order: (i + 1) * 1024,
      inbox: false,
    }),
  );
}

export const TEMPLATES = [
  {
    id: 'weekly-review',
    name: 'Weekly review',
    taskCount: 4,
    description: 'A short weekly check-in: what got done, what is stuck, what is next.',
    build() {
      const p = makeProject({
        id: uid(),
        name: 'Weekly Review',
        color: 'violet',
        description: 'A short weekly check-in: what got done, what is stuck, what is next.',
        sections: [],
        links: [{ id: uid(), title: 'Example review guide', url: 'https://example.com/weekly-review' }],
      });
      p.sections = [{ id: sectionId(p.id, 'review'), name: 'Review' }];
      const tasks = templateTasks(p, [
        ['List what got done this week', 'review', 'todo', 0, null, null],
        ['Note what is stuck and why', 'review', 'todo', 1, null, null],
        ['Choose the three priorities for next week', 'review', 'todo', 4, true, null],
        ['Clear the inbox to zero', 'review', 'backlog', null, null, null],
      ]);
      return { project: p, tasks };
    },
  },
  {
    id: 'job-applications',
    name: 'Job applications',
    taskCount: 5,
    description: 'Track applications from first look to offer.',
    build() {
      const p = makeProject({
        id: uid(),
        name: 'Job Applications',
        color: 'blue',
        description: 'Track applications from first look to offer.',
        sections: [],
        links: [{ id: uid(), title: 'Example job board', url: 'https://example.com/jobs' }],
      });
      p.sections = [
        { id: sectionId(p.id, 'to-apply'), name: 'To apply' },
        { id: sectionId(p.id, 'applied'), name: 'Applied' },
        { id: sectionId(p.id, 'interviews'), name: 'Interviews' },
      ];
      const tasks = templateTasks(p, [
        ['Shortlist three roles to apply for', 'to-apply', 'todo', 2, null, null],
        ['Tailor the CV for the first role', 'to-apply', 'todo', 3, true, null],
        ['Draft a short cover note', 'to-apply', 'backlog', null, null, null],
        ['Follow up on the first application', 'applied', 'todo', 5, null, null],
        ['Prepare answers for common interview questions', 'interviews', 'backlog', null, null, null],
      ]);
      return { project: p, tasks };
    },
  },
  {
    id: 'study-plan',
    name: 'Study plan',
    taskCount: 4,
    description: 'A steady plan for learning one subject.',
    build() {
      const p = makeProject({
        id: uid(),
        name: 'Study Plan',
        color: 'mint',
        description: 'A steady plan for learning one subject.',
        sections: [],
        links: [{ id: uid(), title: 'Example study resources', url: 'https://example.com/study' }],
      });
      p.sections = [{ id: sectionId(p.id, 'this-week'), name: 'This week' }];
      const tasks = templateTasks(p, [
        ['Pick the topic for this week', 'this-week', 'todo', 0, null, null],
        ['Study for 30 minutes', 'this-week', 'todo', 1, null, null],
        ['Write a one-paragraph summary of what you learned', 'this-week', 'todo', 4, null, null],
        ['Review last week’s notes', 'this-week', 'todo', null, null, null],
      ]);
      return { project: p, tasks };
    },
  },
];
