#!/usr/bin/env node
/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// check-meta.mjs — per-page SEO/social meta-correctness test (Step Q5).
//
//   node tools/check-meta.mjs
//
// FAILS (exit 1) on the pre-fix tree (proving it catches B1/B2/B3); PASSES after
// tools/fix-meta.mjs has run. Wired into `npm run meta` and `npm test`.
//
// For every sites/<slug>/<page>.html it asserts:
//   1. exactly one  <link rel="canonical">, og:url, og:image, twitter:image
//   2. canonical === og:url
//   3. both absolute, start with  <site.url>/<slug>/  and end with the correct
//      page ('' for index.html else '<page>.html')
//   4. NO two distinct files share a canonical URL  (B1 collision detector)
//   5. og:image / twitter:image absolute and end with .png  (not .svg/relative)
//   6. twitter:card === summary_large_image
//   7. NO two distinct files share an effective <title>      (S-website-10)
//   8. NO two different kit dirs share an effective description (same-kit
//      repetition is the declared per-page-type allowance: one kit, one brand
//      line — finding phlix-website-009 measured a ~550-page clone family)
//   9. NO two different kit dirs share effective keywords, except the declared
//      allowlist: the shared product-keywords SSOT join from content.json
//  10. footer year currency (S-website-11): every (©|&copy;) hard-coded year —
//      a range counts by its END year — must be >= the run year. The build
//      token {{YEAR}} (tools/build.mjs expandYearTokens) never matches the
//      digit pattern, so token-bearing footers pass and only rotting literals
//      fail: the gate that stops 2024 footers shipping again in 2027.
//  11. description length (finding phlix-website-016): no effective
//      description may exceed the 160-char SERP window (MAX_DESCRIPTION_LEN,
//      the same constant tools/meta-derive.mjs caps against — one SSOT, so
//      gate and artifact cannot drift). The derived clone families are capped
//      by the predicate itself; this rule convicts anything that still ships
//      over the line.
//
// "Effective" means post-derivation: rules 7-9 pass every value through the
// SAME predicates tools/build.mjs applies when it copies sites/ into dist/
// (tools/meta-derive.mjs). CI runs `npm run meta` BEFORE `npm run build`, so a
// gate that read raw source bytes would judge strings that never ship; sharing
// the predicates keeps gate and artifact exact by construction.
//
// Scope note — sites/<slug>/404.html is deliberately NOT exempt from any rule.
// It is `noindex` and is only ever reached through the root 404 shim, but
// new_site.md §2A requires it to carry canonical/og:url under the *normal* rule
// (<site.url>/<slug>/404.html). Rule 3 already derives exactly that (the
// index.html special-case is the only branch), and rule 4 cannot false-positive
// on it because that URL is unique per slug just like every other page. So the
// generic rules cover it correctly and no carve-out is needed. (gen-sitemap.mjs
// excludes 404.html from the sitemap; that is a separate, unrelated rule.)
//
// Parsing: focused regex over the in-tree HTML (no new runtime dependency).

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globSync } from 'glob';
import {
  collectKeywordDuplicates,
  deriveDescription,
  deriveKeywords,
  deriveTitle,
  extractPageMeta,
  loadSiteNames,
  MAX_DESCRIPTION_LEN,
  normalizeMeta,
} from './meta-derive.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The hand-authored brand-kit sites. (Was `variants/` until that directory was
// removed on 2026-06-30 and replaced by sites/<slug>/.)
const SITES = join(ROOT, 'sites');

const content = JSON.parse(readFileSync(join(ROOT, 'shared', 'content.json'), 'utf8'));
const SITE_URL = String(content.site.url).replace(/\/+$/, '');

// Rules 7-9 identity inputs, read the same way tools/build.mjs reads them.
const NAMES = await loadSiteNames({ sitesDir: SITES, kitsDir: join(ROOT, 'brand-kits') });
const DUPLICATE_KEYWORD_KEYS = collectKeywordDuplicates({
  sitesDir: SITES,
  names: NAMES,
  ssotKeywords: content.meta.keywords,
});
// Declared allowlist (rule 9): the product-keywords SSOT join is shared
// corpus-wide by design; deriveKeywords() leaves it untouched, so the gate must
// too. Title/description allowlists are empty — derivation measured zero
// residual duplicates for both.
const SSOT_KEYWORD_KEY = normalizeMeta(content.meta.keywords.join(', '));

