/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// feature-detect.mjs — pure rule scanner for new_site.md §7 compliance.
//
// phlix-website-022: the 2026-07 authoring pass constructed
// `new IntersectionObserver` with no capability check in a large cohort of
// shipped kits (the construct throws on browsers without IO — notably the
// older embedded WebViews and Safari < 14 this estate still serves — and the
// exception kills the whole script), and called `.addEventListener('change')`
// on MediaQueryList results whose receivers need the same forgiveness.
// §7 states the mandate in six words: "feature-detect and no-op without it."
//
// Lives in its own module so tools/selfcheck.mjs (check 18) and
// test/feature-detect-gate.test.mjs share one SSOT without importing the
// selfcheck CLI (which runs on import).
'use strict';

export const IO_TOKEN = "'IntersectionObserver' in window";
const IO_BUILD = /new\s+IntersectionObserver\s*\(/;

/**
 * Returns [{ line, kind }] for a single JS source string.
 *
 *  1. IntersectionObserver: a file that constructs `new IntersectionObserver(`
 *     must carry the feature-detect token `'IntersectionObserver' in window`
 *     somewhere in itself. The rule is FILE-level on purpose: it mirrors the
 *     grep the finding's acceptance uses, and the guards land in varied shapes
 *     (early-return, show-all pre-branch, stub-ternary, opener extension), so
 *     a line-local check would false-positive on every legitimate form.
 *
 *  2. MediaQueryList change listeners: for any `var/let/const NAME = …
 *     matchMedia(…)` binding in the file, `NAME.addEventListener('change', …)`
 *     must be capability-guarded. Accepted spellings (estate precedents):
 *       - `if (NAME.addEventListener) { … }`            (abstract-canvas:154)
 *       - `NAME.addEventListener && …` / `NAME.addEventListener ?`
 *       - `typeof NAME.addEventListener === 'function'` (stardust-observatory)
 *     Element `change` listeners (checkbox / toggle refs not matchMedia-derived)
 *     are NOT flagged — EventTarget.addEventListener is universal on elements.
 */
export function featureDetectIssues(source) {
  const lines = source.split('\n');
  const issues = [];

  // Rule 1 — IntersectionObserver file-level feature-detect.
  if (IO_BUILD.test(source) && !source.includes(IO_TOKEN)) {
    for (let i = 0; i < lines.length; i++) {
      if (IO_BUILD.test(lines[i])) {
        issues.push({ line: i + 1, kind: 'bare `new IntersectionObserver` (no feature-detect)' });
      }
    }
  }

  // Rule 2 — MediaQueryList change-listener capability guard.
  const mqlVars = new Set();
  for (const m of source.matchAll(/\b(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*[^;]*\.matchMedia\s*\(/g)) {
    mqlVars.add(m[1]);
  }
  if (mqlVars.size) {
    const callRe = /\b([A-Za-z_$][\w$]*)\.addEventListener\s*\(\s*['"]change['"]/g;
    for (let i = 0; i < lines.length; i++) {
      let m;
      callRe.lastIndex = 0;
      while ((m = callRe.exec(lines[i]))) {
        const name = m[1];
        if (!mqlVars.has(name)) continue;
        const win = lines.slice(Math.max(0, i - 2), i + 1).join('\n');
        const esc = name.replace(/\$/g, '\\$');
        const guarded =
          new RegExp(`if\\s*\\(\\s*${esc}\\.addEventListener`).test(win) ||
          new RegExp(`${esc}\\.addEventListener\\s*(&&|\\?)`).test(win) ||
          new RegExp(`typeof\\s+${esc}\\.addEventListener`).test(win);
        if (!guarded) {
          issues.push({
            line: i + 1,
            kind: `unguarded MediaQueryList \`${name}.addEventListener('change')\``,
          });
        }
      }
    }
  }

  return issues;
}
