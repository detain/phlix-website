// Guard: the production deploy must be gated on the quality checks — and the
// gate set must stay an exact mirror of what CI already asserts (review
// website__devops M2, 2026-10-29).
//
// WHAT WAS BROKEN
// ---------------
// `.github/workflows/pages.yml` built and published to GitHub Pages on every
// push to master with no dependency on any check. The proof shipped the same
// day: on SHA bdd102aad, Lint run 40861349153 FAILED its audit-gate step
// while this workflow's run 40861349019 DEPLOYED — a red security gate and a
// green production publish on identical content. With no branch protection on
// master either, nothing in the system stood between a failing gate and a
// live site.
//
// THE MECHANISM THIS PINS
// -----------------------
// GitHub Actions `needs:` cannot reference jobs in another workflow, so
// pages.yml now runs a `gates` job that mirrors lint.yml's `lint` + `unit`
// jobs command-for-command, and `build` carries `needs: gates`. A red gate
// means the artifact is never produced, so nothing can be promoted to Pages.
// The mirror is only honest if it cannot drift silently — THIS file is that
// teeth: it runs inside `npm run test:unit`, which BOTH lint.yml's unit job
// and the gates job execute, so any command added to or removed from lint.yml
// without mirroring it into pages.yml reddens the deploy path itself.
//
// WHAT THIS FILE ASSERTS
// ----------------------
//   1. Non-vacuity: both workflow files parse as YAML and contain the jobs
//      the rest of this file reasons about.
//   2. The chain: build needs gates; deploy needs build. (Transitively, no
//      artifact promotion without green gates.)
//   3. The mirror law: the set of commands the gates job runs equals the set
//      lint.yml's lint + unit jobs run.
//   4. The audit gate is on the deploy path by name (`node
//      scripts/audit-gate.mjs`) — the headline security leg of M2.
//   5. No neutering vectors anywhere in pages.yml: no continue-on-error (job
//      or step level), no `|| true`, no forced `exit 0`.
//   6. The S268 skippability law carried into the mirror: every gate command
//      that `!cancelled()` guards in lint.yml must be likewise guarded in
//      the gates job, so an earlier failure can never hide a later verdict.
//   7. The conditional surface, job level: gates/build/deploy carry no `if:`
//      at all, or exactly `success()`. Anything else reddens — `if: always()`
//      resurrected `build` over red gates (M4 mutation: red audit, published
//      site, suite green); `if: false` silently un-deploys the chain.
//   8. The conditional surface, step level: every `if:` on a step in pages.yml
//      is exactly `!cancelled()` (or absent) — a guard, never a disable.
//      `if: false` on a gates step skipped the row while the job stayed green
//      (M7 mutation); because the whole normalized expression is matched,
//      disguises like `!cancelled() && false` cannot pass either.
//      (7 and 8 are the r2 close of review website__devops M-WEBSITE-02.)
//   9. The puppeteer supply chain: every `npm ci` step in ALL FOUR workflows
//      carries `env: PUPPETEER_SKIP_DOWNLOAD: '1'`, and the npm-ci roster size
//      is pinned to a measured count. The mirror law (3) compares only `run:`
//      strings — env blocks are invisible to it — so without this law a future
//      edit can strip an env pin, silently restore puppeteer's postinstall
//      fetch of a lockfile-unpinned Chrome-for-Testing binary from the Google
//      CDN, and convict nothing. That hole is what review phlix-website-049
//      was filed for; S-website-27 r1 mutation M1 (env removed from
//      lighthouse.yml's install) convicted 0 tests before this law existed.
//   10. The lock/manifest overrides mirror (review website-012): the lockfile
//      root carries the manifest's overrides map — same keys, same order,
//      size pinned — so a deploy can never `npm ci` a tree resolved against a
//      different override set than package.json declares. npm ignores
//      lock-vs-manifest override drift at install time; this law is the teeth
//      it lacks.
//
// WHEN THIS FAILS
// ---------------
// Same rule as test/lint-gate.test.mjs: do not delete an assertion to go
// green. Either restore the mechanism, or pin whatever honestly replaces it
// just as tightly. In particular, never "fix" failure 2 or 5 by weakening the
// gates — that re-opens the exact hole this file exists to keep shut. For
// failure 9: restore the stripped env pin; re-counting
// EXPECTED_NPM_CI_STEPS is legitimate only when the install roster genuinely
// changed, and the commit must say which step moved and why. For failure 10:
// mirror the manifest's overrides into the lockfile root (or regenerate the
// lock from the manifest); re-counting EXPECTED_OVERRIDE_KEYS is legitimate
// only when the override set genuinely changed, on BOTH sides at once.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const PAGES_PATH = resolve(ROOT, '.github/workflows/pages.yml');
const LINT_PATH = resolve(ROOT, '.github/workflows/lint.yml');
const LINKCHECK_PATH = resolve(ROOT, '.github/workflows/linkcheck.yml');
const LIGHTHOUSE_PATH = resolve(ROOT, '.github/workflows/lighthouse.yml');

