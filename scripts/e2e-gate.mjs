#!/usr/bin/env node
// The merge gate: the commits that were tested are the commits that merge.
//
// Why a script and not a branch filter: a branch name says nothing about which
// commit was on the branch when the tests ran. Someone pushes a second commit
// while the run is green, and a branch-name gate merges it untested. So the
// test job records what it built, and this gate refuses unless the pull request
// still points at exactly that.
//
// Two SHAs are compared, and both matter:
//
//   head - the commit under review. If it moved, the tests describe a tree that
//          is no longer the one merging.
//   base - the commit it would merge into. If it moved, the tested tree is not
//          the merged tree: the same head SHA can merge cleanly into a new base
//          and produce a result nobody ran. The suite runs on the head commit,
//          so a base move is only safe after a re-run.
//
// No branch name is read anywhere. The inputs are commit SHAs and nothing else.
//
// Inputs, in order of precedence:
//   --pr-sha / $PR_HEAD_SHA / $GITHUB_EVENT_PATH (.pull_request.head.sha)
//   --base-sha / $PR_BASE_SHA / $GITHUB_EVENT_PATH (.pull_request.base.sha)
//   --tested / $E2E_TESTED_FILE        the recorded file (default e2e-tested-sha.txt)
//
// Base SHA by event type:
//   pull_request: the PR's base branch SHA, from the event payload.
//   push:         origin/main's tip at record time (there is no PR payload;
//                 the workflow resolves it with `git rev-parse origin/main`
//                 after fetching main). The check re-reads the current main
//                 tip, so a main that moved between the run and the merge
//                 fails the gate and the branch must be rebased and re-run.
//                 A SHA-push merger must also re-verify `git ls-remote
//                 origin main` equals the recorded base immediately before
//                 pushing, because main could move between the gate going
//                 green and the push.
//
// Exit 0 only when every comparison passes. Every other outcome exits 1 with
// the reason, because "the gate could not tell" must never read as "passed".
//
// Usage:
//   node scripts/e2e-gate.mjs --record [--base-sha <sha>]  # in the test job, after the suite
//   node scripts/e2e-gate.mjs               # in CI, from the pull_request event
//   node scripts/e2e-gate.mjs --pr-sha <sha> --base-sha <sha> --tested <file>

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};

const TESTED_FILE = flag('--tested') || process.env.E2E_TESTED_FILE || 'e2e-tested-sha.txt';

const die = (message) => {
  console.error(`e2e-gate: FAIL - ${message}`);
  process.exit(1);
};

const fullSha = (value) =>
  typeof value === 'string' && /^[0-9a-f]{40}$/i.test(value.trim()) ? value.trim().toLowerCase() : null;

