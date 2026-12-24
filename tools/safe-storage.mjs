/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// safe-storage.mjs — pure rule scanner for guarded storage access.
//
// website-011: the authoring pass shipped kits calling
// `localStorage.getItem/setItem` (and the sessionStorage pair) bare at module
// top level — worst measured instance `sites/midnight-jazz/js/main.js:16,20`
// (also :158/:355). Private-browsing and storage-disabled engines throw a
// SecurityError on the access itself, so one bare call anywhere at top level
// kills every subsequent wiring in the file — nav, reveals, toggles, all of
// it. The cure already exists in-house: `sites/abstract-canvas/js/main.js:21`
// `safeStore(which)`, which returns get/set closures whose bodies wrap the
// real `window[which].getItem/setItem` in try/catch.
//
// The rule is LEXICAL and per-file, mirroring the finding: a direct
// `localStorage.getItem(` / `localStorage.setItem(` /
// `sessionStorage.getItem(` / `sessionStorage.setItem(` call (with or without
// a `window.` prefix) is unlawful unless it sits lexically inside a `try {`
// block. Inside a try the throw is already caught, which is exactly what the
// safeStore helper does — so a file that adopts the idiom carries no direct
// call outside its helper's try blocks and passes; a file that hand-wraps
// single calls in try/catch also passes. A call wrapped in a function but NOT
// in a try is still convicted: the throw only moves to the call site, and the
// kits' init functions run from top level anyway.
//
// Comments and string/template literals are blanked before scanning so a
// `localStorage.setItem(` that appears only in prose or a string is silent,
// and a brace inside a string cannot skew the block tracking.
//
// Lives in its own module so tools/selfcheck.mjs (check 25) and
// test/safe-storage-gate.test.mjs share one SSOT without importing the
// selfcheck CLI (which runs on import).
'use strict';

// Direct storage API calls the rule watches. `window.` prefix optional; the
// member must be `localStorage`/`sessionStorage` spelled as a property, not
// `window['localStorage']` (bracket spelling is not shipped anywhere in the
// corpus; a file reaching storage that way would evade this scan — the
// safeStore idiom is the sanctioned shape and the gate tests pin it).
const STORAGE_CALL = /(?:window\s*\.\s*)?\b(?:local|session)Storage\s*\.\s*(?:getItem|setItem)\s*\(/g;

/**
 * Replace comments and string/template literal CONTENTS with spaces, keeping
 * every offset and newline intact, so brace tracking and call matching only
 * ever see code positions.
 */
export function blankInert(src) {
  const out = src.split('');
  const n = src.length;
  let i = 0;
  const blank = (from, to) => {
    for (let j = from; j < to && j < n; j++) {
      if (out[j] !== '\n') out[j] = ' ';
    }
  };
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') {
      let j = src.indexOf('\n', i);
      if (j === -1) j = n;
      blank(i, j);
      i = j;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      let j = src.indexOf('*/', i + 2);
      j = j === -1 ? n : j + 2;
      blank(i, j);
      i = j;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < n) {
        if (src[j] === '\\') {
          j += 2;
          continue;
        }
        if (src[j] === c) {
          j++;
          break;
        }
        // unterminated single/double quote: stop at the line end
        if (c !== '`' && src[j] === '\n') break;
        j++;
      }
      blank(i + 1, j - (src[j - 1] === c ? 1 : 0));
      i = j;
      continue;
    }
    i++;
  }
  return out.join('');
}

/**
 * Returns [{ line, kind }] for one JS source string: every direct
 * localStorage/sessionStorage getItem/setItem call that is NOT lexically
 * inside a `try {` block.
 */
export function safeStorageIssues(source) {
  const cs = blankInert(source);
  // inTryAt[i] = number of open try blocks at code position i.
  const inTryAt = new Int32Array(cs.length + 1);
  const stack = [];
  let inTry = 0;
  for (let i = 0; i < cs.length; i++) {
    const ch = cs[i];
    if (ch === '{') {
      const isTry = /\btry\s*$/.test(cs.slice(0, i).trimEnd().slice(-24));
      stack.push(isTry);
      if (isTry) inTry++;
    } else if (ch === '}') {
      if (stack.pop()) inTry--;
    }
    inTryAt[i + 1] = inTry;
  }
  const issues = [];
  const lineAt = (idx) => cs.slice(0, idx).split('\n').length;
  STORAGE_CALL.lastIndex = 0;
  let m;
  while ((m = STORAGE_CALL.exec(cs))) {
    if (inTryAt[m.index] > 0) continue;
    const api = m[0].replace(/\s*\($/, '').replace(/\s+/g, ' ');
    issues.push({
      line: lineAt(m.index),
      kind: `unguarded \`${api}…\` — route through a safeStore() helper or wrap in try/catch`,
    });
  }
  return issues;
}
