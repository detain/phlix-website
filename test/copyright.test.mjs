// Tests for the copyright-header injection helpers in scripts/lib/copyright.mjs.
//
// Run with `npm run test:unit`, i.e. `node --test "test/**/*.test.mjs"`. This
// uses node:test and node:assert from the standard library — no new dependency.
// package.json already pins `engines.node >= 24`, where node:test is stable.
// (The glob is quoted so node, not the shell, expands it — DOUBLE quotes, which
// both POSIX shells and cmd.exe strip; single quotes survive literally under
// cmd.exe and would make the pattern match nothing on Windows. Note that the
// directory form `node --test test/` does NOT work on Node 24: it resolves the
// path as a module entry and dies with MODULE_NOT_FOUND.)
//
// Root cause of the defect these guard (fixed in the accompanying change):
// injectCssComment() used to scan for the LAST line containing `*/` in the WHOLE
// file — a loop with no `break`, keeping the highest matching index — instead of
// the terminator of the file's OWN opening comment block. Every site stylesheet
// here is full of later `/* ... */` comments (section banners,
// `/* stylelint-disable ... */` pragmas, and the `/* vendor-fonts:begin */` /
// `/* vendor-fonts:end */` machine markers written by tools/vendor-fonts.mjs), so
// the `* @copyright` line got dropped on whatever comment closed last, as a
// naked, delimiter-less line in the middle of the stylesheet.
//
// This was live-reachable, and it FIRED HERE. scripts/add-copyright.mjs
// discovers site CSS through a hand-rolled readdirSync loop over
// sites/<slug>/css/, NOT through walk() — so the "CSS_EXT is unused, therefore
// the CSS path is dead" reading is wrong; CSS_EXT was unused, but the CSS path
// runs. Measured at git level in THIS repo: 77afc8e "chore: add copyright
// headers (P0)" added 150 bare ` * @copyright` lines across 150
// sites/*/css/*.css files against only 4 `/*` opener lines, and eb20db8 (#57)
// repaired them IN PLACE, adding 112 `/*` openers across 148 of those same files
// to wrap the naked lines in delimiters. phlix-website is the second victim of
// the same P0 header wave as phlix-tokens 9ec4298 (4 design tokens plus a whole
// `.eyebrow` rule destroyed, shipped in a published npm tarball) — not a repo
// that merely might have been hit.
//
// The failure was reproduced on this repo's own sites/afrofuturism/css/base.css
// with its mid-file @copyright line stripped — a reconstruction of the pre-#57
// shape, NOT a stand-in for a newly scaffolded site's CSS (stripping that line
// leaves an empty `/* */`, which this repo's own stylelint gate rejects as
// `comment-no-empty` and exits 2 on): the pre-fix script put the line at 325,
// immediately before `/* vendor-fonts:end */`, and postcss then failed outright
// — "Unknown word *" at line 325 — so the entire stylesheet became unparseable
// and `npm run lint:css` would go red.
//
// All 151 tracked site CSS files are safe TODAY: each carries the marker, so the
// whole-content pre-check short-circuits before injectCssComment() runs, and each
// one parses (the corruption scan is 0/151). The residue of the damage is only
// the placement — 136 of the 151 carry @copyright below line 10, 15 within the
// first 10 — and this fix stops a re-run, or a new site, from repeating it.
//
// NOT every case below discriminates against the pre-fix code, and they are
// labelled so the distinction survives. Each label is derived from ONE MEASURED
// signature — the result of running THIS test body, unmodified, against the
// pre-fix implementation extracted from git (scripts/add-copyright.mjs at the
// commit before this change, truncated at its `// ---- Main ----` marker so it
// has no side effects, plus the MARKER const the old file inlined as a literal).
// Every label is mechanically checkable against that run, not a matter of
// judgement:
//
//   REGRESSION (pre-fix) — FAILS against the pre-fix implementation, PASSES now.
//                          These are the real regression guards.
//   GUARD (ported logic) — PASSES against the pre-fix implementation too. The
//                          pre-fix code got these right, or right by accident
//                          (its duplicate guard was widened as a side effect of
//                          scanning to the LAST `*/`, and its scan began at line
//                          1 so it never mis-closed a degenerate `/*/` opener).
//                          Kept because the ported implementation could
//                          plausibly break them; do NOT mistake them for guards
//                          against the shipped bug.
//   CHARACTERIZATION     — PASSES against both. Documents intended behaviour
//                          without discriminating between implementations.
//
// This is a pure-function test: it imports from scripts/lib/copyright.mjs, which
// reads no files, writes no files and walks no directories, so importing it can
// never touch the tree. The walking CLI lives in scripts/add-copyright.mjs and is
// deliberately NOT imported here.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, extname, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  injectCssComment,
  prependCssComment,
  injectJsDocblock,
  prependJsDocblock,
  COPYRIGHT,
  MARKER,
} from '../scripts/lib/copyright.mjs';

