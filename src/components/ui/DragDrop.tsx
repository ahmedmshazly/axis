// Hand-built drag-and-drop reorder list (Slice 8, D-26 — Radix ships no
// DnD). HTML5 drag for pointer users + a first-class keyboard path; every
// step is announced via an `aria-live="polite"` region. `aria-grabbed` is
// dropped (deprecated in ARIA 1.2 — spike §8).
//
// Keyboard model (spike §3/§5): focus the handle, Enter picks up, Arrow
// keys choose the drop position, Enter drops, Esc cancels and restores the
// original order. Mouse: drag a row onto another row to move it there.
// The board keeps its HTML5 DnD as the baseline in this slice (Slice 9
// does the board swap); this component is exercised in the `/ui` harness.
import { useRef, useState } from 'react';
import { reorderList } from './dnd-utils.mjs';
import { Icon } from '../icons.js';

export interface DragItem {
  id: string;
  label: string;
}

export interface DragListProps {
  items: DragItem[];
  onReorder: (next: DragItem[]) => void;
  label: string;
}

export function DragList({ items, onReorder, label }: DragListProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const dragIdRef = useRef<string | null>(null);
  const instructionsId = useRef(`dnd-help-${Math.random().toString(36).slice(2, 8)}`).current;

  const fromIndex = activeId ? items.findIndex((x) => x.id === activeId) : -1;
  const position = dropIndex != null ? dropIndex + 1 : null;

  const pickUp = (item: DragItem) => {
    const i = items.findIndex((x) => x.id === item.id);
    setActiveId(item.id);
    setDropIndex(i);
    setAnnouncement(`Picked up ${item.label}. Use arrow keys to move, Enter to drop, Escape to cancel.`);
  };

  const moveDrop = (delta: number) => {
    if (activeId == null || dropIndex == null) return;
    const next = Math.min(items.length - 1, Math.max(0, dropIndex + delta));
    setDropIndex(next);
    const item = items.find((x) => x.id === activeId);
    if (item) setAnnouncement(`Moved ${item.label} to position ${next + 1} of ${items.length}.`);
  };

  const drop = () => {
    if (activeId == null || dropIndex == null || fromIndex < 0) return;
    const item = items[fromIndex];
    const next = reorderList(items, fromIndex, dropIndex);
    setActiveId(null);
    setDropIndex(null);
    dragIdRef.current = null;
    onReorder(next);
    setAnnouncement(`Moved ${item.label} to position ${dropIndex + 1} of ${items.length}.`);
  };

  const cancel = () => {
    setActiveId(null);
    setDropIndex(null);
    dragIdRef.current = null;
    setAnnouncement('Reorder cancelled.');
  };

  return (
    <div className="ui-drag-list">
      <p className="muted" id={instructionsId}>
        Drag a row, or focus its handle and press Enter to pick it up, arrow keys to move, Enter to drop, Escape to cancel.
      </p>
      <ul aria-label={label}>
        {items.map((item, i) => {
          const isActive = item.id === activeId;
          const isDropTarget = dropIndex === i && activeId != null;
          return (
            <li
              key={item.id}
              className={`ui-drag-item${isActive ? ' dragging' : ''}${isDropTarget ? ' drop-target' : ''}`}
              draggable
              onDragStart={(e) => {
                dragIdRef.current = item.id;
                e.dataTransfer.setData('text/plain', item.id);
                e.dataTransfer.effectAllowed = 'move';
                setActiveId(item.id);
                setDropIndex(i);
              }}
              onDragEnd={() => {
                // Runs after onDrop too; clearing again there is harmless.
                // A drag that ends without a drop must not leave the row
                // stuck in its dragging state.
                dragIdRef.current = null;
                setActiveId(null);
                setDropIndex(null);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragIdRef.current && dragIdRef.current !== item.id) setDropIndex(i);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const id = dragIdRef.current;
                if (!id || id === item.id) return;
                const from = items.findIndex((x) => x.id === id);
                if (from < 0) return;
                const next = reorderList(items, from, i);
                dragIdRef.current = null;
                setActiveId(null);
                setDropIndex(null);
                onReorder(next);
                setAnnouncement(`Moved ${items[from].label} to position ${i + 1} of ${items.length}.`);
              }}
            >
              <button
                type="button"
                className="icon-button ui-drag-handle"
                aria-label={`Reorder ${item.label}`}
                aria-describedby={instructionsId}
                onClick={() => {
                  if (activeId === item.id) drop();
                  else if (activeId == null) pickUp(item);
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && activeId == null) {
                    e.preventDefault();
                    pickUp(item);
                  } else if (activeId === item.id) {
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
                  } else if (e.key === 'Escape' && activeId != null) {
                    e.preventDefault();
                    cancel();
                  }
                }}
              >
                <Icon name="menu" />
              </button>
              <span>{item.label}</span>
              {isActive ? <span className="ui-drag-position">{`Position ${position} of ${items.length}`}</span> : null}
            </li>
          );
        })}
      </ul>
      <p className="ui-drag-announce" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
