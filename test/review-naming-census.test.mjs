// review-naming-census.test.mjs — teeth for the review-archive naming census
// and the SITE.md H1 law (phlix-website-038, step phlix-website::S-web-037).
//
// tools/selfcheck.mjs grew two checks in this step:
//   • check 22 — every deployable site must carry a final review archive. The
//     canonical name is `reviews/REVIEW-FINAL.md`; a legacy `FINAL-REVIEW.md`
//     (site root, `reviews/`, or `reviews/<slug>/`) is accepted but warns, and
//     an absent archive fails. The 18 legacy files each hold a DIFFERENT round
//     from their canonical sibling, so they are not duplicates to be renamed
//     away — the census makes the drift visible instead of deleting it.
//   • check 23 — a SITE.md whose H1 is `# SITE.md — …` names the file, not the
//     kit, and fails. 47 of 135 shipped that container-heading form; this step
//     normalized them to `# <Kit Name> …`.
//
// Without this file a later refactor of checkSite() can drop or invert either
// branch and `npm run test:unit` stays green — the same failure mode review r1
// pinned for the logo law (test/per-site-logo.test.mjs). The gate must CONVICT
// every planted miss shape, stay SILENT on the real corpus, and the census
// count quoted in the warning prose must match what is actually on disk.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');
const SELFCHECK = join(ROOT, 'tools', 'selfcheck.mjs');

// The three legacy placement families, measured on disk at this step.
const legacyRel = (slug) => [
  join('reviews', 'FINAL-REVIEW.md'),
  'FINAL-REVIEW.md',
  join('reviews', slug, 'FINAL-REVIEW.md'),
];

const tempRoots = [];
function tempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempRoots.push(dir);
  return dir;
}
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

/**
 * A throwaway estate holding a copy of one real site — selfcheck resolves ROOT
 * from its own module path and imports `glob` by walking up from there, so the
 * copy carries tools/, a node_modules symlink, the brand-kit and
 * shared/content.json (same shape as test/per-site-logo.test.mjs).
 */
function siteCopy(slug) {
  const root = tempDir('phlix-census-copy-');
  symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
  cpSync(join(ROOT, 'tools'), join(root, 'tools'), { recursive: true });
  mkdirSync(join(root, 'sites'), { recursive: true });
  cpSync(join(SITES, slug), join(root, 'sites', slug), { recursive: true });
  mkdirSync(join(root, 'brand-kits'), { recursive: true });
  cpSync(join(ROOT, 'brand-kits', `${slug}.js`), join(root, 'brand-kits', `${slug}.js`));
  mkdirSync(join(root, 'shared'), { recursive: true });
  cpSync(join(ROOT, 'shared', 'content.json'), join(root, 'shared', 'content.json'));
  return { root, dir: join(root, 'sites', slug) };
}

