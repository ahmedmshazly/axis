// The detail filters, opened from the bar rather than living beside it: one row
// per question, the question written on the row, no word in two rows, and the
// count narrowing live at the foot with no Apply (docs/FILTERS.md §3).
//
// It is NOT a side panel. He said he does not want a drawer anywhere, and a
// filter drawer would be the same shape of mistake: this opens under the
// controls that opened it, in the flow of the page.
import { useState } from 'react';
import { Icon } from '../../components/icons.js';
import { Button } from '../../components/ui/index.js';
import type { FilterState } from './filter-types.js';
import { resolveAsk } from '../../state/filter-state.mjs';

interface Row {
  key: keyof FilterState;
  question: string;
  options: Array<readonly [string, string]>;
}

// One row per question. "Whose move" is the lane, which already answers who
// does the work, so there is no separate actor row (docs/FILTERS.md §3.1).
export const ROWS: Row[] = [
  { key: 'turn', question: 'Whose move', options: [['me', 'Mine'], ['agent', 'Agent'], ['outside', 'Outside'], ['unassigned', 'Unassigned'], ['blocked', 'Blocked'], ['check', 'To check']] },
  { key: 'oversight', question: 'How it is watched', options: [['watched', 'Watched'], ['gated', 'Gated'], ['alone', 'Alone']] },
  { key: 'gate', question: 'What needs you first', options: [['money', 'Money'], ['people', 'Real people'], ['send', 'Sending'], ['account', 'Account'], ['safety', 'Safety']] },
  { key: 'status', question: 'Status', options: [['todo', 'To do'], ['progress', 'In progress'], ['waiting', 'Waiting'], ['backlog', 'Backlog'], ['done', 'Done']] },
  { key: 'date', question: 'Dates', options: [['overdue', 'Overdue'], ['today', 'Today'], ['week', 'This week'], ['none', 'No date'], ['any', 'Any date']] },
  { key: 'flag', question: 'What else it carries', options: [['pinned', 'Pinned'], ['checklist', 'Checklist'], ['links', 'Links'], ['recurring', 'Repeats'], ['no-goal', 'No goal'], ['inbox', 'Inbox']] },
];

export function FilterPanelToggle({ open, onToggleOpen, openCount }: { open: boolean; onToggleOpen: () => void; openCount: number }) {
  return (
    <button type="button" className="button subtle filter-panel-toggle" aria-expanded={open} onClick={onToggleOpen}>
      {openCount ? `More filters · ${openCount} on` : 'More filters'}
    </button>
  );
}

export function FilterPanel({
  state,
  count,
  onToggle,
  onClearAll,
  openCount,
  projects = [],
  onAsk,
  mine,
}: {
  state: FilterState;
  count: number;
  onToggle: (key: keyof FilterState, value: string) => void;
  onClearAll: () => void;
  openCount: number;
  projects?: Array<{ id: string; name: string }>;
  onAsk?: (filters: { turn: string[]; status: string[]; date: string[]; flag: string[]; project: string }) => void;
  /** How many of the counted tasks are his to move, so the sidebar badge and
   * this foot cannot look like two answers to the same question. */
  mine?: number;
}) {
  const [openRows, setOpenRows] = useState<string[]>([]);
  const [ask, setAsk] = useState('');
  const [answer, setAnswer] = useState<null | { understood: boolean; unknown: string[]; ambiguous: Array<{ word: string; options: Array<{ id: string; label: string }> }> }>(null);
  const isOn = (key: keyof FilterState, value: string) => Array.isArray(state[key]) && (state[key] as string[]).includes(value);
  return (
    <section className="filter-panel-body" aria-label="More filters">
          {ROWS.map((row) => {
            const selected = (state[row.key] as string[] | undefined) ?? [];
            const isOpen = selected.length > 0 || openRows.includes(String(row.key));
            return (
            <div className={`filter-row${isOpen ? ' is-open' : ''}`} key={String(row.key)}>
              <button
                type="button"
                className="filter-row-question"
                aria-expanded={isOpen}
                onClick={() => setOpenRows((prev) => (prev.includes(String(row.key)) ? prev.filter((k) => k !== String(row.key)) : [...prev, String(row.key)]))}
              >
                {row.question}
                {selected.length ? <span className="filter-row-count">{` · ${selected.length}`}</span> : null}
              </button>
              {isOpen ? (
              <span className="filter-row-chips">
                {row.options.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`filter-chip${isOn(row.key, value) ? ' is-on' : ''}`}
                    aria-pressed={isOn(row.key, value)}
                    onClick={() => onToggle(row.key, value)}
                  >
                    {label}
                  </button>
                ))}
              </span>
              ) : null}
            </div>
            );
          })}
          <div className="filter-row filter-ask">
            <span className="filter-row-question">Ask for a slice</span>
            <span className="filter-row-chips">
              <input
                type="text"
                className="owner-add-name"
                aria-label="Ask for a slice of the board"
                placeholder="what is waiting on me"
                value={ask}
                onChange={(e) => {
                  setAsk(e.target.value);
                  setAnswer(null);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  const r = resolveAsk(ask, { projects });
                  setAnswer({ understood: r.understood, unknown: r.unknown, ambiguous: r.ambiguous });
                  if (r.understood && !r.ambiguous.length && onAsk) onAsk(r.filters as { turn: string[]; status: string[]; date: string[]; flag: string[]; project: string });
                }}
              />
            </span>
          </div>
          {answer && !answer.understood ? (
            <p className="filter-ask-refusal" role="status">
              {`I did not understand ${answer.unknown.length ? answer.unknown.map((w) => `"${w}"`).join(', ') : 'that'}. Nothing was filtered. Try words like "waiting", "overdue", "mine", "Muse", "pinned", or a project name.`}
            </p>
          ) : null}
          {answer && answer.ambiguous.length ? (
            <p className="filter-ask-refusal" role="status">
              {`"${answer.ambiguous[0].word}" could be more than one thing: ${answer.ambiguous[0].options.map((o) => o.label).join(', ')}. Say which one and I will narrow it.`}
            </p>
          ) : null}
          <div className="filter-panel-foot">
            <span className="muted">
              {`${count === 1 ? '1 task' : `${count} tasks`} on the board`}
              {typeof mine === 'number' ? ` · ${mine} ${mine === 1 ? 'is' : 'are'} yours to move` : ''}
            </span>
            {openCount ? (
              <Button className="text-button" onClick={onClearAll}>
                Clear the {openCount === 1 ? 'filter' : `${openCount} filters`}
              </Button>
            ) : null}
          </div>
    </section>
  );
}

/** The chips the bar shows while anything is on, each removable on its own. */
export function FilterChips({ chips, onRemove }: { chips: Array<{ key: string; value: string; label: string; verb: string }>; onRemove: (key: string, value: string) => void }) {
  if (!chips.length) return null;
  return (
    <div className="filter-chips" aria-label="Filters in use">
      {chips.map((c) => (
        <span className="filter-chip is-on" key={`${c.key}:${c.value}`}>
          <span className="muted">{c.verb}</span> {c.label}
          <button type="button" className="owner-remove" aria-label={`Remove the ${c.label} filter`} onClick={() => onRemove(c.key, c.value)}>
            <Icon name="x" size={11} />
          </button>
        </span>
      ))}
    </div>
  );
}
