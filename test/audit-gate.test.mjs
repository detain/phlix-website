// Guard tests for scripts/audit-gate.mjs — the npm-audit allow-list gate wired
// into .github/workflows/lint.yml (replacing the bare `npm audit
// --audit-level=moderate` step). The gate exists because master goes red on
// registry-side advisory drift with NO in-range fix for some advisories. Origin
// story (2026-10-07/08): the first drift batch cleared five advisories
// lockfile-only and allow-listed two — GHSA-vfj7-8cjw-p6xm (braces) and
// GHSA-c475-qrg2-pj4r (basic-ftp). The second drift batch (2026-10-29, lint run
// 40870590683 at tip 49543526) newly reported body-parser GHSA-27r3-jxmh-p828 —
// cleared lockfile-only (`npm update body-parser` → 1.20.9, inside express's
// ~1.20.5 declaration; pinned as a floor in test/deps-audit-floors.test.mjs) —
// plus two that CANNOT be fixed in-range and joined the allow-list:
// GHSA-gcqx-w48m-w2h4 (deepmerge — no patched release has ever existed) and
// GHSA-mrhx-c7xc-m3w5 (zod — patched at 4.6.6, cross-major from chromium-bidi's
// ^3.24.1, with the puppeteer chain deliberately pinned by the S321 override).
// The braces entry was simultaneously REMOVED: the advisory was WITHDRAWN
// upstream on 2026-10-23 and npm no longer reports it — withdrawn or cleared
// entries must not linger as if live (windows-client precedent d991d74 dropping
// the ch52 entry). A third drift batch surfaced on 2026-10-30 (lint run
// 41160570118 at tip 1f76b441, both advisories published that day): glob
// GHSA-3g3m-2fjr-6pw4 and minimatch GHSA-g3hv-75wg-m249 — NEITHER fixable
// in-range (their patched releases are cross-major from this repo's deliberate
// glob/minimatch override lines; no backports exist), so both joined the
// allow-list with package.json + package-lock.json untouched. The exact set
// below is therefore [glob, basic-ftp, minimatch, deepmerge, zod].
// A fourth drift batch landed on 2026-12-10/11 (lint run 48659975347 + pages
// gates run 48659975355 at tip fe36f7f98 — the red this gate exists to make
// legible): the live `npm audit --json` reports 27 advisory ids (16 package
// keys), of which 26 were un-listed — 22 node-tar advisories from the
// 2026-12-01/02 hardening batch (all fixed only on the tar 8.x major line,
// cross-major from node-gyp 11.5.0's and cacache 19.0.1's ^7.4.3 declarations,
// behind ttf2woff2 8.0.1's node-gyp ^11.2.0 pin — dev-chain install-time
// extraction of official nodejs.org/registry tarballs only), 3 css-what
// advisories fixed only at 8.1.0 (no current cheerio/cheerio-select release
// can even consume it), and glob GHSA-c6wh-w8c3-cv3g, flagged exclusively at
// the glob@7.2.3 kept under the deliberate "globby" carve-out override.
// `npm audit fix --dry-run` proposes ZERO actions across the whole report. All
// 26 join the allow-list below with per-entry proofs and a shared removal
// ritual per family; package.json + package-lock.json stay untouched, and the
// six 2026-era entries stay (subset semantics: un-reported allowed ids cost
// nothing, and their own re-verify duty at 2027-01-03 prunes them).
//
// The gate may pass ONLY while every reported advisory id is explicitly
// allow-listed, and it must fail LOUD on every neutering vector: unparseable
// JSON, unknown report shape, a failed spawn, or a nonzero audit exit reporting
// zero advisories.
//
// Design ported from phlix-windows-client tests/unit/audit-gate.test.mjs
// (vitest there; node:test + node:assert/strict here, matching this repo's
// `npm run test:unit` = `node --test "test/**/*.test.mjs"`).
//
// Importing scripts/audit-gate.mjs never execs an audit — the module's main
// guard ties process invocation to `node scripts/audit-gate.mjs` only. This
// file is the standing proof of that law: it imports the gate and runs zero
// npm processes.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  ALLOWED_ADVISORIES,
  AuditGateError,
  EXIT_OK,
  EXIT_STRUCTURE_ERROR,
  EXIT_VIOLATION,
  collectAdvisoryIds,
  decide,
} from '../scripts/audit-gate.mjs';

