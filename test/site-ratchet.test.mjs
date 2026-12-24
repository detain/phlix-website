// Guard: the per-site zero-fail burn-down policy shared by the two dist gates
// (tools/a11y.mjs, tools/render-check.mjs) — finding phlix-website-020,
// step phlix-website::S-web-019.
//
// Run with `npm run test:unit`. Pure: every assertion runs over SYNTHETIC
// corpora, never a browser, so the POLICY is what is pinned (the same law that
// moved classifyExit/countFailingPages out of tools/a11y.mjs into exported
// functions — grepping the source for a number tests that a string exists, not
// that the gate fails).
//
// The acceptance clauses this file proves, one test each where it can:
//   * coverage is reported in SITES with the manifest denominator;
//   * an explicit per-site zero-fail list exists and is enforced — a failing
//     site not on the list reddens, and a list entry whose site is clean
//     reddens too (the burn-down obligation: the list can only shrink);
//   * a new site cannot be born inside budget — a planted new FAILING site
//     reddens the gate (offender arm) and a planted new site nobody listed is
//     blind-spot territory the denominator arms convict;
//   * the two gates share ONE policy module, so their rules cannot drift.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

import {
  ROOT_SITE,
  siteOfPage,
  groupPagesBySite,
  classifySiteRatchet,
  parseManifestSites,
  classifySiteCoverage,
} from '../tools/site-ratchet.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/* ------------------------------------------------------- page -> site mapping */

test('siteOfPage maps report URLs, dist paths and bare page files to sites', () => {
  assert.equal(
    siteOfPage('file:///home/anywhere/phlix-website/dist/desert-mirage/index.html'),
    'desert-mirage',
  );
  assert.equal(siteOfPage('/abs/dist/void-walker/features.html'), 'void-walker');
  assert.equal(siteOfPage('dist/afrofuturism/hub.html'), 'afrofuturism');
  // render-check --all probes with the page file relative to dist/.
  assert.equal(siteOfPage('copper-steampunk/index.html'), 'copper-steampunk');
  // The two root pages are the named pseudo-site, never dropped.
  assert.equal(siteOfPage('file:///x/dist/index.html'), ROOT_SITE);
  assert.equal(siteOfPage('404.html'), ROOT_SITE);
});

test('groupPagesBySite counts failing and total pages per site', () => {
  const bySite = groupPagesBySite({
    'file:///d/dist/a/index.html': [{ code: 'x' }],
    'file:///d/dist/a/about.html': [],
    'file:///d/dist/b/index.html': [{ error: 'Evaluation failed' }],
    'file:///d/dist/index.html': [],
  });
  assert.deepEqual(bySite.get('a'), { failing: 1, total: 2 });
  assert.deepEqual(bySite.get('b'), { failing: 1, total: 1 });
  assert.deepEqual(bySite.get(ROOT_SITE), { failing: 0, total: 1 });
  assert.throws(() => groupPagesBySite(null), TypeError);
});

/* ---------------------------------------------------------- the site law itself */

const law = (siteCounts, manifestSites, debtSites) =>
  classifySiteRatchet({ siteCounts, manifestSites, debtSites });

const counts = (entries) =>
  new Map(entries.map(([site, failing, total = failing]) => [site, { failing, total }]));

test('a clean corpus within an empty roster is the zero-fail end-state', () => {
  const got = law(
    counts([
      ['a', 0, 9],
      ['b', 0, 9],
    ]),
    ['a', 'b'],
    [],
  );
  assert.deepEqual(
    { exit: got.exit, kind: got.kind, zeroFail: got.zeroFail, total: got.total },
    { exit: 0, kind: 'within', zeroFail: 2, total: 2 },
  );
});

