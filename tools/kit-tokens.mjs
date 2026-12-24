// Emit sites/<slug>/css/tokens.css from the brand kit — the shared token module
// finding phlix-website-053 said this repo never had (S-website-06).
//
// The 79 shipped sites each re-declare their whole :root palette by hand in
// base.css/theme.css; brand-kits/<slug>.js is a second hand-declared copy of
// the same values, and nothing mechanically links the two — that is exactly how
// S-website-005's 20 diverged kits were able to exist. The S-website-05 fence
// (tools/kit-css-agreement.mjs) closes the loop by REDETECTING divergence; this
// module closes it by removing the second copy as a source of truth: the build
// now EMITS sites/<slug>/css/tokens.css from the kit, committed and generated,
// inlined into every page ahead of its first hand-authored stylesheet, so the
// kit values are literally on the page — without the extra request. S-web-013
// (finding phlix-website-014) retired the LINK form: the file is 122–401B and
// pages were paying a fifth blocking stylesheet fetch for it. The hand-authored
// :root stays the override layer — the inline block rides exactly where the
// link used to sit, ahead of the hand layer, and the values agree with the
// kit's anyway while the -05 fence stays green.
//
// The honest scope note: emitting cannot repair a site whose hand layer uses
// token names this module does not recognize (--tf-* style dialects, renamed
// variables) — those pages keep overriding by hand as they always did. What
// emission DOES do is make every kit value appear in the page source next to
// the hand declaration, and give the mirror test one canonical file per site to
// compare against. Extending the alias table in tools/kit-css-agreement.mjs is
// the single place that widens both fences' name coverage together.
//
// WHO CALLS WHAT:
//   tools/build.mjs              emitKitTokensCss per built kit (before the site
//                                is copied to dist/, so the file rides the same
//                                copy+minify path as hand CSS), then
//                                inlineKitTokens + checkTokensLinks on the
//                                FINAL dist bytes;
//   test/brand-kit-load.test.mjs checkTokensMirror against the committed tree —
//                                a tampered, stale, or uncommitted generated
//                                file reddens `npm run test:unit` there.
//
// S-web-007 (finding phlix-website-008) added the SPACING leg: a kit's declared
// spacing_scale is now shipped too — each step v emits `--space-{v/4}: vpx`,
// the corpus's own 4px-base naming law (16px -> --space-4) — so the 27 distinct
// hand-shipped --space-* maps collapse under one canonical emitted map per kit
// (the hand layer stays the override layer exactly as it does for colors). The
// kit-vs-shipped agreement fence for that leg is spacingAgreementFindings(),
// wired into tools/selfcheck.mjs check 24.
//
// Token-name resolution follows tools/kit-css-agreement.mjs's single alias SSOT
// (colorVarCandidates), and the hex normalization/shortening matches both that
// fence and the stylelint gate this file's output must survive:
// color-hex-length 'short' is enforced on sites/**/*.css.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { COLOR_ORDER, kitColorSource } from './kit-schema.mjs';
import { EXEMPTIONS, TOKENS_FILE, colorVarCandidates, cssRootTokens, normalizeHex } from './kit-css-agreement.mjs';

/** The kit value as a raw hex string, or null when the entry is not a color. */
function rawHex(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return value.hex ?? null;
  return null;
}

/**
 * Collapse a 6-digit hex whose channels are doubled pairs to its 3-digit form
 * (#ff0000 -> #f00) — stylelint's color-hex-length rule demands it, and every
 * consumer here compares via normalizeHex, which re-expands, so the shortened
 * spelling is value-identical everywhere it is read.
 */
function shorten(hex) {
  const m = /^#(.)\1(.)\2(.)\3$/.exec(hex);
  return m ? `#${m[1]}${m[2]}${m[3]}` : hex;
}

/* ── spacing leg (S-web-007, finding phlix-website-008) ─────────────────── */

// The corpus's own spacing-token naming law: a step of v px ships as
// `--space-{v/4}` — 4px is --space-1, 16px is --space-4, 96px is --space-24
// (afrofuturism's hand layer is the reference spelling; brand_kit_schema.js
// documents spacing_scale as the px ladder). A 2px step therefore names
// --space-0.5: dots are legal in custom-property names, stylelint's
// custom-property-pattern is off, and prettier accepts the declaration —
// probed before this law was written down.
const SPACING_BASE = 4;

