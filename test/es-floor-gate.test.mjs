// Guard tests for scripts/es-floor-gate.mjs — the ES2019 floor gate wired into
// .github/workflows/lint.yml and (mirrored) .github/workflows/pages.yml's gates
// job. Origin: finding phlix-website-008 (HIGH) — ES2020 `?.`/`??` shipped in
// classic deferred main.js of 14 kits, which parse-dies on pre-2020 engines;
// eslint's ecmaVersion:'latest' accepted it and nothing else checked. The gate
// asserts the whole shipped JS corpus parses at ES2019, warn-then-block while
// S-website-20/33 clear the measured debt list (35 files probed 2026-12-03 @
// c99b4d6c; 27 rows remain — S-website-29 deleted 8 when it pruned those files
// as unreferenced), hard-blocking any file OUTSIDE that baseline.
//
// Mirror law: deploy-gate.test.mjs pins set-equality between lint.yml and
// pages.yml's gates commands — this file additionally pins that the new leg is
// present on BOTH sides with the S268 !cancelled() guard, and that the two
// script bodies the workflow commands still resolve to (lint:js, and the
// aggregate lint) are untouched, so the mirror stays green by construction.
//
// Like test/audit-gate.test.mjs, importing the gate never execs es-check —
// this file runs ZERO es-check processes; every behavior pin goes through the
// pure decide() with synthetic reports shaped exactly like es-check 9.9.1's
// observed output (see /tmp probe capture era, mirrored in escheckReport()).

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import {
  BASELINE_PENDING_FIXES,
  CHECK_PATTERNS,
  ESCALATE_BY,
  ES_TARGET,
  EXIT_OK,
  EXIT_STRUCTURE_ERROR,
  EXIT_VIOLATION,
  MIN_CHECKED_FILES,
  SERIAL_POINTER,
  collectReport,
  decide,
} from '../scripts/es-floor-gate.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The scoreboard itself. S-website-20/33 lanes delete rows HERE as they clear
// kits; a row deleted without fixing the file reddens the gate itself (the
// file becomes `unknown`), and a fixed file whose row lingers reddens HERE
// (stale) and in the gate (stale) — the list cannot quietly drift either way.
const BASELINE_FILES = [
  'sites/android-dreams/js/main.js',
  'sites/bioluminescent-reef/js/main.js',
  'sites/cavern-depths/js/main.js',
  'sites/chrome-velocity/js/main.js',
  'sites/cosmic-horror/js/main.js',
  'sites/demolition-crew/js/demo-mode.js',
  'sites/demolition-crew/js/main.js',
  'sites/demolition-crew/js/particles.js',
  'sites/desert-horizon/js/main.js',
  'sites/easter-egg/js/main.js',
  'sites/film-noir/js/main.js',
  'sites/garage-band/js/main.js',
  'sites/holographic-future/js/main.js',
  'sites/jungle-trek/js/main.js',
  'sites/mid-century-modern/js/main.js',
  'sites/nexus-core/js/main.js',
  'sites/popcorn-palace/js/main.js',
  'sites/prairie-bloom/js/main.js',
  'sites/psychedelic-groove/js/main.js',
  'sites/quantum-stream/js/main.js',
  'sites/renaissance-atelier/js/main.js',
  'sites/ricochet/js/main.js',
  'sites/session-studio/js/main.js',
  'sites/speedrun-timer/js/main.js',
  'sites/synthwave-sunset/js/main.js',
  'sites/terraform/js/main.js',
  'sites/time-machine/js/main.js',
].sort();

// phlix-website-008 names exactly these fourteen kits (their main.js files).
const NAMED_008 = BASELINE_FILES.filter(
  (f) =>
    /\/js\/main\.js$/.test(f) &&
    [
      'android-dreams',
      'bioluminescent-reef',
      'chrome-velocity',
      'cosmic-horror',
      'desert-horizon',
      'holographic-future',
      'mid-century-modern',
      'prairie-bloom',
      'psychedelic-groove',
      'quantum-stream',
      'renaissance-atelier',
      'ricochet',
      'nexus-core',
      'terraform',
    ].some((kit) => f === `sites/${kit}/js/main.js`),
);