test('a failing site NOT on the roster is an offender — new sites cannot be born inside budget', () => {
  // The finding's exact hole: a site joins the manifest carrying failing
  // pages that fit under a page-count budget. Under the per-site law there is
  // no budget to fit under — it is not listed, so it reddens.
  const got = law(
    counts([
      ['a', 0, 9],
      ['newcomer', 3, 9],
    ]),
    ['a', 'newcomer'],
    [],
  );
  assert.equal(got.exit, 2);
  assert.equal(got.kind, 'offenders');
  assert.deepEqual(got.offenders, [{ site: 'newcomer', failing: 3 }]);
});

test('a rostered site may carry its debt, and coverage is stated in sites', () => {
  const got = law(
    counts([
      ['a', 0, 9],
      ['b', 5, 9],
      ['c', 1, 9],
    ]),
    ['a', 'b', 'c'],
    ['b', 'c'],
  );
  assert.deepEqual(
    { exit: got.exit, kind: got.kind, zeroFail: got.zeroFail, total: got.total },
    { exit: 0, kind: 'within', zeroFail: 1, total: 3 },
  );
});

test('burn-down obligation: a rostered site that measures clean reddens as paid-off', () => {
  // The list can only shrink by REMOVAL, and removal is only honest once the
  // site measures zero. A hoarded entry (site already clean, name still
  // listed) is the drift the finding named — it reddens here.
  const got = law(
    counts([
      ['a', 0, 9],
      ['b', 0, 9],
    ]),
    ['a', 'b'],
    ['a', 'b'],
  );
  assert.equal(got.exit, 1);
  assert.equal(got.kind, 'integrity');
  assert.deepEqual(got.paidOff, ['a', 'b']);
});

test('integrity: a stale roster name and a manifest site the scan never saw both redden', () => {
  const got = law(counts([['a', 1, 9]]), ['a', 'ghost'], ['a', 'retired-kit']);
  assert.equal(got.kind, 'integrity');
  assert.deepEqual(got.stale, ['retired-kit']);
  assert.deepEqual(got.uncovered, ['ghost']);
  // `(root)` is rostered by name and never needs to be a manifest site.
  const rootOk = law(
    counts([
      ['a', 0, 2],
      [ROOT_SITE, 1, 2],
    ]),
    ['a'],
    [ROOT_SITE],
  );
  assert.equal(rootOk.kind, 'within');
});

test('the law refuses to gate on an unknown denominator or a malformed roster', () => {
  assert.throws(() => law(counts([['a', 0, 1]]), [], []), TypeError);
  assert.throws(() => law(counts([['a', 0, 1]]), ['a'], ['a', 'a']), TypeError);
  // An empty siteCounts Map is NOT a throw — the uncovered arm convicts every
  // manifest site as never-audited (an integrity failure), which is the right
  // verdict for a gate that saw nothing.
  const blind = law(new Map(), ['a'], []);
  assert.equal(blind.kind, 'integrity');
  assert.deepEqual(blind.uncovered, ['a']);
});

/* ------------------------------------------------------------ manifest parse */

test('parseManifestSites returns exactly the built slugs, or null', () => {
  const kits = [
    { slug: 'a', built: true },
    { slug: 'b', built: false },
    { slug: 'c', built: true },
  ];
  const src = `window.__PHLIX_KITS__=${JSON.stringify(kits)};`;
  assert.deepEqual(parseManifestSites(src), ['a', 'c']);
  assert.equal(parseManifestSites('const x = 1;'), null);
  assert.equal(parseManifestSites('window.__PHLIX_KITS__={broken;'), null);
});

/* ------------------------------------------------- the named-roster denominator */

