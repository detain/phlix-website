#!/usr/bin/env node
/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// render-check.mjs — render pages in a real browser and report the defects
// that source inspection cannot see.
//
//   node tools/render-check.mjs --site <slug>            # one kit, every page,
//                                                        # every viewport (deep)
//   node tools/render-check.mjs --site <slug> --shots    # also write PNGs
//   node tools/render-check.mjs --all                    # the shipped dist
//                                                        # surface (broad, CI)
//
// Why this exists: the `abstract-canvas` pilot found three defects that no
// linter, grep or code review caught, because they are layout facts, not source
// facts —
//   • the hero's whole composition rendered 0x0 (absolutely-positioned children
//     plus `margin-inline:auto` → shrink-to-fit, so `aspect-ratio` had nothing
//     to resolve against);
//   • the mascot's tip bubble covered the primary CTA at 320px;
//   • a fixed toggle sat underneath the mascot.
// It hand-rolled a puppeteer harness to find them. Shipping it as a tool means
// the remaining 49 authors run one command instead of writing that harness —
// which is both faster and more consistent.
//
// WHAT `--all` IS, AND WHY THE TWO MODES ARE NOT THE SAME SHAPE
// -------------------------------------------------------------
// `--site` is the AUTHORING tool: one kit, all its pages, six viewports, the
// 4-second delayed-settle probe at every viewport pair. That is ~29s per page,
// ~4.5 minutes for a nine-page kit — right for a human fixing one kit,
// impossible as a CI gate over the whole estate.
//
// `--all` is the DEPLOY GATE: it renders the shipped artifact in dist/ (the
// two root pages plus each kit's index.html — the surface visitors land on)
// across a three-viewport band, with the delayed-settle timer paid once per
// page (at 320x640, where the pilot's mascot/CTA defect lived) instead of once
// per page-viewport pair. Same defect rules, same fail surface; the trade is
// secondary pages per kit, which `--site <slug>` still covers on demand and
// which pa11y-ci audits for WCAG on every page. A layout regression on a
// secondary page is caught when that kit's author (or a cure lane) runs it
// deep; the gate guarantees the landing surface can never ship broken.
//
// Requires a built dist/ (like the a11y gate, it audits the artifact, not the
// sources): run it after `npm run build`.
//
// `--all` audits the shipped surface against RENDER_ALL_DEFECT_BUDGET: an
// only-downward ratchet pinned from the measured baseline (same doctrine as
// tools/a11y.mjs's failing-page budget — a born-red gate gets muted).
// The MEASUREMENT is determinism-pinned (PLATE2-WEBTRIAGE): CSS animation
// phases frozen at fixed samples, overlap dedup on physical identity, and the
// page set taken from the build manifest — so the count is a function of the
// code, never of runner timing or dist/ clutter.
// On top of the count ratchet, `--all` enforces the PER-SITE ZERO-FAIL LAW
// (finding phlix-website-020, S-web-019): every manifest site must ship zero
// defects unless it is named on RENDER_ALL_DEBT_SITES below. A count budget
// excuses debt anonymously — one site can drown the number while another pays
// down, and a new site is born INSIDE the budget. The roster makes the debt
// per-site, reports coverage in sites against the manifest denominator, and
// reddens on a failing site nobody listed. `--site` stays an author's deep
// probe: exit 1 on any FAIL.

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer';
import { ROOT_SITE, siteOfPage, classifySiteRatchet, parseManifestSites } from './site-ratchet.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');
const SHARED = join(ROOT, 'shared');
const DIST = join(ROOT, 'dist');

// Every HTML page in a kit, canonical order first then anything else. A
// hardcoded list left `site_architecture.extra_pages` completely ungated — 16
// kits declare one, and `cottagecore-bloom`'s `seasons.html` had to be probed by
// hand because the tool skipped it.
const CANONICAL_ORDER = [
  'index.html',
  'features.html',
  'clients.html',
  'download.html',
  'plugins.html',
  'docs.html',
  'hub.html',
  'about.html',
  '404.html',
];

function canonicalSort(files) {
  return [...files].sort((a, b) => {
    const ia = CANONICAL_ORDER.indexOf(a);
    const ib = CANONICAL_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
  });
}

// 320x640 alone is not enough: the pilot's mascot/CTA overlap changed with
// viewport HEIGHT (a bottom-pinned floater moves, the hero CTA does not), so a
// defect present at 320x700 was absent at 320x640. These are the sizes the
// abstract-canvas review measured.
// Heights matter as much as widths: a bottom-pinned floater moves with the
// viewport height while the CTA does not, so 320x640 and 320x700 catch different
// overlaps.
//
// The two tablet widths were added after this list MISSED a blocker. A kit pinned
// its companion `@media (width >= 45rem)` (720px) while its nav breakpoint was
// 900px, so between 720 and 899px the dismiss button lay across a visitor-path
// card and swallowed 7 of 18 clicks aimed at it — an irreversible mis-hit, since
// dismissal persisted to localStorage. With nothing between 375 and 1280 the tool
// measured baseline is a budget, never a clean bill of health. Mirror of tools/
// a11y.mjs's failing-page ratchet: a gate born red is a gate muted; a gate with
// a pinned, only-downward count is a gate that can actually fail a regression.
export const RENDER_ALL_DEFECT_BUDGET = 759; // measured 2026-12-12: 759 defects across the 81 manifest-pinned pages; identical ordered fail/warn/page arrays across THREE concurrent full runs (PLATE2-WEBTRIAGE determinism cure). 761→759: the drop is the cure itself — one animated overlap caught mid-motion by both coverage samples used to count twice under two rounded sizes; physical-identity dedup measures it once.

