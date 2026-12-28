// Guard: tools/fix-copy-consistency.mjs sits at a FIXED POINT on the committed
// tree, and the P16 install-HTTPS residual detector is never weaker than the
// P16 sweep it reports on.
//
// Run with `npm run test:unit`, i.e. `node --test "test/**/*.test.mjs"`.
// (review w20 L9 — REVIEW-w20L9website.md, Major; laws 6/7 extended on the
//  w17 L7 reopen, same register.)
//
// WHY THIS FILE EXISTS
// --------------------
// The TW-092 register's proof sentence "idempotence proven by re-application"
// did not measure at tip 4b088316: `node tools/fix-copy-consistency.mjs
// --dry-run` reported "httpsClaimsCured": 1 and a LIVE run rewrote
// sites/swiss-modernist/download.html, corrupting the honest opt-in sentence
//
//   Pass <code>--domain</code> and <code>--admin-email</code> to
//   provision HTTPS in the same run.
//
// into "...to provision plain HTTP with optional HTTPS via --domain and
// --admin-email in the same run." — the flags sold as the way to get plain
// HTTP. Mechanism: the infinitive rescue was the single-whitespace lookbehind
// (?<!to\s); Prettier had wrapped "to" to a line end, so a newline plus the
// indent sat between it and "provision" and silently defeated the guard —
// exactly the class the tool's own header doctrine warns about ("matching is
// whitespace-tolerant because Prettier owns wrapping"). Compounding it, the
// residual detector could not see the pending cure: its https-verb arm listed
// four s-forms while the sweep cured the wider five-verb body with optional
// s, so the tool printed httpsResiduals: [] while counting 1 curable claim —
// weaker than the cure BY CONSTRUCTION.
//
// The forward fix makes both P16 guards whitespace-tolerant and builds the
// sweep and the detector from ONE shared verb body. This file is the stability
// pin the review prescribed, in the repo's teeth idiom (floors against
// vacuity, planted offenders convict, honest shapes acquit). Every law is
// labelled REGRESSION (red against the pre-fix tool) or CONTROL (green both
// sides, guarding the fix against over-blocking) exactly as
// test/copyright.test.mjs labels its characterization cases.
//
//   LAW 1 (tip fixed point) — REGRESSION. A --dry-run over the committed tree
//        must report ZERO on every mutating counter (every pass that changes
//        text increments one of them, so zero counters == zero writes) and an
//        empty httpsResiduals list, with a non-vacuity floor on filesScanned.
//        This is the reviewer's "dry-run-at-tip must print 0/0/[]", widened to
//        the whole fixed-point property.
//   LAW 2 (write-path fixed point) — REGRESSION. The tool's own input set,
//        re-globbed identically and cross-checked against filesScanned, is
//        copied to scratch and the tool is run LIVE over the copy: every file
//        must be byte-identical afterwards. The direct re-application proof
//        the register claimed but never measured at tip.
//   LAW 3 (wrap tolerance — the defect class) — REGRESSION. In a synthetic
//        tree, the Prettier-wrapped honest shapes ("to\n␣␣␣␣provision HTTPS"
//        and "optional HTTPS proxy\n␣␣␣with Let's Encrypt") must count zero
//        sweep matches and zero residuals, and the committed swiss-modernist
//        sentence itself is pinned byte-exact so the plant cannot rot away
//        from what it models.
//   LAW 4 (the sweep keeps its teeth) — CONTROL. Ten false claims, one per
//        verb form of the shared body (base and third-person provide/
//        provision/set up/configure/wire), must all be counted, then cured to
//        the canonical opt-in text by a live run, then stay cured. Widening
//        the lookbehinds must not have blinded the sweep.
//   LAW 5 (the residual wire is live) — CONTROL. A port clause no sweep may
//        touch ("on :80 / :9443") must convict the detector's port arm while
//        the sweep counts it zero, and the chip cure must clear its own arm:
//        the report is never decorative and never overreaches.
//   LAW 6 (one well — structural anti-regrowth) — REGRESSION. The tool's
//        source must build BOTH the sweep verb regex and the detector arm
//        from the shared HTTPS_VERB_BODY constant (referenced by both
//        constructions), and the two literals this cure deleted must never
//        regrow: the bare single-whitespace (?<!to\s) guard and the detector's
//        four-arm s-forms-only list.
//   LAW 7 (the w17 L7 shape families — reopen regression) — REGRESSION. The
//        ten survivors of the first re-cure — enumeration and adjective shapes
//        ("with automatic HTTPS via Let's Encrypt", "fully running/configured
//        … with HTTPS, X, and Y", ", HTTPS, and", ", HTTPS.", "HTTPS,
//        database, and systemd service … handled automatically") — must each
//        be counted, cured to the pinned post-cure grammar, and stay cured;
//        the adjudicated-honest guide copy ("fully installed, HTTPS-ready",
//        "including HTTPS provisioning", "to a running server with HTTPS")
//        must acquit both sweep and wire; and copy the narrow sweeps cannot
//        safely re-join (a 4+ item list, a non-systemd enumeration ending
//        "handled automatically") must be left untouched yet NAMED by the
//        https-fully / https-handled-wire arms — law 5's wire idiom.
//   LAW 7 EXTENDED (w17 L7 round 3 — RE-REVIEW-w17L7website.md): three further
//        survivors the re-cure vocabulary still could not see — the
//        enumeration-TAIL scheme claim ("…systemd service, and HTTPS in a
//        single command", no verb, no comma-item shape), the keyword-FREE
//        cert-provisioning claim ("…provisions Let's Encrypt certificate via
//        HAProxy", a sentence containing no HTTPS token at all, dodging every
//        HTTPS-keyed family), and cure-1's own doubled-optin splice artifact —
//        join the plants: the tail/cert shapes are report-only wires, the
//        doubled optin ships as one well collapsed by the sweep. The wires
//        carry sentence-scoped flag acquittal guards: conditional copy naming
//        --domain/--admin-email/--tls anywhere in its own sentence must stay
//        silent on BOTH sides of the claim, and the sentence-initial capital
//        infinitive "To provision HTTPS in the same run" (the loading-screen
//        block cure-1 mis-rewrote) must acquit sweep and detector alike.
//   LAW 8 (P17 identity-provider roster — WEB-12, round-2026-11-11 WEB-S2) —
//        REGRESSION. The auth body names GitHub sign-in beside OIDC, LDAP,
//        and passkeys (phlix-server src/Plugins/Github/GithubOAuthProvider.php)
//        in the SSOT, and the swap keeps its teeth: a Prettier-wrapped plant of
//        the pre-fix list is counted once, cured to the GitHub form by a live
//        run, and stays cured; the SSOT tail block moves with the mirrors.
//   LAW 12 (P22 ld+json normalization — website-028, S-web-027) — REGRESSION.
//        Every shipped SoftwareApplication JSON-LD node speaks the
//        shared/content.json meta.description (the "(beta)" fact included) and
//        the one SPDX license canon tools/build.mjs folds the dist onto; the
//        arm keeps its teeth on planted drift (divergent description, four
//        license spellings, a license-less node, an @graph-nested node, a
//        non-app node carrying a license), reports an unparseable block without
//        rewriting it, and a re-run is a no-op.
//   LAW 13 (P23 footer attribution SSOT — website-033, S-web-032) — REGRESSION.
//        ONE attribution template corpus-wide: every shipped copyright head
//        speaks `© {{YEAR}} Phlix` — zero literal-year heads (the January
//        time-bomb the finding measured at 1,105 files), zero personal
//        `Joe Huss` heads, zero maintainer emails on the HTML surface outside
//        the @copyright source-header class, and zero `email` keys in any
//        shipped JSON-LD block (the contactPoint scraper surface the owner
//        ruling replaced with the GitHub/disclosure routes). The arms keep
//        their teeth on planted drift (a personal head carrying the entity
//        email, a bare personal head, a year range, a literal-year project
//        head), the contact wire convicts a planted mailto by name without
//        rewriting it, and a re-run is a no-op. The @copyright header is a
//        CONTROL: header copy survives a live sweep byte-identical and silent
//        on both counters — the carve is never accidental inertness.
//
// STATED BOUNDARIES (disclosed, not hidden): law 1 proves zero-COUNTER
// stability; laws 2/4 prove zero-WRITE stability on copies. A counter that
// fires yet writes nothing is impossible by construction (every replacement
// increments its counter), but a future pass that mutates WITHOUT counting
// would evade law 1 and be caught by law 2 — the two pins are deliberately
// independent. The synthetic trees carry no kit slug from COST_KITS and no
// roster/British carriers, so no other sweep can inflate the expectations.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { globSync } from 'glob';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TOOL = join(ROOT, 'tools', 'fix-copy-consistency.mjs');

// Mirrors the tool's own file list EXACTLY (tools/fix-copy-consistency.mjs,
// the `let files = [...]` block) plus the tail-block carrier shared/
// content.json that lives outside the glob. Law 2 cross-checks this mirror
// against the tool's own filesScanned before trusting it.
const TOOL_GLOBS = [
  ...globSync('sites/**/*.html', { ignore: 'sites/*/reviews/**', cwd: ROOT }),
  ...globSync('sites/**/*.js', { cwd: ROOT }),
  ...globSync('brand-kits/*.js', { cwd: ROOT }),
  'brand_kit_schema.js',
  'index.html',
];
const TOOL_INPUTS = [...TOOL_GLOBS, 'shared/content.json'];

