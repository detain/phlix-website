#!/usr/bin/env node
/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// pa11y-ci wrapper.
//
// ---------------------------------------------------------------------------
// Why the page list lives HERE and not in .pa11yci.json
// ---------------------------------------------------------------------------
// pa11y-ci passes `config.urls` straight through to puppeteer untouched
// (lib/pa11y-ci.js: `pa11y(url, config)`), so a JSON config can only ever hold
// fully-qualified URLs -- there is no such thing as a portable relative path in
// one. The config this repo used to carry therefore hardcoded
// `file:///home/sites/phlix/phlix-website/...`, which exists on exactly one
// machine and on no CI runner.
//
// Command-line arguments do not have that problem: pa11y-ci runs every argument
// through `protocolify`, which turns an existing relative path into an absolute
// `file://` URL on whatever machine is running. So the split is:
//
//   .pa11yci.json  -> behaviour only (chrome flags, concurrency, standard).
//                     Contains NO `urls` key, and test/a11y-gate.test.mjs fails
//                     if anyone adds one or reintroduces an absolute path.
//   this file      -> the page list, globbed fresh every run.
//
// pa11y-ci concatenates the two (`urls.concat(config.urls || [])`), so passing
// both `--config` and a list of paths is supported and is what we do.
//
// ---------------------------------------------------------------------------
// What the corpus IS: dist/**/*.html
// ---------------------------------------------------------------------------
// It used to be `sites/**/index.html` -- the AUTHORING sources. That had two
// holes: what ships is what build.mjs renders into dist/, and the audit never
// looked at the rendered artifact; and one index.html per site meant every
// feature/hub/download/about/404/root page got zero coverage. The gate now
// audits the built artifact itself, the same corpus
// tools/linkcheck-internal.mjs already walks. It therefore has to run AFTER
// `npm run build` (see .github/workflows/pages.yml and lint.yml).
//
// ---------------------------------------------------------------------------
// Two pa11y-ci landmines this file exists to keep stepped-around
// ---------------------------------------------------------------------------
// 1. `chromeLaunchConfig` MUST be nested under `defaults`. pa11y-ci calls
//    `pa11yCi(urls, config.defaults)` and reads `options.chromeLaunchConfig`
//    off that object, so a TOP-LEVEL `chromeLaunchConfig` is silently ignored.
//    That is why the old config's `--no-sandbox` never reached Chrome and the
//    gate died with "No usable sandbox!" even though the flag was right there.
//
// 2. `useIncognitoBrowserContext` must be false whenever concurrency > 1 AND
//    urls arrive as plain strings. In pa11y-ci's testRunner, a string url takes
//    the `config = options` branch -- the SHARED options object -- and then
//    assigns `config.browser`. With concurrency 4 the four in-flight tasks
//    overwrite each other's `options.browser` and their `finally` blocks close
//    a context another task is still using. Measured: 62 of 144 pages died with
//    "Protocol error (Target.closeTarget): No target with given id found" and
//    were never assessed at all. Setting it false shares one browser, which
//    removes the race entirely -- and made the run 3.6x faster (2m51s -> 47s).
//
// ---------------------------------------------------------------------------
// Exit-code policy: a gate that can fail
// ---------------------------------------------------------------------------
// pa11y-ci exits 0 (clean), 2 (pages have findings), or 1 (it blew up). Those
// mean very different things and must not be collapsed:
//
//   * -> pa11y-ci itself failed to run. FATAL, always. For months `npm run
//        a11y` crashed on startup with "TypeError: pify(...).bind is not a
//        function" and the CI step was blanket `continue-on-error: true`, so a
//        total non-execution was indistinguishable from a pass.
//   0/2 -> the wrapper reads pa11y-ci's JSON report (wired through a derived
//        config in a temp dir; the repo config stays reporter-clean) and
//        applies the PER-SITE ZERO-FAIL LAW first (finding phlix-website-020,
//        S-web-019: coverage is reported in SITES against the manifest
//        denominator, and a failing site that is not named on the burn-down
//        roster below -> exit 2, so a new site can never be born inside the
//        budget), then the FAILING-PAGES RATCHET. More failing pages than the
//        budget -> exit 2. At or under it -> exit 0 with the debt printed.
//        A report that cannot be read or parsed is a harness failure: a gate
//        that cannot count cannot gate, so it exits 1 rather than guessing.
//        A roster that cannot be reconciled with the corpus (a stale name, a
//        manifest site the scan never saw, an entry whose debt is already
//        paid) is the same class of failure -> exit 1.
//
// WHY PAGES AND NOT FINDINGS: the old header recorded 842 findings as the known
// debt and an `A11Y_KNOWN_FINDINGS` constant that was consumed nowhere -- the
// step could not fail on regressions because nothing compared anything. The
// 842 figure was also unstable (three clean runs: 842, 842, 843 -- one kit's
// contrast count flaked by one) while the failing-PAGE count was identical
// every run. Hence this ratchet counts pages. `A11Y_FAILING_PAGES_BUDGET` is
// pinned from the measured dist run at this tip and, like every honest ratchet,
// counts may only FALL: re-pin downward when debt is paid, never upward.
//
// Set A11Y_STRICT=1 to go back to failing on ANY findings run, for the era
// after the contrast debt is paid to zero.
//
// An EMPTY page corpus is also fatal (exit 1), before pa11y-ci is ever spawned.
// It used to print "inspected 0 pages -> exit 0 (skipped)" and pass, which is
// exactly the fake green the crash rule above exists to kill: an unbuilt or
// renamed dist/ or a wrong cwd would turn this step on the deploy path
// (.github/workflows/pages.yml) into a silent no-op. Same law as
// tools/lint.mjs `requiresFiles: true` and tools/linkcheck-internal.mjs:
// refuse to report success on an empty corpus. See classifyCorpus() below.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globSync } from 'glob';
import { kitInventory } from './kit-inventory.mjs';
import { cssRootTokens, colorVarCandidates, normalizeHex, EXEMPTIONS } from './kit-css-agreement.mjs';
import { kitColorSource } from './kit-schema.mjs';
import {
  ROOT_SITE,
  groupPagesBySite,
  classifySiteRatchet,
  parseManifestSites,
} from './site-ratchet.mjs';

