// Historical Phase 4 module/barrel, retained for provenance. Not imported by the OD-61 route tree.
// Current route source: App.tsx; current guide: pages/how-it-works.tsx. Do not wire legacy routes back in.
// Shared building blocks for the Phase 4 public website pages.
// Agent A blocks (home, features, tour, demo): mini-renders are
// presentational and read-only, built from the fictional fixture workspace
// in `../../src/domain.mjs` (Garden Renovation, Book Club, Language
// Practice, Home Studio; example.com links only). No real workspace data
// appears here. Agent B blocks (solutions, pricing, about, getting-started,
// FAQ, changelog, security): PageShell, Lede, LoopLine, CtaRow, NotForYou.
//
// Copy rules (BRAND_GUIDELINES §§5.2/7, coordinator brief): no fabricated
// social proof, every capability named exists in Phase 3, no team /
// integration / mobile-app claims, no banned superlative or AI wording.
// Priority is always a label with its colour, never colour alone.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { BRAND_NAME, HONEST_LIMITS_LINE } from '../brand.js';
import {
  QUADRANTS,
  STATUSES,
  fixtureWorkspace,
  quadrant,
} from '../../../src/domain.mjs';
// The app's Focus reading, not the old domain `focus()`: the website shows the
// same reason the product would, and `focusReading` is what the board uses.
import { focusReading } from '../../../src/features/focus/focus-contract.mjs';
import type { Project, Task, Workspace } from '../../../src/schema.js';

export type { Project, Task, Workspace };

export function useFixture(): Workspace {
  // The fixture is deterministic per load (due dates are offsets from
  // today), so memoise one copy per page mount.
  return useMemo(() => fixtureWorkspace(), []);
}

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
      <Link to="/demo">interactive demo</Link>. The demo runs on fictional example data and nothing you type leaves your browser.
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
      <Link className="button" to="/how-it-works">
        How it works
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

/** A real screenshot of the shipped app. Every image under /media is a
    capture of the built product with demo data, never a mock-up: the text
    mini-renders elsewhere on the site teach structure, this shows the thing
    itself. `width` and `height` are the file's real pixel size, so the page
    reserves the right space before the image loads. */
