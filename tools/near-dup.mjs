#!/usr/bin/env node
/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// near-dup.mjs — body-text near-duplicate budget gate (finding phlix-website-017,
// step phlix-website::S-web-016).
//
//   node tools/near-dup.mjs [--top N] [--sites DIR]
//
// `--sites DIR` points the scan at another sites/ root (test/near-dup-gate
// uses it to run the CLI red against a planted fixture); default is the
// repo's own sites/.
//
// check-meta.mjs fences META-level uniqueness only: rules 7-9 over there compare
// effective titles/descriptions/keywords by exact normalized key (the owners-map
// machinery in tools/meta-derive.mjs). Body text was ungated — the reviewer's
// trigram sweep of the features.html family measured 0.55-0.82 pairwise
// similarity across kits (long passages copied verbatim except kit names and
// colors), and search engines cluster such pages as soft duplicates.
//
// This gate EXTENDS that near-dup machinery to the body: the same
// normalizeMeta() keying and the same owner-map idea (first-claim-wins,
// cross-kit collisions are the conviction), widened from exact keys to a
// word-trigram Jaccard over the extracted body text, computed pairwise WITHIN
// each page-family (index.html vs index.html across kits — never cross-family)
// and only ACROSS kits (two pages of the same kit are different pages by
// construction).
//
// Three convictions, one green today by grandfathering, per the seat's declared
// alternative to a 138-page rewrite:
//   1. HARD-CLONE ceiling — a pair at similarity >= CEILING_SIMILARITY is a
//      byte-identical body (kit name and colors live in markup stripped from
//      the text; only whole-page copies reach 1.0). Any such pair NOT on the
//      named HARD_CLONES allowlist fails outright. The allowlist is the
//      grandfather list; the five entries are the measured cluster.
//   2. PAIR BUDGET — the count of pairs at similarity >= SIMILARITY_THRESHOLD
//      must not exceed BODY_NEAR_DUP_PAIR_BUDGET. The budget is the measured
//      cluster (features.html alone holds 5248 of the 12711 violating pairs,
//      matching the reviewer's cited family). It is a BURN-DOWN number: its
//      target is 0, it may only move DOWN as kits are rewritten, and a rise is
//      a gate failure, not a re-pin. New near-dupes therefore cannot enter the
//      corpus: any fresh pair pushes the count past the pinned budget.
//   3. NON-VACUITY — the scan must see eligible pages; an empty or unreadable
//      corpus exits 1 (a green by silence is never a green).
//
// Re-pin ritual (only legitimate when the corpus SHRINKS the count): rewrite
// kit-identical bodies until the measured count falls, re-run
// `npm run near-dup`, and lower BODY_NEAR_DUP_PAIR_BUDGET to the new measured
// total in the same commit. test/near-dup-gate.test.mjs pins the budget to the
// live measurement, so a re-pin that only edits the constant without curing
// copy goes red.
//
// Short-page carve-out: pages under MIN_TRIGRAMS trigrams (the stubby 404.html
// family) are excluded from eligibility — a 15-word page shares its whole
// skeleton with every other 15-word page and the ratio measures boilerplate,
// not copy. The count of excluded pages is printed, never hidden.
//
// Parsing: focused regex over the in-tree HTML (no new runtime dependency),
// same posture as check-meta.mjs. Runs over sites/ SOURCES before the build,
// like rules 1-11 there.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeMeta } from './meta-derive.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');

/** The canonical page families, per new_site.md §2. Pairwise similarity is
 *  computed WITHIN a family across kits, never between families. */
export const NEAR_DUP_FAMILIES = Object.freeze([
  'index.html',
  'features.html',
  'clients.html',
  'download.html',
  'plugins.html',
  'docs.html',
  'hub.html',
  'about.html',
  '404.html',
]);

/** Two bodies at or over this trigram Jaccard are a near-dup pair. The value
 *  is the reviewer's cluster floor (website-017: 0.55-0.82 features.html). */
export const SIMILARITY_THRESHOLD = 0.55;

/** At or over this the bodies are indistinguishable — a hard clone, not a
 *  soft near-dup. Only the named allowlist entries may sit here. */
export const CEILING_SIMILARITY = 0.995;

/** A page with fewer trigrams than this is boilerplate-thin (404 stubs);
 *  excluded from eligibility so the ratio cannot measure skeletons. */
export const MIN_TRIGRAMS = 50;

