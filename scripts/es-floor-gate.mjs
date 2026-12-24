/**
 * es-floor-gate — ES-level assertion so old-engine syntax can't ship (warn-then-block).
 *
 * WHY THIS EXISTS (finding phlix-website-008, HIGH):
 * Fourteen shipped kits put ES2020 `?.`/`??` into classic deferred scripts
 * (`<script src="js/main.js" defer>`, no type="module", no transpile step). On
 * pre-2020 engines the WHOLE file dies at parse time — interactivity is gone,
 * silently, per visitor. Nothing in the toolchain could catch it: eslint ran
 * with `ecmaVersion: 'latest'` (accepts anything), the repo carried no
 * browserslist contract and no es-check floor. This gate is that floor:
 * es-check parses every shipped classic-script JS at ES2019 — the newest
 * syntax level we may serve without a build step — and the assertion is wired
 * into CI (lint.yml) and the production deploy path (pages.yml gates),
 * mirrored per test/deploy-gate.test.mjs so it can never gate CI-only.
 *
 * WARN-THEN-BLOCK SEMANTICS (the repo's gate philosophy — see
 * scripts/audit-gate.mjs for the pattern): the corpus does not pass this floor
 * today. The measured ES2019 failure set (35 files probed 2026-12-03 at
 * c99b4d6c; 27 rows remain — S-website-29 deleted 8 rows on 2026-12-03 when it
 * pruned those files as unreferenced shipped JS) is BASELINE_PENDING_FIXES
 * below; while the failing set is a subset
 * of the baseline the gate prints ::warning:: annotations and exits 0, so the
 * serial fix work (S-website-20/33, same-file ownership of these sites' JS)
 * proceeds without a red deploy on every push. The moment ANY file outside
 * the baseline fails, the gate exits 1 — new old-engine syntax can no longer
 * ship. Baseline entries must be DELETED by the serial lanes as they clear
 * (a cleared entry lingering in the baseline is reported stale and exits 1:
 * warn-only debt may not quietly become permanent). When the last entry is
 * removed, the floor bites for real — every kit must pass es2019 to be green.
 *
 * ESCALATION DATE (warn-only must not rot): any baseline entry STILL present
 * on 2027-06-30 must be escalated to the owner (fix, or an explicit
 * documented reason it stays); the serial lanes carry the pointer, the
 * 2027-06-30 frame matches this estate's other RE-VERIFY-BY duties.
 *
 * ANTI-NEUTERING LAW (same as audit-gate): a silent gate is worse than no
 * gate. The gate distinguishes "checked and passing" from "broken": spawn
 * failure, output we cannot parse (no `checking N files` summary), a check
 * count BELOW the corpus floor (globs stopped matching the shipped JS — a
 * vacuous green), a nonzero exit that names zero failing files, or an exit 0
 * that DID name failures all exit with EXIT_STRUCTURE_ERROR (2) — never 0.
 *
 * Exit codes: 0 pass (clean, or subset of baseline with warnings) ·
 * 1 floor violation (un-baselined failure, or stale baseline entries) ·
 * 2 gate itself failed (structural — the verdict is unusable, not "clean").
 *
 * Importing this module never execs es-check (main guard at the bottom) —
 * test/es-floor-gate.test.mjs imports it and runs zero processes, mirroring
 * scripts/audit-gate.mjs.
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const EXIT_OK = 0;
export const EXIT_VIOLATION = 1;
export const EXIT_STRUCTURE_ERROR = 2;

/** Target level: ES2019 = everything pre-Chrome-80/Safari-13.1 understands. */
export const ES_TARGET = 'es2019';