const CONFIG = '.pa11yci.json';
const PAGES = 'dist/**/*.html';

// Failing pages in dist/**/*.html, re-measured twice on the fresh build after
// the S-web-002 r1 cure (2026-12-24): 452 of 723. The previous pin, 453, was
// set by S-web-002's link-rotation pass; before that 464 was measured twice
// with this exact tool on fresh builds (2026-12-03) at the S-website-01b
// contrast-floor repair. This looks worse than the old "62 failing pages" era
// note because that number only ever saw 144 AUTHORING sources; the corpus now
// is the shipped artifact. The debt is older than the corpus change, not
// created by it. The 12-page drop from 464 is the text/link pairs this step
// rotated to clear each kit's declared floor (the pa11y WCAG2AA scan convicts
// those pairs on the rendered page); the rest is the S-web-019 burn-down list
// (hover states and non-token composites).
// Operative budget: see the ratchet rationale in the header.
export const A11Y_FAILING_PAGES_BUDGET = 452;

// ---------------------------------------------------------------------------
// Per-site zero-fail burn-down roster (finding phlix-website-020, S-web-019)
// ---------------------------------------------------------------------------
// The page-count ratchet above caps TOTAL debt but excuses it anonymously: one
// site can drown the number while another pays down, and a brand-new failing
// site is born INSIDE the budget. The law below makes the debt per-site: every
// manifest site must ship zero failing pages unless it is named here, and a
// named site that measures clean MUST come off the list (classifySiteRatchet's
// paidOff arm reddens the stale name). New sites are therefore born failing-
// red, and the roster can only shrink. The ratchet stays as the total-debt
// ceiling on top of this: a rostered site may carry its listed debt, never
// more pages than the corpus budget allows.
//
// Measured 2026-12-24 on the fresh post-S-web-002/S-web-003 build (pa11y-ci
// over dist/**/*.html, 725 pages, 452 failing): 21 of the 79 manifest sites
// ship zero failing pages, and the 58 real sites below carry every remaining
// page of the debt — plus the `(root)` pseudo-site, whose single failing page
// is dist/index.html. Coverage is stated in sites, not pages:
// `a11y] zero-fail sites: 21 of 79 manifest sites`.
//
// Sorted by failing-page count DESCENDING — the burn-down order: the tail of
// this list (1-page sites: art-nouveau-garden, manga-studio, marina-breeze,
// ricochet) is the cheapest debt to pay first, and an entry may only be
// removed when its site measures zero, so removing from the tail is the
// intended path.
export const A11Y_DEBT_SITES = [
  'bollywood-dreams', // 10/10 pages
  'copper-steampunk', // 10/10
  'cottagecore-bloom', // 10/10
  'cyber-tokyo', // 10/10
  'egyptian-dusk', // 10/10
  'prairie-bloom', // 10/10
  'psychedelic-groove', // 10/10
  'android-dreams', // 9/9
  'apex-predator', // 9/9
  'bamboo-sanctuary', // 9/9
  'blitzkrieg', // 9/9
  'celtic-twilight', // 9/9
  'cosmic-odyssey', // 9/9
  'cyber-pursuit', // 9/9
  'demolition-crew', // 9/9
  'desert-horizon', // 9/9
  'desert-mirage', // 9/9
  'dia-de-muertos', // 9/9
  'event-horizon', // 9/9
  'havoc', // 9/9
  'ice-cathedral', // 9/9
  'inferno', // 9/9
  'library-amber', // 9/9
  'marble-atrium', // 9/9
  'midnight-breakout', // 9/9
  'midnight-jazz', // 9/9
  'moroccan-bazaar', // 9/9
  'neon-blossom', // 9/9
  'night-hawk', // 9/9
  'pixel-dungeon', // 9/9
  'renaissance-atelier', // 9/9
  'retro-seventies', // 9/9
  'solarpunk-eden', // 9/9
  'speakeasy-gold', // 9/9
  'storm-chaser', // 9/9
  'street-mural', // 9/9
  'terraform', // 9/9
  'thunder-strike', // 9/9
  'void-walker', // 9/9
  'volcanic-forge', // 9/9
  'wabi-sabi', // 9/9
  'wilderness-trail', // 6/10
  'chrome-velocity', // 6/9
  'velocity-x', // 5/9
  'digital-combat-zone', // 4/9
  'editorial-underground', // 4/9
  'bioluminescent-reef', // 8/9
  'mid-century-modern', // 8/9
  'nordic-saga', // 8/9
  'pastel-dreamscape', // 8/9
  'velocity-rush', // 8/9
  'blaze-runner', // 2/9
  'exo-atmospheric', // 2/9
  'pop-art-explosion', // 2/9
  'art-nouveau-garden', // 1/10
  'manga-studio', // 1/9
  'marina-breeze', // 1/9
  'ricochet', // 1/9
  ROOT_SITE, // 1/2 — dist/index.html
];

