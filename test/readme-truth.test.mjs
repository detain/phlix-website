// Guard: every count/claim README.md cites about the corpus must equal what
// its generator on disk says right now (review phlix-website-026: the README
// accumulated nine stale claims — "exactly three transformations" against the
// build's own header, a drop-list that omitted PROMPTS.md/REGEN_PLAN/
// *.worklog.md, "published by neither build nor dev" against a dev server
// that serves every site dir, "each site's img/ folder includes a
// PROMPTS.md" against 17 deployed kits that lack one, docs/PLAN.md listed as
// current while it declares itself LEGACY, 496 inline-style pages against a
// measured 497, "all 71 families" against 80 shipped, and a 138-vs-79
// population slide between two Quick-start lines).
//
// WHY A TEST AND NOT JUST A SWEEP
// -------------------------------
// The repo's doc-truth idiom is a tripwire pinned to the generator, not a
// dated prose stamp: test/readme-gates.test.mjs pins the gate menu against
// pages.yml, test/deploy-gate.test.mjs pins pages.yml against lint.yml. A
// number re-swept by hand is true the day it is written and drifts silently
// after; a number measured at test time cannot. Each law below reads the
// README's claimed digits and re-derives them from their source of truth:
// the build.mjs header (transformation count), expected-kits.json (kit
// pin), the sites/ tree (dir population, PROMPTS.md roster),
// shared/data/font-sources.json (font families), docs/PLAN.md (its own
// banner), and a real build of the current inputs into a throwaway root
// (the shipped-page census).
//
// WHY A THROWAWAY ROOT AND NOT THE LOCAL `dist/`: test/csp-gate.test.mjs
// law 5 rebuilds the repo's own `dist/` inside the same concurrent
// `node --test` run, and node --test runs test FILES concurrently. Reading
// repo dist/ would race that rebuild — same reasoning (and same symlink
// idiom) as test/public-hub-truth.test.mjs.
//
// WHEN THIS FAILS
// ---------------
// One of the cited numbers moved. Fix whichever side is lying: if the
// corpus genuinely changed, re-stamp the README/csp.mjs digits in the same
// commit (the dates are prose, the digits are law); if a generator changed
// by accident, the test just caught a doc-breaking code change.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globSync } from 'glob';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'tools', 'build.mjs');

const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
const buildHeader = readFileSync(BUILD, 'utf8');
const cspDoc = readFileSync(join(ROOT, 'tools', 'csp.mjs'), 'utf8');

/** Pull one digit/word out of the README by regex, failing loudly if the
 *  sentence it lives in was reworded away (a moved claim is a broken pin). */
function claim(text, pattern, label) {
  const m = text.match(pattern);
  assert.ok(
    m,
    `${label}: no match in ${text === readme ? 'README.md' : 'csp.mjs'} — the claim moved or was reworded; re-pin this test in the same commit`,
  );
  return m[1];
}

// --- generators on disk -----------------------------------------------------

const expectedKits = JSON.parse(
  readFileSync(join(ROOT, 'brand-kits', 'expected-kits.json'), 'utf8'),
);
const kitSlugs = expectedKits.kits.map((k) => k.replace(/\.js$/, ''));

