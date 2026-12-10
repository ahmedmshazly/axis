import { Link } from 'react-router-dom';
import { APP_URL, BRAND_NAME } from '../brand.js';
import { CtaRow, Lede, PageShell } from './shared.js';

// Pricing. Four things and nothing else: what it costs, what each tier gives
// you, what happens if you cancel, and how to start. Prices are decided:
// Free at $0, Pro at $6 a month or $48 a year with a 14-day trial. Billing is
// not connected yet, so the page says plainly that nothing is charged today.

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
        The free plan costs nothing and covers a real working week. Pro is $6 a month or $48 a year if you want the higher limits. There
        is one paid plan, no team plan, and no per-person pricing: {BRAND_NAME} is a board for one person.
      </Lede>

      <h2>The two plans</h2>

      <h3>Free</h3>
      <p className="price-figure">$0</p>
      <p className="price-note">No card required. No trial clock. No ads.</p>
      <p>
        5 projects and 200 active tasks, with the whole core loop: capture, Inbox, board, Matrix, Focus, recurrence, search, export and
        archive. The caps are not yet enforced in the app, so today you get the whole product either way.
      </p>

      <h3>Pro</h3>
      <p className="price-figure">$6 a month, or $48 a year</p>
      <p className="price-note">
        $48 a year works out at $4 a month, so the annual plan saves $24 over paying monthly. Prices in USD only.
      </p>
      <p>
        100 projects and 500 tasks, and a configurable done-age policy. Everything in Free is included.
      </p>
      <p>
        <strong>14-day trial, no card.</strong> Fourteen days covers two full work weeks. No card is taken for the trial, and a trial
        converts to paid only if you explicitly choose to pay.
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
            <td>Yes</td>
            <td>Yes</td>
          </tr>
          <tr>
            <td>Email verification, password reset, accessibility (keyboard, focus, contrast)</td>
            <td>Yes</td>
            <td>Yes</td>
          </tr>
          <tr>
            <td>Done-age policy</td>
            <td>Default policy</td>
            <td>Configurable policy</td>
          </tr>
          <tr>
            <td>Documentation</td>
            <td>This site</td>
            <td>This site</td>
          </tr>
          <tr>
            <td>Ads, sale of your data</td>
            <td>None</td>
            <td>None</td>
          </tr>
        </tbody>
      </table>
      </div>

      <p>
        Export, delete, password reset, email verification and accessibility are never gated behind payment.
      </p>

      <h2>Downgrade and cancellation</h2>
      <ul>
        <li>Cancel anytime, in the app, in one place.</li>
        <li>Paid access continues until the end of the current billing period.</li>
        <li>On downgrade, nothing is deleted: projects and tasks above the free caps become view-only.</li>
        <li>Export stays fully available after downgrade and after cancellation.</li>
        <li>Data is deleted only when you ask for it.</li>
        <li>A failed payment never deletes data: the account drops to Free and you are told.</li>
      </ul>

      <h2>How to start</h2>
      <p>
        There is no payment to make. Billing is not connected yet. The way to try {BRAND_NAME} today is the{' '}
        <Link to="/demo">interactive demo</Link>, which runs on fictional example data and keeps everything in your browser. You can
        also <a href={APP_URL}>create an account</a> in the app, and the{' '}
        <Link to="/getting-started">getting-started guide</Link> walks through the loop step by step.
      </p>
      <CtaRow />
    </PageShell>
  );
}
