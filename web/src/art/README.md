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
| `diagrams.mjs` | The twelve explanatory figures. |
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

The figures and covers carry a `<title>`, so give the `<img>` an `alt` that says
what the figure explains, not what it looks like.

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