/** es-check 9.9.1 report shape, exactly as the 2026-12-03 probe captured it.
 *  Default checked count is the S-web-030-measured corpus (156: 152 shipped
 *  source JS + the 4 generated dist/assets/js/*.js files) — any default below
 *  MIN_CHECKED_FILES would make every PASS fixture a floor violation. */
function escheckReport(files, checked = 156) {
  const lines = [`info: ES-Check: checking ${checked} files...`];
  if (files.length > 0) {
    lines.push(`error: ES-Check: there were ${files.length} ES version matching errors.`);
    for (const file of files) {
      lines.push(
        'info: ',
        '      ES-Check Error:',
        '      ----',
        `      · erroring file: ${file} at ${file}:1:0`,
        '      · error: SyntaxError: Unexpected token (1:0)',
        '      · see the printed err.stack below for context',
        '      ----',
        '',
      );
    }
  }
  return lines.join('\n');
}

describe('baseline integrity (the scoreboard)', () => {
  it('carries exactly the 27 files left of the 35 the 2026-12-03 es2019 probe measured', () => {
    assert.deepEqual([...BASELINE_PENDING_FIXES.keys()].sort(), BASELINE_FILES);
    assert.equal(BASELINE_FILES.length, 27);
  });

  it('names every finding-008 kit among the fourteen, classed 008', () => {
    assert.equal(NAMED_008.length, 14);
    for (const file of NAMED_008) {
      assert.equal(BASELINE_PENDING_FIXES.get(file).klass, '008', `${file} must be class 008`);
    }
    const namedClass = [...BASELINE_PENDING_FIXES.values()].filter((e) => e.klass === '008').length;
    assert.equal(namedClass, 14, 'exactly fourteen entries may claim the -008 name');
  });

  it('every entry exists on disk, is classed honestly, and carries the serial pointer + escalation date', () => {
    for (const [file, entry] of BASELINE_PENDING_FIXES) {
      assert.ok(
        existsSync(resolve(ROOT, file)),
        `baseline names ${file} which no longer exists — delete the row`,
      );
      assert.ok(
        ['008', 'es2020', 'esm'].includes(entry.klass),
        `${file} class ${entry.klass} unknown`,
      );
      assert.match(
        entry.reason,
        /probe 2026-12-03|probe@|es2019 probe/,
        `${file} reason must date its measurement`,
      );
      assert.ok(
        entry.reason.includes(SERIAL_POINTER),
        `${file} reason must point at ${SERIAL_POINTER}`,
      );
      assert.ok(
        entry.reason.includes(ESCALATE_BY),
        `${file} reason must carry the ${ESCALATE_BY} escalation frame`,
      );
      assert.match(
        entry.reason,
        /DELETE this entry|DELETE|must go|removed/,
        `${file} reason must state the removal plan`,
      );
    }
  });

  it('target, patterns and corpus floor are the measured ones', () => {
    assert.equal(ES_TARGET, 'es2019');
    // S-web-030 (website-031): the generated dist/assets/js/*.js — kit-manifest
    // included — joined the corpus, so the floor scans the shipped artifact
    // after generation, not just the sources that produced it. The CI legs
    // moved BELOW the build step for that reason.
    assert.deepEqual(CHECK_PATTERNS, [
      'sites/*/js/*.js',
      'shared/assets/js/*.js',
      'dist/assets/js/*.js',
    ]);
    assert.ok(
      MIN_CHECKED_FILES >= 156,
      'floor may only be raised from the measured corpus (175 at the 2026-12-03 probe; 152 re-anchored by S-website-29 after pruning 23 unreferenced JS files; 156 re-anchored by S-web-030 when the 4 generated dist/assets/js/*.js files joined), never lowered',
    );
  });
});

