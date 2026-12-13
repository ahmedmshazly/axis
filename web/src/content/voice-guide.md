# Axis site copy: voice guide

Read this before you write a word for this site.

## Who is reading

One of three people:

- someone who found Ahmed's writing and followed a link;
- a colleague he sent the link to;
- a person with ninety seconds and a browser tab, deciding whether a personal task board is worth their time.

None of them is a procurement committee. All of them have read a thousand product pages and can tell when a sentence exists to fill space.

## The voice

- Plain words. Short sentences. Say the thing, then stop.
- Concrete over abstract. "A task moves from To do to Done and keeps its id" beats "a seamless workflow".
- Facts do the persuading: a number, a column name, a keyboard shortcut, a real limit.
- Calm. No urgency theatre, no countdowns, no "don't miss out".
- State the limit next to the claim it qualifies. Every page that promises something also says what it does not do.
- Human, not chummy. No jokes at the reader's expense, no "oops", no "awesome", no "let's dive in".

## Mechanics

- No em dashes anywhere a person reads. Use a full stop or a comma.
- No exclamation marks.
- British spelling: colour, behaviour, organise, licence (noun), centre, prioritise. Say "team" rather than "organisation".
- Sentence case for headings. No Title Case, no ALL CAPS.
- Digits from 10 up, and always for prices, limits and dates: "5 projects", "200 active tasks", "$6 a month", "14 days".
- Second person for the reader ("you"), first person for Ahmed ("I"), never "we". There is no company, so there is no "we".
- The product in running prose is "Axis", capital A, no trailing dot. The wordmark "axis." is an art asset: never type the dot into a sentence.
- Links are verbs first: "Start free", "Try the demo", "Read the changelog". Never "click here".

## Banned words

seamless, powerful, effortless, unlock, elevate, supercharge, robust, streamline, cutting-edge, next-generation, game-changing, revolutionary, best-in-class, leverage (as a verb), solution (as a product word), empower, holistic, frictionless, delightful, "take it to the next level", "built for", "designed for".

Also banned: any adjective doing work a fact should do. If you write "fast", say what is fast and by how much. If you write "simple", show the two fields it takes.

## The honesty rule

Every capability claim must be backed by current source and the approved OD-61 contract. Source delivery is not a verified live deployment. Qualify runtime, billing, security and support claims until their acceptance gates pass.

- Plan caps, prices and trial behaviour: `src/domain.mjs` (PLAN_CAPS), `src/entitlements.mjs` (TRIAL_DAYS, resolvePlan, planCapViolation), `src/features/account/AccountView.tsx`.
- Feature behaviour: `src/features/`, `src/domain.mjs`, `docs/SRS.md`.
- What is not built: `docs/QA_AND_GAPS.md`, `docs/DELIVERY.md`.

Nothing on this site promises a date, a roadmap item, a customer, a rating, a user count, or a number we cannot show.

## The product in one paragraph

Axis is a personal task board for one person, built by Ahmed Elshazlly, a data engineer. It does one loop: capture into an Inbox, sort on a board and in an Eisenhower matrix where importance and urgency are separate switches, then focus on the next action. Projects, sections, recurrence, a Waiting lane, search, archive and full export support that loop. It runs in a browser tab: a local mode with no account, or cloud sync to a private workspace when signed in. No teams, no sharing, no calendar time-blocking, no native mobile app.

## Canonical facts

Use these, and only these, for numbers. Do not round, inflate or invent a neighbouring one.

| Fact | Value | Source |
| --- | --- | --- |
| Free plan | 5 projects, 200 active tasks, done-age defaults to 30 days; a previously saved value can be retained after downgrade | `PLAN_CAPS.free`, `DEFAULT_DONE_AGE_DAYS` |
| Pro plan | 100 projects, 500 active tasks, done-age policy you choose (7, 14, 30 or 90 days, or never) | `PLAN_CAPS.pro`, SettingsView |
| Proposed price (sandbox only) | $6 a month, or $48 a year ($4 a month, $24 less than monthly), in USD | `src/polar.mjs`, pricing page |
| Trial | 14 days, no card, once per eligible account, started from the signed-in account page | `TRIAL_DAYS`, AccountView |
| Board columns | Backlog, To do, In progress, Waiting, Done. Fixed. | `STATUSES` |
| Matrix | Important and urgent are independent yes/no switches, four quadrants | `QUADRANTS`, SRS FR-04 |
| Focus | Up to three filtered actionable tasks, each with a reason; separate Date watch; only explicit deadlines become overdue | `focusReading()` in `src/features/focus/focus-contract.mjs` |
| Search | Command palette searches non-archived tasks, projects and goals independently of current filters; Ask is a separate filter interface | `src/features/search/workspace-index.mjs` |
| Export | JSON and Markdown, in full, never gated | SRS FR-19 |
| Sign-in | Google, or email and password with verification and reset; local mode needs no account | SRS FR-22 |
| Sync limit | 200 writes per limited cloud account per day, then HTTP 429 with a retry time; unlimited entitlement exempt | `DAILY_WRITE_LIMIT` |
| Offline | Already loaded local work may remain usable; fresh offline launches and background cloud sync are not guaranteed | `docs/STATE_RECOVERY.md`, `/features/local-mode` |

## OD-61 decisions

Use Agent activity, Next move, Owned by, Expected and Deadline according to `docs/COPY.md`. Do not revive the former Control Tower label or Due soon semantics. Counts update immediately. The public demo is a temporary, fictional four-view workspace: title search and project filtering are supported; recurrence, export, dates, persistence and real account operations are not.

## File format

One file per page in this folder, markdown, in route order.

```
---
route: /pricing
title: Pricing                      (browser tab / SEO title)
description: One sentence, under 160 characters, no em dash
h1: Pricing                         (the visible page heading)
---

Body copy. Use ## for section headings, ### for sub-sections.
Keep paragraphs to three sentences where you can.
```

Each file ends with an `## Actions` section listing the buttons and links the page needs, in priority order, each with its destination. Labels and destinations are governed by the current route contract and must match delivered behavior. Some authored route copy is a reference for dedicated TSX compositions, not a runtime input.

Numbers in section headings are added by the layout, not typed into the copy.
