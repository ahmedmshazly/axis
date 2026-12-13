// Hand-built Tabs (D-34 — Slices 9-16 add no new `@radix-ui/*` packages).
// Roving tabindex with Arrow/Home/End per ARIA practices, automatic
// activation (arrowing moves focus AND selects). The tablist carries its own
// `aria-label`; each tab's `aria-controls` points at its panel id
// (`${idPrefix}-panel-${id}`) and each panel must carry
// `role="tabpanel"`, the matching `id`, and `aria-labelledby` pointing back
// at its tab. Panels stay mounted with `hidden` when inactive so the
// `aria-controls` references are never dangling; `hidden` removes them from
// the tab order and the accessibility tree.
//
// Class contract (Slice 7/8): the selected tab carries only `selected`,
// unselected tabs carry `button` — the `.project-tabs button` /
// `.project-tabs button.selected` rules in board.css depend on it, exactly
// as the old button row did.
import { useRef } from 'react';
import type { KeyboardEvent } from 'react';

export interface TabDef {
  id: string;
  label: string;
}

export interface TabsProps {
  tabs: readonly TabDef[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  idPrefix: string;
  className?: string;
}

export function Tabs({ tabs, value, onChange, ariaLabel, idPrefix, className = 'project-tabs' }: TabsProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === value),
  );

  const focusTab = (index: number) => {
    listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[index]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!tabs.length || e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const last = tabs.length - 1;
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = rtl ? selectedIndex - 1 : selectedIndex + 1;
    else if (e.key === 'ArrowLeft') next = rtl ? selectedIndex + 1 : selectedIndex - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    else return;
    e.preventDefault();
    const wrapped = (next + tabs.length) % tabs.length;
    onChange(tabs[wrapped].id);
    // The buttons are stable in the DOM across the state update, so focusing
    // by index immediately is safe (no re-render wait needed).
    focusTab(wrapped);
  };

  return (
    <div role="tablist" aria-label={ariaLabel} className={className} ref={listRef} onKeyDown={onKeyDown}>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`${idPrefix}-tab-${t.id}`}
          aria-selected={i === selectedIndex}
          aria-controls={`${idPrefix}-panel-${t.id}`}
          tabIndex={i === selectedIndex ? 0 : -1}
          className={i === selectedIndex ? 'selected' : 'button'}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
