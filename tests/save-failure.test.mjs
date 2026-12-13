// Plain words for a failed save: the classifier decides which of the eight
// failure kinds an error is, and every kind must answer three questions a
// person actually asks: what happened, is my work still here, what do I do.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAFT_FAILURE,
  PENDING_DRAFT_KEY,
  SAVE_FAILURE_KINDS,
  classifySaveFailure,
  clearDraft,
  describeSaveFailure,
  readDraft,
  rememberDraft,
  sameWorkspace,
} from '../src/save-failure.mjs';

function httpError(message, status) {
  const e = new Error(message);
  e.status = status;
  return e;
}

test('classifySaveFailure: a status beats the message text', () => {
  assert.equal(classifySaveFailure(httpError('Cloud request failed', 401)), 'session');
  assert.equal(classifySaveFailure(httpError('Cloud request failed', 403)), 'session');
  assert.equal(classifySaveFailure(httpError('Cloud request failed', 409)), 'conflict');
  assert.equal(classifySaveFailure(httpError('Cloud request failed', 429)), 'limit');
  assert.equal(classifySaveFailure(httpError('Cloud request failed', 500)), 'server');
  assert.equal(classifySaveFailure(httpError('Cloud request failed', 503)), 'server');
});

// Slice 5.2: the server's `client-outdated` code is a 409, so the code
// must win over the generic 409 → conflict rule — and the copy must say
// to reload, not to retype the change.
test('classifySaveFailure: client-outdated is its own kind, not a conflict', () => {
  const byCode = httpError('Workspace changed in another session.', 409);
  byCode.code = 'client-outdated';
  assert.equal(classifySaveFailure(byCode), 'outdated');
  const byMessage = httpError('This version of Axis is out of date. Reload to update.', 409);
  assert.equal(classifySaveFailure(byMessage), 'outdated');
  const failure = describeSaveFailure(byCode);
  assert.equal(failure.kind, 'outdated');
  assert.equal(failure.action, 'reload');
  assert.ok(/reload/i.test(failure.body), failure.body);
  assert.ok(/check whether your change needs to be restored/i.test(failure.body), failure.body);
  // The message fallback only applies to a 409: the same words on a
  // 500 are a server failure, not an outdated client.
  assert.equal(classifySaveFailure(httpError('Data is out of date on the server.', 500)), 'server');
});

test('classifySaveFailure: a dropped connection reads as offline', () => {
  assert.equal(classifySaveFailure(new TypeError('Failed to fetch')), 'offline');
  assert.equal(classifySaveFailure(new TypeError('NetworkError when attempting to fetch resource.')), 'offline');
  assert.equal(classifySaveFailure(new Error('The Internet connection appears to be offline.')), 'offline');
});

test('classifySaveFailure: a full browser is its own kind, not a server error', () => {
  const quota = new Error('The quota has been exceeded.');
  quota.name = 'QuotaExceededError';
  assert.equal(classifySaveFailure(quota), 'storage');
  assert.equal(classifySaveFailure(new Error('Setting the value exceeded the storage quota.')), 'storage');
});

test('classifySaveFailure: a lost session is recognised without a status', () => {
  assert.equal(classifySaveFailure(new Error('Not signed in')), 'session');
  assert.equal(classifySaveFailure(new Error('Your session has ended. Sign in again.')), 'session');
});

test('classifySaveFailure: a timed-out save reads as a server problem, not silence', () => {
  // Rank 1 (first-save): a PATCH that never answers is aborted by the
  // saver's timeout. The banner must name it as a save that did not land,
  // with the change still here and a retry — never silence, never a raw
  // abort message.
  const timeout = new Error('The operation timed out.');
  timeout.name = 'TimeoutError';
  assert.equal(classifySaveFailure(timeout), 'server');
  const aborted = new Error('The operation was aborted.');
  aborted.name = 'AbortError';
  assert.equal(classifySaveFailure(aborted), 'server');
  const failure = describeSaveFailure(timeout);
  assert.equal(failure.title, 'That did not save');
  assert.equal(failure.action, 'retry');
  assert.ok(/still on this screen/i.test(failure.body), failure.body);
  assert.ok(!/timed out|abort/i.test(failure.title + failure.body), 'banner must not leak the abort wording');
});

