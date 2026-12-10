// Colour for the art system. One place, because a mark that drifts from the
// page is the fastest way to look careless.
//
// Inline art (anything the site renders inside a page) uses CSS custom
// properties, so it follows the light and dark themes with no extra work.
// Static files (the mark SVG, the favicon, social cards) cannot read a custom
// property, so STATIC holds the resolved values, mirrored from
// src/styles/tokens.css. render.mjs compares the two before it writes a file
// and refuses if they disagree, so this table cannot quietly go stale.

export const CSS = {
  paper: 'var(--bg)',
  card: 'var(--card)',
  lane: 'var(--lane)',
  ink: 'var(--text)',
  muted: 'var(--muted)',
  faint: 'var(--faint)',
  line: 'var(--line)',
  border: 'var(--border)',
  borderStrong: 'var(--border-strong)',
  accent: 'var(--accent)',
  accentInk: 'var(--accent-ink)',
  accentSoft: 'var(--accent-soft)',
  q1: 'var(--q1)',
  q2: 'var(--q2)',
  q3: 'var(--q3)',
  q4: 'var(--q4)',
};

export const STATIC = {
  light: {
    paper: '#f4f3ed',
    card: '#ffffff',
    lane: '#e4e6da',
    ink: '#20342d',
    muted: '#51675e',
    faint: '#55685e',
    line: '#d9e1d7',
    border: '#c5d3c8',
    borderStrong: '#7d8f83',
    accent: '#0f6f52',
    accentInk: '#ffffff',
    accentSoft: '#d8eee4',
    q1: '#9c4238',
    q2: '#286e53',
    q3: '#86611d',
    q4: '#5d627d',
  },
  dark: {
    paper: '#111716',
    card: '#202c27',
    lane: '#141d19',
    ink: '#e8efeb',
    muted: '#a7b8ae',
    faint: '#93a89c',
    line: '#293831',
    border: '#34443c',
    borderStrong: '#5c7a6c',
    accent: '#8adbc3',
    accentInk: '#10251e',
    accentSoft: '#263f35',
    q1: '#f2a696',
    q2: '#9cd9ba',
    q3: '#e4c180',
    q4: '#b3b9ca',
  },
};

/** Palette for one rendering: 'css' follows the page theme, 'light'/'dark' resolve. */
export function palette(mode = 'css') {
  if (mode === 'css') return CSS;
  const p = STATIC[mode];
  if (!p) throw new Error(`art: unknown palette mode ${mode}`);
  return p;
}
