import { useEffect, useState } from 'react';
import { Switch } from '../../components/ui/index.js';
import { useAxis } from '../../state/axis.js';
import { reminderStatus } from './settings-contract.mjs';

export function SectionLinks({ items }: { items: readonly (readonly [string, string])[] }) {
  return <nav className="preference-links" aria-label="On this page">{items.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav>;
}
export function WorkspaceReminders() {
  const { data, commit } = useAxis();
  const read = () => typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  const [permission, setPermission] = useState(read);
  const enabled = data.settings?.remindersEnabled ?? false;
  useEffect(() => {
    const refresh = () => setPermission(read());
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const request = async () => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;
    try { await Notification.requestPermission(); } finally { setPermission(read()); }
  };
  return <div className="preference-reminders">
    <Switch checked={enabled} onChange={(on) => { commit(w => ({ ...w, settings: { ...w.settings, remindersEnabled: on } }), 'Reminders ' + (on ? 'on' : 'off'), true); if (on) void request().catch(() => {}); }} label="Browser notifications while the app is open" />
    <p className="preference-note" aria-live="polite">{reminderStatus(enabled, permission)}</p>
    {enabled && permission === 'default' && <button className="button" type="button" onClick={() => void request().catch(() => {})}>Request browser permission</button>}
    <p className="muted">No background push or email notifications. The workspace preference is shared with Account; browser permission is device-specific.</p>
  </div>;
}
