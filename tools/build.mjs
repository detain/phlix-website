#!/usr/bin/env node
/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// Static build: for every brand kit in brand-kits/*.js, copy its hand-authored
// site (sites/<slug>/) into dist/<slug>/. Authoring artifacts are dropped; the
// pages themselves receive exactly ten transformations — kit token <link>
// injection (S-website-06), CSP <meta>
// injection, CSS minification, JSON-LD Organization normalization,
// ?v=<sha8> fingerprinting of same-tree CSS/JS references, per-kit
// <title>/description/keywords derivation (tools/meta-derive.mjs; findings
// phlix-website-009 + phlix-website-024, step S-website-10), build-time
// `{{YEAR}}` substitution in emitted HTML (finding phlix-website-011, step
// S-website-11), the root landing's canonical/og/twitter ceremony stamp
// (finding phlix-website-010, step S-website-11), the corpus-wide
// og:locale/og:site_name/twitter:site top-off (finding phlix-website-029,
// step S-web-028), and the per-kit hero-face `rel="preload" as="font"` stamp
// (finding phlix-website-013, step S-web-012) — and nothing else.
// The build also generates the root dist/index.html gallery,
// 404.html, robots.txt, sitemap.xml and assets/js/kit-manifest.js; the gallery
// marks which kits have an authored site and which are still awaiting one.
//
// The gallery is the hand-authored root index.html. dist/ is the GitHub Pages
// publish root (GH Pages has no directory listing), so we emit the real list
// of brand kits — including whether each has a built site — as a manifest FILE
// (script-src 'self' since R-WEBSITE-06); the page renders its cards from that
// data with root-relative (./<slug>/) links.

import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE_URL, buildSitemap, robotsTxt, sitemapUrls } from './gen-sitemap.mjs';
import { CSP_META_TAG } from './csp.mjs';
import { kitAccent, kitColors, kitDisplayName } from './kit-schema.mjs';
import { chipTextColor } from './legibility.mjs';
import { checkCorpusAgreement } from './kit-css-agreement.mjs';
import { emitKitTokensCss, inlineKitTokens, checkTokensLinks } from './kit-tokens.mjs';
import {
  collectKeywordDuplicates,
  deriveSiteMeta,
  extractPageMeta,
  loadSiteNames,
  normalizeMeta,
} from './meta-derive.mjs';

/**
 * CSS minifier - removes comments, collapses whitespace, optimizes - but is
 * STRING-AWARE (finding phlix-website-006).
 *
 * The original ran its whitespace rules across the WHOLE stylesheet, quoted
 * content included: `content: 'Cogsworth: '` minified down to
 * `content:'Cogsworth:'`, silently deleting a visible trailing space from
 * user-facing mascot labels (copper-steampunk components.css:748,
 * pixel-dungeon components.css:715, among others). A CSS string's bytes are
 * *content*, not formatting, and must survive the minifier byte-exact; the
 * same hazard covers quoted data URIs whose internal commas, colons and runs
 * of spaces are payload (SVG viewBox/path data).
 *
 * One scan splits the input into three kinds of segment:
 *   * comments (slash-star through star-slash) are dropped IN THE SCAN, not
 *     as a raw regex pre-pass: pre-passing comment removal would eat the
 *     slash-star inside a quoted data URI, while pre-passing string capture
 *     would let a prose apostrophe in a comment ("don't") open a fake string
 *     - so comment removal and string capture must interleave
 *     left-to-right in a single pass;
 *   * quoted strings (single or double, backslash-escape aware, ended by a
 *     raw newline when unterminated so one malformed quote cannot swallow
 *     the rest of the file) are captured verbatim;
 *   * everything else is squeezed with the original rules, unchanged.
 */
function minifyCss(css) {
  const segments = []; // code as plain strings; protected content as { str }
  let code = '';
  let i = 0;
  while (i < css.length) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? css.length : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < css.length) {
        if (css[j] === '\\') {
          j += 2;
          continue;
        }
        if (css[j] === ch || css[j] === '\n') break;
        j += 1;
      }
      if (code) {
        segments.push(code);
        code = '';
      }
      segments.push({ str: css.slice(i, Math.min(j + 1, css.length)) });
      i = j + 1;
      continue;
    }
    code += ch;
    i += 1;
  }
  if (code) segments.push(code);

  const squeeze = (s) =>
    s
      // Remove newlines and multiple spaces
      .replace(/\s+/g, ' ')
      // Remove space around { } : ; , >
      .replace(/\s*([{}:;,>])\s*/g, '$1')
      // Remove trailing semicolon before }
      .replace(/;}/g, '}');
  return segments
    .map((seg) => (typeof seg === 'string' ? squeeze(seg) : seg.str))
    .join('')
    // Remove leading/trailing whitespace
    .trim();
}

const ROOT = process.cwd();
const SRC_KITS = resolve(ROOT, 'brand-kits');
const SRC_SITES = resolve(ROOT, 'sites');
const SRC_SHARED = resolve(ROOT, 'shared');
const DIST = resolve(ROOT, 'dist');

// The anchor the root template carries inside #variants-container. The build
// REPLACES it with the static grid; a template that quietly loses the anchor
// would silently ship the old JS-only gallery, so index.html fails loud.
// Declared with the top consts on purpose: injectStaticGallery (a hoisted
// function) reads it during the main build flow below, so a const declared
// after that flow would still be in its temporal dead zone at call time.
const STATIC_GALLERY_ANCHOR =
  '<!-- The build replaces this comment with static kit cards; gallery.js enhances. -->';

// The build-year token (finding phlix-website-011, S-website-11): sources carry
// `© {{YEAR}}` in their footers and expandYearTokens() rewrites every token in
// dist/ to the run year at build time. A literal year rots silently the moment
// the calendar turns — which is exactly the archived dyson-sphere js/data.js
// idea (`year: new Date().getFullYear()`, runtime JS in one page) moved into the
// BUILD, so every shipped page carries an honest current year with no script.
// tools/check-meta.mjs rule 10 keeps the source corpus honest: hard-coded stale
// © years FAIL the gate there; the token passes untouched.
const YEAR_TOKEN = '{{YEAR}}';

// The root landing's social-card image (finding phlix-website-010, S-website-11):
// the only root-owned raster that actually ships in dist/ — the root template's
// own <img> references it, so stampRootMeta() can advertise it as og:image with
// an absolute URL that is deploy-true by construction. Kit pages carry
// <slug>/img/og.png (check-meta rule 5 pins that .png shape FOR KITS); the root
// has no og.png and this lane mints no rasters, so the .webp is the honest
// value — stated in the stamp's comment so the divergence is visible, not silent.
const ROOT_OG_IMAGE = 'phlix-web-app-browse.webp';

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

// Discover every brand kit (brand-kits/*.js, excluding *.worklog.md etc.).
//
// `kitFiles` is the DENOMINATOR for everything below: the set of kits that are
// supposed to exist, read off the filesystem before a single one is imported.
// It must never be recomputed from, filtered by, or intersected with the set of
// kits that successfully loaded — that is precisely the bug this block replaced.
// The build used to `console.warn` + `continue` past an unloadable kit and then
// report `kitSummaries.length` — a count of what LOADED. Three broken kits
// (event-horizon.js: a syntax error; stellar-command.js and terraform.js: CJS
// exports in a "type": "module" package, so an empty namespace) turned 79 files
// into a perfectly self-consistent "76 brand kit(s), 76 built site(s)", exit 0,
// for months. All three had a complete site/ subtree that was never deployed.
const kitFiles = readdirSync(SRC_KITS)
  .filter((name) => name.endsWith('.js') && !name.endsWith('.worklog.js'))
  .sort();

// ...and the glob alone is still not enough. A count taken from the directory
// self-adjusts to a DELETION: remove a kit file and 78-found/78-loaded/78-built
// agrees with itself just as happily as 76/76/76 did. So the glob is checked
// against a pin that is NOT derived from the directory — brand-kits/expected-kits.json,
// hand-maintained, no regeneration flag. That file is what makes a missing kit
// detectable at all.
const EXPECTED = JSON.parse(readFileSync(resolve(SRC_KITS, 'expected-kits.json'), 'utf8'));
{
  const expected = EXPECTED.kits;
  if (!Array.isArray(expected) || expected.length === 0) {
    throw new Error(
      'build: brand-kits/expected-kits.json has no "kits" array — the pin is vacuous',
    );
  }
  if (expected.length !== EXPECTED.count) {
    throw new Error(
      `build: brand-kits/expected-kits.json is internally inconsistent — ` +
        `"count" says ${EXPECTED.count} but "kits" lists ${expected.length}`,
    );
  }
  // Exact set comparison, both directions. Never a substring or a bare count:
  // a rename is a deletion plus an addition and must not cancel out.
  const onDisk = new Set(kitFiles);
  const pinned = new Set(expected);
  const missing = expected.filter((f) => !onDisk.has(f));
  const unpinned = kitFiles.filter((f) => !pinned.has(f));
  if (missing.length || unpinned.length) {
    const lines = [
      `build: brand-kits/*.js does not match the pin in brand-kits/expected-kits.json`,
      `  pinned:  ${expected.length}`,
      `  on disk: ${kitFiles.length}`,
    ];
    if (missing.length) {
      lines.push(`  MISSING from disk (${missing.length}): ${missing.join(', ')}`);
    }
    if (unpinned.length) {
      lines.push(`  NOT in the pin (${unpinned.length}): ${unpinned.join(', ')}`);
    }
    lines.push(
      `  If this change is intentional, update brand-kits/expected-kits.json ("kits" AND "count").`,
    );
    throw new Error(lines.join('\n'));
  }
}

// Base path the Pages site is published under ('/phlix-website' for a project
// site, '' for a user/org site). The 404 shim needs it to strip the prefix off
// location.pathname before reading the kit slug.
const BASE_PATH = new URL(SITE_URL).pathname.replace(/\/+$/, '');

// shared/content.json resolved from THIS script, not from process.cwd(): the
// root index.html is a hand-authored landing page whose hero/install copy must
// stay byte-equal to the content SSOT (the same discipline as the 404 fallback
// link below). Fixture builds in test/ run with cwd=tmpdir but must still be
// measured against the repo's canonical copy — exactly like SITE_URL above,
// which gen-sitemap.mjs likewise derives from the script location.
const LANDING_CONTENT = JSON.parse(
  readFileSync(new URL('../shared/content.json', import.meta.url), 'utf8'),
);

/**
 * The social-ceremony facts every emitted page speaks (finding
 * phlix-website-029, S-web-028). The audit measured the 2026-12-16 dist
 * build: og:locale on 0 pages, og:site_name on only 624/723, twitter:site
 * on 2 — the tags were never in any stamping scope (S-website-11's ceremony
 * covers the root landing; the hand-authored kit corpus carries
 * og:site_name="Phlix" on most pages and nothing fills the rest).
 *
 * Values are SSOT facts, never re-typed per page:
 *   og:locale     = site.default_locale (content.json; every shipped page
 *                   is <html lang="en"> — the two can never drift because
 *                   both read the one key)
 *   og:site_name  = site.name (content.json's "Phlix"; the same value the
 *                   root ceremony and the dominant 589-page kit spelling
 *                   already speak — the top-off below never overwrites an
 *                   authored value, so the kit-name variants like
 *                   "Phlix Thunder Strike" stay the author's)
 *   twitter:site  = site.social.twitter (content.json's "@detain" — the
 *                   bare @handle the 564-page twitter:creator corpus and
 *                   the two existing twitter:site pages already speak; it
 *                   names the maintainer-author, never a Phlix-run X/Twitter
 *                   channel, and no twitter.com URL ships — the phantom-
 *                   account registry in test/variant-copy-truth.test.mjs
 *                   stays green because it convicts twitter.com LINKS).
 */
const SOCIAL_FACTS = {
  locale: String(LANDING_CONTENT.site.default_locale),
  siteName: String(LANDING_CONTENT.site.name),
  twitterSite: String(LANDING_CONTENT.site.social.twitter),
};

/**
 * Canonical Organization identity emitted on every shipped landing
 * (S-website-16; findings phlix-website-018 + phlix-website-051).
 *
 * -018 measured 11 deployed front doors with zero ld+json and 61 of the 68
 * emitted blocks omitting `url` — sitelinks/organization cards got nothing to
 * latch onto. -051 measured the same license fact spelled four different ways
 * across the corpus (mozilla.org ×33, github LICENSE ×20, spdx.org ×9,
 * opensource.org ×3), fragmenting the entity signal. The cure is structural,
 * not a copy sweep: the build is the single emitter, so every landing speaks
 * one Organization node with the full key set and exactly one license URL —
 * emitted wholesale where absent, topped off where a hand-authored node
 * already speaks (law (c) below proves the invariant post-build; r1 review
 * measured that none of the six hand-authored nodes was key-complete as
 * authored, so presence-only would have shipped six partial identities).
 *
 * The SPDX URL is the canon (-051: "SPDX URL is the cleanest canon"); MPL-2.0
 * is the fact shared/content.json states for the product the schema describes
 * (Server + Hub; the clients/libraries split is prose on the license pages,
 * not the entity node's one license URL).
 *
 * `logo` is the per-kit img/og.png because it is the only image every emitted
 * kit dir is gate-confirmed to carry (the missingOg check below; img/logo.svg
 * exists in 76 of the shipped kits and a schema logo pointing at a missing
 * file is the dead-asset class this repo already refuses for og:image).
 *
 * The root gallery page is deliberately NOT stamped: -018's landings are the
 * kit front doors, and the root tree carries no organization logo file at all
 * (shared/assets is fonts-only), so a stamped root block would ship a dead
 * logo URL — the exact hazard the gate refuses.
 */
