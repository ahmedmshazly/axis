// Pure reorder helper for the hand-built drag-and-drop list (Slice 8,
// D-26). Moves the item at `fromIndex` to `toIndex`, returning a new array;
// out-of-range indices return the input unchanged.
export function reorderList(items, fromIndex, toIndex) {
  if (fromIndex < 0 || fromIndex >= items.length) return items;
  if (toIndex < 0 || toIndex >= items.length) return items;
  if (fromIndex === toIndex) return items;
  const next = items.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

// Slice 9 — derive the board `move()` call from a within-list reorder.
// `prev` and `next` are id arrays (same members, one item relocated).
// Returns `{ id, beforeId }` — the moved id and the id it now lands before
// (`null` = end of the list) — or `null` when nothing moved (equal arrays,
// different members/lengths). The caller resolves `beforeId` against the
// domain: `moveTask` only reorders within one status list, so a matrix
// cell must skip successors whose status differs from the moved task's.
export function reorderDiff(prevIds, nextIds) {
  if (!Array.isArray(prevIds) || !Array.isArray(nextIds)) return null;
  if (prevIds.length !== nextIds.length) return null;
  if (prevIds.every((id, i) => id === nextIds[i])) return null;
  const prevSet = new Set(prevIds);
  const nextSet = new Set(nextIds);
  if (prevSet.size !== prevIds.length || nextSet.size !== nextIds.length) return null;
  for (const id of prevSet) if (!nextSet.has(id)) return null;
  // The moved item is the one whose removal makes the two orders agree.
  for (const id of prevIds) {
    const prevRest = prevIds.filter((x) => x !== id);
    const nextRest = nextIds.filter((x) => x !== id);
    if (prevRest.every((x, i) => x === nextRest[i])) {
      const at = nextIds.indexOf(id);
      return { id, beforeId: at + 1 < nextIds.length ? nextIds[at + 1] : null };
    }
  }
  return null;
}

// Slice 9 — windowing (DESIGN_SYSTEM.md §3.33: virtualise/window above a
// measured threshold). Returns the first `limit` items unless `expanded`
// or the list already fits; the caller renders a "Show all" control when
// the return is shorter than the input.
export function windowItems(items, limit, expanded) {
  if (expanded || items.length <= limit) return items;
  return items.slice(0, limit);
}