/**
 * The corpus the shipped JS is checked at, as literal argv (spawnSync passes
 * these unexpanded; es-check globs internally — same shape as the 2026-12-03
 * probe that measured the baseline). Any pattern change must keep the floor
 * below honest, or the gate reddens on checked < MIN_CHECKED_FILES.
 *
 * `dist/assets/js/*.js` added by website-031 (step S-web-030): the generated
 * kit-manifest.js (plus gallery.js, error-shim.js, error-manifest.js copies)
 * was invisible to this floor — the scan ran BEFORE the build emitted it, so
 * the single largest shipped JS file (27KB of build-generated JSON-as-JS)
 * could ship ES2020+ syntax past every es-check leg. The gate legs in
 * lint.yml/pages.yml now run AFTER `npm run build` for exactly this reason.
 * Anti-vacuity is free here: es-check 9.9.2 exits nonzero with NO
 * `checking N files` summary when any pattern matches nothing (measured), so
 * an unbuilt dist/ lands in EXIT_STRUCTURE_ERROR (2), never a green — the
 * leg cannot silently check less than it claims.
 */
export const CHECK_PATTERNS = ['sites/*/js/*.js', 'shared/assets/js/*.js', 'dist/assets/js/*.js'];

/**
 * Corpus floor from the 2026-12-03 probe (175 files), re-anchored to 152 the
 * same day by S-website-29 (its dist sweep pruned 23 unreferenced shipped JS
 * files, 175→152), and raised to 156 by S-web-030 when the four generated
 * dist/assets/js/*.js files (kit-manifest.js, gallery.js, error-shim.js,
 * error-manifest.js) joined the corpus — 156 measured at the widened tip,
 * not guessed. File counts only grow as kits are added; a drop below 156
 * means the patterns stopped matching shipped JS, which is a vacuous-green
 * vector, not a win.
 */
export const MIN_CHECKED_FILES = 156;

/** Fix lanes that must delete entries as they clear, and the escalation frame. */
export const SERIAL_POINTER = 'S-website-20/33';
export const ESCALATE_BY = '2027-06-30';

export class EsFloorGateError extends Error {}

// [file, class, first-failure location (probe 2026-12-03 @ c99b4d6c)]
// class '008'  = named by finding phlix-website-008; probe L:C matches the
//                finding's cited line exactly for all fourteen.
// class 'es2020' = first failure is an Unexpected-token (ES2020+ syntax) at
//                L:C; same class as -008, outside its named fourteen.
// class 'esm'  = first failure is `'import' and 'export' may appear only with
//                'sourceType: module'` — ESM syntax failing script-mode parse;
//                either served classic (broken on every engine, not just old
//                ones) or unreferenced. Needs adjudication, not just downlevel.
const BASELINE_ROWS = [
  ['sites/chrome-velocity/js/main.js', '008', '163:10'],
  ['sites/desert-horizon/js/main.js', '008', '21:40'],
  ['sites/ricochet/js/main.js', '008', '324:70'],
  ['sites/nexus-core/js/main.js', '008', '193:39'],
  ['sites/holographic-future/js/main.js', '008', '197:39'],
  ['sites/mid-century-modern/js/main.js', '008', '220:41'],
  ['sites/terraform/js/main.js', '008', '25:35'],
  ['sites/android-dreams/js/main.js', '008', '42:49'],
  ['sites/cosmic-horror/js/main.js', '008', '214:50'],
  ['sites/bioluminescent-reef/js/main.js', '008', '181:65'],
  ['sites/prairie-bloom/js/main.js', '008', '161:33'],
  ['sites/psychedelic-groove/js/main.js', '008', '50:32'],
  ['sites/quantum-stream/js/main.js', '008', '159:39'],
  ['sites/renaissance-atelier/js/main.js', '008', '66:13'],
  ['sites/cavern-depths/js/main.js', 'es2020', '86:10'],
  ['sites/demolition-crew/js/particles.js', 'es2020', '15:28'],
  ['sites/easter-egg/js/main.js', 'es2020', '25:18'],
  ['sites/film-noir/js/main.js', 'es2020', '22:35'],
  ['sites/garage-band/js/main.js', 'es2020', '86:10'],
  ['sites/jungle-trek/js/main.js', 'es2020', '170:10'],
  ['sites/popcorn-palace/js/main.js', 'es2020', '86:10'],
  ['sites/session-studio/js/main.js', 'es2020', '87:10'],
  ['sites/speedrun-timer/js/main.js', 'es2020', '25:35'],
  ['sites/synthwave-sunset/js/main.js', 'es2020', '24:35'],
  ['sites/time-machine/js/main.js', 'es2020', '23:35'],
  ['sites/demolition-crew/js/demo-mode.js', 'esm', '130:0'],
  ['sites/demolition-crew/js/main.js', 'esm', '6:0'],
];

