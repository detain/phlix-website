// Guard: the build's dist font-url gate (finding phlix-website-003).
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR.
//
// WHY THIS FILE EXISTS
// --------------------
// 36 @font-face src refs across nine shipped kits pointed at files that do not
// exist in the deploy root — refs written against the SOURCE layout
// (`../../shared/assets/…`, `../fonts/…`) or renamed/vendored-later pool files,
// plus three remote fonts.gstatic.com legs that the shipped CSP (font-src
// 'self') refuses to load. Every one of them was a runtime 404: the fonts
// silently fell back, and the pages rendered off-brand.
//
// An authoring-time check cannot see that class: `../../shared/assets/…`
// resolves perfectly well inside the checkout (the pool IS at shared/assets/),
// it just never ships. Only validating the built dist/ catches it. That gate
// lives in tools/build.mjs (assertFontUrlsResolve) and this test pins its
// teeth: it must convict a planted dead ref, stay silent on a clean tree, and
// honour its documented skips (data: URIs, percent-encoded SVG fragments,
// query strings, external URLs) so real shipped CSS — the %23noise filter refs
// inside minified data-URI SVGs — does not false-alarm the deploy.
//
// Run the REAL builder against fixture roots (same law as
// test/css-minify-roundtrip.test.mjs / test/brand-kit-load.test.mjs: a
// reimplementation in the test would drift the day the builder changes).
//
// WHEN THIS FAILS
// ---------------
// If a planted dead ref BUILDS green, the gate was disabled or its regex
// widened — restore the conviction. Do not relax the clean-build arms: they are
// the no-false-positive contract that keeps production deploys sane.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { SITE_URL } from '../tools/gen-sitemap.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'tools', 'build.mjs');

const tempRoots = [];
after(() => {
  // Literal paths owned by THIS file (mkdtempSync results), same cleanup law
  // as test/css-minify-roundtrip.test.mjs. Never a glob, never a variable root.
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

/**
 * A minimal project root tools/build.mjs can run against, with a font pool at
 * shared/assets/fonts/. `css` is the contents of sites/probe/css/base.css.
 */
function makeRoot(css) {
  const dir = mkdtempSync(join(tmpdir(), 'phlix-fonturlgate-'));
  tempRoots.push(dir);
  mkdirSync(join(dir, 'brand-kits'), { recursive: true });
  mkdirSync(join(dir, 'sites', 'probe', 'css'), { recursive: true });
  mkdirSync(join(dir, 'sites', 'probe', 'img'), { recursive: true });
  mkdirSync(join(dir, 'shared', 'assets', 'fonts'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }, null, 2), 'utf8');
  writeFileSync(join(dir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8'), 'utf8');
  writeFileSync(
    join(dir, '404.html'),
    `<html><head><meta name="robots" content="noindex" /></head><body><h1>404</h1><a href="${SITE_URL}/">home</a></body></html>`,
    'utf8',
  );
  writeFileSync(
    join(dir, 'brand-kits', 'probe.js'),
    "export default { slug: 'probe', name: 'probe', colors: { primary: '#112233' } };\n",
    'utf8',
  );
  writeFileSync(
    join(dir, 'brand-kits', 'expected-kits.json'),
    JSON.stringify({ count: 1, kits: ['probe.js'] }, null, 2),
    'utf8',
  );
  writeFileSync(
    join(dir, 'sites', 'probe', 'index.html'),
    '<html><head></head><body>x</body></html>',
    'utf8',
  );
  writeFileSync(join(dir, 'sites', 'probe', 'img', 'og.png'), 'png', 'utf8');
  // One real pool file to aim good refs at.
  writeFileSync(join(dir, 'shared', 'assets', 'fonts', 'good-400-latin.woff2'), 'wOF2fake', 'utf8');
  writeFileSync(join(dir, 'sites', 'probe', 'css', 'base.css'), css, 'utf8');
  return dir;
}

function runBuild(cwd) {
  try {
    execFileSync(process.execPath, [BUILD], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, stderr: '' };
  } catch (err) {
    return { code: err.status ?? 1, stderr: String(err.stderr ?? '') + String(err.message ?? '') };
  }
}

describe('build dist font-url gate (phlix-website-003)', () => {
  it('lets a clean fixture whose refs resolve in the dist layout build green', () => {
    const dir = makeRoot(`
@font-face {
  font-family: 'Good';
  src: url('../../assets/fonts/good-400-latin.woff2') format('woff2');
  font-weight: 400;
}
.x { background: url('../img/og.png); }
`);
    const r = runBuild(dir);
    assert.equal(r.code, 0, `clean fixture must build green:\n${r.stderr}`);
  });

  it('convicts a planted dead font ref — the exact source-layout scheme the finding shipped', () => {
    // ../../shared/assets/… resolves in the CHECKOUT (shared/ is on disk at the
    // root) but never ships: pre-cure, three of these sites built green and
    // 404'd in production. The gate must turn that into a build failure.
    const dir = makeRoot(`
@font-face {
  font-family: 'Ghost';
  src: url('../../shared/assets/fonts/good-400-latin.woff2') format('woff2');
}
`);
    const r = runBuild(dir);
    assert.notEqual(r.code, 0, 'dead dist ref must fail the build — gate disabled?');
    assert.match(r.stderr, /do not resolve/);
    assert.match(r.stderr, /good-400-latin\.woff2/);
    assert.match(r.stderr, /phlix-website-003/);
  });

  it('convicts a ref into the css/fonts/ side-dir scheme thunder-strike shipped', () => {
    const dir = makeRoot(`
@font-face {
  font-family: 'Side';
  src: url('../fonts/never-vendored.woff2') format('woff2');
}
`);
    const r = runBuild(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.stderr, /never-vendored\.woff2/);
  });

  it('honours the documented skips: data: URIs, %23 fragments, external urls, query strings', () => {
    const dir = makeRoot(`
@font-face {
  font-family: 'Ok';
  src: url('../../assets/fonts/good-400-latin.woff2?v=2') format('woff2');
}
.a { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E"); }
.b { background: url('https://cdn.example.test/fonts/ext.woff2') no-repeat; }
.c { mask: url(#inline) }
`);
    const r = runBuild(dir);
    assert.equal(r.code, 0, `skip classes must not alarm the gate:\n${r.stderr}`);
  });

  it('convicts refs that ESCAPE the deploy root, not just missing files', () => {
    const dir = makeRoot(`
@font-face {
  font-family: 'Escape';
  src: url('../../../../etc/passwd') format('woff2');
}
`);
    const r = runBuild(dir);
    assert.notEqual(r.code, 0);
    assert.match(r.stderr, /escapes dist\//);
  });
});
