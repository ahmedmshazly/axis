import { Link } from 'react-router-dom';
import { APP_URL, BRAND_NAME } from '../brand.js';
import { CtaRow, Lede, PageShell } from './shared.js';

// Pricing. The prices are decided: Free at $0, Pro at $6 a month or $48 a
// year with a 14-day trial. Billing is not connected yet, so the page states
// plainly that nothing is charged today. No figure here is a proposal any
// more, and no figure appears in a currency other than USD.

export function PricingPage() {
  return (
    <PageShell
      title="Pricing"
      description="axis. pricing: free forever with no card, or Pro at $6 a month or $48 a year with a 14-day trial. Billing is not switched on yet, so nothing is charged today."
      heading="Pricing"
    >
      <div className="page-notice" role="note" aria-label="Billing status notice">
        <p>
          <strong>Billing is not switched on yet. Nothing is charged today.</strong>
        </p>
        <p>
          There is no checkout on this site, and no card is taken anywhere. These are the prices that will apply when billing opens:
          Free at $0, Pro at $6 a month or $48 a year. The free plan&apos;s caps are not yet enforced in the app, so today you get the
          whole product either way.
        </p>
      </div>

      <Lede>
        The shape is freemium, as the category works: a free tier that covers a real working week, and one flat solo paid tier. There is
        no team plan, and no per-seat pricing — {BRAND_NAME} is a personal board for one person.
      </Lede>

      <h2>The two plans</h2>

      <h3>Free</h3>
      <p className="price-figure">$0</p>
      <p className="price-note">No card required. No trial clock. No ads.</p>
      <p>
        Free covers a real working set, not a demo: <strong>5 projects</strong> and <strong>200 active tasks</strong>. Those caps are not
        yet enforced in the app. If measured usage shows a normal solo workspace runs past 200 tasks, the cap has to rise: a cap a normal
        user hits in week one is crippleware, and crippleware does not convert, it churns.
      </p>

      <h3>Pro</h3>
      <p className="price-figure">$6 a month, or $48 a year</p>
      <p className="price-note">
        $48 a year works out at $4 a month, so the annual plan saves $24 over paying monthly. Prices in USD only.
      </p>
      <p>
        Pro lifts the workspace caps to <strong>500 tasks</strong> and <strong>100 projects</strong>, and adds a configurable done-age
        policy. Advanced filters, saved views and Focus history are planned for Pro, and are not listed as included until they ship.
      </p>
      <p>
        <strong>14-day trial, no card.</strong> Fourteen days covers two full work weeks — enough for the habit to form or fail honestly.
        No card is taken for the trial, and a trial converts to paid only if you explicitly choose to pay. There is no silent
        auto-conversion from a card taken &ldquo;for verification&rdquo;.
      </p>

      <h2>Free vs Pro</h2>
      <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">What you get</th>
            <th scope="col">Free ($0)</th>
            <th scope="col">Pro ($48/yr or $6/mo)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Core loop: capture, Inbox, board (list and Matrix), Focus</td>
            <td>Yes</td>
            <td>Yes</td>
          </tr>
          <tr>
            <td>Projects and sections</td>
            <td>Up to 5 projects (not yet enforced in the app)</td>
            <td>Up to 100 projects</td>
          </tr>
          <tr>
            <td>Active tasks</td>
            <td>Up to 200 (not yet enforced in the app)</td>
            <td>Up to 500 tasks</td>
          </tr>
          <tr>
            <td>Eisenhower Matrix, Focus, search, archive and restore</td>
            <td>Yes, without restriction</td>
            <td>Yes</td>
          </tr>
          <tr>
            <td>Recurrence, in-app reminders, offline shell</td>
            <td>Yes</td>
            <td>Yes</td>
          </tr>
          <tr>
            <td>Export (JSON and Markdown), task and project delete</td>
            <td>Yes — free forever, never gated</td>
            <td>Yes</td>
          </tr>
          <tr>
            <td>Email verification, password reset, accessibility (keyboard, focus, contrast)</td>
            <td>Yes — free forever, never gated</td>
            <td>Yes</td>
          </tr>
          <tr>
            <td>Done-age policy</td>
            <td>Default policy</td>
            <td>Configurable policy</td>
          </tr>
          <tr>
            <td>Advanced filters, saved views, Focus history / weekly review</td>
            <td>No</td>
            <td>Planned, not yet built — not included until it ships</td>
          </tr>
          <tr>
            <td>Support</td>
            <td>Documentation on this site</td>
            <td>Email support once a support channel exists — no response time is promised before then</td>
          </tr>
          <tr>
            <td>Ads, sale of your data</td>
            <td>None</td>
            <td>None</td>
          </tr>
        </tbody>
      </table>
      </div>

      <h2>Free forever, whatever happens to the price</h2>
      <p>
        Export, delete, password reset, email verification, and accessibility are rights, not features. Gating them would make the tool
        hard to leave, and a tool that is hard to leave is eventually hard to stay with. They are never gated behind payment — not now,
        not in a later pricing change.
      </p>

      <h2>Downgrade and cancellation</h2>
      <ul>
        <li>Cancel anytime, in the app, in one place, without contacting support.</li>
        <li>Paid access continues until the end of the current billing period.</li>
        <li>
          <strong>On downgrade, no data is lost.</strong> Projects and tasks above the free caps become view-only until you upgrade
          again or archive or delete content down to the caps. Export stays fully available after downgrade and after cancellation.
        </li>
        <li>
          Deletion happens only when you ask for it. A cancelled account&apos;s data is not deleted after a fixed period — that pattern
          is explicitly rejected.
        </li>
        <li>A failed payment never silently deletes data: the account drops to Free (view-only over the caps) and you are told.</li>
      </ul>

      <h2>What this page does not contain</h2>
      <p>
        No customer counts, no testimonials, no ratings, no &ldquo;most popular&rdquo; badge, no feature listed as included before it ships,
        and no price in any currency other than USD.
      </p>

      <h2>What to do now</h2>
      <p>
        There is no payment to make — billing is not connected yet. The way to try {BRAND_NAME} today is the{' '}
        <Link to="/demo">interactive demo</Link> — fictional example data, nothing you type leaves your browser — or{' '}
        <a href={APP_URL}>create an account</a> in the app, and the{' '}
        <Link to="/getting-started">getting-started guide</Link> walks through the loop step by step.
      </p>
      <CtaRow />
    </PageShell>
  );
}
