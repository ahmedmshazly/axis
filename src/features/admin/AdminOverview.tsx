// Admin overview (Phase 6, Slice B, D-107/D-109). The founder's
// business numbers, all from the API — nothing here is computed
// client-side and nothing is invented. Revenue is honestly empty: billing
// runs against the provider's sandbox, so the card says that instead of
// showing a number nobody could act on. When the scan was truncated the totals cover only
// the first 1,000 accounts, and the note says so.
import { Button } from '../../components/ui/index.js';
import type { AdminOverview } from '../../schema.js';

export function AdminOverview({ overview, error, onRetry }: { overview: AdminOverview | null; error: string | null; onRetry: () => void }) {
  if (error) {
    return (
      <section className="settings-panel" aria-labelledby="admin-overview-h">
        <h2 id="admin-overview-h">Overview</h2>
        <p className="error-text" role="alert">
          {error}
        </p>
        <div className="button-row">
          <Button onClick={onRetry}>Try again</Button>
        </div>
      </section>
    );
  }
  if (!overview) {
    return (
      <section className="settings-panel" aria-labelledby="admin-overview-h">
        <h2 id="admin-overview-h">Overview</h2>
        <p className="muted">Loading the overview…</p>
      </section>
    );
  }
  const t = overview.totals;
  return (
    <>
      <section className="settings-panel" aria-labelledby="admin-overview-h">
        <h2 id="admin-overview-h">Overview</h2>
        {overview.truncated ? (
          <p className="muted" role="note">
            Showing the first 1,000 accounts. These totals cover those accounts only. More accounts exist than the overview scan covers.
          </p>
        ) : null}
        <div className="admin-stats">
          <div className="admin-stat">
            <span className="admin-stat-num">{t.accounts}</span>
            <span className="admin-stat-label">Accounts</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-num">{t.byPlan.free}</span>
            <span className="admin-stat-label">Free</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-num">{t.byPlan.trial}</span>
            <span className="admin-stat-label">Trial</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-num">{t.byPlan.pro}</span>
            <span className="admin-stat-label">Pro</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-num">{t.byPlan.unlimited ?? 0}</span>
            <span className="admin-stat-label">Unlimited</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-num">{t.trialsActive}</span>
            <span className="admin-stat-label">Trials active</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-num">{t.trialsExpired}</span>
            <span className="admin-stat-label">Trials expired</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-num">{t.suspended}</span>
            <span className="admin-stat-label">Suspended</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-num">{t.activeTasks}</span>
            <span className="admin-stat-label">Active tasks</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-num">{t.activeProjects}</span>
            <span className="admin-stat-label">Active projects</span>
          </div>
          <div className="admin-stat">
            <span className="admin-stat-num">{t.writesToday}</span>
            <span className="admin-stat-label">Saves today</span>
          </div>
        </div>
      </section>
      <section className="settings-panel" aria-labelledby="admin-revenue-h">
        <h2 id="admin-revenue-h">Revenue</h2>
        <p>Axis Pro is $6 a month or $48 a year, after a free 14-day trial. The free plan is unchanged.</p>
        <p>No revenue yet. Billing runs against the provider's sandbox, so no money is taken and no invoice exists.</p>
        <p className="muted">
          When live billing is switched on, this card is where charges, refunds and plan revenue will be read from. Until then it stays empty
          rather than showing a number nobody can act on.
        </p>
      </section>
    </>
  );
}
