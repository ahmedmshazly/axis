// Shared building blocks for the editorial pages. Each page states its own
// words; these only hold the shape: a display head, numbered steps, prose
// with a reading measure, and the closing action row.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { APP_URL } from '../brand.js';

export function EdPage({
  title,
  description,
  eyebrow,
  heading,
  lede,
  children,
}: {
  title: string;
  description: string;
  eyebrow: string;
  heading: ReactNode;
  lede?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="ed">
      <Seo title={title} description={description} />
      <section className="ed-hero ed-hero--page">
        <div className="ed-wrap">
          <p className="ed-eyebrow">{eyebrow}</p>
          <h1 className="ed-display ed-display--page">{heading}</h1>
          {lede ? <p className="ed-lede">{lede}</p> : null}
        </div>
      </section>
      {children}
    </div>
  );
}

export function EdStep({ num, title, children }: { num: string; title: string; children: ReactNode }) {
  return (
    <div className="ed-step">
      <p className="ed-step-num">{num}</p>
      <div className="ed-step-body">
        <h2 className="ed-h3">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function EdBlock({ heading, children }: { heading?: string; children: ReactNode }) {
  return (
    <section className="ed-section">
      <div className="ed-wrap">
        <div className="ed-section-head">
          <span className="ed-num" aria-hidden="true" />
          <div className="ed-section-body">
            {heading ? <h2 className="ed-h2">{heading}</h2> : null}
            <div className="ed-prose">{children}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function EdClose({
  heading,
  lede,
  primaryLabel = 'Start free',
  primaryHref = APP_URL,
  secondary,
  note,
}: {
  heading: string;
  lede?: ReactNode;
  primaryLabel?: string;
  primaryHref?: string;
  secondary?: { to: string; label: string };
  note?: ReactNode;
}) {
  return (
    <section className="ed-close">
      <div className="ed-wrap">
        <h2 className="ed-display">{heading}</h2>
        {lede ? <p className="ed-lede">{lede}</p> : null}
        <div className="ed-actions">
          <a className="ed-button ed-button--solid" href={primaryHref}>
            {primaryLabel}
          </a>
          {secondary ? (
            <Link className="ed-text-link" to={secondary.to}>
              {secondary.label}
            </Link>
          ) : null}
        </div>
        {note ? <p className="ed-close-note">{note}</p> : null}
      </div>
    </section>
  );
}
