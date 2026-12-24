// Guard: the root gallery ships REAL links without JavaScript, and every
// link uses the canonical directory form (S-website-17 — findings
// phlix-website-023 and phlix-website-019).
//
// Run with `npm run test:unit` AFTER `npm run build` — the same CI order
// that makes csp-gate's dist reads meaningful. The dist root page is the
// shipped artifact a no-JS visitor (or a raw curl) receives, so it is what
// these laws inspect; the repo template is inspected as the build's input.
//
// The laws:
//
//   1. THE STATIC GRID SHIPS: the built root page carries
//      #variants-static with exactly one .variant-item per manifest kit —
//      the gallery is in the HTML, not only in the renderer;
//   2. EVERY BUILT KIT IS A LINK: each built kit's canonical `./<slug>/`
//      appears as a card href in the shipped markup (the acceptance census
//      — grep -c of <li> card rows — is pinned here against the manifest
//      rather than a magic number, so the count survives kit churn);
//   3. CANONICAL FORM ONLY: the shipped root page carries NO
//      href="...index.html" anywhere (phlix-website-019) — card links match
//      <link rel="canonical"> and sitemap.xml, and neither the renderer nor
//      the builder mints the suffixed form any more;
//   4. THE TEMPLATE STAYS CLEAN: the repo's index.html carries the build
//      anchor (so the build can never silently skip injection) and no card
//      markup (static cards are build output, not template debt); the
//      renderer still owns the enhance-or-render decision (gallery.js keeps
//      both the static-enhancement probe and the dynamic fallback).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GALLERY_SRC = readFileSync(join(ROOT, 'shared', 'assets', 'js', 'gallery.js'), 'utf8');
const TEMPLATE = readFileSync(join(ROOT, 'index.html'), 'utf8');
const BUILD_SRC = readFileSync(join(ROOT, 'tools', 'build.mjs'), 'utf8');

const distIndex = join(ROOT, 'dist', 'index.html');
assert.ok(
  (() => {
    try {
      readFileSync(distIndex);
      return true;
    } catch {
      return false;
    }
  })(),
  `no dist/index.html — run \`npm run build\` before \`npm run test:unit\` (CI order)`,
);
const ROOT_HTML = readFileSync(distIndex, 'utf8');
const MANIFEST = JSON.parse(
  readFileSync(join(ROOT, 'dist', 'assets', 'js', 'kit-manifest.js'), 'utf8')
    .replace(/^window\.__PHLIX_KITS__=/, '')
    .replace(/;$/, ''),
);

test('law 1: the built root ships a static grid with one card item per kit', () => {
  assert.match(
    ROOT_HTML,
    /<ul class="variants-grid" id="variants-static" aria-label="Brand-kit sites">/,
    'the shipped root page carries no static #variants-static grid — the gallery is JS-only again (phlix-website-023)',
  );
  const items = (ROOT_HTML.match(/class="variant-item"/g) || []).length;
  assert.equal(
    items,
    MANIFEST.length,
    `the static grid ships ${items} card item(s) for ${MANIFEST.length} manifest kit(s)`,
  );
  const cards = (ROOT_HTML.match(/class="variant-card/g) || []).length;
  assert.equal(cards, MANIFEST.length, 'a card item lost its card (or a card was double-shipped)');
});

test('law 2: every built kit is a canonical no-JS link in the shipped markup', () => {
  const built = MANIFEST.filter((k) => k.built);
  assert.ok(
    built.length >= 3,
    `only ${built.length} built kit(s) in the manifest — is dist stale?`,
  );
  for (const kit of built) {
    assert.ok(
      ROOT_HTML.includes(`href="./${kit.slug}/"`),
      `built kit "${kit.slug}" has no canonical card link in the shipped root page`,
    );
  }
  // Unbuilt kits must ship a non-interactive tile, never a dead link.
  for (const kit of MANIFEST.filter((k) => !k.built)) {
    assert.ok(
      !ROOT_HTML.includes(`href="./${kit.slug}/"`),
      `unbuilt kit "${kit.slug}" shipped a clickable card link`,
    );
  }
});

test('law 3: nothing in the gallery path uses the non-canonical index.html form', () => {
  assert.doesNotMatch(
    ROOT_HTML,
    /href="[^"]*\/index\.html"/,
    'the shipped root page links a ./<slug>/index.html form — cards must match canonical/sitemap ./<slug>/ (phlix-website-019)',
  );
  assert.doesNotMatch(
    GALLERY_SRC,
    /\$\{[^}]*slug[^}]*\}\/index\.html/,
    'gallery.js mints an index.html-suffixed card/preview URL again (phlix-website-019)',
  );
  assert.doesNotMatch(
    BUILD_SRC,
    /\$\{slug\}\/index\.html/,
    'the static builder mints an index.html-suffixed card href (phlix-website-019)',
  );
});

test('law 4: template anchor + renderer contract — build owns static, JS enhances or falls back', () => {
  assert.ok(
    TEMPLATE.includes(
      '<!-- The build replaces this comment with static kit cards; gallery.js enhances. -->',
    ),
    'the repo template lost the static-gallery anchor — injectStaticGallery would fail loud at build, keep template and builder in step (phlix-website-023)',
  );
  assert.doesNotMatch(
    TEMPLATE,
    /class="variant-item|class="variant-card/,
    'the repo template carries card markup — static cards are build-time output from the manifest, not committed template debt',
  );
  // The renderer probes for the shipped grid and keeps the fallback renderer.
  assert.ok(
    GALLERY_SRC.includes("getElementById('variants-static')"),
    'gallery.js no longer probes for the static grid — it would double-render over build-shipped cards',
  );
  assert.match(
    GALLERY_SRC,
    /if \(staticGrid\) \{[\s\S]*?enhanceStaticGallery\(staticGrid\)[\s\S]*?return;\s*\}/,
    'the static branch must ENHANCE and return before the dynamic renderer runs',
  );
  assert.match(
    GALLERY_SRC,
    /function renderKitCard\(/,
    'the dynamic fallback renderer vanished (fixture roots and older deploys need it)',
  );
});