const gitSha = (rev) => {
  try {
    return execFileSync('git', ['rev-parse', rev], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
};

const isAncestor = (ancestor, descendant) => {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', ancestor, descendant], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

const requireFastForward = args.includes('--require-fast-forward');

// --- record: what the test job actually built ------------------------------
if (args.includes('--record')) {
  const head = gitSha('HEAD');
  if (!fullSha(head)) die(`git returned something that is not a commit SHA: ${head}`);
  const tree = gitSha('HEAD^{tree}');
  // The base the run was measured against. On a pull request the workflow
  // checks out the head commit, so the base has to come from the event (or
  // from --base-sha). On a push there is no event payload, so the workflow
  // passes origin/main's tip as --base-sha.
  const base = fullSha(flag('--base-sha') || process.env.PR_BASE_SHA || '') || 'none';
  if (requireFastForward) {
    if (base === 'none') die('cannot enforce fast-forward without a full base SHA');
    if (!isAncestor(base, head)) {
      die(`base ${base} is not an ancestor of tested head ${head}; rebase onto base so the tested tree equals the merged tree (Q99-03)`);
    }
  }
  const lines = [`head ${head}`, `base ${base}`];
  if (fullSha(tree)) lines.push(`tree ${tree}`);
  fs.writeFileSync(TESTED_FILE, `${lines.join('\n')}\n`);
  console.log(`e2e-gate: recorded head ${head} base ${base}${fullSha(tree) ? ` tree ${tree}` : ''} -> ${TESTED_FILE}`);
  process.exit(0);
}

// --- the pull request's current commits ------------------------------------
let prHead = flag('--pr-sha') || process.env.PR_HEAD_SHA;
let prBase = flag('--base-sha') || process.env.PR_BASE_SHA;

if ((!prHead || !prBase) && process.env.GITHUB_EVENT_PATH && fs.existsSync(process.env.GITHUB_EVENT_PATH)) {
  try {
    const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    prHead = prHead || event?.pull_request?.head?.sha;
    prBase = prBase || event?.pull_request?.base?.sha;
    if (event?.pull_request?.head?.repo?.fork) {
      console.log('e2e-gate: this pull request comes from a fork; the SHA comparison below is the whole test.');
    }
  } catch (error) {
    die(`could not read the event payload: ${error.message}`);
  }
}

if (!prHead) die('no pull request head SHA (pass --pr-sha, or set PR_HEAD_SHA, or run in a pull_request event)');
if (!prBase) die('no pull request base SHA (pass --base-sha, or set PR_BASE_SHA, or run in a pull_request event)');

if (!fs.existsSync(TESTED_FILE)) {
  die(
    `no recorded run at ${path.resolve(TESTED_FILE)} - the test job must run ` +
      '`node scripts/e2e-gate.mjs --record` after the suite and upload the file',
  );
}

const recorded = Object.fromEntries(
  fs
    .readFileSync(TESTED_FILE, 'utf8')
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter((parts) => parts.length === 2)
    .map(([key, value]) => [key, value]),
);

const testedHead = fullSha(recorded.head);
const testedBase = recorded.base === 'none' ? 'none' : fullSha(recorded.base);
const head = fullSha(prHead);
const base = fullSha(prBase);

if (!testedHead) die(`${TESTED_FILE} does not hold a full head SHA: "${recorded.head ?? ''}"`);
if (!head) die(`the pull request head SHA is not a full commit SHA: "${prHead}"`);
if (!base) die(`the pull request base SHA is not a full commit SHA: "${prBase}"`);

console.log(`e2e-gate: pull request head ${head}`);
console.log(`e2e-gate: tested commit      ${testedHead}`);
console.log(`e2e-gate: pull request base ${base}`);
console.log(`e2e-gate: tested base       ${testedBase}`);

if (head !== testedHead) {
  die(
    `the tests ran on ${testedHead} but this pull request now points at ${head}. ` +
      'A commit landed after the run, so the result does not describe what would merge. Re-run the suite on the current head.',
  );
}

if (testedBase === 'none') {
  die(
    'the recorded run does not say which base commit it was measured against, so a moved base cannot be ruled out. ' +
      'Re-run the suite with the base set (the workflow does this from the event on pull_request, or from origin/main on push).',
  );
}

if (base !== testedBase) {
  die(
    `the tests ran against base ${testedBase} but this pull request now targets ${base}. ` +
      'The same head can merge differently into a new base, so the merged tree was never tested. Re-run the suite.',
  );
}

if (requireFastForward) {
  if (!isAncestor(base, head)) {
    die(
      `base ${base} is not an ancestor of head ${head}. ` +
        'Merging a diverged branch produces a merged tree that differs from the tested head (Q99-03). Rebase onto base and re-run.',
    );
  }
  const recordedTree = fullSha(recorded.tree);
  const actualTree = fullSha(gitSha(`${head}^{tree}`));
  if (recordedTree && actualTree && recordedTree !== actualTree) {
    die(`recorded tree ${recordedTree} differs from head tree ${actualTree}`);
  }
}

console.log('e2e-gate: PASS - the tested head and base are the pull request head and base');
