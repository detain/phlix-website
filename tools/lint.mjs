#!/usr/bin/env node
/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// Wrapper: run one linter over a glob corpus, and refuse to report success
// when the corpus is empty.
//
// The original law here was the opposite: "skip a linter with a friendly
// message when no files match", because htmlhint returns 0 on empty matches
// while stylelint, eslint and linkinator exit non-zero. That truce was wrong
// for targets whose corpus is COMMITTED files: a gate that inspected zero
// files passes every assertion it makes, so an empty match on a committed
// corpus is a broken glob or a moved directory, never a benign checkout.
// `links` set the precedent from the start (its corpus is dist/, built); S-website-38
// (finding phlix-website-055) extends it to `html` and `css`, whose corpora —
// root *.html and sites/** — are entirely tracked in git, so the "fresh
// checkout with no built sites" excuse never applied to them. Such targets
// carry `requiresFiles: true` plus an `emptyCorpusReason`; the legacy friendly
// skip survives only on targets without the flag.
//
// Targets are the generated brand-kit sites (sites/<slug>/), the hand-authored
// root pages (index.html = the gallery template, 404.html = the Pages error
// shim), and tools/. The old `variants/**` patterns were dropped: that
// directory was deleted on 2026-06-30 and replaced by sites/<slug>/.

import { spawn } from 'node:child_process';
import { globSync } from 'glob';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , tool, ...rest] = process.argv;
if (!tool) {
  console.error('Usage: tools/lint.mjs <html|css|js|links>');
  process.exit(64);
}

// Root *.html (index.html, 404.html) is linted and format-checked, but is
// deliberately NOT in the `links` target: both are build templates whose real
// links only exist after `npm run build` injects them (index.html renders its
// cards from window.__PHLIX_KITS__) and 404.html's no-JS link is the absolute
// Pages base path `/phlix-website/`, which resolves nowhere in the source tree.
// linkinator would report those as broken. Check dist/ instead if you want them.
const ROOT_HTML = ['*.html'];

// ---------------------------------------------------------------------------
// `links`: why it scans dist/ and why concurrency is pinned low
// ---------------------------------------------------------------------------
// linkinator validates LIVE urls, so both of these matter a great deal.
//
// 1. CONCURRENCY. linkinator defaults to **100 simultaneous connections**. The
//    old target (sites/**/*.html) is 1258 files carrying 4671 links, and the
//    overwhelming majority point at one host — detain.github.io. That run
//    rate-limits GitHub Pages within seconds: 196 links came back [429], and
//    the host kept returning 429 to ordinary single curl requests for more than
//    20 minutes AFTER the run finished. A page that returned 200 before the run
//    returned 429 after it. So the job was corrupting its own measurement, and
//    consecutive runs (the weekly cron plus any PR) poison each other.
//    `--retry` alone does NOT fix this: Fastly answers with `retry-after: 0`,
//    so an honoured retry fires immediately and simply re-hits the limit. The
//    concurrency cap is the part that actually works; --retry is a belt to its
//    braces. --timeout stops a hung socket stalling the job forever (the old
//    run also produced 11 links in state [0], no status at all).
//
// 2. SCOPE. sites/ holds more site directories than ship. `npm run build` only
//    emits the ones that have a loadable brand-kits/<slug>.js — the exact set
//    and its count are pinned in brand-kits/expected-kits.json (deliberately
//    not restated here, so this comment cannot drift from the pin) — and dist/
//    is what GitHub Pages publishes. The rest are not on the internet, so
//    every absolute self-reference they contain is a guaranteed 404: in the
//    run that motivated this target (historical measurement), 653 of the
//    843 distinct broken urls were exactly that, correctly-written links to
//    pages that are simply not deployed. Checking them told us nothing about
//    the published site and buried the ~121 real defects underneath.
//    dist/**/*.html is the artifact that actually ships, so that is what gets
//    checked. Consequence: `npm run linkcheck` needs `npm run build` first, and
//    zero matched files is a FAILURE for this target rather than a skip — see
//    `requiresFiles` below. An unbuilt dist/ silently "passing" would be the
//    purest form of the fake green this whole file exists to prevent.
//
// ⚠ Do NOT try to make this offline with --url-rewrite-search/--url-rewrite-replace.
// It was tried, A/B'd against a no-rewrite control on dist/velocity-x/index.html,
// and it SILENTLY DROPS the rewritten links: the control reported the canonical,
// the og:image and the JSON-LD logo as three separate broken urls, and with the
// rewrite in place all three vanished from the report entirely — neither OK nor
// BROKEN, just absent. That is a fake pass, not a fix.
// The Pages base path, derived exactly like tools/build.mjs's BASE_PATH — but
// read defensively from this script's own location: test/linkcheck-gate.test.mjs
// and test/kit-inventory-gate.test.mjs run a verbatim COPY of this file from a
// scratch root that has no shared/, and the copy must still load. An empty
// string here simply means the links target runs without the skip below.
let linksBasePath = '';
try {
  const siteUrl = String(
    JSON.parse(readFileSync(new URL('../shared/content.json', import.meta.url), 'utf8')).site.url,
  ).replace(/\/+$/, '');
  linksBasePath = siteUrl ? new URL(siteUrl).pathname.replace(/\/+$/, '') : '';
} catch {
  /* scratch-root copy: no site.url to read */
}

