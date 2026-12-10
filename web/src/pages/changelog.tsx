import { Lede, PageShell } from './shared.js';

// Changelog — entries derived ONLY from real repository history (commits
// on main and ascend/phase-3, plus the Phase 4 scaffold commit on
// ascend/phase-4). Dates are commit dates, newest first, grouped by date.
// Nothing here is invented, and nothing is a roadmap promise: if it has
// not shipped, it is not listed. Merge commits are omitted — the slice
// commit is the work; the merge only landed it.

type Entry = { hash: string; text: string };

const GROUPS: Array<{ date: string; entries: Entry[] }> = [
  {
    date: '2026-12-10',
    entries: [
      {
        hash: '773ac58',
        text: 'Public website scaffold — this site: a separate Vite app in web/, a single-source name token, and the site budgets (entry JS ≤110 KB, CSS ≤15 KB gzip).',
      },
      {
        hash: '976c2ef',
        text: 'Slice 19: verification pass over Phase 3 — the full build re-verified before this site was started.',
      },
      {
        hash: '8321b82',
        text: 'Slice 18: multi-user data model, hybrid delta writes, and a per-user write budget of 200 writes a day.',
      },
      {
        hash: 'c6c0c78',
        text: 'Slice 17: gap closure — first-run onboarding, the capture contradiction fixed, silent validation fixed, mobile toast.',
      },
    ],
  },
  {
    date: '2026-12-09',
    entries: [
      {
        hash: '4e4a705',
        text: 'Gaps closed and merged: Done-age policy, Matrix drag, recurrence, reminders, PWA offline shell, WCAG audit, performance benchmarks, Firestore backup and restore, and two-account isolation tests.',
      },
      {
        hash: 'a1ed576',
        text: 'Production fix: firebase-admin downgraded from 14 to 13.10 — version 14 pulls an ESM-only library the server runtime cannot load, which had broken the workspace API.',
      },
      {
        hash: '931c2fe',
        text: 'Production fix: firebase-admin moved back to runtime dependencies after the gaps merge had put it in devDependencies and broken the API at runtime.',
      },
      {
        hash: 'a8a3670',
        text: 'Email sign-in form fixed so typed text stays in the fields; custom-domain verification recorded.',
      },
      {
        hash: '1e60c3c',
        text: 'Custom domain and email sign-in: multi-origin API allow-list, email/password auth with account linking.',
      },
      {
        hash: 'b0e52fd',
        text: 'Cloud sync verified end to end on preview and on production.',
      },
      {
        hash: '342f4c3',
        text: 'Production switched to cloud mode.',
      },
      {
        hash: 'cbed4e2',
        text: 'API as Vercel serverless functions: a shared app module, a workspace endpoint and a health endpoint.',
      },
      {
        hash: '90967c5',
        text: 'Slice 16: search and command palette.',
      },
      {
        hash: 'b07bc54',
        text: 'Slice 15: auth — email verification, password reset, and resend.',
      },
      {
        hash: 'f491d92',
        text: 'Slice 14: settings — theme System option, skip link, reduced-motion toggle, Markdown export.',
      },
      {
        hash: 'e3ae6d5',
        text: 'Slice 13: Inbox and Archive on a sortable table, live footer counts, archived-at display.',
      },
      {
        hash: '465da48',
        text: 'Slice 12: recurrence end date, and reasons shown for Focus choices.',
      },
      {
        hash: '3692c56',
        text: 'Slice 11: projects and project page — card links, hand-built tabs, a defect repair, a 390 px overflow fix, and an animation-contrast accessibility fix.',
      },
      {
        hash: '594f16b',
        text: 'Slice 10: task drawer rebuilt on a non-modal dialog.',
      },
      {
        hash: 'c96106d',
        text: 'Slice 9: board rebuilt on a drag list with windowing; the matrix became a first-class view.',
      },
      {
        hash: '2042d47',
        text: 'Slice 8: foundation C — the shared UI components on Radix, plus five hand-built components.',
      },
      {
        hash: '19a44ac',
        text: 'Slice 7: foundation B — JSX/TypeScript migration, a single shared schema, React Router.',
      },
      {
        hash: '069bd62',
        text: 'Slice 6: foundation A — design tokens and base CSS split, self-hosted fonts, theme contract against flashing the wrong theme.',
      },
      {
        hash: '5808d2a',
        text: 'Slice 5: accessibility token fixes and 44 px touch targets.',
      },
      {
        hash: '886b59e',
        text: 'Slice 4: public brand cut over to the Phase 2 v2 identity.',
      },
      {
        hash: '70fc7a1',
        text: 'Slice 3: permanent delete behind a confirmation.',
      },
      {
        hash: 'c56892f',
        text: 'Slice 2: corrupt-data error state with restore, so damaged local data is shown and recoverable instead of vanishing silently.',
      },
      {
        hash: 'cb03969',
        text: 'Slice 1: checklist adding fixed.',
      },
      {
        hash: 'e3f1e88',
        text: 'First delivery: the production local-workspace build — bundled React with no CDN.',
      },
      { hash: 'f304c9a', text: 'Initial commit.' },
    ],
  },
];

export function ChangelogPage() {
  return (
    <PageShell
      title="Changelog"
      description="What changed in axis., listed only as it actually shipped."
      heading="Changelog"
    >
      <Lede>
        What changed, in the order it shipped. Every entry below comes from the repository history — commit dates and commit subjects,
        nothing invented, nothing dated in the future. If a change has not shipped, it is not listed here.
      </Lede>
      {GROUPS.map((group) => (
        <section key={group.date} aria-labelledby={`changelog-${group.date}`}>
          <h2 id={`changelog-${group.date}`}>
            <span className="changelog-date">{group.date}</span>
          </h2>
          <ul>
            {group.entries.map((entry) => (
              <li key={entry.hash}>
                <code>{entry.hash}</code> — {entry.text}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p>The full history, commit by commit, is in the public repository.</p>
    </PageShell>
  );
}
