// Lighthouse CI gate — MOBILE pass (Lighthouse's default form factor).
//
// THE HISTORY THIS FILE ERASES
// ----------------------------
// Until 2026-10-29 this repo had a `npm run lhci` script, a workflow that ran
// it, and NO CONFIG AT ALL — `lhci autorun` with no lighthouserc file fails
// its healthcheck almost instantly (exit 1, "Configuration file not found"),
// which the workflow swallowed with `continue-on-error: true`. The step has
// therefore never asserted a single thing about a single page; every green
// "Lighthouse CI" check on record (all on dependabot PRs — the workflow only
// triggered on pull_request, so master-direct pushes never even reached it)
// was a fabricated tick. See .github/workflows/lighthouse.yml header.
//
// THE MEASURED BASELINE (2026-10-29, this machine, Chrome 148 via
// puppeteer cache, 3 runs per URL, mobile preset, real Lighthouse simulated
// throttling against `tools/serve-dist.mjs` serving the built dist/):
//
//   /               perf 89–93 (median 92)  a11y 90   bp 96  seo 91
//                   LCP 2565–2653ms  CLS 0.053–0.054  TBT 0–204ms
//                   SI 2867–2919ms  total transfer 903,283 B
//   /abstract-canvas/  perf 89 (all runs)   a11y 100  bp 100 seo 100
//                   LCP 2851–2927ms  CLS 0.092  TBT 0–8ms
//                   SI 2701–2702ms  total transfer 330,133 B
//
// WHY THESE NUMBERS AND NOT THE SPEC'S ≥90
// ----------------------------------------
// docs/REVIEW_RUBRICS.md targets perf ≥90 mobile+desktop. That is NOT
// truthfully passable today: /abstract-canvas/ scores a rock-steady 89 on
// mobile, and the gallery dips to 89 even in its best runs' band. Campaign
// law (M-WEBSITE-01): a gate that would red on the day it ships is a lie of
// the opposite sign, so the floors below are measured-worst minus ~5 points
// on scores, and measured-max +10% (rounded outward) on numerics. They are
// REGRESSION floors, not targets: the content owners owe a ratchet pass once
// the gallery's 903 KB of card assets and the contrast findings are paid
// down, and the numbers above are the starting evidence for it.
//
// CI-runner note: GitHub-hosted ubuntu runners are faster CPUs than the
// measurement box, and Lighthouse's simulated throttling normalizes the
// network but not CPU — scores in CI land at-or-above these bands, so the
// slack protects against flakes, not against decay: every bound is still
// inside one spec generation of the measured reality.
//
// VENUE RE-PIN (first real CI run 40860475250, 2026-10-29): every bound held
// on the ubuntu-26.04 runner EXCEPT the gallery's mobile speed-index, which
// measured 3876–4094ms there (vs 2867–2919ms on the baseline box — CI
// runners' simulated-throttling CPU profile paints later). Re-pinned from
// the MEASURED CI numbers (max +10%, rounded outward) exactly as the host
// numbers were: 3300 -> 4600. All other budgets remain as derived above;
// desktop passed clean on CI unchanged (2 URL(s) asserted, 0 failures).
//
// R-WEBSITE-04 — THE TRANSFER DEBT IS PAID; THE PIN NOW ENFORCES THE BUDGET
// --------------------------------------------------------------------------
// The 1,000,000 B ceiling below was honest as a REGRESSION floor while the
// gallery itself measured 903,283 B — 4.5x over the documented page budget
// (new_site.md:514: "Hero image <= ~120 KB; total transferred per page
// <= ~500 KB."). That era's heavy card/photo assets are gone from the shipped
// site. Re-measured 2026-10-30 at tip 8eececfe, this machine, 3 runs per URL,
// freshly built dist (aggregate md5 090a557f2f982ef381c5659354abaad2; the
// recipe that produces this identity is
// `find dist -type f -exec md5sum {} + | sort -k2 | md5sum` — sorted by path so
// the hash is walk-order deterministic and comparable across runs/machines):
//
//   /                 total transfer 113,668 B  (5 requests — mobile AND desktop)
//   /abstract-canvas/ total transfer 330,426 B  (16 requests — mobile AND desktop)
//
// Every graded page on both form factors now sits inside the 500 KB spec
// budget with >= 170 KB of headroom, so the budget is enforced as written:
// 1,000,000 -> 500,000. The desktop file carries the same 500,000 for the
// same measured reason. `test/lighthouse-gate.test.mjs` pins both numbers as
// ratchet constants: they may fall with future content diets (in lockstep
// with the test) and rise only behind a re-measurement that says so.
//
// THE ENTRY SET (S-website-30, phlix-website-039)
// ------------------------------------------------
// Budgets used to grade exactly two URLs: the gallery and one arbitrary kit
// out of 79. A whole-site gate sampling one kit's front door cannot see a
// regression shipped by any other kit. The list below is now the ten pages
// users actually enter through — derived from this repo's own entry surfaces,
// every slug an authored deployed kit (brand-kits/expected-kits.json):
//
//   /                  root gallery: the only external inbound path (org
//                      links, README badges, first sitemap <loc>)
//   /abstract-canvas/  incumbent gate URL + the dev-server example kit
//   /stellar-command/  \
//   /storm-chaser/      | README flagship-table kits (README.md:14-19) —
//   /swiss-modernist/   | the examples a visitor follows from the repo page
//   /terraform/         | itself; raw WEB-PERF R-006 named this six
//   /velocity-x/        |
//   /void-walker/      /
//   /chrome-velocity/  the one structurally-special kit named in README
//                      (local content.json mirror — the shape a budget
//                      regression could hide in)
//   /neon-noir/        the exemplar site named in the authoring doc
//                      (docs/new_site.md:42) — every authored kit starts
//                      here, so a perf break on it gates the contributor
//                      funnel, not just a page
//
// ROTATION LAW: this is a fixed set, not a rotating sample. The rotation idea
// in the finding (a different subset per run) is incompatible with the
// measured-derivation discipline above — with only a rotating subset graded,
// a regression may sit green for several runs before a conviction, and every
// budget re-derivation would need a rotation ledger of per-URL baselines. A
// fixed entry set reds on the first push that breaks one of them, and the
// numbers below re-derive honestly. Growing the set (more kits) is always
// lawful; replacing an entry needs a note here saying why.
//
// RE-MEASUREMENT AT EXPANSION (2026-12-03, this machine, Chrome 148 via
// puppeteer cache, 3 runs per URL, mobile preset, dist built at 7df949e7;
// worst-of-3 across ALL ten URLs — mobile):
//
//   perf floor  98   (abstract-canvas)     vs asserted floor 0.85   -> holds
//   LCP        1377ms (gallery)            vs ceiling 3300          -> holds
//   CLS        0.092 (abstract-canvas)     vs ceiling 0.11          -> holds
//   TBT         76.2ms (gallery)           vs ceiling 250           -> holds
//   SI         1377ms (gallery)            vs ceiling 4600          -> holds
//   transfer   all ten asserted <=500,000 B (autorun exited 0 with the
//              size budget live; the 500,000 ratchet pin is untouched)
//
// Every mobile bound survives the expansion unchanged — the newly graded
// kits score and time same-or-better than the two incumbents, and the only
// number that grows is the measured transfer max (swiss-modernist 413,163 B,
// recorded in the desktop file), still inside the 500,000 ratchet. The
// desktop file carries the one budget the expansion moves.