/** The token name a px step ships under. */
export function spacingVarName(stepPx) {
  return `--space-${stepPx / SPACING_BASE}`;
}

/**
 * Normalize a literal CSS length to its px number at the 16px root font the
 * corpus's own rem spacing assumes (0.25rem = 4px = --space-1), or null when
 * the value is not a comparable literal length (var-chain, calc(), keyword).
 * The null case is the colors fence's 'chains are CSS-side business' skip
 * transposed to lengths: only a literal px/rem on the hand side is a fact.
 */
export function normalizeSpacingPx(value) {
  if (typeof value !== 'string') return null;
  const t = value.trim().toLowerCase();
  let m = /^(-?[\d.]+)px$/.exec(t);
  if (m) return parseFloat(m[1]);
  m = /^(-?[\d.]+)rem$/.exec(t);
  if (m) return parseFloat(m[1]) * 16;
  m = /^(-?[\d.]+)$/.exec(t);
  if (m && parseFloat(m[1]) === 0) return 0; // unitless zero: length-agnostic
  return null;
}

// Sites whose hand layer names --space-* tokens by a law OTHER than value/4 —
// sequential index (android-dreams' --space-5: 24px, terraform's --space-7:
// 3rem) or a named scale (stellar-command's --space-xs/--space-section). The
// colors fence's equivalent is a role with no candidate var name: absence is
// silence, not licence — and here it is absence of a SHARED vocabulary, since
// no px ladder can name both an index and a value. The agreement fence stays
// mute on these slugs; the emitter still shadow-skips every name the hand
// layer owns with a different value (spacingTokenEntries), so a dialect site
// never grows a generated declaration that contradicts what it renders.
// Adding a slug here is a documented admission that the site ships a second
// naming dialect; curing one means deleting the line and reconciling CSS.
// stellar-command is on it for the named-scale shape (--space-xs/--space-md:
// no value/4 name exists to compare, and emitting the full numeric ladder
// would ship a set of dead tokens beside the vocabulary the page consumes).
export const SPACING_DIALECTS = new Set([
  'android-dreams',
  'dyson-sphere',
  'midnight-breakout',
  'neural-link',
  'obsidian-pulse',
  'pixel-dungeon',
  'soundwave-studio',
  'stellar-command',
  'terraform',
]);

/**
 * The kit's declared spacing_scale as [{role, varName, value}] entries, in
 * ladder order, under the value/4 naming law. handTokens decides the
 * SHADOW-SKIP: a name the hand layer already owns with a different literal
 * value is the hand's — emitting the kit value under it would mint the
 * shadow-divergence this module's color leg refuses to mint (see the
 * SHADOW-SKIP note in kitTokenEntries). A hand value that is not a literal
 * length is skipped for the same reason the colors leg skips var-chains.
 * Absent names emit normally: the generated layer joins the cascade.
 */
export function spacingTokenEntries(kit, slug, handTokens = null) {
  const scale = kit?.spacing_scale;
  if (!Array.isArray(scale)) return [];
  // A dialect site's spacing truth is its hand layer's own vocabulary: the
  // kit ladder cannot be named in it, so the emitter stays silent rather than
  // shipping a half-shadow-skipped hybrid (or a full set of dead numeric
  // tokens, for the named-scale shape). The mirror expects the same silence.
  if (SPACING_DIALECTS.has(slug)) return [];
  const entries = [];
  const seen = new Set();
  for (const step of scale) {
    if (typeof step !== 'number' || !Number.isFinite(step) || step <= 0) {
      throw new Error(
        `kit-tokens: ${slug}: spacing_scale step ${JSON.stringify(step)} is not a positive px number — ` +
          `the emitter names tokens value/${SPACING_BASE} and cannot mirror a non-px step`,
      );
    }
    const varName = spacingVarName(step);
    if (seen.has(varName)) {
      throw new Error(
        `kit-tokens: ${slug}: spacing_scale steps ${JSON.stringify(scale)} collide at ${varName} — ` +
          `a ladder may not list two steps that name the same token`,
      );
    }
    seen.add(varName);
    if (handTokens) {
      const have = handTokens.get(varName);
      if (have !== undefined) {
        const px = normalizeSpacingPx(have);
        if (px === null || px !== step) continue; // hand owns this name with other bytes
      }
    }
    entries.push({ role: `spacing:${step}`, varName, value: `${step}px` });
  }
  return entries;
}