// Every JSON field whose non-zero value means a live run WOULD rewrite text.
// The miss/inventory lists (securityMisses, costCarrierMisses, britRosterNoMatch,
// releasesMisses, mobileCtaMisses, httpsResiduals) are report-shaped: misses
// may legitimately sit non-empty by the tool's report-never-invent law, so
// only httpsResiduals (an empty-by-construction promise, the card's own words
// "residual shapes are reported, never silently left") is pinned here too.
const MUTATING_COUNTERS = [
  'orthography',
  'oxfordComma',
  'titleSeparators',
  'securityLiInserted',
  'revoicedSwaps',
  'phrasesSwapped',
  'extendedSwaps',
  'rosterSwaps',
  'nearRosterSwaps',
  'nativesSwaps',
  'releasesPInserted',
  'costFooterAppends',
  'costKitJsAppends',
  'britRosterCures',
  'mobileCtaInserted',
  'secretKeyCured',
  'clipboardCured',
  'httpsClaimsCured',
  'httpsPortsCured',
  'idpRosterSwaps',
  'installRefPinned',
  'unattendedRevoiced',
  'installChecksumInserted',
  // P20 (website-010, S-web-009): the verify-above-run move arm — non-zero
  // means a live run would still relocate a checksum paragraph.
  'installVerifyMoved',
  // P21 (website-035, S-web-034): the rolling-release digest stamp — non-zero
  // means a live run would still insert a digest paragraph.
  'releaseDigestsInserted',
  // P22 (website-028, S-web-027): the ld+json normalization arm — non-zero
  // means a live run would still rewrite a JSON-LD description or license.
  'ldJsonCured',
  // P23 (website-033, S-web-032): the footer attribution SSOT arms — non-zero
  // means a live run would still re-cast a footer head (personal attribution
  // or a rotting literal year).
  'footerAttribution',
  'footerYearTokens',
];

function runTool(cwd, extraArgs) {
  const r = spawnSync(process.execPath, [TOOL, ...(extraArgs ?? [])], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  assert.equal(r.status, 0, `tool exited ${r.status} in ${cwd}: ${r.stderr}`);
  return JSON.parse(r.stdout);
}

function scratchTree() {
  const dir = mkdtempSync(join(tmpdir(), 'w20L9ff-synth-'));
  mkdirSync(join(dir, 'sites', 'synth'), { recursive: true });
  mkdirSync(join(dir, 'brand-kits'), { recursive: true });
  mkdirSync(join(dir, 'shared'), { recursive: true });
  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><html><body><p>synthetic</p></body></html>\n',
  );
  writeFileSync(join(dir, 'brand_kit_schema.js'), '// synthetic\n');
  writeFileSync(join(dir, 'brand-kits', 'synth.js'), '// synthetic\n');
  writeFileSync(join(dir, 'shared', 'content.json'), '{}\n');
  return dir;
}

function hashTree(dir, rels) {
  const map = new Map();
  for (const rel of rels) {
    map.set(
      rel,
      createHash('md5')
        .update(readFileSync(join(dir, rel)))
        .digest('hex'),
    );
  }
  return map;
}

// ── LAW 1 ─────────────────────────────────────────────────────────────────────
test('law 1: the committed tree is the sweep tool`s fixed point (dry-run prints zeros)', () => {
  const report = runTool(ROOT, ['--dry-run']);
  assert.equal(report.dryRun, true, 'the tool ignored --dry-run');
  assert.ok(
    report.filesScanned >= 1400,
    `filesScanned ${report.filesScanned} below the 1400 floor (measured 1507 at the w20 L9 tip) — the sweep perimeter collapsed`,
  );
  const offenders = MUTATING_COUNTERS.filter((k) => {
    assert.ok(
      k in report,
      `counter ${k} vanished from the tool report — the JSON shape moved; re-derive this law`,
    );
    return report[k] !== 0;
  });
  assert.deepEqual(
    offenders,
    [],
    `committed tree is NOT tool-stable: ${offenders.map((k) => `${k}=${report[k]}`).join(', ')} would be rewritten by a live run`,
  );
  assert.deepEqual(
    report.httpsResiduals,
    [],
    `httpsResiduals must be empty at a stable tip, got ${JSON.stringify(report.httpsResiduals)}`,
  );
});

