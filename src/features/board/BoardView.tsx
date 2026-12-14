import { COPY, priorityName, visibilityLabel } from '../../copy.mjs';
// Axis 2.5 Studio Pinboard — Physical architectural board with wide entity sticky-note stacks
// (one card per Project / Goal / Personal entity, placed by its very next task, with toggleable
// inline "Coming up" preview rows), adaptive collapsing empty lanes/quadrants, and Matrix whiteboard.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AskBox } from '../filters/AskBox.js';
import type { FilterState } from '../filters/use-filters.js';
import { useFilters } from '../filters/use-filters.js';
import { FilterChips, DetailFilters } from '../filters/FilterControls.js';
import { restrictiveKey } from '../filters/filter-state.mjs';
import {
  QUADRANTS,
  STATUSES,
  effectiveGoalForTask,
  goalDisplayName,
  lensCounts,
  mineTasks,
  quadrant,
  stamp,
  turnBucketOf,
} from '../../domain.mjs';
import { deriveChecklist } from '../../onboarding.mjs';
import { GettingStarted } from '../onboarding/GettingStarted.js';
import type { Status, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { IdentityLabel, useIdentityRegistry } from '../../components/Identity.js';
import { Button, DragList, Popover, Select } from '../../components/ui/index.js';
import type { DragItem, DragRenderApi } from '../../components/ui/index.js';
import {
  boardWindow,
  boardReorder,
  visibleBoardScope,
  boardFocusReason,
  matrixAccounting,
  matrixSelected,
  matrixRecoveryPatch,
  matrixMoveNotice,
  workflowEmpty,
  workflowHidden,
  workflowMoveNotice,
} from './board-scope.mjs';
import {
  NEXT_MOVE_COLUMNS,
  nextMoveOrder,
  nextMoveGroups,
  nextMoveAccounting,
  nextMoveEmpty,
  WRITABLE_TURNS,
} from './next-move.mjs';
import { StateFigure } from '../../components/StateFigure.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { TaskCard } from './TaskCard.js';
import { ProjectStickyCard } from './ProjectStickyCard.js';
import type { EntityBoardCardData } from './ProjectStickyCard.js';
import { buildEntityBoardCards } from './entity-cards.mjs';
import { ZoneEmblem, ZoneWatermark } from './BoardZoneArt.js';
import { focusReading } from '../focus/focus-contract.mjs';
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

const VIRTUALIZE_AT = 200;
const COLUMN_WINDOW = 40;
const PREVIEW_STORAGE_KEY = 'axis.board.cardPreview';

// In Projects Studio mode, active execution lanes sit first on the left while
// Backlog and Done rest cleanly as edge docks on the right.
const STUDIO_STATUS_ORDER: Array<readonly [string, string]> = [
  ['progress', 'In progress'],
  ['todo', 'To do'],
  ['waiting', 'Waiting'],
  ['backlog', 'Backlog'],
  ['done', 'Done'],
];

const TURN_COLUMNS: Array<readonly [string, string]> = [...NEXT_MOVE_COLUMNS];

function readSavedPreviewCount(): 0 | 2 | 3 {
  try {
    const raw = localStorage.getItem(PREVIEW_STORAGE_KEY);
    if (raw === '0') return 0;
    if (raw === '3') return 3;
    return 2;
  } catch {
    return 2;
  }
}

export function BoardView() {
  const {
    data,
    density,
    move: moveTask,
    reorder: reorderTask,
    setQuadrant: setQuadrantTask,
    setTurn,
    patchTask,
    commit,
    navigateTo,
    openCapture,
    openDetail,
    askDelete,
    remote,
    firstRun,
  } = useAxis();
  const filters = useFilters();
  const { state: filterState, patch: updateParams } = filters;

  const [day, setDay] = useState(() => localToday(data.settings));
  useEffect(() => {
    const refresh = () => setDay(localToday(data.settings));
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [data.settings]);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [runwayPopoverOpen, setRunwayPopoverOpen] = useState(false);
  const [laterOpen, setLaterOpen] = useState(false);
  const [mobileStatus, setMobileStatus] = useState<string | null>(null);
  const [matrixSelection, setMatrixSelection] = useState<{ priority: string; q: string } | null>(null);
  const [matrixNotice, setMatrixNotice] = useState('');
  const matrixMapRef = useRef<HTMLDivElement | null>(null);
  const pendingMatrixFocus = useRef<{ id: string; q: string } | null>(null);
  const pendingRecoveryFocus = useRef(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [expandedDocks, setExpandedDocks] = useState<Record<string, boolean>>({});
  const [boardPreviewCount, setBoardPreviewCount] = useState<0 | 2 | 3>(readSavedPreviewCount);
  const [cardPreviewOverrides, setCardPreviewOverrides] = useState<Record<string, boolean>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropStatus, setDropStatus] = useState<string | null>(null);
  const [dropQuadrant, setDropQuadrant] = useState<string | null>(null);
  const [workflowNotice, setWorkflowNotice] = useState('');
  const [lensNotice, setLensNotice] = useState<string | null>(null);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const dragIdRef = useRef<string | null>(null);
  const dragContextRef = useRef<{ revision: Task[]; scope: string } | null>(null);
  const kanbanRef = useRef<HTMLDivElement | null>(null);

  const { capture } = useFlip(kanbanRef);
  useEffect(() => {
    registerCapture(capture);
    return () => registerCapture(null);
  }, [capture]);

  const setGlobalPreviewCount = useCallback((count: 0 | 2 | 3) => {
    setBoardPreviewCount(count);
    setCardPreviewOverrides({});
    try {
      localStorage.setItem(PREVIEW_STORAGE_KEY, String(count));
    } catch {
      // session-only fallback
    }
  }, []);

  const toggleCardPreviewOverride = useCallback((entityId: string, currentlyShowing: boolean) => {
    setCardPreviewOverrides((prev) => ({ ...prev, [entityId]: !currentlyShowing }));
  }, []);

  const toggleDock = useCallback((key: string) => {
    setExpandedDocks((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const filterProject = filterState.project;
  const filterGoal = filterState.goal;
  const priority = filterState.priority;
  const matrix = filterState.view === 'matrix';
  const lens = filterState.lens;
  const showActor = data.settings?.actorModel === 'on';
  const mineCount = useMemo(
    () => (showActor ? mineTasks(data.tasks, data.projects, data.goals ?? []).length : 0),
    [showActor, data.tasks, data.projects, data.goals],
  );

  // Studio Board default: one sticky-note stack per big entity (Project / Goal / Personal).
  // Users can switch seamlessly to Tasks mode (`cards=tasks`) at any time.
  const entityMode = (filterState.cards ?? 'projects') !== 'tasks';
  const runwayActive =
    !entityMode &&
    !matrix &&
    !showActor &&
    (filterState.horizon ?? 'runway') === 'runway' &&
    !filterState.q.trim() &&
    filterState.priority === 'all' &&
    filterState.status.length === 0;
  const showBacklog = entityMode ? filterState.show.backlog : runwayActive ? false : filterState.show.backlog;
  const showDone = entityMode ? filterState.show.done : runwayActive ? false : filterState.show.done;
  const horizonDays = horizonDaysOf(data.settings);
  const capacityMinutes = dailyCapacityOf(data.settings);
  const userTimezone = resolveUserTimezone(data.settings);

  const updateHorizonSettings = useCallback(
    (patch: { horizonDays?: number; dailyCapacityMinutes?: number }) => {
      commit(
        (w) => ({
          ...w,
          settings: {
            ...(w.settings ?? { doneAgeDays: 30, remindersEnabled: false, actorModel: 'off', staleAfterHours: 72 }),
            ...patch,
          },
        }),
        'Runway preferences updated',
      );
    },
    [commit],
  );

  const snoozeTask = useCallback(
    (id: string) => {
      capture();
      patchTask(id, { deferUntil: shiftIsoDate(day, 1) }, 'Task snoozed until tomorrow');
    },
    [capture, patchTask, day],
  );

  const pullIntoRunway = useCallback(
    (t: Task) => {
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
    },
    [capture, patchTask, day],
  );

  const move = useCallback(
    (id: string, status: Status, before?: string | null) => {
      const focused = document.activeElement as HTMLElement | null;
      capture();
      const accepted = moveTask(id, status, before);
      if (!accepted) return false;
      const label = STATUSES.find(([v]) => v === status)?.[1] ?? status;
      setWorkflowNotice(workflowMoveNotice(status, label, showBacklog, showDone) ?? '');
      if (focused && focused !== document.body) {
        window.requestAnimationFrame(() => {
          const current = document.activeElement as HTMLElement | null;
          if (
            (!focused.isConnected || !focused.getClientRects().length) &&
            (!current || current === document.body || !current.isConnected || !current.getClientRects().length)
          ) {
            document.getElementById('board-page-heading')?.focus();
          }
        });
      }
      return true;
    },
    [capture, moveTask, showBacklog, showDone],
  );

  const reorder = useCallback(
    (id: string, status: Status, before?: string | null) => {
      capture();
      return reorderTask(id, status, before);
    },
    [capture, reorderTask],
  );

  const settledQuery = filterState.q;
  const [detailOpen, setDetailOpen] = useState(false);
  const [editKey, setEditKey] = useState('');
  const closeDetails = (restore = true) => {
    setDetailOpen(false);
    if (restore) document.getElementById('filter-toggle')?.focus();
  };
  const editFilter = (key: string) => {
    if (['project', 'goal', 'priority', 'q'].includes(key)) {
      setFiltersOpen(true);
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(
            key === 'q'
              ? '[aria-label="Search or describe tasks"]'
              : `[aria-label="Filter ${key === 'priority' ? 'priorities' : key + 's'}"]`,
          )
          ?.focus(),
      );
    } else {
      setEditKey(key);
      setDetailOpen(true);
    }
  };

  const ps = data.projects;
  const projectById = useMemo(() => new Map(ps.map((p) => [p.id, p])), [ps]);
  const turnById = useMemo(
    () =>
      new Map(
        data.tasks.map((t) => [
          t.id,
          turnBucketOf(
            t,
            t.projectId ? projectById.get(t.projectId) : undefined,
            effectiveGoalForTask(t, ps, data.goals ?? []).goal,
          ),
        ]),
      ),
    [data.tasks, projectById, ps, data.goals],
  );
  const turnBucket = useCallback((t: Task) => turnById.get(t.id) ?? null, [turnById]);
  const taskById = useMemo(() => new Map(data.tasks.map((t) => [t.id, t])), [data.tasks]);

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

  const eligible = useMemo(
    () =>
      data.tasks.filter(
        (t) =>
          !t.archivedAt &&
          !t.inbox &&
          (!t.projectId || !['archived', 'on hold', 'completed'].includes(projectById.get(t.projectId)?.status ?? '')),
      ),
    [data.tasks, projectById],
  );
  const childrenByParent = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of data.tasks) {
      if (!t.parentId) continue;
      const list = map.get(t.parentId) ?? [];
      list.push(t);
      map.set(t.parentId, list);
    }
    return map;
  }, [data.tasks]);
  const horizonById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof classifyHorizon>>();
    for (const t of eligible) map.set(t.id, classifyHorizon(t, childrenByParent.get(t.id), day, data.settings));
    return map;
  }, [eligible, childrenByParent, day, data.settings]);
  const dailyLoad = useMemo(
    () => computeDailyLoad(eligible, childrenByParent, day, data.settings),
    [eligible, childrenByParent, day, data.settings],
  );
  const all = useMemo(() => eligible.filter((t) => filters.match(t, true)), [eligible, filters.match]);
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
  const scope = useMemo(
    () => visibleBoardScope(runwayFiltered.shown, { showBacklog, showDone, matrix, turnLens }, turnBucket, quadrant),
    [runwayFiltered.shown, showBacklog, showDone, matrix, turnLens, turnBucket],
  );
  const baselineScope = useMemo(
    () =>
      visibleBoardScope(
        eligible,
        { showBacklog: filterState.show.backlog, showDone: filterState.show.done, matrix, turnLens },
        turnBucket,
        quadrant,
      ),
    [eligible, filterState.show.backlog, filterState.show.done, matrix, turnLens, turnBucket],
  );
  const denominator = baselineScope.renderable.length;
  const askCount = (s: FilterState) => {
    const matches = eligible.filter((t) => filters.matchState(t, s));
    const scoped = visibleBoardScope(matches, { showBacklog, showDone, matrix, turnLens }, turnBucket, quadrant);
    return {
      matching: scoped.renderable.length,
      denominator,
      excluded: matches.length - scoped.renderable.length,
    };
  };
  const filtered: Task[] = useMemo(
    () => scope.renderable.filter((t: Task) => priority === 'all' || quadrant(t) === priority),
    [scope, priority],
  );

  // --- Entity-First Sticky-Note Stacks (1 card per Project / Goal / Personal) ---
  const allEntityCards: EntityBoardCardData[] = useMemo(() => {
    if (!entityMode) return [];
    // In Entity Mode, feed all filter-matching tasks (without hiding done/backlog prematurely)
    // so every project's true next task is chosen first, and then lane visibility filters apply to the card!
    const matchingForEntities = all.filter((t) => priority === 'all' || quadrant(t) === priority);
    return buildEntityBoardCards({
      allTasks: eligible,
      matchingTasks: matchingForEntities,
      projects: ps,
      goals,
      milestones: data.milestones ?? [],
      childrenByParent,
      day,
      settings: data.settings,
      turnBucket,
    }) as EntityBoardCardData[];
  }, [entityMode, eligible, all, priority, ps, goals, data.milestones, childrenByParent, day, data.settings, turnBucket]);

  const visibleEntityCards = useMemo(() => {
    if (!entityMode) return [];
    return allEntityCards.filter((c) => {
      if (!showBacklog && c.placement.status === 'backlog') return false;
      if (!showDone && c.placement.status === 'done') return false;
      if (matrix && c.placement.quadrant === 'none') return false;
      if (turnLens && c.placement.turnBucket == null) return false;
      return true;
    });
  }, [entityMode, allEntityCards, showBacklog, showDone, matrix, turnLens]);

  const entityCardById = useMemo(
    () => new Map(visibleEntityCards.map((c) => [c.id, c])),
    [visibleEntityCards],
  );

  // Promote any coming/queued task to become the entity's NEXT UP task
  const promoteNextTask = useCallback(
    (entityId: string, taskId: string) => {
      const card = entityCardById.get(entityId);
      const target = taskById.get(taskId);
      if (!target) return;
      const siblingIds = new Set(
        card ? [card.nextTask.id, ...card.queuedTasks.map((x) => x.id)] : [taskId],
      );
      capture();
      commit(
        (w) => ({
          ...w,
          tasks: w.tasks.map((t) => {
            if (t.id === taskId) {
              return {
                ...t,
                pinned: true,
                status: t.status === 'backlog' ? 'todo' : t.status,
                updatedAt: stamp(),
              };
            }
            if (siblingIds.has(t.id) && t.pinned) {
              return { ...t, pinned: false, updatedAt: stamp() };
            }
            return t;
          }),
        }),
        `Promoted "${target.title}" to Next Up`,
        true,
      );
    },
    [entityCardById, taskById, capture, commit],
  );

  const narrowest = restrictiveKey(
    baselineScope.renderable.map((t: Task) => filters.facts.get(t.id)!),
    filterState,
    filters.unsupported,
  );
  const hiddenWorkflow = useMemo(() => workflowHidden(all, { showBacklog, showDone }), [all, showBacklog, showDone]);
  const matrixTasks = filtered;
  const recs = useMemo(() => focusReading(data.tasks, ps, day).recommendations, [data.tasks, ps, day]);

  // Quadrant accounting works identically for Entity cards (based on nextTask) and Task cards!
  const entityNextTasksForCounts = useMemo(
    () => allEntityCards.filter((c) => (showBacklog || c.placement.status !== 'backlog') && (showDone || c.placement.status !== 'done')).map((c) => c.nextTask),
    [allEntityCards, showBacklog, showDone],
  );
  const quadrantCounts = useMemo<Record<string, number>>(
    () => lensCounts(entityMode ? entityNextTasksForCounts : matrix ? scope.visible : scope.renderable),
    [entityMode, entityNextTasksForCounts, scope, matrix],
  );
  const matrixCounts = useMemo(
    () => matrixAccounting(entityMode ? entityNextTasksForCounts : scope.visible, priority, quadrant),
    [entityMode, entityNextTasksForCounts, scope, priority],
  );
  const turnCounts = useMemo(
    () => nextMoveAccounting(scope.visible, turnBucket, quadrant, priority, matrix),
    [scope, turnBucket, priority, matrix],
  );
  const matrixMatching = useMemo(
    () =>
      matrixAccounting(
        entityMode
          ? (turnLens ? entityNextTasksForCounts.filter((t) => turnBucket(t) != null) : entityNextTasksForCounts)
          : turnLens
            ? scope.visible.filter((t: Task) => turnBucket(t) != null)
            : scope.visible,
        priority,
        quadrant,
      ).matching,
    [entityMode, entityNextTasksForCounts, scope, priority, turnLens, turnBucket],
  );
  const activeQuadrant = matrixSelected(priority, matrixSelection, matrixMatching);

  const inspectQuadrant = (q: string) => {
    setMatrixSelection({ priority, q });
    window.requestAnimationFrame(() => document.getElementById(`matrix-heading-${q}`)?.focus());
  };
  const returnToMap = (q: string) => document.getElementById(`matrix-nav-${q}`)?.focus();

  const setQuadrant = useCallback(
    (id: string, q: string) => {
      const t = data.tasks.find((x) => x.id === id);
      if (!t || quadrant(t) === q || !QUADRANTS.some(([v]) => v === q)) return;
      capture();
      if (matrix) pendingMatrixFocus.current = { id, q };
      if (!setQuadrantTask(id, q)) pendingMatrixFocus.current = null;
    },
    [data.tasks, capture, setQuadrantTask, matrix],
  );

  useEffect(() => {
    const pending = pendingMatrixFocus.current;
    if (!pending || !matrix) return;
    const t = data.tasks.find((x) => x.id === pending.id);
    if (!t || quadrant(t) !== pending.q) return;
    pendingMatrixFocus.current = null;
    setMatrixNotice(matrixMoveNotice(pending.q, priority, QUADRANTS.find(([q]) => q === pending.q)?.[1] ?? pending.q));
    const frame = window.requestAnimationFrame(() => {
      const focused = document.activeElement as HTMLElement | null;
      if (!focused || focused === document.body || !focused.isConnected || !focused.getClientRects().length) {
        const target = document.getElementById(`matrix-nav-${activeQuadrant}`) as HTMLButtonElement | null;
        (target && !target.disabled ? target : document.getElementById('matrix-recover') ?? matrixMapRef.current)?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [data.tasks, matrix, priority, activeQuadrant]);

  useEffect(() => {
    setMatrixNotice('');
    pendingMatrixFocus.current = null;
  }, [matrix, filterProject, filterGoal, priority, settledQuery, showBacklog, showDone, entityMode]);

  const excludedMatching: Task[] = scope.visible.filter(
    (t: Task) =>
      (priority === 'all' || quadrant(t) === priority) &&
      ((matrix && quadrant(t) === 'none') || (turnLens && turnBucket(t) === null)),
  );
  useEffect(() => {
    setWorkflowNotice('');
    setLensNotice(null);
  }, [matrix, lens, filterProject, filterGoal, priority, settledQuery, showBacklog, showDone, entityMode]);

  const filtersActive = filters.active.length;
  const clearFilters = () => filters.clear();

  const statuses = useMemo(() => {
    const base = entityMode ? STUDIO_STATUS_ORDER : STATUSES;
    return base.filter(([v]) => (showBacklog || v !== 'backlog') && (showDone || v !== 'done'));
  }, [entityMode, showBacklog, showDone]);

  const columns: Array<readonly [string, string]> = turnLens ? TURN_COLUMNS : statuses;

  const activeTasks = useMemo(() => data.tasks.filter((t) => !t.archivedAt).length, [data.tasks]);
  const isTrulyEmpty = activeTasks === 0 && filtersActive === 0;
  const checklist = useMemo(() => deriveChecklist(data.tasks), [data.tasks]);
  const showChecklist = !!remote && checklist.some((s) => !s.done);

  // Task columns & cells (Tasks mode)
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
        .sort(
          turnLens
            ? (a, b) =>
                TURN_COLUMNS.findIndex(([v]) => v === turnBucket(a)) -
                  TURN_COLUMNS.findIndex(([v]) => v === turnBucket(b)) || nextMoveOrder(a, b)
            : (a, b) => a.order - b.order,
        );
    }
    return byQuadrant;
  }, [matrixTasks, turnLens, turnBucket]);

  // Entity columns & cells (Projects Studio mode)
  const entityColumns = useMemo(() => {
    const out: Record<string, EntityBoardCardData[]> = {};
    for (const [v] of columns) {
      out[v] = visibleEntityCards.filter((c) => (turnLens ? c.placement.turnBucket === v : c.placement.status === v));
    }
    return out;
  }, [visibleEntityCards, columns, turnLens]);

  const entityCells = useMemo(() => {
    const out: Record<string, EntityBoardCardData[]> = {};
    for (const [q] of QUADRANTS.slice(0, 4)) {
      out[q] = visibleEntityCards.filter((c) => c.placement.quadrant === q);
    }
    return out;
  }, [visibleEntityCards]);

  // Smart default mobile lane: pick first populated lane if current mobileStatus is empty
  const laneCountOf = useCallback(
    (v: string) => (entityMode ? entityColumns[v]?.length ?? 0 : columnTasks[v]?.length ?? 0),
    [entityMode, entityColumns, columnTasks],
  );
  const laneStatus = useMemo(() => {
    if (mobileStatus && columns.some(([v]) => v === mobileStatus)) return mobileStatus;
    const preferred = entityMode ? 'progress' : 'todo';
    if (columns.some(([v]) => v === preferred) && laneCountOf(preferred) > 0) return preferred;
    const firstPopulated = columns.find(([v]) => laneCountOf(v) > 0);
    if (firstPopulated) return firstPopulated[0];
    return !turnLens && columns.some(([v]) => v === 'todo') ? 'todo' : columns[0][0];
  }, [columns, mobileStatus, laneCountOf, entityMode, turnLens]);

  // Windowed items for Tasks mode
  const columnWindow = useMemo(() => {
    const out: Record<string, Task[]> = {};
    for (const [v] of columns)
      out[v] = boardWindow(columnTasks[v] ?? [], filtered.length, !!expanded[`col:${v}`], VIRTUALIZE_AT, COLUMN_WINDOW);
    return out;
  }, [columnTasks, columns, expanded, filtered.length]);
  const cellWindow = useMemo(() => {
    const out: Record<string, Task[]> = {};
    for (const [q] of QUADRANTS.slice(0, 4))
      out[q] = boardWindow(cellTasks[q] ?? [], filtered.length, !!expanded[`cell:${q}`], VIRTUALIZE_AT, COLUMN_WINDOW);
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

  const entityColumnItems = useMemo(() => {
    const out: Record<string, DragItem[]> = {};
    for (const [v] of columns) out[v] = (entityColumns[v] ?? []).map((c) => ({ id: c.id, label: c.title }));
    return out;
  }, [entityColumns, columns]);
  const entityCellItems = useMemo(() => {
    const out: Record<string, DragItem[]> = {};
    for (const [q] of QUADRANTS.slice(0, 4)) out[q] = (entityCells[q] ?? []).map((c) => ({ id: c.id, label: c.title }));
    return out;
  }, [entityCells]);

  // --- Drag & Drop (supports both Entity Sticky Cards and individual Task Cards) ---
  const interactionScope = JSON.stringify([filterState, matrix, turnLens, entityMode, matrix ? activeQuadrant : laneStatus]);
  const handleDragChange = useCallback(
    (id: string | null) => {
      dragIdRef.current = id;
      dragContextRef.current = id ? { revision: data.tasks, scope: interactionScope } : null;
      setDraggingId(id);
      if (id === null) {
        setDropStatus(null);
        setDropQuadrant(null);
      }
    },
    [data.tasks, interactionScope],
  );

  const statusOrder = useMemo(
    () =>
      data.tasks
        .filter((t) => !t.archivedAt && !t.inbox)
        .slice()
        .sort((a, b) => a.order - b.order),
    [data.tasks],
  );
  const commitReorder = useCallback(
    (full: Task[], window: Task[], next: DragItem[], id: string) => {
      const change = boardReorder(full, window, next, id, statusOrder);
      if (!change) return false;
      return reorder(change.id, change.status as Status, change.beforeId);
    },
    [statusOrder, reorder],
  );
  const onReorderColumn = useCallback(
    (status: string) => (next: DragItem[], id: string) =>
      !turnLens && commitReorder(columnTasks[status] ?? [], columnWindow[status] ?? [], next, id),
    [turnLens, commitReorder, columnTasks, columnWindow],
  );
  const onReorderCell = useCallback(
    (q: string) => (next: DragItem[], id: string) => {
      const accepted = commitReorder(cellTasks[q] ?? [], cellWindow[q] ?? [], next, id);
      if (!accepted) {
        setMatrixNotice(
          'This position cannot be saved using the existing same-status order. Move within the same workflow status.',
        );
      }
      return accepted;
    },
    [commitReorder, cellTasks, cellWindow],
  );
  useEffect(() => {
    handleDragChange(null);
  }, [filterProject, filterGoal, priority, settledQuery, showBacklog, showDone, matrix, turnLens, entityMode, data.tasks, handleDragChange]);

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

  const changeNextMove = useCallback(
    (id: string, value: string | null) => {
      capture();
      const accepted = setTurn(id, value);
      setLensNotice(
        accepted
          ? value === null
            ? 'Next move now follows the actor locally.'
            : 'Next move changed locally to ' + (TURN_COLUMNS.find(([v]) => v === value)?.[1] ?? value) + '.'
          : 'No change: this task or destination is unavailable.',
      );
      if (accepted) {
        window.requestAnimationFrame(() => {
          const focus = document.activeElement as HTMLElement | null;
          if (!focus || focus === document.body || !focus.isConnected || !focus.getClientRects().length) {
            document.getElementById('board-page-heading')?.focus();
          }
        });
      }
      return accepted;
    },
    [capture, setTurn],
  );

  const onOwnerFilter = useCallback(
    (key: string) =>
      updateParams({ owner: filterState.owner.includes(key) ? filterState.owner : [...filterState.owner, key] }),
    [updateParams, filterState.owner],
  );

  const openSourceTask = useCallback(
    (id: string) => {
      const t = taskById.get(id);
      if (!t) return;
      if (entityMode) {
        const owningCard = visibleEntityCards.find(
          (c) => c.nextTask.id === id || c.queuedTasks.some((q) => q.id === id),
        );
        const groupIds = owningCard
          ? [owningCard.nextTask.id, ...owningCard.queuedTasks.map((q) => q.id)]
          : visibleEntityCards.map((c) => c.nextTask.id);
        openDetail(id, groupIds, matrix ? 'Matrix' : 'Board');
        return;
      }
      const group = matrix
        ? (cellTasks[quadrant(t)] ?? []).filter((x) => !turnLens || turnBucket(x) === turnBucket(t))
        : columnTasks[turnLens ? turnBucket(t) ?? '' : t.status] ?? [];
      openDetail(
        id,
        group.map((x) => x.id),
        matrix ? 'Matrix' : 'Board',
      );
    },
    [taskById, entityMode, visibleEntityCards, matrix, cellTasks, columnTasks, turnLens, turnBucket, openDetail],
  );

  const renderTaskCard = useCallback(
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
          goalIdentity={
            goalIdentity && goalLabel && goalIdentity.short === resolved.goal?.title
              ? { ...goalIdentity, short: goalLabel }
              : goalIdentity
          }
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
    [
      taskById,
      projectById,
      childrenByParent,
      horizonById,
      matrix,
      draggingId,
      move,
      setQuadrant,
      openSourceTask,
      askDelete,
      settledQuery,
      ps,
      goals,
      identities,
      onGoalChip,
      showActor,
      day,
      turnLens,
      turnBucket,
      changeNextMove,
      onOwnerFilter,
      snoozeTask,
    ],
  );

  const renderEntityCard = useCallback(
    (item: DragItem, drag: DragRenderApi) => {
      const card = entityCardById.get(item.id);
      if (!card) return null;
      const goalIdentity = card.goal ? identities.goals.get(card.goal.id) : undefined;
      const goalLabel = card.goal ? goalDisplayName(card.goal, goals) : null;
      return (
        <ProjectStickyCard
          card={card}
          projectIdentity={card.project ? identities.projects.get(card.project.id) : undefined}
          goalIdentity={
            goalIdentity && goalLabel && goalIdentity.short === card.goal?.title
              ? { ...goalIdentity, short: goalLabel }
              : goalIdentity
          }
          goalLabel={goalLabel}
          day={day}
          view={matrix ? 'matrix' : 'board'}
          boardPreviewCount={boardPreviewCount}
          previewOverride={cardPreviewOverrides[card.id]}
          onTogglePreviewOverride={toggleCardPreviewOverride}
          dragging={draggingId === card.id}
          dropTarget={drag.dropTarget}
          drag={turnLens ? null : drag}
          nextMove={turnLens ? card.placement.turnBucket : undefined}
          onChangeNextMove={turnLens ? changeNextMove : undefined}
          showActor={showActor}
          highlight={settledQuery}
          onCompleteTask={(tid) => move(tid, 'done')}
          onReopenTask={(tid) => move(tid, 'todo')}
          onMoveTask={move}
          onSetQuadrant={setQuadrant}
          onPromoteNext={promoteNextTask}
          onOpenTask={openSourceTask}
          onOpenEntity={
            card.kind === 'project' && card.project
              ? () => navigateTo(`/projects/${card.project!.id}`)
              : card.kind === 'goal' && card.goal
                ? () => navigateTo(`/goals/${encodeURIComponent(card.goal!.id)}`)
                : undefined
          }
          onAddTaskToEntity={() =>
            openCapture(
              'todo',
              card.kind === 'project' && card.project ? card.project.id : null,
              null,
              false,
            )
          }
          onGoalFilter={onGoalChip}
          askDelete={askDelete}
        />
      );
    },
    [
      entityCardById,
      identities,
      goals,
      day,
      matrix,
      boardPreviewCount,
      cardPreviewOverrides,
      toggleCardPreviewOverride,
      draggingId,
      turnLens,
      changeNextMove,
      showActor,
      settledQuery,
      move,
      setQuadrant,
      promoteNextTask,
      openSourceTask,
      navigateTo,
      openCapture,
      onGoalChip,
      askDelete,
    ],
  );

  const onDropColumn = (status: string) => (e: React.DragEvent) => {
    e.preventDefault();
    const id = dragIdRef.current;
    if (!id || dragContextRef.current?.revision !== data.tasks || dragContextRef.current?.scope !== interactionScope)
      return;

    if (entityMode) {
      const card = entityCardById.get(id);
      if (!card) return;
      const currentBucket = turnLens ? card.placement.turnBucket : card.placement.status;
      if (currentBucket === status) return;
      if (turnLens) {
        if (!WRITABLE_TURNS.includes(status)) {
          setLensNotice(
            status === 'check'
              ? 'To check is derived from a claimed completion. Use task details.'
              : 'Unassigned is derived from the actor and owners. Use task details or clear an override.',
          );
        } else {
          changeNextMove(card.nextTask.id, status);
        }
      } else {
        move(card.nextTask.id, status as Status);
      }
      dragIdRef.current = null;
      setDraggingId(null);
      setDropStatus(null);
      return;
    }

    if (!filtered.some((t) => t.id === id)) return;
    if ((columnTasks[status] ?? []).some((t) => t.id === id)) return;
    if (turnLens) {
      if (!WRITABLE_TURNS.includes(status)) {
        setLensNotice(
          status === 'check'
            ? 'To check is derived from a claimed completion. Use task details.'
            : 'Unassigned is derived from the actor and owners. Use task details or clear an override.',
        );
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
    if (!id || dragContextRef.current?.revision !== data.tasks || dragContextRef.current?.scope !== interactionScope)
      return;

    if (entityMode) {
      const card = entityCardById.get(id);
      if (!card || card.placement.quadrant === q) return;
      setQuadrant(card.nextTask.id, q);
      dragIdRef.current = null;
      setDraggingId(null);
      setDropQuadrant(null);
      return;
    }

    if (!filtered.some((t) => t.id === id)) return;
    const t = taskById.get(id);
    if (!t || quadrant(t) === q) return;
    setQuadrant(id, q);
    dragIdRef.current = null;
    setDraggingId(null);
    setDropQuadrant(null);
  };

  // --- G-03: kanban scroll affordance ---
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
  }, [columns.length, matrix, turnLens, entityMode, expandedDocks]);

  const recoverUnclassified = () => {
    pendingRecoveryFocus.current = true;
    updateParams({ ...matrixRecoveryPatch(), cards: 'tasks' }, false);
  };
  useEffect(() => {
    if (!matrix && pendingRecoveryFocus.current) {
      pendingRecoveryFocus.current = false;
      document.getElementById('board-page-heading')?.focus();
    }
  }, [matrix]);

  const captureProject =
    filterProject !== 'all' && filterProject !== 'personal' && projectById.get(filterProject)?.status === 'active'
      ? filterProject
      : null;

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
      ...QUADRANTS.map(
        ([q, l]) =>
          [
            q,
            matrix
              ? `${priorityName(q)} (${matrixCounts.context[q] ?? 0} ${entityMode ? 'notes' : 'tasks'} in scope)`
              : l,
          ] as readonly [string, string],
      ),
    ],
    [matrix, matrixCounts, entityMode],
  );

  // Adaptive zero-dead-space column layout:
  // In Entity Studio mode (and Runway Tasks mode), empty lanes collapse into 56px vertical magnetic edge-docks!
  const populatedLaneCount = useMemo(
    () => columns.filter(([v]) => laneCountOf(v) > 0).length,
    [columns, laneCountOf],
  );
  const canCollapseEmptyLanes = (entityMode || runwayActive) && !turnLens && populatedLaneCount > 0;
  const laneTrackTemplate = useMemo(() => {
    if (!canCollapseEmptyLanes) return undefined;
    return columns
      .map(([v]) => {
        const collapsed = laneCountOf(v) === 0 && !expandedDocks[v] && dropStatus !== v;
        if (collapsed) return '56px';
        return entityMode ? 'minmax(296px, 1fr)' : 'minmax(240px, 1fr)';
      })
      .join(' ');
  }, [canCollapseEmptyLanes, columns, laneCountOf, expandedDocks, dropStatus, entityMode]);

  const renderCount = entityMode ? visibleEntityCards.length : filtered.length;
  const totalOpenInVisibleEntities = useMemo(
    () => visibleEntityCards.reduce((sum, c) => sum + c.progress.openCount, 0),
    [visibleEntityCards],
  );
  const unitLabel = (n: number) => (entityMode ? (n === 1 ? 'note' : 'notes') : n === 1 ? 'task' : 'tasks');

  return (
    <div
      className={`page board-page board-final studio-board-page${entityMode ? ' studio-entity-mode' : ' studio-task-mode'}${matrix ? ' matrix-final' : ''}${turnLens ? ' next-move-final' : ''}`}
    >
      <PageTitle
        title={matrix ? 'Studio matrix' : entityMode ? 'Studio board' : runwayActive ? 'Active runway' : 'Your board'}
        headingId="board-page-heading"
        sub={
          entityMode
            ? matrix
              ? 'One sticky note per project, placed by its very next task'
              : 'One sticky note per project — placed by its next task, with empty lanes tucked aside'
            : runwayActive
              ? `Next ${horizonDays} ${horizonDays === 1 ? 'day' : 'days'} weighted by effort and deadlines`
              : ''
        }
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
                  <span>
                    {dailyLoad.plannedLabel} / {dailyLoad.capacityLabel}
                  </span>{' '}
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
                    <p>
                      Today looks full. Snooze <strong>{dailyLoad.deferCandidate.task.title}</strong> to tomorrow?
                    </p>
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
              {new Intl.DateTimeFormat('en', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                timeZone: userTimezone,
              }).format(new Date())}
            </div>
          </div>
        }
      />

      <div className="board-command-bar">
        <div className="board-mode-controls">
          <div className="view-switch" role="group" aria-label="Board mode">
            <Button
              className={!matrix && entityMode ? 'selected' : ''}
              icon="layers"
              ariaLabel="Projects studio board"
              ariaPressed={!matrix && entityMode}
              onClick={() => updateParams({ view: 'board', cards: 'projects' })}
            >
              Projects
            </Button>
            <Button
              className={!matrix && !entityMode ? 'selected' : ''}
              icon="board"
              ariaLabel="All tasks board view"
              ariaPressed={!matrix && !entityMode}
              onClick={() => updateParams({ view: 'board', cards: 'tasks', horizon: 'all' })}
            >
              Tasks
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

          {matrix ? (
            <div className="view-switch matrix-cards-switch" role="group" aria-label="Matrix card level">
              <button
                type="button"
                className={`button ${entityMode ? 'selected' : ''}`}
                aria-pressed={entityMode}
                onClick={() => updateParams({ cards: 'projects' })}
              >
                By project
              </button>
              <button
                type="button"
                className={`button ${!entityMode ? 'selected' : ''}`}
                aria-pressed={!entityMode}
                onClick={() => updateParams({ cards: 'tasks' })}
              >
                By task
              </button>
            </div>
          ) : null}

          {entityMode ? (
            <div className="view-switch preview-switch" role="group" aria-label="In-card coming tasks">
              <span className="preview-switch-label" aria-hidden="true">
                <Icon name="eye" size={13} />
              </span>
              {([0, 2, 3] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`button ${boardPreviewCount === n ? 'selected' : ''}`}
                  aria-pressed={boardPreviewCount === n}
                  title={n === 0 ? 'Show next task only inside sticky cards' : `Show next task plus ${n} coming tasks inside sticky cards`}
                  onClick={() => setGlobalPreviewCount(n)}
                >
                  {n === 0 ? 'Next only' : `+${n} coming`}
                </button>
              ))}
            </div>
          ) : null}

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
          <AskBox
            countFor={askCount}
            onFilters={() => {
              setEditKey('');
              setDetailOpen(true);
            }}
          />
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
            {filters.active.filter(
              (c, i, a) =>
                !['project', 'goal', 'q', 'priority', 'slice'].includes(c.key) &&
                a.findIndex((x) => x.key === c.key) === i,
            ).length
              ? ` · ${
                  filters.active.filter(
                    (c, i, a) =>
                      !['project', 'goal', 'q', 'priority', 'slice'].includes(c.key) &&
                      a.findIndex((x) => x.key === c.key) === i,
                  ).length
                }`
              : ''}
          </button>
          <DetailFilters
            count={filtered.length}
            denominator={denominator}
            mine={showActor ? mineCount : undefined}
            editKey={editKey}
            open={detailOpen}
            onClose={closeDetails}
          />
          {filtersActive ? (
            <Button className="button subtle board-clear" onClick={clearFilters}>
              {COPY.action.clearFilters}
            </Button>
          ) : null}
          <span className="board-match-count count-label" aria-live="polite">
            {entityMode
              ? visibleEntityCards.length === 0 && totalOpenInVisibleEntities === 0
                ? '0 tasks'
                : `${visibleEntityCards.length} ${visibleEntityCards.length === 1 ? 'entity' : 'entities'} · ${totalOpenInVisibleEntities} open ${totalOpenInVisibleEntities === 1 ? 'task' : 'tasks'}`
              : runwayActive && !filtersActive && runwayFiltered.later.length > 0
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
                  aria-label={`${n} ${unitLabel(n)} ${l} — ${priorityName(q)}. ${d}. Filter board.`}
                >
                  <span className="priority-count">
                    {n} {unitLabel(n)}
                  </span>{' '}
                  <strong>{l}</strong>
                </button>
              );
            })}
          </div>
        ) : null}
        <div className="board-filter-controls">
          <div className="toolbar-left">
            <Select
              value={filterProject}
              onChange={(v) => updateParams({ project: v })}
              options={projectOptions}
              renderOption={(v, label) => {
                const identity = identities.projects.get(v);
                return identity ? (
                  <IdentityLabel
                    identity={identity}
                    fullName={label}
                    suffix={label.endsWith(' (archived)') ? ' (archived)' : ''}
                  />
                ) : (
                  label
                );
              }}
              aria-label="Filter projects"
            />
            <Select
              value={filterGoal}
              onChange={(v) => updateParams({ goal: v })}
              options={goalOptions}
              renderOption={(v, label) => {
                const identity = identities.goals.get(v);
                return identity ? (
                  <IdentityLabel
                    identity={identity}
                    fullName={label}
                    suffix={label.endsWith(' (archived)') ? ' (archived)' : ''}
                  />
                ) : (
                  label
                );
              }}
              aria-label="Filter goals"
            />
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
              {!entityMode ? (
                <Button
                  className="button subtle backlog-toggle"
                  ariaPressed={filterState.horizon === 'runway'}
                  onClick={() =>
                    updateParams({ horizon: filterState.horizon === 'runway' ? 'all' : 'runway' })
                  }
                >
                  {filterState.horizon === 'runway' ? 'Runway: on' : 'Runway: off'}
                </Button>
              ) : null}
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

      <FilterChips onEdit={editFilter} />
      {filters.ignored.length > 0 ? <p className="filter-note">Some malformed filter values were ignored.</p> : null}
      {filters.active.some((c) => filters.unsupported.includes(c.key)) ? (
        <p className="filter-note">Filters marked Not used are retained but not applied.</p>
      ) : null}
      {filterState.flag.includes('inbox') ? (
        <p className="filter-note">
          Captured tasks are outside Board.{' '}
          <button className="button subtle" onClick={() => navigateTo('/inbox')}>
            Inspect Inbox
          </button>
        </p>
      ) : null}
      {filters.proposeSlice ? (
        <div className="filter-slice">
          <span>Start with today's next moves · {filters.sliceIds.size} tasks</span>
          <button className="button subtle" onClick={() => updateParams({ slice: 'today' })}>
            Show slice
          </button>
          <button className="button subtle" onClick={filters.dismissSlice}>
            Not today
          </button>
        </div>
      ) : null}
      {filterState.slice === 'today' && !filters.unsupported.includes('slice') ? (
        <div className="filter-slice">
          <span>Showing today's next moves</span>
          <button className="button subtle" onClick={filters.dismissSlice}>
            Show everything
          </button>
        </div>
      ) : null}
      {!renderCount && narrowest && narrowest.removed > 0 ? (
        <p className="filter-note">
          Most restrictive filter when used alone: {narrowest.key}. Other restrictions may still exclude tasks.{' '}
          <button type="button" className="button subtle" onClick={() => updateParams({ [narrowest.key]: null })}>
            Remove this filter group
          </button>
        </p>
      ) : null}
      {!entityMode && scope.hidden ? (
        <div className="board-scope-note workflow-hidden">
          <span>
            Hidden: {hiddenWorkflow.backlog ? `${hiddenWorkflow.backlog} Backlog` : ''}
            {hiddenWorkflow.backlog && hiddenWorkflow.done ? ' · ' : ''}
            {hiddenWorkflow.done ? `${hiddenWorkflow.done} Done` : ''} (before priority)
          </span>
          <Button
            className="button workflow-restore"
            onClick={() =>
              updateParams({
                ...(hiddenWorkflow.backlog ? { backlog: null } : {}),
                ...(hiddenWorkflow.done ? { done: null } : {}),
              })
            }
          >
            Restore {hiddenWorkflow.backlog && hiddenWorkflow.done ? 'Backlog and Done' : hiddenWorkflow.backlog ? 'Backlog' : 'Done'}
          </Button>
        </div>
      ) : null}
      <p role="status" className="workflow-notice">
        {workflowNotice}
      </p>
      {!showActor && lens === 'turn' ? (
        <p className="board-scope-note">Next move is disabled in Settings. Showing Workflow.</p>
      ) : null}
      {turnLens && (turnCounts.deferred > 0 || turnCounts.settled > 0) ? (
        <div className="next-exclusions">
          <button
            type="button"
            className="button next-recover"
            aria-label={`${turnCounts.deferred} not started and ${turnCounts.settled} settled outside Next move. Inspect in Workflow`}
            onClick={() => updateParams({ lens: null }, false)}
          >
            <span>
              {turnCounts.deferred} not started · {turnCounts.settled} settled
            </span>
            <strong>Workflow ↑</strong>
          </button>
        </div>
      ) : null}
      {turnLens && matrix ? (
        <p className="lens-notice" role="status">
          {lensNotice ?? ''}
        </p>
      ) : null}

      {matrix ? (
        <div className="matrix-overview" ref={matrixMapRef} role="region" tabIndex={-1} aria-label="Matrix quadrant navigation">
          <div className="matrix-map" role="group" aria-label="Inspect quadrant without changing filters">
            {QUADRANTS.slice(0, 4).map(([q, l, d]) => (
              <button
                type="button"
                id={`matrix-nav-${q}`}
                key={q}
                className={`matrix-map-button ${q}`}
                aria-pressed={activeQuadrant === q}
                aria-label={`${q.toUpperCase()} ${l} ${matrixMatching[q]} ${unitLabel(matrixMatching[q])} — ${priorityName(q)}. ${d}`}
                aria-controls={renderCount ? `matrix-cell-${q}` : undefined}
                disabled={!renderCount}
                onClick={() => inspectQuadrant(q)}
              >
                <span className="matrix-code">{q.toUpperCase()}</span>{' '}
                <span className="matrix-map-name">{l}</span>{' '}
                <span className="matrix-count">
                  {matrixMatching[q]} {unitLabel(matrixMatching[q])}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className={matrix ? 'matrix-utility' : 'board-guide-wrap'}>
        {matrix && matrixCounts.unclassified > 0 ? (
          <button
            id="matrix-recover"
            type="button"
            className="button matrix-recover"
            onClick={recoverUnclassified}
            aria-label={`${matrixCounts.unclassified} unclassified · Workflow — inspect unclassified tasks in scope`}
          >
            {matrixCounts.unclassified} unclassified · Workflow
          </button>
        ) : null}
        <details className="board-guide" open={showChecklist || isTrulyEmpty || undefined}>
          <summary>
            Start here · {recs.length}
            {matrix ? '' : ' suggestions'}
            {turnLens ? ' · Lens guide' : ''}
            {showChecklist ? ' · Getting started' : ''}
          </summary>
          {turnLens ? (
            <p className="next-lens-note">
              Next move uses Workflow status, then rank. Reorder in Workflow. Unassigned is derived from actor and
              owners; To check comes from claimed completion. Change responsibility from the task menu. A gate does not
              grant permission or automatically change responsibility.
            </p>
          ) : matrix ? (
            <p className="matrix-order-note">
              Ordering uses next-task urgency and Workflow ranks. Drop a sticky note into any quadrant to change its priority.
            </p>
          ) : null}
          <div className="focus-strip">
            <div className="focus-label">
              <Icon name="target" size={19} />
              <div>
                <strong>Start here</strong>
                <small>Your next best moves</small>
              </div>
            </div>
            {recs.length ? (
              recs.slice(0, 3).map(({ task: t, reason }) => (
                <button key={t.id} className="focus-item" onClick={() => openDetail(t.id)}>
                  <span className="focus-task">{t.title}</span>
                  <small>{boardFocusReason(reason)}</small>
                </button>
              ))
            ) : (
              <span className="muted">
                {isTrulyEmpty ? 'No tasks yet. Capture work to begin.' : 'No actionable tasks yet.'}
              </span>
            )}
            {showChecklist ? (
              <GettingStarted
                steps={checklist}
                onProjects={() => navigateTo('/projects')}
                onInbox={() => navigateTo('/inbox')}
                hasInbox={data.tasks.some((t) => t.inbox && !t.archivedAt)}
              />
            ) : null}
            <Button
              className="button subtle"
              icon="arrow"
              ariaLabel={COPY.action.openFocus}
              onClick={() => navigateTo('/focus')}
            >
              {COPY.action.openFocus}
            </Button>
          </div>
        </details>
      </div>

      {matrix ? (
        <div className="matrix-feedback">
          <p role="status" className="matrix-status">
            {matrixNotice}
          </p>
          {matrixNotice && priority !== 'all' ? (
            <Button className="text-button" onClick={() => updateParams({ priority: null })}>
              Clear priority filter
            </Button>
          ) : null}
        </div>
      ) : null}

      {!matrix ? (
        <div className="mobile-status board-lane-picker" role="tablist" aria-label="Board lanes">
          {columns.map(([v, l]) => {
            const count = laneCountOf(v);
            return (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={laneStatus === v}
                aria-label={`${l}, ${count} ${unitLabel(count)}`}
                className={`mobile-lane-pill${laneStatus === v ? ' active' : ''}${count === 0 ? ' is-empty-lane' : ''}`}
                onClick={() => setMobileStatus(v)}
              >
                <ZoneEmblem zone={v} size={13} />
                <span>{l}</span>
                <span className="mobile-lane-count" aria-hidden="true">{laneCountOf(v)}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {isTrulyEmpty ? (
        <EmptyState
          figure="board"
          title={COPY.empty.boardTitle}
          sub={COPY.empty.boardBody}
          action={
            <Button className="button primary" onClick={() => openCapture()}>
              {COPY.action.addTask}
            </Button>
          }
        />
      ) : renderCount === 0 ? (
        <div className="board-empty">
          {eligible.length > 0 && (filtersActive || settledQuery) ? <StateFigure name="filtered" /> : null}
          <p>
            {eligible.length === 0
              ? data.tasks.some((t) => t.inbox && !t.archivedAt)
                ? 'No board tasks yet. Captured tasks are in Inbox.'
                : 'No eligible board tasks. Check inactive projects or capture new work.'
              : matrix && matrixCounts.unclassified && (matrixCounts.classified === 0 || priority === 'none')
                ? 'No classified tasks match this Matrix. Inspect unclassified work in Workflow.'
                : excludedMatching.length
                  ? 'Matching work belongs to another reading.'
                  : scope.hidden && !scope.visible.length
                    ? 'Work in this context is in hidden statuses. Restore Backlog or Done to inspect it.'
                    : settledQuery
                      ? `No tasks match '${settledQuery}'.`
                      : 'No tasks match this view and its filters.'}
          </p>
          {settledQuery ? (
            <Button className="button subtle" onClick={() => updateParams({ q: null })}>
              Clear search
            </Button>
          ) : null}
          {filterGoal !== 'all' ? (
            <Button className="button subtle" onClick={() => updateParams({ goal: null })}>
              Clear goal filter
            </Button>
          ) : null}
          {filtersActive ? (
            <Button className="button subtle" onClick={clearFilters}>
              {COPY.action.clearFilters}
            </Button>
          ) : null}
          {eligible.length === 0 && data.tasks.some((t) => t.inbox && !t.archivedAt) ? (
            <Button onClick={() => navigateTo('/inbox')}>Open Inbox</Button>
          ) : null}
          {eligible.length === 0 ? <Button onClick={() => openCapture()}>Capture task</Button> : null}
        </div>
      ) : matrix ? (
        /* --- PHYSICAL STUDIO MATRIX WHITEBOARD --- */
        <div className="studio-board-frame studio-matrix-frame">
          <div className="studio-matrix-top-axis" aria-hidden="true">
            <span className="studio-axis-corner" />
            <div className="studio-axis-tick">
              <span>URGENT</span>
            </div>
            <div className="studio-axis-tick">
              <span>NOT URGENT</span>
            </div>
          </div>

          <div className="studio-matrix-body">
            <div className="studio-matrix-left-axis" aria-hidden="true">
              <div className="studio-axis-vertical">
                <span>IMPORTANT</span>
              </div>
              <div className="studio-axis-vertical">
                <span>LESS IMPORTANT</span>
              </div>
            </div>

            <div className="matrix-grid studio-matrix-grid" ref={kanbanRef}>
              {QUADRANTS.slice(0, 4).map(([q, l, d]) => {
                const entityList = entityMode ? entityCells[q] ?? [] : [];
                const ts = entityMode ? [] : cellTasks[q] ?? [];
                const totalHere = entityMode ? entityList.length : ts.length;
                const visible = entityMode ? [] : cellWindow[q] ?? [];
                const items = entityMode ? entityCellItems[q] ?? [] : cellWindowItems[q] ?? [];
                const isCollapsedQuad =
                  totalHere === 0 && !expandedDocks[`q:${q}`] && dropQuadrant !== q && renderCount > 0;

                return (
                  <section
                    key={q}
                    role="region"
                    id={`matrix-cell-${q}`}
                    aria-labelledby={`matrix-heading-${q} matrix-description-${q}`}
                    className={`matrix-cell studio-quadrant ${q} ${activeQuadrant === q ? 'matrix-current' : ''} ${dropQuadrant === q ? 'drop-target' : ''}${isCollapsedQuad ? ' is-collapsed-quad' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (draggingId) setDropQuadrant(q);
                    }}
                    onDragLeave={() => {
                      if (dropQuadrant === q) setDropQuadrant(null);
                    }}
                    onDrop={onDropCell(q)}
                  >
                    {isCollapsedQuad ? (
                      <div className="studio-quad-dock">
                        <button
                          type="button"
                          className="studio-quad-dock-btn"
                          aria-expanded="false"
                          onClick={() => toggleDock(`q:${q}`)}
                        >
                          <ZoneEmblem zone={q} size={18} />
                          <div className="studio-quad-dock-copy">
                            <h2 id={`matrix-heading-${q}`} tabIndex={-1}>
                              {q.toUpperCase()} · {l} <span className="matrix-count">0 {unitLabel(0)}</span>
                            </h2>
                            <small id={`matrix-description-${q}`}>
                              {priority !== 'all' && priority !== q
                                ? 'Excluded by active priority filter'
                                : 'Drop a sticky note here to assign, or click to expand'}
                            </small>
                          </div>
                          <ZoneWatermark zone={q} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="column-header studio-quad-header">
                          <ZoneEmblem zone={q} size={18} />
                          <div className="matrix-heading">
                            <h2 id={`matrix-heading-${q}`} tabIndex={-1}>
                              {priorityName(q)}{' '}
                              <span className="matrix-count">
                                {totalHere} {unitLabel(totalHere)}
                              </span>
                            </h2>
                            <small id={`matrix-description-${q}`}>{d}</small>
                          </div>
                          <ZoneWatermark zone={q} />
                          <div className="studio-quad-controls">
                            {totalHere === 0 ? (
                              <button
                                type="button"
                                className="icon-button studio-header-btn"
                                aria-label={`Collapse empty ${l} quadrant`}
                                title="Collapse empty quadrant"
                                onClick={() => toggleDock(`q:${q}`)}
                              >
                                <Icon name="x" size={14} />
                              </button>
                            ) : null}
                            <button
                              className="button matrix-return"
                              type="button"
                              onClick={() => returnToMap(q)}
                              aria-label={`Return to quadrant map from ${l}`}
                            >
                              Map ↑
                            </button>
                          </div>
                        </div>

                        <div className="studio-quad-body">
                          {dropQuadrant === q ? (
                            <p className="matrix-drop-hint">{`Drop to set priority to ${priorityName(q)}`}</p>
                          ) : null}

                          {totalHere === 0 ? (
                            <p className="matrix-empty muted">
                              {priority !== 'all' && priority !== q
                                ? 'No matching tasks: this quadrant is excluded by the selected priority filter.'
                                : turnLens
                                  ? 'No active next moves in this quadrant. Inspect Workflow for settled or not-started work.'
                                  : 'No matching items in this quadrant. Drag a sticky note here or update priority in details.'}
                            </p>
                          ) : entityMode ? (
                            <DragList
                              items={items}
                              onReorder={() => false}
                              reorderDisabled
                              interactionScope={interactionScope}
                              revision={data.tasks}
                              label={`${l} projects`}
                              className="board-drag-list studio-sticky-list"
                              compact
                              renderItem={renderEntityCard}
                              onDragChange={handleDragChange}
                            />
                          ) : turnLens ? (
                            <div className="next-matrix-groups">
                              {nextMoveGroups(ts, turnBucket)
                                .filter((group) => group.tasks.length)
                                .map((group) => {
                                  const shown = visible.filter((t) => turnBucket(t) === group.id);
                                  return (
                                    <section
                                      className="next-matrix-group"
                                      key={group.id}
                                      aria-label={`${group.label}, ${group.tasks.length} tasks`}
                                    >
                                      <h3>
                                        {group.label} <span>{group.tasks.length}</span>
                                      </h3>
                                      {shown.length ? (
                                        <DragList
                                          items={shown.map((t) => ({ id: t.id, label: t.title }))}
                                          onReorder={() => false}
                                          reorderDisabled
                                          interactionScope={interactionScope}
                                          revision={data.tasks}
                                          label={`${l} · ${group.label}`}
                                          className="board-drag-list"
                                          compact
                                          renderItem={renderTaskCard}
                                          onDragChange={handleDragChange}
                                        />
                                      ) : (
                                        <p className="matrix-empty muted">Use Show all to inspect these tasks.</p>
                                      )}
                                    </section>
                                  );
                                })}
                            </div>
                          ) : (
                            <DragList
                              items={items}
                              onReorder={onReorderCell(q)}
                              interactionScope={interactionScope}
                              revision={data.tasks}
                              label={`${l} tasks`}
                              className="board-drag-list"
                              compact
                              renderItem={renderTaskCard}
                              onDragChange={handleDragChange}
                            />
                          )}

                          {!entityMode && ts.length > visible.length ? (
                            <Button
                              className="button show-all"
                              onClick={() => setExpanded((e) => ({ ...e, [`cell:${q}`]: true }))}
                            >
                              {`Show all ${ts.length} tasks in ${l}`}
                            </Button>
                          ) : null}
                        </div>
                      </>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* --- PHYSICAL STUDIO PINBOARD (WORKFLOW & NEXT MOVE) --- */
        <div className="board-area">
          <p className="lens-notice" role="status" aria-live="polite">
            {lensNotice ?? ''}
          </p>
          {canScrollRight ? <p className="kanban-scroll-hint">Scroll sideways to see all lanes</p> : null}

          <div className="studio-board-frame">
            <div className="kanban-wrap">
              <div
                ref={kanbanRef}
                tabIndex={0}
                role="region"
                aria-label={turnLens ? 'Next move lanes' : 'Workflow lanes'}
                className={`kanban studio-lanes ${density === 'compact' ? 'compact' : ''}${populatedLaneCount === 1 && canCollapseEmptyLanes ? ' single-active-lane' : ''}`}
                style={
                  {
                    '--columns': columns.length,
                    ...(laneTrackTemplate ? { '--studio-lane-tracks': laneTrackTemplate } : {}),
                  } as React.CSSProperties
                }
              >
                {columns.map(([v, l]) => {
                  const entityList = entityMode ? entityColumns[v] ?? [] : [];
                  const ts = entityMode ? [] : columnTasks[v] ?? [];
                  const totalHere = entityMode ? entityList.length : ts.length;
                  const visible = entityMode ? [] : columnWindow[v] ?? [];
                  const items = entityMode ? entityColumnItems[v] ?? [] : columnWindowItems[v] ?? [];
                  const isCollapsedDock =
                    canCollapseEmptyLanes && totalHere === 0 && !expandedDocks[v] && dropStatus !== v;

                  return (
                    <section
                      key={v}
                      data-lane-key={v}
                      aria-label={`${l} column, ${totalHere} ${unitLabel(totalHere)}`}
                      className={`kanban-column studio-lane ${turnLens ? 'turn-' + v : 'status-' + v} ${laneStatus === v ? 'mobile-visible' : ''} ${dropStatus === v ? 'drop-target' : ''}${isCollapsedDock ? ' lane-dock' : ''}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (draggingId) setDropStatus(v);
                      }}
                      onDragLeave={() => {
                        if (dropStatus === v) setDropStatus(null);
                      }}
                      onDrop={onDropColumn(v)}
                    >
                      {isCollapsedDock ? (
                        /* Collapsed Slim Vertical Magnetic Edge-Dock (Zero Wasted Space!) */
                        <div className="lane-dock-inner">
                          <button
                            type="button"
                            className="lane-dock-toggle"
                            aria-expanded="false"
                            title={`Expand empty ${l} lane or drop a note here`}
                            onClick={() => toggleDock(v)}
                          >
                            <ZoneEmblem zone={v} size={16} />
                            <span className="lane-dock-label">{l}</span>
                            <span className="lane-dock-count">{totalHere} <span className="ui-visually-hidden">{unitLabel(totalHere)}, expand empty lane</span></span>
                          </button>
                          {!turnLens ? (
                            <Button
                              className="icon-button lane-dock-add"
                              icon="plus"
                              ariaLabel={`Add task to ${l}`}
                              onClick={() => openCapture(v as Status, captureProject, null, false)}
                            />
                          ) : null}
                        </div>
                      ) : (
                        <>
                          <header className="column-header studio-lane-header">
                            <div className="studio-lane-title-wrap">
                              <ZoneEmblem zone={v} size={16} />
                              <strong>{l}</strong>
                            </div>
                            <ZoneWatermark zone={v} />
                            <div className="studio-lane-actions">
                              <span className="column-count">
                                {totalHere} {unitLabel(totalHere)}
                              </span>
                              {!turnLens ? (
                                <Button
                                  className="icon-button studio-header-btn"
                                  icon="plus"
                                  ariaLabel={`Add task to ${l}`}
                                  onClick={() => openCapture(v as Status, captureProject, null, false)}
                                />
                              ) : null}
                              {canCollapseEmptyLanes && totalHere === 0 ? (
                                <Button
                                  className="icon-button studio-header-btn"
                                  icon="x"
                                  ariaLabel={`Collapse empty ${l} lane`}
                                  onClick={() => toggleDock(v)}
                                />
                              ) : null}
                            </div>
                          </header>

                          <div className="column-body studio-lane-body">
                            {totalHere === 0 ? (
                              <div className="studio-lane-empty-card">
                                <ZoneWatermark zone={v} />
                                <p className="board-lane-empty">
                                  {turnLens
                                    ? filtersActive
                                      ? `No matching tasks in ${l}.`
                                      : nextMoveEmpty(v)
                                    : workflowEmpty(v, eligible.filter((t) => t.status === v).length)}
                                </p>
                              </div>
                            ) : null}

                            {entityMode ? (
                              <DragList
                                items={items}
                                onReorder={() => false}
                                reorderDisabled
                                interactionScope={interactionScope}
                                revision={data.tasks}
                                label={`${l} projects`}
                                className="board-drag-list studio-sticky-list"
                                compact
                                renderItem={renderEntityCard}
                                onDragChange={handleDragChange}
                              />
                            ) : (
                              <DragList
                                items={items}
                                onReorder={onReorderColumn(v)}
                                interactionScope={interactionScope}
                                revision={data.tasks}
                                reorderDisabled={turnLens}
                                label={`${l} tasks`}
                                className="board-drag-list"
                                compact
                                renderItem={renderTaskCard}
                                onDragChange={handleDragChange}
                              />
                            )}

                            {!turnLens ? (
                              <Button
                                className="add-card studio-add-note"
                                icon="plus"
                                ariaLabel={`Add task to ${l} column`}
                                onClick={() => openCapture(v as Status, captureProject, null, false)}
                              >
                                Add task
                              </Button>
                            ) : null}

                            {!entityMode && ts.length > visible.length ? (
                              <Button
                                className="button show-all"
                                onClick={() => setExpanded((e) => ({ ...e, [`col:${v}`]: true }))}
                              >
                                {`Show all ${ts.length} tasks in ${l}`}
                              </Button>
                            ) : null}
                          </div>
                        </>
                      )}
                    </section>
                  );
                })}
              </div>
              {canScrollRight ? <div className="kanban-fade" aria-hidden="true" /> : null}
            </div>
          </div>

          {!entityMode && runwayActive && runwayFiltered.later.length > 0 ? (
            <section className="runway-later-shelf" aria-label="Tasks coming later">
              <button
                type="button"
                className="runway-later-toggle"
                aria-expanded={laterOpen}
                onClick={() => setLaterOpen((v) => !v)}
              >
                <span className="runway-later-summary">
                  <Icon name="layers" size={15} />
                  <strong>
                    {runwayFiltered.later.length} {runwayFiltered.later.length === 1 ? 'task' : 'tasks'} tucked away for
                    later
                  </strong>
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
                            <button
                              type="button"
                              className="runway-later-title"
                              onClick={() => openSourceTask(t.id)}
                              dir="auto"
                            >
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
                      <Button
                        className="button subtle"
                        onClick={() => updateParams({ view: 'board', cards: 'tasks', horizon: 'all' })}
                      >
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
