// tools/lh-sample.cjs — the Lighthouse CI URL sample + assertion matrix
// (S-web-014, website-015).
//
// The gate grades a FIXED ten-page entry set (derivation: lighthouserc.cjs
// "THE ENTRY SET") plus a ROTATING cohort of the heaviest kits outside that
// set. The entry pages keep the measured-derivation discipline — a
// regression on an entry path reds the very next push. The rotation answers
// the coverage half of website-015: budgets used to see 10 of 723 pages and
// the heaviest kits (street-mural, celtic-twilight, copper-steampunk, ...)
// were absent entirely, so a transfer/time blow-up on any of them rode
// green forever.
//
// HOW THE SAMPLE IS BUILT, per load:
//   1. Rank every kit by a STATIC landing-page weight proxy:
//      index.html + css/ + js/ + img/ + the WOFF2 faces its CSS references
//      (an upper bound on what the page can transfer — lazy loading only
//      lowers it). Read from dist/ when a build is on disk (CI builds
//      before it collects; a heavy newcomer kit therefore enters the pool
//      on the same push that made it heavy — that is the regression this
//      rotation exists to catch). Without a build, fall back to the
//      committed ranking snapshot below.
//   2. Take the top POOL_SIZE heaviest kits that are NOT already graded
//      entries.
//   3. Deal the pool round-robin by weight rank across COHORTS cohorts
//      (rank r -> cohort r % COHORTS), so EVERY cohort carries one of the
//      COHORTS heaviest kits — "the heaviest kits enter the sample across
//      runs" holds by construction, not by luck.
//   4. Pick the cohort for this run from GITHUB_RUN_NUMBER (each workflow
//      file has its own counter, so a push can sample different cohorts in
//      lighthouse.yml and pages.yml — extra coverage, never less), or the
//      UTC day-of-year when the variable is absent (local runs, unit tests).
//
// The result is memoized per process: lighthouserc.cjs and
// lighthouserc.desktop.cjs load in the same `require` cache, and
// test/lighthouse-gate.test.mjs pins the two URL lists equal, in order.
//
// Budget law (M-WEBSITE-01): every bound is derived from the measured
// reality of the pages it grades. The entry budgets were derived in
// lighthouserc.cjs's header; the rotation budgets were re-derived from the
// 2026-12-23 worst-of-3 pass over the whole 15-kit pool (recorded there).
// Each config builds its own two-row assertMatrix — entry pages on the
// entry budgets, rotation kits on the rotation budgets — and
// test/lighthouse-gate.test.mjs pins that every collected URL is matched by
// exactly one matrix row, so nothing is ever collected-but-unasserted.

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const HOST = 'http://127.0.0.1:8080';

// The ten entry-path pages — fixed, always graded; the derivation of each
// member lives in lighthouserc.cjs ("THE ENTRY SET").
const ENTRY_PATHS = [
  '/',
  '/abstract-canvas/',
  '/stellar-command/',
  '/storm-chaser/',
  '/swiss-modernist/',
  '/terraform/',
  '/velocity-x/',
  '/void-walker/',
  '/chrome-velocity/',
  '/neon-noir/',
];

// Rotation geometry: 15 heaviest non-entry kits, dealt across 3 cohorts of 5.
const POOL_SIZE = 15;
const COHORTS = 3;

// Committed fallback ranking (S-web-014, 2026-12-23, dist at 007a6c93,
// static weight computed by the recipe above). Used only when dist/ is not
// on disk — CI always builds before collecting, so this list serves local
// checkouts and the unit-test venue, where the sample just has to be
// deterministic. Refresh it whenever the measured pool is re-derived.
const FALLBACK_POOL = [
  'street-mural',
  'celtic-twilight',
  'copper-steampunk',
  'renaissance-atelier',
  'egyptian-dusk',
  'marina-breeze',
  'bollywood-dreams',
  'soundwave-studio',
  'stardust-observatory',
  'mid-century-modern',
  'speakeasy-gold',
  'library-amber',
  'dia-de-muertos',
  'solarpunk-eden',
  'psychedelic-groove',
];

