// Plain words for a save that did not land.
//
// Every failure path in the app used to hand the raw adapter message to the
// banner ("Cloud request failed", "Failed to fetch"), which tells a person
// nothing about what happened to their work. This module turns an error into
// four things the banner can use: what happened, whether the change is kept,
// what the person can do next, and the label for that action.
//
// Two rules for the copy here:
//   - say what happened to their work ("your change is still on this screen")
//     before saying anything about the system;
//   - never use an em dash, and never use a word a person would not say out
//     loud ("persistence", "sync failure", "quota").
//
// The action is a keyword the caller maps to a real handler:
//   retry   send the current workspace again
//   reload  reload the page (a newer copy exists elsewhere)
//   export  download the workspace first, then make room
//   signin  the session is gone, sign in again
//   none    nothing the person can do from here
export const SAVE_FAILURE_KINDS = ['offline', 'session', 'suspended', 'limit', 'conflict', 'outdated', 'storage', 'server', 'unknown'];

const COPY = {
  offline: {
    title: 'Your change is still on this screen',
    body: 'Axis could not reach the server. It will try again when the connection returns or you come back to this tab.',
    action: 'retry',
    actionLabel: 'Try now',
  },
  session: {
    title: 'Your change is still on this screen',
    body: 'Your sign-in ended, so it did not reach the server. A copy is kept on this device, and signing in again offers it back.',
    bodyNoCopy:
      'Your sign-in ended, so it did not reach the server, and this browser had no room to keep a copy.',
    action: 'signin',
    actionLabel: 'Sign in again',
  },
  // A suspended account is NOT a session that ended. Signing in again cannot
  // fix it, so the copy must not promise that it will; the one action that
  // helps is ending the session so the boot path can say what is true.
  suspended: {
    title: 'Your change is still on this screen',
    body: 'This account is suspended, so nothing can save. Your change is kept on this device, and signing in again will not fix this.',
    bodyNoCopy: 'This account is suspended, so nothing can save, and this browser had no room to keep a copy.',
    action: 'signout',
    actionLabel: 'Sign out',
  },
  limit: {
    title: 'Saves are paused for now',
    body: 'Your change is still on this screen. Axis will try again when the save limit resets.',
    action: 'retry',
    actionLabel: 'Try now',
  },
  conflict: {
    title: 'Your change is still on this screen',
    body: 'Another tab or device saved first, so it did not reach the server. A copy is kept on this device: reload to see the latest, then put it back.',
    bodyNoCopy:
      'Another tab or device saved first, so it did not reach the server, and this browser had no room to keep a copy.',
    action: 'reload',
    actionLabel: 'Reload',
  },
  // Slice 5.2: this version of Axis is too old for the goals already on
  // the server. The change is kept on this screen and nothing was lost
  // — the fix is to reload so the app updates, then try again.
  outdated: {
    title: 'This version of Axis is out of date',
    body: 'Your change is still on this screen. Reload to update, then check whether your change needs to be restored.',
    action: 'reload',
    actionLabel: 'Reload',
  },
  storage: {
    title: 'Your change could not be kept',
    body: 'This browser has no room left for it. Export your workspace first, then make room and try again.',
    action: 'export',
    actionLabel: 'Export',
  },
  server: {
    title: 'That did not save',
    body: 'Your change is still on this screen. The server had a problem, so try again in a moment.',
    action: 'retry',
    actionLabel: 'Try again',
  },
  unknown: {
    title: 'That did not save',
    body: 'Your change is still on this screen. Try again in a moment.',
    action: 'retry',
    actionLabel: 'Try again',
  },
};
function messageOf(error) {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && typeof error.message === 'string') return error.message;
  return String(error);
}

