// Guard: the accessibility gate must be able to actually RUN.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR. That
// job hard-fails, which is the point: the a11y step itself tolerates findings,
// so the only place a re-break of the harness can be made to hurt is here.
//
// WHY THIS FILE EXISTS
// --------------------
// `npm run a11y` had NEVER successfully run, in any environment, at any point in
// this repo's history. It died on startup with
//
//     TypeError: pify(...).bind is not a function
//         at node_modules/globby/index.js:8
//         at node_modules/pa11y-ci/bin/pa11y-ci.js:16
//
// because pa11y-ci's `globby@6.1.0` declares `glob: ^7.0.3` and calls
// `pify(glob, Promise).bind(glob)`, while the repo's top-level
// `overrides.glob = "^13.0.0"` forced glob 13 into it. glob 13's export is an
// object, not a function, so pify returns an object and `.bind` is undefined.
// 897d933b introduced this by dropping the `globby: ^11.1.0` override — correct
// for stylelint (which needs ESM globby 16), wrong for pa11y-ci, whose globby 6
// was then left exposed to the glob override for the first time.
//
// Behind that crash sat two more defects, each of which would have kept the gate
// useless on a runner even after the crash was fixed:
//
//   * `chromeLaunchConfig` was written at the TOP LEVEL of the config file.
//     pa11y-ci calls `pa11yCi(urls, config.defaults)` and reads
//     `options.chromeLaunchConfig` off that, so a top-level one is silently
//     ignored. Its `--no-sandbox` never reached Chrome; verified by running the
//     old config directly and still getting "No usable sandbox!".
//   * the config hardcoded `file:///home/sites/phlix/phlix-website/...` URLs.
//     pa11y-ci hands `config.urls` to puppeteer untouched, so a static config
//     physically cannot hold a portable path. The page list therefore has to be
//     globbed at runtime and passed as CLI arguments, where `protocolify` turns
//     a relative path into a machine-correct absolute `file://` URL.
//
// WHAT IT ASSERTS
// ---------------
//   1. The glob override is scoped so pa11y-ci's globby keeps a glob 7.
//   2. .pa11yci.json carries NO urls and NO absolute paths — the class of defect
//      that made the old config machine-specific cannot come back.
//   3. chromeLaunchConfig is nested under `defaults` (not top level) and passes
//      --no-sandbox.
//   4. useIncognitoBrowserContext is false while concurrency > 1.
//   5. tools/a11y.mjs still treats a non-{0,2} exit as fatal, so a crash can
//      never again be mistaken for a pass.
//   6. An EMPTY page corpus is fatal too (exit 1, never "skipped" exit 0) --
//      both as pure policy (classifyCorpus) and behaviourally, by running the
//      real script from an empty cwd. Same law as tools/lint.mjs
//      `requiresFiles: true` and tools/linkcheck-internal.mjs.
//
// Every assertion strips comments from the file it inspects first, so this
// detector cannot pass by matching the prose above or the prose in its subject.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(resolve(root, p), 'utf8'));

// Strip // line comments and /* */ block comments so no assertion below can be
// satisfied by the explanatory text in its own subject file.
//
// ⚠ Block comments are only stripped when the `/*` OPENS A LINE. The naive
// /\/\*[\s\S]*?\*\//g also eats the `/**/` inside glob literals: it rewrites
// tools/a11y.mjs's `const PAGES = 'sites/**/index.html'` to `'sitesindex.html'`
// and, in the sibling linkcheck guard, turned 'dist/**/*.html' into
// 'dist*.html' and failed an assertion against perfectly correct code.
function stripComments(src) {
  return src.replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, '').replace(/^\s*\/\/.*$/gm, '');
}

test('the glob override no longer reaches pa11y-ci’s globby', () => {
  const pkg = readJson('package.json');

  assert.equal(
    pkg.overrides.glob,
    '^14.0.6',
    'the top-level glob override is still wanted for everything else; if it went away, this guard is moot and should be re-thought rather than deleted',
  );

  const globbyOverride = pkg.overrides.globby;
  assert.ok(
    globbyOverride && typeof globbyOverride === 'object',
    'overrides.globby must be a nested object scoping globby’s own glob dependency',
  );
  assert.match(
    globbyOverride.glob,
    /^\^?7\./,
    `globby@6 calls pify(glob).bind(glob), which only works on glob 7’s function export; got ${globbyOverride.glob}`,
  );
});

