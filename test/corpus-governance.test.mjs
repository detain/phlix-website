// Guard: the corpus-governance minors of finding phlix-website-039 (step
// phlix-website::S-web-038) — the kit-accent fallback, the two missing 404
// pages, and the two policy assertions tools/selfcheck.mjs now runs.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`). The
// runtime legs of the accent law read gallery.js directly (vm), and the
// selfcheck legs spawn the tool against throwaway estate copies, so nothing
// here needs `npm run build` first.
//
// WHAT THE FINDING MEASURED
// -------------------------
//   * build.mjs's static gallery card and gallery.js's dynamic renderer both
//     fell back to a hard-coded `#e8ff47` — the ROOT page's own lime accent
//     (index.html `--accent`) — so a kit arriving without an accent inherited
//     an arbitrary Phlix lime instead of its own colour;
//   * 2 of the 138 site dirs shipped no 404.html at all (tropical-lagoon,
//     venetian-masquerade) while the other 136 had one — selfcheck check 1
//     convicted them and nothing else noticed;
//   * chrome-velocity carried the corpus's only `sites/<slug>/content.json`
//     mirror, the single one the README permits, with no gate enforcing
//     single-ness;
//   * 3 sites shipped a unilateral `@media (prefers-color-scheme)` block while
//     ZERO brand kits declare a dark-mode story (blitzkrieg, obsidian-pulse,
//     thunder-strike);
//   * the dialect cohort (kits spelling colours `palette`, type `typography`,
//     name `meta.name`) conformed least of any group in the corpus.
//
// THE LAWS
// --------
//   1. ACCENT CHAIN: both renderers derive a card's accent through
//      `cardAccentHex` — kit accent, else the kit's OWN first colour, else
//      `currentColor` — and neither source may contain the lime literal as a
//      fallback again. The two definitions are byte-identical (the deliberate
//      mirror, same discipline as `chipTextColor` in
//      test/set-tag-legibility.test.mjs).
//   2. RUNTIME TEETH: gallery.js, vm-run, tints an accent-less card with that
//      kit's first palette colour — not `#e8ff47` — and a colour-less,
//      accent-less card with `currentColor`.
//   3. 404 COVERAGE: the two sites named by the finding ship a 404.html that
//      satisfies the §2A laws selfcheck check 6 asserts (robots noindex, no
//      absolute asset path) plus one <h1> and the #main-content landmark.
//   4. MIRROR LAW: selfcheck check 27 convicts a planted 2nd content.json by
//      name and acquits the allowlisted chrome-velocity mirror.
//   5. DARK-MODE LAW: selfcheck check 28 convicts a planted 4th
//      prefers-color-scheme site by file, acquits the three formalized ones,
//      and a JS matchMedia READ is not a conviction.
//   6. DIALECT COHORT: the three minority-shape censuses are pinned to the
//      measured membership the normalizer documents (palette 5, typography 7,
//      meta.name 3) — a kit in a NEW shape reddens here instead of joining a
//      silent list — and every cohort kit passes its own selfcheck, which is
//      the "reported as an accepted exception list" disposition: the gap is
//      closed on the reader side, the shapes stay.

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');
const SELFCHECK = join(ROOT, 'tools', 'selfcheck.mjs');
const BUILD_SRC = readFileSync(join(ROOT, 'tools', 'build.mjs'), 'utf8');
const GALLERY_SRC = readFileSync(join(ROOT, 'shared', 'assets', 'js', 'gallery.js'), 'utf8');

// The lime the finding names: the root page's own accent, which must never be
// a per-kit fallback again.
const ROOT_LIME = '#e8ff47';

const tempRoots = [];
function tempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempRoots.push(dir);
  return dir;
}
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

/* ------------------------------------------------------------------ law 1 */

const accentFn = (src, where) => {
  const m = /function cardAccentHex\(kit\) \{[\s\S]*?\n\}/.exec(src);
  assert.ok(m, `${where} no longer defines the cardAccentHex() accent chain`);
  return m[0];
};

