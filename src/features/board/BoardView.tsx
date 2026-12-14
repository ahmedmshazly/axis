import { COPY, priorityName, visibilityLabel } from '../../copy.mjs';
// Board and Matrix share URL filters and domain task actions. Operation
// Direction 20 reconciles display scope, threshold windowing and explicit
// reorder identity; Matrix and Next move-specific ranking remain separate.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AskBox } from '../filters/AskBox.js';
import type {FilterState} from '../filters/use-filters.js';
import { useFilters } from '../filters/use-filters.js';
import { FilterChips, DetailFilters } from '../filters/FilterControls.js';
import { restrictiveKey } from '../filters/filter-state.mjs';
import { QUADRANTS, STATUSES, effectiveGoalForTask, goalDisplayName, lensCounts, mineTasks, quadrant, turnBucketOf } from '../../domain.mjs';
import { deriveChecklist } from '../../onboarding.mjs';
import { GettingStarted } from '../onboarding/GettingStarted.js';
import type { Status, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { IdentityLabel, useIdentityRegistry } from '../../components/Identity.js';
import { Button, DragList, Select } from '../../components/ui/index.js';
import type { DragItem, DragRenderApi } from '../../components/ui/index.js';
import { boardWindow, boardReorder, visibleBoardScope, boardFocusReason, matrixAccounting, matrixSelected, matrixRecoveryPatch, matrixMoveNotice, workflowEmpty, workflowHidden, workflowMoveNotice } from './board-scope.mjs';
import { NEXT_MOVE_COLUMNS, nextMoveOrder, nextMoveGroups, nextMoveAccounting, nextMoveEmpty, WRITABLE_TURNS } from './next-move.mjs';
import {StateFigure} from '../../components/StateFigure.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { TaskCard } from './TaskCard.js';
import { focusReading } from '../focus/focus-contract.mjs';
import { cardDay } from './card-presentation.mjs';
import { registerCapture, useFlip } from '../../../web/src/motion/index.js';
import {
  EFFORT_LEVELS,
  classifyHorizon,
  computeDailyLoad,
  horizonDaysOf,
  dailyCapacityOf,
  localToday,
  resolveUserTimezone,
  shiftIsoDate,
} from '../../horizon.mjs';
import { Popover } from '../../components/ui/index.js';


// Windowing (§3.33): start windowing above this many visible tasks; each
// column/cell then renders its first COLUMN_WINDOW cards + a "Show all".
const VIRTUALIZE_AT = 200;
const COLUMN_WINDOW = 40;

// Next move has six derived categories. Its rank model is not Workflow.
const TURN_COLUMNS: Array<readonly [string, string]> = [...NEXT_MOVE_COLUMNS];

export function BoardView() {
  const { data, density, move: moveTask, reorder: reorderTask, setQuadrant: setQuadrantTask, setTurn, patchTask, commit, navigateTo, openCapture, openDetail, askDelete, remote, firstRun } = useAxis();
  const filters=useFilters();
  const {state:filterState,patch:updateParams}=filters;
  const [day, setDay] = useState(() => localToday(data.settings));
  useEffect(() => {
    const refresh = () => setDay(localToday(data.settings));
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh); };
  }, [data.settings]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [runwayPopoverOpen, setRunwayPopoverOpen] = useState(false);
  const [laterOpen, setLaterOpen] = useState(false);
  const [mobileStatus, setMobileStatus] = useState('todo');
  const [matrixSelection, setMatrixSelection] = useState<{priority:string,q:string} | null>(null);
  const [matrixNotice, setMatrixNotice] = useState('');
  const matrixMapRef = useRef<HTMLDivElement | null>(null);
  const pendingMatrixFocus = useRef<{id:string,q:string} | null>(null);
  const pendingRecoveryFocus = useRef(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropStatus, setDropStatus] = useState<string | null>(null);
  const [dropQuadrant, setDropQuadrant] = useState<string | null>(null);
  const [workflowNotice, setWorkflowNotice] = useState('');
  const [lensNotice, setLensNotice] = useState<string | null>(null);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const dragIdRef = useRef<string | null>(null);
  const dragContextRef = useRef<{revision:Task[],scope:string}|null>(null);
  const kanbanRef = useRef<HTMLDivElement | null>(null);
  // Motion (docs/MOTION-WIRING.md): capture where every card is, then let the
  // three actions that move a card run. The displaced cards close the gap in
  // the same frame and settle; the moved card travels from where it was.
  const { capture } = useFlip(kanbanRef);
  // A change that does not come from the board (undo restoring a snapshot,
  // an import, a restore from backup) still has to be measured before it
  // lands, or the cards jump. The board registers its capture while it is
  // mounted and those paths call captureNow().
  useEffect(() => {
    registerCapture(capture);
    return () => registerCapture(null);
  }, [capture]);

  const filterProject = filterState.project;
  // Slice 5.6 (UX §5.6): goal filter — 'all' (default), 'none' ("No
  // goal"), or a goal id. Lives in the URL like the other filters, via
  // the same `updateParams` (non-default values only).
  const filterGoal = filterState.goal;
  const priority = filterState.priority;
  const matrix = filterState.view === 'matrix';
  // The lens is its own parameter, not `view`: `view` already means
  // board|matrix, and reusing it would break every saved board link.
  const lens = filterState.lens;
  // Actor & autonomy (slice 1): the kill switch. 'off' renders the board
  // exactly as it was before the feature existed.
  const showActor = data.settings?.actorModel === 'on';
  const mineCount = useMemo(() => (showActor ? mineTasks(data.tasks, data.projects, data.goals ?? []).length : 0), [showActor, data.tasks, data.projects, data.goals]);
  const runwayActive = !matrix && !showActor && (filterState.horizon ?? 'runway') === 'runway' && !filterState.q.trim() && filterState.priority === 'all' && filterState.status.length === 0;
  const showBacklog = runwayActive ? false : filterState.show.backlog;
  const showDone = runwayActive ? false : filterState.show.done;
  const horizonDays = horizonDaysOf(data.settings);
  const capacityMinutes = dailyCapacityOf(data.settings);
  const userTimezone = resolveUserTimezone(data.settings);

  const updateHorizonSettings = useCallback((patch: { horizonDays?: number; dailyCapacityMinutes?: number }) => {
    commit((w) => ({
      ...w,
      settings: { ...(w.settings ?? { doneAgeDays: 30, remindersEnabled: false, actorModel: 'off', staleAfterHours: 72 }), ...patch },
    }), 'Runway preferences updated');
  }, [commit]);

  const snoozeTask = useCallback((id: string) => {
    capture();
    patchTask(id, { deferUntil: shiftIsoDate(day, 1) }, 'Task snoozed until tomorrow');
  }, [capture, patchTask, day]);

  const pullIntoRunway = useCallback((t: Task) => {
    capture();
    patchTask(
      t.id,
      {
        startDate: day,
        deferUntil: null,
        status: t.status === 'backlog' ? 'todo' : t.status,
      },
      'Pulled into active runway',
    );
  }, [capture, patchTask, day]);

  const move = useCallback((id: string, status: Status, before?: string | null) => {
    const focused = document.activeElement as HTMLElement | null;
    capture();
    const accepted = moveTask(id, status, before);
    if (!accepted) return false;
    const label = STATUSES.find(([v])=>v===status)?.[1] ?? status;
    setWorkflowNotice(workflowMoveNotice(status,label,showBacklog,showDone) ?? '');
    // On a disappearing card, preserve logical keyboard orientation without
    // taking focus away from a still mounted control or an opened overlay.
    if (focused && focused!==document.body) window.requestAnimationFrame(()=>{
      const current=document.activeElement as HTMLElement|null;
      if ((!focused.isConnected || !focused.getClientRects().length) && (!current || current===document.body || !current.isConnected || !current.getClientRects().length)) document.getElementById('board-page-heading')?.focus();
    });
    return true;
  }, [capture,moveTask,showBacklog,showDone]);
  const reorder = useCallback((id: string,status: Status,before?: string|null) => {
    capture();
    return reorderTask(id,status,before);
  }, [capture,reorderTask]);

  const settledQuery=filterState.q;
  const [detailOpen,setDetailOpen]=useState(false);
  const [editKey,setEditKey]=useState('');
  const closeDetails=(restore=true)=>{setDetailOpen(false);if(restore)document.getElementById('filter-toggle')?.focus()};
  const editFilter=(key:string)=>{if(['project','goal','priority','q'].includes(key)){setFiltersOpen(true);requestAnimationFrame(()=>document.querySelector<HTMLElement>(key==='q'?'[aria-label="Search or describe tasks"]':`[aria-label="Filter ${key==='priority'?'priorities':key+'s'}"]`)?.focus());}else{setEditKey(key);setDetailOpen(true)}};
  const ps = data.projects;
  const projectById = useMemo(() => new Map(ps.map((p) => [p.id, p])), [ps]);
  // A task's turn bucket. `null` means settled (verified done) or not
  // started (backlog / nothing to do yet): both live in the collapsed
  // chips, not in a column.
  const turnById = useMemo(()=>new Map(data.tasks.map(t=>[t.id,turnBucketOf(t,t.projectId?projectById.get(t.projectId):undefined,effectiveGoalForTask(t,ps,data.goals ?? []).goal)])),[data.tasks,projectById,ps,data.goals]);
  const turnBucket = useCallback((t:Task)=>turnById.get(t.id) ?? null,[turnById]);

  const taskById = useMemo(() => new Map(data.tasks.map((t) => [t.id, t])), [data.tasks]);
  // Slice 5.6 (UX §5.6): the goal filter's options — "All goals", "No
  // goal", each non-archived goal, subgoals indented under their parent
  // (the shared Select has no option groups — D-5.5-1 — so the indented
  // flat form is used, as in the drawer). A selected goal that is no
  // longer offered (archived since, or deleted) stays in the options so
  // the trigger never renders blank: archived with its title + marker,
  // deleted as "Goal unavailable" (the drawer pattern, D-5.5-5).
  const goals = data.goals || [];
  const identities = useIdentityRegistry(ps, data.goals);
  const goalsById = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals]);
  const goalOptions: Array<readonly [string, string]> = useMemo(() => {
    const active = goals.filter((g) => g.archivedAt == null);
    const opts: Array<readonly [string, string]> = [
      ['all', COPY.filter.anyGoal],
      ['none', 'No goal'],
    ];
    for (const g of active.filter((x) => x.parentId == null).sort((a, b) => a.order - b.order)) {
      opts.push([g.id, g.title]);
      for (const s of active.filter((x) => x.parentId === g.id).sort((a, b) => a.order - b.order)) {
        opts.push([s.id, `— ${s.title}`]);
      }
    }
    if (filterGoal !== 'all' && filterGoal !== 'none' && !opts.some(([v]) => v === filterGoal)) {
      const selected = goalsById.get(filterGoal);
      opts.push([filterGoal, selected ? `${selected.title} (archived)` : 'Goal unavailable']);
    }
    return opts;
  }, [goals, goalsById, filterGoal]);
  // Slice 5.6: the goal filter composes by intersection with every other
  // filter — a task must satisfy ALL of them. It is applied here, in
  // `all`, so the priority tiles' counts (computed over `all`) and the
  // Matrix cells (derived from `filtered`, below) both honour it — the
  // G-16 rule: Hide toggles were dead in Matrix until fixed, and the goal
  // filter must not repeat that mistake.
  const eligible = useMemo(() => data.tasks.filter(t => !t.archivedAt && !t.inbox && (!t.projectId || !['archived', 'on hold', 'completed'].includes(projectById.get(t.projectId)?.status ?? ''))), [data.tasks, projectById]);
  const childrenByParent=useMemo(()=>{const map=new Map<string,Task[]>();for(const t of data.tasks){if(!t.parentId)continue;const list=map.get(t.parentId)??[];list.push(t);map.set(t.parentId,list);}return map},[data.tasks]);
  const horizonById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof classifyHorizon>>();
    for (const t of eligible) map.set(t.id, classifyHorizon(t, childrenByParent.get(t.id), day, data.settings));
    return map;
  }, [eligible, childrenByParent, day, data.settings]);
  const dailyLoad = useMemo(() => computeDailyLoad(eligible, childrenByParent, day, data.settings), [eligible, childrenByParent, day, data.settings]);
  const all = useMemo(()=>eligible.filter(t=>filters.match(t,true)),[eligible,filters.match]);
  const runwayFiltered = useMemo(() => {
    if (!runwayActive) return { shown: all, later: [] as Task[] };
    const shown: Task[] = [];
    const later: Task[] = [];
    for (const t of all) {
      if (t.status === 'done') continue;
      const h = horizonById.get(t.id);
      if (h?.inRunway && t.status !== 'backlog') shown.push(t);
      else later.push(t);
    }
    return { shown, later };
  }, [runwayActive, all, horizonById]);
  const turnLens = showActor && lens === 'turn';
  const scope = useMemo(()=>visibleBoardScope(runwayFiltered.shown, {showBacklog,showDone,matrix,turnLens}, turnBucket, quadrant),[runwayFiltered.shown,showBacklog,showDone,matrix,turnLens,turnBucket]);
  const baselineScope=useMemo(()=>visibleBoardScope(eligible,{showBacklog:filterState.show.backlog,showDone:filterState.show.done,matrix,turnLens},turnBucket,quadrant),[eligible,filterState.show.backlog,filterState.show.done,matrix,turnLens,turnBucket]);
  const denominator=baselineScope.renderable.length;
  const askCount=(s:FilterState)=>{const matches=eligible.filter(t=>filters.matchState(t,s));const scoped=visibleBoardScope(matches,{showBacklog,showDone,matrix,turnLens},turnBucket,quadrant);return {matching:scoped.renderable.length,denominator,excluded:matches.length-scoped.renderable.length}};
  const filtered:Task[]=useMemo(()=>scope.renderable.filter((t:Task)=>priority==='all'||quadrant(t)===priority),[scope,priority]);
  const narrowest=restrictiveKey(baselineScope.renderable.map((t:Task)=>filters.facts.get(t.id)!),filterState,filters.unsupported);
  const hiddenWorkflow = useMemo(()=>workflowHidden(all,{showBacklog,showDone}),[all,showBacklog,showDone]);
  const matrixTasks = filtered;
  const recs = useMemo(() => focusReading(data.tasks, ps, day).recommendations, [data.tasks, ps, day]);
  const quadrantCounts = useMemo<Record<string, number>>(() => lensCounts(matrix ? scope.visible : scope.renderable), [scope, matrix]);
  const matrixCounts = useMemo(() => matrixAccounting(scope.visible, priority, quadrant), [scope, priority]);
  const turnCounts = useMemo(()=>nextMoveAccounting(scope.visible,turnBucket,quadrant,priority,matrix),[scope,turnBucket,priority,matrix]);
  const matrixMatching = useMemo(()=>matrixAccounting(turnLens ? scope.visible.filter((t: Task)=>turnBucket(t)!=null) : scope.visible, priority, quadrant).matching,[scope,priority,turnLens,turnBucket]);
  const activeQuadrant = matrixSelected(priority, matrixSelection, matrixMatching);
  const inspectQuadrant = (q: string) => {
    setMatrixSelection({priority,q});
    // Wait for CSS-selected mobile cell to become visible before moving focus.
    window.requestAnimationFrame(() => document.getElementById(`matrix-heading-${q}`)?.focus());
  };
  const returnToMap = (q: string) => document.getElementById(`matrix-nav-${q}`)?.focus();
  const setQuadrant = useCallback((id: string, q: string) => {
    const t = data.tasks.find(t=>t.id===id);
    if(!t || quadrant(t)===q || !QUADRANTS.some(([v])=>v===q)) return;
    capture();
    if(matrix) pendingMatrixFocus.current={id,q};
    if(!setQuadrantTask(id,q)) pendingMatrixFocus.current=null;
  }, [data.tasks,capture,setQuadrantTask,matrix]);
  // Announce a locally observed priority change, not a remote-save guarantee.
  useEffect(()=>{
    const pending=pendingMatrixFocus.current;
    if(!pending||!matrix) return;
    const t=data.tasks.find(t=>t.id===pending.id);
    if(!t||quadrant(t)!==pending.q)return;
    pendingMatrixFocus.current=null;
    setMatrixNotice(matrixMoveNotice(pending.q,priority,QUADRANTS.find(([q])=>q===pending.q)?.[1]??pending.q));
    const frame=window.requestAnimationFrame(()=>{
      const focused=document.activeElement as HTMLElement|null;
      if(!focused||focused===document.body||!focused.isConnected||!focused.getClientRects().length){
        const target=document.getElementById(`matrix-nav-${activeQuadrant}`) as HTMLButtonElement|null;
        (target&&!target.disabled?target:document.getElementById('matrix-recover')??matrixMapRef.current)?.focus();
      }
    });
    return ()=>window.cancelAnimationFrame(frame);
  },[data.tasks,matrix,priority,activeQuadrant]);
  useEffect(()=>{setMatrixNotice('');pendingMatrixFocus.current=null;},[matrix,filterProject,filterGoal,priority,settledQuery,showBacklog,showDone]);
  const excludedMatching: Task[] = scope.visible.filter((t: Task) => (priority === 'all' || quadrant(t) === priority) && ((matrix && quadrant(t) === 'none') || (turnLens && turnBucket(t) === null)));
  useEffect(()=>{setWorkflowNotice('');setLensNotice(null);},[matrix,lens,filterProject,filterGoal,priority,settledQuery,showBacklog,showDone]);
  const filtersActive=filters.active.length;
  const clearFilters=()=>filters.clear();
  const statuses = useMemo(
    () => STATUSES.filter(([v]) => (showBacklog || v !== 'backlog') && (showDone || v !== 'done')),
    [showBacklog, showDone],
  );
  // The responsibility lens retains all six categories; within-lane rank
  // editing is explicitly unavailable until Part 24 reconciles its model.
  const columns: Array<readonly [string, string]> = turnLens ? TURN_COLUMNS : statuses;
  // On a phone one lane is on screen at a time. The state is shared by both
  // lenses, so a lane name from the other lens (a status like "todo" while the
  // Turn lens is on) left the picker blank and no lane visible at all — which
  // is what a direct link to /board?lens=turn showed. The lane in use is
  // always one the current lens has.
  const laneStatus = columns.some(([v]) => v === mobileStatus) ? mobileStatus : !turnLens && columns.some(([v])=>v==='todo') ? 'todo' : columns[0][0];
  // Slice 17 (F-04/G-13, §3.25): the real empty board — zero active tasks
  // (archived excluded) with no search or filter narrowing it. Distinct
  // from the first-run panel: the panel is for a fresh sample workspace,
  // this is for a workspace the user has emptied.
  const activeTasks = useMemo(() => data.tasks.filter((t) => !t.archivedAt).length, [data.tasks]);
  const isTrulyEmpty = activeTasks === 0 && filtersActive===0;
  // Phase 5 (§14): the getting-started checklist is derived from the live
  // task list — no storage, so it survives reloads by construction — and
  // is shown only for a genuinely new CLOUD account (remote). In local
  // mode the fixture pre-completes every step, so a checklist there would
  // claim progress the user never made. `nextIncomplete` is the step the
  // panel points at (`aria-current="step"`).
  const checklist = useMemo(() => deriveChecklist(data.tasks), [data.tasks]);
  // D-126 (audit item 1): the checklist moved into the start-here strip.
  // It is cloud-only (the local fixture pre-completes every step) and it
  // disappears once the account has done all three.
  const showChecklist = !!remote && checklist.some((s) => !s.done);

  const columnTasks = useMemo(() => {
    const byStatus: Record<string, Task[]> = {};
    for (const [v] of columns) {
      byStatus[v] = turnLens
        ? filtered.filter((t) => turnBucket(t) === v).sort(nextMoveOrder)
        : filtered.filter((t) => t.status === v).sort((a, b) => a.order - b.order);
    }
    return byStatus;
  }, [filtered, columns, turnLens, turnBucket]);
  const cellTasks = useMemo(() => {
    const byQuadrant: Record<string, Task[]> = {};
    for (const [q] of QUADRANTS.slice(0, 4)) {
      byQuadrant[q] = matrixTasks
        .filter((t) => quadrant(t) === q)
        .sort(turnLens ? (a,b)=>TURN_COLUMNS.findIndex(([v])=>v===turnBucket(a))-TURN_COLUMNS.findIndex(([v])=>v===turnBucket(b))||nextMoveOrder(a,b) : (a,b)=>a.order-b.order);
    }
    return byQuadrant;
  }, [matrixTasks,turnLens,turnBucket]);
  // Windowed tasks are a prefix of the complete, ordered matching set.
  const columnWindow = useMemo(() => {
    const out: Record<string, Task[]> = {};
    for (const [v] of columns) out[v] = boardWindow(columnTasks[v] ?? [], filtered.length, !!expanded[`col:${v}`], VIRTUALIZE_AT, COLUMN_WINDOW);
    return out;
  }, [columnTasks, columns, expanded, filtered.length]);
  const cellWindow = useMemo(() => {
    const out: Record<string, Task[]> = {};
    for (const [q] of QUADRANTS.slice(0, 4)) out[q] = boardWindow(cellTasks[q] ?? [], filtered.length, !!expanded[`cell:${q}`], VIRTUALIZE_AT, COLUMN_WINDOW);
    return out;
  }, [cellTasks, expanded, filtered.length]);
  const columnWindowItems = useMemo(() => {
    const out: Record<string, DragItem[]> = {};
    for (const [v] of columns) out[v] = (columnWindow[v] ?? []).map((t) => ({ id: t.id, label: t.title }));
    return out;
  }, [columnWindow, columns]);
  const cellWindowItems = useMemo(() => {
    const out: Record<string, DragItem[]> = {};
    for (const [q] of QUADRANTS.slice(0, 4)) out[q] = (cellWindow[q] ?? []).map((t) => ({ id: t.id, label: t.title }));
    return out;
  }, [cellWindow]);

  // --- Drag: cross-list drops + DragList lifecycle -----------------------
  const interactionScope = JSON.stringify([filterState,matrix,turnLens,matrix?activeQuadrant:laneStatus]);
  const handleDragChange = useCallback((id: string | null) => {
    dragIdRef.current = id;
    dragContextRef.current = id ? {revision:data.tasks,scope:interactionScope}:null;
    setDraggingId(id);
    if (id === null) {
      setDropStatus(null);
      setDropQuadrant(null);
    }
  }, [data.tasks,interactionScope]);

  const statusOrder = useMemo(() => data.tasks.filter(t => !t.archivedAt && !t.inbox).slice().sort((a,b) => a.order-b.order), [data.tasks]);
  const commitReorder = useCallback((full: Task[], window: Task[], next: DragItem[], id: string) => {
    const change = boardReorder(full, window, next, id, statusOrder);
    if (!change) return false;
    return reorder(change.id, change.status as Status, change.beforeId);
  }, [statusOrder, reorder]);
  const onReorderColumn = useCallback((status: string) => (next: DragItem[], id: string) =>
    !turnLens && commitReorder(columnTasks[status] ?? [], columnWindow[status] ?? [], next, id), [turnLens, commitReorder, columnTasks, columnWindow]);
  const onReorderCell = useCallback((q: string) => (next: DragItem[], id: string) =>
    { const accepted=commitReorder(cellTasks[q] ?? [], cellWindow[q] ?? [], next, id); if(!accepted)setMatrixNotice('This position cannot be saved using the existing same-status order. Move within the same workflow status.'); return accepted; }, [commitReorder, cellTasks, cellWindow]);
  // Clear pointer ownership if a filter, lens or task update invalidates the original list.
  useEffect(() => { handleDragChange(null); }, [filterProject,filterGoal,priority,settledQuery,showBacklog,showDone,matrix,turnLens,data.tasks,handleDragChange]);

  // Slice 5.6 (UX §5.6): clicking a card's goal chip filters the board
  // to that goal and moves focus to the toolbar's goal select, so the
  // action is discoverable and reversible. The select is a Radix trigger
  // (a <button aria-label="Filter goals">), not a native <select>, so
  // focus moves by querying for it — the trigger persists across the
  // param re-render, and the retry covers the lazy Select chunk still
  // loading when the chip is clicked.
  const onGoalChip = useCallback(
    (goalId: string) => {
      setFiltersOpen(true);
      updateParams({ goal: goalId });
      const focusSelect = () => {
        const el = document.querySelector('button[aria-label="Filter goals"]') as HTMLElement | null;
        if (el && el.offsetParent !== null) {
          el.focus();
          return document.activeElement === el;
        }
        return false;
      };
      requestAnimationFrame(() => {
        if (!focusSelect()) window.setTimeout(focusSelect, 160);
      });
    },
    [updateParams],
  );

  const changeNextMove = useCallback((id:string,value:string|null)=>{
    capture();
    const accepted=setTurn(id,value);
    setLensNotice(accepted ? (value===null?'Next move now follows the actor locally.':'Next move changed locally to '+(TURN_COLUMNS.find(([v])=>v===value)?.[1]??value)+'.') : 'No change: this task or destination is unavailable.');
    if(accepted) window.requestAnimationFrame(()=>{const focus=document.activeElement as HTMLElement|null;if(!focus||focus===document.body||!focus.isConnected||!focus.getClientRects().length)document.getElementById('board-page-heading')?.focus();});
    return accepted;
  },[capture,setTurn]);

  const onOwnerFilter=useCallback((key:string)=>updateParams({owner:filterState.owner.includes(key)?filterState.owner:[...filterState.owner,key]}),[updateParams,filterState.owner]);
  const openSourceTask=useCallback((id:string)=>{const t=taskById.get(id);if(!t)return;const group=matrix?(cellTasks[quadrant(t)]??[]).filter(x=>!turnLens||turnBucket(x)===turnBucket(t)):columnTasks[turnLens?turnBucket(t)??'':t.status]??[];openDetail(id,group.map(x=>x.id),matrix?'Matrix':'Board');},[taskById,matrix,cellTasks,columnTasks,turnLens,turnBucket,openDetail]);
  const renderCard = useCallback(
    (item: DragItem, drag: DragRenderApi) => {
      const t = taskById.get(item.id);
      if (!t) return null;
      const resolved = effectiveGoalForTask(t, ps, goals);
      const goalIdentity = resolved.goal ? identities.goals.get(resolved.goal.id) : undefined;
      const goalLabel = resolved.goal ? goalDisplayName(resolved.goal, goals) : null;
      const hInfo = horizonById.get(t.id);
      const effortLabel = hInfo && (!hInfo.effort.inferred || t.effort || t.estimatedMinutes) ? hInfo.effort.short : null;
      const runwayTag =
        hInfo && hInfo.isHeavy && hInfo.bucket === 'now' && hInfo.daysUntilTarget != null && hInfo.daysUntilTarget > 0
          ? `Start now · ${hInfo.daysUntilTarget}d left`
          : null;
      return (
        <TaskCard
          task={t}
          subtasks={childrenByParent.get(t.id)}
          day={day}
          goal={resolved.goal ?? null}
          project={t.projectId ? projectById.get(t.projectId) : undefined}
          projectIdentity={t.projectId ? identities.projects.get(t.projectId) : undefined}
          goalIdentity={goalIdentity && goalLabel && goalIdentity.short === resolved.goal?.title ? {...goalIdentity, short: goalLabel} : goalIdentity}
          view={matrix ? 'matrix' : 'board'}
          dragging={draggingId === t.id}
          dropTarget={drag.dropTarget}
          drag={turnLens ? null : drag}
          nextMove={turnLens ? turnBucket(t) : undefined}
          onChangeNextMove={turnLens ? changeNextMove : undefined}
          move={move}
          setQuadrant={setQuadrant}
          openDetail={openSourceTask}
          askDelete={askDelete}
          highlight={settledQuery}
          goalId={resolved.goal?.id ?? null}
          goalLabel={goalLabel}
          onGoalFilter={onGoalChip}
          onOwnerFilter={onOwnerFilter}
          onSnooze={snoozeTask}
          effortLabel={effortLabel}
          runwayTag={runwayTag}
          showActor={showActor}
        />
      );
    },
    [taskById, projectById, childrenByParent, horizonById, matrix, draggingId, move, setQuadrant, openSourceTask, askDelete, settledQuery, ps, goals, identities, onGoalChip, showActor, day, turnLens, turnBucket, changeNextMove, onOwnerFilter, snoozeTask],
  );

  const onDropColumn = (status: string) => (e: React.DragEvent) => {
    e.preventDefault();
    const id = dragIdRef.current;
    if (!id || dragContextRef.current?.revision!==data.tasks || dragContextRef.current?.scope!==interactionScope || !filtered.some(t => t.id === id)) return;
    // Same-column drops are the DragList's own reorder (its <li> onDrop
    // ran first); only a foreign id moves here.
    if ((columnTasks[status] ?? []).some((t) => t.id === id)) return;
    if (turnLens) {
      // "To check" is derived, not a choice: refusing the drop is the only
      // honest answer, and it says why in the live region rather than
      // silently doing nothing.
      if (!WRITABLE_TURNS.includes(status)) {
        setLensNotice(status==='check'?'To check is derived from a claimed completion. Use task details.':'Unassigned is derived from the actor and owners. Use task details or clear an override.');
        dragIdRef.current = null;
        setDraggingId(null);
        setDropStatus(null);
        return;
      }
      changeNextMove(id, status);
      dragIdRef.current = null;
      setDraggingId(null);
      setDropStatus(null);
      return;
    }
    move(id, status as Status);
    dragIdRef.current = null;
    setDraggingId(null);
    setDropStatus(null);
  };

  const onDropCell = (q: string) => (e: React.DragEvent) => {
    e.preventDefault();
    const id = dragIdRef.current;
    if (!id || dragContextRef.current?.revision!==data.tasks || dragContextRef.current?.scope!==interactionScope || !filtered.some(t => t.id === id)) return;
    const t = taskById.get(id);
    if (!t || quadrant(t) === q) return;
    setQuadrant(id, q);
    dragIdRef.current = null;
    setDraggingId(null);
    setDropQuadrant(null);
  };

  // --- G-03: kanban scroll affordance ------------------------------------
  useEffect(() => {
    const el = kanbanRef.current;
    if (!el) return;
    const measure = () => {
      setCanScrollRight(el.scrollWidth > el.clientWidth + 4 && el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    };
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', measure);
      ro.disconnect();
    };
  }, [columns.length, matrix, turnLens]);

  const recoverUnclassified = () => {pendingRecoveryFocus.current=true;updateParams(matrixRecoveryPatch(),false);};
  useEffect(()=>{if(!matrix&&pendingRecoveryFocus.current){pendingRecoveryFocus.current=false;document.getElementById('board-page-heading')?.focus();}},[matrix]);
  const captureProject = filterProject !== 'all' && filterProject !== 'personal' && projectById.get(filterProject)?.status === 'active' ? filterProject : null;
  const projectOptions: Array<readonly [string, string]> = useMemo(() => {
    const opts: Array<readonly [string, string]> = [
      ['all', COPY.filter.anyProject],
      ['personal', 'Personal'],
      ...ps.filter((p) => p.status !== 'archived').map((p) => [p.id, p.name] as readonly [string, string]),
    ];
    if (filterProject !== 'all' && filterProject !== 'personal' && !opts.some(([v]) => v === filterProject)) {
      const selected = projectById.get(filterProject);
      opts.push([filterProject, selected ? `${selected.name} (archived)` : 'Project unavailable']);
    }
    return opts;
  }, [ps, projectById, filterProject]);
  const priorityOptions: Array<readonly [string, string]> = useMemo(
    () => [
      ['all', COPY.filter.anyPriority],
      ...QUADRANTS.map(([q, l]) => [q, matrix ? `${priorityName(q)} (${matrixCounts.context[q]??0} tasks in scope)` : l] as readonly [string, string]),
    ],
    [matrix,matrixCounts],
  );

  return (
    <div className={`page board-page board-final${matrix?' matrix-final':''}${turnLens?' next-move-final':''}`}>
      <PageTitle
        title={matrix ? 'Your matrix' : runwayActive ? 'Active runway' : 'Your board'}
        headingId="board-page-heading"
        sub={runwayActive ? `Next ${horizonDays} ${horizonDays === 1 ? 'day' : 'days'} weighted by effort and deadlines` : ''}
        actions={
          <div className="board-header-meta">
            <Popover
              open={runwayPopoverOpen}
              onOpenChange={setRunwayPopoverOpen}
              mode="trigger"
              contentClassName="ui-popover-content runway-settings-popover"
              anchor={
                <button
                  type="button"
                  className={`load-pill load-${dailyLoad.status}`}
                  title="Adjust runway window and daily capacity"
                >
                  <span className="load-dot" aria-hidden="true" />
                  <span>{dailyLoad.plannedLabel} / {dailyLoad.capacityLabel}</span>{' '}
                  <span className="load-status-word">{dailyLoad.statusLabel}</span>
                </button>
              }
            >
              <div className="runway-settings-card">
                <div className="runway-settings-head">
                  <strong>Runway &amp; daily capacity</strong>
                  <small>Heavy tasks automatically surface earlier based on effort.</small>
                </div>
                <div className="runway-setting-group">
                  <span>Runway window</span>
                  <div className="runway-preset-row">
                    {[1, 3, 7, 14].map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={`runway-preset-btn${horizonDays === d ? ' active' : ''}`}
                        onClick={() => updateHorizonSettings({ horizonDays: d })}
                      >
                        {d}d
                      </button>
                    ))}
                  </div>
                </div>
                <div className="runway-setting-group">
                  <span>Daily focused budget</span>
                  <div className="runway-preset-row">
                    {[120, 180, 240, 360].map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`runway-preset-btn${capacityMinutes === m ? ' active' : ''}`}
                        onClick={() => updateHorizonSettings({ dailyCapacityMinutes: m })}
                      >
                        {m / 60}h
                      </button>
                    ))}
                  </div>
                </div>
                {dailyLoad.deferCandidate ? (
                  <div className="runway-overload-tip">
                    <p>Today looks full. Snooze <strong>{dailyLoad.deferCandidate.task.title}</strong> to tomorrow?</p>
                    <Button
                      className="button small"
                      onClick={() => {
                        snoozeTask(dailyLoad.deferCandidate!.task.id);
                        setRunwayPopoverOpen(false);
                      }}
                    >
                      Snooze to tomorrow
                    </Button>
                  </div>
                ) : null}
              </div>
            </Popover>
            <div className="date-chip">
              <Icon name="calendar" size={14} />
              {new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', timeZone: userTimezone }).format(new Date())}
            </div>
          </div>
        }
      />

      <div className="board-command-bar">
        <div className="board-mode-controls">
          <div className="view-switch" role="group" aria-label="Board mode">
            <Button
              className={!matrix && (filterState.horizon ?? 'runway') === 'runway' ? 'selected' : ''}
              icon="compass"
              ariaLabel="Active runway view"
              ariaPressed={!matrix && (filterState.horizon ?? 'runway') === 'runway'}
              onClick={() => updateParams({ view: 'board', horizon: 'runway' })}
            >
              Runway
            </Button>
            <Button
              className={!matrix && filterState.horizon === 'all' ? 'selected' : ''}
              icon="board"
              ariaLabel="All work board view"
              ariaPressed={!matrix && filterState.horizon === 'all'}
              onClick={() => updateParams({ view: 'board', horizon: 'all' })}
            >
              All work
            </Button>
            <Button
              className={matrix ? 'selected' : ''}
              icon="grid"
              ariaLabel="Matrix view"
              ariaPressed={matrix}
              onClick={() => updateParams({ view: 'matrix' })}
            >
              Matrix
            </Button>
          </div>
          {showActor ? (
            <div className="view-switch lens-switch" aria-label="Reading lens">
              <button
                type="button"
                className={`button ${!turnLens ? 'selected' : ''}`}
                aria-pressed={!turnLens}
                onClick={() => {
                  updateParams({ lens: null });
                  setMobileStatus('todo');
                }}
              >
                Workflow
              </button>
              <button
                type="button"
                className={`button ${turnLens ? 'selected' : ''}`}
                aria-pressed={turnLens}
                onClick={() => {
                  updateParams({ lens: 'turn' });
                  setMobileStatus('me');
                }}
              >
                Next move
              </button>
            </div>
          ) : null}
        </div>

        <div className="board-filter-bar unified-filter-bar">
          <AskBox countFor={askCount} onFilters={() => { setEditKey(''); setDetailOpen(true); }} />
          <button
            type="button"
            className={`button board-quick-filters-btn${filtersOpen ? ' selected' : ''}`}
            aria-expanded={filtersOpen}
            aria-controls="board-filters"
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <Icon name="sliders" size={14} />
            <span>Refine</span>
          </button>
          <button
            id="filter-toggle"
            type="button"
            className="button"
            aria-expanded={detailOpen}
            aria-controls={detailOpen ? 'filter-detail' : undefined}
            onClick={() => {
              if (detailOpen) closeDetails();
              else {
                setEditKey('');
                setDetailOpen(true);
              }
            }}
          >
            Filters
            {filters.active.filter((c, i, a) => !['project', 'goal', 'q', 'priority', 'slice'].includes(c.key) && a.findIndex((x) => x.key === c.key) === i).length
              ? ` · ${filters.active.filter((c, i, a) => !['project', 'goal', 'q', 'priority', 'slice'].includes(c.key) && a.findIndex((x) => x.key === c.key) === i).length}`
              : ''}
          </button>
          <DetailFilters count={filtered.length} denominator={denominator} mine={showActor ? mineCount : undefined} editKey={editKey} open={detailOpen} onClose={closeDetails} />
          {filtersActive ? (
            <Button className="button subtle board-clear" onClick={clearFilters}>
              {COPY.action.clearFilters}
            </Button>
          ) : null}
          <span className="board-match-count count-label" aria-live="polite">
            {runwayActive && !filtersActive && runwayFiltered.later.length > 0
              ? `${filtered.length} in runway · ${runwayFiltered.later.length} later`
              : `${filtered.length} of ${denominator} tasks${matrix ? ` · ${matrixCounts.total} in context` : ''}`}
          </span>
        </div>
      </div>

      <div id="board-filters" className={`board-filter-panel ${filtersOpen ? 'is-open' : ''}`} role="group" aria-label="Filter board">
        {!matrix ? (
          <div className="priority-grid" aria-label="Priority filters">
            {QUADRANTS.map(([q, l, d]) => {
              const n = q === 'none' ? quadrantCounts.unclassified : quadrantCounts[q] ?? 0;
              return (
                <button
                  type="button"
                  key={q}
                  className={`priority-tile ${q} ${priority === q ? 'selected' : ''}`}
                  aria-pressed={priority === q}
                  onClick={() => updateParams({ priority: priority === q ? 'all' : q })}
                  aria-label={`${n} ${n === 1 ? 'task' : 'tasks'} ${l} — ${priorityName(q)}. ${d}. Filter board.`}
                >
                  <span className="priority-count">{n} {n === 1 ? 'task' : 'tasks'}</span> <strong>{l}</strong>
                </button>
              );
            })}
          </div>
        ) : null}
        <div className="board-filter-controls">
          <div className="toolbar-left">
            <Select value={filterProject} onChange={(v) => updateParams({ project: v })} options={projectOptions} renderOption={(v, label) => { const identity = identities.projects.get(v); return identity ? <IdentityLabel identity={identity} fullName={label} suffix={label.endsWith(' (archived)') ? ' (archived)' : ''} /> : label; }} aria-label="Filter projects" />
            <Select value={filterGoal} onChange={(v) => updateParams({ goal: v })} options={goalOptions} renderOption={(v, label) => { const identity = identities.goals.get(v); return identity ? <IdentityLabel identity={identity} fullName={label} suffix={label.endsWith(' (archived)') ? ' (archived)' : ''} /> : label; }} aria-label="Filter goals" />
            <Select value={priority} onChange={(v) => updateParams({ priority: v })} options={priorityOptions} aria-label="Filter priorities" />
            <div className="effort-filter-row" role="group" aria-label="Filter by effort">
              {EFFORT_LEVELS.map((e) => {
                const active = filterState.effort.includes(e.id);
                return (
                  <button
                    key={e.id}
                    type="button"
                    className={`effort-filter-chip${active ? ' active' : ''}`}
                    aria-pressed={active}
                    onClick={() =>
                      updateParams({
                        effort: active
                          ? filterState.effort.filter((x) => x !== e.id)
                          : [...filterState.effort, e.id],
                      })
                    }
                  >
                    {e.short}
                  </button>
                );
              })}
            </div>
          </div>
          {!runwayActive ? (
            <div className="board-visibility">
              <Button
                className="button subtle backlog-toggle"
                ariaPressed={showBacklog}
                onClick={() => {
                  updateParams({ backlog: showBacklog ? '0' : null });
                  if (showBacklog && mobileStatus === 'backlog') setMobileStatus('todo');
                }}
              >
                {visibilityLabel('Backlog', showBacklog)}
              </Button>
              <Button
                className="button subtle backlog-toggle"
                ariaPressed={showDone}
                onClick={() => {
                  updateParams({ done: showDone ? '0' : null });
                  if (showDone && mobileStatus === 'done') setMobileStatus('todo');
                }}
              >
                {visibilityLabel('Done', showDone)}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
      <FilterChips onEdit={editFilter}/>
      {filters.ignored.length>0?<p className="filter-note">Some malformed filter values were ignored.</p>:null}
      {filters.active.some(c=>filters.unsupported.includes(c.key))?<p className="filter-note">Filters marked Not used are retained but not applied.</p>:null}
      {filterState.flag.includes('inbox')?<p className="filter-note">Captured tasks are outside Board. <button className="button subtle" onClick={()=>navigateTo('/inbox')}>Inspect Inbox</button></p>:null}
      {filters.proposeSlice?<div className="filter-slice"><span>Start with today's next moves · {filters.sliceIds.size} tasks</span><button className="button subtle" onClick={()=>updateParams({slice:'today'})}>Show slice</button><button className="button subtle" onClick={filters.dismissSlice}>Not today</button></div>:null}
      {filterState.slice==='today'&&!filters.unsupported.includes('slice')?<div className="filter-slice"><span>Showing today's next moves</span><button className="button subtle" onClick={filters.dismissSlice}>Show everything</button></div>:null}
      {!filtered.length&&narrowest&&narrowest.removed>0?<p className="filter-note">Most restrictive filter when used alone: {narrowest.key}. Other restrictions may still exclude tasks. <button type="button" className="button subtle" onClick={()=>updateParams({[narrowest.key]:null})}>Remove this filter group</button></p>:null}
      {scope.hidden ? <div className="board-scope-note workflow-hidden"><span>Hidden: {hiddenWorkflow.backlog?`${hiddenWorkflow.backlog} Backlog`:''}{hiddenWorkflow.backlog&&hiddenWorkflow.done?' · ':''}{hiddenWorkflow.done?`${hiddenWorkflow.done} Done`:''} (before priority)</span><Button className="button workflow-restore" onClick={()=>updateParams({...hiddenWorkflow.backlog?{backlog:null}:{},...hiddenWorkflow.done?{done:null}:{}})}>Restore {hiddenWorkflow.backlog&&hiddenWorkflow.done?'Backlog and Done':hiddenWorkflow.backlog?'Backlog':'Done'}</Button></div> : null}
      <p role="status" className="workflow-notice">{workflowNotice}</p>
      {!showActor && lens==='turn' ? <p className="board-scope-note">Next move is disabled in Settings. Showing Workflow.</p> : null}
      {turnLens && (turnCounts.deferred>0 || turnCounts.settled>0) ? <div className="next-exclusions"><button type="button" className="button next-recover" aria-label={`${turnCounts.deferred} not started and ${turnCounts.settled} settled outside Next move. Inspect in Workflow`} onClick={()=>updateParams({lens:null},false)}><span>{turnCounts.deferred} not started · {turnCounts.settled} settled</span><strong>Workflow ↑</strong></button></div> : null}
      {turnLens && matrix ? <p className="lens-notice" role="status">{lensNotice ?? ''}</p> : null}
      {matrix ? <div className="matrix-overview" ref={matrixMapRef} role="region" tabIndex={-1} aria-label="Matrix quadrant navigation">
        <div className="matrix-map" role="group" aria-label="Inspect quadrant without changing filters">
          {QUADRANTS.slice(0,4).map(([q,l,d])=><button type="button" id={`matrix-nav-${q}`} key={q} className={`matrix-map-button ${q}`} aria-pressed={activeQuadrant===q} aria-label={`${q.toUpperCase()} ${l} ${matrixMatching[q]} ${matrixMatching[q]===1?'task':'tasks'} — ${priorityName(q)}. ${d}`} aria-controls={filtered.length?`matrix-cell-${q}`:undefined} disabled={!filtered.length} onClick={()=>inspectQuadrant(q)}><span className="matrix-code">{q.toUpperCase()}</span> <span className="matrix-map-name">{l}</span> <span className="matrix-count">{matrixMatching[q]} {matrixMatching[q]===1?'task':'tasks'}</span></button>)}
        </div>
      </div> : null}
      <div className={matrix?'matrix-utility':'board-guide-wrap'}>
      {matrix && matrixCounts.unclassified>0 ? <button id="matrix-recover" type="button" className="button matrix-recover" onClick={recoverUnclassified} aria-label={`${matrixCounts.unclassified} unclassified · Workflow — inspect unclassified tasks in scope`}>{matrixCounts.unclassified} unclassified · Workflow</button> : null}
      <details className="board-guide" open={(showChecklist || isTrulyEmpty) || undefined}>
        <summary>Start here · {recs.length}{matrix?'':' suggestions'}{turnLens?' · Lens guide':''}{showChecklist ? ' · Getting started' : ''}</summary>
        {turnLens ? <p className="next-lens-note">Next move uses Workflow status, then rank. Reorder in Workflow. Unassigned is derived from actor and owners; To check comes from claimed completion. Change responsibility from the task menu. A gate does not grant permission or automatically change responsibility.</p> : matrix ? <p className="matrix-order-note">Ordering uses Workflow status ranks. Use the Workflow board for precise ordering across tasks of the same status.</p> : null}
        <div className="focus-strip">
        <div className="focus-label">
          <Icon name="target" size={19} />
          <div>
            <strong>Start here</strong>
            <small>Your next best moves</small>
          </div>
        </div>
        {/* Slice 12 (F-06/G-14, §3.31): up to 3 focus items, each with
            a reason generated from that task's actual properties by
            the shared Focus reading — never a quadrant label. */}
        {recs.length ? (
          recs.slice(0, 3).map(({ task: t, reason }) => (
            <button key={t.id} className="focus-item" onClick={() => openDetail(t.id)}>
              <span className="focus-task">{t.title}</span>
              <small>{boardFocusReason(reason)}</small>
            </button>
          ))
        ) : (
          <span className="muted">
            {/* The empty board below already carries the capture promise and
                the button. This line explains how the board fills instead of
                repeating it. */}
            {isTrulyEmpty ? 'No tasks yet. Capture work to begin.' : 'No actionable tasks yet.'}
          </span>
        )}
        {/* D-126 (audit item 1): the getting-started checklist, compact and
            inside the strip. Nothing stacks above the work any more; the
            steps tick from live data as the person acts. */}
        {showChecklist ? (
          <GettingStarted steps={checklist} onProjects={() => navigateTo('/projects')} onInbox={() => navigateTo('/inbox')} hasInbox={data.tasks.some(t=>t.inbox&&!t.archivedAt)}/>
        ) : null}
        {/* Slice 19 (G-18): the sidebar nav already has a "Focus" link, so
            this button's accessible name must not be "Focus" too. */}
        <Button className="button subtle" icon="arrow" ariaLabel={COPY.action.openFocus} onClick={() => navigateTo('/focus')}>
          {COPY.action.openFocus}
        </Button>
      </div>
      </details>
      </div>
      {matrix ? <div className="matrix-feedback"><p role="status" className="matrix-status">{matrixNotice}</p>{matrixNotice && priority!=='all'?<Button className="text-button" onClick={()=>updateParams({priority:null})}>Clear priority filter</Button>:null}</div> : null}

      {!matrix ? (
        <div className="mobile-status board-lane-picker" role="tablist" aria-label="Board lanes">
          {columns.map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={laneStatus === v}
              className={`mobile-lane-pill${laneStatus === v ? ' active' : ''}`}
              onClick={() => setMobileStatus(v)}
            >
              <span>{l}</span>
              <span className="mobile-lane-count">{columnTasks[v]?.length ?? 0}</span>
            </button>
          ))}
        </div>
      ) : null}


      {isTrulyEmpty ? (
        <EmptyState figure="board" title={COPY.empty.boardTitle} sub={COPY.empty.boardBody} action={<Button className="button primary" onClick={()=>openCapture()}>{COPY.action.addTask}</Button>} />
      ) : filtered.length===0 ? (
        <div className="board-empty">
          {eligible.length>0 && (filtersActive || settledQuery) ? <StateFigure name="filtered"/> : null}
          <p>{eligible.length===0 ? (data.tasks.some(t=>t.inbox&&!t.archivedAt) ? 'No board tasks yet. Captured tasks are in Inbox.' : 'No eligible board tasks. Check inactive projects or capture new work.') : matrix && matrixCounts.unclassified && (matrixCounts.classified===0 || priority==='none') ? 'No classified tasks match this Matrix. Inspect unclassified work in Workflow.' : excludedMatching.length ? 'Matching work belongs to another reading.' : scope.hidden && !scope.visible.length ? 'Work in this context is in hidden statuses. Restore Backlog or Done to inspect it.' : settledQuery ? `No tasks match '${settledQuery}'.` : 'No tasks match this view and its filters.'}</p>
          {settledQuery ? <Button className="button subtle" onClick={()=>updateParams({q:null})}>Clear search</Button> : null}
          {filterGoal!=='all' ? <Button className="button subtle" onClick={()=>updateParams({goal:null})}>Clear goal filter</Button> : null}
          {filtersActive ? <Button className="button subtle" onClick={clearFilters}>{COPY.action.clearFilters}</Button> : null}
          {eligible.length===0 && data.tasks.some(t=>t.inbox&&!t.archivedAt) ? <Button onClick={()=>navigateTo('/inbox')}>Open Inbox</Button> : null}
          {eligible.length===0 ? <Button onClick={()=>openCapture()}>Capture task</Button> : null}
        </div>
      ) : matrix ? (
        <>
        <div className="matrix-axis" aria-hidden="true"><span>Urgent</span><span>Not urgent</span></div>
        <div className="matrix-grid" ref={kanbanRef}>
          {QUADRANTS.slice(0, 4).map(([q, l, d]) => {
            const ts = cellTasks[q] ?? [];
            const visible = cellWindow[q] ?? [];
            const items = cellWindowItems[q] ?? [];
            return (
              <section
                key={q}
                role="region"
                id={`matrix-cell-${q}`}
                aria-labelledby={`matrix-heading-${q} matrix-description-${q}`}
                className={`matrix-cell ${q} ${activeQuadrant===q?'matrix-current':''} ${dropQuadrant === q ? 'drop-target' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggingId) setDropQuadrant(q);
                }}
                onDrop={onDropCell(q)}
              >
                <div className="column-header">
                  <div className="matrix-heading">
                    <h2 id={`matrix-heading-${q}`} tabIndex={-1}>{priorityName(q)} <span className="matrix-count">{ts.length} tasks</span></h2>
                    <small id={`matrix-description-${q}`}>{d}</small>
                  </div>
                  <button className="button matrix-return" type="button" onClick={()=>returnToMap(q)} aria-label={`Return to quadrant map from ${l}`}>Map ↑</button>
                </div>
                {dropQuadrant === q ? <p className="matrix-drop-hint">{`Drop to set priority to ${priorityName(q)}`}</p> : null}
                {ts.length === 0 ? (
                  <p className="matrix-empty muted">{priority!=='all'&&priority!==q?'No matching tasks: this quadrant is excluded by the selected priority filter.':turnLens?'No active next moves in this quadrant. Inspect Workflow for settled or not-started work.':'No matching tasks in this quadrant. Move a task here or set importance and urgency in its details.'}</p>
                ) : turnLens ? (
                  <div className="next-matrix-groups">{nextMoveGroups(ts,turnBucket).filter(group=>group.tasks.length).map(group=>{
                    const shown=visible.filter(t=>turnBucket(t)===group.id);
                    return <section className="next-matrix-group" key={group.id} aria-label={`${group.label}, ${group.tasks.length} tasks`}>
                      <h3>{group.label} <span>{group.tasks.length}</span></h3>
                      {shown.length ? <DragList items={shown.map(t=>({id:t.id,label:t.title}))} onReorder={()=>false} reorderDisabled interactionScope={interactionScope} revision={data.tasks} label={`${l} · ${group.label}`} className="board-drag-list" compact renderItem={renderCard} onDragChange={handleDragChange}/> : <p className="matrix-empty muted">Use Show all to inspect these tasks.</p>}
                    </section>;
                  })}</div>
                ) : (
                  <DragList
                    items={items}
                    onReorder={onReorderCell(q)}
                    interactionScope={interactionScope}
                    revision={data.tasks}
                    label={`${l} tasks`}
                    className="board-drag-list"
                    compact
                    renderItem={renderCard}
                    onDragChange={handleDragChange}
                  />
                )}
                {ts.length > visible.length ? (
                  <Button className="button show-all" onClick={() => setExpanded((e) => ({ ...e, [`cell:${q}`]: true }))}>
                    {`Show all ${ts.length} tasks in ${l}`}
                  </Button>
                ) : null}
              </section>
            );
          })}
        </div>
        </>
      ) : (
        <div className="board-area">
          <p className="lens-notice" role="status" aria-live="polite">{lensNotice ?? ''}</p>
          {canScrollRight ? (
            <p className="kanban-scroll-hint">
              Scroll sideways to see all lanes
            </p>
          ) : null}
          <div className="kanban-wrap">
            <div ref={kanbanRef} tabIndex={0} role="region" aria-label={turnLens ? "Next move lanes" : "Workflow lanes"} className={`kanban ${density === 'compact' ? 'compact' : ''}`} style={{ '--columns': columns.length } as React.CSSProperties}>
            {columns.map(([v, l]) => {
              const ts = columnTasks[v] ?? [];
              const visible = columnWindow[v] ?? [];
              const items = columnWindowItems[v] ?? [];
              return (
                <section
                  key={v}
                  aria-label={`${l} column, ${ts.length} tasks`}
                  className={`kanban-column ${turnLens ? 'turn-' + v : 'status-' + v} ${laneStatus === v ? 'mobile-visible' : ''} ${dropStatus === v ? 'drop-target' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (draggingId) setDropStatus(v);
                  }}
                  onDrop={onDropColumn(v)}
                >
                  <div className="column-header">
                    <span className="status-dot" />
                    <strong>{l}</strong>
                    <span className="column-count">{ts.length} {ts.length===1?'task':'tasks'}</span>
                    {turnLens ? null : (
                      <Button className="icon-button" icon="plus" ariaLabel={`Add task to ${l}`} onClick={() => openCapture((turnLens ? 'todo' : v) as Status, captureProject, null, false)} />
                    )}
                  </div>
                  <div className="column-body">
                    {ts.length===0 ? <p className="board-lane-empty">{turnLens?(filtersActive?`No matching tasks in ${l}.`:nextMoveEmpty(v)):workflowEmpty(v,eligible.filter(t=>t.status===v).length)}</p> : null}
                    <DragList
                      items={items}
                      onReorder={onReorderColumn(v)}
                      interactionScope={interactionScope}
                      revision={data.tasks}
                      reorderDisabled={turnLens}
                      label={`${l} tasks`}
                      className="board-drag-list"
                      compact
                      renderItem={renderCard}
                      onDragChange={handleDragChange}
                    />
                    {/* Slice 19 (G-18): five columns each render an "Add task"
                        footer — without a label they share one accessible
                        name. The label must contain the visible text "Add
                        task" (WCAG 2.5.3 Label in Name — "Add a task to …"
                        failed axe) and stay distinct from the column "+"
                        button's "Add task to …", so it names the column. */}
                    {turnLens ? null : (
                      <Button className="add-card" icon="plus" ariaLabel={`Add task to ${l} column`} onClick={() => openCapture((turnLens ? 'todo' : v) as Status, captureProject, null, false)}>
                        Add task
                      </Button>
                    )}
                    {ts.length > visible.length ? (
                      <Button className="button show-all" onClick={() => setExpanded((e) => ({ ...e, [`col:${v}`]: true }))}>
                        {`Show all ${ts.length} tasks in ${l}`}
                      </Button>
                    ) : null}
                  </div>
                </section>
              );
            })}
            </div>
            {canScrollRight ? <div className="kanban-fade" aria-hidden="true" /> : null}
          </div>

          {runwayActive && runwayFiltered.later.length > 0 ? (
            <section className="runway-later-shelf" aria-label="Tasks coming later">
              <button
                type="button"
                className="runway-later-toggle"
                aria-expanded={laterOpen}
                onClick={() => setLaterOpen((v) => !v)}
              >
                <span className="runway-later-summary">
                  <Icon name="layers" size={15} />
                  <strong>{runwayFiltered.later.length} {runwayFiltered.later.length === 1 ? 'task' : 'tasks'} tucked away for later</strong>
                  <span className="muted">Backlog, snoozed, and work beyond your {horizonDays}-day runway</span>
                </span>
                <span className="runway-later-actions">
                  <span className="runway-later-chevron">{laterOpen ? 'Hide' : 'Peek'}</span>
                </span>
              </button>
              {laterOpen ? (
                <div className="runway-later-body">
                  <ul className="runway-later-list">
                    {runwayFiltered.later.slice(0, 12).map((t) => {
                      const h = horizonById.get(t.id);
                      const proj = t.projectId ? projectById.get(t.projectId) : null;
                      return (
                        <li key={t.id} className="runway-later-row">
                          <div className="runway-later-info">
                            <button type="button" className="runway-later-title" onClick={() => openSourceTask(t.id)} dir="auto">
                              {t.title}
                            </button>
                            <span className="runway-later-meta">
                              {proj ? proj.name : 'Personal'}
                              {h?.effort ? ` · ${h.effort.short}` : ''}
                              {h?.reason ? ` · ${h.reason}` : ''}
                            </span>
                          </div>
                          <Button className="button small" onClick={() => pullIntoRunway(t)}>
                            Pull into runway
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                  {runwayFiltered.later.length > 12 ? (
                    <div className="runway-later-footer">
                      <Button className="button subtle" onClick={() => updateParams({ view: 'board', horizon: 'all' })}>
                        View all {runwayFiltered.later.length} tasks in All work
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
