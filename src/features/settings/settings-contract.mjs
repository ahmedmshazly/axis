// Pure presentation and preflight rules. Server authorization remains authoritative.
export function archiveAgeChoice(value, plan) {
  if (!['7', '14', '30', '90', ''].includes(value)) return { ok: false, reason: 'invalid' };
  const days = value === '' ? null : Number(value);
  return plan === 'free' && days !== 30 ? { ok: false, reason: 'plan' } : { ok: true, days };
}
export function reminderStatus(enabled, permission) {
  if (permission === 'unsupported') return 'This browser does not support notifications.';
  if (permission === 'denied') return 'Browser permission is blocked. Allow notifications in your browser site settings.';
  if (permission === 'default') return 'Browser permission has not been granted.';
  return enabled ? 'Allowed by this browser. Reminders can run while Axis is open.' : 'Allowed by this browser; workspace reminders are off.';
}
export function usagePercent(used, cap) {
  return cap === null || !Number.isFinite(cap) || cap <= 0 || !Number.isFinite(used) ? null : Math.max(0, Math.min(100, Math.round(used / cap * 100)));
}
export function adminConfirmationMatches(confirm, user) {
  if (!confirm || !user || confirm.uid !== user.uid || confirm.email !== user.email) return false;
  switch (confirm.kind) {
    case 'suspend': return !user.disabled;
    case 'restore': return user.disabled === true;
    case 'plan': return ['free', 'trial', 'pro'].includes(confirm.plan) && confirm.fromPlan === user.plan && confirm.plan !== user.plan;
    case 'delete-workspace': case 'delete-account': return confirm.tasks === user.usage?.activeTasks && confirm.projects === user.usage?.projects;
    default: return false;
  }
}
