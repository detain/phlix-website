#!/usr/bin/env node
/**
 * og-gate — sha256 drift gate over the committed Open Graph rasters.
 *
 * WHY THIS EXISTS (finding website-032, Low; step phlix-website::S-web-031):
 * 138 `sites/<slug>/img/og.png` files are committed bytes that no build step
 * regenerates. tools/gen-og.mjs rasterises each kit's `img/og.svg` by hand
 * ("re-run it whenever an og.svg changes, then commit the regenerated PNGs"),
 * and nothing on disk or in CI could ever tell a fresh clone — or a reviewer —
 * whether a committed PNG was produced by that tool from the SVG beside it, or
 * was hand-edited, truncated, or bit-rotted after the fact. A silent og.png
 * drift is a silent social-preview defect: Twitter/Facebook/LinkedIn render
 * exactly these bytes and no one looks at them until a share card is wrong.
 *
 * THE IDIOM (shared with the font pool, phlix-website-030):
 * `shared/data/font-sources.json` declares a SHA-256 per vendored .woff2 and
 * `test/font-sources-hashes.test.mjs` hashes the committed pool against those
 * declarations on every `npm run test:unit`. This gate is the same law for the
 * og.png corpus: `shared/data/og-images.json` declares one digest per raster,
 * and the gate compares the committed bytes against it. The registry is
 * derived, never hand-written: `node scripts/og-gate.mjs --write` re-hashes
 * the corpus after a legitimate `npm run og` regen.
 *
 * Exit codes: 0 clean · 1 drift (a byte mismatch, a missing/phantom/undeclared
 * file, or a malformed digest) · 2 structural (the gate itself could not form
 * a verdict — an empty corpus or a sub-floor registry means the glob or the
 * SSOT itself broke, which is never a green.
 *
 * ANTI-NEUTERING LAW (same as scripts/es-floor-gate.mjs): a silent gate is
 * worse than no gate. A registry below MIN_OG_IMAGES exits 2, so a moved tree
 * or a broken pattern can never report "0 files, all good" — and --write
 * refuses to derive such a registry in the first place.
 *
 * Importing this module never reads the tree (main guard at the bottom) —
 * test/og-regen-gate.test.mjs imports it and drives the real script against
 * fixture estates through --root, so the conviction legs test THIS tool.
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globSync } from 'glob';

export const EXIT_OK = 0;
export const EXIT_VIOLATION = 1;
export const EXIT_STRUCTURE_ERROR = 2;

/** Where the declared digests live, relative to an estate root. */
export const REGISTRY_REL = join('shared', 'data', 'og-images.json');

/**
 * The corpus the gate scans, relative to an estate root. `sites/<slug>/img/`
 * is the only place an og.png may ship (tools/gen-og.mjs writes exactly here).
 */
export const CORPUS_GLOB = 'sites/*/img/og.png';

/**
 * Floor on the registry's population, measured at this step: 138 deployable
 * kits each ship one og.png. Below it, the derived SSOT itself shrank — a
 * wholesale tree move the per-file loop cannot see as drift because the
 * entries are simply gone — so the gate refuses to certify (exit 2). A
 * below-floor DISK with an intact registry is honest per-file drift (exit 1,
 * each missing file named), never masked by this structural leg.
 */
export const MIN_OG_IMAGES = 138;

export const sha256File = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

/** The og.png corpus present on disk under `root`, sorted, POSIX-relative. */
export function corpus(root) {
  return globSync(CORPUS_GLOB, { cwd: root, posix: true }).sort();
}

/**
 * Read + parse the registry. Returns { registry, problems, fatal }. A missing
 * or unparseable registry is FATAL (exit 2): the gate has nothing to verify
 * against and must say so instead of waving the corpus through.
 */
export function readRegistry(root) {
  const path = join(root, REGISTRY_REL);
  if (!existsSync(path)) {
    return { fatal: `${REGISTRY_REL} is missing — regenerate it with --write` };
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return { fatal: `${REGISTRY_REL} does not parse: ${e.message}` };
  }
  if (!parsed || typeof parsed.images !== 'object' || parsed.images === null) {
    return { fatal: `${REGISTRY_REL} has no "images" map` };
  }
  return { registry: parsed };
}

/**
 * Compare the disk corpus against the declared digests. Pure: it reads files
 * but mutates nothing, and returns the verdict rather than exiting, so the
 * test can drive it over a fixture estate.
 */
