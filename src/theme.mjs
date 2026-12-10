// Theme + reduced-motion preference logic (Slice 14). Pure functions only —
// no DOM access here, so the unit tests can import this module directly.
// The stored value is the source of truth (`localStorage['axis.theme']`,
// D-18: local-only, no account persistence); the *resolved* value is what
// gets written to `document.documentElement.dataset.theme` (the stylesheet
// only knows `light` and `dark` — 'system' must never be written to the
// dataset unresolved. Light is the product default (D-129): a fresh install
// opens light, and dark is the opt-in.
export const THEME_KEY = 'axis.theme';
export const MOTION_KEY = 'axis.motion';
export const THEMES = ['dark', 'light', 'system'];
export const DENSITIES = ['normal', 'compact'];

/** Stored theme value → effective theme. Invalid/missing stored values fall back to light (the product default, D-129). */
export function resolveTheme(stored, prefersLight) {
  if (stored === 'light') return 'light';
  if (stored === 'dark') return 'dark';
  if (stored === 'system') return prefersLight ? 'light' : 'dark';
  return 'light';
}

export function isValidTheme(value) {
  return THEMES.includes(value);
}

/** Stored motion value → whether the in-app reduced-motion toggle is on. Anything else means "follow the OS" (the CSS media query handles that side). */
export function isReducedMotionStored(stored) {
  return stored === 'reduced';
}