const ORG_NAME = 'Phlix';
const ORG_LICENSE_SPDX = 'https://spdx.org/licenses/MPL-2.0.html';
const ORG_SAME_AS = ['https://github.com/detain', 'https://github.com/detain/phlix-server'];
/** The site-identity URL every org node speaks, canonical shape (trailing
 *  slash included — the injected emitter, the top-off normalizer and law (c)
 *  all read this ONE definition so emitter and law cannot drift apart). */
const ORG_URL_CANON = `${SITE_URL}/`;
/** The gap-fill logo: the per-kit og.png the missingOg gate guarantees. */
const orgLogoCanon = (slug) => `${SITE_URL}/${slug}/img/og.png`;
// JSON-LD license values and Organization nodes, keyed on the JSON shapes —
// prose on a page that happens to write `"license": "..."` is not structured
// data, so the fold is confined to ld+json blocks (and the build laws below
// measure the same confined shape, keeping fold and law mutually exact).
const LD_LICENSE_RE = /"license"\s*:\s*"[^"]*"/g;
const LD_ORG_RE = /"@type"\s*:\s*"Organization"/;
/** One `application/ld+json` block, capture-grouped open/body/close. */
const LD_BLOCK_RE = /(<script\b[^>]*application\/ld\+json[^>]*>)([\s\S]*?)(<\/script>)/gi;
/** The one spelling everything must end up speaking, in grep shape. */
const LD_LICENSE_CANONICAL = `"license": ${JSON.stringify(ORG_LICENSE_SPDX)}`;

// Per-kit meta identity + corpus keyword duplicates, read ONCE over the sites/
// sources (S-website-10). check-meta.mjs calls the same two readers, so the
// gate and the build judge identical values despite CI running `npm run meta`
// before `npm run build`.
const siteNames = await loadSiteNames({ sitesDir: SRC_SITES, kitsDir: SRC_KITS });
const duplicateKeywordKeys = collectKeywordDuplicates({
  sitesDir: SRC_SITES,
  names: siteNames,
  ssotKeywords: LANDING_CONTENT.meta.keywords,
});
const metaDerive = { pages: 0, changedPages: 0, titles: 0, descriptions: 0, keywords: 0 };
// S-website-06 (finding phlix-website-053): the kit -> generated token base
// layer pipeline, one entry per built site.
const tokensStats = { emitted: 0, created: 0, rewritten: 0, unchanged: 0, skipped: 0 };

const kitSummaries = [];
// S-website-05: raw {slug, kit, built} per loaded kit — the kit↔CSS agreement
// check runs after the loop (and after the completeness gate) on this set.
const agreementEntries = [];
const errorKits = {};
// S-web-012 (finding phlix-website-013): the hero face each BUILT kit page must
// preload, keyed by slug. Collected in the loop because the kit object is the
// only place the role exists — the preload pass runs over dist/ much later and
// reads nothing but the shipped CSS to turn {family, weight} into a filename.
const heroFaces = new Map();
// Every kit that could not be turned into a usable object, with the reason.
// Collected rather than thrown on first sight so one run reports ALL of them;
// three separate red builds to find three broken kits is how they accumulate.
const loadFailures = [];
for (const file of kitFiles) {
  let kit;
  try {
    const mod = await import(pathToFileURL(join(SRC_KITS, file)).href);
    kit = mod.default ?? mod.brandKit;
  } catch (err) {
    loadFailures.push({ file, reason: `${err.constructor.name}: ${err.message}` });
    continue;
  }
  if (!kit || typeof kit !== 'object') {
    loadFailures.push({
      file,
      reason:
        'no brand kit export — expected `export default <kit>` or `export { brandKit }`. ' +
        'This package is "type": "module", so `module.exports` / `window.X` export nothing.',
    });
    continue;
  }

  const slug = kit.slug || basename(file, '.js');
  const siteSrc = join(SRC_SITES, slug);
  const built = existsSync(join(siteSrc, 'index.html'));

  if (built) {
    // S-website-06 (finding phlix-website-053): generate this site's token base
    // layer from its kit BEFORE the copy to dist, so the committed generated
    // file and the shipped one are the same bytes. The kit↔CSS agreement fence
    // reads only the hand-authored layer (TOKENS_FILE excluded in
    // tools/kit-css-agreement.mjs), so emission cannot make that fence vacuous.
    // A site without a css/ tree is 'skipped' — the -05 fence's own skip class;
    // the emitter joins an existing stylesheet set, it never creates one.
    const emit = emitKitTokensCss(SRC_SITES, slug, kit);
    tokensStats[emit] += 1;
    if (emit !== 'skipped') tokensStats.emitted += 1;

    const dst = join(DIST, slug);
    cpSync(siteSrc, dst, { recursive: true, dereference: true, filter: keepInSite });
    fixSymlinks(dst);
    minifyCssDir(dst);
    stampOrganizationLd(dst, slug);
    // Fifth transformation (S-website-10): re-voice the generic title /
    // description / keyword clone families into kit-specific, corpus-unique
    // values. Identity comes from the same reader the gate uses; a kit that
    // kitDisplayName() rejects fails the build later in this loop anyway.
    const ident = siteNames.get(slug) ?? { name: kitDisplayName(kit, slug), tagline: '' };
    const derived = deriveSiteMeta(dst, {
      name: ident.name,
      tagline: ident.tagline,
      ssotDescription: LANDING_CONTENT.meta.description,
      ssotKeywords: LANDING_CONTENT.meta.keywords,
      duplicateKeywordKeys,
    });
    metaDerive.pages += derived.pages;
    metaDerive.changedPages += derived.changedPages;
    metaDerive.titles += derived.titles;
    metaDerive.descriptions += derived.descriptions;
    metaDerive.keywords += derived.keywords;

    const hero = kitHeroFace(kit);
    if (hero) heroFaces.set(slug, hero);
  }

  // Per-kit data for the root 404 shim: which kits own a themed 404 page, and
  // the recovery links / accent its generic fallback should use.
  const err = kit.error_page_experience || {};
  errorKits[slug] = {
    name: kitDisplayName(kit, slug),
    accent: kitAccent(kit, slug),
    has404: built && existsSync(join(siteSrc, '404.html')),
    recovery_links: Array.isArray(err.recovery_links) ? err.recovery_links : [],
  };

  kitSummaries.push({
    slug,
    built,
    name: kitDisplayName(kit, slug),
    tagline: kit.tagline_primary || kit.tagline || '',
    personality: Array.isArray(kit.personality) ? kit.personality : [],
    archetype: kit.archetype || '',
    colors: kitColors(kit, slug),
    accent: kitAccent(kit, slug),
  });
  agreementEntries.push({ slug, kit, built });
}

// A kit that will not load is a BUILD FAILURE, not a warning. It means a site
// listed in the README silently stops being published while the build still
// exits 0 and reports a number that agrees with itself.
if (loadFailures.length) {
  const lines = [
    `build: ${loadFailures.length} of ${kitFiles.length} brand kit(s) in brand-kits/ could not be loaded:`,
    ...loadFailures.map(({ file, reason }) => `  ✗ ${file}: ${reason}`),
    `Fix the kit(s) above, or remove them from brand-kits/ AND from brand-kits/expected-kits.json.`,
  ];
  throw new Error(lines.join('\n'));
}

// The invariant that keeps the reported number honest: one summary per file
// found on disk. `kitFiles.length` came from readdirSync, `kitSummaries.length`
// from the import loop, and they are compared rather than one being derived
// from the other. Unreachable while `loadFailures` is empty and the loop
// `continue`s only on a recorded failure — which is the point: if a future edit
// adds a third way to skip a kit, this is what catches it.
if (kitSummaries.length !== kitFiles.length) {
  throw new Error(
    `build: kit accounting mismatch — ${kitFiles.length} kit file(s) on disk but ` +
      `${kitSummaries.length} summarised. A kit was dropped without being recorded as a failure.`,
  );
}

// Manifest completeness (S-website-04): the loop above can no longer *produce*
// an incomplete row — tools/kit-schema.mjs THROWS on any unmappable shape
// (missing colour group, zero surviving hex, absent display name) — but this
// assertion is the data law stated at the assembly point, so a future edit
// that re-adds a silent fallback (say, `colors: kit.colors ?? []` direct from
// a dialect key) reddens HERE instead of shipping a swatch-less card. The
// display-name-MUST-DIFFER-FROM-SLUG half is deliberately NOT checked here:
// it is a corpus law over the 79 shipped kits, enforced per-slug by
// test/kit-schema.test.mjs; the build stays readable by fixture stubs.
{
  const incomplete = kitSummaries.filter((k) => !k.colors.length || !k.accent);
  if (incomplete.length) {
    throw new Error(
      `build: ${incomplete.length} kit summary(ies) fail manifest completeness:\n` +
        incomplete
          .map((k) => `  ✗ ${k.slug}: colors=${k.colors.length ? 'ok' : 'EMPTY'}, accent=${k.accent || 'null'}`)
          .join('\n') +
        `\nEach must declare a mappable colour group (colors/palette) with at least one #hex role.`,
    );
  }
}

// S-website-05 — kit↔CSS AGREEMENT. A brand kit is a datasheet for its shipped
// site: every colour/font role that the site's :root states as a literal must
// match the kit, or the marketing copy in the kit describes a site that does
// not exist (finding phlix-website-005 measured 62/79 kits diverging this way
// before the corpus was regenerated from the shipped tokens). This is the fence
// that keeps it that way, in the same byte-pin spirit as the manifest-count
// check above: fail-loud, whole-list, one run reports every divergence.
// Comparison semantics (skips, aliases, the single exemption) are documented
// in tools/kit-css-agreement.mjs. Fixture builds (no css/ in the site dir)
// skip and stay green by design.
let agreementStats;
{
  const toCheck = [];
  for (const { slug, kit, built } of agreementEntries) {
    if (built) toCheck.push({ slug, kit });
  }
  agreementStats = checkCorpusAgreement(toCheck, SRC_SITES);
  if (agreementStats.violations.length) {
    throw new Error(
      `build: ${agreementStats.violations.length} kit↔CSS divergence(s) across ${agreementStats.kits} checked kit(s) — brand kits must state the shipped :root truth:\n` +
        agreementStats.violations.map((v) => `  ✗ ${v.slug}: ${v.why}`).join('\n') +
        `\nEither update brand-kits/<slug>.js to the shipped value (regenerate rgb/hsl too), ` +
        `or change the site CSS deliberately and carry both sides. ` +
        `An intentional CSS alias belongs in EXEMPTIONS in tools/kit-css-agreement.mjs with a reason.`,
    );
  }
}

// Sort: built sites first (alphabetical), then unbuilt (alphabetical).
kitSummaries.sort((a, b) => Number(b.built) - Number(a.built) || a.slug.localeCompare(b.slug));

if (existsSync(resolve(SRC_SHARED, 'assets'))) {
  cpSync(resolve(SRC_SHARED, 'assets'), join(DIST, 'assets'), { recursive: true });
}

writeFileSync(join(DIST, 'index.html'), indexPage(kitSummaries), 'utf8');

// The single GitHub Pages 404 handler, plus the manifest its path-sniffing shim
// uses to hand off to each kit's own themed 404 page.
writeFileSync(join(DIST, '404.html'), errorPage(errorKits), 'utf8');

// Ship the CSP INSIDE the documents (review website__devops M-WEBSITE-03): the
// deploy host is GitHub Pages, which has no custom-response-header mechanism
// and ignores `_headers` entirely. The meta-expressable directives therefore
// ride in every emitted page; `frame-ancestors` is header-only (browsers drop
// it in meta) and stays out — see tools/csp.mjs and the README security
// section for the honest host-config split.
const cspPages = injectCspMeta(DIST);

// Build-time year substitution (S-website-11, finding phlix-website-011):
// `{{YEAR}}` tokens in the emitted pages become the run year; unexpanded
// residue fails the build. Plain text, so it rides after the CSP stamp and
// before the scans that judge final bytes.
const yearStamp = expandYearTokens(DIST);

// Ninth transformation (S-web-028, finding phlix-website-029): top off the
// social-ceremony tags the corpus never carried — og:locale, og:site_name and
// twitter:site — on EVERY emitted page (kit pages, the root landing, the root
// 404 shim). Top-off, never rewrite: an authored og:site_name (the kit-name
// variants the corpus carries) survives; a missing tag is inserted before
// </head>. Runs after the year expansion so it judges final copy bytes, and
// before the fingerprint pass, which only rewrites css/js refs, so the
// stamped tags ride untouched to the shipped artifact.
const socialStamp = stampSocialMeta(DIST);