/**
 * The agreement fence, colors-fence idiom (kit role → candidate shipped var;
 * literal-only; absence is silence): for every declared step, if the site's
 * HAND :root (tokens.css excluded — kit vs kit-generation is vacuous) ships
 * the value/4 name as a literal length, it must equal the declared step.
 * A disagreement is drift unless the slug is a declared SPACING_DIALECT, and
 * a kit that declares no spacing_scale at all is itself a finding — after
 * S-web-007 every real kit carries the key or a documented default, and a
 * new kit omitting it is exactly the website-008 disease returning.
 */
export function spacingAgreementFindings(kit, slug, handTokens) {
  if (handTokens === null) return []; // the -05 fence's declared skip class
  const scale = kit?.spacing_scale;
  if (!Array.isArray(scale)) {
    return [
      `kit ${slug} declares no spacing_scale — brand_kit_schema.js documents the key; ` +
        'every kit ships the ladder or a documented default (phlix-website-008)',
    ];
  }
  if (SPACING_DIALECTS.has(slug)) return [];
  const findings = [];
  for (const step of scale) {
    const varName = spacingVarName(step);
    if (!handTokens.has(varName)) continue;
    const raw = handTokens.get(varName);
    const px = normalizeSpacingPx(raw);
    if (px === null) continue; // chain/calc: not a literal length, not a fact
    if (px !== step) {
      findings.push(
        `kit ${slug} spacing_scale declares ${step}px (${varName}) but shipped ${varName} is ${raw}` +
          ` (${px}px) — reconcile the kit or the site's hand layer (phlix-website-008)`,
      );
    }
  }
  return findings;
}

/**
 * The kit's color group as an ordered [{role, varName, value}] token list.
 *
 * Order is canonical — COLOR_ORDER roles first, then any extra roles in their
 * own insertion order — so the emitted file is deterministic regardless of how
 * the kit object was typed. handTokens (the site's hand-authored :root map,
 * which cssRootTokens returns with tokens.css already excluded) decides the
 * spelling of each variable name: a role ships under the first candidate the
 * site actually uses, else the default `--color-<kebab>`.
 *
 * Two roles resolving to one name is a fail-loud collision, never a silent
 * drop: the fix is an alias-table entry or a kit rename, both of which the
 * throw message names.
 */
export function kitTokenEntries(kit, slug, handTokens = null) {
  const group = kitColorSource(kit, slug);
  const keys = Object.keys(group);
  const ordered = [...COLOR_ORDER.filter((role) => keys.includes(role)), ...keys.filter((role) => !COLOR_ORDER.includes(role))];
  const seen = new Map();
  const entries = [];
  for (const role of ordered) {
    const normalized = normalizeHex(rawHex(group[role]));
    if (normalized === null) continue;
    // A registered EXEMPTION (tools/kit-css-agreement.mjs) records that the
    // HAND layer's value for this role is a DELIBERATE divergence the fence
    // tolerates — stellar-command aliases --color-primary to its navy on
    // purpose, and brand-kits/stellar-command.js documents exactly that.
    // Mirroring the kit value under the same name would mint the very
    // shadow-divergence this step exists to cure: readers that resolve by
    // NAME (contrast-token-pairs law 3 chains --color-bg through
    // var(--color-primary)) would nondeterministically pick the kit value
    // over the sanctioned page truth. Exempted roles are never emitted.
    if (EXEMPTIONS[slug] && EXEMPTIONS[slug][role]) continue;
    const candidates = colorVarCandidates(role);
    const varName =
      (handTokens && candidates.find((name) => handTokens.has(name))) || candidates[0];
    const have = handTokens ? handTokens.get(varName) : undefined;
    if (have !== undefined && normalizeHex(have) === null) {
      // SHADOW-SKIP: the hand layer states this token as a var-chain, rgb(),
      // or keyword — a form no kit value can mirror as a literal (the -05
      // fence skips exactly these for the same reason: 'chains are CSS-side
      // business', and alpha cannot survive a flat hex). Declaring the kit's
      // literal here would make the generated layer contradict the
      // hand-authored value it can only shadow, and every reader that
      // resolves by NAME (contrast-token-pairs' merge is one) would then see
      // a value no layer actually ships. holographic-future's surface
      // (rgb(255 255 255 / 0.06) in base.css) is this case, found the day
      // this emitter ran against the full corpus. The role stays honest by
      // staying out: the kit's truth for that slot is the hand declaration.
      continue;
    }
    if (seen.has(varName)) {
      throw new Error(
        `kit-tokens: ${slug}: role "${role}" would write ${varName} already claimed by ` +
          `"${seen.get(varName)}" — add the alias to COLOR_ALIAS in tools/kit-css-agreement.mjs ` +
          `or drop the duplicate role from the kit`,
      );
    }
    seen.set(varName, role);
    entries.push({ role, varName, value: shorten(normalized) });
  }
  return entries;
}

