// Guard: every face in shared/data/font-sources.json declares the SHA-256
// digest of its vendored pool file, the committed pool bytes match it, and
// tools/vendor-fonts.mjs actually VERIFIES — --download before trusting an
// existing file, --check across the whole registry↔pool bijection.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR.
//
// WHY THIS FILE EXISTS
// --------------------
// Finding phlix-website-030: the registry shipped 71 families / 266 download
// URLs with ZERO content hashes, and `--download` skipped every file already
// on disk without looking at it. Nothing downstream ever re-hashed the pool.
// A tampered or bit-rotted .woff2 — one of 205 files served to every visitor
// from /assets/fonts/ — would have shipped forever, silently, with no gate
// able to see it. The fix is a declared digest per face plus two legs that
// honour it; this file pins both the data and the teeth.
//
// WHAT THIS FILE ASSERTS
// ----------------------
//  On the REAL tree (cheap, read-only):
//    1. every face carries a 64-hex SHA-256, and the raw-text count of sha256
//       lines equals the face count equals the face-url count — the registry
//       cannot half-hash (an unhashed face, or hash prose drifting into
//       string fields, reds this).
//    2. every declared file exists and its bytes hash to the declaration.
//    3. no declared family is entirely absent from the pool, and no
//       unclaimed .woff2 loiters in it.
//  On a FIXTURE tree (the conviction legs — same law as
//  test/kit-inventory-gate.test.mjs: the real tool runs, not a
//  reimplementation of it):
//    4. a clean copy exits 0 — the green control that keeps 5-8 honest.
//    5. one tampered byte in a pool file → exit 1, "hash mismatch".
//    6. --download refuses to trust that tampered existing file (the
//       verify-on-download leg fires BEFORE any network work).
//    7. a family whose files are all gone → "missing" + "ZERO of its".
//    8. a face stripped of its digest, and an orphan file, are each named.
//
// WHEN THIS FAILS
// ---------------
// A red 1-3 means the registry and the committed pool disagree — restore the
// binary or re-vendor it, do NOT edit the declared hash to match corruption.
// A red 4-8 means a verification leg stopped convicting — that leg is the
// whole point of the file; find where the throw/FAIL branch went quiet.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FONTS = join(ROOT, 'tools', 'vendor-fonts.mjs');
const REGISTRY = join(ROOT, 'shared', 'data', 'font-sources.json');
const POOL = join(ROOT, 'shared', 'assets', 'fonts');

const sha256File = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

// ---------------------------------------------------------------------------
// the real tree: data laws
// ---------------------------------------------------------------------------

const reg = JSON.parse(readFileSync(REGISTRY, 'utf8'));
const faceEntries = Object.entries(reg.families).flatMap(([family, fam]) =>
  Object.entries(fam.faces).map(([weight, face]) => [family, weight, face]),
);

describe('font-sources.json — every face is hash-declared', () => {
  it('declares a 64-hex SHA-256 for every face', () => {
    assert.ok(faceEntries.length > 0, 'registry parsed to zero faces — vacuous pass');
    for (const [family, weight, face] of faceEntries) {
      assert.match(
        face.sha256 ?? '',
        /^[0-9a-f]{64}$/,
        `face ${family}/${weight} has no valid sha256 digest`,
      );
    }
  });

  it('raw text: sha256 occurrences == face count == face-url count', () => {
    // The acceptance identity, greppable: one digest per download URL, and
    // the token appears nowhere else in the file (licence URLs stay
    // un-hashed — they ship as human-readable OFL text, not pool binaries).
    const raw = readFileSync(REGISTRY, 'utf8');
    const hashLines = (raw.match(/sha256/g) ?? []).length;
    const faceUrls = (raw.match(/"url":/g) ?? []).length - Object.keys(reg.families).length;
    assert.equal(hashLines, faceEntries.length);
    assert.equal(faceUrls, faceEntries.length);
  });

  it('pool bytes hash to the declaration, file exists, family is non-empty', () => {
    const poolDir = join(ROOT, reg.pool ?? 'shared/assets/fonts');
    const claimed = new Set();
    for (const [family, weight, face] of faceEntries) {
      const dest = join(poolDir, face.file);
      assert.ok(existsNonEmpty(dest), `${face.file} (declared by ${family}/${weight}) missing`);
      claimed.add(face.file);
      assert.equal(sha256File(dest), face.sha256, `${face.file} does not match its digest`);
    }
    for (const [family, fam] of Object.entries(reg.families)) {
      const files = Object.values(fam.faces).map((f) => f.file);
      assert.ok(
        files.length === 0 || files.some((f) => existsNonEmpty(join(poolDir, f))),
        `family "${family}" is declared but has zero files in the pool`,
      );
    }
    const orphans = readdirSync(poolDir).filter((f) => f.endsWith('.woff2') && !claimed.has(f));
    assert.deepEqual(orphans, [], 'unclaimed .woff2 files sit in the pool');
  });
});