const BOM = String.fromCharCode(0xfeff);

// Mirrors scripts/add-copyright.mjs::processCssFile — the whole-content marker
// pre-check plus the inject-or-prepend dispatch.
function process_(content) {
  if (content.includes(MARKER)) return null;
  return injectCssComment(content) ?? prependCssComment(content);
}

// Strip every well-formed block comment. CSS comments do not nest and have no
// string escaping, so a non-greedy strip is exact — whatever @copyright text
// survives this was emitted OUTSIDE a comment, which is the corruption shape.
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

describe('injectCssComment (CSS copyright injection)', () => {
  // REGRESSION (pre-fix) — the exact shape of this repo's site stylesheets: a
  // banner-style opening comment, a stylelint pragma, section banners, and the
  // vendor-fonts machine markers last.
  it('inserts inside the OPENING comment, not the last comment in the file', () => {
    const input = [
      '/* ============================================================================',
      ' * base.css — Afrofuturism Brand Kit',
      ' * Tokens: colors, spacing, radii, shadows, fonts',
      ' * ============================================================================ */',
      '',
      '/* stylelint-disable declaration-block-single-line-max-declarations */',
      '',
      ':root {',
      '  --color-bg: #0b0b0f;',
      '  --color-ink: #f5f2ea;',
      '}',
      '',
      '/* vendor-fonts:begin — generated by tools/vendor-fonts.mjs; do not edit by hand */',
      '@font-face {',
      "  font-family: 'Nunito';",
      '}',
      '/* vendor-fonts:end */',
      '',
    ].join('\n');

    const result = process_(input);
    const lines = result.split('\n');
    const copyIdx = lines.findIndex((l) => l.includes('@copyright'));

    // Landed inside the opening banner comment, before its terminator.
    assert.ok(copyIdx > 0, 'copyright line must exist and not be line 0');
    const openerCloseIdx = lines.findIndex((l) => l.includes('==== */'));
    assert.ok(
      copyIdx < openerCloseIdx,
      `copyright at ${copyIdx} must precede opener close at ${openerCloseIdx}`,
    );

    // The pre-fix code dropped it immediately before the LAST comment in the
    // file, which here is the vendor-fonts end marker.
    const endMarkerIdx = lines.findIndex((l) => l.includes('vendor-fonts:end'));
    assert.ok(!lines[endMarkerIdx - 1].includes('@copyright'));

    // Nothing swallowed: every comment and declaration survives verbatim.
    assert.ok(
      result.includes(
        '/* vendor-fonts:begin — generated by tools/vendor-fonts.mjs; do not edit by hand */',
      ),
    );
    assert.ok(result.includes('/* vendor-fonts:end */'));
    assert.ok(
      result.includes('/* stylelint-disable declaration-block-single-line-max-declarations */'),
    );
    assert.ok(lines.includes('  --color-bg: #0b0b0f;'));
    assert.ok(lines.includes('  --color-ink: #f5f2ea;'));
  });

  // REGRESSION (pre-fix) — the corruption signature itself: a `* @copyright`
  // line with no enclosing `/* */`. That is what made postcss fail with
  // "Unknown word *", taking the whole stylesheet with it.
  it('never emits a naked @copyright line outside a comment', () => {
    const input = [
      '/* theme.css — tokens',
      '   typography roles, layout containers */',
      ':root {',
      '  --radius-sm: 6px;     /* badges, ticks */',
      '  --radius-md: 10px;    /* buttons, inputs */',
      '  --radius-pill: 9999px;',
      '}',
      '',
      '/* ── Reduced motion ── */',
      '@media (prefers-reduced-motion: reduce) {',
      '  * { animation-duration: 0.01ms !important; }',
      '}',
      '',
    ].join('\n');

    const result = process_(input);

    assert.ok(
      !stripComments(result).includes('@copyright'),
      'no @copyright may survive comment stripping',
    );

    // Each declaration (with its inline trailing comment) survives intact.
    const lines = result.split('\n');
    assert.ok(lines.includes('  --radius-sm: 6px;     /* badges, ticks */'));
    assert.ok(lines.includes('  --radius-md: 10px;    /* buttons, inputs */'));
    assert.ok(lines.includes('  --radius-pill: 9999px;'));

    // And it landed before the first rule, i.e. inside the opening comment.
    const copyIdx = lines.findIndex((l) => l.includes('@copyright'));
    assert.ok(copyIdx > -1);
    assert.ok(copyIdx < lines.indexOf(':root {'));
  });

  // REGRESSION (pre-fix) — a single-line opening comment. The pre-fix loop began
  // at line 1, so it skipped the opener's own terminator and latched onto a later
  // comment, injecting mid-file.
  it('expands a single-line `/* */` opening comment instead of injecting mid-file', () => {
    const input = [
      '/* nojs.css — no-JavaScript fallbacks */',
      '.nojs-banner {',
      '  display: block;',
      '}',
      '',
      '/* a later annotation comment */',
      '.foo {',
      '  color: red;',
      '}',
      '',
    ].join('\n');

    const result = process_(input);
    const lines = result.split('\n');
    const copyIdx = lines.findIndex((l) => l.includes('@copyright'));

    assert.ok(copyIdx > -1);
    assert.ok(copyIdx < lines.indexOf('.nojs-banner {'));
    assert.ok(!stripComments(result).includes('@copyright'));

    // The later annotation and both rules are untouched.
    assert.ok(result.includes('/* a later annotation comment */'));
    assert.ok(result.includes('  display: block;'));
    assert.ok(result.includes('  color: red;'));
  });

  // REGRESSION (pre-fix) — an injected line must adopt the file's own EOL. The
  // pre-fix implementation had no EOL-preservation logic at all, so it spliced a
  // bare-LF line into an otherwise CRLF file. .prettierrc.json pins
  // `endOfLine: "lf"` and prettier --check covers the site CSS, so a stray CR is
  // a lint failure as well as a correctness one.
  it('preserves CRLF line endings on the lines it injects', () => {
    const hasOnlyCrlf = (s) => !/(^|[^\r])\n/.test(s);

    // Multi-line opening comment → the "insert before the closer" branch.
    const multi = ['/*', ' * hdr', ' *', ' */', '', '.a { color: red; }', ''].join('\r\n');
    const multiOut = process_(multi);
    assert.ok(multiOut.includes('@copyright'));
    assert.ok(hasOnlyCrlf(multiOut), 'multi-line branch must stay pure CRLF');
    assert.ok(multiOut.includes(COPYRIGHT + '\r\n'));

    // Single-line opening comment → the "expand into a block" branch.
    const single = ['/* hdr */', '.a { color: red; }', ''].join('\r\n');
    const singleOut = process_(single);
    assert.ok(singleOut.includes('@copyright'));
    assert.ok(hasOnlyCrlf(singleOut), 'single-line branch must stay pure CRLF');

    // No opening comment at all → the prepend branch.
    const bare = ['.a { color: red; }', ''].join('\r\n');
    const bareOut = process_(bare);
    assert.ok(bareOut.includes('@copyright'));
    assert.ok(hasOnlyCrlf(bareOut), 'prepend branch must stay pure CRLF');

    // LF files stay pure LF — the CR is adopted from the input, never added.
    const lf = ['/*', ' * hdr', ' *', ' */', '', '.a { color: red; }', ''].join('\n');
    assert.ok(!process_(lf).includes('\r'));
  });

  // REGRESSION (pre-fix) — a leading UTF-8 BOM must stay at byte 0. The pre-fix
  // prependCssComment() emitted its header IN FRONT of the BOM, stranding U+FEFF
  // mid-file right before the first selector, which postcss then reads as part of
  // that selector — silent rule loss, the same failure class as the naked line.
  it('keeps a leading BOM at the very start of the file, not before the header', () => {
    const input = BOM + ['.a { color: red; }', ''].join('\n');

    const result = process_(input);

    assert.equal(result.charCodeAt(0), 0xfeff);
    assert.equal(result.indexOf(BOM, 1), -1, 'BOM must appear exactly once, at byte 0');
    assert.ok(result.slice(1).startsWith('/*'));
    assert.ok(result.includes('.a { color: red; }'));
  });

  // GUARD (ported logic) — a degenerate `/*/` first line SHARES its `*` between
  // the opener and the apparent closer (`'/*/'.indexOf('*/') === 1`). Treating
  // index 1 as the terminator would split the line into a bare `/` plus a stray
  // ` */`, destroying a source character. The ported scan starts at `openAt + 2`
  // to avoid that. The pre-fix code never hit this because its scan began at
  // line 1.
  it('does not corrupt a degenerate `/*/` first line — falls back to prepending', () => {
    const input = ['/*/', '.a { color: red; }', ''].join('\n');

    // There is no terminator for the opening comment, so injection declines.
    assert.equal(injectCssComment(input), null);

    const result = process_(input);
    const lines = result.split('\n');

    // The input survives verbatim after a freshly prepended header.
    assert.ok(result.endsWith(input));
    assert.ok(result.includes('/*/'));

    // Well-formed prepended block, and no line reduced to a bare `/`.
    assert.equal(lines[0], '/*');
    assert.equal(
      lines.findIndex((l) => l.includes('@copyright')),
      1,
    );
    assert.equal(lines[2], ' */');
    assert.ok(!lines.includes('/'));
  });

  // GUARD (ported logic) — the exported function's duplicate guard covers the
  // WHOLE content, not just the opening block, so a standalone caller cannot
  // inject a SECOND copyright into a file that already has one further down.
  it('refuses a file whose existing copyright sits outside the opening block', () => {
    const input = [
      '/*',
      ' * hdr',
      ' */',
      '.a { color: red; }',
      '/* ' + COPYRIGHT.trim() + ' */',
      '',
    ].join('\n');

    // Called directly — process_()'s own whole-content pre-check would mask a
    // narrowed guard inside injectCssComment().
    assert.equal(injectCssComment(input), null);
    assert.equal((input.match(/@copyright/g) || []).length, 1);
  });

  // CHARACTERIZATION — no leading comment at all → prepend a fresh header.
  it('prepends a fresh header when the file has no leading comment at all', () => {
    const input = ['.nojs-banner {', '  display: block;', '}', ''].join('\n');

    const result = process_(input);
    const lines = result.split('\n');

    assert.equal(lines[0], '/*');
    assert.ok(lines.some((l) => l.includes('@copyright')));
    assert.ok(result.includes('.nojs-banner {'));
    assert.ok(result.includes('  display: block;'));
  });

  // CHARACTERIZATION — idempotency, the property the CLI's "re-run produces zero
  // diff" promise rests on. Every file the (S-web-022-widened) walk enumerates is
  // already stamped — that is asserted from the tree in the corpus block at the
  // bottom of this file, not quoted here — so this is the property that keeps a
  // re-run from touching them.
  it('is idempotent: a file that already has the copyright is left alone', () => {
    const input = [
      '/*',
      ' * already has it',
      ' *',
      COPYRIGHT,
      ' */',
      '',
      '.a { color: red; }',
      '',
    ].join('\n');

    assert.equal(process_(input), null);
    assert.equal(injectCssComment(input), null);
  });
});