const pagesText = readFileSync(PAGES_PATH, 'utf8');
const lintText = readFileSync(LINT_PATH, 'utf8');
const linkcheckDoc = yaml.load(readFileSync(LINKCHECK_PATH, 'utf8'));
const lighthouseDoc = yaml.load(readFileSync(LIGHTHOUSE_PATH, 'utf8'));

// Strip `#` comment lines so text-level detectors cannot match their own
// explanation (and so a removed neuter cannot survive inside a comment
// about the old neuter). Same law as test/lint-gate.test.mjs.
const stripComments = (text) =>
  text
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');

const pagesCode = stripComments(pagesText);
const lintCode = stripComments(lintText);

const pagesDoc = yaml.load(pagesText);
const lintDoc = yaml.load(lintText);

/** `on:` parses as the string 'on' (YAML 1.2 core schema); tolerate the YAML
 *  1.1 boolean form too so a future parser change cannot silently disable
 *  the trigger assertion instead of tripping it. */
const triggersOf = (doc) => doc.on ?? doc[true];

const jobIds = (doc) => Object.keys(doc.jobs ?? {});

/** Every `run:` command a job executes, trimmed and in file order. */
function runCommands(job, label) {
  assert.ok(job && Array.isArray(job.steps), `no parseable steps for job ${label}`);
  return job.steps.filter((s) => s && typeof s.run === 'string').map((s) => s.run.trim());
}

/** The commands of `job` that are guarded by `if: ${{ !cancelled() }}`. */
function cancelledGuardedCommands(job) {
  if (!job || !Array.isArray(job.steps)) return [];
  return job.steps
    .filter((s) => s && typeof s.run === 'string' && String(s.if ?? '').includes('!cancelled()'))
    .map((s) => s.run.trim());
}

/** Normalize any GitHub Actions conditional to a comparable expression body:
 *  `${{ !cancelled() }}` and the bare `!cancelled()` (and the YAML booleans
 *  `true`/`false`) all collapse to their whitespace-stripped inner text; an
 *  absent `if:` collapses to '' — GitHub's implicit `success()` default.
 *  Whitespace is stripped so no brace/space formatting trick widens or narrows
 *  an allow-list match. */
function normalizedIf(value) {
  if (value === undefined || value === null) return '';
  const text = String(value).trim();
  const braced = text.match(/^\$\{\{([\s\S]*)\}\}$/);
  return (braced ? braced[1] : text).replace(/\s+/g, '');
}

test('the deploy workflows parse and contain the jobs this test reasons about', () => {
  // Non-vacuity: a check over an empty parse passes on nothing. Pin the
  // shapes first or every assertion below is theater.
  const pagesJobs = jobIds(pagesDoc);
  const lintJobs = jobIds(lintDoc);
  assert.ok(pagesJobs.length > 0, 'pages.yml parsed to zero jobs — the parse is broken');
  assert.ok(lintJobs.length > 0, 'lint.yml parsed to zero jobs — the parse is broken');
  for (const id of ['gates', 'build', 'deploy']) {
    assert.ok(pagesJobs.includes(id), `pages.yml has no \`${id}\` job`);
  }
  for (const id of ['lint', 'unit']) {
    assert.ok(lintJobs.includes(id), `lint.yml has no \`${id}\` job (mirror source vanished?)`);
  }
  assert.match(pagesCode, /deploy-pages@/, 'pages.yml no longer runs actions/deploy-pages at all');
});

