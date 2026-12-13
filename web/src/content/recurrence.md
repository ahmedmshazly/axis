---
route: /features/recurrence
title: Recurrence
description: Create the next instance when a repeating task is completed, with a daily, weekly or monthly rule.
h1: Repeat the work, not the setup.
---

Create the next instance when a repeating task is completed, with a daily, weekly or monthly rule.

## Set a rule on a task

Choose daily, weekly or monthly, an interval and an optional end date. Completion creates the next instance with title, description, project, section, priority and links; checklist items reset. The next date is based on the expected date (or completion day if absent), not a new explicit deadline.

## Calendar behaviour

Monthly dates clamp to the last valid day of the destination month. An occurrence on the end date is allowed; after that date no new occurrence is created. The implementation advances past missed dates, with a bounded catch-up loop.

## What it does not do

No pre-created schedule, weekday-only rule or calendar event. Newer ownership and goal fields are not guaranteed to copy; reopening and completing an occurrence again can create another successor. The demo does not include recurrence.

## Actions

- See how recurring work fits the loop → `/how-it-works#step-06`
- Explore the board → `/features/board`