const G3GM = 'GHSA-3g3m-2fjr-6pw4'; // glob — CLEARED by the glob 14.0.6 upgrade; must NOT be allow-listed any more
const C475 = 'GHSA-c475-qrg2-pj4r'; // basic-ftp (patch unreachable under get-uri ^5.x)
const G3HV = 'GHSA-g3hv-75wg-m249'; // minimatch (11.0.1 patch; no 10.x/3.x backports — installed are tops-of-line)
const GCQX = 'GHSA-gcqx-w48m-w2h4'; // deepmerge (no patched release exists)
const FTP_5PM8 = 'GHSA-5pm8-86m8-9m6r'; // basic-ftp MLSD parser (6.2.4 patch unreachable under get-uri ^5.x)
const FTP_R4JH = 'GHSA-r4jh-29pc-gfqr'; // basic-ftp login/download control chars (6.2.3 patch unreachable)
const MRHX = 'GHSA-mrhx-c7xc-m3w5'; // zod (4.6.6 cross-major; S321 override pins the chain)

// Fourth drift batch (2026-12-10/11): the 22-advisory node-tar hardening batch —
// one chain (ttf2woff2 -> node-gyp -> tar / make-fetch-happen -> cacache -> tar,
// all ^7.4.3; installed 7.5.24 = top of the 7.x line), patched only at 8.0.0
// (GHSA-7c32-79xj-j3jp at 8.0.2), one removal ritual for the whole family.
const TAR_IDS = [
  'GHSA-25mm-r35j-6hgm',
  'GHSA-343g-5v7x-x325',
  'GHSA-3wwj-8j6r-q339',
  'GHSA-4pf9-5fpx-xmr6',
  'GHSA-5qxq-cgm8-6j7r',
  'GHSA-6wwr-g865-f46r',
  'GHSA-72fp-85cc-g945',
  'GHSA-7c32-79xj-j3jp',
  'GHSA-9239-v992-p74f',
  'GHSA-98v3-7xjr-fg83',
  'GHSA-9hmx-4f52-v64x',
  'GHSA-ffhw-4r4q-5cwv',
  'GHSA-gvrf-jx37-rjv5',
  'GHSA-hqgx-p3r3-2cfg',
  'GHSA-jmj2-9c5q-vw73',
  'GHSA-mhqm-9wj8-w7r4',
  'GHSA-mpg7-vg3p-wc3m',
  'GHSA-p96f-8xj2-g85p',
  'GHSA-qv2w-fc3h-pm27',
  'GHSA-rgjp-p5j7-w36x',
  'GHSA-wpwg-r92p-fjjh',
  'GHSA-xm6h-2993-3ch9',
];
// css-what batch: fixed only at 8.1.0; no current cheerio/cheerio-select
// release can consume it (installed 6.2.2 = top of the 6.x line).
const CSSW_IDS = ['GHSA-2xp8-p559-r942', 'GHSA-4x64-245j-54h4', 'GHSA-9j36-46c5-8qff'];
// glob, flagged only at the globby@7 carve-out's nested 7.2.3 (patched 14.0.6).
const GLOB_C6WH = 'GHSA-c6wh-w8c3-cv3g';

const FOURTH_BATCH_IDS = [...TAR_IDS, ...CSSW_IDS, GLOB_C6WH]; // 26
const ALL_LISTED_IDS = [C475, FTP_5PM8, FTP_R4JH, G3HV, GCQX, MRHX, ...FOURTH_BATCH_IDS]; // 32

/** v3 npm-audit advisory object for an arbitrary GHSA (url carries the id). */
function advisory(ghsa, name = 'some-package', severity = 'high') {
  return {
    source: 1,
    name,
    dependency: name,
    title: `synthetic ${ghsa}`,
    url: `https://github.com/advisories/${ghsa}`,
    severity,
    range: '*',
  };
}

