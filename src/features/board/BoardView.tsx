// Board + Matrix (Slice 7; rebuilt Slice 9). Same view as the class's
// `board()` — same filters, same focus strip, same priority lens, same columns.
//
// G-17 deep links: the board filters live in the URL search params, so a
// copied board URL restores the same view + filters in a new tab. Only
// non-default values are written (`/board` alone means all defaults, which
// is also what the sidebar link navigates to — the class's `nav()` reset
// the filters on every navigation, and the plain `/board` link preserves
// that). `mobileStatus` stays local state: it is a viewport concern, not a
// shareable filter.
//
// Slice 9 changes (DESIGN_SYSTEM.md §§3.33/3.34/3.32/3.16, G-03/G-05/G-16):
// - Drag: the board's own HTML5 handlers are gone. Each column/cell is a
//   hand-built `DragList` (within-list reorder, keyboard Enter/arrows/
//   Enter/Esc + live-region announcements, no `aria-grabbed`); cross-column
//   and cross-cell moves go through the card's "Move to…" menu (keyboard
//   AND touch, WCAG 2.5.7) or a pointer drop on another column/cell.
// - Memoisation: `TaskCard` is `React.memo` and every derivation here is
//   `useMemo` with stable keys, so a commit touching one column does not
//   re-render the other columns' cards.
// - Windowing: above 200 visible tasks each column/cell renders its first
//   40 cards plus a "Show all" control (threshold validated by the
//   500-task measurement in the slice log — see `reorderDiff`/`windowItems`
//   unit tests and `ascend/phase-3/slice-9-perf.mjs`).
// - G-03: at ≤1180 px the kanban scrolls with a visible affordance — a
//   fade + a "scroll for more" hint, shown only while there is more to
//   the right, plus a styled scrollbar.
// - G-16: "Hide done" (and "Hide backlog") now filter Matrix cells too;
//   previously the toggles were dead in Matrix view.
// - Priority tiles carry the §3.32 `aria-label`; the board count is
//   `aria-live="polite"` (§3.16); matrix cells are `region`s with
//   `aria-label`s and a text drop hint (§3.34).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QUADRANTS, STATUSES, effectiveGoalForTask, focus, goalDisplayName, lensCounts, matchTask, mineTasks, quadrant, today, turnBucketOf, turnOf } from '../../domain.mjs';
import { DEFAULT_FILTERS, describeFilters, matchEntity, parseFilters } from '../../state/filter-state.mjs';
import { FilterChips, FilterPanel, FilterPanelToggle } from './FilterPanel.js';
import { deriveChecklist } from '../../onboarding.mjs';
import type { Status, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { Button, DragList, Select } from '../../components/ui/index.js';
import type { DragItem, DragRenderApi } from '../../components/ui/index.js';
import { reorderDiff, windowItems } from '../../components/ui/dnd-utils.mjs';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { TaskCard } from './TaskCard.js';
import { captureNow, registerCapture, useFlip } from '../../../web/src/motion/index.js';

const DEFAULTS: Record<string, string> = { project: 'all', goal: 'all', priority: 'all', view: 'board', backlog: '1', done: '1', q: '' };

// Windowing (§3.33): start windowing above this many visible tasks; each
// column/cell then renders its first COLUMN_WINDOW cards + a "Show all".
const VIRTUALIZE_AT = 200;
const COLUMN_WINDOW = 40;

// Actor & autonomy (slice 2): the Turn lens. Five columns in, five columns
// out — the same drag machinery, the same windowing, the same mobile
// switcher, a different axis. "To check" is the honesty column: an agent
// finished it and nobody has looked.
const TURN_COLUMNS: Array<readonly [string, string]> = [
  ['me', 'Mine'],
  ['agent', 'Agent'],
  ['outside', 'Outside'],
  // Unassigned is a lane, not a fallback: a task with no actor anywhere up the
  // chain is nobody's move, and pretending it is Mine is how a board of 158
  // tasks came to read as 100 of his.
  ['unassigned', 'Unassigned'],
  ['blocked', 'Blocked'],
  ['check', 'To check'],
];

export function BoardView() {
  const { data, density, move: moveTask, reorder: reorderTask, setQuadrant: setQuadrantTask, setTurn, navigateTo, openCapture, openDetail, askDelete, remote } = useAxis();
  const [params, setParams] = useSearchParams();
  const [mobileStatus, setMobileStatus] = useState('todo');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropStatus, setDropStatus] = useState<string | null>(null);
  const [dropQuadrant, setDropQuadrant] = useState<string | null>(null);
  const [lensNotice, setLensNotice] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const dragIdRef = useRef<string | null>(null);
  const kanbanRef = useRef<HTMLDivElement | null>(null);
  // Motion (docs/MOTION-WIRING.md): capture where every card is, then let the
  // three actions that move a card run. The displaced cards close the gap in
  // the same frame and settle; the moved card travels from where it was.
  const { capture } = useFlip(kanbanRef);
  const move = useCallback(
    (id: string, status: Status, before?: string | null) => {
      capture();
      moveTask(id, status, before);
    },
    [capture, moveTask],
  );
  const reorder = useCallback(
    (id: string, status: Status, before?: string | null) => {
      capture();
      reorderTask(id, status, before);
    },
    [capture, reorderTask],
  );
  const setQuadrant = useCallback(
    (id: string, q: string) => {
      capture();
      setQuadrantTask(id, q);
    },
    [capture, setQuadrantTask],
  );
  // A change that does not come from the board (undo restoring a snapshot,
  // an import, a restore from backup) still has to be measured before it
  // lands, or the cards jump. The board registers its capture while it is
  // mounted and those paths call captureNow().
  useEffect(() => {
    registerCapture(capture);
    return () => registerCapture(null);
  }, [capture]);

  const filterProject = params.get('project') ?? 'all';
  // Slice 5.6 (UX §5.6): goal filter — 'all' (default), 'none' ("No
  // goal"), or a goal id. Lives in the URL like the other filters, via
  // the same `updateParams` (non-default values only).
  const filterGoal = params.get('goal') ?? 'all';
  const priority = params.get('priority') ?? 'all';
  const matrix = (params.get('view') ?? 'board') === 'matrix';
  // The lens is its own parameter, not `view`: `view` already means
  // board|matrix, and reusing it would break every saved board link.
  const lens = (params.get('lens') ?? 'workflow') === 'turn' ? 'turn' : 'workflow';
  // Actor & autonomy (slice 1): the kill switch. 'off' renders the board
  // exactly as it was before the feature existed.
  const showActor = data.settings?.actorModel === 'on';
  const showBacklog = (params.get('backlog') ?? '1') !== '0';
  const showDone = (params.get('done') ?? '1') !== '0';
  // The detail filters live in the same URL, through the same parser as every
  // other page will use (docs/FILTERS.md). Only the keys this bar does not
  // already own are applied here, so a filter cannot be counted twice.
  const fs = parseFilters(params) as unknown as import('./filter-types.js').FilterState;
  const detailFilters = {
    ...DEFAULT_FILTERS,
    status: fs.status,
    turn: fs.turn,
    owner: fs.owner,
    oversight: fs.oversight,
    gate: fs.gate,
    verification: fs.verification,
    date: fs.date,
    flag: fs.flag,
  } as unknown as typeof DEFAULT_FILTERS;
  const detailOn = fs.status.length + fs.turn.length + fs.owner.length + fs.oversight.length + fs.gate.length + fs.verification.length + fs.date.length + fs.flag.length;

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      // Functional form: the write is computed from the params live at
      // apply time, never from a stale closure (a debounced search sync
      // must not clobber a filter changed in the same 150 ms window).
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === null || v === DEFAULTS[k]) next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // Slice 16 (§3.15): board search filter. The query lives in the URL
  // (`q`) like the other board filters (G-17 deep links), but the input
  // itself is local state: driving a controlled input straight from the
  // URL param drops keystrokes under fast typing (the param round-trip
  // re-renders between keypresses). Filtering applies on the debounced
  // value (150 ms, same as the palette) so a fast typist does not
  // re-filter — and re-render 200 windowed cards — on every keystroke,
  // and the URL is written on settle only.
  const searchParam = params.get('q') ?? '';
  const [query, setQuery] = useState(searchParam);
  const [settledQuery, setSettledQuery] = useState(searchParam);
  useEffect(() => {
    const t = window.setTimeout(() => {
      setSettledQuery(query);
      if (query !== searchParam) updateParams({ q: query || null });
    }, 150);
    return () => window.clearTimeout(t);
  }, [query, searchParam, updateParams]);
  // Back/forward (or another tab) changes the URL param — the field
  // follows it. Writing the same value back is a no-op.
  useEffect(() => {
    setQuery(searchParam);
  }, [searchParam]);

  const ps = data.projects;
  const projectById = useMemo(() => new Map(ps.map((p) => [p.id, p])), [ps]);
  // A task's turn bucket. `null` means settled (verified done) or not
  // started (backlog / nothing to do yet): both live in the collapsed
  // chips, not in a column.
  const turnBucket = useCallback(
    (t: Task) => {
      return turnBucketOf(t, t.projectId ? projectById.get(t.projectId) : undefined);
    },
    [projectById],
  );

  const taskById = useMemo(() => new Map(data.tasks.map((t) => [t.id, t])), [data.tasks]);
  // Slice 5.6 (UX §5.6): the goal filter's options — "All goals", "No
  // goal", each non-archived goal, subgoals indented under their parent
  // (the shared Select has no option groups — D-5.5-1 — so the indented
  // flat form is used, as in the drawer). A selected goal that is no
  // longer offered (archived since, or deleted) stays in the options so
  // the trigger never renders blank: archived with its title + marker,
  // deleted as "Goal unavailable" (the drawer pattern, D-5.5-5).
  const goals = data.goals || [];
  const goalsById = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals]);
  const goalOptions: Array<readonly [string, string]> = useMemo(() => {
    const active = goals.filter((g) => g.archivedAt == null);
    const opts: Array<readonly [string, string]> = [
      ['all', 'All goals'],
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
  const all = useMemo(
    () =>
      data.tasks.filter(
        (t) =>
          !t.archivedAt &&
          !t.inbox &&
          (!t.projectId || !['archived', 'on hold', 'completed'].includes(ps.find((p) => p.id === t.projectId)?.status ?? '')) &&
          (filterProject === 'all' || (filterProject === 'personal' ? !t.projectId : t.projectId === filterProject)) &&
          (filterGoal === 'all' ||
            (filterGoal === 'none'
              ? effectiveGoalForTask(t, ps, goals).goal == null
              : effectiveGoalForTask(t, ps, goals).goal?.id === filterGoal)) &&
          matchTask(t, settledQuery, ps) &&
          matchEntity(t, detailFilters, {
            project: ps.find((p) => p.id === t.projectId),
            goal: effectiveGoalForTask(t, ps, goals).goal,
            today: today(),
          }),
      ),
    [data.tasks, ps, filterProject, filterGoal, goals, settledQuery, detailFilters],
  );
  const filtered = useMemo(() => all.filter((t) => priority === 'all' || quadrant(t) === priority), [all, priority]);
  // G-16: the Hide toggles apply in Matrix view too — the filtered list
  // for cells drops hidden statuses instead of ignoring the toggles.
  const matrixTasks = useMemo(
    () => filtered.filter((t) => (showBacklog || t.status !== 'backlog') && (showDone || t.status !== 'done')),
    [filtered, showBacklog, showDone],
  );
  const recs = useMemo(() => focus(data.tasks, ps), [data.tasks, ps]);
  // A tile's count is what you get when you click it, so it counts every task
  // in the quadrant — done ones included — and the tasks with no importance or
  // urgency set are counted in `unclassified` instead of disappearing. The
  // four tiles plus that number always equal the rows the filters select, so
  // the lens can no longer say 98 while the board behind it says 158.
  const quadrantCounts = useMemo<Record<string, number>>(() => lensCounts(all), [all]);
  const statuses = useMemo(
    () => STATUSES.filter(([v]) => (showBacklog || v !== 'backlog') && (showDone || v !== 'done')),
    [showBacklog, showDone],
  );
  // Actor & autonomy (slice 2): the Turn lens replaces the column axis
  // rather than adding to it, so the drag machinery, the windowing and the
  // mobile switcher all keep working unchanged.
  const turnLens = showActor && lens === 'turn';
  const columns: Array<readonly [string, string]> = turnLens ? TURN_COLUMNS : statuses;
  // On a phone one lane is on screen at a time. The state is shared by both
  // lenses, so a lane name from the other lens (a status like "todo" while the
  // Turn lens is on) left the picker blank and no lane visible at all — which
  // is what a direct link to /board?lens=turn showed. The lane in use is
  // always one the current lens has.
  const laneStatus = columns.some(([v]) => v === mobileStatus) ? mobileStatus : columns[0][0];
  // Slice 17 (F-04/G-13, §3.25): the real empty board — zero active tasks
  // (archived excluded) with no search or filter narrowing it. Distinct
  // from the first-run panel: the panel is for a fresh sample workspace,
  // this is for a workspace the user has emptied.
  const activeTasks = useMemo(() => data.tasks.filter((t) => !t.archivedAt).length, [data.tasks]);
  const isTrulyEmpty = activeTasks === 0 && !settledQuery && filterProject === 'all' && filterGoal === 'all' && priority === 'all';
  // Phase 5 (§14): the getting-started checklist is derived from the live
  // task list — no storage, so it survives reloads by construction — and
  // is shown only for a genuinely new CLOUD account (remote). In local
  // mode the fixture pre-completes every step, so a checklist there would
  // claim progress the user never made. `nextIncomplete` is the step the
  // panel points at (`aria-current="step"`).
  const checklist = useMemo(() => deriveChecklist(data.tasks), [data.tasks]);
  const nextIncomplete = checklist.findIndex((s) => !s.done);
  // D-126 (audit item 1): the checklist moved into the start-here strip.
  // It is cloud-only (the local fixture pre-completes every step) and it
  // disappears once the account has done all three.
  const showChecklist = !!remote && checklist.some((s) => !s.done);

  const columnTasks = useMemo(() => {
    const byStatus: Record<string, Task[]> = {};
    for (const [v] of columns) {
      byStatus[v] = turnLens
        ? filtered.filter((t) => turnBucket(t) === v).sort((a, b) => a.order - b.order)
        : filtered.filter((t) => t.status === v).sort((a, b) => a.order - b.order);
    }
    return byStatus;
  }, [filtered, columns, turnLens, turnBucket]);
  const cellTasks = useMemo(() => {
    const byQuadrant: Record<string, Task[]> = {};
    for (const [q] of QUADRANTS.slice(0, 4)) {
      byQuadrant[q] = matrixTasks
        .filter((t) => quadrant(t) === q)
        .sort((a, b) => a.order - b.order);
    }
    return byQuadrant;
  }, [matrixTasks]);
  const windowing = filtered.length > VIRTUALIZE_AT;
  // Windowed tasks per column/cell (the lists DragList actually shows).
  // Reorder diffs run against these same windows — diffing against the
  // full column would return null whenever the lengths differ.
  const columnWindow = useMemo(() => {
    const out: Record<string, Task[]> = {};
    for (const [v] of columns) out[v] = windowItems(columnTasks[v] ?? [], COLUMN_WINDOW, !!expanded[`col:${v}`]);
    return out;
  }, [columnTasks, columns, expanded]);
  const cellWindow = useMemo(() => {
    const out: Record<string, Task[]> = {};
    for (const [q] of QUADRANTS.slice(0, 4)) out[q] = windowItems(cellTasks[q] ?? [], COLUMN_WINDOW, !!expanded[`cell:${q}`]);
    return out;
  }, [cellTasks, expanded]);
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
  const handleDragChange = useCallback((id: string | null) => {
    dragIdRef.current = id;
    setDraggingId(id);
    if (id === null) {
      setDropStatus(null);
      setDropQuadrant(null);
    }
  }, []);

  const onReorderColumn = useCallback(
    (status: string) => (next: DragItem[]) => {
      const prev = columnWindowItems[status] ?? [];
      const diff = reorderDiff(
        prev.map((i) => i.id),
        next.map((i) => i.id),
      );
      if (diff) reorder(diff.id, status as Status, diff.beforeId);
    },
    [columnWindowItems, reorder],
  );

  const onReorderCell = useCallback(
    (q: string) => (next: DragItem[]) => {
      const prev = cellWindowItems[q] ?? [];
      const diff = reorderDiff(
        prev.map((i) => i.id),
        next.map((i) => i.id),
      );
      if (!diff) return;
      const moved = taskById.get(diff.id);
      if (!moved) return;
      // `moveTask` only re-ranks within one status list, so the successor
      // must share the moved task's status — scan the reordered cell for
      // the next same-status task, else append at the end of its list.
      const nextIds = next.map((i) => i.id);
      let beforeId: string | null = null;
      for (let k = nextIds.indexOf(diff.id) + 1; k < nextIds.length; k++) {
        const cand = taskById.get(nextIds[k]);
        if (cand && cand.status === moved.status) {
          beforeId = cand.id;
          break;
        }
      }
      reorder(diff.id, moved.status, beforeId);
    },
    [cellWindowItems, taskById, reorder],
  );

  // Slice 5.6 (UX §5.6): clicking a card's goal chip filters the board
  // to that goal and moves focus to the toolbar's goal select, so the
  // action is discoverable and reversible. The select is a Radix trigger
  // (a <button aria-label="Filter goals">), not a native <select>, so
  // focus moves by querying for it — the trigger persists across the
  // param re-render, and the retry covers the lazy Select chunk still
  // loading when the chip is clicked.
  const onGoalChip = useCallback(
    (goalId: string) => {
      updateParams({ goal: goalId });
      const focusSelect = () => {
        const el = document.querySelector('button[aria-label="Filter goals"]') as HTMLElement | null;
        if (el) el.focus();
        return !!el;
      };
      if (!focusSelect()) window.setTimeout(focusSelect, 150);
    },
    [updateParams],
  );

  const renderCard = useCallback(
    (item: DragItem, drag: DragRenderApi) => {
      const t = taskById.get(item.id);
      if (!t) return null;
      // Slice 5.6: the chip's goal comes from the same entry-safe
      // derivation as the filter — direct link, else inherited, else no
      // chip at all (absence stays visually quiet).
      const resolved = effectiveGoalForTask(t, ps, goals);
      return (
        <TaskCard
          task={t}
          project={t.projectId ? projectById.get(t.projectId) : undefined}
          view={matrix ? 'matrix' : 'board'}
          dragging={draggingId === t.id}
          dropTarget={drag.dropTarget}
          drag={drag}
          move={move}
          setQuadrant={setQuadrant}
          openDetail={openDetail}
          askDelete={askDelete}
          highlight={settledQuery}
          goalId={resolved.goal?.id ?? null}
          goalLabel={resolved.goal ? goalDisplayName(resolved.goal, goals) : null}
          onGoalFilter={onGoalChip}
          showActor={showActor}
        />
      );
    },
    [taskById, projectById, matrix, draggingId, move, setQuadrant, openDetail, askDelete, settledQuery, ps, goals, onGoalChip, showActor],
  );

  const onDropColumn = (status: string) => (e: React.DragEvent) => {
    e.preventDefault();
    const id = dragIdRef.current;
    if (!id) return;
    // Same-column drops are the DragList's own reorder (its <li> onDrop
    // ran first); only a foreign id moves here.
    if ((columnTasks[status] ?? []).some((t) => t.id === id)) return;
    if (turnLens) {
      // "To check" is derived, not a choice: refusing the drop is the only
      // honest answer, and it says why in the live region rather than
      // silently doing nothing.
      if (status === 'check') {
        setLensNotice('To check is what an agent leaves behind. Verify the task in its drawer instead.');
        dragIdRef.current = null;
        setDraggingId(null);
        setDropStatus(null);
        return;
      }
      setTurn(id, status);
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
    if (!id) return;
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
  }, [statuses.length, matrix]);

  const captureProject = filterProject !== 'all' && filterProject !== 'personal' ? filterProject : null;
  const projectOptions: Array<readonly [string, string]> = useMemo(
    () => [
      ['all', 'All projects'],
      ['personal', 'Personal'],
      ...ps.filter((p) => p.status !== 'archived').map((p) => [p.id, p.name] as readonly [string, string]),
    ],
    [ps],
  );
  // Detail filters: one handler pair for the panel and the chips, so a chip and
  // a chip in the panel can never mean two different things.
  const toggleDetail = useCallback(
    (key: string, value: string) => {
      const current = new Set(((fs as unknown as Record<string, string[]>)[key] ?? []).filter(Boolean));
      if (current.has(value)) current.delete(value);
      else current.add(value);
      updateParams({ [key]: current.size ? [...current].join(',') : null });
    },
    [fs, updateParams],
  );
  const clearDetail = useCallback(() => {
    updateParams({ status: null, turn: null, owner: null, oversight: null, gate: null, verification: null, date: null, flag: null });
  }, [updateParams]);
  const chips = describeFilters(fs as never, { projects: data.projects, goals: data.goals ?? [] });
  const removeChip = useCallback(
    (key: string, value: string) => {
      if (key === 'project') updateParams({ project: null });
      else if (key === 'goal') updateParams({ goal: null });
      else if (key === 'priority') updateParams({ priority: null });
      else if (key === 'q') {
        setQuery('');
        updateParams({ q: null });
      } else toggleDetail(key, value);
    },
    [updateParams, toggleDetail],
  );


  const priorityOptions: Array<readonly [string, string]> = useMemo(
    () => [
      ['all', 'All priorities'],
      ...QUADRANTS.map(([q, l]) => [q, l] as readonly [string, string]),
    ],
    [],
  );

  return (
    <div className="page board-page">
      <PageTitle
        k="01 / EXECUTION"
        title="Your board"
        sub="A little clarity goes a long way."
        actions={
          <div className="date-chip">
            <Icon name="calendar" />
            {new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date())}
          </div>
        }
      />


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
            `focus()` in the domain — never a quadrant label. */}
        {recs.length ? (
          recs.slice(0, 3).map(({ task: t, reason }) => (
            <button key={t.id} className="focus-item" onClick={() => openDetail(t.id)}>
              <span className="focus-task">{t.title}</span>
              <small>{reason}</small>
            </button>
          ))
        ) : (
          <span className="muted">
            {/* The empty board below already carries the capture promise and
                the button. This line explains how the board fills instead of
                repeating it. */}
            {isTrulyEmpty ? 'No tasks yet. Work fills the four quadrants as you add it.' : 'No actionable tasks yet.'}
          </span>
        )}
        {/* D-126 (audit item 1): the getting-started checklist, compact and
            inside the strip. Nothing stacks above the work any more; the
            steps tick from live data as the person acts. */}
        {showChecklist ? (
          <ol className="focus-checklist" aria-label="Getting started">
            {checklist.map((step, i) => (
              <li key={step.id} className={step.done ? 'done' : ''} aria-current={!step.done && i === nextIncomplete ? 'step' : undefined}>
                <span className="checklist-mark" aria-hidden="true">
                  {step.done ? '✓' : ''}
                </span>
                <span>{step.label}</span>
                {step.done ? <span className="ui-visually-hidden"> (done)</span> : null}
              </li>
            ))}
          </ol>
        ) : null}
        {/* Slice 19 (G-18): the sidebar nav already has a "Focus" link, so
            this button's accessible name must not be "Focus" too. */}
        <Button className="button subtle" icon="arrow" ariaLabel="Focus view" onClick={() => navigateTo('/focus')}>
          Focus
        </Button>
      </div>

      <div className="priority-heading">
        <div>
          <span className="eyebrow">PRIORITY LENS</span>
          <span className="muted inline-note"> · Filter your work, not your workflow</span>
        </div>
        {priority !== 'all' ? (
          <Button className="text-button" onClick={() => updateParams({ priority: 'all' })}>
            Clear filter
          </Button>
        ) : null}
      </div>
      <div className="priority-grid">
        {QUADRANTS.slice(0, 4).map(([q, l, d]) => (
          <button
            key={q}
            className={`priority-tile ${q} ${priority === q ? 'selected' : ''}`}
            onClick={() => updateParams({ priority: priority === q ? 'all' : q })}
            aria-pressed={priority === q}
            // WCAG 2.5.3 (axe label-content-name-mismatch): the accessible
            // name must contain the visible text as a contiguous token
            // sequence ("Q1 3 Do now Important + urgent"), so the label
            // leads with the visible text verbatim, then states the action.
            aria-label={`${q.toUpperCase()} ${quadrantCounts[q] ?? 0} ${l} ${d}. Filter board to this quadrant.`}
          >
            <div className="priority-top">
              <span className="quadrant-id">{q.toUpperCase()}</span>
              {/* Leading space lives inside the span so the tile's text
                  content reads "Q1 3 …" (axe 2.5.3 tokenises the mashed
                  "Q13…" otherwise); CSS trims it at the line start, so
                  the layout is unchanged. */}
              <span className="priority-count">{' '}{quadrantCounts[q] ?? 0}</span>
            </div>
            {' '}
            <strong>{l}</strong>
            {' '}
            <small>{d}</small>
          </button>
        ))}
      </div>
      {quadrantCounts.unclassified ? (
        // Not a tile: clicking one would need a fifth filter value, and the
        // honest thing is to say these rows exist and are on the board rather
        // than let four tiles add up to less than the counter beside them.
        <p className="muted inline-note lens-unclassified">
          {`${quadrantCounts.unclassified} ${quadrantCounts.unclassified === 1 ? 'task has' : 'tasks have'} no importance or urgency set, so no tile counts ${quadrantCounts.unclassified === 1 ? 'it' : 'them'}. ${quadrantCounts.unclassified === 1 ? 'It is' : 'They are'} on the board.`}
        </p>
      ) : null}

      <FilterChips chips={chips} onRemove={removeChip} />

      <div className="board-toolbar" role="group" aria-label="Filter board">
        <div className="toolbar-left">
          <Select value={filterProject} onChange={(v) => updateParams({ project: v })} options={projectOptions} aria-label="Filter projects" />
          {/* Slice 5.6 (UX §5.6): goal filter — after projects, before
              priorities, following the hierarchy goal → project → priority. */}
          <Select value={filterGoal} onChange={(v) => updateParams({ goal: v })} options={goalOptions} aria-label="Filter goals" />
          <Select value={priority} onChange={(v) => updateParams({ priority: v })} options={priorityOptions} aria-label="Filter priorities" />
          {/* Slice 16 (§3.15): board search filter. The input never takes
              focus on load; the count is the single `aria-live="polite"`
              region for both filter and search changes (§3.16). */}
          <div className="board-search" role="search">
            <Icon name="search" size={16} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tasks"
              aria-label="Search tasks"
              autoComplete="off"
            />
            {query ? (
              <button
                type="button"
                className="board-search-clear"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  updateParams({ q: null });
                }}
              >
                <Icon name="x" size={15} />
              </button>
            ) : null}
            <kbd aria-hidden="true">Ctrl K</kbd>
          </div>
          <span className={`muted count-label${settledQuery ? ' searching' : ''}`} aria-live="polite">
            {settledQuery
              ? `${matrixTasks.length} ${matrixTasks.length === 1 ? 'result' : 'results'} for '${settledQuery}'`
              : `${matrixTasks.length} ${matrixTasks.length === 1 ? 'task' : 'tasks'}`}
          </span>
        </div>
        <div className={`toolbar-right${showActor ? ' has-lens' : ''}`}>
          <FilterPanelToggle open={panelOpen} onToggleOpen={() => setPanelOpen((v) => !v)} openCount={detailOn} />

          {/* D-133: on a phone the board shows one lane at a time. That
              picker used to sit alone on its own row above the columns,
              where it read as a stray control and cost a 44px line before
              the first card. It now shares the view-switch row and carries
              a visible "Lane" label, so the row states which lane is on
              screen. Hidden above 620px, where every column is visible. */}
          {!matrix ? (
            <div className="mobile-status">
              <span className="mobile-status-label" aria-hidden="true">Lane</span>
              <Select value={laneStatus} onChange={setMobileStatus} options={columns} aria-label="Lane" />
            </div>
          ) : null}
          <div className="view-switch">
            {/* Slice 19 (G-18): the sidebar nav already has a "Board" link,
                so the view-switch buttons are "Board view" / "Matrix view". */}
            <Button className={!matrix ? 'selected' : ''} icon="board" ariaLabel="Board view" onClick={() => updateParams({ view: 'board' })}>
              Board
            </Button>
            <Button className={matrix ? 'selected' : ''} icon="grid" ariaLabel="Matrix view" onClick={() => updateParams({ view: 'matrix' })}>
              Matrix
            </Button>
          </div>
          {showActor ? (
            <div className="view-switch lens-switch" aria-label="Board lens">
              <button
                type="button"
                className={`button ${lens === 'workflow' ? 'selected' : ''}`}
                aria-pressed={lens === 'workflow'}
                onClick={() => {
                  updateParams({ lens: null });
                  setMobileStatus('todo');
                }}
              >
                Workflow
              </button>
              <button
                type="button"
                className={`button ${lens === 'turn' ? 'selected' : ''}`}
                aria-pressed={lens === 'turn'}
                onClick={() => {
                  updateParams({ lens: 'turn' });
                  setMobileStatus('me');
                }}
              >
                Whose move
              </button>
            </div>
          ) : null}
          <Button
            className="button subtle backlog-toggle"
            onClick={() => {
              updateParams({ backlog: showBacklog ? '0' : null });
              if (showBacklog && mobileStatus === 'backlog') setMobileStatus('todo');
            }}
          >
            {showBacklog ? 'Hide backlog' : 'Show backlog'}
          </Button>
          <Button
            className="button subtle backlog-toggle"
            onClick={() => {
              updateParams({ done: showDone ? '0' : null });
              if (showDone && mobileStatus === 'done') setMobileStatus('todo');
            }}
          >
            {showDone ? 'Hide done' : 'Show done'}
          </Button>
          {/* Actor & autonomy (slice 2): the two states the Turn lens keeps
              out of its five columns. A count, not a lane: verified work and
              work nobody has started are both one click away in the
              Workflow lens, and a column for each would make seven. */}
          {turnLens ? (
            <>
              <Button className="button subtle" onClick={() => updateParams({ lens: null, done: null })}>
                {`Verified · ${filtered.filter((t) => t.status === 'done' && t.verification === 'verified').length}`}
              </Button>
              <Button className="button subtle" onClick={() => updateParams({ lens: null, backlog: null })}>
                {`Not started · ${filtered.filter((t) => t.status !== 'done' && turnBucketOf(t, t.projectId ? projectById.get(t.projectId) : undefined) === null).length}`}
              </Button>
            </>
          ) : null}
        </div>
      </div>
      {panelOpen ? (
        <FilterPanel
          projects={ps.map((p) => ({ id: p.id, name: p.name }))}
          onAsk={(f) =>
            updateParams({
              turn: f.turn.length ? f.turn.join(',') : null,
              status: f.status.length ? f.status.join(',') : null,
              date: f.date.length ? f.date.join(',') : null,
              flag: f.flag.length ? f.flag.join(',') : null,
              project: f.project !== 'all' ? f.project : null,
            })
          }
          state={fs}
          mine={mineTasks(matrixTasks, ps).length}
          count={matrixTasks.length}
          openCount={detailOn}
          onToggle={(key, value) => toggleDetail(String(key), value)}
          onClearAll={clearDetail}
        />
      ) : null}

      {settledQuery && filtered.length === 0 ? (
        // §3.15 no-results state: the count above already says
        // "0 results for '…'" — this is the recovery action, not a
        // second count.
        <div className="board-empty">
          <p>No tasks match &apos;{settledQuery}&apos;.</p>
          <Button
            className="button subtle"
            onClick={() => {
              setQuery('');
              updateParams({ q: null });
            }}
          >
            Clear search
          </Button>
        </div>
      ) : filtered.length === 0 && filterGoal !== 'all' ? (
        // Slice 5.6 (G10): a goal filter with no matches is an honest
        // empty state, not a blank board — the count line above already
        // says "0 tasks", this is the recovery action.
        <div className="board-empty">
          <p>No tasks match these filters.</p>
          <Button className="button subtle" onClick={() => updateParams({ goal: null })}>
            Clear goal filter
          </Button>
        </div>
      ) : isTrulyEmpty ? (
        // Slice 17 (F-04/G-13, §3.25): the real empty board — the §3.25
        // empty state with one action. Shown for a genuinely empty workspace
        // in every mode (D-126 removed the panel that owned the first-run
        // case), and never when a search or filter is narrowing the board
        // (those have their own empty states above).
        // D-128: the heading no longer repeats the page title: it used to
        // read "Your board is empty" under an h1 that already says "Your
        // board", giving the board two headings whose accessible names both
        // began with the page name.
        <EmptyState
          title="Nothing here yet"
          sub="Capture your first task and it will show up on this board."
          action={
            <Button className="button primary" onClick={() => openCapture()}>
              Capture your first task
            </Button>
          }
        />
      ) : matrix ? (
        <div className="matrix-grid">
          {QUADRANTS.slice(0, 4).map(([q, l, d]) => {
            const ts = cellTasks[q] ?? [];
            const visible = cellWindow[q] ?? [];
            const items = cellWindowItems[q] ?? [];
            return (
              <section
                key={q}
                role="region"
                aria-label={`${l}: ${d}. ${ts.length} tasks`}
                className={`matrix-cell ${q} ${dropQuadrant === q ? 'drop-target' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggingId) setDropQuadrant(q);
                }}
                onDrop={onDropCell(q)}
              >
                <div className="column-header">
                  <div>
                    <strong>{l}</strong>
                    <small>{d}</small>
                  </div>
                </div>
                {dropQuadrant === q ? <p className="matrix-drop-hint">{`Drop to make this ${q.toUpperCase()}: ${l}`}</p> : null}
                {ts.length === 0 ? (
                  <p className="matrix-empty muted">Nothing here yet. Drag a task here, or set its importance and urgency in the drawer.</p>
                ) : (
                  <DragList
                    items={items}
                    onReorder={onReorderCell(q)}
                    label={`${l} tasks`}
                    className="board-drag-list"
                    compact
                    renderItem={renderCard}
                    onDragChange={handleDragChange}
                  />
                )}
                {windowing && ts.length > visible.length ? (
                  <Button className="button show-all" onClick={() => setExpanded((e) => ({ ...e, [`cell:${q}`]: true }))}>
                    {`Show all ${ts.length} tasks in ${l}`}
                  </Button>
                ) : null}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="board-area">
          <p className="lens-notice" role="status" aria-live="polite">{lensNotice ?? ''}</p>
          {canScrollRight ? (
            <p className="kanban-scroll-hint" aria-hidden="true">
              Scroll sideways to see all columns
            </p>
          ) : null}
          <div className="kanban-wrap">
            <div ref={kanbanRef} className={`kanban ${density === 'compact' ? 'compact' : ''}`} style={{ '--columns': columns.length } as React.CSSProperties}>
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
                    <span className="column-count">{ts.length}</span>
                    {turnLens && v === 'check' ? null : (
                      <Button className="icon-button" icon="plus" ariaLabel={`Add task to ${l}`} onClick={() => openCapture((turnLens ? 'todo' : v) as Status, captureProject, null, false)} />
                    )}
                  </div>
                  <div className="column-body">
                    <DragList
                      items={items}
                      onReorder={onReorderColumn(v)}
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
                    {turnLens && v === 'check' ? null : (
                      <Button className="add-card" icon="plus" ariaLabel={`Add task to ${l} column`} onClick={() => openCapture((turnLens ? 'todo' : v) as Status, captureProject, null, false)}>
                        Add task
                      </Button>
                    )}
                    {windowing && ts.length > visible.length ? (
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
        </div>
      )}
    </div>
  );
}
