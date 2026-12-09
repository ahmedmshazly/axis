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
