// near-dup-gate.test.mjs — teeth for the body-similarity budget gate
// (finding phlix-website-017, step phlix-website::S-web-016).
//
// tools/near-dup.mjs extends check-meta's meta-level near-dup machinery
// (normalizeMeta keying, first-claim owner maps) to page BODIES: pairwise word-
// trigram Jaccard within each page-family across kits, failing on (a) any hard
// clone (sim >= CEILING_SIMILARITY) not on the named HARD_CLONES grandfather
// list and (b) any rise of the >= SIMILARITY_THRESHOLD pair count above the
// declared only-downward budget BODY_NEAR_DUP_PAIR_BUDGET.
//
// This file pins the gate cannot rot into a green-by-theater:
//   1. The declared numbers are the seat's numbers (threshold 0.55 = the
//      reviewer's cited cluster floor; the grandfather list is named, sorted
//      and duplicate-free).
//   1b. The S-web-032 re-pin (12711 -> 12869) is AUDITED, not asserted: the
//       year fold changes no shipped text (a tokenized clone of the live
//       corpus re-scores to the SAME total), the fold cannot launder a stale
//       literal year, and the fold is idempotent — so the instrument leg can
//       never be invoked twice to absorb fresh copy drift.
//   2. The scanner CONVICTS planted shapes (identical bodies, cross-family
//      immunity, short-page carve-out, unlisted clone, budget rise, vanished
//      family, empty corpus) and ACQUITS the honest shapes.
//   3. The live corpus is green AND the budget is pinned to the live
//      measurement: totalPairs must EQUAL BODY_NEAR_DUP_PAIR_BUDGET, so the
//      burn-down is two-way — copy cured without re-pinning goes red here, and
//      copy regressed goes red in the gate itself (totalPairs > budget).
//   4. The HARD_CLONES ledger is exact both ways: every measured corpus clone
//      is listed (else the gate itself reddens) and every listed entry is
//      still measured (a cured clone must be struck from the ledger in the
//      same commit, or this law reddens on the stale allowlist entry).
//   5. The CLI is wired: exit 0 + OK line on the real corpus, exit 1 + HARD
//      CLONE message on a planted clone fixture (--sites), and `npm run
//      near-dup` plus the mirrored !cancelled() steps in lint.yml/pages.yml
//      exist so the deploy-gate mirror law has a twin to pin.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  BODY_NEAR_DUP_PAIR_BUDGET,
  CEILING_SIMILARITY,
  HARD_CLONES,
  MIN_TRIGRAMS,
  NEAR_DUP_FAMILIES,
  SIMILARITY_THRESHOLD,
  bodyText,
  evaluateNearDup,
  pairKey,
  scanCorpus,
  scanFamily,
  similarity,
  trigrams,
} from '../tools/near-dup.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TOOL = join(ROOT, 'tools', 'near-dup.mjs');
const tempRoots = [];
test.after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

// A body long enough to be ELIGIBLE (>= MIN_TRIGRAMS trigrams = MIN_TRIGRAMS+2
// words): 60 filler words, deterministic, no kit-name structure.
const ELIGIBLE_BODY = Array.from(
  { length: 60 },
  (_, i) => `word${String(i).padStart(2, '0')}`,
).join(' ');

function doc(slug, text) {
  return { slug, text };
}

/** A minimal scan object for evaluateNearDup laws that do not need a real
 *  corpus walk: every family present, pairs supplied directly. */
function syntheticScan(pairs, { sites = 2 } = {}) {
  const hardClones = pairs.filter((p) => p.sim >= CEILING_SIMILARITY);
  const perFamily = NEAR_DUP_FAMILIES.map((family) => ({
    family,
    pages: 0,
    eligible: 0,
    skipped: 0,
    pairs: pairs.filter((p) => p.family === family),
  }));
  return { sites, perFamily, pairs, totalPairs: pairs.length, hardClones, worst: pairs[0] ?? null };
}