// ── LAW 2 ─────────────────────────────────────────────────────────────────────
test('law 2: a LIVE run over a byte-copy of the whole swept input set writes nothing', () => {
  const report = runTool(ROOT, ['--dry-run']);
  assert.equal(
    TOOL_GLOBS.length,
    report.filesScanned,
    'this test`s input mirror no longer matches the tool`s file list (re-glob both sides identically or law 2 goes blind)',
  );
  const dir = scratchTree();
  try {
    for (const rel of TOOL_GLOBS) {
      const target = join(dir, rel);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(ROOT, rel), target);
    }
    const before = hashTree(dir, TOOL_INPUTS);
    const live = runTool(dir);
    assert.equal(live.dryRun, false, 'the tool force-dry-ran in live mode');
    const after = hashTree(dir, TOOL_INPUTS);
    const moved = TOOL_INPUTS.filter((rel) => before.get(rel) !== after.get(rel));
    assert.deepEqual(
      moved,
      [],
      `live sweep rewrote ${moved.length} file(s) of the committed tree (${moved.slice(0, 5).join(', ')}) — the tool is not idempotent at tip`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

// ── LAW 3 ─────────────────────────────────────────────────────────────────────
test('law 3: Prettier-wrapped honest opt-in shapes acquit the sweep and the detector (the defect class)', () => {
  // The committed sentence, byte-pinned so the plants below stay faithful to
  // what the tip actually ships.
  const swiss = readFileSync(join(ROOT, 'sites', 'swiss-modernist', 'download.html'), 'utf8');
  assert.ok(
    swiss.includes(
      'Pass <code>--domain</code> and <code>--admin-email</code> to\n            provision HTTPS in the same run.',
    ),
    'the swiss-modernist sentence the review convicted (wrapped "to provision HTTPS") moved — re-derive the plant below',
  );
  // Round 3: the loading-screen "Provision HTTPS" block restored to the honest
  // capital-infinitive sentence cure-1's case-sensitive lookbehind mis-rewrote.
  // Byte-pinned the same way the swiss sentence is, so the plant below cannot
  // rot away from what it models.
  const loading = readFileSync(join(ROOT, 'sites', 'loading-screen', 'download.html'), 'utf8');
  assert.ok(
    loading.includes('<h3>Provision HTTPS</h3>'),
    'the loading-screen "Provision HTTPS" block moved — re-derive the capital-infinitive plant below',
  );
  assert.ok(
    /To\s+provision\s+HTTPS\s+in\s+the\s+same\s+run:/.test(loading),
    'the loading-screen sentence is NOT the restored honest "To provision HTTPS in the same run:" — the capital infinitive was re-mangled',
  );

  const dir = scratchTree();
  try {
    writeFileSync(
      join(dir, 'sites', 'synth', 'wrapped-honest.html'),
      [
        '<!doctype html><html><body>',
        // The exact tip shape: "to" wrapped to the line end, 12-space indent.
        '<p class="code-caption">Pass <code>--domain</code> and <code>--admin-email</code> to',
        '            provision HTTPS in the same run.</p>',
        // The same wrap class on the proxy lookbehind: "proxy" wrapped away
        // from "with Let's Encrypt".
        '<p>The kit offers an optional HTTPS proxy',
        "   with Let's Encrypt only when you add the flags.</p>",
        // Unwrapped controls (case law predates this cure): the infinitive and
        // the proxy tail must ALSO acquit — a fix that over-blocks would pass
        // the plants above for the wrong reason.
        '<p>Pass both flags to provision HTTPS in the same run.</p>',
        "<p>Plain HTTP first; the box can run an optional HTTPS proxy with Let's Encrypt.</p>",
        // Round 3 (the loading-screen defect): sentence-initial CAPITAL "To"
        // infinitive — the case-sensitive guard (?<!to\s*) did not exempt it
        // and cure-1 rewrote the honest instructional line. Must acquit.
        '<h3>Provision HTTPS</h3>',
        '<p>To provision HTTPS in the same run:</p>',
        '</body></html>\n',
      ].join('\n'),
    );
    const report = runTool(dir, ['--dry-run']);
    assert.equal(
      report.httpsClaimsCured,
      0,
      `wrapped honest copy re-cured (httpsClaimsCured=${report.httpsClaimsCured}) — the whitespace-tolerant guards regressed`,
    );
    assert.equal(report.httpsPortsCured, 0, 'port sweeps fired on honest copy');
    assert.deepEqual(report.httpsResiduals, [], 'the detector convicted honest copy');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

// ── LAW 4 ─────────────────────────────────────────────────────────────────────
const FALSE_CLAIMS = [
  'These scripts provide HTTPS by default.',
  'The installer provides HTTPS out of the box.',
  'These runs provision HTTPS automatically.',
  'The panel provisions HTTPS for you.',
  'They set up HTTPS on the box.',
  'The wizard sets up HTTPS at runtime.',
  'Some admins configure HTTPS manually.',
  'The script configures HTTPS silently.',
  'Many guides wire HTTPS into the stack.',
  'The kit wires HTTPS in.',
];

test('law 4: every verb form of the shared body is counted, cured, and stays cured (teeth control)', () => {
  const dir = scratchTree();
  try {
    const file = join(dir, 'sites', 'synth', 'false-claims.html');
    writeFileSync(
      file,
      '<!doctype html><html><body>' +
        FALSE_CLAIMS.map((s) => `<p>${s}</p>`).join('\n') +
        '</body></html>\n',
    );
    const dry = runTool(dir, ['--dry-run']);
    assert.equal(
      dry.httpsClaimsCured,
      FALSE_CLAIMS.length,
      `expected exactly ${FALSE_CLAIMS.length} curable claims in the plant matrix, got ${dry.httpsClaimsCured} — the sweep went shape-blind on some verb form`,
    );
    const live = runTool(dir);
    assert.equal(live.httpsClaimsCured, FALSE_CLAIMS.length, 'live count drifted from dry count');
    const cured = readFileSync(file, 'utf8');
    const adjacency = /(?:provides?|provisions?|sets?\s+up|configures?|wires?)\s+(?:an?\s+)?HTTPS/g;
    assert.equal(
      (cured.match(adjacency) ?? []).length,
      0,
      'a verb+HTTPS adjacency survived the LIVE sweep',
    );
    assert.equal(
      (cured.match(/plain HTTP with optional HTTPS via --domain and --admin-email/g) ?? []).length,
      FALSE_CLAIMS.length,
      'the canonical opt-in replacement did not land once per planted claim',
    );
    const again = runTool(dir, ['--dry-run']);
    assert.equal(
      again.httpsClaimsCured,
      0,
      'the cured text re-matched its own cure (idempotence broken)',
    );
    assert.equal(again.httpsPortsCured, 0, 'cured text trips a port sweep');
    assert.deepEqual(again.httpsResiduals, [], 'the cured tree still reports residuals');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

// ── LAW 5 ─────────────────────────────────────────────────────────────────────
test('law 5: the residual detector is a live wire — the port arm convicts what no sweep touches', () => {
  const dir = scratchTree();
  try {
    writeFileSync(
      join(dir, 'sites', 'synth', 'residuals.html'),
      [
        '<!doctype html><html><body>',
        '<p>The page sits behind HAProxy on :80 / :9443 for legacy gadgets.</p>',
        '<p>Chip (behind HAProxy :80 / :443) renders in the hero.</p>',
        '</body></html>\n',
      ].join('\n'),
    );
    const dry = runTool(dir, ['--dry-run']);
    // The chip IS a swept shape: one ports cure, and its own residual arm is
    // silent post-cure. The :80 / :9443 clause matches no sweep (the sweep
    // demands :443) yet the detector must name it — reported, never silently
    // left.
    assert.equal(dry.httpsPortsCured, 1, 'the chip shape must be swept exactly once');
    assert.deepEqual(
      dry.httpsResiduals,
      ['sites/synth/residuals.html: port'],
      `detector must report the uncured port clause once, got ${JSON.stringify(dry.httpsResiduals)}`,
    );
    const live = runTool(dir);
    assert.equal(live.httpsPortsCured, 1, 'live port count drifted from dry count');
    const after = runTool(dir, ['--dry-run']);
    assert.equal(after.httpsPortsCured, 0, 'the chip cure is not idempotent');
    assert.deepEqual(
      after.httpsResiduals,
      ['sites/synth/residuals.html: port'],
      'the port residual must survive (the tool reports it, it does not invent a cure)',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

// ── LAW 6 ─────────────────────────────────────────────────────────────────────
test('law 6: sweep and detector share one verb body; the single-whitespace guards never regrow', () => {
  const src = readFileSync(TOOL, 'utf8');
  // Count references in CODE only — docblocks may (and do) name the shared
  // constants in prose; a comment must never be able to satisfy the well.
  const code = src
    .split('\n')
    .filter((l) => !/^\s*(?:\/\/|\*|\/\*)/.test(l))
    .join('\n');
  assert.ok(
    /^const HTTPS_VERB_BODY = /m.test(src),
    'the shared verb-body constant vanished — the detector can go weaker than the sweep again',
  );
  for (const [name, uses] of [
    ['HTTPS_VERB_BODY', 2],
    ['HTTPS_TO_GUARD', 3],
    ['HTTPS_PROXY_GUARD', 2],
    ['HTTPS_ADJ_SHAPE', 2],
    ['HTTPS_FULLY_LEAD', 2],
    ['HTTPS_ENUM_MID_SHAPE', 2],
    ['HTTPS_ENUM_END_SHAPE', 2],
    ['HTTPS_HEAD_AUTO_SHAPE', 1],
    ['HTTPS_HANDLED_WIRE', 1],
    // Round 3 (RE-REVIEW-w17L7website.md): the tail-enum and cert wires each
    // ride on the shared sentence flag-acquittal guards (one well again), and
    // the doubled-optin shape feeds both a sweep arm and a residual arm.
    ['HTTPS_FLAG_HINT', 2],
    ['HTTPS_SENTENCE_NO_FLAGS_BEFORE', 2],
    ['HTTPS_SENTENCE_NO_FLAGS_AFTER', 2],
    ['HTTPS_TAIL_ENUM_WIRE', 1],
    ['HTTPS_CERT_SHAPE', 1],
    ['HTTPS_CERT_WIRE', 1],
    ['HTTPS_OPTIN_DUP_SHAPE', 2],
  ]) {
    assert.equal(
      (code.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []).length,
      uses + 1,
      `${name} must appear exactly once as the definition plus ${uses} consuming constructions in code — the sweep/detector well was bypassed`,
    );
  }
  // Split-literal ban, the estate anti-regrowth idiom: the exact byte
  // sequences the cure deleted must not reappear anywhere in the tool.
  assert.ok(
    !src.includes(String.raw`(?<!to\s)`),
    'the single-whitespace infinitive guard regrew — the wrapped "to provision HTTPS" class reopens',
  );
  assert.ok(
    !src.includes(String.raw`optional\s+HTTPS\s+proxy\s)(`),
    'the single-whitespace proxy guard regrew',
  );
  assert.ok(
    !src.includes(String.raw`provides|provisions|sets\s+up|configures`),
    'the s-forms-only detector verb list regrew — the detector goes blind to base-form claims again',
  );
  assert.ok(
    !src.includes(String.raw`(?:fully\s+)?(?:running`),
    'the optional-"fully" lead regrew — the honest guide-scope shape (pastel "to a running server with HTTPS") would re-convict and law 1 would go red at tip',
  );
});

// ── LAW 7 ─────────────────────────────────────────────────────────────────────
// The w17 L7 reopen: the review proved ten false default-HTTPS occurrences
// survived the first sweep because they ride enumeration/adjective shapes the
// verb-tail vocabulary never covered. Each plant below mirrors one survivor
// byte-faithfully; the expected strings are the LIVE cure output the card
// shipped at sites/*/download.html + index.html (grammar pinned, not grepped).
const SHAPE_FALSE_CLAIMS = [
  // adjective family (bollywood-dreams meta, holographic-future og meta)
  [
    "<p>Runs with automatic HTTPS via Let's Encrypt out of the box.</p>",
    '<p>Runs with optional HTTPS via --domain and --admin-email out of the box.</p>',
  ],
  [
    '<meta name="description" content="Phlix on your box: database, systemd service, and auto-provisioned HTTPS via Let\'s Encrypt.">',
    '<meta name="description" content="Phlix on your box: database, systemd service, and optional HTTPS via --domain and --admin-email.">',
  ],
  // "fully" list family (autumn-harvest index, leaderboard-elite index)
  [
    '<p>One line gets you a fully running server with HTTPS, a database, and a systemd service.</p>',
    '<p>One line gets you a fully running server with a database and a systemd service.</p>',
  ],
  [
    '<p>One command gets you a fully configured media server with HTTPS, DLNA, and everything you need to start streaming.</p>',
    '<p>One command gets you a fully configured media server with DLNA and everything you need to start streaming.</p>',
  ],
  // enumeration families (autumn-harvest download metas x3; cybernetic-surge lead)
  [
    '<meta name="description" content="Free downloads for Phlix Media Server. Requirements: PHP 8.3+, MySQL, FFmpeg, HTTPS, and systemd — all at once.">',
    '<meta name="description" content="Free downloads for Phlix Media Server. Requirements: PHP 8.3+, MySQL, FFmpeg, and systemd — all at once.">',
  ],
  [
    '<p>The installer handles everything else — system packages, database, service, HTTPS.</p>',
    '<p>The installer handles everything else — system packages, database, service.</p>',
  ],
  // head-enumeration family (mid-century-modern download x2, both wordings)
  [
    '<p>Run one command. HTTPS, database, and systemd service are all handled automatically.</p>',
    '<p>Run one command. Database and systemd service are handled automatically.</p>',
  ],
  [
    '<p>One command. HTTPS, database, and systemd service handled automatically.</p>',
    '<p>One command. Database and systemd service are handled automatically.</p>',
  ],
  // round 3: cure-1's own splice artifact — the opt-in phrase doubled verbatim
  // in one sentence (leaderboard-elite download.html, written by the first
  // sweep's sequential cert-tail + verb arms). The dedup well collapses it.
  [
    '<p>Installs system packages, creates database, sets up systemd service, and configures plain HTTP with optional HTTPS via --domain and --admin-email with optional HTTPS via --domain and --admin-email.</p>',
    '<p>Installs system packages, creates database, sets up systemd service, and configures plain HTTP with optional HTTPS via --domain and --admin-email.</p>',
  ],
];

const SHAPE_HONEST_ACQUITTALS = [
  // desert-mirage index :365 (reviewer-adjudicated honest)
  '<p>One command gets you a fully installed, HTTPS-ready media server on any fresh Ubuntu box.</p>',
  // solarpunk-eden docs :120 (guide scope, reviewer-adjudicated honest)
  '<p>The Ubuntu and Debian install guide — including HTTPS provisioning, database setup, and reverse proxy notes.</p>',
  // pastel-dreamscape docs :199 (guide scope the narrow "fully" lead exists to acquit)
  '<p>Step-by-step install on Ubuntu or Debian — from a fresh host to a running server with HTTPS.</p>',
  // round 3: honest cert copy the sentence-scoped flag guards exist to spare —
  // the wilderness-trail infinitive, and both flag-position conditional shapes
  // (flags BEFORE the claim exercise the lookbehind, flags AFTER the lookahead).
  "<p>Adds <code>--domain</code> and <code>--admin-email</code> to provision a Let's Encrypt certificate in the same run.</p>",
  "<p>When you pass --domain and --admin-email, the installer provisions a Let's Encrypt certificate via HAProxy.</p>",
  "<p>The installer provisions a Let's Encrypt certificate in the same run when you add --domain and --admin-email.</p>",
];

const SHAPE_WIRE_CONVICTIONS = [
  // copy a safe narrow sweep cannot re-join: 4-item list. The https-fully arm
  // (lead + "HTTPS") outgrows the sweep and must name it — law 5 port idiom.
  '<p>One line gets you a fully running server with HTTPS, plugins, themes, docs, and remote access.</p>',
  // "handled automatically" on a NON-systemd enumeration: the narrow head-arm
  // is database-specific on purpose; the handled-wire catches the claim class.
  '<p>Run the setup. HTTPS, transcoding, and remote access are handled automatically.</p>',
  // round 3 survivor 1 (thunder-strike docs.html, byte-faithful incl. the
  // Prettier wrap): enumeration-TAIL scheme claim — HTTPS joins the list with
  // bare "and", no comma-item shape, no verb, no LE tail. No sweep may safely
  // re-join an arbitrary list, so the wire names it.
  '<p>One-line install on Ubuntu/Debian. System packages, database, systemd service, and\n                HTTPS in a single command.</p>',
  // round 3 survivor 2 (desert-mirage download.html, byte-faithful): cert
  // claim with NO HTTPS token anywhere in the sentence — every HTTPS-keyed
  // family was structurally blind to it. Flags absent from the sentence span,
  // so the cert wire convicts.
  "<p>Installs system packages, creates database, sets up systemd service, provisions Let's\n            Encrypt certificate via HAProxy.</p>",
];

test('law 7: the w17 L7 enum/adjective families cure to pinned grammar, honest guide copy acquits, and outgrowing shapes convict the wire (reopen regression)', () => {
  const dir = scratchTree();
  try {
    const falseFile = join(dir, 'sites', 'synth', 'shape-claims.html');
    writeFileSync(
      falseFile,
      '<!doctype html><html><body>\n' +
        SHAPE_FALSE_CLAIMS.map(([planted]) => planted).join('\n') +
        '\n</body></html>\n',
    );
    const dry = runTool(dir, ['--dry-run']);
    assert.equal(
      dry.httpsClaimsCured,
      SHAPE_FALSE_CLAIMS.length,
      `expected exactly ${SHAPE_FALSE_CLAIMS.length} curable shape claims, got ${dry.httpsClaimsCured} — a survivor family went shape-blind again`,
    );
    assert.deepEqual(
      dry.httpsResiduals,
      [],
      'a curable shape reached the residual wire (arms must run on swept text)',
    );
    const live = runTool(dir);
    assert.equal(
      live.httpsClaimsCured,
      SHAPE_FALSE_CLAIMS.length,
      'live shape count drifted from dry count',
    );
    const cured = readFileSync(falseFile, 'utf8');
    for (const [, expected] of SHAPE_FALSE_CLAIMS) {
      assert.ok(
        cured.includes(expected),
        `the live sweep did not land pinned grammar: ${expected}`,
      );
    }
    const again = runTool(dir, ['--dry-run']);
    assert.equal(
      again.httpsClaimsCured,
      0,
      'a cured shape re-matched its own cure (idempotence broken)',
    );
    assert.deepEqual(again.httpsResiduals, [], 'post-cure text still reports residuals');

    const honestFile = join(dir, 'sites', 'synth', 'honest-guide.html');
    writeFileSync(
      honestFile,
      '<!doctype html><html><body>\n' + SHAPE_HONEST_ACQUITTALS.join('\n') + '\n</body></html>\n',
    );
    const honest = runTool(dir, ['--dry-run']);
    assert.equal(
      honest.httpsClaimsCured,
      0,
      'the sweeps over-reached into adjudicated-honest guide copy',
    );
    assert.deepEqual(honest.httpsResiduals, [], 'the wire convicted adjudicated-honest guide copy');

    const wireFile = join(dir, 'sites', 'synth', 'wire-convictions.html');
    writeFileSync(
      wireFile,
      '<!doctype html><html><body>\n' + SHAPE_WIRE_CONVICTIONS.join('\n') + '\n</body></html>\n',
    );
    const wire = runTool(dir, ['--dry-run']);
    assert.equal(
      wire.httpsClaimsCured,
      0,
      'a narrow sweep touched copy it cannot safely re-join — over-reach is the pastel over-block class',
    );
    assert.deepEqual(
      wire.httpsResiduals,
      [
        'sites/synth/wire-convictions.html: https-fully, https-handled-wire, https-tail-enum, https-cert',
      ],
      `the wire arms must name every outgrowing shape incl. the round-3 tail-enum/cert survivors, got ${JSON.stringify(wire.httpsResiduals)}`,
    );
    const before = hashTree(dir, ['sites/synth/wire-convictions.html']);
    const live2 = runTool(dir);
    assert.equal(live2.httpsClaimsCured, 0, 'the live run cured wire-only copy');
    const after = hashTree(dir, ['sites/synth/wire-convictions.html']);
    assert.equal(
      before.get('sites/synth/wire-convictions.html'),
      after.get('sites/synth/wire-convictions.html'),
      'the live run rewrote report-only wire copy — the detector is never a hidden second sweeper',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

// ── LAW 8 ─────────────────────────────────────────────────────────────────────
test('law 8: the auth identity-provider list names GitHub in the SSOT and the P17 swap keeps its teeth', () => {
  const content = JSON.parse(readFileSync(join(ROOT, 'shared', 'content.json'), 'utf8'));
  const auth = content.features.find((x) => x.id === 'auth');
  assert.ok(auth, 'the auth feature vanished from shared/content.json — re-derive this law');
  assert.ok(
    auth.body.includes(
      'Bring your existing identity too: OIDC, LDAP, GitHub, and passkeys all work',
    ),
    `the SSOT auth body must name GitHub sign-in beside OIDC/LDAP/passkeys, got: ${auth.body}`,
  );
  const dir = scratchTree();
  try {
    const rel = 'sites/synth/features.html';
    writeFileSync(
      join(dir, rel),
      '<!doctype html><html><body><p>Bring your existing identity too: OIDC,\n      LDAP, and passkeys all work.</p></body></html>\n',
    );
    writeFileSync(
      join(dir, 'shared', 'content.json'),
      JSON.stringify({
        body: 'Bring your existing identity too: OIDC, LDAP, and passkeys all work.',
      }) + '\n',
    );
    const dry = runTool(dir, ['--dry-run']);
    assert.equal(
      dry.idpRosterSwaps,
      2,
      'the wrapped plant and the SSOT carrier must each be counted once',
    );
    const live = runTool(dir);
    assert.equal(live.idpRosterSwaps, 2, 'live identity-roster count drifted from dry count');
    for (const f of [rel, 'shared/content.json']) {
      assert.ok(
        readFileSync(join(dir, f), 'utf8').includes('OIDC, LDAP, GitHub, and passkeys'),
        `${f} was not cured to the GitHub form`,
      );
    }
    const again = runTool(dir, ['--dry-run']);
    assert.equal(again.idpRosterSwaps, 0, 'the identity-roster cure is not idempotent');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

// ── LAW 9 ─────────────────────────────────────────────────────────────────────
test('law 9: the P18 install pin/voice/checksum passes keep their teeth and the SSOT is pinned', () => {
  const content = JSON.parse(readFileSync(join(ROOT, 'shared', 'content.json'), 'utf8'));
  assert.equal(
    content.install.primary.command,
    'curl -fsSL https://raw.githubusercontent.com/detain/phlix-server/v1.2.3/scripts/install.sh | sudo bash',
    `the install SSOT must fetch a pinned tag, never master — got: ${content.install.primary.command}`,
  );
  assert.equal(content.install.primary.pinned_ref, 'v1.2.3', 'the SSOT must name its pin');
  assert.equal(
    content.install.primary.sha256,
    '0fa7962f3cb87b1c0179e8ff85f84c7e174b8e334423b9bdd1944cd90056348c',
    'the SSOT must publish the SHA-256 of the script at the pinned ref',
  );
  assert.ok(
    !content.install.primary.notes.includes('fully unattended') &&
      !content.install.primary.notes.includes('only when you pass'),
    'the notes must not advertise piping as fully-unattended, nor as an opt-in-only mode — the pinned installer auto-detects a TTY',
  );
  assert.ok(
    content.install.primary.notes.includes(
      'runs unattended when piped or given -y — check the download against the SHA-256 above first',
    ),
    'the notes must carry the ratified behavior-true unattended clause',
  );
  assert.ok(
    !content.install.with_https.command.includes('/master/'),
    'the with_https variant must be pinned too — one moving ref is enough supply risk',
  );
  const dir = scratchTree();
  try {
    const rel = 'sites/synth/install.html';
    writeFileSync(
      join(dir, rel),
      '<!doctype html><html><head><meta name="description" content="Install Phlix Server. One command, fully unattended."/></head><body>' +
        '<pre class="cmd"><code>curl -fsSL https://raw.githubusercontent.com/detain/phlix-server/master/scripts/install.sh | sudo bash</code></pre>' +
        '<p>Prompts for install path; runs fully unattended when piped or\n      given <code>-y</code>.</p>' +
        '<p>The r1 false clause: runs unattended only when you pass <code>-y</code>.</p></body></html>\n',
    );
    // P20 (website-010): a page already pinned and already carrying the
    // checksum paragraph — but BELOW the run command, the shipped defect.
    // The move arm must relocate it above the command block.
    writeFileSync(
      join(dir, 'sites', 'synth', 'move.html'),
      '<!doctype html><html><head><title>Move</title></head><body><main>' +
        '<section id="install"><pre class="cmd"><code>curl -fsSL https://raw.githubusercontent.com/detain/phlix-server/v1.2.3/scripts/install.sh | sudo bash</code></pre>' +
        '<p>Pinned to server tag <code>v1.2.3</code> — check the download before you run it: ' +
        '<code>curl -fsSL https://raw.githubusercontent.com/detain/phlix-server/v1.2.3/scripts/install.sh | sha256sum</code> ' +
        'must print <code>0fa7962f3cb87b1c0179e8ff85f84c7e174b8e334423b9bdd1944cd90056348c</code>.</p>' +
        '</section></body></html>\n',
    );
    writeFileSync(
      join(dir, 'shared', 'content.json'),
      JSON.stringify({
        command:
          'curl -fsSL https://raw.githubusercontent.com/detain/phlix-server/master/scripts/install.sh | sudo bash',
        notes: 'Prompts in a terminal; runs fully unattended when piped or given -y.',
      }) + '\n',
    );
    const dry = runTool(dir, ['--dry-run']);
    assert.equal(
      dry.installRefPinned,
      2,
      'the planted page and the SSOT carrier must each be counted once',
    );
    assert.equal(
      dry.unattendedRevoiced,
      4,
      'the wrapped old clause, the wrapped r1 clause, the meta family and the SSOT clause must each be counted once',
    );
    assert.equal(
      dry.installChecksumInserted,
      1,
      'the checksum paragraph must land on the planted page',
    );
    assert.equal(
      dry.installVerifyMoved,
      1,
      'the below-the-run planted page must be counted for the P20 move',
    );
    const live = runTool(dir);
    assert.equal(live.installRefPinned, 2, 'live install-ref count drifted from dry count');
    assert.equal(live.unattendedRevoiced, 4, 'live install-voice count drifted from dry count');
    assert.equal(
      live.installChecksumInserted,
      1,
      'live checksum-insert count drifted from dry count',
    );
    assert.equal(live.installVerifyMoved, 1, 'live move count drifted from dry count');
    const html = readFileSync(join(dir, rel), 'utf8');
    assert.ok(
      html.includes('phlix-server/v1.2.3/scripts/install.sh') &&
        !html.includes('phlix-server/master/'),
      'the planted page was not cured to the pinned ref',
    );
    assert.ok(
      html.includes('0fa7962f3cb87b1c0179e8ff85f84c7e174b8e334423b9bdd1944cd90056348c'),
      'the planted page did not receive the checksum paragraph',
    );
    // P20 (website-010): the order IS the fix — the verify step must precede
    // the run command, both when inserted and when relocated.
    assert.ok(
      html.indexOf('0fa7962f3cb87b1c0179e8ff85f84c7e174b8e334423b9bdd1944cd90056348c') <
        html.indexOf('| sudo bash'),
      'the inserted checksum paragraph must sit above the run command',
    );
    const moved = readFileSync(join(dir, 'sites', 'synth', 'move.html'), 'utf8');
    assert.ok(
      moved.indexOf('0fa7962f3cb87b1c0179e8ff85f84c7e174b8e334423b9bdd1944cd90056348c') <
        moved.indexOf('| sudo bash'),
      'the below-the-run paragraph was not relocated above the command',
    );
    assert.equal(
      moved.split('0fa7962f3cb87b1c0179e8ff85f84c7e174b8e334423b9bdd1944cd90056348c').length - 1,
      1,
      'the move must relocate the paragraph, not duplicate it',
    );
    assert.ok(
      html.includes(
        'runs unattended when piped or given <code>-y</code> — check the download against the SHA-256 above first',
      ) &&
        !html.includes('fully unattended') &&
        !html.includes('only when you pass'),
      'the planted page was not re-voiced to the behavior-true clause (both trigger arms must drop)',
    );
    const again = runTool(dir, ['--dry-run']);
    assert.equal(again.installRefPinned, 0, 'the install-ref pin is not idempotent');
    assert.equal(again.unattendedRevoiced, 0, 'the install-voice cure is not idempotent');
    assert.equal(again.installChecksumInserted, 0, 'the checksum paragraph is not idempotent');
    assert.equal(again.installVerifyMoved, 0, 'the P20 verify-above-run move is not idempotent');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

// ── LAW 10 ────────────────────────────────────────────────────────────────────
test('law 10: the P19 clipboard sweep has teeth, the corpus speaks one voice, and the bless valve is empty', () => {
  // Structural: the finding's alternative ("bless the divergence in the
  // allowlist") is shipped as CLIPBOARD_ALLOW — at tip it must be EMPTY, so
  // every kit was cured to the canonical pair, not excused.
  const tool = readFileSync(TOOL, 'utf8');
  assert.ok(
    tool.includes('const CLIPBOARD_ALLOW = new Set();'),
    'CLIPBOARD_ALLOW must exist as the bless valve — and be empty at tip',
  );

  // Corpus pins: the four census voices are gone; the canonical pair is the
  // only feedback wording, kit colour/markup intact; non-display carriers
  // (affordances, CSS classes, console diagnostics) were exculpated.
  const mains = globSync('sites/*/js/main.js', { cwd: ROOT });
  assert.ok(mains.length >= 100, 'the corpus census must see every site kit');
  let successSites = 0;
  let failureSites = 0;
  for (const rel of mains) {
    const t = readFileSync(join(ROOT, rel), 'utf8');
    assert.doesNotMatch(t, /(['"])Copied(!)?\1/, `${rel} still carries a bare Copied voice`);
    assert.doesNotMatch(t, /(['"])COPIED(!)?\1/, `${rel} still carries a shouting COPIED voice`);
    assert.doesNotMatch(
      t,
      /\.textContent\s*=\s*(['"])copied\1/,
      `${rel} still assigns a lowercase copied feedback string`,
    );
    assert.doesNotMatch(
      t,
      /\.textContent\s*=\s*(['"])Failed\1/,
      `${rel} still assigns bare Failed`,
    );
    assert.doesNotMatch(
      t,
      /(['"])Copied to clipboard\1/,
      `${rel} carries the period-less aria voice`,
    );
    if (t.includes('Copied to clipboard.')) successSites += 1;
    if (t.includes('Copy failed.')) failureSites += 1;
  }
  assert.equal(
    successSites,
    35,
    'exactly the 35 cured sites must carry the canonical success voice',
  );
  assert.equal(
    failureSites,
    13,
    'exactly the 12 Failed sites plus ricochet must carry the canonical failure voice',
  );
  const read = (slug) => readFileSync(join(ROOT, 'sites', slug, 'js', 'main.js'), 'utf8');
  assert.ok(
    read('cyber-pursuit').includes(
      '<span style="color: var(--color-primary)">Copied to clipboard.</span>',
    ),
    'the embed cure must keep the kit colour and canonicalise only the word',
  );
  assert.ok(
    /^ +Copied to clipboard\.$/m.test(read('velocity-x')),
    'the template-literal line cure must sit on its own line',
  );
  assert.ok(
    read('ricochet').includes("showToast('Copied to clipboard.', 'success')") &&
      read('ricochet').includes("showToast('Copy failed.', 'error')"),
    'the toast cure must keep the toast plumbing and fix only the words',
  );
  assert.ok(
    read('ricochet').includes("classList.add('copied')"),
    'the CSS class slot is not a displayed string — it must survive',
  );
  assert.ok(
    read('festive-lantern').includes("setAttribute('aria-label', 'Copied to clipboard.')") &&
      read('festive-lantern').includes("setAttribute('aria-label', 'Copy install command')"),
    'the aria feedback is cured but the restore affordance is not touched',
  );
  assert.ok(
    read('premiere-lens').includes("setAttribute('aria-label', 'Copied to clipboard.')"),
    "premiere-lens's period-less aria voice must be cured to the canonical pair",
  );
  assert.ok(
    read('cyber-pursuit').includes("console.warn('Copy failed:', err)"),
    'console diagnostics are not user-facing copy — the warn must survive',
  );

  // Teeth: one offender per arm (12 arms), planted beside acquittals that must
  // stay byte-intact; dry count == live count; cure reaches the pinned
  // canonical grammar; re-run reports zero (fixed point).
  const dir = scratchTree();
  try {
    const rel = 'sites/synth/js/main.js';
    mkdirSync(join(dir, 'sites', 'synth', 'js'), { recursive: true });
    writeFileSync(
      join(dir, rel),
      [
        "btn.textContent = 'Copied!';",
        'btn.textContent = "Copied";',
        "el.textContent = 'COPIED!';",
        "el.textContent = 'COPIED';",
        "x.textContent = 'copied';",
        "x.textContent = 'Failed';",
        "btn.setAttribute('aria-label', 'Copied!');",
        "btn.setAttribute('aria-label', 'Copied to clipboard');",
        "showToast('Copied to clipboard!', 'success');",
        "showToast('Failed to copy', 'error');",
        `this.innerHTML = '<span style="color: var(--color-primary)">Copied!</span>';`,
        'btn.innerHTML = `<svg aria-hidden="true">',
        '  Copied',
        '</svg>`;',
        // Acquittals: affordance words, class slots, diagnostics, canonical pair.
        "btn.textContent = 'copy';",
        "btn.classList.add('copied');",
        "btn.setAttribute('aria-label', 'Copy install command');",
        "console.warn('Copy failed:', err);",
        "btn.textContent = 'Copied to clipboard.';",
        "showToast('Copy failed.', 'error');",
      ].join('\n') + '\n',
    );
    const dry = runTool(dir, ['--dry-run']);
    assert.equal(dry.clipboardCured, 12, 'each of the 12 planted feedback arms must count once');
    const live = runTool(dir);
    assert.equal(live.clipboardCured, 12, 'live clipboard count drifted from dry count');
    const cured = readFileSync(join(dir, rel), 'utf8');
    assert.ok(
      cured.includes("btn.textContent = 'Copied to clipboard.';"),
      'the shout cure lost its quotes',
    );
    assert.ok(
      cured.includes('btn.textContent = "Copied to clipboard.";'),
      'the double-quote arm lost its quote shape',
    );
    assert.ok(
      cured.includes("x.textContent = 'Copy failed.';"),
      'the failure arm did not reach the canonical pair',
    );
    assert.ok(
      cured.includes('<span style="color: var(--color-primary)">Copied to clipboard.</span>'),
      'the embed arm must canonicalise the word and keep the colour',
    );
    assert.ok(/^ +Copied to clipboard\.$/m.test(cured), 'the template-line arm must cure its line');
    assert.ok(cured.includes("classList.add('copied')"), 'the class slot must survive untouched');
    assert.ok(
      cured.includes("btn.textContent = 'copy';"),
      'the restore affordance must survive untouched',
    );
    assert.ok(
      cured.includes("setAttribute('aria-label', 'Copy install command')"),
      'the restore aria must survive',
    );
    assert.ok(cured.includes("console.warn('Copy failed:', err)"), 'the diagnostic must survive');
    const again = runTool(dir, ['--dry-run']);
    assert.equal(again.clipboardCured, 0, 'the clipboard cure is not idempotent');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

// ── LAW 11 ────────────────────────────────────────────────────────────────────
// S-web-034 r1 (major): P21 always appended a real sums <a>, and spliced the
// digest INSIDE the anchor when the card IS the link — an <a> descendant of
// an <a>, which the transparent `a` content model forbids (interactive
// content). The parser's adoption-agency repair closes the card at the nested
// anchor and re-parents the paragraph to the card-list container, so the
// digest left the card it belongs to and became a stray grid item in a
// display:grid parent, with the card's own </a> a stray end tag. Three shipped
// stamps were in that shape (space-station roku + windows, demolition-crew
// windows); the fourth card-hosted digest (space-station tizen) survived only
// because tizen carries no release_sums_url. Cure: a card-hosted digest prints
// the sums URL as <code> text and keeps the link on a non-anchor host.
const digestAnchorDepth = (t, pos) => {
  let depth = 0;
  for (const m of t.slice(0, pos).matchAll(/<a\b[^>]*>|<\/a\s*>/gi)) {
    depth = m[0][1] === '/' ? Math.max(0, depth - 1) : depth + 1;
  }
  return depth;
};

test('law 11: a release digest inside a whole-card <a> never carries a nested anchor (S-web-034 r1)', () => {
  // Corpus pin — REGRESSION. Every shipped digest that sits inside an open <a>
  // must be link-free; the invalid nesting is what hoisted the paragraph out
  // of its card.
  const pages = globSync('sites/*/download.html', { cwd: ROOT });
  let hosted = 0;
  for (const rel of pages) {
    const t = readFileSync(join(ROOT, rel), 'utf8');
    for (const m of t.matchAll(/<p class="release-digest">[\s\S]*?<\/p>/g)) {
      if (digestAnchorDepth(t, m.index) === 0) continue;
      hosted++;
      assert.ok(
        !/<a\b/i.test(m[0]),
        `${rel}: a release digest inside a whole-card <a> carries a nested <a> — invalid HTML, and the parser hoists the paragraph out of the card into the grid (S-web-034 r1)`,
      );
    }
  }
  assert.ok(
    hosted >= 3,
    `only ${hosted} digests sit inside a whole-card <a> — the card-anchor population collapsed and the pin above is vacuous (measured 4 at the fix tip: space-station roku/tizen/windows + demolition-crew windows)`,
  );

  // Teeth — CONTROL for the other arm and REGRESSION for this one: plant both
  // host shapes for one sums-bearing client. The card tile must get the
  // link-free digest, the button row must keep the link, and both must be a
  // fixed point.
  const dir = scratchTree();
  try {
    writeFileSync(
      join(dir, 'shared', 'content.json'),
      JSON.stringify({
        clients: [
          {
            id: 'synth',
            name: 'Synth',
            status: 'stable',
            releases_url: 'https://example.invalid/phlix-synth-client/releases/tag/latest',
            release_assets: [{ name: 'synth.bin', sha256: 'a'.repeat(64) }],
            release_sums_url:
              'https://example.invalid/phlix-synth-client/releases/download/latest/SUMS.txt',
          },
        ],
      }) + '\n',
    );
    // P21 is gated on the `*/download.html` carriers (the tool's own file
    // loop), so the plants live one directory deeper.
    mkdirSync(join(dir, 'sites', 'synth', 'card'), { recursive: true });
    mkdirSync(join(dir, 'sites', 'synth', 'button'), { recursive: true });
    writeFileSync(
      join(dir, 'sites', 'synth', 'card', 'download.html'),
      '<!doctype html><html><body><div class="download-cards">' +
        '<a class="download-card" href="https://example.invalid/phlix-synth-client/releases/tag/latest">' +
        '<h3>Synth</h3><p>Native build</p>Download for Synth</a></div></body></html>\n',
    );
    writeFileSync(
      join(dir, 'sites', 'synth', 'button', 'download.html'),
      '<!doctype html><html><body><article class="client"><h3>Synth</h3>' +
        '<div class="actions"><a class="btn" href="https://example.invalid/phlix-synth-client/releases/tag/latest">Download</a></div>' +
        '</article></body></html>\n',
    );
    const live = runTool(dir);
    assert.deepEqual(live.releaseDigestMisses, [], 'both planted shapes must resolve');
    assert.equal(live.releaseDigestsInserted, 2, 'one digest per planted latest anchor');

    const card = readFileSync(join(dir, 'sites', 'synth', 'card', 'download.html'), 'utf8');
    const [digest] = [...card.matchAll(/<p class="release-digest">[\s\S]*?<\/p>/g)];
    assert.ok(digest, 'the card tile got no digest');
    assert.ok(
      digestAnchorDepth(card, digest.index) > 0,
      'the planted card digest did not land inside the whole-card <a> — the walk moved',
    );
    assert.ok(
      !/<a\b/i.test(digest[0]),
      'the card-hosted digest carries a nested <a> — the S-web-034 r1 invalid nesting regrew',
    );
    assert.ok(
      digest[0].includes(
        '<code>https://example.invalid/phlix-synth-client/releases/download/latest/SUMS.txt</code>',
      ),
      'the card-hosted digest must still name the sums file, as <code> text',
    );
    const cardCloser = card.lastIndexOf('</a>');
    assert.ok(
      cardCloser > digest.index + digest[0].length,
      'the digest must sit inside the card anchor, not after its closer',
    );
    assert.equal(
      digestAnchorDepth(card, cardCloser),
      1,
      'the card anchor must still be open at its own closer — a stray </a> means the parser already closed it early',
    );

    const button = readFileSync(join(dir, 'sites', 'synth', 'button', 'download.html'), 'utf8');
    const [bDigest] = [...button.matchAll(/<p class="release-digest">[\s\S]*?<\/p>/g)];
    assert.ok(bDigest, 'the button row got no digest');
    assert.equal(
      digestAnchorDepth(button, bDigest.index),
      0,
      'the button-hosted digest landed inside an <a> — the walk must stop at the card',
    );
    assert.ok(
      bDigest[0].includes(
        '<a href="https://example.invalid/phlix-synth-client/releases/download/latest/SUMS.txt" rel="noopener noreferrer">official sums file</a>',
      ),
      'a non-anchor host must keep the clickable official sums file — text-only there would be a needless downgrade',
    );

    const again = runTool(dir, ['--dry-run']);
    assert.equal(again.releaseDigestsInserted, 0, 'the digest cure is not idempotent');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

// ── LAW 12 ────────────────────────────────────────────────────────────────────
// P22 (website-028, S-web-027) — the ld+json arm. The finding measured the
// shipped entity graph speaking 11 distinct SoftwareApplication descriptions
// (only 20 of 122 nodes carrying the SSOT "(beta)" fact) and four license URL
// spellings, with zero ld+json handling in this tool to catch it. The arm
// normalizes both keys onto the two canons the repo already states elsewhere:
// shared/content.json meta.description (the meta ceremony's own string) and
// tools/build.mjs ORG_LICENSE_SPDX (the dist fold's target).
const LD_APP = 'SoftwareApplication';
const LD_SPDX = 'https://spdx.org/licenses/MPL-2.0.html';
const LD_BLOCK = /<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi;
const ldWalk = (n, cb) => {
  if (Array.isArray(n)) return n.forEach((x) => ldWalk(x, cb));
  if (n && typeof n === 'object') {
    cb(n);
    for (const k of Object.keys(n)) ldWalk(n[k], cb);
  }
};
const ldIsApp = (n) =>
  Array.isArray(n['@type']) ? n['@type'].includes(LD_APP) : n['@type'] === LD_APP;

test('law 12: every shipped SoftwareApplication node speaks the SSOT description and one license URL (S-web-027)', () => {
  const descCanon = JSON.parse(readFileSync(join(ROOT, 'shared', 'content.json'), 'utf8')).meta
    .description;
  assert.ok(
    /\(beta\)/.test(descCanon),
    'the description SSOT lost its "(beta)" mobile fact — the finding named it',
  );

  // Corpus pin — REGRESSION. One SoftwareApplication description and one
  // license URL across the whole shipped entity graph, non-vacuously.
  const pages = globSync('sites/**/*.html', { ignore: 'sites/*/reviews/**', cwd: ROOT });
  let apps = 0;
  const badDesc = [];
  const badLic = [];
  for (const rel of pages) {
    const t = readFileSync(join(ROOT, rel), 'utf8');
    for (const m of t.matchAll(LD_BLOCK)) {
      let data;
      try {
        data = JSON.parse(m[1]);
      } catch {
        assert.fail(`${rel}: an unparseable application/ld+json block shipped`);
      }
      ldWalk(data, (node) => {
        if (!ldIsApp(node)) return;
        apps++;
        if (node.description !== descCanon) badDesc.push(`${rel}: ${node.description}`);
        if (node.license !== LD_SPDX) badLic.push(`${rel}: ${JSON.stringify(node.license)}`);
      });
    }
  }
  assert.ok(
    apps >= 122,
    `only ${apps} SoftwareApplication nodes found — the pin is vacuous (finding measured 122; census 150 at this tip)`,
  );
  assert.deepEqual(badDesc, [], `drifted ld+json descriptions shipped:\n${badDesc.join('\n')}`);
  assert.deepEqual(badLic, [], `non-canonical ld+json licenses shipped:\n${badLic.join('\n')}`);

  // One well — REGRESSION. The sweep's license canon must be the SAME string
  // the build's Organization fold emits, or the two fixers fight across the
  // source/dist boundary (the -051 fragmentation this arm closes).
  const buildSrc = readFileSync(join(ROOT, 'tools', 'build.mjs'), 'utf8');
  const buildCanon = /const ORG_LICENSE_SPDX = '([^']+)'/.exec(buildSrc)?.[1];
  const sweepCanon = /const LD_LICENSE_SPDX = '([^']+)'/.exec(readFileSync(TOOL, 'utf8'))?.[1];
  assert.equal(sweepCanon, buildCanon, 'the sweep and the build fold diverged on the license URL');
  assert.equal(sweepCanon, LD_SPDX, 'the license canon moved off the SPDX URL');

  // Teeth — REGRESSION + CONTROL. A synthetic tree carrying the measured drift
  // shapes: a stale description, three license spellings, a license-less node,
  // an @graph-nested node, a non-app node that keeps its own description but
  // folds its license, one already-canonical node (the control), and a
  // non-JSON block that must be reported and left byte-identical.
  const dir = scratchTree();
  try {
    writeFileSync(
      join(dir, 'shared', 'content.json'),
      JSON.stringify({ meta: { description: 'SSOT description with Mobile (beta) named.' } }) +
        '\n',
    );
    const brokenBody = '{ not json at all';
    const brokenPage = `<!doctype html><html><body><script type="application/ld+json">${brokenBody}</script></body></html>\n`;
    writeFileSync(join(dir, 'sites', 'synth', 'ld.html'), brokenPage);
    writeFileSync(
      join(dir, 'sites', 'synth', 'drift.html'),
      '<!doctype html><html><body>' +
        '<script type="application/ld+json">' +
        JSON.stringify(
          {
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: 'Phlix',
            description: 'Stale kit-voiced blurb.',
            license: 'https://github.com/detain/phlix-server/blob/master/LICENSE',
          },
          null,
          2,
        ) +
        '</script>' +
        '<script type="application/ld+json">' +
        JSON.stringify(
          {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'Organization',
                name: 'Phlix',
                description: 'The organization describes itself.',
                license: 'https://opensource.org/licenses/MPL-2.0',
              },
              {
                '@type': ['SoftwareApplication', 'Application'],
                name: 'Phlix',
                description: 'Another stale blurb.',
              },
              {
                '@type': 'SoftwareApplication',
                name: 'Phlix',
                description: 'SSOT description with Mobile (beta) named.',
                license: LD_SPDX,
              },
            ],
          },
          null,
          2,
        ) +
        '</script>' +
        '</body></html>\n',
    );
    const live = runTool(dir);
    // 2 (stale desc + repo LICENSE) + 2 (array-typed node's desc + gained
    // license) + 1 (Organization license fold) = 5 field cures; the canonical
    // node and the Organization's own description are controls that must not
    // move.
    assert.equal(live.ldJsonCured, 5, `expected 5 ld+json field cures, got ${live.ldJsonCured}`);
    assert.deepEqual(
      live.ldJsonMisses,
      ['sites/synth/ld.html'],
      'the unparseable block must be reported by name',
    );
    assert.equal(
      readFileSync(join(dir, 'sites', 'synth', 'ld.html'), 'utf8'),
      brokenPage,
      'an unparseable block was rewritten — the report-never-invent law',
    );

    const out = readFileSync(join(dir, 'sites', 'synth', 'drift.html'), 'utf8');
    const bodies = [...out.matchAll(LD_BLOCK)].map((m) => JSON.parse(m[1]));
    const flat = [];
    for (const b of bodies) ldWalk(b, (n) => flat.push(n));
    const appNodes = flat.filter(ldIsApp);
    assert.equal(appNodes.length, 3, 'the planted app population moved');
    for (const n of appNodes) {
      assert.equal(n.description, 'SSOT description with Mobile (beta) named.', 'desc not cured');
      assert.equal(n.license, LD_SPDX, 'license not cured');
    }
    const org = flat.find((n) => n['@type'] === 'Organization');
    assert.equal(org.description, 'The organization describes itself.', 'a non-app desc moved');
    assert.equal(org.license, LD_SPDX, 'a non-app license did not fold with the build rule');

    // Idempotence — REGRESSION. Re-running is a no-op (the acceptance clause).
    const again = runTool(dir, ['--dry-run']);
    assert.equal(again.ldJsonCured, 0, 'the ld+json arm is not idempotent');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

// ── LAW 13 ────────────────────────────────────────────────────────────────────
// P23 (website-033, S-web-032): the footer attribution SSOT. The owner ruling
// of 2026-12-28 (RULINGS.tsv bulk go) decided all three of the finding's axes
// — one attribution form, the rolling build token on every head, and REPLACE
// the maintainer email on the public surface — and this law pins each decision
// corpus-wide, keeps the two sweep arms and the contact wire honest, and
// controls the @copyright header carve so the email exemption can never be
// silent inertness.
const HTML_CARRIERS = TOOL_GLOBS.filter((rel) => rel.endsWith('.html'));

test('law 13: one footer attribution template corpus-wide, the arms keep their teeth, the header carve is a control, and the wire never rewrites (S-web-032)', () => {
  // ── corpus pins — REGRESSION. The shipped HTML surface speaks one form.
  let heads = 0;
  let literalHeads = 0;
  let personalHeads = 0;
  let offTemplateHeads = [];
  let emailLinesOffClass = [];
  for (const rel of HTML_CARRIERS) {
    const t = readFileSync(join(ROOT, rel), 'utf8');
    for (const m of t.matchAll(/(?:©|&copy;)\s*(\{\{YEAR\}\}|20\d\d)/g)) {
      heads++;
      if (m[1] !== '{{YEAR}}') literalHeads++;
    }
    for (const m of t.matchAll(/(?:©|&copy;)[^<\n]{0,40}Joe\s+Huss/g)) {
      personalHeads++;
    }
    for (const m of t.matchAll(/(?:©|&copy;)\s*\{\{YEAR\}\}\s*([A-Za-zÀ-ɏ]+)/g)) {
      if (m[1] !== 'Phlix') offTemplateHeads.push(`${rel}: ${m[1]}`);
    }
    t.split('\n').forEach((line, i) => {
      if (line.includes('detain@interserver.net') && !line.includes('@copyright')) {
        emailLinesOffClass.push(`${rel}:${i + 1}`);
      }
    });
  }
  assert.ok(
    heads >= 1100,
    `the ©-head census sees ${heads} heads, under the 1100 floor (measured 1,160 at the S-web-032 tip) — the scan went blind`,
  );
  assert.equal(
    literalHeads,
    0,
    `${literalHeads} literal-year © head(s) still rot in January — the P23 year arm lost its perimeter`,
  );
  assert.equal(
    personalHeads,
    0,
    `${personalHeads} personal "Joe Huss" © head(s) still ship — the attribution SSOT regrew`,
  );
  assert.deepEqual(
    offTemplateHeads,
    [],
    `every © {{YEAR}} head must name Phlix, off-template: ${offTemplateHeads.join(', ')}`,
  );
  assert.deepEqual(
    emailLinesOffClass,
    [],
    `maintainer email published on the HTML surface outside the @copyright header class: ${emailLinesOffClass.join(', ')}`,
  );
  // The JSON-LD scraper surface: the ruling REPLACED the contact email, so no
  // shipped entity graph may carry an `email` key (the one hand-authored
  // contactPoint node went by hand in the same commit as the P23 arms).
  for (const rel of HTML_CARRIERS) {
    assert.doesNotMatch(
      readFileSync(join(ROOT, rel), 'utf8'),
      /"email"\s*:/,
      `${rel} still publishes an email key in its entity graph`,
    );
  }

  // ── structural — REGRESSION. The arms exist as named constructions.
  const src = readFileSync(TOOL, 'utf8');
  const code = src
    .split('\n')
    .filter((l) => !/^\s*(?:\/\/|\*|\/\*)/.test(l))
    .join('\n');
  for (const name of [
    'ATTRIB_HEAD_RE',
    'sweepAttribution',
    'LITERAL_YEAR_HEAD_RE',
    'sweepYearToken',
    'HEADER_COPYRIGHT_EMAIL_RE',
    'KIT_AUTHORSHIP_EMAIL_RE',
    'sweepContactEmail',
  ]) {
    assert.ok(
      new RegExp(`\\b${name}\\b`).test(code),
      `P23 construction ${name} vanished from the tool — law 13's teeth pins below can no longer convict`,
    );
  }

  const dir = scratchTree();
  try {
    // ── teeth — REGRESSION. Planted drift cures to the canon, in one pass.
    const rel = 'sites/synth/attrib.html';
    writeFileSync(
      join(dir, rel),
      [
        '<!doctype html><html><body>',
        '<p class="footer-copyright">&copy; 2026 Joe Huss &lt;detain@interserver.net&gt;. MPL-2.0.</p>',
        '<p>&copy; 2026 Joe Huss. Site built on the platform.</p>',
        '<p>© 2024–2026 Joe Huss</p>',
        '<p>© 2026 Phlix — Server and Hub under MPL-2.0.</p>',
        '</body></html>\n',
      ].join('\n'),
    );
    const dry = runTool(dir, ['--dry-run']);
    // Three personal heads (the entity email rides the SAME match, so the
    // contact policy lands with the attribution), one literal project head.
    assert.equal(
      dry.footerAttribution,
      3,
      `expected 3 personal-head cures, got ${dry.footerAttribution} — the attribution arm went shape-blind`,
    );
    assert.equal(
      dry.footerYearTokens,
      1,
      `expected 1 literal-year tokenization, got ${dry.footerYearTokens}`,
    );
    assert.deepEqual(
      dry.contactEmailResiduals,
      [],
      'the entity email must be consumed by the attribution cure, not left for the wire',
    );
    const live = runTool(dir);
    assert.equal(live.footerAttribution, 3, 'live attribution count drifted from dry count');
    assert.equal(live.footerYearTokens, 1, 'live year count drifted from dry count');
    const cured = readFileSync(join(dir, rel), 'utf8');
    for (const canon of [
      '&copy; {{YEAR}} Phlix. MPL-2.0.',
      '&copy; {{YEAR}} Phlix. Site built on the platform.',
      '© {{YEAR}} Phlix</p>',
      '© {{YEAR}} Phlix — Server and Hub under MPL-2.0.',
    ]) {
      assert.ok(cured.includes(canon), `the live sweep did not land the canon: ${canon}`);
    }
    assert.ok(!/Joe\s+Huss/.test(cured), 'a personal head survived its own cure');
    assert.ok(!cured.includes('detain@interserver.net'), 'the entity email survived the cure');
    const again = runTool(dir, ['--dry-run']);
    assert.equal(again.footerAttribution, 0, 'the attribution cure re-matched its own output');
    assert.equal(again.footerYearTokens, 0, 'the year tokenization is not idempotent');

    // ── header carve — CONTROL. The @copyright license-header class (and the
    // brand-kit author/maintainer keys) is source notice, not contact copy:
    // it must survive a LIVE run byte-identical and stay silent on both
    // counters AND the wire.
    const headerRel = 'sites/synth/js/main.js';
    mkdirSync(join(dir, 'sites', 'synth', 'js'), { recursive: true });
    writeFileSync(
      join(dir, 'sites', 'synth', 'js', 'main.js'),
      [
        '/**',
        ' * synth kit.',
        ' *',
        ' * @copyright 2026 Joe Huss <detain@interserver.net>',
        ' */',
        '',
      ].join('\n'),
    );
    writeFileSync(
      join(dir, 'brand-kits', 'synth.js'),
      [
        'export default {',
        '  meta: {',
        '    author: "Joe Huss <detain@interserver.net>",',
        '    maintainer: "Joe Huss <detain@interserver.net>",',
        '  },',
        '};',
        '',
      ].join('\n'),
    );
    const before = hashTree(dir, [headerRel, 'brand-kits/synth.js']);
    const carve = runTool(dir, ['--dry-run']);
    assert.equal(carve.footerAttribution, 0, 'the attribution arm reached into the header class');
    assert.equal(
      carve.footerYearTokens,
      0,
      'the year arm reached into the header class (or the scratch root index.html grew a © head — the synthetic carriers must stay glyph-free for this control to mean anything)',
    );
    assert.deepEqual(
      carve.contactEmailResiduals,
      [],
      'the wire convicted the exempt source-notice class',
    );
    const live2 = runTool(dir);
    assert.equal(live2.footerAttribution, 0, 'the LIVE run cured header copy');
    const after = hashTree(dir, [headerRel, 'brand-kits/synth.js']);
    for (const f of [headerRel, 'brand-kits/synth.js']) {
      assert.equal(before.get(f), after.get(f), `${f} was rewritten — the carve is not inert`);
    }

    // ── the wire — REGRESSION. A contact email OUTSIDE the classes is NAMED
    // per file, never silently rewritten (a data edit is not a text swap).
    const wireRel = 'sites/synth/contact.html';
    writeFileSync(
      join(dir, wireRel),
      [
        '<!doctype html><html><body>',
        '<!-- @copyright 2026 Joe Huss <detain@interserver.net> -->',
        '<p>Support: <a href="mailto:detain@interserver.net">write us</a></p>',
        '</body></html>\n',
      ].join('\n'),
    );
    const wire = runTool(dir, ['--dry-run']);
    assert.deepEqual(
      wire.contactEmailResiduals,
      [`${wireRel}: 1`],
      `the wire must name the planted mailto once, got ${JSON.stringify(wire.contactEmailResiduals)}`,
    );
    assert.equal(wire.footerAttribution, 0, 'a bare mailto is not an attribution head');
    const wireBefore = hashTree(dir, [wireRel]);
    const live3 = runTool(dir);
    assert.deepEqual(
      live3.contactEmailResiduals,
      [`${wireRel}: 1`],
      'the wire must survive the live run — it reports, it does not invent a cure',
    );
    assert.equal(
      wireBefore.get(wireRel),
      hashTree(dir, [wireRel]).get(wireRel),
      'the live run rewrote report-only contact copy — the wire is never a hidden sweeper',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