// ---------------------------------------------------------------------------
// Per-site zero-fail burn-down roster (finding phlix-website-020, S-web-019)
// ---------------------------------------------------------------------------
// The doctrine and the mechanics live in tools/site-ratchet.mjs; this is the
// render gate's own list: every manifest site must ship ZERO defects under
// `--all` unless it is named here. A roster entry may only be removed when its
// site measures clean (classifySiteRatchet's paidOff arm reddens a stale name),
// and a new site is convicted the moment it fails — it is not on the list. The
// count budget above stays as the total-debt ceiling on top.
//
// Measured 2026-12-24 on the fresh post-S-web-002/S-web-003 build: 953 defects
// across the 81 manifest-pinned pages, and EVERY one of the 79 manifest sites
// plus the `(root)` pseudo-site carries at least one — so the honest roster is
// all 80 debt sites and the per-site law adds no red beyond what the count
// ratchet already carries. (The count ratchet itself is RED at this tip: 953 >
// the 759 pin set 2026-12-12, inherited render debt from the S-web-002/003
// cures landing after that pin. Re-pinning the COUNT upward is forbidden by the
// only-downward law, so it stays red for its owning lane to pay down; the
// per-site law below is what stops the number growing further, site by site.)
// Sorted by defect count DESCENDING — the burn-down order.
export const RENDER_ALL_DEBT_SITES = [
  'renaissance-atelier', // 53 defect(s)
  'street-mural', // 33 defect(s)
  'library-amber', // 32 defect(s)
  'void-walker', // 32 defect(s)
  'copper-steampunk', // 31 defect(s)
  'exo-atmospheric', // 31 defect(s)
  'holographic-future', // 26 defect(s)
  'nexus-core', // 25 defect(s)
  'cybernetic-surge', // 24 defect(s)
  'dyson-sphere', // 22 defect(s)
  'egyptian-dusk', // 22 defect(s)
  'bioluminescent-reef', // 21 defect(s)
  'bollywood-dreams', // 21 defect(s)
  'quantum-stream', // 21 defect(s)
  'ice-cathedral', // 20 defect(s)
  'apex-predator', // 19 defect(s)
  'dia-de-muertos', // 19 defect(s)
  'night-hawk', // 19 defect(s)
  'bio-engineering', // 18 defect(s)
  'chrome-velocity', // 18 defect(s)
  'desert-mirage', // 18 defect(s)
  'retro-seventies', // 18 defect(s)
  'synthetic-soul', // 18 defect(s)
  'celtic-twilight', // 16 defect(s)
  'event-horizon', // 16 defect(s)
  'marina-breeze', // 16 defect(s)
  'havoc', // 15 defect(s)
  'solarpunk-eden', // 15 defect(s)
  'wabi-sabi', // 15 defect(s)
  'soundwave-studio', // 14 defect(s)
  'inferno', // 13 defect(s)
  'manga-studio', // 12 defect(s)
  'art-nouveau-garden', // 11 defect(s)
  'blitzkrieg', // 9 defect(s)
  'editorial-underground', // 9 defect(s)
  'neural-link', // 9 defect(s)
  'afrofuturism', // 8 defect(s)
  'android-dreams', // 8 defect(s)
  'cottagecore-bloom', // 8 defect(s)
  'pastel-dreamscape', // 8 defect(s)
  'cosmic-horror', // 7 defect(s)
  'demolition-crew', // 7 defect(s)
  'prairie-bloom', // 7 defect(s)
  'storm-chaser', // 7 defect(s)
  'terraform', // 7 defect(s)
  'tropical-lagoon', // 7 defect(s)
  'festive-lantern', // 6 defect(s)
  'mid-century-modern', // 6 defect(s)
  'midnight-breakout', // 6 defect(s)
  'neon-blossom', // 6 defect(s)
  'nordic-saga', // 6 defect(s)
  'speakeasy-gold', // 6 defect(s)
  'thunder-strike', // 6 defect(s)
  'velocity-x', // 6 defect(s)
  'bamboo-sanctuary', // 5 defect(s)
  'marble-atrium', // 5 defect(s)
  'ricochet', // 5 defect(s)
  'autumn-harvest', // 4 defect(s)
  'cosmic-odyssey', // 4 defect(s)
  'cyber-tokyo', // 4 defect(s)
  'desert-horizon', // 4 defect(s)
  'digital-combat-zone', // 4 defect(s)
  'midnight-jazz', // 4 defect(s)
  'neon-noir', // 4 defect(s)
  'obsidian-pulse', // 4 defect(s)
  'pop-art-explosion', // 4 defect(s)
  'velocity-rush', // 4 defect(s)
  'venetian-masquerade', // 4 defect(s)
  'wilderness-trail', // 4 defect(s)
  'abstract-canvas', // 3 defect(s)
  'blaze-runner', // 3 defect(s)
  'cyber-pursuit', // 3 defect(s)
  'moroccan-bazaar', // 3 defect(s)
  'pixel-dungeon', // 3 defect(s)
  'psychedelic-groove', // 3 defect(s)
  'stardust-observatory', // 3 defect(s)
  'swiss-modernist', // 3 defect(s)
  'volcanic-forge', // 3 defect(s)
  'stellar-command', // 1 defect(s)
  '(root)', // 9 defect(s)
];