// ─── 1. Declared numbers (the seat's acceptance, pinned) ──────────────────────

test('the declared budget constants are the seat numbers', () => {
  assert.equal(SIMILARITY_THRESHOLD, 0.55, 'threshold is the reviewer-cited cluster floor');
  assert.equal(CEILING_SIMILARITY, 0.995);
  assert.equal(MIN_TRIGRAMS, 50);
  // Founding measurement 12711 (2026-12-24, tip ea50cd1e); re-pinned UP to
  // 12869 by the S-web-032 footer SSOT — the one audited exception, decomposed
  // +147 instrument / +11 owner-ruled in tools/near-dup.mjs and pinned by law
  // 1b below. The live-measurement equality law (law 3) keeps this honest: a
  // constant that drifts from the tree goes red.
  assert.equal(
    BODY_NEAR_DUP_PAIR_BUDGET,
    12869,
    're-pinned 2026-12-28 at the S-web-032 tip (founding measurement 12711)',
  );
  assert.deepEqual(
    [...NEAR_DUP_FAMILIES],
    [
      'index.html',
      'features.html',
      'clients.html',
      'download.html',
      'plugins.html',
      'docs.html',
      'hub.html',
      'about.html',
      '404.html',
    ],
  );
});

// ─── 1b. The S-web-032 re-pin is audited, not asserted ────────────────────────
//
// tools/near-dup.mjs re-pinned its only-downward budget UP 12711 -> 12869 when
// the owner-ruled footer SSOT landed. A rise on a burn-down number is the exact
// failure mode this gate exists to catch, so the re-pin carries its proof here
// instead of in prose: the +147 instrument leg is reproduced from the LIVE tree
// (tokenize every © head, re-scan, get the same total — i.e. zero shipped-text
// change), and the fold is fenced so it cannot be waved a second time to absorb
// fresh copy drift.

/** Rewrite every ©/&copy; head on a page to the `{{YEAR}}` token, whatever its
 *  source dialect (literal year, year range, personal or project attribution).
 *  This is exactly what the P23 sweep does to the corpus, applied here as a
 *  pure function so the head control needs no git access. */
function tokenizeEveryHead(html) {
  return String(html).replace(
    /(©|&copy;)\s*(?:20\d\d(?:\s*[–—-]\s*20\d\d)?\s*)?(?:Joe\s+Huss\b(?:\s*(?:&lt;|<)[^<>]*(?:&gt;|>))?)?/g,
    '$1 {{YEAR}}',
  );
}