describe('injectJsDocblock (JS docblock injection)', () => {
  // Basic case: inject copyright into existing docblock
  it('injects copyright into a simple docblock', () => {
    const input = ['/**', ' * @module kit', ' */', '', 'export const kit = {};', ''].join('\n');

    const result = injectJsDocblock(input);
    assert.ok(result !== null);
    assert.ok(result.includes(COPYRIGHT));
    assert.ok(result.includes('@module kit'));
    assert.ok(result.includes('export const kit = {};'));
  });

  // With shebang: finds docblock after the shebang
  it('finds docblock after shebang line', () => {
    const input = [
      '#!/usr/bin/env node',
      '/**',
      ' * @module kit',
      ' */',
      '',
      'export const kit = {};',
      '',
    ].join('\n');

    const result = injectJsDocblock(input);
    assert.ok(result !== null);
    assert.ok(result.includes(COPYRIGHT));
    // Shebang should still be at start
    assert.ok(result.startsWith('#!/usr/bin/env node'));
    // Docblock and content should follow
    assert.ok(result.includes('export const kit = {};'));
  });

  // No docblock at start (after optional shebang)
  it('returns null when no docblock at file start', () => {
    const input = ['export const kit = {};', ''].join('\n');

    assert.equal(injectJsDocblock(input), null);
  });

  // Unterminated docblock
  it('returns null for unterminated docblock', () => {
    const input = [
      '/**',
      ' * @module kit',
      // no closing */
      'export const kit = {};',
      '',
    ].join('\n');

    assert.equal(injectJsDocblock(input), null);
  });

  // Already has copyright marker
  it('returns null when file already has copyright', () => {
    const input = [
      '/**',
      ' * @module kit',
      ' * @copyright 2026 Joe Huss <detain@interserver.net>',
      ' */',
      '',
      'export const kit = {};',
      '',
    ].join('\n');

    assert.equal(injectJsDocblock(input), null);
  });

  // Empty file
  it('returns null for empty content', () => {
    assert.equal(injectJsDocblock(''), null);
  });

  // Only shebang, no docblock
  it('returns null for file with only shebang', () => {
    const input = '#!/usr/bin/env node\n';
    assert.equal(injectJsDocblock(input), null);
  });

  // Insertion point: after last content line, before @lines
  it('inserts after last content line, before @lines', () => {
    const input = [
      '/**',
      ' * @module kit',
      ' * Some description text that is content',
      ' * @author Joe',
      ' */',
      '',
      'export const kit = {};',
      '',
    ].join('\n');

    const result = injectJsDocblock(input);
    assert.ok(result !== null);

    const lines = result.split('\n');
    const copyIdx = lines.findIndex((l) => l.includes('@copyright'));
    const authorIdx = lines.findIndex((l) => l.includes('@author'));

    // Copyright should be before @author line
    assert.ok(copyIdx < authorIdx, 'copyright should come before @author');
    assert.ok(copyIdx > 0);
  });

  // Insertion point: at docStart+1 when first line after opener is content
  it('inserts at docStart+1 for minimal docblock', () => {
    const input = ['/**', ' */', '', 'export const kit = {};', ''].join('\n');

    const result = injectJsDocblock(input);
    assert.ok(result !== null);

    const lines = result.split('\n');
    const copyIdx = lines.findIndex((l) => l.includes('@copyright'));

    // insertAfter = docStart + 1 = 1, so splice at insertAfter + 1 = 2
    assert.equal(copyIdx, 2);
  });

  // Idempotency: second call returns null
  it('is idempotent: calling twice returns null second time', () => {
    const input = ['/**', ' * @module kit', ' */', '', 'export const kit = {};', ''].join('\n');

    const first = injectJsDocblock(input);
    assert.ok(first !== null);

    const second = injectJsDocblock(first);
    assert.equal(second, null);
  });
});

