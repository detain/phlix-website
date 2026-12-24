// Guard: every disclosure CONTROL that ships aria-expanded also names its
// disclosure target with aria-controls, and every aria-controls reference
// resolves to an id in the same document.
// (finding phlix-website-037 Low, step phlix-website::S-web-036.)
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`).
//
// WHY THIS FILE EXISTS
// --------------------
// The finding measured 5 kits (blitzkrieg, obsidian-pulse, pop-art-explosion,
// retro-seventies, ricochet) shipping 8-9 pages each with `aria-expanded` and
// zero `aria-controls`: a screen reader announces open/closed state but cannot
// tell the user WHICH region the button controls. The S-web-036 sweep wired
// every one of those (and the long tail the seat's acceptance generalised to —
// "every aria-expanded control names an aria-controls target", 74 more controls
// in digital-combat-zone, library-amber, mid-century-modern, neon-blossom,
// neon-noir, nordic-saga, renaissance-atelier, velocity-rush, velocity-x), and
// this file fences the class so a future nav/FAQ scaffold cannot ship the
// half-wired disclosure again.
//
// THE LAWS:
//   1. the perimeter is real: the tracked sites/**/*.html set is non-trivial
//      and its subject matter is present (>= 1100 files carry a control with
//      aria-expanded, measured 1198; >= 1200 controls, measured 1275) — a
//      broken glob may never let the pairing law pass vacuously (the
//      variant-copy-truth denominator lesson, the same perimeter idiom as
//      mobile-acquisition-structure.test.mjs);
//   2. PAIRING: every <button>/<a>/<summary>/<input>/<span> tag that carries
//      aria-expanded also carries a non-empty aria-controls; a bare element
//      mirroring state on a non-control (a <ul aria-expanded> the site JS
//      flips alongside its toggle) is outside the reviewed class — the law
//      speaks about controls;
//   3. RESOLUTION: every id named by an aria-controls exists as an id= in the
//      SAME document (the wiring is worthless if it points at nothing —
//      the sweep also cured 95 dangling pre-existing refs this way);
//   4. teeth: a planted unpaired control and a planted dangling reference
//      convict; the honest pair, the non-control mirror and the multi-id
//      reference acquit — the matcher may never go silently blind.
//
// STATED BOUNDARIES: the law scans the committed sites/ sources that
// tools/build.mjs copies verbatim into the gitignored dist/ (same source
// perimeter as mobile-acquisition-structure.test.mjs); it checks the ATTRIBUTE
// pairing, not that the JS actually toggles the region (render-check owns
// behaviour).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const TRACKED = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n')
  .filter((p) => /^sites\/[^/]+\/.*\.html$/.test(p) && !p.split('/').includes('reviews'));

// The control tags whose aria-expanded state promises a managed region.
const CONTROL = /<(button|a|summary|input|span)\b[^>]*>/gs;

/** Pure rule: findings for one document. */
function disclosureFindings(html, label) {
  const findings = [];
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const m of html.matchAll(CONTROL)) {
    if (!/aria-expanded/.test(m[0])) continue;
    const cm = /aria-controls="([^"]*)"/.exec(m[0]);
    if (!cm) {
      findings.push(`${label}: <${m[1]}> carries aria-expanded but no aria-controls`);
      continue;
    }
    const refs = cm[1].trim().split(/\s+/).filter(Boolean);
    if (!refs.length) {
      findings.push(`${label}: <${m[1]}> aria-controls is empty`);
      continue;
    }
    for (const ref of refs) {
      if (!ids.has(ref)) {
        findings.push(`${label}: aria-controls="${ref}" names no id in the document`);
      }
    }
  }
  return findings;
}

test('disclosure law 1: the perimeter is real (a broken glob cannot pass vacuously)', () => {
  assert.ok(TRACKED.length >= 1200, `tracked site HTML collapsed: ${TRACKED.length}`);
  let files = 0;
  let controls = 0;
  for (const rel of TRACKED) {
    const cs = [...readFileSync(join(ROOT, rel), 'utf8').matchAll(CONTROL)].filter((m) =>
      /aria-expanded/.test(m[0]),
    );
    if (cs.length) {
      files += 1;
      controls += cs.length;
    }
  }
  assert.ok(files >= 1100, `files carrying disclosure controls: ${files} — law 2 is vacuous`);
  assert.ok(controls >= 1200, `disclosure controls measured: ${controls} — law 2 is vacuous`);
});

test('disclosure law 2+3: every aria-expanded control names a resolved aria-controls target', () => {
  const findings = [];
  for (const rel of TRACKED) {
    findings.push(...disclosureFindings(readFileSync(join(ROOT, rel), 'utf8'), rel));
  }
  assert.deepEqual(
    findings,
    [],
    `${findings.length} disclosure violation(s):\n` + findings.map((f) => `  ✗ ${f}`).join('\n'),
  );
});

test('disclosure law 4 (teeth): planted half-wiring convicts, honest shapes acquit', () => {
  // (a) the finding's own class: aria-expanded with no aria-controls at all.
  assert.deepEqual(
    disclosureFindings('<button aria-label="Toggle" aria-expanded="false"></button>', 'bare'),
    ['bare: <button> carries aria-expanded but no aria-controls'],
  );
  // (b) the dangling reference: wired attribute, dead target.
  assert.deepEqual(
    disclosureFindings(
      '<button aria-expanded="true" aria-controls="ghost"></button><ul id="real"></ul>',
      'dangling',
    ),
    ['dangling: aria-controls="ghost" names no id in the document'],
  );
  // (c) the empty reference convicts too.
  const empty = disclosureFindings('<button aria-expanded="false" aria-controls=""></button>', 'e');
  assert.equal(empty.length, 1, `empty aria-controls must convict, got: ${empty}`);
  // (d) ACQUIT: the honest pair, in any attribute order and across lines.
  assert.deepEqual(
    disclosureFindings(
      '<button\n  class="nav-toggle"\n  aria-expanded="false"\n  aria-controls="nav-menu"\n></button>\n<ul id="nav-menu"></ul>',
      'honest',
    ),
    [],
  );
  // (e) ACQUIT: a non-control mirroring state (mountain-summit's <ul>) is
  //     outside the reviewed class.
  assert.deepEqual(
    disclosureFindings(
      '<button aria-controls="m" aria-expanded="false"></button><ul id="m" aria-expanded="false"></ul>',
      'mirror',
    ),
    [],
  );
  // (f) ACQUIT: the space-separated multi-id reference, each resolved.
  assert.deepEqual(
    disclosureFindings(
      '<button aria-expanded="false" aria-controls="a b"></button><div id="a"></div><div id="b"></div>',
      'multi',
    ),
    [],
  );
});
