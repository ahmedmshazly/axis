// Hand-built ComboBox (Slice 8, D-26 — Radix ships none). Filter-as-you-
// type input + listbox in a Radix Popover shell (the popup shell only;
// filtering, active-descendant management and the keyboard model are Axis
// code, per the spike).
//
// Contract (spike §3/§5): `role="combobox"` + `aria-expanded` +
// `aria-controls` + `aria-activedescendant`; Arrow/Enter/Esc; Esc and blur
// revert to the selected value's label instead of keeping unmatched text.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Popover } from './Popover.js';
import { activeOption, exactOption } from './control-utils.mjs';

export interface ComboBoxProps {
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<readonly [string, string]>;
  /** Accessible name for the input (set by `Field` via cloneElement). */
  'aria-label'?: string;
  ariaLabel?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  placeholder?: string;
  disabled?: boolean;
}

export function ComboBox({ value, onChange, options, placeholder, disabled, ...rest }: ComboBoxProps) {
  const label = rest['aria-label'] ?? rest.ariaLabel;
  const listboxId = `combobox-list-${useId()}`;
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
    setActive((a) => activeOption(filtered, a, value));
  }, [open, filtered, value]);

  useEffect(() => {
    if (open && active !== null) document.getElementById(`${listboxId}-option-${active}`)?.scrollIntoView({block: 'nearest'});
  }, [open, active, listboxId]);

  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);

  const select = (v: string) => {
    setText(options.find(([id]) => id === v)?.[1] ?? selectedLabel);
    if (v !== value) onChange(v);
    setOpen(false);
    setActive(null);
    inputRef.current?.focus();
  };

  const revert = () => {
    setText(selectedLabel);
    setOpen(false);
    setActive(null);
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
              aria-controls={open ? listboxId : undefined}
              aria-invalid={rest['aria-invalid']}
              aria-describedby={rest['aria-describedby']}
              aria-activedescendant={open && active !== null && activeIndex >= 0 ? `${listboxId}-option-${active}` : undefined}
              aria-autocomplete="list"
              disabled={disabled}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setText(e.target.value);
                setOpen(true);
              }}
              onBlur={() => {
                const match = exactOption(options, text, value);
                if (match !== null && match !== value) onChange(match);
                setText(match === null ? selectedLabel : options.find(([id]) => id === match)?.[1] ?? selectedLabel);
                setOpen(false);
                setActive(null);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  if (!open) setOpen(true);
                  else moveActive(1);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  if (!open) {setOpen(true); setActive(filtered.at(-1)?.[0] ?? null);}
                  else moveActive(-1);
                } else if (e.key === 'Enter' && open) {
                  e.preventDefault();
                  if (active !== null && activeIndex >= 0) select(active);
                  else if (filtered.length === 1) select(filtered[0][0]);
                } else if (e.key === 'Escape' && open) {
                  e.preventDefault();
                  e.stopPropagation();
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
