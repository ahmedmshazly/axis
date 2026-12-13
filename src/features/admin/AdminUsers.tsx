// Admin users (Phase 6, Slice B, D-104/D-106/D-112/D-113). The users
// table, the detail drawer, and every admin action on a user.
//
// Filtering is page-scoped (D-112): the text / plan / status filters
// apply to the users on the loaded page only, and the page says so —
// they never claim to search all accounts. Pagination walks the
// server's `listUsers` page tokens forward and back (a stack of
// cursors); the total user count is not known, so no "page N of M".
//
// Every destructive action goes through a §3.29 confirmation dialog
// (alertdialog, initial focus on Cancel) that names the identifier,
// the action, and the consequence. Deleting a workspace or an account
// is most-destructive: it also requires the explicit "I understand"
// acknowledgement before the verb-labelled confirm enables. The drawer
// becomes inert while a confirmation sits above it (§3.8).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Dialog, Drawer, Field, Select, SortableTable, TextInput } from '../../components/ui/index.js';
import type { TableColumn } from '../../components/ui/index.js';
import { useAxis } from '../../state/axis.js';
import { today } from '../../domain.mjs';
import type { AdminApi, AdminUserDetail, AdminUserRow, Plan } from '../../schema.js';
import { adminConfirmationMatches } from '../settings/settings-contract.mjs';
import { PLAN_LABELS, auditActionLabel, formatDate, formatDateTime } from './admin-format.js';

type PlanFilter = 'all' | Plan;
type StatusFilter = 'all' | 'active' | 'suspended';

interface ConfirmState {
  kind: 'suspend' | 'restore' | 'plan' | 'delete-workspace' | 'delete-account';
  uid: string;
  email: string | null;
  // For plan changes: the plan being granted. For workspace deletion:
  // the counts the consequence text states.
  plan?: Plan;
  fromPlan?: Plan;
  tasks?: number;
  projects?: number;
}

const CONFIRM_TITLES: Record<ConfirmState['kind'], string> = {
  suspend: 'Suspend this account?',
  restore: 'Restore this account?',
  plan: 'Change this plan?',
  'delete-workspace': 'Delete this workspace?',
  'delete-account': 'Delete this account?',
};

function userLabel(row: { email: string | null; uid: string }): string {
  return row.email ?? row.uid;
}