/**
 * Per-site coverage of a pa11y-ci report, in SITES against the manifest
 * denominator (the finding's "count coverage in sites, not pages"). Pure +
 * exported so test/a11y-gate.test.mjs and test/site-ratchet.test.mjs assert
 * the POLICY on synthetic corpora.
 *
 * @param {{results: Record<string, unknown[]>}} report  pa11y-ci json report
 * @param {string[]} manifestSites  built slugs from dist/assets/js/kit-manifest.js
 * @param {string[]} [debtSites]    the burn-down roster (defaults to the pin)
 * @returns {{exit: number, kind: 'within'|'offenders'|'integrity', offenders: Array<{site: string, failing: number}>, stale: string[], uncovered: string[], paidOff: string[], zeroFail: number, total: number}}
 */
export function a11ySiteCoverage(report, manifestSites, debtSites = A11Y_DEBT_SITES) {
  return classifySiteRatchet({
    siteCounts: groupPagesBySite(report.results),
    manifestSites,
    debtSites,
  });
}

/**
 * Count the pages a pa11y-ci report marks as failing.
 *
 * A page fails when its results array is non-empty -- that covers both real
 * findings and per-page evaluation errors (pa11y-ci records an evaluation
 * error as a one-element array, and it keeps `passes < total`, so the CLI
 * still exits 2; counting it here stops an unassessed page from being silently
 * green). Pure + exported for the same reason as classifyExit: the tests
 * assert the POLICY on synthetic reports instead of grepping for a number.
 *
 * @param {{results: Record<string, unknown[]>}} report  pa11y-ci json report
 * @returns {number}
 */
export function countFailingPages(report) {
  if (
    !report ||
    typeof report !== 'object' ||
    !report.results ||
    typeof report.results !== 'object'
  ) {
    throw new TypeError(
      '[a11y] countFailingPages: report.results is required — refusing to count an unreadable report as zero',
    );
  }
  let failing = 0;
  for (const issues of Object.values(report.results)) {
    if (Array.isArray(issues) && issues.length > 0) failing += 1;
  }
  return failing;
}

