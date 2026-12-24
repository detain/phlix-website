// Guard: per-kit sitemaps are prefixed slices of the walker that describes them,
// and the S-website-15 build gates (per-kit emission, 404 discipline,
// deployed-only links) really fire.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR — on a
// CLEAN CHECKOUT, so every build-behaviour test here constructs its own fixture
// and runs the REAL tools/build.mjs against it, exactly like test/sitemap-source.test.mjs
// establishes. The one test that reads this checkout's real files (the source
// sitemap census, T1) needs no build: committed `sites/<slug>/sitemap.xml` exist
// in the checkout itself.
//
// WHY THIS FILE EXISTS
// --------------------
// findings phlix-website-016/-017: every `sites/<slug>/sitemap.xml` was a
// hand-committed artifact that `keepInSite` copied verbatim into `dist/`, where
// nothing ever regenerated it. The census: several listed 404.html (a noindex
// page as a crawler destination), one kit's file advertised root-style URLs from
// another era entirely, others drifted from their pages. Meanwhile seven kits
// shipped a themed 404.html with no `noindex` and three with no `<h1>`, and an
// index page card once pointed at a site directory that is never deployed.
//
// The cure has three legs, each pinned here:
//   1. The build now overwrites every emitted kit's dist/sitemap.xml with the
//      slice of its own `<loc>`s from the root walker — stale source copies
//      cannot ship. (Exact page-set per kit, discriminated against the other
//      kit's pages and against the root list.)
//   2. The committed source sitemaps themselves are regenerated to the same
//      canonical walker form and stay pinned: every `<loc>` carries its own
//      slug, no 404 pages — with a planted-bad-loc control proving the
//      validator is not vacuous.
//   3. The two template gates fire on planted defects: a themed 404 without
//      noindex/<h1>, and a shipped page linking an undeployed slug.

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

const tempRoots = [];
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

const validKit = (slug) =>
  `export default { slug: '${slug}', name: '${slug}', colors: { primary: '#112233' } };\n`;
const page = '<html><head></head><body>x</body></html>';
// Real themed 404s carry noindex + an <h1> (the S-website-15 discipline the
// build gates on); fixtures must start from a conforming 404 and plant defects
// deliberately when testing that gate.
const page404 =
  '<html><head><meta name="robots" content="noindex" /></head><body><h1>404</h1></body></html>';

/**
 * Violations of the per-kit sitemap law for one file: every <loc> must carry
 * this slug's own prefix, no 404 page may be advertised, and a sitemap with
 * zero entries is a rot signal, not an empty directory.
 */
function locViolations(xml, slug) {
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const violations = [];
  if (locs.length === 0) violations.push('zero <loc> entries');
  for (const u of locs) {
    if (!u.startsWith(`${SITE_URL}/${slug}/`)) {
      violations.push(`loc lacks its own slug prefix (${slug}): ${u}`);
    }
    if (u.endsWith('/404.html')) violations.push(`noindex 404 page advertised: ${u}`);
  }
  return violations;
}