describe('prependJsDocblock (JS copyright injection — BOM handling)', () => {
  // REGRESSION (pre-fix) — same root cause as the CSS BOM case:
  // prependJsDocblock() used to emit its fresh docblock IN FRONT of a leading
  // BOM. Lower-stakes than the CSS path (U+FEFF is ECMAScript WhiteSpace, so a
  // relocated BOM is benign to node) but the same bug in the same family.
  it('keeps a leading BOM at byte 0, with the docblock landing after it', () => {
    const input = BOM + 'export const kit = {};\n';

    const result = prependJsDocblock(input);

    assert.equal(result.charCodeAt(0), 0xfeff);
    assert.equal(result.indexOf(BOM, 1), -1);
    assert.ok(result.slice(1).startsWith('/**'));
    assert.ok(result.includes(COPYRIGHT));
    assert.ok(result.includes('export const kit = {};'));
  });

  // REGRESSION (pre-fix) — the shebang path, which the BOM fix changes most:
  // pre-fix, `isShebang(BOM + '#!...')` was false (the BOM defeats
  // startsWith('#!')), so the docblock was spliced in FRONT of the shebang,
  // demoting it off byte 0 where alone it is honoured.
  it('keeps a shebang at line 0 when a leading BOM is present, docblock after both', () => {
    const input = BOM + '#!/usr/bin/env node\nexport const kit = {};\n';

    const result = prependJsDocblock(input);

    assert.equal(result.charCodeAt(0), 0xfeff);
    assert.equal(result.indexOf(BOM, 1), -1);
    assert.equal(result.slice(1).split('\n')[0], '#!/usr/bin/env node');
    assert.ok(result.indexOf('/**') > result.indexOf('#!/usr/bin/env node'));
    assert.ok(result.includes(COPYRIGHT));
    assert.ok(result.includes('export const kit = {};'));
  });
});

