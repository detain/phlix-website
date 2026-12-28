#!/usr/bin/env node
/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// selfcheck.mjs — per-kit mechanical gate for the site-regeneration program.
//
//   node tools/selfcheck.mjs            -> dist sweep: every file under dist/
//                                         must be referenced by a live shipped
//                                         page/asset or allowlisted (S-website-29)
//   node tools/selfcheck.mjs --site <slug>
//   node tools/selfcheck.mjs --all
//
// Every check here corresponds to a defect that ACTUALLY SHIPPED on the
// 2026-07-04 authoring pass (see plan_site_regen.md §0 and new_site.md §19).
// The point is to stop 49 authoring agents and 49 reviewers from each
// hand-rolling the same greps — and getting them subtly wrong. The
// `abstract-canvas` pilot hand-rolled these and its link scan used
// `href="[^"#h][^"]*"`, whose `h` (meant to skip `http`) also skipped every
// internal page beginning with h — i.e. `hub.html` was never checked on any
// page.
//
// Exit 1 if any FAIL. WARNs never fail the run: they are judgement calls for a
// human reviewer, not defects.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { globSync } from 'glob';
import { featureDetectIssues } from './feature-detect.mjs';
import { safeStorageIssues } from './safe-storage.mjs';
import { danglingVarRefs } from './dangling-var.mjs';
import { kitDesignTokenDivergences } from './kit-schema.mjs';
import { cssRootTokens } from './kit-css-agreement.mjs';
import { spacingAgreementFindings } from './kit-tokens.mjs';
import {
  contrastPairFindings,
  hoverPairFindings,
  hoverTokenDriftFindings,
  placeholderClaimFindings,
  textUtilityFindings,
} from './contrast-pairs.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');
const SHARED = join(ROOT, 'shared');

const CANONICAL_PAGES = [
  'index.html',
  'features.html',
  'clients.html',
  'download.html',
  'plugins.html',
  'docs.html',
  'hub.html',
  'about.html',
];

// Final-review archive naming (phlix-website-038, step phlix-website::S-web-037).
// The spec name is reviews/REVIEW-FINAL.md; the reversed FINAL-REVIEW.md shipped
// in 18 sites across three layouts. All are accepted (new_site.md §9) so the
// minority is not silently deleted; the census warns on any non-canonical name.
const REVIEW_FINAL_CANONICAL = 'reviews/REVIEW-FINAL.md';
const REVIEW_FINAL_LEGACY = [
  'reviews/FINAL-REVIEW.md',
  'FINAL-REVIEW.md',
  (slug) => `reviews/${slug}/FINAL-REVIEW.md`,
];

// Corpus-governance policy lists (finding phlix-website-039, step
// phlix-website::S-web-038). Both are GRANDFATHER LISTS: the fact they encode
// was measured, not assumed, and each row is a named exception rather than a
// silent allowance. Adding a slug is a documented admission of new debt.
//
//   CONTENT_JSON_MIRROR — the README rule "new kits must not add one":
//   chrome-velocity's sites/<slug>/content.json is the sole per-site content
//   mirror the corpus permits (fix-license-facts.mjs consumes it; the dist
//   sweep allowlists it by name). Nothing enforced that single-ness, so a 2nd
//   mirror could ship green.
//
//   DARK_MODE_SITES — kits declare no dark-mode story at all, yet three site
//   stylesheets carry a unilateral @media (prefers-color-scheme) block:
//   blitzkrieg (css/responsive.css, a no-op "keep the dark theme" :root),
//   thunder-strike (css/theme.css, likewise empty) and obsidian-pulse
//   (css/theme.css, which re-points --color-primary to #00b4ff). Those three
//   are formalized here; a 4th is a FAIL, because an undeclared palette swap
//   is invisible to every contrast law this repo runs (checks 10/26/26b
//   measure the LIGHT cascade).
const CONTENT_JSON_MIRROR = 'chrome-velocity';
const DARK_MODE_SITES = new Set(['blitzkrieg', 'obsidian-pulse', 'thunder-strike']);

/* ── WCAG contrast ─────────────────────────────────────────────────────── */

function parseHex(hex) {
  const h = hex.replace('#', '').trim();
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h;
  if (full.length !== 6 || /[^0-9a-fA-F]/.test(full)) return null;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}