const LINKS_ARGS = [
  '--silent',
  '--concurrency', '8',
  '--retry',
  '--retry-errors',
  '--timeout', '30000',
  // The 404 shim/manifest pair is site-absolute under the Pages base path
  // (host-free since S-web-035, so off-host mirrors keep the 404 story). In
  // disk mode linkinator serves dist/ from an ephemeral loopback origin that
  // does not know the base path, so a `/phlix-website/...` ref resolves to a
  // path that exists only on the deploy host — skip exactly that shape. The
  // refs are not left unchecked: push-gated `npm run linkcheck:internal`
  // serves dist/ base-path-aware and requests them for real, and
  // test/csp-gate law 5 + test/asset-fingerprint law 1 pin the spelling.
  // Anchored to the loopback host, so no external URL can ever match.
  ...(linksBasePath
    ? ['--skip', `^http://127\\.0\\.0\\.1:[0-9]+${linksBasePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`]
    : []),
];

// website-031 (step S-web-030): the gate/tooling surface — scripts/*.mjs (the
// audit-gate, es-floor-gate and add-copyright CLIs) and test/*.mjs (the whole
// tripwire suite, ~200KB in variant-copy-truth alone) — was formatted and
// linted by NOTHING. A gate script that fails to parse, or a test file with a
// stray `no-unused-vars` that later becomes an `error`, was invisible to every
// leg here until the moment it broke a run. Both roots now enter the prettier
// corpus AND the eslint `js` corpus below; the corpus was brought to zero
// violations in the same commit that widened it (a format pass over
// scripts/**/*.mjs + test/**/*.mjs, plus the 7 eslint errors those files
// carried: 2 `no-regex-spaces`, 3 `no-useless-assignment`, 2 `no-useless-escape`).
const PRETTIER_PATTERNS = [
  ...ROOT_HTML,
  'sites/**/*.html',
  'sites/**/*.css',
  'sites/**/*.js',
  'shared/**/*.json',
  'docs/**/*.md',
  'scripts/**/*.mjs',
  'test/**/*.mjs',
];