test('classifySaveFailure: an unrecognised error falls back to unknown, never to silence', () => {
  assert.equal(classifySaveFailure(new Error('something odd')), 'unknown');
  assert.equal(classifySaveFailure(undefined), 'unknown');
  assert.equal(classifySaveFailure('a bare string'), 'unknown');
});

test('describeSaveFailure: every kind says the work is still here and offers one action', () => {
  const samples = [
    new TypeError('Failed to fetch'),
    httpError('nope', 401),
    httpError('nope', 409),
    httpError('nope', 429),
    httpError('nope', 500),
    // Slice 5.2: the server's client-outdated 409 is its own kind, with
    // its own copy — it must not collapse into the generic conflict kind.
    (() => {
      const e = httpError('This version of Axis is out of date. Reload to update, then try again. Nothing was lost.', 409);
      e.code = 'client-outdated';
      return e;
    })(),
    // A suspended account is its own kind: telling someone to sign in again
    // cannot fix it, so it must not collapse into the session copy.
    (() => {
      const e = httpError('This account has been suspended.', 403);
      e.code = 'account-disabled';
      return e;
    })(),
    (() => {
      const e = new Error('quota');
      e.name = 'QuotaExceededError';
      return e;
    })(),
    new Error('something odd'),
  ];
  const seen = new Set();
  for (const error of samples) {
    const failure = describeSaveFailure(error);
    seen.add(failure.kind);
    assert.ok(SAVE_FAILURE_KINDS.includes(failure.kind), `unknown kind ${failure.kind}`);
    assert.ok(failure.title.length > 3, `${failure.kind} has no title`);
    assert.ok(failure.body.length > 20, `${failure.kind} has no body`);
    assert.ok(failure.actionLabel.length > 1, `${failure.kind} has no action label`);
    const words = `${failure.title} ${failure.body}`.toLowerCase();
    assert.ok(words.includes('your change'), `${failure.kind} never mentions the work`);
    assert.ok(
      /still on this screen|could not be kept|no room left for it/.test(words),
      `${failure.kind} does not say what happened to the work: ${failure.body}`,
    );
    assert.ok(!/\u2014/.test(failure.title + failure.body), `${failure.kind} contains an em dash`);
    assert.ok(
      !/persist|synchroni[sz]|quota|exception|payload|http \d|undefined/i.test(failure.title + failure.body),
      `${failure.kind} uses jargon: ${failure.title} ${failure.body}`,
    );
  }
  assert.equal(seen.size, SAVE_FAILURE_KINDS.length);
});

test('the conflict banner offers the copy back instead of telling a person to lose it', () => {
  const failure = describeSaveFailure(httpError('nope', 409));
  assert.equal(failure.kind, 'conflict');
  // The app keeps a device copy on a 409, so the words must not send someone
  // to retype the change by hand while the copy sits there unmentioned.
  assert.ok(/a copy is kept on this device/i.test(failure.body), failure.body);
  assert.ok(/put it back/i.test(failure.body), failure.body);
  assert.ok(!/make this change again/i.test(failure.body), failure.body);
});

test('describeSaveFailure: no promise of a copy when the copy could not be written', () => {
  const failed = (status) => {
    const e = httpError('nope', status);
    e.draftSaved = false;
    return e;
  };
  for (const status of [401, 409]) {
    const failure = describeSaveFailure(failed(status));
    assert.ok(failure.body.includes('no room to keep a copy'), `${failure.kind} still promises a copy: ${failure.body}`);
    assert.ok(!/a copy is kept/i.test(failure.body), `${failure.kind} contradicts itself: ${failure.body}`);
    assert.ok(/still on this screen/.test(failure.title), `${failure.kind} title must still reassure`);
  }
  const kept = httpError('nope', 401);
  kept.draftSaved = true;
  assert.ok(/a copy is kept on this device/i.test(describeSaveFailure(kept).body));
});

