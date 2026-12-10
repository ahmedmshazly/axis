---
route: /changelog
title: Changelog
description: What changed in Axis, in the order it shipped, taken from the repository history. If a change has not shipped, it is not listed.
h1: Changelog
---

What changed, in the order it shipped. Every entry comes from the repository history: the commit it names is the commit that made the change. Nothing here is a plan, and nothing is dated in the future.

## 10 December 2026

- The phone board gets its space back: the priority lens is one row of four tiles, and the lane picker shares the row with the view switch, so the first card sits higher on the screen. (39dfce5)
- The app's own pages stop redirecting to a subdomain that does not exist. Board, inbox, projects, focus, archive, settings and account load where they should. (863930f)
- One heading per screen, and long project names end in an ellipsis instead of overflowing. (28bd526)
- Settings, Account and Admin in the light palette, with readable controls and the real prices. (6dc733e)
- Light theme: the frame, the cards and the lanes each get a structure of their own. (2dfdde1)
- Phone: card rows, a stacked project header, and task titles that hold to one line. (9e4c2b8)
- Projects: a grid that lines up, and a project page that reads in order. (5ca3886)
- Focus in the light theme, with readable due dates and one project line per task. (7d11dd8)
- Archive in the light theme, with type chips and newest first. (c171fe6)
- Inbox: a readable waiting list, a visible count, and a sort control that looks like one. (ae43317)
- Light is the default theme, and every colour role has a name. (0b20b8c)
- Account and admin: dead help links removed, a plain sign out, and billing copy that matches what the app does. (2f73baf)
- Deleting an account cancels the subscription first, so nobody is charged for an account they can no longer sign in to. (fd835d6)
- The welcome panel is gone from the board; the checklist moved into the strip above it. (5779292)
- The public site build gets a prerender step, a head tag per route, real 404 pages, and screenshots of the real app. (075160d)
- A revoked subscription downgrades to Free. (9b56259)
- Admin and business screens: users, plans, usage and an audit log. (3a67c9e, e083f42)
- The account page: plan, usage, trial, sessions and deletion. (7999253)
- First-run onboarding, a getting-started checklist, and three project templates. (025f33c)
- Multi-user data model, delta writes, and a budget of 200 writes a day per account. (8321b82)
- A full verification pass over the build, before the public site was started. (976c2ef)
- The public site scaffold. (773ac58)

## 9 December 2026

- The gaps closed and merged: done-age policy, drag in the matrix, recurrence, reminders, the offline shell, an accessibility audit, performance benchmarks, backup and restore, and two-account isolation tests. (4e4a705)
- Production fixes: the admin SDK moved back to runtime dependencies, then pinned a version down, after each had broken the workspace API in production. (931c2fe, a1ed576)
- Email sign-in, account linking, and a custom domain with an API allow-list for it. (1e60c3c, a8a3670)
- Cloud sync verified end to end on preview and on production, then production switched to cloud mode. (b0e52fd, 342f4c3)
- The API as serverless functions: one workspace endpoint and a health endpoint. (cbed4e2)
- Search and the command palette. (90967c5)
- Auth, email verification, password reset and resend. (b07bc54)
- Settings, a System theme option, a skip link, a reduced-motion toggle, and Markdown export. (f491d92)
- Inbox and Archive on a sortable table, with live counts. (e3ae6d5)
- Recurrence end dates, and the reason shown for each Focus choice. (465da48)
- Projects and the project page, card links, and a phone overflow fix. (3692c56)
- The task drawer rebuilt on a non-modal dialog. (594f16b)
- The board rebuilt on a drag list with windowing, and the matrix made a first-class view. (c96106d)
- The shared component layer, on Radix primitives plus five hand-built components. (2042d47)
- The TypeScript migration, one shared schema, and React Router. (19a44ac)
- Design tokens, base CSS split, self-hosted fonts, and a theme contract that does not flash the wrong theme. (069bd62)
- 44 pixel touch targets and accessibility token fixes. (5808d2a)
- The first delivery: the local-workspace build, with React bundled rather than loaded from a CDN. (e3f1e88)

## How to read this page

Dates are commit dates. Hashes are the commits themselves, in the public repository, where the full history is. Merge commits are left out, because the slice commit is the work and the merge only landed it. Internal work that a user cannot see (dependency bumps, test fixtures, deployment settings) is left out too, except where it changed something that was broken.

## Actions

- Read the repository → https://github.com/ahmedmshazly/axis
