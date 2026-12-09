// Pure calendar helpers for the hand-built DatePicker (Slice 8, D-26).
// No DOM, no React, no locale data: month/day names come from
// `Intl.DateTimeFormat` in the component (zero bundle cost). All dates are
// plain `YYYY-MM-DD` strings in the Axis schema; months here are 1-based.

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

// Strict `YYYY-MM-DD` parse: rejects malformed strings AND impossible
// calendar dates (`2026-02-30`, `2026-13-01`) instead of rolling them over
// the way `new Date(...)` does. Returns { year, month, day } or null.
export function parseStrictDate(value) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function formatDateISO(year, month, day) {
  const p = (n) => String(n).padStart(2, '0');
  return `${year}-${p(month)}-${p(day)}`;
}

export function addMonths(year, month, delta) {
  const total = year * 12 + (month - 1) + delta;
  const y = Math.floor(total / 12);
  return { year: y, month: total - y * 12 + 1 };
}

// Month grid: weeks of 7 cells, Sunday-first, leading/trailing cells null.
// Each in-month cell is { date: 'YYYY-MM-DD', day: number }.
export function buildMonthGrid(year, month) {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const count = daysInMonth(year, month);
  const cells = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let d = 1; d <= count; d += 1) cells.push({ date: formatDateISO(year, month, d), day: d });
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
