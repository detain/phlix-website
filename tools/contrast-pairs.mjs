/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// tools/contrast-pairs.mjs — the corpus-wide measured contrast gate
// (finding phlix-website-002 Critical, step phlix-website::S-web-002).
//
// 68 of the 79 shipped kits state an `accessibility.minimum_contrast`
// promise in prose, and until this module nothing ever MEASURED it: the
// audit found body text and links rendering as low as 1.33:1 (desert-mirage
// #87ceeb on #f5deb3) under kits claiming WCAG AA. The hand roster in
// test/contrast-token-pairs.test.mjs law 1 fences only the pairs a reviewer
// named by hand; this module turns the promise into a measurement over the
// whole corpus: every shipped kit's TEXT and LINK pairs, read off the
// cascade it actually ships, against the floor the kit itself declares.
//
// The law (pure, importable, no I/O beyond the sites tree):
//
//   1. PAIRS: two classes, both measured on the page background:
//        text-on-bg  — the body rule's `color` (fallback: the background
//                      token candidates), the finding's "body text" class;
//        link-on-bg  — the last depth-0 `a` / `a:link` / `a:visited` rule's
//                      `color`; `inherit` means the link paints with the
//                      text colour and rides the text pair; a keyword
//                      (black/white) resolves; `var(--x)` chains resolve one
//                      level, exactly like the law-1 reader.
//      A pair whose fg or bg does not resolve to a literal #hex is SKIPPED,
//      not failed: an rgb()/gradient layer is CSS-side business the fence
//      (tools/kit-css-agreement.mjs) also refuses to guess through. A kit
//      dodging measurement by renaming its tokens is convicted by
//      `measureKitCoverage` in tools/a11y.mjs, not here.
//   2. BACKGROUND / TEXT FALLBACKS: when the body rule states no literal,
//      the shipped :root candidates are consulted —
//      bg: --color-bg, --color-background, --color-bg-primary, --color-dark;
//      text: --color-text, --color-text-primary, --color-foreground.
//   3. FLOOR: the kit's own `accessibility.minimum_contrast` prose, read as
//      the WCAG body-text floor it promises: any AA invocation (the phrase
//      "AA" or "4.5:1") means 4.5:1; a promise that names only AAA / 7:1
//      means 7:1; a kit that declares nothing still owes WCAG AA law, so
//      the default is 4.5. Achievement ratios in the prose ("= 17.5:1 —
//      exceeds AAA") are measurements, not floors, and never convict.
//   4. CASCADE: rules are read at depth 0 only — an `a { color: … }` nested
//      in @media/@supports is conditional paint and must not acquit (or
//      convict) the default view. Stylesheets merge in the order the pages
//      load them — the generated tokens.css layer first, then base.css,
//      theme.css, components.css, then any other sheet alphabetically —
//      with LATER declarations winning per CSS cascade.
//
// Wired into tools/selfcheck.mjs as check 26 and pinned corpus-wide by
// test/contrast-token-pairs.test.mjs law 5 (teeth in law 6).

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/* ── colour maths (WCAG 2.x relative luminance) ─────────────────────────── */

function expandHex(value) {
  const h = String(value ?? '').trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(h)) return '#' + [...h.slice(1)].map((c) => c + c).join('');
  if (/^#[0-9a-f]{6}$/.test(h)) return h;
  return null;
}

/** WCAG relative luminance of a #hex, or null when the value is not a hex. */
export function relativeLuminance(hexIn) {
  const hex = expandHex(hexIn);
  if (!hex) return null;
  const n = parseInt(hex.slice(1), 16);
  const lin = (x) => {
    x /= 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** WCAG contrast ratio between two #hex colours, or null if unparseable. */
export function wcagRatio(hexA, hexB) {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  if (la == null || lb == null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/* ── cascade reader ──────────────────────────────────────────────────────── */

const NAMED_COLOURS = { black: '#000000', white: '#ffffff' };

// Page load order of a kit's stylesheets (the cascade the browser sees):
// the generated tokens layer rides FIRST (build.mjs inlines it ahead of the
// hand sheets), then the three authored sheets in link order, then any
// extras (e.g. blitzkrieg's per-family sheets) alphabetically.
const HAND_ORDER = ['base.css', 'theme.css', 'components.css'];
function sheetOrder(dir) {
  const all = readdirSync(dir).filter((f) => f.endsWith('.css'));
  const known = HAND_ORDER.filter((f) => all.includes(f));
  const extras = all.filter((f) => f !== 'tokens.css' && !HAND_ORDER.includes(f)).sort();
  return all.includes('tokens.css') ? ['tokens.css', ...known, ...extras] : [...known, ...extras];
}

/** Strip CSS comments (brace/selector scanning must not see them). */
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '');
}

/**
 * Depth-0 rule blocks of a stylesheet: [{sel, body}]. At-rule preludes
 * (@media/@supports/@keyframes/@font-face/@import/@charset) and everything
 * nested inside them are excluded — law 4.
 */
export function topLevelRules(src) {
  const css = stripComments(src);
  const out = [];
  let buf = '';
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '{') {
      if (buf.trim().startsWith('@')) {
        // skip the whole at-rule block (balanced)
        let j = i + 1;
        let d = 1;
        while (j < css.length && d > 0) {
          if (css[j] === '{') d++;
          else if (css[j] === '}') d--;
          j++;
        }
        buf = '';
        i = j - 1;
        continue;
      }
      let j = i + 1;
      let d = 1;
      while (j < css.length && d > 0) {
        if (css[j] === '{') d++;
        else if (css[j] === '}') d--;
        j++;
      }
      out.push({ sel: buf.trim(), body: css.slice(i + 1, j - 1) });
      buf = '';
      i = j - 1;
      continue;
    }
    if (ch === '}') {
      buf = ''; // stray close (inside a skipped at-rule tail); reset
      continue;
    }
    buf += ch;
  }
  return out;
}