test('classifySiteCoverage: uncovered new sites, hoarded graduations and dead names redden', () => {
  const base = { manifestSites: ['a', 'b', 'new'], fenced: ['a'], pending: ['b'], pendingCap: 1 };

  // A new manifest site in neither list is the birth-inside-budget hole.
  assert.ok(
    classifySiteCoverage(base).findings.some((f) => /uncovered: new/.test(f)),
    'a new site outside every named roster must redden',
  );

  // Fenced AND pending: the roster graduated the site but the list kept
  // excusing it — the list may only shrink.
  const hoard = classifySiteCoverage({
    ...base,
    manifestSites: ['a', 'b'],
    fenced: ['a', 'b'],
    pending: ['b'],
  });
  assert.ok(
    hoard.findings.some((f) => /hoarding: b/.test(f)),
    'a graduation still listed reddens',
  );

  // A name in the pending list that ships nothing is a stale roster entry.
  const stale = classifySiteCoverage({
    manifestSites: ['a', 'b'],
    fenced: ['a'],
    pending: ['b', 'retired-kit'],
  });
  assert.ok(
    stale.findings.some((f) => /stale: retired-kit/.test(f)),
    'a pending name that ships nothing must redden',
  );

  // The cap is the only-downward ratchet for the list itself.
  const grown = classifySiteCoverage({ ...base, manifestSites: ['a', 'b'], pendingCap: 0 });
  assert.ok(
    grown.findings.some((f) => /over-cap/.test(f)),
    'a grown pending list reddens',
  );

  // Honest state: every site named exactly once across the two lists.
  const clean = classifySiteCoverage({
    manifestSites: ['a', 'b'],
    fenced: ['a'],
    pending: ['b'],
    pendingCap: 1,
  });
  assert.deepEqual(clean.findings, []);
  assert.deepEqual(
    { covered: clean.covered, total: clean.total, pending: clean.pending },
    { covered: 1, total: 2, pending: 1 },
  );
});

/* ------------------------------------------------ the shipped pins are honest */

test('the shipped a11y roster reconciles against the real manifest', async () => {
  const { A11Y_DEBT_SITES } = await import('../tools/a11y.mjs');
  const src = readFileSync(join(root, 'dist', 'assets', 'js', 'kit-manifest.js'), 'utf8');
  const manifest = parseManifestSites(src);
  assert.ok(manifest && manifest.length >= 79, 'rebuild dist/ before the unit suite (CI order)');

  // No duplicates, no dead names: every entry is a manifest site or (root).
  assert.equal(new Set(A11Y_DEBT_SITES).size, A11Y_DEBT_SITES.length, 'roster has duplicates');
  const man = new Set(manifest);
  const stale = A11Y_DEBT_SITES.filter((s) => s !== ROOT_SITE && !man.has(s));
  assert.deepEqual(stale, [], `roster names non-manifest site(s): ${stale.join(', ')}`);

  // The roster is the burn-down list: its size is pinned as a ceiling, so the
  // list can only shrink between re-pins. Measured 2026-12-24: 58 debt sites
  // + (root) out of 79 manifest sites.
  assert.ok(
    A11Y_DEBT_SITES.length <= 59,
    `A11Y_DEBT_SITES grew to ${A11Y_DEBT_SITES.length}; the burn-down list only shrinks`,
  );
});

test('render-check --all consumes the shared site law', () => {
  const src = readFileSync(join(root, 'tools/render-check.mjs'), 'utf8');
  assert.match(src, /from '\.\/site-ratchet\.mjs'/, '--all must share the per-site law');
  assert.match(src, /renderSiteCoverage\(pages, fails, shippedKits\)/);
  assert.match(src, /kind === 'integrity'/, 'the roster-reconciliation failure must be wired');
  assert.match(src, /kind === 'offenders'/, 'the per-site offender verdict must be wired');
});

test('a11y consumes the shared site law before the page ratchet', () => {
  const src = readFileSync(join(root, 'tools/a11y.mjs'), 'utf8');
  assert.match(src, /from '\.\/site-ratchet\.mjs'/, 'the a11y gate must share the per-site law');
  const lawAt = src.indexOf('a11ySiteCoverage(report');
  const ratchetAt = src.indexOf('classifyRatchet(failingPages)');
  assert.ok(lawAt !== -1 && ratchetAt !== -1 && lawAt < ratchetAt, 'site law runs first');
  assert.match(src, /zero-fail sites:/, 'coverage must be STATED in sites on every run');
});
