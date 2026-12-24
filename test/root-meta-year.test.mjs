// Guard: the root page's social/meta ceremony and the build-time year token
// (findings phlix-website-010 / phlix-website-011, S-website-11).
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`).
//
// WHY THIS FILE EXISTS
// --------------------
// Every kit page carries the full link-rel canonical + Open Graph + Twitter
// card ceremony, but the landing page the whole estate is judged by — the root
// index.html — carried none of it (-010): crawlers and link previews saw a
// title-less void where the brand front door should be. The cure is a build
// stamp: tools/build.mjs derives title/description from the root template and
// stamps the ceremony onto dist/index.html, and a template that pre-answers
// the stamp aborts the build rather than shipping two conflicting ceremonies.
//
// And every footer year in the corpus was a hand-maintained literal, so six
// kits shipped stale 2024/2025 copyright lines all through 2026 (-011). The
// cure is a `{{YEAR}}` token: sources keep the token (so tools/check-meta.mjs
// rule 10 can police currency without an annual sweep), and the build expands
// it across the emitted HTML — with a fail-loud residue check, because a page
// that shipped `{{YEAR}}` to a visitor would be worse than any stale year.
//
// The laws below:
//   1. ceremony — a fixture build stamps exactly one canonical onto
//      dist/index.html, og:url mirrors it, og:/twitter: title+description are
//      derived from the template verbatim, the card image resolves to the
//      screenshot the root actually ships, and the block lands ahead of the
//      kit-manifest injection at </head>;
//   2. year expansion — the root footer token and a fixture-kit footer token
//      both become the run year in dist, and zero token residue survives any
//      emitted page;
//   3. teeth — a root template pre-seeded with a canonical aborts the build,
//      naming the double-stamp refusal.
//
// Like test/csp-gate.test.mjs and test/asset-fingerprint.test.mjs, nothing
// here asserts against a pre-existing dist/: each law builds its own fixture
// in a temp root (the repo's own dist/ would race csp-gate law 5 under
// concurrent test files), so they behave identically on a clean CI checkout.

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { globSync } from 'glob';

import { SITE_URL } from '../tools/gen-sitemap.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'tools', 'build.mjs');
const CURRENT_YEAR = String(new Date().getFullYear());

const tempRoots = [];
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

function makeFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'phlix-w11-'));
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
  // Kit page carrying the same footer-token shape the six backlog sites now
  // use, so law 2 proves expansion works on copied site pages, not just root.
  writeFileSync(
    join(dir, 'sites', 'alpha-kit', 'index.html'),
    '<!doctype html><html><head><link rel="stylesheet" href="css/theme.css"><script type="application/ld+json">{"@context":"https://schema.org"}</script></head>' +
      '<body><button id="copy">x</button><p class="footer-copy">&copy; {{YEAR}} Alpha</p><script src="js/main.js" defer></script></body></html>',
    'utf8',
  );
  mkdirSync(join(dir, 'sites', 'alpha-kit', 'img'), { recursive: true });
  writeFileSync(join(dir, 'sites', 'alpha-kit', 'img', 'og.png'), 'png', 'utf8');
  writeFileSync(
    join(dir, 'sites', 'alpha-kit', '404.html'),
    '<html><head><meta name="robots" content="noindex" /></head><body><h1>404</h1></body></html>',
    'utf8',
  );

  // Real root landing template (csp-gate law 4 precedent: build.mjs pins the
  // hero copy against shared/content.json, so a toy stub no longer survives;
  // it also carries the footer-copy token and the ceremony source fields).
  writeFileSync(join(dir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8'), 'utf8');
  writeFileSync(
    join(dir, '404.html'),
    `<html><head><meta charset="utf-8"><meta name="robots" content="noindex" /></head><body><h1>404</h1><a href="${SITE_URL}/">home</a></body></html>`,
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

const metaContent = (html, attr, name) => {
  const re = new RegExp(`<meta\\s+${attr}="${name}"\\s+content="([^"]*)"`);
  const m = re.exec(html);
  assert.ok(m, `dist page missing <meta ${attr}="${name}">`);
  return m[1];
};

