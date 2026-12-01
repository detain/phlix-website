// Guard: the link checker must measure the published artifact, and must not
// sabotage its own measurement.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR.
//
// WHY THIS FILE EXISTS
// --------------------
// The Link Check workflow reported "1636 broken links, 4671 scanned, 1258
// files". Almost none of that was a broken link.
//
//   * 196 came back [429] and 11 came back [0]. linkinator defaults to ONE
//     HUNDRED simultaneous connections, and nearly every url in the corpus
//     points at a single host, detain.github.io. The job rate-limited GitHub
//     Pages within seconds. It was not a transient: a url that answered 200
//     before the run answered 429 for more than twenty minutes after it, to an
//     ordinary single curl. The gate was corrupting the thing it measured, and
//     the weekly cron plus any PR run would poison each other.
//
//     `--retry` is not a fix on its own. Fastly returns `retry-after: 0`, so an
//     honoured retry fires immediately into the same limit. Capping concurrency
//     is the part that works.
//
//   * 653 of the 843 distinct broken urls were correctly-written absolute
//     self-references belonging to sites that are NOT DEPLOYED. sites/ holds
//     138 site directories; `npm run build` only emits the 76 that have a
//     loadable brand kit, and dist/ is what Pages publishes. Checking source
//     files that never ship guaranteed a 404 apiece and buried the real
//     defects under them.
//
// WHAT IT ASSERTS
// ---------------
//   1. `links` scans dist/ (the deploy artifact), not sites/ (the source tree).
//   2. Concurrency is explicitly capped well below linkinator's default of 100.
//   3. An empty corpus FAILS this target instead of skipping — dist/ only
//      exists after a build, so "no files" means nothing was checked.
//   4. linkcheck.yml runs `npm run build` before `npm run linkcheck`.
//   5. At runtime in an empty scratch root: `html` and `css` (the flag the
//      S-website-38 fix added to them) exit 1 with the refusal wording, and a
//      target WITHOUT the flag keeps the legacy friendly skip — both sides of
//      the branch law, pinned by spawning a copy of the tool, not by grepping
//      prose that merely claims it.
//
// Assertions strip comments from the file they inspect first, so this detector
// cannot be satisfied by the prose above or by the prose in its subject.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Strip comments so no assertion can be satisfied by the prose in its subject.
//
// ⚠ Block comments are only stripped when the `/*` opens a line. A naive
// /\/\*[\s\S]*?\*\//g eats the `/**/` inside glob literals like
// 'dist/**/*.html' and 'sites/**/index.html', turning them into 'dist*.html' —
// which made the very assertion below fail against correct code.
function stripComments(src) {
  return src.replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, '').replace(/^\s*\/\/.*$/gm, '');
}

const lintSrc = stripComments(readFileSync(resolve(root, 'tools/lint.mjs'), 'utf8'));

test('non-vacuity: tools/lint.mjs survived comment-stripping', () => {
  assert.ok(lintSrc.includes('linkinator'), 'stripping removed the whole file');
  assert.ok(lintSrc.includes('const targets'), 'the targets table is gone');
});

test('the links target scans the built artifact, not the source tree', () => {
  const linksLine = lintSrc.split('\n').find((l) => l.includes('linkinator'));
  assert.ok(linksLine, 'no linkinator target found');

  assert.match(
    linksLine,
    /dist\/\*\*\/\*\.html/,
    'links must scan dist/**/*.html — sites/ contains 62 site directories that are never deployed, and every absolute self-reference in them is a guaranteed 404',
  );
  assert.ok(
    !/'sites\/\*\*\/\*\.html'/.test(linksLine),
    'links must NOT scan sites/**/*.html',
  );
});

test('linkinator concurrency is capped far below its default of 100', () => {
  assert.match(
    lintSrc,
    /'--concurrency',\s*'(\d+)'/,
    'the links target must pass an explicit --concurrency',
  );
  const n = Number(lintSrc.match(/'--concurrency',\s*'(\d+)'/)[1]);
  assert.ok(
    n > 0 && n <= 16,
    `--concurrency is ${n}; linkinator's default of 100 rate-limited GitHub Pages for >20 minutes, so this must stay small`,
  );
  assert.ok(lintSrc.includes("'--retry'"), '--retry should still be set as a secondary measure');
});

test('an empty corpus FAILS the links target instead of skipping', () => {
  // The estate's commonest fake pass is a gate that inspected zero files. dist/
  // does not exist until `npm run build` runs, so this target is the one place
  // an empty match is definitely a mistake rather than a fresh checkout.
  //
  // ⚠ The pin must scan the linkinator LINE, not the whole file. S-website-38
  // gave `html` and `css` the same flag, so a whole-file match went
  // decorative: a mutation stripping `requiresFiles: true` from the links line
  // alone still matched (via the html/css lines) and the gate survived. Same
  // class as the ⚠ on `pinnedSubcorpus.test` in tools/lint.mjs itself.
  const linksLine = lintSrc.split('\n').find((l) => l.includes('linkinator'));
  assert.ok(linksLine, 'no linkinator target line found');
  assert.match(
    linksLine,
    /requiresFiles:\s*true/,
    'the links target line itself must carry requiresFiles — not just some line in the file',
  );

  const emptyBranch = lintSrc.slice(lintSrc.indexOf('files.length === 0'));
  assert.ok(
    /requiresFiles[\s\S]{0,400}?process\.exit\(1\)/.test(emptyBranch),
    'the zero-files branch must exit 1 when requiresFiles is set, before it reaches the "skipping" exit 0',
  );
  // Order matters: the failure must come BEFORE the benign skip.
  assert.ok(
    emptyBranch.indexOf('process.exit(1)') < emptyBranch.indexOf('process.exit(0)'),
    'the requiresFiles failure must be evaluated before the generic skip',
  );
});

