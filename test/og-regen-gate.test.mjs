// Guard: the committed Open Graph rasters are the bytes their registry
// declares, and scripts/og-gate.mjs actually VERIFIES — every conviction leg
// runs the real script over a fixture estate, same law as
// test/font-sources-hashes.test.mjs for the vendored font pool.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR.
//
// WHY THIS FILE EXISTS
// --------------------
// Finding website-032 (Low), step phlix-website::S-web-031: 138
// `sites/<slug>/img/og.png` files are committed bytes that NO build step
// regenerates. tools/gen-og.mjs rasterises each kit's og.svg by hand and the
// header says "re-run it whenever an og.svg changes, then commit the
// regenerated PNGs" — but nothing on disk could ever tell whether that
// happened. A hand-edited, truncated or bit-rotted og.png ships forever to
// Twitter/Facebook/LinkedIn as the brand's share card, silently. The cure is
// the font-pool idiom: a declared SHA-256 per raster in
// shared/data/og-images.json, a gate that hashes the committed bytes against
// it, and this file pinning that the gate has teeth.
//
// WHAT THIS FILE ASSERTS
// ----------------------
//  On the REAL tree (cheap, read-only):
//    1. the registry declares a 64-hex SHA-256 for every og.png on disk, the
//       raw-text count of sha256 occurrences equals the declared count equals
//       the corpus size (the registry cannot half-hash), and the declared
//       bytes field equals the file's real size.
//    2. the real corpus hashes clean — the same comparison the gate makes,
//       asserted here so a red `test:unit` names the drifting file.
//    3. non-vacuity: the corpus really is 138 rasters deep, so a broken glob
//       in the gate cannot pass laws 1-2 by scanning nothing.
//  On a FIXTURE tree (the conviction legs — the real tool runs, not a
//  reimplementation of it):
//    4. a clean estate exits 0 — the control that keeps 5-9 honest.
//    5. one tampered byte → exit 1, "drift", naming the file.
//    6. a committed raster stripped from disk → "missing from disk".
//    7. an og.png with no registry entry → "no registry entry".
//    8. a digest mangled to non-64-hex → named, "not a 64-hex digest".
//    9. an empty committed file → "empty".
//   10. a corpus below MIN_OG_IMAGES → exit 2 (structural, never a green).
//   11. a deleted registry → exit 2, "--write" named.
//
// WHEN THIS FAILS
// ---------------
// A red 1-3 means the registry and the committed rasters disagree — re-run
// `npm run og` then `node scripts/og-gate.mjs --write`, or restore the bytes.
// NEVER edit a declared digest to match corruption: the registry is derived,
// and hand-matching it to drifted pixels deletes the only record of what the
// raster was supposed to be. A red 4-11 means a verification leg stopped
// convicting — that leg is the whole point of the file.

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CORPUS_GLOB,
  EXIT_OK,
  EXIT_STRUCTURE_ERROR,
  EXIT_VIOLATION,
  MIN_OG_IMAGES,
  REGISTRY_REL,
  corpus,
  sha256File,
} from '../scripts/og-gate.mjs';
import { globSync } from 'glob';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GATE = join(ROOT, 'scripts', 'og-gate.mjs');
const REGISTRY = join(ROOT, REGISTRY_REL);

const realOg = globSync('sites/*/img/og.png', { cwd: ROOT, posix: true }).sort();
const reg = JSON.parse(readFileSync(REGISTRY, 'utf8'));
const declared = Object.keys(reg.images).sort();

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
 * A throwaway estate: MIN_OG_IMAGES synthetic og.png files plus a registry
 * derived from them by the real --write leg. Every conviction below is a
 * before/after against this known-clean base, and the corpus is at the floor
 * so leg 10 (below floor → structural) stays distinguishable from drift.
 */
function fixtureEstate() {
  const root = tempDir('phlix-og-estate-');
  for (let i = 0; i < MIN_OG_IMAGES; i++) {
    const dir = join(root, 'sites', `kit-${String(i).padStart(3, '0')}`, 'img');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'og.png'), `synthetic-raster-${i}`);
  }
  runGate(['--root', root, '--write']);
  return root;
}

