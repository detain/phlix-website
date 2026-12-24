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

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { kitAccent } from '../tools/kit-schema.mjs';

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