/**
 * The ratchet decision: more failing pages than the budget is a regression.
 *
 * @param {number} failingPages
 * @param {number} budget
 * @returns {{exit: number, kind: 'within-budget'|'over-budget'}}
 */
export function classifyRatchet(failingPages, budget = A11Y_FAILING_PAGES_BUDGET) {
  if (failingPages > budget) {
    return { exit: 2, kind: 'over-budget' };
  }
  return { exit: 0, kind: 'within-budget' };
}

/**
 * Map pa11y-ci's exit code to this wrapper's exit code.
 *
 * Exported and pure so test/a11y-gate.test.mjs can assert the POLICY rather
 * than grep the source for `process.exit(1)`. That distinction is not
 * academic: the first version of this guard did grep, and a mutation that
 * turned the crash branch into `process.exit(0)` sailed through green,
 * because an unrelated `process.exit(1)` elsewhere in the file satisfied the
 * pattern. The regex was testing that a string existed, not that a crash
 * failed.
 *
 * 'findings' with strict=false no longer decides the final exit here -- the
 * ratchet does, from the report; this function's exit value is authoritative
 * only for crashes and for A11Y_STRICT=1.
 *
 * @param {number|null} code    pa11y-ci's exit code
 * @param {boolean}     strict  A11Y_STRICT=1
 * @returns {{exit: number, kind: 'pass'|'findings'|'crash'}}
 */
export function classifyExit(code, strict = false) {
  if (code === 0) {
    return { exit: 0, kind: 'pass' };
  }
  if (code === 2) {
    return { exit: strict ? 2 : 0, kind: 'findings' };
  }
  return { exit: 1, kind: 'crash' };
}

/**
 * Decide whether the globbed page corpus is runnable.
 *
 * Exported and pure for the same reason as classifyExit: the test asserts the
 * POLICY (zero pages is a failure, never a skip) rather than grepping for an
 * exit literal. Any non-positive / non-finite count is treated as empty.
 *
 * @param {number} count  number of pages matched by PAGES
 * @returns {{exit: number, kind: 'run'|'empty'}}
 */
export function classifyCorpus(count) {
  if (Number.isFinite(count) && count > 0) {
    return { exit: 0, kind: 'run' };
  }
  return { exit: 1, kind: 'empty' };
}

// ---------------------------------------------------------------------------
// Vocabulary denominator: every shipped kit must be MEASURABLE (S-website-22)
// ---------------------------------------------------------------------------
// Finding phlix-website-026 counted 24 sites whose colour tokens were renamed
// or nested behind dialect variables (--nh-bg / --tf-primary / the underscore
// spellings the old candidate default never matched). Drift of that class is
// invisible to a comparison gate: a fence only weighs facts it can resolve, so
// it reports green while learning nothing. This gate turns the audit
// denominator into a number every CI run states: each shipped brand kit must
// resolve its CORE triangle (background / text / primary) to a literal `#hex`
// under a candidate name that sites/<slug>/css actually declares -- the same
// literal-hex-on-either-side law tools/kit-css-agreement.mjs applies, and its
// EXEMPTIONS count as measurable by construction (a sanctioned, self-reddening
// anchor is an adjudicated fact, not a blind spot).
//
// Honest scope of "measurable":
//   * kit-side values that are not colour facts (objects like night-hawk's
//     text group, rgba()/var() on the kit side) are skipped -- there is no hex
//     to compare, and demanding one would invent law the fence does not have;
//   * NON-core roles a site does not ship stay tolerated silence -- the fence
//     owns "absence is not licence", and the finding's "25 more kits lack
//     --color-neutral" class is exactly why neutral is not core here;
//   * a site with no css/ tree is an offender, not a skip: nothing is measurable.
//
// The count line prints on every run; a shortfall exits 1 with per-kit
// offender detail -- the same failure class as the empty-corpus refusal.

const CORE_ROLES = ['background', 'text', 'primary'];

/**
 * Pure policy over loaded inventory entries ({slug, kit}) and a sites dir.
 * Exported and pure so test/a11y-gate.test.mjs asserts the POLICY on synthetic
 * corpora instead of grepping the print.
 *
 * @param {Array<{slug: string, kit: object}>} entries
 * @param {string} sitesDir
 * @returns {{shipped: number, measurable: number, offenders: Array<{slug: string, role: string, why: string}>}}
 */
