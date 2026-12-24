// Guard: the gallery's .set-tag chip foreground is chosen by the shared
// legibility helper (finding phlix-website-019, step phlix-website::S-web-018).
//
// The defect: index.html's .set-tag painted --bg-deep text over each kit's
// accent with no measurement, so a dark accent sank the "Live" chip (the
// reviewer measured autumn-harvest 2.11 and havoc 3.89 at review time). The
// error-shim already shipped the correct model — isLegible/accentTextColor
// picking the label tone by WCAG ratio (error-shim.js:80-82) — but the
// gallery never used it. tools/legibility.mjs is now that model's single
// source of truth; the build stamps each static card's --set-tag-fg through
// it, and shared/assets/js/gallery.js (a browser classic script that cannot
// import ESM) carries a byte-exact mirror pinned by law 1.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`) AFTER
// `npm run build` — the same CI order every dist-reading test in this repo
// requires; laws 4 and 5 inspect the shipped root page.
//
// The laws:
//
//   1. MIRROR FIDELITY: every function gallery.js mirrors equals the module
//      export byte-for-byte (Function.prototype.toString), and gallery.js
//      declares the same two label tones — the deliberate mirror stays
//      honest by computation, not by comment;
//   2. HELPER REUSE: build.mjs imports chipTextColor and stamps it into the
//      static card's inline style; index.html's .set-tag reads the stamped
//      token with the old paint only as a fallback;
//   3. MODEL BEHAVIOUR: the finding's cited kits clear 4.5:1 — autumn-harvest
//      flips to light text, havoc keeps dark — and an unparseable accent
//      falls back to the old --bg-deep paint;
//   4. NEVER-WORSE ACROSS THE CORPUS: for every kit the shipped manifest
//      carries, the helper's pick measures at least the old dark-on-accent
//      ratio, and every shipped static card's --set-tag-fg is exactly what
//      chipTextColor computes for that card's --set-color (a data edit
//      without a rebuild reddens here);
//   5. RUNTIME PATH: gallery.js's dynamic renderer sets --set-tag-fg on the
//      card through the mirrored helper (vm-run, same harness shape as
//      test/gallery-ux.test.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import vm from 'node:vm';
import {
  accentTextColor,
  chipTextColor,
  contrastRatio,
  wcagLuminance,
  ON_DARK,
  ON_LIGHT,
} from '../tools/legibility.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GALLERY_SRC = readFileSync(join(ROOT, 'shared', 'assets', 'js', 'gallery.js'), 'utf8');
const BUILD_SRC = readFileSync(join(ROOT, 'tools', 'build.mjs'), 'utf8');
const TEMPLATE = readFileSync(join(ROOT, 'index.html'), 'utf8');

/* ------------------------------------------------------------------ law 1 */

