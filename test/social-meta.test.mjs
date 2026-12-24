// Guard: the corpus-wide social-meta ceremony — og:locale, og:site_name and
// twitter:site on every emitted page (finding phlix-website-029, S-web-028).
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`).
//
// WHY THIS FILE EXISTS
// --------------------
// The audit measured the 2026-12-16 dist build: og:locale on 0 pages,
// og:site_name on only 624/723 (99 missing), twitter:site on 2. S-website-11's
// ceremony covers the ROOT landing and the hand-authored kit corpus carries
// og:site_name on most pages, but these three tags were never in any stamping
// scope — so a crawler or share-card consumer saw a locale-less corpus, and
// every page in the 99-page gap (whole kits like wabi-sabi, plus inner pages
// elsewhere) shipped with no site identity at all.
//
// The cure is a build pass (tools/build.mjs stampSocialMeta): a top-off, never
// a rewrite — an authored og:site_name (the corpus's kit-name variants)
// survives byte-for-byte, and only a MISSING tag is inserted, with values read
// from the shared/content.json SSOT. The same pass post-verifies every emitted
// page speaks each tag exactly once, so a quiet partial ship fails the build.
//
// The laws below:
//   1. completeness — a fixture build leaves NO emitted page (root landing,
//      root 404 shim, kit landing, kit inner page, kit 404) missing any of the
//      three tags, and each appears exactly once;
//   2. SSOT values — the three contents equal the content.json facts
//      (site.default_locale, site.name, site.social.twitter), so the emitter
//      and the source of truth can never drift;
//   3. top-off discipline — a page authoring its own og:site_name keeps that
//      value untouched and still gains the two tags it lacked;
//   4. teeth — a page pre-seeded with a duplicate og:locale aborts the build,
//      naming the offender (the exactly-once law is live, not decorative).
//
// Like test/root-meta-year.test.mjs and test/csp-gate.test.mjs, nothing here
// asserts against a pre-existing dist/: each law builds its own fixture in a
// temp root (the repo's own dist/ would race csp-gate law 5 under concurrent
// test files), so they behave identically on a clean CI checkout.

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { globSync } from 'glob';

import { SITE_URL } from '../tools/gen-sitemap.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'tools', 'build.mjs');

const content = JSON.parse(readFileSync(join(ROOT, 'shared', 'content.json'), 'utf8'));
const FACTS = {
  'og:locale': content.site.default_locale,
  'og:site_name': content.site.name,
  'twitter:site': content.site.social.twitter,
};

const tempRoots = [];
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

/**
 * Minimal buildable root, same shape as test/root-meta-year.test.mjs's
 * fixture (the real landing template is required — build.mjs pins its hero
 * copy against content.json). `sitePages` overrides the kit's authored pages
 * so a law can plant its own meta shapes.
 */
function makeFixture({ sitePages = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'phlix-w028-'));
  tempRoots.push(dir);
  mkdirSync(join(dir, 'brand-kits'), { recursive: true });
  mkdirSync(join(dir, 'sites'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }), 'utf8');

  writeFileSync(
    join(dir, 'brand-kits', 'alpha-kit.js'),
    `export default { slug: 'alpha-kit', name: 'Alpha', colors: { primary: '#112233' } };\n`,
    'utf8',
  );
  writeFileSync(
    join(dir, 'brand-kits', 'expected-kits.json'),
    JSON.stringify({ count: 1, kits: ['alpha-kit.js'] }),
    'utf8',
  );
  mkdirSync(join(dir, 'sites', 'alpha-kit', 'css'), { recursive: true });
  mkdirSync(join(dir, 'sites', 'alpha-kit', 'js'), { recursive: true });
  mkdirSync(join(dir, 'sites', 'alpha-kit', 'img'), { recursive: true });
  writeFileSync(
    join(dir, 'sites', 'alpha-kit', 'css', 'theme.css'),
    'body{color:#112233}\n',
    'utf8',
  );
  writeFileSync(
    join(dir, 'sites', 'alpha-kit', 'js', 'main.js'),
    'console.log("alpha");\n',
    'utf8',
  );
  writeFileSync(join(dir, 'sites', 'alpha-kit', 'img', 'og.png'), 'png', 'utf8');

  const authored = {
    'index.html':
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Alpha — Phlix</title>' +
      '<link rel="stylesheet" href="css/theme.css">' +
      '<script type="application/ld+json">{"@context":"https://schema.org"}</script></head>' +
      '<body><h1>Alpha</h1><script src="js/main.js" defer></script></body></html>',
    // An inner page type (the corpus's Features/Download/... family) that
    // authors its OWN og:site_name — law 3's survivor.
    'features.html':
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Features — Alpha</title>' +
      '<meta property="og:site_name" content="Alpha Custom Brand" />' +
      '<link rel="stylesheet" href="css/theme.css"></head>' +
      '<body><h1>Features</h1><script src="js/main.js" defer></script></body></html>',
    '404.html':
      '<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex" /></head>' +
      '<body><h1>404</h1></body></html>',
    ...sitePages,
  };
  for (const [file, html] of Object.entries(authored)) {
    writeFileSync(join(dir, 'sites', 'alpha-kit', file), html, 'utf8');
  }

  writeFileSync(join(dir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8'), 'utf8');
  writeFileSync(
    join(dir, '404.html'),
    `<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex" /></head>` +
      `<body><h1>404</h1><a href="${SITE_URL}/">home</a></body></html>`,
    'utf8',
  );
  return dir;
}