/**
 * Render the committed file's exact bytes: a generator banner that carries the
 * @copyright line selfcheck requires of every site CSS, then one :root block.
 * This shape is pinned prettier-clean (.prettierrc.json: 2-space, LF) and
 * stylelint-clean (short lowercase hex); re-emission is byte-identical.
 */
export function renderTokensCss(slug, entries) {
  const lines = entries.map((e) => `  ${e.varName}: ${e.value};`).join('\n');
  return (
    `/* Generated by tools/build.mjs from brand-kits/${slug}.js - DO NOT EDIT.\n` +
    `   Hand-authored :root stays the override layer.\n` +
    ` * @copyright 2026 Joe Huss <detain@interserver.net>\n` +
    ` */\n:root {\n${lines}\n}\n`
  );
}

/**
 * Emit sites/<slug>/css/tokens.css under sitesDir from the kit. Returns
 * 'created' | 'rewritten' | 'unchanged' so the build can report first-run
 * volume versus steady-state idempotence, or 'skipped' when the site has no
 * css/ tree at all: the emitter JOINS a site's existing stylesheet set, it
 * does not create one. A site without a css tree is the -05 fence's declared
 * skip class (tools/kit-css-agreement.mjs skips it for having no hand layer
 * to compare); growing a generated-only tree there would change what that
 * fence sees. Every built site in the real corpus HAS a css/ directory.
 */
export function emitKitTokensCss(sitesDir, slug, kit) {
  const dir = join(sitesDir, slug, 'css');
  if (!existsSync(dir)) return 'skipped';
  const handTokens = cssRootTokens(slug, sitesDir);
  const body = renderTokensCss(slug, [
    ...kitTokenEntries(kit, slug, handTokens),
    ...spacingTokenEntries(kit, slug, handTokens),
  ]);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, TOKENS_FILE);
  const prev = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (prev !== body) writeFileSync(file, body, 'utf8');
  return prev === null ? 'created' : prev === body ? 'unchanged' : 'rewritten';
}

/**
 * The declared map of sites/<slug>/css/tokens.css (first definition wins, same
 * extraction law as every other :root reader here), or null when the file is
 * absent — the caller treats null as "the build has not run for this site".
 */
export function readTokensDecls(slug, sitesDir) {
  const file = join(sitesDir, slug, 'css', TOKENS_FILE);
  if (!existsSync(file)) return null;
  const src = readFileSync(file, 'utf8');
  const map = new Map();
  for (const block of src.matchAll(/:root\s*\{([\s\S]*?)\n\}/g)) {
    // [\w.-] not [\w-]: the spacing leg can name a token --space-0.5 (a 2px
    // step under the value/4 law), and a reader that could not extract the
    // dotted name would report it missing from a file that declares it.
    for (const decl of block[1].matchAll(/(--[\w.-]+)\s*:\s*([^;]+);/g)) {
      if (!map.has(decl[1])) map.set(decl[1], decl[2].trim());
    }
  }
  return map;
}

/**
 * The mirror assertion: for every entry whose site carries a hand-authored css/
 * tree, sites/<slug>/css/tokens.css must declare EXACTLY the kit's token list —
 * each expected var with the kit's normalized value (hex for the color leg,
 * px for the spacing leg), and nothing else.
 *
 * Both directions bite. A missing/mismatched declaration catches tampering and
 * stale committed bytes; an extra declaration catches a file left behind by a
 * role that no longer ships (the stale-generated-file failure class). Entries
 * whose site has no css/ at all are SKIPPED rather than failed, the same law
 * the -05 fence applies to fixture builds — a site without a token vocabulary
 * is not this fence's subject.
 */