// Eighth transformation (S-website-06, finding phlix-website-053; link form
// retired by S-web-013, finding phlix-website-014): inline each emitted site's
// generated css/tokens.css into every page under it as a
// <style data-kit-tokens="1"> block. Placed BEFORE the page's first
// hand-authored stylesheet link so the hand layer stays the cascade winner
// even on a future divergence — the position the 122-401B request used to
// occupy, now carried in the page's own bytes instead of costing a fifth
// blocking stylesheet fetch. Pages with no stylesheet link (404 shims,
// fixture stubs) take the </head> fallback.
const tokensInject = inlineKitTokens(DIST);

// script-src 'self' (R-WEBSITE-06): an inline island left in a shipped page is
// dead code the CSP refuses to run. The build enforces the cure's invariant.
const inlineScan = assertNoInlineExecutables(DIST);

// Font-url gate (finding phlix-website-003): every relative url() in a shipped
// stylesheet must resolve to a file that is actually inside dist/. The audit's
// 404s were refs written against the SOURCE tree layout (`../../shared/assets/…`,
// `../fonts/…`) — those bytes exist in the checkout so an authoring-time check
// waves them through, but the deploy root never ships them and the browser 404s.
// Only dist-relative validation catches that class, so it lives here.
const fontUrlScan = assertFontUrlsResolve(DIST);

// Asset fingerprint (finding phlix-website-040, S-website-31): GitHub Pages
// serves no custom cache headers (_headers is inert — see the note above), and
// the asset scheme shipped with ZERO cache pins, so an updated css/theme.css or
// js/main.js could keep serving visitors a stale cached copy indefinitely after
// a deploy. Every same-tree .css/.js reference in an emitted page now carries
// ?v=<sha8> — the first 8 hex of the SHA-256 over the file's FINAL dist bytes.
// The version is content: it appears where absent and moves the moment bytes
// change, so no redeployed page can point at a stale pin. Determinism holds
// because every hashed file comes from a pure build stage (verbatim copy,
// string-aware minifyCss, writeManifest); test/asset-fingerprint.test.mjs pins
// byte-stable double builds, exact sha8 agreement, and per-asset independence.
const assetStamp = stampAssetFingerprints(DIST);

// Tenth transformation (S-web-012, finding phlix-website-013): name each built
// kit page's hero face in <head> with `rel="preload" as="font"`, so the preload
// scanner starts the WOFF2 fetch beside the stylesheet instead of one CSS
// round-trip later (the audit measured zero preloads corpus-wide). It runs last
// among the HTML rewrites on purpose — the href is a .woff2 the fingerprint pass
// never touches, and the tag rides behind the CSP meta so `font-src 'self'`
// governs it (see stampHeroFontPreloads).
const heroPreloads = stampHeroFontPreloads(DIST, heroFaces);

// The link contract, measured on the FINAL dist bytes after fingerprinting:
// every emitted site must ship its generated tokens.css and every page under
// it must reference it (bare or ?v= stamped). linkcheck:internal catches dead
// refs over HTTP, not MISSING ones, and the CI byte-equality gates demand this
// build be deterministic — so a page that quietly lost its token link fails
// the build here, naming each offender. checkTokensLinks throws.
checkTokensLinks(DIST, tokensInject.siteDirs);

// Sitemap of every built site's canonical URLs + robots.txt that references it.
// ROOT is passed explicitly to BOTH sitemapUrls and buildSitemap: this script's
// root is `process.cwd()` so it can be aimed at a fixture, while gen-sitemap.mjs
// defaults to a root derived from its own file location. Without the argument a
// fixture build emits a sitemap describing the phlix-website checkout instead of
// the tree it just built — and buildSitemap's <lastmod> walk reads that foreign
// history too (r1 MAJOR-2: the root-gallery entry leaked the real checkout's
// index.html date into a /tmp fixture's sitemap).
//
// This root pair is the ONLY crawler surface the deploy emits (S-web-029,
// finding phlix-website-030): RFC 9309 reads `Sitemap:` from the host-root
// robots.txt alone, so the committed per-kit `sites/<slug>/robots.txt` +
// `sitemap.xml` pairs this used to leave to keepInSite were inert bytes that
// rotted silently — they are pruned from the source tree, and the per-kit
// dist/<slug>/sitemap.xml slices below are regenerated from THIS build every
// time, never copied from a stale committed file.
const urls = sitemapUrls(ROOT);
writeFileSync(join(DIST, 'sitemap.xml'), buildSitemap(urls, ROOT), 'utf8');
writeFileSync(join(DIST, 'robots.txt'), robotsTxt(), 'utf8');

// S-web-008 (finding phlix-website-009): the build deliberately does NOT copy
// `_headers` into dist/. GitHub Pages ignores the file as configuration yet
// serves any file in dist/, so the deployed copy was publicly fetchable at
// /_headers — comment-stripped, reading as bare enforced directives with none
// of the root file's host caveat. A curl -I probe on 2026-12-28 confirmed the
// live shape: the three headers absent from every response while /_headers
// returned 200. That artifact claimed an enforcement the host cannot deliver;
// it is retired. The live, shipped policy remains the meta tag injected above
// (tools/csp.mjs), and the root `_headers` stays checked in as the exact
// config to activate on the day a headers-capable front exists — see the
// README "HOST-CONFIG TODO — tracked owner decision" row.

const builtCount = kitSummaries.filter((k) => k.built).length;
const themed404Count = Object.values(errorKits).filter((k) => k.has404).length;

// Independent confirmation that the sites claimed as built are actually on disk
// in dist/. `builtCount` is the loop's own bookkeeping; this re-reads dist/ and
// counts directories that really contain an index.html. If cpSync ever fails
// quietly, or a filter drops the entry file, the two disagree and the build reds
// instead of announcing sites that were never emitted.
const emittedSiteDirs = readdirSync(DIST, { withFileTypes: true })
  .filter((e) => e.isDirectory() && e.name !== 'assets')
  .filter((e) => existsSync(join(DIST, e.name, 'index.html')))
  .map((e) => e.name)
  .sort();
if (emittedSiteDirs.length !== builtCount) {
  const claimed = kitSummaries.filter((k) => k.built).map((k) => k.slug);
  throw new Error(
    `build: ${builtCount} site(s) claimed built but ${emittedSiteDirs.length} emitted into dist/\n` +
      `  claimed but absent: ${claimed.filter((s) => !emittedSiteDirs.includes(s)).join(', ') || '(none)'}\n` +
      `  in dist/ but unclaimed: ${emittedSiteDirs.filter((s) => !claimed.includes(s)).join(', ') || '(none)'}`,
  );
}

// og:image existence gate (WEB-5): check-meta.mjs only string-compares the
// og:image URL and selfcheck.mjs (which asserts existence) is off the deploy
// path, so a kit whose img/og.png goes missing would ship a dead social card
// green. Every emitted kit dir must really contain img/og.png; fail-loud, by
// slug.
const missingOg = emittedSiteDirs.filter((s) => !existsSync(join(DIST, s, 'img', 'og.png')));
if (missingOg.length) {
  throw new Error(
    `build: ${missingOg.length} emitted site(s) lack img/og.png (og:image would 404):\n` +
      missingOg.map((s) => `  ✗ ${s}`).join('\n'),
  );
}

// S-website-16 build laws — the -018/-051 acceptance censuses, enforced by the
// build itself so a regression reds the artifact pipeline instead of waiting
// for a grep someone forgot to run:
//  (a) zero shipped landings without an Organization node;
//  (b) the whole shipped landing corpus speaks exactly ONE JSON-LD license
//      spelling, and it is the canonical SPDX URL (a lone-SPDX corpus with a
//      stale second spelling elsewhere must still not pass).
//  (c) every emitted landing carries EXACTLY ONE Organization node and that
//      node speaks all five prescribed keys with canonical values (r1 review:
//      (a)/(b) are presence/spelling censuses and cannot see a hand-authored
//      node missing keys — the -018 url-less disease could rot right back in
//      through six incomplete nodes while both earlier laws stayed green.
//      url/license/name are checked against the single constants; logo is
//      required as an absolute URL in string or ImageObject shape (a kept
//      hand-authored kit asset passes — the asset's existence is the og-gate
//      family's job); sameAs must cover ORG_SAME_AS as a subset (author
//      extras are allowed; the four partial hand-authored arrays are extended
//      by the emitter, so a subset-shaped failure means a source key the
//      emitter never reached — a forked node or a rewritten block).
{
  const orgless = [];
  const spellings = new Set();
  const incomplete = [];
  for (const slug of emittedSiteDirs) {
    const file = join(DIST, slug, 'index.html');
    const html = readFileSync(file, 'utf8');
    if (!LD_ORG_RE.test(html)) orgless.push(slug);
    for (const m of html.matchAll(LD_LICENSE_RE)) spellings.add(m[0]);
    const orgs = [];
    for (const block of html.matchAll(LD_BLOCK_RE)) {
      collectOrganizationNodes(parseLdJson(block[2], file), orgs);
    }
    if (orgs.length !== 1) {
      incomplete.push(`${slug}: ${orgs.length} Organization nodes (law: exactly one)`);
      continue;
    }
    const problems = organizationNodeProblems(orgs[0]);
    if (problems.length) incomplete.push(`${slug}: ${problems.join(', ')}`);
  }
  if (orgless.length) {
    throw new Error(
      `build: ${orgless.length} emitted landing(s) carry no Organization JSON-LD (S-website-16):\n` +
        orgless.map((s) => `  ✗ ${s}`).join('\n'),
    );
  }
  if (spellings.size !== 1 || !spellings.has(LD_LICENSE_CANONICAL)) {
    throw new Error(
      `build: JSON-LD license spellings across dist/*/index.html must be exactly one ` +
        `(canonical ${LD_LICENSE_CANONICAL}); found ${spellings.size}:\n` +
        [...spellings].map((s) => `  ✗ ${s}`).join('\n'),
    );
  }
  if (incomplete.length) {
    throw new Error(
      `build: Organization key-set law (S-website-16 (c)) violated on ` +
        `${incomplete.length} landing(s):\n` +
        incomplete.map((v) => `  ✗ ${v}`).join('\n'),
    );
  }
}

// S-website-10 dist laws — acceptance is about the SHIPPED artifact ("zero dist
// pages share a title"), and check-meta.mjs runs against sites/ sources, so the
// build re-measures the post-derivation corpus itself: every emitted page
// (root gallery/404 + all kit dirs' top-level HTML — the exact population the
// CSP/fingerprint walks cover) must carry a globally-unique effective <title>,
// a description unique across kit dirs (within-kit repetition is the by-design
// per-page-type allowance: one kit, one brand line), and keywords unique across
// kit dirs except the declared shared SSOT product-keyword allowlist. This is
// the belt that makes a derivation/gate drift impossible to ship.
{
  const titleOwners = new Map();
  const descOwners = new Map();
  const kwOwners = new Map();
  const ssotKey = normalizeMeta(LANDING_CONTENT.meta.keywords.join(', '));
  const dupes = [];
  const pages = [
    ...readdirSync(DIST)
      .filter((f) => f.endsWith('.html'))
      .map((f) => ({ slug: '@root', file: f })),
    ...emittedSiteDirs.flatMap((slug) =>
      readdirSync(join(DIST, slug))
        .filter((f) => f.endsWith('.html'))
        .map((file) => ({ slug, file })),
    ),
  ];
  for (const { slug, file } of pages) {
    const rel = slug === '@root' ? file : `${slug}/${file}`;
    const meta = extractPageMeta(readFileSync(join(DIST, rel), 'utf8'));
    if (meta.title != null) {
      const key = normalizeMeta(meta.title);
      const owner = titleOwners.get(key);
      if (owner !== undefined) dupes.push(`title "${meta.title}" shared by ${owner} and ${rel}`);
      else titleOwners.set(key, rel);
    }
    if (meta.description != null) {
      const key = normalizeMeta(meta.description);
      const owner = descOwners.get(key);
      if (owner !== undefined && owner !== slug) {
        dupes.push(`description shared by kit "${owner}" and "${slug}" (${rel})`);
      } else if (owner === undefined) descOwners.set(key, slug);
    }
    if (meta.keywords != null) {
      const key = normalizeMeta(meta.keywords);
      if (key !== ssotKey) {
        const owner = kwOwners.get(key);
        if (owner !== undefined && owner !== slug) {
          dupes.push(`keywords "${meta.keywords}" shared by kit "${owner}" and "${slug}" (${rel})`);
        } else if (owner === undefined) kwOwners.set(key, slug);
      }
    }
  }
  if (dupes.length) {
    throw new Error(
      `build: meta uniqueness law (S-website-10) failed — ${dupes.length} duplicate(s):\n` +
        dupes.slice(0, 20).map((d) => `  ✗ ${d}`).join('\n') +
        (dupes.length > 20 ? `\n  … and ${dupes.length - 20} more` : ''),
    );
  }
}