/** Minimal v3 report (auditReportVersion 3, `vulnerabilities` keyed by package). */
function v3Report(entries) {
  const vulnerabilities = {};
  for (const [pkg, vias] of Object.entries(entries)) {
    vulnerabilities[pkg] = { name: pkg, severity: 'high', isDirect: false, via: vias, effects: [] };
  }
  return { auditReportVersion: 3, vulnerabilities, metadata: { vulnerabilities: { total: 1 } } };
}

const json = (report) => JSON.stringify(report);

describe('collectAdvisoryIds', () => {
  it('dedupes the affected dev-chain packages down to the four real advisories', () => {
    // Condensed from the live `npm audit --json` on master at tip 1f76b441: npm
    // counts 29 vulnerable PACKAGES (the five advisory roots glob/basic-ftp/
    // minimatch/deepmerge/zod plus dependents like lighthouse, pa11y or eslint
    // whose `via` entries are STRINGS naming their vulnerable dependency, not
    // advisories). The advisory set is exactly five. (In the live report glob
    // carries BOTH its own 3g3m advisory object and a 'minimatch' string via;
    // the condensed fixture keeps one via per package — string vias never
    // contribute ids either way.)
    const ftpChain = ['basic-ftp', 'get-uri', 'pac-proxy-agent', 'proxy-agent', '@lhci/cli'];
    const mergeChain = ['deepmerge', 'google-fonts-helper'];
    const zodChain = [
      'zod',
      'chromium-bidi',
      'puppeteer',
      'puppeteer-core',
      '@puppeteer/browsers',
      'pa11y',
      'pa11y-ci',
      'lighthouse',
      '@lhci/utils',
    ];
    const matchChain = [
      'minimatch',
      'eslint',
      '@eslint/config-array',
      '@eslint/js',
      '@eslint-community/eslint-utils',
    ];
    const asChain = (chain, rootPkg, ghsa) =>
      Object.fromEntries(
        chain.map((pkg) => [pkg, [pkg === rootPkg ? advisory(ghsa, rootPkg) : rootPkg]]),
      );
    const report = v3Report({
      ...asChain(ftpChain, 'basic-ftp', C475),
      ...asChain(matchChain, 'minimatch', G3HV),
      ...asChain(mergeChain, 'deepmerge', GCQX),
      ...asChain(zodChain, 'zod', MRHX),
    });
    assert.equal(Object.keys(report.vulnerabilities).length, 21);
    assert.deepEqual([...collectAdvisoryIds(json(report))].sort(), [C475, G3HV, GCQX, MRHX]);
  });

  it('collects every distinct advisory id across packages', () => {
    const report = v3Report({
      a: [advisory(GCQX, 'a')],
      b: [advisory('GHSA-aaaa-bbbb-cccc', 'b'), 'a'],
    });
    assert.deepEqual([...collectAdvisoryIds(json(report))].sort(), ['GHSA-aaaa-bbbb-cccc', GCQX]);
  });

  it('falls back to a github_advisory_id field when the url lacks a GHSA path', () => {
    const report = v3Report({
      a: [{ name: 'a', severity: 'high', github_advisory_id: 'GHSA-zzzz-zzzz-zzzz' }],
    });
    assert.deepEqual([...collectAdvisoryIds(json(report))], ['GHSA-zzzz-zzzz-zzzz']);
  });

  it('reads the legacy v2 `advisories`-keyed shape', () => {
    const report = {
      auditReportVersion: 2,
      advisories: { 100: { github_advisory_id: C475, module_name: 'basic-ftp' } },
      metadata: {},
    };
    assert.deepEqual([...collectAdvisoryIds(json(report))], [C475]);
  });

  it('reads the npm-12 shape (auditReportVersion 2 carrying a `vulnerabilities` map)', () => {
    // Local npm 12.0.2 emits exactly this on master; CI npm 11 emits v3. Both
    // must parse identically — the `vulnerabilities` branch is checked first.
    const report = {
      auditReportVersion: 2,
      vulnerabilities: {
        zod: { name: 'zod', severity: 'high', via: [advisory(MRHX, 'zod')], effects: [] },
      },
      metadata: {},
    };
    assert.deepEqual([...collectAdvisoryIds(json(report))], [MRHX]);
  });

  it('throws on unparseable output instead of guessing', () => {
    assert.throws(() => collectAdvisoryIds('not json {{{'), AuditGateError);
  });

  it('throws on a recognized-object report missing both known shapes', () => {
    assert.throws(
      () => collectAdvisoryIds(json({ auditReportVersion: 9, message: 'future npm' })),
      /unrecognized npm audit JSON shape/,
    );
  });

  it('throws on an advisory entry that carries no resolvable GHSA id', () => {
    assert.throws(
      () => collectAdvisoryIds(json(v3Report({ a: [{ name: 'a', severity: 'high' }] }))),
      /no resolvable GHSA id/,
    );
  });
});