function relativeLuminance([r, g, b]) {
  const lin = [r, g, b]
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

/** WCAG 2.x contrast ratio between two hex colours, or null if unparseable. */
export function contrastRatio(hexA, hexB) {
  const a = parseHex(hexA);
  const b = parseHex(hexB);
  if (!a || !b) return null;
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/* ── checks ────────────────────────────────────────────────────────────── */

function checkSite(slug) {
  const dir = join(SITES, slug);
  const fails = [];
  const warns = [];
  const notes = [];
  const fail = (m) => fails.push(m);
  const warn = (m) => warns.push(m);

  if (!existsSync(dir)) return { slug, fails: [`sites/${slug}/ does not exist`], warns, notes };

  const htmlFiles = readdirSync(dir).filter((f) => f.endsWith('.html'));
  const cssFiles = existsSync(join(dir, 'css'))
    ? readdirSync(join(dir, 'css')).filter((f) => f.endsWith('.css'))
    : [];

  // 1. Page inventory — 8 canonical + 404 (new_site.md §1, §18.1).
  for (const p of CANONICAL_PAGES) {
    if (!htmlFiles.includes(p)) fail(`missing canonical page ${p}`);
  }
  if (!htmlFiles.includes('404.html')) fail('missing 404.html (new_site.md §2A / §18.1)');

  // 2. The bare ` * @copyright` outside a comment — broke 113 of 150 CSS files.
  for (const f of cssFiles) {
    const lines = readFileSync(join(dir, 'css', f), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/^\s*\*\s*@/.test(line)) {
        // Only a defect if it is NOT inside a /* … */ block.
        const before = lines.slice(0, i).join('\n');
        const opens = (before.match(/\/\*/g) || []).length;
        const closes = (before.match(/\*\//g) || []).length;
        if (opens <= closes) fail(`css/${f}:${i + 1} bare "${line.trim()}" outside a comment`);
      }
    });
  }

  // 3. No external font/CDN requests anywhere (new_site.md §7 + CSP).
  for (const f of [...htmlFiles.map((h) => h), ...cssFiles.map((c) => join('css', c))]) {
    const txt = readFileSync(join(dir, f), 'utf8');
    for (const bad of ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr', 'unpkg.com']) {
      if (txt.includes(bad)) fail(`${f} references external host ${bad}`);
    }
  }

  // 4. Every @font-face src resolves to a real file in the repo.
  let faceCount = 0;
  for (const f of cssFiles) {
    const txt = readFileSync(join(dir, 'css', f), 'utf8');
    faceCount += (txt.match(/@font-face/g) || []).length;
    for (const m of txt.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
      const ref = m[1];
      if (/^(https?:)?\/\//.test(ref) || ref.startsWith('data:')) continue;
      // A same-document fragment reference — `url(#noise)`, or `url(%23noise)`
      // when it appears inside an encoded `data:image/svg+xml,…` payload — points
      // at an SVG <filter>/<gradient> id, not at a file. Trying to resolve it on
      // disk is a guaranteed false failure, and it fired on 11 sites' noise
      // textures. (These are matched because the scan walks every `url(...)` in
      // the file, including ones nested inside a data URI.)
      if (ref.startsWith('#') || /^%23/i.test(ref)) continue;
      const clean = ref.split(/[?#]/)[0];
      // Font URLs are written for the BUILT layout: build.mjs copies
      // shared/assets → dist/assets, so `../../assets/…` from
      // dist/<slug>/css/ lands in dist/assets/. In the source tree that same
      // path would be sites/assets/, which does not exist — so resolve the
      // shared-asset form against shared/ instead of failing it.
      const shared = clean.match(/(?:\.\.\/)+assets\/(.*)$/);
      const candidates = [
        resolve(dir, 'css', clean),
        ...(shared ? [join(SHARED, 'assets', shared[1])] : []),
      ];
      if (!candidates.some((p) => existsSync(p))) {
        fail(`css/${f} url(${ref}) does not resolve (tried ${candidates.join(', ')})`);
      }
    }
  }
  if (faceCount === 0) warn('no @font-face declared — is brand typography actually self-hosted?');
  notes.push(`${faceCount} @font-face rule(s)`);

  // 5. Internal links resolve. Deliberately NOT the pilot's broken regex: we
  //    parse every href, then filter by scheme, so `hub.html` is checked.
  for (const f of htmlFiles) {
    const txt = readFileSync(join(dir, f), 'utf8');
    for (const m of txt.matchAll(/href\s*=\s*"([^"]*)"/g)) {
      const raw = m[1].trim();
      if (
        raw === '' ||
        raw.startsWith('#') ||
        /^[a-z][a-z0-9+.-]*:/i.test(raw) || // http:, https:, mailto:, tel:
        raw.startsWith('//')
      ) {
        continue;
      }
      const target = raw.split(/[?#]/)[0];
      if (target === '' || target === './') continue;
      if (target.startsWith('/')) {
        fail(`${f} has absolute internal link "${raw}" — sites must be portable (§1)`);
        continue;
      }
      if (!existsSync(resolve(dir, target))) fail(`${f} links to missing "${raw}"`);
    }
  }

  // 6. 404 requirements (new_site.md §2A). Relative assets only: the root shim
  //    injects a <base>, and an absolute path defeats it.
  if (htmlFiles.includes('404.html')) {
    const txt = readFileSync(join(dir, '404.html'), 'utf8');
    if (!/name=["']robots["'][^>]*noindex/i.test(txt)) fail('404.html lacks robots noindex');
    for (const m of txt.matchAll(/(?:href|src)\s*=\s*"(\/[^"/][^"]*)"/g)) {
      fail(`404.html uses absolute asset path "${m[1]}" — must be relative`);
    }
  }

  // 7. One <h1> per page, and a skip link + main landmark (§12).
  for (const f of htmlFiles) {
    const txt = readFileSync(join(dir, f), 'utf8');
    const h1s = (txt.match(/<h1[\s>]/g) || []).length;
    if (h1s !== 1) fail(`${f} has ${h1s} <h1> elements (must be exactly 1)`);
    if (!/id=["']main-content["']/.test(txt)) warn(`${f} has no #main-content landmark`);
  }

  // 8. Nav labels match the kit's site_architecture.nav, when declared.
  const kitPath = join(ROOT, 'brand-kits', `${slug}.js`);
  if (existsSync(kitPath)) {
    const kit = readFileSync(kitPath, 'utf8');
    const navBlock = kit.match(/site_architecture:\s*\{[\s\S]*?\n {4}nav:\s*\[([\s\S]*?)\n {4}\]/);
    if (navBlock) {
      const labels = [...navBlock[1].matchAll(/label:\s*["']([^"']+)["']/g)].map((m) => m[1]);
      const home = readFileSync(join(dir, 'index.html'), 'utf8');
      const missing = labels.filter((l) => !home.includes(l));
      if (missing.length) {
        fail(`index.html is missing kit nav label(s): ${missing.join(', ')}`);
      }
      notes.push(`kit declares ${labels.length} nav label(s), all present`);
    }
  }

  // 9. Home-page section order matches homepage_narrative.sections[] ids.
  if (existsSync(kitPath)) {
    const kit = readFileSync(kitPath, 'utf8');
    const narr = kit.match(
      /homepage_narrative:\s*\{[\s\S]*?\n {4}sections:\s*\[([\s\S]*?)\n {4}\]/,
    );
    if (narr) {
      const ids = [...narr[1].matchAll(/\bid:\s*["']([^"']+)["']/g)].map((m) => m[1]);
      const home = readFileSync(join(dir, 'index.html'), 'utf8');
      const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const seen = ids.filter((id) => new RegExp(`id=["']${escapeRegex(id)}["']`).test(home));
      const absent = ids.filter((id) => !seen.includes(id));
      if (absent.length) fail(`index.html missing narrative section id(s): ${absent.join(', ')}`);
      const positions = seen.map((id) => home.indexOf(`id="${id}"`));
      const ordered = positions.every((p, i) => i === 0 || p > positions[i - 1]);
      if (!ordered) fail('index.html section order does not match homepage_narrative.sections[]');
      if (ids.length) notes.push(`${seen.length}/${ids.length} narrative sections in order`);
    }
  }

  // 10. Contrast matrix over the kit's declared hex palette. Reported as WARN,
  //     not FAIL: only a browser knows which pairs are actually composited.
  //     But a palette where NO pair clears 4.5:1 is a real problem.
  if (existsSync(kitPath)) {
    const kit = readFileSync(kitPath, 'utf8');
    const hexes = [...new Set((kit.match(/#[0-9a-fA-F]{6}\b/g) || []).map((h) => h.toLowerCase()))];
    let bestPairs = 0;
    for (let i = 0; i < hexes.length; i += 1) {
      for (let j = i + 1; j < hexes.length; j += 1) {
        const r = contrastRatio(hexes[i], hexes[j]);
        if (r && r >= 4.5) bestPairs += 1;
      }
    }
    notes.push(`palette: ${hexes.length} hex colours, ${bestPairs} pair(s) clear 4.5:1`);
    if (hexes.length > 1 && bestPairs === 0) {
      fail('no pair in the kit palette clears 4.5:1 — small text cannot pass AA');
    }
    // The kit's own claimed ratio is prose and is sometimes wrong (§19.1).
    const claim = kit.match(/minimum_contrast:\s*["']([^"']*?)(\d+\.?\d*):1/);
    if (claim) warn(`kit claims contrast ${claim[2]}:1 — verify by measurement, not trust (§19.1)`);
  }

  // 11. avoid_words from the kit's voice guidance.
  if (existsSync(kitPath)) {
    const kit = readFileSync(kitPath, 'utf8');
    const av = kit.match(/avoid_words:\s*\[([\s\S]*?)\]/);
    if (av) {
      const words = [...av[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
      for (const f of htmlFiles) {
        const body = readFileSync(join(dir, f), 'utf8')
          .replace(/<[^>]+>/g, ' ')
          // "Skip to main content" is the WCAG-required skip link, not
          // marketing jargon. Kits that list "content" as an avoid_word mean
          // the streaming-industry sense; flagging the skip link on all 9
          // pages of all 50 sites is pure noise.
          .replace(/skip to (?:main )?content/gi, ' ');
        for (const w of words) {
          if (new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(body)) {
            warn(`${f} uses avoid_word "${w}"`);
          }
        }
      }
    }
  }

  // 12. og:image must be a committed PNG that exists (check-meta rule 5).
  const home = existsSync(join(dir, 'index.html'))
    ? readFileSync(join(dir, 'index.html'), 'utf8')
    : '';
  const og = home.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/);
  if (og && og[1].endsWith('.svg')) fail(`og:image is an SVG (${og[1]}) — platforms need a PNG`);
  if (!existsSync(join(dir, 'img', 'og.png'))) fail('img/og.png is missing');

  // 13. Required per-site docs (§9).
  // S-web-029 (finding phlix-website-030): robots.txt + sitemap.xml left this
  // list. RFC 9309 fetches robots.txt — and its `Sitemap:` line — at the HOST
  // root only, so per-kit copies in the source tree were inert bytes that only
  // rotted (the phlix-website-016/-017 census); they are pruned from sites/
  // and dropped by tools/build.mjs keepInSite. The crawler surfaces that ship
  // are all build-generated: dist/robots.txt + dist/sitemap.xml and the
  // per-kit dist/<slug>/sitemap.xml slices.
  for (const doc of ['SITE.md', 'BUILD_LOG.md']) {
    if (!existsSync(join(dir, doc))) fail(`missing ${doc}`);
  }

  // 14. JS budget for opt-in experience code (§2A, ~15 KB).
  const jsDir = join(dir, 'js');
  if (existsSync(jsDir)) {
    const bytes = readdirSync(jsDir)
      .filter((f) => f.endsWith('.js'))
      .reduce((n, f) => n + statSync(join(jsDir, f)).size, 0);
    notes.push(`js ${(bytes / 1024).toFixed(1)} KB`);
    // Runaway signal only. Site richness outranks the byte count (§2A, owner
    // ruling 2026-07-25) — a more detailed, more distinctive layout is worth
    // more than sitting under an arbitrary target, and hand-written JS is not
    // where user-perceived performance actually goes.
    if (bytes > 40 * 1024) {
      warn(`js is ${(bytes / 1024).toFixed(1)} KB — unusually large, check for dead code`);
    }
  }

  // 15. No font weight the kit never declared (new_site.md §19.17).
  //
  // Two kits shipped @font-face rules for weights their kit does not declare,
  // and one also used `font-weight: 700` in two nav rules against a family whose
  // declared union is 400/500/600/800/900. A reviewer verified 700 *resolved* and
  // that nothing *assumed* 600 was bold — both true — and never checked 700
  // against `fonts{}`. The shared pool holds weights a given kit must not use, so
  // presence in the pool is not permission.
  const declaredByFamily = KIT_WEIGHTS.get(slug);
  if (declaredByFamily) {
    const anyWeight = new Set();
    for (const set of declaredByFamily.values()) for (const w of set) anyWeight.add(w);
    for (const f of cssFiles) {
      const css = readFileSync(join(dir, 'css', f), 'utf8');

      // (a) @font-face family/weight pairs — the family is named in the rule, so
      //     this is exact.
      for (const m of css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
        const fam = m[1].match(/font-family:\s*([^;]+);/);
        const wt = m[1].match(/font-weight:\s*(\d{3})\s*;/);
        if (!fam || !wt) continue;
        const key = fam[1].replace(/['"]/g, '').trim().toLowerCase();
        const w = Number(wt[1]);
        const declared = declaredByFamily.get(key);
        if (!declared) continue; // family not in this kit — a different rule's business
        if (!declared.has(w)) {
          fail(
            `css/${f}: @font-face ${fam[1].trim()} weight ${w} — kit declares only ` +
              `${[...declared].sort((a, b) => a - b).join(', ')} for this family (§19.17)`,
          );
        }
      }

      // (b) any numeric font-weight declared for NO family in the kit. Resolving
      //     which family a rule inherits needs full cascade evaluation, but a
      //     weight the kit never names anywhere cannot be right regardless.
      const outsideFaces = css.replace(/@font-face\s*\{[^}]*\}/g, '');
      for (const m of outsideFaces.matchAll(/font-weight:\s*(\d{3})\b/g)) {
        const w = Number(m[1]);
        if (anyWeight.has(w)) continue;
        const line = outsideFaces.slice(0, m.index).split('\n').length;
        warn(
          `css/${f}:${line}: font-weight: ${w} — declared for no family in this kit ` +
            `(kit declares ${[...anyWeight].sort((a, b) => a - b).join(', ')}) (§19.17)`,
        );
      }
    }
  }

  // 16. Every SVG must be well-formed XML (new_site.md §1).
  //
  // autumn-harvest shipped a favicon whose banner was a CSS-style /* … */ block.
  // SVG is XML, so the file failed to parse and the site rendered NO favicon at
  // all — invisible in review because a missing favicon looks like a default one.
  // Same shape as the `@copyright`-outside-a-comment CSS bug in check 2: a
  // comment syntax borrowed from the wrong language.
  const svgFiles = existsSync(join(dir, 'img'))
    ? readdirSync(join(dir, 'img')).filter((f) => f.endsWith('.svg'))
    : [];
  for (const f of svgFiles) {
    const txt = readFileSync(join(dir, 'img', f), 'utf8');
    const head = txt.replace(/^\uFEFF/, '').trimStart();
    if (head.startsWith('/*')) {
      fail(
        `img/${f}: starts with a CSS-style /* … */ comment — SVG is XML and will not parse; use <!-- … -->`,
      );
    } else if (!head.startsWith('<')) {
      fail(`img/${f}: does not begin with '<' — not well-formed XML, so nothing will render it`);
    } else if (!/<svg[\s>]/.test(txt)) {
      fail(`img/${f}: no <svg> element`);
    }
  }

  // 17. Every site CSS/JS asset carries a `@copyright` header.
  //
  // The wave-1 regen dropped the header from `swiss-modernist/css/{base,theme,
  // components}.css` and `abstract-canvas/css/nojs.css` — 4 of 203 site assets.
  // Nothing caught it: check 2 only verifies that an `@copyright` which IS
  // present sits inside a comment, so deleting the banner outright passed
  // cleanly. Authors write these files from scratch per kit, so this recurs on
  // every wave unless it is gated.
  //
  // Deliberately a `fail`, not a warn: the repo's own licence terms are what
  // ask for the notice, so a missing one is a compliance defect rather than a
  // style preference. Only the header's presence is checked — the banner's
  // wording is the kit author's.
  const assetFiles = [
    ...cssFiles.map((f) => join('css', f)),
    ...(existsSync(join(dir, 'js'))
      ? readdirSync(join(dir, 'js'))
          .filter((f) => f.endsWith('.js'))
          .map((f) => join('js', f))
      : []),
  ];
  for (const rel of assetFiles) {
    if (!readFileSync(join(dir, rel), 'utf8').includes('@copyright')) {
      fail(`${rel}: no @copyright header (new_site.md §19.24)`);
    }
  }

  // 18. Feature-detect IntersectionObserver + MediaQueryList listeners.
  //
  // phlix-website-022: the 2026-07 authoring pass constructed
  // `new IntersectionObserver` with no capability check in 29 shipped kits
  // (finding-era count; the family proved wider — 46 files carried the bare
  // construct at S-website-20 time) and called `.addEventListener('change')`
  // on MediaQueryList results in 61 kits — Safari < 14's MediaQueryList has
  // no addEventListener, so either miss throws a TypeError that kills the
  // whole IIFE. new_site.md §7 mandates "feature-detect and no-op without
  // it." Pure rule in featureDetectIssues(); teeth pinned by
  // tests/feature-detect-gate.test.mjs.
  for (const rel of assetFiles) {
    if (!rel.endsWith('.js')) continue;
    for (const issue of featureDetectIssues(readFileSync(join(dir, rel), 'utf8'))) {
      fail(
        `${rel}:${issue.line} ${issue.kind} — feature-detect and no-op (new_site.md §7, phlix-website-022)`,
      );
    }
  }

  // 19. design_tokens-vs-roles agreement (phlix-website-001 Critical,
  //     step phlix-website::S-web-001).
  //
  // `design_tokens` was declared authoritative ("design_tokens wins") while
  // nothing validated it and no generator compiled CSS from it: shipped
  // `base.css` is built from the richer `colors`/`palette` blocks, so a
  // contradicting token copy is a false third source (48 of the 67 kits
  // carrying the block did, e.g. apex-predator `--color-primary: "#C70039"`
  // vs `colors.primary.hex "#EB0043"`). The precedence claim is now retired
  // (new_site_prompt.md §17: the block is informational), and every
  // divergence is a FAIL naming the token and both hexes — a mirror that
  // lies is a defect even once it no longer claims to win.
  //
  // Findings are computed with the imported kit in the CLI section below
  // (same shape as check 15's KIT_WEIGHTS; the regex-on-text approach of
  // checks 8-11 cannot see through the corpus's quoting dialects).
  for (const f of KIT_TOKENS.get(slug) ?? []) fail(f);

  // 20. No dangling var() references (phlix-website-007 High, step
  //     phlix-website::S-web-006).
  //
  // A `var(--x)` with no fallback whose name nothing in the site's own cascade
  // defines resolves to the property's initial (or inherited) value — the
  // declaration silently vanishes at paint time. The authoring pass shipped 79
  // refs in that shape across 15 kits (finding-era count 31): night-hawk
  // referenced a --text-* scale it never defined, six kits reached for
  // --space-5/--space-10 steps their spacing scale skipped, android-dreams
  // chained --color-bg (a name it never adopted), and neural-link/hub.html had
  // a typo'd var(--space5). Pure rule in danglingVarRefs(); teeth pinned by
  // test/dangling-var-gate.test.mjs.
  const dangling = danglingVarRefs(dir);
  for (const d of dangling) {
    fail(
      `${d.rel}:${d.line} var(${d.name}) — no definition in this site's cascade (phlix-website-007)`,
    );
  }
  if (dangling.length === 0) notes.push('0 dangling var() refs');

  // 21. Per-site logo presence (phlix-website-022, step
  //     phlix-website::S-web-021).
  //
  // new_site_prompt.md §16 mandates img/logo.svg, yet 21 of the 138 site dirs
  // shipped without one (spot-probed: apex-predator, storm-chaser) while 117
  // carried it — the asymmetry is what
  // made gallery/SITE cards degrade inconsistently. A deployable site (one
  // with an index.html — the population --all walks and --site checks) must
  // ship the file. The fallback generator is `node tools/gen-icons.mjs
  // --logo-only`, which emits a palette-tinted monogram ONLY where the file
  // is missing and never overwrites an authored logo; this check is the law
  // that keeps the gap from re-opening on the next authoring wave.
  if (!existsSync(join(dir, 'img', 'logo.svg'))) {
    fail(
      'img/logo.svg is missing — author it per new_site_prompt.md §16 or run ' +
        '`node tools/gen-icons.mjs --logo-only --site <slug>` for the monogram fallback (phlix-website-022)',
    );
  }

  // 22. Review-archive naming census (phlix-website-038, step
  //     phlix-website::S-web-037).
  //
  //     The spec name is `sites/<slug>/reviews/REVIEW-FINAL.md`
  //     (new_site_prompt.md, "Review loop" close-out) and 138 sites ship it. 18
  //     sites ALSO carry a `FINAL-REVIEW.md` — the reversed word order, written
  //     into one of three places (site root, `reviews/`, `reviews/<slug>/`) by
  //     agents guessing at the filename. Every one of those 18 holds a
  //     DIFFERENT round from its canonical sibling (measured: celtic-twilight's
  //     `FINAL-REVIEW.md` is the 2026-06-30 Round 1, its `REVIEW-FINAL.md` the
  //     2026-07-29 post-fix verification), so the minority cannot be renamed
  //     away without overwriting the file it collides with. The spec therefore
  //     accepts both names (new_site.md §9) and this check makes the drift
  //     visible per site instead of leaving it a silent coin-flip for the next
  //     authoring wave.
  //
  //     The hard law is the one that cannot be excused: a site with NO final
  //     review archive under either name has no recorded verdict — FAIL.
  const present = (rel) => existsSync(join(dir, rel));
  const canonical = present(REVIEW_FINAL_CANONICAL);
  const legacy = REVIEW_FINAL_LEGACY.map((entry) =>
    typeof entry === 'function' ? entry(slug) : entry,
  ).filter(present);
  if (!canonical && !legacy.length) {
    fail(
      `no final review archive — expected ${REVIEW_FINAL_CANONICAL} (new_site.md §9; ` +
        'a legacy FINAL-REVIEW.md is accepted, nothing is) (phlix-website-038)',
    );
  }
  for (const rel of legacy) {
    warn(
      `${rel} is a legacy review-archive name — new rounds go in ${REVIEW_FINAL_CANONICAL} ` +
        `(phlix-website-038 census: 18 sites carry this duplicate)`,
    );
  }
  if (canonical || legacy.length) {
    const archiveList = [canonical && REVIEW_FINAL_CANONICAL, ...legacy].filter(Boolean).join(', ');
    notes.push(`final review: ${archiveList}`);
  }

  // 23. SITE.md's H1 names the kit, not the file (phlix-website-038).
  //
  //     47 of the 135 SITE.md files opened with `# SITE.md — <Kit>` — a heading
  //     that describes the container. The other 88 already used the kit's own
  //     title, so the majority form is the law and the minority was normalized
  //     in this step; the check is what keeps `# SITE.md — …` from riding back
  //     in on the next scaffold. Sites with no SITE.md at all are already
  //     convicted by check 13, so this stays silent rather than double-reporting.
  const siteDoc = join(dir, 'SITE.md');
  if (existsSync(siteDoc)) {
    const h1 = readFileSync(siteDoc, 'utf8').split('\n', 1)[0].trim();
    if (/^#\s*SITE\.md\b/i.test(h1)) {
      fail(
        `SITE.md H1 "${h1}" names the file, not the kit — use "# <Kit Name> …" ` +
          '(new_site.md §9, phlix-website-038)',
      );
    }
  }

  // 24. kit spacing_scale vs shipped --space-* agreement (phlix-website-008
  //     High, step phlix-website::S-web-007).
  //
  //     62 of 79 kits declared the same spacing_scale while the corpus shipped
  //     27 distinct hand-authored --space-* maps and 8 kits declared nothing at
  //     all — a datasheet for a spacing system the page does not use. The build
  //     now emits the declared ladder into the generated tokens.css layer
  //     (tools/kit-tokens.mjs spacing leg), and this check is the fence on the
  //     HAND layer: every declared step whose value/4 name the site ships as a
  //     literal px/rem must equal the kit's px. Same comparison semantics as
  //     the colors fence (tools/kit-css-agreement.mjs): literal-only, absence
  //     is silence, and a site whose hand layer names --space-* by a different
  //     law (sequential index, xs/md names) is a declared SPACING_DIALECT and
  //     stays mute — the emitter shadow-skips those names, so nothing ships a
  //     generated declaration contradicting what the page renders.
  for (const f of KIT_SPACING.get(slug) ?? []) fail(f);

  // 25. Guarded storage access (website-011, step phlix-website::S-web-010).
  //
  //     Private-browsing and storage-disabled engines throw a SecurityError on
  //     the `localStorage`/`sessionStorage` access itself, so a bare
  //     `localStorage.getItem(...)` at module top level kills every subsequent
  //     wiring in the file — nav, reveals, toggles, all of it. The authoring
  //     pass shipped 38 files with such calls (113 of them outside a try). The
  //     cure is the in-house `sites/abstract-canvas/js/main.js` `safeStore()`
  //     idiom: get/set closures whose bodies wrap the real access in try/catch.
  //     Pure rule in safeStorageIssues(); teeth pinned by
  //     test/safe-storage-gate.test.mjs.
  for (const rel of assetFiles) {
    if (!rel.endsWith('.js')) continue;
    for (const issue of safeStorageIssues(readFileSync(join(dir, rel), 'utf8'))) {
      fail(`${rel}:${issue.line} ${issue.kind} (website-011)`);
    }
  }

  // 26. Measured text/link contrast vs the kit's own declared floor
  //     (website-002 Critical, step phlix-website::S-web-002).
  //
  //     67 of the 79 kits state an `accessibility.minimum_contrast` promise
  //     (12 declare none and still owe AA law) that nothing ever measured:
  //     the audit found body/link pairs rendering
  //     as low as 1.33:1 (desert-mirage #87ceeb on #f5deb3) under kits
  //     claiming AA. This check computes WCAG ratios for the shipped
  //     cascade's text-on-bg and link-on-bg pairs against each kit's own
  //     declared floor (AA or "4.5:1" promised -> 4.5; AAA-only -> 7; no
  //     promise -> the 4.5 WCAG AA law still owns) and FAILs every sub-floor
  //     pair by name. storm-chaser needs no exclusion here: the finding's
  //     own correction retired its roster row as mislabeled (its `a` paints
  //     with --color-primary; the 1.23 reading came from a secondary that
  //     only appears in gradient backgrounds) — measured like every other
  //     kit, it passes. Pure rule in tools/contrast-pairs.mjs
  //     (contrastPairFindings()); corpus-wide teeth pinned by
  //     test/contrast-token-pairs.test.mjs laws 5-6.
  for (const f of KIT_CONTRAST.get(slug) ?? []) fail(f);

  // 26b. Measured :hover pairings vs the 4.5:1 AA hover floor
  //      (website-003 High, step phlix-website::S-web-003).
  //
  //      Mouse-only regression class pa11y never sees: a :hover state whose
  //      label lands (near) on the surface it paints on — the finding's
  //      desert-mirage `.footer-col a:hover` #87ceeb-on-#edd9b8 1.26:1
  //      coordinate, and (r1) the surface-repaint twin that re-fills the
  //      background under an unchanged label. Measured PER PAINTED ELEMENT in
  //      the hover state the browser would paint. Pure rule in
  //      tools/contrast-pairs.mjs (hoverPairFindings(); base-vs-hover cascade,
  //      hover-state surface walk and shipped-DOM resolution documented
  //      there); corpus-wide teeth pinned by
  //      test/contrast-token-pairs.test.mjs laws 7-8.
  for (const f of KIT_HOVER.get(slug) ?? []) fail(f);

  // 26c. Hover-shade drift: every `--color-*-hover` token that claims to be
  //      the AA shade OF a palette token must still derive from one
  //      (r1 minor: the cure re-bound ~20 hover declarations from kit tokens
  //      to literals, and kit-css-agreement compares :root blocks only, so a
  //      palette edit could walk a hover out from under its derivation in
  //      silence). Pure rule in tools/contrast-pairs.mjs
  //      (hoverTokenDriftFindings()); teeth pinned by law 9.
  for (const f of KIT_HOVER_DRIFT.get(slug) ?? []) fail(f);

  // 26d. Text-utility contrast: every bare `.text-*` class the kit DEFINES
  //      must clear the kit's declared floor against the page background
  //      (website-037 Low, step phlix-website::S-web-036).
  //
  //      The finding measured 15 kits shipping defined-but-unused `.text-*`
  //      utilities at ratios as low as 1.00:1 (afrofuturism `.text-surface`
  //      1.08 theme.css:89, synthetic-soul `.text-inverse` 1.13 theme.css:95):
  //      no shipped page uses them, so every default-view law is green, and
  //      the first author who does gets invisible text. The sweep deleted the
  //      failing unused utilities and rotated the failing used ones; this
  //      check fences the CLASS of defect — a planted failing utility reddens
  //      here, not in the next copy change. Pure rule in
  //      tools/contrast-pairs.mjs (textUtilityFindings()); teeth pinned by
  //      test/contrast-token-pairs.test.mjs law 12.
  for (const f of KIT_TEXT_UTIL.get(slug) ?? []) fail(f);

  // 26e. Placeholder-claim contrast: every `::placeholder` rule that stamps
  //      the `website-037: AA placeholder on #hex` claim must still clear
  //      4.5:1 EFFECTIVELY — the rule's own opacity applied as the blend a
  //      browser paints (S-web-036 r1 major: 9 of the 21 rotations kept
  //      `opacity: 0.6-0.7` in the same block, collapsing the shipped ratios
  //      to 2.34-2.90:1 while the comment claimed AA). Pure rule in
  //      tools/contrast-pairs.mjs (placeholderClaimFindings()); teeth pinned
  //      by test/contrast-token-pairs.test.mjs law 14.
  for (const f of KIT_PLACEHOLDER.get(slug) ?? []) fail(f);

  // 27. The single content.json mirror (website-039, step
  //     phlix-website::S-web-038).
  //
  //     The README forbids a new per-site content.json — the kit's copy lives
  //     in shared/content.json and the brand-kits/*.js file, so a third source
  //     is a mirror that rots. chrome-velocity is the one the corpus already
  //     carries (fix-license-facts.mjs reads it; SWEEP_ALLOW names it so the
  //     dist sweep never prunes it), and it was the only measured exception —
  //     but nothing enforced single-ness, so a 2nd mirror shipped green. The
  //     policy is now the law: exactly the named slug may carry the file.
  if (existsSync(join(dir, 'content.json')) && slug !== CONTENT_JSON_MIRROR) {
    fail(
      `content.json is a per-site content mirror — only ${CONTENT_JSON_MIRROR} is allowed one ` +
        `(README kit-content law, website-039); shared/content.json + brand-kits/${slug}.js own this data`,
    );
  }

  // 28. prefers-color-scheme policy (website-039, step
  //     phlix-website::S-web-038).
  //
  //     No brand kit declares a dark-mode story, yet 3 site stylesheets shipped
  //     a unilateral `@media (prefers-color-scheme)` block. Two are no-ops
  //     (blitzkrieg and thunder-strike re-open an empty `:root` to say "already
  //     dark"); obsidian-pulse actually re-points `--color-primary` to
  //     #00b4ff under the preference. A palette swap nothing declares is
  //     invisible to every contrast law in this file (checks 10/26/26b measure
  //     the LIGHT cascade), so the policy is: the three measured sites are
  //     formalized in DARK_MODE_SITES, and a 4th is a FAIL naming its file.
  //     Scanned over css/ only — a JS `matchMedia` READ (nordic-saga's seasonal
  //     theme picker) is not a stylesheet override and is not this law's
  //     business. A listed site that dropped its block only warns: the list
  //     records debt, and curing a site must not be punished by a red gate.
  const darkBlocks = [];
  for (const f of cssFiles) {
    const css = readFileSync(join(dir, 'css', f), 'utf8');
    if (/^\s*@media[^{]*prefers-color-scheme\s*:/m.test(css)) {
      darkBlocks.push(`css/${f}`);
    }
  }
  if (darkBlocks.length && !DARK_MODE_SITES.has(slug)) {
    fail(
      `unilateral dark-mode block(s) ${darkBlocks.join(', ')} — no kit declares a dark story; ` +
        `remove it or file the slug in DARK_MODE_SITES with a kit-side decision (website-039)`,
    );
  } else if (!darkBlocks.length && DARK_MODE_SITES.has(slug)) {
    warn(
      'formalized in DARK_MODE_SITES but ships no prefers-color-scheme block — retire the list row',
    );
  } else if (darkBlocks.length) {
    notes.push(`declared dark-mode site: ${darkBlocks.join(', ')}`);
  }

  return { slug, fails, warns, notes };
}

/* ── dist sweep (S-website-29) ─────────────────────────────────────────── */
//
// Every file that ships in dist/ must be reachable: referenced by a LIVE
// shipped page or asset, named in the allowlist below, or listed by the root
// sitemap. Liveness is transitive only through LIVE referrers (a dead file's
// references confer no life), computed as a fixed point. `dist/` is untracked
// build output: run `npm run build` first.
//
// Motivation: finding phlix-website-038 — generated kits shipped dead JS/CSS/
// font/image leftovers that no page loads. The gate turns "we promise to prune"
// into a mechanical law.

const DIST = join(ROOT, 'dist');
let SITE_URL = '';
let BASE_PATH = '';
try {
  SITE_URL = String(
    JSON.parse(readFileSync(join(SHARED, 'content.json'), 'utf8')).site.url ?? '',
  ).replace(/\/+$/, '');
  BASE_PATH = SITE_URL ? new URL(SITE_URL).pathname.replace(/\/+$/, '') : '';
} catch {
  /* content.json absent: full-site URL refs simply won't resolve */
}

// Reduce a full https ref to a dist-relative path when it points at THIS site
// (GitHub Pages base path included); foreign URLs confer no references.
function sweepLocalize(raw) {
  if (!SITE_URL || !raw.startsWith(SITE_URL + '/')) return null;
  return raw.slice(SITE_URL.length + 1);
}

// Referrers we can read as text and scan for path mentions.
const SWEEP_TEXT_EXT = /\.(?:html?|css|js|mjs|json|webmanifest|xml|txt|svg)$/i;
// A token is treated as a path mention only if it looks like a file or dir.
const SWEEP_PATH_TOKEN =
  /\.(?:png|jpe?g|gif|svg|css|js|mjs|json|webmanifest|xml|txt|ico|webp|woff2?|html?|map)(?:$|[?#])/i;

// Platform/meta files pages cannot reference but that must ship, with the law
// that requires each of them.
const SWEEP_ALLOW = [
  // S-web-008 (finding phlix-website-009): no `_headers` entry — the build no
  // longer copies the root file into dist/ (GitHub Pages would only publish it
  // as a fetchable file, never read it as config), so there is nothing here to
  // allow. A future headers-capable front re-introducing the copy re-adds it.
  {
    // Root + per-kit protocol files. Since S-web-029 the per-kit crawler PAIRS
    // in sites/ are gone (RFC 9309 gives a project-path robots.txt no crawler
    // effect), but the build still emits dist/robots.txt + dist/sitemap.xml
    // plus regenerated dist/<slug>/sitemap.xml slices, and every kit's
    // 404.html ships — none of those is page-referenced, all are required.
    // (check-meta.mjs rule 3 covers the 404 URLs separately.)
    re: /^(?:[^/]+\/)?(?:robots\.txt|sitemap\.xml|404\.html)$/,
    why: 'protocol files (build-generated root pair + per-kit sitemap slices / check-meta rule 3)',
  },
  {
    re: /^assets\/fonts\/(?:OFL\.txt|THIRD-PARTY-NOTICES\.md)$/,
    why: 'license compliance docs; build copies shared/assets unfiltered',
  },
  {
    re: /(?:^|\/)og\.(?:png|svg)$/,
    why: 'Open Graph images required by the build missingOg gate; consumed by social crawlers',
  },
  {
    re: /^chrome-velocity\/content\.json$/,
    why: 'documented per-site content.json exception (fix-license-facts.mjs)',
  },
  {
    re: /^assets\/js\/(?:kit-manifest|error-manifest)\.js$/,
    why: 'build-injected manifests (tools/build.mjs)',
  },
];

// The font pool is governed by shared/data/font-sources.json (phlix-website-036
// license bijection): every registry-declared face ships whether or not a
// stylesheet currently points at it, and test/license-gate + test/csp-gate
// enforce that contract file-by-file. Absent registry → fail loud inside
// sweepPoolFaces(); a silently skipped contract is the vacuous-green class.
const FONT_REGISTRY = join(ROOT, 'shared', 'data', 'font-sources.json');

function sweepPoolFaces() {
  const pool = 'assets/fonts/';
  const out = new Set();
  if (!existsSync(FONT_REGISTRY)) {
    throw new Error(
      `[sweep] font registry ${FONT_REGISTRY} missing — the license bijection cannot be honoured`,
    );
  }
  const reg = JSON.parse(readFileSync(FONT_REGISTRY, 'utf8'));
  for (const fam of Object.values(reg.families ?? {})) {
    for (const face of Object.values(fam.faces ?? {})) {
      if (typeof face?.file === 'string') out.add(pool + face.file);
    }
  }
  return out;
}

function sweepWalk(dir, prefix, out) {
  for (const name of readdirSync(dir).sort()) {
    const abs = join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(abs).isDirectory()) sweepWalk(abs, rel, out);
    else out.set(rel, statSync(abs).size);
  }
  return out;
}

function sweepNormalize(p) {
  let s = p.replace(/^\.\//, '').replace(/\/+$/, '');
  const parts = [];
  for (const seg of s.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (!parts.length) return null; // escapes dist root
      parts.pop();
      continue;
    }
    parts.push(seg);
  }
  return parts.join('/');
}

// Extract candidate path mentions from a referrer's text.
function sweepTokens(text) {
  const found = new Set();
  const push = (raw) => {
    if (!raw) return;
    let t = raw.trim();
    t = t.replace(/^url\(\s*['"]?/, '').replace(/['"]?\s*\)$/, '');
    if (!t || /^(?:data:|mailto:|javascript:|#)/i.test(t)) return;
    if (/^https?:\/\//i.test(t)) {
      t = sweepLocalize(t) ?? '';
      if (!t) return;
    } else if (BASE_PATH && t.startsWith(BASE_PATH + '/')) {
      // Site-absolute under the Pages base path (the 404 shim/manifest pair
      // after S-web-035): dist/ IS the base-path root, so drop the prefix.
      t = t.slice(BASE_PATH.length + 1);
    }
    t = t.split(/[?#]/)[0];
    if (!t) return;
    if (!SWEEP_PATH_TOKEN.test(t) && !t.endsWith('/')) return;
    found.add(t);
  };
  for (const m of text.matchAll(/(?:href|src|poster|content)\s*=\s*["']([^"']*)["']/gi)) push(m[1]);
  for (const m of text.matchAll(/srcset\s*=\s*["']([^"']*)["']/gi))
    for (const part of m[1].split(',')) push(part.trim().split(/\s+/)[0]);
  for (const m of text.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi)) push(m[2]);
  for (const m of text.matchAll(/["']([^"\n"]{1,300})["']/g)) push(m[1]);
  for (const m of text.matchAll(/<loc>([^<]+)<\/loc>/g)) push(m[1]);
  return found;
}

// Resolve a token written in a referrer at `fromRel` to dist-relative paths
// (absolute, or relative to each ancestor dir up to the referrer's site root).
function sweepResolve(token, fromRel, files) {
  const out = new Set();
  const dirOf = (rel) => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '');
  const tryPath = (p) => {
    const n = sweepNormalize(p);
    if (!n) return;
    if (files.has(n)) {
      out.add(n);
      return;
    }
    if (files.has(`${n}/index.html`)) {
      out.add(`${n}/index.html`);
      return;
    }
    if (files.has(`${n}.html`)) out.add(`${n}.html`);
  };
  if (token.startsWith('/')) {
    tryPath(token.slice(1));
    return out;
  }
  const siteRoot = fromRel.includes('/') ? fromRel.split('/')[0] : '';
  const chain = new Set(['']);
  if (siteRoot) chain.add(siteRoot);
  let d = dirOf(fromRel);
  for (;;) {
    chain.add(d);
    if (!d || d === siteRoot) break;
    d = dirOf(d);
  }
  for (const base of chain) tryPath(base ? `${base}/${token}` : token);
  return out;
}

function runDistSweep() {
  if (!existsSync(DIST)) {
    console.error('[sweep] dist/ missing — run `npm run build` first');
    return 1;
  }
  const files = sweepWalk(DIST, '', new Map());
  const poolFaces = sweepPoolFaces();
  const allowed = new Set();
  for (const rel of files.keys()) {
    if (SWEEP_ALLOW.some((a) => a.re.test(rel)) || poolFaces.has(rel)) allowed.add(rel);
  }
  const live = new Set();
  const queue = [];
  const markLive = (rel) => {
    if (live.has(rel)) return;
    live.add(rel);
    queue.push(rel);
  };

  // Seeds: root home + every page the root sitemap lists.
  markLive('index.html');
  // Allowlisted text files cannot be orphans, but their references still
  // confer life (root 404.html loads the build-injected error-shim.js;
  // per-site sitemaps list kit pages by absolute site URL).
  for (const rel of allowed) if (SWEEP_TEXT_EXT.test(rel)) markLive(rel);
  if (files.has('sitemap.xml')) {
    const sm = readFileSync(join(DIST, 'sitemap.xml'), 'utf8');
    for (const m of sm.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const t = sweepLocalize(m[1]);
      if (!t) continue;
      for (const rel of sweepResolve('/' + t, 'sitemap.xml', files)) {
        if (rel.endsWith('.html')) markLive(rel);
      }
    }
  }

  // Fixed point: live text files propagate liveness to what they mention.
  while (queue.length) {
    const rel = queue.pop();
    if (!SWEEP_TEXT_EXT.test(rel)) continue; // binaries confer no references
    let text;
    try {
      text = readFileSync(join(DIST, rel), 'utf8');
    } catch {
      continue;
    }
    for (const token of sweepTokens(text)) {
      for (const target of sweepResolve(token, rel, files)) {
        if (allowed.has(target)) continue;
        if (target === rel) continue; // self-reference is not life
        if (target.endsWith('.html')) {
          if (!live.has(target)) markLive(target);
        } else if (!live.has(target)) {
          live.add(target);
          queue.push(target);
        }
      }
    }
  }

  const orphans = [];
  let bytes = 0;
  for (const [rel, size] of files) {
    if (allowed.has(rel) || live.has(rel)) continue;
    if (rel === 'index.html') continue;
    orphans.push([rel, size]);
    bytes += size;
  }
  console.log(
    `[sweep] ${files.size} files in dist — ${live.size} live, ${allowed.size} allowlisted, ` +
      `${orphans.length} unreferenced (${bytes.toLocaleString('en-US')} bytes)`,
  );
  if (orphans.length) {
    for (const [rel, size] of orphans.sort((a, b) => b[1] - a[1])) {
      console.log(`   ✗ ${rel}  ${size}B`);
    }
    console.error(`[sweep] FAIL — ${orphans.length} unreferenced shipped file(s); prune at source`);
    return 1;
  }
  return 0;
}

/* ── cli ───────────────────────────────────────────────────────────────── */

const argv = process.argv.slice(2);
const siteFlag = argv.indexOf('--site');
const slugArg = siteFlag === -1 ? null : argv[siteFlag + 1];
const all = argv.includes('--all');

// Bare invocation runs the dist sweep leg (the shipping gate). Per-kit
// authoring checks stay behind --site/--all so the sweep verdict is not
// entangled with in-flight authoring debt.
if (!all && !slugArg) {
  process.exit(runDistSweep());
}

const slugs = all
  ? globSync('*/index.html', { cwd: SITES })
      .map((p) => p.split('/')[0])
      .sort()
  : [slugArg];

/* family (lower-case) -> Set(declared weights), per slug. Imported rather than
   regex-parsed: a family routinely serves several roles at different weights
   (swiss-modernist declares Inter at [400,500] body, [500,600] ui, [800,900]
   headline), so the permitted set is the UNION across roles and getting that
   wrong would fail a weight the kit openly declares. */
const KIT_WEIGHTS = new Map();
// slug -> design_tokens-vs-roles findings (check 19, phlix-website-001).
const KIT_TOKENS = new Map();
// slug -> kit-spacing-vs-shipped findings (check 24, phlix-website-008).
const KIT_SPACING = new Map();
for (const slug of slugs) {
  const kitPath = join(ROOT, 'brand-kits', `${slug}.js`);
  if (!existsSync(kitPath)) continue;
  try {
    const kit = (await import(pathToFileURL(kitPath).href)).default;
    // The agreement check's own unknown-shape throw is a finding, not a
    // swallowed pass — fail-loud (phlix-website-004's law).
    try {
      const findings = kitDesignTokenDivergences(kit, slug);
      if (findings.length) KIT_TOKENS.set(slug, findings);
    } catch (err) {
      KIT_TOKENS.set(slug, [String(err?.message ?? err)]);
    }
    try {
      const findings = spacingAgreementFindings(kit, slug, cssRootTokens(slug, SITES));
      if (findings.length) KIT_SPACING.set(slug, findings);
    } catch (err) {
      KIT_SPACING.set(slug, [String(err?.message ?? err)]);
    }
    const byFamily = new Map();
    for (const spec of Object.values(kit.fonts ?? {})) {
      if (!spec || typeof spec !== 'object' || !spec.family) continue;
      const key = String(spec.family).trim().toLowerCase();
      if (!byFamily.has(key)) byFamily.set(key, new Set());
      const ws = (Array.isArray(spec.weight) ? spec.weight : [spec.weight])
        .map(Number)
        .filter(Number.isFinite);
      for (const w of ws) byFamily.get(key).add(w);
    }
    if (byFamily.size) KIT_WEIGHTS.set(slug, byFamily);
  } catch {
    // A kit that will not import is already reported by the other checks.
  }
}

// slug -> measured text/link contrast findings vs the kit's declared floor
// (check 26, phlix-website-002). Runs for EVERY site dir with a css/ tree,
// including the CSS-only ones with no brand-kit file (backlot, jungle-trek,
// easter-egg, electric-festival, loading-screen): a site that promises
// nothing still owes the WCAG AA floor, so an absent kit is a null kit, not
// a skip.
const KIT_CONTRAST = new Map();
for (const slug of slugs) {
  const kitPath = join(ROOT, 'brand-kits', `${slug}.js`);
  let kit = null;
  if (existsSync(kitPath)) {
    try {
      kit = (await import(pathToFileURL(kitPath).href)).default ?? null;
    } catch {
      kit = null; // an unimportable kit measures against the AA default;
      // its shape is convicted by the checks that import it for other legs.
    }
  }
  try {
    const findings = contrastPairFindings(kit, slug, SITES);
    if (findings.length) KIT_CONTRAST.set(slug, findings);
  } catch (err) {
    KIT_CONTRAST.set(slug, [String(err?.message ?? err)]);
  }
}

// slug -> measured :hover label findings vs the 4.5:1 AA hover floor
// (check 26b, phlix-website-003). Same population as KIT_CONTRAST; the hover
// law needs no kit data — its floor is the WCAG AA law for every kit — so it
// reads only the shipped css/ + html tree. ~0.2-0.4s per site (it parses the
// site's own pages to find the surfaces hover labels actually paint on), so
// --site runs pay one site, a full sweep pays the corpus once.
const KIT_HOVER = new Map();
for (const slug of slugs) {
  try {
    const findings = hoverPairFindings(slug, SITES);
    if (findings.length) KIT_HOVER.set(slug, findings);
  } catch (err) {
    KIT_HOVER.set(slug, [String(err?.message ?? err)]);
  }
}

// slug -> hover-shade drift findings (check 26c, phlix-website-003 r1 minor).
// Reads the `--color-*-hover` derivation claims in the shipped CSS; no DOM
// parse, so it is cheap next to the hover law above.
const KIT_HOVER_DRIFT = new Map();
for (const slug of slugs) {
  try {
    const findings = hoverTokenDriftFindings(slug, SITES);
    if (findings.length) KIT_HOVER_DRIFT.set(slug, findings);
  } catch (err) {
    KIT_HOVER_DRIFT.set(slug, [String(err?.message ?? err)]);
  }
}

// slug -> failing `.text-*` utility findings (check 26d, phlix-website-037,
// step phlix-website::S-web-036). Same population as KIT_CONTRAST: every
// bare `.text-*` class a kit DEFINES is measured against the page background
// at the kit's declared floor, whether or not a shipped page uses it — the
// class is the opt-in hazard the finding named. Pure rule in
// tools/contrast-pairs.mjs (textUtilityFindings()); teeth pinned by
// test/contrast-token-pairs.test.mjs law 12.
const KIT_TEXT_UTIL = new Map();
for (const slug of slugs) {
  const kitPath = join(ROOT, 'brand-kits', `${slug}.js`);
  let kit = null;
  if (existsSync(kitPath)) {
    try {
      kit = (await import(pathToFileURL(kitPath).href)).default ?? null;
    } catch {
      kit = null; // same null-kit law as KIT_CONTRAST: no promise, still AA
    }
  }
  try {
    const findings = textUtilityFindings(kit, slug, SITES);
    if (findings.length) KIT_TEXT_UTIL.set(slug, findings);
  } catch (err) {
    KIT_TEXT_UTIL.set(slug, [String(err?.message ?? err)]);
  }
}

// slug -> failing placeholder-claim findings (check 26e, phlix-website-037,
// step phlix-website::S-web-036 r1). A `::placeholder` rule carrying the
// `website-037: AA placeholder on #hex` claim is re-measured against the
// claim's own surface with the rule's own same-block opacity applied — the
// effective ratio, not the literal one. Pure rule in
// tools/contrast-pairs.mjs (placeholderClaimFindings()); teeth pinned by
// test/contrast-token-pairs.test.mjs law 14.
const KIT_PLACEHOLDER = new Map();
for (const slug of slugs) {
  try {
    const findings = placeholderClaimFindings(slug, SITES);
    if (findings.length) KIT_PLACEHOLDER.set(slug, findings);
  } catch (err) {
    KIT_PLACEHOLDER.set(slug, [String(err?.message ?? err)]);
  }
}

let failed = 0;
for (const slug of slugs) {
  const r = checkSite(slug);
  const status = r.fails.length ? 'FAIL' : 'PASS';
  console.log(`\n[${status}] ${slug}${r.notes.length ? `  — ${r.notes.join('; ')}` : ''}`);
  for (const m of r.fails) console.log(`   ✗ ${m}`);
  for (const m of r.warns) console.log(`   ⚠ ${m}`);
  if (r.fails.length) failed += 1;
}

console.log(
  `\n[selfcheck] ${slugs.length - failed}/${slugs.length} site(s) pass` +
    (failed ? ` — ${failed} FAILED` : ''),
);
if (!existsSync(join(SHARED, 'content.json'))) {
  console.error('[selfcheck] shared/content.json missing — run from the repo root');
  process.exit(1);
}
process.exit(failed ? 1 : 0);