function declaration(body, prop) {
  const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i').exec(body);
  return m ? m[1].trim() : null;
}

/**
 * The kit's effective shipped view: {tokens, rules} where `tokens` is the
 * merged :root map (cascade order, later wins, var(--x) chains resolved one
 * level) and `rules` carries the last depth-0 declaration seen for each of
 * body-color, body-bg, html-bg, link-color (selectors a, a:link, a:visited —
 * a later declaration in a later sheet wins, matching the browser).
 * Returns null when the site has no css/ tree (no shipped surface).
 */
export function shippedView(slug, sitesDir) {
  const dir = join(sitesDir, slug, 'css');
  if (!existsSync(dir)) return null;
  const tokens = {};
  const rules = {};
  let sawRoot = false;
  const setToken = (name, value) => {
    tokens[name] = value; // later sheets win (cascade order)
  };
  for (const file of sheetOrder(dir)) {
    const src = readFileSync(join(dir, file), 'utf8');
    for (const r of topLevelRules(src)) {
      for (const part of r.sel.split(',')) {
        const sel = part.trim();
        if (sel === ':root') {
          sawRoot = true;
          for (const d of r.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) setToken(d[1], d[2].trim());
        } else if (sel === 'body' || sel === 'html') {
          const c = declaration(r.body, 'color');
          if (c && sel === 'body') rules.bodyColor = c;
          const bg = declaration(r.body, 'background-color') ?? declaration(r.body, 'background');
          if (bg) rules[sel === 'body' ? 'bodyBg' : 'htmlBg'] = bg;
        } else if (/^a(?::link|:visited)?$/.test(sel)) {
          const c = declaration(r.body, 'color');
          if (c) rules.linkColor = c;
        }
      }
    }
  }
  if (!sawRoot && !rules.bodyColor && !rules.bodyBg) return null;
  const chain = (v, seen = new Set()) => {
    if (!v) return v;
    const mv = /^var\(\s*(--[\w-]+)\s*(?:,[\s\S]*)?\)$/.exec(v);
    if (mv && tokens[mv[1]] && !seen.has(mv[1])) {
      seen.add(mv[1]);
      return chain(tokens[mv[1]], seen);
    }
    return v;
  };
  const resolved = {};
  for (const [k, v] of Object.entries(tokens)) resolved[k] = chain(v);
  return { tokens: resolved, rules };
}

function asHex(view, value) {
  if (!value) return null;
  const named = NAMED_COLOURS[String(value).trim().toLowerCase()];
  if (named) return named;
  const v = /^var\(/.test(value) ? chainToken(view, value) : value;
  return expandHex(v);
}
function chainToken(view, value) {
  const mv = /^var\(\s*(--[\w-]+)\s*(?:,[\s\S]*)?\)$/.exec(value);
  if (!mv) return value;
  const t = view.tokens[mv[1]];
  if (!t) return value;
  const named = NAMED_COLOURS[String(t).trim().toLowerCase()];
  return named ?? t;
}

/* ── the kit's declared floor (law 3) ───────────────────────────────────── */

export const WCAG_AA_BODY = 4.5;

export function declaredContrastFloor(kit) {
  const raw = kit?.accessibility?.minimum_contrast;
  if (raw == null) return WCAG_AA_BODY; // no promise — still owes AA law
  const txt = String(raw);
  if (/\bAA\b|AA\+|4\.5\s*:\s*1/.test(txt)) return WCAG_AA_BODY;
  if (/\bAAA\b|7(\.0+)?\s*:\s*1/.test(txt)) return 7;
  return WCAG_AA_BODY;
}

/* ── findings (the gate) ────────────────────────────────────────────────── */

/**
 * Measure one kit's shipped text/link pairs against its declared floor.
 * Returns one string per failing pair, e.g.
 *   `link-on-bg #87ceeb on #f5deb3 measures 1.33:1, below the kit's declared 4.5:1 floor`
 * — empty array means every resolvable pair clears the promise.
 */
export function contrastPairFindings(kit, slug, sitesDir) {
  const view = shippedView(slug, sitesDir);
  if (!view) return []; // no css/ tree: nothing shipped to measure (a11y's
  // vocabulary denominator, not this fence's subject)
  const floor = declaredContrastFloor(kit);
  const findings = [];
  const bg =
    asHex(view, view.rules.bodyBg) ||
    asHex(view, view.rules.htmlBg) ||
    expandHex(
      ['--color-bg', '--color-background', '--color-bg-primary', '--color-dark']
        .map((n) => view.tokens[n])
        .find((v) => expandHex(v)),
    );
  const text =
    asHex(view, view.rules.bodyColor) ||
    expandHex(
      ['--color-text', '--color-text-primary', '--color-foreground']
        .map((n) => view.tokens[n])
        .find((v) => expandHex(v)),
    );
  let link = null;
  if (view.rules.linkColor) {
    if (/^inherit$/i.test(view.rules.linkColor.trim())) link = text; // rides the text pair
    else link = asHex(view, view.rules.linkColor);
  }
  if (!link) link = expandHex(view.tokens['--color-link']);
  const check = (label, fg) => {
    if (!bg || !fg) return; // law 1 skip: no literal fact on either side
    const got = wcagRatio(fg, bg);
    if (got != null && got < floor) {
      findings.push(
        `${slug} ${label}: ${fg} on ${bg} measures ${got.toFixed(2)}:1, below the kit's declared ${floor}:1 floor (phlix-website-002)`,
      );
    }
  };
  check('text-on-bg', text);
  check('link-on-bg', link);
  return findings;
}