export function measureKitCoverage(entries, sitesDir) {
  const offenders = [];
  let measurable = 0;
  for (const { slug, kit } of entries) {
    const tokens = cssRootTokens(slug, sitesDir);
    if (tokens === null) {
      offenders.push({ slug, role: '*', why: 'no css/ tree to measure' });
      continue;
    }
    const group = kitColorSource(kit, slug);
    let offender = null;
    for (const role of CORE_ROLES) {
      if (EXEMPTIONS[slug] && EXEMPTIONS[slug][role]) continue; // sanctioned anchor
      const raw = group[role];
      const rawHex = typeof raw === 'string' ? raw : raw && typeof raw.hex === 'string' ? raw.hex : null;
      const kitHex = rawHex === null ? null : normalizeHex(rawHex);
      if (kitHex === null) continue; // not a colour fact on the kit side
      const candidate = colorVarCandidates(role).find((v) => tokens.has(v));
      if (candidate === undefined) {
        offender = { slug, role, why: 'absent -- no declared candidate' };
        break;
      }
      const cssVal = tokens.get(candidate);
      if (!/^#/i.test(cssVal) || normalizeHex(cssVal) === null) {
        offender = { slug, role, why: `chain -- ${candidate} is "${cssVal}"` };
        break;
      }
    }
    if (offender) offenders.push(offender);
    else measurable++;
  }
  return { shipped: entries.length, measurable, offenders };
}