// S-website-15 laws over the artifact (findings phlix-website-016/-017), measured
// on FINAL dist bytes exactly like the meta-uniqueness block above, because
// acceptance is about what ships:
//  (A) every emitted site directory owns a per-kit dist/sitemap.xml that is a
//      SLICE of this build's root walker. The committed per-kit sources used to
//      ship verbatim through keepInSite and were never regenerated — they still
//      advertised pages that never existed, other kits' URLs, and noindex 404
//      pages. keepInSite now drops those committed names outright (S-web-029
//      pruned the per-kit crawler pairs from sites/: RFC 9309 gives a
//      project-path robots.txt no crawler effect at all), and this leg is the
//      second line of defense: the slice is regenerated from THIS build every
//      time, pinned by test/sitemap-per-kit.test.mjs. A built kit owning zero
//      <loc> in the list that describes it is a walker/prefix fork, not a
//      fluke — throw.
//  (B) every shipped 404 landing keeps the template discipline the audit found
//      missing on seven kits: a noindex robots meta (error pages must not get
//      indexed) and an <h1> (the code headline is the page's landmark). Kits
//      without a themed 404.html legitimately take the root shim, so absence is
//      skipped and dist/404.html itself is in the population.
//  (C) no shipped page href/src targets a site directory this build does not
//      emit (the thunder-strike-card class): sites/ holds authored-but-kitless
//      slugs that are dead-ends on the deploy root; a landing linking one feeds
//      crawlers and users straight into a 404. The same corpus that made the old
//      source sitemaps rot shows how quietly that ships, so the build refuses it.
const perKitWritten = (() => {
  let written = 0;
  for (const slug of emittedSiteDirs) {
    const kitUrls = urls.filter((u) => u.startsWith(`${SITE_URL}/${slug}/`));
    if (kitUrls.length === 0) {
      throw new Error(
        `build: emitted site "${slug}" owns no <loc> in the root sitemap walker (S-website-15)`,
      );
    }
    // ROOT here for the same r1 MAJOR-2 reason as the root sitemap above: a
    // fixture build must not read the module checkout's git history.
    writeFileSync(join(DIST, slug, 'sitemap.xml'), buildSitemap(kitUrls, ROOT), 'utf8');
    written += 1;
  }
  return written;
})();

const discipline404 = (() => {
  const offenders = [];
  let checked = 0;
  for (const rel of ['404.html', ...emittedSiteDirs.map((s) => `${s}/404.html`)]) {
    const file = join(DIST, rel);
    if (!existsSync(file)) continue; // no themed 404 → the root shim serves this kit
    checked += 1;
    const html = readFileSync(file, 'utf8');
    const problems = [];
    if (!html.includes('noindex')) problems.push('missing noindex robots meta');
    if (!/<h1[\s>]/.test(html)) problems.push('missing <h1>');
    if (problems.length) offenders.push(`${rel}: ${problems.join('; ')}`);
  }
  return { checked, offenders };
})();
if (discipline404.offenders.length) {
  throw new Error(
    `build: 404 template discipline (S-website-15) failed on ${discipline404.offenders.length} page(s):\n` +
      discipline404.offenders.map((o) => `  ✗ ${o}`).join('\n'),
  );
}

const deployedLinks = (() => {
  const authoredDirs = readdirSync(join(ROOT, 'sites'), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
  const backlog = authoredDirs.filter((s) => !emittedSiteDirs.includes(s));
  if (backlog.length === 0) {
    // Vacuity guard: with every authored site deployed there is nothing to flag
    // today — the walk still proves its shape over the corpus, and a future
    // kitless directory lands under this law automatically.
    return { scanned: 0, backlogCount: 0, offenders: [] };
  }
  const escaped = backlog.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  // Segment-anchored: matches /slug/ or a slug at the start of a path value,
  // terminated by the end of the value or a / ? # boundary — so lookalike
  // substrings ("...-strike") and path prefixes ("slug-x/") cannot false-hit.
  const deadTarget = new RegExp(`(?:^|/)${escaped}(?:[/?#]|$)`);
  const attrRef = /(?:href|src)\s*=\s*"([^"]*)"|(?:href|src)\s*=\s*'([^']*)'/g;
  const htmlPages = [];
  const stack = [DIST];
  while (stack.length) {
    const dir = stack.pop();
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) stack.push(join(dir, e.name));
      else if (e.isFile() && e.name.endsWith('.html')) htmlPages.push(join(dir, e.name));
    }
  }
  htmlPages.sort();
  const offenders = new Set();
  for (const file of htmlPages) {
    const rel = file.slice(DIST.length + 1);
    for (const m of readFileSync(file, 'utf8').matchAll(attrRef)) {
      const value = m[1] ?? m[2];
      if (deadTarget.test(value)) offenders.add(`${rel} → ${value}`);
    }
  }
  return { scanned: htmlPages.length, backlogCount: backlog.length, offenders: [...offenders] };
})();
if (deployedLinks.offenders.length) {
  throw new Error(
    `build: deployed-only links law (S-website-15) failed — shipped pages link to ` +
      `site directories this build never emits:\n` +
      deployedLinks.offenders.map((o) => `  ✗ ${o}`).join('\n'),
  );
}

// State the denominator. "76 brand kit(s), 76 built site(s)" was the original
// lie: both numbers counted only the kits that loaded, so the sentence was true
// and useless. The first number below is the file count from the brand-kits/
// glob; the second is directories verified in dist/.
console.log(
  `[build] ${kitFiles.length} brand kit file(s) on disk (pinned: ${EXPECTED.count}), ` +
    `${kitSummaries.length} loaded, ${emittedSiteDirs.length} site(s) emitted to dist/ ` +
    `+ index + 404 shim (${themed404Count} themed) + sitemap (${urls.length} URLs) ` +
    `+ per-kit sitemaps: ${perKitWritten} dist/<slug>/sitemap.xml slice(s) of the root walker ` +
    `+ 404 discipline: ${discipline404.checked} shipped 404 page(s) carry noindex + <h1> ` +
    `+ deployed-links gate: ${deployedLinks.scanned} dist page(s) scanned vs ${deployedLinks.backlogCount} undeployed slug(s), 0 dead refs ` +
    `+ CSP meta on ${cspPages} HTML page(s) ` +
    `+ script-src 'self' scan: ${inlineScan.scanned} page(s), 0 inline executables ` +
    `(${inlineScan.exempt} data-only script blocks exempt) ` +
    `+ font-url gate: ${fontUrlScan.checked} relative url(s) across ${fontUrlScan.files} dist CSS file(s) all resolve ` +
    `+ asset fingerprint: ${assetStamp.refs} css/js ref(s) → ${assetStamp.assets} file hash(es) across ${assetStamp.pages} page(s) ` +
    `+ hero font preload: ${heroPreloads.faces} face(s) preloaded on ${heroPreloads.pages} kit page(s) (S-web-012) ` +
    `+ meta derivation: ${metaDerive.changedPages}/${metaDerive.pages} kit page(s) re-voiced ` +
    `(titles ${metaDerive.titles}, descriptions ${metaDerive.descriptions}, keywords ${metaDerive.keywords}) ` +
    `+ root meta ceremony: canonical/og/twitter stamped on dist/index.html ` +
    `+ social-meta stamp: og:locale/og:site_name/twitter:site on ${socialStamp.files} page(s) ` +
    `(${socialStamp.inserted} tag(s) inserted on ${socialStamp.pages} page(s)) (S-web-028) ` +
    `+ year token: ${yearStamp.tokens} token(s) → ${yearStamp.year} across ${yearStamp.pages} page(s) ` +
    `(S-website-11) ` +
    `+ kit↔CSS agreement: ${agreementStats.kits} kit(s), ${agreementStats.compared} token(s) compared, ` +
    `0 divergent (${agreementStats.exempt} exempt) ` +
    `+ kit tokens: ${tokensStats.emitted} sites/<slug>/css/tokens.css emitted ` +
    `(${tokensStats.created} new, ${tokensStats.rewritten} rewritten, ${tokensStats.unchanged} unchanged, ` +
    `${tokensStats.skipped} skipped) ` +
    `+ token links: ${tokensInject.injected} injected / ${tokensInject.alreadyInlined} pre-inlined ` +
    `/ ${tokensInject.linksRemoved} blocking link(s) retired ` +
    `across ${tokensInject.pages} page(s) ` +
    `→ ${DIST}`,
);
for (const k of kitSummaries) {
  console.log(`  ${k.built ? '✓' : '·'} ${k.slug}${k.built ? '' : ' (no site yet)'}`);
}

/**
 * Fold, stamp and top-off the canonical Organization JSON-LD on ONE emitted
 * landing (S-website-16; key-completeness half is the r1 review cure).
 * Three rules, in order:
 *
 *  1. Every `"license"` value inside every `application/ld+json` block is
 *     folded onto LD_LICENSE_CANONICAL. The four spellings in the corpus are
 *     the same fact about the same product; the entity graph should see it
 *     once (-051). Note what the fold does NOT do: it REPLACES existing values
 *     only — a node with no license key at all is untouched by rule 1, which
 *     is exactly the hole r1 review measured.
 *  2. A landing whose JSON-LD carries NO Organization node gets the canonical
 *     block emitted before `</head>` — data-only script type, so the shipped
 *     `script-src 'self'` never executes it (see the assertNoInlineExecutables
 *     exemption; and it rides after the CSP meta, which injectCspMeta stamps
 *     head-first).
 *  3. A landing that already hand-carries an Organization node keeps THAT node
 *     as its org node — the build law is one Organization per landing and a
 *     second block would fork the entity again. But kept does not mean
 *     untouched: the node is topped off IN PLACE to the prescribed key set.
 *     Measured source truth of the six hand-authored kits (cyber-tokyo,
 *     neon-blossom, pop-art-explosion, retro-seventies, thunder-strike,
 *     velocity-x — the first cut of this file claimed they were "each already
 *     url/logo/sameAs-bearing", which r1 review proved false): NONE carries
 *     `license`; `logo` is absent on retro-seventies and thunder-strike (the
 *     other four name real kit assets — cyber-tokyo/velocity-x logo.svg,
 *     neon-blossom icon-192.png, pop-art-explosion an ImageObject wrapping the
 *     kit og.png — which are KEPT: an existing brand asset is not divergence);
 *     `sameAs` is absent on thunder-strike and partial on the other five (four
 *     name only the org profile, neon-blossom only the server repo); `url`
 *     diverges from site identity on all six (three kit-scoped, two the
 *     unslashed root, thunder-strike github.com/detain — -018's url-less
 *     disease in its mirror form). All six do carry a `name` of "Phlix".
 *     Top-off therefore: fill `name`/`logo`/`license` only where absent
 *     (logo canonical = orgLogoCanon, the gate-confirmed per-kit og.png —
 *     r1:236, the same canon rule 2 emits); set `license` to the SPDX canon
 *     wherever it is not that string; normalize `url` to ORG_URL_CANON
 *     wherever it diverges (the corpus must speak ONE site identity — the
 *     root URL with trailing slash, identical to what rule 2 emits, so kit
 *     scopes and the unslashed root normalize too; r1:236 asked for the rule
 *     stated: this is it); overwrite any `sameAs` that is not an array into
 *     the canon and EXTEND a present array with the missing canonical entries
 *     (an author who adds a mastodon profile keeps it — the law only requires
 *     the canon as a subset). Hand-authored EXTRA keys (@id, contactPoint,
 *     @context, the @graph around them) are never removed or reordered: the
 *     block is re-emitted via JSON round-trip, which preserves author order
 *     and content; a present-but-divergent name has no automatic cure and
 *     law (c) reds the build instead of silently overwriting identity.
 *
 * Fail-loud on a landing page without `</head>` (house law: a build that
 * cannot ship the law says so, it does not ship 79/80 and exit 0), and on an
 * unparseable ld+json block — malformed JSON in the entity graph is not a
 * warning condition (r1: all 141 blocks in the reviewed build parse clean,
 * so this guard is live only against regressions).
 */
function stampOrganizationLd(dst, slug) {
  const file = join(dst, 'index.html');
  const html = readFileSync(file, 'utf8');
  let out = html.replace(
    LD_BLOCK_RE,
    (match, open, body, close) => open + body.replace(LD_LICENSE_RE, LD_LICENSE_CANONICAL) + close,
  );
  if (!LD_ORG_RE.test(out)) {
    const head = /<\/head>/i.exec(out);
    if (!head) {
      throw new Error(
        `build: ${file} has no </head> to carry the canonical Organization JSON-LD ` +
          `(S-website-16: every shipped landing must emit exactly one).`,
      );
    }
    const org = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: ORG_NAME,
      url: ORG_URL_CANON,
      logo: orgLogoCanon(slug),
      sameAs: ORG_SAME_AS,
      license: ORG_LICENSE_SPDX,
    };
    const block = `  <script type="application/ld+json">\n${JSON.stringify(org, null, 2)}\n  </script>\n`;
    out = out.slice(0, head.index) + block + out.slice(head.index);
  } else {
    out = out.replace(LD_BLOCK_RE, (match, open, body, close) => {
      const data = parseLdJson(body, file);
      const orgs = collectOrganizationNodes(data);
      if (!orgs.length) return match;
      let touched = false;
      for (const org of orgs) touched = topOffOrganizationNode(org, slug) || touched;
      return touched ? open + JSON.stringify(data, null, 2) + close : match;
    });
  }
  if (out !== html) writeFileSync(file, out, 'utf8');
}