describe('decide() — warn-then-block semantics', () => {
  it('PASSES with warnings while the failing set equals the baseline exactly', () => {
    // es-check names EVERY failing file in each report, so the warn-only state
    // in the field is precisely failing == baseline: no unknown offender, no
    // stale row. A partial failure list means the missing entries were fixed,
    // and the stale law below reddens that until the scoreboard is pruned.
    const v = decide({ exitCode: 1, output: escheckReport(BASELINE_FILES) });
    assert.equal(v.code, EXIT_OK);
    assert.deepEqual(v.warn, BASELINE_FILES);
    assert.deepEqual(v.unknown, []);
    assert.deepEqual(v.stale, []);
  });

  it('PASSES fully green only when nothing fails AND the baseline has been emptied', () => {
    // exit 0, zero failures, baseline FULL → every row is stale: warn-only debt
    // cannot persist silently once the floor would be fully enforceable.
    const full = decide({ exitCode: 0, output: escheckReport([], 156) });
    assert.equal(full.code, EXIT_VIOLATION);
    assert.deepEqual(full.stale, BASELINE_FILES);

    // baseline emptied (the post-S-website-20/33 state) → genuinely green.
    // Contained mutation with exact restore; the size pin below proves it.
    const snapshot = [...BASELINE_PENDING_FIXES.entries()];
    try {
      BASELINE_PENDING_FIXES.clear();
      assert.equal(decide({ exitCode: 0, output: escheckReport([], 200) }).code, EXIT_OK);
    } finally {
      for (const [k, v] of snapshot) BASELINE_PENDING_FIXES.set(k, v);
    }
    assert.equal(BASELINE_PENDING_FIXES.size, 27, 'fixture must restore the baseline exactly');
  });

  it('reddens on ANY un-baselined failing file (the whole point)', () => {
    const v = decide({
      exitCode: 1,
      output: escheckReport(['sites/chrome-velocity/js/main.js', 'sites/new-kit/js/main.js']),
    });
    assert.equal(v.code, EXIT_VIOLATION);
    assert.deepEqual(v.unknown, ['sites/new-kit/js/main.js']);
    assert.deepEqual(v.warn, ['sites/chrome-velocity/js/main.js']);
    assert.match(v.problems.join('\n'), /NOT baselined/);
  });

  it('reddens on stale baseline entries (a cleared file must be deleted from the scoreboard)', () => {
    const everything = BASELINE_FILES.filter((f) => f !== 'sites/terraform/js/main.js');
    const v = decide({ exitCode: 1, output: escheckReport(everything) });
    assert.equal(v.code, EXIT_VIOLATION);
    assert.deepEqual(v.stale, ['sites/terraform/js/main.js']);
    assert.deepEqual(v.unknown, []);
    assert.match(v.problems.join('\n'), /no longer fail the floor and must be DELETED/);
  });
});

describe('decide() — anti-neutering (structural errors are never green)', () => {
  it('spawn failure exits 2', () => {
    const v = decide({ exitCode: -1, output: '', spawnError: new Error('ENOENT npx') });
    assert.equal(v.code, EXIT_STRUCTURE_ERROR);
  });

  it('missing summary line exits 2 (report shape changed / command never ran)', () => {
    const v = decide({ exitCode: 0, output: 'something something' });
    assert.equal(v.code, EXIT_STRUCTURE_ERROR);
    assert.match(v.problems.join('\n'), /no `checking N files` summary/);
  });

  it('checked-count below the corpus floor exits 2 (vacuous green vector)', () => {
    const v = decide({ exitCode: 0, output: escheckReport([], 3) });
    assert.equal(v.code, EXIT_STRUCTURE_ERROR);
    assert.match(v.problems.join('\n'), /below the pinned corpus floor/);
  });

  it('nonzero exit naming zero files exits 2 (broken run, unread verdict)', () => {
    const v = decide({ exitCode: 1, output: escheckReport([], 156) });
    assert.equal(v.code, EXIT_STRUCTURE_ERROR);
    assert.match(v.problems.join('\n'), /while naming ZERO failing files/);
  });

  it('exit 0 while naming failures exits 2 (contradictory report)', () => {
    const v = decide({ exitCode: 0, output: escheckReport(['sites/terraform/js/main.js']) });
    assert.equal(v.code, EXIT_STRUCTURE_ERROR);
    assert.match(v.problems.join('\n'), /contradictory report/);
  });

  it('collectReport extracts paths only from the pinned bullet shape', () => {
    const { checked, files } = collectReport(
      escheckReport(['sites/a/js/x.js', 'sites/b/js/y.js'], 42),
    );
    assert.equal(checked, 42);
    assert.deepEqual([...files].sort(), ['sites/a/js/x.js', 'sites/b/js/y.js']);
  });
});

