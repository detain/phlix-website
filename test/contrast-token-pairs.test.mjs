// Guard: the shipped brand-kit colour tokens must satisfy the WCAG contrast
// pairs named in finding phlix-website-001 (S-website-01 / S-website-01b).
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`) AFTER
// `npm run build` — the same CI order that makes every dist read in this repo
// meaningful; law 3 inspects the shipped root page.
//
// The finding measured 842 pa11y contrast findings across the shipped kits and
// named the failing token pairs class by class. S-website-01 (449a4cd9)
// re-tuned the shipped CSS and the degenerate brand-kit data; this file pins
// the fixed state so a later kit edit cannot silently walk a pair back below
// its floor, cannot delete a focus token a stylesheet still references, and
// cannot re-degenerate the four gallery kits whose cards once tinted with the
// page background itself.
//
// The laws:
//
//   1. TOKEN PAIRS: every named pair from the finding recomputes to >= 4.5:1
//      (text classes: muted, text-muted, button-on-primary, body-on-surface,
//      accent-as-text) or >= 3:1 (focus indicators) against its shipped
//      background — merged across ALL :root blocks in the kit's css/ tree
//      (several kits layer a second :root in theme.css/components.css), with
//      var(--x) chains resolved one level deep, on WCAG relative-luminance
//      ratios;
//   2. FOCUS TOKEN INTEGRITY: no shipped kit's CSS references var(--color-focus)
//      without also defining --color-focus (the finding's ref-without-def set
//      was bio-engineering, synthwave-sunset, underwater-ruins — the last has
//      no site on disk);
//   3. GALLERY NON-DEGENERACY: the four kits whose brand-kit data shipped
//      colors.primary === colors.background (void-walker, event-horizon,
//      quantum-stream, stellar-command) now carry a primary that differs from
//      its own background and clears 3:1 against the shipped page background,
//      is exactly what the built root card tints --set-color with (a data edit
//      without a rebuild reddens here), and paints at least one visible
//      personality chip on the shipped card;
//   4. BADGE TINT CURRENCY: bio-engineering's .badge-accent background/border
//      tints are the rgb() spelling of the repaired --color-accent token
//      (#a05eda), not the stale pre-repair #7b2cbf literal — the finding's
//      components.css:424 coordinate (the file's sibling badges follow the
//      same tint-equals-text pattern).
//   5. CORPUS-WIDE MEASURED GATE (S-web-002, phlix-website-002): every shipped
//      site's text-on-bg and link-on-bg pairs, read off the cascade it ships
//      by tools/contrast-pairs.mjs, clear the floor its own kit declares
//      (AA/4.5:1 promised -> 4.5; AAA-only -> 7; silence -> the AA law) —
//      in the default view AND in every document-scoped variant block the
//      site ships (the [data-season]/.seasonal-* re-themes the kit's own
//      seasonal_variants map declares and the site JS switches on by date).
//      The hand rosters above pin named pairs; THIS measures them all.
//   6. GATE TEETH: law 5's rule convicts planted sub-floor pairs (the
//      finding's own 1.33:1 coordinate), honours its documented skips, keeps
//      nested @media rules out of the acquittal path, convicts a planted
//      document-scoped variant that repaints the link below the floor, and
//      reads the declared floor out of the kit prose the corpus actually
//      ships.
//   7. HOVER PAIRINGS (S-web-003, phlix-website-003 High): every :hover STATE
//      the shipped DOM can produce clears the 4.5:1 WCAG AA body floor —
//      measured PER PAINTED ELEMENT (the r1 verdict: a per-rule "legible on
//      SOME shipped surface" acquittal hid 1,545 sub-AA states, the site-wide
//      `a:hover` painting the .skip-link chip its own background at 1.00:1 in
//      ~100 sites) and for BOTH repaint classes: a hover that re-colours the
//      label AND a hover that repaints the surface under an unchanged label
//      (r1: the colour-only subject set missed 9, e.g. library-amber
//      `.btn-fab:hover`). The label and the surface are each the hover-state
//      cascade winner (a non-hover `color: … !important` lock outranks every
//      hover rule, which is the .skip-link cure idiom this step swept
//      corpus-wide). Gradient/rgb() paint is skipped, not guessed. A hover
//      rule no shipped element paints is measured through its own background,
//      its base rule's, or the page background.
//   8. HOVER TEETH: law 7's rule convicts planted sub-floor hover states
//      (own-background repaint, shipped-DOM surface, surface-only repaint
//      under an inherited label, a hover-darkened panel), convicts the ONE
//      failing element of a mixed pairing and acquits its context-scoped cure,
//      honours the gradient/rgb() skips, and proves the .skip-link !important
//      lock actually outranks a site-wide `a:hover` (the lock arm convicts
//      without it — by cascade, since `a:hover` (0,1,1) beats `.skip-link`
//      (0,1,0)).
//   9. HOVER-SHADE DERIVATION: every shipped `--color-*-hover` token that
//      claims to be "the AA hover shade OF var(--x)" must still resolve to a
//      literal, name a token that still exists, and differ from that token
//      (r1 minor: the cure re-bound ~20 hover declarations from kit tokens to
//      literals and nothing fenced later palette drift — kit-css-agreement
//      compares :root blocks only).
//  10. DRIFT TEETH: law 9 convicts a palette edit that pulls a source token
//      onto its own hover shade and a claim whose source token was renamed
//      away; the honest claim acquits.
//  11. PER-SITE BURN-DOWN (S-web-019, phlix-website-020): the hand rosters
//      above are counted against a DENOMINATOR — every site in the build
//      manifest must be either hand-fenced by one of the rosters or named on
//      the explicit zero-fail pending list; the pending list must be exactly
//      the manifest sites no roster covers (a fenced site that stays listed
//      reddens, and a new site that joins neither list reddens — it cannot be
//      born outside the fence). Coverage is stated in SITES and the pending
//      number can only shrink.
//  12. TEXT-UTILITY CONTRAST (S-web-036, phlix-website-037): every bare
//      `.text-*` class a kit DEFINES in its css/ tree is measured against
//      the page background at the kit's declared floor — the finding's
//      defined-but-unused roster (afrofuturism `.text-surface` 1.08,
//      synthetic-soul `.text-inverse` 1.13, 15 kits) was invisible to law 5
//      because no shipped page used the classes yet. Pure rule in
//      tools/contrast-pairs.mjs (textUtilityFindings()); wired into
//      selfcheck check 26d, so a planted failing utility reddens CI.
//  13. UTILITY TEETH: law 12's rule convicts a planted sub-floor utility
//      (the finding's 1.08 coordinate shape), honours the cascade cure in a
//      later sheet, keeps compound selectors and rgb() values out of the
//      subject set, and lets the kit's declared floor drive the verdict.
//  14. PLACEHOLDER-CLAIM CONTRAST (S-web-036 r1 major, phlix-website-037):
//      every `::placeholder` rule stamped with the `website-037: AA
//      placeholder on #hex` claim must clear 4.5:1 EFFECTIVELY — the rule's
//      own same-block opacity applied as the blend a browser paints. The
//      sweep rotated 21 placeholder colours past 4.5:1 raw, but 9 rules kept
//      `opacity: 0.6-0.7` and rendered at 2.34-2.90:1 while the comment
//      claimed AA. Pure rule in tools/contrast-pairs.mjs
//      (placeholderClaimFindings()); wired into selfcheck check 26e; teeth
//      planted below.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  readFileSync,
  readdirSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { kitAccent } from '../tools/kit-schema.mjs';
import { classifySiteCoverage, parseManifestSites } from '../tools/site-ratchet.mjs';
import {
  contrastPairFindings,
  declaredContrastFloor,
  hoverPairFindings,
  hoverSubjectStates,
  hoverTokenDriftFindings,
  placeholderClaimFindings,
  textUtilityFindings,
  topLevelRules,
  shippedView,
  wcagRatio,
} from '../tools/contrast-pairs.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');

/* ---------------------------------------------------------------- helpers */

/**
 * Merged :root custom-property map for a kit: every :root block across every
 * stylesheet in sites/<slug>/css/ (later files win per token), with var(--x)
 * references resolved one level deep. Returns null when the kit has no css/.
 */