export function AdminUsers({ adminApi }: { adminApi: AdminApi }) {
  const { notify } = useAxis();
  const [pages, setPages] = useState<{ users: AdminUserRow[]; nextCursor: string | null }[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [planFilter, setPlanFilter] = useState<PlanFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [detailUid, setDetailUid] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [ack, setAck] = useState(false);
  const [newPlan, setNewPlan] = useState<Plan>('pro');
  const [actionBusy, setActionBusy] = useState(false);
  const detailRequest = useRef(0);
  const actionLock = useRef(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadPage = async (cursor: string | null, index: number) => {
    setLoading(true);
    setListError(null);
    try {
      const page = await adminApi.listUsers({ limit: 50, cursor });
      setPages((prev) => {
        const next = prev.slice(0, index);
        next[index] = page;
        return next;
      });
      setPageIndex(index);
    } catch (e: unknown) {
      setListError(e instanceof Error ? e.message : 'Could not load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPage(null, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminApi]);

  const refreshCurrentPage = async () => {
    const cursor = pageIndex === 0 ? null : pages[pageIndex - 1]?.nextCursor ?? null;
    await loadPage(cursor, pageIndex);
  };

  const current = pages[pageIndex];
  const users = current?.users ?? [];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (q && !(u.email ?? '').toLowerCase().includes(q) && !u.uid.toLowerCase().includes(q)) return false;
      if (planFilter !== 'all' && u.plan !== planFilter) return false;
      if (statusFilter === 'active' && u.disabled) return false;
      if (statusFilter === 'suspended' && !u.disabled) return false;
      return true;
    });
  }, [users, query, planFilter, statusFilter]);

  const openDetail = async (uid: string) => {
    if (actionLock.current) return;
    const request = ++detailRequest.current;
    setDetailUid(uid);
    setDetail(null);
    setDetailError(null);
    setActionError(null);
    setDetailLoading(true);
    try {
      const result = await adminApi.getUser(uid);
      if (request === detailRequest.current) setDetail(result);
    } catch (e: unknown) {
      if (request === detailRequest.current) setDetailError(e instanceof Error ? e.message : 'Could not load this user.');
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    ++detailRequest.current;
    setDetailUid(null);
    setDetail(null);
    setDetailError(null);
    setConfirm(null);
    setAck(false);
    setActionError(null);
  };

  const refreshDetail = async (uid: string) => {
    try {
      setDetail(await adminApi.getUser(uid));
    } catch (e: unknown) {
      setDetailError(e instanceof Error ? e.message : 'Could not load this user.');
    }
  };

  const runAction = async (fn: () => Promise<void>, doneMsg: string, closeAfter: boolean) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setActionBusy(true);
    setActionError(null);
    try {
      await fn();
      setConfirm(null);
      setAck(false);
      notify(doneMsg);
      if (closeAfter) {
        closeDetail();
        await refreshCurrentPage();
      } else if (detailUid) {
        await refreshDetail(detailUid);
        await refreshCurrentPage();
      }
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      actionLock.current = false;
      setActionBusy(false);
    }
  };

  const confirmAction = () => {
    if (!confirm || !detail || detail.uid !== confirm.uid || (confirmNeedsAck && !ack)) return;
    const guarded = async (fn: () => Promise<unknown>) => {
      const latest = await adminApi.getUser(confirm.uid);
      if (!adminConfirmationMatches(confirm, latest)) {
        setDetail(latest); setConfirm(null); setAck(false);
        throw new Error('Account details changed. Review the latest details before confirming again.');
      }
      await fn();
    };
    const label = userLabel(detail);
    switch (confirm.kind) {
      case 'suspend':
        return runAction(() => guarded(() => adminApi.suspendUser(confirm.uid)), `Suspended ${label}. Sign-in is blocked.`, false);
      case 'restore':
        return runAction(() => guarded(() => adminApi.restoreUser(confirm.uid)), `Restored ${label}. Sign-in works again.`, false);
      case 'plan':
        return runAction(
          () => guarded(() => adminApi.changePlan(confirm.uid, confirm.plan ?? 'pro')),
          `Plan for ${label} changed to ${PLAN_LABELS[confirm.plan ?? 'pro']}.`,
          false,
        );
      case 'delete-workspace':
        return runAction(() => guarded(() => adminApi.deleteWorkspace(confirm.uid)), `Workspace for ${label} deleted.`, false);
      case 'delete-account':
        return runAction(() => guarded(() => adminApi.deleteAccount(confirm.uid)), `Account ${label} deleted.`, true);
      default:
        return undefined;
    }
  };

  const exportDetail = async () => {
    if (!detail || actionLock.current) return;
    actionLock.current = true;
    setActionBusy(true);
    setActionError(null);
    try {
      const payload = await adminApi.exportWorkspace(detail.uid);
      const a = document.createElement('a');
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      a.href = url;
      a.download = `axis-admin-export-${detail.uid}-${today()}.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(`Workspace exported for ${userLabel(detail)}.`);
      await refreshDetail(detail.uid);
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : 'Export did not work. Try again.');
    } finally {
      actionLock.current = false;
      setActionBusy(false);
    }
  };

  const columns: TableColumn<AdminUserRow>[] = [
    {
      key: 'email',
      label: 'Email',
      sortable: true,
      getValue: (r) => r.email ?? '',
      render: (r) => (
        <span>
          {r.email ?? 'No email recorded'}
          {r.emailVerified ? '' : ' · Unverified'}
        </span>
      ),
    },
    { key: 'plan', label: 'Plan', sortable: true, getValue: (r) => r.plan, render: (r) => PLAN_LABELS[r.plan] },
    { key: 'created', label: 'Created', sortable: true, getValue: (r) => r.createdAt ?? '', render: (r) => formatDate(r.createdAt) },
    { key: 'tasks', label: 'Tasks', sortable: true, getValue: (r) => r.usage.activeTasks },
    { key: 'projects', label: 'Projects', sortable: true, getValue: (r) => r.usage.projects },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      getValue: (r) => (r.disabled ? 'Suspended' : 'Active'),
      render: (r) => (r.disabled ? 'Suspended' : 'Active'),
    },
    {
      key: 'actions',
      label: 'Details',
      getValue: () => null,
      render: (r) => (
        <Button ariaLabel={`View details for ${userLabel(r)}`} onClick={() => void openDetail(r.uid)}>
          View
        </Button>
      ),
    },
  ];

  const confirmBody = () => {
    if (!confirm || !detail) return null;
    const label = userLabel(detail);
    switch (confirm.kind) {
      case 'suspend':
        return (
          <p id="admin-confirm-desc" className="muted">
            Suspend {label}? Sign-in is blocked immediately and the account stays suspended until it is restored. Their workspace is kept.
          </p>
        );
      case 'restore':
        return (
          <p id="admin-confirm-desc" className="muted">
            Restore {label}? Sign-in works again. Their workspace is unchanged.
          </p>
        );
      case 'plan':
        return (
          <p id="admin-confirm-desc" className="muted">
            Change the plan for {label} from {PLAN_LABELS[confirm.fromPlan ?? detail.plan]} to {PLAN_LABELS[confirm.plan ?? 'pro']}?
            {confirm.plan === 'trial'
              ? ' This grants a fresh 14-day trial window.'
              : confirm.plan === 'free'
                ? ' The trial end date is cleared; a used trial stays used.'
                : ' The trial end date is cleared.'}
          </p>
        );
      case 'delete-workspace':
        return (
          <div>
            <p id="admin-confirm-desc" className="muted">
              Delete the workspace for {label}? This permanently deletes the entire workspace, including archived data. Current recorded usage: {confirm.tasks ?? detail.usage.activeTasks} active tasks and{' '}
              {confirm.projects ?? detail.usage.projects} projects. The account itself stays. They can sign in to an empty workspace.
            </p>
            <label className="check-row">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />I understand this can&apos;t be undone
            </label>
          </div>
        );
      case 'delete-account':
        return (
          <div>
            <p id="admin-confirm-desc" className="muted">
              Delete the account for {label}? This permanently deletes the account, its entire workspace including archived data ({confirm.tasks ?? detail.usage.activeTasks}{' '}
              active tasks, {confirm.projects ?? detail.usage.projects} projects), and signs them out everywhere. There is no recovery afterwards.
            </p>
            <label className="check-row">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />I understand this can&apos;t be undone
            </label>
          </div>
        );
      default:
        return null;
    }
  };

  const confirmSubmit = () => {
    if (!confirm) return 'Confirm';
    switch (confirm.kind) {
      case 'suspend':
        return 'Suspend account';
      case 'restore':
        return 'Restore account';
      case 'plan':
        return `Change plan to ${PLAN_LABELS[confirm.plan ?? 'pro']}`;
      case 'delete-workspace':
        return 'Delete workspace';
      case 'delete-account':
        return 'Delete account';
      default:
        return 'Confirm';
    }
  };

  const confirmNeedsAck = confirm?.kind === 'delete-workspace' || confirm?.kind === 'delete-account';

  return (
    <section className="settings-panel" aria-labelledby="admin-users-h">
      <h2 id="admin-users-h">Users</h2>
      <p className="muted">
        Filters apply to the users on this page only. They do not search all accounts. Use Next page to see more users.
      </p>
      <div className="admin-filters">
        <Field label="Filter by email or user ID">
          <TextInput value={query} onChange={setQuery} type="search" autoComplete="off" />
        </Field>
        <Field label="Plan">
          <Select
            value={planFilter}
            onChange={(v) => setPlanFilter(v as PlanFilter)}
            options={[
              ['all', 'All plans'],
              ['free', 'Free'],
              ['trial', 'Trial'],
              ['pro', 'Pro'],
              ['unlimited', 'Unlimited'],
            ]}
          />
        </Field>
        <Field label="Status">
          <Select
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as StatusFilter)}
            options={[
              ['all', 'All statuses'],
              ['active', 'Active'],
              ['suspended', 'Suspended'],
            ]}
          />
        </Field>
      </div>
      {listError ? (
        <p className="error-text" role="alert">
          {listError}
        </p>
      ) : null}
      {listError && <Button disabled={loading} onClick={() => void refreshCurrentPage()}>Retry users</Button>}
      {loading && !current ? (
        <p className="muted">Loading users…</p>
      ) : listError && !current ? null : (
        <>
          <p className="muted admin-table-hint">Scroll the table horizontally on narrow screens. Filters apply to this page only.</p>
          <SortableTable caption="Admin users" columns={columns} rows={filtered} rowKey={(r) => r.uid} />
          <p className="muted">
            Showing {filtered.length} of {users.length} users on this page
            {query || planFilter !== 'all' || statusFilter !== 'all' ? ' (filtered)' : ''}. Page {pageIndex + 1}.
          </p>
          <div className="button-row">
            <Button disabled={pageIndex === 0 || loading} onClick={() => setPageIndex(pageIndex - 1)}>
              Previous page
            </Button>
            <Button
              disabled={!current?.nextCursor || loading}
              onClick={() => void loadPage(current?.nextCursor ?? null, pageIndex + 1)}
            >
              {loading ? 'Please wait…' : 'Next page'}
            </Button>
          </div>
        </>
      )}
      {detailUid ? (
        <Drawer title={detail ? `User ${userLabel(detail)}` : 'User'} inert={confirm !== null} onClose={() => { if (!actionLock.current) closeDetail(); }}>
          <div className="drawer-body">
          {detailLoading ? (
            <p className="muted">Loading this user…</p>
          ) : detailError ? (
            <p className="error-text" role="alert">
              {detailError}
            </p>
          ) : detail ? (
            <div>
              <dl className="account-rows">
                <div className="account-row">
                  <dt>Email</dt>
                  <dd>{detail.email ?? 'No email recorded'}</dd>
                </div>
                <div className="account-row">
                  <dt>Verified</dt>
                  <dd>{detail.emailVerified ? 'Yes' : 'No'}</dd>
                </div>
                <div className="account-row">
                  <dt>Sign-in methods</dt>
                  <dd>{detail.providers.length ? detail.providers.join(', ') : 'Not recorded'}</dd>
                </div>
                <div className="account-row">
                  <dt>Created</dt>
                  <dd>{formatDate(detail.createdAt)}</dd>
                </div>
                <div className="account-row">
                  <dt>Plan</dt>
                  <dd>{PLAN_LABELS[detail.plan]}</dd>
                </div>
                <div className="account-row">
                  <dt>Trial ends</dt>
                  <dd>{detail.plan === 'trial' ? formatDate(detail.trialEndsAt) : 'Not on trial'}</dd>
                </div>
                <div className="account-row">
                  <dt>Trial used</dt>
                  <dd>{detail.trialUsed ? 'Yes' : 'No'}</dd>
                </div>
                <div className="account-row">
                  <dt>Status</dt>
                  <dd>{detail.disabled ? 'Suspended' : 'Active'}</dd>
                </div>
                <div className="account-row">
                  <dt>Active tasks</dt>
                  <dd>
                    {detail.usage.taskCap === null ? `${detail.usage.activeTasks} · Unlimited` : `${detail.usage.activeTasks} of ${detail.usage.taskCap}`}
                  </dd>
                </div>
                <div className="account-row">
                  <dt>Projects</dt>
                  <dd>
                    {detail.usage.projectCap === null ? `${detail.usage.projects} · Unlimited` : `${detail.usage.projects} of ${detail.usage.projectCap}`}
                  </dd>
                </div>
                <div className="account-row">
                  <dt>Saves today</dt>
                  <dd>
                    {detail.usage.writesLimit === null
                      ? `${detail.usage.writesToday ?? 'Not reported'} · Unlimited`
                      : `${detail.usage.writesToday ?? 'Not reported'} of ${detail.usage.writesLimit}`}
                  </dd>
                </div>
              </dl>
              <h3>Actions</h3>
              <div className="button-row">
                {detail.disabled ? (
                  <Button
                    disabled={actionBusy}
                    onClick={() => {
                      setAck(false);
                      setActionError(null);
                      setConfirm({ kind: 'restore', uid: detail.uid, email: detail.email });
                    }}
                  >
                    Restore account
                  </Button>
                ) : (
                  <Button
                    className="button danger"
                    disabled={actionBusy}
                    onClick={() => {
                      setAck(false);
                      setActionError(null);
                      setConfirm({ kind: 'suspend', uid: detail.uid, email: detail.email });
                    }}
                  >
                    Suspend account
                  </Button>
                )}
                <Button icon="download" disabled={actionBusy} onClick={() => void exportDetail()}>
                  Export workspace
                </Button>
              </div>
              <Field label="Change plan">
                <Select
                  value={newPlan}
                  onChange={(v) => setNewPlan(v as Plan)}
                  options={[
                    ['free', 'Free'],
                    ['trial', 'Trial (fresh 14 days)'],
                    ['pro', 'Pro'],
                  ]}
                />
              </Field>
              <div className="button-row">
                <Button
                  disabled={actionBusy || newPlan === detail.plan}
                  onClick={() => {
                    setAck(false);
                    setActionError(null);
                    setConfirm({ kind: 'plan', uid: detail.uid, email: detail.email, plan: newPlan, fromPlan: detail.plan });
                  }}
                >
                  Change plan
                </Button>
              </div>
              <div className="button-row">
                <Button
                  className="button danger"
                  disabled={actionBusy}
                  onClick={() => {
                    setAck(false);
                    setActionError(null);
                    setConfirm({
                      kind: 'delete-workspace',
                      uid: detail.uid,
                      email: detail.email,
                      tasks: detail.usage.activeTasks,
                      projects: detail.usage.projects,
                    });
                  }}
                >
                  Delete workspace
                </Button>
                <Button
                  className="button danger"
                  disabled={actionBusy}
                  onClick={() => {
                    setAck(false);
                    setActionError(null);
                    setConfirm({
                      kind: 'delete-account',
                      uid: detail.uid,
                      email: detail.email,
                      tasks: detail.usage.activeTasks,
                      projects: detail.usage.projects,
                    });
                  }}
                >
                  Delete account
                </Button>
              </div>
              {actionError ? (
                <p className="error-text" role="alert">
                  {actionError}
                </p>
              ) : null}
              <h3>Recent activity</h3>
              {detail.audit.length === 0 ? (
                <p className="muted">No audit entries for this account yet.</p>
              ) : (
                <ul className="admin-audit-list">
                  {detail.audit.map((e) => (
                    <li key={e.id ?? `${e.at}-${e.action}`}>
                      <span className="admin-audit-action">{auditActionLabel(e.action)}</span>{' '}
                      <span className="muted">
                        · {formatDateTime(e.at)} · {e.detail}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
          </div>
        </Drawer>
      ) : null}
      {confirm && detail ? (
        <Dialog
          title={CONFIRM_TITLES[confirm.kind]}
          alert
          describedBy="admin-confirm-desc"
          initialFocus="cancel"
          onClose={() => {
            if (actionLock.current) return;
            setConfirm(null);
            setAck(false);
          }}
        >
          {confirmBody()}
          {actionError ? (
            <p className="error-text" role="alert">
              {actionError}
            </p>
          ) : null}
          <div className="button-row">
            <Button
              className="button danger"
              disabled={(confirmNeedsAck && !ack) || actionBusy}
              onClick={() => void confirmAction()}
            >
              {actionBusy ? 'Please wait…' : confirmSubmit()}
            </Button>
            <Button
              disabled={actionBusy}
              onClick={() => {
                setConfirm(null);
                setAck(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </Dialog>
      ) : null}
    </section>
  );
}
