// Hand-built drag-and-drop reorder list (Slice 8, D-26 — Radix ships no
// DnD). HTML5 drag for pointer users + a first-class keyboard path; every
// step is announced via an `aria-live="polite"` region. `aria-grabbed` is
// dropped (deprecated in ARIA 1.2 — spike §8).
//
// Keyboard model (spike §3/§5): focus the handle, Enter picks up, Arrow
// keys choose the drop position, Enter drops, Esc cancels and restores the
// original order. Mouse: drag a row onto another row to move it there.
//
// Slice 9 — the board's columns and matrix cells are DragLists: each
// column/cell is one list, reordered within itself by this component.
// Cross-column / cross-cell moves are NOT a reorder, so they are not done
// here: the board's "Move to…" menu (keyboard + touch, WCAG 2.5.7) and a
// pointer drop on another column/cell (owned by the board view, which
// learns the dragged id through `onDragChange`) move tasks between lists.
// Handlers read through refs (`itemsRef` etc.) so they stay fresh AND
// stable: a memoised card keeps the same handle callbacks across renders
// while the list underneath it changes.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { reorderList } from './dnd-utils.mjs';
import { Icon } from '../icons.js';

export interface DragItem {
  id: string;
  label: string;
}

// What a custom item renderer receives. The handle is rendered by the
// item (so it can sit in the card's action row) but its behaviour is
// owned here: `handleProps` carries the pickup/drop/cancel handlers.
export interface DragRenderApi {
  active: boolean;
  moveEarlier?: () => void;
  moveLater?: () => void;
  dropTarget: boolean;
  handleProps: {
    onClick: () => void;
    onKeyDown: (e: ReactKeyboardEvent) => void;
    'aria-label': string;
    'aria-describedby'?: string;
  };
}

export interface DragListProps {
  items: DragItem[];
  onReorder: (next: DragItem[], movedId: string) => boolean | void;
  reorderDisabled?: boolean;
  interactionScope?: string;
  revision?: unknown;
  label: string;
  // Extra class on the wrapper (the board neutralises the row styling —
  // the card supplies its own box — via `.board-drag-list`).
  className?: string;
  // Compact: no instructions paragraph (the handle's aria-label carries
  // the full instructions instead) and the live region is visually
  // hidden rather than taking a line. Used on the board, where five
  // instruction paragraphs would bloat every column.
  compact?: boolean;
  // Custom item rendering; when absent, the list renders its own handle
  // button + label span (the `/ui` harness form).
  renderItem?: (item: DragItem, drag: DragRenderApi) => ReactNode;
  // Pointer-drag lifecycle for the owner (the board needs the dragged id
  // to offer cross-column/cross-cell drops); called with the id on drag
  // start and with null when the drag ends or drops.
  onDragChange?: (id: string | null) => void;
}

const HANDLE_INSTRUCTIONS = 'Press Enter to pick up, arrow keys to reorder, Enter to drop, Escape to cancel.';

