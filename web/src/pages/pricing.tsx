// Pricing. Two plans, stated plainly, with the trial and the limits spelled
// out. There is no checkout button on this page on purpose: the only button
// is Start free, which goes to the app. Billing questions go to contact.
import { Link } from 'react-router-dom';
import { markSrc } from './section-mark.js';
import { EdPage, EdClose } from './ed.js';
import { CONTACT_LIVE } from '../brand.js';

const FREE = [
  '5 projects',
  '200 active tasks',
  'The whole loop: capture, Inbox, board, matrix, Focus',
  'Recurrence, Waiting, search, archive',
  'Export as JSON and Markdown',
  'Finished tasks leave the board after 30 days',
];

const PRO = [
  '100 projects',
  '500 active tasks',
  'The same loop, nothing held back',
  'Recurrence, Waiting, search, archive',
  'Export as JSON and Markdown',
  'You choose when finished tasks leave: 7, 14, 30, 90 days, or never',
];

export function PricingPage() {
  return (
    <EdPage
      title="Pricing"
      description="Axis is free to use. Pro is $6 a month or $48 a year with a 14 day trial, and adds higher limits."
      eyebrow="Pricing"
      heading="Free, and Pro when you need more room."
      lede="Axis is free to use, and it stays free. Pro is $6 a month or $48 a year, and it exists for one reason: more room."
    >
      <div className="ed-wrap">
        <div className="ed-plans">
          <div className="ed-plan">
            <p className="ed-plan-name">Free</p>
            <p className="ed-price">
              $0<small>no card, no trial clock</small>
            </p>
            <p className="ed-plan-note">
              Five projects and 200 active tasks, with the whole loop. Nothing about the product itself is held back for a paid
              tier.
            </p>
            <ul className="ed-plan-list">
              {FREE.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
          <div className="ed-plan">
            <p className="ed-plan-name">Pro</p>
            <p className="ed-price">
              $6<small>a month</small>
            </p>
            <p className="ed-plan-note">
              Or $48 a year, which works out at $4 a month and $24 less than paying monthly. Same board, more room, and one more
              switch.
            </p>
            <ul className="ed-plan-list">
              {PRO.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc("The 14 day trial.")} alt="" width={22} height={22} aria-hidden="true" />01</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">The 14 day trial.</h2>
              <div className="ed-body">
                <p>
                  Fourteen days of Pro limits, no card. Start it from your account page in the app. It ends by itself and puts you
                  back on Free. Nothing is charged unless you choose Pro, and it is one trial per account.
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
              <img className="ed-mark" src={markSrc("If you stop paying.")} alt="" width={22} height={22} aria-hidden="true" />02</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">If you stop paying.</h2>
              <div className="ed-body">
                <p>Your paid time runs to the end of the period you paid for.</p>
                <p>
                  Nothing is deleted: everything you already have stays yours to open, edit, complete, archive and export, and what the cap stops is adding more, so you cannot create a task or a project past it until you are back under the limit.
                </p>
                <p>If a payment fails, the account drops to Free and tells you. The work stays.</p>
                <p>Export is never gated, on any plan, at any point, including after you cancel.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc("The two plans, side by side.")} alt="" width={22} height={22} aria-hidden="true" />03</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">The two plans, side by side.</h2>
              <div className="ed-table-wrap">
                <table className="ed-table">
                  <thead>
                    <tr>
                      <th scope="col">&nbsp;</th>
                      <th scope="col">Free</th>
                      <th scope="col">Pro</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Price</th>
                      <td>$0</td>
                      <td>$6 a month or $48 a year</td>
                    </tr>
                    <tr>
                      <th scope="row">Projects</th>
                      <td>5</td>
                      <td>100</td>
                    </tr>
                    <tr>
                      <th scope="row">Active tasks</th>
                      <td>200</td>
                      <td>500</td>
                    </tr>
                    <tr>
                      <th scope="row">Capture, Inbox, board, matrix, Focus</th>
                      <td>Included</td>
                      <td>Included</td>
                    </tr>
                    <tr>
                      <th scope="row">Recurrence, Waiting, search, archive</th>
                      <td>Included</td>
                      <td>Included</td>
                    </tr>
                    <tr>
                      <th scope="row">Export as JSON and Markdown</th>
                      <td>Included</td>
                      <td>Included</td>
                    </tr>
                    <tr>
                      <th scope="row">When finished tasks leave the board</th>
                      <td>30 days</td>
                      <td>Your choice: 7, 14, 30, 90 days, or never</td>
                    </tr>
                    <tr>
                      <th scope="row">Card required</th>
                      <td>No</td>
                      <td>No card for the trial</td>
                    </tr>
                    <tr>
                      <th scope="row">Ads, sale of your data</th>
                      <td>None</td>
                      <td>None</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="ed-close-note" style={{ letterSpacing: '0.04em' }}>
                Active means a task that is not archived. Archiving a task frees its slot on either plan.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc("Prices and cancellation.")} alt="" width={22} height={22} aria-hidden="true" />04</p>
            <div className="ed-section-body">
              <h2 className="ed-h2">Prices and cancellation.</h2>
              <div className="ed-body">
                <p>
                  Prices are in US dollars. Cancel from your account page in the app; your access runs to the end of the period you
                  paid for, then the account moves to Free with your work intact.
                </p>
                <p>
                  Invoices, the trial, a plan change, or anything about billing:{' '}
                  {CONTACT_LIVE ? (
                    <Link to="/contact">write to Ahmed</Link>
                  ) : (
                    'the contact page answers these directly.'
                  )}{' '}
                  You get an answer from the person who built it.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <EdClose
        heading="Start on Free."
        lede="The whole loop, 5 projects and 200 active tasks, with no card and no trial clock."
        secondary={{ to: '/demo', label: 'Try the demo' }}
        note={<>Pro is there when you need more room, not before.</>}
      />
    </EdPage>
  );
}