describe('decide — pass verdicts', () => {
  it('passes a clean audit (exit 0, no advisories)', () => {
    const verdict = decide({ exitCode: 0, stdout: json(v3Report({})) });
    assert.equal(verdict.code, EXIT_OK);
    assert.equal(verdict.clean, true);
    assert.deepEqual(verdict.allowed, []);
  });

  it('passes a single-advisory state (one GHSA cleared first) and names it as allowed', () => {
    const verdict = decide({
      exitCode: 1,
      stdout: json(v3Report({ deepmerge: [advisory(GCQX, 'deepmerge')] })),
    });
    assert.equal(verdict.code, EXIT_OK);
    assert.deepEqual(verdict.allowed, [GCQX]);
  });

  it('passes the live 27-advisory state (fourth batch + zod), each family with its documented escape analysis', () => {
    // Mirror of `npm audit --json` on 2026-12-11 at tip fe36f7f98: 16 package
    // keys → 27 advisory ids (the 22 node-tar batch under the ttf2woff2 ->
    // node-gyp -> tar and make-fetch-happen -> cacache -> tar chains, the
    // 3 css-what ids under pa11y-ci -> cheerio -> cheerio-select -> css-select,
    // the globby-carve-out glob@7.2.3, and zod). The older allowed ids (ftp
    // trio, minimatch, deepmerge) are NOT currently reported; the gate is
    // subset-based, so they cost nothing while their own re-verify duty is
    // pending — see the allow-list integrity block below.
    const verdict = decide({
      exitCode: 1,
      stdout: json(
        v3Report({
          zod: [advisory(MRHX, 'zod')],
          tar: TAR_IDS.map((id) => advisory(id, 'tar')),
          'css-what': CSSW_IDS.map((id) => advisory(id, 'css-what')),
          glob: [advisory(GLOB_C6WH, 'glob')],
        }),
      ),
    });
    assert.equal(verdict.code, EXIT_OK);
    assert.deepEqual(
      [...verdict.allowed].sort(),
      [MRHX, ...TAR_IDS, ...CSSW_IDS, GLOB_C6WH].sort(),
    );
    assert.deepEqual(verdict.unknown, []);

    for (const id of FOURTH_BATCH_IDS) {
      const entry = ALLOWED_ADVISORIES.get(id);
      assert.ok(entry, `${id} missing from the allow-list`);
      assert.match(entry.justification, /UNREACHABLE/);
      assert.match(entry.justification, /UPSTREAM WATCH/);
      assert.match(entry.justification, /Re-verify advisory status by 2027-03-11/);
    }

    const c475 = ALLOWED_ADVISORIES.get(C475);
    assert.equal(c475.package, 'basic-ftp');
    assert.match(c475.justification, /UNREACHABLE/);
    assert.match(c475.justification, /cross-major override was rejected/);
    assert.match(c475.justification, /UPSTREAM WATCH/);
    assert.match(c475.justification, /Re-verify advisory status by 2027-01-03/);

    const g3hv = ALLOWED_ADVISORIES.get(G3HV);
    assert.equal(g3hv.package, 'minimatch');
    assert.match(g3hv.justification, /dev-chain-only/);
    assert.match(g3hv.justification, /advisory range is <11\.0\.1/);
    assert.match(g3hv.justification, /no backport exists/);
    assert.match(g3hv.justification, /registry version lists verified 2026-10-31/);
    assert.match(g3hv.justification, /cross-major override to 11\.0\.1\+ was rejected/);
    assert.match(g3hv.justification, /cannot clear it/);
    assert.match(g3hv.justification, /UPSTREAM WATCH/);
    assert.match(g3hv.justification, /Re-verify advisory status by 2027-01-03/);

    const gcqx = ALLOWED_ADVISORIES.get(GCQX);
    assert.equal(gcqx.package, 'deepmerge');
    assert.match(gcqx.justification, /NO patched release exists/);
    assert.match(gcqx.justification, /downgrade cannot escape/);
    assert.match(gcqx.justification, /UPSTREAM WATCH/);
    assert.match(gcqx.justification, /Re-verify advisory status by 2027-01-03/);

    const mrhx = ALLOWED_ADVISORIES.get(MRHX);
    assert.equal(mrhx.package, 'zod');
    assert.match(mrhx.justification, /UNREACHABLE at two axes/);
    assert.match(mrhx.justification, /CROSS-MAJOR/);
    assert.match(mrhx.justification, /S321/);
    assert.match(mrhx.justification, /UPSTREAM WATCH/);
    assert.match(mrhx.justification, /Re-verify advisory status by 2027-01-03/);
  });

  it('matches allow-list entries case-insensitively (GHSA ids are case-insensitive by spec)', () => {
    const verdict = decide({
      exitCode: 1,
      stdout: json(v3Report({ a: [advisory(MRHX.toUpperCase(), 'a')] })),
    });
    assert.equal(verdict.code, EXIT_OK);
    assert.deepEqual(verdict.allowed, [MRHX]); // canonical key form surfaces downstream
  });
});

