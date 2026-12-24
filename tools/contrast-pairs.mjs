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
//   6. HOVER PAIRINGS (finding phlix-website-003, step
//      phlix-website::S-web-003): every depth-0 `:hover` rule that re-colours
//      a label must clear the WCAG AA body floor (4.5:1) against the LITERAL
//      surface that re-coloured text actually paints on — see
//      `hoverPairFindings()` below for the surface ladder and the
//      cascade-winner rule. `hoverPairFindings()` is a separate law: it does
//      NOT feed `contrastPairFindings()`, so check 26's text/link verdicts
//      are unchanged by it.
//
// Wired into tools/selfcheck.mjs as check 26 and pinned corpus-wide by
// test/contrast-token-pairs.test.mjs law 5 (teeth in law 6); the hover law 6
// is pinned by test/contrast-token-pairs.test.mjs laws 7-8.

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
      if (/^inherit$/i.test(v.rules.linkColor.trim())) link = text; // rides the text pair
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

/* ── hover pairings (law 6: phlix-website-003, step phlix-website::S-web-003) ──
 *
 * The finding: 24+ kits re-colour a label on :hover into a foreground that
 * nearly matches the surface it paints on (desert-mirage `.footer-col a:hover`
 * turns wheat-page links sky-blue #87ceeb on the #edd9b8 footer chip — 1.26:1
 * exactly when the mouse is on it). pa11y never sees it: the hover state is
 * mouse-only and unmeasured by any default-view audit.
 *
 * The law: every depth-0 :hover rule that declares `color` must clear the
 * WCAG AA body floor (4.5:1) against the literal surface its re-coloured text
 * actually paints on. The surface ladder, in order:
 *
 *   1. HOVER'S OWN BACKGROUND — when the :hover rule itself sets a
 *      background, the label re-paints on it: a literal #hex (or resolvable
 *      var/named colour) is the surface; a gradient/rgba background is
 *      unresolvable and the rule SKIPS (the law never guesses through
 *      gradients, same rule as law 1's skip).
 *   2. THE ELEMENT'S OWN BASE BACKGROUND — when the hover rule leaves the
 *      background alone (`background: transparent` explicitly clears it and
 *      falls through to the DOM), the base rule for the same selector
 *      (selector text minus `:hover`) supplies the surface, literal-or-skip.
 *   3. THE SHIPPED DOM — otherwise the surface is found the way a browser
 *      finds it: parse the site's own pages, match the elements the hover
 *      rule paints (winning the hover-cascade: a more specific — or
 *      !important-bearing — :hover colour rule outranks this one, and a
 *      non-hover !important colour on the node locks the label against every
 *      hover rule, the .skip-link idiom), then walk self-to-root for the
 *      nearest literal background. A node whose nearest painter is a
 *      gradient is unmeasurable and drops out; with no painter at all the
 *      label sits on the page background. The rule convicts only when EVERY
 *      surface its painted elements land on is below the floor — a hover
 *      colour that is legible somewhere is a style choice, not the finding.
 *      A hover rule that matches no shipped element (JS-injected markup) is
 *      measured only through ladder steps 1-2.
 *
 * Pure over the shipped tree: no kit data, no declared floor — the hover
 * floor is the WCAG AA law (4.5:1) for every kit, promise or not. Findings
 * name the selector, sheet, fg, surface, measured ratio and the finding id.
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
    for (const c of (cm ? cm[1] ?? cm[2] ?? '' : '').split(/\s+/))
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
  const s = simple.replace(/::[\w-]+/g, '').replace(/\[[^\]]*\]/g, '').trim();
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

/** Loose descendant test: every leading compound finds SOME ancestor. */
function chainMatches(node, comps) {
  let i = comps.length - 2;
  for (let p = node.parent; p && i >= 0; p = p.parent) if (nodeMatches(p, comps[i])) i--;
  return i < 0;
}

/** Cascade rank of a selector: (ids, class-ish, elements) as a single int. */
function specificity(sel) {
  const c = sel.replace(/::[\w-]+/g, '').replace(/:[\w-]+(\([^)]*\))?/g, ':');
  let s = 0;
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

/**
 * Measure one site's shipped :hover label pairings against the 4.5:1 floor.
 * Returns one string per convicting rule, e.g.
 *   `desert-mirage .footer-col a:hover (components.css): hover #87ceeb on
 *   #edd9b8 measures 1.26:1, below the 4.5:1 hover floor (phlix-website-003)`
 * — empty array means every measurable hover re-colour clears AA.
 */