// Rule 10 (S-website-11): the year the gate RUNS in is the currency bar — a
// hard-coded footer year below it is a page telling visitors the site stopped
// shipping. Checked against SOURCES (CI runs this gate before `npm run build`),
// exactly like rules 1-6; the dist side is the build's own zero-residue law.
const CURRENT_YEAR = new Date().getFullYear();

/** All elements matching a regex, with their `content`/`href` attribute value extracted. */
function findAll(html, elementRe, attr) {
  const out = [];
  const re = new RegExp(elementRe.source, 'gis');
  let m;
  while ((m = re.exec(html)) !== null) {
    const el = m[0];
    const am = el.match(new RegExp(`\\b${attr}=("|')([^"']*)\\1`, 'i'));
    out.push(am ? am[2] : null);
  }
  return out;
}

const errors = [];
const canonicalOwners = new Map(); // canonical URL -> first file that claimed it
const titleOwners = new Map(); // effective normalized <title> -> first file (rule 7)
const descriptionOwners = new Map(); // effective normalized description -> first slug (rule 8)
const keywordOwners = new Map(); // effective normalized keywords -> first slug (rule 9)

const files = globSync('*/*.html', { cwd: SITES }).sort();
if (files.length === 0) {
  console.error('[check-meta] no sites/*/*.html files found');
  process.exit(1);
}

