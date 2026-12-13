# Axis brand assets | Operation Direction 08

Status: source and asset checkpoint, 12 December 2026. Runtime and live verification remain open. The name `axis.` and line `Work with direction` are unchanged. The existing generated bowl, stem and period are the mark; no new identity is proposed. The angular app icons belonged to an earlier visual system and are preserved in the original and Part 07 archives. Their active derivatives are now reconciled to the existing generated mark, not a newly selected logo.

## Construction and usage

- One 24-unit geometry in `web/src/art/mark.mjs`. Small cut through 40px: 2.7-unit stroke, rounded stem, 2.25-unit period radius, 1.85-unit gap. Display cut above 40px: 2-unit stroke, flat stem, 2-unit period radius, 1.6-unit gap. Both share the existing 5.5-unit bowl radius and 14.6-unit stem x coordinate. Position by drawn bounds, not by unshifted coordinates. Do not stretch or crop the mark.
- Transparent marks can use single ink or an accent period, with a text alternative when informative. For a semantic project glyph use `currentColor` and the existing adjacent label; the SVG is decorative. No second icon family.
- Tab/PWA tile uses the existing green and white resolved from the shared palette. The symbol spans 80% of the tile width; the SVG favicon explicitly uses the small cut even though its viewBox is 64. Preserve 10% side clearance. Native icon sizes: 16, 32, 180, 192, 512. Maskable 512 icon is fully opaque with the symbol bounding rectangle inside a central 38%-radius circle, leaving clearance relative to the 40%-radius safe area. This is geometric and raster evidence, not OS launcher testing.
- The operational wordmark remains Inter 660, 29px at the sidebar, -1.2px tracking, accent period. The tagline is IBM Plex Mono 500, 10px, .5px tracking, 1.4 line-height and a 4px top gap, muted ink. The sidebar shows the wordmark alone, without a redundant `a.`. The icon-only sign-in card uses the shared mark at 32px. App shell dimensions remain unchanged.
- The existing Newsreader editorial wordmark stays in the website masthead/footer for now; its outlined editorial export is provided. Final shared website usage is governed by Part 61 approval. Standalone exports use six design-unit padding on each side at the nominal artwork size. Scale proportionally, preserve that clear space, and use monochrome variants where color cannot reproduce. Do not use the lockup as a 16px favicon. The current light and dark colors are used without adding new tokens. Part 09 may refine them, in which case rerender the assets.
- Exported SVG wordmarks are vector outlines from the repository's Inter, Newsreader and IBM Plex Mono, rather than live SVG text with unpredictable font fallback. The outlined stacked lockup uses the same 29/10 nominal ratio as the sidebar. The export uses explicit per-character advances and tracking, not full browser font shaping; only the fixed English lockup is covered. Source fonts remain in their original repository locations; no new font files are added. Full typography/licensing audit belongs to Part 10.
- Social cards retain their existing route titles, motifs and overall layout; align the mark baseline with the adjacent wordmark. The app social card now shares the existing website card generator and keeps the prior headline. Secondary promotional copy on the old app social card is not duplicated in the new card; app and site page copy are unchanged. Public metadata, social-card content and final imagery are rechecked in Parts 62 and 91.

## Reproduction

From repository root, using Node and Python 3 with fonttools[woff], brotli, Playwright and installed Chromium:

```sh
node web/src/art/render.mjs
node scripts/brand-assets.mjs
python scripts/brand-wordmarks.py
python scripts/raster-brand.py
node web/src/art/render.mjs --check
node scripts/brand-assets.mjs --check
python scripts/brand-wordmarks.py --check
node --test tests/brand-assets.test.mjs
```

Part 51 reconciled the five formerly hand-refined figure exemptions into source; `--check` now verifies every planned asset with no exemptions. See `docs/TECHNICAL_FIGURES.md`. The Python raster command uses inline SVG and waits for the shipped fonts; prefer it for brand PNGs over the older external-image raster option. PNG bytes may differ between browser versions. `CHROMIUM` can specify the executable. No application dependency or production configuration is changed.

## Gates

No product rename or replacement mark is authorised. Reconciliation to the existing generated mark is a source-level decision, not a production release. Verify both sites' runtime, service-worker cache refresh, actual browser tab and home-screen installation, launcher masking, social unfurls, font behavior and zoom after dependency recovery. See Part 008 evidence. Part 61 still gates website screen coding; Parts 97–98 gate deployment.
