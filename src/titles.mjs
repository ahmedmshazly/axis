import {COPY} from './copy.mjs';
// D-127 (audit item 2): every route carries its own document.title.
// Before this, all nine routes reported the shell's static title
// ("axis. Work with direction"), so a browser tab, a history entry or a
// bookmark could not tell Board from Inbox, and a screen reader announced
// the same page name on every navigation.
//
// Pure on purpose: the mapping is data, so it is unit-testable without a
// DOM, and the project route can name the project itself.

const NAMES = {
  board: 'Board',
  inbox: 'Inbox',
  decisions: 'Decisions',
  tower: COPY.entity.agentActivity,
  task: 'Task',
  focus: 'Focus',
  projects: 'Projects',
  goals: 'Goals',
  archive: 'Archive',
  settings: 'Settings',
  account: 'Account',
  admin: 'Admin',
  ui: 'UI harness',
};

const BRAND = 'axis.';

/** @param {string} pathname @param {{id:string,name:string}[]|undefined} projects @param {{id:string,title:string}[]=} goals @param {{id:string,title:string}[]=} tasks @param {string=} search */
export function routeContext(pathname, projects, goals, tasks, search = '') {
  const parts = String(pathname || '/').split('/').filter(Boolean);
  const first = parts[0] || 'board';
  if (first === 'board' && new URLSearchParams(search).get('view') === 'matrix') return 'Matrix';
  if (first === 'projects' && parts[1]) {
    const list = Array.isArray(projects) ? projects : [];
    const project = list.find((p) => p && p.id === parts[1]);
    const name = project && project.name ? project.name : 'Project';
    return name;
  }
  // Slice 5.3: the goal detail route names the goal itself, like the
  // project route does. An unknown id falls back to 'Goal', never the
  // board title.
  if (first === 'goals' && parts[1]) {
    const list = Array.isArray(goals) ? goals : [];
    const goal = list.find((g) => g && g.id === parts[1]);
    const name = goal && goal.title ? goal.title : 'Goal';
    return name;
  }
  if (first === 'task' && parts[1]) {
    const task = (Array.isArray(tasks) ? tasks : []).find(t => t?.id === parts[1]);
    return task?.title || 'Task';
  }
  return Object.hasOwn(NAMES, first) ? NAMES[/** @type {keyof typeof NAMES} */ (first)] : NAMES.board;
}

/** @param {string} pathname @param {{id:string,name:string}[]|undefined} projects @param {{id:string,title:string}[]=} goals @param {{id:string,title:string}[]=} tasks @param {string=} search */
export function routeTitle(pathname, projects, goals, tasks, search = '') {
  return `${routeContext(pathname, projects, goals, tasks, search)} · ${BRAND}`;
}
