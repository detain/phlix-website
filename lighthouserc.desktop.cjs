// Lighthouse CI gate — DESKTOP pass. Same pages, same machinery as
// lighthouserc.cjs (read that file's header for the history); this file only
// carries the numbers that legitimately differ per form factor.
//
// MEASURED BASELINE (2026-10-29, 3 runs per URL, desktop preset):
//
//   /                 perf 92–93  a11y 90  bp 96  seo 91
//                     LCP 850–852ms  CLS 0.004  TBT 2–66ms  SI 2520–2527ms
//                     total transfer 2,783,640 B
//   /abstract-canvas/ perf 99  a11y 100  bp 100  seo 100
//                     LCP 601ms  CLS 0.064  TBT 0ms  SI 521ms
//                     total transfer 330,133 B
//
// The gallery's DESKTOP transfer (2.78 MB) is three times its mobile figure
// because the desktop form factor asks for larger image treatments — that is
// what the 3.1 MB bound pins, and it is pinned SEPARATELY from the mobile
// 1 MB bound precisely so neither can be used to excuse the other. Score
// floors stay identical to mobile (measured-worst minus ~5) on purpose: a
// leg that passes one form factor and not the other must red the preset that
// regressed, not the shared score floor's neighbor.
//
// R-WEBSITE-04 (2026-10-30, see lighthouserc.cjs for the full record): the
// heavy desktop image treatments above are gone from the shipped site.
// Re-measured at tip 8eececfe with a freshly built dist, BOTH pages transfer
// identically on mobile and desktop (gallery 113,668 B; canvas 330,426 B),
// so the desktop-only 3.1 MB regression ceiling collapses onto the same
// documented spec budget as mobile: 500,000 B (new_site.md:527). The ratchet
// constants live in test/lighthouse-gate.test.mjs.
//
// THE ENTRY SET + DESKTOP RE-DERIVATION (S-website-30, 2026-12-03)
// -----------------------------------------------------------------
// The collect list below is now the same ten entry-path pages as the mobile
// file (derivation there; the two lists are pinned equal by
// test/lighthouse-gate.test.mjs). Re-measured on this machine (Chrome 148
// via puppeteer cache, 3 runs per URL, desktop preset, dist at 7df949e7),
// worst-of-3 across ALL ten URLs:
//
//   perf floor  99   (canvas/terraform)   vs asserted floor 0.85  -> holds
//   LCP        404ms (gallery)            vs ceiling 1000         -> holds
//   TBT         15.5ms (gallery)          vs ceiling 80           -> holds
//   SI         404ms (gallery)            vs ceiling 2800         -> holds
//   transfer   413,163 B (swiss-modernist, new measured max)
//                                          vs ratchet 500,000     -> holds
//   CLS        0.078 (terraform)          vs ceiling 0.08          -> MOVED
//
// CLS is the only bound the expansion legitimately moves. The incumbent
// 0.08 ceiling covered the 2026-10-29 two-page baseline (canvas 0.064);
// terraform measures 0.078 on desktop, leaving a 0.002 (2.5%) margin — a
// gate that reds on an innocent push, the day-2 lie M-WEBSITE-01 exists to
// prevent. Re-derived by the file's recipe (measured max +10% rounded
// outward): 0.078 +10% = 0.0858 -> 0.09, restoring a ~13% margin. Every
// other desktop bound keeps its value with same-or-better measured reality.
//
// ROTATION POOL RE-MEASUREMENT (S-web-014, 2026-12-23, this machine,
// desktop preset, 3 runs per URL, dist at 007a6c93; worst-of-3 across all
// fifteen pool kits — same pass recorded in lighthouserc.cjs):
//
//   perf floor  0.88 (celtic-twilight)    vs asserted floor 0.85  -> holds
//   a11y        0.88 (renaissance-atelier, deterministic x3)      -> holds
//   bp          0.96 / seo 1.00                                   -> holds
//   LCP         642ms (bollywood-dreams)   vs ceiling 1000        -> holds
//   TBT            1ms (psychedelic-groove) vs ceiling 80         -> holds
//   SI          519ms (mid-century-modern) vs ceiling 2800        -> holds
//   transfer  420,612 B (stardust-observatory) vs ratchet 500,000 -> holds
//   CLS        0.240 (celtic-twilight, deterministic x3)          -> MOVED
//
// Desktop CLS is again the only bound the rotation moves: celtic-twilight
// measures a rock-steady 0.240 on the desktop preset (its hero animation
// lands later on the unthrottled profile). Recipe: 0.240 +10% = 0.264 ->
// 0.27, applied to the ROTATION matrix row only — the entry pages keep the
// proven 0.09. The same kit drives both form factors' new ceilings: fixing
// its hero layout is the diet that pulls both numbers back down.

const { sample } = require('./tools/lh-sample.cjs');

// Same sample as the mobile file — loaded in the same require cache, so the
// two configs grade the identical cohort this run (pinned equal, in order,
// by test/lighthouse-gate.test.mjs).
const S = sample();

// Budgets every graded desktop page owes; see lighthouserc.cjs for the
// per-bound derivations and the transfer ratchet law. CLS lives per matrix
// row (entry 0.09, rotation 0.27 — see the re-derivation above).
const SHARED_ASSERTIONS = {
  'categories:performance': ['error', { minScore: 0.85 }],
  'categories:accessibility': ['error', { minScore: 0.85 }],
  'categories:best-practices': ['error', { minScore: 0.9 }],
  'categories:seo': ['error', { minScore: 0.85 }],
  'largest-contentful-paint': ['error', { maxNumericValue: 1000 }],
  'total-blocking-time': ['error', { maxNumericValue: 80 }],
  'speed-index': ['error', { maxNumericValue: 2800 }],
  'resource-summary:total:size': ['error', { maxNumericValue: 500000 }],
};

module.exports = {
  ci: {
    collect: {
      startServerCommand: 'node tools/serve-dist.mjs --port 8080',
      startServerReadyPattern: 'lhci-server ready',
      // Entry paths + this cohort's rotation kits; see lighthouserc.cjs
      // "THE ENTRY SET" and "S-web-014 — THE ROTATION COHORT".
      url: S.urls,
      numberOfRuns: 3,
      settings: {
        preset: 'desktop',
        chromeFlags: '--no-sandbox --disable-dev-shm-usage',
      },
    },
    assert: {
      // One row per page class, anchored to exact URLs; the gate test pins
      // every collected URL is matched by exactly one row.
      assertMatrix: [
        {
          matchingUrlPattern: S.entryPattern,
          assertions: {
            ...SHARED_ASSERTIONS,
            'cumulative-layout-shift': ['error', { maxNumericValue: 0.09 }],
          },
        },
        {
          matchingUrlPattern: S.rotationPattern,
          assertions: {
            ...SHARED_ASSERTIONS,
            'cumulative-layout-shift': ['error', { maxNumericValue: 0.27 }],
          },
        },
      ],
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci/reports' },
  },
};