// ---------------------------------------------------------------------------
// Full-corpus stamping (S-web-022, finding phlix-website-023)
// ---------------------------------------------------------------------------
// The injector walk used to be narrow — brand-kits, each site's js/main.js,
// sites/*/css — and that scope left 231 shipped files unstamped when measured
// on 2026-12-23: 201 under sites/ (every js file that was not main.js, e.g.
// blitzkrieg ships 7 js files, ricochet 4), 7 brand kits, and 23 tools/scripts
// .mjs the walk never reached. The CLI now enumerates all shipped .js/.mjs/.css
// under four roots, and the assertion below is the pin that keeps it that way:
// ZERO files in the corpus may lack the marker.
//
// ⚠ This block is NOT pure, unlike the rest of the file: it reads the working
// tree (read-only — it never writes, and it never imports the walking CLI, whose
// import would rewrite the tree). It mirrors scripts/add-copyright.mjs's
// ROOTS / HEADER_EXTS / EXCLUDE_DIRS by hand for that reason; if the CLI's scope
// changes, change this mirror in the same commit.
describe('add-copyright.mjs corpus (full-corpus stamping — reads the tree)', () => {
  // Mirrors scripts/add-copyright.mjs. Keep the two in lockstep.
  const ROOTS = ['brand-kits', 'sites', 'tools', 'scripts'];
  const HEADER_EXTS = new Set(['.js', '.mjs', '.css']);
  const EXCLUDE_DIRS = new Set([
    'node_modules',
    'dist',
    'vendor',
    '.git',
    'coverage',
    '.github',
    'img',
    'docs',
    'reviews',
    'retired',
  ]);

  function walkDir(dir, files = []) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!EXCLUDE_DIRS.has(entry.name)) walkDir(full, files);
      } else if (HEADER_EXTS.has(extname(entry.name))) {
        files.push(full);
      }
    }
    return files;
  }

  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const perRoot = Object.fromEntries(ROOTS.map((r) => [r, walkDir(join(repoRoot, r))]));
  const corpus = ROOTS.flatMap((r) => perRoot[r]);

  // Non-vacuity floor: a corpus that collapsed to zero — a moved root, a broken
  // mirror — would satisfy "0 unstamped" trivially. That is the same fake-green
  // law tools/lint.mjs encodes as `requiresFiles`. Measured 2026-12-23: 759
  // files (79 brand-kits + 648 sites + 28 tools + 4 scripts).
  it('walks a non-empty corpus out of every root', () => {
    for (const root of ROOTS) {
      assert.ok(perRoot[root].length > 0, `root ${root}/ contributes 0 files — the mirror broke`);
    }
    assert.ok(corpus.length >= 700, `corpus is ${corpus.length} files, expected 700+`);
  });

  // The acceptance assertion: every shipped js/css carries the header.
  it('has zero unstamped files across the whole corpus', () => {
    const missing = corpus.filter((f) => !readFileSync(f, 'utf8').includes(MARKER));
    assert.deepEqual(
      missing.map((f) => relative(repoRoot, f)),
      [],
      `${missing.length} shipped file(s) lack the copyright header`,
    );
  });
});
