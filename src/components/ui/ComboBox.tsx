// Hand-built ComboBox (Slice 8, D-26 — Radix ships none). Filter-as-you-
// type input + listbox in a Radix Popover shell (the popup shell only;
// filtering, active-descendant management and the keyboard model are Axis
// code, per the spike).
//
// Contract (spike §3/§5): `role="combobox"` + `aria-expanded` +
// `aria-controls` + `aria-activedescendant`; Arrow/Enter/Esc; Esc and blur
// revert to the selected value's label instead of keeping unmatched text.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Popover } from './Popover.js';

export interface ComboBoxProps {
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<readonly [string, string]>;
  /** Accessible name for the input (set by `Field` via cloneElement). */
  'aria-label'?: string;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
}

export function ComboBox({ value, onChange, options, placeholder, disabled, ...rest }: ComboBoxProps) {
  const label = rest['aria-label'] ?? rest.ariaLabel;
  const listboxId = useRef(`combobox-list-${Math.random().toString(36).slice(2, 8)}`).current;
  const selectedLabel = options.find(([v]) => v === value)?.[1] ?? '';
  const [text, setText] = useState(selectedLabel);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => setText(selectedLabel), [selectedLabel]);

  // When the text exactly matches the selected label, show all options
  // (the user just opened the list); otherwise filter as they type.
  const filtered = useMemo(() => {
    if (text === selectedLabel) return options;
    const q = text.trim().toLowerCase();
    if (!q) return options;
    return options.filter(([, l]) => l.toLowerCase().includes(q));
  }, [options, text, selectedLabel]);

  useEffect(() => {
    if (!open) return;
    setActive((a) => (a && filtered.some(([v]) => v === a) ? a : (filtered[0]?.[0] ?? null)));
  }, [open, filtered]);

  const select = (v: string) => {
    onChange(v);
    setOpen(false);
    inputRef.current?.focus();
  };

  const revert = () => {
    setText(selectedLabel);
    setOpen(false);
  };

  const activeIndex = filtered.findIndex(([v]) => v === active);
  const moveActive = (delta: number) => {
    if (!filtered.length) return;
    const next = activeIndex < 0 ? (delta > 0 ? 0 : filtered.length - 1) : Math.min(filtered.length - 1, Math.max(0, activeIndex + delta));
    setActive(filtered[next][0]);
  };

  return (
    <div className="ui-combobox">
      <Popover
        open={open}
        onOpenChange={(o) => (o ? setOpen(true) : revert())}
        mode="anchor"
        anchor={
          <div className="ui-combobox-anchor">
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              value={text}
              placeholder={placeholder}
              autoComplete="off"
              aria-label={label}
              aria-expanded={open}
              aria-controls={listboxId}
              aria-activedescendant={active ? `${listboxId}-option-${active}` : undefined}
              aria-autocomplete="list"
              disabled={disabled}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setText(e.target.value);
                setOpen(true);
              }}
              onBlur={() => {
                const match = options.find(([, l]) => l.toLowerCase() === text.trim().toLowerCase());
                if (match) onChange(match[0]);
                else revert();
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  if (!open) setOpen(true);
                  else moveActive(1);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  moveActive(-1);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (active) select(active);
                  else if (filtered.length === 1) select(filtered[0][0]);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  revert();
                }
              }}
            />
          </div>
        }
      >
        <ul className="ui-combobox-list" role="listbox" id={listboxId}>
          {filtered.map(([v, l]) => (
            <li
              key={v}
              id={`${listboxId}-option-${v}`}
              role="option"
              aria-selected={v === active}
              className={`ui-combobox-option${v === active ? ' active' : ''}${v === value ? ' selected' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => select(v)}
            >
              {l}
            </li>
          ))}
          {!filtered.length ? (
            <li className="ui-combobox-empty" role="option" aria-selected="false" aria-disabled="true">
              No matches.
            </li>
          ) : null}
        </ul>
      </Popover>
    </div>
  );
}
