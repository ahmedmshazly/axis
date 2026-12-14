// Colour for the art system — mirrored strictly from src/styles/tokens.css (Axis 2.5 High-Contrast Studio).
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
    paper: '#f4f6f9',
    card: '#ffffff',
    lane: '#eaeff6',
    ink: '#090d14',
    muted: '#243040',
    faint: '#334154',
    line: '#cfd8e3',
    border: '#b8c5d4',
    borderStrong: '#495a70',
    accent: '#085c51',
    accentInk: '#ffffff',
    accentSoft: '#d7f2ec',
    ember: '#b33219',
    shell: '#eaedf2',
    q1: '#9a2410',
    q2: '#085c51',
    q3: '#6e4200',
    q4: '#44337a',
  },
  dark: {
    paper: '#060a0f',
    card: '#131e2c',
    lane: '#0b121c',
    ink: '#f8fafc',
    muted: '#d2deec',
    faint: '#b4c6dc',
    line: '#243347',
    border: '#33465c',
    borderStrong: '#849ebb',
    accent: '#6ce8d6',
    accentInk: '#041916',
    accentSoft: '#103230',
    ember: '#ffa685',
    shell: '#0a1018',
    q1: '#ffb8a1',
    q2: '#7ceee0',
    q3: '#ffd77a',
    q4: '#dccbfd',
  },
};

/** Palette for one rendering: 'css' follows the page theme, 'light'/'dark' resolve. */
export function palette(mode = 'css') {
  if (mode === 'css') return CSS;
  const p = STATIC[mode];
  if (!p) throw new Error(`art: unknown palette mode ${mode}`);
  return p;
}