export function Shot({
  src,
  alt,
  caption,
  width,
  height,
  phoneSrc,
  phoneWidth,
  phoneHeight,
}: {
  src: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
  /** A capture taken at phone width. A wide app screenshot shrunk into a
      narrow column is unreadable, so the phone capture is served there instead. */
  phoneSrc?: string;
  phoneWidth?: number;
  phoneHeight?: number;
}) {
  return (
    <figure className="shot">
      {phoneSrc ? (
        <picture>
          <source media="(max-width: 699px)" srcSet={phoneSrc} width={phoneWidth} height={phoneHeight} />
          <img src={src} alt={alt} width={width} height={height} loading="lazy" decoding="async" />
        </picture>
      ) : (
        <img src={src} alt={alt} width={width} height={height} loading="lazy" decoding="async" />
      )}
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

/** The fixture-data note shown next to every mini-render. */
export function FixtureNote() {
  return (
    <p className="fixture-note">
      Example data. A fictional sample workspace (Garden Renovation, Book Club, Language Practice, Home Studio). No real
      person&apos;s tasks appear on this site.
    </p>
  );
}

/** Quadrant label + colour dot. The label is always present: priority is
    never shown as colour alone. */
export function QuadrantChip({ q }: { q: string }) {
  const found = QUADRANTS.find(([id]) => id === q);
  const label = found ? found[1] : 'Unclassified';
  const sub = found ? found[2] : 'Not yet classified';
  return (
    <span className="quad-chip">
      <span className={`quad-dot quad-dot-${q}`} aria-hidden="true" />
      {label} <span className="quad-chip-sub">({sub})</span>
    </span>
  );
}

export function quadrantOf(t: Task): string {
  return quadrant(t);
}

function projectOf(ws: Workspace, t: Task): Project | undefined {
  return ws.projects.find((p) => p.id === t.projectId);
}

export function projectNameOf(ws: Workspace, t: Task): string {
  return projectOf(ws, t)?.name ?? 'No project';
}

/** One fixture task as a single line: title, project, quadrant, due date. */
export function TaskLine({ ws, t }: { ws: Workspace; t: Task }) {
  return (
    <li className="mini-task">
      <span className={t.status === 'done' ? 'mini-task-done' : undefined}>{t.title}</span>{' '}
      <span className="mini-task-meta">
        {projectNameOf(ws, t)}
        {t.due ? ` · Due ${t.due}` : ''}
      </span>{' '}
      <QuadrantChip q={quadrantOf(t)} />
    </li>
  );
}

export function TaskList({ ws, tasks }: { ws: Workspace; tasks: Task[] }) {
  if (tasks.length === 0) return <p className="mini-empty">Nothing here in the example workspace.</p>;
  return (
    <ul className="mini-list">
      {tasks.map((t) => (
        <TaskLine key={t.id} ws={ws} t={t} />
      ))}
    </ul>
  );
}

/** Mini board: the five fixed status columns with the fixture tasks. */
export function MiniBoard({ ws }: { ws: Workspace }) {
  return (
    <div className="mini-board" aria-label="Example board">
      {STATUSES.map(([value, label]) => {
        const tasks = ws.tasks.filter((t) => t.status === value && !t.inbox);
        return (
          <section className="mini-col" key={value} aria-label={label}>
            <h3>
              {label} <span className="mini-count">({tasks.length})</span>
            </h3>
            {tasks.length === 0 ? (
              <p className="mini-empty">No example tasks.</p>
            ) : (
              <ul className="mini-list">
                {tasks.map((t) => (
                  <li className="mini-task" key={t.id}>
                    <span className={t.status === 'done' ? 'mini-task-done' : undefined}>{t.title}</span>
                    <span className="mini-task-meta"> · {projectNameOf(ws, t)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Mini Eisenhower matrix: four quadrants plus the unclassified tasks. */
export function MiniMatrix({ ws }: { ws: Workspace }) {
  const cells: Array<{ id: string; label: string; sub: string }> = QUADRANTS.filter(([id]) => id !== 'none').map(
    ([id, label, sub]) => ({ id, label, sub }),
  );
  return (
    <div>
      <div className="mini-matrix" aria-label="Example Eisenhower matrix">
        {cells.map((cell) => {
          const tasks = ws.tasks.filter((t) => quadrant(t) === cell.id);
          return (
            <section className="mini-cell" key={cell.id} aria-label={`${cell.label} , ${cell.sub}`}>
              <h3>
                <span className={`quad-dot quad-dot-${cell.id}`} aria-hidden="true" /> {cell.label}{' '}
                <span className="mini-count">({tasks.length})</span>
              </h3>
              <p className="mini-cell-sub">{cell.sub}</p>
              {tasks.length === 0 ? (
                <p className="mini-empty">No example tasks.</p>
              ) : (
                <ul className="mini-list">
                  {tasks.map((t) => (
                    <li className="mini-task" key={t.id}>
                      {t.title}
                      <span className="mini-task-meta"> · {projectNameOf(ws, t)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      <p className="mini-note">
        {ws.tasks.filter((t) => quadrant(t) === 'none').length} example task(s) are not yet classified. They sit outside
        the four quadrants until you answer the two questions (important? urgent?) for them.
      </p>
    </div>
  );
}

/** Focus strip: the single next action the shipped Focus view picks, with
    the reason derived from the task's real properties. */
export function FocusStrip({ ws }: { ws: Workspace }) {
  const picked = focusReading(ws.tasks, ws.projects).recommendations;
  const first = picked[0];
  if (!first) return <p className="mini-empty">Nothing to focus on in the example workspace.</p>;
  return (
    <div className="focus-strip">
      <p className="focus-strip-label">One next action</p>
      <p className="focus-strip-title">{first.task.title}</p>
      <p className="focus-strip-reason">
        Why this one: {first.reason}. · {projectNameOf(ws, first.task)}
      </p>
    </div>
  );
}

/** The honest-limits block that belongs on the same page as any feature
    list or feature claim. */
export function LimitsBox({ children }: { children: React.ReactNode }) {
  return (
    <section className="limits-box" aria-labelledby="limits-heading">
      <h2 id="limits-heading">What it does not do</h2>
      <p>{HONEST_LIMITS_LINE}</p>
      {children}
    </section>
  );
}

export function SeeAlso({ links }: { links: Array<{ to: string; label: string }> }) {
  return (
    <nav className="see-also" aria-label="Related pages">
      <h2>See also</h2>
      <ul>
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to}>{l.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