const REMOVAL_PLAN =
  `Fix under ${SERIAL_POINTER} (downlevel/transpile or rewire), then DELETE this ` +
  `entry in the same change — the gate reports a baseline entry whose file no ` +
  `longer fails as STALE (exit 1). Still present on ${ESCALATE_BY}? Escalate to ` +
  `the owner; warn-only debt does not age into permanence here.`;

function baselineReason(file, klass, loc) {
  const head =
    klass === '008'
      ? `phlix-website-008 named kit; ES2020 \`?.\`/\`??\` in the classic deferred ${file} ` +
        `(first bad token at ${loc}, probe 2026-12-03) — the file parse-dies on pre-2020 engines, ` +
        `so the kit ships without interactivity there. `
      : klass === 'es2020'
        ? `ES2020+ syntax in ${file} (first bad token at ${loc}, es2019 probe 2026-12-03) — same ` +
          `class as phlix-website-008, outside its named fourteen. `
        : `ESM syntax (${loc === '—' ? 'import/export, see kit' : `${loc}`}) in ${file} fails es2019 ` +
          `SCRIPT-mode parse (probe 2026-12-03) — if it is served classic it is broken on every ` +
          `engine (not just old ones); if unreferenced it must go or be module-served. `;
  return head + REMOVAL_PLAN;
}

/** Exact GHSA-style discipline: every tolerated failure is listed by name. */
export const BASELINE_PENDING_FIXES = new Map(
  BASELINE_ROWS.map(([file, klass, loc]) => [
    file,
    { klass, loc, reason: baselineReason(file, klass, loc) },
  ]),
);

const MAX_BUFFER_BYTES = 32 * 1024 * 1024;

/** Run the pinned devDependency es-check exactly like the measuring probe did. */
export function runEsCheck() {
  // `npx --no-install` is this repo's tool-spawn convention (tools/lint.mjs):
  // it resolves the bin from the lockfile-installed tree and fails LOUD when
  // es-check is absent — a missing dep surfaces as EXIT_STRUCTURE_ERROR (2),
  // never as a green run. Fixed argv, no interpolation, no shell.
  const result = spawnSync('npx', ['--no-install', 'es-check', ES_TARGET, ...CHECK_PATTERNS], {
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER_BYTES,
    shell: false,
  });
  return {
    exitCode: result.status ?? -1,
    // es-check writes its report to stdout; stderr is captured too so an
    // npm/npx failure banner is visible in the structural-error message.
    output: `${result.stdout ?? ''}\n${result.stderr ?? ''}`,
    spawnError: result.error ?? null,
  };
}

/**
 * Parse an es-check report into { checked, files }. Throws EsFloorGateError on
 * output we cannot read (the shape this pins: `checking N files` summary line
 * and `· erroring file: <path>` bullets).
 */
export function collectReport(output) {
  const checkedMatch = /ES-Check: checking (\d+) files/.exec(output);
  if (!checkedMatch) {
    throw new EsFloorGateError(
      `es-check output carries no \`checking N files\` summary — the report shape changed ` +
        `or the command never ran; refusing to certify a verdict we cannot read: ` +
        `${JSON.stringify(String(output).slice(0, 300))}`,
    );
  }
  const files = new Set();
  for (const m of output.matchAll(/erroring file: (\S+)/g)) files.add(m[1]);
  return { checked: Number(checkedMatch[1]), files };
}

/**
 * Pure decision: gate facts in, verdict out.
 * Returns { code, warn[], unknown[], stale[], problems[], checked }.
 */