/** Parse one ld+json body, failing the build on malformed JSON (named file). */
function parseLdJson(body, file) {
  try {
    return JSON.parse(body);
  } catch (e) {
    throw new Error(
      `build: malformed JSON inside an application/ld+json block of ${file}: ${e.message}`,
      { cause: e },
    );
  }
}

/**
 * Every Organization node in a parsed JSON-LD document, at any nesting —
 * top-level, inside @graph, inside a foreign array — matching schema.org's
 * legal `@type` forms (the exact string, or an array containing it). Read
 * recursively so a hand-authored nesting shape (e.g. subjectOf) is never a
 * hole through which a second incomplete org node could hide.
 */
function collectOrganizationNodes(node, acc = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectOrganizationNodes(item, acc);
  } else if (node && typeof node === 'object') {
    const type = node['@type'];
    if (type === 'Organization' || (Array.isArray(type) && type.includes('Organization'))) {
      acc.push(node);
    }
    for (const key of Object.keys(node)) {
      if (key !== '@type') collectOrganizationNodes(node[key], acc);
    }
  }
  return acc;
}

/** Does a present sameAs already cover every canonical profile URL? */
function sameAsCovering(sameAs) {
  return Array.isArray(sameAs) && ORG_SAME_AS.every((url) => sameAs.includes(url));
}

/**
 * Top one existing Organization node off to the prescribed key set, in place
 * (mutation, not replacement — hand-authored extras survive). Returns whether
 * anything changed so untouched blocks keep their exact original bytes.
 * Key policies are documented at stampOrganizationLd rule 3; they mirror
 * organizationNodeProblems() (law (c)) exactly — emitter and law one census.
 */
function topOffOrganizationNode(org, slug) {
  let touched = false;
  const fill = (key, value) => {
    if (org[key] == null) {
      org[key] = value;
      touched = true;
    }
  };
  fill('name', ORG_NAME);
  fill('logo', orgLogoCanon(slug));
  fill('url', ORG_URL_CANON);
  if (typeof org.license !== 'string' || org.license !== ORG_LICENSE_SPDX) {
    org.license = ORG_LICENSE_SPDX;
    touched = true;
  }
  if (org.url !== ORG_URL_CANON) {
    org.url = ORG_URL_CANON;
    touched = true;
  }
  if (org.sameAs == null) {
    org.sameAs = [...ORG_SAME_AS];
    touched = true;
  } else if (!sameAsCovering(org.sameAs)) {
    org.sameAs = Array.isArray(org.sameAs)
      ? [...org.sameAs, ...ORG_SAME_AS.filter((url) => !org.sameAs.includes(url))]
      : [...ORG_SAME_AS];
    touched = true;
  }
  return touched;
}

/**
 * Law (c)'s census of one post-build Organization node: the five prescribed
 * keys and their canonical values, as `missing:*` / `divergent:*` labels
 * (empty array = complete). The emitter and this checker are the two readers
 * of one law — change one, the other convicts in the next build.
 */
function organizationNodeProblems(org) {
  const problems = [];
  if (org.name == null) problems.push('missing:name');
  else if (org.name !== ORG_NAME) problems.push(`divergent:name(${JSON.stringify(org.name)})`);
  if (org.url == null) problems.push('missing:url');
  else if (org.url !== ORG_URL_CANON) problems.push(`divergent:url(${JSON.stringify(org.url)})`);
  const logoUrl =
    typeof org.logo === 'string' ? org.logo : org.logo && typeof org.logo.url === 'string' ? org.logo.url : null;
  if (org.logo == null) problems.push('missing:logo');
  else if (!/^https?:\/\//.test(logoUrl ?? ''))
    problems.push(`divergent:logo(${JSON.stringify(org.logo)})`);
  if (org.sameAs == null) problems.push('missing:sameAs');
  else if (!sameAsCovering(org.sameAs))
    problems.push(`divergent:sameAs(${JSON.stringify(org.sameAs)})`);
  if (org.license == null) problems.push('missing:license');
  else if (org.license !== ORG_LICENSE_SPDX)
    problems.push(`divergent:license(${JSON.stringify(org.license)})`);
  return problems;
}

// cpSync filter: keep the deployable site, drop authoring artifacts
// (BUILD_LOG.md / SITE.md / PROMPTS.md / REGEN_PLAN.md, any *.worklog.md, any
// review file, and reviews/ dirs). These are internal working notes — a change
// manifest that names unresolved ambiguities and a kit's wrong contrast claims
// has no business on the public site. Dotfiles go too (R-WEBSITE-08): the
// per-kit authoring strays (.stylelintrc.json ×3, .htaccess ×2, a
// .browserslistrc that is actually a JSON blob of invented features, an
// img/.gitkeep made redundant when every kit's real img/og.png landed) ride
// the recursive copy into the Pages artifact. The .htaccess pair was checked
// for deployability BEFORE dropping: GitHub Pages never runs Apache — its 404
// story is the root 404.html + error-shim (both separately shipped) — and even
// on an Apache mirror those files' ErrorDocument paths name /sites/<slug>/,
// the repo layout the deployed artifact does not have. Nothing in tools/,
// test/, docs or CI references .htaccess at all. test/csp-gate.test.mjs law
// 10 pins zero dotfiles in the built tree and reds on planted strays.
// Kept inside the function on purpose: `keepInSite` is called from top-level
// code far above this point, and a module-level `const` would still be in its
// temporal dead zone at that moment (function declarations hoist, `const` does
// not).
function keepInSite(src) {
  const base = basename(src);
  if (base.startsWith('.')) return false;
  if (base === 'reviews') return false;
  // S-web-029 (finding phlix-website-030): the per-kit crawler pairs were
  // pruned out of sites/, and this leg keeps the prune durable. RFC 9309
  // fetches robots.txt — and reads its `Sitemap:` line — at the HOST root
  // only, so a kit-directory copy is inert bytes wherever it ships; and a
  // committed per-kit sitemap.xml is exactly the stale-artifact class the
  // phlix-website-016/-017 census convicted. The crawler surfaces that mean
  // something are all build-generated: dist/robots.txt + dist/sitemap.xml
  // (the host-root pair) and the regenerated dist/<slug>/sitemap.xml slices.
  if (base === 'robots.txt' || base === 'sitemap.xml') return false;
  // Directories are walked (their files are judged individually); everything
  // else must carry a known-deployable extension. An allowlist, not a name
  // denylist: a new authoring stray (NOTES.md, README.md, ...) stays out of
  // dist/ by default instead of riding the copy until someone names it.
  if (statSync(src).isDirectory()) return true;
  // webp ships today (measured on the built tree), so it joins the set.
  return /\.(?:html|css|js|json|xml|txt|png|svg|woff2|webmanifest|ico|webp)$/i.test(base);
}

/**
 * The root page is the value-prop landing (review website__newcomer
 * M-WEBSITE-05: it used to be a bare skin gallery with no hero and no path to
 * install). Its hero copy and install command are hand-authored IN THE
 * TEMPLATE — like the 404 fallback link, the build is what keeps them honest:
 * if content.json and the template drift apart in either direction, fail loud
 * instead of shipping a landing page that quietly contradicts its own SSOT.
 * Whitespace is folded on both sides because prettier re-wraps long prose
 * lines in HTML; it never changes the words.
 */
function assertLandingHero(template) {
  const foldWs = (s) => s.replace(/\s+/g, ' ').trim();
  const folded = foldWs(template);
  const c = LANDING_CONTENT;
  // The headline must be the H1 specifically — a stray occurrence anywhere
  // else on the page (a <title>, say) is not a value-prop heading. Proven
  // necessary by law 7 of test/root-value-prop.test.mjs: an h1-substitution
  // mutation sails past a bare includes() because the title carries the words.
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(template);
  if (!h1 || foldWs(h1[1].replace(/<[^>]*>/g, '')) !== foldWs(c.hero.headline)) {
    throw new Error(
      `build: root index.html no longer carries the hero headline from shared/content.json ` +
        `IN ITS <h1> (expected ${JSON.stringify(c.hero.headline)}) — ` +
        `the landing page's value prop and its SSOT have drifted.`,
    );
  }
  for (const [what, needle] of [
    ['hero subheadline', c.hero.subheadline],
    ['install command (install.primary.command)', c.install.primary.command],
    [
      'install checksum (install.primary.sha256)',
      c.install.primary.sha256,
    ],
    [
      'install checksum verify command (install.primary.verify_command)',
      c.install.primary.verify_command,
    ],
    ['install docs link (install.docs_url)', c.install.docs_url],
    ...c.install.other_platforms.links.map((l) => [
      `install alt-platform link (${l.label})`,
      l.url,
    ]),
    ['secondary CTA href', c.hero.secondary_cta.href],
  ]) {
    if (!folded.includes(foldWs(needle))) {
      throw new Error(
        `build: root index.html no longer carries the ${what} from shared/content.json — ` +
          `the landing hero and its SSOT have drifted. Keep them byte-equal ` +
          `(same discipline as the 404 no-JS fallback link).`,
      );
    }
  }
  // The primary CTA must resolve on the root page. Its target comes from the
  // SSOT itself: since M-WEBSITE-05 that is an on-page anchor (a fragment link
  // cannot 404); the historic value named a /download path that never existed.
  const ctaHref = c.hero.primary_cta.href;
  if (!/^#.+/.test(ctaHref)) {
    throw new Error(
      `build: shared/content.json hero.primary_cta.href is ${JSON.stringify(ctaHref)} — ` +
        `the root landing's primary CTA must be an on-page #anchor (site-absolute paths ` +
        `like /download have no target at the Pages root).`,
    );
  }
  if (!template.includes(`href="${ctaHref}"`) || !template.includes(`id="${ctaHref.slice(1)}"`)) {
    throw new Error(
      `build: root index.html lost the primary CTA (href="${ctaHref}") or its target ` +
        `section (id="${ctaHref.slice(1)}") — the landing page must offer a working path to get Phlix.`,
    );
  }
}

/**
 * Emit a build-generated data manifest into dist/assets/js/. Manifests are
 * FILES, never inline `<script>` blobs: the shipped CSP runs script-src
 * 'self' (review website__writer R-WEBSITE-06), so inline executables would
 * be silently refused by the browser. The pages' own scripts are deferred,
 * and a classic `<script src>` in <head> executes during parsing — the
 * manifest is on `window` before any consumer runs.
 */
function writeManifest(name, content) {
  const dir = join(DIST, 'assets', 'js');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), content, 'utf8');
}

/**
 * Static gallery markup (S-website-17, findings phlix-website-023 + -019).
 *
 * The root page used to ship an EMPTY #variants-container and let gallery.js
 * render every card at first paint: no JavaScript, no links — the brand-kit
 * sites were invisible to a script-less browser, to curl, and to any crawler
 * that refuses to execute page JS. The build now emits the full card list as
 * semantic `<li>` markup from the SAME kit summary data it writes into
 * assets/js/kit-manifest.js, in the same order; gallery.js keeps only what
 * JavaScript is actually for — the featured-first showcase, the count, and
 * lazy iframe previews (and still renders the whole grid itself if no static
 * markup shipped, e.g. a repo-opened page or a fixture root).
 *
 * Card links use the canonical directory form `./<slug>/` — the one form
 * <link rel="canonical"> and sitemap.xml already speak — so a card click
 * never travels through an `index.html` suffix that Pages would 301.
 *
 * Previews are the one thing static markup deliberately omits: a card
 * carries its accent-tinted panel and its text, but firing 79 iframe loads
 * at a visitor who chose not to run JS would be hostile. gallery.js adds
 * them lazily on first intersection.
 */

/** Mirror of gallery.js's chip palette (that file is a browser classic
 *  script, not importable here). Drift between the two would only shift the
 *  accent-chip pick of the DYNAMIC fallback renderer, never the shipped
 *  dist page, so the mirror is deliberate — keep both honest in review. */
