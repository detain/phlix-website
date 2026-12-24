#!/usr/bin/env node
/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// site-ratchet.mjs — the per-site zero-fail burn-down policy shared by the
// two dist gates (tools/a11y.mjs and tools/render-check.mjs).
//
// ---------------------------------------------------------------------------
// Why page-count budgets became per-site targets (finding phlix-website-020)
// ---------------------------------------------------------------------------
// `A11Y_FAILING_PAGES_BUDGET` and `RENDER_ALL_DEFECT_BUDGET` count PAGES and
// DEFECTS corpus-wide. A count says nothing about WHICH site carries the debt:
// one site can drown the ratchet while another pays down, the gate stays
// green either way, and a brand-new site is born INSIDE the budget — its
// failing pages fit under the ceiling until the ceiling is re-pinned. The
// finding's own words: "new sites are born inside budget, and budgets count
// pages so one defective site inflates/deflates numbers without ever forcing
// closure."
//
// The per-site law closes both holes: every site in the build manifest must
// ship ZERO failing units unless it is explicitly named on that gate's
// burn-down roster. Three consequences, all mechanical:
//
//   * a new site cannot be born inside the budget — it is not on the roster,
//     so its first failing page reddens the gate (a planted failing site is
//     convicted by test/site-ratchet.test.mjs);
//   * the roster is a per-site zero-fail list with a burn-down obligation —
//     an entry whose site measures clean MUST be removed (the `paid-off`
//     class below reddens the stale name), so the list can only shrink;
//   * coverage is reported in SITES against the manifest denominator, not in
//     pages — "N of M sites at zero" is the number a burn-down is planned
//     from.
//
// The corpus-wide count ratchets stay as the total-debt ceiling: they catch a
// rostered site regressing past what its peers paid down, which the per-site
// law alone tolerates while the site stays on the roster.
//
// The root pages (dist/index.html, dist/404.html) are not manifest sites but
// they ship, so they are audited as the named pseudo-site `(root)` — a root
// regression needs a roster entry too, and a roster entry for a clean root is
// a paid-off stale name like any other.

/** The pseudo-site that owns dist's two root pages. */
export const ROOT_SITE = '(root)';

/**
 * Which site a page belongs to: the first path segment under `dist/`, or
 * ROOT_SITE for the root pages. Accepts a pa11y-ci report key (a `file://`
 * URL), an absolute path, or a repo-relative `dist/...` path (what
 * render-check --all probes with).
 *
 * @param {string} pageRef
 * @returns {string}
 */
