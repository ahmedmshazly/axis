// Hand-built DatePicker / calendar (Slice 8, D-26 — Radix ships none).
// Text input + Popover calendar. Month/day names come from
// `Intl.DateTimeFormat` (zero bundle cost) with `numberingSystem: 'latn'`
// (Western Arabic numerals, DESIGN_SYSTEM.md §1.3) even for `ar-EG`.
//
// Contract (DESIGN_SYSTEM.md §3.23, spike §3/§5):
// - Typed dates echo as `YYYY-MM-DD`; an impossible date (`2026-02-30`)
//   is rejected with an inline `role="alert"` error that keeps the user's
//   input — never silently cleared.
// - Grid: `role="grid"` / `row` / `gridcell`, roving tabindex, Arrow keys
//   move by day/week with month rollover (RTL-aware: ArrowRight moves -1
//   day in RTL), Enter selects, Esc closes, `aria-selected` on the picked
//   day, today marked with `aria-current="date"`.
import { useEffect, useMemo, useRef, useState } from 'react';
import { addMonths, buildMonthGrid, daysInMonth, formatDateISO, parseStrictDate } from './date-utils.mjs';
import { Popover } from './Popover.js';
import { Icon } from '../icons.js';

export interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  /** Accessible name for the text input (set by `Field` via cloneElement). */
  'aria-label'?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

