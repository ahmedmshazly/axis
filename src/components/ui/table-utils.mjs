// Pure cell comparator for the hand-built sortable table (Slice 8, D-26).
// Numbers compare numerically; everything else compares as strings with the
// plain `<` operator (the same comparator the Radix spike used, so orders
// match the spike's evidence). Null/undefined sort first.
export function defaultCompare(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const sa = String(a);
  const sb = String(b);
  if (sa < sb) return -1;
  if (sa > sb) return 1;
  return 0;
}
