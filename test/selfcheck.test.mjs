// selfcheck.test.mjs — golden tests for tools/selfcheck.mjs (website-027,
// step phlix-website::S-web-026).
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`).
//
// WHY THIS FILE EXISTS
// --------------------
// The audit measured selfcheck.mjs — the ONLY deploy-path CI tool of this
// family — with zero references in test/: `grep -rn selfcheck test/` found
// only the gate-specific probes other files run for their own rules
// (dangling-var, logo, design-token). Nothing pinned selfcheck's OWN main
// checks: a later refactor of checkSite()/runDistSweep() could drop or
// invert any of the 25 per-site rules or the whole dist sweep and the suite
// stayed green. This file is the missing teeth, in the precedent shape of
// test/per-site-logo.test.mjs and test/dangling-var-gate.test.mjs: every
// rule must CONVICT a planted violation, name it in its output, and stay
// SILENT on the intact tree — plus the WARN law (warnings never fail).
//
// WHY EVERYTHING RUNS AS A SUBPROCESS
// -----------------------------------
// selfcheck.mjs carries its CLI at module top level: importing it under
// `node --test` (argv has neither --site nor --all) executes the bare-mode
// dist sweep and process.exit()s the test runner itself. So the golden
// tests spawn the tool exactly as CI does — `node tools/selfcheck.mjs
// --site <slug>` and `node tools/selfcheck.mjs` — against throwaway estate
// copies, never import it.
//
// WHAT THIS FILE ASSERTS
// ----------------------
//   A. per-site mode (`--site`), over a copy of one REAL passing site
//      (android-dreams — intact copy exits 0, so every planted conviction is
//      a true before/after, not noise inside an already-red site):
//      check 1  missing canonical page          → FAIL
//      check 2  bare ` * @` outside a comment   → FAIL
//      check 3  external font/CDN host          → FAIL
//      check 5  dead internal link              → FAIL
//      check 6  404 without robots noindex      → FAIL
//      check 7  second <h1>                     → FAIL
//      check 12 missing img/og.png              → FAIL
//      check 13 missing SITE.md                 → FAIL
//      check 7  lost #main-content landmark     → WARN, exit stays 0
//   B. dist-sweep mode (bare invocation — the shape `npm run selfcheck`
//      runs on the deploy path), over a hand-built fixture dist:
//      an unreferenced file is convicted by name and reddens the exit;
//      an allowlisted file (robots.txt) and a referenced one (live.css)
//      are not; prune the orphan and the same tree exits 0;
//      a missing dist/ fails loud instead of vacuous-green.
//
// The estate copy carries its own tools/, node_modules symlink, kit file,
// shared/content.json and a package.json with "type": "module" — selfcheck
// resolves ROOT from its own module path and dynamically imports the kit,
// which only parses as ESM under that declaration (the real repo carries it
// package-wide). shared/assets is symlinked, not copied: the site's
// @font-face urls resolve through it (check 4) and a 6 MB copy per test is
// not why this file exists.

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');
const SELFCHECK = join(ROOT, 'tools', 'selfcheck.mjs');

// A site the real tree's selfcheck already PASSes (measured 2026-12-24:
// `node tools/selfcheck.mjs --site android-dreams` exits 0) — the baseline
// every planted violation is compared against.
const SLUG = 'android-dreams';

const tempRoots = [];
function tempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempRoots.push(dir);
  return dir;
}
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

/** Run the tool, capturing exit code + merged output instead of throwing. */
function runTool(script, args, cwd) {
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { code: r.status ?? 1, out: String(r.stdout ?? '') + String(r.stderr ?? '') };
}

/**
 * A throwaway estate holding a copy of the baseline site: selfcheck resolves
 * ROOT from its own module path and imports `glob` by walking up from there,
 * so the copy carries its own tools/, node_modules symlink, kit file,
 * shared/content.json + font registry, the shared/assets font pool (as a
 * symlink) and a module-type package.json (per-site-logo.test.mjs §siteCopy,
 * extended with the two legs that test's narrower assertion never needed).
 * Returns { root, dir } where dir is sites/<slug>/ inside the copy.
 */
