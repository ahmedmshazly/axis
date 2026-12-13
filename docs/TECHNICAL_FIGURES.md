# Technical illustration and figure system — Operation Direction 51

Step 08/30. Source and static browser evidence delivered; mounted acceptance open.

## Design contract

Editorial Precision: technical drawing, not a decorative image library. The same pen kit (`web/src/art/sketch.mjs`), SVG writer and semantic palette serve editorial figures, the compact state illustrations and the board study. No new brand, stock imagery, font family, random geometry, network dependency, animation, real user records or private identity assignments. Accent highlights the explanatory subject; older matrix figures retain semantic quadrant colors. No drawing substitutes for actual product screenshots or proves functionality.

The original 520×340 editorial plates are preserved, except the Capture label/count collision fixed at the source. All five former final-pass exemptions (`board`, `next`, `projects`, `recurrence`, `local`) were reconciled exactly to the existing light assets before this correction. `render.mjs --check` now fails on any planned stale SVG or manifest; no silent exemptions. The full art plan has 130 generated SVG/manifest files (not 130 new files); native icon/social raster derivatives are unchanged. Dark variants resolve the existing token palette. Current website markup and design are not changed before Part 61.

## New sources and outputs

- `state-diagrams.mjs`: closed list of ten compact 260×170 states, each a purpose-specific, text-free drawing (the unresolved request uses a question mark). Three full 520×340 explanatory plates, `filtered`, `unresolved`, `goals`, use the same geometry with a mono label and explanatory caption. Full plates have a hairline frame and transparent background; compact drawings have no text dependency except punctuation.
- `board-study.mjs`: a source-generated candidate for the homepage, with three fictional tasks, three visible Workflow lanes each counted as one, and project glyph bodies from the actual app identity module. It is explicitly an excerpt, not a screenshot or approved site design. The older four-lane board plate remains a historical illustration, not a statement of the current five-lane domain or exhaustive count. Recheck legacy editorial text/counts and real UI evidence in Parts 54–61 and website implementation. No private workspace names imported.
- `web/public/art/figures/` and `figures/dark/`: 15 editorial diagrams and one board study in each mode. `web/public/art/states/` and `states/dark/`: ten compact exports per mode. `manifest.json` documents intended use. The app consumes the shared CSS-palette generator directly, so dark/system theme does not depend on a static asset selection or network request. External website SVGs use static palette; choose correct asset or inline CSS palette when site design is approved.
- `StateFigure.tsx`: closed name union, no user-provided markup, aria-hidden, no focus targets, no pointers, no motion. Optional `EmptyState.figure` means unclassified empty states are text-only rather than generic orbital decoration. Existing orbit files retained for compatibility. Compact refusal artwork sits next to the heading and does not replace or alter the live refusal message. CSS keeps figures within container, with no decorative art in forced colors. Real headings, reasons and actions are the accessible equivalents.

## Application mapping and differences from VISUALS §4

| Surface | Figure | Condition / reason |
|---|---|---|
| Board | board | Truly empty; task entering a lane |
| Board | filtered | Eligible tasks exist and filters/search are active; no invented records |
| Inbox | inbox / filtered | Truly empty / captured tasks excluded by filters |
| Focus | focus / filtered | No actionable recommendations / filtered; no promise of executable task |
| Projects | projects / filtered | No projects / no matching project; lifecycle-only emptiness remains text-only |
| Goals | goals / filtered | No goals / no matches among eligible goals; archived-only and lifecycle states remain text-only |
| Archive | archive / filtered | No archive / filtered; recovery box rather than misleading export arrow |
| Decisions | decisions / filtered | Empty decision queue / filtered; check represents review, not automatic completion |
| Agent activity | activity / filtered | No current activity and no recent completions / filtered; handoff geometry, no implied telemetry or recurrence |
| Ask refusal | unresolved | Refused interpretation only; existing reason and no-mutation behavior retained |

VISUALS originally proposed reusing the export, next and recurrence plates verbatim for Archive, Decisions and Agent activity. At small sizes these depict an unrelated export, task completion or recurring schedule and require reading tiny fictional task labels. The semantic compact variants reuse the visual vocabulary rather than misrepresent the screen. All original explanatory plates are retained. No unrelated state/copy overhaul or motion decision made.

## Verification

`node web/src/art/render.mjs --check` passes all 130 planned assets. `node --test tests/figure-system.test.mjs tests/brand-assets.test.mjs` passes 18 tests (11 new, 7 inherited). Checks cover exact generated parity, palette variants, safe closed names, escaping, source integration, manifest and unchanged brand assets. TSX transpilation and JS parse checks passed. The full suite: 398 passed, 42 failed, 3 cancelled (same failure/cancellation totals as Part 50). No installed-dependency acceptance claimed.

`python evidence/operation-direction/part-051/audit-figures.py` runs 15 Chromium static specimens at 320, 390 and 1280 CSS px, both themes, plus enlarged text, RTL and forced colors. Inline source-generated SVGs and shipped fonts, sample HTML states and controls, not mounted React or deployed website. Tests detect page overflow, text bounds, text overlap, sampled action height, visible state messages and forced-colors hiding. Initial Capture collision fixed by moving its count from x=40 to x=66. All 15 final cases pass. Manual review of contact sheets: line weight and silhouette distinguish the compact variants; old editorial text is necessarily tiny in scaled contact sheets, so future pages must provide equivalent HTML explanation and not rely on reading the plate at phone size. External SVG image fonts may fall back; review actual website at final use. No automatic accessibility conformance or mounted integration claim.

Runtime dependency and Node blockers carried forward. Mounted empty states, actual screen containment, AT behavior, CSP/build, and public page/asset theme selection remain open for owning acceptance steps. The board study is an asset candidate, not approved page design. Part 52 reserved filter-count conflict remains explicitly gated; no motion applied here.
