# Shared planning dates — Operation Direction Part 37

Implementation amendment to DATES.md. This checkpoint does not migrate workspace data or change the schema.

## Semantic contract
- Start date: planned earliest start. Legacy `scheduled` is read for tasks when canonical start is absent.
- Expected date: movable planning estimate. Read canonical `expectedDate`, then legacy `due` (task), `target` (project), or `targetDate` (goal). Missing dates remain missing; the existing schema allows them. A computed value is a projection, not persisted inheritance.
- Deadline: only the explicitly recorded `deadline` field. A past expected date is not overdue. Completed, achieved, dropped or archived records do not show an active overdue warning in the shared editor.
- Explicit expected dates take precedence. Without one, a project uses the latest dated unfinished nonarchived linked task (captured tasks included); a goal uses the latest dated directly linked nonarchived/noncompleted project, including planned/on-hold projects. Count dated contributors, not all children. No milestone/subgoal date rollup and no task-parent rollup until the missing persistent hierarchy is resolved. No deadline rollup. If no contributor has a date, show Not set.
- Computed estimates beyond an explicit deadline produce a neutral conflict explanation, not a new deadline. A changed computed estimate can produce a live status message; mounted behaviour is unverified.
- Changing expected or start mirrors the relevant legacy field; clearing clears the fallback. Unchanged legacy fields remain untouched. Recurrence uses the canonical expected date first and does not invent a successor deadline; recurrence lineage and range-edge migration remain outside this part.

## Shared interaction
`PlanningDates` uses one explicit draft for start/expected/deadline. Save is enabled only when changed, syntactically valid and chronologically consistent (start <= expected <= deadline where present, start <= deadline regardless). This is an editor rule, not a new schema constraint: existing inconsistent historical or external records are not silently repaired. A blank optional value is valid. A computed expected date does not prevent clearing an explicit estimate. Use Expected as deadline is offered only when a recorded estimate exists and deadline is empty; the user must explicitly save the commitment. Read state shows field writer when present, source count for computed dates and a deadline-only overdue cue. Archived records are read-only.

Latest local entity, date fields, compatibility fields, archive state and recorded writers are checked before commit. Unrelated changes are preserved. Rejected drafts remain editable/reloadable. This is not remote CAS, and full SPA/drawer dirty-draft protection remains open. Browser unload warning does not guarantee in-app navigation safety.

## Calendar contract
Controlled draft mode exposes raw input to parent validation; standalone compatibility mode retains validated input on blur/Enter. Gregorian calendar years 0100–9999, strict leap-year and day/month validation, UTC arithmetic, Cairo calendar day for Today. Month grid remains Sunday-first, independent of Monday–Sunday filter week. One roving day tab stop, arrows including RTL, Home/End, Page Up/Down, Shift+Page Up/Down (year), clear/today, accessible month/day names. Range clamps and disabled triggers. IME safeguards in source, not mounted verification. Popover collision padding 2px; actual Radix geometry and focus restoration not tested. Calendar's static specimen is centered by an evidence-only overlay stub.

## Consumers and boundaries
Task drawer, task page, project Context and goal Context use shared editor. Goal creation/edit and milestone target fields use raw picker validation; milestone targets remain checkpoints. Capture dialog work is Part 38. Project and goal portfolios, shared rollup, Markdown export and legacy start-only filter facts updated. No JSON export schema changes. Focus/reminder legacy date semantics and all cross-surface parity need review in Parts 41/96. No persistent subtasks, full task redesign, new deadline automation or live data changes. Date notice/day state recalculates on render/open, not an independent midnight timer.

## Acceptance
16 new pure tests; 61 targeted passes; seven isolated probes; 32 static layouts plus six static page integrations. Normal suite 321 pass/38 fail/3 cancelled. Source check passes, ten TSX syntax checks pass; semantic typecheck and production build blocked by missing dependencies. The isolated loader extracts real date predicate and safe URL functions but deliberately does not validate schema. Actual application E2E, cloud save/undo, remote races, account switching, Radix focus and placement, screen readers, IME, real browser zoom, virtual keyboard and performance remain unverified. Enlarged editor needs scrolling. Do not treat static specimens as mounted acceptance.