test('the installed tree really resolves globby to a glob 7', async () => {
  // The package.json assertion above is a claim about intent. This one is a
  // claim about what is actually on disk, which is what pa11y-ci will load.
  const { createRequire } = await import('node:module');
  const require = createRequire(resolve(root, 'node_modules/globby/index.js'));
  const version = require('glob/package.json').version;
  assert.match(
    version,
    /^7\./,
    `node_modules/globby resolves glob@${version}; pa11y-ci will crash at startup unless this is 7.x`,
  );
});

test('.pa11yci.json contains no urls and no absolute paths', () => {
  const raw = readFileSync(resolve(root, '.pa11yci.json'), 'utf8');
  const cfg = JSON.parse(raw);

  assert.ok(
    !('urls' in cfg),
    'the page list must be globbed at runtime by tools/a11y.mjs; a urls key here can only ever hold machine-specific absolute URLs',
  );
  assert.ok(
    !raw.includes('file://'),
    'a file:// URL in this config pins it to one machine — that is the exact defect this file was rewritten to remove',
  );
  assert.ok(
    !/"\/|:\/\/home\/|\/home\/sites\//.test(raw),
    'absolute filesystem path found in .pa11yci.json',
  );
});

test('chromeLaunchConfig is nested under defaults and disables the sandbox', () => {
  const cfg = readJson('.pa11yci.json');

  assert.ok(
    !('chromeLaunchConfig' in cfg),
    'a TOP-LEVEL chromeLaunchConfig is silently ignored by pa11y-ci — it must live under defaults',
  );
  const args = cfg.defaults?.chromeLaunchConfig?.args;
  assert.ok(Array.isArray(args), 'defaults.chromeLaunchConfig.args must be an array');
  assert.ok(
    args.includes('--no-sandbox'),
    'without --no-sandbox Chrome aborts with "No usable sandbox!" on runners that restrict unprivileged user namespaces',
  );
});

test('useIncognitoBrowserContext is false whenever concurrency > 1', () => {
  const cfg = readJson('.pa11yci.json');
  const concurrency = cfg.defaults?.concurrency ?? 1;

  if (concurrency > 1) {
    assert.equal(
      cfg.defaults.useIncognitoBrowserContext,
      false,
      `concurrency is ${concurrency}; with string urls pa11y-ci shares one options object across in-flight tasks, so incognito contexts get closed out from under each other and pages are silently never assessed`,
    );
  }
});

test('tools/a11y.mjs treats a harness crash as fatal', async () => {
  // Behavioural, not textual. An earlier version of this test grepped the
  // source for `process.exit(1)` and a mutation flipping the crash branch to
  // `process.exit(0)` SURVIVED, because a different `process.exit(1)` (the
  // missing-config branch) satisfied the pattern. Assert the mapping instead.
  const { classifyExit } = await import('../tools/a11y.mjs');

  assert.deepEqual(classifyExit(0), { exit: 0, kind: 'pass' });
  assert.deepEqual(classifyExit(2), { exit: 0, kind: 'findings' });
  assert.deepEqual(classifyExit(2, true), { exit: 2, kind: 'findings' });

  // The whole point of the step: every OTHER outcome is a harness failure and
  // must be non-zero. `npm run a11y` crashed with exit 1 for months behind a
  // blanket continue-on-error, and nobody could tell it apart from a pass.
  for (const code of [1, 3, 127, null, undefined]) {
    const got = classifyExit(code);
    assert.equal(got.kind, 'crash', `exit ${code} must classify as a crash`);
    assert.notEqual(got.exit, 0, `exit ${code} must NOT be reported as success`);
  }
  // ...and strictness must not be able to excuse a crash either.
  assert.equal(classifyExit(1, true).exit, 1);
});

test('an empty page corpus is a failure, not a skip (policy)', async () => {
  // Formerly `inspected 0 pages -> exit 0 (skipped)`: a gate that looked at
  // nothing reported green on the deploy path. Assert the mapping, not a grep.
  const { classifyCorpus } = await import('../tools/a11y.mjs');

  for (const n of [0, -1, NaN, undefined, null]) {
    const got = classifyCorpus(n);
    assert.equal(got.kind, 'empty', `corpus of ${n} pages must classify as empty`);
    assert.notEqual(got.exit, 0, `corpus of ${n} pages must NOT be reported as success`);
  }
  assert.deepEqual(classifyCorpus(1), { exit: 0, kind: 'run' });
  assert.deepEqual(classifyCorpus(144), { exit: 0, kind: 'run' });
});

