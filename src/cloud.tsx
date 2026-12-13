import { AuthFrame } from './features/auth/AuthFrame.js';
import { verificationSeconds, mayResend, resetIsIndistinguishable, matchesSession } from './features/auth/auth-flow.mjs';
import { resolveTheme } from './theme.mjs';
// Cloud shell (Slice 7; auth rebuilt Slice 15). Typed conversion of
// `src/cloud.js` — same flows, same copy, same plain-language error
// mapping. Slice 15 adds the flows that did not exist yet (V-04/V-05):
// email verification (`sendEmailVerification`, required before multi-user),
// forgot-password / reset UI (`sendPasswordResetEmail`), and resend
// verification with a 60 s cooldown stated in text.
//
// The sign-in fields stay uncontrolled (`defaultValue` + form-read on
// submit): the 2026-12-09 device-browser bug was controlled inputs whose
// `value` React reverted, so typed text vanished. Do not "fix" this back
// to controlled inputs. The regression test types 12 characters into the
// email field and asserts all 12 are present (DESIGN_SYSTEM.md §3.38).
//
// Firebase error codes are NEVER shown raw: every message comes from
// `authMessage()` in `src/auth-messages.mjs` (unit-tested, no backend).
//
// Password rules: no policy is invented here (Phase 8, D-18). The only
// rule stated before the password field, on sign-up, is the Firebase
// default — "Password must be at least 6 characters." §3.38's "At least
// 8 characters" is conditional on a policy Phase 3/8 sets; stating 8
// while Firebase accepts 6 would be a false rule, so the honest
// pre-field rule is the 6-character default.
//
// Resend needs a signed-in user object, so it lives on the verification
// card (shown after sign-in / sign-up of an unverified email/password
// user), not as a footer link on the signed-out card.
//
// This module loads only in cloud mode (`src/main.tsx` dynamic import),
// so none of it is in the board's first-paint bundle.
import type { ComponentType } from 'react';
import type { Root } from 'react-dom/client';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  EmailAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  linkWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updatePassword,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import { normalizeWorkspace } from './domain.mjs';
import type { AxisProps } from './state/axis.js';
import type { AccountApi, AccountSession, AdminApi, GoalRepairEntry, Workspace } from './schema.js';
import { authMessage } from './auth-messages.mjs';
import { AppError } from './components/AppError.js';
import { clearDraft, rememberDraft } from './save-failure.mjs';
import { getAccount, startTrial, endTrial, revokeSessions, deleteAccount, getBillingStatus, startCheckout, openCustomerPortal } from './account-api.mjs';
import {
  getMe as adminGetMe,
  getOverview as adminGetOverview,
  listUsers as adminListUsers,
  getUser as adminGetUser,
  suspendUser as adminSuspendUser,
  restoreUser as adminRestoreUser,
  changePlan as adminChangePlan,
  deleteWorkspace as adminDeleteWorkspace,
  deleteAccount as adminDeleteAccount,
  exportWorkspace as adminExportWorkspace,
  listAudit as adminListAudit,
} from './admin-api.mjs';
import { Button, Field } from './components/ui/index.js';
// Slice 18 (D-41/D-48): the workspace diff is a pure module imported ONLY
// here — never by `src/state/axis.tsx` or anything in the entry chunk, so
// the delta machinery costs zero board first-paint bytes. `budgetNotice`
// builds the plain-language 429 toast from the `Retry-After` seconds.
import { deltaEntityCount, diffWorkspaces, isEmptyDelta } from './cloud-diff.mjs';
// Phase 7 review F1: the 409 rebase is three-way — this session's own
// delta (lastSynced → repaired pending) sent against the fresh
// revision — never a diff of the full pending snapshot against fresh,
// which reverted/resurrected the other session's edits and deletions.
// This module is lazy-loaded in cloud mode only, so importing the pure
// rebase module here costs zero board first-paint bytes.
import { losingCopy, rebaseOntoFresh, sameEntityCollisions } from './cloud-rebase.mjs';
import { budgetNotice } from './workspace-doc.mjs';

// A failed request keeps the server's own words for the console, and carries
// the status so the banner can say something true about what to do next
// (offline, signed out, changed elsewhere, server trouble) instead of showing
// one generic message for all of them.
function httpError(r: { status: number; json: any }, fallback: string) {
  const error = Error(r.json?.error || fallback) as Error & { status?: number; code?: string };
  error.status = r.status;
  if (typeof r.json?.code === 'string') error.code = r.json.code;
  return error;
}

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Resend cooldown (DESIGN_SYSTEM.md §3.38): 60 s, stated in text on the
// verification card and enforced on the button.
const RESEND_COOLDOWN_MS = 60_000;

