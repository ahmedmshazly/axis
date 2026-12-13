// Customer account portal (Phase 5, D-84, directive §18). Router-lazy —
// like Inbox/Archive, none of this code is in the board's first-paint
// bundle. Cloud-mode-first: in local mode there is no account, so the
// portal shows an honest local-mode state (plan + local usage, export,
// delete local data) and says so plainly.
//
// Billing is a sandbox prototype (Phase 7 Slice B, Polar) — the section
// below shows the live sandbox state and NEVER fakes billing data,
// invoices, or payment methods. Prices are the PROPOSED sandbox prices
// ($6/month, $48/year), labelled as such. MFA is an honest note, never
// a faked control (D-83).
// Email notifications do not exist yet; the Reminders switch below is
// the same setting Settings owns (single source, same storage).
import { useEffect, useState } from 'react';
import { useAxis } from '../../state/axis.js';
import { Button, Field, TextInput } from '../../components/ui/index.js';
import { SectionLinks, WorkspaceReminders } from '../settings/PreferenceSections.js';
import { usagePercent } from '../settings/settings-contract.mjs';
import { PageTitle } from '../../components/rows.js';
import { authMessage } from '../../auth-messages.mjs';
import { today } from '../../domain.mjs';
import type { AccountInfo, AccountSession, BillingStatus, Plan } from '../../schema.js';

const PLAN_LABELS: Record<Plan, string> = { free: 'Free', trial: 'Trial', pro: 'Pro', unlimited: 'Unlimited' };
const PROVIDER_LABELS: Record<string, string> = { google: 'Google', password: 'Email and password', 'google.com': 'Google' };

