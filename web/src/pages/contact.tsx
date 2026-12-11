// Contact. One address, one reader. This page is only routed when the
// address has been tested for delivery: CONTACT_LIVE in brand.ts is the
// switch, and nothing on the site links here while it is false.
import { markSrc } from './section-mark.js';
import { EdPage } from './ed.js';
import { CONTACT_EMAIL } from '../brand.js';

export function ContactPage() {
  return (
    <EdPage
      title="Contact"
      description="Write to Ahmed at ahmed@ahmdmshazly.me about Axis, a bug, a question, or what the app got wrong in your day."
      eyebrow="Contact"
      heading="One address, one reader."
      lede="There is no support desk and no ticket number. A message reaches Ahmed, and no one else."
    >
      <div className="ed-wrap">
        <p className="ed-address">
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </p>
      </div>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc("What to send.")} alt="" width={22} height={22} aria-hidden="true" />01</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">What to send.</h2>
              <div className="ed-body">
                <p>
                  If something broke: what you did, what you expected, what happened instead, and which browser you were in. A
                  screenshot helps more than a paragraph.
                </p>
                <p>
                  If you are deciding whether Axis fits your work: describe the week you are trying to organise. A specific answer
                  beats a feature list, and if Axis is wrong for it he will say so.
                </p>
                <p>
                  If something is missing that you need: say which task it broke, not which feature you want. The gap is easier to
                  fix once it has a shape.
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
              <img className="ed-mark" src={markSrc("The thing most people write about.")} alt="" width={22} height={22} aria-hidden="true" />02</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">The thing most people write about.</h2>
              <div className="ed-body">
                <p>
                  Whether it can hold their particular mess. The answer is usually yes if the work is yours alone and the problem
                  is deciding what to do next. It is usually no if the work involves other people, shared boards, or a calendar
                  that has to be planned in advance.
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
              <img className="ed-mark" src={markSrc("What happens to your message.")} alt="" width={22} height={22} aria-hidden="true" />03</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">What happens to your message.</h2>
              <div className="ed-body">
                <p>
                  It reaches Ahmed, and no one else. It is not added to a mailing list, and it is not used to train anything. If
                  you are reporting a bug, expect a reply that asks a follow-up question, because the first version of a bug
                  report is almost never the whole story.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </EdPage>
  );
}