test('npm run a11y from a tree with no sites/**/index.html exits non-zero', () => {
  // Behavioural: run the real script with an empty cwd. PAGES is globbed
  // relative to cwd, so this yields zero pages and must exit 1 BEFORE
  // pa11y-ci is spawned (so this costs milliseconds, not a browser run).
  const dir = mkdtempSync(join(tmpdir(), 'phlix-a11y-empty-'));
  try {
    const r = spawnSync(process.execPath, [resolve(root, 'tools/a11y.mjs')], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 30_000,
    });
    assert.equal(r.error, undefined, `spawn failed: ${r.error}`);
    assert.equal(
      r.status,
      1,
      `empty corpus must exit 1; got status ${r.status} signal ${r.signal}\nstdout:\n${r.stdout}\nstderr:\n${r.stderr}`,
    );
    assert.match(r.stderr, /empty corpus/, 'the refusal must say why it failed');
    assert.ok(
      !/skipped/.test(r.stdout + r.stderr),
      'an empty corpus must never be reported as "skipped"',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('importing tools/a11y.mjs does not launch pa11y-ci', async () => {
  // Guards the `import.meta.main`-style entry check. If that regressed, the
  // test above would spawn a 47-second browser run inside the unit suite.
  const src = stripComments(readFileSync(resolve(root, 'tools/a11y.mjs'), 'utf8'));
  assert.ok(src.includes('pa11y-ci'), 'comment-stripping removed the whole file');
  assert.match(
    src,
    // S-website-22: main became async, so the guarded call is `main().catch(...)`
    // instead of `main();` — the policy (import must not launch pa11y-ci; the
    // call stays inside the entry check) is unchanged.
    /if \(process\.argv\[1\][\s\S]*?\{\s*main\(\)/,
    'main() must be guarded by an entry-point check',
  );
});

test('the a11y CI step is no longer blanket continue-on-error', () => {
  const wf = stripComments(readFileSync(resolve(root, '.github/workflows/lint.yml'), 'utf8'))
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');

  // Non-vacuity first: a broken read or an over-eager strip must not pass.
  assert.ok(wf.includes('npm run a11y'), 'lint.yml no longer runs npm run a11y at all');

  const a11yStep = wf.slice(wf.indexOf('npm run a11y'));
  const nextStep = a11yStep.indexOf('\n      - ');
  const stepBody = nextStep === -1 ? a11yStep : a11yStep.slice(0, nextStep);

  assert.ok(
    !/continue-on-error:\s*true/.test(stepBody),
    'the a11y step swallowed its own exit code, which is how a permanent startup crash stayed invisible; tools/a11y.mjs now distinguishes findings from crashes, so the blanket suppression is not needed',
  );
});

// ---------------------------------------------------------------------------
// S-website-02: the gate must be able to FAIL — failing-page ratchet.
//
// The 842-finding constant was consumed nowhere and classifyExit turned every
// real findings-run into exit 0 unless A11Y_STRICT=1, which no workflow sets:
// structurally unfailable. The cure per this tool's own header: gate on the
// number of FAILING PAGES (stable across runs; finding totals flake), pinned
// from the measured post-S-website-01b corpus, counting only downward. The
// corpus is the built artifact (dist/**/*.html), not the authoring sources.
// ---------------------------------------------------------------------------

test('the ratchet surface exists on tools/a11y.mjs', async () => {
  const m = await import('../tools/a11y.mjs');
  assert.equal(
    typeof m.countFailingPages,
    'function',
    'countFailingPages(report) must be exported',
  );
  assert.equal(
    typeof m.classifyRatchet,
    'function',
    'classifyRatchet(failingPages, budget) must be exported',
  );
  assert.ok(
    Number.isInteger(m.A11Y_FAILING_PAGES_BUDGET) && m.A11Y_FAILING_PAGES_BUDGET >= 0,
    `A11Y_FAILING_PAGES_BUDGET must be a non-negative integer, got ${m.A11Y_FAILING_PAGES_BUDGET}`,
  );
});

test('countFailingPages counts pages with findings AND pages with evaluation errors', async () => {
  const { countFailingPages } = await import('../tools/a11y.mjs');
  const report = {
    total: 4,
    passes: 2,
    errors: 1,
    results: {
      'file:///a': [],
      'file:///b': [{ code: 'low-contrast' }],
      'file:///c': [{ error: 'Evaluation failed' }],
      'file:///d': [{ code: 'x' }, { code: 'y' }],
    },
  };
  assert.equal(countFailingPages(report), 3, 'b, c and d have content; a is clean');
  assert.equal(countFailingPages({ total: 0, passes: 0, errors: 0, results: {} }), 0);
  assert.throws(() => countFailingPages(null), TypeError);
  assert.throws(
    () => countFailingPages({ total: 1 }),
    TypeError,
    'a report without results must not silently count 0',
  );
});

test('classifyRatchet is the only-downward ratchet', async () => {
  const {
    classifyRatchet,
    countFailingPages,
    A11Y_FAILING_PAGES_BUDGET: budget,
  } = await import('../tools/a11y.mjs');
  assert.deepEqual(classifyRatchet(budget), { exit: 0, kind: 'within-budget' });
  assert.deepEqual(classifyRatchet(0), { exit: 0, kind: 'within-budget' });
  assert.equal(classifyRatchet(budget + 1).exit, 2, 'one page past budget must redden the gate');
  assert.equal(classifyRatchet(budget + 1).kind, 'over-budget');
  const planted = {
    total: budget + 2,
    passes: 1,
    errors: budget + 1,
    results: Object.fromEntries(
      Array.from({ length: budget + 2 }, (_, i) => [
        String(i),
        i < budget + 1 ? [{ code: 'x' }] : [],
      ]),
    ),
  };
  assert.equal(
    countFailingPages(planted),
    budget + 1,
    'synthetic corpus: budget + one planted failing page',
  );
  assert.equal(
    classifyRatchet(countFailingPages(planted)).exit,
    2,
    'planting one failing page over budget reddens the decision',
  );
});

test('the tool gates the built artifact, not the authoring sources', () => {
  const src = stripComments(readFileSync(resolve(root, 'tools/a11y.mjs'), 'utf8'));
  assert.match(
    src,
    /const PAGES = 'dist\/\*\*\/\*\.html'/,
    'PAGES must point at the shipped dist corpus (kit pages AND root pages); auditing sites/ source left every deployed page unchecked',
  );
});

test('the budget constant is CONSUMED, not decorative', () => {
  const src = stripComments(readFileSync(resolve(root, 'tools/a11y.mjs'), 'utf8'));
  const uses = src.split('A11Y_FAILING_PAGES_BUDGET').length - 1;
  assert.ok(
    uses >= 2,
    `A11Y_FAILING_PAGES_BUDGET appears ${uses}x in code; the 842 constant proved nothing by living only in a declaration`,
  );
  assert.match(
    src,
    /classifyRatchet\(/,
    'classifyRatchet must be called on the measured report, not just defined',
  );
  assert.match(
    src,
    /['"]json['"]/,
    'the run must wire pa11y-ci’s json reporter to capture the machine-readable report',
  );
  assert.ok(
    src.includes('A11Y_STRICT'),
    'the strict zero-findings mode must stay available for the post-debt era',
  );
});

test('the per-site law has teeth: a planted failing site reddens the gate (S-web-019)', async () => {
  // finding phlix-website-020 acceptance: "new sites cannot be born inside
  // budget (a planted new failing site reddens CI)". The budget ratchet above
  // is corpus-wide and cannot see WHICH site drowns it; the per-site law can.
  // Synthetic report: exactly AT the page budget, so the ratchet acquits — but
  // 3 failing pages belong to a manifest site nobody put on the roster.
  const {
    a11ySiteCoverage,
    countFailingPages,
    classifyRatchet,
    A11Y_FAILING_PAGES_BUDGET: budget,
  } = await import('../tools/a11y.mjs');
  const manifest = ['clean-kit', 'rostered-kit', 'born-red-newcomer'];
  const results = {};
  // clean-kit: zero failing pages. rostered-kit: on the roster, so its
  // budget-3 failing pages are tolerated debt. born-red: 3 failing pages and
  // nobody listed it. Total failing = exactly the page budget.
  for (let i = 0; i < budget - 3; i++)
    results[`file:///d/dist/rostered-kit/p${i}.html`] = [{ code: 'x' }];
  results['file:///d/dist/clean-kit/index.html'] = [];
  results['file:///d/dist/born-red-newcomer/index.html'] = [{ code: 'x' }];
  results['file:///d/dist/born-red-newcomer/about.html'] = [{ code: 'x' }];
  results['file:///d/dist/born-red-newcomer/docs.html'] = [{ code: 'x' }];
  const report = { results };

  // The ratchet alone lets this through — that is the hole the finding named.
  assert.equal(countFailingPages(report), budget);
  assert.deepEqual(classifyRatchet(countFailingPages(report)), {
    exit: 0,
    kind: 'within-budget',
  });

  // The per-site law convicts, naming the site; its rostered peer is tolerated.
  const got = a11ySiteCoverage(report, manifest, ['rostered-kit']);
  assert.equal(got.exit, 2, 'an unlisted failing site must redden the gate');
  assert.equal(got.kind, 'offenders');
  assert.deepEqual(got.offenders, [{ site: 'born-red-newcomer', failing: 3 }]);
  assert.equal(got.zeroFail, 1, 'coverage is stated in sites: only clean-kit ships zero');
  assert.equal(got.total, 3);
});

test('render-check --all carries the same only-downward ratchet doctrine', () => {
  const src = stripComments(readFileSync(resolve(root, 'tools/render-check.mjs'), 'utf8'));
  const m = src.match(/RENDER_ALL_DEFECT_BUDGET\s*=\s*(\d+)/);
  assert.ok(
    m,
    'render-check.mjs must pin a measured defect budget for --all (born-red gates get muted; the a11y header law)',
  );
  const uses = src.split('RENDER_ALL_DEFECT_BUDGET').length - 1;
  assert.ok(
    uses >= 2,
    `RENDER_ALL_DEFECT_BUDGET must be consumed, not decorative (${uses} occurrences)`,
  );
  assert.ok(
    Number(m[1]) > 0,
    `budget parsed ${m[1]}; the shipped corpus measured hundreds of defects, so a zero floor is fictional`,
  );
});

// The ratchet is only trustworthy if the MEASUREMENT is deterministic. CI
// measured 761 and 767 defects at the SAME commit because the harness sampled
// running CSS animations at wall-clock moments — an animated floater moved
// between the two coverage samples, its rounded overlap size entered the
// dedup key, and one physical defect was counted twice (once per size).
// PLATE2-WEBTRIAGE pinned the phases and the identity key; these assertions
// keep the cure from silently eroding back into a timing-dependent probe.
test('render-check --all measures at pinned phases, not wall-clock moments', () => {
  const src = readFileSync(resolve(root, 'tools/render-check.mjs'), 'utf8');
  assert.match(
    src,
    /const PIN_PHASE = \(phaseMs\) => \{/,
    'every geometry sample must freeze running animations at an exact phase',
  );
  assert.match(
    src,
    /playState !== 'running'/,
    'only RUNNING animations may be overridden — CSS-paused ones are already deterministic',
  );
  const pins = (src.match(/[Pp]age\.evaluate\(PIN_PHASE/g) || []).length;
  assert.ok(
    pins >= 3,
    `PIN_PHASE must run at load, at the settled sample, and in the zoom pass (found ${pins})`,
  );
  assert.match(
    src,
    /id: `float:/,
    'floater-overlap findings must carry a physical identity key (floater+control), not a measured size',
  );
  assert.match(
    src,
    /const key = o\.id \?\? /,
    'the settle-union dedup must consume the identity key',
  );
  assert.match(
    src,
    /kit-manifest\.js/,
    'the --all page set is pinned to the build manifest so a stray dist file cannot join the denominator',
  );
  assert.match(
    src,
    /overBudget \? fails : fails\.slice\(0, 40\)/,
    'a ratchet FAIL must enumerate every defect (cure-register recommendation (a)); only PASS output stays capped',
  );
});

// ---- S-website-22: the vocabulary denominator --------------------------------
//
// The finding's audit was unreliable because drifted token vocabularies made
// whole kits UNMEASURABLE in silence: a kit whose background chains to
// `var(--xx-bg)` states no comparable colour fact against the shipped CSS, so
// the audit counted ghosts. `node tools/a11y.mjs` now refuses to run the scan
// (exit 1, before Chrome is spent) unless every shipped kit's core triangle
// (background/text/primary) resolves to a literal hex — or a registered,
// anchored EXEMPTION sanctions the divergence. These tests pin the policy on
// the pure function; the corpus itself is proven by the a11y gate run.

const { measureKitCoverage } = await import('../tools/a11y.mjs');

function vocabFixture(name) {
  const dir = mkdtempSync(join(tmpdir(), `phlix-vocab-${name}-`));
  const site = (slug, css) => {
    mkdirSync(join(dir, 'sites', slug, 'css'), { recursive: true });
    writeFileSync(join(dir, 'sites', slug, 'css', 'base.css'), css);
  };
  return { dir, site };
}

test('measureKitCoverage: literals are measurable, chains/absence are offenders', () => {
  const { dir, site } = vocabFixture('core');
  site(
    'clean-kit',
    ':root {\n--color-bg: #0d0d0d;\n--color-text: #ffffff;\n--color-primary: #f72585;\n}',
  );
  site(
    'chain-kit',
    ':root {\n--color-bg: var(--xx-bg);\n--color-text: #fff;\n--color-primary: #00b4d8;\n}',
  );
  site('absent-kit', ':root {\n--color-bg: #0a0a0a;\n--color-primary: #00b4d8;\n}');
  const cov = measureKitCoverage(
    [
      {
        slug: 'clean-kit',
        kit: { colors: { background: '#0D0D0D', text: '#FFFFFF', primary: '#F72585' } },
      },
      {
        slug: 'chain-kit',
        kit: { colors: { background: '#0A0A0A', text: '#E0E1DD', primary: '#00B4D8' } },
      },
      {
        slug: 'absent-kit',
        kit: { colors: { background: '#0A0A0A', text: '#E0E1DD', primary: '#00B4D8' } },
      },
    ],
    join(dir, 'sites'),
  );
  assert.equal(cov.shipped, 3);
  assert.equal(cov.measurable, 1, 'only the all-literal triangle measures');
  assert.equal(cov.offenders.length, 2);
  const chain = cov.offenders.find((o) => o.slug === 'chain-kit');
  assert.equal(chain.role, 'background');
  assert.match(chain.why, /^chain -- --color-bg is "var\(--xx-bg\)"/);
  const absent = cov.offenders.find((o) => o.slug === 'absent-kit');
  assert.equal(absent.role, 'text');
  assert.match(absent.why, /^absent/);
});

test('measureKitCoverage: non-colour-fact roles and sanctioned exemptions do not offend', () => {
  const { dir, site } = vocabFixture('skip');
  // kit `text` is a descriptor object with no hex — not a colour fact: skip.
  site('object-role', ':root {\n--color-bg: #0a0a0a;\n--color-primary: #00b4d8;\n}');
  // stellar-command's primary divergence is EXEMPTED (anchored); with bg/text
  // literal the kit measures even though its primary slot never compares.
  site('stellar-command', ':root {\n--color-bg: #0b132b;\n--color-text: #fff;\n}');
  const cov = measureKitCoverage(
    [
      {
        slug: 'object-role',
        kit: {
          colors: { background: '#0A0A0A', text: { primary: '#E0E1DD' }, primary: '#00B4D8' },
        },
      },
      {
        slug: 'stellar-command',
        kit: { colors: { background: '#0B132B', text: '#FFFFFF', primary: '#5BC0BE' } },
      },
    ],
    join(dir, 'sites'),
  );
  assert.equal(
    cov.measurable,
    2,
    'a skipped role and an exempted role are both measurable, not silently broken',
  );
  assert.deepEqual(cov.offenders, []);
});

test('measureKitCoverage: a site with no css tree is named, not counted', () => {
  const { dir } = vocabFixture('nocss');
  const cov = measureKitCoverage(
    [
      {
        slug: 'ghost-site',
        kit: { colors: { background: '#000000', text: '#FFFFFF', primary: '#FFFFFF' } },
      },
    ],
    join(dir, 'sites'),
  );
  assert.equal(cov.measurable, 0);
  assert.equal(cov.offenders.length, 1);
  assert.equal(cov.offenders[0].role, '*');
  assert.match(cov.offenders[0].why, /no css\/ tree to measure/);
});

test('the a11y tool wires the denominator as a gate, after the corpus check', () => {
  const src = stripComments(readFileSync(resolve(root, 'tools/a11y.mjs'), 'utf8'));
  assert.ok(
    src.includes('export function measureKitCoverage'),
    'the denominator must be an exported policy',
  );
  assert.ok(src.includes('measurable kits:'), 'the run must STATE the denominator');
  assert.ok(src.includes('vocabulary denominator'), 'and name what it measures');
  // Order law: the empty-corpus refusal (behaviourally pinned above by the
  // real-tool run from an empty cwd) must short-circuit BEFORE the kit gate
  // spawns nothing; the kit gate must exit nonzero on a shortfall.
  const corpus = src.indexOf('empty corpus');
  const gate = src.indexOf('measurable kits:');
  assert.ok(
    corpus !== -1 && gate !== -1 && corpus < gate,
    'corpus check must precede the denominator',
  );
  assert.match(
    src,
    /coverage\.measurable\s*<\s*coverage\.shipped[\s\S]{0,400}?process\.exit\(1\)/,
    'a shortfall must hard-fail the run',
  );
});