function formatDate(iso: string | null): string {
  if (!iso) return 'Not recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not recorded';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Not recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not recorded';
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} at ${d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })}`;
}

function trialDaysLeft(trialEndsAt: string | null): number | null {
  if (!trialEndsAt) return null;
  const ends = Date.parse(trialEndsAt);
  if (Number.isNaN(ends)) return null;
  return Math.max(0, Math.ceil((ends - Date.now()) / 86400000));
}

function UsageBar({ label, used, cap }: { label: string; used: number; cap: number | null }) {
  const pct = usagePercent(used, cap);
  return (
    <div>
      <div className="account-row">
        <span>{label}</span>
        <span>
          {cap === null ? `${used} · Unlimited` : `${used} of ${cap}`}
        </span>
      </div>
      {pct !== null && <div className="usage-bar" role="img" aria-label={`${label}: ${used} of ${cap} used`}>
        <div className="usage-fill" style={{ width: `${pct}%` }} />
      </div>}
    </div>
  );
}

export function AccountView() {
  const { data, remote, signOut, authInfo, accountApi, plan, trialEndsAt, usage, notify, deleteLocalData } = useAxis();
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [session, setSession] = useState<AccountSession | null>(null);
  const [accountLoading, setAccountLoading] = useState(Boolean(accountApi));
  const [accountAttempt, setAccountAttempt] = useState(0);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [trialBusy, setTrialBusy] = useState(false);
  const [trialMsg, setTrialMsg] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailMsg, setEmailMsg] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [revokeBusy, setRevokeBusy] = useState(false);
  // "Sign out everywhere" ends every session on every device, so it asks
  // first (the plain Sign out above needs no confirmation).
  const [revokeArmed, setRevokeArmed] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [deleteAck, setDeleteAck] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [localDeleted, setLocalDeleted] = useState(false);
  // Phase 7 Slice B (D-119): Polar sandbox billing state. Null until
  // the server answers; the section below renders the honest state for
  // each case (not configured / no subscription / subscription live).
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [billingLoading, setBillingLoading] = useState(Boolean(accountApi));
  const [billingError, setBillingError] = useState<string | null>(null);
  const [billingBusy, setBillingBusy] = useState(false);
  const billingSuccess = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('billing') === 'success';

  // Cloud mode: the account record + this session come from the API and
  // the ID token. The workspace GET (cloud.tsx) already carries plan +
  // usage, which the portal falls back to while this loads.
  useEffect(() => {
    if (!accountApi) return;
    let cancelled = false;
    setAccountLoading(true);
    setAccountError(null);
    Promise.all([accountApi.getAccount(), accountApi.getSession()])
      .then(([a, s]) => {
        if (cancelled) return;
        setAccount(a);
        setSession(s);
        setAccountLoading(false);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setAccountError(e instanceof Error ? e.message : 'Could not load your account.');
        setAccountLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountApi, accountAttempt]);

  const refreshAccount = async () => {
    if (!accountApi) return;
    setAccountError(null);
    try {
      setAccount(await accountApi.getAccount());
    } catch (e: unknown) {
      setAccountError(e instanceof Error ? e.message : 'Could not load your account.');
    }
  };

  // Phase 7 Slice B (D-119): billing status comes from the server (the
  // only thing that talks to Polar). A failed load leaves the section
  // in its honest "not configured" state with the server's message.
  useEffect(() => {
    if (!accountApi) return;
    let cancelled = false;
    setBillingLoading(true);
    setBillingError(null);
    accountApi
      .getBillingStatus()
      .then((b) => {
        if (cancelled) return;
        setBilling(b);
        setBillingLoading(false);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setBillingError(e instanceof Error ? e.message : 'Could not load billing status.');
        setBillingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountApi]);

  const refreshBilling = async () => {
    if (!accountApi) return;
    setBillingError(null);
    setBillingLoading(true);
    try {
      setBilling(await accountApi.getBillingStatus());
    } catch (e: unknown) {
      setBillingError(e instanceof Error ? e.message : 'Could not load billing status.');
    } finally { setBillingLoading(false); }
  };

  const subscribe = async (interval: 'monthly' | 'annual') => {
    if (!accountApi || billingBusy) return;
    setBillingBusy(true);
    setBillingError(null);
    try {
      const { checkoutUrl } = await accountApi.startCheckout('polar', interval);
      // The hosted checkout is Polar's page; the success redirect is
      // NOT proof of payment — the plan changes only from a verified
      // webhook delivery (the portal refreshes the status on return).
      window.location.href = checkoutUrl;
    } catch (e: unknown) {
      setBillingError(e instanceof Error ? e.message : 'Could not start checkout. Try again.');
      setBillingBusy(false);
    }
  };

  const openPortal = async () => {
    if (!accountApi || billingBusy) return;
    setBillingBusy(true);
    setBillingError(null);
    try {
      const { portalUrl } = await accountApi.openCustomerPortal('polar');
      window.location.href = portalUrl;
    } catch (e: unknown) {
      setBillingError(e instanceof Error ? e.message : 'Could not open the customer portal. Try again.');
      setBillingBusy(false);
    }
  };

  const shownPlan: Plan = account?.plan ?? plan;
  const shownTrialEndsAt: string | null = account?.trialEndsAt ?? trialEndsAt;
  const shownUsage = account?.usage ?? usage;
  const daysLeft = shownPlan === 'trial' ? trialDaysLeft(shownTrialEndsAt) : null;

  const startTrial = async () => {
    if (!accountApi || trialBusy) return;
    setTrialBusy(true);
    setTrialMsg(null);
    try {
      await accountApi.startTrial();
      await refreshAccount();
      notify('Trial started. Pro limits for 14 days.');
    } catch (e: unknown) {
      setTrialMsg(e instanceof Error ? e.message : 'Could not start the trial. Try again.');
    } finally {
      setTrialBusy(false);
    }
  };

  const endTrial = async () => {
    if (!accountApi || trialBusy) return;
    setTrialBusy(true);
    setTrialMsg(null);
    try {
      await accountApi.endTrial();
      await refreshAccount();
      notify('Trial ended. You are back on the free plan.');
    } catch (e: unknown) {
      setTrialMsg(e instanceof Error ? e.message : 'Could not end the trial. Try again.');
    } finally {
      setTrialBusy(false);
    }
  };

  const changePassword = async () => {
    if (!accountApi || pwBusy) return;
    if (newPassword.length < 6) {
      setPwMsg('Password must be at least 6 characters.');
      return;
    }
    setPwBusy(true);
    setPwMsg(null);
    try {
      await accountApi.changePassword(newPassword);
      setNewPassword('');
      setPwMsg(null);
      notify('Password changed.');
    } catch (e: unknown) {
      setPwMsg(authMessage(e, 'password'));
    } finally {
      setPwBusy(false);
    }
  };

  const changeEmail = async () => {
    if (!accountApi || emailBusy) return;
    const email = newEmail.trim();
    if (!email) {
      setEmailMsg('Enter a valid email address.');
      return;
    }
    setEmailBusy(true);
    setEmailMsg(null);
    try {
      await accountApi.changeEmail(email);
      setNewEmail('');
      setEmailMsg(null);
      notify(`A verification email was sent to ${email}. Your email changes once you open the link in it.`);
    } catch (e: unknown) {
      setEmailMsg(authMessage(e, 'email'));
    } finally {
      setEmailBusy(false);
    }
  };

  const signOutEverywhere = async () => {
    if (!accountApi || revokeBusy) return;
    setRevokeBusy(true);
    setRevokeError(null);
    try {
      const result = await accountApi.revokeSessions();
      if (result?.revoked !== true) throw new Error("Session revocation was not confirmed by the server.");
    } catch {
      // The local sign-out below still ends this session; a failed
      // revoke is not a reason to leave the user signed in here. The
      // revoke itself can be retried from this page.
      setRevokeError(
        'Other sessions could not be ended. This session was signed out. Sign in and try "Sign out everywhere" again if another device is still signed in.',
      );
      notify('Could not revoke other sessions. This session was signed out. Try "Sign out everywhere" again after signing in.');
    }
    setRevokeArmed(false);
    setRevokeBusy(false);
    signOut?.();
  };

  const exportAccount = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      accountDetailsStatus: !remote ? "not-applicable" : account ? "included" : "unavailable",
      account: account
        ? {
            email: account.email,
            emailVerified: account.emailVerified,
            providers: account.providers,
            createdAt: account.createdAt,
            plan: account.plan,
            trialEndsAt: account.trialEndsAt,
            trialStartedAt: account.trialStartedAt,
            trialUsed: account.trialUsed,
          }
        : null,
      workspace: data,
    };
    const a = document.createElement('a');
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    a.href = url;
    a.download = `axis-account-${today()}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(remote && !account ? 'Workspace exported; account details unavailable.' : 'Export downloaded.');
  };

  const deleteCloudAccount = async () => {
    if (!accountApi || deleteBusy || !deleteAck) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const result = await accountApi.deleteAccount();
      if (result?.deleted !== true) throw new Error("Deletion was not confirmed by the server.");
      // The account is gone server-side, so this session is dead
      // whatever happens next. The confirmation stays on screen with
      // its own Sign out button: signing out here would unmount the
      // app (cloud.tsx renders the sign-in card) before the
      // confirmation could be read.
      setDeleted(true);
    } catch (e: unknown) {
      setDeleteError(e instanceof Error ? e.message : 'Could not delete your account. Try again.');
    } finally {
      setDeleteBusy(false);
    }
  };

  const deleteLocal = () => {
    if (!deleteAck) return;
    deleteLocalData();
    setLocalDeleted(true);
  };

  if (deleted) {
    return (
      <div className="page narrow preference-page">
        <PageTitle k="07 / ACCOUNT" title="Account deleted" sub="Your account and workspace have been deleted." />
        <section className="settings-panel">
          <p>Your account is gone. Sign out to finish. This session no longer has an account behind it.</p>
          <div className="button-row">
            <Button className="button primary" onClick={() => signOut?.()}>
              Sign out
            </Button>
          </div>
        </section>
      </div>
    );
  }

  if (localDeleted) {
    return (
      <div className="page narrow preference-page">
        <PageTitle k="07 / ACCOUNT" title="Local data deleted" sub="Your local workspace and local data have been deleted." />
        <section className="settings-panel">
          <p>The workspace is empty. There was no account to delete. Local data lives only in this browser.</p>
          <div className="button-row">
            <Button className="button primary" onClick={() => window.location.assign('/board')}>
              Back to the board
            </Button>
          </div>
        </section>
      </div>
    );
  }

  const providers = account?.providers ?? (authInfo?.hasPassword ? ['password'] : []);
  const email = account?.email ?? authInfo?.email;

  return (
    <div className="page narrow preference-page">
      <PageTitle k="07 / ACCOUNT" title="Account" sub="Your account, plan and data." />
      <SectionLinks items={[["account-overview-h", "Overview"], ["account-plan-h", "Plan & usage"], ["account-security-h", "Security"], ["account-notifications-h", "Notifications"], ["account-data-h", "Data"], ["account-billing-h", "Billing"], ["account-support-h", "Support"]]} />
      {accountError ? <div className="preference-note"><p className="error-text" role="alert">{accountError}</p><Button disabled={accountLoading} onClick={() => setAccountAttempt(n => n + 1)}>Retry account details</Button></div> : null}

      <section className="settings-panel" aria-labelledby="account-overview-h">
        <h2 id="account-overview-h">Overview</h2>
        {remote ? (
          accountLoading ? (
            <p className="muted">Loading your account…</p>
          ) : (
            <dl className="account-rows">
              <div className="account-row">
                <dt>Email</dt>
                <dd>{email ?? 'Not recorded'}</dd>
              </div>
              <div className="account-row">
                <dt>Email verification</dt><dd>{account ? (account.emailVerified ? "Verified" : "Not verified") : "Not available"}</dd>
              </div><div className="account-row">
                <dt>Sign-in methods</dt>
                <dd>{providers.length ? providers.map((p) => PROVIDER_LABELS[p] ?? p).join(', ') : 'Not recorded'}</dd>
              </div>
              <div className="account-row">
                <dt>Account created</dt>
                <dd>{formatDate(account?.createdAt ?? null)}</dd>
              </div>
              <div className="account-row">
                <dt>Plan</dt>
                <dd>{PLAN_LABELS[shownPlan]}</dd>
              </div>
            </dl>
          )
        ) : (
          <p>
            No account here. This workspace lives in this browser only. Sign in from cloud mode to create an account; your local data stays
            on this device either way.
          </p>
        )}
      </section>

      <section className="settings-panel" aria-labelledby="account-plan-h">
        <h2 id="account-plan-h">Plan &amp; usage</h2>
        <dl className="account-rows">
          <div className="account-row">
            <dt>Current plan</dt>
            <dd>{PLAN_LABELS[shownPlan]}</dd>
          </div>
          {shownPlan === 'trial' ? (
            <div className="account-row">
              <dt>Trial</dt>
              <dd>
                {daysLeft === null ? `Ends ${formatDate(shownTrialEndsAt)}` : `Ends ${formatDate(shownTrialEndsAt)} (${daysLeft} day${daysLeft === 1 ? '' : 's'} left)`}
              </dd>
            </div>
          ) : null}
          {shownPlan === 'free' && account ? (
            <div className="account-row">
              <dt>Trial</dt>
              <dd>{account.trialUsed ? 'Already used' : 'Not started'}</dd>
            </div>
          ) : null}
        </dl>
        <div className="account-usage">
          <UsageBar label="Active tasks" used={shownUsage.activeTasks} cap={shownUsage.taskCap} />
          <UsageBar label="Projects" used={shownUsage.projects} cap={shownUsage.projectCap} />
        </div>
        <dl className="account-rows">
          <div className="account-row">
            <dt>Write budget today</dt>
            <dd>
              {shownPlan === 'unlimited'
                ? 'Unlimited'
                : shownUsage.writesToday === null || shownUsage.writesLimit === null
                ? remote
                  ? 'Not reported by the server'
                  : 'Not applicable in local mode'
                : `${shownUsage.writesToday} of ${shownUsage.writesLimit} saves used`}
            </dd>
          </div>
        </dl>
        {remote && shownPlan === 'free' && account && !account.trialUsed ? (
          <div className="button-row">
            <Button className="button primary" onClick={startTrial} disabled={trialBusy}>
              {trialBusy ? 'Please wait…' : 'Start a free 14-day trial'}
            </Button>
          </div>
        ) : null}
        {remote && shownPlan === 'trial' ? (
          <div className="button-row">
            <Button onClick={endTrial} disabled={trialBusy}>
              {trialBusy ? 'Please wait…' : 'End trial'}
            </Button>
          </div>
        ) : null}
        {remote && shownPlan === 'free' && !account ? (
          <p className="muted">Trial status loads with your account above.</p>
        ) : null}
        {!remote ? <p className="muted">Trials and paid plans need a cloud account.</p> : null}
        {trialMsg ? <p className="error-text">{trialMsg}</p> : null}
      </section>

      <section className="settings-panel" aria-labelledby="account-security-h">
        <h2 id="account-security-h">Security</h2>
        {remote ? (
          <>
            {authInfo?.hasPassword || providers.includes('password') ? (
              <div>
                <Field label="New password">
                  <TextInput value={newPassword} onChange={setNewPassword} type="password" autoComplete="new-password" />
                </Field>
                <p className="muted">Password must be at least 6 characters.</p>
                {pwMsg ? <p className="error-text">{pwMsg}</p> : null}
                <Button onClick={changePassword} disabled={!accountApi || pwBusy || newPassword.length === 0}>
                  {pwBusy ? 'Please wait…' : 'Change password'}
                </Button>
              </div>
            ) : (
              <p>
                You sign in with Google, so there is no password to change here. Add email sign-in in <a href="/settings">Settings</a> to set a
                password.
              </p>
            )}
            <div>
              <Field label="New email">
                <TextInput value={newEmail} onChange={setNewEmail} type="email" autoComplete="email" />
              </Field>
              <p className="muted">A verification email goes to the new address. Your email changes once you open the link in it.</p>
              {emailMsg ? <p className="error-text">{emailMsg}</p> : null}
              <Button onClick={changeEmail} disabled={!accountApi || emailBusy || newEmail.trim().length === 0}>
                {emailBusy ? 'Please wait…' : 'Change email'}
              </Button>
            </div>
            <h3>Sessions</h3>
            {session ? (
              <dl className="account-rows">
                <div className="account-row">
                  <dt>This session</dt>
                  <dd>
                    {(session.provider ? (PROVIDER_LABELS[session.provider] ?? session.provider) : 'Sign-in') +
                      (session.email ? ` · ${session.email}` : '') +
                      (session.signedInAt ? ` · Signed in ${formatDateTime(session.signedInAt)}` : ' · Signed-in time not available')}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="muted">Session details are not available right now.</p>
            )}
            <div className="button-row">
              <Button className="button primary" onClick={() => signOut?.()}>
                Sign out
              </Button>
            </div>
            <p className="muted">Signs you out on this device. Your workspace stays in the cloud and is waiting when you sign back in.</p>
            <div className="button-row">
              {revokeArmed ? (
                <>
                  <Button className="button danger" onClick={signOutEverywhere} disabled={!accountApi || revokeBusy}>
                    {revokeBusy ? 'Please wait…' : 'Yes, sign out everywhere'}
                  </Button>
                  <Button
                    onClick={() => {
                      setRevokeArmed(false);
                      setRevokeError(null);
                    }}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <Button className="button danger" onClick={() => setRevokeArmed(true)}>
                  Sign out everywhere
                </Button>
              )}
            </div>
            {revokeError ? (
              <p className="error-text" role="alert">
                {revokeError}
              </p>
            ) : null}
            <p className="muted">
              {revokeArmed
                ? 'This signs you out on every device, including this one. You will have to sign in again here.'
                : 'For a lost or shared device: ends every session, including this one. It asks before it does anything.'}
            </p>
          </>
        ) : (
          <p>No account here. This workspace lives in this browser only. Sign in from cloud mode to manage security.</p>
        )}
        <h3>Two-factor authentication</h3>
        <p>
          Two-factor authentication is not available in Axis yet. There is no setting to enable it here.
        </p>
      </section>

      <section className="settings-panel" aria-labelledby="account-notifications-h">
        <h2 id="account-notifications-h">Notifications</h2>
        <WorkspaceReminders />
      </section>

      <section className="settings-panel" aria-labelledby="account-data-h">
        <h2 id="account-data-h">Data</h2>
        <p className="muted">
          {remote
            ? account ? 'Export downloads your account details and full workspace.' : 'Export downloads the workspace. Account details are currently unavailable and will be marked as such.'
            : 'Export downloads one file with your full workspace. There is no account in local mode, so no account details are included.'}
        </p>
        <div className="button-row">
          <Button icon="download" onClick={exportAccount}>
            Export account
          </Button>
        </div>
        {!deleteArmed ? (
          <div className="button-row">
            <Button
              className="button danger"
              onClick={() => {
                setDeleteArmed(true);
                setDeleteAck(false);
                setDeleteError(null);
              }}
            >
              {remote ? 'Delete account' : 'Delete local data'}
            </Button>
          </div>
        ) : (
          <div>
            <p>
              {remote
                ? 'Deleting your account deletes your workspace and your sign-in for good. Export first if you want a copy, there is no way back.'
                : 'Deleting your local data clears this workspace from this browser for good. Export first if you want a copy.'}
            </p>
            {remote && billing?.subscription ? (
              <p>
                Your subscription is cancelled at the same moment. If that cancellation fails, nothing is deleted and you keep your account.
              </p>
            ) : null}
            <div className="button-row">
              <Button icon="download" onClick={exportAccount}>
                Export account
              </Button>
            </div>
            <label className="check-row">
              <input type="checkbox" checked={deleteAck} onChange={(e) => setDeleteAck(e.target.checked)} />I understand this can’t be undone.
            </label>
            {deleteError ? (
              <p className="error-text" role="alert">
                {deleteError}
              </p>
            ) : null}
            <div className="button-row">
              <Button
                className="button danger"
                disabled={!deleteAck || deleteBusy || (remote && !accountApi)}
                onClick={() => (remote ? void deleteCloudAccount() : deleteLocal())}
              >
                {deleteBusy ? 'Please wait…' : remote ? 'Delete my account' : 'Delete my local data'}
              </Button>
              <Button
                onClick={() => {
                  setDeleteArmed(false);
                  setDeleteAck(false);
                  setDeleteError(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="settings-panel" aria-labelledby="account-support-h">
        <h2 id="account-support-h">Support</h2>
        <p>There is no support channel yet: no email, chat, or ticket system. No help pages are published.</p>
        <p className="muted">
          Until there is, Export account above is how you get a copy of your data. Help pages will be linked from here once they exist, not before.
        </p>
      </section>

      <section className="settings-panel" aria-labelledby="account-billing-h">
        <h2 id="account-billing-h">Billing</h2>
        {shownPlan === 'unlimited' && !(billing && billing.provider === 'polar' && billing.subscription) ? (
          <p>Unlimited owner account. No subscription is needed and nothing is charged.</p>
        ) : !accountApi ? (
          <p>Billing is in sandbox testing. No live billing yet, no payment method stored, no invoices.</p>
        ) : billingLoading && !billing ? (
          <p>Checking billing status…</p>
        ) : billingError && !billing ? (
          <>
            <p>{billingError}</p>
            <Button onClick={() => void refreshBilling()}>Retry</Button>
          </>
        ) : billing && billing.provider === 'polar' && billing.subscription ? (
          <>
            {billingSuccess && (
              <p>
                Returned from checkout. Payment status is not confirmed by this redirect. Sandbox Pro access activates only once Polar confirms the test subscription; the plan
                changes from a verified webhook, not from this redirect.
              </p>
            )}
            <p>
              Pro subscription: {billing.subscription.status}
              {billing.subscription.interval ? `, ${billing.subscription.interval}` : ''}
              {billing.subscription.currentPeriodEnd ? `, current period ends ${formatDate(billing.subscription.currentPeriodEnd)}` : ''}.
              {billing.subscription.cancelAtPeriodEnd ? ' It ends at the current period and will not renew.' : ''}
            </p>
            <p className="muted">Sandbox test mode: no real payment is taken. Proposed Pro pricing is $6 a month or $48 a year.</p>
            <Button onClick={() => void openPortal()} disabled={billingBusy}>
              Manage test subscription
            </Button>
            {billingError && <p role="alert">{billingError}</p>}
          </>
        ) : billing && billing.provider === 'polar' ? (
          <>
            {billingSuccess && (
              <p>
                Returned from checkout. Payment status is not confirmed by this redirect. Sandbox Pro access activates only once Polar confirms the test subscription; the plan
                changes from a verified webhook, not from this redirect.
              </p>
            )}
            <p>
              Proposed Pro pricing is $6 a month or $48 a year. A free 14-day trial is available once per eligible account. Sandbox test mode: no real payment is taken.
            </p>
            <div className="row-actions">
              <Button onClick={() => void subscribe('monthly')} disabled={billingBusy}>
                Test monthly subscription ($6)
              </Button>
              <Button onClick={() => void subscribe('annual')} disabled={billingBusy}>
                Test annual subscription ($48)
              </Button>
            </div>
            {billingError && <p role="alert">{billingError}</p>}
          </>
        ) : (
          <p>Billing is in sandbox testing. No live billing yet, no payment method stored, no invoices.</p>
        )}
      </section>
    </div>
  );
}