function runBuild(cwd) {
  try {
    return { code: 0, out: execFileSync(process.execPath, [BUILD], { cwd, encoding: 'utf8' }) };
  } catch (e) {
    return { code: e.status ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
}

/** All <meta ...name> content values on a page, by attribute spelling. */
function tagContents(html, attr, name) {
  const re = new RegExp(
    `<meta\\b[^>]*\\b${attr}=(["'])${name}\\1[^>]*\\bcontent=(["'])([^"']*)\\2`,
    'gi',
  );
  return [...html.matchAll(re)].map((m) => m[3]);
}

const PAGE_TYPES = [
  'index.html', // root landing (S-website-11 ceremony page)
  '404.html', // root 404 shim (no ceremony of its own — the pass must reach it)
  'alpha-kit/index.html', // kit landing
  'alpha-kit/features.html', // kit inner page
  'alpha-kit/404.html', // kit 404 (noindex page still ships social meta)
];

test('law 1: every emitted page speaks og:locale, og:site_name and twitter:site exactly once', () => {
  const dir = makeFixture();
  const { code, out } = runBuild(dir);
  assert.equal(code, 0, `fixture build failed:\n${out}`);

  // Named page types first — an explicit per-type census, not a glob that
  // could silently shrink to a vacuous set.
  for (const rel of PAGE_TYPES) {
    const html = readFileSync(join(dir, 'dist', rel), 'utf8');
    assert.ok(html.includes('</head>'), `${rel} carries a head to stamp`);
    for (const [name, attr] of [
      ['og:locale', 'property'],
      ['og:site_name', 'property'],
      ['twitter:site', 'name'],
    ]) {
      const values = tagContents(html, attr, name);
      assert.equal(
        values.length,
        1,
        `${rel} must carry exactly one ${name}, found ${values.length}`,
      );
    }
  }

  // Then the whole artifact: the build's own post-verify law is echoed here,
  // so a pass that shipped the named types but missed some other page reddens
  // both sides.
  const all = globSync('**/*.html', { cwd: join(dir, 'dist') });
  assert.ok(all.length >= PAGE_TYPES.length, 'fixture dist must contain every page type');
  for (const rel of all) {
    const html = readFileSync(join(dir, 'dist', rel), 'utf8');
    for (const [name, attr] of [
      ['og:locale', 'property'],
      ['og:site_name', 'property'],
      ['twitter:site', 'name'],
    ]) {
      assert.equal(
        tagContents(html, attr, name).length,
        1,
        `${rel} must carry exactly one ${name}`,
      );
    }
  }
});

test('law 2: the stamped values are the shared/content.json facts, never re-typed', () => {
  const dir = makeFixture();
  const { code, out } = runBuild(dir);
  assert.equal(code, 0, `fixture build failed:\n${out}`);
  const html = readFileSync(join(dir, 'dist', 'alpha-kit', 'index.html'), 'utf8');
  assert.deepEqual(tagContents(html, 'property', 'og:locale'), [FACTS['og:locale']]);
  assert.deepEqual(tagContents(html, 'property', 'og:site_name'), [FACTS['og:site_name']]);
  assert.deepEqual(tagContents(html, 'name', 'twitter:site'), [FACTS['twitter:site']]);
  // The fact set itself is non-vacuous: a content.json edit that blanked the
  // twitter handle would satisfy the emitter and ship an empty tag.
  assert.match(FACTS['og:locale'], /^[a-z]{2}(-[A-Za-z0-9-]+)*$/);
  assert.ok(FACTS['og:site_name'].length > 0);
  assert.match(FACTS['twitter:site'], /^@[A-Za-z0-9_]{1,15}$/);
});

test('law 3: top-off never overwrites an authored og:site_name', () => {
  const dir = makeFixture();
  const { code, out } = runBuild(dir);
  assert.equal(code, 0, `fixture build failed:\n${out}`);
  const html = readFileSync(join(dir, 'dist', 'alpha-kit', 'features.html'), 'utf8');
  assert.deepEqual(
    tagContents(html, 'property', 'og:site_name'),
    ['Alpha Custom Brand'],
    'an authored kit-name site_name is identity, not a gap to flatten onto the product name',
  );
  // The authored page still gains the two tags it lacked.
  assert.deepEqual(tagContents(html, 'property', 'og:locale'), [FACTS['og:locale']]);
  assert.deepEqual(tagContents(html, 'name', 'twitter:site'), [FACTS['twitter:site']]);
});

test('law 4 (teeth): a duplicated ceremony tag aborts the build, naming the offender', () => {
  const dup =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Alpha — Phlix</title>' +
    '<meta property="og:locale" content="en" /><meta property="og:locale" content="fr" />' +
    '<link rel="stylesheet" href="css/theme.css">' +
    '<script type="application/ld+json">{"@context":"https://schema.org"}</script></head>' +
    '<body><h1>Alpha</h1><script src="js/main.js" defer></script></body></html>';
  const dir = makeFixture({ sitePages: { 'index.html': dup } });
  const { code, out } = runBuild(dir);
  assert.notEqual(code, 0, 'a double og:locale must not ship');
  assert.match(out, /social-meta stamp law \(S-web-028\) failed/);
  assert.match(out, /og:locale ×2/);
});
