import { COPY } from '../copy.mjs';
import {archiveToken} from '../features/archive/archive-contract.mjs';
import {subtaskFields,taskDeletionIds,projectDeletionImpact} from '../task-hierarchy.mjs';
import {taskSource as makeTaskSource} from '../features/tasks/task-navigation.mjs';
import type {TaskSource} from '../features/tasks/task-navigation.mjs';
// App state (Slice 7). This is the direct translation of the one class in
// `src/app.mjs` into hooks + context — same state fields, same transitions,
// same side effects (localStorage writes, remote saves, reminders, focus
// restore). The router owns `view`/`projectId` now (see `src/App.tsx`);
// board filters live in the board URL (G-17); `search`/`queryOpen` were
// write-only in the class and are dropped (see the slice log).
//
// No state library: context + `useState`/`useRef` + the pure domain layer
// (`src/domain.mjs`, the single source of domain truth).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DRAFT_FAILURE, clearDraft, describeSaveFailure, readDraft, sameWorkspace } from '../save-failure.mjs';
import type { ReactNode } from 'react';

// The shape `describeSaveFailure` returns: what happened, in plain words,
// plus the keyword for the one action the banner offers.
export type SaveFailure = {
  kind: string;
  title: string;
  body: string;
  action: string;
  actionLabel: string;
};
import { captureTaskFields } from '../features/capture/capture-contract.mjs';
import type { CaptureDraft } from '../features/capture/capture-contract.mjs';
import { projectPatchMatches } from '../features/projects/project-detail-contract.mjs';
import { promotionBlock } from '../features/inbox/inbox-contract.mjs';
import { changeTurnOverride } from '../features/board/next-move.mjs';
import { useNavigate, useLocation } from 'react-router-dom';
import { shellCaptureContext, shellShortcut, restoreShellFocus } from '../shell-navigation.mjs';
import { activeProjectCount, activeTaskCount, stampFieldWriters, applyDoneAgePolicy, canCreateProject, canCreateTask, completeTask, deleteProject, deleteTask, emptyWorkspace, fixtureWorkspace, moveSection as moveSectionDomain, moveTask, reorderWorkflow, patchWorkflowTask, normalizeWorkspace, pickRestorableCopy, planCaps, project as makeProject, reminderGroups, reminderTitle, removeSection, setQuadrant as setQuadrantDomain, stamp, task as makeTask, today, turnLabel, validateWorkspace } from '../domain.mjs';
// Slice 5.2 (§6.5): the provider needs the goal-link repair helpers on
// the save path (commit and load), so the pure goals module is imported
// here. Only the pure functions enter the entry chunk — the Goals UI
// (routes, views, forms, 5.3) stays lazy.
import { applyGoalRepairs, findDanglingGoalLinks, isDanglingOnlyFailure, isNewerVersionWorkspace, mergeRebasedWorkspace, prepareWorkspaceImport, stripDanglingGoalLinks } from '../goals.mjs';
import { isReducedMotionStored, isValidTheme, resolveTheme } from '../theme.mjs';
import { markdownFilename, workspaceToMarkdown } from '../export-markdown.mjs';
import { stripExportMeta, verifyExportMeta, withExportMeta } from '../export-meta.mjs';
import type { Accent, AccountApi, AdminApi, GoalRepairEntry, Plan, PlanUsage, Project, Status, Task, Workspace, WorkspaceAdapter } from '../schema.js';
import { captureNow } from '../../web/src/motion/index.js';
import { labelQ, statusLabel } from '../components/format.js';

const storageKey = 'axis.workspace.v1';
const corruptPrefix = storageKey + '.corrupt.';
// Slice 17 (F-04/G-13): first-run marker. Set to '1' when the fixture
// workspace is seeded (no stored data on this browser); set to 'seen'
// when the user dismisses the welcome panel, clears the samples, imports
// a workspace, or recovers from corrupt data. Local mode only — cloud
// mode has its own server-side flag (Slice 18, D-47: `firstRunSeen` from
// the workspace GET, marked via the first-run-seen POST).
const firstRunKey = 'axis.firstRun';

function markFirstRunSeen() {
  try {
    localStorage.setItem(firstRunKey, 'seen');
  } catch {
    // private mode: the panel shows again next session; harmless.
  }
}

function readLocal(): { data: Workspace; corrupt: { key: string | null; raw: string | null } | null; dangling?: Array<{ kind: string; id: string; field: string; missingId: string }> } {
  let s: string | null = null;
  try {
    s = localStorage.getItem(storageKey);
    if (!s) {
      // First launch on this browser: seed the fictional fixture and
      // mark the first run so the board can show the welcome panel. A
      // flag the user already set to 'seen' (dismissed, cleared,
      // imported, recovered) is never reset — otherwise the panel would
      // return on every reload that precedes the first save, because the
      // seeded fixture is only written to storage on the next commit.
      try {
        if (localStorage.getItem(firstRunKey) !== 'seen') localStorage.setItem(firstRunKey, '1');
      } catch {
        // private mode: no flag, no panel; the fixture still seeds.
      }
    }
    return { data: s ? validateWorkspace(JSON.parse(s)) : fixtureWorkspace(), corrupt: null };
  } catch {
    // Slice 5.2 (§6.5): a workspace whose JSON parses and whose ONLY
    // validation problem is dangling goal links is loaded, not shown the
    // corrupt-data screen — the repair banner handles it. That covers
    // the unrepairable kinds too (a goal's parent, a milestone's owner):
    // "Repair all" strips what it can and the banner stays for the
    // rest. Any other problem keeps the corrupt path.
    if (s) {
      try {
        const parsed = JSON.parse(s);
        const dangling = findDanglingGoalLinks(parsed);
        if (dangling.length > 0 && isDanglingOnlyFailure(parsed)) {
          return { data: parsed, corrupt: null, dangling };
        }
      } catch {
        // Not a dangling-links-only failure: fall through to corrupt.
      }
    }
    let key: string | null = null;
    if (s) {
      const k = corruptPrefix + Date.now();
      try {
        localStorage.setItem(k, s);
        key = k;
      } catch {
        // private mode: the corrupt copy cannot be kept; the error screen
        // still shows (same as the class).
      }
    }
    return { data: emptyWorkspace(), corrupt: { key, raw: s } };
  }
}

function corruptEntries(): Array<{ key: string; raw: string }> {
  const out: Array<{ key: string; raw: string }> = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(corruptPrefix)) out.push({ key: k, raw: localStorage.getItem(k) ?? '' });
    }
  } catch {
    // private mode: no entries readable.
  }
  return out.sort((a, b) => Number((b.key.match(/(\d+)$/) || [0, 0])[1]) - Number((a.key.match(/(\d+)$/) || [0, 0])[1]));
}

export type ModalType =
  | 'capture'
  | 'project'
  | 'editProject'
  | 'section'
  | 'section-remove'
  | 'link'
  | 'replace'
  | 'search'
  | 'confirm-delete'
  | 'confirm-clear-demo';

// One object, as the class's modal was: `type` plus the fields that type
// uses. The edit-project modal is opened with a whole project spread into
// it; the modal action reads only the editable fields (the rest are
// unchanged values, so spreading them into the patch was a no-op).
export interface ModalState {
  type: ModalType;
  title?: string;
  status?: Status;
  projectId?: string | null;
  sectionId?: string | null;
  inbox?: boolean;
  name?: string;
  description?: string;
  objective?: string;
  target?: string;
  color?: Accent;
  id?: string;
  owner?: 'task' | 'project';
  url?: string;
  data?: Workspace;
  label?: string;
  query?: string;
  kind?: 'task' | 'project';
  detail?: string;
  acknowledged?: boolean;
  deletionSignature?: string;
  archiveToken?: string;
}

