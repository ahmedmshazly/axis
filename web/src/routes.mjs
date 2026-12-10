// Single source of truth for the public site's routes and their head tags.
// web/scripts/prerender.mjs writes these into real HTML files at build time;
// web/scripts/check-seo.mjs fails the build if a page's own Seo call drifts
// from this table. Each page still calls Seo itself for client-side
// navigation, so the two must agree.

export const ROUTES = [
  { path: '/', title: 'Home', description: 'axis. turns a scattered day into one clear next step. Capture anything in seconds, sort it by what is important versus merely urgent, and focus on one thing, in a fast, calm tool that stays out of your way.' },
  { path: '/features', title: 'Features', description: 'What axis. does: capture, board, Eisenhower matrix, focus, projects, recurrence, search and export.' },
  { path: '/features/board', title: 'Board', description: 'The axis. board: one personal board with five columns, Backlog, To do, In progress, Waiting, Done.' },
  { path: '/features/matrix-focus', title: 'Matrix and Focus', description: 'Sort by important versus urgent in the Eisenhower matrix, then focus on one next action.' },
  { path: '/features/inbox', title: 'Inbox', description: 'Capture anything in seconds into the axis. Inbox, then promote it to the board when you decide.' },
  { path: '/features/projects', title: 'Projects', description: 'Projects group related tasks in axis., with sections inside each project.' },
  { path: '/features/recurrence', title: 'Recurrence', description: 'Recurring tasks in axis. spawn their next instance on schedule, daily, weekly or monthly, with an end date.' },
  { path: '/features/search', title: 'Search', description: 'Find any task or project in axis. with search and the command palette (Ctrl or Cmd K).' },
  { path: '/features/export', title: 'Export', description: 'Take your data out of axis. with Markdown and JSON export, in full, never gated behind payment.' },
  { path: '/features/sign-in', title: 'Sign in', description: 'Two ways into axis.: local mode with no account, or cloud mode with Google or email sign-in.' },
  { path: '/tour', title: 'Tour', description: 'A guided tour of axis.: capture, sort, focus. The loop, step by step, on a fictional example workspace.' },
  { path: '/demo', title: 'Interactive demo', description: 'Try axis. in your browser: a fictional workspace with example tasks, no account, no data leaves your browser.' },
  { path: '/solutions', title: 'Solutions', description: 'axis. for one person: solo work, freelancing, and study. The same calm board, shaped by what you are working on.' },
  { path: '/solutions/solo', title: 'For solo work', description: 'axis. for one person getting their own work done: capture, sort, focus.' },
  { path: '/solutions/freelancers', title: 'For freelancers', description: 'axis. for freelancers: one project per client, recurring work that spawns itself, and export for your records.' },
  { path: '/solutions/students', title: 'For students', description: 'axis. for students: coursework as projects, study as recurring tasks, and one clear next step.' },
  { path: '/pricing', title: 'Pricing', description: 'axis. pricing: free forever with no card, or Pro at $6 a month or $48 a year with a 14-day trial. Billing is not switched on yet, so nothing is charged today.' },
  { path: '/about', title: 'About', description: 'axis. is a personal task board built by one person, for their own day, and shaped by daily use.' },
  { path: '/getting-started', title: 'Getting started', description: 'Start with axis. in minutes: create an account, capture your first task, sort it, and focus on one next step.' },
  { path: '/faq', title: 'FAQ', description: 'Questions about axis., answered plainly, including what it does not do.' },
  { path: '/changelog', title: 'Changelog', description: 'What changed in axis., listed only as it actually shipped.' },
  { path: '/security', title: 'Security', description: 'How axis. protects your workspace: sign-in, per-account isolation, and export of your own data.' },
  { path: '/motion', title: 'Motion', description: 'The Axis motion language, on its own bench: every primitive and every state side by side, with the rules it follows and the frame times it measured.', noindex: true },
];