function siteCopy() {
  const root = tempDir('phlix-selfcheck-copy-');
  symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ type: 'module' }), 'utf8');
  cpSync(join(ROOT, 'tools'), join(root, 'tools'), { recursive: true });
  mkdirSync(join(root, 'sites'), { recursive: true });
  cpSync(join(SITES, SLUG), join(root, 'sites', SLUG), { recursive: true });
  mkdirSync(join(root, 'brand-kits'), { recursive: true });
  cpSync(join(ROOT, 'brand-kits', `${SLUG}.js`), join(root, 'brand-kits', `${SLUG}.js`));
  mkdirSync(join(root, 'shared', 'data'), { recursive: true });
  cpSync(join(ROOT, 'shared', 'content.json'), join(root, 'shared', 'content.json'));
  cpSync(
    join(ROOT, 'shared', 'data', 'font-sources.json'),
    join(root, 'shared', 'data', 'font-sources.json'),
  );
  symlinkSync(join(ROOT, 'shared', 'assets'), join(root, 'shared', 'assets'), 'dir');
  return { root, dir: join(root, 'sites', SLUG) };
}

/** Append a line to a file inside the copy, keeping the rest byte-intact. */
function appendTo(abs, text) {
  writeFileSync(abs, readFileSync(abs, 'utf8') + text, 'utf8');
}

/* ── A. per-site mode: the intact copy is the golden baseline ───────────── */

test('an intact copy of a passing site exits 0 (the baseline every plant is measured against)', () => {
  const { root } = siteCopy();
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', SLUG], root);
  assert.equal(r.code, 0, `intact copy must PASS, got:\n${r.out}`);
  assert.match(r.out, new RegExp(`\\[PASS\\] ${SLUG}`));
  assert.match(r.out, /\[selfcheck\] 1\/1 site\(s\) pass/);
});

test('check 1: removing a canonical page convicts by name', () => {
  const { root, dir } = siteCopy();
  rmSync(join(dir, 'features.html'));
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', SLUG], root);
  assert.notEqual(r.code, 0, 'selfcheck must FAIL a site missing a canonical page');
  assert.match(r.out, /missing canonical page features\.html/);
});

test('check 2: a bare ` * @copyright` outside a comment convicts with its line number', () => {
  const { root, dir } = siteCopy();
  appendTo(join(dir, 'css', 'base.css'), '\n * @copyright 2026 Ghost Plant\n');
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', SLUG], root);
  assert.notEqual(r.code, 0, 'the 113-of-150 corruption class must stay a FAIL');
  assert.match(r.out, /css\/base\.css:\d+ bare "\* @copyright 2026 Ghost Plant" outside a comment/);
});

test('check 3: an external font/CDN host reference convicts', () => {
  const { root, dir } = siteCopy();
  appendTo(join(dir, 'index.html'), '<!-- fonts.gstatic.com early-hint probe -->\n');
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', SLUG], root);
  assert.notEqual(r.code, 0, 'a self-hosted corpus must not tolerate external font hosts');
  assert.match(r.out, /index\.html references external host fonts\.gstatic\.com/);
});

test('check 5: a dead internal link convicts, naming the page and the target', () => {
  const { root, dir } = siteCopy();
  appendTo(join(dir, 'index.html'), '<a href="ghost-page.html">x</a>\n');
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', SLUG], root);
  assert.notEqual(
    r.code,
    0,
    'the abstract-canvas pilot lesson: hub.html-class misses must convict',
  );
  assert.match(r.out, /index\.html links to missing "ghost-page\.html"/);
});

test('check 6: a 404 page without robots noindex convicts', () => {
  const { root, dir } = siteCopy();
  const p = join(dir, '404.html');
  writeFileSync(
    p,
    readFileSync(p, 'utf8').replace('content="noindex"', 'content="indexme"'),
    'utf8',
  );
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', SLUG], root);
  assert.notEqual(r.code, 0, 'an indexable 404 is a FAIL, not a note');
  assert.match(r.out, /404\.html lacks robots noindex/);
});

test('check 7: a second <h1> on a page convicts with the counted number', () => {
  const { root, dir } = siteCopy();
  appendTo(join(dir, 'index.html'), '<h1>Planted second headline</h1>\n');
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', SLUG], root);
  assert.notEqual(r.code, 0, 'the one-h1 law must stay a FAIL');
  assert.match(r.out, /index\.html has 2 <h1> elements \(must be exactly 1\)/);
});

