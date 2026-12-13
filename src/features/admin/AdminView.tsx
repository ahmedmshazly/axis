// Founder admin console (Phase 6, Slice B, D-103/D-104/D-110). Router-lazy
// like Account — none of this code is in the board's first-paint bundle.
// Own in-route nav (Overview / Users / Audit log): NOT a sidebar item,
// NOT an app tab (D-103). Admin is a founder-only tool, not a product
// surface, so there is deliberately no way to reach it from the nav —
// the route is entered directly.
//
// Honest states, in order: local mode → "Admin is available in cloud
// mode only" (no fetch is attempted, no fake data); cloud mode + the
// server says 403 `admin-forbidden` → "Admin is only available to the
// founder"; any other gate failure → the server's message + retry.
// Revenue says what is true (D-107): billing runs against the provider
// sandbox, so no money is taken and no invoice exists.
import { useEffect, useState } from 'react';
import { Button, Tabs } from '../../components/ui/index.js';
import { useAxis } from '../../state/axis.js';
import { PageTitle } from '../../components/rows.js';
import type { AdminOverview as AdminOverviewData } from '../../schema.js';
import { AdminOverview } from './AdminOverview.js';
import { AdminUsers } from './AdminUsers.js';
import { AdminAuditLog } from './AdminAuditLog.js';

type TabId = 'overview' | 'users' | 'audit';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'audit', label: 'Audit log' },
];

export function AdminView() {
  const { remote, adminApi } = useAxis();
  const [gate, setGate] = useState<'loading' | 'admin' | 'non-admin' | 'error'>('loading');
  const [authorizedApi, setAuthorizedApi] = useState<typeof adminApi>(undefined);
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateAttempt, setGateAttempt] = useState(0);
  const [tab, setTab] = useState<TabId>('overview');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overviewAttempt, setOverviewAttempt] = useState(0);

  // The gate check runs only in cloud mode (adminApi is undefined in
  // local mode, D-110) and only until it resolves.
  useEffect(() => {
    if (!adminApi) return;
    let cancelled = false;
    setGate('loading');
    setAuthorizedApi(undefined);
    setGateError(null);
    setOverview(null);
    setOverviewError(null);
    adminApi
      .getMe()
      .then((result) => {
        if (!cancelled) { if (result.isAdmin === true) { setAuthorizedApi(adminApi); setGate('admin'); } else setGate('non-admin'); }
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const code = (e as { code?: string } | null)?.code;
        const status = (e as { status?: number } | null)?.status;
        if (code === 'admin-forbidden' || status === 403) {
          setGate('non-admin');
        } else {
          setGate('error');
          setGateError(e instanceof Error ? e.message : 'Could not check admin access.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [adminApi, gateAttempt]);

  useEffect(() => {
    if (gate !== 'admin' || !adminApi || authorizedApi !== adminApi) return;
    let cancelled = false;
    setOverview(null);
    setOverviewError(null);
    adminApi
      .getOverview()
      .then((o) => {
        if (!cancelled) setOverview(o);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setOverviewError(e instanceof Error ? e.message : 'Could not load the overview.');
      });
    return () => {
      cancelled = true;
    };
  }, [gate, adminApi, authorizedApi, overviewAttempt]);

  return (
    <div className="page narrow preference-page admin-page">
      <PageTitle k="08 / ADMIN" title="Admin" sub="Founder-only console for accounts, plans and audited operations." />
      {!remote ? (
        <section className="settings-panel" aria-labelledby="admin-local-h">
          <h2 id="admin-local-h">Admin is available in cloud mode only</h2>
          <p>
            This workspace lives in this browser only. There is no server, no list of accounts, and no audit log to show here. Sign in from
            cloud mode as the founder to use the admin console.
          </p>
        </section>
      ) : !adminApi ? (
        <section className="settings-panel"><h2>Admin service unavailable</h2><p>No account data can be loaded. Reconnect in cloud mode.</p></section>
      ) : gate === 'loading' || (gate === 'admin' && authorizedApi !== adminApi) ? (
        <section className="settings-panel">
          <p className="muted">Checking admin access…</p>
        </section>
      ) : gate === 'non-admin' ? (
        <section className="settings-panel" aria-labelledby="admin-forbidden-h">
          <h2 id="admin-forbidden-h">Admin is only available to the founder</h2>
          <p>
            This account is signed in, but it is not the founder account. Admin access is granted by the founder. There is no request form
            here.
          </p>
        </section>
      ) : gate === 'error' ? (
        <section className="settings-panel">
          <p className="error-text" role="alert">
            {gateError ?? 'Could not check admin access.'}
          </p>
          <div className="button-row">
            <Button onClick={() => setGateAttempt((n) => n + 1)}>Try again</Button>
          </div>
        </section>
      ) : (
        <>
          <Tabs tabs={TABS} value={tab} onChange={(id) => setTab(id as TabId)} ariaLabel="Admin views" idPrefix="admin-tabs" />
          {/* All three panels stay mounted (hidden when inactive) so each
              tab's aria-controls always resolves; `hidden` keeps inactive
              panels out of the tab order and the accessibility tree. */}
          <div role="tabpanel" id="admin-tabs-panel-overview" aria-labelledby="admin-tabs-tab-overview" hidden={tab !== 'overview'}>
            <AdminOverview overview={overview} error={overviewError} onRetry={() => setOverviewAttempt((n) => n + 1)} />
          </div>
          <div role="tabpanel" id="admin-tabs-panel-users" aria-labelledby="admin-tabs-tab-users" hidden={tab !== 'users'}>
            {adminApi ? <AdminUsers adminApi={adminApi} /> : null}
          </div>
          <div role="tabpanel" id="admin-tabs-panel-audit" aria-labelledby="admin-tabs-tab-audit" hidden={tab !== 'audit'}>
            {adminApi ? <AdminAuditLog adminApi={adminApi} /> : null}
          </div>
        </>
      )}
    </div>
  );
}
