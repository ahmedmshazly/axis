// About. One person, one board, and the reason the scope stays narrow.
import { Link } from 'react-router-dom';
import { markSrc } from './section-mark.js';
import { EdPage, EdClose } from './ed.js';

export function AboutPage() {
  return (
    <EdPage
      title="About"
      description="Axis is built by Ahmed Elshazlly, a data engineer in Cairo, for his own working day. One person, no company, and a deliberately narrow scope."
      eyebrow="About"
      heading="Built by one person, for his own day."
      lede="Axis is built by one person, for his own day, and it is still shaped by that use."
    >
      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc("Who.")} alt="" width={22} height={22} aria-hidden="true" />01</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">Who.</h2>
              <div className="ed-body">
                <p>
                  Ahmed Elshazlly is a data engineer from Assiut, now working from Cairo, Egypt. He builds pipelines, writes the
                  validation that decides whether their output can be trusted, and publishes the research behind both.
                </p>
                <p>
                  That background is why this app looks the way it does. Data work teaches you that a number nobody can trace is
                  worse than no number, and that a system which fails quietly is worse than one that fails loudly. Axis is built
                  to the same rule: every task shows where it stands and why it was chosen, and nothing is hidden behind a score.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc("What it is.")} alt="" width={22} height={22} aria-hidden="true" />02</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">What it is.</h2>
              <div className="ed-body">
                <p>
                  A board, a matrix and a focus list, on top of one list of tasks. Capture, sort, focus. Everything in the app
                  serves that loop, and anything that did not serve it was cut rather than postponed.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc("Why it exists.")} alt="" width={22} height={22} aria-hidden="true" />03</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">Why it exists.</h2>
              <div className="ed-body">
                <p>
                  His day was being decided by the loudest input instead of the most important work. Free list apps are
                  shapeless: everything sits in one list and the urgent shouts over the important. The bigger tools take longer to
                  manage than the work itself.
                </p>
                <p>
                  What was missing was a decision. One place where important and urgent are visible at the same time, and one next
                  action put in front of you until it is done. Axis is that place, and he uses it every day.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc("What it is not.")} alt="" width={22} height={22} aria-hidden="true" />04</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">What it is not.</h2>
              <div className="ed-body">
                <p>
                  Not a company. There is no team, no office, no funding and no roadmap meeting. One person builds it, uses it and
                  decides what changes, which is exactly why the scope stays narrow: a single person can support one honest web
                  app, and cannot support a team product, a mobile app and an integrations platform at the same time.
                </p>
                <p>
                  Not a startup either. There is one paid plan at $6 a month, it exists to keep the thing running, and the free
                  plan is not a demo of it.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc("Where it stands.")} alt="" width={22} height={22} aria-hidden="true" />05</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">Where it stands.</h2>
              <div className="ed-body">
                <p>
                  The app is live, accounts are open, and the pricing is real. This site is the public face of it. The changelog
                  lists what actually shipped, in the order it shipped, from the repository history. If it is not there, it is not
                  in the product.
                </p>
              </div>
              <p className="ed-linkrow">
                <Link className="ed-text-link" to="/changelog">
                  The changelog
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      <EdClose
        heading="The board is the whole pitch."
        lede="One list of tasks, five columns, a matrix, and one next action. That is what there is."
        secondary={{ to: '/demo', label: 'Try the demo' }}
      />
    </EdPage>
  );
}