/**
 * Per-site coverage of a `--all` run, in SITES against the manifest
 * denominator (the finding's "count coverage in sites, not pages"). Pure +
 * exported so test/site-ratchet.test.mjs asserts the POLICY without a browser.
 *
 * `pages` are the probed page files (`index.html`, `404.html`,
 * `<slug>/index.html`) and `fails` the messages probePage pushed — each begins
 * with its page file followed by ` @<viewport>` (the zoom pass uses the page
 * file directly), so a fail's site is the site of the page it names.
 *
 * @param {string[]} pages  the page files --all probed
 * @param {string[]} fails  the defect messages collected
 * @param {string[]} manifestSites  built slugs from the kit manifest
 * @param {string[]} [debtSites]    the burn-down roster (defaults to the pin)
 * @returns {{exit: number, kind: 'within'|'offenders'|'integrity', offenders: Array<{site: string, failing: number}>, stale: string[], uncovered: string[], paidOff: string[], zeroFail: number, total: number}}
 */
export function renderSiteCoverage(pages, fails, manifestSites, debtSites = RENDER_ALL_DEBT_SITES) {
  const siteCounts = new Map();
  for (const pageFile of pages) {
    const site = siteOfPage(pageFile);
    if (!siteCounts.has(site)) siteCounts.set(site, { failing: 0, total: 0 });
  }
  for (const m of fails) {
    const pageFile = m.slice(0, m.indexOf(' @') === -1 ? m.length : m.indexOf(' @'));
    const site = siteOfPage(pageFile);
    const rec = siteCounts.get(site);
    if (!rec) {
      throw new TypeError(
        `[render-check] fail names an unprobed page (${pageFile}) — cannot attribute the defect to a site`,
      );
    }
    rec.failing += 1;
  }
  return classifySiteRatchet({ siteCounts, manifestSites, debtSites });
}

// reported PASS and a human reviewer found it by hand. Any kit whose component
// breakpoints disagree with its nav breakpoint has a band like this.
const VIEWPORTS = [
  { name: '320x640', width: 320, height: 640 },
  { name: '320x700', width: 320, height: 700 },
  { name: '375x667', width: 375, height: 667 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '860x720', width: 860, height: 720 },
  { name: 'desktop', width: 1280, height: 900 },
];

// The gate band for --all: phone (where the settle timer lives), the 768 tablet
// edge of the 720-899 breakpoint class named above, and desktop. Deep mode
// (--site) keeps the full six.
const VIEWPORTS_ALL = [
  { name: '320x640', width: 320, height: 640 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: 'desktop', width: 1280, height: 900 },
];

/* Requests that ALWAYS fail under the file:// scheme this harness renders with,
   and so say nothing about the site. Keep this list tight — every entry is a
   real defect the harness can no longer see. */
const EXEMPT_REQ = /favicon|manifest\.webmanifest/;

/**
 * The in-page defect report, shared by both modes so the rules cannot drift
 * apart. Collapses, horizontal overflow, clipping by overflow:hidden
 * ancestors, and text composited to near-invisible against its background.
 */