export function checkTokensMirror(entries, sitesDir) {
  const result = { checked: 0, skipped: 0, declared: 0, violations: [] };
  for (const { slug, kit } of entries) {
    const handTokens = cssRootTokens(slug, sitesDir);
    if (handTokens === null) {
      result.skipped += 1;
      continue;
    }
    const expected = [
      ...kitTokenEntries(kit, slug, handTokens),
      ...spacingTokenEntries(kit, slug, handTokens),
    ];
    const decls = readTokensDecls(slug, sitesDir);
    if (decls === null) {
      result.violations.push({
        slug,
        why: `sites/${slug}/css/${TOKENS_FILE} is missing — run \`npm run build\` (the generated base layer is committed)`,
      });
      continue;
    }
    result.checked += 1;
    const byName = new Map(expected.map((e) => [e.varName, e]));
    for (const e of expected) {
      result.declared += 1;
      const have = decls.get(e.varName);
      if (have === undefined) {
        result.violations.push({
          slug,
          varName: e.varName,
          why: `${e.varName} missing from ${TOKENS_FILE}: kit ${slug} role "${e.role}" ships ${e.value}`,
        });
      } else if (
        e.role.startsWith('spacing:')
          ? // The hex normalizer reads "24px" as no-hex on BOTH sides, so a
            // plain normalizeHex compare would pass even a tampered 25px —
            // spacing entries compare as normalized lengths instead.
            normalizeSpacingPx(have) !== normalizeSpacingPx(e.value)
          : normalizeHex(have) !== normalizeHex(e.value)
      ) {
        result.violations.push({
          slug,
          varName: e.varName,
          why: `${e.varName} declares ${have} but kit ${slug} role "${e.role}" says ${e.value}`,
        });
      }
    }
    for (const varName of decls.keys()) {
      if (!byName.has(varName)) {
        result.violations.push({
          slug,
          varName,
          why: `${varName} is declared in ${TOKENS_FILE} but no kit ${slug} role writes it — stale generated file, re-run \`npm run build\``,
        });
      }
    }
  }
  return result;
}

/**
 * The inline token layer's marker. A page carrying `<style data-kit-tokens>`
 * has the kit layer in its bytes (the S-web-013 form); a page carrying only a
 * css/tokens.css link is the disease that form cures.
 */
const TOKENS_INLINE_MARK = 'data-kit-tokens="1"';

function inlinesTokens(html) {
  return /<style\b[^>]*\bdata-kit-tokens\b/.test(html);
}

/**
 * A css/tokens.css stylesheet LINK on a page, bare or fingerprint-stamped,
 * either quote style. This is the fifth blocking request (finding
 * phlix-website-014: a 122-401B file costing a full round-trip ahead of
 * base.css) that S-web-013 retires — it must never survive into shipped
 * bytes, so checkTokensLinks treats its presence as a violation.
 */