test('pages deploy runs on pushes to master (gated), so the gates are on the live path', () => {
  const on = triggersOf(pagesDoc);
  assert.ok(on, 'pages.yml has no trigger block');
  const branches = [].concat(on.push?.branches ?? []);
  assert.ok(
    branches.includes('master'),
    'pages.yml no longer deploys on pushes to master — if the trigger moved, pin the new one here',
  );
});

test('build depends on gates and deploy depends on build — red gates never publish', () => {
  const needsOf = (id) => [].concat(pagesDoc.jobs[id]?.needs ?? []);
  assert.ok(
    needsOf('build').includes('gates'),
    'the build job must `needs: gates` — without it, an artifact is built and ' +
      'uploaded even while a quality gate is red (the exact M2 defect). ' +
      `build.needs = ${JSON.stringify(pagesDoc.jobs.build?.needs ?? null)}`,
  );
  assert.ok(
    needsOf('deploy').includes('build'),
    `the deploy job must depend on the gated build; deploy.needs = ${JSON.stringify(
      pagesDoc.jobs.deploy?.needs ?? null,
    )}`,
  );
});

test('the gates job mirrors lint.yml command-for-command', () => {
  const gateCommands = runCommands(pagesDoc.jobs.gates, 'pages.yml#gates');
  const mirrorSource = [
    ...runCommands(lintDoc.jobs.lint, 'lint.yml#lint'),
    ...runCommands(lintDoc.jobs.unit, 'lint.yml#unit'),
  ];
  assert.ok(
    gateCommands.length > 0 && mirrorSource.length > 0,
    'empty command set — one side of the mirror comparison is vacuous',
  );

  const missing = [...new Set(mirrorSource)].filter((c) => !gateCommands.includes(c));
  const extra = [...new Set(gateCommands)].filter((c) => !mirrorSource.includes(c));
  assert.deepEqual(
    missing,
    [],
    `lint.yml runs these gate commands but pages.yml's gates job does NOT: ${JSON.stringify(
      missing,
    )} — the deploy gate silently covers less than CI's own Lint workflow. Mirror them in.` +
      ` (If a command is genuinely undeployable as a gate, replace this test with one that ` +
      `pins the honest difference and says why.)`,
  );
  assert.deepEqual(
    extra,
    [],
    `the gates job runs commands lint.yml never runs: ${JSON.stringify(
      extra,
    )} — either mirror them INTO lint.yml or drop them from pages.yml; an undocumented ` +
      `divergence here is how a "gate" becomes folklore`,
  );
});

test('the npm-audit allow-list gate is on the publish path', () => {
  const gateCommands = runCommands(pagesDoc.jobs.gates, 'pages.yml#gates');
  assert.ok(
    gateCommands.includes('node scripts/audit-gate.mjs'),
    'scripts/audit-gate.mjs must run inside the gates job — M2 names the audit ' +
      'gate as the security leg production deploys must not outrun. Its raw exit ' +
      'law (0 pass / 1 unlisted advisory / 2 broken audit) is pinned by ' +
      'test/audit-gate.test.mjs; here it only has to BE ON THE PATH.',
  );
});

test('no neutering vectors anywhere in pages.yml', () => {
  // Structural: job- and step-level continue-on-error flags.
  for (const [jobId, job] of Object.entries(pagesDoc.jobs ?? {})) {
    assert.notEqual(
      job['continue-on-error'],
      true,
      `job ${jobId} carries continue-on-error — the a11y step of lint.yml ran ` +
        `broken-but-green for its entire life behind exactly this flag`,
    );
    for (const step of job.steps ?? []) {
      assert.notEqual(
        step['continue-on-error'],
        true,
        `step ${JSON.stringify(step.name ?? step.run ?? step.uses)} in ${jobId} carries ` +
          `continue-on-error — on the deploy path that means "publish anyway"`,
      );
    }
  }
  // Textual backstop over comment-stripped lines: shell-level swallow idioms
  // plus the flag, even if some future refactor hides them from the structural scan.
  assert.doesNotMatch(
    pagesCode,
    /continue-on-error/,
    'pages.yml executable lines mention continue-on-error',
  );
  assert.doesNotMatch(
    pagesCode,
    /\|\|\s*true/,
    'pages.yml executable lines swallow an exit with `|| true`',
  );
  assert.doesNotMatch(pagesCode, /;\s*exit\s+0/, 'pages.yml executable lines force a green exit');
});

