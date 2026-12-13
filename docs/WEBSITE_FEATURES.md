# Website features family — OD-61 / Parts 65–74 / Step 18

## Delivered source
The approved three-intent overview links to exactly nine capabilities. Each detail route uses its own markdown metadata and explanatory copy, a captioned fictional HTML figure, an honest action row, numbered reading sections, an explicit boundary and relevant sibling navigation. The diagrams are editorial explanatory examples, not screenshots or interactive widgets. Compact overview figures show selected details; the board detail shows all five lanes. Text-native diagrams reflow rather than shrinking text in a raster image. Existing palette, typography, shared navigation, metadata, reduced-motion policy and app behavior remain intact. No new dependencies, network requests, billing, data operations or deployment. The other website routes are unchanged except regenerated feature metadata and the existing SEO checker's explicit FeatureDetail support.

## Route-specific decisions
| Part | Route | Main reading and verification |
|---|---|---|
| 65 | /features | Three intent groups, three features each; native anchors and nine unique registered detail links. |
| 66 | /features/board | Five fixed lanes, Inbox outside, filtered counts and manual ordering limits, phone lane picker, ownership is recorded context. |
| 67 | /features/export | JSON snapshot and Markdown reading report distinguished; validated confirmed JSON replacement; no demo export; local-mode backup link. |
| 68 | /features/goals | Goal, milestone, direct/inherited work; separate counts, explicit achievement, separate archive shelf. |
| 69 | /features/inbox | Title capture and optional context, explicit promotion, guarded shortcut, one task identity. |
| 70 | /features/local-mode | Browser-specific storage, no guaranteed fresh offline launch, backup and account-scoped recovery, temporary demo distinguished. |
| 71 | /features/matrix-focus | Four quadrants and unclassified; actionable up-to-three, filter before rank, separate Date watch, expected date vs deadline. |
| 72 | /features/projects | One project per task, sections, context, count, archive vs deletion, editable templates and plan caps. |
| 73 | /features/recurrence | Daily/weekly/monthly interval, next instance on completion, inclusive end date, bounded catch-up and known recompletion/inheritance limits. Guide instead of unsupported demo. |
| 74 | /features/search | Global locator ignores filters; non-archived task/project/goal search, scoped recents, safe actions, Ask distinction, title-only demo. |

## Source evidence and remaining gates
See `evidence/operation-direction/part-065-074/claim-ledger.csv` and `followups.csv`. The approved demo behavior belongs to Step 22; existing demo may not yet provide all described actions. Do not release before that handoff and cross-route CTA acceptance. The recurrence link currently goes to the existing guide route rather than a nonexistent fragment; add the approved #step-06 anchor target once the guide exists in Step 20. The old proposals and approved manifest remain immutable. No claim of mounted app keyboard/touch, real app capabilities under load, fresh offline startup, backup restoration or production readiness. Review long mobile CTAs and compact diagrams at actual browser zoom/AT during final QA.

## Reproduction and acceptance
From repository root: `python evidence/operation-direction/part-065-074/verify-features.py`. The first run was interrupted after 77 passing layout cases by tool timeout; the remaining three layouts and all native anchor checks completed using `RESUME=1` and the preserved successful case records. Final results contain 80 layout cases and 60 structural, source-parity and anchor checks. Static source-TSX transpilations use inert React hooks and router anchors, not mounted runtime; all ten desktop compositions and representative mobile were visually inspected. The reproducible script can also run the complete suite without resume. `node --test web/scripts/site-contract.test.mjs` passed 32/32; `cd web && npm run check && npm run check:seo` passed all 130 generated assets and 27 route/54 metadata comparisons. Website build fails at missing Vite; typecheck cannot find vite/client. Mounted route tests and feature-specific tests were updated/added, not executed. Existing npm registry and Node/Firebase blockers remain. Production release requires Part 98 approval and mandatory acceptance.