test('linkcheck.yml builds before it checks', () => {
  const wf = readFileSync(resolve(root, '.github/workflows/linkcheck.yml'), 'utf8')
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');

  assert.ok(wf.includes('npm run linkcheck'), 'the workflow no longer runs linkcheck at all');
  assert.ok(wf.includes('npm run build'), 'the workflow must build before checking dist/');
  assert.ok(
    wf.indexOf('npm run build') < wf.indexOf('npm run linkcheck'),
    'the build step must come BEFORE linkcheck, otherwise dist/ is empty and the gate fails',
  );
});

test('at runtime an empty root REFUSES html/css and still skips a flagless target', () => {
  // Behavioural twin of the textual pins above, in the idiom of
  // test/a11y-gate.test.mjs ('npm run a11y from a tree with no sites…').
  //
  // tools/lint.mjs derives projectRoot from the script's OWN location, so a
  // verbatim copy placed at <scratch>/tools/lint.mjs runs with projectRoot =
  // the empty scratch root: every target globs zero files and lands in the
  // `files.length === 0` branch. Both arms exit there, BEFORE any spawn, so no
  // linter ever runs and this costs milliseconds.
  //
  // Why the whole-file textual pin went decorative and why this is the cure:
  // S-website-38 added `requiresFiles: true` to html and css, so "somewhere in
  // the file matches" no longer convicts a specific target. Stripping the flag
  // from the html (or css, or links) line must redden the spawn for THAT
  // target — that is non-vacuity measured, not asserted.
  //
  // Both sides of the branch law are pinned: flagged targets must exit 1 with
  // the refusal, and a target WITHOUT the flag (format-check) must keep the
  // legacy friendly exit-0 skip. That pair is what makes the exit-1s
  // un-forgeable: deleting the whole requiresFiles branch would turn the
  // html/css spawns green; blanket-failing an empty corpus would turn the
  // format-check skip red.
  //
  // ⚠ format-check is chosen over js deliberately: js's `tools/**/*.mjs`
  // pattern matches the scratch COPY ITSELF (a measured surprise during this
  // very test's birth), giving it a one-file corpus that sails past the skip
  // arm into the sub-corpus pin. format-check's patterns match nothing in the
  // scaffold, so it really exercises the zero-files skip branch.
  const dir = mkdtempSync(join(tmpdir(), 'phlix-lint-empty-'));
  try {
    mkdirSync(join(dir, 'tools'));
    cpSync(resolve(root, 'tools', 'lint.mjs'), join(dir, 'tools', 'lint.mjs'));
    // The copy's bare `import … from 'glob'` resolves by walking up from the
    // script; symlink the repo's node_modules so the load succeeds. The
    // refusal arms exit before anything else is touched, so nothing from
    // node_modules beyond the ESM import ever runs.
    symlinkSync(resolve(root, 'node_modules'), join(dir, 'node_modules'), 'dir');

    const lintCopy = join(dir, 'tools', 'lint.mjs');

    for (const target of ['html', 'css']) {
      const r = spawnSync(process.execPath, [lintCopy, target], {
        cwd: dir,
        encoding: 'utf8',
        timeout: 30_000,
      });
      assert.equal(r.error, undefined, `spawn failed for ${target}: ${r.error}`);
      assert.equal(
        r.status,
        1,
        `\`lint ${target}\` on an empty root must exit 1 (requiresFiles corpus of ` +
          `committed source); got status ${r.status} signal ${r.signal}\n` +
          `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`,
      );
      assert.match(
        r.stderr,
        /no files match/,
        `the ${target} refusal must name the empty glob result`,
      );
      assert.match(
        r.stderr,
        /Refusing to report success on an empty corpus/,
        `the ${target} refusal must say why it failed`,
      );
      assert.ok(
        !/skipping/.test(r.stdout + r.stderr),
        `an empty requiresFiles corpus must never be reported as "skipped" (${target})`,
      );
    }

    const skip = spawnSync(process.execPath, [lintCopy, 'format-check'], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 30_000,
    });
    assert.equal(skip.error, undefined, `spawn failed for format-check: ${skip.error}`);
    assert.equal(
      skip.status,
      0,
      '`lint format-check` has no requiresFiles flag, so an empty root must keep ' +
        `the legacy friendly skip and exit 0; got status ${skip.status}\nstdout:\n${skip.stdout}\nstderr:\n${skip.stderr}`,
    );
    assert.match(
      skip.stdout,
      /no files match .* — skipping/,
      'the flagless skip arm must stay reachable — legacy friendly skip',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
