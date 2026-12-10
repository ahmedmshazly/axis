import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { BRAND_NAME } from '../brand.js';

// Shared shell for the Phase 4 pages-B routes (solutions, pricing, about,
// getting-started, FAQ, changelog, security). Same contract as the scaffold
// PageShell in pages.tsx: correct <h1>, correct SEO, no legal links, no
// fabricated claims. Copy rules (BRAND_GUIDELINES.md §7): every capability
// named must exist in the shipped Phase 3 build; no team, integration,
// mobile-app or automated-scheduling claims; pricing figures only as the
// Phase 1 proposal, labelled as such.

export function PageShell({
  title,
  description,
  heading,
  children,
}: {
  title: string;
  description: string;
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <article className="page">
      <Seo title={title} description={description} />
      <h1>{heading}</h1>
      {children}
    </article>
  );
}

// Lead paragraph under the heading.
export function Lede({ children }: { children: React.ReactNode }) {
  return <p className="page-lede">{children}</p>;
}

// The loop in one line, used to close most pages-B pages.
export function LoopLine() {
  return (
    <p>
      The loop is the same everywhere in {BRAND_NAME}: capture anything in seconds, sort it by what is important versus merely urgent,
      and focus on one next action. See the <Link to="/features">features</Link> or try it in the{' '}
      <Link to="/demo">interactive demo</Link> — the demo runs on fictional example data and nothing you type leaves your browser.
    </p>
  );
}

// Primary call-to-action row for pages-B pages: demo first (D-66), then
// getting started. Never a sign-up or purchase link — there is no sign-up
// yet and no payment is taken.
export function CtaRow() {
  return (
    <p className="page-actions">
      <Link className="button primary" to="/demo">
        Try the interactive demo
      </Link>
      <Link className="button" to="/getting-started">
        Getting started
      </Link>
    </p>
  );
}

// "What this page does not claim" block, shared wording for the solutions
// pages. Each page passes its own list of non-features.
export function NotForYou({ items }: { items: string[] }) {
  return (
    <section aria-labelledby="not-for-you">
      <h2 id="not-for-you">What {BRAND_NAME} does not do for you</h2>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