function rootTokens(slug) {
  const dir = join(SITES, slug, 'css');
  if (!existsSync(dir)) return null;
  const map = {};
  let any = false;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.css')) continue;
    const src = readFileSync(join(dir, f), 'utf8');
    for (const m of src.matchAll(/:root\s*\{([\s\S]*?)\n\}/g)) {
      any = true;
      for (const d of m[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
        map[d[1]] = d[2].trim();
      }
    }
  }
  if (!any) return null;
  const resolveVar = (v, seen = new Set()) => {
    if (!v) return v;
    const mv = /^var\(\s*(--[\w-]+)\s*\)$/.exec(v);
    if (mv && map[mv[1]] && !seen.has(mv[1])) {
      seen.add(mv[1]);
      return resolveVar(map[mv[1]], seen);
    }
    return v;
  };
  const out = {};
  for (const [k, v] of Object.entries(map)) out[k] = resolveVar(v);
  return out;
}

/** WCAG relative luminance of a #hex (3- or 6-digit); null for anything else. */
function luminance(hexIn) {
  let hex = hexIn;
  if (!hex || hex[0] !== '#') return null;
  if (/^#[0-9a-f]{3}$/i.test(hex)) hex = '#' + [...hex.slice(1)].map((c) => c + c).join('');
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const n = parseInt(hex.slice(1), 16);
  const f = (x) => {
    x /= 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
}

/** WCAG contrast ratio between two #hex colours; null when either is not hex. */
function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  if (la == null || lb == null) return null;
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/** Builder-side simple luminance (tools/build.mjs galleryHexLum mirror) —
 *  the chip filter band uses THIS spelling, not the WCAG curve. */
function galleryHexLum(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  return (
    0.2126 * (((n >> 16) & 255) / 255) +
    0.7152 * (((n >> 8) & 255) / 255) +
    0.0722 * ((n & 255) / 255)
  );
}

const pick = (toks, ...names) => {
  for (const n of names) if (toks?.[n] && /^#/.test(toks[n])) return toks[n];
  return undefined;
};

const shippedKits = () =>
  readdirSync(SITES).filter((d) => {
    // Any shipped site that carries a css/ directory with at least one
    // stylesheet is in scope — not only kits with a base.css (blitzkrieg
    // ships css/blitzkrieg.css and siblings; phlix-website-001 r1 F2).
    const css = join(SITES, d, 'css');
    return existsSync(css) && readdirSync(css).some((f) => f.endsWith('.css'));
  });

/* ------------------------------------------------- finding pair census (SSOT)
 * The named classes from finding phlix-website-001. A renamed/removal of one of
 * these tokens is a law violation here (the pair must exist and pass), not a
 * silent skip — every entry must measure. */
const MUTED =
  'abstract-canvas afrofuturism apex-predator bamboo-sanctuary bioluminescent-reef bollywood-dreams cosmic-horror cottagecore-bloom cyber-pursuit cyber-tokyo desert-horizon desert-mirage dia-de-muertos editorial-underground egyptian-dusk event-horizon exo-atmospheric festive-lantern ice-cathedral marble-atrium marina-breeze midnight-jazz moroccan-bazaar nordic-saga obsidian-pulse pastel-dreamscape pixel-dungeon prairie-bloom psychedelic-groove renaissance-atelier retro-seventies soundwave-studio swiss-modernist tropical-lagoon void-walker wilderness-trail'.split(
    ' ',
  );
const TEXTMUTED =
  'demolition-crew inferno speakeasy-gold volcanic-forge wabi-sabi wilderness-trail'.split(' ');
const BUTTON =
  'prairie-bloom desert-mirage pastel-dreamscape bamboo-sanctuary venetian-masquerade thunder-strike quantum-stream library-amber marble-atrium event-horizon cosmic-odyssey street-mural chrome-velocity apex-predator demolition-crew festive-lantern desert-horizon psychedelic-groove pop-art-explosion cottagecore-bloom inferno pixel-dungeon copper-steampunk swiss-modernist blitzkrieg art-nouveau-garden'.split(
    ' ',
  );
const FOCUS =
  'pop-art-explosion desert-mirage blitzkrieg solarpunk-eden bamboo-sanctuary celtic-twilight renaissance-atelier art-nouveau-garden wabi-sabi library-amber pastel-dreamscape marina-breeze marble-atrium wilderness-trail'.split(
    ' ',
  );
const BODY_SURFACE = ['cybernetic-surge', 'holographic-future', 'nexus-core'];
const ACCENT_AS_TEXT = [['bio-engineering', '#0d1117']];
// law 3's degenerate-gallery roster (named for the law 11 denominator union).
const GALLERY = ['void-walker', 'event-horizon', 'quantum-stream', 'stellar-command'];

/* ------------------------------------------------------------------- laws */

test('law 1: every named contrast pair from phlix-website-001 meets its floor', () => {
  const failures = [];
  const check = (label, fg, bg, min) => {
    const got = contrast(fg, bg);
    if (got == null) failures.push(`${label}: unmeasurable (${fg} / ${bg})`);
    else if (got < min) failures.push(`${label}: ${got.toFixed(2)}:1 < ${min}:1 (${fg} on ${bg})`);
  };
  for (const slug of new Set([...MUTED, ...TEXTMUTED, ...BUTTON, ...FOCUS])) {
    const toks = rootTokens(slug);
    if (!toks) {
      failures.push(`${slug}: no :root tokens found`);
      continue;
    }
    const bg = pick(toks, '--color-bg', '--color-background', '--color-bg-primary', '--color-dark');
    if (MUTED.includes(slug))
      check(`${slug} muted-on-bg`, pick(toks, '--color-neutral', '--color-text-muted'), bg, 4.5);
    if (TEXTMUTED.includes(slug))
      check(`${slug} text-muted-on-bg`, pick(toks, '--color-text-muted', '--color-muted'), bg, 4.5);
    if (BUTTON.includes(slug))
      check(`${slug} button-bg-on-primary`, bg, pick(toks, '--color-primary'), 4.5);
    if (FOCUS.includes(slug)) check(`${slug} focus-on-bg`, pick(toks, '--color-focus'), bg, 3);
  }
  for (const slug of BODY_SURFACE) {
    const toks = rootTokens(slug);
    if (!toks) {
      failures.push(`${slug}: no :root tokens found`);
      continue;
    }
    check(
      `${slug} body-on-surface`,
      pick(toks, '--color-text', '--color-text-primary'),
      pick(toks, '--color-surface', '--color-surface-alt', '--color-bg'),
      4.5,
    );
  }
  for (const [slug, fallbackBg] of ACCENT_AS_TEXT) {
    const toks = rootTokens(slug);
    if (!toks) {
      failures.push(`${slug}: no :root tokens found`);
      continue;
    }
    check(
      `${slug} accent-as-text`,
      toks['--color-accent'],
      pick(toks, '--color-bg', '--color-background') || fallbackBg,
      4.5,
    );
  }
  assert.deepEqual(
    failures,
    [],
    `${failures.length} named contrast pair(s) below their floor:\n` +
      failures.map((f) => `  ✗ ${f}`).join('\n'),
  );
});

test('law 2: no shipped kit references --color-focus without defining it', () => {
  const offenders = [];
  for (const slug of shippedKits()) {
    const dir = join(SITES, slug, 'css');
    let references = false;
    let defined = false;
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.css')) continue;
      const src = readFileSync(join(dir, f), 'utf8');
      if (/--color-focus\s*:/.test(src)) defined = true;
      if (/var\(\s*--color-focus\s*\)/.test(src)) references = true;
    }
    if (references && !defined) offenders.push(slug);
  }
  assert.deepEqual(
    offenders,
    [],
    `kit(s) use var(--color-focus) without defining it: ${offenders.join(', ')} (phlix-website-001)`,
  );
});

test('law 3: the four degenerate gallery kits ship visible, non-degenerate tints', async () => {
  const distIndex = join(ROOT, 'dist', 'index.html');
  assert.ok(
    existsSync(distIndex),
    'no dist/index.html — run `npm run build` before `npm run test:unit` (CI order)',
  );
  const ROOT_HTML = readFileSync(distIndex, 'utf8');

  for (const slug of ['void-walker', 'event-horizon', 'quantum-stream', 'stellar-command']) {
    const mod = await import(pathToFileURL(join(ROOT, 'brand-kits', `${slug}.js`)).href);
    const kit = mod.default ?? mod.brandKit;
    assert.ok(kit, `${slug}: brand kit does not export`);

    const primary = kit.colors.primary.hex.toUpperCase();
    const background = kit.colors.background.hex.toUpperCase();

    // (a) data non-degeneracy: the original bug was primary === background.
    assert.notEqual(
      primary,
      background,
      `${slug}: colors.primary is still the background hex — the gallery tints go near-black again`,
    );
    const toks = rootTokens(slug);
    assert.ok(toks, `${slug}: no shipped :root tokens`);
    const siteBg =
      pick(toks, '--color-bg', '--color-background', '--color-bg-primary', '--color-dark') ||
      background;
    const ac = contrast(primary, siteBg);
    assert.ok(
      ac != null && ac >= 3,
      `${slug}: card accent ${primary} on shipped background ${siteBg} is ${ac ?? 'unmeasurable'} (< 3:1)`,
    );

    // (b) the shipped card carries exactly the derived accent (rebuild coupling).
    const accent = kitAccent(kit, slug).toUpperCase();
    assert.equal(primary, accent, `${slug}: kitAccent is no longer the primary hex`);
    const card = ROOT_HTML.slice(ROOT_HTML.indexOf(`data-slug="${slug}"`));
    const set = /--set-color: (#?[0-9a-fA-F]{6})/.exec(card.slice(0, 400));
    assert.ok(
      set && set[1].toUpperCase() === accent,
      `${slug}: shipped card --set-color is ${set?.[1]} but the brand-kit accent is ${accent} — rebuild dist (static-gallery law)`,
    );

    // (c) at least one personality chip paints a visibly-tinted colour (the
    // builder chip filter keeps 0.22 < lum < 0.9, fallback = [accent]).
    const block = card.slice(0, card.indexOf('</li>'));
    const chips = [...block.matchAll(/--chip-color:\s*(#[0-9a-fA-F]{6})/g)].map((m) => m[1]);
    assert.ok(chips.length >= 1, `${slug}: the shipped card carries no personality chips`);
    assert.ok(
      chips.some((c) => {
        const l = galleryHexLum(c);
        return l > 0.22 && l < 0.9;
      }),
      `${slug}: every shipped chip tint is degenerate (${chips.join(', ')}) — none in the builder visibility band`,
    );
  }
});

test('law 4: bio-engineering .badge-accent tints mirror the repaired accent token', () => {
  const src = readFileSync(join(SITES, 'bio-engineering', 'css', 'components.css'), 'utf8');
  const badge = /\.badge-accent\s*\{([^}]*)\}/.exec(src);
  assert.ok(badge, 'bio-engineering components.css lost the .badge-accent rule');
  // S-website-01 repaired --color-accent #7b2cbf -> #a05eda; the badge's own
  // background/border tints must carry the repaired rgb() spelling (160, 94,
  // 218) like its sibling badges carry theirs — no stale pre-repair literal
  // (the finding's components.css:424 coordinate).
  assert.doesNotMatch(
    badge[1],
    /123,\s*44,\s*191/,
    '.badge-accent still tints with the stale pre-repair accent rgb(123, 44, 191)',
  );
  assert.match(
    badge[1],
    /rgb\(160,\s*94,\s*218,\s*0?\.15\)/,
    '.badge-accent background tint is not the repaired accent rgb(160, 94, 218, 0.15)',
  );
  assert.match(
    badge[1],
    /rgb\(160,\s*94,\s*218,\s*0?\.3\)/,
    '.badge-accent border tint is not the repaired accent rgb(160, 94, 218, 0.3)',
  );
});

/* ─────────────────────── laws 5-6: the corpus-wide measured gate (S-web-002)
 * finding phlix-website-002 (Critical): kits state an
 * accessibility.minimum_contrast promise and NOTHING measured it — the audit
 * found shipped body/link pairs as low as 1.33:1 (desert-mirage #87ceeb on
 * #f5deb3) under kits claiming AA. Laws 1-4 above are hand rosters: they
 * fence what a reviewer named. Law 5 replaces the trust with a measurement —
 * every site dir that ships a css/ tree is scored by tools/contrast-pairs.mjs
 * (the same pure rule selfcheck check 26 runs) for its text-on-bg and
 * link-on-bg pairs against the floor ITS OWN KIT declares — and law 6 gives
 * the rule teeth on planted fixtures so a future kit edit that walks a pair
 * back below the promise reddens HERE, not in a pa11y budget nobody reads.
 *
 * storm-chaser: the finding's roster row (1.23 "link") was mislabeled — its
 * `a` paints with --color-primary; the #1b1464 the audit read sits only in
 * gradient backgrounds. The seat's "excluded (mislabeled in roster)" clause
 * is honoured by MEASURING it like every other kit: it passes honestly, so
 * no exclusion list is needed (law 5 asserts it is in the measured set). */

const siteSlugsWithCss = () =>
  readdirSync(SITES)
    .filter((d) => {
      const css = join(SITES, d, 'css');
      return existsSync(css) && readdirSync(css).some((f) => f.endsWith('.css'));
    })
    .sort();

test('law 5: every shipped site measures its text/link pairs against its own declared floor', async () => {
  const slugs = siteSlugsWithCss();
  assert.ok(
    slugs.length >= 130,
    `expected the full shipped corpus, measured ${slugs.length} sites`,
  );
  const failures = [];
  let kitsLoaded = 0;
  for (const slug of slugs) {
    let kit = null;
    const kitPath = join(ROOT, 'brand-kits', `${slug}.js`);
    if (existsSync(kitPath)) {
      kit = (await import(pathToFileURL(kitPath).href)).default ?? null;
      kitsLoaded += 1;
    }
    // A site with no kit file (backlot, jungle-trek, easter-egg,
    // electric-festival, loading-screen) is measured against the WCAG AA
    // default — absence of a promise is not absence of law.
    failures.push(...contrastPairFindings(kit, slug, SITES));
  }
  assert.ok(
    kitsLoaded >= 60,
    `law 5 must import the kit roster, not silently measure nothing (kits loaded: ${kitsLoaded})`,
  );
  // The mislabeled roster row must be IN the measured set and acquit: law 5
  // excluding it would hide whether the gate can see it at all.
  assert.ok(slugs.includes('storm-chaser'), 'storm-chaser left the measured corpus');
  assert.deepEqual(
    failures,
    [],
    `${failures.length} shipped text/link pair(s) below their kit's declared floor:\n` +
      failures.map((f) => `  ✗ ${f}`).join('\n'),
  );
});

test('law 6: the measured gate convicts planted sub-floor pairs and honours its documented skips', async () => {
  const root = mkdtempSync(join(tmpdir(), 'px-contrast-'));
  try {
    const siteCss = (slug, files) => {
      const dir = join(root, 'sites', slug, 'css');
      mkdirSync(dir, { recursive: true });
      for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
    };

    // (a) CONVICT: the finding's own coordinate — a #87ceeb link on wheat.
    siteCss('planted-link', {
      'base.css': `:root {\n  --color-bg: #f5deb3;\n  --color-text: #8b4513;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\na {\n  color: #87ceeb;\n}\n`,
    });
    const planted = contrastPairFindings(null, 'planted-link', join(root, 'sites'));
    assert.equal(planted.length, 1, `planted low-contrast link must convict, got: ${planted}`);
    assert.match(planted[0], /link-on-bg: #87ceeb on #f5deb3 measures 1\.33:1/);
    assert.ok(wcagRatio('#87ceeb', '#f5deb3') < 1.34, 'the WCAG maths itself drifted');

    // (b) CONVICT the text pair when the body rule states the literal.
    siteCss('planted-text', {
      'base.css': 'body {\n  color: #c4b5fd;\n  background-color: #fef9f5;\n}\n',
    });
    assert.equal(contrastPairFindings(null, 'planted-text', join(root, 'sites')).length, 1);

    // (c) ACQUIT: `a { color: inherit }` rides the text pair (the finding
    //     class the hand roster could not see — cottagecore/cyber-pursuit).
    siteCss('planted-inherit', {
      'base.css': `:root {\n  --color-bg: #f5deb3;\n  --color-text: #8b4513;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\na {\n  color: inherit;\n}\n`,
    });
    assert.deepEqual(contrastPairFindings(null, 'planted-inherit', join(root, 'sites')), []);

    // (d) CASCADE: an `a` rule in a LATER sheet wins — a light literal in
    //     base.css re-declared dark in theme.css must acquit (street-mural
    //     class), and the reverse must convict.
    siteCss('planted-cascade', {
      'base.css':
        ':root {\n  --color-bg: #2b2b2b;\n  --color-text: #f0f0f0;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\na {\n  color: #0066ff;\n}\n',
      'theme.css': 'a {\n  color: #4e95ff;\n}\n',
    });
    assert.deepEqual(contrastPairFindings(null, 'planted-cascade', join(root, 'sites')), []);

    // (e) DEPTH-0 LAW: a nested @media `a` override cannot acquit the
    //     default view (the inverse of the finding's hover class — a
    //     conditional rule must not hide the unconditional failure).
    siteCss('planted-nested', {
      'base.css':
        ':root {\n  --color-bg: #f5deb3;\n  --color-text: #8b4513;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\na {\n  color: #87ceeb;\n}\n@media (width >= 600px) {\n  a {\n    color: #176788;\n  }\n}\n',
    });
    assert.equal(
      contrastPairFindings(null, 'planted-nested', join(root, 'sites')).length,
      1,
      'a nested @media override must not acquit the default link colour',
    );
    // topLevelRules sees exactly the depth-0 `a` — the nested one is excluded.
    const sels = topLevelRules(
      readFileSync(join(root, 'sites', 'planted-nested', 'css', 'base.css'), 'utf8'),
    ).map((r) => r.sel);
    assert.deepEqual(sels, [':root', 'body', 'a']);

    // (f) SKIP, not fail: an unresolvable fg (rgb() literal) is CSS-side
    //     business; the vocabulary denominator in tools/a11y.mjs owns
    //     kits that dodge measurement by renaming tokens away entirely.
    siteCss('planted-unres', {
      'base.css':
        ':root {\n  --color-bg: #f5deb3;\n  --color-text: #8b4513;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\na {\n  color: rgb(135, 206, 235);\n}\n',
    });
    assert.deepEqual(contrastPairFindings(null, 'planted-unres', join(root, 'sites')), []);

    // (g) FLOOR parsing: an AA promise is 4.5 even when the prose measures
    //     an achievement at 17.5:1 (blaze-runner class — the achievement is
    //     not the floor); a AAA-only promise is 7; silence defaults to AA.
    assert.equal(
      declaredContrastFloor({
        accessibility: {
          minimum_contrast: 'WCAG AA required: white on black = 17.5:1 — exceeds AAA.',
        },
      }),
      4.5,
    );
    assert.equal(
      declaredContrastFloor({
        accessibility: { minimum_contrast: 'WCAG AAA for all body text (7:1).' },
      }),
      7,
    );
    assert.equal(
      declaredContrastFloor({ accessibility: { minimum_contrast: '4.5:1 body text.' } }),
      4.5,
    );
    assert.equal(declaredContrastFloor({}), 4.5);
    assert.equal(declaredContrastFloor(null), 4.5);

    // (h) The floor drives the verdict: the same pair acquits at 4.5 and
    //     convicts at 7.
    siteCss('planted-aaa', {
      'base.css':
        ':root {\n  --color-bg: #2b2b2b;\n  --color-text: #f0f0f0;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\na {\n  color: #4e95ff;\n}\n',
    });
    const aaKit = { accessibility: { minimum_contrast: 'WCAG AA (4.5:1 body).' } };
    const aaaKit = { accessibility: { minimum_contrast: 'WCAG AAA (7:1) body text.' } };
    assert.deepEqual(contrastPairFindings(aaKit, 'planted-aaa', join(root, 'sites')), []);
    assert.equal(contrastPairFindings(aaaKit, 'planted-aaa', join(root, 'sites')).length, 1);

    // (i) DOCUMENT VARIANTS (law 5 of the module): a date-switched re-theme
    //     that repaints the link token below the floor convicts even though
    //     the default view acquits — the finding's street-mural culture /
    //     pastel-dreamscape winter class. Both spellings the corpus ships are
    //     measured: a bare attribute block and a root-class block.
    siteCss('planted-variant', {
      'base.css':
        ":root {\n  --color-bg: #2b2b2b;\n  --color-text: #f0f0f0;\n  --color-secondary: #4e95ff;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\na {\n  color: var(--color-secondary);\n}\n[data-season='culture'] {\n  --color-secondary: #006600;\n}\n",
      'theme.css': 'body.seasonal-ragnarok {\n  --color-secondary: #c0392b;\n}\n',
    });
    const variantFindings = contrastPairFindings(null, 'planted-variant', join(root, 'sites'));
    assert.equal(
      variantFindings.length,
      2,
      `both planted document variants must convict, got: ${variantFindings}`,
    );
    assert.match(
      variantFindings[0],
      /planted-variant \[data-season='culture'\] link-on-bg: #006600 on #2b2b2b measures 1\.96:1/,
    );
    assert.match(
      variantFindings[1],
      /planted-variant body\.seasonal-ragnarok link-on-bg: #c0392b on #2b2b2b measures 2\.60:1/,
    );

    // (j) A COMPONENT-scoped block is not a document view: .lantern-dot--1
    //     tints one widget and must not enter the measured set (the scope
    //     boundary that keeps 60 shipped variant blocks honest without
    //     convicting per-widget colour data).
    siteCss('planted-component-scope', {
      'base.css':
        ':root {\n  --color-bg: #2b2b2b;\n  --color-text: #f0f0f0;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\na {\n  color: #4e95ff;\n}\n.lantern-dot--1 {\n  --color-secondary: #006600;\n}\n',
    });
    assert.deepEqual(
      contrastPairFindings(null, 'planted-component-scope', join(root, 'sites')),
      [],
      'a component-scoped block must not be measured as a document view',
    );

    // (k) The gate is NOT VACUOUS over variants on the real corpus: the
    //     shipped tree carries document-scoped variant blocks, and law 5's
    //     zero-failure acquittal therefore covers a measured set larger
    //     than the default views alone.
    const variantViews = siteSlugsWithCss().reduce((n, slug) => {
      const v = shippedView(slug, SITES);
      return n + (v?.variants.length ?? 0);
    }, 0);
    assert.ok(
      variantViews >= 50,
      `law 5 must measure the shipped seasonal views, not only defaults (variant views: ${variantViews})`,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/* ───────────────────────────── laws 7-8: the hover-pairing gate (S-web-003)
 * finding phlix-website-003 (High): :hover states paint a label onto (near)
 * the surface it lands on — a mouse-only degradation pa11y never sees, because
 * the hover state is unmeasured by any default-view audit. The finding's own
 * coordinate: desert-mirage `.footer-col a:hover` turns a wheat footer link
 * sky-blue #87ceeb on #edd9b8 = 1.26:1 exactly when the cursor is on it. Laws
 * 1-6 measure the DEFAULT view; this measures the INTERACTION view. The rule is
 * pure in tools/contrast-pairs.mjs (hoverPairFindings over hoverSubjectStates):
 * it builds each shipped element's :hover state from the site's own CSS cascade
 * AND its shipped HTML — the label the hover paints (a re-colour OR an
 * unchanged label over a re-filled surface) and the hover-state surface a
 * browser would paint under it — so the measurement is the painted state, not
 * a per-rule guess. The r1 verdict of this step is exactly why the law is
 * PER PAINTED ELEMENT and covers BOTH repaint classes: a per-rule
 * "legible on SOME surface" acquittal hid 1,545 sub-AA shipped states (the
 * site-wide `a:hover` painting the .skip-link chip its own background colour,
 * 1.00:1, in ~100 sites), and a colour-only subject set hid 9 surface-repaint
 * degradations (library-amber `.btn-fab:hover` painting #b37716 under an
 * unchanged label). Law 7 asserts the shipped corpus is clean and bounds the
 * MEASURED population (the r1 [info] row: the old non-vacuity floor counted
 * rules the law reads, not states it measures); law 8 gives the rule teeth on
 * planted fixtures so a future kit edit that walks a hover state below AA
 * reddens HERE, not in a mouse move nobody audits. */

/** The hover states a kit's shipped DOM can produce, measured: one record per
 *  painted element whose :hover repaints its label or its surface. This is the
 *  population law 7 actually measures — not the count of :hover rules it reads. */
function hoverSubjectCount(slug) {
  return hoverSubjectStates(slug, SITES).length;
}

test('law 7: every shipped :hover state clears 4.5:1 on the surface it paints', () => {
  const slugs = siteSlugsWithCss();
  // Non-vacuity, bounded on the MEASURED set: the corpus ships a large number
  // of per-element hover states that actually repaint, so a zero-failure
  // acquittal below is a real verdict over a real population. (r1 [info]: the
  // old floor counted :hover colour RULES — the population read, not measured.)
  const subjects = slugs.reduce((n, slug) => n + hoverSubjectCount(slug), 0);
  assert.ok(subjects >= 1500, `law 7 must measure shipped :hover states, counted ${subjects}`);
  const failures = [];
  let measuredKits = 0;
  for (const slug of slugs) {
    if (hoverSubjectCount(slug) > 0) measuredKits += 1;
    failures.push(...hoverPairFindings(slug, SITES));
  }
  assert.ok(
    measuredKits >= 100,
    `law 7 must sweep the whole corpus, measured :hover on ${measuredKits} sites`,
  );
  assert.deepEqual(
    failures,
    [],
    `${failures.length} shipped :hover state(s) below the 4.5:1 AA hover floor:\n` +
      failures.map((f) => `  ✗ ${f}`).join('\n'),
  );
});

test('law 8: the hover gate convicts planted sub-floor pairings and honours its skips', () => {
  const root = mkdtempSync(join(tmpdir(), 'px-hover-'));
  try {
    const site = (slug, css, html) => {
      const dir = join(root, 'sites', slug, 'css');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'base.css'), css);
      if (html) writeFileSync(join(root, 'sites', slug, 'index.html'), html);
    };

    // (a) CONVICT through the hover's OWN background: the neon-blossom class,
    //     a light label painted over a mid-pink hover fill.
    site(
      'planted-own-bg',
      ':root {\n  --color-bg: #2b2b2b;\n  --color-text: #f0ebf8;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\n.btn:hover {\n  background: #ff4a8d;\n  color: var(--color-text);\n}\n',
    );
    const own = hoverPairFindings('planted-own-bg', join(root, 'sites'));
    assert.equal(own.length, 1, `planted own-bg hover must convict, got: ${own}`);
    assert.match(own[0], /planted-own-bg \.btn:hover .* hover #f0ebf8 on #ff4a8d measures 2\.71:1/);

    // (b) CONVICT through the SHIPPED DOM: the desert-mirage class — a footer
    //     link that hovers to a sky-blue the page background would carry but
    //     the darker footer panel it actually sits on cannot.
    site(
      'planted-dom',
      ':root {\n  --color-bg: #f5deb3;\n  --color-text: #8b4513;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\n.site-footer {\n  background: #edd9b8;\n}\n.footer-col a:hover {\n  color: #87ceeb;\n}\n',
      '<!doctype html><html><body><footer class="site-footer"><div class="footer-col"><a href="#">Docs</a></div></footer></body></html>',
    );
    const dom = hoverPairFindings('planted-dom', join(root, 'sites'));
    assert.equal(dom.length, 1, `planted shipped-DOM hover must convict, got: ${dom}`);
    assert.match(dom[0], /hover #87ceeb on #edd9b8 measures 1\.26:1/);

    // (c) ACQUIT the legible twin of (b): the cured #166586 label on the same
    //     footer clears AA, so the gate is a measurement, not a blanket ban.
    site(
      'planted-cured',
      ':root {\n  --color-bg: #f5deb3;\n  --color-text: #8b4513;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\n.site-footer {\n  background: #edd9b8;\n}\n.footer-col a:hover {\n  color: #166586;\n}\n',
      '<!doctype html><html><body><footer class="site-footer"><div class="footer-col"><a href="#">Docs</a></div></footer></body></html>',
    );
    assert.deepEqual(hoverPairFindings('planted-cured', join(root, 'sites')), []);

    // (d) SKIP, not fail: a gradient hover fill is unmeasurable (the law never
    //     guesses through gradients, same rule as law 1's rgb() skip).
    site(
      'planted-gradient',
      ':root {\n  --color-bg: #2b2b2b;\n}\nbody {\n  background-color: var(--color-bg);\n}\n.btn:hover {\n  background: linear-gradient(135deg, #ff4a8d, #a945ff);\n  color: #f0ebf8;\n}\n',
    );
    assert.deepEqual(hoverPairFindings('planted-gradient', join(root, 'sites')), []);

    // (e) SKIP: an rgb() hover foreground is CSS-side vocabulary the fence
    //     refuses to resolve, exactly like law 1's planted-unres.
    site(
      'planted-rgb',
      ':root {\n  --color-bg: #2b2b2b;\n}\nbody {\n  background-color: var(--color-bg);\n}\n.btn:hover {\n  color: rgb(240, 235, 248);\n}\n',
    );
    assert.deepEqual(hoverPairFindings('planted-rgb', join(root, 'sites')), []);

    // (f) PER PAINTED ELEMENT, NOT PER RULE (r1 major 2): the same hover label
    //     lands dark on one shipped panel and light on another. The old law
    //     acquitted the whole rule because ONE surface was legible ("a style
    //     choice") — which is exactly how ~1,545 shipped states hid. The law
    //     now convicts the failing element and acquits the passing one: one
    //     finding naming the wheat footer, none for the dark block.
    site(
      'planted-mixed',
      ':root {\n  --color-bg: #2b2b2b;\n}\nbody {\n  background-color: var(--color-bg);\n}\n.site-footer {\n  background: #edd9b8;\n}\n.dark-block {\n  background: #101010;\n}\n.card-link:hover {\n  color: #ff7979;\n}\n',
      '<!doctype html><html><body><footer class="site-footer"><a class="card-link" href="#">A</a></footer><section class="dark-block"><a class="card-link" href="#">B</a></section></body></html>',
    );
    const mixed = hoverPairFindings('planted-mixed', join(root, 'sites'));
    assert.equal(
      mixed.length,
      1,
      `the sub-AA element of a mixed pairing must convict, got: ${mixed}`,
    );
    assert.match(mixed[0], /hover #ff7979 on #edd9b8 .* \(label repaint; phlix-website-003\)/);
    // …and its cure: NO single colour can clear a wheat panel and a near-black
    // one (that is what "legible on SOME surface" was hiding), so the shipped
    // cure idiom is the context-scoped rule — a more specific :hover that wins
    // for the elements on the surface the broad rule cannot serve.
    site(
      'planted-mixed-scoped',
      ':root {\n  --color-bg: #2b2b2b;\n}\nbody {\n  background-color: var(--color-bg);\n}\n.site-footer {\n  background: #edd9b8;\n}\n.dark-block {\n  background: #101010;\n}\n.card-link:hover {\n  color: #ff7979;\n}\n.site-footer .card-link:hover {\n  color: #17678a;\n}\n',
      '<!doctype html><html><body><footer class="site-footer"><a class="card-link" href="#">A</a></footer><section class="dark-block"><a class="card-link" href="#">B</a></section></body></html>',
    );
    assert.deepEqual(
      hoverPairFindings('planted-mixed-scoped', join(root, 'sites')),
      [],
      'a context-scoped hover shade is the cure for a pairing one rule cannot serve',
    );

    // (g) THE !important LOCK HAS TEETH: a site-wide `a:hover` that would
    //     re-tint the skip-link chip below AA must NOT convict, because the
    //     chip's own `color: … !important` outranks it — the autumn-harvest /
    //     bioluminescent-reef / garage-band cure, now swept corpus-wide (r1
    //     counted ~100 sites still shipping the unlocked chip). Remove the
    //     lock and the same tree convicts, proving the lock is what acquits it.
    const locked =
      ':root {\n  --color-bg: #f5deb3;\n}\nbody {\n  background-color: var(--color-bg);\n}\n.skip-link {\n  background: #b5321a;\n  color: #faf2e2 !important;\n}\na:hover {\n  color: #b5321a;\n}\n';
    const unlocked = locked.replace(' #faf2e2 !important;', ' #faf2e2;');
    const html =
      '<!doctype html><html><body><a class="skip-link" href="#main">Skip</a></body></html>';
    site('planted-locked', locked, html);
    assert.deepEqual(
      hoverPairFindings('planted-locked', join(root, 'sites')),
      [],
      'the !important skip-link label must be locked against the site-wide a:hover',
    );
    site('planted-unlocked', unlocked, html);
    const un = hoverPairFindings('planted-unlocked', join(root, 'sites'));
    assert.equal(
      un.length,
      1,
      `without the lock the same a:hover must convict the chip, got: ${un}`,
    );
    // The lock wins by CASCADE, not by a special case: `a:hover` (0,1,1)
    // outranks `.skip-link` (0,1,0) once the !important is gone — r1 minor 3
    // and 4 were the two ways the old law got this wrong (a cache-key typo
    // that hid the lock, and a specificity reader that dropped pseudo-classes).
    assert.match(un[0], /a:hover \(base\.css\): hover #b5321a on #b5321a measures 1\.00:1/);

    // (h) SURFACE-ONLY REPAINT IS IN THE SUBJECT SET (r1 major 1): the hover
    //     leaves the label alone and paints the background under it — the
    //     chrome-velocity `.btn--danger:hover` coordinate (base #ff1a1a clears
    //     at 5.01:1, the hover fill #cc0000 drops the unchanged label to
    //     3.30:1). The old filter (`hoverDecl(r.body, 'color')`) never measured
    //     a rule like this.
    site(
      'planted-surface-only',
      ':root {\n  --color-bg: #0d0d0f;\n}\nbody {\n  background-color: #f5f5f5;\n}\n.btn--danger {\n  color: var(--color-bg);\n  background: #ff1a1a;\n}\n.btn--danger:hover {\n  background-color: #cc0000;\n}\n',
      '<!doctype html><html><body><a class="btn--danger" href="#">Delete</a></body></html>',
    );
    const surf = hoverPairFindings('planted-surface-only', join(root, 'sites'));
    assert.equal(surf.length, 1, `a surface-only hover repaint must convict, got: ${surf}`);
    assert.match(
      surf[0],
      /hover #0d0d0f on #cc0000 measures 3\.30:1, below the 4\.5:1 hover floor \(surface repaint; phlix-website-003\)/,
    );

    // (i) THE INHERITED LABEL IS MEASURED: a hover that repaints the surface
    //     under a label the element never declares (it inherits `body`'s) is
    //     the blitzkrieg `.nav-link--primary:hover` class — #f0f4ff over the
    //     #d63d56 fill = 4.10:1. The old law only ever resolved a label the
    //     hover rule itself spelled out.
    site(
      'planted-inherited-label',
      ':root {\n  --color-bg: #2b2b2b;\n  --color-text: #f0f4ff;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\n.nav-link--primary:hover {\n  background-color: #d63d56;\n}\n',
      '<!doctype html><html><body><nav><a class="nav-link--primary" href="#">P</a></nav></body></html>',
    );
    const inh = hoverPairFindings('planted-inherited-label', join(root, 'sites'));
    assert.equal(inh.length, 1, `an inherited label over a hover fill must convict, got: ${inh}`);
    assert.match(
      inh[0],
      /hover #f0f4ff on #d63d56 measures 4\.10:1, below the 4\.5:1 hover floor \(surface repaint/,
    );

    // (j) THE HOVER-STATE SURFACE IS THE PAINTED ONE (r1 minor 4): the label
    //     sits on a panel that a DIFFERENT :hover rule darkens while the mouse
    //     is on it. The old walk skipped every :hover rule when resolving the
    //     surface, so it measured the wheat base (#8b4513 on #f5deb3 = 5.40:1,
    //     a clean acquittal) while the browser paints the near-black hover fill
    //     under the same label (2.68:1).
    site(
      'planted-hover-surface',
      ':root {\n  --color-bg: #101010;\n}\nbody {\n  background-color: #f5deb3;\n}\n.card {\n  background: #f5deb3;\n}\n.card:hover {\n  background: #101010;\n}\n.card .title:hover {\n  color: #8b4513;\n}\n',
      '<!doctype html><html><body><div class="card"><a class="title" href="#">T</a></div></body></html>',
    );
    const hs = hoverPairFindings('planted-hover-surface', join(root, 'sites'));
    assert.equal(hs.length, 1, `the hover-painted surface must be the denominator, got: ${hs}`);
    assert.match(hs[0], /hover #8b4513 on #101010 measures 2\.68:1/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/* ────────────────────────────── law 9: the hover-shade drift tripwire (r1)
 * r1 minor 5: the cure re-bound ~20 hover declarations from kit tokens to
 * literals. `kit-css-agreement` compares :root blocks only, so a later palette
 * edit could silently walk one of those hovers out of agreement with the token
 * it was derived from — the r1 fix path asked for a `--color-*-hover` token
 * per site instead of a bare literal. The cure shipped the token; this law
 * fences the claim the token name makes. */

test('law 9: every shipped --color-*-hover derivation claim still holds', () => {
  const slugs = siteSlugsWithCss();
  const failures = [];
  let claims = 0;
  for (const slug of slugs) {
    failures.push(...hoverTokenDriftFindings(slug, SITES));
    for (const f of readdirSync(join(SITES, slug, 'css'))) {
      if (!f.endsWith('.css') || f === 'tokens.css') continue;
      claims += [
        ...readFileSync(join(SITES, slug, 'css', f), 'utf8').matchAll(
          /(--[\w-]+-hover)\s*:\s*#[0-9a-fA-F]{3,8}\s*;?\s*\/\*[^*]*website-003: AA hover shade of/g,
        ),
      ].length;
    }
  }
  // Non-vacuity: the fence reads the shipped derivation claims, not nothing.
  assert.ok(claims >= 50, `law 9 must sweep the shipped hover-token claims, read ${claims}`);
  assert.deepEqual(
    failures,
    [],
    `${failures.length} hover-shade token(s) out of derivation:\n` +
      failures.map((f) => `  ✗ ${f}`).join('\n'),
  );
});

test('law 10: the drift tripwire convicts a moved palette and an orphaned claim', () => {
  const root = mkdtempSync(join(tmpdir(), 'px-drift-'));
  try {
    const site = (slug, css) => {
      const dir = join(root, 'sites', slug, 'css');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'base.css'), css);
    };
    const claim = (source) =>
      `:root {\n  --color-primary: #eb0043;\n  --color-primary-hover: #ce003b; /* website-003: AA hover shade of var(${source}) */\n}\n.btn-ghost:hover {\n  background: var(--color-primary-hover);\n  color: #f0f0f0;\n}\n`;

    // (a) HONEST CLAIM: the shade differs from a live source token.
    site('drift-clean', claim('--color-primary'));
    assert.deepEqual(hoverTokenDriftFindings('drift-clean', join(root, 'sites')), []);

    // (b) PALETTE DRIFT: a kit edit pulls --color-primary to the hover's own
    //     value — the hover state is now invisible and nothing else reddens
    //     (kit-css-agreement reads :root and sees the pair agree).
    site(
      'drift-equal',
      claim('--color-primary').replace(
        '  --color-primary: #eb0043;',
        '  --color-primary: #ce003b;',
      ),
    );
    const eq = hoverTokenDriftFindings('drift-equal', join(root, 'sites'));
    assert.equal(eq.length, 1, `a hover shade that equals its source must redden, got: ${eq}`);
    assert.match(eq[0], /equals its source --color-primary \(#ce003b\)/);

    // (c) ORPHANED CLAIM: the source token is renamed away.
    site('drift-orphan', claim('--color-crimson-dead'));
    const or = hoverTokenDriftFindings('drift-orphan', join(root, 'sites'));
    assert.equal(or.length, 1, `a claim naming a dead token must redden, got: ${or}`);
    assert.match(or[0], /--color-crimson-dead, which no longer exists/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/* ───────────────────── law 11: the hand rosters are a per-site burn-down list
 * finding phlix-website-020 (S-web-019): "contrast-token-pairs fences are hand
 * rosters … and `measureKitCoverage` checks token vocabulary, not ratios" — and
 * a roster with no denominator cannot say what it covers. Laws 1-4 fence the
 * named classes (MUTED/TEXTMUTED/BUTTON/FOCUS/BODY_SURFACE/ACCENT_AS_TEXT);
 * this law turns them into a burn-down TARGET over the manifest denominator:
 * every shipped site is either hand-fenced or named on the explicit pending
 * list below, the pending list is EXACTLY the uncovered set (no hoarding a
 * graduated site, no dead names), and it is capped so it can only shrink. A
 * new site that joins neither list reddens here — it cannot be born outside the
 * fence. The policy is the shared tools/site-ratchet.mjs named-roster arm; the
 * teeth (a planted uncovered site, a hoarded graduation) are pinned here. */

// The 20 manifest sites no hand roster names, measured 2026-12-24 against the
// post-S-web-002/S-web-003 build manifest (79 built sites). Burn-down order is
// alphabetical; an entry may only leave the list by joining a roster above, and
// the cap below is the only-downward ratchet for the list itself.
const CONTRAST_PENDING_SITES = [
  'android-dreams',
  'autumn-harvest',
  'blaze-runner',
  'digital-combat-zone',
  'dyson-sphere',
  'havoc',
  'manga-studio',
  'mid-century-modern',
  'midnight-breakout',
  'neon-blossom',
  'neon-noir',
  'neural-link',
  'night-hawk',
  'ricochet',
  'stardust-observatory',
  'storm-chaser',
  'synthetic-soul',
  'terraform',
  'velocity-rush',
  'velocity-x',
];
const CONTRAST_PENDING_CAP = 20; // measured 2026-12-24; may only FALL

const handRoster = () =>
  new Set([
    ...MUTED,
    ...TEXTMUTED,
    ...BUTTON,
    ...FOCUS,
    ...BODY_SURFACE,
    ...ACCENT_AS_TEXT.map(([s]) => s),
    ...GALLERY,
  ]);

const manifestSites = () => {
  const src = readFileSync(join(ROOT, 'dist', 'assets', 'js', 'kit-manifest.js'), 'utf8');
  const sites = parseManifestSites(src);
  assert.ok(
    sites && sites.length > 0,
    'no dist/assets/js/kit-manifest.js — run `npm run build` before `npm run test:unit` (CI order)',
  );
  return sites;
};

test('law 11: the hand rosters cover the manifest with an explicit per-site pending list', () => {
  const sites = manifestSites();
  const cov = classifySiteCoverage({
    manifestSites: sites,
    fenced: handRoster(),
    pending: CONTRAST_PENDING_SITES,
    pendingCap: CONTRAST_PENDING_CAP,
  });
  assert.deepEqual(
    cov.findings,
    [],
    `${cov.findings.length} roster-denominator violation(s):\n` +
      cov.findings.map((f) => `  ✗ ${f}`).join('\n'),
  );
  // The coverage statement is in SITES, and it is non-vacuous.
  assert.ok(cov.total >= 79, `manifest denominator collapsed: ${cov.total}`);
  assert.ok(cov.covered >= 50, `rosters must fence most of the corpus: ${cov.covered}`);
});

test('law 11 teeth: a new site is born outside the fence and a hoarded graduation reddens', () => {
  // (a) UNCOVERED: a site that ships in no roster and no pending list — the
  //     exact hole the finding named ("new sites are born inside budget").
  const sites = manifestSites();
  const withNew = [...sites, 'born-red-newcomer'];
  const cov = classifySiteCoverage({
    manifestSites: withNew,
    fenced: handRoster(),
    pending: CONTRAST_PENDING_SITES,
    pendingCap: CONTRAST_PENDING_CAP,
  });
  assert.ok(
    cov.findings.some((f) => /uncovered: born-red-newcomer/.test(f)),
    `a new site must redden the roster denominator, got: ${cov.findings}`,
  );

  // (b) HOARDING: a site that joined a hand roster but stayed on the pending
  //     list — the list cannot keep excusing a graduated site.
  const hoard = classifySiteCoverage({
    manifestSites: sites,
    fenced: new Set([...handRoster(), 'android-dreams']),
    pending: CONTRAST_PENDING_SITES,
    pendingCap: CONTRAST_PENDING_CAP,
  });
  assert.ok(
    hoard.findings.some((f) => /hoarding: android-dreams/.test(f)),
    `a fenced site still pending must redden, got: ${hoard.findings}`,
  );

  // (c) OVER-CAP: the pending list grew past its pin.
  const grew = classifySiteCoverage({
    manifestSites: sites,
    fenced: handRoster(),
    pending: [...CONTRAST_PENDING_SITES],
    pendingCap: 5,
  });
  assert.ok(
    grew.findings.some((f) => /over-cap:/.test(f)),
    `a grown pending list must redden, got: ${grew.findings}`,
  );
});

/* ─────────────── laws 12-13: the text-utility gate (S-web-036, website-037)
 * finding phlix-website-037 (Low): 15 kits shipped defined-but-unused
 * `.text-*` utility classes whose ratios fail AA — afrofuturism
 * `.text-surface` 1.08:1 (theme.css:89), synthetic-soul `.text-inverse`
 * 1.13:1 (theme.css:95), plus the reviewer roster (egyptian-dusk, nexus-core,
 * marina-breeze, demolition-crew, cybernetic-surge, celtic-twilight,
 * street-mural, pixel-dungeon, mid-century-modern, retro-seventies,
 * storm-chaser, blitzkrieg, prairie-bazaar). Law 5 measures the pairs a
 * shipped page PAINTS; these classes paint nothing yet, so every default-view
 * law was green while the first author to use one got invisible text. The
 * sweep deleted the failing unused utilities and rotated the failing used
 * ones to AA; this law fences the CLASS — selfcheck check 26d runs the same
 * pure rule per site, so a planted failing utility reddens CI. */

test('law 12: every shipped .text-* utility measures against the page background at the kit floor', async () => {
  const slugs = siteSlugsWithCss();
  const failures = [];
  let utilities = 0;
  for (const slug of slugs) {
    let kit = null;
    const kitPath = join(ROOT, 'brand-kits', `${slug}.js`);
    if (existsSync(kitPath)) kit = (await import(pathToFileURL(kitPath).href)).default ?? null;
    failures.push(...textUtilityFindings(kit, slug, SITES));
    // count the utilities the law actually read (non-vacuity denominator)
    const dir = join(SITES, slug, 'css');
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.css')) continue;
      for (const r of topLevelRules(readFileSync(join(dir, f), 'utf8'))) {
        if (/^\s*\.text-[\w-]+\s*$/.test(r.sel) && /\bcolor\s*:/.test(r.body)) utilities += 1;
      }
    }
  }
  // The sweep left ~220 utility definitions in the corpus (measured 251 minus
  // the 28 deleted); a floor well under the shipped set proves the law reads
  // the real vocabulary, not nothing.
  assert.ok(utilities >= 200, `law 12 must sweep the shipped utilities, read ${utilities}`);
  assert.deepEqual(
    failures,
    [],
    `${failures.length} shipped .text-* utility(ies) below the kit's declared floor:\n` +
      failures.map((f) => `  ✗ ${f}`).join('\n'),
  );
});

test('law 13: the utility gate convicts a planted failing class and honours its skips', async () => {
  const root = mkdtempSync(join(tmpdir(), 'px-utils-'));
  try {
    const siteCss = (slug, files) => {
      const dir = join(root, 'sites', slug, 'css');
      mkdirSync(dir, { recursive: true });
      const map = typeof files === 'string' ? { 'base.css': files } : files;
      for (const [name, body] of Object.entries(map)) writeFileSync(join(dir, name), body);
    };
    const base =
      ':root {\n  --color-bg: #080510;\n  --color-text: #f0e6d2;\n}\nbody {\n  color: var(--color-text);\n  background-color: var(--color-bg);\n}\n';

    // (a) CONVICT: the finding's own coordinate shape — afrofuturism
    //     `.text-surface` 1.08:1, a near-background label nobody ships yet.
    siteCss('planted-ghost', base + '.text-surface {\n  color: #150f25;\n}\n');
    const ghost = textUtilityFindings(null, 'planted-ghost', join(root, 'sites'));
    assert.equal(ghost.length, 1, `planted failing utility must convict, got: ${ghost}`);
    assert.match(
      ghost[0],
      /planted-ghost \.text-surface \(base\.css\): #150f25 on #080510 measures 1\.08:1, below the kit's declared 4\.5:1 floor \(phlix-website-037\)/,
    );

    // (b) CASCADE: the same class re-declared legibly in a LATER sheet is
    //     the cascade the browser paints — acquit; the reverse convicts.
    siteCss('planted-cured', {
      'base.css': base + '.text-surface {\n  color: #150f25;\n}\n',
      'theme.css': '.text-surface {\n  color: #c9b458;\n}\n',
    });
    assert.deepEqual(textUtilityFindings(null, 'planted-cured', join(root, 'sites')), []);
    siteCss('planted-rebroken', {
      'base.css': base + '.text-surface {\n  color: #c9b458;\n}\n',
      'theme.css': '.text-surface {\n  color: #150f25;\n}\n',
    });
    assert.equal(
      textUtilityFindings(null, 'planted-rebroken', join(root, 'sites')).length,
      1,
      'a later sheet that walks the utility back below AA must convict',
    );

    // (c) SKIP, not fail: a compound selector is context paint (its surface
    //     is unknowable here) and an rgb() value is unresolvable — the same
    //     documented skips as law 5's pairs.
    siteCss(
      'planted-compound',
      base +
        '.hero .text-surface {\n  color: #150f25;\n}\n.text-rgb {\n  color: rgb(21, 15, 37);\n}\n',
    );
    assert.deepEqual(textUtilityFindings(null, 'planted-compound', join(root, 'sites')), []);

    // (d) FLOOR: the kit's own promise drives the verdict — a 5.85:1 utility
    //     acquits at the AA default and convicts under an AAA promise.
    siteCss('planted-floor', base + '.text-mid {\n  color: #8a8a8a;\n}\n');
    const aa = { accessibility: { minimum_contrast: 'WCAG AA (4.5:1 body).' } };
    const aaa = { accessibility: { minimum_contrast: 'WCAG AAA (7:1) body text.' } };
    assert.deepEqual(textUtilityFindings(aa, 'planted-floor', join(root, 'sites')), []);
    assert.equal(textUtilityFindings(aaa, 'planted-floor', join(root, 'sites')).length, 1);

    // (e) The rule is SEPARATE from contrastPairFindings: law 5's text/link
    //     verdicts are unchanged by a planted utility (check 26 stays check
    //     26; the utility class is check 26d).
    siteCss('planted-separate', base + '.text-surface {\n  color: #150f25;\n}\n');
    assert.deepEqual(contrastPairFindings(null, 'planted-separate', join(root, 'sites')), []);
    assert.equal(textUtilityFindings(null, 'planted-separate', join(root, 'sites')).length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('law 14: every stamped ::placeholder AA claim clears 4.5:1 with its own opacity applied', () => {
  // Non-vacuity: the S-web-036 sweep stamped 21 `website-037: AA placeholder
  // on #hex` claims corpus-wide; the law must READ them all, not nothing.
  let stamped = 0;
  for (const slug of siteSlugsWithCss()) {
    const dir = join(SITES, slug, 'css');
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.css')) continue;
      for (const r of topLevelRules(readFileSync(join(dir, f), 'utf8'), { keepComments: true })) {
        if (r.sel.includes('::placeholder') && /website-037:\s*AA placeholder on/.test(r.body)) {
          stamped += 1;
        }
      }
    }
  }
  assert.ok(stamped >= 21, `law 14 must sweep the stamped placeholder claims, read ${stamped}`);
  const failures = [];
  for (const slug of siteSlugsWithCss()) {
    failures.push(...placeholderClaimFindings(slug, SITES));
  }
  assert.deepEqual(
    failures,
    [],
    `${failures.length} ::placeholder rule(s) whose AA claim fails after its own opacity:\n` +
      failures.map((f) => `  ✗ ${f}`).join('\n'),
  );
});

test('law 14 teeth: an opacity that collapses the stamped claim convicts, honest shapes acquit', () => {
  const root = mkdtempSync(join(tmpdir(), 'px-place-'));
  try {
    const siteCss = (slug, body) => {
      const dir = join(root, 'sites', slug, 'css');
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, 'components.css'),
        ':root {\n  --color-bg: #0a0a0a;\n}\nbody {\n  background-color: var(--color-bg);\n}\n' +
          body,
      );
    };
    // (a) CONVICT: the r1 shape — the literal clears 4.59:1 raw, but the
    //     same-block opacity blends it toward the surface and the claim dies.
    siteCss(
      'planted-blended',
      '.form-input::placeholder {\n  color: #597da1; /* website-037: AA placeholder on #0a0a0a */\n  opacity: 0.6;\n}\n',
    );
    const blended = placeholderClaimFindings('planted-blended', join(root, 'sites'));
    assert.equal(blended.length, 1, `opacity-collapsed claim must convict, got: ${blended}`);
    assert.match(blended[0], /paints #394f65 and measures 2\.34:1 \(raw 4\.59:1\)/);

    // (b) ACQUIT: the r1 cure — opacity 1 paints the literal, raw == effective.
    siteCss(
      'planted-solid',
      '.form-input::placeholder {\n  color: #597da1; /* website-037: AA placeholder on #0a0a0a */\n  opacity: 1;\n}\n',
    );
    assert.deepEqual(placeholderClaimFindings('planted-solid', join(root, 'sites')), []);

    // (c) ACQUIT: no opacity at all (the 12 honest rotations).
    siteCss(
      'planted-bare',
      '.form-input::placeholder {\n  color: #597da1; /* website-037: AA placeholder on #0a0a0a */\n}\n',
    );
    assert.deepEqual(placeholderClaimFindings('planted-bare', join(root, 'sites')), []);

    // (d) NOT THE SUBJECT: a placeholder rule with no stamped claim (the law
    //     measures claims, it does not invent them).
    siteCss(
      'planted-uncalled',
      '.form-input::placeholder {\n  color: #101010;\n  opacity: 0.3;\n}\n',
    );
    assert.deepEqual(placeholderClaimFindings('planted-uncalled', join(root, 'sites')), []);

    // (e) SKIP, not fail: an rgb() value is unresolvable — the documented skip
    //     shared with law 12.
    siteCss(
      'planted-rgb',
      '.form-input::placeholder {\n  color: rgb(89, 125, 161); /* website-037: AA placeholder on #0a0a0a */\n  opacity: 0.6;\n}\n',
    );
    assert.deepEqual(placeholderClaimFindings('planted-rgb', join(root, 'sites')), []);

    // (f) The claim's OWN surface drives the verdict, not the page background:
    //     a light placeholder stamped against a light surface convicts even on
    //     a dark-bodied kit (apex-predator's #0a0a0a vs the claim's #3d4449).
    siteCss(
      'planted-surface',
      '.form-input::placeholder {\n  color: #aab2b5; /* website-037: AA placeholder on #3d4449 */\n  opacity: 0.6;\n}\n',
    );
    const wrongSurface = placeholderClaimFindings('planted-surface', join(root, 'sites'));
    assert.equal(wrongSurface.length, 1, `claim surface must drive the verdict: ${wrongSurface}`);
    assert.match(wrongSurface[0], /#aab2b5 on #3d4449 at opacity 0\.6/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