test('S268 skippability law holds in the mirror', () => {
  // Every command lint.yml guards with !cancelled() must be guarded the same
  // way in gates — an unguarded mirror leg can be skipped by an earlier
  // failure, and a skipped step reports success. The gates job may guard MORE
  // (it runs lint and unit serially where lint.yml splits them into jobs),
  // never less.
  const guarded = new Set(cancelledGuardedCommands(lintDoc.jobs.lint));
  const gatesGuarded = new Set(cancelledGuardedCommands(pagesDoc.jobs.gates));
  for (const cmd of guarded) {
    assert.ok(
      gatesGuarded.has(cmd),
      `\`run: ${cmd}\` is !cancelled()-guarded in lint.yml but not in the gates job`,
    );
  }
  assert.ok(
    guarded.size >= 4,
    `expected lint.yml to guard at least 4 commands, found ${guarded.size}`,
  );
});

// ─── Conditional-surface sweep (review website__devops M-WEBSITE-02, r2) ─────────
// The six laws above swept continue-on-error and shell-level swallows but left
// job- and step-level `if:` unguarded, and the review reproduced two silent
// neuters through that open surface — with the whole suite still green:
//   M4: `if: ${{ always() }}` on build → gates red (audit) → build still runs
//       → build green → deploy runs → site publishes behind a red security
//       gate. The needs: chain is bypassed, and no r1 law noticed.
//   M7: `if: ${{ false }}` on the gates "Format check" step → the step skips,
//       the job stays green, that gate evaporates. Invisible to the S268
//       parity test because format:check and test:unit are unguarded in
//       lint.yml, so their gates twins had nothing to match against.
// These two laws close the surface with allow-lists on the WHOLE normalized
// expression — a guard can never decay into a disable.

test('job-level if cannot neuter the needs chain (M4 law)', () => {
  // An absent `if:` is GitHub's default `success()` — run only when every
  // needed job succeeded. Exactly that pair is allowed, nothing else:
  //   `always()` → resurrects build/deploy over red gates (the M4 mutation);
  //   `false`    → a silent un-deploy — the chain becomes theater, and an
  //                editor could park production behind an invisible switch;
  //   any other form → a decision for deliberate re-pinning with review,
  //                never silent drift.
  const JOB_IF_ALLOWLIST = new Set(['', 'success()']);
  for (const id of ['gates', 'build', 'deploy']) {
    const job = pagesDoc.jobs[id];
    assert.ok(job && typeof job === 'object', `pages.yml has no \`${id}\` job to sweep`);
    const expr = normalizedIf(job.if);
    assert.ok(
      JOB_IF_ALLOWLIST.has(expr),
      `job \`${id}\` carries \`if: ${JSON.stringify(job.if)}\`. On the deploy path a job ` +
        `condition may only be absent or \`success()\`: anything else can run the job ` +
        `against its own needs verdict (review website__devops M-WEBSITE-02, M4). If a ` +
        `different form is genuinely needed, widen this allow-list deliberately and keep ` +
        `the chain test honest — never delete this law to go green.`,
    );
  }
});

test('every step-level if in pages.yml guards, never disables (M7 law)', () => {
  // Extends the S268 law from "commands lint.yml guards are guarded in gates"
  // to EVERY conditional on the deploy path: a step's `if:` may be absent or
  // exactly `!cancelled()` — the one form that guarantees the step still gets
  // its visible row after an earlier failure without forcing it past a
  // cancellation. `if: false` (the M7 mutation) and `if: always()` reddens
  // here, and because the whole normalized expression must match — not merely
  // contain — `!cancelled()`, disguises like `${{ !cancelled() && false }}`
  // cannot smuggle a disable inside a guard.
  const STEP_IF_ALLOWLIST = new Set(['', '!cancelled()']);
  for (const [jobId, job] of Object.entries(pagesDoc.jobs ?? {})) {
    assert.ok(
      Array.isArray(job.steps) && job.steps.length > 0,
      `job \`${jobId}\` has no steps to sweep`,
    );
    for (const step of job.steps) {
      const expr = normalizedIf(step.if);
      assert.ok(
        STEP_IF_ALLOWLIST.has(expr),
        `step ${JSON.stringify(step.name ?? step.run ?? step.uses)} in job \`${jobId}\` carries ` +
          `\`if: ${JSON.stringify(step.if)}\`. Steps on the deploy path may only be guarded with ` +
          `\`if: \${{ !cancelled() }}\`; any other condition is a skip or a force, and a ` +
          `skippable gate row is theater instead of teeth (review website__devops ` +
          `M-WEBSITE-02, M7).`,
      );
    }
  }
});

