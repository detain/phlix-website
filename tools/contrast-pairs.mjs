/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// tools/contrast-pairs.mjs — the corpus-wide measured contrast gate
// (finding phlix-website-002 Critical, step phlix-website::S-web-002).
//
// 67 of the 79 shipped kits state an `accessibility.minimum_contrast`
// promise in prose (the other 12 declare none and still owe AA law), and
// until this module nothing ever MEASURED it: the audit found body text and
// links rendering as low as 1.33:1 (desert-mirage #87ceeb on #f5deb3) under
// kits claiming WCAG AA. The hand roster in
// test/contrast-token-pairs.test.mjs law 1 fences only the pairs a reviewer
// named by hand; this module turns the promise into a measurement over the
// whole corpus: every shipped kit's TEXT and LINK pairs, read off the
// cascade it actually ships, against the floor the kit itself declares —
// in the default view AND in every document-scoped variant the kit ships
// (law 5: the seasonal blocks are kit data switched on by date).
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
//   5. DOCUMENT VARIANTS: a kit's date-switched variant blocks —
//      `[data-season='winter']`, `body.seasonal-ragnarok`,
//      `:root[data-season='harvest']`, `.seasonal-aurora` — re-theme the
//      WHOLE page by redefining the same custom properties the default view
//      paints with, and the site JS switches them on by date. They are
//      shipped kit data (mirrored in the kit's own `seasonal_variants`
//      map), so every document-scoped block is measured as its own view:
//      the block's token overrides merge over the merged :root map and the
//      text/link pairs recompute against the variant background. A
//      component-scoped block (.lantern-dot--1 tints one widget) is not a
//      document view and stays out of scope.
//   6. TEXT UTILITY CLASSES (finding phlix-website-037, step
//      phlix-website::S-web-036): every bare `.text-*` utility class a kit
//      DEFINES in its css/ tree (depth-0, single-class selector, `color`
//      declaration) is measured against the page background exactly like the
//      text pair above, at the kit's declared floor. These classes are the
//      opt-in hazard: a shipped page may not use one yet, but the first
//      author who does gets invisible text with every default-view law
//      green. `textUtilityFindings()` is a separate law: it does NOT feed
//      `contrastPairFindings()`, so check 26's text/link verdicts are
//      unchanged by it. Compound selectors (`.hero .text-x`) are not
//      utilities — their context is unmeasurable here and they stay out.
//   7. HOVER PAIRINGS (finding phlix-website-003, step
//      phlix-website::S-web-003): every :hover STATE the shipped DOM can
//      produce must clear the WCAG AA body floor (4.5:1) — measured PER
//      PAINTED ELEMENT, and for BOTH repaint classes: a hover that
//      re-colours the label AND a hover that repaints the surface under an
//      unchanged label (r1 verdict: the colour-only subject set missed 9
//      shipped surface-repaint degradations, and the per-rule acquittal hid
//      ~1.5k sub-AA states). See `hoverPairFindings()` below for the
//      base-vs-hover state comparison, the cascade-winner rule and the
//      surface walk, which reads the HOVER-state backgrounds so the
//      measured surface is the painted one. `hoverPairFindings()` is a
//      separate law: it does NOT feed `contrastPairFindings()`, so check
//      26's text/link verdicts are unchanged by it.
//
// Wired into tools/selfcheck.mjs as check 26 (text/link), 26b (hover states)
// and 26c (hover-shade derivation drift) and pinned corpus-wide by
// test/contrast-token-pairs.test.mjs law 5 (teeth in law 6); the hover law 6
// is pinned by test/contrast-token-pairs.test.mjs laws 7-8 (teeth) and its
// drift tripwire by laws 9-10.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/* ── colour maths (WCAG 2.x relative luminance) ─────────────────────────── */

function expandHex(value) {
  const h = String(value ?? '')
    .trim()
    .toLowerCase();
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

// A selector that re-themes the WHOLE document (law 5): a root-prefixed
// compound (html/body/:root + class/attribute), a bare attribute selector
// (the site JS sets documentElement.dataset.season), or a .seasonal-* class
// toggled on the root element. A component class (.lantern-dot--1 tints one
// widget) is not a document view and never enters the measured set.
const DOCUMENT_VARIANT =
  /^(?:(?:html|body|:root)(?:\.[\w-]+|\[[^\]]+\])+|\[[^\]]+\]|\.[\w-]*season[\w-]*)$/i;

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

/** Blank out `{`/`}` INSIDE comments (three shipped kits write `fonts{}` in
 *  prose) so the keepComments walk stays brace-balanced without losing the
 *  text the hover-shade tripwire reads. */
function maskCommentBraces(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[{}]/g, ' '));
}