test('describeSaveFailure: each action maps to something the person can actually do', () => {
  const actions = new Set(SAVE_FAILURE_KINDS.map((kind) => describeSaveFailure({ status: kind === 'server' ? 500 : undefined, message: kind === 'offline' ? 'Failed to fetch' : '' }).action));
  for (const action of actions) {
    assert.ok(['retry', 'reload', 'export', 'signin', 'none'].includes(action), `unknown action ${action}`);
  }
  assert.equal(describeSaveFailure(httpError('x', 409)).action, 'reload');
  assert.equal(describeSaveFailure(httpError('x', 401)).action, 'signin');
  assert.equal(describeSaveFailure(httpError('x', 500)).action, 'retry');
});

// A small stand-in for the browser store: the module talks to `localStorage`
// directly, and these tests run in node.
function withStore(run) {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
  try {
    run(map);
  } finally {
    delete globalThis.localStorage;
  }
}

test('the copy of an unsaved change survives a reload', () => {
  withStore((map) => {
    const workspace = { schemaVersion: 1, tasks: [{ id: 't1', title: 'Ship it' }], projects: [] };
    assert.equal(readDraft(), null);
    assert.equal(rememberDraft(workspace, 1234), true);
    assert.ok(map.has(PENDING_DRAFT_KEY));
    const draft = readDraft();
    assert.equal(draft.at, 1234);
    assert.deepEqual(draft.workspace, workspace);
    clearDraft();
    assert.equal(readDraft(), null);
  });
});

test('a browser that cannot store the copy says so instead of throwing', () => {
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  try {
    assert.equal(rememberDraft({ tasks: [], projects: [] }), false);
    assert.equal(readDraft(), null);
    clearDraft();
  } finally {
    delete globalThis.localStorage;
  }
});

test('a damaged copy is ignored, not shown as a change', () => {
  withStore((map) => {
    map.set(PENDING_DRAFT_KEY, '{not json');
    assert.equal(readDraft(), null);
    map.set(PENDING_DRAFT_KEY, JSON.stringify({ at: 1 }));
    assert.equal(readDraft(), null);
  });
});

test('sameWorkspace: key order does not decide it, content does', () => {
  const a = { tasks: [{ id: 't1', title: 'Ship' }], settings: { doneAgeDays: 30 } };
  const b = { settings: { doneAgeDays: 30 }, tasks: [{ title: 'Ship', id: 't1' }] };
  assert.equal(sameWorkspace(a, b), true);
  assert.equal(sameWorkspace(a, { ...b, settings: { doneAgeDays: 7 } }), false);
  assert.equal(sameWorkspace(a, null), false);
});

test('the draft banner says what happened, keeps the choice, and has no em dash', () => {
  assert.equal(DRAFT_FAILURE.action, 'restore');
  assert.ok(DRAFT_FAILURE.body.includes('still on this device'));
  assert.ok(/discard the copy/i.test(DRAFT_FAILURE.body), 'the body must say what discarding does');
  assert.ok(!/\u2014/.test(DRAFT_FAILURE.title + DRAFT_FAILURE.body));
  assert.ok(!/persist|synchroni[sz]|quota|exception|payload|http \d/i.test(DRAFT_FAILURE.title + DRAFT_FAILURE.body));
});

test('describeSaveFailure: a suspended account is not a session that ended', () => {
  const suspended = describeSaveFailure({ status: 403, code: 'account-disabled', message: 'This account has been suspended.' });
  assert.equal(suspended.kind, 'suspended');
  assert.equal(suspended.action, 'signout');
  assert.equal(suspended.actionLabel, 'Sign out');
  assert.match(suspended.body, /suspended/);
  assert.match(suspended.body, /signing in again will not fix this/);
  assert.doesNotMatch(suspended.body, /sign-in ended/i);
  // A plain 403 with no code is still the session rule, not suspension.
  assert.equal(describeSaveFailure({ status: 403, message: 'Forbidden' }).kind, 'session');
  assert.equal(describeSaveFailure({ status: 401, message: 'Invalid or revoked session' }).kind, 'session');
});
