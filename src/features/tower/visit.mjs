// Device-only visit history. Never infer the owner of an old unscoped mark.
export const SEEN_KEY = 'axis.towerSeen';
export function activitySeenKey(scope) {
  return typeof scope === 'string' && scope.trim() ? `${SEEN_KEY}:${encodeURIComponent(scope)}` : null;
}
export function validSeen(value, now = new Date()) {
  const n = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(n) && n <= now.getTime() ? new Date(n).toISOString() : null;
}
export function readActivitySeen(storage, scope, now = new Date()) {
  const key = activitySeenKey(scope);
  if (!key) return null;
  try { return validSeen(storage.getItem(key), now); } catch { return null; }
}
export function writeActivitySeen(storage, scope, value, now = new Date()) {
  const key = activitySeenKey(scope), seen = validSeen(value, now);
  if (!key || !seen) return false;
  try { storage.setItem(key, seen); return true; } catch { return false; }
}