export function siteOfPage(pageRef) {
  let path = String(pageRef);
  if (path.startsWith('file://')) path = new URL(path).pathname;
  const i = path.indexOf('/dist/');
  if (i !== -1) path = path.slice(i + '/dist/'.length);
  else path = path.replace(/^dist\//, '');
  const slash = path.indexOf('/');
  return slash === -1 ? ROOT_SITE : path.slice(0, slash);
}

/**
 * Group a pa11y-ci report's pages by site.
 *
 * @param {Record<string, unknown[]>} results  the report's `results` map
 * @returns {Map<string, {failing: number, total: number}>} site -> page counts
 */
export function groupPagesBySite(results) {
  if (!results || typeof results !== 'object') {
    throw new TypeError(
      '[site-ratchet] groupPagesBySite: results is required — refusing to count an unreadable report as zero',
    );
  }
  const bySite = new Map();
  for (const [ref, issues] of Object.entries(results)) {
    const site = siteOfPage(ref);
    const rec = bySite.get(site) ?? { failing: 0, total: 0 };
    rec.total += 1;
    if (Array.isArray(issues) && issues.length > 0) rec.failing += 1;
    bySite.set(site, rec);
  }
  return bySite;
}

/**
 * The per-site zero-fail decision, shared by both gates so the rules cannot
 * drift apart (same law as render-check's PAGE_REPORT extraction).
 *
 * Inputs are measured facts, never guesses:
 *   * `siteCounts`  — Map site -> {failing, total} over the AUDITED corpus
 *                     (every page the gate actually looked at, grouped);
 *   * `manifestSites` — the build manifest's built slugs: the denominator;
 *   * `debtSites`   — the gate's burn-down roster (explicit named list).
 *
 * Four verdicts, in precedence order:
 *   * `integrity` (exit 1) — the roster and the corpus cannot both be true:
 *       - `stale`: a roster entry is not a manifest site (nor `(root)`) —
 *         the list only shrinks BY REMOVAL, and a dead name is a removal
 *         that never happened;
 *       - `uncovered`: a manifest site is absent from the audited corpus —
 *         a site the gate cannot see cannot be declared zero-fail;
 *       - `paidOff`: a rostered site measures clean — its debt is paid and
 *         the entry MUST come off the list (this is the shrink-only law
 *         made mechanical: a roster cannot hoard excused sites).
 *   * `offenders` (exit 2) — a site has failing units and is not on the
 *     roster: a new site born failing, or a rostered site that left the
 *     roster before its debt was paid.
 *   * `within` (exit 0) — every failing site is rostered, every roster
 *     entry still carries debt, and the manifest is fully audited.
 *
 * `zeroFail`/`total` is the coverage statement in sites: how many manifest
 * sites ship clean, out of the manifest denominator.
 *
 * @param {{siteCounts: Map<string, {failing: number, total: number}>, manifestSites: string[], debtSites: string[]}} args
 * @returns {{exit: number, kind: 'within'|'offenders'|'integrity', offenders: Array<{site: string, failing: number}>, stale: string[], uncovered: string[], paidOff: string[], zeroFail: number, total: number}}
 */
export function classifySiteRatchet({ siteCounts, manifestSites, debtSites }) {
  if (!(siteCounts instanceof Map)) {
    throw new TypeError('[site-ratchet] siteCounts must be the Map from groupPagesBySite');
  }
  if (!Array.isArray(manifestSites) || manifestSites.length === 0) {
    throw new TypeError(
      '[site-ratchet] manifestSites must be the non-empty manifest list — a gate cannot report coverage against an unknown denominator',
    );
  }
  if (!Array.isArray(debtSites)) {
    throw new TypeError('[site-ratchet] debtSites must be the roster array');
  }
  const manifest = new Set(manifestSites);
  const debt = new Set(debtSites);
  if (debt.size !== debtSites.length) {
    throw new TypeError('[site-ratchet] debtSites contains duplicate entries');
  }

  // Integrity first: a roster or corpus that cannot be reconciled makes the
  // offender verdict meaningless.
  const stale = debtSites.filter((s) => s !== ROOT_SITE && !manifest.has(s));
  const uncovered = manifestSites.filter((s) => !siteCounts.has(s));
  const paidOff = debtSites.filter((s) => siteCounts.get(s)?.failing === 0);
  if (stale.length || uncovered.length || paidOff.length) {
    return {
      exit: 1,
      kind: 'integrity',
      offenders: [],
      stale,
      uncovered,
      paidOff,
      zeroFail: 0,
      total: manifestSites.length,
    };
  }

  const offenders = [];
  for (const [site, rec] of siteCounts) {
    if (rec.failing > 0 && !debt.has(site)) offenders.push({ site, failing: rec.failing });
  }
  offenders.sort((a, b) => b.failing - a.failing || a.site.localeCompare(b.site));

  const failingManifestSites = [...siteCounts].filter(
    ([site, rec]) => manifest.has(site) && rec.failing > 0,
  ).length;
  const zeroFail = manifestSites.length - failingManifestSites;

  return {
    exit: offenders.length ? 2 : 0,
    kind: offenders.length ? 'offenders' : 'within',
    offenders,
    stale: [],
    uncovered: [],
    paidOff: [],
    zeroFail,
    total: manifestSites.length,
  };
}

/**
 * Parse the build manifest's shipped-site denominator out of the
 * `window.__PHLIX_KITS__` source (the same read tools/render-check.mjs --all
 * already relies on). Returns null when the source is absent or unparseable —
 * callers must treat null as a harness failure, never as an empty corpus.
 *
 * @param {string} manifestSrc
 * @returns {string[]|null}
 */
export function parseManifestSites(manifestSrc) {
  const m = /^window\.__PHLIX_KITS__\s*=\s*(.+?);\s*$/s.exec(manifestSrc);
  if (!m) return null;
  try {
    return JSON.parse(m[1])
      .filter((k) => k && k.built === true)
      .map((k) => k.slug);
  } catch {
    return null;
  }
}

/**
 * The named-roster denominator law, for the fences that gate by NAME rather
 * than by measurement (test/contrast-token-pairs.test.mjs's hand rosters).
 *
 * A roster with no denominator cannot report coverage: it fences the sites a
 * reviewer happened to name and says nothing about the rest, so a new site can
 * be born outside every list and the suite stays green. This turns the roster
 * into a burn-down target over the manifest denominator:
 *
 *   * `uncovered` — a manifest site in neither the fenced list nor the
 *     pending list. A new shipped site lands here, which is the acceptance
 *     clause "new sites cannot be born inside budget";
 *   * `hoarding`  — a site in BOTH lists: it graduated into a real roster and
 *     must leave the pending list, so the list can only shrink by graduation;
 *   * `stale`     — a name in either list that is not a manifest site (a
 *     roster may not carry dead entries);
 *   * `overCap`   — the pending list grew past its pinned cap: the same
 *     only-downward ratchet the measured budgets run, applied to the list.
 *
 * @param {{manifestSites: string[], fenced: Iterable<string>, pending: string[], pendingCap: number}} args
 * @returns {{findings: string[], covered: number, total: number, pending: number}}
 */
export function classifySiteCoverage({ manifestSites, fenced, pending, pendingCap }) {
  if (!Array.isArray(manifestSites) || manifestSites.length === 0) {
    throw new TypeError(
      '[site-ratchet] manifestSites must be the non-empty manifest list — a roster cannot report coverage against an unknown denominator',
    );
  }
  if (!Array.isArray(pending)) {
    throw new TypeError('[site-ratchet] pending must be the burn-down list array');
  }
  const man = new Set(manifestSites);
  const hand = new Set(fenced);
  const pend = new Set(pending);
  if (pend.size !== pending.length) {
    throw new TypeError('[site-ratchet] pending contains duplicate entries');
  }
  const findings = [];
  for (const s of pending) {
    if (!man.has(s)) findings.push(`stale: ${s} is pending but ships nothing`);
    if (hand.has(s)) findings.push(`hoarding: ${s} is hand-fenced AND pending — remove it`);
  }
  for (const s of hand) {
    if (!man.has(s)) findings.push(`stale: ${s} is fenced but ships nothing`);
  }
  for (const s of manifestSites) {
    if (!hand.has(s) && !pend.has(s)) {
      findings.push(`uncovered: ${s} ships in no named roster and no pending list`);
    }
  }
  if (pending.length > pendingCap) {
    findings.push(
      `over-cap: ${pending.length} pending site(s) > the pinned ${pendingCap} — the burn-down list only shrinks`,
    );
  }
  const covered = manifestSites.filter((s) => hand.has(s)).length;
  return { findings, covered, total: manifestSites.length, pending: pending.length };
}