test('law 1: both renderers chain accent through the kit itself, never the root lime', () => {
  const buildFn = accentFn(BUILD_SRC, 'tools/build.mjs');
  assert.equal(
    accentFn(GALLERY_SRC, 'shared/assets/js/gallery.js'),
    buildFn,
    'gallery.js cardAccentHex() drifted from build.mjs — the mirror must be byte-exact',
  );
  // The chain's three links, in order: own accent → own first colour → a
  // value that cannot mint a false brand.
  assert.match(buildFn, /kit\.accent/, 'cardAccentHex must still prefer the kit accent');
  assert.match(buildFn, /kit\.colors\[0\]/, 'cardAccentHex must fall back to the kit OWN colours');
  assert.match(buildFn, /'currentColor'/, 'cardAccentHex must end on a non-committal colour');

  // And the lime may not come back as a fallback in either renderer. The root
  // page keeps it as ITS accent (index.html --accent) — that is the landing's
  // own brand, not a kit fallback — so the law is scoped to the two files that
  // tint cards.
  for (const [name, src] of [
    ['build.mjs', BUILD_SRC],
    ['gallery.js', GALLERY_SRC],
  ]) {
    assert.doesNotMatch(
      src,
      new RegExp(`\\|\\|\\s*'${ROOT_LIME}'`, 'i'),
      `${name} falls back to the arbitrary root lime again — a kit without an ` +
        'accent must inherit its own palette (phlix-website-039)',
    );
  }

  // Both call sites go through the helper.
  assert.match(
    BUILD_SRC,
    /const accent = escAttr\(cardAccentHex\(kit\)\);/,
    'the static gallery card stopped deriving --set-color through cardAccentHex',
  );
  assert.match(
    GALLERY_SRC,
    /const accent = cardAccentHex\(kit\);/,
    "gallery.js's dynamic renderer stopped deriving --set-color through cardAccentHex",
  );
});

/* ------------------------------------------------------------------ law 2 */

/** Minimal DOM harness — the same shape test/set-tag-legibility.test.mjs uses
 *  to run gallery.js (a browser classic script) under node. */