test('law 1: the build stamps one canonical + OG + Twitter ceremony onto the root page', () => {
  const dir = makeFixture();
  const { code, out } = runBuild(dir);
  assert.equal(code, 0, `fixture build failed:\n${out}`);
  const dist = readFileSync(join(dir, 'dist', 'index.html'), 'utf8');

  const canonicals = dist.match(/<link rel="canonical"/g) ?? [];
  assert.equal(canonicals.length, 1, 'exactly one canonical may ship on the root page');
  const canonicalHref = /<link rel="canonical" href="([^"]*)"/.exec(dist);
  assert.ok(canonicalHref, 'canonical carries an href');
  assert.equal(canonicalHref[1], `${SITE_URL}/`);

  assert.equal(metaContent(dist, 'property', 'og:type'), 'website');
  assert.equal(metaContent(dist, 'property', 'og:site_name'), 'Phlix');
  assert.equal(metaContent(dist, 'property', 'og:url'), `${SITE_URL}/`);

  const title = /<title>([^<]*)<\/title>/.exec(dist);
  assert.ok(title, 'root page carries a title');
  assert.equal(metaContent(dist, 'property', 'og:title'), title[1]);
  assert.equal(metaContent(dist, 'name', 'twitter:title'), title[1]);

  const description = /<meta\s+name="description"\s+content="([^"]*)"/.exec(dist);
  assert.ok(description, 'root page carries the template description');
  assert.equal(metaContent(dist, 'property', 'og:description'), description[1]);
  assert.equal(metaContent(dist, 'name', 'twitter:description'), description[1]);

  assert.equal(metaContent(dist, 'name', 'twitter:card'), 'summary_large_image');
  const image = `${SITE_URL}/assets/img/phlix-web-app-browse.webp`;
  assert.equal(metaContent(dist, 'property', 'og:image'), image);
  assert.equal(metaContent(dist, 'name', 'twitter:image'), image);
  // The advertised screenshot is a real shipped asset of the repo root — the
  // fixture copies no shared/, so this pins the source fact, not a dist copy.
  assert.ok(
    existsSync(join(ROOT, 'shared', 'assets', 'img', 'phlix-web-app-browse.webp')),
    'og:image must name an asset that actually exists under shared/assets/img',
  );

  // Order law: the ceremony is injected before the kit-manifest script the
  // build attaches at </head> — metadata leads, mechanism follows.
  assert.ok(
    dist.indexOf('<link rel="canonical"') < dist.indexOf('assets/js/kit-manifest.js'),
    'ceremony must land ahead of the kit-manifest injection',
  );
});

test('law 2: {{YEAR}} tokens expand to the run year and no residue ships', () => {
  const dir = makeFixture();
  const { code, out } = runBuild(dir);
  assert.equal(code, 0, `fixture build failed:\n${out}`);
  assert.match(out, /year token: \d+ token\(s\) → \d{4} across \d+ page\(s\)/);

  const root = readFileSync(join(dir, 'dist', 'index.html'), 'utf8');
  assert.ok(
    root.includes(`© ${CURRENT_YEAR} Phlix`),
    `root footer must read the run year (${CURRENT_YEAR})`,
  );
  assert.ok(!root.includes('© {{YEAR}}'), 'root footer token must be consumed');

  const kit = readFileSync(join(dir, 'dist', 'alpha-kit', 'index.html'), 'utf8');
  assert.ok(
    kit.includes(`&copy; ${CURRENT_YEAR} Alpha`),
    `kit footer token must expand to the run year (${CURRENT_YEAR})`,
  );

  for (const page of globSync('**/*.html', { cwd: join(dir, 'dist') })) {
    const html = readFileSync(join(dir, 'dist', page), 'utf8');
    assert.ok(!html.includes('{{YEAR}}'), `${page} shipped an unexpanded {{YEAR}} token`);
  }

  // Source-side fact the expansion law leans on: the root template carries the
  // token (a hard-coded year in the template would satisfy dist and still rot).
  const template = readFileSync(join(ROOT, 'index.html'), 'utf8');
  assert.equal(
    template.split('{{YEAR}}').length - 1,
    1,
    'root template must carry exactly one {{YEAR}} footer token',
  );
});

test('law 3 (teeth): a template that pre-answers the ceremony aborts the build', () => {
  const dir = makeFixture();
  const template = join(dir, 'index.html');
  const before = readFileSync(template, 'utf8');
  writeFileSync(
    template,
    before.replace(
      '</head>',
      '  <link rel="canonical" href="https://example.invalid/" />\n  </head>',
    ),
    'utf8',
  );
  const { code, out } = runBuild(dir);
  assert.notEqual(code, 0, 'a pre-seeded canonical must not ship alongside the stamp');
  assert.match(out, /refuses to double-stamp/);
});
