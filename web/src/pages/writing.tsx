// Writing. Points at the archive on his own site rather than copying it,
// and names three pieces with real links so a reader has somewhere to start.
import { EdPage } from './ed.js';

const PIECES: Array<{ title: string; kind: string; date: string; line: string; href: string }> = [
  {
    title: 'The Third Answer',
    kind: 'Essay',
    date: 'November 2026',
    line: 'SQL answers unknown and then throws the answer away. Notes on a rules engine that is forbidden to do that.',
    href: 'https://ahmdmshazly.me/writing/the-third-answer',
  },
  {
    title: 'DuckDB Runs Your Query Twice',
    kind: 'Method',
    date: 'December 2026',
    line: 'What the query planner does behind a result you thought was one pass.',
    href: 'https://ahmdmshazly.me/writing/duckdb-runs-your-query-twice',
  },
  {
    title: 'A Month Is Not a Number',
    kind: 'Case law',
    date: 'November 2026',
    line: 'On the arithmetic of dates, and the assumptions that break when a month is treated as a unit.',
    href: 'https://ahmdmshazly.me/writing/a-month-is-not-a-number',
  },
];

export function WritingPage() {
  return (
    <EdPage
      title="Writing"
      description="Ahmed Elshazlly writes about data systems, defaults, and the places where software fails quietly. The full archive is on his own site."
      eyebrow="Writing"
      heading="Notes from the same territory."
      lede="Ahmed writes about data systems and the places where they fail quietly: defaults that outlive their readers, NULLs that mean unknown, caches that answer faster than the truth, migrations that refuse to run at the worst moment. Most pieces start from a real incident and end with the check that would have caught it."
    >
      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">01</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">Three to start with.</h2>
              <div className="ed-index">
                {PIECES.map((p, i) => (
                  <a className="ed-index-row" href={p.href} key={p.href} rel="noreferrer">
                    <span className="ed-index-n">{String(i + 1).padStart(2, '0')}</span>
                    <span className="ed-index-name">{p.title}</span>
                    <span className="ed-index-line">
                      {p.kind}, {p.date}. {p.line}
                    </span>
                    <span className="ed-index-arrow" aria-hidden="true">
                      →
                    </span>
                  </a>
                ))}
              </div>
              <p className="ed-linkrow">
                <a className="ed-text-link" href="https://ahmdmshazly.me/writing" rel="noreferrer">
                  The full archive, on his own site
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">02</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">Why it is here.</h2>
              <div className="ed-body">
                <p>
                  Everything in the archive is his own work, published on his own site. This page points at it rather than
                  copying it, so there is one version of each piece and one place where a correction lands.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </EdPage>
  );
}
