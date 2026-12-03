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
// loaded first by every page, so the kit values are literally on the page. The
// hand-authored :root stays the override layer — it comes after tokens.css
// where the page links it first, and its values agree with the kit's anyway
// while the -05 fence stays green.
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
//                                injectKitTokensLinks + checkTokensLinks on the
//                                FINAL dist bytes;
//   test/brand-kit-load.test.mjs checkTokensMirror against the committed tree —
//                                a tampered, stale, or uncommitted generated
//                                file reddens `npm run test:unit` there.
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
  const body = renderTokensCss(slug, kitTokenEntries(kit, slug, handTokens));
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
    for (const decl of block[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      if (!map.has(decl[1])) map.set(decl[1], decl[2].trim());
    }
  }
  return map;
}

/**
 * The mirror assertion: for every entry whose site carries a hand-authored css/
 * tree, sites/<slug>/css/tokens.css must declare EXACTLY the kit's token list —
 * each expected var with the kit's normalized hex, and nothing else.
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
    const expected = kitTokenEntries(kit, slug, handTokens);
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
      } else if (normalizeHex(have) !== normalizeHex(e.value)) {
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

/** A tokens.css reference on a page, with or without the fingerprint suffix. */
function linksTokens(html) {
  return /href="css\/tokens\.css(?:\?v=[0-9a-f]{8})?"/.test(html);
}

/**
 * The build's eighth transformation: reference css/tokens.css from every
 * emitted kit page. Inserted BEFORE the page's first hand-authored stylesheet
 * link (hand layer stays the cascade winner even on a future divergence), and
 * before fingerprinting runs, so the new ref gets ?v= stamped like every other
 * CSS link on the page. Pages with no stylesheet link at all (404 shims,
 * fixture stubs) take the </head> fallback; a page with no <head> would be a
 * layout law breach and throws.
 *
 * Returns {pages, injected, alreadyLinked, siteDirs} — the counts the summary
 * line prints and the site list the link check below consumes.
 */
export function injectKitTokensLinks(distDir) {
  // siteDirs is the SUBJECT list of the link contract downstream, and the
  // contract is exactly "every site the emitter produced a file for must load
  // it". A site without a css/ tree is the -05 fence's declared skip class
  // (emitKitTokensCss returns 'skipped', no file exists): it must appear in
  // neither injection nor the contract — a built site whose CSS tree is absent
  // (a fixture shape kit-css-agreement.test.mjs pins on purpose) must stay
  // green, so the filter runs here, not just as a per-page guard.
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
  const report = { pages: 0, injected: 0, alreadyLinked: 0, siteDirs };
  const TAG = (indent) => `${indent}<link rel="stylesheet" href="css/${TOKENS_FILE}">\n`;
  for (const slug of siteDirs) {
    // A site with no generated layer (the no-css-tree class emitKitTokensCss
    // reports as 'skipped') must not receive a dead link, and its pages are
    // not the link contract's subject — absence of a css/ tree is the -05
    // fence's declared skip class, not a violation.
    if (!existsSync(join(distDir, slug, 'css', TOKENS_FILE))) continue;
    for (const file of readdirSync(join(distDir, slug)).filter((n) => n.endsWith('.html')).sort()) {
      const path = join(distDir, slug, file);
      const html = readFileSync(path, 'utf8');
      report.pages += 1;
      if (linksTokens(html)) {
        report.alreadyLinked += 1;
        continue;
      }
      let out;
      const firstLink = /\b<base href="[^"]*">(?:\s|\n)*/i.exec(html);
      if (html.includes('<base href=') && !firstLink) {
        // A <base> rewrites every relative href on the page; an injected
        // css/tokens.css would resolve against the base, not the site. A page
        // like this must carry the link by hand (right after <base>); the
        // link check downstream enforces that it actually does.
        continue;
      }
      const sheet = /[ \t]*<link\b[^>]*rel=["']stylesheet["'][^>]*>/i.exec(html);
      if (sheet) {
        const indent = /^[ \t]*(?=<link\b)/.exec(html.slice(sheet.index))?.[0] ?? '';
        out = html.slice(0, sheet.index) + TAG(indent) + html.slice(sheet.index);
      } else {
        const close = html.lastIndexOf('</head>');
        if (close === -1) {
          throw new Error(
            `build: sites/${slug}/${file} has no stylesheet link and no </head> — cannot carry css/${TOKENS_FILE}`,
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
 * under it must reference it (bare or ?v= stamped). linkcheck:internal would
 * catch a DEAD ref over HTTP but not a MISSING one, and the S253-style
 * byte-equality CI gates demand this build be deterministic — so the contract
 * fails the build, loudly, naming each offender. A <base>-bearing page (see
 * injectKitTokensLinks) must have been hand-linked for this to pass.
 */
export function checkTokensLinks(distDir, siteDirs) {
  const misses = [];
  for (const slug of siteDirs) {
    const dir = join(distDir, slug);
    if (!existsSync(join(dir, `css/${TOKENS_FILE}`))) misses.push(`${slug}: css/${TOKENS_FILE} not in dist/`);
    for (const file of readdirSync(dir).filter((n) => n.endsWith('.html')).sort()) {
      if (!linksTokens(readFileSync(join(dir, file), 'utf8'))) {
        misses.push(`${slug}/${file}: no css/${TOKENS_FILE} reference`);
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