/**
 * Depth-0 rule blocks of a stylesheet: [{sel, body}]. At-rule preludes
 * (@media/@supports/@keyframes/@font-face/@import/@charset) and everything
 * nested inside them are excluded — law 4. `keepComments` leaves the author
 * comments in the rule bodies: the hover-shade drift tripwire reads a claim
 * that lives in a comment, and every other reader wants them gone.
 */
export function topLevelRules(src, { keepComments = false } = {}) {
  const css = keepComments ? maskCommentBraces(src) : stripComments(src);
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
 * The kit's effective shipped view: {tokens, rules, variants} where `tokens`
 * is the merged :root map (cascade order, later wins, var(--x) chains resolved
 * one level), `rules` carries the last depth-0 declaration seen for each of
 * body-color, body-bg, html-bg, link-color (selectors a, a:link, a:visited —
 * a later declaration in a later sheet wins, matching the browser), and
 * `variants` is one entry per DOCUMENT-scoped variant block (law 5):
 * {sel, tokens} with the block's custom-property overrides merged over the
 * base :root map and chains re-resolved, so a winter/culture/ragnarok view
 * that repaints the link or the page background is measured on its own.
 * Returns null when the site has no css/ tree (no shipped surface).
 */
export function shippedView(slug, sitesDir) {
  const dir = join(sitesDir, slug, 'css');
  if (!existsSync(dir)) return null;
  const tokens = {};
  const rules = {};
  const scoped = new Map();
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
        } else if (DOCUMENT_VARIANT.test(sel)) {
          // law 5: a date-switched re-theme of the whole document. Merge its
          // custom properties under the selector (later sheets win).
          const props = [...r.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)];
          if (props.length) {
            if (!scoped.has(sel)) scoped.set(sel, {});
            const v = scoped.get(sel);
            for (const d of props) v[d[1]] = d[2].trim();
          }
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
  const chain = (map, v, seen = new Set()) => {
    if (!v) return v;
    const mv = /^var\(\s*(--[\w-]+)\s*(?:,[\s\S]*)?\)$/.exec(v);
    if (mv && map[mv[1]] && !seen.has(mv[1])) {
      seen.add(mv[1]);
      return chain(map, map[mv[1]], seen);
    }
    return v;
  };
  const resolveMap = (map) => {
    const out = {};
    for (const [k, v] of Object.entries(map)) out[k] = chain(map, v);
    return out;
  };
  const resolved = resolveMap(tokens);
  const variants = [...scoped.entries()].map(([sel, props]) => ({
    sel,
    tokens: resolveMap({ ...tokens, ...props }),
  }));
  return { tokens: resolved, rules, variants };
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
 * Measure one kit's shipped text/link pairs against its declared floor —
 * in the default view AND in every document-scoped variant the kit ships
 * (law 5). Returns one string per failing pair, e.g.
 *   `link-on-bg #87ceeb on #f5deb3 measures 1.33:1, below the kit's declared 4.5:1 floor`
 * (a variant finding names its scope: `slug [data-season='culture']
 * link-on-bg: …`) — empty array means every resolvable pair clears the
 * promise in every shipped view.
 */
export function contrastPairFindings(kit, slug, sitesDir) {
  const view = shippedView(slug, sitesDir);
  if (!view) return []; // no css/ tree: nothing shipped to measure (a11y's
  // vocabulary denominator, not this fence's subject)
  const floor = declaredContrastFloor(kit);
  const findings = [];
  const measure = (scope, v) => {
    const bg =
      asHex(v, v.rules.bodyBg) ||
      asHex(v, v.rules.htmlBg) ||
      expandHex(
        ['--color-bg', '--color-background', '--color-bg-primary', '--color-dark']
          .map((n) => v.tokens[n])
          .find((val) => expandHex(val)),
      );
    const text =
      asHex(v, v.rules.bodyColor) ||
      expandHex(
        ['--color-text', '--color-text-primary', '--color-foreground']
          .map((n) => v.tokens[n])
          .find((val) => expandHex(val)),
      );
    let link = null;
    if (v.rules.linkColor) {
      if (/^inherit$/i.test(v.rules.linkColor.trim()))
        link = text; // rides the text pair
      else link = asHex(v, v.rules.linkColor);
    }
    if (!link) link = expandHex(v.tokens['--color-link']);
    const check = (label, fg) => {
      if (!bg || !fg) return; // law 1 skip: no literal fact on either side
      const got = wcagRatio(fg, bg);
      if (got != null && got < floor) {
        findings.push(
          `${slug}${scope} ${label}: ${fg} on ${bg} measures ${got.toFixed(2)}:1, below the kit's declared ${floor}:1 floor (phlix-website-002)`,
        );
      }
    };
    check('text-on-bg', text);
    check('link-on-bg', link);
  };
  measure('', view);
  for (const variant of view.variants) {
    measure(` ${variant.sel}`, { tokens: variant.tokens, rules: view.rules });
  }
  return findings;
}

/* ── text utility classes (law 6: phlix-website-037, step phlix-website::S-web-036) ──
 *
 * The finding: kits ship `.text-*` utility classes whose colour is defined but
 * never measured — a page may not use one yet, so every default-view law is
 * green, but the first author who drops `class="text-surface"` onto real copy
 * gets 1.08:1 invisible text (afrofuturism theme.css:89, synthetic-soul
 * theme.css:95 and the reviewer's 15-kit roster). The fix swept the corpus;
 * this law fences it: every BARE `.text-*` class a kit defines at depth 0 with
 * a `color` declaration is measured against the page background at the kit's
 * own declared floor, exactly like the text pair above. A later declaration of
 * the same class in a later sheet wins (the cascade the browser sees);
 * compound selectors (`.hero .text-x`) are context paint, unmeasurable here,
 * and stay out, as do unresolvable rgb()/gradient values (the same skips as
 * law 1).
 */
export function textUtilityFindings(kit, slug, sitesDir) {
  const view = shippedView(slug, sitesDir);
  if (!view) return [];
  const floor = declaredContrastFloor(kit);
  const bg =
    asHex(view, view.rules.bodyBg) ||
    asHex(view, view.rules.htmlBg) ||
    expandHex(
      ['--color-bg', '--color-background', '--color-bg-primary', '--color-dark']
        .map((n) => view.tokens[n])
        .find((val) => expandHex(val)),
    );
  if (!bg) return []; // law 1 skip: no literal background fact to measure on
  // Cascade walk: last depth-0 `.text-x { color: … }` per class, per sheet
  // load order (the same order shippedView merges :root blocks in).
  const dir = join(sitesDir, slug, 'css');
  const utils = new Map(); // class -> {fg, file}
  for (const file of sheetOrder(dir)) {
    const src = readFileSync(join(dir, file), 'utf8');
    for (const r of topLevelRules(src)) {
      if (!/^\s*\.text-[\w-]+\s*$/.test(r.sel)) continue; // bare single class only
      const c = declaration(r.body, 'color');
      if (!c) continue;
      const fg = asHex(view, c);
      if (fg) utils.set(r.sel.trim(), { fg, file });
    }
  }
  const findings = [];
  for (const [sel, { fg, file }] of utils) {
    const got = wcagRatio(fg, bg);
    if (got != null && got < floor) {
      findings.push(
        `${slug} ${sel} (${file}): ${fg} on ${bg} measures ${got.toFixed(2)}:1, below the kit's declared ${floor}:1 floor (phlix-website-037)`,
      );
    }
  }
  return findings;
}

/* ── hover pairings (law 6: phlix-website-003, step phlix-website::S-web-003) ──
 *
 * The finding: 24+ kits re-colour a label on :hover into a foreground that
 * nearly matches the surface it paints on (desert-mirage `.footer-col a:hover`
 * turns wheat-page links sky-blue #87ceeb on the #edd9b8 footer chip — 1.26:1
 * exactly when the mouse is on it). pa11y never sees it: the hover state is
 * mouse-only and unmeasured by any default-view audit.
 *
 * The law (round-1 shape, per the r1 verdict of this step): measure every
 * shipped DOM element in its DEFAULT state and in its :HOVER state, and
 * convict the element whose hover-state label falls below the WCAG AA body
 * floor (4.5:1) on the hover-state surface a browser would paint under it.
 * PER PAINTED ELEMENT, not per rule — the r1 sweep counted 1,545 shipped
 * hover states below AA that a per-rule acquittal hides, because "legible on
 * SOME surface" acquits the rule everywhere else it lands — and the subject
 * set covers BOTH repaint classes: a hover that re-colours the label AND a
 * hover that repaints the background under an unchanged label (9 verified
 * surface-only degradations, e.g. library-amber `.btn-fab:hover`).
 *
 * For one node the hover state is built the way the browser builds it:
 *
 *   * LABEL — the winning `color` over every rule that paints the node, in
 *     both states (!important, then specificity — pseudo-classes counted,
 *     so `a:hover` outranks a base class — then cascade order), inherited
 *     from the nearest ancestor that declares one when the node paints no
 *     label of its own. The hover state differs only when a :hover rule
 *     actually OUTRANKS the base winner, which is what makes a non-hover
 *     `color: … !important` lock (the .skip-link cure idiom) acquit by
 *     cascade rather than by a special case.
 *   * SURFACE — walk self-to-root for the nearest painting background, with
 *     each ancestor's winner taken from the HOVER-state cascade, so a hover
 *     fill painted by any rule (this one or another) is the denominator
 *     (r1 minor: the old walk skipped every :hover rule and measured the
 *     base panel under a hover-painted label). `transparent`/`none` clears
 *     that ancestor's paint and the walk continues; a gradient/rgb() painter
 *     is unmeasurable and the node drops out (never guessed, same rule as
 *     law 1's skip); with no painter at all the label sits on the page
 *     background.
 *
 * A node enters the law only when its hover state repaints something it
 * paints: no :hover winner for its label and none for its surface means the
 * mouse changes nothing here. Findings are deduplicated by rule + pairing,
 * so nine identical nav links are one finding, and each names the winning
 * selector, its sheet, the fg, the surface, the measured ratio, which
 * repaint convicted and the finding id.
 *
 * A hover rule that matches NO shipped element (JS-injected markup, or a
 * component the site's HTML does not carry) is measured through the rule's
 * own background, or the background of the base rule for the same selector,
 * falling back to the page background — the r1 law's ladder 1-2, kept so a
 * DOM-less hover cannot dodge the floor.
 *
 * Pure over the shipped tree: no kit data, no declared floor — the hover
 * floor is the WCAG AA law (4.5:1) for every kit, promise or not.
 */

/** The hover law's floor: WCAG AA body text, non-negotiable by kit prose. */
export const HOVER_FLOOR = 4.5;

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/** Minimal element-chain parser for the shipped pages: {tag, classes, parent}.
 *  Attribute names/values are consumed, only class survives; void tags and
 *  self-closers never push. Auto-close on a repeated open tag is not modelled
 *  (the corpus is valid HTML and law 3 already trusts dist/index.html). */
function parseElements(html) {
  const nodes = [];
  const stack = [];
  const re = /<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[2].toLowerCase();
    if (m[1] === '/') {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const classes = [];
    const cm = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[3]);
    for (const c of (cm ? (cm[1] ?? cm[2] ?? '') : '').split(/\s+/))
      if (c) classes.push(c.toLowerCase());
    const node = { tag, classes, parent: stack.length ? stack[stack.length - 1] : null };
    nodes.push(node);
    if (!VOID_TAGS.has(tag) && !/\/\s*$/.test(m[0])) stack.push(node);
  }
  return nodes;
}

