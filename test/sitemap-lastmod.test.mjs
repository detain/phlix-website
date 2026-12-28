// Gate: the `<lastmod>` feature (finding phlix-website-041) ships a TRUTHFUL
// per-page commit date on a full-history git checkout, and the honest bare
// <loc> form everywhere else — never a fabricated or mis-aimed signal.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR.
//
// WHY THIS FILE EXISTS (r1 MAJOR-1)
// --------------------------------
// The landing commit announced "Build gate: dist/sitemap.xml now carries 645
// <lastmod>" — and no gate existed: nothing anywhere asserted the tag count,
// the per-source derivation, or the bare-when-truthless arms. This file is that
// gate, and its four arms each convict one real defect:
//
//   A. NON-GIT FIXTURE (r1 MAJOR-2): build.mjs is aimable at a /tmp fixture via
//      process.cwd(), but buildSitemap defaulted to gen-sitemap's own module
//      root — so a fixture's sitemap leaked the real checkout's date onto the
//      root-gallery entry. A fixture build must emit ZERO <lastmod>: sources it
//      cannot vouch for are absent from its history, full stop.
//   B. GIT FIXTURE, FULL HISTORY (r1 MAJOR-1): <lastmod> count == <loc> count
//      on the root AND every per-kit sitemap, and every value equals
//      `git log -1 --format=%cI -- <source>` for that entry's own page —
//      derived per source, not a uniform stamp. The fixture's two commits carry
//      two different fixed dates and BOTH must show up, which is what keeps a
//      one-date blanket from satisfying the equality vacuously.
//   C. SHALLOW CLONE (r1 MAJOR-3): a depth-1 checkout lists the whole tree
//      under ONE graft committer date — every <lastmod> would read "deployed
//      today", the exact undifferentiated mass the feature removes. Shallow ⇒
//      bare. (S-web-029: the Pages PUBLISH build now checks out with
//      fetch-depth: 0, so the deployed map carries real per-page dates; the
//      shallow shape stays the audit jobs' corpora and must stay bare.)
//   D. REAL CHECKOUT SPOT: whatever this repo happens to be (full history in a
//      dev clone, shallow in CI, absent in a tarball), the root entry's tag is
//      either byte-equal to its own `git log -1 %cI` or absent — never any
//      other value.
//
// The CI checkout is shallow by design, so arm B builds its OWN git history in
// /tmp with pinned dates: hermetic, deterministic, and identical in behavior
// whether or not the outer checkout has commits. Nothing here reads a pre-built
// dist/ — every sitemap is produced by running the real tools/build.mjs.

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

import { SITE_URL, buildSitemap } from '../tools/gen-sitemap.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'tools', 'build.mjs');

const tempRoots = [];
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

const validKit = (slug) =>
  `export default { slug: '${slug}', name: '${slug}', colors: { primary: '#112233' } };\n`;
const page = '<html><head></head><body>x</body></html>';
// A 404 stub must satisfy the S-website-15 404-discipline gate (noindex + <h1>),
// exactly like every real themed 404 in sites/*/404.html.
const page404 =
  '<html><head><meta name="robots" content="noindex" /></head><body><h1>404</h1></body></html>';

const DEPLOYED = ['alpha-kit', 'beta-kit'];
// Fixed dates: arm B asserts these exact strings, so the fixture's history is
// fully deterministic regardless of when or where the suite runs.
const DATE1 = '2020-01-01T00:00:00+00:00';
const DATE2 = '2021-06-15T12:30:00+00:00';

/**
 * A minimal but real project root that `tools/build.mjs` can be aimed at —
 * same layout as test/sitemap-source.test.mjs (kit + site subtree per deployed
 * slug, pinned root landing template, root 404 shim), because this gate must
 * exercise the same build path that suite already certifies. NOT a git repo
 * until makeGitHistory() says so.
 */
function makeFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'phlix-sitemap-lastmod-'));
  tempRoots.push(dir);
  mkdirSync(join(dir, 'brand-kits'), { recursive: true });
  mkdirSync(join(dir, 'sites'), { recursive: true });
  // phlix-website is "type": "module"; the fixture must be too, or Node's ESM
  // syntax detection treats the kits differently than it does in the real repo.
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }), 'utf8');

  for (const slug of DEPLOYED) {
    writeFileSync(join(dir, 'brand-kits', `${slug}.js`), validKit(slug), 'utf8');
    mkdirSync(join(dir, 'sites', slug), { recursive: true });
    writeFileSync(join(dir, 'sites', slug, 'index.html'), page, 'utf8');
    writeFileSync(join(dir, 'sites', slug, 'about.html'), page, 'utf8');
    mkdirSync(join(dir, 'sites', slug, 'img'), { recursive: true });
    writeFileSync(join(dir, 'sites', slug, 'img', 'og.png'), 'png', 'utf8');
    // 404s are reached only through the root shim and carry noindex, so they
    // must never reach the sitemap. Present here so that exclusion is tested.
    writeFileSync(join(dir, 'sites', slug, '404.html'), page404, 'utf8');
  }

  writeFileSync(
    join(dir, 'brand-kits', 'expected-kits.json'),
    JSON.stringify({ count: DEPLOYED.length, kits: DEPLOYED.map((s) => `${s}.js`).sort() }),
    'utf8',
  );
  // Real landing template — build.mjs pins its hero copy against
  // shared/content.json (assertLandingHero, M-WEBSITE-05); a stub throws.
  writeFileSync(join(dir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8'), 'utf8');
  writeFileSync(
    join(dir, '404.html'),
    `<html><head><meta name="robots" content="noindex" /></head>` +
      `<body><h1>404</h1><a href="${SITE_URL}/">home</a></body></html>`,
    'utf8',
  );
  return dir;
}

/** Run the real build in `cwd`; never throws, always reports what happened. */
function runBuild(cwd) {
  try {
    return { code: 0, out: execFileSync(process.execPath, [BUILD], { cwd, encoding: 'utf8' }) };
  } catch (e) {
    return { code: e.status ?? 1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
}

/**
 * git, hermetic: identity, signing, and hooks are pinned per call so no user or
 * system config can change what these tests commit or observe. `core.hooksPath`
 * points at a directory that never exists, so hooks are structurally absent.
 * Throws on failure — every call site below wants the loud version.
 */
function git(cwd, args, env = {}) {
  return execFileSync(
    'git',
    [
      '-c',
      'user.name=Fixture Person',
      '-c',
      'user.email=fixture@example.invalid',
      '-c',
      'commit.gpgsign=false',
      '-c',
      `core.hooksPath=${join(cwd, '.no-such-hooks')}`,
      ...args,
    ],
    {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  ).trim();
}

/** Commit 1 lays down the whole fixture at DATE1; commit 2 touches exactly
 *  one page (sites/alpha-kit/about.html) at DATE2. */
function makeGitHistory(dir) {
  git(dir, ['init', '-b', 'main']);
  git(dir, ['add', '.']);
  git(dir, ['commit', '-m', 'fixture init'], {
    GIT_AUTHOR_DATE: DATE1,
    GIT_COMMITTER_DATE: DATE1,
  });
  appendFileSync(join(dir, 'sites', 'alpha-kit', 'about.html'), '<!-- touched -->\n', 'utf8');
  git(dir, ['add', 'sites/alpha-kit/about.html']);
  git(dir, ['commit', '-m', 'touch alpha about'], {
    GIT_AUTHOR_DATE: DATE2,
    GIT_COMMITTER_DATE: DATE2,
  });
  return dir;
}

/**
 * Parse a sitemap into url → lastmod-or-null, certifying structural integrity
 * on the way in: every <url> carries exactly one <loc> and at most one
 * <lastmod>, tag counts agree with the entry count, and no URL repeats.
 */
function parseSitemap(xml) {
  const locs = (xml.match(/<loc>/g) ?? []).length;
  const urls = (xml.match(/<url>/g) ?? []).length;
  const mods = (xml.match(/<lastmod>/g) ?? []).length;
  assert.ok(locs > 0, 'the emitted sitemap has no <loc> entries at all');
  assert.equal(locs, urls, '<loc> count does not equal <url> count');
  assert.ok(mods <= locs, 'more <lastmod> than <url>');
  const entries = new Map();
  for (const m of xml.matchAll(
    /<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?\s*<\/url>/g,
  )) {
    assert.ok(!entries.has(m[1]), `duplicate <loc> ${m[1]}`);
    entries.set(m[1], m[2] ?? null);
  }
  assert.equal(entries.size, locs, '<url> blocks did not all parse');
  return { locs, mods, entries };
}

function readSitemap(dir, rel = 'sitemap.xml') {
  return parseSitemap(readFileSync(join(dir, 'dist', rel), 'utf8'));
}

/** The private sourcePathFor() mapping restated for independent verification:
 *  these tests compute their own expectations, they do not import the answer. */
function expectedSource(url) {
  if (url === `${SITE_URL}/`) return 'index.html';
  const rel = url.slice(SITE_URL.length + 1);
  return join('sites', rel.endsWith('/') ? `${rel}index.html` : rel);
}

/** Is `dir` inside a git checkout at all, and is that checkout shallow? */
function shallowState(dir) {
  try {
    return git(dir, ['rev-parse', '--is-shallow-repository']) === 'true';
  } catch {
    return null; // not a repo
  }
}

// --------------------------------------------------------------------------
// A. Non-git fixture: zero <lastmod>, anywhere. (Convicts the MAJOR-2 leak:
//    pre-fix, the root-gallery entry carried THIS checkout's index.html date.)
// --------------------------------------------------------------------------
test('a non-git fixture build emits ZERO <lastmod> — not one leaked from this checkout', () => {
  const dir = makeFixture();
  assert.equal(
    shallowState(dir),
    null,
    'fixture unexpectedly sits in a git checkout — arm is vacuous',
  );

  const built = runBuild(dir);
  assert.equal(built.code, 0, `expected a clean build, got:\n${built.out}`);

  const root = readSitemap(dir);
  assert.equal(root.mods, 0, 'a <lastmod> appeared in a sitemap built from a NON-GIT tree');
  assert.ok(
    root.entries.has(`${SITE_URL}/`),
    'root gallery entry missing — the very entry the MAJOR-2 leak touched',
  );
  assert.equal(
    root.entries.get(`${SITE_URL}/`),
    null,
    'MAJOR-2 leak: the root gallery entry carries a lastmod sourced from a foreign checkout',
  );

  for (const slug of DEPLOYED) {
    const kit = readSitemap(dir, `${slug}/sitemap.xml`);
    assert.equal(kit.mods, 0, `per-kit sitemap for ${slug} leaked <lastmod> on a non-git build`);
  }
});

// --------------------------------------------------------------------------
// B. Full-history git fixture: count equality AND per-source equality.
// --------------------------------------------------------------------------
test('a full-history git checkout emits <lastmod> == <loc> count, each equal to its own git log -1 %cI', () => {
  const dir = makeGitHistory(makeFixture());
  assert.equal(shallowState(dir), false, 'arm B fixture is unexpectedly shallow — arm is vacuous');

  const built = runBuild(dir);
  assert.equal(built.code, 0, `expected a clean build, got:\n${built.out}`);

  const root = readSitemap(dir);
  assert.equal(root.mods, root.locs, 'full-history git build: some <loc> has no <lastmod>');

  // Per-source equality against the repo itself — expectations are recomputed
  // from git here, not taken from anything build.mjs produced.
  for (const [url, mod] of root.entries) {
    const truth = git(dir, ['log', '-1', '--format=%cI', '--', expectedSource(url)]);
    assert.ok(truth.length > 0, `no git date for ${url} — its source is untracked in the fixture`);
    assert.equal(
      mod,
      truth,
      `<lastmod> for ${url} disagrees with git log -1 --format=%cI -- ${expectedSource(url)}`,
    );
  }

  // The two fixture dates must BOTH be observable: an all-DATE1 blanket (old
  // cache, uniform stamp) or an all-DATE2 blanket both satisfy count equality
  // while lying about every page they did not touch.
  //
  // Instant compare, not string compare: `git log --format=%cI` renders the UTC
  // offset as `Z` from git 2.56 (runner ubuntu-26.04 image 20261129) but as
  // `+00:00` on older git — the same instant, different spelling. The
  // per-source loop above is byte-equal by construction because both sides
  // come from the fixture's own git; comparing against the literal DATE
  // constants here pins a point in time, and pinning one git version's
  // formatting would convict correct dates on another. A missing entry parses
  // to NaN and still convicts.
  assert.equal(
    Date.parse(root.entries.get(`${SITE_URL}/alpha-kit/about.html`)),
    Date.parse(DATE2),
    'the page commit 2 touched lost its newer date',
  );
  assert.equal(
    Date.parse(root.entries.get(`${SITE_URL}/`)),
    Date.parse(DATE1),
    'untouched root index.html picked up commit 2 — uniform stamp',
  );
  assert.equal(
    Date.parse(root.entries.get(`${SITE_URL}/beta-kit/`)),
    Date.parse(DATE1),
    'untouched beta page picked up commit 2 — uniform stamp',
  );

  for (const slug of DEPLOYED) {
    const kit = readSitemap(dir, `${slug}/sitemap.xml`);
    assert.equal(kit.mods, kit.locs, `per-kit sitemap for ${slug}: <lastmod> count != <loc> count`);
  }
});

// --------------------------------------------------------------------------
// C. Shallow clone (the CI/Pages deploy shape): zero <lastmod> despite a
//    real .git. Convicts the MAJOR-3 uniform-graft leak.
// --------------------------------------------------------------------------
test('a shallow clone emits ZERO <lastmod> — a graft date is a deploy stamp, not a signal', () => {
  const full = makeGitHistory(makeFixture());

  // Clone target: reserve a path under tmpdir, remove it, let git clone create
  // it fresh (clone refuses a pre-existing non-empty directory).
  const shallow = mkdtempSync(join(tmpdir(), 'phlix-sitemap-shallow-'));
  tempRoots.push(shallow);
  rmSync(shallow, { recursive: true, force: true });
  git(tmpdir(), ['clone', '--depth', '1', `file://${full}`, shallow]);
  assert.equal(shallowState(shallow), true, 'arm C clone is not shallow — arm is vacuous');

  const built = runBuild(shallow);
  assert.equal(built.code, 0, `expected a clean build, got:\n${built.out}`);

  const root = readSitemap(shallow);
  assert.equal(
    root.mods,
    0,
    'shallow build shipped <lastmod>: every page would claim the graft (deploy) date',
  );
  assert.equal(
    root.entries.get(`${SITE_URL}/`),
    null,
    'root gallery entry carries a shallow-graft lastmod',
  );
  for (const slug of DEPLOYED) {
    const kit = readSitemap(shallow, `${slug}/sitemap.xml`);
    assert.equal(kit.mods, 0, `per-kit sitemap for ${slug} shipped <lastmod> from a shallow graft`);
  }
});

// --------------------------------------------------------------------------
// D. This checkout, whatever it is: truthful or honestly absent, never forged.
// --------------------------------------------------------------------------
test('this checkout answers for its own root entry — byte-equal to git log or honestly bare', () => {
  const root = parseSitemap(buildSitemap([`${SITE_URL}/`], ROOT));
  const state = shallowState(ROOT);
  if (state === false) {
    assert.equal(root.mods, 1, 'full-history checkout: the root entry must carry a <lastmod>');
    const truth = git(ROOT, ['log', '-1', '--format=%cI', '--', 'index.html']);
    assert.equal(
      root.entries.get(`${SITE_URL}/`),
      truth,
      'root entry disagrees with git log -1 %cI -- index.html',
    );
  } else {
    assert.equal(
      root.mods,
      0,
      state === true
        ? 'shallow checkout must NOT ship a <lastmod> (graft-date blanket)'
        : 'non-git checkout must NOT ship a <lastmod>',
    );
  }
});
