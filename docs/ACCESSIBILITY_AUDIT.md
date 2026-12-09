# Axis · Accessibility audit — 2026-12-09

Tool: axe-core 4.14.1, run by `scripts/audit-a11y.mjs` against the built
app in local Chromium (demo workspace). Command: `npm run build`, serve
`dist/` on http://127.0.0.1:4173, then `node scripts/audit-a11y.mjs`.

## Scope
9 views: board, matrix, projects, project page, task drawer, focus,
settings, capture modal (dark theme), board (light theme). Automated
axe-core only. This is **not** a full WCAG 2.2 AA conformance claim:
no manual screen-reader pass, no keyboard-only walkthrough beyond the
existing focus-trap code, and no RTL test were done in this slice.

## Result: 0 violations
Final run: 9 views, 0 violations of any impact, 0 page errors.

## What the first run found (13 violations) and the fixes
- **color-contrast, light theme only (9 nodes, serious):** the `--faint`
  token `#63776d` measured 4.01–4.3:1 on the light backgrounds (needs
  4.5:1). Darkened to `#55685e` (5.35:1 on the page, 5.0:1 on the
  sidebar). Dark theme `--faint` already passed at 5.84:1, unchanged.
- **label-content-name-mismatch, Search button (serious, all views):**
  the button's visible text is "Search Ctrl K" but its accessible name
  was "Search workspace". Fixed in two steps: the `kbd` hint is now
  `aria-hidden` and the accessible name is "Search Ctrl K"; the visible
  label also needed a real space between "Search" and the `kbd` — React
  renders them adjacently, so axe read the visible text as one token
  ("SearchCtrl K") and the name could never contain it.
- **landmark-unique (moderate, project + drawer views):** two `<aside>`
  landmarks (sidebar, project context) with no distinguishing label.
  Both now carry `aria-label`s ("Workspace navigation",
  "Project context").
- **aria-allowed-role (minor, drawer):** the task drawer was an
  `<aside role="dialog">`; `dialog` is not an allowed role for
  `<aside>`. It is now a `<div role="dialog">` (same styling and
  focus-trap behaviour).

## Still untested (honest limits)
- Screen-reader walkthrough (NVDA/VoiceOver), keyboard-only completion
  of every flow, zoom to 200%, reduced-motion preference beyond the
  existing media query, and RTL layout. The app has focus trapping in
  the drawer/modal, visible focus outlines, and `prefers-reduced-motion`
  handling in CSS, but none of those were formally verified here.