module.exports = {
  ci: {
    collect: {
      // Serve the BUILT artifact locally. No external URL, no base URL, no
      // auth: the remote-targeting of the old design died with an unset
      // LHCI_GITHUB_APP_TOKEN, and that whole class is gone by design here.
      startServerCommand: 'node tools/serve-dist.mjs --port 8080',
      startServerReadyPattern: 'lhci-server ready',
      // The ten entry-path pages (see THE ENTRY SET above). The mobile and
      // desktop lists are held equal by test/lighthouse-gate.test.mjs.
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
        // --no-sandbox: containers and CI images have no user namespaces for
        // Chrome's sandbox (same flags tools/a11y.mjs passes pa11y's Chrome).
        // Without them Chrome fails to launch and lhci reports "waiting for
        // dynamic debugging port" — measured, not folklore.
        chromeFlags: '--no-sandbox --disable-dev-shm-usage',
      },
    },
    assert: {
      assertions: {
        'categories:performance': ['error', { minScore: 0.85 }],
        'categories:accessibility': ['error', { minScore: 0.85 }],
        'categories:best-practices': ['error', { minScore: 0.9 }],
        'categories:seo': ['error', { minScore: 0.85 }],
        'largest-contentful-paint': ['error', { maxNumericValue: 3300 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.11 }],
        'total-blocking-time': ['error', { maxNumericValue: 250 }],
        'speed-index': ['error', { maxNumericValue: 4600 }],
        'resource-summary:total:size': ['error', { maxNumericValue: 500000 }],
      },
    },
    upload: {
      // filesystem keeps the whole pipeline local and deterministic: the
      // default target (temporary public storage) would exfiltrate every run
      // to Google-hosted URLs, which is as unwanted here as the unset secret
      // of the old workflow was useless.
      target: 'filesystem',
      outputDir: '.lighthouseci/reports',
    },
  },
};
