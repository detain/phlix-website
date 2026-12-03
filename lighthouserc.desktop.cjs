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
// documented spec budget as mobile: 500,000 B (new_site.md:522). The ratchet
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

module.exports = {
  ci: {
    collect: {
      startServerCommand: 'node tools/serve-dist.mjs --port 8080',
      startServerReadyPattern: 'lhci-server ready',
      // The ten entry-path pages; see lighthouserc.cjs "THE ENTRY SET".
      url: [
        'http://127.0.0.1:8080/',
        'http://127.0.0.1:8080/abstract-canvas/',
        'http://127.0.0.1:8080/stellar-command/',
        'http://127.0.0.1:8080/storm-chaser/',
        'http://127.0.0.1:8080/swiss-modernist/',
        'http://127.0.0.1:8080/terraform/',
        'http://127.0.0.1:8080/velocity-x/',
        'http://127.0.0.1:8080/void-walker/',
        'http://127.0.0.1:8080/chrome-velocity/',
        'http://127.0.0.1:8080/neon-noir/',
      ],
      numberOfRuns: 3,
      settings: {
        preset: 'desktop',
        chromeFlags: '--no-sandbox --disable-dev-shm-usage',
      },
    },
    assert: {
      assertions: {
        'categories:performance': ['error', { minScore: 0.85 }],
        'categories:accessibility': ['error', { minScore: 0.85 }],
        'categories:best-practices': ['error', { minScore: 0.9 }],
        'categories:seo': ['error', { minScore: 0.85 }],
        'largest-contentful-paint': ['error', { maxNumericValue: 1000 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.09 }],
        'total-blocking-time': ['error', { maxNumericValue: 80 }],
        'speed-index': ['error', { maxNumericValue: 2800 }],
        'resource-summary:total:size': ['error', { maxNumericValue: 500000 }],
      },
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci/reports' },
  },
};
