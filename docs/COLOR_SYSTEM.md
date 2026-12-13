# Colour and surface system

Operation Direction, Part 09 (12 December 2026). Implemented shared palette checkpoint; real-route accessibility and runtime acceptance remain open. The source of truth is `src/styles/tokens.css`. The following roles refine, not replace, Axis's existing cream/olive/green identity. No new hue family, product meaning, marketing layout, or brand asset is authorised by this document.

## Surface hierarchy

| Role | Light | Dark | Use |
|---|---|---|---|
| `--bg` | #f4f3ed | #111716 | paper / application ground |
| `--sidebar` | #ffffff | #151d1a | persistent navigation, popovers |
| `--surface` | #f9faf5 | #19231f | panels / controls |
| `--surface2` | #e2eae1 | #23312b | nested regions / interaction hover |
| `--card` | #ffffff | #202c27 | work objects / raised editorial plane |
| `--lane` | #e4e6da | #141d19 | working columns |
| `--accent-soft` | #d8eee4 | #263f35 | selected / active tint |

These seven values are unchanged. Do not communicate elevation only through tiny changes in luminance: cards have spacing and borders, lanes have named headers, and selected navigation has an edge, weight and semantic current-page state. Keep surfaces static; reserve accent for actions and selection. No additional shadows or gradients. Do not force every card, divider or decorative edge to 3:1; use the stronger role for edges needed to identify a control or state. No claim that every current boundary is decorative: audit the actual screen in its owning part.

## Reading and controls

| Role | Light | Dark | Contract |
|---|---|---|---|
| `--text` | #20342d | #e8efeb | primary text; neutral project metrics |
| `--muted` | #51675e | #a7b8ae | secondary text |
| `--faint` | #55685e | #93a89c | still-readable metadata, not disabled text |
| `--placeholder` | #51675e | alias faint | placeholder, fully opaque |
| `--accent` | #0f6f52 | #8adbc3 | action and link |
| `--accent-ink` | #fff | #10251e | text on accent |
| `--control-edge` | #698071 | #829c8d | required input/button outlines, switch off thumb and track |
| `--focus` | alias accent | alias accent | shared focus indicator; fixes previously undefined token |
| `--border-strong` | #7d8f83 | #5c7a6c | intermediate decorative edge / scrollbar, not a guaranteed control boundary |
| `--line` / `--border` | existing | existing | structural rules / separators |

Status success, danger, warning and info remain the existing semantic tokens. Use them with explicit status words, not instead of words. Disabled controls are a separate interaction state; opacity on enabled text is not a way to produce tertiary ink. Do not place text on arbitrary tinted surfaces without measuring actual foreground/background combinations. All text sampled in the supplied role matrix is held to 4.5:1, irrespective of size. The tested graphical roles are held to 3:1. WCAG AA conformance requires considerably more than these checks. Dark faint on accent-soft is 4.51:1 in the browser sample; do not apply further transparency or lighten that surface without checking contrast again. For new UI on this tint, prefer muted/text when possible.

## Editorial aliases

The website inherits the same tokens; `--ed-*` remains an API for the existing editorial stylesheet. `--editorial-ink` retains the existing light ink mixture (84% text with black), dark primary ink; `--editorial-soft` and `--editorial-faint` resolve to muted and faint. `--editorial-lift` resolves to card in both themes: dark no longer mixes the background with 28% white. Editorial decorative rules retain their established mixtures. `--ed-control-edge` is used for demo capture/select and the menu button; a decorative rule cannot double as a required input edge. The existing accent-hover/solid-button colour direction is retained. This is a shared palette correction only; site screen markup and layout approval at Part 61 are untouched.

## Priority and identity

The four priority colours and unassigned colour retain their original base values. Their named labels remain Do now, Plan, Simplify, Reconsider. Board priority text uses a text-directed 86/14 sRGB mix of the priority role and primary text (with raw colour fallback); the tile line/edge retains base hue. This fixes the light Simplify and unassigned text failures on dense surfaces. Use neutral primary ink for project numeric progress text; project colour remains in the glyph, progress fill and other graphical applications. No persistence or schema changes. Six project families and all deep/mid/soft identity tones retain their prior values and documented 100/88/76% mixing rule in OKLab. The glyph plus name, rather than hue or tone alone, provides identification. Tone similarity is intentional; do not use tone as an independent status code. Part 11 reviews actual recognisability, including colour-vision limitations; no simulated diagnosis or discrimination experiment is claimed here.

## Print and verification

The original dark-theme selector was more specific than the print :root block. Print now matches that specificity and resets changed palette roles, light shadows and scrim; both starting themes resolve to the light palette, including the white sidebar. Print layout is not changed; actual print rendering remains a later verification item. Shared art palette values did not change, so no asset regeneration is required; static art check confirms consistency within its existing five figure exemptions.

Run `node --test tests/palette-contract.test.mjs` for dependency-free role checks, `npm run check` and `(cd web && npm run check)` for source and art checks. Browser comparison: `python evidence/operation-direction/part-009/capture-palette.py /path/to/extracted-part-08` (Python Playwright and Chromium, executable path as in script). It measures resolved CSS colours converted to opaque sRGB pixels using a 1px canvas, not anti-aliased glyph pixels; ratios use unrounded WCAG luminance math. `contrast-matrix.csv` records 253 pairs per theme per version; includes 7 surfaces, 18 identity tones, priorities, status, control/focus and editorial/button combinations. `specimen-results.json` contains print and overflow assertions. The earlier package is immutable. Actual application and website, full axe, actual controls and ancestor opacity, overlay/tinted states, keyboard flows, assistive technology, forced-colour modes, colour-vision differentiation and live origin remain subject to subsequent screen reviews and Parts 92–95/97. The 506 passing revised pairs are not 506 audited screen elements and do not imply full WCAG AA acceptance.
