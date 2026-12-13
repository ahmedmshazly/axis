// OD-61 / Part 64: comparison-first pricing. Public display only; no checkout.
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { APP_URL } from '../brand.js';
import { routeHead } from '../route-head.js';
import '../styles/pricing.css';

const HEAD = routeHead('/pricing');
// Presentation snapshot of the existing plan contract. The Part 64 contract
// test checks these against domain, entitlements, Account, Settings and Terms.
const FREE = { projects: 5, tasks: 200, price: 0 };
const PRO = { projects: 100, tasks: 500, monthly: 6, annual: 48 };
const TRIAL_DAYS = 14;
const ARCHIVE = { free: '30 days (default)', pro: '7, 14, 30, 90 days, or never' };
const ROWS = [
  ['Price', `$${FREE.price}`, `$${PRO.monthly} monthly / $${PRO.annual} yearly (proposed)`],
  ['Projects', FREE.projects, PRO.projects],
  ['Active tasks', FREE.tasks, PRO.tasks],
  ['Capture, Inbox, Board, Matrix, Focus', 'Included', 'Included'],
  ['Projects, goals, recurrence, Waiting, search, archive', 'Included', 'Included'],
  ['JSON and Markdown export', 'Included', 'Included'],
  ['Finished tasks leave the board', ARCHIVE.free, ARCHIVE.pro],
  ['Card required', 'No', 'No card for trial'],
  ['Ads or sale of data', 'None under current policy', 'None under current policy'],
] as const;

function Capacity({ projects, tasks }: { projects: number; tasks: number }) {
  return <dl className="pricing-capacity"><div><dt>Projects</dt><dd>{projects}</dd></div><div><dt>Active tasks</dt><dd>{tasks}</dd></div></dl>;
}

export function PricingPage() {
  return <div className="ed axis-pricing">
    <Seo title={HEAD.title} description={HEAD.description} />
    <section className="pricing-hero">
      <div className="ed-wrap">
        <p className="pricing-eyebrow">Pricing</p>
        <h1>Free to work.<br />{' '}Pro for more room.</h1>
        <p className="pricing-lede">Free includes the working loop. Pro adds room and a choice of archive timing.</p>
        <aside className="pricing-notice"><strong>Billing is in sandbox testing.</strong> The Pro prices below are proposed USD prices. Live payments are not available.</aside>
        <div className="pricing-plans">
          <article className="pricing-plan">
            <header><h2>Free</h2><span className="pricing-meta">No trial clock</span></header>
            <p className="pricing-price">${FREE.price}</p>
            <p className="pricing-plan-note">No card required.</p>
            <Capacity projects={FREE.projects} tasks={FREE.tasks} />
            <p>Capture, organise, focus and export your work.</p>
            <a className="ed-button ed-button--solid" href={APP_URL}>Start free</a>
          </article>
          <article className="pricing-plan pricing-pro">
            <header><h2>Pro</h2><span className="pricing-meta">Proposed pricing</span></header>
            <p className="pricing-price">${PRO.monthly} <span>/ month</span></p>
            <p className="pricing-plan-note"><strong>${PRO.annual} / year</strong> · Equivalent to ${PRO.annual / 12} a month, ${PRO.monthly * 12 - PRO.annual} less than twelve monthly payments.</p>
            <Capacity projects={PRO.projects} tasks={PRO.tasks} />
            <p>Same working loop, higher limits and configurable archive timing.</p>
            <a className="ed-button" href="#trial">Read about the trial</a>
          </article>
        </div>
      </div>
    </section>
    <section className="pricing-section" aria-labelledby="compare-heading">
      <div className="ed-wrap">
        <p className="pricing-eyebrow">Compare</p>
        <h2 id="compare-heading">What changes, and what does not.</h2>
        <table className="pricing-table">
          <caption>Plan comparison · USD</caption>
          <thead><tr><th scope="col">Feature</th><th scope="col">Free</th><th scope="col">Pro</th></tr></thead>
          <tbody>{ROWS.map(([label, free, pro]) => <tr key={label}><th scope="row">{label}</th><td>{free}</td><td>{pro}</td></tr>)}</tbody>
        </table>
        <p className="pricing-note">Active means not archived. Archiving a task or project frees its active slot. Goals do not use project slots. Separate workspace storage and service limits still apply. A previously saved archive timing can remain after a downgrade.</p>
      </div>
    </section>
    <section className="pricing-section" aria-labelledby="changes-heading">
      <div className="ed-wrap">
        <p className="pricing-eyebrow">Trial and changes</p>
        <h2 id="changes-heading">Keep your work at every stage.</h2>
        <div className="pricing-panels">
          <article id="trial" tabIndex={-1}><p className="pricing-eyebrow">01 / Trial</p><h3>{TRIAL_DAYS} days</h3><p>Start the {TRIAL_DAYS}-day trial from your signed-in account page when eligible. One trial per account, no card. Trial expiry returns the account to Free.</p></article>
          <article><p className="pricing-eyebrow">02 / After a paid period</p><h3>Work remains</h3><p>The intended cancellation policy keeps access through the paid period, then returns the account to Free. Existing work remains accessible; above-cap creation is blocked until usage falls below the limit.</p></article>
          <article><p className="pricing-eyebrow">03 / At any point</p><h3>Export everything</h3><p>JSON and Markdown export are not paywalled, including after a downgrade. The intended payment-failure policy returns the account to Free without deleting work.</p></article>
        </div>
        <p className="pricing-note">Paid checkout is not live yet; billing is currently in sandbox testing and no checkout is offered on this site.</p>
      </div>
    </section>
    <section className="pricing-section pricing-close">
      <div className="ed-wrap">
        <p className="pricing-eyebrow">Questions</p>
        <h2>Start free, or read the details.</h2>
        <p className="pricing-lede">Use the free workspace. Read the terms and contact information before making a paid-plan decision.</p>
        <div className="pricing-actions"><a className="ed-button ed-button--solid" href={APP_URL}>Start free</a><Link className="ed-button" to="/terms">Read the terms</Link><Link className="pricing-text-link" to="/contact">Contact information</Link></div>
      </div>
    </section>
  </div>;
}