function runSelfcheck(args, cwd) {
  // Run the ESTATE's own copy of the tool (cwd/tools/selfcheck.mjs): selfcheck
  // resolves ROOT from its module path, so pointing at the real repo would scan
  // the real tree instead of the planted copy.
  const script = join(cwd, 'tools', 'selfcheck.mjs');
  const r = spawnSync(process.execPath, [existsSync(script) ? script : SELFCHECK, ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { code: r.status ?? 1, out: String(r.stdout ?? '') + String(r.stderr ?? '') };
}

const deployable = readdirSync(SITES).filter((s) => existsSync(join(SITES, s, 'index.html')));

/* ── 1. the census count quoted in the warning prose is true on disk ─────── */

test('exactly 18 sites carry a legacy FINAL-REVIEW.md (census non-vacuity)', () => {
  const withLegacy = deployable.filter((slug) =>
    legacyRel(slug).some((rel) => existsSync(join(SITES, slug, rel))),
  );
  assert.equal(
    withLegacy.length,
    18,
    `selfcheck's warning says "18 sites carry this duplicate"; disk now has ${withLegacy.length} — ` +
      'update the prose in tools/selfcheck.mjs check 22 and this pin together',
  );
});

test('every legacy placement family is represented (reviews/, root, reviews/<slug>/)', () => {
  const inReviews = deployable.filter((s) =>
    existsSync(join(SITES, s, 'reviews', 'FINAL-REVIEW.md')),
  );
  const atRoot = deployable.filter((s) => existsSync(join(SITES, s, 'FINAL-REVIEW.md')));
  const nested = deployable.filter((s) =>
    existsSync(join(SITES, s, 'reviews', s, 'FINAL-REVIEW.md')),
  );
  assert.ok(inReviews.length > 0, 'no site uses reviews/FINAL-REVIEW.md');
  assert.ok(atRoot.length > 0, 'no site uses a root FINAL-REVIEW.md');
  assert.ok(nested.length > 0, 'no site uses reviews/<slug>/FINAL-REVIEW.md');
});

/* ── 2. the hard law: a deployable site has SOME final archive ───────────── */

test('every deployable site ships a final review archive under a known name', () => {
  const gaps = deployable.filter(
    (slug) =>
      !existsSync(join(SITES, slug, 'reviews', 'REVIEW-FINAL.md')) &&
      !legacyRel(slug).some((rel) => existsSync(join(SITES, slug, rel))),
  );
  assert.deepEqual(gaps, [], `sites with no final review archive: ${gaps.join(', ')}`);
});

/* ── 3. check 22 has teeth: a stripped archive convicts, a legacy one warns ─ */

test('selfcheck --site FAILS a copy with every final archive removed', () => {
  const { root, dir } = siteCopy('apex-predator'); // canonical-only site
  rmSync(join(dir, 'reviews', 'REVIEW-FINAL.md'));
  const r = runSelfcheck(['--site', 'apex-predator'], root);
  assert.notEqual(r.code, 0, 'a site with no recorded verdict must FAIL, not warn');
  assert.match(r.out, /no final review archive/);
  assert.match(r.out, /phlix-website-038/);
});

test('selfcheck --site WARNS (does not fail) on a legacy-only archive', () => {
  const { root, dir } = siteCopy('apex-predator');
  // Simulate a legacy-only site: canonical removed, root FINAL-REVIEW.md planted.
  rmSync(join(dir, 'reviews', 'REVIEW-FINAL.md'));
  writeFileSync(join(dir, 'FINAL-REVIEW.md'), '# Final Review — planted legacy\n');
  const r = runSelfcheck(['--site', 'apex-predator'], root);
  assert.match(r.out, /legacy review-archive name/);
  assert.ok(
    !/no final review archive/.test(r.out),
    'a legacy archive is accepted, so the missing-canonical case must not also fail',
  );
});

test('selfcheck --site shows no archive failure on the intact real tree', () => {
  const r = runSelfcheck(['--site', 'apex-predator'], ROOT);
  assert.ok(!/no final review archive/.test(r.out), 'a canonical archive cannot convict');
});

/* ── 4. check 23 has teeth: the container-heading convicts, the tree acquits ─ */

test('selfcheck --site FAILS a SITE.md whose H1 names the file', () => {
  const { root, dir } = siteCopy('apex-predator');
  const siteDoc = join(dir, 'SITE.md');
  const original = readFileSync(siteDoc, 'utf8');
  writeFileSync(siteDoc, original.replace(/^#.*/, '# SITE.md — Apex Predator Brand Kit Site'));
  const r = runSelfcheck(['--site', 'apex-predator'], root);
  assert.notEqual(r.code, 0, 'a container-heading SITE.md must FAIL');
  assert.match(r.out, /names the file, not the kit/);
  assert.match(r.out, /phlix-website-038/);
});

test('no SITE.md in the corpus opens with the `# SITE.md —` container heading', () => {
  const offenders = [];
  for (const slug of deployable) {
    const doc = join(SITES, slug, 'SITE.md');
    if (!existsSync(doc)) continue; // already convicted by selfcheck check 13
    const h1 = readFileSync(doc, 'utf8').split('\n', 1)[0].trim();
    if (/^#\s*SITE\.md\b/i.test(h1)) offenders.push(slug);
  }
  assert.deepEqual(offenders, [], `SITE.md files still naming the file: ${offenders.join(', ')}`);
});
