// Pure modal-form validation (Slice 17, F-13/G-04 — DESIGN_SYSTEM.md
// §3.2/§3.7). The drawer already has its own validators in
// `../tasks/validate-drawer.mjs`; these cover the modal forms (capture,
// project, section, link) with the same message register and the same
// limits.
//
// Limits mirror the API transport maxima in `api/_app.mjs` (`short`:
// trim + min 1 + max 500; link URL: max 2048 + `safeUrl`) so a value a
// modal accepts is a value the cloud save accepts. The base schema
// (`src/schema.mjs`) deliberately carries no maxima — these live here,
// at the form contract, not in a second schema.
//
// Every validator returns the inline error string, or null when the value
// can save. The caller shows it via `Field` (`role="alert"` +
// `aria-invalid` + `aria-describedby`) and keeps the user's input —
// never silently restoring the old value and never closing the modal.

import { safeUrl } from '../../domain.mjs';

export const NAME_MAX_LENGTH = 500;
export const URL_MAX_LENGTH = 2048;

/**
 * A required short name (project, section, resource title): non-empty
 * after trimming, at most 500 characters. `noun` names the thing in the
 * message ('project' | 'section' | 'resource').
 */
export function validateShortName(value, noun) {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return `Enter a name — a ${noun} needs one.`;
  if (trimmed.length > NAME_MAX_LENGTH)
    return `Name must be ${NAME_MAX_LENGTH} characters or fewer — it is ${trimmed.length} characters. Shorten it to save.`;
  return null;
}

/** A resource URL: required, at most 2048 characters, http(s) only. */
export function validateLinkUrl(value) {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return 'Enter a URL — the resource needs one.';
  if (trimmed.length > URL_MAX_LENGTH || !safeUrl(trimmed)) return 'Use a valid HTTP or HTTPS URL.';
  return null;
}
