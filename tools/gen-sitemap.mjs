#!/usr/bin/env node
/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// gen-sitemap.mjs — emit a sitemap of every page's canonical URL (Step B1/B2);
// each <url> carries the <lastmod> of its git-tracked source page when `root`
// can vouch for one (full-history git checkout) and ships the bare <loc> form
// when it cannot — fixture builds and shallow CI/Pages checkouts included
// (finding phlix-website-041 — bare <loc> entries ship no freshness signal,
// and a one-graft-date shallow clone ships a false one).
//
// Exposes buildSitemap()/sitemapUrls() so build.mjs can fold sitemap +
// robots.txt emission into the static build, and can also be run standalone:
//
//   node tools/gen-sitemap.mjs            # writes dist/sitemap.xml
//   node tools/gen-sitemap.mjs --site <slug>
//                                         # writes sites/<slug>/sitemap.xml +
//                                         # robots.txt, scoped to that kit only,
//                                         # so a regen agent can refresh its own
//                                         # sitemap without touching other kits.
//
// Canonical URLs are derived from the same rule as tools/fix-meta.mjs /
// check-meta.mjs:  <site.url>/<slug>/  for index.html else  <site.url>/<slug>/<page>.html

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globSync } from 'glob';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');
const DIST = join(ROOT, 'dist');

export const SITE_URL = String(
  JSON.parse(readFileSync(join(ROOT, 'shared', 'content.json'), 'utf8')).site.url,
).replace(/\/+$/, '');

export const SITEMAP_URL = `${SITE_URL}/sitemap.xml`;

/**
 * Every canonical URL across the built site HTML pages, sorted & de-duplicated.
 * Pass `slug` to scope the result to a single kit.
 *
 * The site-wide list also carries the root gallery page itself — `SITE_URL/`
 * (the human entry page build.mjs writes at dist/index.html). The one-level-deep
 * kit glob below never sees it: it lives one level up. A sitemap that lists
 * every kit page but not the page that links to them all describes the
 * inventory, not the site (review website__devops m4).
 *
 * ⚠ The site-wide sitemap is derived from `dist/`, NOT from `sites/`.
 * `sites/` holds 138 directories; `npm run build` emits only the ones with a
 * loadable `brand-kits/<slug>.js` (79 at the time of writing). Scanning the
 * source tree advertised ~59 sites that are not on the internet — every one of
 * those `<loc>` entries is a 404 to a crawler, and they fed straight back into
 * the `links` gate's corpus. The sitemap must describe what SHIPS.
 *
 * The `--site <slug>` path is different and still reads `sites/`: a per-kit
 * sitemap is written into the source tree by a regen agent, before any build
 * exists, and it describes that kit's own authored pages.
 *
 * ⚠ `root` exists because this module and `tools/build.mjs` disagreed about what
 * "the project root" means: build.mjs uses `process.cwd()` (so it can be pointed
 * at a fixture), while this file derives its root from its own location. A build
 * run in a fixture therefore emitted a sitemap describing THIS repo's tree into
 * the fixture's dist/. That was silent while the scan target was `sites/` — the
 * real sites/ is never empty, so the wrong answer always looked like an answer.
 * Callers that set their own root must pass it.
 */
export function sitemapUrls(onlySlug = null, root = ROOT) {
  const urls = new Set();
  const cwd = join(root, onlySlug ? 'sites' : 'dist');
  const pattern = onlySlug ? `${onlySlug}/*.html` : '*/*.html';
  for (const rel of globSync(pattern, { cwd })) {
    const [slug, file] = rel.split('/');
    // Per-kit 404 pages are reached only through the root 404 shim and carry
    // noindex — they are not canonical destinations, so keep them out.
    if (file === '404.html') continue;
    urls.add(file === 'index.html' ? `${SITE_URL}/${slug}/` : `${SITE_URL}/${slug}/${file}`);
  }
  // The root gallery page (dist/index.html) is the site's human entry point and
  // must carry its own <loc> (review website__devops m4). Gated on the artifact
  // existing, exactly like the kit pages: a per-kit (`--site`) sitemap never
  // gets it — that file describes one kit's authored pages, not the gallery.
  if (!onlySlug && existsSync(join(cwd, 'index.html'))) {
    urls.add(`${SITE_URL}/`);
  }
  // An empty site-wide sitemap is never legitimate, and a zero-entry <urlset>
  // is indistinguishable from a healthy one to anything that does not count.
  // Same failure shape as the `links` gate's empty corpus: refuse, don't emit.
  if (!onlySlug && urls.size === 0) {
    throw new Error(
      `[gen-sitemap] no pages under ${cwd}/*/*.html and no ${cwd}/index.html — the site-wide ` +
        'sitemap is built from the deploy artifact, so run `npm run build` first. Refusing to ' +
        'emit an empty sitemap.',
    );
  }
  return [...urls].sort();
}

/**
 * The git-tracked SOURCE file behind a canonical URL (finding phlix-website-041).
 * The site-wide walker reads `dist/`, but dist bytes are build output — the
 * freshness signal must come from the source the author commits, because the
 * build runs on every deploy and its mtimes would all read "today". The map is
 * the inverse of sitemapUrls(): `SITE_URL/<slug>/` ships from
 * `sites/<slug>/index.html`, `SITE_URL/<slug>/<file>` from `sites/<slug>/<file>`,
 * and the gallery `SITE_URL/` from the root `index.html` template.
 */
function sourcePathFor(url) {
  if (url === `${SITE_URL}/`) return 'index.html';
  const rel = url.slice(SITE_URL.length + 1);
  return join('sites', rel.endsWith('/') ? `${rel}index.html` : rel);
}

