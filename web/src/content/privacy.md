---
route: /privacy
title: Privacy
description: What Axis stores, where it is stored, who can reach it, and how to take it out or delete it. No analytics, no ads, nothing sold.
h1: Privacy
---

What is stored, where it lives, and how to get rid of it. Short, because the product is small.

Last updated 11 December 2026.

## In local mode, nothing leaves your browser

Local mode has no account and no server. The workspace is stored in your browser on your device. Nothing is sent anywhere, and there is no copy on our side to delete.

Clearing that browser's stored data removes the workspace, which is why export exists.

## In cloud mode, three kinds of record

**Your workspace.** Tasks, projects, sections, settings and the revision number, stored as one document under your own account id in a Firebase Firestore database in the europe-west1 region.

**Your account record.** Your email address, whether the address is verified, the plan you are on, your trial dates, and the identifier and status of any subscription. If you sign in with Google, the account record keeps your email address.

**An audit log.** Account, billing and admin events, written by the server: account created, trial started, trial ended, sessions revoked, data exported, plan changed, subscription activated, subscription cancelled, payment failed, account deleted, and the admin actions of suspending an account, restoring it, exporting a workspace and deleting one. Each entry records the action, the account id it concerns, the time it happened and a short plain-language description. Admin entries also record the email address of the account concerned. Entries are append-only, and there is no retention job for them yet.

Passwords are handled by Firebase Authentication. Axis never sees your password and never stores it. Card details are handled by the payment provider; Axis stores the subscription identifier and its status, never a card number.

## Who can reach it

Your workspace is readable only by a signed-in session for your own account. The database rules scope reads to the owner, and writes from the browser are denied entirely: every change goes through the server API, which verifies your session, validates the data against the same schema the app uses, and only then writes.

The service is run by one person, and the server holds the credentials that any server needs to work.

The administrator can see account-level records: your email, your plan, your usage counts. The administrator can also export a whole workspace from the admin screen, which means every task, description, checklist item, link and note in it. That export exists for two reasons: a support request where you have asked for help with your own data, and handling a deletion properly. It is not used for anything else.

There is no screen that lists someone's tasks for browsing. The export is a deliberate action taken on one account, and it is recorded in the audit log like every other admin action.

## What is not done

No analytics script runs on this site. No advertising network, no tracking pixels, no session recording, no third-party scripts beyond the ones the app needs to sign in and sync. Nothing is sold, and nothing is used to train anything.

## Cookies and browser storage

The app keeps a small set of things in your browser. There are no advertising cookies.

Preferences: theme, density, motion, whether you have seen the first-run panel, and the last five items you opened from the command palette.

In local mode the workspace itself is stored under axis.workspace.v1, and that copy is the record, so clearing your browser's stored data removes it. That is why export exists. If a stored workspace cannot be read, the app keeps the unreadable copy beside it (axis.workspace.v1.corrupt.*) so it can be recovered rather than silently replaced.

In cloud mode the server holds the workspace, and the browser still keeps one copy that matters. When a save fails, the app writes the whole workspace to this device under axis.pending-draft.v1, so a reload, a closed tab or a sign-in that ended does not throw the change away. It is removed when a save lands, and the app offers the copy back on the next load. If the browser has no room for it, it cannot be written, and the app says so and tells you to export.

Sign-in keeps its session in Firebase's own storage.

## Keeping it, moving it, deleting it

Your work is yours. Export it as JSON or Markdown at any time, on any plan, including after you cancel.

You can delete individual tasks and projects in the app, and you can delete the whole account from the account page. Deleting the account cancels any subscription first, then removes the workspace and the sign-in record. Export before you do it: deletion is permanent.

If a request needs a person rather than a button, write to ahmed@ahmdmshazly.me.

## Changes to this page

If what is stored or who can reach it changes, this page changes on the same day, and the date at the top changes with it. The changelog records the change in the product; this page records it in plain language.

## Actions

- Write to Ahmed → mailto:ahmed@ahmdmshazly.me
- Read the terms → `/terms`