/** Decompose one compound selector: tag + classes, pseudo-elements and
 *  attribute conditions stripped (they cannot gate an element match). */
function compoundOf(simple) {
  const s = simple
    .replace(/::[\w-]+/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
  const classes = [];
  for (const m of s.matchAll(/\.([\w-]+)/g)) classes.push(m[1].toLowerCase());
  const tag = /^([a-zA-Z][\w-]*)/.exec(s);
  return { tag: tag ? tag[1].toLowerCase() : null, classes };
}

function nodeMatches(node, comp) {
  if (comp.tag && node.tag !== comp.tag) return false;
  for (const c of comp.classes) if (!node.classes.includes(c)) return false;
  return Boolean(comp.tag || comp.classes.length);
}

/** The node's ancestor context (`body > .site-footer > div`), class names
 *  only where they exist: what a scoped cure rule must be written against. */
function ancestorChain(node) {
  const parts = [];
  for (let m = node.parent; m; m = m.parent)
    parts.unshift(m.tag + (m.classes.length ? '.' + m.classes.join('.') : ''));
  return parts.join(' > ');
}

/** Loose descendant test: every leading compound finds SOME ancestor. */
function chainMatches(node, comps) {
  let i = comps.length - 2;
  for (let p = node.parent; p && i >= 0; p = p.parent) if (nodeMatches(p, comps[i])) i--;
  return i < 0;
}

/** Cascade rank of a selector: (ids, class-ish, elements) as a single int.
 *  Pseudo-classes (`:hover`) count in the class column exactly as CSS says
 *  they do — r1 (S-web-003) found the old reading collapsed them to nothing,
 *  so the site-wide `a:hover` (0,1,1) lost to `.skip-link` (0,1,0) and the
 *  state the law measured was not the state the browser paints. */
function specificity(sel) {
  const bare = sel.replace(/::[\w-]+/g, '');
  const pseudoClasses = (bare.match(/:[\w-]+(\([^)]*\))?/g) || []).length;
  const c = bare.replace(/:[\w-]+(\([^)]*\))?/g, '');
  let s = 10 * pseudoClasses;
  s += 100 * (c.match(/#[\w-]+/g) || []).length;
  s += 10 * (c.match(/\.[\w-]+/g) || []).length;
  s += 10 * (c.match(/\[[^\]]+\]/g) || []).length;
  s += (c.match(/(^|[\s>+~])([a-zA-Z][\w-]*)/g) || []).length;
  return s;
}