function renderKitCard(kit) {
  const mkStyle = () => ({
    props: {},
    animationDelay: '',
    setProperty(name, value) {
      this.props[name] = value;
    },
  });
  const makeEl = (tag) => ({
    tagName: String(tag).toUpperCase(),
    className: '',
    children: [],
    attrs: {},
    textContent: '',
    innerHTML: '',
    hidden: false,
    style: mkStyle(),
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    addEventListener() {},
    getAttribute(name) {
      return this.attrs[name] ?? null;
    },
    setAttribute(name, value) {
      this.attrs[name] = String(value);
    },
    querySelector() {
      return null;
    },
    focus() {},
    classList: { add() {}, toggle() {} },
  });
  const frames = [];
  const container = makeEl('div');
  const document = {
    documentElement: { clientWidth: 1280 },
    getElementById: (id) => (id === 'variants-container' ? container : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => makeEl(tag),
  };
  const window = { addEventListener() {}, __PHLIX_KITS__: [kit] };
  vm.runInNewContext(GALLERY_SRC, {
    document,
    window,
    requestAnimationFrame: (fn) => frames.push(fn),
    setTimeout,
    clearTimeout,
  });
  let guard = 0;
  while (frames.length) {
    frames.shift()();
    assert.ok(++guard < 1000, 'renderer never stopped scheduling frames');
  }
  const grid = container.children[0];
  const card = grid.children[0];
  assert.ok(card, 'the dynamic renderer produced no card');
  return card;
}

test('law 2: an accent-less kit is tinted with its own colour, not the root lime', () => {
  const own = renderKitCard({
    slug: 'ghost-palette',
    built: true,
    name: 'Ghost Palette',
    colors: ['#13557B', '#9BD1B3'],
  });
  assert.equal(
    own.style.props['--set-color'],
    '#13557B',
    'a kit with no accent must inherit its FIRST OWN palette colour',
  );
  assert.notEqual(own.style.props['--set-color'], ROOT_LIME, 'the arbitrary lime is back');

  const declared = renderKitCard({
    slug: 'loud-kit',
    built: true,
    name: 'Loud Kit',
    colors: ['#13557B'],
    accent: '#F72585',
  });
  assert.equal(
    declared.style.props['--set-color'],
    '#F72585',
    'a kit that declares an accent must still win with it',
  );

  // Nothing to inherit: the card must not mint a brand out of the root page.
  const bare = renderKitCard({ slug: 'no-colours', built: true, name: 'No Colours' });
  assert.equal(
    bare.style.props['--set-color'],
    'currentColor',
    'a colour-less, accent-less card must fall back to a non-committal value',
  );
});

/* ------------------------------------------------------------------ law 3 */

test('law 3: the two sites the finding names ship a compliant 404.html', () => {
  for (const slug of ['tropical-lagoon', 'venetian-masquerade']) {
    const p = join(SITES, slug, '404.html');
    assert.ok(existsSync(p), `sites/${slug}/404.html is missing (selfcheck check 1 law)`);
    const txt = readFileSync(p, 'utf8');
    // The check 6 laws, asserted here so a later trim of the page cannot
    // silently un-meet them while the file still exists.
    assert.match(txt, /name=["']robots["'][^>]*noindex/i, `${slug}: 404 lacks robots noindex`);
    for (const m of txt.matchAll(/(?:href|src)\s*=\s*"(\/[^"/][^"]*)"/g)) {
      assert.fail(`${slug}: 404.html uses absolute asset path "${m[1]}" — must be relative`);
    }
    assert.equal(
      (txt.match(/<h1[\s>]/g) || []).length,
      1,
      `${slug}: 404 must carry exactly one <h1>`,
    );
    assert.match(txt, /id=["']main-content["']/, `${slug}: 404 has no #main-content landmark`);
    // Every relative asset the page points at must really be in the site dir.
    for (const m of txt.matchAll(/(?:href|src)\s*=\s*"([^"]*)"/g)) {
      const raw = m[1].trim();
      if (!raw || raw.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('//')) {
        continue;
      }
      assert.ok(
        existsSync(join(SITES, slug, raw.split(/[?#]/)[0])),
        `${slug}: 404.html links to missing "${raw}"`,
      );
    }
  }
});

/* ── selfcheck legs: spawn the tool against a throwaway estate copy ─────── */

/**
 * A copy of one site the real tree's selfcheck PASSES (android-dreams), so
 * every planted conviction below is a true before/after. Shape shared with
 * test/selfcheck.test.mjs: ROOT is resolved from the tool's own module path,
 * so the copy carries tools/, a node_modules symlink, the kit file,
 * shared/content.json + the font registry, and shared/assets as a symlink.
 */
function siteCopy(slug) {
  const root = tempDir('phlix-governance-copy-');
  symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ type: 'module' }), 'utf8');
  cpSync(join(ROOT, 'tools'), join(root, 'tools'), { recursive: true });
  mkdirSync(join(root, 'sites'), { recursive: true });
  cpSync(join(SITES, slug), join(root, 'sites', slug), { recursive: true });
  mkdirSync(join(root, 'brand-kits'), { recursive: true });
  cpSync(join(ROOT, 'brand-kits', `${slug}.js`), join(root, 'brand-kits', `${slug}.js`));
  mkdirSync(join(root, 'shared', 'data'), { recursive: true });
  cpSync(join(ROOT, 'shared', 'content.json'), join(root, 'shared', 'content.json'));
  cpSync(
    join(ROOT, 'shared', 'data', 'font-sources.json'),
    join(root, 'shared', 'data', 'font-sources.json'),
  );
  symlinkSync(join(ROOT, 'shared', 'assets'), join(root, 'shared', 'assets'), 'dir');
  return { root, dir: join(root, 'sites', slug) };
}

function runTool(cwd, args) {
  const r = spawnSync(process.execPath, [join(cwd, 'tools', 'selfcheck.mjs'), ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { code: r.status ?? 1, out: String(r.stdout ?? '') + String(r.stderr ?? '') };
}

const BASELINE = 'android-dreams';

/* ------------------------------------------------------------------ law 4 */

test('law 4: the mirror law acquits the intact site and the allowlisted mirror', () => {
  const { root } = siteCopy(BASELINE);
  const r = runTool(root, ['--site', BASELINE]);
  assert.equal(r.code, 0, `intact copy must PASS, got:\n${r.out}`);
  assert.doesNotMatch(r.out, /content mirror/);
  // chrome-velocity is the ONE permitted mirror: it must not convict itself.
  const real = runTool(ROOT, ['--site', 'chrome-velocity']);
  assert.doesNotMatch(
    real.out,
    /content\.json is a per-site content mirror/,
    'the allowlisted chrome-velocity mirror must acquit',
  );
});

test('law 4b: a second content.json mirror convicts by name', () => {
  const { root, dir } = siteCopy(BASELINE);
  writeFileSync(join(dir, 'content.json'), '{"hero":{"title":"Planted mirror"}}\n', 'utf8');
  const r = runTool(root, ['--site', BASELINE]);
  assert.notEqual(r.code, 0, 'a 2nd per-site content mirror must redden the gate');
  assert.match(r.out, /content\.json is a per-site content mirror/);
});

/* ------------------------------------------------------------------ law 5 */

const DARK_BLOCK =
  '\n@media (prefers-color-scheme: dark) {\n  :root {\n    --color-primary: #123456;\n  }\n}\n';

test('law 5: the dark-mode law acquits the three formalized sites', () => {
  for (const slug of ['blitzkrieg', 'obsidian-pulse', 'thunder-strike']) {
    const r = runTool(ROOT, ['--site', slug]);
    assert.doesNotMatch(
      r.out,
      /unilateral dark-mode block/,
      `${slug} is formalized in DARK_MODE_SITES and must not convict:\n${r.out}`,
    );
    assert.match(
      r.out,
      /declared dark-mode site: css\//,
      `${slug} must be REPORTED as a declared dark-mode site (the list is visible, not silent)`,
    );
  }
});

test('law 5b: a fourth unilateral prefers-color-scheme site convicts naming its file', () => {
  const { root, dir } = siteCopy(BASELINE);
  writeFileSync(join(dir, 'css', 'ghost-dark.css'), DARK_BLOCK, 'utf8');
  const r = runTool(root, ['--site', BASELINE]);
  assert.notEqual(r.code, 0, 'an undeclared dark-mode override must redden the gate');
  assert.match(r.out, /unilateral dark-mode block\(s\) css\/ghost-dark\.css/);
});

test('law 5c: a JS matchMedia READ is not a dark-mode override', () => {
  // nordic-saga's seasonal theme picker reads the preference through
  // matchMedia without shipping a stylesheet override — the law must not
  // confuse the two, or the census convicts a site that declares nothing.
  const real = runTool(ROOT, ['--site', 'nordic-saga']);
  assert.doesNotMatch(
    real.out,
    /unilateral dark-mode block/,
    `a JS prefers-color-scheme read must not convict:\n${real.out}`,
  );
});

/* ------------------------------------------------------------------ law 6 */

// The minority shapes, as tools/kit-schema.mjs documents them. The normalizer
// reads all of them; this pin is the accepted-exception-list half of the
// finding's disposition — the cohort stays in its shape, and its membership is
// measured rather than remembered.
const PALETTE_ONLY = [
  'bio-engineering',
  'dyson-sphere',
  'neural-link',
  'night-hawk',
  'synthetic-soul',
];
const TYPOGRAPHY_ONLY = [
  'bio-engineering',
  'dyson-sphere',
  'neural-link',
  'night-hawk',
  'stellar-command',
  'synthetic-soul',
  'terraform',
];
const META_NAME_ONLY = ['bio-engineering', 'dyson-sphere', 'synthetic-soul'];

test('law 6: the dialect census is the documented membership — a new shape reddens here', async () => {
  const kitsDir = join(ROOT, 'brand-kits');
  const slugs = readdirSync(kitsDir)
    .filter((f) => f.endsWith('.js'))
    .map((f) => f.replace(/\.js$/, ''))
    .sort();
  const palette = [];
  const typography = [];
  const metaName = [];
  for (const slug of slugs) {
    const kit = (await import(pathToFileURL(join(kitsDir, `${slug}.js`)).href)).default;
    if (!kit) continue;
    if (!kit.colors && kit.palette) palette.push(slug);
    if (!kit.fonts && kit.typography) typography.push(slug);
    if (typeof kit.name !== 'string' && kit.meta && typeof kit.meta.name === 'string') {
      metaName.push(slug);
    }
  }
  const eq = (got, want, what) =>
    assert.deepEqual(
      got,
      [...want].sort(),
      `the ${what} dialect cohort moved — update tools/kit-schema.mjs's documented ` +
        `dialects AND this pin in the same change (a new shape must be READ, not silently tolerated)`,
    );
  eq(palette, PALETTE_ONLY, 'palette');
  eq(typography, TYPOGRAPHY_ONLY, 'typography');
  eq(metaName, META_NAME_ONLY, 'meta.name');
});

test('law 6b: every cohort kit conforms — the exception list is proven, not assumed', () => {
  const cohort = [...new Set([...PALETTE_ONLY, ...TYPOGRAPHY_ONLY, ...META_NAME_ONLY])].sort();
  assert.equal(cohort.length, 7, 'the cohort is the 7 kits the finding measured');
  for (const slug of cohort) {
    const r = runTool(ROOT, ['--site', slug]);
    assert.equal(
      r.code,
      0,
      `${slug} speaks a minority dialect and must still PASS selfcheck — the finding's ` +
        `conformance gap is closed only while it does:\n${r.out}`,
    );
  }
});