test('law 1: gallery.js mirrors tools/legibility.mjs byte-for-byte', () => {
  const mirrorOf = (name) => {
    const m = new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}`).exec(GALLERY_SRC);
    assert.ok(m, `gallery.js no longer carries a mirrored ${name}()`);
    return m[0];
  };
  for (const [name, fn] of [
    ['wcagLuminance', wcagLuminance],
    ['contrastRatio', contrastRatio],
    ['accentTextColor', accentTextColor],
    ['chipTextColor', chipTextColor],
  ]) {
    assert.equal(
      mirrorOf(name),
      fn.toString(),
      `gallery.js ${name}() drifted from tools/legibility.mjs — the mirror must be byte-exact`,
    );
  }
  assert.ok(
    GALLERY_SRC.includes(`const ON_DARK = '${ON_DARK}';`) &&
      GALLERY_SRC.includes(`const ON_LIGHT = '${ON_LIGHT}';`),
    'gallery.js no longer declares the helper label tones the module exports',
  );
});

/* ------------------------------------------------------------------ law 2 */

test('law 2: the build stamps the chip colour through the helper and the CSS reads it', () => {
  assert.match(
    BUILD_SRC,
    /import \{ chipTextColor \} from '\.\/legibility\.mjs';/,
    'build.mjs stopped importing the shared legibility helper',
  );
  assert.match(
    BUILD_SRC,
    /chipTextColor\(cardAccentHex\(kit\)\)/,
    'build.mjs no longer computes the static card chip colour with chipTextColor ' +
      '(phlix-website-039: the accent reaches it through the per-kit chain, never a root-lime fallback)',
  );
  assert.match(
    BUILD_SRC,
    /--set-color: \$\{accent\}; --set-tag-fg: \$\{setTagFg\}/,
    'the static card style stopped stamping --set-tag-fg',
  );
  const setTag = /\.set-tag \{[\s\S]*?\n {6}\}/.exec(TEMPLATE);
  assert.ok(setTag, 'index.html lost its .set-tag rule');
  assert.match(
    setTag[0],
    /color: var\(--set-tag-fg, var\(--bg-deep\)\);/,
    '.set-tag must read the helper-stamped token, with the old paint only as fallback',
  );
});

/* ------------------------------------------------------------------ law 3 */

test('law 3: the finding kits clear 4.5:1 — autumn-harvest flips light, havoc stays dark', () => {
  // The shipped accents of the two kits the reviewer measured (root manifest
  // values; law 4 re-reads them from the built artifact).
  const autumn = chipTextColor('#B5321A');
  assert.equal(autumn, ON_LIGHT, 'autumn-harvest must flip to light chip text');
  assert.ok(
    contrastRatio('#B5321A', autumn) >= 4.5,
    `autumn-harvest chip text measures ${contrastRatio('#B5321A', autumn)?.toFixed(2)}:1`,
  );
  const havoc = chipTextColor('#F72585');
  assert.equal(havoc, ON_DARK, 'havoc dark-on-accent already clears the floor');
  assert.ok(
    contrastRatio('#F72585', havoc) >= 4.5,
    `havoc chip text measures ${contrastRatio('#F72585', havoc)?.toFixed(2)}:1`,
  );
  // An unmeasurable accent must degrade to the pre-fix paint, never to null.
  assert.equal(chipTextColor('not-a-color'), ON_DARK);
});

/* ------------------------------------------------------------------ law 4 */

test('law 4: every shipped card chip colour is the helper pick and never worse than the old paint', () => {
  const manifestPath = join(ROOT, 'dist', 'assets', 'js', 'kit-manifest.js');
  let manifest;
  try {
    manifest = JSON.parse(
      readFileSync(manifestPath, 'utf8')
        .replace(/^window\.__PHLIX_KITS__=/, '')
        .replace(/;$/, ''),
    );
  } catch {
    assert.fail(
      'no dist/assets/js/kit-manifest.js — run `npm run build` before `npm run test:unit`',
    );
  }
  const distIndex = readFileSync(join(ROOT, 'dist', 'index.html'), 'utf8');

  for (const kit of manifest) {
    const accent = kit.accent || '#e8ff47';
    const pick = chipTextColor(accent);
    const got = contrastRatio(accent, pick);
    const old = contrastRatio(accent, ON_DARK);
    if (got === null || old === null) continue; // unmeasurable accent: fallback law 3 pins
    assert.ok(
      got >= old - 1e-9,
      `${kit.slug}: helper pick ${pick} measures ${got.toFixed(2)}:1, below the old --bg-deep paint (${old.toFixed(2)}:1)`,
    );
  }

  const cards = [...distIndex.matchAll(/--set-color: ([^;"]+); --set-tag-fg: ([^;"]+)/g)];
  assert.ok(
    cards.length >= manifest.filter((k) => k.built).length,
    `shipped static cards carry ${cards.length} stamped chip colours for ${manifest.length} kits — rebuild dist`,
  );
  for (const [, set, fg] of cards) {
    assert.equal(
      fg,
      chipTextColor(set),
      `shipped card --set-tag-fg ${fg} is not the helper pick for --set-color ${set} — rebuild dist`,
    );
  }
});

/* ------------------------------------------------------------------ law 5 */

test('law 5: the dynamic renderer sets --set-tag-fg through the mirrored helper', () => {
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
  const window = {
    addEventListener() {},
    __PHLIX_KITS__: [
      {
        slug: 'autumn-harvest',
        built: true,
        name: 'Autumn Harvest',
        tagline: 'Settle In.',
        personality: ['Warm'],
        colors: ['#B5321A', '#D4601A'],
        accent: '#B5321A',
      },
    ],
  };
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
  assert.equal(
    card.style.props['--set-tag-fg'],
    chipTextColor('#B5321A'),
    'gallery.js did not pick the chip foreground through the mirrored helper',
  );
  assert.equal(
    card.style.props['--set-tag-fg'],
    ON_LIGHT,
    'autumn-harvest must flip to light text',
  );
});
