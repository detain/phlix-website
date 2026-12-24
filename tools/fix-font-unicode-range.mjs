/**
 * Phlix one-off migration: the hand-authored CSS layer gains the latin
 * unicode-range.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// fix-font-unicode-range.mjs — the committed form of the additions-only pass
// that brought the HAND-AUTHORED layer up to the law test/font-unicode-preload
// .test.mjs law 1 enforces (S-web-012, r1 MINOR-4).
//
// WHY THIS FILE EXISTS
// --------------------
// S-web-012 made `tools/vendor-fonts.mjs --emit` write `unicode-range` into
// every face it generates, but only 24 of the 84 site stylesheets that carry
// faces sit under the vendor-fonts sentinels; the other 706 pool faces live in
// the hand-authored layer, which `--emit` refuses to overwrite (a wholesale
// `--emit --all` would destroy the documented per-site divergences — e.g.
// mega-man's own ranges — and rewrite role stacks corpus-wide). The landing
// commit 7cd5d13 therefore carried 81 stylesheet edits produced by a one-off
// pass that no committed file reproduced, so law 1 had teeth with no
// documented authoring path: the next hand-authored pool face would red it
// with nothing in the tree pointing at the repair. This is that pass.
//
// WHAT IT DOES
// ------------
// For every `sites/**/*.css` @font-face block whose src points at a pool
// `-latin.woff2` binary and declares NO unicode-range, insert the latin
// constant — the same slice `--emit` falls back to for uncaptured faces
// (tools/vendor-fonts.mjs LATIN_UNICODE_RANGE; measured byte-identical to the
// live css2 `latin` block for the whole pool, r1 INFO-2) — wrapped exactly as
// prettier prints it at the repo's printWidth 100. Additions-only: a block
// that already declares a range is left alone verbatim, which is what keeps
// mega-man's over-declared slices outside this pass's blast radius (r1 INFO-3
// is pre-existing and report-only).
//
//   node tools/fix-font-unicode-range.mjs            # apply
//   node tools/fix-font-unicode-range.mjs --dry-run  # report only
//
// Idempotent: every inserted declaration carries a range, so a re-run finds
// nothing and changes nothing. Run it after hand-authoring a pool face, then
// `npm run test:unit` (law 1) to confirm.

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DRY = process.argv.includes('--dry-run');

/** Must stay byte-identical to LATIN_UNICODE_RANGE in tools/vendor-fonts.mjs. */
const LATIN_RANGE =
  'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, ' +
  'U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';

/** The printWidth .prettierrc.json pins — prettier owns these files. */
const PRINT_WIDTH = 100;

/**
 * The wrapped declaration, copied from vendor-fonts.mjs::unicodeRangeDecl:
 * name on its own line, greedy fill at printWidth, two-space continuation
 * indent — what prettier prints for this value, so the pass's output survives
 * `npm run format:check` byte-for-byte.
 */
function unicodeRangeDecl(range, indent = '  ') {
  const oneLine = `${indent}unicode-range: ${range};`;
  if (oneLine.length <= PRINT_WIDTH) return [oneLine];
  const cont = `${indent}  `;
  const items = range
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const out = [`${indent}unicode-range:`];
  let line = '';
  for (const [i, item] of items.entries()) {
    const piece = i === items.length - 1 ? `${item};` : `${item},`;
    const cand = line ? `${line} ${piece}` : `${cont}${piece}`;
    if (line && cand.length > PRINT_WIDTH) {
      out.push(line);
      line = `${cont}${piece}`;
    } else {
      line = cand;
    }
  }
  out.push(line);
  return out;
}

function cssFiles(dir, files = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) cssFiles(full, files);
    else if (entry.name.endsWith('.css') && statSync(full).isFile()) files.push(full);
  }
  return files;
}

let filesChanged = 0;
let facesStamped = 0;
const sheets = cssFiles(join(ROOT, 'sites'));

for (const path of sheets) {
  const css = readFileSync(path, 'utf8');
  const decl = unicodeRangeDecl(LATIN_RANGE).join('\n');
  // Walk the blocks and rebuild from the end so indices stay valid.
  const blocks = [...css.matchAll(/@font-face\s*\{[^}]*\}/g)];
  let out = css;
  let touched = 0;
  for (const m of blocks.reverse()) {
    const body = m[0].slice(0, m[0].length - 1); // without the closing }
    const pool = (body.match(/assets\/fonts\/([a-z0-9-]+\.woff2)/) || [])[1];
    if (!pool || !pool.endsWith('-latin.woff2')) continue;
    if (/unicode-range\s*:/i.test(body)) continue;
    // Insert immediately before the block's closing brace. A `}` on its own
    // line (every corpus block) keeps its newline and gains the declaration
    // above it; an inline `}` gains the newline too. Either way the result is
    // the shape prettier prints and --emit writes: src line, range, `}`.
    const at = m.index + m[0].length - 1;
    const lead = out[at - 1] === '\n' ? '' : '\n';
    out = out.slice(0, at) + lead + decl + '\n' + out.slice(at);
    touched += 1;
  }
  if (touched) {
    filesChanged += 1;
    facesStamped += touched;
    if (!DRY) writeFileSync(path, out, 'utf8');
  }
}

console.log(
  `[fix-font-unicode-range] ${DRY ? 'would stamp' : 'stamped'} ${facesStamped} pool face(s) ` +
    `across ${filesChanged} stylesheet(s) of ${sheets.length} scanned` +
    (DRY ? ' (dry run, no writes)' : ''),
);