export function hoverPairFindings(slug, sitesDir) {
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

  // All depth-0 rules in cascade order (sheetOrder), comma selectors split.
  const rules = [];
  for (const file of sheetOrder(dir)) {
    const src = readFileSync(join(dir, file), 'utf8');
    for (const r of topLevelRules(src))
      for (const part of r.sel.split(',')) {
        const sel = part.trim();
        if (!sel || sel.startsWith('@')) continue;
        const comps = sel.split(/[\s>]+/).filter(Boolean).map(compoundOf);
        rules.push({
          sel,
          body: r.body,
          file,
          comps,
          target: comps[comps.length - 1],
          pseudo: /::[\w-]+/.test(sel),
          hover: sel.includes(':hover'),
          otherPseudo: /:(focus|active|visited|link)/.test(sel),
        });
      }
  }
  // A rule beats `beaten` on a node when its colour/bg declaration wins the
  // cascade: !important first, then specificity, then later declaration.
  const outranks = (a, b, prop) => {
    const ai = hoverImportant(a.body, prop);
    const bi = hoverImportant(b.body, prop);
    if (ai !== bi) return ai;
    const as = specificity(a.sel);
    const bs = specificity(b.sel);
    if (as !== bs) return as > bs;
    return rules.indexOf(a) > rules.indexOf(b);
  };
  const paints = (node, r) => nodeMatches(node, r.target) && chainMatches(node, r.comps);

  // Shipped DOM: every element of every page of the site.
  const nodes = [];
  const siteDir = join(sitesDir, slug);
  for (const f of readdirSync(siteDir))
    if (f.endsWith('.html')) nodes.push(...parseElements(readFileSync(join(siteDir, f), 'utf8')));

  // Per-node memo: the hover rule that wins its colour, whether a non-hover
  // !important colour locks the label, and the surface it paints on.
  const hoverColorRules = rules.filter((r) => r.hover && !r.pseudo && hoverDecl(r.body, 'color'));
  const winnerCache = new Map();
  const hoverWinnerFor = (node) => {
    if (winnerCache.has(node)) return winnerCache.get(node);
    let w = null;
    for (const r of hoverColorRules) {
      if (!paints(node, r)) continue;
      if (w === null || outranks(r, w, 'color')) w = r;
    }
    winnerCache.set(node, w);
    return w;
  };
  const lockedCache = new Map();
  const colorLocked = (node) => {
    if (lockedCache.has(node)) return lockedCache.get(lockedCache);
    const v = rules.some(
      (r) => !r.hover && !r.pseudo && hoverImportant(r.body, 'color') && hoverDecl(r.body, 'color') && paints(node, r),
    );
    lockedCache.set(node, v);
    return v;
  };
  const surfaceCache = new Map();
  const surfaceOf = (node) => {
    // literal hex | 'NL' (gradient/rgba painter) | null (no painter anywhere)
    if (surfaceCache.has(node)) return surfaceCache.get(node);
    for (let m = node; m; m = m.parent) {
      let hex = null;
      let nonlit = null;
      for (const r of rules) {
        if (r.hover || r.pseudo || r.otherPseudo) continue;
        const b = hoverDecl(r.body, 'background-color') ?? hoverDecl(r.body, 'background');
        if (b == null || /^(transparent|none)$/i.test(b)) continue;
        if (!paints(m, r)) continue;
        const h = asFg(b);
        if (h) hex = h;
        else nonlit = nonlit ?? b;
      }
      if (hex || nonlit) {
        surfaceCache.set(node, hex || 'NL');
        return hex || 'NL';
      }
    }
    surfaceCache.set(node, null);
    return null;
  };

  const findings = [];
  for (const r of hoverColorRules) {
    const fg = asFg(hoverDecl(r.body, 'color'));
    if (!fg) continue; // law-1 skip vocabulary: rgb()/calc() hover paint
    const ownBg = hoverDecl(r.body, 'background-color') ?? hoverDecl(r.body, 'background');
    const check = (surface, label) => {
      const got = wcagRatio(fg, surface);
      if (got != null && got < HOVER_FLOOR)
        findings.push(
          `${slug} ${r.sel} (${r.file}): hover ${fg} on ${surface}${label} measures ${got.toFixed(2)}:1, below the ${HOVER_FLOOR}:1 hover floor (phlix-website-003)`,
        );
    };
    // ladder 1: the hover repaints its own background
    if (ownBg != null && !/^(transparent|none)$/i.test(ownBg)) {
      const h = asFg(ownBg);
      if (h) check(h, '');
      continue; // gradient hover background: unverifiable, skip
    }
    // ladder 2: the element's own base rule carries the background
    if (ownBg == null) {
      const baseSel = r.sel.replace(/:hover/g, '').replace(/\s+/g, ' ').trim();
      let base = null;
      for (const q of rules)
        if (q.sel === baseSel && !q.hover && !q.otherPseudo) base = q; // last wins
      const baseBg = base ? hoverDecl(base.body, 'background-color') ?? hoverDecl(base.body, 'background') : null;
      if (baseBg != null && !/^(transparent|none)$/i.test(baseBg)) {
        const h = asFg(baseBg);
        if (h) check(h, '');
        continue; // gradient base background: unverifiable, skip
      }
    }
    // ladder 3: the shipped DOM decides
    const startAtParent = ownBg != null; // `background: transparent` clears the element's own paint
    const surfaces = new Map();
    for (const n of nodes) {
      if (!paints(n, r)) continue;
      if (hoverWinnerFor(n) !== r) continue;
      if (colorLocked(n)) continue;
      let s = startAtParent ? (n.parent ? surfaceOf(n.parent) : null) : surfaceOf(n);
      if (s === 'NL') continue; // gradient between label and root: unmeasurable
      if (!s) s = pageBg;
      if (s) surfaces.set(s, (surfaces.get(s) || 0) + 1);
    }
    if (!surfaces.size) continue; // nothing shipped to measure
    const ratios = [...surfaces.keys()].map((s) => [s, wcagRatio(fg, s)]).filter((x) => x[1] != null);
    if (!ratios.length) continue;
    if (ratios.every(([, g]) => g < HOVER_FLOOR)) {
      const worst = ratios.reduce((a, b) => (b[1] < a[1] ? b : a));
      check(worst[0], ` (every shipped surface it paints on is below ${HOVER_FLOOR}:1)`);
    }
  }
  return findings;
}