describe('decide — fail-loud verdicts', () => {
  it('reddens when the allowed quintet is joined by ANY new advisory', () => {
    const verdict = decide({
      exitCode: 1,
      stdout: json(
        v3Report({
          'basic-ftp': [advisory(C475, 'basic-ftp')],
          minimatch: [advisory(G3HV, 'minimatch')],
          deepmerge: [advisory(GCQX, 'deepmerge')],
          zod: [advisory(MRHX, 'zod')],
          evil: [advisory('GHSA-dead-beef-cafe', 'evil')],
        }),
      ),
    });
    assert.equal(verdict.code, EXIT_VIOLATION);
    assert.deepEqual(verdict.unknown, ['GHSA-dead-beef-cafe']);
    assert.match(verdict.problems.join(' '), /NOT on the allow-list: GHSA-dead-beef-cafe/);
    assert.deepEqual(verdict.allowed, [C475, G3HV, GCQX, MRHX]); // still reported for context
  });

  it('reddens a withdrawn-era id that npm stopped reporting (braces, stale in the list)', () => {
    // The gate is subset-based, so the DELETED vfj7 entry no longer shelters it:
    // if the braces advisory were ever un-withdrawn and re-reported, the gate
    // reddens until a human re-justifies it. This is the regression guard for
    // the 2026-10-29 removal — the id must be UNKNOWN again.
    const verdict = decide({
      exitCode: 1,
      stdout: json(v3Report({ braces: [advisory('GHSA-vfj7-8cjw-p6xm', 'braces')] })),
    });
    assert.equal(verdict.code, EXIT_VIOLATION);
    assert.deepEqual(verdict.unknown, ['GHSA-vfj7-8cjw-p6xm']);
  });

  it('reddens even when npm itself exits 0 below its --audit-level threshold (stricter than the bare step)', () => {
    const verdict = decide({
      exitCode: 0,
      stdout: json(v3Report({ a: [advisory('GHSA-aaaa-bbbb-cccc', 'a', 'moderate')] })),
    });
    assert.equal(verdict.code, EXIT_VIOLATION);
    assert.deepEqual(verdict.unknown, ['GHSA-aaaa-bbbb-cccc']);
  });

  it('refuses to treat a failed spawn as clean', () => {
    const verdict = decide({ exitCode: -1, stdout: '', spawnError: new Error('ENOENT npm') });
    assert.equal(verdict.code, EXIT_STRUCTURE_ERROR);
    assert.match(verdict.problems.join(' '), /could not be executed/);
  });

  it('refuses a nonzero audit exit that reports zero advisories (anti-neutering)', () => {
    const verdict = decide({ exitCode: 1, stdout: json(v3Report({})) });
    assert.equal(verdict.code, EXIT_STRUCTURE_ERROR);
    assert.match(verdict.problems.join(' '), /ZERO advisories/);
    assert.match(verdict.problems.join(' '), /broken audit/);
  });

  it('refuses unparseable output on a nonzero exit', () => {
    const verdict = decide({ exitCode: 1, stdout: '<html>registry error</html>' });
    assert.equal(verdict.code, EXIT_STRUCTURE_ERROR);
    assert.match(verdict.problems.join(' '), /unparseable/);
  });

  it('refuses an npm error envelope that parses but names no advisory shape', () => {
    const verdict = decide({
      exitCode: 1,
      stdout: json({ message: '404 Not Found - registry', 'npm-id': 'x' }),
    });
    assert.equal(verdict.code, EXIT_STRUCTURE_ERROR);
    assert.match(verdict.problems.join(' '), /unrecognized npm audit JSON shape/);
  });

  it('refuses an advisory it cannot name', () => {
    const verdict = decide({
      exitCode: 1,
      stdout: json(v3Report({ a: [{ name: 'a', severity: 'high' }] })),
    });
    assert.equal(verdict.code, EXIT_STRUCTURE_ERROR);
    assert.match(verdict.problems.join(' '), /no resolvable GHSA id/);
  });
});

