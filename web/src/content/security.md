---
route: /security
title: Security
description: Authentication, ownership rules, server-side writes, recovery boundaries and security assurance limits.
h1: Security
---

How Axis is designed to protect your work, and what it does not claim.

## Sign-in

Cloud mode signs in through Firebase Authentication: Google, or an email address and a password. Email sign-in requires verifying the address before the account works, a reset link is available if you forget the password, and a verification email can be resent.

Passwords are handled by Firebase Authentication. The Axis backend does not receive or store your password; the sign-in form passes credentials to Firebase.

You can sign out of every session at once from the account page. The server revokes refresh tokens and checks revocation on authenticated API calls.

Local mode has no sign-in at all, because there is no account: the workspace stays in your browser.

## Ownership and privileged access

Firestore rules permit an authenticated account to read its own private subtree and deny direct client writes. Everything outside that subtree is denied by default.

Privileged server credentials bypass client rules. The founder-only API checks an allowlist of authenticated account IDs. Its administrator can export a whole workspace for support or deletion, under the stated policy. Export requires a successful audit write first; other audit failure handling varies by operation.

## Every write goes through the server

The app never writes to the database itself. Every change is sent to the server API, which verifies the session, checks the account, and validates the data against the same schema the app uses before it writes anything. These checks are intended to reject malformed or out-of-range changes even when the client is bypassed. They do not constitute a proof of immunity to defects.

The API implements a budget of 200 writes per account per day for ordinary limited plans; the founder unlimited entitlement is exempt. Past it, the server returns a rate-limit error and retry time. The app attempts to keep a recovery copy and reports storage failure if it cannot.

## Transport and storage

Production uses HTTPS, and hosting configurations set Content Security Policy, nosniff and a strict-origin-when-cross-origin referrer policy. The application CSP permits required Google sign-in endpoints and specific inline-script hashes.

Cloud storage relies on Firebase platform encryption defaults. There is no separate Axis encryption layer, end-to-end encryption or independent key management claimed here. Local workspace data and recovery copies rely on browser/device protection; an unlocked browser profile may expose them.

## Your data stays yours

Export everything as JSON or Markdown, at any time, on any plan, including after you cancel. Account deletion cancels any existing subscription before removing the workspace and sign-in record, and blocks deletion if cancellation fails. Billing is currently sandbox-only.

The privacy page lists exactly what is stored, where it lives, and who can reach it. The terms page covers the rest of the agreement.

## What is not claimed

- **No compliance certification.** No SOC 2, no ISO 27001, no GDPR certification. None has been sought and none is held.
- **No independent security audit.** The evidence behind this page is the project's own: the Firestore rules file, API validation, and automated isolation test suite. This is not an audit by an outside party.
- **No bug bounty, and no formal disclosure process.** There is no paid route for reporting a vulnerability and no published policy yet. If you find something, use [Contact](/contact) with a minimal description and reproduction steps. Do not include other users' data, passwords or tokens. No response time or fix date is guaranteed.

If any of that changes, this page changes on the same day and says what changed.

## Actions

- Write to Ahmed about a security issue → mailto:ahmed@ahmdmshazly.me
- Read the privacy page → `/privacy`
- Read the terms → `/terms`
