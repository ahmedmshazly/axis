// Colour for the art system — mirrored strictly from src/styles/tokens.css (Verdant Pack 01 + 08).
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
    paper: '#f4f1e9',
    card: '#fffdfa',
    lane: '#edefe6',
    ink: '#182b25',
    muted: '#4d5f57',
    faint: '#50625a',
    line: '#e4e2d8',
    border: '#dddcd4',
    borderStrong: '#829187',
    accent: '#17634c',
    accentInk: '#ffffff',
    accentSoft: '#ddeee5',
    ember: '#f47838',
    shell: '#0b3028',
    q1: '#963b20',
    q2: '#245c40',
    q3: '#76521a',
    q4: '#624b79',
  },
  dark: {
    paper: '#0b211c',
    card: '#1b3d33',
    lane: '#102b24',
    ink: '#f9f5ec',
    muted: '#c2d3c8',
    faint: '#b6cabd',
    line: '#234036',
    border: '#335246',
    borderStrong: '#739081',
    accent: '#c3e1c5',
    accentInk: '#0b3028',
    accentSoft: '#214a3b',
    ember: '#ffaa70',
    shell: '#071a16',
    q1: '#ffb99a',
    q2: '#bde2b8',
    q3: '#f8d996',
    q4: '#d9c4f1',
  },
};

/** Palette for one rendering: 'css' follows the page theme, 'light'/'dark' resolve. */
export function palette(mode = 'css') {
  if (mode === 'css') return CSS;
  const p = STATIC[mode];
  if (!p) throw new Error(`art: unknown palette mode ${mode}`);
  return p;
}
