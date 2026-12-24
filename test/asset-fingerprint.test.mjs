// Guard: every same-tree CSS/JS reference an emitted page carries is
// fingerprinted with `?v=<sha8>` over the file's FINAL dist bytes
// (finding phlix-website-040, S-website-31).
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`).
//
// WHY THIS FILE EXISTS
// --------------------
// GitHub Pages serves no custom cache headers (`_headers` is inert — see the
// note in tools/build.mjs and csp-gate law 2), and the asset scheme shipped
// with ZERO cache-busting pins: pages pointed at literal `css/theme.css` /
// `js/main.js`. A deploy that changes those bytes can therefore keep serving
// visitors a stale cached copy indefinitely. The cure is a build-time content
// fingerprint: the build stamps `?v=<sha8>` (first 8 hex of SHA-256 over the
// file as it ships) onto every same-tree `.css`/`.js` href/src it can resolve
// inside dist/.
//
// The laws below:
//   1. a fixture build stamps exactly the resolvable refs — byte-exact sha8
//      agreement with the shipped file, dead refs stay BARE (linkcheck must
//      still see them red, not laundered), and non-css/js refs (ld+json blobs,
//      og.png) are untouched;
//   2. determinism — two consecutive builds produce an identical stamp map,
//      so the fingerprint never churns dist content on no-change rebuilds;
//   3. teeth — mutating one asset's bytes moves ONLY that asset's query, and
//      a per-asset hash cannot be smuggled in as a single global token;
//   4. the REAL tree build leaves zero resolvable bare css/js refs anywhere
//      under dist/ (the denominator is the dist glob itself, not a curated
//      sample) and the shipped dyson-sphere landing proves the positive form.
//
// Like test/csp-gate.test.mjs, nothing here asserts against a pre-existing
// dist/: laws 1-3 build their own fixture and law 4 builds the REAL inputs
// into a private temp root (test/root-value-prop.test.mjs's pattern — the
// repo's own dist/ would race csp-gate law 5 under concurrent test files),
// so they behave identically on a clean CI checkout.

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { globSync } from 'glob';

import { SITE_URL } from '../tools/gen-sitemap.mjs';

// The Pages base path the 404 shim/manifest pair is welded to since
// S-web-035 (site-absolute, host-free); same derivation as BASE_PATH in
// tools/build.mjs.
const BASE_PATH = new URL(SITE_URL).pathname.replace(/\/+$/, '');

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'tools', 'build.mjs');

const tempRoots = [];
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

function makeFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'phlix-w31-'));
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
  writeFileSync(
    join(dir, 'sites', 'alpha-kit', 'index.html'),
    '<!doctype html><html><head><link rel="stylesheet" href="css/theme.css"><script type="application/ld+json">{"@context":"https://schema.org"}</script></head>' +
      '<body><button id="copy">x</button><script src="js/main.js" defer></script></body></html>',
    'utf8',
  );
  mkdirSync(join(dir, 'sites', 'alpha-kit', 'img'), { recursive: true });
  writeFileSync(join(dir, 'sites', 'alpha-kit', 'img', 'og.png'), 'png', 'utf8');
  writeFileSync(
    join(dir, 'sites', 'alpha-kit', '404.html'),
    // Conforming themed 404 (S-website-15 discipline: noindex + <h1>) so the
    // fixture build passes that gate while the fingerprint laws are measured.
    '<html><head><meta name="robots" content="noindex" /></head><body><h1>404</h1></body></html>',
    'utf8',
  );

  // Real root landing template (csp-gate law 4 precedent: build.mjs pins the
  // hero copy against shared/content.json, so a toy stub no longer survives).
  writeFileSync(join(dir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8'), 'utf8');
  // Root 404 template carrying the mandatory no-JS fallback link plus a DEAD
  // relative script the fixture never ships — law 1 pins it stays bare. The
  // noindex + <h1> come from the S-website-15 404 discipline the build gates.
  writeFileSync(
    join(dir, '404.html'),
    `<html><head><meta charset="utf-8"><meta name="robots" content="noindex" /><script src="js/shim.js" defer></script></head><body><h1>404</h1><a href="${SITE_URL}/">home</a></body></html>`,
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

const sha8 = (abs) =>
  createHash('sha256').update(readFileSync(abs)).digest('hex').slice(0, 8);

const REF_ATTR = /\b(?:href|src)="([^"]+)"/g;

/**
 * Every css/js href/src in every emitted page, parsed to
 * { page, value, base, query } (query null when bare).
 */
function cssJsRefs(dist) {
  const out = [];
  for (const page of globSync('**/*.html', { cwd: dist })) {
    const html = readFileSync(join(dist, page), 'utf8');
    for (const match of html.matchAll(REF_ATTR)) {
      const m = match[1].match(/^(.*\.(?:css|js))(?:\?v=([0-9a-f]{8}))?$/);
      if (m) out.push({ page, value: match[1], base: m[1], query: m[2] ?? null });
    }
  }
  return out;
}

/** Resolve a ref value to its dist file, or null for non-same-tree forms. */
function refFile(dist, page, base) {
  if (BASE_PATH && base.startsWith(BASE_PATH + '/')) {
    // Site-absolute under the Pages base path (the 404 shim/manifest pair,
    // S-web-035): dist/ is the base-path root. Tested before the root-relative
    // veto — these refs start with `/` by definition.
    return join(dist, base.slice(BASE_PATH.length + 1));
  }
  if (SITE_URL && base.startsWith(SITE_URL + '/')) {
    return join(dist, base.slice(SITE_URL.length + 1));
  }
  if (/^(?:data:|javascript:|mailto:|#|\/|https?:\/\/)/i.test(base)) return null;
  const abs = resolve(dirname(join(dist, page)), base);
  return abs === dist || abs.startsWith(dist + '/') ? abs : null;
}

/** base→query map for refs on a given page (fixture lookups). */
function pageStamps(dist, page) {
  const map = new Map();
  for (const ref of cssJsRefs(dist)) {
    if (ref.page === page) map.set(ref.base, ref.query);
  }
  return map;
}

test('law 1: a fixture build stamps resolvable refs byte-exactly and leaves the rest alone', () => {
  const dir = makeFixture();
  const built = runBuild(dir);
  assert.equal(built.code, 0, `expected a clean build, got:\n${built.out}`);
  const dist = join(dir, 'dist');

  const kit = readFileSync(join(dist, 'alpha-kit', 'index.html'), 'utf8');
  // Positive, byte-exact: the query equals the SHA-256 prefix of the SHIPPED
  // (post-minify) file, re-hashed independently here.
  assert.match(kit, /href="css\/theme\.css\?v=[0-9a-f]{8}"/, 'theme.css ref not fingerprinted');
  assert.match(kit, /src="js\/main\.js\?v=[0-9a-f]{8}"/, 'main.js ref not fingerprinted');
  assert.equal(
    kit.match(/href="css\/theme\.css\?v=([0-9a-f]{8})"/)[1],
    sha8(join(dist, 'alpha-kit', 'css', 'theme.css')),
    'theme.css query does not match its shipped bytes',
  );
  assert.equal(
    kit.match(/src="js\/main\.js\?v=([0-9a-f]{8})"/)[1],
    sha8(join(dist, 'alpha-kit', 'js', 'main.js')),
    'main.js query does not match its shipped bytes',
  );

  // Non-css/js content untouched: the ld+json island kept its exact shape and
  // the og.png ref is not a css/js ref at all (absent from the census).
  assert.ok(kit.includes('<script type="application/ld+json">'), 'ld+json block was disturbed');
  assert.ok(
    cssJsRefs(dist).every((r) => !r.base.endsWith('.png')),
    'a .png ref leaked into the css/js fingerprint pass',
  );

  // Dead refs stay BARE: the fixture ships no shared/assets, so the rewritten
  // gallery ref has no file; the root 404's js/shim.js never had one.
  const root404 = pageStamps(dist, '404.html');
  assert.equal(root404.get('js/shim.js'), null, 'planted dead js/shim.js was laundered');
  assert.match(
    readFileSync(join(dist, '404.html'), 'utf8'),
    /src="js\/shim\.js"/,
    'dead ref lost its exact bare form',
  );
  const rootIndex = pageStamps(dist, 'index.html');
  if (rootIndex.has('assets/js/gallery.js')) {
    assert.equal(
      rootIndex.get('assets/js/gallery.js'),
      null,
      'gallery.js is dead in this fixture (no shared/) — it must stay BARE for linkcheck',
    );
  }
  // Site-absolute (BASE_PATH) manifest injected into dist/404.html exists →
  // stamped (S-web-035: the weld is host-free so mirrors keep the 404 story).
  const manifestBase = `${BASE_PATH}/assets/js/error-manifest.js`;
  assert.equal(
    root404.get(manifestBase),
    sha8(join(dist, 'assets', 'js', 'error-manifest.js')),
    'site-absolute error-manifest.js ref was not byte-exactly stamped',
  );

  // Universal negative: no bare ref in the whole fixture dist resolves to a
  // shipped file.
  for (const ref of cssJsRefs(dist)) {
    if (ref.query) continue;
    const target = refFile(dist, ref.page, ref.base);
    assert.ok(
      !(target && existsSync(target)),
      `${ref.page}: bare ref ${ref.value} points at a file that EXISTS — it escaped fingerprinting`,
    );
  }
});

test('law 2: two builds of the same inputs produce an identical stamp map', () => {
  const dir = makeFixture();
  assert.equal(runBuild(dir).code, 0, 'first fixture build failed');
  const first = cssJsRefs(join(dir, 'dist'))
    .map((r) => `${r.page}\u0000${r.value}`)
    .sort();
  assert.equal(runBuild(dir).code, 0, 'second fixture build failed');
  const second = cssJsRefs(join(dir, 'dist'))
    .map((r) => `${r.page}\u0000${r.value}`)
    .sort();
  assert.deepEqual(second, first, 'fingerprint churned between two builds of identical inputs');
  assert.ok(first.length >= 3, `fixture css/js census is suspiciously empty: ${first.length}`);
});

test('law 3: mutating one asset moves its query and nobody else’s', () => {
  const dir = makeFixture();
  assert.equal(runBuild(dir).code, 0, 'baseline fixture build failed');
  const before = pageStamps(join(dir, 'dist'), 'alpha-kit/index.html');
  assert.ok(before.get('css/theme.css') && before.get('js/main.js'), 'baseline stamps missing');

  writeFileSync(
    join(dir, 'sites', 'alpha-kit', 'js', 'main.js'),
    'console.log("BETA");\n',
    'utf8',
  );
  assert.equal(runBuild(dir).code, 0, 'rebuild after asset mutation failed');
  const after = pageStamps(join(dir, 'dist'), 'alpha-kit/index.html');

  assert.notEqual(
    after.get('js/main.js'),
    before.get('js/main.js'),
    'main.js bytes changed and its fingerprint did NOT — the version is not content',
  );
  assert.equal(
    after.get('css/theme.css'),
    before.get('css/theme.css'),
    'an untouched asset changed version — the hash is not per-asset',
  );
});

test('law 4: the real inputs build with zero resolvable bare css/js refs in dist/', () => {
  // Real inputs are built into a PRIVATE temp root (test/root-value-prop.test.mjs
  // pattern): node --test runs test FILES concurrently, and tools/build.mjs
  // rm-recreates its dist/ first, so a second law measuring the repo's own
  // dist/ would race csp-gate law 5's build. The inputs are symlinks to the
  // real tree, so this law still measures everything that ships.
  const dir = mkdtempSync(join(tmpdir(), 'phlix-w31-real-'));
  tempRoots.push(dir);
  for (const name of ['brand-kits', 'sites', 'shared']) {
    symlinkSync(join(ROOT, name), join(dir, name), 'dir');
  }
  for (const name of ['404.html', '_headers', 'index.html']) {
    symlinkSync(join(ROOT, name), join(dir, name), 'file');
  }
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }), 'utf8');

  const built = runBuild(dir);
  assert.equal(built.code, 0, `real inputs must build:\n${built.out}`);
  const dist = join(dir, 'dist');

  // Positive form on a real shipped landing (the finding's own acceptance).
  const dyson = readFileSync(join(dist, 'dyson-sphere', 'index.html'), 'utf8');
  assert.match(
    dyson,
    /src="js\/main\.js\?v=[0-9a-f]{8}"/,
    'dyson-sphere landing does not fingerprint its main.js',
  );
  assert.match(
    dyson,
    /href="css\/theme\.css\?v=[0-9a-f]{8}"/,
    'dyson-sphere landing does not fingerprint its theme.css',
  );
  assert.equal(
    dyson.match(/src="js\/main\.js\?v=([0-9a-f]{8})"/)[1],
    sha8(join(dist, 'dyson-sphere', 'js', 'main.js')),
    'dyson-sphere main.js query does not match its shipped bytes',
  );

  // Universal negative law over the WHOLE dist glob (denominator = artifact):
  // no bare css/js ref may resolve to a real file.
  const bare = cssJsRefs(dist).filter((r) => !r.query);
  for (const ref of bare) {
    const target = refFile(dist, ref.page, ref.base);
    assert.ok(
      !(target && existsSync(target)),
      `${ref.page}: bare ref ${ref.value} resolves inside dist/ — fingerprint pass missed a page class`,
    );
  }
  // And the census must be non-trivial at the site's real scale.
  assert.ok(cssJsRefs(dist).length >= 2000, 'real css/js ref census collapsed');
});