test('check 12: a missing img/og.png convicts', () => {
  const { root, dir } = siteCopy();
  rmSync(join(dir, 'img', 'og.png'));
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', SLUG], root);
  assert.notEqual(r.code, 0, 'a dead social card is a FAIL');
  assert.match(r.out, /img\/og\.png is missing/);
});

test('check 13: a missing SITE.md convicts', () => {
  const { root, dir } = siteCopy();
  rmSync(join(dir, 'SITE.md'));
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', SLUG], root);
  assert.notEqual(r.code, 0, 'the required per-site docs are a FAIL set');
  assert.match(r.out, /missing SITE\.md/);
});

test('WARN law: a lost #main-content landmark warns and never fails the run', () => {
  const { root, dir } = siteCopy();
  const p = join(dir, 'index.html');
  writeFileSync(
    p,
    readFileSync(p, 'utf8').replace('id="main-content"', 'id="maincontent"'),
    'utf8',
  );
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', SLUG], root);
  assert.match(r.out, /index\.html has no #main-content landmark/);
  assert.equal(
    r.code,
    0,
    `WARNs are judgement calls for a human, not defects — exit must stay 0:\n${r.out}`,
  );
});

/* ── B. dist-sweep mode: the bare invocation CI gates deploys on ────────── */

/**
 * A throwaway estate with a hand-built dist/: index.html references
 * css/live.css; css/orphan.css is shipped but referenced by nothing;
 * robots.txt is unreferenced too but sits in SWEEP_ALLOW. The font
 * registry is copied because sweepPoolFaces() fail-louds without it —
 * a silently skipped bijection is the vacuous-green class.
 */
function sweepFixture() {
  const root = tempDir('phlix-selfcheck-sweep-');
  symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
  cpSync(join(ROOT, 'tools'), join(root, 'tools'), { recursive: true });
  mkdirSync(join(root, 'shared', 'data'), { recursive: true });
  cpSync(join(ROOT, 'shared', 'content.json'), join(root, 'shared', 'content.json'));
  cpSync(
    join(ROOT, 'shared', 'data', 'font-sources.json'),
    join(root, 'shared', 'data', 'font-sources.json'),
  );
  mkdirSync(join(root, 'dist', 'css'), { recursive: true });
  writeFileSync(
    join(root, 'dist', 'index.html'),
    '<html><head><title>s</title><link rel="stylesheet" href="css/live.css"></head><body><h1>ok</h1></body></html>\n',
    'utf8',
  );
  writeFileSync(join(root, 'dist', 'css', 'live.css'), 'body{color:#112233}\n', 'utf8');
  writeFileSync(join(root, 'dist', 'css', 'orphan.css'), 'body{color:#123456}\n', 'utf8');
  writeFileSync(join(root, 'dist', 'robots.txt'), 'User-agent: *\n', 'utf8');
  return root;
}

test('sweep: an unreferenced shipped file is convicted by name and reddens the exit', () => {
  const root = sweepFixture();
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), [], root);
  assert.notEqual(r.code, 0, 'the S-website-29 law must FAIL a dist with an orphan');
  assert.match(r.out, /✗ css\/orphan\.css/);
  assert.match(r.out, /\[sweep\] FAIL — 1 unreferenced shipped file/);
  // The allowlist and the live set stay quiet: only the orphan convicts.
  assert.doesNotMatch(r.out, /✗ css\/live\.css/);
  assert.doesNotMatch(r.out, /✗ robots\.txt/);
});

test('sweep: pruning the orphan acquits the same tree', () => {
  const root = sweepFixture();
  rmSync(join(root, 'dist', 'css', 'orphan.css'));
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), [], root);
  assert.equal(r.code, 0, `a referenced-only dist must PASS:\n${r.out}`);
  assert.match(r.out, /0 unreferenced/);
});

test('sweep: a missing dist/ fails loud instead of reporting a green over nothing', () => {
  const root = sweepFixture();
  rmSync(join(root, 'dist'), { recursive: true, force: true });
  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), [], root);
  assert.notEqual(r.code, 0, 'no dist is not a clean sweep');
  assert.match(r.out, /dist\/ missing — run `npm run build` first/);
});