// `links` targets dist/, NOT sites/ — see the long note above `LINKS_ARGS`.
const targets = {
  html: {
    bin: 'htmlhint',
    patterns: [...ROOT_HTML, 'sites/**/*.html'],
    // Both pattern sets are committed sources, so zero matches is a broken
    // glob, not a fresh checkout — fail loud instead of skipping (S-website-38).
    requiresFiles: true,
    emptyCorpusReason: 'its corpus is COMMITTED source (root *.html + sites/**/*.html); ' +
      'zero matches means a glob broke or the tree moved, not a checkout without built sites.',
  },
  css:  {
    bin: 'stylelint',
    patterns: ['sites/**/*.css'],
    requiresFiles: true,
    emptyCorpusReason: 'its corpus is COMMITTED source (all sites/**/*.css is tracked); ' +
      'zero matches means a glob broke or the tree moved, not a checkout without built sites.',
  },
  // `brand-kits/*.js` added by S281. Until then this corpus — 79 files of
  // build-critical JavaScript, the input to every site the repo publishes — was
  // linted by NOTHING: not eslint, not prettier, not format:check. That is how
  // event-horizon.js shipped a plain SyntaxError (an unquoted object key
  // containing a space) and sat undeployed for months; eslint cannot parse it
  // either, so this target would have reported it on the commit that introduced
  // it. Measured backlog when the pattern was added: ONE error, `no-dupe-keys`
  // in cybernetic-surge.js:282, fixed in the same commit.
  // ⚠ The prettier/`format-check` corpus is deliberately NOT widened here: 78 of
  // the 80 files differ from .prettierrc.json, almost entirely single-vs-double
  // quotes, which is an ~80k-line reformat of data files. Counted and stated in
  // the S281 worklog; it is a separate change, not a rider on a bug fix.
  js:   {
    bin: 'eslint',
    // website-031 (step S-web-030): `scripts/**/*.mjs` + `test/**/*.mjs` joined
    // the corpus. The gate CLIs (audit-gate, es-floor-gate, add-copyright) and
    // the whole tripwire suite were linted by nothing — a syntax slip or a
    // rule that graduates from warn to error in a gate script was invisible
    // here until it broke a run. The 7 eslint errors those files carried at
    // inclusion (2 no-regex-spaces, 3 no-useless-assignment, 2 no-useless-
    // escape) were fixed in the same commit, so this widened corpus is green
    // from the day it lands. The 9 remaining findings are warnings only, and
    // eslint exits 0 on warnings — same posture as the pre-existing corpus.
    patterns: ['brand-kits/*.js', 'sites/**/*.js', 'tools/**/*.mjs', 'scripts/**/*.mjs', 'test/**/*.mjs'],
    // See `pinnedSubcorpus` below: 79 of those files are the brand kits, and
    // that 79 is asserted against a manifest rather than against the glob.
    //
    // ⚠ `test` is applied to the file list this script is about to hand the
    // linter — NOT to a re-glob of the pattern above. The first version of this
    // check re-globbed `brand-kits/*.js`, and a mutation proved it decorative:
    // changing the target pattern to `brand-kits/*.jsx` dropped all 79 kits from
    // eslint's corpus (270 -> 191 files inspected) while the pin cheerfully
    // reported "79 / 79" and the gate exited 0. A check that measures something
    // other than what the tool actually consumed is not a check.
    pinnedSubcorpus: {
      label: 'brand-kits/*.js',
      test: (f) => /^brand-kits\/[^/]+\.js$/.test(f),
      pinFile: 'brand-kits/expected-kits.json',
      pinKey: 'count',
    },
  },
  links:{ bin: 'linkinator', patterns: ['dist/**/*.html'], extraArgs: LINKS_ARGS, requiresFiles: true, emptyCorpusReason: 'this target checks the BUILT artifact; run `npm run build` first.' },
  // website-031 (step S-web-030): a dist HTML-validity leg. The `html` target
  // above lints the COMMITTED sources (root *.html + sites/**/*.html); this one
  // runs the same htmlhint rules over dist/**/*.html — the artifact GitHub
  // Pages actually publishes. The two corpora differ after build: dist carries
  // the build-injected links, the base-path-rewritten 404 shim and the
  // per-kit pages that never exist under sites/, so a template that renders
  // invalid HTML only after injection was validated by nothing. `links` already
  // proved dist/ is the right corpus for a shipped-artifact gate; this is the
  // htmlhint twin of that decision. requiresFiles: an unbuilt dist/ is a fake
  // green, exactly as for `links`.
  'html-dist': {
    bin: 'htmlhint',
    patterns: ['dist/**/*.html'],
    requiresFiles: true,
    emptyCorpusReason: 'this target checks the BUILT artifact; run `npm run build` first.',
  },
  'format-check': { bin: 'prettier', patterns: PRETTIER_PATTERNS, extraArgs: ['--check'] },
  format:         { bin: 'prettier', patterns: PRETTIER_PATTERNS, extraArgs: ['--write'] },
};

const t = targets[tool];
if (!t) {
  console.error(`Unknown lint tool: ${tool}`);
  process.exit(64);
}

const thisFile = fileURLToPath(import.meta.url);
const projectRoot = resolve(dirname(thisFile), '..');
const configPath = resolve(projectRoot, '.stylelintrc.json');

const files = t.patterns.flatMap((p) => globSync(p, { cwd: projectRoot })).filter(Boolean);