/** Declaration value with any !important stripped, or null. */
function hoverDecl(body, prop) {
  const m = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i').exec(body);
  return m ? m[1].trim().replace(/\s*!important\s*$/i, '') : null;
}

function hoverImportant(body, prop) {
  return new RegExp(`(?:^|;)\\s*${prop}\\s*:[^;]*!important`, 'i').test(body);
}

/** The background a rule paints: `background-color` first, then the
 *  shorthand — the same precedence law 1's reader uses. */
function bgDecl(body) {
  return hoverDecl(body, 'background-color') ?? hoverDecl(body, 'background');
}

function bgImportant(body) {
  return hoverImportant(body, 'background-color') || hoverImportant(body, 'background');
}

const CLEARS_PAINT = /^(transparent|none)$/i;

/**
 * Every hover state the shipped tree can produce, measured: one record per
 * painted element whose :hover repaints its label or the surface under it,
 * carrying the winning rule (`sel`, `file`), the hover-state label (`fg`),
 * the hover-state surface (`surface`), which repaint it is (`kind`), the
 * measured `ratio` and the painted element (`tag`, `classes`). Passing states
 * are included — the gate below convicts on `ratio`, and the cure sweep needs
 * to see what a candidate fix would measure. Returns [] for a site with no
 * css/ tree.
 */