export function decide(root) {
  const { fatal, registry } = readRegistry(root);
  if (fatal) return { code: EXIT_STRUCTURE_ERROR, problems: [fatal] };

  const problems = [];
  const declared = Object.keys(registry.images);
  const onDisk = corpus(root);

  // Vacuity FIRST: a glob that matched nothing, or a registry that declares
  // nothing, means the gate has lost its corpus — that is a broken gate (2),
  // never a green (0) and never "drift" (1) over an empty comparison.
  if (onDisk.length === 0 || declared.length === 0) {
    return {
      code: EXIT_STRUCTURE_ERROR,
      problems: [
        `vacuous corpus: ${onDisk.length} og.png on disk, ${declared.length} declared ` +
          `(the glob or the registry broke — this is never a green)`,
      ],
    };
  }

  for (const rel of declared) {
    const abs = join(root, rel);
    const entry = registry.images[rel];
    const digest = entry?.sha256 ?? '';
    if (!/^[0-9a-f]{64}$/.test(digest)) {
      problems.push(`${rel}: declared sha256 "${digest}" is not a 64-hex digest`);
      continue;
    }
    if (!existsSync(abs)) {
      problems.push(`${rel}: declared in ${REGISTRY_REL} but missing from disk`);
      continue;
    }
    if (statSync(abs).size === 0) {
      problems.push(`${rel}: committed file is empty`);
      continue;
    }
    const actual = sha256File(abs);
    if (actual !== digest) {
      problems.push(
        `${rel}: og.png drift — committed bytes hash to ${actual}, registry says ${digest}`,
      );
    }
  }
  for (const rel of onDisk) {
    if (!Object.hasOwn(registry.images, rel)) {
      problems.push(
        `${rel}: og.png on disk with no registry entry — run \`node scripts/og-gate.mjs --write\``,
      );
    }
  }

  // The floor is a check on the REGISTRY's population, not the disk's: a
  // below-floor disk with an intact registry is honest per-file drift (named
  // above, exit 1), whereas a below-floor REGISTRY means the derived SSOT
  // itself shrank — a wholesale tree move that the per-file loop cannot see as
  // drift because the entries are simply gone. That is structural (2).
  if (declared.length < MIN_OG_IMAGES) {
    return {
      code: EXIT_STRUCTURE_ERROR,
      problems: [
        `registry below floor: ${declared.length} declared og.png < MIN_OG_IMAGES ${MIN_OG_IMAGES} ` +
          `(the registry itself shrank — a moved tree is a broken gate, not a passing one)`,
        ...problems,
      ],
    };
  }

  return { code: problems.length ? EXIT_VIOLATION : EXIT_OK, problems, checked: onDisk.length };
}

/** Re-derive the registry from the corpus on disk (the --write leg). */
export function writeRegistry(root) {
  const onDisk = corpus(root);
  if (onDisk.length < MIN_OG_IMAGES) {
    console.error(
      `og-gate: refusing to write — ${onDisk.length} og.png on disk < floor ${MIN_OG_IMAGES}`,
    );
    return EXIT_STRUCTURE_ERROR;
  }
  const images = {};
  for (const rel of onDisk) {
    const abs = join(root, rel);
    images[rel] = { sha256: sha256File(abs), bytes: statSync(abs).size };
  }
  const out = {
    $comment:
      'Declared SHA-256 of every committed sites/<slug>/img/og.png. Derived by ' +
      '`node scripts/og-gate.mjs --write` — never hand-edit a digest to match ' +
      'drifted bytes; re-run `npm run og` (tools/gen-og.mjs) and write again.',
    images,
  };
  const path = join(root, REGISTRY_REL);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
  console.log(`og-gate: wrote ${onDisk.length} digests to ${REGISTRY_REL}`);
  return EXIT_OK;
}

export function main(argv) {
  const rootIdx = argv.indexOf('--root');
  const root = resolve(
    rootIdx === -1 ? join(dirname(fileURLToPath(import.meta.url)), '..') : argv[rootIdx + 1],
  );
  if (argv.includes('--write')) return writeRegistry(root);

  const verdict = decide(root);
  for (const problem of verdict.problems) console.error(`og-gate: ${problem}`);
  if (verdict.code === EXIT_OK) {
    console.log(
      `og-gate: PASS — ${verdict.checked} committed og.png raster(s) hash to their declared digests`,
    );
  }
  return verdict.code;
}

// Main guard: importing this module (test/og-regen-gate.test.mjs does) never
// touches the tree — only `node scripts/og-gate.mjs` does.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
