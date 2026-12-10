// Phase 7 fix: cancelling billing before an account is deleted.
//
// The bug this closes: both deletion routes (the customer's own
// `DELETE /api/v1/account` and the founder's
// `DELETE /api/v1/admin/users/:uid`) removed the Auth user and the
// workspace doc and never told the billing provider. A customer on a
// live subscription kept being charged with no account to sign in to and
// no way to cancel.
//
// The rule: cancel at the provider BEFORE the deletion, and treat a
// failed cancel as a reason to refuse the deletion. Never delete first
// and hope the provider call lands — that is how someone ends up charged
// and locked out.
//
// Idempotent by construction:
//   - billing not configured (no provider, no token) → nothing can be
//     charging → deletion proceeds;
//   - no live subscription at the provider → deletion proceeds;
//   - a subscription that is already gone at the provider (404 on the
//     cancel) counts as cancelled, so a retry after a half-finished
//     delete does not get stuck;
//   - a real provider failure (network, 5xx, 401, 429) → deletion is
//     refused with a plain-language message and the account is untouched.
//
// Pure module: the fetch implementation is injected, so both paths are
// covered by `npm test` without a Polar account or the network.
import { BILLING_PROVIDERS } from './billing.mjs';
import { PolarApiError, cancelPolarSubscription, listPolarSubscriptions, polarConfig } from './polar.mjs';

export const DELETION_BLOCKED_BY_BILLING = 'billing-cancel-failed';

// What the customer (and the founder) see when the provider would not
// confirm the cancel. Says what happened, what did not happen, and what
// to do next — no provider jargon, no internal ids.
export const DELETION_BLOCKED_MESSAGE =
  'This account was not deleted. Its subscription could not be cancelled with the billing provider, and deleting the account first would leave you charged for an account you can no longer sign in to. Nothing has changed. Try again in a few minutes, or cancel the subscription from the billing portal first.';

// Short, log-safe description of a provider failure. Never includes the
// access token or a request body.
function describeFailure(error) {
  if (error instanceof PolarApiError) return `HTTP ${error.status}: ${error.polarDetail || error.message}`;
  return error?.name ? `${error.name}` : 'unknown error';
}

/**
 * Cancel everything this customer is still being billed for.
 *
 * @returns {{ok: true, provider: string|null, canceled: {id: string, alreadyCanceled: boolean}[], reason?: string}
 *          |{ok: false, provider: string, canceled: {id: string}[], code: string, error: string, detail: string}}
 */
export async function cancelBillingBeforeDeletion({ env = process.env, axisUid, fetchImpl } = {}) {
  const provider =
    typeof env.BILLING_PROVIDER === 'string' && BILLING_PROVIDERS.includes(env.BILLING_PROVIDER) ? env.BILLING_PROVIDER : null;
  // Only Polar is wired (Slices C/D are not). Any other provider setting
  // means no provider is charging through this app yet.
  if (provider !== 'polar') return { ok: true, provider, canceled: [], reason: 'no-billing-provider' };

  let cfg;
  try {
    cfg = polarConfig(env);
  } catch {
    // A refused base URL (someone pointed the client at live Polar) means
    // no sandbox subscription exists to cancel; the billing routes treat
    // the same condition as "not configured".
    return { ok: true, provider, canceled: [], reason: 'billing-not-configured' };
  }
  if (!cfg.accessToken) return { ok: true, provider, canceled: [], reason: 'billing-not-configured' };

  let subscriptions;
  try {
    subscriptions = await listPolarSubscriptions({ fetchImpl, baseUrl: cfg.baseUrl, accessToken: cfg.accessToken, axisUid });
  } catch (e) {
    // We could not even find out whether this person is paying. Refusing
    // the deletion is the safe side of that uncertainty.
    return {
      ok: false,
      provider,
      canceled: [],
      code: DELETION_BLOCKED_BY_BILLING,
      error: DELETION_BLOCKED_MESSAGE,
      detail: `subscription lookup failed (${describeFailure(e)})`,
    };
  }

  const canceled = [];
  for (const subscription of subscriptions) {
    try {
      const result = await cancelPolarSubscription({
        fetchImpl,
        baseUrl: cfg.baseUrl,
        accessToken: cfg.accessToken,
        subscriptionId: subscription.id,
      });
      canceled.push({ id: result.id, alreadyCanceled: result.alreadyCanceled });
    } catch (e) {
      return {
        ok: false,
        provider,
        canceled,
        code: DELETION_BLOCKED_BY_BILLING,
        error: DELETION_BLOCKED_MESSAGE,
        detail: `cancel of ${subscription.id} failed (${describeFailure(e)})`,
      };
    }
  }

  return { ok: true, provider, canceled };
}