export function hoverSubjectStates(slug, sitesDir) {
  const dir = join(sitesDir, slug, 'css');
  if (!existsSync(dir)) return [];
  const view = shippedView(slug, sitesDir);
  if (!view) return [];
  const asFg = (v) => asHex(view, v); // named colours + one-level var chains
  const pageBg =
    asHex(view, view.rules.bodyBg) ||
    asHex(view, view.rules.htmlBg) ||
    expandHex(
      ['--color-bg', '--color-background', '--color-bg-primary', '--color-dark']
        .map((n) => view.tokens[n])
        .find((val) => expandHex(val)),
    );

  // All depth-0 rules in cascade order (sheetOrder), comma selectors split,
  // each carrying its own cascade index and rank so `outranks` stays O(1)
  // (the r1 law recomputed specificity and indexOf'd the rule list per node).
  const rules = [];
  for (const file of sheetOrder(dir)) {
    const src = readFileSync(join(dir, file), 'utf8');
    for (const r of topLevelRules(src))
      for (const part of r.sel.split(',')) {
        const sel = part.trim();
        if (!sel || sel.startsWith('@')) continue;
        const comps = sel
          .split(/[\s>]+/)
          .filter(Boolean)
          .map(compoundOf);
        rules.push({
          sel,
          body: r.body,
          file,
          idx: rules.length,
          comps,
          target: comps[comps.length - 1],
          pseudo: /::[\w-]+/.test(sel),
          hover: sel.includes(':hover'),
          otherPseudo: /:(focus|active|visited|link)/.test(sel),
          color: hoverDecl(r.body, 'color'),
          bg: bgDecl(r.body),
          spec: specificity(sel),
          paintedNode: false,
        });
      }
  }
  // A rule beats `b` on a node when its declaration wins the cascade:
  // !important first, then specificity (pseudo-classes counted), then later
  // declaration. Importance is what retires the old `colorLocked()` special
  // case — a non-hover `color: … !important` outranks every hover rule here.
  const outranks = (a, b, prop) => {
    const ai = prop === 'background' ? bgImportant(a.body) : hoverImportant(a.body, 'color');
    const bi = prop === 'background' ? bgImportant(b.body) : hoverImportant(b.body, 'color');
    if (ai !== bi) return ai;
    if (a.spec !== b.spec) return a.spec > b.spec;
    return a.idx > b.idx;
  };
  const wins = (current, candidate, prop) => {
    if (current === null) return candidate;
    if (candidate === null) return current;
    return outranks(candidate, current, prop) ? candidate : current;
  };
  const paints = (node, r) => nodeMatches(node, r.target) && chainMatches(node, r.comps);

  // Shipped DOM: every element of every page of the site.
  const nodes = [];
  const siteDir = join(sitesDir, slug);
  for (const f of readdirSync(siteDir))
    if (f.endsWith('.html')) nodes.push(...parseElements(readFileSync(join(siteDir, f), 'utf8')));

  // Per-node cascade memo: the winning colour / background rule in the
  // DEFAULT state (no :hover rule counted) and in the HOVER state (every rule
  // counted, so a hover wins only by outranking the base).
  const stateCache = new Map();
  const stateOf = (node) => {
    if (stateCache.has(node)) return stateCache.get(node);
    let colorBase = null;
    let colorHover = null;
    let bgBase = null;
    let bgHover = null;
    for (const r of rules) {
      if (r.pseudo || r.otherPseudo) continue; // pseudo-elements / other states
      if (r.color == null && r.bg == null) continue;
      if (!paints(node, r)) continue;
      r.paintedNode = true;
      if (r.color != null) {
        if (r.hover) colorHover = wins(colorHover, r, 'color');
        else colorBase = wins(colorBase, r, 'color');
      }
      if (r.bg != null) {
        if (r.hover) bgHover = wins(bgHover, r, 'background');
        else bgBase = wins(bgBase, r, 'background');
      }
    }
    const st = {
      colorBase,
      bgBase,
      colorHover: wins(colorBase, colorHover, 'color'),
      bgHover: wins(bgBase, bgHover, 'background'),
    };
    stateCache.set(node, st);
    return st;
  };

  // The label the node paints: its own winning colour, else the one it
  // inherits (CSS colour is inherited; the r1 law never needed the walk
  // because it only measured rules that declare `color` themselves).
  const labelOf = (node, state) => {
    for (let m = node; m; m = m.parent) {
      const st = stateOf(m);
      const w = state === 'hover' ? st.colorHover : st.colorBase;
      if (w) return asFg(w.color);
    }
    return null;
  };
  // literal hex | 'NL' (gradient/rgb painter) | null (no painter anywhere)
  const surfaceOf = (node, state) => {
    for (let m = node; m; m = m.parent) {
      const st = stateOf(m);
      const w = state === 'hover' ? st.bgHover : st.bgBase;
      if (!w) continue;
      if (CLEARS_PAINT.test(w.bg)) continue; // this state clears the ancestor's paint
      return asFg(w.bg) ?? 'NL';
    }
    return null;
  };

  const subjects = [];
  const report = (r, fg, surface, kind, node, own) => {
    const ratio = wcagRatio(fg, surface);
    if (ratio == null) return; // unmeasurable pair: nothing to report either way
    subjects.push({
      sel: r.sel,
      file: r.file,
      fg,
      surface,
      kind,
      ratio,
      tag: node ? node.tag : null,
      classes: node ? node.classes : null,
      chain: node ? ancestorChain(node) : null,
      // The node's own label rule when the node carries BOTH its own colour
      // and its own background — a chip (`.skip-link`, `.btn-fab`), however
      // the two declarations are split across rules. Such a pairing is tuned
      // to itself, so a site-wide hover that overrides the label is the
      // defect and the cure is the lock, not a re-tint of every link.
      ownChip: own ? own.sel : null,
      ownChipFile: own ? own.file : null,
    });
  };

  // Pass A — the shipped DOM decides, per painted element (r1 major 2: the
  // per-rule "legible on SOME surface" acquittal hid 1,545 sub-AA states).
  for (const n of nodes) {
    const st = stateOf(n);
    const labelChanged = st.colorHover !== st.colorBase;
    const surfaceChanged = st.bgHover !== st.bgBase;
    if (!labelChanged && !surfaceChanged) continue; // the hover paints nothing here
    const fg = labelOf(n, 'hover');
    if (!fg) continue; // law-1 skip vocabulary: rgb()/calc() label paint
    const surface = surfaceOf(n, 'hover');
    if (surface === 'NL') continue; // gradient between label and root: unmeasurable
    const bg = surface || pageBg;
    if (!bg) continue;
    // A label re-colour is the r1 finding class; a surface re-fill under an
    // unchanged label is the same defect (r1 major 1) and is attributed to
    // the rule that repainted it.
    // A chip carries its own label AND its own painted surface — a rule
    // declaring `background: transparent` paints nothing and is not a chip.
    const own = st.colorBase && st.bgBase && !CLEARS_PAINT.test(st.bgBase.bg) ? st.colorBase : null;
    report(
      labelChanged ? st.colorHover : st.bgHover,
      fg,
      bg,
      labelChanged ? 'label repaint' : 'surface repaint',
      n,
      own,
    );
  }

  // Pass B — a hover rule no shipped element paints (JS-injected markup, or a
  // component this site's HTML does not carry) is measured through the rule's
  // own background, then the base rule for the same selector, then the page
  // background: the r1 law's ladder 1-2, kept so a DOM-less hover cannot dodge
  // the floor. A rule that painted at least one node was measured above.
  const baseBySel = new Map();
  for (const r of rules) if (!r.hover && !r.otherPseudo && !r.pseudo) baseBySel.set(r.sel, r); // last wins
  for (const r of rules) {
    if (!r.hover || r.pseudo || r.otherPseudo || r.paintedNode) continue;
    if (r.color == null && r.bg == null) continue;
    const baseSel = r.sel
      .replace(/:hover/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const base = baseBySel.get(baseSel) ?? null;
    const raw = r.color ?? (base ? base.color : null);
    if (raw == null) continue; // nothing states the label this hover paints on
    const fg = asFg(raw);
    if (!fg) continue; // law-1 skip vocabulary
    if (r.bg != null && !CLEARS_PAINT.test(r.bg)) {
      const h = asFg(r.bg);
      if (h) report(r, fg, h, r.color != null ? 'label repaint' : 'surface repaint');
      continue; // gradient hover background: unverifiable, skip
    }
    if (base && base.bg != null && !CLEARS_PAINT.test(base.bg)) {
      const h = asFg(base.bg);
      if (h) report(r, fg, h, r.color != null ? 'label repaint' : 'surface repaint');
      continue; // gradient base background: unverifiable, skip
    }
    if (pageBg) report(r, fg, pageBg, r.color != null ? 'label repaint' : 'surface repaint');
  }
  return subjects;
}

/**
 * The hover gate: one string per convicting pairing, e.g.
 *   `desert-mirage .footer-col a:hover (components.css): hover #87ceeb on
 *   #edd9b8 measures 1.26:1, below the 4.5:1 hover floor (label repaint;
 *   phlix-website-003)`
 * — empty array means every measurable hover state clears AA. Identical
 * painted elements (nine nav links on the same panel) are one finding: the
 * key is the rule, the pairing and the repaint class, not the node.
 */
export function hoverPairFindings(slug, sitesDir) {
  const findings = [];
  const seen = new Set();
  for (const s of hoverSubjectStates(slug, sitesDir)) {
    if (s.ratio >= HOVER_FLOOR) continue; // measured, clears AA
    const key = `${s.sel}|${s.file}|${s.fg}|${s.surface}|${s.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    findings.push(
      `${slug} ${s.sel} (${s.file}): hover ${s.fg} on ${s.surface} measures ${s.ratio.toFixed(2)}:1, below the ${HOVER_FLOOR}:1 hover floor (${s.kind}; phlix-website-003)`,
    );
  }
  return findings;
}

/**
 * Hover-shade drift tripwire (r1 minor: ~20 hover declarations were re-bound
 * from kit tokens to literals, with nothing fencing a later palette edit).
 *
 * The cure idiom names its source token — `--color-primary-hover` defined in
 * a `:root` block as the AA shade `of var(--color-primary)`. That name is a
 * claim: the shade derives from that token. This law reads the claim and
 * reddens when the palette moves out from under it:
 *
 *   1. the hover token's own value must still be a literal #hex (a hover
 *      token re-pointed at a gradient/rgb() stops being measurable);
 *   2. the named source token must still exist in the shipped cascade (a
 *      rename orphans the literal in silence — the exact drift r1 named);
 *   3. the shade must still DIFFER from its source: a hover state that
 *      equals the base state is a dead interaction, and the degenerate
 *      `--color-primary-hover: var(--color-primary)` spelling is how a
 *      palette edit turns one into the other.
 *
 * The AA arithmetic of the resulting pairing is law 7's job (hoverPairFindings
 * measures the hover state per element); this fence keeps the DERIVATION
 * honest so a future palette change cannot make these hovers meaningless
 * without reddening.
 */
export function hoverTokenDriftFindings(slug, sitesDir) {
  const dir = join(sitesDir, slug, 'css');
  if (!existsSync(dir)) return [];
  const view = shippedView(slug, sitesDir);
  if (!view) return [];
  const findings = [];
  // The claim lives in a CSS comment, so this reader must NOT strip them.
  const CLAIM =
    /(--[\w-]+-hover)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;?\s*\/\*[^*]*website-003:\s*AA hover shade of\s+var\((--[\w-]+)\)[^*]*\*\//g;
  for (const file of sheetOrder(dir)) {
    if (file === 'tokens.css') continue; // generated layer: kit values, not hand claims
    const src = readFileSync(join(dir, file), 'utf8');
    for (const r of topLevelRules(src, { keepComments: true })) {
      if (!/:root/.test(r.sel)) continue;
      for (const m of r.body.matchAll(CLAIM)) {
        const [, token, shade, source] = m;
        const shadeHex = expandHex(shade);
        if (!shadeHex) {
          findings.push(
            `${slug} ${token} (${file}): hover shade ${shade} is not a measurable #hex (phlix-website-003)`,
          );
          continue;
        }
        const sourceVal = view.tokens[source];
        if (sourceVal === undefined) {
          findings.push(
            `${slug} ${token} (${file}): hover shade ${shadeHex} claims to derive from ${source}, which no longer exists in the shipped cascade — palette drift re-derives the shade (phlix-website-003)`,
          );
          continue;
        }
        const sourceHex = expandHex(sourceVal);
        if (!sourceHex) continue; // the source itself is non-literal: nothing to compare
        if (sourceHex === shadeHex) {
          findings.push(
            `${slug} ${token} (${file}): hover shade equals its source ${source} (${sourceHex}) — the hover state is now invisible; re-derive it (phlix-website-003)`,
          );
        }
      }
    }
  }
  return findings;
}