export async function mountCloud(root: Root, App: ComponentType<AxisProps>) {
  if (Object.values(config).some((v) => !v)) throw Error('Missing Firebase client settings');
  // Durable local persistence, deliberately the getAuth default (Ahmed,
  // 2026-12-12: the session must "stay long time"): the login survives
  // reloads, tab close, and browser restart, for days/weeks, until
  // explicit sign-out, clearing site data, or token revocation. The
  // default hierarchy is IndexedDB, then localStorage, then
  // sessionStorage — first supported wins, and a session found in a
  // secondary store is moved to the primary. Do NOT call setPersistence
  // here: the previous browserSessionPersistence kept the session only
  // in the current tab's sessionStorage, so a fresh tab / reopened
  // browser landed back on the sign-in card; and pinning
  // browserLocalPersistence would fight the hierarchy on every boot
  // (moving the user between stores, which can sign out other tabs)
  // and drop the fallback if localStorage is blocked. Firebase
  // refreshes the ID token automatically from the stored refresh
  // token; there is no fixed expiry while that token stays valid.
  // Regression: tests/e2e/auth.spec.js "session persists across reload
  // and into a fresh tab".
  const auth = getAuth(initializeApp(config));

  // The auth shell honours the stored theme (same key the app uses) so the
  // v2 logomark variant matches the shell's colours; light is the default.
  // 'system' resolves against the OS here, as in the app (Slice 14).
  let storedTheme: string | null = null;
  try {
    storedTheme = localStorage.getItem('axis.theme');
  } catch {
    /* private mode: keep the default theme */
  }
  const authTheme = resolveTheme(storedTheme, window.matchMedia?.('(prefers-color-scheme: light)').matches ?? true);
  document.documentElement.dataset.theme = authTheme;
  const card = (title: string, text: string | null, children?: React.ReactNode) =>
    root.render(<AuthFrame title={title} text={text}>{children}</AuthFrame>);

  // Focus the error summary after a failed submit (§3.38: error announced,
  // focus moves to it). Only called on a fresh failure, never on an
  // ordinary re-render. The retry covers the concurrent root flushing the
  // render after the timeout fires.
  const focusError = () => {
    window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>('.auth-error');
      if (el) el.focus();
      else window.setTimeout(() => document.querySelector<HTMLElement>('.auth-error')?.focus(), 100);
    }, 50);
  };

  // Low-level fetch returning status + parsed body + headers, so the
  // cloud adapter can branch on 409/429 instead of throwing a bare
  // message. `request` below is the throwing wrapper the sign-in flow
  // keeps using for the initial GET.
  //
  // First-save Rank 1: every request here shares one 15 s deadline, token
  // fetch and network alike, so a call that never answers fails loudly
  // instead of holding the saver open forever (an in-flight batch with no
  // timeout swallows every later save with no banner). 15 s matches the
  // Polar client precedent (src/polar.mjs) and is far above normal latency.
  // A timeout rejects with a `TimeoutError`, which classifySaveFailure
  // maps to the server kind, so the banner is deliberate, not a fallback.
  // The last ID token is cached so the pagehide keepalive below can send
  // an authenticated request; without it the keepalive would only 401.
  const SAVE_REQUEST_TIMEOUT_MS = 15000;
  let lastIdToken: string | null = null;

  const requestRaw = async (user: User, method: string, path: string, body?: unknown, extraHeaders?: Record<string, string>) => {
    const signal = AbortSignal.timeout(SAVE_REQUEST_TIMEOUT_MS);
    const timedOut = new Promise<never>((_, reject) => {
      signal.addEventListener(
        'abort',
        () => {
          const error = new Error('Cloud request timed out') as Error & { name: string };
          error.name = 'TimeoutError';
          reject(error);
        },
        { once: true },
      );
    });
    const token = await Promise.race([user.getIdToken(), timedOut]);
    lastIdToken = token;
    const response = await fetch(path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...extraHeaders,
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal,
    });
    let json: any = null;
    try {
      json = await response.json();
    } catch {
      // Empty body: leave json null; callers check the status first.
    }
    return { status: response.status, json, headers: response.headers };
  };

  const request = async (user: User, method = 'GET', body?: unknown) => {
    const { status, json } = await requestRaw(user, method, '/api/v1/workspace', body);
    if (status < 200 || status >= 300) {
      // Phase 5 (D-84): the error `code` rides on the thrown error so the
      // sign-in flow can branch on it — 'account-disabled' gets the
      // dedicated suspended card below, not the generic one.
      const error = Error(json?.error || 'Cloud request failed') as Error & { code?: string; status?: number };
      if (json?.code) error.code = json.code;
      // The status rides along so the boot path can tell a session that
      // ended (401) from a server or connection problem. Without it every
      // failure looked the same and got the connection card.
      error.status = status;
      throw error;
    }
    return json;
  };

  // Slice 18 (D-40/D-41/D-48): the debounced, coalescing cloud saver.
  // `commit()` in `src/state/axis.tsx` applies every edit locally and
  // calls `save()`; this adapter owns the sync. One `save()` call does not
  // mean one request: edits are coalesced for 2 s (inside D-08's 2–5 s
  // window) and sent as a single PATCH of the diff between the last
  // server-acknowledged workspace and the latest local one. An edit made
  // while a batch is in flight is QUEUED into the next batch, never
  // refused (D-48 — the Slice 10/17 hold is retired). A `save()` promise
  // resolves when its batch is acknowledged — or, on a 429, when the
  // batch is queued for the reset time, with a `notice` carrying the
  // plain-language toast copy. It rejects only on an unrecoverable
  // failure (a 409 after one rebase, a 400, a network error); the batch
  // stays queued and the next edit re-flushes it, and the provider keeps
  // the local state. Honest limitation (D-48): if the user closes the tab
  // before a queued flush lands, the un-synced edits are lost — cloud
  // mode has no local persistence.
  class BudgetExceeded extends Error {
    retryAfterSeconds: number;
    constructor(retryAfterSeconds: number) {
      super('Daily save limit reached');
      this.retryAfterSeconds = retryAfterSeconds;
    }
  }

  const createCloudSaveAdapter = (user: User, initialRevision: number, initialWorkspace: Workspace, initialFirstRunSeen: boolean) => {
    let lastSynced: Workspace = initialWorkspace;
    let lastRevision = initialRevision;
    let pending: Workspace = initialWorkspace;
    let inFlight = false;
    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    let budgetBlockedUntil = 0;
    let firstRunSeenPosted = initialFirstRunSeen;
    // A save that went through a 409 rebase also carries
    // `syncedWorkspace` (what the server holds after the retry: fresh
    // doc + this session's delta) and `rebaseBase` (the repaired
    // pending snapshot the delta was computed from), so the provider
    // can adopt the other session's work into its live state instead
    // of reverting it on the next save (Phase 7 review F1).
    type SaveResult = {
      revision: number;
      notice?: { message: string; queued?: boolean; draftSaved?: boolean };
      // A same-entity collision kept the replaced version on this device.
      // The success path must not clear that copy just because the retry
      // landed: the copy IS the point.
      keepDraft?: boolean;
      repairs?: GoalRepairEntry[];
      syncedWorkspace?: Workspace;
      rebaseBase?: Workspace;
    };
    type Deferred = {
      resolve: (v: SaveResult) => void;
      reject: (e: unknown) => void;
    };
    let deferreds: Deferred[] = [];
    // The provider subscribes here so a background save that lands can clear
    // a banner that said the change did not save.
    const syncedListeners = new Set<() => void>();

    // D-47: mark seen once a first save lands (fire-and-forget — the
    // endpoint is idempotent, and a failed POST must never block a save).
    // Also called on panel dismiss, via the App prop below.
    const markFirstRunSeen = () => {
      if (firstRunSeenPosted) return;
      firstRunSeenPosted = true;
      requestRaw(user, 'POST', '/api/v1/workspace/first-run-seen', {}).then(r => { if (r.status < 200 || r.status >= 300) firstRunSeenPosted = false; }, () => { firstRunSeenPosted = false; });
    };

    const retryAfterOf = (r: { headers: Headers }) => {
      const v = Number(r.headers.get('Retry-After'));
      return Number.isFinite(v) && v > 0 ? Math.ceil(v) : 3600;
    };

    const resolveAll = (result: SaveResult) => {
      const ds = deferreds;
      deferreds = [];
      ds.forEach((d) => d.resolve(result));
    };
    const rejectAll = (error: unknown) => {
      const ds = deferreds;
      deferreds = [];
      ds.forEach((d) => d.reject(error));
    };

    const scheduleFlush = (delayMs: number) => {
      if (flushTimer !== null) clearTimeout(flushTimer);
      flushTimer = setTimeout(() => {
        flushTimer = null;
        flush();
      }, delayMs);
    };

    // Send one batch. `workspace` is the state being sent (captured at
    // flush time — NOT the live `pending`, which may already hold newer
    // edits). On 409, GET the fresh doc, rebase the pending changes onto
    // it, and retry once; a second 409 throws the existing conflict copy.
    // A 409 with code `client-outdated` is NOT a revision conflict — this
    // client is too old for the stored goal data — so it is thrown
    // straight away: no rebase, no retry, the banner tells the user to
    // reload (Slice 5.2, contracts §9.2.2).
    type BatchResult = {
      revision: number;
      keepDraft?: boolean;
      repairNotice?: string;
      repairs?: GoalRepairEntry[];
      syncedWorkspace?: Workspace;
      rebaseBase?: Workspace;
    };
    const sendBatch = async (changes: ReturnType<typeof diffWorkspaces>, baseRevision: number, workspace: Workspace, isRetry = false): Promise<BatchResult> => {
      // PUT fallback (D-41): a delta carrying more entities than the
      // snapshot itself is a full replace in delta clothing. Goals and
      // milestones count on both sides (Slice 5.2). NEVER on a rebase
      // retry (Phase 7 review F1): the retry's workspace is the merged
      // synced state, and PUTting any snapshot there would replace the
      // server doc wholesale — deleting whatever the other session
      // added that the snapshot does not carry. The retry is always a
      // PATCH of this session's own delta.
      if (!isRetry && deltaEntityCount(changes) > workspace.tasks.length + workspace.projects.length + (workspace.goals?.length || 0) + (workspace.milestones?.length || 0)) {
        const r = await requestRaw(user, 'PUT', '/api/v1/workspace', { workspace, revision: baseRevision });
        if (r.status === 200) return { revision: r.json.revision };
        if (r.status === 409 && r.json?.code === 'client-outdated') throw httpError(r, 'Cloud request failed');
        if (r.status === 409) return rebaseAndRetry();
        if (r.status === 429) throw new BudgetExceeded(retryAfterOf(r));
        throw httpError(r, 'Cloud request failed');
      }
      const r = await requestRaw(user, 'PATCH', '/api/v1/workspace', { baseRevision, changes }, { 'Idempotency-Key': crypto.randomUUID() });
      if (r.status === 200) return { revision: r.json.revision };
      if (r.status === 409 && r.json?.code === 'client-outdated') throw httpError(r, 'Cloud request failed');
      if (r.status === 409 && !isRetry) return rebaseAndRetry();
      if (r.status === 429) throw new BudgetExceeded(retryAfterOf(r));
      throw httpError(r, 'Cloud request failed');
    };

    const rebaseAndRetry = async (): Promise<BatchResult> => {
      const fresh = await requestRaw(user, 'GET', '/api/v1/workspace');
      if (fresh.status !== 200) throw httpError(fresh, 'Cloud request failed');
      // Three-way rebase (Phase 7 review F1, `src/cloud-rebase.mjs`):
      // the retry sends THIS session's delta — diff(lastSynced,
      // repairedPending) — against the fresh revision. Entities this
      // session never touched are absent from the delta, so edits and
      // deletions another session made to them survive; only a
      // same-entity concurrent edit is last-writer-wins. (The old code
      // diffed the full pending snapshot against fresh, which reverted
      // remote edits and resurrected remote deletions of tasks,
      // projects and settings.) `syncedWorkspace` — fresh + delta, what
      // the server holds once the retry lands — is ALWAYS set here, so
      // the flush anchor can never fall back to the stale snapshot and
      // a later PUT cannot delete remote additions. It also rides back
      // to the provider with `rebaseBase`, so the provider adopts the
      // other session's work into its live state; the `repairs` list
      // rides back too, or the provider's next save would resurrect a
      // goal deleted elsewhere.
      const rebased = rebaseOntoFresh(lastSynced, pending, fresh.json.workspace);
      // Same-entity collision: the other session changed an entity this one
      // also changed, and the retry below overwrites its version. Keep that
      // version in the device copy the save-failure path already uses, so it
      // survives a reload and the existing banner offers it back. Last save
      // still wins; the loser is kept, not silently dropped. No new screen.
      const collisions = sameEntityCollisions(lastSynced, rebased.delta, fresh.json.workspace);
      let collisionNotice: string | undefined;
      // The draft is written by every save(), so it is normally present here;
      // the losing copy is the more valuable one (the winner is on the
      // server), so it replaces it.
      let keptCollisionCopy = false;
      if (collisions.length > 0) {
        if (rememberDraft(losingCopy(pending, fresh.json.workspace, collisions), Date.now(), user.uid)) {
          keptCollisionCopy = true;
          collisionNotice =
            collisions.length === 1
              ? 'Another tab changed the same item, so this save replaced it. A copy of their version is kept on this device: reload to put it back.'
              : `Another tab changed ${collisions.length} of the same items, so this save replaced them. A copy of their versions is kept on this device: reload to put them back.`;
        }
      }
      const repairs = rebased.repairs.length > 0 ? rebased.repairs : undefined;
      let repairNotice: string | undefined;
      if (repairs) {
        // The toast counts links, not removals: deleting one goal with
        // one linked task removes two things but breaks one link. The
        // wording stays true for both directions — a goal deleted in
        // another session, and a link another session made to a goal
        // deleted in this one (strip-and-notify, see cloud-rebase).
        const linkCount = repairs.filter(
          (r) => r.kind === 'task-goal' || r.kind === 'task-milestone' || r.kind === 'project-goal',
        ).length;
        const droppedCount = repairs.length - linkCount;
        repairNotice =
          linkCount > 0
            ? `Removed ${linkCount} broken goal link${linkCount === 1 ? '' : 's'}. The goal no longer exists.`
            : `Removed ${droppedCount} item${droppedCount === 1 ? '' : 's'} linked to a goal that no longer exists.`;
      }
      // A collision notice is about work that was replaced, so it wins over
      // the repair notice when both happen in one rebase.
      if (collisionNotice) repairNotice = collisionNotice;
      pending = rebased.syncedWorkspace;
      lastSynced = fresh.json.workspace;
      lastRevision = fresh.json.revision;
      const adoption = { repairs, syncedWorkspace: rebased.syncedWorkspace, rebaseBase: rebased.repairedPending };
      // If the server already holds our changes (a lost response) the
      // delta is empty and there is nothing to resend — but the
      // provider still adopts the fresh state.
      if (isEmptyDelta(rebased.delta)) return { revision: lastRevision, repairNotice, keepDraft: keptCollisionCopy, ...adoption };
      try {
        const result = await sendBatch(rebased.delta, lastRevision, rebased.syncedWorkspace, true);
        return { revision: result.revision, repairNotice, keepDraft: keptCollisionCopy, ...adoption };
      } catch (e) {
        // The retry failed AFTER the rebase (second 409, 429, 500): the
        // repairs and the adoption state must still reach the provider,
        // or its next save resurrects the deleted goal / reverts the
        // other session's work. They ride on the error, and the
        // provider applies them on failure as well as on success.
        if (e !== null && typeof e === 'object') Object.assign(e, adoption);
        throw e;
      }
    };

    const flush = async () => {
      if (inFlight) return;
      const sent = pending;
      const changes = diffWorkspaces(lastSynced, sent);
      if (isEmptyDelta(changes)) {
        clearDraft(user.uid, pending);
        resolveAll({ revision: lastRevision });
        return;
      }
      if (Date.now() < budgetBlockedUntil) {
        scheduleFlush(budgetBlockedUntil - Date.now());
        return;
      }
      inFlight = true;
      try {
        const result = await sendBatch(changes, lastRevision, sent);
        // The anchor is what the server holds now: the sent snapshot,
        // or the merged synced workspace when a rebase happened — the
        // stale pre-rebase snapshot would make the next diff re-send
        // (and resurrect/revert) work the server no longer holds that
        // way. A rebase always sets syncedWorkspace (F1).
        lastSynced = result.syncedWorkspace ?? sent;
        lastRevision = result.revision;
        inFlight = false;
        // The server has it now, so the copy kept on this device is no
        // longer the only place the change exists — but only if nothing
        // newer is still waiting. An eager draft written by a later save
        // must survive a success that does not include it.
        if (!result.keepDraft && isEmptyDelta(diffWorkspaces(lastSynced, pending))) clearDraft(user.uid, pending);
        resolveAll({ revision: result.revision, notice: result.repairNotice ? { message: result.repairNotice } : undefined, repairs: result.repairs, syncedWorkspace: result.syncedWorkspace, rebaseBase: result.rebaseBase });
        if (isEmptyDelta(diffWorkspaces(lastSynced, pending))) syncedListeners.forEach((fn) => fn());
        markFirstRunSeen();
        // Edits that arrived while this batch was in flight go out as
        // the next batch immediately (D-48: queued, never refused).
        if (!isEmptyDelta(diffWorkspaces(lastSynced, pending))) scheduleFlush(0);
      } catch (e: unknown) {
        inFlight = false;
        if (e instanceof BudgetExceeded) {
          // 429: keep the batch queued, tell the user in plain language
          // (the toast copy is built from the `Retry-After` seconds),
          // and flush at the reset time. Resolving (not rejecting) is
          // deliberate: the edit is safe locally and will sync. The
          // repairs ride along too: a rebase repair that preceded the
          // budget hit must still reach the provider, or the next save
          // resurrects the deleted goal. The adoption state rides
          // along for the same reason (F1).
          budgetBlockedUntil = Date.now() + e.retryAfterSeconds * 1000;
          scheduleFlush(e.retryAfterSeconds * 1000);
          const adoption = e as { repairs?: GoalRepairEntry[]; syncedWorkspace?: Workspace; rebaseBase?: Workspace };
          resolveAll({ revision: lastRevision, notice: { message: budgetNotice(e.retryAfterSeconds), queued: true, draftSaved: rememberDraft(pending, Date.now(), user.uid) }, repairs: adoption.repairs, syncedWorkspace: adoption.syncedWorkspace, rebaseBase: adoption.rebaseBase });
          return;
        }
        // Keep a copy on this device before telling the app: a reload, a
        // closed tab or a sign-in that ended must not throw the work away.
        // The result rides on the error, so the banner never promises a copy
        // this browser could not write. The copy is the newest unsaved
        // state, not just the failed batch: edits that arrived while the
        // batch was in flight are unsaved too.
        const draftSaved = rememberDraft(pending, Date.now(), user.uid);
        if (e !== null && typeof e === 'object') (e as { draftSaved?: boolean }).draftSaved = draftSaved;
        rejectAll(e);
      }
    };

    // A connection that comes back, or a tab that comes back, sends what is
    // queued instead of waiting for the next edit. Without this the offline
    // message ("it saves by itself as soon as the connection is back") would
    // promise something nothing does.
    const kick = () => {
      if (inFlight) return;
      if (isEmptyDelta(diffWorkspaces(lastSynced, pending))) return;
      scheduleFlush(0);
    };
    window.addEventListener('online', kick);
    document.addEventListener('visibilitychange', () => {
      // Hidden, not just gone: a frozen or discarded tab never fires
      // pagehide, so the copy is written here too, synchronously.
      // Coming back flushes what is queued.
      if (document.hidden) {
        if (!isEmptyDelta(diffWorkspaces(lastSynced, pending))) rememberDraft(pending, Date.now(), user.uid);
      } else {
        kick();
      }
    });
    // First-save Rank 2: the last two seconds of typing must not die with
    // the tab. The flush is debounced, and a hidden tab only kicks when it
    // comes BACK, so closing a tab inside that window used to drop the
    // change with no message at all. The device copy is written
    // synchronously first (localStorage cannot be interrupted); the
    // keepalive send after it is a bonus, never the guarantee — the draft
    // plus the banner on the next load are. The keepalive carries the last
    // ID token this session used; without a cached token no send is
    // attempted, because an unauthenticated PATCH would only 401. Do not
    // present the keepalive as proof of anything: delivery is not
    // guaranteed by the platform.
    const onPageHide = () => {
      const delta = diffWorkspaces(lastSynced, pending);
      if (isEmptyDelta(delta)) return;
      rememberDraft(pending, Date.now(), user.uid);
      if (flushTimer !== null) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (lastIdToken === null) return;
      const body = JSON.stringify({ baseRevision: lastRevision, changes: delta });
      void fetch('/api/v1/workspace', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lastIdToken}`, 'Idempotency-Key': crypto.randomUUID() },
        body,
        keepalive: true,
      }).catch(() => {
        // The device copy above is the guarantee; this send is the bonus.
      });
    };
    window.addEventListener('pagehide', onPageHide);
    // A tab restored from the back/forward cache never reloads, so the
    // mount-time draft check does not run: re-flush what is still queued.
    window.addEventListener('pageshow', (event) => {
      if ((event as PageTransitionEvent).persisted) kick();
    });

    return {
      // The `rev` argument is the provider's revision at commit time; the
      // adapter tracks its own last-acknowledged revision and ignores it
      // (a debounced batch's base is whatever the server last acked).
      save: (ws: Workspace, _rev: number) => {
        pending = ws;
        // First-save Rank 2: the change exists on this device from the
        // moment it lands, not only after a failed flush. Closing or
        // hiding the tab inside the 2 s window can no longer drop it
        // silently; a successful flush clears the copy, and the mount-time
        // banner offers it back if the save never landed. localStorage
        // writes are synchronous, so this cannot be interrupted by the
        // tab closing.
        rememberDraft(ws, Date.now(), user.uid);
        const promise = new Promise<SaveResult>((resolve, reject) => {
          deferreds.push({ resolve, reject });
        });
        scheduleFlush(2000);
        return promise;
      },
      markFirstRunSeen,
      onSynced: (cb: () => void) => {
        syncedListeners.add(cb);
        return () => {
          syncedListeners.delete(cb);
        };
      },
    };
  };

  // Sign-in form state lives in this closure so the typed email/password
  // survive re-renders (e.g. after a failed attempt shows an error).
  // `view` is the auth-card state: 'auth' (sign-in / sign-up), 'forgot'
  // (reset request), 'forgot-sent' (reset email sent), 'verify'
  // (signed-in but email unverified).
  let mode: 'signin' | 'signup' = 'signin';
  let view: 'auth' | 'forgot' | 'forgot-sent' | 'verify' = 'auth';
  let email = '';
  let password = '';
  let showPassword = false;
  let error: string | null = null;
  let info: string | null = null;
  let busy = false;
  let signingUp = false;
  let verificationUid: string | null = null;
  // Notice set when the verification email send after sign-up fails; the
  // verification card shows it once, then clears it.
  let verifyNotice: string | null = null;
  // Resend cooldown state. The countdown text is updated in place by the
  // timer (no full re-render) so keyboard focus on the Resend button is
  // not stolen every second.
  let resendAvailableAt = 0;
  let cooldownTimer: ReturnType<typeof setInterval> | null = null;

  const clearCooldown = () => {
    if (cooldownTimer !== null) {
      clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
  };

  const updateCooldownDom = () => {
    const remaining = verificationSeconds(resendAvailableAt);
    // The Resend button keeps a stable accessible name ("Resend
    // verification email") while its visible label counts down, so this
    // is the timer's hook into it.
    const button = document.querySelector<HTMLButtonElement>('.auth-card button[aria-label="Resend verification email"]');
    const countdown = document.querySelector<HTMLElement>('[data-resend-countdown]');
    if (button) {
      button.disabled = busy || remaining > 0;
      button.textContent = remaining > 0 ? `Resend verification email (${remaining}s)` : 'Resend verification email';
    }
    if (countdown) {
      countdown.textContent =
        remaining > 0
          ? `Resend is on a 60-second cooldown. You can resend again in ${remaining} seconds.`
          : 'You can resend the verification email once every 60 seconds.';
    }
    if (remaining === 0) clearCooldown();
  };

  const startCooldown = () => {
    resendAvailableAt = Date.now() + RESEND_COOLDOWN_MS;
    clearCooldown();
    updateCooldownDom();
    cooldownTimer = setInterval(updateCooldownDom, 1000);
  };

  const googleLogin = async () => {
    if (busy) return;
    busy = true;
    error = null;
    info = null;
    showSignIn();
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
      // Successful access is handled by the auth-state listener.
    } catch (e: unknown) {
      busy = false;
      if (auth.currentUser) return;
      const message = authMessage(e);
      showSignIn(message, { focusError: !!message });
    }
  };

  const emailLogin = async (formEmail: string | null, formPassword: string | null) => {
    if (busy) return;
    busy = true;
    error = null;
    info = null;
    showSignIn();
    // Source of truth is the submitted form; fall back to the closure
    // copies in case an onChange was ever missed.
    const loginEmail = (formEmail ?? email).trim();
    const loginPassword = formPassword ?? password;
    email = loginEmail; password = loginPassword;
    try {
      if (mode === 'signup') {
        signingUp = true;
        const cred = await createUserWithEmailAndPassword(auth, loginEmail, loginPassword);
        // Verification email goes out at sign-up; the verification card
        // (shown by onAuthStateChanged) is the resend path if it never
        // arrives. A send failure is not a sign-up failure — the card
        // shows the notice and offers Resend.
        try {
          await sendEmailVerification(cred.user);
          if (!matchesSession(auth.currentUser, cred.user)) return;
          // The first verification email is already on its way, so the
          // 60 s resend cooldown starts now; the verification card (shown
          // by onAuthStateChanged) reads it, whenever it renders.
          startCooldown();
        } catch (e: unknown) {
          if (!matchesSession(auth.currentUser, cred.user)) return;
          verifyNotice = authMessage(e, 'verify');
        }
        // Show the verification card explicitly: onAuthStateChanged may
        // already have rendered it before the send above settled, in
        // which case a failed send's notice would otherwise never appear.
        // (The listener re-renders the same card when it fires.)
        signingUp = false;
        if (matchesSession(auth.currentUser, cred.user) && !cred.user.emailVerified) {
          busy = false;
          showVerify(cred.user);
        }
      } else {
        await signInWithEmailAndPassword(auth, loginEmail, loginPassword);
      }
      // Success: onAuthStateChanged takes over from here.
    } catch (e: unknown) {
      signingUp = false;
      busy = false;
      if (auth.currentUser) return;
      showSignIn(authMessage(e), { focusError: true });
    }
  };

  const sendReset = async (formEmail: string | null) => {
    if (busy) return;
    busy = true;
    error = null;
    showForgot();
    const resetEmail = (formEmail ?? email).trim();
    email = resetEmail;
    try {
      await sendPasswordResetEmail(auth, resetEmail);
      if (auth.currentUser) return;
      busy = false;
      email = resetEmail;
      view = 'forgot-sent';
      showForgotSent();
    } catch (e: unknown) {
      busy = false;
      if (auth.currentUser) return;
      if (resetIsIndistinguishable(e)) { email = resetEmail; showForgotSent(); return; }
      showForgot(authMessage(e, 'reset'), { focusError: true });
    }
  };

  const sendVerification = async (user: User) => {
    if (!mayResend(busy, resendAvailableAt) || !matchesSession(auth.currentUser, user)) return;
    busy = true;
    error = null; info = null;
    showVerify(user);
    try {
      await sendEmailVerification(user);
      if (!matchesSession(auth.currentUser, user)) return;
      busy = false;
      info = `Verification email sent to ${user.email ?? 'your email'}. Check your inbox (and spam folder).`;
      startCooldown();
      showVerify(user);
    } catch (e: unknown) {
      if (!matchesSession(auth.currentUser, user)) return;
      busy = false;
      showVerify(user, authMessage(e, 'verify'), { focusError: true });
    }
  };

  const checkVerification = async (user: User) => {
    if (busy || !matchesSession(auth.currentUser, user)) return;
    busy = true; error = null; info = null; showVerify(user);
    try {
      await user.reload();
      if (!matchesSession(auth.currentUser, user)) return;
      if (user.emailVerified) {
        await user.getIdToken(true);
        if (matchesSession(auth.currentUser, user)) window.location.reload();
        return;
      }
      busy = false;
      info = 'Your email is not verified yet. Open the link in your inbox, then check again.';
      showVerify(user);
    } catch {
      if (!matchesSession(auth.currentUser, user)) return;
      busy = false; showVerify(user, 'Could not check verification. Try again.', {focusError:true});
    }
  };

  const emailField = (defaultValue: string) => (
    <Field label="Email">
      <input
        type="email"
        name="email"
        defaultValue={defaultValue}
        autoComplete="email"
        required
        readOnly={busy}
        onChange={(e) => {
          email = e.target.value;
        }}
      />
    </Field>
  );

  const passwordField = () => (
    <div className="field">
      <label htmlFor="auth-password">
        <span>Password</span>
      </label>
      {mode === 'signup' ? (
        <p className="auth-help" id="password-rules">
          Password must be at least 6 characters.
        </p>
      ) : null}
      <div className="password-row">
        <input
          id="auth-password"
          type={showPassword ? 'text' : 'password'}
          name="password"
          defaultValue={password}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          required
          minLength={mode === 'signup' ? 6 : undefined}
          readOnly={busy}
          aria-label="Password"
          aria-describedby={mode === 'signup' ? 'password-rules' : undefined}
          onChange={(e) => {
            password = e.target.value;
          }}
        />
        <button
          className="text-button"
          type="button"
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          aria-pressed={showPassword}
          disabled={busy}
          onClick={() => {
            showPassword = !showPassword;
            showSignIn();
            window.setTimeout(() => {
              document.querySelector<HTMLInputElement>('#auth-password')?.focus();
            }, 0);
          }}
        >
          {showPassword ? 'Hide' : 'Show'}
        </button>
      </div>
    </div>
  );

  const errorBlock = () =>
    error ? (
      <p key="error" className="error-text auth-error" role="alert" tabIndex={-1}>
        {error}
      </p>
    ) : null;

  const infoBlock = () =>
    info ? (
      <p key="info" className="auth-info" role="status">
        {info}
      </p>
    ) : null;

  const showSignIn = (message?: string | null, opts?: { focusError?: boolean }) => {
    if (message !== undefined) error = message;
    view = 'auth';
    clearCooldown();
    card(mode === 'signup' ? 'Create your account.' : 'Work with direction.', mode === 'signup' ? 'Start with an empty workspace of your own.' : 'Sign in to your private Axis workspace.', [
      <Button key="google" className="button auth-provider" disabled={busy} onClick={googleLogin}>
        Continue with Google
      </Button>,
      <p key="or" className="auth-divider">
        or continue with email
      </p>,
      <form
        key={mode}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.target as HTMLFormElement);
          emailLogin(data.get('email') as string | null, data.get('password') as string | null);
        }}
      >
        {emailField(email)}
        {passwordField()}
        {errorBlock()}
        {infoBlock()}
        <Button className="button primary" type="submit" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in with email'}
        </Button>
      </form>,
      <p key="toggle" className="muted">
        {mode === 'signin' ? 'No account yet? ' : 'Already have an account? '}
        <button
          className="text-button"
          type="button"
          disabled={busy}
          onClick={() => {
            if (busy) return;
            mode = mode === 'signin' ? 'signup' : 'signin';
            password = ''; showPassword = false;
            error = null;
            info = null;
            showSignIn();
          }}
        >
          {mode === 'signin' ? 'Create one' : 'Sign in'}
        </button>
      </p>,
      mode === 'signin' ? (
        <p key="forgot" className="muted">
          <button
            className="text-button"
            type="button"
            disabled={busy}
            onClick={() => {
              password = ""; showPassword = false;
              error = null;
              info = null;
              showForgot();
            }}
          >
            Forgot password?
          </button>
        </p>
      ) : null,
    ]);
    if (opts?.focusError && error) focusError();
  };

  const showForgot = (message?: string | null, opts?: { focusError?: boolean }) => {
    if (message !== undefined) error = message;
    view = 'forgot';
    clearCooldown();
    card('Reset your password.', 'Enter the email you signed up with and we will send you a reset link.', [
      <form
        key="forgot-form"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.target as HTMLFormElement);
          sendReset(data.get('email') as string | null);
        }}
      >
        {emailField(email)}
        {errorBlock()}
        <Button className="button primary" type="submit" disabled={busy}>
          {busy ? 'Please wait…' : 'Send reset email'}
        </Button>
      </form>,
      <p key="back" className="muted">
        <button
          className="text-button"
          type="button"
          disabled={busy}
          onClick={() => {
            error = null;
            info = null;
            mode = "signin";
            showSignIn();
          }}
        >
          Back to sign in
        </button>
      </p>,
    ]);
    if (opts?.focusError && error) focusError();
  };

  const showForgotSent = () => {
    view = 'forgot-sent';
    clearCooldown();
    card('Check your email.', `If an account exists for ${email}, a password reset link is on its way. The link expires after a short time. Request a new one if it has expired.`, [
      <p key="back" className="muted">
        <button
          className="text-button"
          type="button"
          disabled={busy}
          onClick={() => {
            error = null;
            info = null;
            mode = "signin";
            showSignIn();
          }}
        >
          Back to sign in
        </button>
      </p>,
    ]);
  };

  const showVerify = (user: User, message?: string | null, opts?: { focusError?: boolean }) => {
    if (message !== undefined) error = message;
    if (verifyNotice) {
      error = verifyNotice;
      verifyNotice = null;
    }
    view = 'verify';
    if (verificationUid !== user.uid) {
      // A previous account must not impose its cooldown on this one.
      if (verificationUid !== null) { clearCooldown(); resendAvailableAt = 0; }
      verificationUid = user.uid;
    }
    const remaining = verificationSeconds(resendAvailableAt);
    card('Verify your email.', `You signed in as ${user.email ?? 'your email'}, but that address is not verified yet. Check your inbox for the verification email. Your workspace opens once it is verified.`, [
      infoBlock(),
      errorBlock(),
      busy ? <p key="working" role="status" className="auth-help">Please wait…</p> : null,
      <p key="cooldown" className="auth-help" data-resend-countdown>
        {remaining > 0
          ? `Resend is on a 60-second cooldown. You can resend again in ${remaining} seconds.`
          : 'You can resend the verification email once every 60 seconds.'}
      </p>,
      <Button key="check" className="button primary" disabled={busy} onClick={() => checkVerification(user)}>Check verification</Button>,
      <Button
        key="resend"
        className="button"
        ariaLabel="Resend verification email"
        disabled={busy || remaining > 0}
        onClick={() => sendVerification(user)}
      >
        {remaining > 0 ? `Resend verification email (${remaining}s)` : 'Resend verification email'}
      </Button>,
      <p key="signout" className="muted">
        <button
          className="text-button"
          type="button"
          disabled={busy}
          onClick={async () => {
            if (busy) return;
            busy = true; showVerify(user);
            try { await signOut(auth); }
            catch { if (matchesSession(auth.currentUser,user)) { busy = false; showVerify(user,'Could not sign out. Try again.',{focusError:true}); } }
          }}
        >
          Sign out
        </button>
      </p>,
    ]);
    if (remaining > 0 && cooldownTimer === null) {
      cooldownTimer = setInterval(updateCooldownDom, 1000);
    }
    if (opts?.focusError && error) focusError();
  };

  card('Axis', 'Opening your private workspace…');
  let generation = 0;
  onAuthStateChanged(auth, async (user) => {
    const g = ++generation;
    if (!user) {
      busy = false; signingUp = false; password = ""; showPassword = false; error = null; info = null; verifyNotice = null; verificationUid = null; resendAvailableAt = 0;
      mode = "signin";
      showSignIn();
      return;
    }
    // Email verification gate (V-04, D-10 precondition): an email/password
    // user whose address is unverified stops at the verification card and
    // never reaches the workspace. Google users arrive verified, so this
    // does not change the existing Google sign-in path.
    const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
    if (!user.emailVerified && hasPasswordProvider) {
      if (!signingUp && verificationUid !== user.uid) busy = false;
      password = ""; showPassword = false;
      showVerify(user);
      return;
    }
    password = ''; showPassword = false; clearCooldown();
    card('Opening workspace', 'Checking access…');
    try {
      // Phase 5 (D-84): the workspace GET carries the additive plan +
      // trial + usage fields; an older server omits them and the provider
      // defaults (free plan, locally computed usage) apply instead.
      const { workspace, revision, firstRunSeen, plan, trialEndsAt, usage } = await request(user);
      // Normalise ONCE, and use the same object as the adapter's baseline
      // and as the provider's initial state. The provider normalises what
      // it is given (`normalizeWorkspace`), which fills the v1-era task
      // fields (goalId/milestoneId/goalOptOut) and settles link
      // normalisations. If the adapter kept the RAW server doc as
      // `lastSynced`, every such task compared canonically different from
      // the provider's copy, so EVERY save carried every one of them as an
      // upsert. Harmless in one tab (same values), silently destructive
      // with two: a tab holding an older copy re-sent the stale task on
      // its next save and reverted the edit the other tab had already
      // landed, with no banner and nothing to see. Regression:
      // tests/e2e/auth.spec.js "two tabs on one board".
      const normalized = normalizeWorkspace(workspace);
      if (g !== generation) return;
      // Phase 5 (D-84): the account operations the portal needs, bound to
      // this signed-in user. The fetch calls go through account-api.mjs;
      // the session/password/email calls are Firebase Auth on the same
      // user object. The portal (lazy) receives this as one prop.
      const getToken = () => user.getIdToken();
      const accountApi: AccountApi = {
        getAccount: () => getAccount(getToken),
        startTrial: () => startTrial(getToken),
        endTrial: () => endTrial(getToken),
        revokeSessions: () => revokeSessions(getToken),
        deleteAccount: () => deleteAccount(getToken),
        // Phase 7 Slice B (D-119): Polar sandbox billing, same binding.
        getBillingStatus: () => getBillingStatus(getToken),
        startCheckout: (provider, interval) => startCheckout(getToken, provider, interval),
        openCustomerPortal: (provider) => openCustomerPortal(getToken, provider),
        getSession: async (): Promise<AccountSession> => {
          // Signed-in time comes from the ID token's `auth_time` claim —
          // no device name is invented (there is none to show).
          const result = await user.getIdTokenResult();
          const authTime = typeof result.claims.auth_time === 'number' ? result.claims.auth_time : null;
          return {
            provider: user.providerData[0]?.providerId ?? null,
            email: user.email ?? null,
            signedInAt: authTime ? new Date(authTime * 1000).toISOString() : null,
          };
        },
        changePassword: (newPassword: string) => updatePassword(user, newPassword),
        changeEmail: (newEmail: string) => verifyBeforeUpdateEmail(user, newEmail),
      };
      // Phase 6 (D-103): the admin operations the founder console needs,
      // bound to this signed-in user the same way. The server gates every
      // call on AXIS_ADMIN_UIDS — a non-admin caller gets a 403, which
      // the AdminView turns into its honest non-admin state.
      const adminApi: AdminApi = {
        getMe: () => adminGetMe(getToken),
        getOverview: () => adminGetOverview(getToken),
        listUsers: (opts) => adminListUsers(getToken, opts),
        getUser: (uid) => adminGetUser(getToken, uid),
        suspendUser: (uid) => adminSuspendUser(getToken, uid),
        restoreUser: (uid) => adminRestoreUser(getToken, uid),
        changePlan: (uid, plan) => adminChangePlan(getToken, uid, plan),
        deleteWorkspace: (uid) => adminDeleteWorkspace(getToken, uid),
        deleteAccount: (uid) => adminDeleteAccount(getToken, uid),
        exportWorkspace: (uid) => adminExportWorkspace(getToken, uid),
        listAudit: (opts) => adminListAudit(getToken, opts),
      };
      // Slice 18 (D-41/D-47/D-48): the cloud saver is the debounced,
      // coalescing adapter — not a raw PUT per commit. It owns the
      // first-run-seen POST after the first save lands, and the panel
      // dismiss (via the App prop) marks seen the same way.
      const adapter = createCloudSaveAdapter(user, revision, normalized, firstRunSeen === true);
      // The launch-path boundary (defect 2) is wired here too, not only in
      // local mode: without it a render throw in cloud mode unmounts the
      // whole tree blank. The recovery screen itself is proven by
      // tests/app-error.test.mjs; the route of a real render crash into the
      // boundary stays unproven end to end (see AppError.tsx header).
      root.render(
        <AppError>
          <App
            key={user.uid}
          filterScope={`cloud:${user.uid}`}
          initial={normalized}
          revision={revision}
          remote={{ draftScope: user.uid, save: (ws, rev) => adapter.save(ws, rev), onSynced: (cb) => adapter.onSynced(cb) }}
          firstRunSeen={firstRunSeen === true}
          onMarkFirstRunSeen={() => adapter.markFirstRunSeen()}
          signOut={() => signOut(auth)}
          plan={plan}
          trialEndsAt={trialEndsAt ?? null}
          usage={usage ?? null}
          accountApi={accountApi}
          adminApi={adminApi}
          // Email sign-in for this account: the password credential is linked
          // to the same UID, so the workspace stays the same whichever way
          // the owner signs in.
          authInfo={{
            email: user.email ?? undefined,
            hasPassword: user.providerData.some((p) => p.providerId === 'password'),
          }}
          linkEmail={async (linkEmail, linkPassword) => {
            await linkWithCredential(user, EmailAuthProvider.credential(linkEmail, linkPassword));
          }}
          />
        </AppError>,
      );
    } catch (e: unknown) {
      if (g !== generation) return;
      // Phase 5 (D-84): a suspended account gets its own card — not the
      // generic workspace-unavailable one. There is no FAQ to link to (the
      // website is not deployed and the old `/faq` path landed on the
      // board), so the card says what is actually true instead. The server
      // maps `auth/user-disabled` to 403
      // `{error, code: 'account-disabled'}`; anything else falls through
      // to the generic card below.
      if ((e as { code?: string }).code === 'account-disabled') {
        card('Account suspended', 'This account has been suspended.', (
          <>
            <p className="muted">
              If you think this is a mistake, there is no support channel to raise it through yet. Suspensions are set by hand and can be reversed
              the same way.
            </p>
            <button className="button primary" type="button" onClick={() => signOut(auth)}>
              Sign out
            </button>
          </>
        ));
        return;
      }
      // A 401 from the workspace GET means the session itself is over:
      // revoked from another device, or the refresh token no longer works.
      // The connection card below would tell the person to check a
      // connection that is fine. The session is deliberately NOT ended
      // automatically here: the button does it, so a server-side Google
      // outage that makes verifyIdToken fail cannot sign anyone out on its
      // own. Regression: tests/e2e/auth.spec.js "a rejected session (401)
      // on boot offers sign-in".
      if ((e as { status?: number }).status === 401) {
        card('Your sign-in ended', 'Sign in again to open your workspace. Previously synced work remains on the server.', (
          <button className="button primary" type="button" onClick={() => signOut(auth)}>
            Sign in again
          </button>
        ));
        return;
      }
      // The first screen of the day on a bad connection. It used to print the
      // adapter's own string ("Cloud request failed", or the browser's "Failed
      // to fetch") under a heading about the workspace, with one button that
      // signs the person out. Their work is on the server, nothing said so,
      // and there was no way to try again. Try again reloads, which boots the
      // app and asks the server once more; Sign out stays, as the second
      // choice, and says what it does to the work (nothing).
      card(
        'Axis could not reach your workspace',
        'Axis could not load your workspace. Previously synced work remains on the server; retry when your connection is available.',
        <>
          <p className="muted">Trying again asks the server once more. Signing out does not delete server data.</p>
          <div className="button-row">
            <button className="button primary" type="button" onClick={() => window.location.reload()}>
              Try again
            </button>
            <button className="button" type="button" onClick={() => signOut(auth)}>
              Sign out
            </button>
          </div>
        </>,
      );
    }
  });
}