export function decide({ exitCode, output, spawnError = null }) {
  if (spawnError) {
    return {
      code: EXIT_STRUCTURE_ERROR,
      checked: null,
      warn: [],
      unknown: [],
      stale: [],
      problems: [`es-check could not be executed: ${spawnError.message}`],
    };
  }

  let checked;
  let failing;
  try {
    ({ checked, files: failing } = collectReport(output));
  } catch (error) {
    return {
      code: EXIT_STRUCTURE_ERROR,
      checked: null,
      warn: [],
      unknown: [],
      stale: [],
      problems: [
        error instanceof EsFloorGateError
          ? error.message
          : `es-check parse failed: ${error.message}`,
      ],
    };
  }

  const problems = [];
  if (checked < MIN_CHECKED_FILES) {
    problems.push(
      `es-check inspected ${checked} file(s), below the pinned corpus floor of ${MIN_CHECKED_FILES} ` +
        `(measured 2026-12-03) — the shipped JS corpus stopped being seen; a floor that checks nothing ` +
        `is the vacuous-green vector this gate exists to prevent. Fix CHECK_PATTERNS, do not lower the floor.`,
    );
  }
  if (exitCode !== 0 && failing.size === 0) {
    problems.push(
      `es-check exited ${exitCode} while naming ZERO failing files — the run itself failed ` +
        `(bad flag, crash, unspawnable bin); refusing to treat a broken floor-check as a green one.`,
    );
  }
  if (exitCode === 0 && failing.size > 0) {
    problems.push(
      `es-check exited 0 while still naming ${failing.size} failing file(s) — contradictory report; ` +
        `the verdict cannot be certified.`,
    );
  }
  if (problems.length > 0) {
    return { code: EXIT_STRUCTURE_ERROR, checked, warn: [], unknown: [], stale: [], problems };
  }

  const unknown = [...failing].filter((f) => !BASELINE_PENDING_FIXES.has(f)).sort();
  const warn = [...failing].filter((f) => BASELINE_PENDING_FIXES.has(f)).sort();
  const stale = [...BASELINE_PENDING_FIXES.keys()].filter((f) => !failing.has(f)).sort();

  if (unknown.length > 0) {
    problems.push(
      `${unknown.length} file(s) fail the ${ES_TARGET} floor and are NOT baselined: ${unknown.join(', ')} — ` +
        `downlevel/transpile the syntax (preferred, see each entry's fix shape) or, only with review, add a ` +
        `justified ${SERIAL_POINTER}-style entry. Unreviewed baselining defeats the floor.`,
    );
  }
  if (stale.length > 0) {
    problems.push(
      `${stale.length} baseline entr(ies) no longer fail the floor and must be DELETED (scoreboard ` +
        `discipline, audit-gate doctrine): ${stale.join(', ')}.`,
    );
  }
  if (problems.length > 0) {
    return { code: EXIT_VIOLATION, checked, warn, unknown, stale, problems };
  }
  return { code: EXIT_OK, checked, warn, unknown, stale, problems };
}

export function main() {
  const verdict = decide(runEsCheck());

  for (const file of verdict.warn) {
    console.log(`::warning file=${file}::es-floor: ${BASELINE_PENDING_FIXES.get(file).reason}`);
  }
  for (const file of verdict.unknown) {
    console.error(
      `::error file=${file}::es-floor: fails ${ES_TARGET} and is not baselined — old engines parse-die on this file`,
    );
  }
  for (const problem of verdict.problems) {
    console.error(`es-floor-gate: ${problem}`);
  }
  if (verdict.code === EXIT_OK) {
    console.log(
      verdict.warn.length === 0
        ? `es-floor-gate: PASS — ${verdict.checked} shipped JS file(s) parse at ${ES_TARGET}; floor fully enforced`
        : `es-floor-gate: PASS (warn) — ${verdict.warn.length}/${BASELINE_PENDING_FIXES.size} baseline file(s) still ` +
            `fail ${ES_TARGET} (warnings above; ${SERIAL_POINTER} owns clearing them), 0 new failures`,
    );
  }
  return verdict.code;
}

// Main guard: importing this module (test/es-floor-gate.test.mjs does) never
// execs es-check — only `node scripts/es-floor-gate.mjs` does.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