describe('CI + deploy wiring', () => {
  const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));

  it('es-check is an EXACT-pinned devDependency (report shape is parsed by path)', () => {
    assert.equal(pkg.devDependencies['es-check'], '9.9.2');
  });

  it('lint:es-floor runs the gate script', () => {
    assert.equal(pkg.scripts['lint:es-floor'], 'node scripts/es-floor-gate.mjs');
  });

  it('the mirror legs exist on both workflows with the !cancelled() guard', () => {
    const lint = readFileSync(resolve(ROOT, '.github/workflows/lint.yml'), 'utf8');
    const pages = readFileSync(resolve(ROOT, '.github/workflows/pages.yml'), 'utf8');
    for (const [name, body] of [
      ['lint.yml', lint],
      ['pages.yml', pages],
    ]) {
      assert.ok(
        body.includes('run: npm run lint:es-floor'),
        `${name} must run the ES floor leg (deploy-gate mirrors command sets — keep them equal)`,
      );
      const step = body.split('\n').findIndex((l) => l.trim() === 'run: npm run lint:es-floor');
      assert.ok(step > 0);
      assert.match(
        body.split('\n')[step - 1],
        /if: \$\{\{ !cancelled\(\) \}\}/,
        `${name}: es-floor leg must carry !cancelled()`,
      );
    }
  });

  it('the legs sit AFTER lint:js on both sides (floor asserts after the lint family)', () => {
    for (const f of ['.github/workflows/lint.yml', '.github/workflows/pages.yml']) {
      const body = readFileSync(resolve(ROOT, f), 'utf8');
      assert.ok(
        body.indexOf('run: npm run lint:js') < body.indexOf('run: npm run lint:es-floor'),
        `${f}: es-floor must follow lint:js`,
      );
    }
  });

  it('the commands lint.yml already ran are byte-unchanged in spirit: lint:js body and aggregate lint untouched', () => {
    assert.equal(pkg.scripts['lint:js'], 'node tools/lint.mjs js');
    assert.match(
      pkg.scripts.lint,
      /run-p --continue-on-error --aggregate-output --print-name lint:html lint:css lint:js/,
    );
  });
});

describe('script doctrine (header truth)', () => {
  const source = readFileSync(resolve(ROOT, 'scripts/es-floor-gate.mjs'), 'utf8');

  it('documents the finding, the serial lanes, the escalation date and the 2-code split', () => {
    assert.ok(source.includes('phlix-website-008'));
    assert.ok(source.includes(SERIAL_POINTER));
    assert.ok(source.includes(ESCALATE_BY));
    assert.match(source, /EXIT_STRUCTURE_ERROR \(2\)/);
    assert.match(source, /never 0/);
  });

  it('main guard: importing the module never spawns es-check', () => {
    assert.match(
      source,
      /if \(process\.argv\[1\] === fileURLToPath\(import\.meta\.url\)\) \{\n\s*process\.exitCode = main\(\);/,
    );
  });
});
