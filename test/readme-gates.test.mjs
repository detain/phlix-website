// Guard: the README's "Production deploys are gated" menu must be an exact,
// ordered mirror of the steps the `gates` job in `.github/workflows/pages.yml`
// actually runs (review phlix-website-034: the menu listed seven of the fifteen
// steps and quietly left out the size tripwire, es-floor, meta, build and the
// internal link gate).
//
// WHY A TEST AND NOT JUST PROSE
// -----------------------------
// test/deploy-gate.test.mjs pins pages.yml against lint.yml — the deploy path
// against CI. That left the DOCUMENTATION as the one unpinned hop: a gate can
// be added to both workflows in perfect lockstep while the README menu still
// describes yesterday's deploy, which is exactly how a gate list becomes
// folklore. This file closes that last hop: workflow -> README.
//
// WHAT THIS FILE ASSERTS
// ----------------------
//   1. Non-vacuity: pages.yml parses, the gates job exists, and the extracted
//      menu is large enough to be a real mirror.
//   2. Completeness (workflow -> README): every single-line `run` command of
//      the gates job appears in the README section verbatim, and every
//      multi-line `run` step appears BY NAME (checkout/setup-node carry no
//      `run:` — they are plumbing, not gates, and are not in the menu).
//   3. Order: the menu lists those items in workflow order.
//   4. No ghosts (README -> workflow): every `npm run <script>` or
//      `node scripts|tools/<file>.mjs` command named anywhere in the section
//      is a command the gates job actually runs.
//
// WHEN THIS FAILS
// ---------------
// Update whichever side is lying. If a gate is genuinely removed from the
// deploy path, remove it from the menu in the same commit — and let
// test/deploy-gate.test.mjs carry the lint.yml side of the story.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const pagesDoc = yaml.load(readFileSync(resolve(ROOT, '.github/workflows/pages.yml'), 'utf8'));
const readmeText = readFileSync(resolve(ROOT, 'README.md'), 'utf8');

/** The gates job's run-steps, in file order: single-line commands verbatim,
 *  multi-line steps by their `name:`. */
function expectedMenu() {
  const gates = pagesDoc.jobs?.gates;
  assert.ok(gates && Array.isArray(gates.steps), 'pages.yml has no parseable `gates` job');
  return gates.steps
    .filter((s) => s && typeof s.run === 'string')
    .map((s) => {
      const run = s.run.trim();
      if (run.includes('\n')) {
        assert.ok(
          s.name,
          `multi-line run step has no name to pin: ${JSON.stringify(run.slice(0, 40))}...`,
        );
        return { kind: 'step name', value: s.name };
      }
      return { kind: 'command', value: run };
    });
}

/** The README section from its heading up to the next heading at any level. */
function readmeSection() {
  const m = readmeText.match(/### Production deploys are gated\n([\s\S]*?)\n#/);
  assert.ok(m, 'README.md has no "### Production deploys are gated" section to check');
  return m[1];
}

test('both sides of the mirror exist (non-vacuity)', () => {
  assert.ok(
    expectedMenu().length >= 12,
    `expected at least 12 run-steps in the gates job, found ${expectedMenu().length} — if the ` +
      `deploy path really shrank this much, this test and the README menu both need a deliberate rewrite`,
  );
  assert.ok(
    readmeSection().length > 200,
    'the extracted README section is too small to be the gate menu — the heading moved?',
  );
});

test('every gates step is named in the README menu (workflow -> README)', () => {
  const section = readmeSection();
  for (const { kind, value } of expectedMenu()) {
    assert.ok(
      section.includes(value),
      `the gates job runs ${kind} "${value}" but the README "Production deploys are gated" ` +
        `menu does not name it — update the menu in the same commit that changes the workflow ` +
        `(review phlix-website-034)`,
    );
  }
});

test('the README menu lists the gates in workflow order', () => {
  const section = readmeSection();
  let last = -1;
  for (const { kind, value } of expectedMenu()) {
    const at = section.indexOf(value, last + 1);
    assert.ok(
      at >= 0,
      `${kind} "${value}" is missing from the README menu, or appears out of order — the menu ` +
        `must list the gates in the order pages.yml runs them (each item before it must also ` +
        `appear earlier in the section)`,
    );
    last = at;
  }
});

test('the README menu names no gate the workflow does not run (README -> workflow)', () => {
  const realCommands = new Set(
    expectedMenu()
      .filter((e) => e.kind === 'command')
      .map((e) => e.value),
  );
  const claimed = [
    ...readmeSection().matchAll(/npm run [a-z][a-z0-9:-]*/g),
    ...readmeSection().matchAll(/node (?:scripts|tools)\/[a-z-]+\.mjs/g),
  ].map((m) => m[0]);
  assert.ok(
    claimed.length > 0,
    'the README menu contains no commands at all — vacuous ghost check',
  );
  for (const cmd of claimed) {
    assert.ok(
      realCommands.has(cmd),
      `the README gate menu claims "${cmd}" but the gates job never runs it — a command the ` +
        `deploy path does not actually gate on (ghost gate, review phlix-website-034)`,
    );
  }
});