function galleryHexLum(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function galleryChipPalette(colors, accent) {
  const cols = (colors || []).filter((c) => {
    const l = galleryHexLum(c);
    return l > 0.22 && l < 0.9;
  });
  return cols.length ? cols : [accent];
}

function escAttr(s) {
  return String(s == null ? '' : s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}

/**
 * Per-kit card accent (finding phlix-website-039, step phlix-website::S-web-038):
 * the kit's own accent, else the FIRST COLOUR OF ITS OWN PALETTE — never an
 * inherited root-page lime. The manifest completeness gate above throws for any
 * shipped kit missing accent or colours, so this chain only carries fixture
 * stubs; it exists so a stub degrades to its own colours instead of minting a
 * false Phlix-lime brand. gallery.js carries the mirror for the dynamic
 * renderer (same deliberate-duplication discipline as galleryChipPalette).
 */
function cardAccentHex(kit) {
  return kit.accent || (Array.isArray(kit.colors) && kit.colors[0]) || 'currentColor';
}

/** One <li> per kit — the no-JS / crawler view, same classes as renderKitCard. */
function galleryCardStatic(kit) {
  const built = !!kit.built;
  const slug = escAttr(kit.slug);
  const name = escAttr(kit.name || kit.slug);
  const accent = escAttr(cardAccentHex(kit));
  // S-web-018 (finding phlix-website-019): the .set-tag foreground is picked
  // by the shared legibility helper — the error-shim's contrast model — not
  // hard-painted --bg-deep. gallery.js carries the mirror for the dynamic
  // renderer; test/set-tag-legibility.test.mjs pins both.
  const setTagFg = escAttr(chipTextColor(cardAccentHex(kit)));
  const tagline = escAttr(kit.tagline || kit.archetype || '');
  const personality = Array.isArray(kit.personality) ? kit.personality.slice(0, 3) : [];
  const colors = (kit.colors || []).slice(0, 6);
  const chipCols = galleryChipPalette(kit.colors, cardAccentHex(kit));

  const taglineHtml = tagline ? `<div class="variant-variation">${tagline}</div>` : '';
  const personalityHtml = personality.length
    ? `<div class="variant-personality">${personality
        .map(
          (p, i) =>
            `<span class="chip" style="--chip-color:${escAttr(chipCols[i % chipCols.length])}">${escAttr(p)}</span>`,
        )
        .join('')}</div>`
    : '';
  const swatchHtml = colors
    .map((c) => `<span class="swatch" style="background:${escAttr(c)}"></span>`)
    .join('');
  const statusHtml = built
    ? '<span class="set-tag">Live</span>'
    : '<span class="status-tag pending-tag">Pending</span>';

  const previewHtml = built
    ? `
          <div class="preview-container">
            <div class="placeholder"></div>
            <div class="preview-overlay"></div>
          </div>`
    : `
          <div class="preview-container">
            <div class="pending">Site not built yet</div>
          </div>`;

  const infoHtml = `
        <div class="variant-info">
          <div class="variant-name">${name}</div>
          ${taglineHtml}
          ${personalityHtml}
          <div class="variant-swatches">
            ${statusHtml}
            ${swatchHtml}
          </div>
        </div>`;

  const card = built
    ? `<a class="variant-card" href="./${slug}/" title="${name}" style="--set-color: ${accent}; --set-tag-fg: ${setTagFg}">${previewHtml}${infoHtml}
      </a>`
    : `<div class="variant-card unbuilt" tabindex="-1" title="${name} (site not built yet)" style="--set-color: ${accent}; --set-tag-fg: ${setTagFg}">${previewHtml}${infoHtml}
      </div>`;

  return `      <li class="variant-item" data-slug="${slug}" data-built="${built ? '1' : '0'}">
        ${card}
      </li>`;
}

function galleryStaticHtml(kits) {
  return `<ul class="variants-grid" id="variants-static" aria-label="Brand-kit sites">
${kits.map(galleryCardStatic).join('\n')}
        </ul>`;
}

// See STATIC_GALLERY_ANCHOR by the top consts for why the template anchor is a
// fail-loud contract (phlix-website-023).
function injectStaticGallery(html, kits) {
  if (!html.includes('id="variants-container"')) {
    // A stub/fixture root with no gallery section at all (test builders
    // write these): nothing to inject — the contract lives in the real page.
    return html;
  }
  if (!html.includes(STATIC_GALLERY_ANCHOR)) {
    throw new Error(
      `build: index.html ships #variants-container without the static-gallery anchor ` +
        `${STATIC_GALLERY_ANCHOR} — index.html and tools/build.mjs drifted, and the ` +
        `root gallery would silently regress to JS-only cards (phlix-website-023).`,
    );
  }
  const out = html.replace(STATIC_GALLERY_ANCHOR, galleryStaticHtml(kits));
  // The S-website-17 acceptance censuses, as fail-loud build laws:
  const cards = (out.match(/class="variant-card/g) || []).length;
  if (cards !== kits.length) {
    throw new Error(
      `build: static gallery shipped ${cards} card(s) for ${kits.length} kit(s) — ` +
        `a kit lost its no-JS link (phlix-website-023).`,
    );
  }
  if (/href="[^"]*\/index\.html"/.test(out)) {
    throw new Error(
      `build: a root gallery link uses the non-canonical ./<slug>/index.html form — ` +
        `card href, <link rel="canonical"> and sitemap.xml must agree on ./<slug>/ ` +
        `(phlix-website-019).`,
    );
  }
  return out;
}

function indexPage(kits) {
  const template = readFileSync(resolve(ROOT, 'index.html'), 'utf8');
  assertLandingHero(template);
  if (!template.includes('</head>')) {
    throw new Error('build: root index.html is missing a </head> to inject site data');
  }
  // The shipped template points at shared/assets/js/gallery.js so it also runs
  // when opened straight from the repo (where the manifest is absent and the
  // page shows its build hint); in dist/ that source lives at
  // assets/js/gallery.js. Test fixtures with stub roots carry no such
  // reference — rewriting nothing is fine there; the PIN that the real
  // template loads the renderer lives in root-value-prop law 5 and the
  // dist-side assertions in csp-gate law 5 (a builder that silently accepted
  // a reference-less REAL page is caught there, by the real page).
  const html = injectStaticGallery(
    template.replace('shared/assets/js/gallery.js', 'assets/js/gallery.js'),
    kits,
  );
  writeManifest('kit-manifest.js', `window.__PHLIX_KITS__=${JSON.stringify(kits)};`);
  // The ceremony rides before the manifest script (both land at </head>): the
  // meta block is head content, the script is head content that follows it.
  // S-web-013 (finding phlix-website-014): the manifest parse is not needed to
  // paint the head, so it rides DEFER like the page's other head scripts —
  // gallery.js reads window.__PHLIX_KITS__ at DOMContentLoaded, after all
  // deferred scripts execute.
  return stampRootMeta(html).replace(
    '</head>',
    `  <script defer src="assets/js/kit-manifest.js"></script>\n</head>`,
  );
}

/**
 * Stamp the social/SEO ceremony onto the root landing (finding phlix-website-010,
 * S-website-11). Every kit page carries canonical/og/twitter tags; the page that
 * actually gets shared — the site home — carried none, so links to the root
 * rendered as bare text in embeds while links to any kit previewed correctly.
 *
 * The ceremony is a BUILD stamp, not template text, because its values are facts
 * the build already owns: SITE_URL supplies canonical/og:url (a hand-typed copy
 * would rot on a host move — the same reason 404.html's fallback link is pinned
 * against SITE_URL), and the page's own <title>/description meta supply the
 * og/twitter title+description — parsed from the template, never re-typed, so
 * the template stays the single source for the copy.
 *
 * Fail-loud law: a template that pre-answers the stamp (a hand-authored
 * canonical/og:/twitter: tag) throws. A double ceremony ships conflicting
 * values to crawlers, and quietly overwriting an author's tags would launder the
 * drift instead of surfacing it.
 */
function stampRootMeta(html) {
  if (
    /rel=("|')canonical\1/.test(html) ||
    /property=("|')og:/.test(html) ||
    /name=("|')twitter:/.test(html)
  ) {
    throw new Error(
      `build: root index.html already carries a canonical/og/twitter tag — ` +
        `the root ceremony (S-website-11) is a build stamp and refuses to double-stamp`,
    );
  }
  const titleMatch = /<title>([^<]*)<\/title>/.exec(html);
  if (!titleMatch) {
    throw new Error('build: root index.html has no <title> to derive og:title from (S-website-11)');
  }
  // Prettier wraps the long description attribute across lines; \s+ spans the
  // newlines so the parse reads the template as authored, not as single-line.
  const descMatch = /<meta\s+name="description"\s+content="([^"]*)"/.exec(html);
  if (!descMatch) {
    throw new Error(
      'build: root index.html has no description meta to derive og:description from (S-website-11)',
    );
  }
  const canonical = `${SITE_URL}/`;
  const imageUrl = `${SITE_URL}/assets/img/${ROOT_OG_IMAGE}`;
  const block = [
    `    <link rel="canonical" href="${canonical}" />`,
    ``,
    `    <!-- Open Graph / Twitter card: stamped by tools/build.mjs (S-website-11);`,
    `         the root has no og.png, so the card rides the shipped screenshot .webp. -->`,
    `    <meta property="og:type" content="website" />`,
    `    <meta property="og:site_name" content="Phlix" />`,
    `    <meta property="og:url" content="${canonical}" />`,
    `    <meta property="og:title" content="${titleMatch[1]}" />`,
    `    <meta property="og:description" content="${descMatch[1]}" />`,
    `    <meta property="og:image" content="${imageUrl}" />`,
    ``,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${titleMatch[1]}" />`,
    `    <meta name="twitter:description" content="${descMatch[1]}" />`,
    `    <meta name="twitter:image" content="${imageUrl}" />`,
  ].join('\n');
  return html.replace('</head>', () => `${block}\n  </head>`);
}

/**
 * The root 404.html — GitHub Pages serves exactly one per Pages site, so this
 * is the only error document the host will ever hand back. Its path-sniffing
 * shim (assets/js/error-shim.js, a file since R-WEBSITE-06) reads the injected
 * manifest, works out which kit the requested path belongs to, and swaps in
 * that kit's own sites/<slug>/404.html (URL preserved) or renders a kit-tinted
 * generic 404.
 *
 * The shim/manifest src is SITE-ABSOLUTE (`<BASE_PATH>/assets/js/...`), not
 * host-qualified and not relative. Pages serves this document for arbitrary
 * deep URLs, so a relative src would resolve against the requested path
 * instead of the publish root. The fully-qualified SITE_URL form — the old
 * weld — fixed that but welded the HOST in: on any off-host mirror the src
 * points back at the canonical origin, `script-src 'self'` vetoes the
 * cross-origin script, and the mirror silently loses its 404 story (finding
 * phlix-website-036, S-web-035). The site-absolute form resolves against the
 * serving host's own base path — correct on the canonical host and on every
 * mirror that mounts the site where the host path allows, always same-origin,
 * so the CSP never has to veto the story away. Stub fixture roots may lack the
 * reference; the real template is pinned by csp-gate law 5.
 */
function errorPage(kits) {
  const template = readFileSync(resolve(ROOT, '404.html'), 'utf8');
  if (!template.includes('</head>')) {
    throw new Error('build: root 404.html is missing a </head> to inject site data');
  }
  // The no-JS fallback link is hard-coded in 404.html; if site.url ever moves,
  // that link silently rots — fail the build instead.
  //
  // It is the FULLY-QUALIFIED url, not the site-absolute `${BASE_PATH}/`.
  // Pages serves this one document for any missing path, so a relative href
  // would resolve against the requested URL rather than against 404.html; and
  // the site-absolute form, correct as it is in a browser, is unresolvable to
  // the offline `links` gate, which reads it as the filesystem path
  // "phlix-website/" and reports it broken. The absolute URL is the only
  // spelling that is right for both, and checking it against SITE_URL rather
  // than BASE_PATH also pins the host, not just the base path.
  const fallbackHref = `href="${SITE_URL}/"`;
  if (!template.includes(fallbackHref)) {
    throw new Error(
      `build: root 404.html no-JS gallery link does not match site.url ` +
        `(expected ${fallbackHref} for ${SITE_URL})`,
    );
  }
  const html = template.replace(
    'shared/assets/js/error-shim.js',
    `${BASE_PATH}/assets/js/error-shim.js`,
  );
  const manifestSrc = `${BASE_PATH}/assets/js/error-manifest.js`;
  writeManifest(
    'error-manifest.js',
    `window.__PHLIX_404__=${JSON.stringify({ base: BASE_PATH, kits })};`,
  );
  // S-web-013 (finding phlix-website-014): defer, same law as the root
  // kit-manifest — the shim script already rides defer in the 404 template,
  // and a deferred manifest executes before DOMContentLoaded, so the shim
  // always sees window.__PHLIX_404__ while the head still paints unblocked.
  return html.replace('</head>', `  <script defer src="${manifestSrc}"></script>\n</head>`);
}

function fixSymlinks(dir, distDir = DIST) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory() && !entry.isSymbolicLink()) {
      fixSymlinks(fullPath, distDir);
    } else if (entry.isSymbolicLink()) {
      const target = readlinkSync(fullPath);
      const resolvedTarget = resolve(dir, target);
      if (!resolvedTarget.startsWith(distDir)) {
        rmSync(fullPath);
        if (existsSync(resolvedTarget)) {
          if (statSync(resolvedTarget).isDirectory()) {
            cpSync(resolvedTarget, fullPath, { recursive: true, dereference: true });
          } else {
            cpSync(resolvedTarget, fullPath);
          }
        }
      }
    }
  }
}

/**
 * Recursively find and minify all CSS files in a directory.
 */
function minifyCssDir(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      minifyCssDir(fullPath);
    } else if (entry.isFile() && entry.name.endsWith('.css')) {
      const css = readFileSync(fullPath, 'utf8');
      const minified = minifyCss(css);
      writeFileSync(fullPath, minified, 'utf8');
    }
  }
}

