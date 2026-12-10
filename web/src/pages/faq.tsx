import { Link } from 'react-router-dom';
import { BRAND_NAME } from '../brand.js';
import { CtaRow, Lede, PageShell } from './shared.js';

// FAQ — real questions with honest answers only. Native <details> /
// <summary> markup: accessible without JavaScript, keyboard-operable by
// default. Every answer traces to the shipped Phase 3 build or to the
// Phase 1 proposal, labelled as such.

const QA: Array<{ q: string; a: React.ReactNode }> = [
  {
    q: 'What is axis.?',
    a: (
      <p>
        A personal task board for one person. You capture anything that comes to mind, sort it by what is important versus merely
        urgent, and focus on one next action. That loop — capture, sort, focus — is the whole product. It is not a team tool, not a
        calendar, and not a notes app.
      </p>
    ),
  },
  {
    q: 'Can I sign up yet?',
    a: (
      <p>
        No. Public sign-up is not open — the customer platform that would let you create an account is the next phase of work. What you
        can do today is the <Link to="/demo">interactive demo</Link>: a fictional example workspace running in your browser, with no
        account and nothing you type leaving your browser.
      </p>
    ),
  },
  {
    q: 'What does it cost?',
    a: (
      <p>
        Nothing yet, because no payment is taken. The <Link to="/pricing">proposed pricing</Link> is Free at $0 forever and a paid tier
        proposed at $48 a year or $5 a month — but that is a proposal, not final commercial terms. The free tier&apos;s proposed caps are
        5 projects and 200 active tasks, and they are not yet enforced in the app.
      </p>
    ),
  },
  {
    q: 'What does axis. not do?',
    a: (
      <p>
        No teams or sharing, no calendar time-blocking, no automatic scheduling, no native mobile app, no integrations, and no reminders
        that reach you when the app is closed. The honest-limits line in the footer of every page on this site says the same thing, next
        to what the product is.
      </p>
    ),
  },
  {
    q: 'Can I get my data out?',
    a: (
      <p>
        Yes — export your work as Markdown or JSON, in full, at any time. Export is free forever and never gated behind payment. You
        can also delete tasks and projects permanently (behind a confirmation). On the proposed paid tier, downgrading never deletes
        data: over-cap content becomes view-only, and export stays available. See the{' '}
        <Link to="/pricing">proposed pricing</Link> for the downgrade rules.
      </p>
    ),
  },
  {
    q: 'What happens to my data if I delete my account?',
    a: (
      <p>
        Account deletion is available on request, with an export offered first — so you take your data with you before the account goes.
        Deletion happens only when you ask for it: a cancelled subscription on its own never deletes your data.
      </p>
    ),
  },
  {
    q: 'How do I sign in, and what if I forget my password?',
    a: (
      <p>
        In cloud mode you sign in with Google or with email and password. Email sign-in requires verifying your email address, and a
        password reset is available if you forget yours — both are shipped. There is also a local mode that needs no account at all and
        keeps the workspace in your browser. See <Link to="/features/sign-in">sign in</Link> and{' '}
        <Link to="/security">security</Link>.
      </p>
    ),
  },
  {
    q: 'Does it work offline?',
    a: (
      <p>
        Partly. The app has an offline shell you can install on your device, so it opens without a connection. Cloud sync needs a
        connection. It is a web app with an offline shell — not a native mobile app.
      </p>
    ),
  },
  {
    q: 'Will it remind me about tasks?',
    a: (
      <p>
        While the app is open, yes: tasks due soon are shown on the Focus view, and in-app reminders appear while you are using it.
        There are no push reminders that reach you when the app is closed. If you need a reminder outside the app, the app will not
        provide it — that is an honest limit, not a setting you have missed.
      </p>
    ),
  },
  {
    q: 'Is there a mobile app?',
    a: (
      <p>
        No. {BRAND_NAME} is a web app. You can install its offline shell on a phone or tablet, and it works in a mobile browser, but
        there is no native app in any app store, and real-device mobile use is untested. The product is built desktop-web-first.
      </p>
    ),
  },
  {
    q: 'Can I share a board with my team?',
    a: (
      <p>
        No. There is no sharing, no assignment, no roles, and no team billing. The board is yours alone, and the data model is a
        single-owner workspace. Teams are a future segment, not a launch one — the <Link to="/solutions">solutions</Link> pages say so
        plainly, and there is no team page on this site.
      </p>
    ),
  },
  {
    q: 'Where does the demo data go?',
    a: (
      <p>
        Nowhere. The demo runs on fictional example data — the Garden Renovation, Book Club, Language Practice, and Home Studio projects
        — entirely in your browser. Nothing you type into the demo leaves your browser, is stored on a server, or is seen by anyone.
        Close the tab and it is gone.
      </p>
    ),
  },
  {
    q: 'Is my workspace private?',
    a: (
      <p>
        Your workspace is yours alone: the data rules are ownership-scoped, so an account can read only its own workspace, and all
        writes go through the server API rather than directly from the browser. See <Link to="/security">security</Link> for what is
        verified and what is not claimed.
      </p>
    ),
  },
  {
    q: 'Who builds axis.?',
    a: (
      <p>
        One person, Ahmed, who built it for his own day and still uses it daily. There is no company, no team, and no funding behind
        it. See <Link to="/about">about</Link>.
      </p>
    ),
  },
];

export function FaqPage() {
  return (
    <PageShell
      title="FAQ"
      description="Questions about axis., answered plainly — including what it does not do."
      heading="Frequently asked questions"
    >
      <Lede>
        Answered plainly, with the limitation stated in the same place as the claim it qualifies. No answer invents a feature, a price,
        or a promise that is not in the shipped build or the labelled proposal.
      </Lede>
      {QA.map(({ q, a }) => (
        <details key={q}>
          <summary>{q}</summary>
          {a}
        </details>
      ))}
      <CtaRow />
    </PageShell>
  );
}