function linksTokens(html) {
  return /<link\b[^>]*\bhref=["']css\/tokens\.css(?:\?v=[0-9a-f]{8})?["'][^>]*>/i.test(html);
}

/**
 * The build's eighth transformation: inline each emitted site's generated
 * css/tokens.css into every page under it as a `<style data-kit-tokens="1">`
 * block, placed BEFORE the page's first hand-authored stylesheet link so the
 * hand layer stays the cascade winner even on a future divergence — the exact
 * position the retired LINK form occupied, now carried in the page's own bytes
 * instead of a fifth blocking request. Any pre-existing tokens.css link (a
 * hand-authored page that carried one) is removed first, wherever it sits:
 * the inline block replaces it, the request dies. Pages with no stylesheet
 * link at all take the </head> fallback; a page with no <head> would be a
 * layout law breach and throws.
 *
 * The inlined bytes are the dist file's post-minify contents (the copy+minify
 * stage ran before this transformation), so the page grows by the same 122-401B
 * the request used to fetch — minus the request. style-src ships
 * `'self' 'unsafe-inline'` (tools/csp.mjs), so the block executes by policy,
 * and there is no URL to fingerprint: the content IS the bytes.
 *
 * Returns {pages, injected, alreadyInlined, linksRemoved, siteDirs} — the
 * counts the summary line prints and the site list the link check consumes.
 */
export function inlineKitTokens(distDir) {
  // siteDirs is the SUBJECT list of the link contract downstream, and the
  // contract is exactly "every site the emitter produced a file for must carry
  // its bytes inline". A site without a css/ tree is the -05 fence's declared
  // skip class (emitKitTokensCss returns 'skipped', no file exists): it must
  // appear in neither injection nor the contract — a built site whose CSS tree
  // is absent (a fixture shape kit-css-agreement.test.mjs pins on purpose)
  // must stay green, so the filter runs here, not just as a per-page guard.
  const siteDirs = readdirSync(distDir, { withFileTypes: true })
    .filter(
      (e) =>
        e.isDirectory() &&
        e.name !== 'assets' &&
        existsSync(join(distDir, e.name, 'index.html')) &&
        existsSync(join(distDir, e.name, 'css', TOKENS_FILE)),
    )
    .map((e) => e.name)
    .sort();
  const report = { pages: 0, injected: 0, alreadyInlined: 0, linksRemoved: 0, siteDirs };
  for (const slug of siteDirs) {
    // The inline source is the minified dist copy of the committed generated
    // layer — the same bytes the retired request used to carry. Trailing
    // whitespace goes so the emitted line is exactly `indent + tag + \n`.
    const css = readFileSync(join(distDir, slug, 'css', TOKENS_FILE), 'utf8').replace(/\s+$/, '');
    const TAG = (indent) => `${indent}<style ${TOKENS_INLINE_MARK}>${css}</style>\n`;
    for (const file of readdirSync(join(distDir, slug)).filter((n) => n.endsWith('.html')).sort()) {
      const path = join(distDir, slug, file);
      const orig = readFileSync(path, 'utf8');
      let html = orig;
      report.pages += 1;
      // Retire the blocking form first: a whole-line strip (leading indent and
      // trailing newline included) so removal cannot strand whitespace.
      const stripped = html.replace(
        /[ \t]*<link\b[^>]*\bhref=["']css\/tokens\.css(?:\?v=[0-9a-f]{8})?["'][^>]*>[ \t]*\n?/gi,
        '',
      );
      if (stripped !== html) {
        report.linksRemoved += 1;
        html = stripped;
      }
      if (inlinesTokens(html)) {
        // A page that hand-carries the inline layer (only ever a fixture or a
        // deliberate authoring choice): honour it, never double-inline.
        report.alreadyInlined += 1;
        if (html !== orig) writeFileSync(path, html, 'utf8');
        continue;
      }
      const sheet = /[ \t]*<link\b[^>]*rel=["']stylesheet["'][^>]*>/i.exec(html);
      let out;
      if (sheet) {
        const indent = /^[ \t]*(?=<link\b)/.exec(html.slice(sheet.index))?.[0] ?? '';
        out = html.slice(0, sheet.index) + TAG(indent) + html.slice(sheet.index);
      } else {
        const close = html.lastIndexOf('</head>');
        if (close === -1) {
          throw new Error(
            `build: sites/${slug}/${file} has no stylesheet link and no </head> — cannot carry the ${TOKENS_FILE} layer inline`,
          );
        }
        out = html.slice(0, close) + TAG('  ') + html.slice(close);
      }
      writeFileSync(path, out, 'utf8');
      report.injected += 1;
    }
  }
  return report;
}

/**
 * The link contract, measured on the FINAL dist bytes after fingerprinting:
 * every emitted kit site must carry its generated tokens.css, and every page
 * under it must inline its layer (marker present) while NOT requesting the
 * file as a stylesheet. linkcheck:internal would catch a DEAD ref over HTTP
 * but not a MISSING — or now RESURRECTED — one, and the S253-style
 * byte-equality CI gates demand this build be deterministic — so a page that
 * quietly lost its inline block, or kept a hand-authored tokens.css link,
 * fails the build here, loudly, naming each offender.
 */
export function checkTokensLinks(distDir, siteDirs) {
  const misses = [];
  for (const slug of siteDirs) {
    const dir = join(distDir, slug);
    if (!existsSync(join(dir, `css/${TOKENS_FILE}`))) misses.push(`${slug}: css/${TOKENS_FILE} not in dist/`);
    for (const file of readdirSync(dir).filter((n) => n.endsWith('.html')).sort()) {
      const html = readFileSync(join(dir, file), 'utf8');
      if (linksTokens(html)) {
        misses.push(`${slug}/${file}: still requests css/${TOKENS_FILE} as a blocking stylesheet (S-web-013 inlines it)`);
      } else if (!inlinesTokens(html)) {
        misses.push(`${slug}/${file}: no inline ${TOKENS_FILE} layer`);
      }
    }
  }
  if (misses.length > 0) {
    throw new Error(
      `build: kit token link check failed — ${misses.length} missing:\n` +
        misses.map((m) => `  ✗ ${m}`).join('\n'),
    );
  }
}