// A status is the most reliable signal when the server answered at all, so
// it is checked before the message text.
export function classifySaveFailure(error) {
  const message = messageOf(error);
  const name = error && typeof error === 'object' && typeof error.name === 'string' ? error.name : '';
  const status = error && typeof error === 'object' && typeof error.status === 'number' ? error.status : null;
  const code = error && typeof error === 'object' && typeof error.code === 'string' ? error.code : '';

  if (name === 'QuotaExceededError' || /quota|storage is full|out of space/i.test(message)) return 'storage';
  // First-save Rank 1: a save aborted by the saver's timeout. The request
  // was sent (or attempted) and no answer came back; the server-side words
  // ("the server had a problem, try again") are the least wrong reading.
  // It is neither claimed offline nor left as an unhelpful unknown.
  if (name === 'TimeoutError' || name === 'AbortError') return 'server';
  // Slice 5.2: the server's `client-outdated` code is a 409, so it must
  // be checked before the generic 409 → conflict rule below. The message
  // fallback only applies to a 409 — a future server message containing
  // "out of date" on any other status must not read as "reload".
  if (code === 'client-outdated' || (status === 409 && /out of date/i.test(message))) return 'outdated';
  // Suspension arrives as a 403 with its own code (the API maps
  // auth/user-disabled to `account-disabled`). Checked before the session
  // rule, which would otherwise tell a suspended person to sign in again.
  if (status === 403 && code === 'account-disabled') return 'suspended';
  if (status === 401 || status === 403) return 'session';
  if (status === 409) return 'conflict';
  if (status === 429) return 'limit';
  if (status !== null && status >= 500) return 'server';
  if (/failed to fetch|networkerror|network error|load failed|offline|err_internet|err_network|err_connection/i.test(message)) return 'offline';
  if (/unauthor|not signed in|sign in again|session (has )?ended|id token|token expired/i.test(message)) return 'session';
  if (/conflict|another device|revision/i.test(message)) return 'conflict';
  if (/too many|rate limit|daily (save|write) limit/i.test(message)) return 'limit';
  if (/cloud request failed|internal|unavailable|server error|\b5\d\d\b/i.test(message)) return 'server';
  return 'unknown';
}

export function describeSaveFailure(error) {
  const kind = classifySaveFailure(error);
  const copy = COPY[kind] ?? COPY.unknown;
  // A promise about a copy on this device is only kept if the write worked.
  // The adapter records that on the error before it rejects, so the copy can
  // stop claiming something that did not happen.
  const noCopy = error !== null && typeof error === 'object' && error.draftSaved === false;
  const { bodyNoCopy, ...rest } = copy;
  if (noCopy && ['session', 'suspended', 'conflict', 'outdated'].includes(kind)) {
    return { kind, ...rest, action: 'export', actionLabel: 'Export', body: (bodyNoCopy ?? 'Your change is still on this screen, but the browser could not keep a copy.') + ' Export before leaving this screen.' };
  }
  return { kind, ...rest, body: noCopy ? (bodyNoCopy ?? copy.body + ' The browser could not keep a recovery copy. Keep this tab open and export your workspace before leaving.') : copy.body };
}


// A change that has not reached the server is also kept on this device, so a
// reload, a closed tab or a sign-in that ended does not throw the work away.
// The cloud adapter writes this key when a save fails and removes it when one
// lands; the app offers the copy back on the next load.
export const PENDING_DRAFT_KEY = 'axis.pending-draft.v1';

// Legacy unscoped records are retained, never automatically attributed to a signed-in user.
export function draftKey(scope) {
  return scope ? `${PENDING_DRAFT_KEY}:${encodeURIComponent(scope)}` : PENDING_DRAFT_KEY;
}

export function rememberDraft(workspace, at = Date.now(), scope) {
  try {
    localStorage.setItem(draftKey(scope), JSON.stringify({ at, workspace }));
    return true;
  } catch {
    // A full browser is one of the failures this copy is for. The banner
    // already says to export, so there is nothing else to do here.
    return false;
  }
}

export function readDraft(scope) {
  try {
    const raw = localStorage.getItem(draftKey(scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.workspace || !Array.isArray(parsed.workspace.tasks) || !Array.isArray(parsed.workspace.projects)) return null;
    return { at: typeof parsed.at === 'number' ? parsed.at : 0, workspace: parsed.workspace };
  } catch {
    return null;
  }
}

export function clearDraft(scope, expected) {
  try {
    if (expected !== undefined) {
      const current = readDraft(scope);
      if (!current || !sameWorkspace(current.workspace, expected)) return false;
    }
    localStorage.removeItem(draftKey(scope));
    return true;
  } catch {
    return false;
  }
}

// Key order must not decide whether two workspaces are "the same": one comes
// from this browser, the other from the server, and the two serialisers do
// not promise the same order. Compare a canonical form instead, so the app
// never offers a draft back that is not actually a different change.
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(value[k]))
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(value === undefined ? null : value);
}

export function sameWorkspace(a, b) {
  try {
    return canonical(a) === canonical(b);
  } catch {
    return false;
  }
}

// The banner shown on the next load when a copy was left behind. "Put it
// back" re-applies it and saves it; dismissing throws it away on purpose, and
// the body says so before the person clicks.
export const DRAFT_FAILURE = {
  kind: 'draft',
  title: 'A change did not reach the server',
  body: 'A saved recovery copy is still on this device. Put it back to keep it, or discard the copy. Restoring replaces the current workspace snapshot; export the current workspace first if needed.',
  action: 'restore',
  actionLabel: 'Put it back',
};