/**
 * Map of repo-relative source path → the ISO-8601 committer date (`%cI`) of the
 * newest commit touching it — exactly what `git log -1 --format=%cI -- <path>`
 * answers per file, but collected in ONE history walk (a 645-URL sitemap may not
 * fork 645 git processes per build). `--no-renames` keeps every line a plain
 * path; walking newest-first and keeping the first sighting per path pins each
 * file to its own last change.
 *
 * Returns `null` — no map, every entry ships the bare <loc> form — when `root`
 * cannot vouch for a per-page date:
 *   - not a git checkout at all (a /tmp fixture build, a tarball install);
 *   - a SHALLOW checkout (`actions/checkout` defaults to depth 1, which is how
 *     the Pages deploy builds run): the graft commit lists the whole tree under
 *     ONE committer date, so every `<lastmod>` would read the deploy timestamp —
 *     the undifferentiated mass this feature exists to remove, dressed up as a
 *     freshness signal. `git rev-parse --is-shallow-repository` is the fact;
 *     bare-when-shallow is honest-when-unknown.
 * Inventing a map from file mtimes would ship a signal the repo cannot back, so
 * absence of the tag is the truthful shape for both arms.
 *
 * The memo is keyed by `root`, never a single module global: one process builds
 * the real repo AND fixture trees (r1 MAJOR-2 — an un-keyed cache leaks one
 * checkout's history into another's sitemap).
 */
const lastmodCache = new Map();

function gitLastmodMap(root) {
  const key = resolve(root);
  if (lastmodCache.has(key)) return lastmodCache.get(key);
  const map = computeGitLastmodMap(key);
  lastmodCache.set(key, map);
  return map;
}

function computeGitLastmodMap(root) {
  // Non-git checkouts throw here (rc 1, stderr suppressed) — that is the probe.
  let shallow;
  try {
    shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim() === 'true';
  } catch {
    return null;
  }
  if (shallow) return null;
  let out;
  try {
    out = execFileSync('git', ['log', '--no-renames', '--name-only', '--format=%x00%cI', '--', 'sites', 'index.html'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
  const map = new Map();
  let date = null;
  for (const line of out.split('\n')) {
    if (line.startsWith('\u0000')) {
      date = line.slice(1).trim();
      continue;
    }
    const path = line.trim();
    if (path && date && !map.has(path)) map.set(path, date);
  }
  if (map.size === 0) return null;
  return map;
}

export function buildSitemap(urls = sitemapUrls(), root = ROOT) {
  const lastmod = gitLastmodMap(root);
  const body = urls
    .map((u) => {
      // `<lastmod>` is optional per sitemaps.org, and it is emitted exactly when
      // `root` can vouch for a per-page history: a full-history git checkout
      // (finding phlix-website-041 — bare <loc> entries ship no freshness
      // signal, while a real per-page commit date says which pages actually
      // move). A fixture build (sources untracked) and a shallow CI/Pages
      // checkout (one graft date over the whole tree) both ship the old bare
      // form instead — the tag is a fact about the repo, never a timestamp
      // invented at build time, which would reset every "freshness" reading on
      // each deploy. `root` is the CALLER's build root (r1 MAJOR-2): callers in
      // build.mjs pass theirs; the default here is this module's repo, which is
      // the right answer for the standalone --site CLI.
      const date = lastmod?.get(sourcePathFor(u));
      return (
        `  <url>\n    <loc>${u}</loc>${date ? `\n    <lastmod>${date}</lastmod>` : ''}\n  </url>`
      );
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/**
 * `robots.txt` body. Defaults to the site-wide sitemap (what `dist/` needs);
 * pass a slug for a per-kit `robots.txt`, which new_site.md §10 requires to
 * reference **that kit's own** sitemap rather than the root one.
 */
export function robotsTxt(slug = null) {
  const sitemap = slug ? `${SITE_URL}/${slug}/sitemap.xml` : SITEMAP_URL;
  return `User-agent: *\nAllow: /\nSitemap: ${sitemap}\n`;
}

// Run standalone → write dist/sitemap.xml (+ robots.txt for convenience), or
// with `--site <slug>` write that one kit's sitemap.xml + robots.txt in place.
if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  const siteFlag = process.argv.indexOf('--site');
  const slug = siteFlag === -1 ? null : process.argv[siteFlag + 1];

  if (siteFlag !== -1 && !slug) {
    console.error('[gen-sitemap] --site requires a kit slug');
    process.exit(1);
  }

  if (slug) {
    const urls = sitemapUrls(slug);
    if (urls.length === 0) {
      console.error(`[gen-sitemap] no pages found under sites/${slug}/ — wrong slug?`);
      process.exit(1);
    }
    const out = join(SITES, slug);
    writeFileSync(join(out, 'sitemap.xml'), buildSitemap(urls), 'utf8');
    writeFileSync(join(out, 'robots.txt'), robotsTxt(slug), 'utf8');
    console.log(`[gen-sitemap] wrote sites/${slug}/sitemap.xml (${urls.length} URLs) + robots.txt`);
  } else {
    // sitemapUrls() reads DIST and throws on an empty one, so the mkdir here is
    // only so the write below has somewhere to land on an already-built tree.
    mkdirSync(DIST, { recursive: true });
    const urls = sitemapUrls();
    writeFileSync(join(DIST, 'sitemap.xml'), buildSitemap(urls), 'utf8');
    writeFileSync(join(DIST, 'robots.txt'), robotsTxt(), 'utf8');
    console.log(`[gen-sitemap] wrote dist/sitemap.xml (${urls.length} URLs) + robots.txt`);
  }
}
