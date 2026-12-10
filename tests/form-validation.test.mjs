// Slice 17 (F-13/G-04): modal-form validators. Limits mirror the API
// transport maxima in `api/_app.mjs` (`short`: trim + min 1 + max 500;
// link URL: max 2048 + http(s) only), so a value a modal accepts is a
// value the cloud save accepts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAME_MAX_LENGTH, URL_MAX_LENGTH, validateLinkUrl, validateShortName } from '../src/features/forms/validate-forms.mjs';
import { validateTaskTitle } from '../src/features/tasks/validate-drawer.mjs';

test('validateShortName: empty and whitespace rejected, 500 accepted, 501 rejected', () => {
  assert.equal(validateShortName('', 'project'), 'Enter a name — a project needs one.');
  assert.equal(validateShortName('   ', 'section'), 'Enter a name — a section needs one.');
  assert.equal(validateShortName('x'.repeat(NAME_MAX_LENGTH), 'resource'), null);
  assert.match(validateShortName('x'.repeat(NAME_MAX_LENGTH + 1), 'project'), /501 characters/);
  // Leading/trailing space trims: valid.
  assert.equal(validateShortName('  Garden  ', 'project'), null);
});

test('validateLinkUrl: empty, non-http(s), overlong rejected; https accepted', () => {
  assert.equal(validateLinkUrl(''), 'Enter a URL — the resource needs one.');
  assert.equal(validateLinkUrl('   '), 'Enter a URL — the resource needs one.');
  assert.equal(validateLinkUrl('ftp://example.com/x'), 'Use a valid HTTP or HTTPS URL.');
  assert.equal(validateLinkUrl('not a url'), 'Use a valid HTTP or HTTPS URL.');
  assert.equal(validateLinkUrl('javascript:alert(1)'), 'Use a valid HTTP or HTTPS URL.');
  assert.equal(validateLinkUrl('https://example.com/seeds'), null);
  assert.equal(validateLinkUrl('http://example.com/'), null);
  assert.match(validateLinkUrl('https://example.com/' + 'x'.repeat(URL_MAX_LENGTH)), /valid HTTP/);
});

test('capture title reuses the drawer validator (same register, same 500 cap)', () => {
  assert.equal(validateTaskTitle(''), 'Enter a title — a task needs a name.');
  assert.equal(validateTaskTitle('   '), 'Enter a title — a task needs a name.');
  assert.equal(validateTaskTitle('Refine the garden timeline layout'), null);
  assert.match(validateTaskTitle('x'.repeat(501)), /501 characters/);
});