/**
 * Inject the CSP meta tag as the FIRST element of <head> in every HTML file
 * under `dir`, and return how many files were stamped.
 *
 * Position is the point: a meta CSP governs only content that appears after it
 * during parsing, so any <script>/<link> that precedes the tag would load
 * ungoverned. Head-first also beats the build's own manifest injection (which
 * rides at </head>), pinning the policy over every script and style the page
 * goes on to load.
 *
 * Every miss is a hard build failure, never a silent partial ship: zero HTML
 * found, a page without <head>, or a page that already carries the tag (a
 * double injection would ship two conflicting policies — the first wins) all
 * throw with the offending path.
 */
function injectCspMeta(dir) {
  const files = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const fullPath = join(d, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.isFile() && entry.name.endsWith('.html')) files.push(fullPath);
    }
  };
  walk(dir);
  if (files.length === 0) {
    throw new Error(`build: CSP injection found no HTML under ${dir} — the site did not ship`);
  }
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    if (html.includes(CSP_META_TAG)) {
      throw new Error(`build: CSP meta already present in ${file} — refusing to double-inject`);
    }
    const head = /<head\b[^>]*>/i.exec(html);
    if (!head) {
      throw new Error(`build: ${file} has no <head> to carry the CSP meta`);
    }
    const at = head.index + head[0].length;
    writeFileSync(file, html.slice(0, at) + `\n` + CSP_META_TAG + html.slice(at), 'utf8');
  }
  return files.length;
}

/**
 * The hero face of one kit: `{ family, weight }` — the face the first paint
 * actually needs (S-web-012, finding phlix-website-013).
 *
 * Role order is `headline`, then `display`, then `body`, because that is what
 * the shipped CSS consumes for the h1: every built site's base.css carries
 * `font-family: var(--font-headline)` on its heading rules, and the corpus's
 * role-less kits (android-dreams, and the six whose `fonts{}` never made it
 * past a different dialect) still name their hero in `display`.
 *
 * The WEIGHTS are the role's declared ones, in ascending order, and the face
 * stamped is the first of them the site's OWN shipped CSS declares: h1 rules
 * in the corpus use 300–700, and of the 63 built kits whose h1 carries a
 * readable weight, 51 use the role's lightest declared weight and 12 a heavier
 * one the role also declares — so the lightest is the right first guess, but a
 * handful of sites (holographic-future, void-walker) vend only part of the
 * weight ladder their kit names, and a preload for a file no stylesheet points
 * at would burn bandwidth on a face the page never paints. Weights the role
 * does not declare are never candidates: that is the same lie the vendor-fonts
 * clamp guard refuses.
 *
 * Both kit font dialects are read: `family`/`weight` (the shape 71 kits and
 * tools/vendor-fonts.mjs speak) and `name`/`weights` (the older shape a few
 * kits carry). A kit naming no resolvable family yields null and its site is
 * simply unstamped.
 */
function kitHeroFace(kit) {
  const fonts = kit && typeof kit === 'object' ? kit.fonts : null;
  if (!fonts || typeof fonts !== 'object') return null;
  for (const role of ['headline', 'display', 'body']) {
    const spec = fonts[role];
    if (!spec || typeof spec !== 'object') continue;
    const family = typeof spec.family === 'string' ? spec.family : typeof spec.name === 'string' ? spec.name : null;
    if (!family) continue;
    const declared = Array.isArray(spec.weight) ? spec.weight : Array.isArray(spec.weights) ? spec.weights : [spec.weight ?? spec.weights];
    const weights = declared
      .filter((w) => w != null && /^\d+$/.test(String(w).trim()))
      .map((w) => String(+String(w).trim()))
      .filter((w, i, all) => all.indexOf(w) === i)
      .sort((a, b) => +a - +b);
    return { family, weights: weights.length ? weights : ['400'] };
  }
  return null;
}

/**
 * The hero-face preload pass (finding phlix-website-013, S-web-012).
 *
 * The audit measured ZERO `rel="preload"` anywhere in dist/: every kit page
 * discovers its hero face only when the browser has parsed, downloaded and
 * applied base.css — one full stylesheet round-trip deep into the critical
 * path. The cure is the standard one: name the file in <head> and let the
 * preload scanner start the fetch beside the CSS.
 *
 * Scope is deliberately narrow, and each limit is a measured one:
 *
 *  - ONE face per page: the hero face. The kit's `headline` role is what the
 *    corpus's h1 rules actually consume (`font-family: var(--font-headline)`
 *    in every built site's base.css), so its lightest weight the site's own
 *    CSS really declares is what the first paint needs. Preloading every face
 *    a kit declares would spend bandwidth on faces below the fold and re-grow
 *    the TBT cost the root gallery's own preload experiment measured and
 *    refused (test/csp-gate.test.mjs law 8: paired CI runs, preload made TBT
 *    worse, not better). That refusal is scoped to the gallery page, which
 *    rides a SINGLE ranged variable face for Syne — five per-weight preloads
 *    against one variable binary is exactly the re-decode shape that
 *    regressed; the kit pages ship static per-weight binaries, where one
 *    preload names one fetch. The root landing and the root 404 shim are
 *    therefore NOT stamped.
 *  - kit pages only, and only a page whose own shipped bytes really declare
 *    the face at that weight: the href is resolved from the @font-face block
 *    in the site's OWN CSS (managed vendor-fonts block or hand-authored
 *    layer) and, when no stylesheet carries it, from the PAGE's own inline
 *    <style> — the hand-authored layer two kits wrote into the page itself
 *    (r1 MAJOR-1) — so a preload can never name a file the page does not use.
 *  - only a face whose pool binary actually ships in dist/assets/fonts/.
 *
 * The href is `../assets/fonts/...` — the exact scheme the corpus's own kit
 * pages already speak for pool binaries (the `../assets/fonts/barlow-*` refs
 * across sites/ HTML): the pool publishes at the DIST ROOT, and a page at
 * `dist/<slug>/x.html` reaches it one level up. All kit pages are top-level
 * files, so the one depth holds corpus-wide with no BASE_PATH coupling. The
 * stamp runs after the fingerprint pass and its href carries no `?v=` — fonts
 * are content-named upstream and GitHub Pages revalidates them; a stamped
 * preload would imply a cache law this pass does not own.
 *
 * Returns { pages, faces } so the build summary states the denominator. A page
 * whose hero face cannot be resolved is a miss, not a failure. Measured at
 * HEAD, the unstamped set is by construction, not by accident: the root
 * landing and root 404 (the gallery's measured refusal), the built kits that
 * ship NO self-hosted pool face at all (13 of them — nothing to preload), and
 * `terraform`, whose face blocks carry no `font-weight` and whose kit names no
 * `fonts{}` role (r1 MAJOR-1: the note must state the denominator the build
 * really produces, not a category that does not exist in the corpus). The
 * kit-page law in test/font-unicode-preload.test.mjs convicts a real corpus
 * that lost its stamps by shrinking the page count, not by throwing here.
 */
function stampHeroFontPreloads(distDir, heroFacesBySlug) {
  const TAG = (href) => `  <link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin>\n`;

  // A preload may only name a binary that really ships.
  const poolShips = (file) => {
    const abs = join(distDir, 'assets', 'fonts', file);
    return existsSync(abs) && statSync(abs).isFile();
  };

  // slug → the hero woff2 filename, resolved from each site's shipped CSS
  // against the kit's declared hero weights, lightest declared first.
  const heroBySite = new Map();
  // Slugs no shipped stylesheet resolves: the hand-authored layer is not
  // always a stylesheet. Two kits (neon-blossom, pastel-dreamscape) write
  // their hero @font-face blocks into an inline <style> in the page itself,
  // so their pages are resolved from their OWN bytes below — the same mine,
  // pointed at the page instead of css/ (r1 MAJOR-1).
  const inlineLayer = new Map();
  for (const [slug, want] of heroFacesBySlug) {
    if (!want || !existsSync(join(distDir, slug))) continue;
    const cssDir = join(distDir, slug, 'css');
    let file = null;
    if (existsSync(cssDir)) {
      for (const weight of want.weights) {
        file = heroFaceFile(cssDir, want.family, weight);
        if (file) break;
      }
    }
    if (file && poolShips(file)) heroBySite.set(slug, file);
    else inlineLayer.set(slug, want);
  }

  let pages = 0;
  const faces = new Set();
  const stampPage = (slug, name, block) => {
    const file = join(distDir, slug, name);
    const html = readFileSync(file, 'utf8');
    if (hasFontPreloadLink(html)) {
      throw new Error(
        `build: ${slug}/${name} already carries a font preload — refusing to double-inject ` +
          `(S-web-012: the build is the single preload emitter for kit pages).`,
      );
    }
    // Position is the point, and it is the CSP meta, not <head>: a meta CSP
    // governs only what appears AFTER it during parsing (see injectCspMeta),
    // so a preload stamped head-first would be the one fetch on the page the
    // shipped `font-src 'self'` cannot reach. Ride immediately behind the
    // tag — earliest lawful slot, and still ahead of every stylesheet link.
    const csp = html.indexOf(CSP_META_TAG);
    if (csp === -1) {
      throw new Error(
        `build: ${slug}/${name} carries no CSP meta to follow — the hero-face preload ` +
          `(S-web-012) must ride after the policy that governs it.`,
      );
    }
    const at = csp + CSP_META_TAG.length;
    writeFileSync(file, html.slice(0, at) + '\n' + TAG(`../assets/fonts/${block}`) + html.slice(at), 'utf8');
    pages += 1;
    faces.add(block);
  };

  for (const [slug, block] of heroBySite) {
    const dir = join(distDir, slug);
    for (const name of readdirSync(dir).filter((n) => n.endsWith('.html')).sort()) {
      stampPage(slug, name, block);
    }
  }
  for (const [slug, want] of inlineLayer) {
    const dir = join(distDir, slug);
    for (const name of readdirSync(dir).filter((n) => n.endsWith('.html')).sort()) {
      // The page's own inline <style> blocks, mined per declared weight.
      const styles = [...readFileSync(join(dir, name), 'utf8').matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
        .map((m) => m[1])
        .join('\n');
      let file = null;
      for (const weight of want.weights) {
        file = heroFaceFromCssText(styles, want.family, weight);
        if (file) break;
      }
      if (file && poolShips(file)) stampPage(slug, name, file);
    }
  }
  return { pages, faces: faces.size };
}

/**
 * True when the page already carries a font preload, whatever spelling the
 * author used. The naive `rel="preload" ... as="font"` literal only catches
 * one attribute order and one quoting (r1 MINOR-3: `<link as="font" ...
 * rel="preload">` and `<link rel=preload ... as=font>` both slipped past it
 * and shipped two preloads for one binary), so every <link> tag is matched
 * and its `rel` and `as` read independently — quoted, single-quoted or bare.
 */
function hasFontPreloadLink(html) {
  const attr = (tag, name) => {
    const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>/]+))`, 'i'));
    return m ? (m[1] ?? m[2] ?? m[3]).trim().toLowerCase() : null;
  };
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    if (attr(m[0], 'rel') === 'preload' && attr(m[0], 'as') === 'font') return true;
  }
  return false;
}

/**
 * The woff2 filename a CSS text declares for `family` at `weight`, read from
 * every stylesheet under the site's css/ tree.
 */
function heroFaceFile(cssDir, family, weight) {
  const sheets = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.css')) sheets.push(p);
    }
  };
  walk(cssDir);
  for (const sheet of sheets.sort()) {
    const file = heroFaceFromCssText(readFileSync(sheet, 'utf8'), family, weight);
    if (file) return file;
  }
  return null;
}

/**
 * The pool woff2 filename `css` declares for `family` at `weight` in an
 * @font-face block — the mine shared by the stylesheet pass and the page's
 * own inline <style> pass (r1 MAJOR-1: the hand layer is not always a file).
 *
 * The declaration order inside an @font-face block varies across the corpus
 * (the hand-authored layer puts `src` before `font-weight`), so the block is
 * matched on its family and weight and then mined for the pool url — never on
 * one fixed property order. The url is read quoted OR unquoted: this runs over
 * dist/, and minifyCss has already dropped the quotes the source carried.
 */
function heroFaceFromCssText(css, family, weight) {
  for (const m of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const body = m[1];
    const declaredFamily = (body.match(/font-family:\s*([^;]+);/) || [])[1]
      ?.trim()
      .replace(/^['"]|['"]$/g, '');
    const declaredWeight = (body.match(/font-weight:\s*([^;]+);/) || [])[1]?.trim();
    if (declaredFamily !== family || declaredWeight !== String(weight)) continue;
    const url = (body.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/) || [])[1];
    const file = url?.match(/assets\/fonts\/([a-z0-9-]+\.woff2)/)?.[1];
    if (file) return file;
  }
  return null;
}

/**
 * Build-time year substitution (finding phlix-website-011, S-website-11): every
 * `{{YEAR}}` token in the emitted HTML becomes the run year, so footers carry an
 * honest current year with no runtime script and no yearly hand-sweep of 1,200+
 * pages (the stale-year backlog this step cleared: six kits shipped 2024/2025
 * footers all through 2026).
 *
 * Sources keep the token; tools/check-meta.mjs rule 10 accepts the token shape
 * and REJECTS hard-coded stale years, so the division of labour is exact: the
 * gate polices sources, the build guarantees dist never ships a page whose footer
 * still says `{{YEAR}}` to a visitor — residue throws, house fail-loud law.
 *
 * Returns { pages, tokens, year } so the build summary states the denominator;
 * pages with no token are untouched and uncensored by this pass.
 */
function expandYearTokens(dir) {
  const files = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const fullPath = join(d, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.isFile() && entry.name.endsWith('.html')) files.push(fullPath);
    }
  };
  walk(dir);
  const year = String(new Date().getFullYear());
  let pages = 0;
  let tokens = 0;
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    const hits = html.split(YEAR_TOKEN).length - 1;
    if (hits === 0) continue;
    writeFileSync(file, html.replaceAll(YEAR_TOKEN, year), 'utf8');
    pages += 1;
    tokens += hits;
  }
  const residue = files.filter((file) => readFileSync(file, 'utf8').includes(YEAR_TOKEN));
  if (residue.length) {
    throw new Error(
      `build: year-token law (S-website-11) failed — ${residue.length} page(s) still ` +
        `carry ${YEAR_TOKEN} after expansion:\n` +
        residue.map((f) => `  ✗ ${f.slice(dir.length + 1)}`).join('\n'),
    );
  }
  return { pages, tokens, year };
}

/**
 * Top-off the social-ceremony tags (finding phlix-website-029, S-web-028):
 * og:locale, og:site_name and twitter:site on EVERY emitted page. The audit
 * measured the 2026-12-16 dist build at 0 / 624-of-723 / 2 — the tags were
 * never in any stamping scope, so crawlers saw a locale-less, site-name-less
 * (and on 721 pages account-less) corpus wherever a kit page skipped them.
 *
 * Top-off law, mirroring fix-meta.mjs's value-aware idiom: a tag the page
 * already authors is left BYTE-for-byte untouched — the corpus's kit-name
 * og:site_name variants ("Phlix Thunder Strike") are authored identity, and
 * silently flattening 34 pages onto the product name would launder drift the
 * way the -051 fold refuses to. Only a MISSING tag is inserted, immediately
 * before `</head>`, with the facts from SOCIAL_FACTS (content.json SSOT —
 * never re-typed per page).
 *
 * Fail-loud law (house discipline, as in injectCspMeta): zero HTML found, a
 * page without `</head>`, or a page that ends up NOT speaking each tag
 * exactly once all throw naming the offender — a pass that quietly shipped
 * 79/80 pages and exited 0 is the accounting lie this build was rewritten to
 * refuse.
 *
 * Returns { files, pages, inserted } so the build summary states the
 * denominator: files is every page scanned, pages the ones written, inserted
 * the tag count added (a rebuild of an already-stamped tree reports
 * inserted 0 — the idempotence proof).
 */
function stampSocialMeta(dir) {
  const TAGS = [
    ['property', 'og:locale', SOCIAL_FACTS.locale],
    ['property', 'og:site_name', SOCIAL_FACTS.siteName],
    ['name', 'twitter:site', SOCIAL_FACTS.twitterSite],
  ];
  const presentRe = (attr, name) =>
    new RegExp(`<meta\\b[^>]*\\b${attr}=(["'])${name}\\1`, 'gi');
  const files = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const fullPath = join(d, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.isFile() && entry.name.endsWith('.html')) files.push(fullPath);
    }
  };
  walk(dir);
  if (files.length === 0) {
    throw new Error(`build: social-meta stamp found no HTML under ${dir} — the site did not ship`);
  }
  let pages = 0;
  let inserted = 0;
  for (const file of files) {
    let html = readFileSync(file, 'utf8');
    let addedHere = 0;
    for (const [attr, name, value] of TAGS) {
      if (presentRe(attr, name).test(html)) continue; // authored value survives
      const head = /([ \t]*)<\/head>/i.exec(html);
      if (!head) {
        throw new Error(
          `build: ${file.slice(dir.length + 1)} has no </head> to carry the social-meta ` +
            `ceremony (S-web-028)`,
        );
      }
      const element = `<meta ${attr}="${name}" content="${value}" />`;
      html = html.slice(0, head.index) + `    ${element}\n${head[1]}` + html.slice(head.index);
      addedHere += 1;
    }
    if (addedHere) {
      writeFileSync(file, html, 'utf8');
      pages += 1;
      inserted += addedHere;
    }
  }
  // Post-verify over the final bytes: each tag exactly once on every page.
  const offenders = [];
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    for (const [attr, name] of TAGS) {
      const count = (html.match(presentRe(attr, name)) ?? []).length;
      if (count !== 1) offenders.push(`${file.slice(dir.length + 1)}: ${name} ×${count}`);
    }
  }
  if (offenders.length) {
    throw new Error(
      `build: social-meta stamp law (S-web-028) failed — every emitted page must speak ` +
        `og:locale, og:site_name and twitter:site exactly once:\n` +
        offenders.map((o) => `  ✗ ${o}`).join('\n'),
    );
  }
  return { files: files.length, pages, inserted };
}

