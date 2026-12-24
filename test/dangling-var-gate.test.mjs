// dangling-var-gate.test.mjs — teeth for the per-site var() cascade law
// (phlix-website-007 High, step phlix-website::S-web-006).
//
// A `var(--x)` with no fallback whose name nothing in the site's own cascade
// defines resolves to the property's initial (or inherited) value, so the whole
// declaration silently vanishes at paint time — invisible in review, because
// nothing throws and the element just renders at its default size/colour.
// tools/dangling-var.mjs is the SSOT scanner; this file pins that it
// (a) CONVICTS every planted miss shape, (b) is SILENT on the entire real
// corpus, and (c) still convicts when a hole is planted in a copy of a real
// site — so corpus-green cannot rot into a scanner that stopped matching.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { danglingVarRefs } from '../tools/dangling-var.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');
const SELFCHECK = join(ROOT, 'tools', 'selfcheck.mjs');
const tempRoots = [];
test.after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

/** A throwaway sites/<slug>/ tree carrying the given files; returns its dir. */
function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'phlix-dangling-'));
  tempRoots.push(root);
  const dir = join(root, 'sites', 'fixture');
  for (const [rel, text] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, text, 'utf8');
  }
  return dir;
}

/* ── 1. synthetic plants: the scanner must convict every miss shape ─────── */

test('convicts a CSS var() whose name the site never defines', () => {
  const dir = fixture({
    'css/base.css':
      '/* @copyright t */\n:root { --space-4: 16px; }\n.a { padding: var(--space-5); }\n',
  });
  const found = danglingVarRefs(dir);
  assert.equal(found.length, 1, 'one undefined name, one issue');
  assert.equal(found[0].name, '--space-5');
  assert.equal(found[0].rel, 'css/base.css');
  assert.equal(found[0].line, 3);
});

test('a var() WITH a fallback is silent — it resolves regardless', () => {
  const dir = fixture({
    'css/base.css':
      ':root { --a: 1px; }\n.a { padding: var(--space-5, 20px); margin: var(--a); }\n',
  });
  assert.deepEqual(danglingVarRefs(dir), []);
});

test('a definition in any cascade member counts: sibling CSS file, tokens.css, HTML style attribute', () => {
  const dir = fixture({
    'css/base.css': '.a { padding: var(--space-5); color: var(--from-theme); }\n',
    'css/tokens.css': ':root { --space-5: 20px; }\n',
    'index.html':
      '<html><head></head><body style="--from-theme: #fff">' +
      '<p style="color: var(--from-theme)">x</p></body></html>\n',
  });
  assert.deepEqual(
    danglingVarRefs(dir),
    [],
    'a name defined in a sibling file or a style attribute is not dangling',
  );
});

test('convicts an HTML inline-style reference nothing defines', () => {
  const dir = fixture({
    'css/base.css': ':root { --space-4: 16px; }\n',
    'index.html': '<html><body><p style="padding: var(--space-9)">x</p></body></html>\n',
  });
  const found = danglingVarRefs(dir);
  assert.equal(found.length, 1);
  assert.equal(found[0].rel, 'index.html');
  assert.equal(found[0].name, '--space-9');
});

test('a var the site JS sets at runtime is not dangling (setProperty form)', () => {
  const dir = fixture({
    'css/base.css': '.spark { transform: translate(var(--tx), var(--ty)); }\n',
    'js/main.js': "p.style.setProperty('--tx', '1px');\np.style.setProperty('--ty', '2px');\n",
  });
  assert.deepEqual(danglingVarRefs(dir), []);
});

test('a var the site JS defines in a cssText template is not dangling', () => {
  const dir = fixture({
    'css/base.css': '.b { transform: rotate(var(--angle)); }\n',
    'js/main.js':
      'el.style.cssText = `\n  --angle: 12deg;\n  transform: rotate(var(--angle));\n`;\n',
  });
  assert.deepEqual(danglingVarRefs(dir), []);
});

test('a var() mention inside a CSS comment is prose, not a reference', () => {
  const dir = fixture({
    'css/base.css': '/* was var(--space-5) before the fix */\n.a { padding: 20px; }\n',
  });
  assert.deepEqual(danglingVarRefs(dir), []);
});