/** Every sites/<slug>/ dir the dev server serves: has an index.html. */
const servedSiteDirs = readdirSync(join(ROOT, 'sites'), { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .filter((slug) => existsSync(join(ROOT, 'sites', slug, 'index.html')));

/** Deployed kits with no img/PROMPTS.md on disk. */
const kitsMissingPrompts = kitSlugs.filter(
  (slug) => !existsSync(join(ROOT, 'sites', slug, 'img', 'PROMPTS.md')),
);

const fontRegistry = JSON.parse(
  readFileSync(join(ROOT, 'shared', 'data', 'font-sources.json'), 'utf8'),
);
const fontFamilies = Object.keys(fontRegistry.families).length;

// --- one shared build of the real inputs, judged by several laws ------------

const tempRoots = [];
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

let shipped = null;
/** Build the REAL current inputs into an isolated dist/ (public-hub-truth
 *  idiom) and census it: total HTML pages, pages carrying an inline `style=`
 *  attribute, pages carrying a hand-authored <style> block (the build's own
 *  kit-token injection excluded). */
function shippedCensus() {
  if (shipped) return shipped;
  const dir = mkdtempSync(join(tmpdir(), 'phlix-readme-truth-'));
  tempRoots.push(dir);
  for (const name of ['brand-kits', 'sites', 'shared']) {
    symlinkSync(join(ROOT, name), join(dir, name), 'dir');
  }
  for (const name of ['index.html', '404.html', '_headers']) {
    symlinkSync(join(ROOT, name), join(dir, name), 'file');
  }
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }), 'utf8');
  execFileSync(process.execPath, [BUILD], { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
  const files = globSync('**/*.html', { cwd: join(dir, 'dist') });
  assert.ok(
    files.length > 500,
    `built dist has only ${files.length} HTML pages — the census denominator collapsed`,
  );
  let styleAttr = 0;
  let styleBlock = 0;
  for (const rel of files) {
    const s = readFileSync(join(dir, 'dist', rel), 'utf8');
    if (/(?<![\w-])style\s*=\s*["']/i.test(s)) styleAttr++;
    const stripped = s.replace(/<style data-kit-tokens[^>]*>[\s\S]*?<\/style>/g, '');
    if (/<style(\s[^>]*)?>/.test(stripped)) styleBlock++;
  }
  assert.ok(
    styleBlock > 0,
    'zero hand-authored <style> blocks found — the injection-strip regex no longer matches the build output',
  );
  shipped = { pages: files.length, styleAttr, styleBlock };
  return shipped;
}

// --- laws --------------------------------------------------------------------

test('README transformation count equals the build.mjs header count', () => {
  // The header is the authoritative enumeration (finding website-026: README
  // said "three" while the build shipped eight, later ten). Both sides state
  // the same word; whichever changes first reddens the other.
  const readmeWord = claim(
    readme,
    /applying exactly ([a-z-]+) transformations/,
    'README transformation count',
  );
  const buildWord = buildHeader.match(/receive exactly ([a-z-]+) transformations/);
  assert.ok(
    buildWord,
    'tools/build.mjs header no longer states its transformation count — re-anchor this pin',
  );
  assert.equal(
    readmeWord,
    buildWord[1],
    `README says "exactly ${readmeWord} transformations" but tools/build.mjs's own header says "${buildWord[1]}" — bind both to the same commit`,
  );
});

test('README kit pin, dev population and backlog arithmetic agree with disk', () => {
  const kits = Number(claim(readme, /expected-kits\.json` \((\d+) today\)/, 'README kit count'));
  assert.equal(
    kits,
    expectedKits.count,
    `README cites ${kits} pinned kits but expected-kits.json.count is ${expectedKits.count}`,
  );
  assert.equal(
    kits,
    kitSlugs.length,
    'expected-kits.json count field disagrees with its own kits list',
  );

  const devDirs = Number(
    claim(readme, /all (\d+) authored site dirs/, 'README dev-server population'),
  );
  assert.equal(
    devDirs,
    servedSiteDirs.length,
    `README says dev serves ${devDirs} site dirs; sites/ actually holds ${servedSiteDirs.length} with an index.html`,
  );

  const preview = Number(
    claim(readme, /the (\d+) deployable kits at/, 'README preview population'),
  );
  assert.equal(
    preview,
    kits,
    `the Quick-start slide between dev (${devDirs}) and preview (${preview}) must keep the 138-vs-79 shape: preview lists the pinned kits, dev lists every authored dir`,
  );

  const backlog = Number(
    claim(readme, /no loadable kit \((\d+) at the time of writing\)/, 'README backlog count'),
  );
  const noKit = servedSiteDirs.filter((slug) => !kitSlugs.includes(slug)).length;
  assert.equal(
    backlog,
    noKit,
    `README cites ${backlog} authored-not-deployed dirs; disk has ${noKit} served dirs with no pinned kit`,
  );
});

test('README PROMPTS.md honesty claim matches the deployed-kit roster', () => {
  const missing = Number(
    claim(
      readme,
      /(\d+) of the \d+ deployed kits have no `img\/PROMPTS\.md`/,
      'README missing-PROMPTS count',
    ),
  );
  const total = Number(
    claim(readme, /\d+ of the (\d+) deployed kits have no/, 'README deployed-kit denominator'),
  );
  assert.equal(
    total,
    expectedKits.count,
    'README PROMPTS.md claim denominator drifted from the kit pin',
  );
  assert.equal(
    missing,
    kitsMissingPrompts.length,
    `README cites ${missing} deployed kits without img/PROMPTS.md; disk says ${kitsMissingPrompts.length} (${kitsMissingPrompts.join(', ')})`,
  );
});

test('README marks docs/PLAN.md LEGACY the way PLAN.md marks itself', () => {
  const plan = readFileSync(join(ROOT, 'docs', 'PLAN.md'), 'utf8');
  assert.match(
    plan,
    /LEGACY — NOT PART OF THE LIVE PIPELINE/,
    'docs/PLAN.md dropped its LEGACY banner — if it is current again, this README row and the test both need a rewrite',
  );
  // Anchor on the repo-layout tree line ("├── PLAN.md  <description>"), not a
  // bare /PLAN\.md/ search — line 10's drop-list cites REGEN_PLAN.md and would
  // otherwise be the first match.
  const line = readme.match(/──\s+PLAN\.md\s+(\S[^\n]*)/);
  assert.ok(line, 'README repo-layout no longer lists docs/PLAN.md — re-anchor this pin');
  assert.match(
    line[1],
    /LEGACY/,
    'README lists docs/PLAN.md without the LEGACY stamp the file itself carries',
  );
});

test('README + csp.mjs inline-style census matches a fresh build of current inputs', () => {
  const c = shippedCensus();
  const [, rAttr, rPages] =
    readme.match(/because (\d+) of the (\d+) HTML pages in the shipped/) ?? [];
  assert.ok(rAttr, 'README no longer states the inline-style census sentence — re-anchor this pin');
  const [, cAttr, cPages] = cspDoc.match(/— (\d+) of the (\d+) HTML pages in the shipped/) ?? [];
  assert.ok(cAttr, 'tools/csp.mjs no longer states its inline-style census — re-anchor this pin');
  assert.equal(
    Number(rPages),
    c.pages,
    `README cites ${rPages} shipped HTML pages; a fresh build emits ${c.pages}`,
  );
  assert.equal(
    Number(cPages),
    c.pages,
    `csp.mjs cites ${cPages} shipped HTML pages; a fresh build emits ${c.pages}`,
  );
  assert.equal(
    Number(rAttr),
    c.styleAttr,
    `README cites ${rAttr} inline-style pages (the 496/497 flip-flop of website-026); a fresh build measures ${c.styleAttr}`,
  );
  assert.equal(
    Number(cAttr),
    c.styleAttr,
    `csp.mjs cites ${cAttr} inline-style pages; a fresh build measures ${c.styleAttr}`,
  );
  const cBlock = cspDoc.match(/(\d+) carry hand-authored inline/);
  assert.ok(
    cBlock,
    'csp.mjs no longer states the hand-authored <style> block count — re-anchor this pin',
  );
  assert.equal(
    Number(cBlock[1]),
    c.styleBlock,
    `csp.mjs cites ${cBlock[1]} hand-authored <style> pages; a fresh build measures ${c.styleBlock}`,
  );
});

test('README font-family count equals the live registry', () => {
  const claimed = Number(claim(readme, /all (\d+) families/, 'README font family count'));
  assert.equal(
    claimed,
    fontFamilies,
    `README cites ${claimed} vendored font families; shared/data/font-sources.json registers ${fontFamilies} — regenerate notices and re-stamp in the same commit`,
  );
});

test('README security-table page count equals the fresh build denominator', () => {
  const c = shippedCensus();
  const table = claim(
    readme,
    /emitted to `dist\/` \((\d+) HTML files/,
    'README security-table page count',
  );
  assert.equal(
    Number(table),
    c.pages,
    `the headers table cites ${table} HTML files in dist/; a fresh build emits ${c.pages}`,
  );
});

test('the census laws are not vacuous', () => {
  // Non-vacuity: the pins above must actually be reading distinct digits from
  // their sentences — a regex that captured the empty string would make every
  // law pass against anything.
  const c = shippedCensus();
  assert.ok(
    c.pages > 500 && c.styleAttr > 100 && c.styleAttr < c.pages,
    `implausible census: ${JSON.stringify(c)}`,
  );
  assert.ok(statSync(join(ROOT, 'README.md')).isFile());
});