const existsNonEmpty = (p) => {
  try {
    return statSync(p).size > 0;
  } catch {
    return false;
  }
};

// ---------------------------------------------------------------------------
// fixture tree: the tool's verification teeth
// ---------------------------------------------------------------------------

const tempRoots = [];
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

/**
 * A full copy of the registry, the pool and the kits the tool loads at boot,
 * so the REAL vendor-fonts.mjs runs against disposable bytes. It resolves
 * ROOT from its own file location — copying it into the fixture is what
 * redirects every path it touches.
 */
function makeFixture() {
  const dir = mkdtempSync(join(tmpdir(), 'phlix-font-hash-'));
  tempRoots.push(dir);
  mkdirSync(join(dir, 'tools'), { recursive: true });
  mkdirSync(join(dir, 'sites'), { recursive: true }); // empty corpus — --check has no sites, registry laws still run
  mkdirSync(join(dir, 'shared', 'data'), { recursive: true });
  mkdirSync(join(dir, 'shared', 'assets', 'fonts'), { recursive: true });
  cpSync(FONTS, join(dir, 'tools', 'vendor-fonts.mjs'));
  cpSync(join(ROOT, 'tools', 'kit-inventory.mjs'), join(dir, 'tools', 'kit-inventory.mjs'));
  cpSync(join(ROOT, 'brand-kits'), join(dir, 'brand-kits'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }, null, 2), 'utf8');
  cpSync(REGISTRY, join(dir, 'shared', 'data', 'font-sources.json'));
  cpSync(POOL, join(dir, 'shared', 'assets', 'fonts'), { recursive: true });
  return dir;
}

function runCheck(dir, ...args) {
  try {
    const stdout = execFileSync(
      process.execPath,
      [join(dir, 'tools', 'vendor-fonts.mjs'), '--check', ...args],
      {
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    return { code: 0, out: stdout };
  } catch (err) {
    return { code: err.status ?? 1, out: `${err.stdout ?? ''}${err.stderr ?? ''}` };
  }
}

function runDownload(dir, ...args) {
  try {
    const stdout = execFileSync(
      process.execPath,
      [join(dir, 'tools', 'vendor-fonts.mjs'), '--download', ...args],
      {
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    return { code: 0, out: stdout };
  } catch (err) {
    return { code: err.status ?? 1, out: `${err.stdout ?? ''}${err.stderr ?? ''}` };
  }
}

describe('vendor-fonts --check / --download — verification teeth', () => {
  it('clean fixture exits 0 (the green control)', () => {
    const dir = makeFixture();
    const r = runCheck(dir);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /check OK/);
    assert.match(r.out, /pool hashes match the registry/);
  });

  it('one tampered pool byte is convicted by --check', () => {
    const dir = makeFixture();
    const victim = join(dir, 'shared', 'assets', 'fonts', 'lato-400-latin.woff2');
    writeFileSync(victim, Buffer.concat([readFileSync(victim), Buffer.from('x')]));
    const r = runCheck(dir);
    assert.equal(r.code, 1);
    assert.match(r.out, /lato-400-latin\.woff2 hash mismatch/);
  });

  it('--download refuses to trust an existing file whose bytes lie', () => {
    const dir = makeFixture();
    const victim = join(dir, 'shared', 'assets', 'fonts', 'oswald-500-latin.woff2');
    writeFileSync(victim, Buffer.concat([readFileSync(victim), Buffer.from('x')]));
    const r = runDownload(dir);
    assert.equal(r.code, 1);
    assert.match(r.out, /pool bytes do not match font-sources\.json/);
  });

  it('a family whose files all vanished is named as missing AND zero-on-disk', () => {
    const dir = makeFixture();
    const family = 'Abril Fatface';
    const faces = Object.values(reg.families[family].faces);
    assert.ok(faces.length >= 1);
    for (const f of faces) rmSync(join(dir, 'shared', 'assets', 'fonts', f.file));
    const r = runCheck(dir);
    assert.equal(r.code, 1);
    assert.match(r.out, /missing from the pool/);
    assert.match(r.out, /ZERO of its/);
  });

  it('a face stripped of its digest and an orphan file are both named', () => {
    const dir = makeFixture();
    const p = join(dir, 'shared', 'data', 'font-sources.json');
    const stripped = JSON.parse(readFileSync(p, 'utf8'));
    const target = stripped.families.Syne.faces['600'];
    assert.ok(target.sha256);
    delete target.sha256;
    writeFileSync(p, JSON.stringify(stripped, null, 2), 'utf8');
    writeFileSync(join(dir, 'shared', 'assets', 'fonts', 'phantom-orphan-400-latin.woff2'), 'x');
    const r = runCheck(dir);
    assert.equal(r.code, 1);
    assert.match(r.out, /Syne\/600 declares .* with no SHA-256 digest/);
    assert.match(r.out, /orphan phantom-orphan-400-latin\.woff2/);
  });
});
