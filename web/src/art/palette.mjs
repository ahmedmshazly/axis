// Colour for the art system — mirrored strictly from src/styles/tokens.css (Axis 2.0 Mineral Calm).
// render.mjs compares STATIC against tokens.css before writing any file and refuses if they drift.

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
  ember: 'var(--ember)',
  shell: 'var(--shell)',
  q1: 'var(--q1)',
  q2: 'var(--q2)',
  q3: 'var(--q3)',
  q4: 'var(--q4)',
};

export const STATIC = {
  light: {
    paper: '#f6f7f9',
    card: '#ffffff',
    lane: '#eff2f6',
    ink: '#0f1722',
    muted: '#3f4e61',
    faint: '#4c5b6e',
    line: '#e4e9ef',
    border: '#dce2e9',
    borderStrong: '#7b8a9b',
    accent: '#0d685c',
    accentInk: '#ffffff',
    accentSoft: '#dff1ee',
    ember: '#c44a21',
    shell: '#eef1f4',
    q1: '#a4341c',
    q2: '#0d685c',
    q3: '#7d4e08',
    q4: '#51447b',
  },
  dark: {
    paper: '#0b1015',
    card: '#17212c',
    lane: '#0f1720',
    ink: '#eef3f8',
    muted: '#b8c7d8',
    faint: '#a2b4c8',
    line: '#1d2a38',
    border: '#263545',
    borderStrong: '#677d94',
    accent: '#67dbc9',
    accentInk: '#06211d',
    accentSoft: '#133432',
    ember: '#ff9d78',
    shell: '#0f161e',
    q1: '#ffb399',
    q2: '#7ce2d1',
    q3: '#f7cf7c',
    q4: '#d3c2f7',
  },
};

/** Palette for one rendering: 'css' follows the page theme, 'light'/'dark' resolve. */
export function palette(mode = 'css') {
  if (mode === 'css') return CSS;
  const p = STATIC[mode];
  if (!p) throw new Error(`art: unknown palette mode ${mode}`);
  return p;
}
