# Website working-loop guide — OD-61 / Step 20 / Part 79

Implemented the approved Part 60 proposal in the production source (not deployed). The guide is one canonical `/how-it-works` route with a six-item native fragment map, six alternating editorial figure/text sections, text-first mobile reading, practical requirements and plan boundaries, and two demo/app entry pairs. Copy is read from `web/src/content/how-it-works.md`; metadata is generated from its frontmatter. The shared shell and earlier design artifacts remain unchanged.

| Anchor | Purpose | Illustration |
| --- | --- | --- |
| step-01 | Choose local or cloud storage, keep a JSON backup | Two mode cards |
| step-02 | Capture a title, defer decisions | Existing generated capture SVG, both themes |
| step-03 | Promote into To do, optional classification | Existing generated board-study SVG, caption clarifies three-lane detail |
| step-04 | Separate priority from workflow | Four readable quadrants |
| step-05 | Choose an actionable recommendation; separate Date watch | Fictional Focus ledger |
| step-06 | Finish, restore, recur and keep context | Completion-to-next-instance example |

No fake interactive controls; diagrams are illustrations, not runtime captures. SVGs are redundant to adjacent prose, use empty alt, intrinsic dimensions and lazy loading. HTML diagrams have readable text and do not depend on color. The recurrence feature CTA now points to `/how-it-works#step-06`, closing the Step 18 source handoff. The guide uses native in-page links and focusable section targets, plus a hash effect after the lazy route mounts for incoming fragment navigation. The generic site link test now checks local fragment IDs on their originating route instead of assuming every local anchor exists on Home.

## Verification and limitations

From root: `python evidence/operation-direction/part-079/verify-guide.py`. Exact source TSX is transpiled with inert hooks/router anchors and local CSS, fonts and SVGs embedded; the harness forces eager image loads for inspection. Final 12/12 layout cases pass (both themes, desktop, tablet, mobile, 320px with doubled root font size, RTL, forced colors and mobile menu); 24/24 structural/source and native browser fragment checks pass, including all six targets focused and visible below sticky masthead. Reviewed desktop/mobile first view and full composition. Native anchor behavior is real Chromium, but route mounting and hook behavior are not exercised. Source check, generated artwork 130/130, SEO 27 routes / 54 values and 32 independent website contract tests pass. New mounted tests cover guide anchors, recurrence deep link/direct reload and JS-off rendering; not executed. Build fails because Vite is missing; typecheck fails at vite/client. npm registry / Node-Firebase blockers remain. Actual lazy loading, live navigation, full AT, browser zoom, runtime performance and actual JS-off prerender are open. Mobile/enlarged text scroll vertically. No live operations or deployment. Step 22 still owns production demo expansion. Release remains separately gated.
