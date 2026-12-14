import { COPY } from '../../copy.mjs';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { applyDoneAgePolicy } from '../../domain.mjs';
import { dailyCapacityOf, horizonDaysOf, resolveUserTimezone } from '../../horizon.mjs';
import { useAxis } from '../../state/axis.js';
import { Button, Field, RadioGroup, Select, Switch, TextInput } from '../../components/ui/index.js';
import { SectionLinks, WorkspaceReminders } from './PreferenceSections.js';
import { archiveAgeChoice } from './settings-contract.mjs';
import { PageTitle } from '../../components/rows.js';

const COMMON_TIMEZONES = [
  ['auto', 'Browser default (automatic)'],
  ['America/New_York', 'America / New York'],
  ['America/Chicago', 'America / Chicago'],
  ['America/Los_Angeles', 'America / Los Angeles'],
  ['Europe/London', 'Europe / London'],
  ['Europe/Berlin', 'Europe / Berlin'],
  ['Africa/Cairo', 'Africa / Cairo'],
  ['Asia/Dubai', 'Asia / Dubai'],
  ['Asia/Singapore', 'Asia / Singapore'],
  ['Asia/Tokyo', 'Asia / Tokyo'],
  ['Australia/Sydney', 'Australia / Sydney'],
  ['UTC', 'UTC'],
] as const;

