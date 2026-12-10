import { Link } from 'react-router-dom';
import { APP_URL, BRAND_NAME } from '../brand.js';
import { CtaRow, Lede, PageShell } from './shared.js';

// Pricing — Phase 1 PROPOSAL (PRICING.md §§6–7; D-04, P-05 pending).
// Every figure on this page is a proposal, labelled as such, and no payment
// is taken: no purchase flow, no checkout, no Buy/Subscribe button. CTAs
// go to /demo and /getting-started only.

export function PricingPage() {
  return (
    <PageShell
      title="Pricing — proposed, not final"
      description="Proposed pricing for axis.: free for a real week's work, and a paid tier proposed at $48 a year. Not final — no payment is taken."
      heading="Pricing — proposed, not final"
    >
      <div className="page-notice" role="note" aria-label="Proposed pricing notice">
        <p>
          <strong>Proposed pricing — not final commercial terms. No payments are being taken.</strong>
        </p>
        <p>
          The figures below are a proposal from the pricing research, not a price you can pay. There is no checkout on this site, no card
          is taken anywhere, and the price will only become final once the launch preconditions are met and the founder decides. The free
          tier&apos;s caps are proposed, not yet enforced in the app.
        </p>
      </div>

      <Lede>
        The shape is freemium, as the category works: a free tier that covers a real working week, and one flat solo paid tier. There is
        no team plan, and no per-seat pricing — {BRAND_NAME} is a personal board for one person.
      </Lede>

      <h2>The two plans, as proposed</h2>

      <h3>Free — $0, forever</h3>
      <p className="price-figure">$0</p>
      <p className="price-note">No card required. No trial clock. No ads.</p>
      <p>
        Free covers a real working set, not a demo: the <strong>proposed</strong> caps are <strong>5 projects</strong> and{' '}
        <strong>200 active tasks</strong>. Those caps are a starting proposal, not a measurement — and they are{' '}
        <strong>not yet enforced in the app</strong>. If measured usage shows a normal solo workspace runs past 200 tasks, the cap has
        to rise: a cap a normal user hits in week one is crippleware, and crippleware does not convert, it churns.
      </p>

      <h3>Pro — $48 a year, or $5 a month</h3>
      <p className="price-figure">$48 a year, or $5 a month</p>
      <p className="price-note">
        Proposed: $48 a year billed annually ($4 a month equivalent) is the price to test first; $36 a year is the fallback if that test
        fails. Monthly is $5 a month. Prices in USD only.
      </p>
      <p>
        $48 a year sits just under the cheapest credible full-featured solo rival and 20% below the $60-a-year solo plans — because{' '}
        {BRAND_NAME} has fewer features than those products (no calendar layout, no native mobile apps, no integrations, no automated
        scheduling), charging at or above their price at launch would not be justified. The honest statement is that $36–$48 a year is
        the justified range, $48 is the test-first price, and $36 is the fallback — not that $48 is proven. No price test with real
        buyers has been run.
      </p>
      <p>
        <strong>14-day trial, no card.</strong> Fourteen days covers two full work weeks — enough for the habit to form or fail honestly.
        No card is taken for the trial, and a trial converts to paid only if you explicitly choose to pay. There is no silent
        auto-conversion from a card taken &ldquo;for verification&rdquo;.
      </p>
      <p>
        <strong>30-day money-back window on annual purchases: proposal only.</strong> A 30-day window on annual purchases is proposed,
        matching the convention for yearly plans. It is not a promise you can rely on yet: refund mechanics — who processes a refund, in
        what currency, on what timeline — depend on the payment provider, which is unconfirmed. No refund promise will be published as
        final until the provider confirms it.
      </p>

      <h2>Free vs Pro</h2>
      <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">What you get</th>
            <th scope="col">Free ($0)</th>
            <th scope="col">Pro ($48/yr or $5/mo, proposed)</th>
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
            <td>Up to 5 projects (proposed cap, not yet enforced)</td>
            <td>Within the published workspace caps (500 tasks, 100 projects)</td>
          </tr>
          <tr>
            <td>Active tasks</td>
            <td>Up to 200 (proposed cap, not yet enforced)</td>
            <td>Within the published workspace caps (500 tasks, 100 projects)</td>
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
            <td>Email support only once a support channel exists — no response time is promised before then</td>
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

      <h2>Downgrade and cancellation, as proposed</h2>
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
        and no price in any currency other than USD. Every claim here traces to the pricing research or to the shipped build.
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
