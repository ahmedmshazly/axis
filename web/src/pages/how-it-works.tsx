// How it works. Replaces the old /tour and /getting-started pages: one page
// that walks the loop in the order a person actually meets it, and states
// what the app needs from them and what it refuses to do.
import { Link } from 'react-router-dom';
import { markSrc } from './section-mark.js';
import { EdPage, EdStep, EdClose } from './ed.js';

// The drawn figures (web/src/art/diagrams.mjs, written to web/public/art by
// render.mjs). Each one shows the product as it actually looks, on the art
// kit's own example workspace, so the alt text names what is in the drawing
// rather than describing a mood.
function Figure({ name, alt }: { name: string; alt: string }) {
  return (
    <figure className="ed-figure">
      <img src={`/art/figures/${name}.svg`} alt={alt} width={520} height={340} loading="lazy" />
    </figure>
  );
}

export function HowItWorksPage() {
  return (
    <EdPage
      title="How Axis works"
      description="A web app you open in a tab. Capture, sort, focus. Here is the whole thing, honestly, including what it needs from you and what it will not do."
      eyebrow="How it works"
      heading="Six steps, and then it repeats."
      lede="Axis is a web app. You open it in a browser tab, the same way you open your email. There is nothing to install, nothing to configure first, and no second app that holds the real settings."
    >
      <div className="ed-wrap">
        <div className="ed-steps">
          <EdStep num="01" title="Open it">
            <p>
              Two doors. Start free and sign in with Google or an email address, and your workspace is yours from the first
              capture, syncing to any other machine you sign in on. Or open local mode with no account at all, and the workspace
              stays in that browser.
            </p>
            <p>
              Both doors lead to the same board. Local mode is the honest choice if you want to try the thing without an account;
              cloud mode is the one you want if you use more than one machine.
            </p>
          </EdStep>
          <EdStep num="02" title="Capture">
            <Figure name="capture" alt="A title field holding the task An idea for a herb bed, with the note Enter to capture above an Inbox of four captured tasks, each marked no project, and the line Nothing is filed yet. Deciding comes later." />
            <p>
              Press N. Type what is on your mind. Press Enter. It goes to the Inbox with a title and nothing else: no project, no
              date, no priority. You have just moved something out of your head and into a list, which is the only part of this
              that has to be fast.
            </p>
          </EdStep>
          <EdStep num="03" title="Promote it">
            <p>
              When you have a minute to decide things, open the Inbox and promote what is there. Give it a project, a column, and
              two answers: is it important, is it urgent.
            </p>
            <p>That is the whole filing system. Two yes-or-no questions and a column.</p>
          </EdStep>
          <EdStep num="04" title="Sort what is left">
            <Figure name="sort" alt="The matrix in four quadrants labelled Do now, Plan, Simplify and Reconsider, each holding example tasks such as Review the irrigation layout and Tidy the garden shed, with the line Important on one axis, urgent on the other." />
            <p>
              The board holds everything you have promoted, in five columns. The matrix holds the same tasks by importance and
              urgency, so you can see the shape of the week: too much in Do now, or a Plan quadrant that has been empty for a
              month.
            </p>
          </EdStep>
          <EdStep num="05" title="Do one thing">
            <Figure name="focus" alt="Focus showing one card, Refine the garden timeline layout from Garden Renovation, marked Important and due today, with a Done button and the line Everything else waits outside the card." />
            <p>
              Open Focus. Three tasks, in order, each with a reason it is there. Do the first one. Come back when it is done.
            </p>
            <p>
              The reason matters more than the ranking. Overdue by two days tells you something about your week. A score out of a
              hundred tells you nothing you can act on.
            </p>
          </EdStep>
          <EdStep num="06" title="The day after">
            <p>
              Finished tasks move to Done and stay visible for a while, then archive themselves after thirty days, or after
              whatever you choose on Pro. Archived work is not deleted: search finds it, and the Archive view restores it.
            </p>
            <p>
              Projects hold the work that belongs together. Recurring tasks bring themselves back. The Waiting column holds what is
              blocked, with the reason on the card.
            </p>
          </EdStep>
        </div>
      </div>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc("What it needs from you.")} alt="" width={22} height={22} aria-hidden="true" />07</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">What it needs from you.</h2>
              <div className="ed-body">
                <p>
                  A browser. That is it. No extension, no desktop app, no account if you would rather not have one. If you want it
                  on a phone, it runs in the mobile browser. Once it has loaded, it opens without a connection and keeps
                  working, because the data is already on the device. It is not a native app, and it does not pretend to be.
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
              <img className="ed-mark" src={markSrc("What it costs.")} alt="" width={22} height={22} aria-hidden="true" />08</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">What it costs.</h2>
              <div className="ed-body">
                <p>
                  Free is $0, with 5 projects and 200 active tasks and the whole loop. Pro is $6 a month or $48 a year, with 100
                  projects, 500 tasks and a done-age setting you control. The trial is 14 days, no card, started from your account
                  page.
                </p>
                <p>Export is free on every plan, forever. If you leave, your work leaves with you.</p>
              </div>
              <p className="ed-linkrow">
                <Link className="ed-text-link" to="/pricing">
                  The two plans
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc("What it will not do.")} alt="" width={22} height={22} aria-hidden="true" />09</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">What it will not do.</h2>
              <div className="ed-body">
                <p>
                  It will not plan your day, share a board, remind you when the tab is closed, sync to your calendar, or run on a
                  team. It will not guess what you meant. It is a board, a matrix and a focus list, and it is deliberately only
                  those three things.
                </p>
                <p>
                  If you need a project management platform, this is not one, and it would be a waste of your afternoon to find
                  that out after signing up.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <EdClose
        heading="Open a tab and try the loop."
        lede="Capture one thing, promote it, and let Focus tell you what to do next."
        secondary={{ to: '/demo', label: 'Try the demo' }}
        note={
          <>
            Free to use, no card. Pro is $6 a month or $48 a year after a 14 day trial. <Link to="/pricing">Pricing</Link>
          </>
        }
      />
    </EdPage>
  );
}
