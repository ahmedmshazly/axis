import { Link } from 'react-router-dom';
import { BRAND_NAME } from '../brand.js';
import { CtaRow, Lede, PageShell } from './shared.js';

// Security — ONLY verified facts. Sources: Phase 3 Slice 15 (auth
// verification, reset, resend), Slice 18 (D-40 write budget, D-43
// ownership-scoped rules, emulator isolation 47/47), Phase 0 (encryption
// via Firebase defaults, no secrets in the public repo history). What is
// NOT claimed is stated as plainly as what is: no compliance
// certification, no independent audit, no bug-bounty programme
// (vulnerability disclosure is Phase 8). Do NOT claim "deny-all rules" —
// D-43 superseded that with ownership-scoped reads.

export function SecurityPage() {
  return (
    <PageShell
      title="Security"
      description="How axis. protects your workspace: sign-in, per-account isolation, and export of your own data."
      heading="Security"
    >
      <Lede>
        What protects your workspace, stated as it was verified — and what is not claimed, stated just as plainly. There are no legal
        pages on this site yet (privacy policy and terms are a later phase), so this page is about the shipped build, not about promises.
      </Lede>

      <h2>Sign-in</h2>
      <p>
        In cloud mode you sign in with Google or with email and password, through Firebase Auth. Email sign-in requires verifying your
        email address, and a password reset is available if you forget yours — both shipped with the auth work, along with resending a
        verification email. In local mode there is no account at all, and the workspace stays in your browser. See{' '}
        <Link to="/features/sign-in">sign in</Link>.
      </p>

      <h2>Your workspace is yours alone</h2>
      <p>
        The database rules are ownership-scoped: an account can read only its own workspace documents, and only while signed in as that
        account. Everything else is denied by default. This is the current posture — an earlier deny-everything rule was replaced by
        ownership-scoped reads so the signed-in owner can read their own data, and the change is recorded as such rather than described
        as the old rule.
      </p>
      <p>
        That isolation was verified with emulator tests: 47 of 47 isolation checks pass, covering the rules layer and the API layer —
        including checks that one account cannot read another account&apos;s workspace and cannot write to it.
      </p>

      <h2>Writes go through the server, not the browser</h2>
      <p>
        Client-direct writes to the database are denied. Every write goes through the server API, which re-validates it against the same
        shared schema the client uses, so a malformed or out-of-range write cannot bypass validation by going around the app. The API
        also enforces the per-user write budget: 200 writes per user per day. Over that budget, the API answers 429 with a{' '}
        <code>Retry-After</code> header (seconds until midnight UTC) and a plain-language error — and a save is never silently dropped:
        the client keeps the local state and the queued change.
      </p>

      <h2>Encryption</h2>
      <p>
        Data is encrypted in transit and at rest through the Firebase defaults — the platform&apos;s standard transport and storage
        encryption, as recorded in the Phase Zero assessment. No separate encryption layer is claimed, and no key management of our own is
        described, because there is none.
      </p>

      <h2>Your data stays yours</h2>
      <p>
        Export your work as Markdown or JSON, in full, at any time — export is free forever and never gated. You can delete tasks and
        projects permanently (behind a confirmation). Account deletion is available on request, with an export offered first. And the
        public repository history was checked in Phase Zero and contains no secrets.
      </p>

      <h2>What is not claimed</h2>
      <ul>
        <li>
          <strong>No compliance certification.</strong> There is no SOC 2, GDPR, or other compliance claim — none has been sought and
          none is held.
        </li>
        <li>
          <strong>No independent security audit.</strong> The checks above are the project&apos;s own emulator and verification tests,
          not an audit by an outside party.
        </li>
        <li>
          <strong>No bug-bounty programme.</strong> There is no paid route for reporting a vulnerability, and no public disclosure
          process yet — vulnerability disclosure is later-phase work.
        </li>
      </ul>
      <p>
        If any of the above changes — an audit is commissioned, a certification is earned, or a disclosure process opens — this page will
        say so, with the date it happened. Until then, the honest statement is the one above.
      </p>
      <CtaRow />
    </PageShell>
  );
}
