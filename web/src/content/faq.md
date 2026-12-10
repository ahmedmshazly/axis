---
route: /faq
title: FAQ
description: Twelve questions about Axis, answered plainly, including the uncomfortable ones: privacy, teams, what happens after the trial, and what happens if you stop paying.
h1: Questions, answered plainly.
---

Twelve questions, including the ones a product page usually avoids. Where an answer overlaps with another page, it says the same thing word for word.

## What is Axis?

A personal task board for one person. You capture anything that comes to mind, sort it by what is important rather than what is loudest, and work on one thing at a time. That loop, capture, sort, focus, is the whole product.

## Do I need an account?

No. Local mode needs nothing at all: the workspace lives in the browser you are using, and nothing is sent anywhere. An account is for using the same workspace on more than one machine, and creating one is free.

## What does it cost?

Axis is free to use, and it stays free. Free is $0, with 5 projects and 200 active tasks and the whole loop. Pro is $6 a month or $48 a year, with 100 projects, 500 active tasks and a done-age setting you control.

## What happens after the 14 day trial?

Fourteen days of Pro limits, no card. Start it from your account page in the app. It ends by itself and puts you back on Free. Nothing is charged unless you choose Pro, and one trial per account.

## And if I stop paying?

Your paid time runs to the end of the period you paid for. Nothing is deleted. Everything you already have stays yours: open it, edit it, complete it, archive it, export it. What stops is adding more, and you cannot create a task or a project past the cap until you are back under it. If a payment fails, the account drops to Free and tells you. The work stays.

## Is my data private? Who can read it?

Your workspace is stored under your own account id, and the database rules only let a signed-in account read its own. Every write goes through the server, which checks the account and validates the data against the same schema the app uses. Account records (your email, your plan, trial dates) and account events (created, plan changed, deleted) are kept in an audit log on the server.

There is no analytics script on this site and no ad network in the app. Nothing is sold, and nothing is used to train anything. One person runs the service and can export a workspace for a support request or a deletion; the privacy page says exactly what is stored, where, and who can reach it.

## Can I use it with a team?

No. There is no sharing, no assignment, no roles and no team billing. The board is yours alone. If you need a shared board with other people on it, Axis is the wrong tool.

## Can I get my data out?

Yes. Export everything as JSON or Markdown, at any time, on any plan, including after you cancel. Import works too: the file is validated and the app asks before it replaces anything.

## What happens if I delete my account?

Deletion is in the app, on the account page. It cancels any subscription first, then deletes the workspace and the sign-in record. Export before you do it: deletion is permanent and there is no restore.

## Does it work offline?

Partly. The app registers an offline shell in production, so it opens without a connection, and local mode keeps working because the data is already in the browser. Cloud mode needs a connection to load and save, and there is no background sync of edits made offline.

## Will it remind me about tasks?

While the app is open, yes: Focus shows what is overdue and due soon, and in-app notifications can be turned on in Settings. There are no push notifications, and nothing reaches you when the tab is closed. That is a limit, not a setting you have missed.

## Is there a mobile app?

No. Axis is a web app. It runs in a mobile browser, and the offline shell can be installed to a home screen, but there is nothing in an app store and no native app.

## How is this different from a to-do list?

A to-do list holds everything and decides nothing. Axis adds the decision. Important and urgent are two separate switches, so the work that matters has somewhere to live before it becomes urgent. Waiting is its own column, so blocked work is not mixed in with active work. And Focus puts three tasks in front of you with the reason each one is there.

The difference is not more features. It is fewer decisions left to the end of the day.

## Actions

- Start free → app sign-up (`APP_URL`)
- Write to Ahmed → `/contact`