function sitemapLocs(file) {
  return [...readFileSync(file, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

/**
 * Minimal buildable project root, same shape as test/sitemap-source.test.mjs's
 * fixture, plus deliberate-defect switches for the gate tests:
 *  - staleSitemap: commit a hand-rotted sitemap.xml into that kit's SOURCE dir
 *    (the disease: shipped verbatim unless the build overwrites it);
 *  - badThemed404: give that kit a 404.html without noindex/<h1>;
 *  - deadLinkIn: give that kit's about.html an href to `${deadTarget}/`.
 */
function makeFixture({
  deployed,
  authoredOnly = [],
  staleSitemap = null,
  badThemed404 = null,
  deadLinkIn = null,
  deadTarget = null,
}) {
  const dir = mkdtempSync(join(tmpdir(), 'phlix-perkit-'));
  tempRoots.push(dir);
  mkdirSync(join(dir, 'brand-kits'), { recursive: true });
  mkdirSync(join(dir, 'sites'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }), 'utf8');

  for (const slug of deployed) {
    writeFileSync(join(dir, 'brand-kits', `${slug}.js`), validKit(slug), 'utf8');
    mkdirSync(join(dir, 'sites', slug), { recursive: true });
    const about =
      deadLinkIn === slug
        ? `<html><head></head><body><a href="/${deadTarget}/">dead</a></body></html>`
        : page;
    writeFileSync(join(dir, 'sites', slug, 'index.html'), page, 'utf8');
    writeFileSync(join(dir, 'sites', slug, 'about.html'), about, 'utf8');
    mkdirSync(join(dir, 'sites', slug, 'img'), { recursive: true });
    writeFileSync(join(dir, 'sites', slug, 'img', 'og.png'), 'png', 'utf8');
    writeFileSync(
      join(dir, 'sites', slug, '404.html'),
      badThemed404 === slug ? page : page404,
      'utf8',
    );
    if (staleSitemap === slug) {
      // The historical disease, committed verbatim: a foreign slug, a 404 page,
      // and none of this kit's real pages.
      writeFileSync(
        join(dir, 'sites', slug, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
          `  <url>\n    <loc>${SITE_URL}/some-other-era/</loc>\n  </url>\n` +
          `  <url>\n    <loc>${SITE_URL}/${slug}/404.html</loc>\n  </url>\n</urlset>\n`,
        'utf8',
      );
    }
  }
  for (const slug of authoredOnly) {
    mkdirSync(join(dir, 'sites', slug), { recursive: true });
    writeFileSync(join(dir, 'sites', slug, 'index.html'), page, 'utf8');
    writeFileSync(join(dir, 'sites', slug, 'about.html'), page, 'utf8');
  }

  writeFileSync(
    join(dir, 'brand-kits', 'expected-kits.json'),
    JSON.stringify({ count: deployed.length, kits: deployed.map((s) => `${s}.js`).sort() }),
    'utf8',
  );
  // Real landing template — build.mjs pins its hero copy (assertLandingHero).
  writeFileSync(join(dir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8'), 'utf8');
  writeFileSync(
    join(dir, '404.html'),
    `<html><head><meta name="robots" content="noindex" /></head>` +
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

const DEPLOYED = ['alpha-kit', 'beta-kit'];
const AUTHORED_ONLY = ['gamma-authored'];

test('every committed sites/<slug>/sitemap.xml is slug-prefixed and 404-free (source census)', () => {
  // This is the pin the step demands: no per-kit sitemap loc lacks its slug.
  // Reads the CHECKOUT (committed artifacts), so it is meaningful on a clean
  // CI checkout with no build — the files under test ARE the inputs.
  const files = globSync('sites/*/sitemap.xml', { cwd: ROOT }).sort();
  assert.ok(files.length > 0, 'no committed per-kit sitemaps to census');
  const offenders = [];
  for (const rel of files) {
    const slug = rel.split('/')[1];
    const violations = locViolations(readFileSync(join(ROOT, rel), 'utf8'), slug);
    if (violations.length) offenders.push(`${rel}:\n    ${violations.join('\n    ')}`);
  }
  assert.deepEqual(offenders, [], `${offenders.length} committed sitemap(s) break the per-kit law`);
});

test('the census validator convicts a planted bad loc (non-vacuity of the pin above)', () => {
  // Without this control the test above could be silently unfalsifiable: an
  // empty file list, a wrong glob, or a validator that never returns findings
  // all read as "green" while the disease ships.
  const anyReal = globSync('sites/*/sitemap.xml', { cwd: ROOT }).sort()[0];
  assert.ok(anyReal, 'no committed per-kit sitemaps to plant against');
  const slug = anyReal.split('/')[1];
  const good = readFileSync(join(ROOT, anyReal), 'utf8');
  assert.deepEqual(
    locViolations(good, slug),
    [],
    'the real file the tooth plants into is not canonical',
  );
  const planted = good.replace(/<loc>[^<]+<\/loc>/, `<loc>${SITE_URL}/planted-foreign-slug/</loc>`);
  const violations = locViolations(planted, slug);
  assert.ok(violations.length > 0, 'validator waved through a planted foreign-slug loc');
  // A planted 404 page must be convicted by the same law.
  const planted404 = good.replace(/<loc>[^<]+<\/loc>/, `<loc>${SITE_URL}/${slug}/404.html</loc>`);
  assert.ok(
    locViolations(planted404, slug).some((v) => v.includes('404')),
    'validator waved through a planted 404 loc',
  );
});

test('the build overwrites stale per-kit sitemaps with exact per-kit slices of the walker', () => {
  const dir = makeFixture({
    deployed: DEPLOYED,
    authoredOnly: AUTHORED_ONLY,
    staleSitemap: 'alpha-kit',
  });
  const built = runBuild(dir);
  assert.equal(built.code, 0, `expected a clean build, got:\n${built.out}`);

  // The stale committed copy really was in the source tree and shipped into
  // dist/ before this law existed — prove the input, then prove the overwrite.
  const alphaXml = join(dir, 'dist', 'alpha-kit', 'sitemap.xml');
  assert.ok(existsSync(alphaXml), 'the build emitted no per-kit sitemap for alpha-kit');
  const alphaLocs = sitemapLocs(alphaXml);
  assert.deepEqual(
    [...alphaLocs].sort(),
    [`${SITE_URL}/alpha-kit/`, `${SITE_URL}/alpha-kit/about.html`].sort(),
    'alpha-kit sitemap is not the exact slice of its own shipped pages',
  );
  assert.ok(
    !alphaLocs.some((u) => u.includes('planted-foreign-slug') || u.includes('some-other-era')),
    'the stale committed sitemap survived the build into dist/',
  );

  // Both kits slice independently: alpha's file must not carry beta's pages and
  // vice versa (a root-list copy into each kit would satisfy "a sitemap exists"
  // while lying about every kit).
  const betaLocs = sitemapLocs(join(dir, 'dist', 'beta-kit', 'sitemap.xml'));
  assert.deepEqual(
    [...betaLocs].sort(),
    [`${SITE_URL}/beta-kit/`, `${SITE_URL}/beta-kit/about.html`].sort(),
    'beta-kit sitemap is not its own slice',
  );
  assert.notDeepEqual(alphaLocs, betaLocs, 'two kits received identical per-kit sitemaps');

  // The root sitemap keeps describing the WHOLE site (gallery entry included) —
  // this law slices it, it does not replace it.
  const rootLocs = sitemapLocs(join(dir, 'dist', 'sitemap.xml'));
  assert.ok(rootLocs.includes(`${SITE_URL}/`), 'root sitemap lost the gallery entry');
  assert.ok(rootLocs.includes(`${SITE_URL}/alpha-kit/`));
  assert.ok(rootLocs.includes(`${SITE_URL}/beta-kit/about.html`));
  assert.notDeepEqual(rootLocs, alphaLocs, 'the per-kit sitemap equals the site-wide list');

  // An authored-but-undeployed site gets no dist dir and therefore no sitemap.
  assert.ok(!existsSync(join(dir, 'dist', 'gamma-authored')), 'undeployed site was emitted');
});

test('the 404-discipline gate convicts a themed 404 without noindex/<h1>', () => {
  const dir = makeFixture({ deployed: DEPLOYED, badThemed404: 'beta-kit' });
  const built = runBuild(dir);
  assert.notEqual(built.code, 0, 'a 404 page lacking noindex and <h1> shipped green');
  assert.match(built.out, /404 template discipline/);
  assert.match(built.out, /beta-kit\/404\.html/);
});

test('the deployed-only-links gate convicts a shipped page linking an undeployed slug', () => {
  const dir = makeFixture({
    deployed: DEPLOYED,
    authoredOnly: AUTHORED_ONLY,
    deadLinkIn: 'alpha-kit',
    deadTarget: 'gamma-authored',
  });
  const built = runBuild(dir);
  assert.notEqual(built.code, 0, 'a shipped page linked an undeployed site directory green');
  assert.match(built.out, /deployed-only links law/);
  assert.match(built.out, /gamma-authored/);
});
