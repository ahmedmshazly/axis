# Axis · Software requirements specification
Version 0.1 | Status: starter, production target | Owner: Ahmed | 2026-12-09

## 1. Purpose and scope
Private single-user task/project application, calm and high-density without visual clutter. Projects are for planning and context; board is execution. Capture is frictionless; every task is a single entity shown in multiple perspectives. Independent status, urgency, importance, organization and dates. Intelligence must be explainable and optional, not an LLM dependency. Prioritize daily usefulness, not feature count.

## 2. Users and boundaries
Primary user manages software, career, research, content and personal work. No teams, chat, heavy calendar, Gantt, arbitrary execution, social feed, enterprise configuration, gamification, surveillance or forced productivity scores. Private data never public. Optional recurrence, templates, PWA and notifications only after core is robust.

## 3. Functional requirements and verification
| ID | Requirement | Acceptance | V0 status |
|---|---|---|---|
| FR-01 | Capture a title alone globally | N shortcut / New task creates Inbox item; no metadata mandatory | Local implemented |
| FR-02 | Unified Kanban | Backlog, To do, In progress, Waiting, Done; same ID moves without duplication | Local implemented |
| FR-03 | Order and movement | Drag between and within columns; keyboard/touch status control; persistence | Native drag implemented, manual test pending |
| FR-04 | Independent Eisenhower axes | nullable booleans, derive Q1–4, unknown distinct | Implemented/tested |
| FR-05 | Priority lens | quadrant filter, count, optional alternate view; no status mutation | Implemented; matrix drag not included |
| FR-06 | Project filters | view all, individual, personal; multiple selection optional | Single filter implemented |
| FR-07 | Project portfolio | create, edit, open, favorite, status, target date, progress, archive | Implemented; search via global palette |
| FR-08 | Project workspaces | shallow sections, tasks, contextual objective and status; same task IDs on board | Implemented |
| FR-09 | Section maintenance | add, rename, move tasks; reorder and safe remove | Add/rename/assignment implemented; order/remove pending |
| FR-10 | Task detail | title, description, status, project, section, priority, dates, checklist, URLs, wait reason | Implemented |
| FR-11 | Resources | named safe HTTP(S) links, add/remove on tasks or projects; no arbitrary script | Implemented |
| FR-12 | Project notes | plain text editing, no HTML execution | Implemented (save on blur) |
| FR-13 | Progress | counted tasks done/total, exclude archived, never claim effort estimate | Implemented/tested |
| FR-14 | Inbox processing | capture, classify, promote to active board | Implemented |
| FR-15 | Focus | top 3 actionable tasks with reasons, exclude waiting/backlog/inbox/archive; pin override | Implemented/tested |
| FR-16 | Search | fast search titles, descriptions, project, section, notes, resource labels | Partial: task title/description/checklist/link/project names and projects |
| FR-17 | Archive/restore | tasks and projects, no silent cascade delete | Implemented |
| FR-18 | Undo | reversible operations without overwriting subsequent changes | Guarded snapshot undo for selected actions |
| FR-19 | Data ownership | versioned JSON export and validated import with confirmation | Implemented; cloud restore test pending |
| FR-20 | Preferences | independently designed dark/light, compact board | Implemented |
| FR-21 | Mobile | no horizontal overflow at 390px, mobile status selector, touch-accessible edits | Initial smoke passed |
| FR-22 | Authentication | Firebase sign-in, authorized UID only, deny anonymous/other users | Cloud starter, unverified |
| FR-23 | Persistence | reload, server write confirmation, conflict detection | Local tested; cloud starter unverified |
| FR-24 | Errors | rejected writes visible, no false success; preserve drafts on error | Partial, draft/retry needs refinement |
| FR-25 | Done hygiene | show recent completions by default; archive accessible | Show/hide done; age policy pending |
| FR-26 | Future | recurrence, reminders, favorite sort, templates, dependencies, PWA | Deferred by design |

## 4. Data invariants
Task IDs stable. Optional project and section; a section must belong to selected project. No duplicate IDs. Archive is non-destructive. Done timestamps set on completion and cleared on reopen. Importance and urgency never silently overwritten. Ordering must be deterministic; project progress derives from task state. Dates are ISO calendar dates separate from ISO timestamp strings. Default timezone Africa/Cairo; configurable timezone pending. No user-provided HTML execution. Import should be strictly validated against shared contracts before replacing data.

## 5. Nonfunctional requirements
- NFR-01 accessibility: target WCAG 2.2 AA; labels, keyboard focus, reduced motion, touch targets, contrast and screen-reader verification; no formal conformance claim yet.
- NFR-02 performance: target smooth 60fps on representative device, LCP <=2.5s, INP <=200ms, CLS <=0.1 under documented conditions; profile 10/50/200/500 tasks, not yet benchmarked.
- NFR-03 security: Firebase UID check + token verification with revocation, deny-all direct Firestore rules for API-only architecture, validate every mutation, no secrets/log content, HTTPS, origin checks, least privilege, quotas and audit.
- NFR-04 reliability: revision conflict detection, atomic writes, no silent data loss, tested backup/restore, recoverable drafts.
- NFR-05 maintainability: ERN + Firebase + TypeScript target; modular feature code, semantic tokens, strict shared schemas, stable dependency lockfile, documented decisions, tests, CI.
- NFR-06 cost: low recurring expense; explicit authorization for paid plan and cloud services; budget alerts are not caps.
- NFR-07 visual: cohesive Trace-adjacent identity, original mark, no giant dashboard widgets, meaningful motion, dense but legible cards, meaningful empty and error states.

## 6. Production release gate
All FR essentials verified on production-like emulator and staging; two-account isolation; failed writes and concurrent sessions; data export and restore drill; build/typecheck/audit passing; desktop/mobile visual QA and accessibility; live production URL checked with permission. Document all remaining limitations. Do not mark complete merely because screenshots look good.
