---
route: /security
title: Security
description: How Axis protects your workspace: sign-in, a rules file that lets an account read only its own data, server-side writes, and what is not claimed.
h1: Security
---

What protects your workspace, stated as far as it has been checked. And what is not claimed, stated just as plainly.

## Sign-in

Cloud mode signs in through Firebase Authentication: Google, or an email address and a password. Email sign-in requires verifying the address before the account works, a reset link is available if you forget the password, and a verification email can be resent.

Passwords are hashed and held by Firebase. Axis never receives your password and never stores it.

You can sign out of every session at once from the account page. That revokes the refresh tokens, so a session on a machine you no longer use stops working rather than expiring eventually.

Local mode has no sign-in at all, because there is no account: the workspace stays in your browser.

## Your workspace is yours alone

The database rules are one short file, and they do one thing. A signed-in account can read its own workspace subtree and nothing else. Writes are denied for everyone at that layer, so no browser can write to the database directly. Everything outside that subtree is denied by default.

One exception, and it is a person rather than a rule. The administrator can export a whole workspace from the admin screen, for a support request or a deletion. It is not used for anything else, and every admin action is written to the audit log.

## Every write goes through the server

The app never writes to the database itself. Every change is sent to the server API, which verifies the session, checks the account, and validates the data against the same schema the app uses before it writes anything. A malformed or out-of-range change cannot get in by going around the app.

The API also enforces a budget of 200 writes per account per day. Past it, the server answers with a rate-limit error and a time to retry, and the app keeps your change and tells you, rather than dropping it silently.

## Transport and storage

Traffic to the app is HTTPS. The site and the API send a content security policy that allows scripts only from the app itself and from Google's sign-in endpoints, plus nosniff and a referrer policy that does not leak the address you came from.

Data at rest is encrypted by the Firebase platform's defaults. There is no separate encryption layer of our own and no key management of our own, so none is claimed here.

## Your data stays yours

Export everything as JSON or Markdown, at any time, on any plan, including after you cancel. Deleting an account cancels any subscription first, then removes the workspace and the sign-in record, so nobody ends up charged for an account they can no longer sign in to.

The privacy page lists exactly what is stored, where it lives, and who can reach it. The terms page covers the rest of the agreement.

## What is not claimed

- **No compliance certification.** No SOC 2, no ISO 27001, no GDPR certification. None has been sought and none is held.
- **No independent security audit.** The checks behind this page are the project's own: the rules file, the API's validation, and the isolation tests run against the Firebase emulator. That is not the same as an audit by an outside party.
- **No bug bounty, and no formal disclosure process.** There is no paid route for reporting a vulnerability and no published policy yet. If you find something, write to ahmed@ahmdmshazly.me and say what you found. It will be read, and it will be fixed.

If any of that changes, this page changes on the same day and says what changed.

## Actions

- Write to Ahmed about a security issue → mailto:ahmed@ahmdmshazly.me
- Read the privacy page → `/privacy`
