// Hand-built sortable table (Slice 8, D-26 — Radix ships none). Native
// `<table>` semantics, sortable column buttons, `aria-sort` on the `<th>`.
// Comparator is `defaultCompare` (plain `<`, same as the spike, so orders
// match the spike's evidence). Horizontal scroll on narrow screens stays
// inside the table's card, with a visible scroll affordance (the wrapper
// scrolls; the design-system rule, §3).
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { defaultCompare } from './table-utils.mjs';
import { sortRows } from './control-utils.mjs';

export interface TableColumn<T> {
  key: string;
  label: string;
  sortable?: boolean;
  getValue: (row: T) => string | number | null;
  render?: (row: T) => ReactNode;
}

export interface SortableTableProps<T> {
  caption: string;
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
}

export function SortableTable<T>({ caption, columns, rows, rowKey }: SortableTableProps<T>) {
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    return sortRows(rows, col.getValue, defaultCompare, sort.dir);
  }, [rows, columns, sort]);

  const toggle = (key: string) => {
    setSort((s) => {
      if (s?.key === key) return s.dir === 'asc' ? { key, dir: 'desc' } : null;
      return { key, dir: 'asc' };
    });
  };

  return (
    <div className="ui-table-wrap" role="region" aria-label={caption} tabIndex={0}>
      <table className="ui-table">
        <caption className="ui-visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {columns.map((col) => {
              const active = sort?.key === col.key;
              const ariaSort = !col.sortable || !active ? undefined : sort.dir === 'asc' ? 'ascending' : 'descending';
              return (
                <th key={col.key} scope="col" aria-sort={ariaSort as 'none' | 'ascending' | 'descending' | undefined}>
                  {col.sortable ? (
                    <button type="button" className="ui-table-sort" onClick={() => toggle(col.key)}>
                      {col.label}
                      <span aria-hidden="true">{active ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : ' ↕'}</span>
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {!sorted.length ? <tr><td colSpan={columns.length} className="ui-table-empty">No records.</td></tr> : null}
          {sorted.map((row: T) => (
            <tr key={rowKey(row)}>
              {columns.map((col) => (
                <td key={col.key}>{col.render ? col.render(row) : String(col.getValue(row) ?? '')}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