// ─── Puppeteer supply-chain pin (review phlix-website-049, teeth law) ──────────
//
// WHAT THIS LOCKS
// ---------------
// Every `npm ci` step across all four workflows must carry
// `env: PUPPETEER_SKIP_DOWNLOAD: '1'`, and the roster of npm-ci steps must
// equal the measured count below. Two laws, one test: the env law pins the
// mechanism (without it puppeteer's postinstall downloads a Chrome-for-Testing
// binary from the Google CDN — bytes no lockfile pins), and the count law
// watches the roster, so a seventh bare install convicts here even though the
// mirror law above (which compares `run:` strings only, never step `env:`)
// cannot see the pin, and an eighth install copied WITH its env still forces
// a deliberate re-count. INFO-3 of S-website-27 r1 asked for all four
// workflows' npm-ci rosters under one law; this is that law.
//
// WHY THE COUNT IS PINNED
// -----------------------
// Same measured-from-red idiom as the budget ratchets: 7 is the true roster
// since S-website-30 added the parallel publish-path leg to pages.yml
// (lint.yml lint+unit, pages.yml gates+build+lighthouse, linkcheck.yml links,
// lighthouse.yml lhci). S-website-27 counted 6 at 67c58114; the seventh
// install is the new `lighthouse` job's own `npm ci`, and it carries the env
// pin like every other install here. A silent change to the install surface
// is exactly the drift the tripwire family exists to catch.

const EXPECTED_NPM_CI_STEPS = 7;

/** All `run:` steps across every job of every workflow doc, tagged. */
function runStepsOf(workflows) {
  const out = [];
  for (const [workflowId, doc] of Object.entries(workflows)) {
    for (const [jobId, job] of Object.entries(doc?.jobs ?? {})) {
      for (const step of job?.steps ?? []) {
        if (step && typeof step.run === 'string') {
          out.push({
            where: `${workflowId}.yml#${jobId}${step.name ? ` (${step.name})` : ''}`,
            step,
          });
        }
      }
    }
  }
  return out;
}

test('every npm ci in all four workflows pins PUPPETEER_SKIP_DOWNLOAD, roster exact', () => {
  const workflows = {
    lint: lintDoc,
    pages: pagesDoc,
    linkcheck: linkcheckDoc,
    lighthouse: lighthouseDoc,
  };
  // Non-vacuity: a law over a file that parsed to nothing is theater.
  for (const [workflowId, doc] of Object.entries(workflows)) {
    assert.ok(
      Object.keys(doc?.jobs ?? {}).length > 0,
      `${workflowId}.yml parsed to zero jobs — the pin law would pass on nothing`,
    );
  }

  const installs = runStepsOf(workflows).filter(({ step }) =>
    /^npm ci(\s|$)/m.test(step.run.trim()),
  );

  assert.ok(
    installs.length > 0,
    'no `npm ci` steps found across all four workflows — installs moved somewhere this test does not watch; fix the test to watch the new surface rather than letting it pass vacuously',
  );
  assert.equal(
    installs.length,
    EXPECTED_NPM_CI_STEPS,
    `the npm-ci roster changed: found ${installs.length} install steps (${installs.map((i) => i.where).join(', ')}), expected exactly ${EXPECTED_NPM_CI_STEPS}. Give a new install the env pin below, then re-count deliberately with justification.`,
  );

  for (const { where, step } of installs) {
    assert.equal(
      String(step.env?.PUPPETEER_SKIP_DOWNLOAD ?? ''),
      '1',
      `\`${where}\` runs \`npm ci\` without \`PUPPETEER_SKIP_DOWNLOAD: '1'\` — puppeteer's postinstall would fetch a lockfile-unpinned Chrome from the Google CDN (review phlix-website-049). Restore the env block.`,
    );
  }
});