export function DragList({ items, onReorder, label, className, compact, renderItem, onDragChange, reorderDisabled = false, interactionScope, revision }: DragListProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const dragIdRef = useRef<string | null>(null);
  const instructionsId = useRef(`dnd-help-${Math.random().toString(36).slice(2, 8)}`).current;

  // Refs mirror the state the handlers read, so the callbacks below are
  // stable (useCallback with no deps) yet never stale.
  const itemsRef = useRef(items);
  const snapshotRef = useRef<string[] | null>(null);
  const contextRef = useRef({interactionScope,revision});
  contextRef.current={interactionScope,revision};
  const snapshotContextRef=useRef<{interactionScope?:string;revision?:unknown}|null>(null);
  const reorderRef = useRef(onReorder);
  reorderRef.current = onReorder;
  const disabledRef = useRef(reorderDisabled);
  disabledRef.current = reorderDisabled;
  const dragChangeRef = useRef(onDragChange);
  dragChangeRef.current = onDragChange;
  const currentSnapshot = () => { const snapshot=snapshotRef.current; return !!snapshot && snapshotContextRef.current?.interactionScope===contextRef.current.interactionScope && snapshotContextRef.current?.revision===contextRef.current.revision && snapshot.length===itemsRef.current.length && snapshot.every((id,i)=>id===itemsRef.current[i].id); };
  itemsRef.current = items;
  const activeIdRef = useRef<string | null>(null);
  const dropIndexRef = useRef<number | null>(null);
  const setActive = (id: string | null) => {
    activeIdRef.current = id;
    setActiveId(id);
  };
  const setDrop = (i: number | null) => {
    dropIndexRef.current = i;
    setDropIndex(i);
  };

  const pickUp = useCallback((item: DragItem) => {
    const i = itemsRef.current.findIndex((x) => x.id === item.id);
    if (disabledRef.current || i < 0) return;
    snapshotRef.current = itemsRef.current.map(x=>x.id);
    snapshotContextRef.current=contextRef.current;
    setActive(item.id);
    setDrop(i);
    setAnnouncement(`Picked up ${item.label}. ${HANDLE_INSTRUCTIONS}`);
  }, []);

  const moveDrop = useCallback((delta: number) => {
    const active = activeIdRef.current;
    const at = dropIndexRef.current;
    if (active == null || at == null || !currentSnapshot()) return;
    const list = itemsRef.current;
    const next = Math.min(list.length - 1, Math.max(0, at + delta));
    setDrop(next);
    const item = list.find((x) => x.id === active);
    if (item) setAnnouncement(`Moved ${item.label} to position ${next + 1} of ${list.length}.`);
  }, []);

  const drop = useCallback(() => {
    const active = activeIdRef.current;
    const at = dropIndexRef.current;
    if (active == null || at == null || disabledRef.current || !currentSnapshot()) return;
    const list = itemsRef.current;
    const fromIndex = list.findIndex((x) => x.id === active);
    if (fromIndex < 0) return;
    const item = list[fromIndex];
    const next = reorderList(list, fromIndex, at);
    setActive(null);
    setDrop(null);
    dragIdRef.current = null;
    snapshotRef.current = null;
    const result = reorderRef.current(next, item.id);
    setAnnouncement(result === false ? `No order change for ${item.label}.` : `Moved ${item.label} to position ${at + 1} of ${list.length}.`);
  }, []);

  const cancel = useCallback(() => {
    setActive(null);
    setDrop(null);
    dragIdRef.current = null;
    snapshotRef.current = null;
    dragChangeRef.current?.(null);
    setAnnouncement('Reorder cancelled.');
  }, []);

  // A filter or remote mutation changing the original sequence invalidates the gesture.
  useEffect(() => {
    if (snapshotRef.current && (!currentSnapshot() || (reorderDisabled && !dragIdRef.current) || (reorderDisabled && !onDragChange))) cancel();
  }, [items, interactionScope, revision, reorderDisabled, onDragChange, cancel]);
  const discreteMove = useCallback((id: string, delta: number) => {
    if (disabledRef.current || activeIdRef.current) return;
    const list=itemsRef.current, from=list.findIndex(x=>x.id===id), to=from+delta;
    if(from<0 || to<0 || to>=list.length)return;
    const result=reorderRef.current(reorderList(list,from,to),id);
    setAnnouncement(result===false?`No order change for ${list[from].label}.`:`Moved ${list[from].label} to position ${to+1} of ${list.length}.`);
  }, []);
  const handleKeyDown = useCallback(
    (item: DragItem) => (e: ReactKeyboardEvent) => {
      const active = activeIdRef.current;
      if ((e.key === 'Enter' || e.key === ' ') && active == null) {
        e.preventDefault();
        pickUp(item);
      } else if (active === item.id) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          moveDrop(1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          moveDrop(-1);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          drop();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cancel();
        }
      } else if (e.key === 'Escape' && active != null) {
        e.preventDefault();
        cancel();
      }
    },
    [pickUp, moveDrop, drop, cancel],
  );

  const handleClick = useCallback(
    (item: DragItem) => () => {
      if (activeIdRef.current === item.id) drop();
      else if (activeIdRef.current == null) pickUp(item);
    },
    [pickUp, drop],
  );

  const position = dropIndex != null ? dropIndex + 1 : null;

  return (
    <div className={`ui-drag-list${className ? ` ${className}` : ''}`}>
      {compact ? null : (
        <p className="muted" id={instructionsId}>
          {reorderDisabled ? 'Reordering is unavailable in this view.' : 'Drag a row, or focus its handle and press Enter to pick it up, arrow keys to move, Enter to drop, Escape to cancel.'}
        </p>
      )}
      <ul aria-label={label}>
        {items.map((item, i) => {
          const isActive = item.id === activeId;
          const isDropTarget = dropIndex === i && activeId != null;
          const handleProps: DragRenderApi['handleProps'] = {
            onClick: handleClick(item),
            onKeyDown: handleKeyDown(item),
            'aria-label': compact ? `Drag ${item.label}. ${HANDLE_INSTRUCTIONS}` : `Reorder ${item.label}`,
            ...(compact ? {} : { 'aria-describedby': instructionsId }),
          };
          const dragApi: DragRenderApi = { active: isActive, dropTarget: isDropTarget, handleProps, moveEarlier: !reorderDisabled && i>0 ? ()=>discreteMove(item.id,-1) : undefined, moveLater: !reorderDisabled && i<items.length-1 ? ()=>discreteMove(item.id,1) : undefined };
          return (
            <li
              key={item.id}
              className={`ui-drag-item${isActive ? ' dragging' : ''}${isDropTarget ? ' drop-target' : ''}`}
              draggable={!reorderDisabled || !!onDragChange}
              onDragStart={(e) => {
                // A board can disallow within-list reorder but still permit cross-list drag.
                if (disabledRef.current && !dragChangeRef.current) { e.preventDefault(); return; }
                snapshotRef.current = itemsRef.current.map(x=>x.id);
    snapshotContextRef.current=contextRef.current;
                dragIdRef.current = item.id;
                e.dataTransfer.setData('text/plain', item.id);
                e.dataTransfer.effectAllowed = 'move';
                setActive(item.id);
                setDrop(i);
                onDragChange?.(item.id);
              }}
              onDragEnd={() => {
                // Runs after onDrop too; clearing again there is harmless.
                // A drag that ends without a drop must not leave the row
                // stuck in its dragging state.
                dragIdRef.current = null;
                setActive(null);
                setDrop(null);
                snapshotRef.current = null;
                onDragChange?.(null);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragIdRef.current && dragIdRef.current !== item.id) setDrop(i);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const id = dragIdRef.current;
                if (!id || id === item.id || disabledRef.current || !currentSnapshot()) return;
                const list = itemsRef.current;
                const from = list.findIndex((x) => x.id === id);
                const target = list.findIndex(x=>x.id===item.id);
                if (from < 0 || target < 0) return;
                const next = reorderList(list, from, target);
                dragIdRef.current = null;
                setActive(null);
                setDrop(null);
                snapshotRef.current = null;
                const result = reorderRef.current(next, id);
                onDragChange?.(null);
                setAnnouncement(result===false?`No order change for ${list[from].label}.`:`Moved ${list[from].label} to position ${target + 1} of ${list.length}.`);
              }}
            >
              {renderItem ? (
                renderItem(item, dragApi)
              ) : (
                <>
                  <button
                    type="button"
                    className="icon-button ui-drag-handle"
                    disabled={reorderDisabled}
                    aria-label={handleProps['aria-label']}
                    aria-describedby={handleProps['aria-describedby']}
                    title={handleProps['aria-label']}
                    onClick={handleProps.onClick}
                    onKeyDown={handleProps.onKeyDown}
                  >
                    <Icon name="menu" />
                  </button>
                  <span>{item.label}</span>
                  {isActive ? <span className="ui-drag-position">{`Position ${position} of ${items.length}`}</span> : null}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <p className={`ui-drag-announce${compact ? ' ui-drag-announce-hidden' : ''}`} aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