test('a definition that exists ONLY inside a comment does not acquit a reference', () => {
  const dir = fixture({
    'css/base.css': '/* --space-5: 20px; retired */\n.a { padding: var(--space-5); }\n',
  });
  const found = danglingVarRefs(dir);
  assert.equal(found.length, 1, 'a commented-out definition is not a definition');
  assert.equal(found[0].name, '--space-5');
});

test('a var() mention inside an HTML comment is prose too', () => {
  const dir = fixture({
    'css/base.css': ':root { --a: 1px; }\n',
    'index.html':
      '<html><body><!-- padding: var(--gone) --><p style="margin: var(--a)">x</p></body></html>\n',
  });
  assert.deepEqual(danglingVarRefs(dir), []);
});

test('a nested var() inside another reference fallback is judged on its own', () => {
  const dir = fixture({
    'css/base.css': ':root { --a: 1px; }\n.a { padding: var(--b, var(--c)); margin: var(--a); }\n',
  });
  const names = danglingVarRefs(dir).map((f) => f.name);
  // --b has a fallback, so it resolves regardless and never convicts; the
  // fallback VALUE var(--c) has no fallback of its own and --c is undefined.
  assert.deepEqual(
    names,
    ['--c'],
    'the outer ref is acquitted by its fallback, the inner one convicts',
  );
});

test('a var-chain definition (--x: var(--y)) acquits --x and still judges --y', () => {
  const dir = fixture({
    'css/base.css':
      ':root { --color-bg: var(--color-background); }\n.a { color: var(--color-bg); }\n',
  });
  const names = danglingVarRefs(dir).map((f) => f.name);
  assert.deepEqual(
    names,
    ['--color-background'],
    'the alias resolves the ref but names its own target',
  );
});

/* ── 2. the real corpus: fully clean, and provably being scanned ────────── */

function siteSlugs() {
  return readdirSync(SITES)
    .filter((s) => existsSync(join(SITES, s, 'css')))
    .sort();
}

test('every shipped site has zero dangling var() references', () => {
  const slugs = siteSlugs();
  assert.ok(slugs.length >= 60, `expected the bulk of the estate, saw ${slugs.length} sites`);
  const problems = [];
  let scanned = 0;
  for (const slug of slugs) {
    const cssDir = join(SITES, slug, 'css');
    scanned += readdirSync(cssDir).filter((f) => f.endsWith('.css')).length;
    for (const d of danglingVarRefs(join(SITES, slug))) {
      problems.push(`${slug}/${d.rel}:${d.line} var(${d.name})`);
    }
  }
  assert.deepEqual(problems, [], `dangling var() references:\n  ${problems.join('\n  ')}`);
  // Non-vacuity: the sweep must actually be reading the corpus, not silently
  // finding no files to check (the way these fences rot — kit-inventory-gate).
  assert.ok(scanned >= 200, `expected a substantial CSS denominator, saw ${scanned} files`);
});

test('the cures are present where the holes were (the sweep is not green by amnesia)', () => {
  // Each of these names was a real dangling reference before S-web-006; a
  // scanner that stopped matching would leave this test green, but a deleted
  // definition would not, so the pair pins both directions.
  const expectDefined = {
    'night-hawk': '--text-sm',
    'android-dreams': '--color-bg',
    blitzkrieg: '--space-5',
    'cottagecore-bloom': '--space-5',
    'egyptian-dusk': '--space-5',
    'festive-lantern': '--space-10',
    'moroccan-bazaar': '--space-5',
    'psychedelic-groove': '--space-10',
    'copper-steampunk': '--color-riveted-iron',
    'speedrun-timer': '--space-auto',
    'synthwave-sunset': '--text-9xl',
    'ice-cathedral': '--space-10',
    'celtic-twilight': '--space-10',
    'jungle-trek': '--color-text-muted',
  };
  for (const [slug, name] of Object.entries(expectDefined)) {
    const cssDir = join(SITES, slug, 'css');
    const declared = readdirSync(cssDir)
      .filter((f) => f.endsWith('.css'))
      .some((f) => new RegExp(`${name}\\s*:`).test(readFileSync(join(cssDir, f), 'utf8')));
    assert.ok(
      declared,
      `${slug} must define ${name} (the reference site needs it in its own cascade)`,
    );
  }
  assert.ok(
    !readFileSync(join(SITES, 'neural-link', 'hub.html'), 'utf8').includes('var(--space5)'),
    'the typo name itself must be gone, not merely defined',
  );
});