/** The grandfather budget: pairs at or over SIMILARITY_THRESHOLD the corpus is
 *  allowed to carry. Measured 2026-12-24 at tip ea50cd1e across the 9 families
 *  of 138 kits: 12711 (index 2595, features 5248, clients 2883, download 667,
 *  plugins 8, docs 74, hub 6, about 721, 404 509). BURN-DOWN TARGET: 0. This
 *  number may only move DOWN, and only via the re-pin ritual in the header —
 *  raising it is the exact failure mode this gate exists to catch. */
export const BODY_NEAR_DUP_PAIR_BUDGET = 12711;

/** The named grandfather list of HARD clones (similarity >= CEILING_SIMILARITY,
 *  i.e. body text indistinguishable across kits). Keyed `family|slugA|slugB`
 *  with slugs sorted. Each MUST be rewritten per kit or deleted from this list
 *  (which then fails on the clone until it is) — nothing may join it.
 *  Burn-down ledger: 5 entries, target 0. */
export const HARD_CLONES = Object.freeze([
  // Measured 2026-12-24: index.html bodies identical between these two kits.
  'index.html|boss-battle|mega-man',
  // The reviewer's features.html cluster, hard end: whole-page body copies.
  'features.html|glitch-entity|silver-screen',
  'features.html|tropical-lagoon|volcanic-forge',
  'clients.html|tropical-lagoon|volcanic-forge',
  'about.html|tropical-lagoon|volcanic-forge',
]);

/** The visible body text of a page: <body> region, scripts/styles/comments/
 *  tags removed, entities dropped, then normalized with the SAME keying the
 *  meta rules use (normalizeMeta: whitespace-collapsed, case-folded). */
export function bodyText(html) {
  let t = String(html);
  const bm = t.match(/<body\b[^>]*>([\s\S]*)<\/body>/i);
  if (bm) t = bm[1];
  t = t.replace(/<script\b[\s\S]*?<\/script>/gi, ' ');
  t = t.replace(/<style\b[\s\S]*?<\/style>/gi, ' ');
  t = t.replace(/<!--[\s\S]*?-->/g, ' ');
  t = t.replace(/<[^>]+>/g, ' ');
  // Numeric entities decode (they can carry real letters); named entities are
  // replaced by a space — punctuation and layout words, never copy substance.
  t = t.replace(/&#([0-9]+);/g, (_m, cp) => {
    const n = Number(cp);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
  });
  t = t.replace(/&[a-z][a-z0-9]*;/gi, ' ');
  return normalizeMeta(t);
}

