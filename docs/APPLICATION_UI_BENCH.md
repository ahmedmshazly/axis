# Axis application UI bench — Part 50 / Step 07

The internal `/ui` route is the shared-control inspection bench, not a marketing demo or workspace feature. It remains lazy-loaded, unlinked from main navigation, and uses fictional records and local React state only. Reset examples remounts only the sample controls; it must not clear account preferences, persisted records or workspace data. The section index links to each named specimen. Theme and direction are inherited from the application. No new dependency, token colour, schema or permission change.

## Coverage and behavior

| Public export | Mounted example and states |
|---|---|
| Button | Primary, ordinary, destructive, icon-only, disabled; local action output |
| Field / TextInput / TextArea | Empty/invalid, valid edited, hint, disabled, read-only, multiline; error description linked to input |
| Switch / RadioGroup | Off/on, disabled, independent native radio groups; reset |
| Select | Selected, disabled trigger, disabled option, keyboard and pointer selection |
| DropdownMenu | Ordinary, destructive and disabled actions with local result |
| Popover | Standalone open/close, context and explicit dismissal |
| Dialog | Normal, alert confirmation, safe Cancel, focus return; nested above drawer |
| Drawer | Local text field, close, local keyboard boundary and inert under confirmation; not a replacement for workspace drawer |
| DatePicker | Committed date, invalid editable draft, disabled, calendar navigation and clear |
| ComboBox | Empty, selected, disabled, filtered and no matches, Escape revert |
| CommandPalette | Fictional actions, tasks, projects, no match/capture, explicit local output; no recents scope |
| DragList | Local reorder via pointer and keyboard, cancel and locked view |
| SortableTable | Populated, ascending/descending/unsorted, empty; contained horizontal scroll |
| Tabs | All three selectable panels, automatic activation and existing keyboard contract |
| Tooltip | Hover/focus/Escape, supplemental text |
| Feedback specimen | Confirmation updates a fictional active/archived record; manual undo, dismiss or restore; not the live timed toast |

Locking reorder disables local row drag and handle; rejects synthetic drag start and cancels an active local reorder. Board consumers with a cross-list drag callback still initiate cross-list moves when within-list ordering is disabled. No change to allowed Board moves, task schema or persisted order. Existing fixture titles, IDs and selectors retained; the old generic alert locator is narrowed to the calendar specimen because multiple intentional errors now coexist. Three new Playwright scenarios cover reset/disabled/empty, safe confirmation and local undo, and standalone popover/drawer nesting. They are authored, not executed in a mounted app.

## Verification and acceptance boundary

25 Chromium static layout cases: 320/390/768/1280, both themes, double text, RTL, forced colors, reduced motion, empty/locked, feedback, confirmation, drawer, nested confirmation, palette and popover. Actual source JSX is transpiled with inert hook shims and explicit Radix markup approximations. Sampled geometry, headings/index links, IDs, description targets and state markers checked; static renders do not establish browser focus behavior, React lifecycle, portal positioning, app shell containment, persistence, real accessibility or performance. The bench is intentionally a long catalogue on mobile; index anchors reduce search effort. 43 pure shared-control/date/palette tests passed; one source-derived locked/cross-list drag handler check passed. Two changed TSX sources transpile; full suite 387 pass / 42 fail / 3 cancelled, build/typecheck and mounted E2E blocked by missing dependencies (E2E command resolves a non-project Playwright executable). Retain inherited registry/network and Node/Firebase compatibility blockers. No live release or workspace operations. Motion timing/count animations belong to Part 52; production state/recovery and timed feedback acceptance belong to Part 53 and final QA. Re-run existing UI and Board E2E, keyboard focus, nested overlay, real screen-reader and touch checks with correct runtime before acceptance.