for (const rel of files) {
  const [slug, file] = rel.split('/');
  const html = readFileSync(join(SITES, rel), 'utf8');
  const fail = (msg) => errors.push(`${rel}: ${msg}`);

  const canonicals = findAll(html, /<link\b[^>]*\brel=("|')canonical\1[^>]*>/, 'href');
  const ogUrls = findAll(html, /<meta\b[^>]*\bproperty=("|')og:url\1[^>]*>/, 'content');
  const ogImages = findAll(html, /<meta\b[^>]*\bproperty=("|')og:image\1[^>]*>/, 'content');
  const twImages = findAll(html, /<meta\b[^>]*\bname=("|')twitter:image\1[^>]*>/, 'content');
  const twCards = findAll(html, /<meta\b[^>]*\bname=("|')twitter:card\1[^>]*>/, 'content');

  // (1) exactly one of each
  if (canonicals.length !== 1) fail(`expected 1 canonical, found ${canonicals.length}`);
  if (ogUrls.length !== 1) fail(`expected 1 og:url, found ${ogUrls.length}`);
  if (ogImages.length !== 1) fail(`expected 1 og:image, found ${ogImages.length}`);
  if (twImages.length !== 1) fail(`expected 1 twitter:image, found ${twImages.length}`);
  if (twCards.length !== 1) fail(`expected 1 twitter:card, found ${twCards.length}`);

  const canonical = canonicals[0];
  const ogUrl = ogUrls[0];
  const ogImage = ogImages[0];
  const twImage = twImages[0];
  const twCard = twCards[0];

  // expected values
  const base = `${SITE_URL}/${slug}/`;
  const expectedCanonical = file === 'index.html' ? base : `${base}${file}`;
  const expectedImage = `${base}img/og.png`;

  // (2) canonical === og:url
  if (canonical != null && ogUrl != null && canonical !== ogUrl) {
    fail(`canonical (${canonical}) !== og:url (${ogUrl})`);
  }

  // (3) canonical absolute + correct slug segment + correct page
  if (canonical != null && canonical !== expectedCanonical) {
    fail(`canonical "${canonical}" !== expected "${expectedCanonical}"`);
  }
  if (ogUrl != null && ogUrl !== expectedCanonical) {
    fail(`og:url "${ogUrl}" !== expected "${expectedCanonical}"`);
  }

  // (4) collision detector
  if (canonical != null) {
    if (canonicalOwners.has(canonical)) {
      fail(`canonical "${canonical}" collides with ${canonicalOwners.get(canonical)}`);
    } else {
      canonicalOwners.set(canonical, rel);
    }
  }

  // (5) og/twitter image absolute + .png
  for (const [label, val] of [
    ['og:image', ogImage],
    ['twitter:image', twImage],
  ]) {
    if (val == null) continue;
    if (!/^https?:\/\//i.test(val)) fail(`${label} "${val}" is not absolute`);
    if (!/\.png$/i.test(val)) fail(`${label} "${val}" does not end with .png`);
    if (val !== expectedImage) fail(`${label} "${val}" !== expected "${expectedImage}"`);
  }

  // (6) twitter:card
  if (twCard != null && twCard !== 'summary_large_image') {
    fail(`twitter:card "${twCard}" !== "summary_large_image"`);
  }

  // (7-9) corpus uniqueness over the EFFECTIVE (post-derivation) values — the
  // strings that actually ship once tools/build.mjs has run its fifth
  // transformation (S-website-10; findings phlix-website-009/-024).
  const ident = NAMES.get(slug) ?? { name: slug, tagline: '' };
  const page = extractPageMeta(html);
  const effTitle = deriveTitle({
    title: page.title,
    file,
    name: ident.name,
    tagline: ident.tagline,
  });
  const effDescription = deriveDescription({
    description: page.description,
    file,
    name: ident.name,
    tagline: ident.tagline,
    ssot: content.meta.description,
  });
  const effKeywords = deriveKeywords({
    keywords: page.keywords,
    name: ident.name,
    duplicateKeys: DUPLICATE_KEYWORD_KEYS,
    ssotKeywords: content.meta.keywords,
  });

  if (effTitle != null) {
    const key = normalizeMeta(effTitle);
    const owner = titleOwners.get(key);
    if (owner !== undefined) {
      fail(`title "${effTitle}" duplicates ${owner} (S-website-10 rule 7)`);
    } else {
      titleOwners.set(key, rel);
    }
  }
  if (effDescription != null) {
    const key = normalizeMeta(effDescription);
    const owner = descriptionOwners.get(key);
    if (owner !== undefined && owner !== slug) {
      fail(
        `description "${effDescription}" shared across kits "${owner}" and "${slug}" (S-website-10 rule 8)`,
      );
    } else if (owner === undefined) {
      descriptionOwners.set(key, slug);
    }
  }
  if (effKeywords != null) {
    const key = normalizeMeta(effKeywords);
    if (key !== SSOT_KEYWORD_KEY) {
      const owner = keywordOwners.get(key);
      if (owner !== undefined && owner !== slug) {
        fail(
          `keywords "${effKeywords}" shared across kits "${owner}" and "${slug}" (S-website-10 rule 9)`,
        );
      } else if (owner === undefined) {
        keywordOwners.set(key, slug);
      }
    }
  }

  // (10) footer year currency (S-website-11): ©/&copy; followed by a literal
  // year — a range counts by its END year. `{{YEAR}}` starts with a brace, so
  // the build token never matches this pattern; only rotting literals fail.
  for (const m of html.matchAll(/(?:©|&copy;)\s*(\d{4})(?:\s*[–—-]\s*(\d{4}))?/g)) {
    const last = Number(m[2] ?? m[1]);
    if (last < CURRENT_YEAR) {
      fail(
        `footer year ${m[1]}${m[2] ? `-${m[2]}` : ''} is stale for run year ` +
          `${CURRENT_YEAR} (S-website-11 rule 10) — replace the literal with the ` +
          `{{YEAR}} build token, or bump it to the current year`,
      );
    }
  }

  // (11) description length (finding phlix-website-016): the EFFECTIVE value —
  // what actually ships after derivation — must fit the 160-char SERP window.
  // The cap constant is the one tools/meta-derive.mjs caps against, so a page
  // only fails here if the predicate itself could not bring it under.
  if (effDescription != null && effDescription.length > MAX_DESCRIPTION_LEN) {
    fail(
      `description is ${effDescription.length} chars, over the ${MAX_DESCRIPTION_LEN}-char ` +
        `SERP cap (phlix-website-016 rule 11): "${effDescription}"`,
    );
  }
}

if (errors.length) {
  console.error(`[check-meta] FAIL — ${errors.length} problem(s) across ${files.length} file(s):`);
  for (const e of errors.slice(0, 200)) console.error(`  ✗ ${e}`);
  if (errors.length > 200) console.error(`  … and ${errors.length - 200} more`);
  process.exit(1);
}

console.log(
  `[check-meta] OK — ${files.length} html file(s) have correct per-page meta ` +
    `+ corpus uniqueness (${titleOwners.size} distinct titles, ` +
    `${descriptionOwners.size} distinct kit descriptions, ` +
    `${keywordOwners.size} distinct kit keyword sets + shared SSOT allowlist) ` +
    `+ footer-year currency vs ${CURRENT_YEAR} (S-website-11 rule 10) ` +
    `+ description length cap ${MAX_DESCRIPTION_LEN} (phlix-website-016 rule 11)`,
);
