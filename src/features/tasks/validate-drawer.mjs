// Pure drawer-field validation (Slice 10, G-04 / DESIGN_SYSTEM.md §3.2,
// §3.8). The drawer autosaves on blur; a value that cannot be saved must
// produce an inline error, keep the user's input, and name the recovery —
// never silently restore the old value and never silently drop the edit.
//
// Limits mirror the API transport maxima in `api/_app.mjs` (task title
// `short`: trim + min 1 + max 500; description `text`: max 20,000) so a
// value the drawer accepts is a value the cloud save accepts. The base
// schema (`src/schema.mjs`) deliberately carries no maxima — these live
// here, at the form contract, not in a second schema.

export const TITLE_MAX_LENGTH = 500;
export const DESCRIPTION_MAX_LENGTH = 20000;

/** Returns the inline error for a task title, or null when it can save. */
export function validateTaskTitle(value) {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter a title — a task needs a name.';
  if (trimmed.length > TITLE_MAX_LENGTH)
    return `Title must be ${TITLE_MAX_LENGTH} characters or fewer — it is ${trimmed.length} characters. Shorten it to save.`;
  return null;
}

/** Returns the inline error for a task description, or null when it can save. */
export function validateTaskDescription(value) {
  if (value.length > DESCRIPTION_MAX_LENGTH)
    return `Description must be ${DESCRIPTION_MAX_LENGTH.toLocaleString('en-US')} characters or fewer — it is ${value.length.toLocaleString('en-US')} characters. Shorten it to save.`;
  return null;
}