/* ── 3. teeth: a planted hole in a copy of a real site reddens the sweep ── */

// Delete the --text-sm definition night-hawk now ships; its 20+ references
// stay, so they dangle again.
function plantHole(baseCssPath) {
  writeFileSync(
    baseCssPath,
    readFileSync(baseCssPath, 'utf8').replace(/\n\s*--text-sm: [^;]+;/, ''),
    'utf8',
  );
}

test('planting a hole in a copy of a real site convicts it, naming file and name', () => {
  const root = mkdtempSync(join(tmpdir(), 'phlix-dangling-copy-'));
  tempRoots.push(root);
  const dir = join(root, 'sites', 'night-hawk');
  cpSync(join(SITES, 'night-hawk'), dir, { recursive: true });

  // Baseline: the copy is clean.
  assert.deepEqual(danglingVarRefs(dir), [], 'the untouched copy must be clean');

  plantHole(join(dir, 'css', 'base.css'));
  const found = danglingVarRefs(dir);
  assert.ok(found.length >= 1, 'removing a definition must redden the sweep');
  assert.ok(
    found.every((f) => f.name === '--text-sm'),
    'only the orphaned name convicts',
  );
  assert.ok(
    found.some((f) => f.rel === 'css/components.css' && f.line > 0),
    'the finding names file and line',
  );
});

test('selfcheck --site prints the zero-dangling note on the clean tree', () => {
  const out = execFileSync(process.execPath, [SELFCHECK, '--site', 'night-hawk'], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  assert.match(out, /0 dangling var\(\) refs/, 'the denominator must print on the happy path');
  assert.ok(
    !/no definition in this site's cascade/.test(out),
    'a clean site shows no dangling line',
  );
});

test('selfcheck --site FAILS (exit nonzero) on a planted hole and names the var', () => {
  // A throwaway estate: the real tools/ + a night-hawk copy with its type
  // scale punched out. selfcheck resolves ROOT from its own module path, so
  // the copy must carry its own tools/ for the planted site to be the one
  // checked.
  const root = mkdtempSync(join(tmpdir(), 'phlix-dangling-cli-'));
  tempRoots.push(root);
  // selfcheck.mjs imports 'glob'; resolution walks up from the COPY's path,
  // so the fixture needs a node_modules of its own.
  symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
  cpSync(join(ROOT, 'tools'), join(root, 'tools'), { recursive: true });
  mkdirSync(join(root, 'sites'), { recursive: true });
  cpSync(join(SITES, 'night-hawk'), join(root, 'sites', 'night-hawk'), { recursive: true });
  mkdirSync(join(root, 'brand-kits'), { recursive: true });
  cpSync(join(ROOT, 'brand-kits', 'night-hawk.js'), join(root, 'brand-kits', 'night-hawk.js'));
  mkdirSync(join(root, 'shared'), { recursive: true });
  cpSync(join(ROOT, 'shared', 'content.json'), join(root, 'shared', 'content.json'));
  plantHole(join(root, 'sites', 'night-hawk', 'css', 'base.css'));

  let code = 0;
  let out;
  try {
    out = execFileSync(
      process.execPath,
      [join(root, 'tools', 'selfcheck.mjs'), '--site', 'night-hawk'],
      {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
  } catch (err) {
    code = err.status ?? 1;
    out = String(err.stdout ?? '') + String(err.stderr ?? '');
  }
  assert.notEqual(code, 0, 'selfcheck must FAIL a site with a dangling var(), not warn');
  assert.match(out, /var\(--text-sm\)/);
  assert.match(out, /no definition in this site's cascade/);
});