async function main() {
  const cfgPath = resolve(process.cwd(), CONFIG);
  const pages = globSync(PAGES).sort();

  // A gate that inspected zero pages passes every assertion it makes, so the
  // page count is printed on every exit path, and an empty corpus FAILS --
  // same law as tools/lint.mjs (requiresFiles) and tools/linkcheck-internal.mjs.
  const corpus = classifyCorpus(pages.length);
  if (corpus.kind === 'empty') {
    console.error(
      `[a11y] no files match ${PAGES} (cwd ${process.cwd()}) -> exit ${corpus.exit}\n` +
        `[a11y] pa11y-ci would inspect 0 pages. Refusing to report success on an empty corpus.`,
    );
    process.exit(corpus.exit);
  }

  if (!existsSync(cfgPath)) {
    console.error(`[a11y] ${CONFIG} is missing -- refusing to run without chrome flags`);
    process.exit(1);
  }

  // Vocabulary denominator (S-website-22): a kit whose core palette cannot be
  // read off the shipped CSS is a blind spot, and blind spots are how the
  // 24-site drift survived every other gate. Measure it on every run BEFORE
  // spending chrome time; a shortfall is a gate failure, not a footnote.
  const inventory = await kitInventory(join(process.cwd(), 'brand-kits'), 'a11y');
  const coverage = measureKitCoverage(inventory.kits, join(process.cwd(), 'sites'));
  console.log(
    `[a11y] measurable kits: ${coverage.measurable} of ${coverage.shipped} shipped (vocabulary denominator)`,
  );
  if (coverage.measurable < coverage.shipped) {
    for (const o of coverage.offenders) {
      console.error(`[a11y] unmeasurable kit: ${o.slug} [${o.role}] ${o.why}`);
    }
    console.error(
      '[a11y] every shipped kit must resolve background/text/primary to literal #hex under a declared candidate -- see the denominator law in this file.',
    );
    process.exit(1);
  }

  // Derived config: the committed .pa11yci.json stays behaviour-only (its
  // guard-test forbids urls and absolute paths; a machine-specific reporter
  // fileName would be the same class of sin living one file over). The ratchet
  // needs the machine-readable report, so the json reporter is added at run
  // time into a disposable temp dir, pointing at a path that exists only for
  // this process.
  const runDir = mkdtempSync(join(tmpdir(), 'phlix-a11y-'));
  const reportPath = join(runDir, 'report.json');
  const derived = JSON.parse(readFileSync(cfgPath, 'utf8'));
  derived.defaults.reporters = ['cli', ['json', { fileName: reportPath }]];
  const derivedPath = join(runDir, 'pa11yci.derived.json');
  writeFileSync(derivedPath, `${JSON.stringify(derived, null, 2)}\n`);

  const finish = (code) => {
    rmSync(runDir, { recursive: true, force: true });
    process.exit(code);
  };

  const child = spawn('npx', ['--no-install', 'pa11y-ci', '--config', derivedPath, ...pages], {
    stdio: 'inherit',
  });

  child.on('exit', (code, signal) => {
    const seen = code ?? `signal ${signal}`;
    console.log(`[a11y] pa11y-ci inspected ${pages.length} pages -> exit ${seen}`);

    const strict = process.env.A11Y_STRICT === '1';
    const { exit, kind } = classifyExit(code, strict);

    if (kind === 'crash') {
      console.error(
        `[a11y] pa11y-ci did not complete (exit ${seen}). ` +
          `This is a harness failure, not an accessibility finding -> failing.`,
      );
      finish(1);
    }

    let report;
    let failingPages;
    try {
      report = JSON.parse(readFileSync(reportPath, 'utf8'));
      failingPages = countFailingPages(report);
    } catch (err) {
      console.error(
        `[a11y] the json reporter produced no usable report (${err.message}). ` +
          `A gate that cannot count cannot gate -> harness failure.`,
      );
      finish(1);
    }

    if (kind === 'findings' && strict) {
      console.error(
        `[a11y] A11Y_STRICT=1: ${failingPages} failing page(s) with findings -> failing.`,
      );
      finish(2);
    }

    // PER-SITE ZERO-FAIL LAW (finding phlix-website-020): coverage is reported
    // in sites against the manifest denominator, and a failing site not named
    // on the burn-down roster reddens the gate — a new site can never be born
    // inside the page budget. The roster must also be honest: a stale name, a
    // manifest site the scan never saw, or an entry whose debt is already paid
    // is an integrity failure (exit 1), same class as the unreadable report.
    const manifestPath = join(process.cwd(), 'dist', 'assets', 'js', 'kit-manifest.js');
    const manifestSites = existsSync(manifestPath)
      ? parseManifestSites(readFileSync(manifestPath, 'utf8'))
      : null;
    if (manifestSites === null || manifestSites.length === 0) {
      console.error(
        '[a11y] dist/assets/js/kit-manifest.js missing or unparseable — the per-site law has no denominator. Rebuild dist/ before gating -> harness failure.',
      );
      finish(1);
    }
    const siteLaw = a11ySiteCoverage(report, manifestSites);
    console.log(
      `[a11y] zero-fail sites: ${siteLaw.zeroFail} of ${siteLaw.total} manifest sites (per-site law, roster ${A11Y_DEBT_SITES.length})`,
    );
    if (siteLaw.kind === 'integrity') {
      for (const s of siteLaw.stale)
        console.error(`[a11y] roster stale: ${s} is not a manifest site — remove it`);
      for (const s of siteLaw.uncovered)
        console.error(`[a11y] roster blind: ${s} was never audited — it cannot be zero-fail`);
      for (const s of siteLaw.paidOff)
        console.error(
          `[a11y] roster paid off: ${s} measures clean — remove it from A11Y_DEBT_SITES`,
        );
      console.error(
        '[a11y] the per-site roster does not match the corpus — a roster that cannot be reconciled gates nothing -> harness failure.',
      );
      finish(1);
    }
    if (siteLaw.kind === 'offenders') {
      for (const o of siteLaw.offenders) {
        console.error(
          `[a11y] per-site FAIL: ${o.site} has ${o.failing} failing page(s) and is not on A11Y_DEBT_SITES — new sites are born zero-fail; cure the site or pay the debt down.`,
        );
      }
      finish(2);
    }

    const ratchet = classifyRatchet(failingPages);
    console.log(
      `[a11y] failing pages: ${failingPages} of ${pages.length} (budget ${A11Y_FAILING_PAGES_BUDGET})`,
    );

    if (ratchet.kind === 'over-budget') {
      console.error(
        `[a11y] OVER BUDGET by ${failingPages - A11Y_FAILING_PAGES_BUDGET} page(s). ` +
          `The ratchet only goes down: fix the new failing pages, or re-pin LOWER when debt is paid.`,
      );
      finish(2);
    }

    if (failingPages > 0 && failingPages < A11Y_FAILING_PAGES_BUDGET) {
      console.log(
        `[a11y] within budget. Measured debt is ${A11Y_FAILING_PAGES_BUDGET - failingPages} page(s) ` +
          `below the ratchet -- tighten A11Y_FAILING_PAGES_BUDGET to lock the gain in.`,
      );
    } else if (failingPages === 0) {
      console.log(
        '[a11y] zero failing pages. Re-pin A11Y_FAILING_PAGES_BUDGET to 0 and consider A11Y_STRICT=1 in CI.',
      );
    }
    finish(0);
  });
}

// Only run when invoked as a script, so the test can import classifyExit.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`[a11y] ${err instanceof Error ? err.stack : String(err)}`);
    process.exit(1);
  });
}
