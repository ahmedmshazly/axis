// Fetch a page's code before the click lands (item 4 of the depth pass).
//
// Inbox, Archive, Account and Admin are separate chunks. Without this, the
// first visit to one of them shows the route placeholder for as long as the
// chunk takes to arrive. Hovering or focusing the nav item starts the same
// import React.lazy will ask for, so the common path renders the page with no
// placeholder at all. The placeholder still covers a cold URL, a keyboard
// jump, or a slow line.
//
// The specifiers here must match App.tsx exactly: the same request is what
// makes this reuse the chunk instead of downloading a second copy.
const loaders: Record<string, () => Promise<unknown>> = {
  inbox: () => import('./features/inbox/InboxView.js'),
  archive: () => import('./features/archive/ArchiveView.js'),
  account: () => import('./features/account/AccountView.js'),
  admin: () => import('./features/admin/AdminView.js'),
  // Slice 5.3: the Goals chunk (overview + detail placeholder + form).
  goals: () => import('./features/goals/GoalsView.js'),
};

const started = new Set<string>();

export function prefetchRoute(to: string) {
  const key = to.replace(/^\//, '').split('/')[0] ?? '';
  const load = loaders[key];
  if (!load || started.has(key)) return;
  started.add(key);
  // A failed prefetch is not an error: the click will try again through
  // React.lazy, and the placeholder covers it.
  void load().catch(() => started.delete(key));
}
