/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// dangling-var.mjs — pure rule scanner for per-site var() cascade integrity
// (finding phlix-website-007 High, step phlix-website::S-web-006).
//
// A `var(--x)` with no fallback whose name nothing in the site's own cascade
// defines does not fail loudly: it resolves to the property's initial (or
// inherited) value, so the whole declaration silently vanishes at paint time.
// The 2026-07 authoring pass shipped 79 refs in that shape across 15 kits
// (finding-era count 31; the corpus has grown since): night-hawk references a
// `--text-*` type scale it never defined (41 refs, its .text-* utility
// classes carry the same sizes as literals instead), six kits reach for
// `--space-5`/`--space-10` steps their spacing scale skipped, android-dreams
// chains `--color-bg` — a name the site never adopted — twice, one kit
// centers with an undefined `--space-auto`, and `neural-link/hub.html` has a
// typo'd `var(--space5)`.
//
// Lives in its own module so tools/selfcheck.mjs (check 20) and
// test/dangling-var-gate.test.mjs share one SSOT without importing the
// selfcheck CLI (which runs on import) — same split as feature-detect.mjs.
'use strict';

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// A custom-property definition: `--x:` anywhere in the text (CSS declarations,
// HTML style attributes / <style> blocks, JS cssText templates all share the
// shape). Trailing whitespace before the colon is legal CSS.
const VAR_DEF = /(--[A-Za-z0-9_-]+)\s*:/g;
// A var() reference. Group 2 is the comma that opens a fallback — a reference
// WITH a fallback resolves regardless of what the cascade defines, so it is
// never dangling and never flagged. A nested `var(--b)` inside another var's
// fallback is matched by the same scan and judged on its own.
const VAR_REF = /var\(\s*(--[A-Za-z0-9_-]+)(\s*,)?/g;
// Runtime definition: `setProperty('--x', …)` in the site's own JS. Vars set
// per-element at runtime (celtic-twilight's --tx particle offsets,
// stardust-observatory's --dx/--dy sparks, abstract-canvas's --palette-lift)
// are legitimate cascade members, not danglings.
const VAR_SETPROP = /setProperty\(\s*['"](--[A-Za-z0-9_-]+)['"]/g;

// /* … */ (CSS and JS block comments) and <!-- … --> (HTML). A var() mention
// inside a comment is prose, not a reference; a `--x:` inside one is not a
// definition either.
function commentRanges(text) {
  const ranges = [];
  for (const m of text.matchAll(/\/\*[\s\S]*?\*\//g)) ranges.push([m.index, m.index + m[0].length]);
  for (const m of text.matchAll(/<!--[\s\S]*?-->/g)) ranges.push([m.index, m.index + m[0].length]);
  return ranges;
}

function inComment(ranges, idx) {
  for (const [a, b] of ranges) if (idx >= a && idx < b) return true;
  return false;
}

function readFlat(dir, ext) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .sort()
    .map((f) => [f, readFileSync(join(dir, f), 'utf8')]);
}

/**
 * Returns [{ rel, line, name }] for every fallback-less `var(--x)` reference
 * in a site's authored cascade that no definition in that same cascade
 * supplies. `siteDir` is `sites/<slug>/`.
 *
 * Definition sources (the union is per-site, matching how the browser sees
 * the cascade — every stylesheet the pages link is in this directory):
 *   - `--x:` in sites/<slug>/css/*.css, sites/<slug>/*.html (style attributes
 *     and <style> blocks alike), and sites/<slug>/js/*.js (cssText templates,
 *     e.g. speakeasy-gold's `--angle: ${angle}deg`);
 *   - `setProperty('--x', …)` in the site's JS.
 * Reference sources: the site's CSS and HTML (JS template internals are the
 * script's own business and resolve against whatever the script itself sets).
 * Commented-out text in any of them is stripped from both sides.
 */
export function danglingVarRefs(siteDir) {
  const css = readFlat(join(siteDir, 'css'), '.css').map(([f, t]) => [`css/${f}`, t]);
  const html = readFlat(siteDir, '.html');
  const js = readFlat(join(siteDir, 'js'), '.js');

  const defs = new Set();
  for (const [, text] of [...css, ...html, ...js]) {
    const ranges = commentRanges(text);
    for (const m of text.matchAll(VAR_DEF)) {
      if (!inComment(ranges, m.index)) defs.add(m[1]);
    }
  }
  for (const [, text] of js) {
    for (const m of text.matchAll(VAR_SETPROP)) defs.add(m[1]);
  }

  const found = [];
  for (const [rel, text] of [...css, ...html]) {
    const ranges = commentRanges(text);
    for (const m of text.matchAll(VAR_REF)) {
      if (m[2]) continue; // has a fallback — resolves regardless
      if (inComment(ranges, m.index)) continue;
      if (defs.has(m[1])) continue;
      found.push({ rel, line: text.slice(0, m.index).split('\n').length, name: m[1] });
    }
  }
  return found;
}