export interface AxisProps {
  filterScope?: string;
  initial?: Workspace;
  revision?: number;
  remote?: WorkspaceAdapter;
  signOut?: () => void;
  authInfo?: { email?: string; hasPassword?: boolean };
  linkEmail?: (email: string, password: string) => Promise<void>;
  // Slice 18 (D-47): cloud-mode first-run flag, from the workspace GET.
  // Undefined in local mode (the localStorage flag rules there instead).
  // `onMarkFirstRunSeen` marks it server-side (fire-and-forget POST).
  firstRunSeen?: boolean;
  onMarkFirstRunSeen?: () => void;
  // Phase 5 (D-84): plan + trial end + usage from the workspace GET.
  // Undefined in local mode — the provider defaults to the free plan and
  // computes usage from the local workspace (writesToday/writesLimit
  // null: no write budget in local mode).
  plan?: Plan;
  trialEndsAt?: string | null;
  usage?: PlanUsage | null;
  // Phase 5 (D-84): bound account operations (cloud.tsx). Undefined in
  // local mode — there is no account there.
  accountApi?: AccountApi;
  // Phase 6 (D-103/D-110): bound admin operations (cloud.tsx). Undefined
  // in local mode — there is no server, no Auth users, no audit log there.
  adminApi?: AdminApi;
}

export interface AxisContextValue {
  remote: boolean;
  signOut?: () => void;
  authInfo?: { email?: string; hasPassword?: boolean };
  linkEmail?: (email: string, password: string) => Promise<void>;
  // Phase 5 (D-84): plan + trial end + usage, and the bound account
  // operations (undefined in local mode — no account there).
  plan: Plan;
  trialEndsAt: string | null;
  usage: PlanUsage;
  accountApi?: AccountApi;
  // Phase 6 (D-103/D-110): the bound admin operations (undefined in
  // local mode — no server there).
  adminApi?: AdminApi;
  data: Workspace;
  corrupt: { key: string | null; raw: string | null } | null;
  restoreError: string | null;
  theme: string;
  resolvedTheme: string;
  motion: string;
  density: string;
  toast: { message: string; undo: (() => void) | null } | null;
  menu: boolean;
  menuFor: { kind: 'task' | 'project'; id: string } | null;
  saving: boolean;
  error: string | null;
  // A save that did not land, in words a person can act on. Null when the
  // last save succeeded. The change itself is never reverted: the banner
  // says it is still here, and offers the one action that helps.
  saveFailure: SaveFailure | null;
  retrySave: () => void;
  // Slice 5.2 (§6.5): dangling goal links found on load, with the banner
  // actions to repair them (strip the broken links and save) or dismiss
  // for this session. Null when there is nothing to repair.
  goalRepair: { count: number; links: Array<{ kind: string; id: string; field: string; missingId: string }>; dismissed: boolean } | null;
  repairGoalLinks: () => void;
  dismissGoalRepair: () => void;
  // Puts back the copy of a change that never reached the server, kept on
  // this device by the save adapter (the banner's action after a reload).
  restoreDraft: () => void;
  dismissSaveFailure: () => void;
  detail: string | null;
  modal: ModalState | null;
  // Slice 17: `commit` returns whether the edit was applied: false
  // means rejected (invalid workspace) — the caller must NOT close its
  // modal/drawer then, so the draft is kept for a retry (G-04). Slice 18
  // (D-48): a cloud save is never refused for being "in flight" any more
  // — the adapter queues it into the next batch, so `commit` always
  // applies locally and returns true when the workspace validates.
  commit: (updater: Workspace | ((w: Workspace) => Workspace), message?: string | null, undo?: boolean, rejectUnchanged?: boolean) => boolean;
  firstRun: boolean;
  dismissFirstRun: () => void;
  notify: (message: string, undo?: (() => void) | null) => void;
  // Slice 17: patchTask/patchProject return commit's boolean (true =
  // applied, false = rejected as an invalid workspace) so callers that
  // close UI on a save can keep the draft open instead (G-04). Slice 18
  // (D-48): a cloud save can no longer make this false — it queues.
  patchTask: (id: string, patch: Partial<Task>, message?: string) => boolean;
  patchProject: (id: string, patch: Partial<Project>, message?: string, expected?: Partial<Project>) => boolean;
  move: (id: string, status: Status, before?: string | null) => boolean;
  promoteInbox: (id: string) => boolean;
  // Slice 9 — within-column reorder only: re-ranks a task without the
  // `move` done-path (which would complete the task and spawn a recurrence
  // instance when the column is Done). Silent: no toast, no undo entry.
  reorder: (id: string, status: Status, before?: string | null) => boolean;
  setQuadrant: (id: string, q: string) => boolean;
  setTurn: (id: string, turn: string | null) => boolean;
  moveSection: (projectId: string, sectionId: string, dir: number) => void;
  navigateTo: (path: string) => void;
  openModal: (modal: ModalState) => void;
  closeModal: () => void;
  modalPatch: (patch: Partial<ModalState>) => void;
  openCapture: (status?: Status, projectId?: string | null, sectionId?: string | null, inbox?: boolean, title?: string) => void;
  // Phase 5 (D-84): the cap gate lives here, against the plan from
  // context. The result tells the modal whether the create applied: over
  // cap it returns `{ok: false, message}` — the modal shows the message
  // inline with an upgrade hint and keeps the draft (no data loss, never
  // a silent drop). `{ok: false}` with no message means the save itself
  // was rejected (invalid workspace, G-04) — the modal stays open.
  createTask: (draft: CaptureDraft) => { ok: boolean; message?: string };
  createProject: () => { ok: boolean; message?: string };
  openDetail: (id: string, ids?: string[], label?: string) => void;
  taskSource: TaskSource | null;
  openTaskPage: (id: string, fromDrawer?: boolean) => void;
  createSubtask: (id:string,title:string) => boolean;
  closeDetail: () => void;
  toggleMenu: (kind: 'task' | 'project', id: string) => void;
  closeMenu: () => void;
  askDelete: (kind: 'task' | 'project', id: string, expectedArchive?: string) => void;
  confirmDelete: () => void;
  setMenu: (open: boolean) => void;
  toggleTheme: () => void;
  setTheme: (t: string) => void;
  setMotion: (m: string) => void;
  setDensity: (d: string) => void;
  exportData: () => void;
  exportMarkdown: () => void;
  // Phase 5 (portal, local mode): "Delete local data" — clears the local
  // workspace and the local data keys (workspace, first-run flag, corrupt
  // copies). There is no account in local mode, so nothing is deleted
  // server-side. Preferences (theme, motion, density) are kept. The empty
  // workspace is stored (not removed) so a reload does not re-seed the
  // sample workspace. No-op in cloud mode.
  deleteLocalData: () => void;
  restoreCorrupt: () => void;
  startFresh: () => void;
  importData: (e: React.ChangeEvent<HTMLInputElement>) => void;
  dismissError: () => void;
  dismissToast: () => void;
  // Slice 10 (G-02, §3.19): the Undo toast timer pauses while the user
  // hovers or focuses the toast, so it cannot vanish before it is reached.
  pauseToast: () => void;
  resumeToast: () => void;
}

const AxisContext = createContext<AxisContextValue | null>(null);

export function useAxis(): AxisContextValue {
  const ctx = useContext(AxisContext);
  if (!ctx) throw new Error('useAxis must be used inside AxisProvider');
  return ctx;
}