export function SettingsView() {
  const {
    data,
    remote,
    signOut,
    authInfo,
    linkEmail,
    plan,
    theme,
    setTheme,
    motion,
    setMotion,
    density,
    setDensity,
    commit,
    exportData,
    exportMarkdown,
    importData,
    openModal,
  } = useAxis();

  const [linkEmailAddr, setLinkEmailAddr] = useState(authInfo?.email || '');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkMsg, setLinkMsg] = useState<string | null>(null);
  const [linked, setLinked] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [doneAgeProNote, setDoneAgeProNote] = useState(false);
  const [writerDraft, setWriterDraft] = useState(data.settings?.writerName ?? '');

  const isFree = plan === 'free';
  const capacity = dailyCapacityOf(data.settings);
  const horizonDays = horizonDaysOf(data.settings);
  const currentTz = resolveUserTimezone(data.settings);

  const patchSettings = (patch: Record<string, unknown>, toast: string) => {
    commit((w) => ({ ...w, settings: { ...w.settings, ...patch } }), toast, true);
  };

  const addEmailSignIn = async () => {
    if (!linkEmail || linkBusy) return;
    const email = (linkEmailAddr || '').trim();
    const password = linkPassword;
    if (!email || password.length < 6) {
      setLinkMsg('Enter your email and a password of at least 6 characters.');
      return;
    }
    setLinkBusy(true);
    setLinkMsg(null);
    try {
      await linkEmail(email, password);
      setLinked(true);
      setLinkPassword('');
      setLinkMsg('Email sign-in added. You can now sign in with this email and password.');
    } catch (e: unknown) {
      const code = (e as { code?: string })?.code || '';
      setLinkMsg(
        code === 'auth/email-already-in-use'
          ? 'That email is already used by another sign-in. Use a different email.'
          : code === 'auth/requires-recent-login'
            ? 'For security, sign out and sign in again with Google, then try again.'
            : code === 'auth/weak-password'
              ? 'Password must be at least 6 characters.'
              : code === 'auth/invalid-email'
                ? 'Enter a valid email address.'
                : 'Could not add email sign-in. Try again.',
      );
    } finally {
      setLinkBusy(false);
    }
  };

  const setActorModel = (on: boolean) => {
    patchSettings({ actorModel: on ? 'on' : 'off' }, 'Responsibility tracking ' + (on ? 'enabled' : 'hidden'));
  };

  return (
    <div className="page narrow preference-page">
      <PageTitle title="Settings" sub="Tune your runway horizon, appearance, and workspace preferences." />
      <SectionLinks
        items={[
          ['planning', 'Runway & Capacity'],
          ['appearance', 'Appearance'],
          ['workflow', 'Archive timing'],
          ['responsibility', 'Responsibility'],
          ['reminders', 'Reminders'],
          ['workspace-data', 'Data'],
          ...(remote && linkEmail ? ([['email-sign-in', 'Email sign-in']] as const) : []),
          ['shortcuts', 'Shortcuts'],
        ]}
      />

      <section id="planning" className="settings-panel" aria-labelledby="planning-h">
        <h2 id="planning-h">Runway &amp; daily capacity</h2>
        <p className="muted">
          Control how far ahead your Board looks and how much focused work counts as a full day. Heavy multi-day tasks automatically surface early based on effort.
        </p>
        <div className="preference-appearance-grid">
          <Field label="Default runway window" hint="Tasks outside this window stay calmly tucked in Coming later.">
            <Select
              value={String(horizonDays)}
              onChange={(v) => patchSettings({ horizonDays: Number(v) }, `Runway window set to ${v} days`)}
              options={[
                ['1', 'Today only (1 day)'],
                ['3', 'Next 3 days (recommended)'],
                ['7', 'Next 7 days'],
                ['14', 'Next 14 days'],
              ]}
            />
          </Field>
          <Field label="Daily focused capacity" hint="Used to warn when a day is overloaded.">
            <Select
              value={String(capacity)}
              onChange={(v) => patchSettings({ dailyCapacityMinutes: Number(v) }, `Daily budget set to ${Number(v) / 60} hours`)}
              options={[
                ['120', '2 hours / day (light)'],
                ['180', '3 hours / day'],
                ['240', '4 hours / day (balanced)'],
                ['360', '6 hours / day (intense)'],
                ['480', '8 hours / day'],
              ]}
            />
          </Field>
        </div>
        <Field label="Calendar timezone" hint={`Currently resolving dates in ${currentTz}.`}>
          <Select
            value={data.settings?.timezone || 'auto'}
            onChange={(v) => patchSettings({ timezone: v === 'auto' ? null : v }, v === 'auto' ? 'Timezone set to browser default' : `Timezone set to ${v}`)}
            options={COMMON_TIMEZONES as unknown as Array<readonly [string, string]>}
          />
        </Field>
      </section>

      <section id="appearance" className="settings-panel" aria-labelledby="appearance-h">
        <h2 id="appearance-h">Appearance</h2>
        <p className="preference-kicker">On this device</p>
        <div className="preference-appearance-grid">
          <RadioGroup
            label="Theme"
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'light', label: 'Light', description: 'Alabaster mineral surfaces with Deep Verdigris accent.' },
              { value: 'dark', label: 'Dark', description: 'Obsidian slate surfaces with luminous teal accent.' },
              { value: 'system', label: 'System', description: 'Matches your operating system automatically.' },
            ]}
          />
          <RadioGroup
            label="Board density"
            value={density}
            onChange={setDensity}
            options={[
              { value: 'normal', label: 'Comfortable', description: 'Balanced breathing room around cards and columns.' },
              { value: 'compact', label: 'Compact', description: 'Tighter spacing to see more cards at once.' },
            ]}
          />
        </div>
        <Switch
          checked={motion === 'reduced'}
          onChange={(on) => setMotion(on ? 'reduced' : 'auto')}
          label="Reduce motion"
          description="Turns off animations and transitions in Axis. Your operating system Reduce Motion preference is always honored."
        />
      </section>

      <section id="workflow" className="settings-panel" aria-labelledby="workflow-h">
        <h2 id="workflow-h">Finished task hygiene</h2>
        <p className="preference-kicker">Workspace preference</p>
        <p className="muted">Completed tasks older than this move automatically to Archive, where they remain restorable.</p>
        <Field label="Archive completed tasks older than">
          <Select
            value={data.settings?.doneAgeDays === null ? '' : String(data.settings?.doneAgeDays ?? 30)}
            onChange={(v) => {
              const choice = archiveAgeChoice(v, plan);
              if (!choice.ok) {
                setDoneAgeProNote(choice.reason === 'plan');
                return;
              }
              const days = choice.days;
              setDoneAgeProNote(false);
              commit(
                (w) => applyDoneAgePolicy({ ...w, settings: { ...w.settings, doneAgeDays: days } }),
                COPY.notice.donePolicy,
                true,
              );
            }}
            options={[
              ['7', isFree ? '7 days (Pro)' : '7 days'],
              ['14', isFree ? '14 days (Pro)' : '14 days'],
              ['30', '30 days'],
              ['90', isFree ? '90 days (Pro)' : '90 days'],
              ['', isFree ? 'Never (Pro)' : 'Never'],
            ]}
          />
        </Field>
        {doneAgeProNote ? (
          <p className="error-text" role="alert">
            Custom archive timing is a Pro feature. This change was not saved — your workspace stays at{' '}
            {data.settings?.doneAgeDays === null ? 'Never' : `${data.settings?.doneAgeDays ?? 30} days`}.
          </p>
        ) : null}
      </section>

      <section id="responsibility" className="settings-panel" aria-labelledby="responsibility-h">
        <h2 id="responsibility-h">Responsibility &amp; agent tracking</h2>
        <p className="preference-kicker">Workspace preference</p>
        <p className="muted">
          Track task owners, handoffs, approval gates, and verification checks across people or AI agents. Turning this off hides those surfaces without deleting stored values.
        </p>
        <Switch checked={data.settings?.actorModel === 'on'} onChange={setActorModel} label="Show responsibility tracking" />
        {data.settings?.actorModel === 'on' ? (
          <div className="preference-appearance-grid" style={{ marginTop: 12 }}>
            <Field label="Flag inactive agent work after">
              <Select
                value={String(data.settings?.staleAfterHours ?? 72)}
                onChange={(v) => patchSettings({ staleAfterHours: Number(v) }, `Stale threshold set to ${v} hours`)}
                options={[
                  ['12', '12 hours'],
                  ['24', '24 hours'],
                  ['48', '48 hours'],
                  ['72', '72 hours (default)'],
                  ['168', '7 days'],
                ]}
              />
            </Field>
            <Field label="Your editor name" hint="Stamped when recording per-field changes.">
              <div className="inline-form">
                <TextInput value={writerDraft} onChange={setWriterDraft} placeholder="e.g. Alex" />
                <Button
                  className="button small"
                  onClick={() => patchSettings({ writerName: writerDraft.trim() || null }, 'Editor name updated')}
                >
                  Save
                </Button>
              </div>
            </Field>
          </div>
        ) : null}
      </section>

      <section id="reminders" className="settings-panel" aria-labelledby="reminders-h">
        <h2 id="reminders-h">Reminders</h2>
        <WorkspaceReminders />
      </section>

      <section id="workspace-data" className="settings-panel" aria-labelledby="workspace-data-h">
        <h2 id="workspace-data-h">Your data</h2>
        <p className="muted">
          {remote
            ? 'Synced to your private cloud account. Export a full portable copy anytime.'
            : 'Stored privately in this browser. Export a JSON backup regularly if you want an offline copy.'}
        </p>
        <div className="button-row">
          <Button icon="download" onClick={exportData}>
            {COPY.action.exportJSON}
          </Button>
          <Button icon="download" onClick={exportMarkdown}>
            {COPY.action.exportMarkdown}
          </Button>
          <label className="button file-button">
            Restore from a JSON file
            <input type="file" accept=".json,application/json" onChange={importData} />
          </label>
          {!remote ? (
            <Button className="button danger" onClick={() => openModal({ type: 'confirm-clear-demo' })}>
              Clear local workspace
            </Button>
          ) : null}
        </div>
        <p className="muted">Restoring a backup replaces your current workspace. Export first to be safe.</p>
        <div className="button-row">
          <Link className="preference-account-link" to="/account">
            Account, security &amp; plan →
          </Link>
          {signOut ? <Button onClick={signOut}>Sign out</Button> : null}
        </div>
      </section>

      {remote && linkEmail ? (
        <section id="email-sign-in" className="settings-panel" aria-labelledby="email-sign-in-h">
          <h2 id="email-sign-in-h">Email sign-in</h2>
          <p className="muted">Add a password so you can sign in with email in addition to Google. Same account and workspace.</p>
          {linked || authInfo?.hasPassword ? (
            <p>{`Email sign-in is set up for ${authInfo?.email || 'your account'}.`}</p>
          ) : (
            <div>
              <Field label="Email">
                <TextInput value={linkEmailAddr} onChange={setLinkEmailAddr} type="email" autoComplete="email" />
              </Field>
              <Field label="Password">
                <TextInput value={linkPassword} onChange={setLinkPassword} type="password" autoComplete="new-password" />
              </Field>
              {linkMsg ? <p className="error-text">{linkMsg}</p> : null}
              <Button onClick={addEmailSignIn} disabled={linkBusy}>
                {linkBusy ? 'Adding sign-in…' : 'Add email sign-in'}
              </Button>
            </div>
          )}
        </section>
      ) : null}

      <section id="shortcuts" className="settings-panel" aria-labelledby="shortcuts-h">
        <h2 id="shortcuts-h">Keyboard shortcuts</h2>
        <div className="shortcuts-grid">
          <div className="shortcut-row">
            <span>Capture new task</span>
            <kbd>N</kbd>
          </div>
          <div className="shortcut-row">
            <span>Open search &amp; command palette</span>
            <kbd>Ctrl / ⌘ K</kbd>
          </div>
          <div className="shortcut-row">
            <span>Submit task in Quick Capture</span>
            <kbd>Ctrl / ⌘ Enter</kbd>
          </div>
          <div className="shortcut-row">
            <span>Create task &amp; add another</span>
            <kbd>Ctrl / ⌘ ⇧ Enter</kbd>
          </div>
          <div className="shortcut-row">
            <span>Previous / next task (full task page)</span>
            <kbd>← / →</kbd>
          </div>
          <div className="shortcut-row">
            <span>Close dialog, drawer, or menu</span>
            <kbd>Esc</kbd>
          </div>
        </div>
      </section>
    </div>
  );
}
