// Small pure contracts shared by controls. No dependencies or browser state.
export function describedBy(...ids) {
  const tokens = ids.flatMap(id => typeof id === 'string' ? id.trim().split(/\s+/).filter(Boolean) : []);
  return [...new Set(tokens)].join(' ') || undefined;
}
export function exactOption(options, text, current) {
  const matches = options.filter(([, label]) => label.toLowerCase() === text.trim().toLowerCase());
  if (matches.some(([id]) => id === current)) return current;
  return matches.length === 1 ? matches[0][0] : null;
}
export function activeOption(options, active, selected) {
  if (options.some(([id]) => id === active)) return active;
  if (options.some(([id]) => id === selected)) return selected;
  return options[0]?.[0] ?? null;
}
export function sortRows(rows, getValue, compare, direction) {
  const sign = direction === 'desc' ? -1 : 1;
  return rows.slice().sort((a,b) => sign * compare(getValue(a),getValue(b)));
}
