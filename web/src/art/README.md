# Art

Every drawn asset on the site. Nothing here is a stock image, a traced file or a
generated raster: it is geometry written by hand in these modules, then written
out as SVG by `render.mjs`.

## What is here

| Module | What it draws |
| --- | --- |
| `palette.mjs` | Colour. `CSS` gives custom properties so inline art follows the theme; `STATIC` gives the resolved light and dark values for files. |
| `svg.mjs` | The writer: elements, attributes, text, and the `font` shorthand fix (SVG does not accept the shorthand as an attribute, and a silent fall back to serif is the fastest way to make a drawing look cheap). |
| `random.mjs` | Seeded generators. Every cover and card is deterministic: same slug, same drawing, on every machine. |
| `mark.mjs` | The mark: bowl, stem, period. Two optical cuts, plus the tile for the tab. |
| `hero.mjs` | The home plate: the day as hairlines gathering to one point. |
| `sketch.mjs` | The drawing kit the figures are built from: panel, card, lane, check, arrow, label. |
| `diagrams.mjs` | The fifteen explanatory figures (twelve inherited, three state plates). |
| `state-diagrams.mjs` | Ten compact state drawings and the three new full plates. |
| `board-study.mjs` | Three-card Workflow excerpt using app project glyph geometry; candidate for website approval. |
| `sections.mjs` | The thirteen section marks, on a 24 grid at 24px. |
| `motifs.mjs` | The motif engine: eighteen small diagrams, each one an argument, varied by seed. |
| `covers.mjs` | Article covers, 800 by 600. |
| `og.mjs` | Social cards, 1200 by 630. |
| `plates.json` | The pieces on the writing index: slug, title, kind, plate numeral, motif. |
| `render.mjs` | Writes everything into `web/public/art`, checks the palette against `src/styles/tokens.css`, and rasterises the icons and cards when Chrome is available. |

## Using it

Inline, so the drawing follows the light and dark themes:

```tsx
import { markSvg } from './art/mark.mjs';
import { sectionMark } from './art/sections.mjs';
import { diagram } from './art/diagrams.mjs';
import { heroSvg } from './art/hero.mjs';

<span dangerouslySetInnerHTML={{ __html: markSvg({ size: 26 }) }} />
<span dangerouslySetInnerHTML={{ __html: sectionMark('capture', { size: 24 }) }} />
<span dangerouslySetInnerHTML={{ __html: diagram('capture', { title: 'Capturing a task' }) }} />
<span dangerouslySetInnerHTML={{ __html: heroSvg() }} />
```

As a file, when an `<img>` is the right answer:

```html
<img src="/art/covers/the-third-answer.svg" alt="" width="800" height="600" />
<img src="/art/hero-plate.svg" alt="A field of hairlines gathering to one point" width="1200" height="760" />
```

Editorial figures used as external images require meaningful HTML `alt` or an equivalent caption. Inline figures can supply escaped title/description or remain decorative when adjacent HTML carries all meaning. Compact app drawings are decorative, intentionally hidden from assistive technology. Static dark variants live in `figures/dark/` and `states/dark/`; inline art follows CSS tokens.

## Regenerating

```sh
node web/src/art/render.mjs          # SVG only
node web/src/art/render.mjs --png    # and the icons and social cards, needs Chrome
```

`render.mjs` reads `web/src/routes.mjs`, so the social cards always match the
pages that exist. Add a route, add its motif to `MOTIF_FOR` in `render.mjs` if
the default is not the right shape, and run it again.

## Rules this folder keeps

- No hex literal outside `palette.mjs`. Inline art uses `var(--token)` so it
  follows the theme; `render.mjs` refuses to write a file if `STATIC` has drifted
  from `src/styles/tokens.css`.
- One accent per drawing, on the thing the drawing is about.
- No em dashes in anything a person reads.
- Deterministic: no `Math.random`, no dates, no network.

## Credits

None needed. The typefaces (Inter, IBM Plex Mono) are already self hosted in this
repository and both are open source. Everything drawn here was drawn for this
site.

## Shared brand exports (Operation Direction 08)

The current bowl/stem/period geometry is shared by application sign-in, identity glyphs, tab/PWA icons and website social art. The earlier angular symbol remains in the archived Part 07 and original source packages, not the current brand entry points. See `docs/BRAND_ASSETS.md` for sizing and optical rules. `node scripts/brand-assets.mjs` regenerates app and mirrored brand SVGs; `python scripts/brand-wordmarks.py` outlines the shipped fonts; `python scripts/raster-brand.py` regenerates the native PNG derivatives using inline SVG and the shipped fonts in Chromium. Use the latter for final brand PNGs rather than the legacy image-element raster mode, which does not reliably propagate webfonts into external SVG images. The website layout is unchanged pending Part 61.

## Part 51

All five formerly exempted figures now regenerate from editable source. The `--check` command checks every planned output and fails on any difference. No overwrite override is needed. See `docs/TECHNICAL_FIGURES.md` for state mappings, reproduction and limitations. The homepage study is not a website implementation or design approval.