function slugOf(p) {
  return p.replace(/^\//, '').replace(/\/$/, '');
}
const ENTRY_SET = new Set(ENTRY_PATHS.map(slugOf).filter(Boolean));

function dirSize(dir) {
  let total = 0;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    return 0;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += dirSize(full);
    else {
      try {
        total += fs.statSync(full).size;
      } catch (err) {
        /* unreadable file: contributes nothing to the bound */
      }
    }
  }
  return total;
}

// Static landing-page weight proxy for one kit (upper bound on transfer).
function kitWeight(dist, slug) {
  const kitDir = path.join(dist, slug);
  let size = 0;
  try {
    size += fs.statSync(path.join(kitDir, 'index.html')).size;
  } catch (err) {
    return 0; // no landing page -> not a gradeable kit
  }
  size += dirSize(path.join(kitDir, 'css'));
  size += dirSize(path.join(kitDir, 'js'));
  size += dirSize(path.join(kitDir, 'img'));
  const fontDir = path.join(dist, 'assets', 'fonts');
  const seen = new Set();
  for (const cssFile of ['base.css', 'theme.css', 'components.css', 'tokens.css']) {
    let css;
    try {
      css = fs.readFileSync(path.join(kitDir, 'css', cssFile), 'utf8');
    } catch (err) {
      continue;
    }
    for (const match of css.matchAll(/url\([^)]*?([a-z0-9-]+\.woff2)\)/g)) {
      const face = match[1];
      if (seen.has(face)) continue;
      seen.add(face);
      try {
        size += fs.statSync(path.join(fontDir, face)).size;
      } catch (err) {
        /* face not vendored: the page cannot transfer what is not there */
      }
    }
  }
  return size;
}

// Rank the heaviest non-entry kits by static weight; fall back to the
// committed snapshot when dist/ is not on disk.
function pool() {
  const dist = path.join(ROOT, 'dist');
  let slugs;
  try {
    slugs = fs
      .readdirSync(dist, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(dist, entry.name, 'index.html')))
      .map((entry) => entry.name);
  } catch (err) {
    return FALLBACK_POOL.slice();
  }
  return slugs
    .filter((slug) => !ENTRY_SET.has(slug))
    .map((slug) => [slug, kitWeight(dist, slug)])
    .filter(([, weight]) => weight > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, POOL_SIZE)
    .map(([slug]) => slug);
}

// Which cohort this run grades: the CI run number when present, else the UTC
// day-of-year — both are just an index into COHORTS.
function cohortIndex() {
  const raw = parseInt(process.env.GITHUB_RUN_NUMBER, 10);
  if (Number.isFinite(raw) && raw > 0) return raw % COHORTS;
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  return Math.floor((now.getTime() - start) / 86400000) % COHORTS;
}

// The rotation slugs of one cohort, heaviest-first (pure: the gate test
// walks all cohorts without env games).
function cohortSlugs(cohort, ranked) {
  return (ranked || pool()).filter((_, rank) => rank % COHORTS === cohort);
}

function urlsFor(paths) {
  return paths.map((p) => HOST + p);
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// An anchored alternation over exact URLs — the `matchingUrlPattern` each
// assertMatrix row scopes itself with (LHCI tests it against the LHR final
// URL with RegExp.test; anchoring makes it membership, not substring).
function urlPattern(urls) {
  return `^(?:${urls.map(escapeRe).join('|')})$`;
}

let cached = null;

// The full sample for this run: the ten fixed entry pages, then the five
// rotation kits of this run's cohort, plus the two matrix patterns.
function sample() {
  if (cached) return cached;
  const cohort = cohortIndex();
  const ranked = pool();
  const rotation = cohortSlugs(cohort, ranked);
  const entryUrls = urlsFor(ENTRY_PATHS);
  const rotationUrls = urlsFor(rotation.map((slug) => `/${slug}/`));
  cached = {
    cohort,
    pool: ranked,
    rotation,
    urls: [...entryUrls, ...rotationUrls],
    entryPattern: urlPattern(entryUrls),
    rotationPattern: urlPattern(rotationUrls),
  };
  return cached;
}

module.exports = {
  sample,
  cohortSlugs,
  pool,
  ENTRY_PATHS,
  FALLBACK_POOL,
  POOL_SIZE,
  COHORTS,
  HOST,
};