const PAGE_REPORT = () => {
  const out = { collapsed: [], overflow: null, invisibleText: [], clipped: [] };

  // 1. Elements that occupy zero area but contain content or children.
  //    This is the hero-collapse class of bug.
  // Deliberately collapsed UI is not a defect: a closed <details>, an
  // aria-hidden panel, a `[hidden]` node, or anything inside a
  // zero-height overflow:hidden clipper (collapsed mobile nav, accordion)
  // is *supposed* to render 0x0. Only unintentional collapse counts.
  const deliberatelyHidden = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (n.hasAttribute('hidden') || n.getAttribute('aria-hidden') === 'true') return true;
      if (n.tagName === 'DETAILS' && !n.open) return true;
      if (n.tagName === 'DIALOG' && !n.open) return true;
      const ns = getComputedStyle(n);
      if (ns.overflow !== 'visible' && n.getBoundingClientRect().height < 1) return true;
      if (ns.opacity === '0') return true;
    }
    return false;
  };
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    // getComputedStyle on a descendant of a display:none ancestor still
    // reports that descendant's own display, so the check above does not
    // catch them. An element that is not rendered at all has no client
    // rects — that is the reliable test, and it correctly keeps the
    // genuinely-collapsed case (display:block at 0x0 still has one rect).
    if (el.getClientRects().length === 0) continue;
    // A wrapper whose every child is unrendered and which has no text of
    // its own is legitimately empty at this breakpoint (e.g. the <nav>
    // holding a display:none mobile menu), not a collapse bug.
    const ownText = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent.trim())
      .join('');
    const allChildrenUnrendered =
      el.children.length > 0 && [...el.children].every((c) => c.getClientRects().length === 0);
    if (!ownText && allChildrenUnrendered) continue;
    const r = el.getBoundingClientRect();
    const hasSubstance = el.children.length > 0 || (el.textContent || '').trim().length > 0;
    if (hasSubstance && (r.width < 1 || r.height < 1) && !deliberatelyHidden(el)) {
      out.collapsed.push({
        sel:
          el.tagName.toLowerCase() +
          (el.id ? `#${el.id}` : '') +
          (el.className && typeof el.className === 'string'
            ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}`
            : ''),
        w: Math.round(r.width),
        h: Math.round(r.height),
      });
    }
  }

  // 2. Horizontal overflow — the page must never scroll sideways.
  if (document.documentElement.scrollWidth > window.innerWidth + 1) {
    out.overflow = {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  }

  const describe = (el) =>
    el.tagName.toLowerCase() +
    (el.id ? `#${el.id}` : '') +
    (el.className && typeof el.className === 'string'
      ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}`
      : '');

  // 3b. Content CLIPPED by an overflow:hidden ancestor.
  //
  // This is the check the scrollWidth test cannot make: a container with
  // `overflow:hidden` absorbs the overflow, so document.scrollWidth stays
  // equal to the viewport and the page "passes" while the <h1> and the
  // primary CTA are visibly cut off. Found on 5 of 9 pilot pages at 200%
  // text zoom. Only headings and controls are checked — decorative
  // clipping (marquees, bleed images) is intentional and not a defect.
  for (const el of document.querySelectorAll(
    'h1, h2, h3, a[href], button, input, select, textarea',
  )) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    for (let n = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
      const ns = getComputedStyle(n);
      const clipsX = ns.overflowX === 'hidden' || ns.overflowX === 'clip';
      const clipsY = ns.overflowY === 'hidden' || ns.overflowY === 'clip';
      if (!clipsX && !clipsY) continue;
      const nr = n.getBoundingClientRect();
      if (nr.width < 1 || nr.height < 1) continue;
      const overRight = clipsX && r.right - nr.right > 2;
      const overLeft = clipsX && nr.left - r.left > 2;
      const overBottom = clipsY && r.bottom - nr.bottom > 2;
      if (overRight || overLeft || overBottom) {
        out.clipped.push({
          el: describe(el),
          text: (el.textContent || '').trim().slice(0, 32),
          by: describe(n),
          edge: overRight ? 'right' : overLeft ? 'left' : 'bottom',
        });
        break;
      }
    }
  }

  // 4. Text the same colour as what is directly behind it.
  //
  // Alpha must be composited, not discarded. Reading only the first three
  // numbers treats `rgba(255,255,255,0.06)` as opaque white, which both
  // invents failures on legitimately translucent surfaces and hides real
  // ones where a faint overlay is doing the work.
  const parseRgba = (s) => {
    const n = (s.match(/[\d.]+/g) || []).map(Number);
    if (n.length < 3) return null;
    return { rgb: n.slice(0, 3), a: n.length > 3 ? n[3] : 1 };
  };
  const over = (fg, bg) => fg.rgb.map((c, i) => c * fg.a + bg.rgb[i] * (1 - fg.a));
  const lum = ([r, g, b]) => {
    const f = [r, g, b]
      .map((v) => v / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  };
  for (const el of document.querySelectorAll('p, h1, h2, h3, h4, li, a, span, button')) {
    const txt = (el.textContent || '').trim();
    if (!txt || el.children.length) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    // -webkit-background-clip:text intentionally makes the fill
    // transparent; that is a technique, not a defect.
    if (cs.webkitTextFillColor === 'rgba(0, 0, 0, 0)') continue;
    // Composite the whole ancestor stack onto white, so a translucent
    // overlay contributes its real share instead of being read as opaque
    // or skipped entirely.
    const layers = [];
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const c = parseRgba(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0) layers.push(c);
    }
    const rootBg = parseRgba(getComputedStyle(document.documentElement).backgroundColor);
    let bgRgb = rootBg && rootBg.a > 0 ? rootBg.rgb : [255, 255, 255];
    for (const layer of layers.reverse()) bgRgb = over(layer, { rgb: bgRgb, a: 1 });

    const fg = parseRgba(cs.color);
    if (fg) {
      // Text alpha composites against the background it sits on.
      const fgRgb = over(fg, { rgb: bgRgb, a: 1 });
      const [hi, lo] = [lum(fgRgb), lum(bgRgb)].sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio < 1.6) {
        out.invisibleText.push({ text: txt.slice(0, 40), ratio: ratio.toFixed(2) });
      }
    }
  }
  return out;
};

/**
 * The 200% text-zoom report, shared by both modes. Originally home-only,
 * which missed that the pilot broke on 5 of 9 pages at this zoom level.
 * Reports clipping as well as scroll overflow: an overflow:hidden container
 * absorbs the overflow, so the scrollWidth test alone reports a false PASS
 * while the <h1> and the primary CTA are cut off.
 */
const ZOOM_REPORT = () => {
  document.documentElement.style.fontSize = '32px';
  const describe = (el) =>
    el.tagName.toLowerCase() +
    (el.id ? `#${el.id}` : '') +
    (el.className && typeof el.className === 'string'
      ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}`
      : '');
  const clipped = [];
  for (const el of document.querySelectorAll('h1, h2, h3, a[href], button')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    for (let n = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
      const ns = getComputedStyle(n);
      const clipsX = ns.overflowX === 'hidden' || ns.overflowX === 'clip';
      const clipsY = ns.overflowY === 'hidden' || ns.overflowY === 'clip';
      if (!clipsX && !clipsY) continue;
      const nr = n.getBoundingClientRect();
      if (nr.width < 1 || nr.height < 1) continue;
      if (
        (clipsX && (r.right - nr.right > 2 || nr.left - r.left > 2)) ||
        (clipsY && r.bottom - nr.bottom > 2)
      ) {
        clipped.push({
          el: describe(el),
          text: (el.textContent || '').trim().slice(0, 32),
          by: describe(n),
        });
        break;
      }
    }
  }
  return {
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    clipped,
  };
};

/**
 * Determinism pin (PLATE2-WEBTRIAGE, 2026-12-12): freeze every RUNNING CSS
 * animation/transition at an exact timeline phase before a geometry sample.
 *
 * The ratchet's counts moved across runs of the SAME commit because the
 * samples were taken at wall-clock moments: between the at-load sample and
 * the settled re-sample (a real 4s sleep) an animated floater's rect moved,
 * so the same physical overlap was deduped by a key that EMBEDS the rounded
 * overlap size — and got counted twice, once per size, whenever the phase at
 * sample time differed. Runner load shifts the phase under every `evaluate`,
 * which is why CI measured 761 and 767 defects at the same build. Pausing
 * running animations at a fixed `currentTime` makes each sample a function of
 * the document, not of when the harness happened to run. Already-paused or
 * finished animations are left alone: they sit at states the site itself made
 * deterministic. --site deep mode shares the pin on purpose — the two modes
 * must not measure by different rules.
 */
const PIN_PHASE = (phaseMs) => {
  for (const a of document.getAnimations()) {
    if (a.playState !== 'running') continue;
    try {
      a.pause();
      a.currentTime = phaseMs;
    } catch {
      // animation detached mid-sample; nothing left to freeze
    }
  }
};

/**
 * Which interactive controls are covered by something painted on top.
 * Extracted so it can be run twice: once at load, and again after a delay,
 * because a mascot's tip bubble / idle animation appears on a timer and is not
 * present at `networkidle0`. The pilot's mascot-over-the-CTA defect was
 * invisible to a load-time-only check for exactly this reason.
 */
async function coveredControls(page) {
  return page.evaluate(() => {
    const describe = (el) =>
      el.tagName.toLowerCase() +
      (el.id ? `#${el.id}` : '') +
      (el.className && typeof el.className === 'string'
        ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}`
        : '');
    const found = [];
    const label = (el) =>
      (el.textContent || el.getAttribute('aria-label') || describe(el)).trim().slice(0, 40);
    const visible = (el) => {
      const s = getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
    };
    const controls = [
      // `[tabindex]` deliberately EXCLUDES tabindex="-1": that marks an element
      // as programmatically focusable only, and the shared shell puts it on
      // <main id="main-content"> for the skip link. Treating it as a control
      // meant a fixed mascot overlapping the page body counted as "covering a
      // control" — a false positive that would have failed every kit with a
      // companion.
      ...document.querySelectorAll(
        'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width >= 1 && r.height >= 1 && r.top <= window.innerHeight && r.bottom >= 0;
    });
    const floaters = [...document.querySelectorAll('body *')].filter((el) => {
      const p = getComputedStyle(el).position;
      return (p === 'fixed' || p === 'sticky') && visible(el);
    });

    // Partial overlap counts. The pilot's mascot covered only the CTA's
    // bottom-right corner — 41x12px at 320x640 — so sampling the control's
    // CENTRE reports the control itself and misses it entirely. Instead
    // intersect the rectangles, then sample the centre of the INTERSECTION to
    // confirm the floater is genuinely painted on top rather than behind.
    for (const el of controls) {
      const r = el.getBoundingClientRect();
      for (const fl of floaters) {
        if (fl.contains(el) || el.contains(fl)) continue;
        const fr = fl.getBoundingClientRect();
        const ix = Math.max(r.left, fr.left);
        const iy = Math.max(r.top, fr.top);
        const iw = Math.min(r.right, fr.right) - ix;
        const ih = Math.min(r.bottom, fr.bottom) - iy;
        if (iw <= 1 || ih <= 1) continue;
        const px = Math.min(Math.max(ix + iw / 2, 1), window.innerWidth - 1);
        const py = Math.min(Math.max(iy + ih / 2, 1), window.innerHeight - 1);
        const hit = document.elementFromPoint(px, py);
        if (!hit) continue;
        if (hit !== fl && !fl.contains(hit)) continue; // floater is behind
        const ctaLabel = label(el);
        const flDesc = describe(fl);
        const flPos = getComputedStyle(fl).position;
        found.push({
          cta: ctaLabel,
          over: `${flDesc} (${flPos}, ${Math.round(iw)}x${Math.round(ih)}px overlap)`,
          // Physical identity: WHICH floater over WHICH control. The overlap
          // size stays in the printed message but NOT in the dedup key — a
          // key carrying a measured size double-counts one defect whenever
          // the two samples catch the floater at different positions.
          id: `float:${flDesc}|${flPos}|${ctaLabel}`,
        });
      }
    }

    // Also catch ordinary stacking bugs: something non-floating painted over a
    // control's centre.
    for (const el of controls) {
      const r = el.getBoundingClientRect();
      const cx = Math.min(Math.max(r.left + r.width / 2, 1), window.innerWidth - 1);
      const cy = Math.min(Math.max(r.top + r.height / 2, 1), window.innerHeight - 1);
      const hit = document.elementFromPoint(cx, cy);
      if (!hit || hit === el || el.contains(hit) || hit.contains(el)) continue;
      if (floaters.includes(hit)) continue; // already reported above
      const ctaLabel = label(el);
      found.push({ cta: ctaLabel, over: describe(hit), id: `stack:${describe(hit)}|${ctaLabel}` });
    }
    return found;
  });
}

/**
 * One page at one viewport: load, probe, absorb findings. `settle` adds the
 * 4-second delayed re-probe (floaters on timers) and the settled-overflow
 * re-test; deep mode sets it for every pair, the --all gate pays it only at
 * 320x640. The mutation rule for this harness: --site behaviour must stay
 * EXACTLY as it was for authors.
 */
async function probePage({ browser, renderDir, pageFile, vp, fails, warns, settle, shot }) {
  const page = await browser.newPage();
  await page.setViewport({ width: vp.width, height: vp.height });

  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => consoleErrors.push(String(e.message)));

  const failedReqs = [];
  page.on('requestfailed', (r) => failedReqs.push(r.url()));

  await page.goto(pathToFileURL(join(renderDir, pageFile)).href, {
    waitUntil: 'networkidle0',
    timeout: 30000,
  });
  // Freeze the moving parts at phase 0 so PAGE_REPORT, the at-load coverage
  // sample below, and every later run see the same geometry (PIN_PHASE).
  await page.evaluate(PIN_PHASE, 0);

  const report = await page.evaluate(PAGE_REPORT);

  const where = `${pageFile} @${vp.name}`;

  if (report.overflow) {
    fails.push(
      `${where}: horizontal overflow — scrollWidth ${report.overflow.scrollWidth} > viewport ${report.overflow.innerWidth}`,
    );
  }
  for (const c of report.collapsed.slice(0, 6)) {
    fails.push(`${where}: ${c.sel} renders ${c.w}x${c.h} but has content`);
  }
  // Covered controls, checked twice when settling: at load, then again after
  // the timers fire, so a mascot tip bubble / idle pose that appears seconds
  // after load is tested too. Union of both, de-duplicated.
  const atLoad = await coveredControls(page).catch(() => []);
  // Let JS timers fire for the full 4s (that is the settled semantics the
  // mascot-bubble-on-a-timer law needs), then pin every CSS animation that
  // those timers started or advanced to phase 4000 before BOTH settled
  // samples, so the re-probe measures a state every run reproduces.
  const delayed = settle
    ? await new Promise((r) => setTimeout(r, 4000))
        .then(() => page.evaluate(PIN_PHASE, 4000))
        .then(() => coveredControls(page).catch(() => []))
    : [];
  // Re-test horizontal overflow at the same settled moment. The load-time
  // sample above runs inside the first `evaluate`, so anything that widens
  // the document only once an animation has advanced is invisible to it —
  // pop-art-explosion's hero rotates a square orbit, and a rotated square's
  // bounding box is ~1.37× its side, which pushed the document 34px wide at
  // 320. Caught by hand, not by this harness. Cheap to close, since we are
  // already parked here for 4s.
  //
  // KNOWN LIMIT, deliberately not papered over: this still only sees state
  // the page reaches on its own. An overflow that appears only after a
  // click (as that one did) needs interaction the harness does not perform,
  // so a settled sample is an improvement, not a guarantee.
  const settledOverflow = settle
    ? await page
        .evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }))
        .catch(() => null)
    : null;
  if (settledOverflow && settledOverflow.scrollWidth > settledOverflow.innerWidth + 1) {
    fails.push(
      `${where}: horizontal overflow after settling — scrollWidth ${settledOverflow.scrollWidth} > viewport ${settledOverflow.innerWidth}`,
    );
  }

  const seenOverlap = new Set();
  for (const o of [...atLoad, ...delayed]) {
    const key = o.id ?? `${o.over}|${o.cta}`;
    if (seenOverlap.has(key)) continue;
    seenOverlap.add(key);
    if (seenOverlap.size > 6) break;
    fails.push(`${where}: ${o.over} is painted over control "${o.cta}"`);
  }
  for (const c of report.clipped.slice(0, 6)) {
    fails.push(
      `${where}: ${c.el} "${c.text}" is clipped at the ${c.edge} by ${c.by} (overflow:hidden)`,
    );
  }
  for (const t of report.invisibleText.slice(0, 6)) {
    fails.push(`${where}: text "${t.text}" is ${t.ratio}:1 against its background`);
  }
  // The manifest's CORS rejection also lands in the console, as a pair: the
  // "Access to manifest ... blocked by CORS policy" line and a generic
  // "Failed to load resource: net::ERR_FAILED". Both are artefacts of the
  // file:// scheme, and left in they were 2 warns × 9 pages × 6 viewports —
  // enough to bury a real console error, which is the whole point of this
  // check. `ERR_FAILED` is dropped only when every failed request on the
  // page was an exempt one, so a genuine broken asset still surfaces it.
  const onlyExemptFailures = failedReqs.every((u) => EXEMPT_REQ.test(u));
  for (const e of consoleErrors
    .filter((e) => !/Access to manifest at .*blocked by CORS policy/.test(e))
    .filter((e) => !(onlyExemptFailures && /Failed to load resource: net::ERR_FAILED/.test(e)))
    .slice(0, 4)) {
    warns.push(`${where}: console error — ${e}`);
  }
  for (const u of failedReqs.slice(0, 6)) {
    // file:// favicon probes are noise; a real missing asset is not.
    //
    // `manifest.webmanifest` is the same class of noise, for a sharper
    // reason: Chrome fetches a manifest as a CORS request, and a file://
    // document has a null origin, so the fetch ALWAYS fails here no matter
    // what the file contains. Adding `rel="manifest"` to all 407 pages
    // (bcc1541, tools/gen-icons.mjs) therefore made this harness report 54
    // identical defects — 9 pages × 6 viewports — on every one of the 50
    // sites, wave-1 regens included. Verified over HTTP: zero failed
    // requests. Exempting it here is the fix; the alternative was every
    // future author arguing the same false positive by hand.
    if (!EXEMPT_REQ.test(u)) {
      fails.push(`${where}: failed request ${u}`);
    }
  }

  if (shot) {
    await page.screenshot({
      path: join(shot.dir, `${pageFile.replace('.html', '')}-${vp.name}.png`),
      fullPage: vp.name === 'desktop',
    });
  }
  await page.close();
}

/** One page through the 200% text-zoom pass at 320x640. */
async function zoomProbe({ browser, renderDir, pageFile, fails }) {
  const zoomPage = await browser.newPage();
  await zoomPage.setViewport({ width: 320, height: 640 });
  await zoomPage.goto(pathToFileURL(join(renderDir, pageFile)).href, {
    waitUntil: 'networkidle0',
  });
  await zoomPage.evaluate(PIN_PHASE, 0);
  const z = await zoomPage.evaluate(ZOOM_REPORT);
  if (z.scrollWidth > z.innerWidth + 1) {
    fails.push(
      `${pageFile} @320px, 200% text zoom: horizontal overflow — ${z.scrollWidth} > ${z.innerWidth}`,
    );
  }
  for (const c of z.clipped.slice(0, 4)) {
    fails.push(
      `${pageFile} @320px, 200% text zoom: ${c.el} "${c.text}" is clipped by ${c.by} (overflow:hidden hides this from the scrollWidth test)`,
    );
  }
  await zoomPage.close();
}

const argv = process.argv.slice(2);
const siteFlag = argv.indexOf('--site');
const slug = siteFlag === -1 ? null : argv[siteFlag + 1];
const all = argv.includes('--all');
const wantShots = argv.includes('--shots');
const reportFlag = argv.indexOf('--report');
const reportPath = reportFlag === -1 ? null : resolve(argv[reportFlag + 1]);

if (!slug && !all) {
  console.error(
    'usage: node tools/render-check.mjs --site <slug> [--shots] | --all [--report <path>]',
  );
  process.exit(1);
}
if (slug && all) {
  console.error(
    '[render-check] choose --site <slug> (one kit, deep) or --all (shipped surface, broad) — not both',
  );
  process.exit(1);
}

// Chrome needs --no-sandbox in this environment. One browser per run, reused
// across every page and viewport (the pa11y-ci wrapper learned the same lesson:
// shared contexts beat per-task launches).
const browser = await puppeteer.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox'],
});

if (all) {
  if (!existsSync(DIST)) {
    await browser.close();
    console.error(
      '[render-check] dist/ missing — run `npm run build` first (--all renders the shipped artifact)',
    );
    process.exit(1);
  }
  // Shipped landing surface, pinned to the build's own manifest instead of a
  // raw readdir: dist/assets/js/kit-manifest.js is written by tools/build.mjs
  // from the kitSummaries that actually emitted pages, so the audited set is
  // "what the build shipped" — a stray html dropped into dist/ (leftover
  // experiment, hand-copy) can never join the denominator and move the ratchet
  // between boxes. Anything on disk that the manifest does not claim is
  // reported as an advisory but NOT probed.
  const manifestSrc = readFileSync(join(DIST, 'assets', 'js', 'kit-manifest.js'), 'utf8');
  const shippedKits = parseManifestSites(manifestSrc);
  if (!shippedKits) {
    await browser.close();
    console.error(
      '[render-check] --all: dist/assets/js/kit-manifest.js missing or unparseable — rebuild dist/ (`npm run build`) before gating',
    );
    process.exit(1);
  }
  // Root pages build.mjs generates: exactly these two, in canonical order.
  const ROOT_PAGES = ['index.html', '404.html'];
  const pages = [
    ...ROOT_PAGES,
    ...shippedKits.map((s) => `${s}/index.html`).sort((a, b) => a.localeCompare(b)),
  ];
  const absent = pages.filter((p) => !existsSync(join(DIST, p)));
  if (absent.length) {
    await browser.close();
    console.error(
      `[render-check] --all: manifest-pinned page(s) missing from dist/: ${absent.join(', ')} — rebuild dist/ before gating`,
    );
    process.exit(1);
  }
  const diskHtml = new Set([
    ...readdirSync(DIST).filter((f) => f.endsWith('.html')),
    ...readdirSync(DIST, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== 'assets')
      .flatMap((d) =>
        existsSync(join(DIST, d.name, 'index.html')) ? [`${d.name}/index.html`] : [],
      ),
  ]);
  const unlisted = [...diskHtml].filter((p) => !pages.includes(p));
  if (unlisted.length) {
    console.log(
      `[render-check] --all: NOTE — ${unlisted.length} dist html not claimed by the build manifest (advisory, NOT probed): ${unlisted.join(', ')}`,
    );
  }
  const fails = [];
  const warns = [];
  try {
    for (const pageFile of pages) {
      for (const vp of VIEWPORTS_ALL) {
        await probePage({
          browser,
          renderDir: DIST,
          pageFile,
          vp,
          fails,
          warns,
          settle: vp.name === '320x640',
        });
      }
      await zoomProbe({ browser, renderDir: DIST, pageFile, fails });
    }
  } finally {
    await browser.close();
  }
  console.log(
    `\n[render-check] --all: ${pages.length} shipped page(s) x ${VIEWPORTS_ALL.length} viewport(s) (settle probe at 320x640)`,
  );
  if (reportPath) {
    writeFileSync(
      reportPath,
      JSON.stringify({ budget: RENDER_ALL_DEFECT_BUDGET, pages, fails, warns }, null, 1) + '\n',
      'utf8',
    );
    console.log(
      `[render-check] --all: full machine-readable report (${fails.length} fails / ${warns.length} warns) → ${reportPath}`,
    );
  }
  // PER-SITE ZERO-FAIL LAW (finding phlix-website-020), before the count
  // ratchet: coverage is stated in SITES against the manifest denominator, and
  // a site with defects that is not on RENDER_ALL_DEBT_SITES reddens the gate —
  // a new site can never be born inside the budget. A roster that cannot be
  // reconciled with the corpus (stale name, site never probed, entry whose debt
  // is already paid) is a harness failure, exit 1, same class as an
  // unparseable manifest.
  const siteLaw = renderSiteCoverage(pages, fails, shippedKits);
  console.log(
    `[render-check] --all: zero-fail sites: ${siteLaw.zeroFail} of ${siteLaw.total} manifest sites (per-site law, roster ${RENDER_ALL_DEBT_SITES.length})`,
  );
  if (siteLaw.kind === 'integrity') {
    for (const s of siteLaw.stale)
      console.error(`[render-check] roster stale: ${s} is not a manifest site — remove it`);
    for (const s of siteLaw.uncovered)
      console.error(`[render-check] roster blind: ${s} was never probed — it cannot be zero-fail`);
    for (const s of siteLaw.paidOff)
      console.error(
        `[render-check] roster paid off: ${s} measures clean — remove it from RENDER_ALL_DEBT_SITES`,
      );
    console.error(
      '[render-check] the per-site roster does not match the corpus — a roster that cannot be reconciled gates nothing.',
    );
    process.exit(1);
  }
  if (siteLaw.kind === 'offenders') {
    for (const o of siteLaw.offenders) {
      console.error(
        `[render-check] per-site FAIL: ${o.site} has ${o.failing} defect(s) and is not on RENDER_ALL_DEBT_SITES — new sites are born zero-fail; cure the site or pay the debt down.`,
      );
    }
    process.exit(1);
  }
  // A ratchet FAIL enumerates EVERY defect. A red gate that hides its tail
  // behind a print cap cannot be triaged — that blindness is exactly what the
  // cure register banked as recommendation (a). PASS output stays capped so
  // routine logs stay readable.
  const overBudget = fails.length > RENDER_ALL_DEFECT_BUDGET;
  for (const m of overBudget ? fails : fails.slice(0, 40)) console.log(`   ✗ ${m}`);
  for (const m of warns.slice(0, 20)) console.log(`   ⚠ ${m}`);
  if (overBudget) {
    console.log(
      `[render-check] RENDER RATCHET — FAIL: ${fails.length} defect(s) > budget ${RENDER_ALL_DEFECT_BUDGET} (+${fails.length - RENDER_ALL_DEFECT_BUDGET}). Counts may only FALL: cure the page(s) above, or re-pin the budget with a written justification for each accepted defect.`,
    );
    process.exit(1);
  }
  console.log(
    fails.length === 0
      ? '[render-check] PASS — zero defects; consider re-pinning RENDER_ALL_DEFECT_BUDGET to 0 so the floor cannot drift'
      : fails.length < RENDER_ALL_DEFECT_BUDGET
        ? `[render-check] PASS — ${fails.length} defect(s) within budget ${RENDER_ALL_DEFECT_BUDGET}; tighten it to ${fails.length} so counts can only fall`
        : `[render-check] PASS — ${fails.length} defect(s) AT the ratchet floor; no new defect may join the baseline`,
  );
  process.exit(0);
}

// ---------------------------------------------------------------------------
// --site <slug>: the deep authoring mode, unchanged semantics.
// ---------------------------------------------------------------------------
const dir = join(SITES, slug);
if (!existsSync(dir)) {
  console.error(`[render-check] sites/${slug}/ does not exist`);
  process.exit(1);
}

// Stage a mirror of the BUILT layout. Site CSS references fonts as
// `../../assets/fonts/…`, which is correct for dist/<slug>/css/ (build.mjs
// copies shared/assets → dist/assets) but resolves to the non-existent
// sites/assets/ in the source tree. Rendering the source directly would report
// every font as a failed request, drowning the real defects — so copy the kit
// and the shared assets into a temp dir shaped like dist/ and render that.
const stage = mkdtempSync(join(tmpdir(), `phlix-render-${slug}-`));
cpSync(dir, join(stage, slug), { recursive: true });
if (existsSync(join(SHARED, 'assets'))) {
  cpSync(join(SHARED, 'assets'), join(stage, 'assets'), { recursive: true });
}
const renderDir = join(stage, slug);

const PAGES = canonicalSort(readdirSync(renderDir).filter((f) => f.endsWith('.html')));

const shotDir = join(ROOT, 'reviews', slug, 'shots');
if (wantShots) mkdirSync(shotDir, { recursive: true });

const fails = [];
const warns = [];

try {
  for (const vp of VIEWPORTS) {
    for (const pageFile of PAGES) {
      await probePage({
        browser,
        renderDir,
        pageFile,
        vp,
        fails,
        warns,
        settle: true,
        shot: wantShots ? { dir: shotDir } : null,
      });
    }
  }

  for (const pageFile of PAGES) {
    await zoomProbe({ browser, renderDir, pageFile, fails });
  }
} finally {
  await browser.close();
  rmSync(stage, { recursive: true, force: true });
}

console.log(`\n[render-check] ${slug} — ${PAGES.length} page(s) x ${VIEWPORTS.length} viewport(s)`);
for (const m of fails) console.log(`   ✗ ${m}`);
for (const m of warns) console.log(`   ⚠ ${m}`);
if (wantShots) console.log(`   screenshots → reviews/${slug}/shots/`);
console.log(
  fails.length ? `[render-check] FAIL — ${fails.length} defect(s)` : '[render-check] PASS',
);
process.exit(fails.length ? 1 : 0);