// ─── Lock/manifest overrides mirror (review website-012) ───────────────────────
//
// WHAT THIS LOCKS
// ---------------
// package.json declares the security-pin `overrides` map; npm resolves the
// install tree against it. The lockfile root is the record of what was
// actually resolved against — if it carries no (or a different) overrides
// map, `npm ci` on the deploy path installs a tree whose provenance the
// lockfile does not state, and npm itself never warns about the drift.
// website-012 measured exactly that: 15 keys in the manifest, zero in the
// lock, because the lock had been maintained by surgical hand-edits instead
// of by the resolver.
//
// THE LAWS
// --------
//   a. Both sides parse and the manifest side is non-vacuous: the overrides
//      map exists and carries EXPECTED_OVERRIDE_KEYS keys, so this test can
//      never pass against a deleted map on either side.
//   b. Byte-equal mirror: the lock root's overrides must serialize (JSON,
//      key order included) exactly as the manifest's. Key order is part of
//      the assertion because the acceptance names byte-equality, and a
//      reordered copy is a copy nobody diffed against the manifest.
//   c. Divergence is convicted: a planted lock/manifest mismatch — the test
//      proves its own teeth by running the same comparison against a mutated
//      copy and requiring it to fail.
//
// WHEN THIS FAILS: mirror the manifest's overrides into the lock root (or
// regenerate the lock from the manifest with them present). Do not delete
// law (b) or narrow it to a key-count check — a count-equal, content-
// different map is the exact drift this catches.

const MANIFEST_PATH = resolve(ROOT, 'package.json');
const LOCK_PATH = resolve(ROOT, 'package-lock.json');

// Measured at website-012: cookie, tmp, semver, lodash, external-editor,
// chrome-launcher, rimraf, glob, globby, js-yaml, @opentelemetry/core,
// @lhci/cli, qs, puppeteer, puppeteer-core.
const EXPECTED_OVERRIDE_KEYS = 15;

const overridesOf = (doc, label) => {
  const ov = doc.overrides;
  assert.ok(
    ov && typeof ov === 'object' && !Array.isArray(ov),
    `${label} has no overrides map — the mirror law would pass on nothing (a deleted map is a decision, not a drift; restore it or replace this law deliberately)`,
  );
  return ov;
};

test('the lockfile root mirrors package.json overrides byte-equal (website-012 law)', () => {
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  const lock = JSON.parse(readFileSync(LOCK_PATH, 'utf8'));

  // (a) Non-vacuity + size pin on the manifest side.
  const manifestOverrides = overridesOf(manifest, 'package.json');
  assert.equal(
    Object.keys(manifestOverrides).length,
    EXPECTED_OVERRIDE_KEYS,
    `package.json overrides changed size: found ${Object.keys(manifestOverrides).length}, expected ${EXPECTED_OVERRIDE_KEYS}. Re-count deliberately in the same commit that changes the map, and mirror the new map into package-lock.json's root.`,
  );

  // (b) The mirror: lock root carries the same map, same keys, same order,
  // same values. JSON.stringify is order-sensitive, so this is byte-equality
  // of the two maps as written.
  assert.ok(
    lock.packages && typeof lock.packages[''] === 'object',
    'package-lock.json has no root ("" ) packages entry to mirror against',
  );
  const lockOverrides = overridesOf(lock.packages[''], 'package-lock.json root');
  assert.deepEqual(
    Object.keys(lockOverrides),
    Object.keys(manifestOverrides),
    'the lockfile root overrides have different keys or a different order than package.json — mirror the manifest map exactly (website-012)',
  );
  assert.equal(
    JSON.stringify(lockOverrides),
    JSON.stringify(manifestOverrides),
    'the lockfile root overrides are not byte-equal to package.json:72 — npm ignores lock-vs-manifest override drift at install time, so this is the only teeth the pins have (website-012)',
  );

  // (c) Teeth: the comparison above must convict a planted divergence. Mutate
  // a copy of the lock map (drop a key, change a pin) and require the
  // byte-equality check to fail — a law that passes on a mutated copy is
  // theater.
  const planted = structuredClone(lockOverrides);
  delete planted.puppeteer;
  planted.semver = '^6.0.0';
  assert.notEqual(
    JSON.stringify(planted),
    JSON.stringify(manifestOverrides),
    'the byte-equality comparison cannot see a planted lock/manifest overrides divergence — this test itself is broken',
  );
});
