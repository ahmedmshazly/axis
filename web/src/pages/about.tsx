import { Link } from 'react-router-dom';
import { APP_URL, BRAND_NAME } from '../brand.js';
import { CtaRow, Lede, LoopLine, PageShell } from './shared.js';

// About — only what is real: one person, no invented company, team,
// office, funding, history, dates, or milestones beyond the repository
// history. The public record: a personal app that went live 2026-12-09,
// rebuilt in Phase 3, and given this public site in Phase 4.

export function AboutPage() {
  return (
    <PageShell
      title="About"
      description="axis. is a personal task board built by one person, for their own day, and shaped by daily use."
      heading="About"
    >
      <Lede>
        {BRAND_NAME} is a personal task board for one person. It was built by one person, Ahmed, for his own day — and it is still
        shaped by that use.
      </Lede>

      <h2>What it is</h2>
      <p>
        A calm board that turns a scattered day into one clear next step. You capture anything that comes to mind in seconds, sort it by
        what is important versus merely urgent, and focus on one next action until it is done. That is the whole product: capture, sort,
        focus. Everything else in the app exists to serve that loop, and anything that does not serve it is not in the app.
      </p>

      <h2>Who builds it</h2>
      <p>
        One person. There is no company behind {BRAND_NAME}, no team, no office, and no funding to announce. Ahmed builds it, uses it
        daily, and decides what changes — which is why the scope stays narrow: one founder can support a single-user web app honestly,
        and cannot support a team product, a mobile app, and an integrations platform at the same time.
      </p>
      <p>
        That narrowness is deliberate. A tool built by one person for their own day either works in daily use or it does not, and there
        is nowhere to hide a broken basic. The rebuilds in the repository history are the record of that: defect repairs first, then the
        board, the matrix, focus, projects, recurrence, search, export, and cloud sign-in — each verified before the next began.
      </p>

      <h2>Why it exists</h2>
      <p>
        The day was being decided by the loudest input, not the most important work. Free list apps are shapeless: everything sits in
        one list and the urgent shouts over the important. Bigger workspace tools take longer to manage than the work itself. What was
        missing was a decision — one place where important versus urgent is visible at a glance, and one next action is put in front of
        you until it is done. {BRAND_NAME} is that place.
      </p>

      <h2>What it is not</h2>
      <ul>
        <li>Not a team tool: no sharing, no assignment, no team billing.</li>
        <li>Not a calendar or a scheduler: it does not lay out your day or move tasks onto a timetable for you.</li>
        <li>Not a second brain: the Inbox holds tasks, not notes or documents.</li>
        <li>Not a mobile app: it is a web app with an offline shell you can install.</li>
        <li>Not a habit tracker, not a notes app, not a project-management platform.</li>
      </ul>

      <h2>Where it stands</h2>
      <p>
        The app is live as a personal board with cloud sync, and this website is its new public face. Accounts are now open —{' '}
        <a href={APP_URL}>create an account or sign in</a> in the app — and the{' '}
        <Link to="/pricing">pricing</Link> is $0 forever, or $6 a month and $48 a year for Pro, with billing not yet switched on. What
        is written here is what has actually been built; the <Link to="/changelog">changelog</Link> lists it, change by change, from the repository history.
      </p>
      <LoopLine />
      <CtaRow />
    </PageShell>
  );
}