/** The set of word trigrams of a normalized body text. */
export function trigrams(text) {
  const words = String(text).match(/[a-z0-9]+/g) ?? [];
  const grams = new Set();
  for (let i = 0; i + 3 <= words.length; i++) {
    grams.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  return grams;
}

/** Jaccard similarity of two trigram sets: |intersection| / |union|. */
export function similarity(a, b) {
  if (a.size === 0 && b.size === 0) return 1;
  if (a.size === 0 || b.size === 0) return 0;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  let inter = 0;
  for (const g of small) if (big.has(g)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Pairwise near-dup scan of one page-family across kits. Takes [{slug, text}]
 *  (already-read bodies) so the scanner is testable without touching disk.
 *  Returns the violating pairs (sim >= threshold), sorted worst-first. */
export function scanFamily(family, docs, { threshold = SIMILARITY_THRESHOLD, minGrams = MIN_TRIGRAMS } = {}) {
  const eligible = [];
  let skipped = 0;
  for (const { slug, text } of docs) {
    const grams = trigrams(text);
    if (grams.size < minGrams) skipped++;
    else eligible.push({ slug, grams });
  }
  const pairs = [];
  for (let i = 0; i < eligible.length; i++) {
    for (let j = i + 1; j < eligible.length; j++) {
      const sim = similarity(eligible[i].grams, eligible[j].grams);
      if (sim >= threshold) {
        pairs.push({ family, a: eligible[i].slug, b: eligible[j].slug, sim });
      }
    }
  }
  pairs.sort((x, y) => y.sim - x.sim || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
  return { pages: docs.length, eligible: eligible.length, skipped, pairs };
}

/** The clone-key form: `family|slugA|slugB`, slugs sorted, so authoring order
 *  cannot dodge the allowlist. */
export function pairKey({ family, a, b }) {
  const [first, second] = a <= b ? [a, b] : [b, a];
  return `${family}|${first}|${second}`;
}

/** Scan the whole sites/ corpus: every family, every kit. */
export function scanCorpus({ sitesDir = SITES, families = NEAR_DUP_FAMILIES } = {}) {
  const slugs = readdirSync(sitesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .filter((d) => families.some((f) => existsSync(join(sitesDir, d.name, f))))
    .map((d) => d.name)
    .sort();
  const perFamily = [];
  for (const family of families) {
    const docs = [];
    for (const slug of slugs) {
      const file = join(sitesDir, slug, family);
      if (!existsSync(file)) continue;
      docs.push({ slug, text: bodyText(readFileSync(file, 'utf8')) });
    }
    if (docs.length === 0) continue;
    perFamily.push({ family, ...scanFamily(family, docs) });
  }
  const pairs = perFamily.flatMap((r) => r.pairs);
  pairs.sort((x, y) => y.sim - x.sim || pairKey(x).localeCompare(pairKey(y)));
  const worst = pairs[0] ?? null;
  return {
    sites: slugs.length,
    perFamily,
    pairs,
    totalPairs: pairs.length,
    hardClones: pairs.filter((p) => p.sim >= CEILING_SIMILARITY),
    worst,
  };
}

/** Evaluate the scan against the declared budget + clone allowlist.
 *  Returns { ok, errors, measured }. */
export function evaluateNearDup(scan, { budget = BODY_NEAR_DUP_PAIR_BUDGET, allowlist = HARD_CLONES } = {}) {
  const errors = [];
  if (scan.sites === 0 || scan.perFamily.length === 0) {
    errors.push('near-dup scan found no sites/*/ pages — a green by silence is never a green');
    return { ok: false, errors, measured: scan };
  }
  // Family non-vacuity: a family that vanishes from the scan would DELETE its
  // violating pairs from the count and could push the total under a budget
  // pinned to the full corpus — the budget may be dodged only by curing copy.
  const seen = new Set(scan.perFamily.map((r) => r.family));
  for (const family of NEAR_DUP_FAMILIES) {
    if (!seen.has(family)) {
      errors.push(
        `page-family ${family} vanished from the scan — no sites/*/${family} found; ` +
          `dropping a family out of the corpus shrinks the measured count without curing copy`,
      );
    }
  }
  const allowed = new Set(allowlist);
  for (const clone of scan.hardClones) {
    if (!allowed.has(pairKey(clone))) {
      errors.push(
        `HARD CLONE ${pairKey(clone)} (similarity ${clone.sim.toFixed(3)}): bodies are ` +
          `indistinguishable across kits — rewrite per kit; nothing may join HARD_CLONES`,
      );
    }
  }
  if (scan.totalPairs > budget) {
    errors.push(
      `body near-dup budget exceeded: ${scan.totalPairs} pair(s) at similarity >= ` +
        `${SIMILARITY_THRESHOLD} over the declared budget ${budget} — the cluster may only ` +
        `shrink (burn-down target 0); a new near-dup must be rewritten per kit, not re-pinned`,
    );
  }
  return { ok: errors.length === 0, errors, measured: scan };
}

// ---- CLI ----
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2);
  const flag = (name, fallback) => {
    const i = argv.indexOf(name);
    return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
  };
  const topN = argv.includes('--top') ? Math.max(1, Number(flag('--top', '10')) || 10) : 0;
  const scan = scanCorpus({ sitesDir: resolve(flag('--sites', SITES)) });
  const verdict = evaluateNearDup(scan);
  for (const e of verdict.errors) console.error(`  ✗ ${e}`);
  const perFam = scan.perFamily
    .map((r) => `${r.family.replace('.html', '')} ${r.pairs.length}`)
    .join(', ');
  const worst = scan.worst
    ? `; worst ${pairKey(scan.worst)} at ${scan.worst.sim.toFixed(3)}`
    : '';
  if (topN) {
    for (const p of scan.pairs.slice(0, topN)) {
      console.log(`  ${p.sim.toFixed(3)}  ${pairKey(p)}`);
    }
  }
  if (!verdict.ok) {
    console.error(
      `[near-dup] FAIL — ${scan.totalPairs} near-dup pair(s) (budget ${BODY_NEAR_DUP_PAIR_BUDGET}) ` +
        `across ${scan.sites} sites / ${scan.perFamily.length} families`,
    );
    process.exit(1);
  }
  console.log(
    `[near-dup] OK — ${scan.totalPairs} body near-dup pair(s) at >= ${SIMILARITY_THRESHOLD} ` +
      `within the pinned budget ${BODY_NEAR_DUP_PAIR_BUDGET} (burn-down target 0); ` +
      `${scan.hardClones.length}/${HARD_CLONES.length} grandfathered hard clones, ` +
      `threshold ${SIMILARITY_THRESHOLD}, ceiling ${CEILING_SIMILARITY}, ` +
      `families: ${perFam}${worst}`,
  );
}
