#!/usr/bin/env node
/**
 * add-copyright.mjs - Idempotent copyright-header injector for phlix-website.
 * Adds @copyright 2026 Joe Huss <detain@interserver.net> to every shipped JS
 * (.js/.mjs) and CSS file under the traversal roots brand-kits/, sites/, tools/
 * and scripts/. S-web-022 widened this from the old narrow scope (brand-kits,
 * each site's js/main.js, and the per-site css directories), which left 231
 * files unstamped when measured: 201 under sites/, 7 brand kits, and 23
 * tools/scripts .mjs the old walk never reached. (Globs are deliberately
 * spelled in prose here: a star-slash sequence inside this block would
 * terminate it early.)
 *
 * Re-run produces zero diff when all files already have the header.
 *
 * Usage: `node scripts/add-copyright.mjs` (run from the repo root — paths are
 * resolved against process.cwd()).
 *
 * This file is the CLI half only: walking, reading, writing, reporting. All of
 * the pure header-manipulation logic lives in ./lib/copyright.mjs so it can be
 * unit-tested (test/copyright.test.mjs, `npm run test:unit`) without importing
 * this file. That is why there is deliberately NO
 * `import.meta.url === pathToFileURL(process.argv[1]).href` main-guard here:
 * importing the library can never trigger the walk, and such a guard silently
 * evaluates false whenever the script is reached through a symlink
 * (pathToFileURL does not resolve symlinks, import.meta.url is the realpath),
 * which turns the entire run into a zero-output, exit-0 no-op.
 *
 * scripts/ is now a traversal root, so this file and ./lib/copyright.mjs sit
 * inside their own walk. They are skipped only because each contains the MARKER
 * string in its prose/definitions and the duplicate pre-check sees it — do not
 * reword either mention away without moving these files out of ROOTS first
 * (see the matching note in ./lib/copyright.mjs).
 */

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, extname, basename } from 'node:path';

import {
  injectCssComment,
  prependCssComment,
  injectJsDocblock,
  prependJsDocblock,
  MARKER,
} from './lib/copyright.mjs';

// Directories never walked, at any depth. `retired` holds archived one-off
// tools (tools/retired/, see its README); `reviews` is the phlix review scratch
// tree; the rest are build output, dependencies or non-shipped assets.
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
const EXCLUDE_FILES = new Set([]);

// The shipped-source extensions this repo stamps. .cjs is deliberately absent:
// tools/lh-sample.cjs is a local Lighthouse sample harness, not shipped source,
// and the S-web-022 backlog it must match counts .mjs only.
const HEADER_EXTS = new Set(['.js', '.mjs', '.css']);

// Traversal roots — each is walked IN FULL (S-web-022).
const ROOTS = ['brand-kits', 'sites', 'tools', 'scripts'];

function walk(dir, exts, files = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!EXCLUDE_DIRS.has(entry.name)) walk(full, exts, files);
    } else {
      const ext = extname(entry.name);
      const base = basename(entry.name);
      if (exts.has(ext) && !EXCLUDE_FILES.has(base)) {
        files.push(full);
      }
    }
  }
  return files;
}

function processJsFile(filepath) {
  const content = readFileSync(filepath, 'utf8');
  if (content.includes(MARKER)) return null;
  return injectJsDocblock(content) ?? prependJsDocblock(content);
}

function processCssFile(filepath) {
  const content = readFileSync(filepath, 'utf8');
  if (content.includes(MARKER)) return null;
  return injectCssComment(content) ?? prependCssComment(content);
}

// ---- Main ----
const ROOT = process.cwd();

// One corpus, one loop, dispatched on extension. The old code built three
// collections by hand — a walk() over brand-kits plus two readdirSync site
// loops — and those loops WERE the blind spot: anything that was not a site's
// main.js, or not under brand-kits/, never entered a collection (the preloaded
// `content` in each entry was dead weight; processJsFile/processCssFile re-read
// the file anyway).
const files = ROOTS.flatMap((root) => walk(join(ROOT, root), HEADER_EXTS));

let changed = 0;
const touched = [];

for (const file of files) {
  const newContent = extname(file) === '.css' ? processCssFile(file) : processJsFile(file);
  if (newContent !== null) {
    writeFileSync(file, newContent, 'utf8');
    changed++;
    touched.push(file);
    console.log('ADDED: ' + file);
  } else {
    console.log('SKIP:  ' + file);
  }
}

console.log(`\nDone: ${changed} of ${files.length} file(s) updated.`);
if (touched.length > 0) {
  console.log('\nTouched:');
  for (const f of touched) console.log('  ' + f);
}