/* ── placeholder-claim contrast (law 14: phlix-website-037, step phlix-website::S-web-036 r1) ──
 *
 * The r1 finding: S-web-036 rotated 21 `::placeholder` colours into the AA band
 * and the commit/CHANGELOG/impl all claimed each "clears 4.5:1 on the input
 * surface it paints". Nine of those rules kept an `opacity` declaration in the
 * SAME block, so the browser paints the colour blended toward the surface and
 * the EFFECTIVE ratio collapsed to 2.34-2.90:1 — the claim was false at ship
 * time. Nothing measured it: law 5 reads body/link pairs, law 12 reads bare
 * `.text-*` utilities, and a `::placeholder` rule is neither.
 *
 * This is the same idiom as the hover-shade drift tripwire above: a comment
 * states a measured claim, and the fence re-measures it. Every depth-0 rule
 * whose selector paints `::placeholder` and whose block carries the
 * `website-037: AA placeholder on #hex` claim is re-checked — the rule's own
 * colour against the claim's own surface, with the rule's own same-block
 * `opacity` applied as the blend a browser renders (effective = mix of colour
 * and surface by opacity). A claim that no longer holds reddens; a rule without
 * a claim is not this law's subject (the sweep stamps its claims as it rotates,
 * so a silently-added placeholder colour is law 12/selfcheck territory, not a
 * false claim here). Unresolvable colour values (rgb(), var() chains that do
 * not land on a hex) are the documented skip.
 */