function runGate(args) {
  const r = spawnSync(process.execPath, [GATE, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return {
    code: r.status ?? EXIT_STRUCTURE_ERROR,
    out: String(r.stdout ?? '') + String(r.stderr ?? ''),
  };
}

// ---------------------------------------------------------------------------
// the real tree: data laws
// ---------------------------------------------------------------------------

describe('og-images.json — every committed og.png is hash-declared', () => {
  it('declares a 64-hex SHA-256 and a byte count for every og.png on disk', () => {
    assert.ok(realOg.length > 0, 'corpus parsed to zero rasters — vacuous pass');
    for (const rel of realOg) {
      const entry = reg.images[rel];
      assert.ok(entry, `${rel} ships but is not declared in ${REGISTRY_REL}`);
      assert.match(entry.sha256 ?? '', /^[0-9a-f]{64}$/, `${rel} has no valid sha256 digest`);
      assert.equal(
        entry.bytes,
        statSync(join(ROOT, rel)).size,
        `${rel} bytes field disagrees with the committed file`,
      );
    }
    for (const rel of declared) {
      assert.ok(realOg.includes(rel), `${rel} is declared but no og.png ships at that path`);
    }
  });

  it('raw text: sha256 occurrences == declared count == corpus size', () => {
    // The font-registry identity (test/font-sources-hashes.test.mjs law 2):
    // one digest per raster, and the token appears nowhere else in the file,
    // so prose cannot drift into a hashed field and the registry cannot
    // half-hash. The $comment names the tool, not a second "sha256" token.
    const raw = readFileSync(REGISTRY, 'utf8');
    const hashLines = (raw.match(/sha256/g) ?? []).length;
    assert.equal(hashLines, declared.length);
    assert.equal(declared.length, realOg.length);
  });

  it('the committed bytes hash to their declarations (the gate, asserted here too)', () => {
    for (const rel of realOg) {
      assert.equal(
        sha256File(join(ROOT, rel)),
        reg.images[rel].sha256,
        `${rel} does not match its digest — re-run \`npm run og\` + \`node scripts/og-gate.mjs --write\` ` +
          'or restore the bytes; never edit the declared digest to match drift',
      );
    }
  });

  it('non-vacuity: the real corpus is 138 deep and the gate floor is honest', () => {
    assert.equal(
      realOg.length,
      138,
      'og.png corpus moved — update this pin, MIN_OG_IMAGES in scripts/og-gate.mjs and the ' +
        'finding prose together',
    );
    assert.equal(MIN_OG_IMAGES, 138, 'gate floor drifted from the corpus it certifies');
    assert.equal(CORPUS_GLOB, 'sites/*/img/og.png');
    assert.deepEqual(corpus(ROOT), realOg, 'the gate corpus glob disagrees with this test');
  });

  it('the real estate passes the real script (exit 0)', () => {
    const r = runGate([]);
    assert.equal(r.code, EXIT_OK, r.out);
    assert.match(r.out, /PASS — 138 committed og\.png/);
  });
});

// ---------------------------------------------------------------------------
// the fixture tree: the gate has teeth
// ---------------------------------------------------------------------------

describe('scripts/og-gate.mjs — conviction legs (real tool, fixture estate)', () => {
  it('4. clean control: a freshly written estate exits 0', () => {
    const root = fixtureEstate();
    const r = runGate(['--root', root]);
    assert.equal(r.code, EXIT_OK, r.out);
    assert.match(r.out, /PASS/);
  });

  it('5. one tampered byte → drift, and the file is named', () => {
    const root = fixtureEstate();
    const victim = join(root, 'sites', 'kit-007', 'img', 'og.png');
    appendFileSync(victim, 'x');
    const r = runGate(['--root', root]);
    assert.equal(r.code, EXIT_VIOLATION, `tampered raster must exit 1, got:\n${r.out}`);
    assert.match(r.out, /og\.png drift/);
    assert.match(r.out, /sites\/kit-007\/img\/og\.png/);
  });

  it('6. a declared raster removed from disk → "missing from disk"', () => {
    const root = fixtureEstate();
    rmSync(join(root, 'sites', 'kit-042', 'img', 'og.png'));
    const r = runGate(['--root', root]);
    assert.equal(r.code, EXIT_VIOLATION, r.out);
    assert.match(r.out, /missing from disk/);
    assert.match(r.out, /kit-042/);
  });

  it('7. an og.png with no registry entry → "no registry entry"', () => {
    const root = fixtureEstate();
    const dir = join(root, 'sites', 'kit-new', 'img');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'og.png'), 'undeclared raster');
    const r = runGate(['--root', root]);
    assert.equal(r.code, EXIT_VIOLATION, r.out);
    assert.match(r.out, /no registry entry/);
    assert.match(r.out, /kit-new/);
  });

  it('8. a mangled digest is named, not waved through', () => {
    const root = fixtureEstate();
    const path = join(root, REGISTRY_REL);
    const doc = JSON.parse(readFileSync(path, 'utf8'));
    doc.images['sites/kit-013/img/og.png'].sha256 = 'deadbeef';
    writeFileSync(path, JSON.stringify(doc, null, 2));
    const r = runGate(['--root', root]);
    assert.equal(r.code, EXIT_VIOLATION, r.out);
    assert.match(r.out, /not a 64-hex digest/);
    assert.match(r.out, /kit-013/);
  });

  it('9. an empty committed raster → "empty"', () => {
    const root = fixtureEstate();
    truncateSync(join(root, 'sites', 'kit-099', 'img', 'og.png'), 0);
    const r = runGate(['--root', root]);
    assert.equal(r.code, EXIT_VIOLATION, r.out);
    assert.match(r.out, /is empty/);
    assert.match(r.out, /kit-099/);
  });

  it('10. a registry below the floor is a broken gate (exit 2), never a green', () => {
    const root = tempDir('phlix-og-tiny-');
    const dir = join(root, 'sites', 'only-kit', 'img');
    mkdirSync(dir, { recursive: true });
    const raster = join(dir, 'og.png');
    writeFileSync(raster, 'one raster');
    // Hand-plant a registry that IS a bijection with the tiny corpus: --write
    // refuses below the floor (its own leg below), so the ONLY thing that can
    // redden this estate is the registry floor. A wholesale tree move looks
    // exactly like this — the per-file loop sees no drift because the entries
    // are simply gone, so the floor on the REGISTRY's population is what
    // catches it.
    mkdirSync(dirname(join(root, REGISTRY_REL)), { recursive: true });
    writeFileSync(
      join(root, REGISTRY_REL),
      JSON.stringify({
        images: { 'sites/only-kit/img/og.png': { sha256: sha256File(raster), bytes: 10 } },
      }),
    );
    const r = runGate(['--root', root]);
    assert.equal(r.code, EXIT_STRUCTURE_ERROR, `sub-floor registry must exit 2, got:\n${r.out}`);
    assert.match(r.out, /registry below floor/);
  });

  it('11. a missing registry exits 2 and points at --write', () => {
    const root = fixtureEstate();
    rmSync(join(root, REGISTRY_REL));
    const r = runGate(['--root', root]);
    assert.equal(r.code, EXIT_STRUCTURE_ERROR, r.out);
    assert.match(r.out, /is missing/);
    assert.match(r.out, /--write/);
  });

  it('--write refuses to derive a registry from a sub-floor corpus', () => {
    const root = tempDir('phlix-og-nowrite-');
    const dir = join(root, 'sites', 'only-kit', 'img');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'og.png'), 'one raster');
    const r = runGate(['--root', root, '--write']);
    assert.equal(r.code, EXIT_STRUCTURE_ERROR, r.out);
    assert.match(r.out, /refusing to write/);
    assert.ok(!existsSync(join(root, REGISTRY_REL)), 'a refused --write must not leave a registry');
  });

  it('--write is idempotent: rewriting an unchanged estate keeps it green', () => {
    const root = fixtureEstate();
    const before = readFileSync(join(root, REGISTRY_REL), 'utf8');
    execFileSync(process.execPath, [GATE, '--root', root, '--write'], { stdio: 'ignore' });
    assert.equal(readFileSync(join(root, REGISTRY_REL), 'utf8'), before);
    // and the digest really is what node:crypto says, not a hand-typed value
    const first = corpus(root)[0];
    assert.equal(
      JSON.parse(readFileSync(join(root, REGISTRY_REL), 'utf8')).images[first].sha256,
      createHash('sha256')
        .update(readFileSync(join(root, first)))
        .digest('hex'),
    );
  });
});