function localTodayISO() {
  const d = new Date();
  return formatDateISO(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function DatePicker({ value, onChange, disabled, ...rest }: DatePickerProps) {
  const label = rest['aria-label'] ?? rest.ariaLabel;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const gridRef = useRef<HTMLTableElement | null>(null);
  const [text, setText] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const today = localTodayISO();
  const parsed = parseStrictDate(value);
  const [view, setView] = useState(() => {
    const now = new Date();
    return { year: parsed?.year ?? now.getFullYear(), month: parsed?.month ?? now.getMonth() + 1 };
  });
  const [focusedDay, setFocusedDay] = useState<string | null>(null);

  // Keep the typed text in sync when the value changes from outside
  // (e.g. the drawer patches the task).
  useEffect(() => setText(value), [value]);

  const locale = typeof document !== 'undefined' ? document.documentElement.lang || 'en' : 'en';
  const rtl = typeof document !== 'undefined' ? document.documentElement.dir === 'rtl' : false;
  const monthName = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', numberingSystem: 'latn' }).format(
        new Date(Date.UTC(view.year, view.month - 1, 1)),
      ),
    [locale, view],
  );
  const weekdayNames = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { weekday: 'narrow', numberingSystem: 'latn' });
    // 2026-12-06 is a Sunday; the next 7 days give Sun..Sat.
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2026, 11, 6 + i))));
  }, [locale]);
  const fullDate = (iso: string) => {
    const p = parseStrictDate(iso);
    if (!p) return iso;
    return new Intl.DateTimeFormat(locale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', numberingSystem: 'latn' }).format(
      new Date(Date.UTC(p.year, p.month - 1, p.day)),
    );
  };

  const weeks = useMemo(() => buildMonthGrid(view.year, view.month), [view]);
  const inViewMonth = view.year === Number(today.slice(0, 4)) && view.month === Number(today.slice(5, 7));
  const activeDay = focusedDay || value || (inViewMonth ? today : null) || weeks.flat().find((c) => c)?.date || null;

  const commitText = (next: string) => {
    if (next === '') {
      setError(null);
      onChange('');
      return;
    }
    const p = parseStrictDate(next);
    if (!p) {
      setError(`Invalid date "${next}" — use YYYY-MM-DD with a real calendar date.`);
      return;
    }
    setError(null);
    onChange(next);
  };

  const openCalendar = () => {
    const p = parseStrictDate(value);
    const now = new Date();
    setView({ year: p?.year ?? now.getFullYear(), month: p?.month ?? now.getMonth() + 1 });
    setFocusedDay(value || today);
    setOpen(true);
  };

  // When the calendar opens, focus the active day so arrow keys work at once.
  // Deferred a frame: Radix Presence mounts the popover content in an
  // effect after `open` flips, so the grid does not exist yet when this
  // effect first runs.
  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      (gridRef.current?.querySelector('[data-active-day="true"]') as HTMLElement | null)?.focus?.();
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const moveFocus = (iso: string, deltaDays: number) => {
    const p = parseStrictDate(iso);
    if (!p) return;
    const d = new Date(Date.UTC(p.year, p.month - 1, p.day + deltaDays));
    const next = formatDateISO(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    const np = parseStrictDate(next);
    if (!np) return;
    if (np.year !== view.year || np.month !== view.month) setView({ year: np.year, month: np.month });
    setFocusedDay(next);
    requestAnimationFrame(() => {
      (gridRef.current?.querySelector(`[data-day="${next}"]`) as HTMLElement | null)?.focus?.();
    });
  };

  const selectDay = (iso: string) => {
    setError(null);
    setText(iso);
    onChange(iso);
    setOpen(false);
    inputRef.current?.focus();
  };

  const errorId = 'datepicker-error';
  return (
    <div className="ui-datepicker">
      <div className="ui-datepicker-row">
        <input
          ref={inputRef}
          type="text"
          value={text}
          placeholder="YYYY-MM-DD"
          autoComplete="off"
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          disabled={disabled}
          onChange={(e) => {
            const v = e.target.value;
            setText(v);
            if (error && parseStrictDate(v)) setError(null);
          }}
          onBlur={() => {
            if (text !== value) commitText(text);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitText(text);
            }
            if (e.key === 'ArrowDown' && !open) {
              e.preventDefault();
              openCalendar();
            }
          }}
        />
        <Popover
        open={open}
        onOpenChange={(o) => (o ? openCalendar() : setOpen(false))}
        mode="trigger"
        anchor={
          <button type="button" className="icon-button" aria-label={label ? `Choose ${label.toLowerCase()}` : 'Choose date'}>
            <Icon name="calendar" />
          </button>
        }
      >
        <div className="ui-calendar">
          <div className="ui-calendar-head">
            <button type="button" className="icon-button" aria-label="Previous month" onClick={() => setView((v) => addMonths(v.year, v.month, -1))}>
              <Icon name="back" />
            </button>
            <strong aria-live="polite">{monthName}</strong>
            <button type="button" className="icon-button" aria-label="Next month" onClick={() => setView((v) => addMonths(v.year, v.month, 1))}>
              <Icon name="arrow" />
            </button>
          </div>
          <table className="ui-calendar-grid" role="grid" ref={gridRef}>
            <thead>
              <tr>
                {weekdayNames.map((w, i) => (
                  <th key={i} scope="col" aria-label={w}>
                    {w}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week, wi) => (
                <tr key={wi} role="row">
                  {week.map((cell, ci) =>
                    cell ? (
                      <td key={ci} role="gridcell">
                        <button
                          type="button"
                          data-day={cell.date}
                          data-active-day={cell.date === activeDay ? 'true' : undefined}
                          tabIndex={cell.date === activeDay ? 0 : -1}
                          aria-label={fullDate(cell.date)}
                          aria-selected={cell.date === value ? 'true' : 'false'}
                          aria-current={cell.date === today ? 'date' : undefined}
                          className={`ui-calendar-day${cell.date === value ? ' selected' : ''}${cell.date === today ? ' today' : ''}`}
                          onClick={() => selectDay(cell.date)}
                          onFocus={() => setFocusedDay(cell.date)}
                          onKeyDown={(e) => {
                            const dir = rtl ? -1 : 1;
                            if (e.key === 'ArrowRight') {
                              e.preventDefault();
                              moveFocus(cell.date, dir);
                            } else if (e.key === 'ArrowLeft') {
                              e.preventDefault();
                              moveFocus(cell.date, -dir);
                            } else if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              moveFocus(cell.date, 7);
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              moveFocus(cell.date, -7);
                            } else if (e.key === 'PageDown') {
                              e.preventDefault();
                              setView((v) => addMonths(v.year, v.month, 1));
                              setFocusedDay((f) => {
                                const n = addMonths(view.year, view.month, 1);
                                const day = f ? Number(f.slice(8, 10)) : 1;
                                return formatDateISO(n.year, n.month, Math.min(day, daysInMonth(n.year, n.month)));
                              });
                            } else if (e.key === 'PageUp') {
                              e.preventDefault();
                              setView((v) => addMonths(v.year, v.month, -1));
                              setFocusedDay((f) => {
                                const n = addMonths(view.year, view.month, -1);
                                const day = f ? Number(f.slice(8, 10)) : 1;
                                return formatDateISO(n.year, n.month, Math.min(day, daysInMonth(n.year, n.month)));
                              });
                            } else if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              selectDay(cell.date);
                            }
                          }}
                        >
                          {cell.day}
                        </button>
                      </td>
                    ) : (
                      <td key={ci} role="gridcell" />
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Popover>
      </div>
      {error ? (
        <span className="error-text" role="alert" id={errorId}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