export const PLACEHOLDER_FLOOR = WCAG_AA_BODY;

/** sRGB blend of `fg` over `bg` at alpha `op` — what the pixels become. */
function blendOver(fgHex, bgHex, op) {
  const a = expandHex(fgHex);
  const b = expandHex(bgHex);
  if (!a || !b) return null;
  const ch = (i) => {
    const f = parseInt(a.slice(1 + i * 2, 3 + i * 2), 16);
    const base = parseInt(b.slice(1 + i * 2, 3 + i * 2), 16);
    return Math.round(f * op + base * (1 - op))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

export function placeholderClaimFindings(slug, sitesDir) {
  const dir = join(sitesDir, slug, 'css');
  if (!existsSync(dir)) return [];
  const view = shippedView(slug, sitesDir);
  if (!view) return [];
  const findings = [];
  // The claim rides the colour line INSIDE the rule block, so this reader must
  // NOT strip comments (same keepComments walk as the hover drift tripwire).
  const CLAIM = /website-037:\s*AA placeholder on\s+(#[0-9a-fA-F]{3,6})/;
  for (const file of sheetOrder(dir)) {
    if (file === 'tokens.css') continue; // generated layer: kit values, not hand claims
    const src = readFileSync(join(dir, file), 'utf8');
    for (const r of topLevelRules(src, { keepComments: true })) {
      if (!r.sel.includes('::placeholder')) continue;
      const cm = CLAIM.exec(r.body);
      if (!cm) continue; // no AA claim stamped: not this law's subject
      const surface = expandHex(cm[1]);
      // Declarations are read from the comment-STRIPPED body: the claim
      // comment sits between the `color: …;` semicolon and `opacity:`, and
      // declaration() may not cross it (the same reason hoverTokenDrift
      // reads claims and other readers strip comments — here a rule needs
      // both views of one block).
      const decls = stripComments(r.body);
      const colorDecl = declaration(decls, 'color');
      const fg = colorDecl ? asHex(view, colorDecl) : null;
      if (!fg || !surface) continue; // documented skip: unmeasurable value
      const opM = declaration(decls, 'opacity');
      const op = opM == null ? 1 : Number(opM);
      if (!Number.isFinite(op) || op <= 0 || op > 1) continue; // non-numeric opacity: skip
      const painted = op >= 1 ? fg : blendOver(fg, surface, op);
      const raw = wcagRatio(fg, surface);
      const eff = op >= 1 ? raw : wcagRatio(painted, surface);
      if (eff != null && eff < PLACEHOLDER_FLOOR) {
        findings.push(
          `${slug} ${r.sel.replace(/\s+/g, ' ')} (${file}): ${fg} on ${surface} at opacity ${opM ?? '1'} paints ${painted} and measures ${eff.toFixed(2)}:1 (raw ${raw.toFixed(2)}:1), below the ${PLACEHOLDER_FLOOR}:1 floor its own comment claims (phlix-website-037)`,
        );
      }
    }
  }
  return findings;
}