export function AxisProvider({ initial, revision: revisionProp = 0, remote, signOut, authInfo, linkEmail, firstRunSeen, onMarkFirstRunSeen, plan: planProp, trialEndsAt: trialEndsAtProp, usage: usageProp, accountApi, adminApi, children }: AxisProps & { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const {pathname,search} = location;
  const sourceScope=useRef(crypto.randomUUID());
  const detailSource=useRef<TaskSource|null>(null);
  const taskSource:TaskSource|null=location.state?.axisTaskScope===sourceScope.current?location.state.taskSource??null:null;
  const [stored] = useState(() => (initial ? { data: initial, corrupt: null } : readLocal()));
  const [data, setData] = useState<Workspace>(() => normalizeWorkspace(stored.data));
  const [corrupt, setCorrupt] = useState(stored.corrupt);
  const recoveryWrite = useRef(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  // Stored theme preference ('dark' | 'light' | 'system', D-18 local-only).
  // `theme` is the stored value; `resolvedTheme` is what the stylesheet
  // sees — 'system' is resolved against the OS here and in the inline
  // <head> script (first paint), never written to the dataset raw.
  const [theme, setThemeState] = useState<string>(() => {
    try {
      const v = localStorage.getItem('axis.theme');
      return isValidTheme(v) ? (v as string) : 'light';
    } catch {
      return 'light';
    }
  });
  const [resolvedTheme, setResolvedTheme] = useState<string>(() =>
    resolveTheme(theme, typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: light)').matches),
  );
  // In-app reduced-motion preference ('auto' | 'reduced', §1.8). 'auto'
  // means "follow the OS" — the CSS media query handles that side; the
  // toggle only ever adds `data-motion="reduced"`.
  const [motion, setMotionState] = useState<string>(() => {
    try {
      return localStorage.getItem('axis.motion') || 'auto';
    } catch {
      return 'auto';
    }
  });
  const [density, setDensityState] = useState<string>(() => {
    try {
      return localStorage.getItem('axis.density') || 'normal';
    } catch {
      return 'normal';
    }
  });
  const [toast, setToast] = useState<{ message: string; undo: (() => void) | null } | null>(null);
  const [menu, setMenu] = useState(false);
  const [menuFor, setMenuFor] = useState<{ kind: 'task' | 'project'; id: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initialDraft] = useState(() => remote?.draftScope ? readDraft(remote.draftScope) : null);
  const recoveryPending = useRef(!!initialDraft && !sameWorkspace(initialDraft.workspace, data));
  const [saveFailure, setSaveFailure] = useState<SaveFailure | null>(() => recoveryPending.current ? DRAFT_FAILURE : null);
  // Slice 5.2 (§6.5): dangling goal links found on load (from the local
  // read's dangling-only path, or from the initial workspace in cloud
  // mode). The banner names the count; repairing strips the broken links
  // and saves, dismissing hides it for this session.
  const [goalRepair, setGoalRepair] = useState<{ count: number; links: Array<{ kind: string; id: string; field: string; missingId: string }>; dismissed: boolean } | null>(() => {
    const links = findDanglingGoalLinks(normalizeWorkspace(stored.data));
    return links.length > 0 ? { count: links.length, links, dismissed: false } : null;
  });
  const [detail, setDetail] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  // Slice 17 (F-04/G-13): first-run panel state. Read after `stored`
  // above so the seed in `readLocal()` has already run. Cloud mode never
  // uses this flag — it has its own server-side one (D-47).
  const [firstRun, setFirstRun] = useState<boolean>(() => {
    try {
      return localStorage.getItem(firstRunKey) === '1';
    } catch {
      return false;
    }
  });
  // Slice 18 (D-47): cloud first-run state, from the `firstRunSeen` prop
  // (the workspace GET). `null` in local mode. Set to seen on dismiss and
  // (via `onMarkFirstRunSeen`, owned by cloud.tsx) after the first save.
  const [cloudFirstRunSeen, setCloudFirstRunSeen] = useState<boolean | null>(() =>
    remote && firstRunSeen !== undefined ? firstRunSeen : null,
  );
  // D-125: the welcome panel is about an EMPTY account, so the cloud gate
  // also needs to know whether this session loaded with anything on the
  // board. Snapshotted at mount (the workspace the session loaded with),
  // never read live: a brand-new account must keep its getting-started
  // checklist while the user captures and organises that first task — the
  // items tick as they act — but an account that loads WITH tasks must
  // never see the panel, however stale `firstRunSeen` is. That stale flag
  // is what put "Welcome to Axis" above a full task list on production:
  // the mark-seen POST is fire-and-forget and 404'd on Vercel before D-122.
  const [loadedEmpty] = useState<boolean>(() => data.tasks.length === 0 && data.projects.length === 0);
  const dismissFirstRun = useCallback(() => {
    if (remote) {
      // Cloud mode marks seen server-side; the local flag is untouched
      // (different mode, different storage).
      onMarkFirstRunSeen?.();
      setCloudFirstRunSeen(true);
      return;
    }
    markFirstRunSeen();
    setFirstRun(false);
  }, [remote, onMarkFirstRunSeen]);

  // Latest-value refs: the class read `this.state` in its callbacks; the
  // hooks equivalents read these so a callback never sees a stale render.
  const dataRef = useRef(data);
  const savingRef = useRef(false);
  const saveFailureRef = useRef<SaveFailure | null>(null);
  const revisionRef = useRef(revisionProp);
  const notifiedRef = useRef(new Set<string>());
  const timerRef = useRef<number | undefined>(undefined);
  // Slice 10 toast pause (§3.19): the auto-dismiss deadline and the time
  // left on it, so hover/focus can pause the 6 s timer and resume it.
  const toastDeadlineRef = useRef(0);
  const toastRemainingRef = useRef(0);
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  });
  const reminderTimerRef = useRef<number | undefined>(undefined);
  const lastFocusRef = useRef<Element | null>(null);
  const lastMenuFocusRef = useRef<Element | null>(null);
  const lastTaskFocusRef = useRef<Element | null>(null);
  useEffect(() => {
    dataRef.current = data;
  });
  useEffect(() => {
    savingRef.current = saving;
  });

  const notify = useCallback((message: string, undo: (() => void) | null = null) => {
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    setToast({ message, undo });
    toastRemainingRef.current = 6000;
    toastDeadlineRef.current = Date.now() + 6000;
    timerRef.current = window.setTimeout(() => setToast(null), 6000);
  }, []);

  // Slice 10 (G-02, §3.19): pause the auto-dismiss timer while the toast
  // is hovered or focused; resume it with the remaining time on leave/blur.
  // A toast with no time left dismisses instead of lingering.
  const pauseToast = useCallback(() => {
    if (timerRef.current === undefined || !toastRef.current) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = undefined;
    toastRemainingRef.current = Math.max(0, toastDeadlineRef.current - Date.now());
  }, []);

  const resumeToast = useCallback(() => {
    if (!toastRef.current || timerRef.current !== undefined) return;
    const remaining = toastRemainingRef.current;
    if (remaining <= 0) {
      setToast(null);
      return;
    }
    toastDeadlineRef.current = Date.now() + remaining;
    timerRef.current = window.setTimeout(() => setToast(null), remaining);
  }, []);

  // Slice 5.2 (R-CONFLICT-1) + Phase 7 review F1: when a save went
  // through a 409 rebase, the result carries the repairs the server
  // applied and the merged synced workspace (fresh server doc + this
  // session's delta). Apply the repairs to the provider's live state
  // first — otherwise the next save would resurrect the deleted goal —
  // then adopt the synced workspace three-way (base = the repaired
  // pending snapshot), so the other session's edits, deletions and
  // additions enter the live state and the next save cannot revert
  // them. Edits made while the save was in flight survive the adoption
  // and are handed back to the adapter to sync.
  const applySaveRepairs = useCallback(
    (result: { revision?: number; repairs?: GoalRepairEntry[]; syncedWorkspace?: Workspace; rebaseBase?: Workspace }) => {
      if (!remote) return;
      if (!result.repairs?.length && !result.syncedWorkspace) return;
      let next = dataRef.current;
      let changed = false;
      if (result.repairs?.length) {
        const repaired = applyGoalRepairs(next, result.repairs);
        if (repaired.applied) {
          next = repaired.workspace;
          changed = true;
        }
      }
      let hasUnsyncedChanges = false;
      if (result.syncedWorkspace && result.rebaseBase) {
        const merged = mergeRebasedWorkspace(result.rebaseBase, next, result.syncedWorkspace);
        try {
          validateWorkspace(merged.workspace);
          next = merged.workspace;
          hasUnsyncedChanges = merged.hasUnsyncedChanges;
          changed = true;
        } catch {
          // The merged state does not validate (an edit made during the
          // flight references something the rebase removed, beyond what
          // the repairs cover). Keep the repaired live state; its next
          // save goes through commit validation / the save banner
          // rather than adopting a broken workspace silently.
          hasUnsyncedChanges = true;
        }
      }
      if (!changed && !hasUnsyncedChanges) return;
      dataRef.current = next;
      setData(next);
      // The banner is recomputed from what is left, never cleared
      // blindly: a repair can leave unrepairable dangling links (a
      // goal's parent, a milestone's owner), and the banner is the only
      // thing that explains that state.
      const remaining = findDanglingGoalLinks(next);
      setGoalRepair(remaining.length > 0 ? { count: remaining.length, links: remaining, dismissed: false } : null);
      // Hand the adopted state to the adapter when it carries edits the
      // server does not hold yet (flight edits, or the fallback above),
      // so its pending copy and the on-device draft match. When the
      // merged state is exactly what the server holds there is nothing
      // to send. Chain the follow-up save's result back through this
      // same path: it can itself rebase (another session moved again),
      // and discarding its repairs/adoption would resurrect or revert
      // work on the next user edit.
      if (hasUnsyncedChanges) {
        remote
          .save(next, result.revision ?? revisionRef.current)
          .then((r) => applySaveRepairs(r))
          .catch((err: unknown) => {
            if (err && typeof err === 'object' && (Array.isArray((err as { repairs?: unknown }).repairs) || (err as { syncedWorkspace?: unknown }).syncedWorkspace)) {
              applySaveRepairs(err as { repairs?: GoalRepairEntry[]; syncedWorkspace?: Workspace; rebaseBase?: Workspace });
            }
          });
      }
    },
    [remote],
  );

  const stampWriters = useCallback((prev: Workspace, next: Workspace): Workspace => {
    const who = dataRef.current?.settings?.writerName || 'you';
    const at = new Date().toISOString();
    const byId = <T extends { id: string; fieldWriters?: Record<string, { who: string; at: string }> | null }>(list: T[] | undefined, before: T[] | undefined) => {
      const old = new Map((before ?? []).map((x) => [x.id, x]));
      return (list ?? []).map((x) => {
        const p = old.get(x.id);
        if (!p) return x;
        const fw = stampFieldWriters(p, x, who, at);
        return fw === (x.fieldWriters ?? null) ? x : { ...x, fieldWriters: fw };
      });
    };
    return {
      ...next,
      tasks: byId(next.tasks, prev.tasks),
      projects: byId(next.projects, prev.projects),
      goals: byId(next.goals, prev.goals),
    };
  }, []);

  const commit = useCallback(
    (updater: Workspace | ((w: Workspace) => Workspace), message: string | null = '', undo = false, rejectUnchanged = false): boolean => {
      // Slice 18 (D-48): the Slice 10/17 save hold is retired — an edit
      // made while a save is in flight is queued into the next batch by
      // the cloud adapter, never refused, so `commit` always applies the
      // edit locally. (The old hold refused with "A cloud write is
      // pending. Try again shortly." and kept the draft; the queue option
      // is what the Slice 17 acceptance allows.)
      if (corrupt && !recoveryWrite.current) {
        setError('Resolve the saved-data problem before editing.');
        return false;
      }
      if (recoveryPending.current) {
        setError('Resolve the saved recovery copy before editing.');
        return false;
      }
      const before = dataRef.current;
      const raw = typeof updater === 'function' ? updater(before) : updater;
      // Explicit preconditioned callers can return the original snapshot to reject.
      if (rejectUnchanged && raw === before) return false;
      // Every save stamps the fields it changed with who changed them, so a
      // field the other writer touched shows their name instead of looking like
      // his own work (docs/OWNERSHIP.md, the writer map).
      const next = stampWriters(before, raw);
      // Slice 5.2 (§6.5): repair-then-commit. When validation fails ONLY
      // because of dangling task/project goal links, strip those links
      // and retry once. Goal-parent and milestone-owner links are never
      // stripped here — that would silently reparent or orphan an
      // entity — so those still refuse the edit (G-04).
      let candidate = next;
      let repairNote: string | null = null;
      let validationError: string | null = null;
      try {
        validateWorkspace(candidate);
      } catch (e) {
        validationError = e instanceof Error ? e.message : String(e);
        if (validationError === 'Missing goal' || validationError === 'Missing milestone' || validationError === 'Invalid goal link') {
          const { workspace: stripped, repaired } = stripDanglingGoalLinks(candidate);
          if (repaired.length > 0) {
            try {
              validateWorkspace(stripped);
              candidate = stripped;
              const n = repaired.length;
              repairNote = `Removed ${n} broken goal link${n === 1 ? '' : 's'}. The goal no longer exists.`;
              validationError = null;
            } catch {
              // Still invalid after stripping: the refusal below stands.
            }
          }
        }
      }
      if (validationError) {
        // A change Axis refused before sending it is not a failed save:
        // nothing went to the server and retrying the same thing would be
        // refused again. The plain message names what was wrong, and the
        // edit stays where it was made so it can be fixed.
        setError(validationError);
        return false;
      }
      if (!remote) {
        // A storage failure here is reported as a storage failure, not
        // as the validation message — the two are different problems.
        try {
          localStorage.setItem(storageKey, JSON.stringify(candidate));
        } catch (e) {
          setError('This browser could not save the change. The previous workspace is unchanged. Check storage access and try again.');
          return false;
        }
      }
      dataRef.current = candidate;
      setData(candidate);
      setError(null);
      setToast(null);
      if (findDanglingGoalLinks(candidate).length === 0) setGoalRepair(null);
      const toastMessage = repairNote ? (message ? `${repairNote} ${message}` : repairNote) : message;
      const makeUndo = () => {
        if (dataRef.current === candidate) {
          // Measured before the snapshot is restored, so the card that comes
          // back travels from where it is instead of appearing there.
          captureNow();
          commit(before, 'Change undone');
        }
        else notify(COPY.notice.undoReplaced);
      };
      if (remote) {
        savingRef.current = true;
        setSaving(true);
        remote
          .save(candidate, revisionRef.current)
          .then((result) => {
            revisionRef.current = result.revision;
            savingRef.current = false;
            setSaving(false);
            setSaveFailure(result.notice?.queued ? describeSaveFailure({status:429,draftSaved:result.notice.draftSaved}) : null);
            applySaveRepairs(result);
            // Slice 18 (D-48): a 429 notice replaces the edit toast — the
            // save is deferred, not done, and the notice says so in plain
            // language (with the retry time from `Retry-After`).
            if (result.notice) notify(result.notice.message);
            else if (toastMessage) notify(toastMessage, undo ? makeUndo : null);
          })
          .catch((e: unknown) => {
            // Slice 18 (D-48): a failed cloud save NEVER reverts the local
            // edit. The adapter keeps the batch queued for the next flush,
            // and the edit stays on screen; the user reloads only if the
            // conflict copy says so. (The old code reverted to `before`
            // here, silently dropping edits a retry could have saved.)
            savingRef.current = false;
            setSaving(false);
            setError(null);
            setSaveFailure(describeSaveFailure(e));
            // Slice 5.2 (B1): a failed retry can still carry repairs —
            // the adapter attaches them to the error. Apply them here
            // too, or the retry (which overwrites the adapter's pending
            // with this unrepaired state) resurrects the deleted goal.
            if (e && typeof e === 'object' && (Array.isArray((e as { repairs?: unknown }).repairs) || (e as { syncedWorkspace?: unknown }).syncedWorkspace)) {
              applySaveRepairs(e as { repairs?: GoalRepairEntry[]; syncedWorkspace?: Workspace; rebaseBase?: Workspace });
            }
          });
      } else if (toastMessage) {
        notify(toastMessage, undo ? makeUndo : null);
      }
      return true;
    },
    [remote, notify, applySaveRepairs, corrupt],
  );

  const patchTask = useCallback(
    (id: string, patch: Partial<Task>, message = ''): boolean => {
      const w = dataRef.current;
      const tasks = patchWorkflowTask(w.tasks, id, patch);
      return tasks !== w.tasks && commit({ ...w, tasks }, message, !!message);
    }, [commit],
  );

  const patchProject = useCallback(
    (id: string, patch: Partial<Project>, message = '', expected?: Partial<Project>): boolean => {
      const current = dataRef.current.projects.find(p=>p.id===id);
      if(!current || (expected && !projectPatchMatches(current,expected))) return false;
      return commit(
        (w) => {
          const at = stamp();
          return {
            ...w,
            projects: w.projects.map((p) => {
              if (p.id !== id) return p;
              const next: Project = { ...p, ...patch, updatedAt: at };
              // Slice 18 (D-46): `archivedAt` follows the status
              // transition — archiving stamps the instant, un-archiving
              // clears it. A patch that sets `archivedAt` explicitly
              // without a status change is left alone.
              if (patch.status === 'archived' && p.status !== 'archived') next.archivedAt = at;
              else if (patch.status && patch.status !== 'archived' && p.status === 'archived') next.archivedAt = null;
              return next;
            }),
          };
        },
        message,
        !!message,
      );
    },
    [commit],
  );

  const move = useCallback(
    (id: string, status: Status, before: string | null = null): boolean => {
      const w = dataRef.current;
      const original = w.tasks.find(t => t.id === id);
      if (!original || original.archivedAt || (!original.inbox && original.status === status)) return false;
      const tasks = status === 'done' ? completeTask(w.tasks, id, today(), before) : moveTask(w.tasks, id, status, before);
      if (tasks === w.tasks) return false;
      return commit({ ...w, tasks }, status === 'done' ? 'Task completed' : original.status === 'done' ? `Reopened in ${statusLabel(status)}` : `Moved to ${statusLabel(status)}`, true);
    }, [commit],
  );

  const promoteInbox = useCallback((id: string): boolean => {
    const w = dataRef.current;
    const blocked = promotionBlock(w.tasks.find(t => t.id === id), w.projects);
    if (blocked) { notify(blocked); return false; }
    const tasks = moveTask(w.tasks, id, 'todo');
    return tasks !== w.tasks && commit({ ...w, tasks }, 'Moved to To do', true);
  }, [commit, notify]);

  const reorder = useCallback(
    (id: string, status: Status, before: string | null = null): boolean => {
      const w = dataRef.current;
      const tasks = reorderWorkflow(w.tasks, id, status, before);
      return tasks !== w.tasks && commit({ ...w, tasks }, '', false);
    }, [commit],
  );

  const setQuadrant = useCallback(
    (id: string, q: string) =>
      commit((w) => ({ ...w, tasks: setQuadrantDomain(w.tasks, id, q) }), `Priority set to ${labelQ(q)}`, true),
    [commit],
  );

  // Actor & autonomy (slice 2): moving a card between turn columns is a
  // statement about whose move it is, so it writes the override — the
  // derivation cannot silently take it back. Undoable like every other move.
  const setTurn = useCallback((id: string, turn: string | null) => {
    const w=dataRef.current;
    const tasks=changeTurnOverride(w.tasks,id,turn,stamp());
    return tasks!==w.tasks && commit({...w,tasks},turn===null?'Next move follows actor':'Next move set to '+turnLabel(turn),true);
  },[commit]);

  const moveSection = useCallback(
    (projectId: string, sectionId: string, dir: number) =>
      commit((w) => ({ ...w, projects: moveSectionDomain(w.projects, projectId, sectionId, dir) }), 'Section moved', true),
    [commit],
  );

  const navigateTo = useCallback(
    (path: string) => {
      setDetail(null);
      setMenuFor(null);
      setMenu(false);
      navigate(path);
    },
    [navigate],
  );

  const closeModal = useCallback(() => {
    setModal(null);
    // Slice 10: restore focus on the next tick, not synchronously. When
    // the modal sits above the drawer, the drawer is inert until the modal
    // unmounts and the drawer's inert-clearing effect runs; a synchronous
    // focus() on the trigger inside the still-inert drawer is a no-op and
    // focus lands on <body> instead. Deferring past the commit lets the
    // drawer become interactive again first. (The Radix Dialog's own
    // unmount restore has the same deferral in `DialogImpl.tsx`.)
    const el = lastFocusRef.current;
    window.setTimeout(() => restoreShellFocus(el), 0);
  }, []);

  const openModal = useCallback((m: ModalState) => {
    lastFocusRef.current = document.activeElement;
    setModal(m);
    // No focus timeout here: the Radix Dialog implementation focuses the
    // first field (or Cancel for confirmations) when it mounts (Slice 8).
    // The old 30ms timeout focused the header close button — the first
    // `button` in DOM order — not the first field.
  }, []);

  const modalPatch = useCallback((patch: Partial<ModalState>) => {
    setModal((s) => (s ? { ...s, ...patch } : s));
  }, []);

  const openCapture = useCallback(
    (status: Status = 'todo', projectId: string | null = null, sectionId: string | null = null, inbox = true, title = '') =>
      openModal({ type: 'capture', title, status, projectId, sectionId, inbox }),
    [openModal],
  );

  const modalRef = useRef(modal);
  useEffect(() => {
    modalRef.current = modal;
  });

  const createTask = useCallback((draft: CaptureDraft): { ok: boolean; message?: string } => {
    if (modalRef.current?.type !== 'capture') return { ok: false, message: 'Capture is no longer open.' };
    const fields = captureTaskFields(draft, dataRef.current, stamp());
    if (!fields) return { ok: false, message: 'The task could not be created. Review its fields and current relationships.' };
    // Phase 5 (D-84): client cap gate against the plan from context. The
    // server enforces the same cap; this is the UX copy of it, so the
    // user is told before the save is attempted — and the draft is kept.
    if (!canCreateTask(dataRef.current, planProp ?? 'free')) {
      const cap = planCaps(planProp ?? 'free').activeTasks;
      return {
        ok: false,
        message:
          planProp === 'free' || !planProp
            ? `You've reached the free plan limit of ${cap} active tasks. Archive or delete a task to make room, or start a free trial from your Account page.`
            : `You've reached the ${planProp} plan limit of ${cap} active tasks. Archive or delete a task to make room.`,
      };
    }
    const t = makeTask(fields);
    // Slice 17 (G-04): only close when the edit applied — an invalid
    // workspace leaves the modal open with the title intact. (Slice 18,
    // D-48: cloud saves queue in the background; they no longer hold.)
    if (commit((w) => ({ ...w, tasks: [...w.tasks, t] }), draft.inbox ? 'Task captured in Inbox' : 'Task created', true)) {
      modalRef.current = null;
      closeModal();
      return { ok: true };
    }
    return { ok: false, message: 'Task not created. Your draft is still here.' };
  }, [commit, closeModal, planProp]);

  const createProject = useCallback((): { ok: boolean; message?: string } => {
    const m = modalRef.current;
    if (!m || !m.name?.trim()) return { ok: false };
    // Phase 5 (D-84): client cap gate, same contract as createTask.
    if (!canCreateProject(dataRef.current, planProp ?? 'free')) {
      const cap = planCaps(planProp ?? 'free').projects;
      return {
        ok: false,
        message:
          planProp === 'free' || !planProp
            ? `You've reached the free plan limit of ${cap} projects. Archive or delete a project to make room, or start a free trial from your Account page.`
            : `You've reached the ${planProp} plan limit of ${cap} projects. Archive or delete a project to make room.`,
      };
    }
    const p = makeProject({ name: m.name.trim(), description: m.description || '', objective: m.objective || '', color: m.color || 'mint' });
    if (commit((w) => ({ ...w, projects: [...w.projects, p] }), 'Project created', true)) {
      closeModal();
      navigateTo(`/projects/${p.id}`);
      return { ok: true };
    }
    return { ok: false };
  }, [commit, closeModal, navigateTo, planProp]);

  const closeDetail = useCallback(() => {
    setDetail(null);
    (lastTaskFocusRef.current as HTMLElement | null)?.focus?.();
  }, []);

  // The board still opens the drawer: the page exists at /task/:id and the
  // drawer links to it, but flipping this line turns ~150 e2e references to the
  // drawer red at once. It flips in the commit that ports them, on its own
  // branch (feat/page-flip), so no commit here is ever a red suite.
  const openDetail = useCallback((id: string, ids?:string[], label?:string) => {
    lastTaskFocusRef.current = document.activeElement;
    detailSource.current=makeTaskSource(pathname+search,ids??[id],id,label??'Source view');
    setDetail(id);
  }, [pathname,search]);
  const openTaskPage=useCallback((id:string,fromDrawer=false)=>{
    const source=fromDrawer?detailSource.current:taskSource;
    setDetail(null);setMenuFor(null);setMenu(false);
    navigate(`/task/${encodeURIComponent(id)}`,{state:{axisTaskScope:sourceScope.current,taskSource:source}});
  },[navigate,taskSource]);
  const createSubtask=useCallback((id:string,title:string)=>commit(w=>{
    const fields=subtaskFields(w,id,title);if(!fields||!canCreateTask(w,planProp??'free'))return w;
    return {...w,tasks:[...w.tasks,makeTask(fields)]};
  },'Subtask created',true,true),[commit,planProp]);

  // Focus the drawer close button once the drawer mounts (the class did
  // this in its setState callback).
  useEffect(() => {
    if (detail) (document.querySelector('.drawer .drawer-close') as HTMLElement | null)?.focus?.();
  }, [detail]);

  const closeMenu = useCallback(() => {
    setMenuFor(null);
    (lastMenuFocusRef.current as HTMLElement | null)?.focus?.();
  }, []);

  const toggleMenu = useCallback(
    (kind: 'task' | 'project', id: string) => {
      if (menuFor?.kind === kind && menuFor?.id === id) {
        closeMenu();
        return;
      }
      lastMenuFocusRef.current = document.activeElement;
      setMenuFor({ kind, id });
    },
    [menuFor, closeMenu],
  );

  const askDelete = useCallback(
    (kind: 'task' | 'project', id: string, expectedArchive?: string) => {
      if(expectedArchive!==undefined && archiveToken(dataRef.current,kind,id)!==expectedArchive){notify('The archived record changed. Review it before deleting.');return;}
      if (kind === 'task') {
        const t = dataRef.current.tasks.find((x) => x.id === id);
        if (!t) return;
        openModal({
          type: 'confirm-delete',
          archiveToken:expectedArchive,
          kind,
          id,
          name: t.title,
          deletionSignature:JSON.stringify(taskDeletionIds(dataRef.current.tasks,id)),
          detail: `The task, its checklist, links and ${taskDeletionIds(dataRef.current.tasks,id).length-1} subtasks (including archived subtasks) will be permanently deleted.`,
        });
      } else {
        const p = dataRef.current.projects.find((x) => x.id === id);
        if (!p) return;
        const impact=projectDeletionImpact(dataRef.current.tasks,id);const n=impact.removed.length;
        openModal({
          type: 'confirm-delete',
          archiveToken:expectedArchive,
          kind,
          id,
          name: p.name,
          deletionSignature:JSON.stringify(impact),
          detail: `The project and its ${n} tasks will be permanently deleted. ${impact.detached.length} subtasks in other projects will become top-level tasks.`,
        });
      }
    },
    [openModal, notify],
  );

  const confirmDelete = useCallback(() => {
    const m = modalRef.current;
    if (!m || m.type !== 'confirm-delete') return;
    if(m.archiveToken!==undefined && (!m.kind || !m.id || archiveToken(dataRef.current,m.kind,m.id)!==m.archiveToken)){closeModal();notify('The archived record changed. Review it before deleting.');return;}
    // Slice 17 (G-04): only navigate/close when the delete actually
    // applied — an invalid workspace leaves the confirmation open with
    // the task/project (and its drawer) intact for a retry.
    // A delete is the one edit with no other way back: there is no trash,
    // so the toast carries the undo and says the task is gone.
    if (m.kind === 'task') {
      if(JSON.stringify(taskDeletionIds(dataRef.current.tasks,m.id as string))!==m.deletionSignature){closeModal();notify('The affected tasks changed. Open Delete again to review them.');return;}
      if (commit((w) => deleteTask(w, m.id as string), 'Task deleted', true)) {
        if (detail === m.id) closeDetail();
        if (window.location.pathname === `/task/${encodeURIComponent(m.id as string)}` || window.location.pathname === `/task/${m.id}`) {
          navigateTo(taskSource?.path ?? '/board');
        }
        closeModal();
      }
    } else {
      // Deleting a project takes its tasks with it, so the undo matters
      // more here, not less: one click puts the project and every task
      // back in the same place.
      if(JSON.stringify(projectDeletionImpact(dataRef.current.tasks,m.id as string))!==m.deletionSignature){closeModal();notify('The affected tasks changed. Open Delete again to review them.');return;}
      if (commit((w) => deleteProject(w, m.id as string), 'Project deleted', true)) {
        // Project delete reads the current project from the route: the class
        // compared `this.state.projectId`; the router equivalent is the
        // pathname.
        if (window.location.pathname === `/projects/${m.id}`) navigateTo('/projects');
        if (detail) {
          const t = dataRef.current.tasks.find((x) => x.id === detail);
          if (t?.projectId === m.id) closeDetail();
        }
        closeModal();
      }
    }
  }, [commit, closeDetail, detail, navigateTo, closeModal, notify, taskSource]);

  // Theme: resolve the stored preference and follow the OS live while it
  // is 'system' (matchMedia listener, §1.10 — not load-only).
  useEffect(() => {
    const apply = () => {
      const resolved = resolveTheme(theme, !!window.matchMedia?.('(prefers-color-scheme: light)').matches);
      setResolvedTheme(resolved);
      document.documentElement.dataset.theme = resolved;
    };
    apply();
    if (theme !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  // Reduced motion: the toggle writes `data-motion="reduced"` on <html>;
  // 'auto' removes it and the OS media query decides.
  useEffect(() => {
    if (isReducedMotionStored(motion)) document.documentElement.dataset.motion = 'reduced';
    else delete document.documentElement.dataset.motion;
  }, [motion]);

  const setTheme = useCallback((t: string) => {
    const next = isValidTheme(t) ? t : 'dark';
    try {
      localStorage.setItem('axis.theme', next);
    } catch {
      // private mode: theme still switches for this session.
    }
    setThemeState(next);
  }, []);

  const setMotion = useCallback((m: string) => {
    const next = m === 'reduced' ? 'reduced' : 'auto';
    try {
      localStorage.setItem('axis.motion', next);
    } catch {
      // private mode.
    }
    setMotionState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    // Sidebar toggle: switch to the explicit opposite of the *resolved*
    // theme, so it works from 'system' too (and names the target, §3.17).
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

  const setDensity = useCallback((d: string) => {
    try {
      localStorage.setItem('axis.density', d);
    } catch {
      // private mode.
    }
    setDensityState(d);
  }, []);

  const exportData = useCallback(() => {
    // One snapshot, stamped with its own counts, then parsed back and checked
    // against them before it is offered. The stamp is what makes a short
    // capture impossible to mistake later: a file holding fewer rows than it
    // declares is refused by the import by name, instead of looking like a
    // valid restore file that quietly loses most of the board.
    const snapshot = dataRef.current;
    const doc = withExportMeta(snapshot, revisionRef.current);
    const json = JSON.stringify(doc, null, 2);
    const check = verifyExportMeta(JSON.parse(json));
    if (!check.ok) {
      notify(check.message ?? 'Export failed: the workspace changed while it was written. Try again.');
      return;
    }
    const active = snapshot.tasks.filter((t) => !t.archivedAt).length;
    const a = document.createElement('a');
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.href = url;
    a.download = `axis-${today()}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`Workspace exported: ${snapshot.tasks.length} tasks (${active} active, ${snapshot.tasks.length - active} archived), ${snapshot.projects.length} projects`);
  }, [notify]);

  const exportMarkdown = useCallback(() => {
    const a = document.createElement('a');
    const doc = dataRef.current;
    const url = URL.createObjectURL(new Blob([workspaceToMarkdown(doc)], { type: 'text/markdown' }));
    a.href = url;
    a.download = markdownFilename();
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(COPY.notice.exportMarkdown);
  }, [notify]);

  const deleteLocalData = useCallback(() => {
    // Phase 5 (portal, local mode): "Delete local data". Cloud mode has
    // an account to delete instead — this is a no-op there.
    if (remote || corrupt) return;
    try {
      // The empty workspace is stored, not removed: removing the key
      // would make the next load re-seed the sample workspace.
      localStorage.setItem(storageKey, JSON.stringify(emptyWorkspace()));
      localStorage.removeItem(firstRunKey);
      for (const { key } of corruptEntries()) {
        try {
          localStorage.removeItem(key);
        } catch {
          // private mode: the copy stays; the workspace is still empty.
        }
      }
    } catch {
      setError('Local data could not be deleted. Check storage access and try again.');
      return;
    }
    dataRef.current = emptyWorkspace();
    setData(emptyWorkspace());
    setCorrupt(null);
    setFirstRun(false);
    notify(COPY.notice.deletedLocal);
  }, [remote, notify, corrupt]);

  const restoreCorrupt = useCallback(() => {
    if (!corrupt?.key) return;
    try {
      if (localStorage.getItem(storageKey) !== corrupt.raw || localStorage.getItem(corrupt.key) !== corrupt.raw) {setRestoreError('The saved data changed. Reload before recovering it.');return;}
    } catch {setRestoreError('Browser storage is unavailable. Reload when access returns.');return;}
    const found = pickRestorableCopy(corruptEntries());
    if (!found) {
      setRestoreError('That saved copy could not be read either. It has been kept. You can start fresh below.');
      return;
    }
    recoveryWrite.current = true;
    const restored = commit(found.data, 'Workspace restored', true);
    recoveryWrite.current = false;
    if (restored) {
      // The restored workspace is the user's own data, not the fixture.
      markFirstRunSeen();
      setFirstRun(false);
      setCorrupt(null);
      setRestoreError(null);
    }
  }, [commit, corrupt]);

  const startFresh = useCallback(() => {
    if (!corrupt?.key) return;
    try {
      if (localStorage.getItem(storageKey) !== corrupt.raw || localStorage.getItem(corrupt.key) !== corrupt.raw) {setRestoreError('The saved data changed. Reload before recovering it.');return;}
    } catch {setRestoreError('Browser storage is unavailable. Reload when access returns.');return;}
    // The original remains under the backup key before any replacement.
    recoveryWrite.current = true;
    const started = commit(emptyWorkspace(), 'Started with an empty workspace');
    recoveryWrite.current = false;
    if (started) {
      // An empty workspace is a real empty state, not a first run.
      markFirstRunSeen();
      setFirstRun(false);
      setCorrupt(null);
      setRestoreError(null);
    }
  }, [commit, corrupt]);

  const importData = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      if (!f) return;
      f.text()
        .then((s) => {
          const parsed = JSON.parse(s);
          // A capture that does not hold what it says it holds is refused
          // here, by name, rather than restored as a shorter board.
          const completeness = verifyExportMeta(parsed);
          if (!completeness.ok) {
            notify(completeness.message ?? COPY.notice.incompleteBackup);
            return;
          }
          // Slice 5.2: a backup from a newer version of Axis is refused
          // with its own words, not a generic format error — importing
          // it would silently drop fields this version does not know.
          if (isNewerVersionWorkspace(parsed)) {
            notify(COPY.notice.newerBackup);
            return;
          }
          // Phase 7 review F2: validate whole, then normalise BEFORE
          // the replace is offered. A v1 backup becomes explicit v2
          // (goal collections present, every goal link an explicit
          // null), so importing it over a workspace with goal data
          // actually replaces — the save delta clears links instead of
          // omitting them, and preserve-on-omit cannot keep a link to a
          // goal the same delta deletes (which made every save fail
          // with "Missing goal" after the local state had already
          // replaced). Normalising also canonicalises a v2 backup
          // (e.g. a milestone-only task gains its goal) before commit,
          // not on the next reload.
          const parsedData = prepareWorkspaceImport(stripExportMeta(parsed));
          openModal({ type: 'replace', data: parsedData, label: 'Replace workspace with this backup?' });
        })
        .catch(() => notify(COPY.notice.invalidBackup));
      e.target.value = '';
    },
    [notify, openModal],
  );

  const checkReminders = useCallback(() => {
    const settings = dataRef.current.settings;
    if (!settings?.remindersEnabled || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    // The queue is keyed on the planning date, not on `due` alone: a task
    // dated on its page (expectedDate) used to have no reminder at all, and a
    // plan date that had passed was announced as overdue, which is the
    // deadline's word alone (docs/DATES.md).
    const { late, today: dueToday } = reminderGroups(dataRef.current.tasks);
    for (const t of [...late, ...dueToday]) {
      if (notifiedRef.current.has(t.id)) continue;
      notifiedRef.current.add(t.id);
      try {
        const n = new Notification(reminderTitle(t), { body: t.title });
        n.onclick = () => window.focus();
      } catch {
        // Notification construction can throw (e.g. blocked origin).
      }
    }
  }, []);

  // Mount: corrupt focus, done-age policy, reminders.
  // (The class's componentDidMount, unchanged in effect. Theme is applied
  // by the theme effect above, not here.)
  useEffect(() => {
    if (corrupt) {
      (document.querySelector('.corrupt-error h1') as HTMLElement | null)?.focus?.();
    } else if (!recoveryPending.current) {
      const aged = applyDoneAgePolicy(dataRef.current);
      if (aged !== dataRef.current) {
        const n =
          dataRef.current.tasks.filter((t) => t.status === 'done' && !t.archivedAt).length -
          aged.tasks.filter((t) => t.status === 'done' && !t.archivedAt).length;
        commit(
          aged,
          n ? `Archived ${n} completed task${n === 1 ? '' : 's'} older than ${dataRef.current.settings?.doneAgeDays} days` : null,
        );
      }
    }
    checkReminders();
    reminderTimerRef.current = window.setInterval(checkReminders, 5 * 60 * 1000);
    return () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
      if (reminderTimerRef.current !== undefined) window.clearInterval(reminderTimerRef.current);
    };
    // Runs once, like componentDidMount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global keys: Ctrl/Cmd+K search, Tab trap in modal/drawer, Esc, N.
  // (The class's `keys` handler, unchanged in behaviour.)
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      const target = e.target instanceof Element ? e.target : document.activeElement;
      const editing = !!target?.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]');
      const shortcut = shellShortcut(e,editing);
      if (shortcut === 'search' && !modal && !detail && !menu) {
        e.preventDefault();
        openModal({ type: 'search', query: '' });
        return;
      }
      if (e.key === 'Tab' && !modal && detail) {
        const panel = document.querySelector('.drawer');
        if (!panel) return;
        const nodes = [...panel.querySelectorAll('button,input,select,textarea,a[href],summary,[tabindex]:not([tabindex="-1"])')].filter(
          (n) => !(n as HTMLButtonElement).disabled && !n.closest('[inert]') && n.getClientRects().length,
        ) as HTMLElement[];
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
      if (e.key === 'Escape') {
        // Mounted Radix layers own Escape (including their nested popovers).
        // The provider only handles lazy-loading fallback or non-Radix menus.
        if (modal) { if (!document.querySelector('.modal')) closeModal(); }
        else if (detail) { if (!document.querySelector('.drawer')) closeDetail(); }
        else if (menuFor) closeMenu();
        else if (menu) setMenu(false);
      }
      if (shortcut === 'capture' && !modal && !detail && !menu && !menuFor) {
        e.preventDefault();
        const {projectId,inbox} = shellCaptureContext(pathname,dataRef.current.projects);
        openCapture('todo',projectId,null,inbox);
      }
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [modal, detail, menu, menuFor, pathname, openModal, closeModal, closeDetail, closeMenu, openCapture]);

  // Phase 5 (D-84): plan + usage for the context. Cloud mode uses the
  // workspace GET snapshot (server counts); local mode uses the free plan
  // with usage computed live from the local workspace — writesToday /
  // writesLimit are null there (no write budget in local mode).
  const plan: Plan = planProp ?? 'free';
  const trialEndsAt: string | null = trialEndsAtProp ?? null;
  const usage: PlanUsage =
    usageProp ?? {
      activeTasks: activeTaskCount(data),
      projects: activeProjectCount(data),
      taskCap: plan === 'unlimited' ? null : planCaps(plan).activeTasks,
      projectCap: plan === 'unlimited' ? null : planCaps(plan).projects,
      writesToday: null,
      writesLimit: null,
    };

  // The banner's one action: send the workspace again. `remote.save`
  // queues the current state and flushes, the same path a normal edit
  // takes, so a retry cannot invent a state the app would not save.
  const retrySave = useCallback(() => {
    if (!remote || recoveryPending.current || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    remote
      .save(dataRef.current, revisionRef.current)
      .then((result) => {
        revisionRef.current = result.revision;
        savingRef.current = false;
        setSaving(false);
        setSaveFailure(result.notice?.queued ? describeSaveFailure({status:429,draftSaved:result.notice.draftSaved}) : null);
        setError(null);
        applySaveRepairs(result);
        if (result.notice) notify(result.notice.message);
        else notify(COPY.notice.savedCloud);
      })
      .catch((e: unknown) => {
        savingRef.current = false;
        setSaving(false);
        setSaveFailure(describeSaveFailure(e));
        // Slice 5.2 (B1): same as commit's catch — a failed retry can
        // carry repairs on the error, and they must be applied or the
        // next save resurrects the deleted goal.
        if (e && typeof e === 'object' && (Array.isArray((e as { repairs?: unknown }).repairs) || (e as { syncedWorkspace?: unknown }).syncedWorkspace)) {
          applySaveRepairs(e as { repairs?: GoalRepairEntry[]; syncedWorkspace?: Workspace; rebaseBase?: Workspace });
        }
      });
  }, [remote, notify, applySaveRepairs]);

  // The banner's copy of a change that never reached the server lives on this
  // device. Putting it back re-applies it and saves it through the same path
  // as any other edit; dismissing it throws that copy away on purpose.
  const restoreDraft = useCallback(() => {
    if (!remote?.draftScope || !recoveryPending.current) return;
    const draft = readDraft(remote.draftScope);
    if (!draft || !sameWorkspace(draft.workspace, initialDraft?.workspace)) {
      setError('The recovery copy changed in another tab. Reload to review it.');
      return;
    }
    if (!window.confirm('Replace the current workspace with the saved recovery copy? Changes made elsewhere may be replaced. Cancel to export the current workspace first.')) return;
    captureNow();
    recoveryPending.current = false;
    // The adapter keeps its own copy until server acknowledgement.
    if (!commit(draft.workspace, 'Change put back')) recoveryPending.current = true;
  }, [commit, remote, initialDraft]);

  const dismissSaveFailure = useCallback(() => {
    if (recoveryPending.current) {
      if (!remote?.draftScope || !window.confirm('Discard this saved recovery copy? The current workspace will stay unchanged.')) return;
      const current = readDraft(remote.draftScope);
      if (!current || !sameWorkspace(current.workspace, initialDraft?.workspace) || !clearDraft(remote.draftScope, current.workspace)) {
        setError('The recovery copy could not be discarded safely. Reload to review it.');
        return;
      }
      recoveryPending.current = false;
    }
    setSaveFailure(null);
    setError(null);
  }, [remote, initialDraft]);

  // Slice 5.2 (§6.5): the repair banner's actions. Repair all strips the
  // broken task/project goal links and saves the result; links that
  // cannot be stripped (a goal's parent, a milestone's owner) stay, the
  // commit refuses, and the banner stays with the remaining count.
  const repairGoalLinks = useCallback(() => {
    const { workspace: stripped, repaired } = stripDanglingGoalLinks(dataRef.current);
    if (repaired.length === 0) {
      // Nothing strippable — but do not clear the banner blindly: the
      // remaining links may be unrepairable kinds (a goal's parent, a
      // milestone's owner) that the banner still needs to explain.
      const remaining = findDanglingGoalLinks(dataRef.current);
      setGoalRepair(remaining.length > 0 ? { count: remaining.length, links: remaining, dismissed: false } : null);
      return;
    }
    const n = repaired.length;
    if (commit(stripped, `Removed ${n} broken goal link${n === 1 ? '' : 's'}`)) {
      const remaining = findDanglingGoalLinks(stripped);
      setGoalRepair(remaining.length > 0 ? { count: remaining.length, links: remaining, dismissed: false } : null);
    }
  }, [commit]);

  const dismissGoalRepair = useCallback(() => {
    setGoalRepair((g) => (g ? { ...g, dismissed: true } : null));
  }, []);

  // Keep the latest banner in a ref so the background-save handler below can
  // tell whether a banner is up without re-subscribing on every render.
  useEffect(() => {
    saveFailureRef.current = saveFailure;
  }, [saveFailure]);

  // A save the adapter sends by itself (the connection came back, the tab
  // came back) can land while the banner is still saying it did not save.
  // Clear it then, so the screen never claims a change is unsaved after it
  // reached the server.
  useEffect(() => {
    if (!remote?.onSynced) return;
    return remote.onSynced(() => {
      if (!saveFailureRef.current) return;
      setSaveFailure(null);
      setError(null);
      notify(COPY.notice.savedCloud);
    });
  }, [remote, notify]);

  // A change that never reached the server is kept on this device. If this
  // load came up with a different workspace, offer the copy back instead of
  // letting the reload quietly drop it. A copy that matches what is already
  // here is stale and is removed without saying anything.
  useEffect(() => {
    if (!remote?.draftScope || !initialDraft || recoveryPending.current) return;
    const current = readDraft(remote.draftScope);
    if (current && sameWorkspace(current.workspace, initialDraft.workspace) && sameWorkspace(current.workspace, dataRef.current)) clearDraft(remote.draftScope, current.workspace);
  }, [remote, initialDraft]);

  const value: AxisContextValue = {
    remote: !!remote,
    signOut,
    authInfo,
    linkEmail,
    plan,
    trialEndsAt,
    usage,
    accountApi,
    adminApi,
    data,
    corrupt,
    restoreError,
    theme,
    resolvedTheme,
    motion,
    density,
    toast,
    menu,
    menuFor,
    saving,
    error,
    detail,
    modal,
    commit,
    // Slice 18 (D-47): the welcome panel shows in cloud mode too now,
    // driven by the server-side flag — `firstRunSeen === false` means a
    // new cloud account. Local mode keeps its own flag (see
    // `firstRunKey`); the two are independent.
    // D-125: and only for an account that loaded empty (see `loadedEmpty`).
    firstRun: remote ? cloudFirstRunSeen === false && loadedEmpty : firstRun,
    dismissFirstRun,
    notify,
    patchTask,
    patchProject,
    move,
    promoteInbox,
    reorder,
    setQuadrant,
    setTurn,
    moveSection,
    navigateTo,
    openModal,
    closeModal,
    modalPatch,
    openCapture,
    createTask,
    createProject,
    openDetail,
    taskSource,openTaskPage,createSubtask,
    closeDetail,
    toggleMenu,
    closeMenu,
    askDelete,
    confirmDelete,
    setMenu,
    toggleTheme,
    setTheme,
    setMotion,
    setDensity,
    exportData,
    exportMarkdown,
    deleteLocalData,
    restoreCorrupt,
    startFresh,
    importData,
    dismissError: () => setError(null),
    saveFailure,
    retrySave,
    goalRepair,
    repairGoalLinks,
    dismissGoalRepair,
    restoreDraft,
    dismissSaveFailure,
    dismissToast: () => setToast(null),
    pauseToast,
    resumeToast,
  };

  return <AxisContext.Provider value={value}>{children}</AxisContext.Provider>;
}