/**
 * Fail-loud scan (review website__writer R-WEBSITE-06): the shipped
 * `script-src 'self'` executes NO inline script and no inline event handler,
 * so any such island in dist/ is dead code the browser will silently refuse —
 * the exact shape the site was in before the cure. The invariant is therefore
 * encoded as a build law: zero executable inline scripts and zero `on*=`
 * attributes across every emitted page. Data-only script blocks
 * (application/ld+json, text/template) are exempt because the CSP never
 * executes them; pages' <noscript> prose is untouched.
 *
 * Returns { scanned, exempt } so the caller can state the denominator, and so
 * the exemptions themselves are counted — a scanner whose exempt list had
 * grown to swallow the whole corpus would show up in that number.
 */
function assertNoInlineExecutables(dir) {
  const DATA_ONLY_TYPES = new Set(['application/ld+json', 'text/template']);
  const files = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const fullPath = join(d, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.isFile() && entry.name.endsWith('.html')) files.push(fullPath);
    }
  };
  walk(dir);
  const violations = [];
  let exempt = 0;
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    const rel = file.slice(dir.length + 1);
    for (const m of html.matchAll(/<script\b([^>]*)>/gi)) {
      const attrs = m[1];
      if (/\bsrc\b/i.test(attrs)) continue; // file script — governed by 'self'
      const type = /\btype\s*=\s*["']?([\w/+-]+)/i.exec(attrs);
      if (type && DATA_ONLY_TYPES.has(type[1].toLowerCase())) {
        exempt++;
        continue;
      }
      violations.push(`${rel}: executable inline <script>${type ? ` (type="${type[1]}")` : ''}`);
    }
    for (const m of html.matchAll(/<[a-zA-Z][a-zA-Z0-9-]*\b[^>]*\son[a-z-]+\s*=/g)) {
      violations.push(`${rel}: inline event handler — ${m[0].slice(0, 80)}…`);
    }
  }
  if (violations.length) {
    throw new Error(
      [
        `build: ${violations.length} inline executable script(s)/handler(s) found in dist/, but`,
        `the shipped CSP is script-src 'self' — the browser refuses to run them.`,
        `Extract each island into a js/ file (review website__writer R-WEBSITE-06):`,
        ...violations.slice(0, 20).map((v) => `  ✗ ${v}`),
        violations.length > 20 ? `  … and ${violations.length - 20} more` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  return { scanned: files.length, exempt };
}

// Font-url gate (finding phlix-website-003). Scans every CSS file that landed
// in dist/ and requires each RELATIVE url() reference to resolve to a real
// file within dist/. Skips, by design:
//   * absolute/protocol-relative refs (http:, https:, //) — external assets
//     are a CSP question (see tools/selfcheck.mjs for the authoring-time ban
//     on remote FONT hosts), not a dist-existence question;
//   * data: URIs and any ref containing a fragment (# or %23 — inlining SVG
//     markers reference url(#id) at runtime; the literal url(%23noise) form
//     survives minification inside a data: payload);
//   * query strings (stripped before the existence check).
function assertFontUrlsResolve(dir) {
  const files = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const fullPath = join(d, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.isFile() && entry.name.endsWith('.css')) files.push(fullPath);
    }
  };
  walk(dir);
  const dead = [];
  let checked = 0;
  for (const file of files) {
    const css = readFileSync(file, 'utf8');
    const rel = file.slice(dir.length + 1);
    for (const m of css.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)/g)) {
      const ref = m[2].trim();
      if (!ref) continue;
      if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(ref)) continue; // absolute / protocol-relative
      if (/^data:/i.test(ref)) continue;
      // In-document fragment references, literal or percent-encoded: SVG filter
      // ids (url(#n)) and the %23 form that survives minification inside data:
      // payloads can never be files.
      if (ref.includes('#') || /^%23/i.test(ref)) continue;
      const clean = ref.split('?')[0];
      if (!clean) continue;
      checked++;
      const target = resolve(dirname(file), clean);
      // Must land inside dist/ AND exist. A ref that escapes the deploy root
      // can never be served from it (site CSS lives at dist/<slug>/css/, so
      // the shipped pool is reachable at ../../assets/… from there).
      const inside = target === dir || target.startsWith(dir + sep);
      if (!inside || !existsSync(target)) {
        dead.push(`${rel}: url(${ref}) → ${inside ? 'missing file' : 'escapes dist/'}`);
      }
    }
  }
  if (dead.length) {
    throw new Error(
      [
        `build: ${dead.length} relative url() reference(s) in dist/ do not resolve —`,
        `they would 404 at runtime (finding phlix-website-003). Font refs must use the`,
        `shipped pool scheme ../../assets/fonts/<family>-<weight>-latin.woff2`,
        `(see tools/vendor-fonts.mjs):`,
        ...dead.slice(0, 20).map((d) => `  ✗ ${d}`),
        dead.length > 20 ? `  … and ${dead.length - 20} more` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  return { files: files.length, checked };
}

/**
 * Stamp same-tree CSS/JS references in every emitted HTML page with
 * `?v=<sha8>`, sha8 = first 8 hex chars of the SHA-256 over the referenced
 * file's final bytes in dist/ (finding phlix-website-040, S-website-31).
 *
 * Deliberately NOT touched: data:/javascript:/mailto: URLs, external and
 * protocol-relative URLs (foreign hosts are not ours to version), already
 * versioned refs (a `?` or `#` in the value), root-relative paths (no shipped
 * page uses them under the Pages base path), and refs whose target does not
 * exist in dist/ — dead refs must stay RED for linkcheck, not be laundered.
 *
 * Site-absolute refs under BASE_PATH (the 404 shim + manifest pair,
 * site-absolute so deep URLs resolve on any host — S-web-035) ARE stamped:
 * their pathname under the base path maps into dist/ exactly as the deploy
 * host serves them. The check runs before the root-relative veto because a
 * BASE_PATH ref starts with `/` by definition.
 */
function stampAssetFingerprints(dir) {
  const htmlFiles = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const fullPath = join(d, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.isFile() && entry.name.endsWith('.html')) htmlFiles.push(fullPath);
    }
  };
  walk(dir);
  const hashByPath = new Map();
  const sha8For = (abs) =>
    hashByPath.get(abs) ??
    hashByPath.set(abs, createHash('sha256').update(readFileSync(abs)).digest('hex').slice(0, 8)).get(abs);
  // Bare .css/.js refs only — both quote styles; a value carrying a query or
  // fragment never matches the extension-then-quote shape and stays as-is.
  const ASSET_REF = /\b(href|src)\s*=\s*("|')([^"']*\.(?:css|js))\2/gi;
  let pages = 0;
  let refs = 0;
  const assets = new Set();
  for (const file of htmlFiles) {
    const html = readFileSync(file, 'utf8');
    const stamped = html.replace(ASSET_REF, (whole, attr, quote, ref) => {
      let target;
      if (BASE_PATH && ref.startsWith(`${BASE_PATH}/`)) {
        // Site-absolute under the Pages base path (the 404 shim/manifest pair
        // after S-web-035): maps into dist/ exactly as the deploy host serves
        // it. Must be tested before the root-relative veto below — these refs
        // start with `/` by definition.
        target = join(dir, ref.slice(BASE_PATH.length + 1));
      } else if (/^(?:data:|javascript:|mailto:|#|\/|https?:\/\/)/i.test(ref)) {
        return whole; // scheme-qualified, fragment, or root-relative: not ours to version
      } else {
        target = resolve(dirname(file), ref);
      }
      if (target !== dir && !target.startsWith(dir + sep)) return whole; // escapes dist root
      if (!existsSync(target) || !statSync(target).isFile()) return whole; // dead ref: linkcheck's jurisdiction
      refs += 1;
      assets.add(target);
      return `${attr}=${quote}${ref}?v=${sha8For(target)}${quote}`;
    });
    if (stamped !== html) {
      pages += 1;
      writeFileSync(file, stamped, 'utf8');
    }
  }
  return { pages, refs, assets: assets.size };
}
