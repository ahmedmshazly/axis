import { COPY } from '../copy.mjs';
// View helpers carried over from `src/app.mjs` unchanged (same output,
// same edge cases). They are pure functions over the domain, so they live
// outside the provider; every feature module imports them from here.
import { QUADRANTS, STATUSES, today } from '../domain.mjs';

export const pretty = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
// "1 section" / "2 sections" (F-10). The irregular form is the caller's
// job; the default plural is the singular + "s".
export const pluralize = (n: number, one: string, many?: string) => (n === 1 ? one : many ?? `${one}s`);
export const statusLabel = (s: string) => STATUSES.find((x) => x[0] === s)?.[1] || s;
export const labelQ = (q: string) => QUADRANTS.find((x) => x[0] === q)?.[1];
export const dateLabel = (d: string) =>
  !d ? '' : d === today() ? 'Today' : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));

// Slice 13 (§3.37 / EXPERIENCE_AUDIT.md §4): an archived item shows WHEN it
// was archived. `archivedAt` is a full ISO timestamp; the display is the
// calendar date in UTC ("Dec 1, 2026"). Null/invalid input renders '' — the
// caller decides what "no date recorded" looks like (projects carry no
// archived-at in the schema, so Archive renders "Not recorded" for them
// rather than inventing a date from `updatedAt`).
export const archivedLabel = (iso: string | null | undefined) => {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(ms));
};

export const boolOpts: ReadonlyArray<readonly [string, string]> = [
  ['', COPY.filter.notSet],
  ['true', 'Yes'],
  ['false', 'No'],
];
export const boolVal = (v: boolean | null) => (v == null ? '' : String(v));
export const parseBool = (v: string) => (v === '' ? null : v === 'true');
