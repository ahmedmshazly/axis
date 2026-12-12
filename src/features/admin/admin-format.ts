// Shared admin formatting (Phase 6, Slice B). Pure helpers — no I/O.
// Dates mirror the account portal's formatting so the founder console
// reads the same way. Action labels are the plain-language names for
// the 12 audit actions (D-105); the raw action code is shown alongside
// in the UI so nothing is hidden behind a label.
import type { Plan } from '../../schema.js';

export const PLAN_LABELS: Record<Plan, string> = { free: 'Free', trial: 'Trial', pro: 'Pro', unlimited: 'Unlimited' };

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  'account.created': 'Account created',
  'account.trial_started': 'Trial started',
  'account.trial_ended': 'Trial ended',
  'account.sessions_revoked': 'Sessions revoked',
  'account.deleted': 'Account deleted',
  'account.data_exported': 'Account data exported',
  'admin.user_suspended': 'User suspended',
  'admin.user_restored': 'User restored',
  'admin.plan_changed': 'Plan changed',
  'admin.workspace_deleted': 'Workspace deleted',
  'admin.account_deleted': 'Account deleted by admin',
  'admin.workspace_exported': 'Workspace exported',
};

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

export function formatDate(iso: string | null): string {
  if (!iso) return 'Not recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not recorded';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return 'Not recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not recorded';
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} at ${d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })}`;
}