describe('allow-list integrity', () => {
  it('contains EXACTLY the 32 justified entries (six 2026-era + 22 tar + 3 css-what + 1 glob fourth-batch) — additions/removals must be a reviewed decision', () => {
    assert.deepEqual([...ALLOWED_ADVISORIES.keys()].sort(), ALL_LISTED_IDS.slice().sort());
    assert.equal(ALLOWED_ADVISORIES.size, 32);
  });

  it('no longer carries the glob entry (GHSA-3g3m-2fjr-6pw4, cleared by glob 14.0.6)', () => {
    assert.equal(ALLOWED_ADVISORIES.has(G3GM), false);
  });

  it('no longer carries the withdrawn braces entry (GHSA-vfj7-8cjw-p6xm, withdrawn 2026-10-23)', () => {
    assert.equal(ALLOWED_ADVISORIES.has('GHSA-vfj7-8cjw-p6xm'), false);
  });

  it('keys every entry in the canonical npm-reported GHSA form', () => {
    for (const key of ALLOWED_ADVISORIES.keys()) {
      assert.match(key, /^GHSA-[0-9a-z]+-[0-9a-z]+-[0-9a-z]+$/);
    }
  });

  it('requires a non-empty justification and package on every entry', () => {
    for (const [key, entry] of ALLOWED_ADVISORIES) {
      assert.ok(entry.justification, key);
      assert.ok(entry.package, key);
    }
  });

  it('names the package each allowed advisory was reported against in the live lockfile', () => {
    // If the gate script and the allow-list keys ever drift apart (id typo,
    // renamed package), the live-state test above and this pin both react.
    assert.equal(ALLOWED_ADVISORIES.get(C475).package, 'basic-ftp');
    assert.equal(ALLOWED_ADVISORIES.get(FTP_5PM8).package, 'basic-ftp');
    assert.equal(ALLOWED_ADVISORIES.get(FTP_R4JH).package, 'basic-ftp');
    assert.equal(ALLOWED_ADVISORIES.get(G3HV).package, 'minimatch');
    assert.equal(ALLOWED_ADVISORIES.get(GCQX).package, 'deepmerge');
    assert.equal(ALLOWED_ADVISORIES.get(MRHX).package, 'zod');
    for (const id of TAR_IDS) assert.equal(ALLOWED_ADVISORIES.get(id).package, 'tar', id);
    for (const id of CSSW_IDS) assert.equal(ALLOWED_ADVISORIES.get(id).package, 'css-what', id);
    assert.equal(ALLOWED_ADVISORIES.get(GLOB_C6WH).package, 'glob');
  });
});
