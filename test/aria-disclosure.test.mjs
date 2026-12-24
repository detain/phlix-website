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
//      aria-expanded also carries a non-empty aria-controls;
//   2b. MIRROR BAN (r1 minor): a NON-control element carrying aria-expanded
//      (a <ul aria-expanded> mirroring its toggle's state) announces nothing —
//      aria-expanded is not a supported attribute for role=list — so it
//      convicts. mountain-summit's 9 pages shipped exactly this shape, and the
//      original population carveout would have passed it forever; the cure
//      deleted the mirror (the toggle button already names the menu via
//      aria-controls, and the slide-in repaint moved to body.nav-open);
//   3. RESOLUTION: every id named by an aria-controls exists as an id= in the
//      SAME document (the wiring is worthless if it points at nothing —
//      the sweep also cured 63 dangling pre-existing refs this way, by giving
//      the target element the id the ref already named; law 5 pins the
//      published count to the parent tree);
//   4. teeth: a planted unpaired control, a planted dangling reference and a
//      planted non-control mirror convict; the honest pair and the multi-id
//      reference acquit — the matcher may never go silently blind;
//   5. DOC TRUTH (r1 minor, the S-web-025 idiom): the dangling-ref count the
//      CHANGELOG publishes must equal the number re-derived from the landing
//      commit's parent tree — the sweep published 95 "re-pointed"; the parent
//      measures 63 dangling refs and no ref was re-pointed (the mechanism was
//      adding the id to the target). A hand-stamped digit drifts; this one
//      cannot.
//
// STATED BOUNDARIES: the law scans the committed sites/ sources that
// tools/build.mjs copies verbatim into the gitignored dist/ (same source
// perimeter as mobile-acquisition-structure.test.mjs); it checks the ATTRIBUTE
// pairing, not that the JS actually toggles the region (render-check owns
// behaviour).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const TRACKED = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n')
  .filter((p) => /^sites\/[^/]+\/.*\.html$/.test(p) && !p.split('/').includes('reviews'));

// The control tags whose aria-expanded state promises a managed region.
const CONTROL = /<(button|a|summary|input|span)\b[^>]*>/gs;
const CONTROL_SET = new Set(['button', 'a', 'summary', 'input', 'span']);
// Every opening tag in a document (2b's mirror population).
const ANYTAG = /<([a-z][a-z0-9-]*)\b[^>]*>/gi;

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
  for (const m of html.matchAll(ANYTAG)) {
    if (!/aria-expanded/.test(m[0])) continue;
    const tag = m[1].toLowerCase();
    if (CONTROL_SET.has(tag)) continue;
    findings.push(
      `${label}: <${tag}> carries aria-expanded but is not a disclosure control — the state is announced nowhere (aria-expanded is not supported on the element's implicit role)`,
    );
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
  // (e) CONVICT (r1 minor): a non-control mirroring state — mountain-summit's
  //     <ul aria-expanded> shape. aria-expanded is not a supported attribute
  //     for role=list, so the state is announced nowhere; the law's population
  //     is every aria-expanded-bearing tag, not just the five control tags.
  assert.deepEqual(
    disclosureFindings(
      '<button aria-controls="m" aria-expanded="false"></button><ul id="m" aria-expanded="false"></ul>',
      'mirror',
    ),
    [
      "mirror: <ul> carries aria-expanded but is not a disclosure control — the state is announced nowhere (aria-expanded is not supported on the element's implicit role)",
    ],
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

test('disclosure law 5 (doc truth): the CHANGELOG-published dangling-ref count equals the parent tree measured now', () => {
  // S-web-036 r1 minor: impl.json, the commit message and CHANGELOG.md all
  // published "95 pre-existing dangling aria-controls refs re-pointed". The
  // parent tree measures 63, and no ref was re-pointed — the cure ADDED the
  // id each ref already named to its target element. The repo's doc-truth law
  // (S-web-025, commit 459c2ab1, test/readme-truth.test.mjs) binds a published
  // count to a generator, not to prose: this re-derives the digit from the
  // landing commit's parent tree every run, so the CHANGELOG cannot drift.
  const LANDING = 'a6d052529bffefdd9e56fdef3fb35e3a4c3cace4';
  const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');
  const claimed = Number(
    /and (\d+)\s+pre-existing `?aria-controls`? references/is.exec(changelog)?.[1],
  );
  assert.ok(
    Number.isInteger(claimed) && claimed > 0,
    'CHANGELOG must publish the swept dangling aria-controls count ("and N pre-existing `aria-controls` references")',
  );

  // Extract the parent tree's sites/ into a throwaway root (same idiom as
  // test/readme-truth.test.mjs: never read the repo's own dist/ — csp-gate
  // law 5 rebuilds it inside the same concurrent `node --test` run).
  const root = mkdtempSync(join(tmpdir(), 'px-dangling-'));
  try {
    execFileSync('sh', ['-c', `git archive ${LANDING}^ sites | tar -x -C ${root}`], {
      cwd: ROOT,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    const siteDir = join(root, 'sites');
    const kits = readdirSync(siteDir);
    let dangling = 0;
    for (const kit of kits) {
      const walk = (dir) => {
        for (const ent of readdirSync(dir, { withFileTypes: true })) {
          const p = join(dir, ent.name);
          if (ent.isDirectory()) {
            walk(p);
            continue;
          }
          if (!ent.name.endsWith('.html')) continue;
          const html = readFileSync(p, 'utf8');
          const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
          for (const m of html.matchAll(/aria-controls="([^"]*)"/g)) {
            for (const ref of m[1].trim().split(/\s+/).filter(Boolean)) {
              if (!ids.has(ref)) dangling += 1;
            }
          }
        }
      };
      walk(join(siteDir, kit));
    }
    assert.equal(
      dangling,
      claimed,
      `CHANGELOG publishes ${claimed} dangling aria-controls refs at the parent of ${LANDING.slice(0, 8)}; the tree measures ${dangling}`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