if (files.length === 0) {
  // `requiresFiles` targets treat a zero-match corpus as FAILURE: a gate that
  // inspected zero files passes every assertion it makes. `links` because its
  // corpus is dist/, which only exists after `npm run build`; `html`/`css`
  // because their corpora are committed sources, so "no files" means a glob
  // broke or the tree moved underneath the gate (S-website-38). Targets
  // without the flag keep the legacy friendly skip.
  if (t.requiresFiles) {
    console.error(
      `[lint:${tool}] no files match ${t.patterns.join(', ')} -> exit 1\n` +
      `[lint:${tool}] ${t.emptyCorpusReason ?? 'this target requires a non-empty corpus.'} ` +
      `Refusing to report success on an empty corpus.`,
    );
    process.exit(1);
  }
  console.log(`[lint:${tool}] no files match ${t.patterns.join(', ')} — skipping`);
  process.exit(0);
}

// ---------------------------------------------------------------------------
// The sub-corpus pin (S281)
// ---------------------------------------------------------------------------
// The file count printed at the bottom of this script is honest about how many
// files the linter saw, but it is derived from the very globs it is reporting
// on — so it self-adjusts. If `brand-kits/*.js` stopped matching (a mistyped
// pattern, a moved directory, someone "tidying" the list), `lint:js` would still
// find 191 files under sites/ and tools/, still print a plausible number, and
// still exit 0, with 79 files of build-critical JavaScript silently unchecked
// again. That is the same defect this step exists to remove, one layer up.
//
// So the brand-kit slice of the corpus is counted separately and compared to an
// INDEPENDENT denominator: `count` in brand-kits/expected-kits.json, the
// hand-maintained pin build.mjs already uses. Drift in either direction is a
// failure. An empty slice therefore cannot pass either.
//
// The slice is taken from `files` — the exact list about to be passed to the
// linter — so neutering the glob above is caught. See the ⚠ on `test`.
if (t.pinnedSubcorpus) {
  const { label, test: inSlice, pinFile, pinKey } = t.pinnedSubcorpus;
  const matched = files.filter(inSlice);
  let expected;
  try {
    expected = JSON.parse(readFileSync(resolve(projectRoot, pinFile), 'utf8'))[pinKey];
  } catch (err) {
    console.error(`[lint:${tool}] cannot read the sub-corpus pin ${pinFile}: ${err.message} -> exit 1`);
    process.exit(1);
  }
  if (!Number.isInteger(expected) || expected <= 0) {
    console.error(
      `[lint:${tool}] ${pinFile} "${pinKey}" is ${JSON.stringify(expected)} — a pin of zero ` +
        `pins nothing, so this check would be satisfied by an empty corpus -> exit 1`,
    );
    process.exit(1);
  }
  console.log(
    `[lint:${tool}] sub-corpus ${label}: ${matched.length} / ${expected} ` +
      `(pinned by ${pinFile}) of ${files.length} file(s) being linted`,
  );
  if (matched.length !== expected) {
    console.error(
      `[lint:${tool}] ${label} contributed ${matched.length} file(s) to the lint corpus but ` +
        `${pinFile} pins ${expected} -> exit 1\n` +
        `[lint:${tool}] Refusing to lint a partial corpus and report success. If the kit set really ` +
        `changed, update ${pinFile} ("kits" AND "count") in the same commit.`,
    );
    process.exit(1);
  }
}

const toolArgs = (tool === 'css')
  ? ['--config', configPath, ...(t.extraArgs ?? []), ...files, ...rest]
  : [...(t.extraArgs ?? []), ...files, ...rest];

const child = spawn('npx', ['--no-install', t.bin, ...toolArgs], { stdio: 'inherit', cwd: projectRoot });
child.on('exit', (code) => {
  // Always print a corpus size and an exit code, even on success.
  //
  // stylelint prints NOTHING when it is happy, and htmlhint's own summary is
  // easy to lose in 1260 lines of "Config loaded". That silence is what let
  // S268's defect hide: `npm run lint` was `run-p` without --continue-on-error,
  // so a failing sibling KILLED lint:css mid-run, and a killed task and a clean
  // task looked identical in the CI log — no output either way. 3859 stylelint
  // errors sat behind that ambiguity across 40 consecutive red runs.
  //
  // A gate that inspected zero files also passes every assertion it makes, so
  // the file count is the part that makes a green here mean something. Read
  // this line, not the absence of complaints.
  console.log(`[lint:${tool}] ${t.bin} inspected ${files.length} files -> exit ${code ?? 1}`);
  process.exit(code ?? 1);
});
