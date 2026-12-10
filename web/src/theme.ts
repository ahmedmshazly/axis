// Theme resolution for the website (Phase 4).
// Same contract as the core app's src/theme.mjs (D-18): the stored value in
// localStorage['axis.theme'] is the source of truth; 'system' resolves
// against prefers-color-scheme; anything invalid/missing falls back to light,
// the product default (D-129), matching the core app's src/theme.mjs.
// Duplicated here as a small pure function (not imported from src/theme.mjs)
// so the web app's TypeScript program stays self-contained; the shared
// surfaces under D-22 remain tokens.css + components/ui.
export const THEME_KEY = 'axis.theme';
export const THEMES = ['dark', 'light', 'system'] as const;
export type StoredTheme = (typeof THEMES)[number];

export function resolveTheme(stored: string | null, prefersLight: boolean): 'dark' | 'light' {
  if (stored === 'light') return 'light';
  if (stored === 'dark') return 'dark';
  if (stored === 'system') return prefersLight ? 'light' : 'dark';
  return 'light';
}

export function isValidTheme(value: string): value is StoredTheme {
  return (THEMES as readonly string[]).includes(value);
}
