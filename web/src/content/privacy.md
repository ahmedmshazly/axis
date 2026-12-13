---
route: /privacy
title: Privacy
description: What Axis stores, where it is stored, who can reach it, and how to take it out or delete it. Local and cloud workspace storage, administrative access, recovery copies, retention and export.
h1: Privacy
---

Know where your work lives, who can access it, and what stays after you delete it.

Policy date: 13 December 2026.

## Local mode

Local mode does not require an account. Workspace content is stored in your browser on your device and is not sent to the cloud workspace API. Loading the website or app still makes ordinary web requests to serve it; this is not a promise of no network traffic. There is no cloud workspace copy for us to delete in local mode.

Clearing that browser's stored data removes the workspace, which is why export exists.

## In cloud mode, three kinds of record

**Your workspace.** Tasks, projects, goals, sections, settings and the revision number, stored as one document under your own account ID in Firebase Firestore (region: europe-west1).

**Your account record.** Your email address, whether the address is verified, the plan you are on, your trial dates, and the identifier and status of any subscription. If you sign in with Google, the account record keeps your email address.

**An audit log.** Account, billing and admin events, written by the server: account created, trial started, trial ended, sessions revoked, plan changed, subscription activated, subscription cancelled, payment failed, account deleted, and the admin actions of suspending an account, restoring it, exporting a workspace and deleting one. Each entry records the action, the account id it concerns, the time it happened and a short plain-language description. Admin entries also record the email address of the account concerned. Entries are append-only in the application, and there is no retention job for them yet. They can remain after account deletion. Some authentication operations can succeed even if a subsequent audit write fails.

Passwords are handled by Firebase Authentication. The Axis backend does not receive or store your password; the sign-in form passes credentials to Firebase. Billing is currently sandbox-only. The intended paid flow uses a payment provider for card details; Axis stores the subscription identifier and status, not card numbers.

## Who can reach it

Ordinary client access to a cloud workspace is scoped to a signed-in session for its own account. Privileged server and administrative access are described below. The database rules scope reads to the owner, and writes from the browser are denied entirely: every change goes through the server API, which verifies your session, validates the data against the same schema the app uses, and only then writes.

The service is run by one person, and the server holds the credentials that any server needs to work.

The administrator can see account-level records: your email, your plan, your usage counts. The administrator can also export a whole workspace from the admin screen, which means every task, description, checklist item, link and note in it. That export exists for two reasons: a support request where you have asked for help with your own data, and handling a deletion properly. The stated policy limits this export to those purposes.

There is no screen that lists someone's tasks for browsing. The export is a deliberate action taken on one account and requires a successful audit write before data is returned.

## What is not done

Our policy is no advertising, analytics tracking, tracking pixels or session recording, no sale of your data, and no use of your workspace or support messages to train models. The website and app depend on hosting, authentication and cloud providers; their ordinary service logs and processing are not covered by a claim of zero network traffic.

## Cookies and browser storage

The app keeps a small set of things in your browser. There are no advertising cookies.

Device preferences include theme, density, motion and local first-run state. Workspace-scoped browser storage remembers filters (which can contain search text and project or goal identifiers), the daily opening-slice dismissal, recent command-palette selections and the Agent activity completion mark. The mark records a timestamp, not live agent activity. These device-local records are separate from the workspace export. Older unscoped completion marks are retained but not used to infer an account’s visit history.

In local mode the workspace itself is stored under `axis.workspace.v1`, and that copy is the record, so clearing your browser's stored data removes it. That is why export exists. If a stored workspace cannot be read, the app attempts to keep the unreadable copy beside it (`axis.workspace.v1.corrupt.*`) so it can be recovered rather than silently replaced.

In cloud mode the server holds the workspace, and the browser still keeps one copy that matters. When a save fails, the app attempts to store the whole workspace on this device under an account-scoped `axis.pending-draft.v1:<account>` key. The matching account can restore or discard the copy; the matching draft is cleared after acknowledgement, not just after pressing Restore. Older unscoped drafts are preserved and not automatically assigned to an account. If storage is unavailable or full, the app cannot promise a recovery copy and advises export before leaving. Browser copies and downloaded exports may remain on your device after sign-out or account deletion.

A session-only reload timestamp helps prevent repeated automatic reloads after a failed application update. Sign-in keeps its session in Firebase's own storage.

## Keeping it, moving it, deleting it

Your work is yours. Export it as JSON or Markdown at any time, on any plan, including after you cancel.

You can archive, restore or permanently delete individual tasks and projects, and request account deletion from the account page. The deletion sequence cancels any existing subscription first; a cancellation failure blocks deletion so you are not left paying for a deleted account. On completion the server removes the workspace and Firebase sign-in record. Audit records, provider records and copies on your device are separate; no blanket erasure or retention deadline is claimed. Export before deleting: the removed workspace cannot be recovered through the app.

If a request needs a person rather than a button, use [Contact](/contact). Do not include passwords or access tokens.

## Changes to this page

Our policy is to update this page on the same day as a change in what is stored or who can reach it, and update its publication date. The changelog records the change in the product; this page records it in plain language.

## Actions

- Write to Ahmed → mailto:ahmed@ahmdmshazly.me
- Read the terms → `/terms`
- Read about security → `/security`