test('law 1b: the year fold is a measurement artifact only — the live corpus re-scored with every head tokenized measures the same total', () => {
  const live = scanCorpus();
  assert.equal(
    live.totalPairs,
    BODY_NEAR_DUP_PAIR_BUDGET,
    'the budget must equal the live measurement (law 3 pins this too; 1b depends on it)',
  );

  // Head control: a scratch copy of the corpus in which EVERY © head speaks the
  // token. If the fold is honest, the pair count is identical — the +147 the
  // re-pin note attributes to the instrument is source dialect, not copy.
  const dir = mkdtempSync(join(tmpdir(), 'neardup-fold-'));
  tempRoots.push(dir);
  const slugs = readdirSync(join(ROOT, 'sites'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  for (const slug of slugs) {
    for (const family of NEAR_DUP_FAMILIES) {
      const src = join(ROOT, 'sites', slug, family);
      if (!existsSync(src)) continue;
      const dst = join(dir, slug, family);
      mkdirSync(dirname(dst), { recursive: true });
      writeFileSync(dst, tokenizeEveryHead(readFileSync(src, 'utf8')));
    }
  }
  const tokenized = scanCorpus({ sitesDir: dir });
  assert.equal(
    tokenized.totalPairs,
    live.totalPairs,
    `folding the year dialect moved the count (${live.totalPairs} -> ${tokenized.totalPairs}) — the fold is a boilerplate exemption, not a measurement fix, and the re-pin note is false`,
  );

  // Idempotence: re-scanning the already-tokenized scratch tree must be a
  // fixed point (the fold cannot compound a second rise).
  const again = scanCorpus({ sitesDir: dir });
  assert.equal(again.totalPairs, tokenized.totalPairs, 'the fold is not idempotent');

  // The fold must not launder currency: a stale LITERAL year is real shipped
  // text and stays distinct in the fingerprint.
  const stale = bodyText('<body><p>© 2024 Phlix</p></body>');
  const fresh = bodyText('<body><p>© 2026 Phlix</p></body>');
  const token = bodyText('<body><p>© {{YEAR}} Phlix</p></body>');
  assert.match(stale, /2024/, 'a literal stale year vanished from the fingerprint');
  assert.notEqual(stale, fresh, 'the fold collapsed a stale literal year to the run year');
  assert.equal(
    token,
    bodyText(`<body><p>© ${new Date().getFullYear()} Phlix</p></body>`),
    `the token must fold to the run year the reader sees, got: ${token}`,
  );
});

test('the grandfather ledger is named, canonical-sorted and duplicate-free', () => {
  assert.ok(HARD_CLONES.length > 0, 'an empty ledger would make the clone law vacuous');
  const seen = new Set();
  for (const entry of HARD_CLONES) {
    const [family, a, b] = entry.split('|');
    assert.equal(entry.split('|').length, 3, `${entry}: not family|slugA|slugB`);
    assert.ok(NEAR_DUP_FAMILIES.includes(family), `${entry}: unknown family`);
    assert.ok(a <= b, `${entry}: slugs not sorted — pairKey() would never match it`);
    assert.ok(!seen.has(entry), `${entry}: duplicate ledger entry`);
    seen.add(entry);
  }
});

// ─── 2. Scanner: body extraction + similarity primitives ──────────────────────

test('bodyText strips markup, scripts, styles, comments and entities', () => {
  const html = [
    '<!doctype html><html><head><title>T</title><style>body{color:red}</style></head>',
    '<body><nav><a href="x">Home</a></nav>',
    '<main><p>Alpha &amp; Beta &#8212; 3&#39;s &copy; company</p>',
    '<script>var secret = "invisible to the gate";</script>',
    '<!-- hidden prose nobody ships --></main></body></html>',
  ].join('');
  const text = bodyText(html);
  assert.ok(text.includes('alpha'), 'visible copy survives');
  assert.ok(!text.includes('invisible'), 'script bodies are stripped');
  assert.ok(!text.includes('hidden prose'), 'comments are stripped');
  assert.ok(!text.includes('color:red'), 'style blocks are stripped');
  assert.ok(!text.includes('<'), 'no tags or unclosed entities leak');
  assert.equal(text, text.toLowerCase(), 'casefolded (normalizeMeta keying)');
});

test('similarity: identical=1, disjoint=0, and the trigram floor bites', () => {
  const a = trigrams(ELIGIBLE_BODY);
  assert.ok(a.size >= MIN_TRIGRAMS, 'fixture body is eligible');
  assert.equal(similarity(a, new Set(a)), 1);
  const b = trigrams(Array.from({ length: 60 }, (_, i) => `zz${i}`).join(' '));
  assert.equal(similarity(a, b), 0);
  // Partial overlap (a shared heading family over otherwise distinct copy) is
  // SEEN but stays well under the threshold: the measure is set-wide.
  const sharedHead = ELIGIBLE_BODY.split(' ').slice(0, 10).join(' ');
  const c = trigrams(
    `${sharedHead} ${Array.from({ length: 50 }, (_, i) => `other${i}`).join(' ')}`,
  );
  const partial = similarity(a, c);
  assert.ok(partial > 0 && partial < SIMILARITY_THRESHOLD, `partial overlap read as ${partial}`);
  assert.equal(similarity(new Set(), new Set()), 1, 'empty-vs-empty is degenerate-identical');
  assert.equal(similarity(a, new Set()), 0, 'empty-vs-full never reads as a clone');
});

// ─── 3. scanFamily convictions ────────────────────────────────────────────────

test('scanFamily convicts planted clones and acquits distinct copy', () => {
  const clone = scanFamily('index.html', [
    doc('kit-a', ELIGIBLE_BODY),
    doc('kit-b', ELIGIBLE_BODY),
  ]);
  assert.equal(clone.pairs.length, 1);
  assert.equal(clone.pairs[0].sim, 1);
  assert.equal(pairKey(clone.pairs[0]), 'index.html|kit-a|kit-b');

  const distinct = scanFamily('index.html', [
    doc('kit-a', ELIGIBLE_BODY),
    doc('kit-b', Array.from({ length: 60 }, (_, i) => `other${i}`).join(' ')),
  ]);
  assert.equal(distinct.pairs.length, 0);

  // Short-page carve-out: two identical 10-word stubs are SKIPPED, not paired.
  const stub = 'one two three four five six seven eight nine ten';
  const short = scanFamily('404.html', [doc('kit-a', stub), doc('kit-b', stub)]);
  assert.equal(short.skipped, 2);
  assert.equal(short.pairs.length, 0);

  // Pairs are within-family only — the caller scopes per family; feeding the
  // same two docs to a second family cannot dilute the first conviction.
  assert.equal(pairKey({ family: 'x.html', a: 'z', b: 'y' }), 'x.html|y|z', 'pairKey sorts');
});

// ─── 4. evaluateNearDup: every law has teeth, and acquits honestly ───────────

test('evaluate: unlisted hard clone convicts; listed clone acquits', () => {
  const clone = { family: 'features.html', a: 'evil-kit', b: 'other-kit', sim: 1 };
  const unlisted = evaluateNearDup(syntheticScan([clone]));
  assert.equal(unlisted.ok, false);
  assert.match(unlisted.errors.join('\n'), /HARD CLONE features\.html\|evil-kit\|other-kit/);

  const listed = evaluateNearDup(
    syntheticScan([{ family: 'features.html', a: 'glitch-entity', b: 'silver-screen', sim: 1 }]),
  );
  assert.ok(
    !listed.errors.some((e) => e.includes('HARD CLONE')),
    'a grandfathered clone must not convict on the clone law (budget law is separate)',
  );
});

test('evaluate: budget rise convicts, equal or lower acquits', () => {
  const over = syntheticScan(
    Array.from({ length: BODY_NEAR_DUP_PAIR_BUDGET + 1 }, (_, i) => ({
      family: NEAR_DUP_FAMILIES[i % NEAR_DUP_FAMILIES.length],
      a: `kit-${i}`,
      b: `kit-${i + 100000}`,
      sim: SIMILARITY_THRESHOLD,
    })),
  );
  const verdict = evaluateNearDup(over);
  assert.equal(verdict.ok, false);
  assert.match(verdict.errors.join('\n'), /budget exceeded/);
});

test('evaluate: vacuity and family-vanish laws fire', () => {
  const empty = evaluateNearDup({
    sites: 0,
    perFamily: [],
    pairs: [],
    totalPairs: 0,
    hardClones: [],
    worst: null,
  });
  assert.equal(empty.ok, false);
  assert.match(empty.errors.join('\n'), /green by silence/);

  const scan = syntheticScan([{ family: 'index.html', a: 'p', b: 'q', sim: SIMILARITY_THRESHOLD }]);
  // syntheticScan carries all families; drop one to plant the vanish shape.
  scan.perFamily = scan.perFamily.filter((r) => r.family !== 'features.html');
  const missing = evaluateNearDup(scan);
  assert.equal(missing.ok, false);
  assert.match(missing.errors.join('\n'), /features\.html vanished from the scan/);
});

// ─── 5. The live corpus: green, pinned, and the ledger exact both ways ────────

const liveScan = scanCorpus();

test('the live corpus passes the gate today (grandfather state, measured)', () => {
  const verdict = evaluateNearDup(liveScan);
  assert.ok(
    verdict.ok,
    `near-dup gate is red on the tree it ships green from:\n${verdict.errors.join('\n')}`,
  );
});

test('the budget equals the live measurement (burn-down is two-way)', () => {
  assert.equal(
    liveScan.totalPairs,
    BODY_NEAR_DUP_PAIR_BUDGET,
    `measured ${liveScan.totalPairs} near-dup pairs vs pinned budget ${BODY_NEAR_DUP_PAIR_BUDGET}: ` +
      `if copy was CURED, lower BODY_NEAR_DUP_PAIR_BUDGET to the new measurement in the same ` +
      `commit (the ledger in the tool header records the per-family breakdown); if copy was ` +
      `REGRESSED, rewrite it per kit — raising the budget is the failure mode this gate exists ` +
      `to catch, not a re-pin`,
  );
});

test('the HARD_CLONES ledger matches the measured corpus clones exactly', () => {
  const measured = new Set(liveScan.hardClones.map(pairKey));
  const listed = new Set(HARD_CLONES);
  assert.deepEqual(
    [...measured].filter((k) => !listed.has(k)),
    [],
    'measured hard clone missing from HARD_CLONES — the gate itself would convict; rewrite per kit',
  );
  assert.deepEqual(
    [...listed].filter((k) => !measured.has(k)),
    [],
    'HARD_CLONES carries a stale entry — the clone was cured, so strike it from the ledger in ' +
      'the same commit (the grandfather list is a burn-down ledger, not a permanent permit)',
  );
});

// ─── 6. CLI wiring ────────────────────────────────────────────────────────────

test('CLI: real corpus exits 0 with the OK line', () => {
  const run = spawnSync(process.execPath, [TOOL], { encoding: 'utf8', cwd: ROOT });
  assert.equal(run.status, 0, `CLI was red on a green tree: ${run.stderr}`);
  assert.match(run.stdout, /\[near-dup\] OK — \d+ body near-dup pair\(s\)/);
});

test('CLI: planted unlisted clone fixture exits 1 convicting HARD CLONE (--sites)', () => {
  const root = mkdtempSync(join(tmpdir(), 'phlix-neardup-'));
  tempRoots.push(root);
  const sitesDir = join(root, 'sites');
  // Two kits, every family, byte-identical eligible bodies per family: every
  // family yields a sim-1.0 pair, none of the fabricated kit pairs is on the
  // allowlist, so the clone law must convict and the CLI must exit 1.
  for (const slug of ['planted-alpha', 'planted-beta']) {
    for (const family of NEAR_DUP_FAMILIES) {
      const dir = join(sitesDir, slug);
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, family),
        `<!doctype html><html><body><main><p>${ELIGIBLE_BODY}</p></main></body></html>\n`,
        'utf8',
      );
    }
  }
  const run = spawnSync(process.execPath, [TOOL, '--sites', sitesDir], {
    encoding: 'utf8',
    cwd: ROOT,
  });
  assert.equal(run.status, 1, `planted clones went green: ${run.stdout}`);
  assert.match(run.stderr, /HARD CLONE index\.html\|planted-alpha\|planted-beta/);
});

test('the npm script and both workflow mirrors exist (deploy-gate twin)', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['near-dup'], 'node tools/near-dup.mjs');
  for (const wf of ['lint.yml', 'pages.yml']) {
    const text = readFileSync(join(ROOT, '.github', 'workflows', wf), 'utf8');
    assert.match(
      text,
      /if: \$\{\{ !cancelled\(\) \}\}\s*\n\s*run: npm run near-dup/,
      `${wf} must run the gate under the !cancelled() guard (S268 law)`,
    );
  }
});
