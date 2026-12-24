# Changelog — phlix-website

All notable changes to this project are documented here. The format follows
Keep a Changelog; versions follow SemVer.

## [Unreleased]

- The a11y long tail closed (finding phlix-website-037, S-web-036): every
  disclosure control that ships `aria-expanded` now names its region with
  `aria-controls` — the finding's five zero-`aria-controls` kits (blitzkrieg,
  obsidian-pulse, pop-art-explosion, retro-seventies, ricochet) plus the long
  tail the acceptance generalises to (digital-combat-zone, library-amber,
  mid-century-modern, neon-blossom, neon-noir, nordic-saga,
  renaissance-atelier, velocity-rush, velocity-x: 74 more controls), and 63
  pre-existing `aria-controls` references that named no id in their document
  were cured by giving the target element the id the ref already named (the
  `.main-nav` or its `ul`, per each site's own toggle idiom; r1 correction —
  the sweep first published 95 "re-pointed", the parent tree measures 63 and
  no ref changed, now pinned by disclosure law 5 against the parent tree).
  mountain-summit's 9 pages shipped `aria-expanded` on the `<ul role="list">`
  the toggle mirrors — not a supported attribute for that role, so the state
  announced nothing — and the mirror is deleted: the button's `aria-expanded`
  carries the state and the slide-in repaint moved to `body.nav-open`. New
  `test/aria-disclosure.test.mjs` fences the pairing corpus-wide with a
  perimeter non-vacuity floor, the mirror ban and planted teeth.
  Defined-but-failing `.text-*` utility classes — the finding's 15-kit
  invisible-text roster — were swept: 28 failing unused utilities deleted
  (afrofuturism `.text-surface` 1.08, synthetic-soul `.text-inverse` 1.13,
  +26; pixel-quest `.text-subtitle` sat grouped with `h4, .h4` and the
  deletion merged the headings into the body rule — r1 cure restored the
  `h4, .h4` block), 3 failing used ones rotated to AA literals
  (`game-cartridge .text-muted`, `leaderboard-elite .text-muted`,
  `safari-dawn .text-eyebrow`), and 21 `::placeholder` colours sitting in the
  3.4-4.5 band rotated just enough to clear 4.5:1 on the input surface they
  paint — 9 of which kept a same-block `opacity: 0.6-0.7` that blended the
  rendered text back to 2.34-2.90:1 (r1 major); those nine now ship
  `opacity: 1` and the claim is measured, not asserted:
  `tools/contrast-pairs.mjs` gained `placeholderClaimFindings()` (every
  `::placeholder` rule stamped `website-037: AA placeholder on #hex` is
  re-measured against its own surface with its own opacity applied), wired
  into `tools/selfcheck.mjs` as check 26e and pinned by
  `test/contrast-token-pairs.test.mjs` law 14. The contrast gate from
  S-web-002 now covers the utility class:
  `tools/contrast-pairs.mjs` gained `textUtilityFindings()` (every bare
  `.text-*` class a kit defines, measured against the page background at the
  kit's declared floor, cascade-aware, compound selectors and rgb() values
  skipped by the documented law), wired into `tools/selfcheck.mjs` as check
  26d, so a planted failing utility reddens CI; pinned by new laws 12-13 in
  `test/contrast-token-pairs.test.mjs`.
- The a11y and render gates' page-count budgets became per-site zero-fail
  burn-down targets (finding phlix-website-020, S-web-019): a new shared
  policy module `tools/site-ratchet.mjs` classifies a measured corpus by SITE
  against the build-manifest denominator (`classifySiteRatchet`,
  `groupPagesBySite`, `siteOfPage`, `parseManifestSites`, and the named-roster
  `classifySiteCoverage` arm). Both dist gates now enforce, on top of their
  existing only-downward count ratchets, that every manifest site ships ZERO
  failing units unless it is named on an explicit burn-down roster —
  `A11Y_DEBT_SITES` in `tools/a11y.mjs` (58 debt sites + the `(root)` pseudo-
  site, measured 21 of 79 manifest sites at zero on the fresh
  post-S-web-002/S-web-003 build) and `RENDER_ALL_DEBT_SITES` in
  `tools/render-check.mjs` (all 80 sites carry render debt at this tip, so the
  roster is the full set and the per-site law adds no red beyond the count
  ratchet). The rosters carry a burn-down obligation: `classifySiteRatchet`
  reddens a `paidOff` entry (a rostered site that now measures clean must be
  removed), a `stale` name (not a manifest site), and an `uncovered` site (a
  manifest site the scan never saw), so a list can only shrink and a NEW site
  cannot be born inside a budget — a planted failing site is convicted as an
  offender. Each run states coverage in sites, not pages
  (`[a11y] zero-fail sites: 21 of 79 manifest sites`). The contrast hand
  rosters gained the same denominator discipline as test law 11: every manifest
  site is either hand-fenced or on an explicit, capped pending list
  (`CONTRAST_PENDING_SITES`, 20 sites, cap 20, may only fall). Pinned by new
  `test/site-ratchet.test.mjs` (the pure policy + the shipped a11y roster
  reconciling against the real manifest + both gates consuming the shared law),
  an a11y-gate teeth test (a planted failing site at budget reddens the per-site
  law while the count ratchet acquits it), and contrast law-11 teeth. The
  render count ratchet is separately RED at this tip (953 measured defects vs
  the 759 pin set 2026-12-12 — render debt from the S-web-002/003 cures landing
  after that pin); re-pinning up is forbidden by the only-downward law, so it
  stays red for its owning lane to pay down, and the per-site law is what stops
  the number growing site-by-site. README gate prose updated.
- `tools/render.mjs` retired (deleted): the legacy `variants/`-era page
  renderer is gone from the repo and its last author-facing pointers were
  re-pointed at shipped markup — `new_site.md` §3 and `new_site_prompt.md`
  now name a shipped site (`sites/chrome-velocity/`) as the reference for the
  canonical section/class names, and the README/dev-server notes record the
  retirement instead of pointing into the tool. Its only live consumer was a
  copy-truth pin in `test/variant-copy-truth.test.mjs` requiring the scaffold
  template to keep the `phlix-plugins` catalog link; with the tool deleted
  that pin retires alongside it, while the deployed sources' catalog-link
  pins (WEB-08/M-WEBSITE-10) are untouched. Historical records keep their era
  prose as tombstones: the LEGACY banners in `docs/PLAN.md` /
  `docs/HANDOFF_PROMPT.md`, the `docs/history/` archive, the
  historical-record banner on `tools/scaffold-new-variants.mjs`, and the
  per-site `BUILD_LOG.md` / `FINAL-REVIEW.md` archives. `plan_site_regen.md`
  §0.5's stale-tooling bullet is annotated RESOLVED with the per-file
  dispositions (finding phlix-website-031, S-website-26).
- Retirement forward-fix (2026-12-11, residual of S-website-26): the
  `docs/history/` archive index still described `tools/render.mjs` as an
  archived tool that "still loads" the registry — it is deleted, not archived,
  so the index now states present truth (era readers named in the past tense;
  nothing live loads the registry). The archived artefacts themselves keep
  their era prose. Author-facing `render.mjs` pointers: zero.
- The contrast cure is now regression-guarded: `test/contrast-token-pairs.test.mjs`
  recomputes the finding's named colour-pair classes over the current kit
  lineup (41 muted-on-background pairs including the afrofuturism neutral pair
  the finding names, 6 text-muted, 26 button, 14 focus, 3 body-on-surface kits
  and the bio-engineering accent) against its WCAG floor (4.5:1 text, 3:1 focus/UI) by
  merging every `:root` block across each kit's shipped CSS with one-level
  `var()` resolution — an unmeasurable token fails the gate rather than
  skipping silently. The same file pins the focus-token integrity law (zero
  shipped kits may reference `var(--color-focus)` without defining it) and the
  gallery non-degeneracy law for the four previously-invisible kit tints
  (void-walker, event-horizon, quantum-stream, stellar-command): brand-kit
  primary must differ from its background, must clear 3:1 against the shipped
  site background, must flow through `kitAccent` into the static gallery card
  `--set-color`, and each card must render at least one chip inside the
  builder's visible-luminance band. Mutation-proven teeth: reverting a repaired
  token, deleting a `--color-focus` definition, or re-degenerating a brand-kit
  primary each redden exactly their law (S-website-01b).
- bio-engineering's `.badge-accent` tints were stale literals from the
  pre-cure palette (`rgb(123, 44, 191, *)`, the retired 2.66:1 accent): the
  15 % background tint and 30 % border now mirror the repaired accent token
  `#a05eda` as `rgb(160, 94, 218, *)`, matching every sibling badge in the
  file, which derives each badge tint from its own text colour
  (finding phlix-website-001, S-website-01b).

- Accessibility gate made failable: `tools/a11y.mjs` now audits the shipped
  `dist/**/*.html` corpus (was: authoring sources, `sites/**/index.html`, one
  page per site with every deployed kit/root page unchecked) and gates on a
  failing-PAGES ratchet — `A11Y_FAILING_PAGES_BUDGET` (464 of 723 pages,
  measured stable across two runs) replaces the 842-finding constant that was
  consumed nowhere while `classifyExit` silently zeroed every findings exit.
  One page over budget now reddens the gate (plant-verified); `A11Y_STRICT=1`
  keeps the future zero-findings posture. `tools/render-check.mjs` gains an
  `--all` shipped-surface mode with the same doctrine
  (`RENDER_ALL_DEFECT_BUDGET`, 761 defects across 81 shipped pages, byte-
  identical defect set across two runs). `npm run a11y`, `npm run selfcheck`
  and `npm run render-check:all` are chained after `npm run build` in both
  `lint.yml` and `pages.yml` gates (byte-twin legs, `!cancelled()` guarded,
  gates/lint timeouts 15→45 min with measured numbers), so deploys carry real
  teeth. Red-first ratchet suite extended to 16 tests in
  `test/a11y-gate.test.mjs`; README gates menu re-pinned to the new order.

- Font url() repair + shipped-pool vendoring + dist font-url build gate (S-website-03, finding phlix-website-003): repointed 102 broken relative `url()` font refs across 26 site stylesheets onto the shipped pool scheme `../../assets/fonts/<family>-<weight>-latin.woff2` (the `../shared/assets/fonts/`, `../../../shared/assets/fonts/`, `../fonts/` and per-site-copy schemes all 404 in `dist/` because `shared/assets/` is copied to `dist/assets/` and site side-dirs were never the contract); vendored 27 new latin-subset woff2 weights the kits/CSS legitimately declare (exo-2 500/600/700, ibm-plex-mono 300/500, orbitron 500/800, rajdhani-300, oswald 400/600, roboto 400/500, roboto-condensed 400/700, playfair-display 400/600, lato-400-italic, source-sans-3-400-italic, russo-one, teko 500/600/700, black-ops-one, vt323, permanent-marker, patrick-hand, special-elite) — `shared/data/font-sources.json` regenerated via `vendor-fonts.mjs --sources` plus honest hand records (usedBy `:css` suffix) for the kit-less legacy sites, prettier-stable; deleted every remote font leg (android-dreams gstatic variable-font trio replaced by 9 static pool faces at exact weights, zero `local()`/gstatic chains), removed the havoc `anton-700` face (Anton ships 400 only — the declared weight was a lie to the font matcher), dropped velocity-x `.woff` fallback legs (pool is woff2-only; `.woff` never passed `keepInSite` anyway) and its `font-weight: 400 700` range-lie on single-weight files, split film-reel's range-lie faces into real per-weight faces, renamed `Source Sans Pro` refs to `Source Sans 3` (upstream renamed family; the pool files are 3). Ran `vendor-fonts.mjs --emit` on the pipeline sites (exo-atmospheric, nexus-core, havoc, demolition-crew, velocity-x, thunder-strike) so kit-declared faces became managed blocks; `--check` now green corpus-wide (138 sites, 705 @font-face, zero external refs). NEW BUILD GATE: `tools/build.mjs` gained `assertFontUrlsResolve(DIST)` — every relative `url()` in emitted CSS must resolve to a real file inside `dist/` (http(s)/protocol-relative/data:/`#`/`%23`/query arms exempt), failing the build by file→ref before publish; wired into the real build path after the inline-executable scan. Mutation-proven in-tree (planted dead ref → rc=1 → restored) and pinned by new `test/font-url-gate.test.mjs` (5 fixture-build tests incl escape-dist). `test/css-minify-roundtrip.test.mjs` fixture roots now stage the real `shared/` tree so the gate sees the pool it guards. Regenerated `THIRD-PARTY-NOTICES.md` + `shared/assets/fonts/OFL.txt` (80 families; Permanent Marker/Special Elite carry no upstream copyright line — flagged by the generator, OFL texts shipped). Pre-existing stylelint reds in three untouched files (bioluminescent-reef/stellar-command/synthetic-soul, `r`/`blur()` unknown-value) left for their owner step; all touched files lint and format clean.

- `brand-kits`: regenerated 62 kits' colour and font tokens from the shipped sites' CSS `:root` truth (105 role values — hex/rgb/hsl recomputed, case preserved; descriptor names and `contrast_targets` refs kept where the hue identity survived, honestly renamed where the flip contradicted the prose: Tactical Silver, Charcoal Steel, Desert Umber, Rope Umber, Burnt Peach, Sunflower Bronze, Midnight Chrome); kit font heads now follow `--font-*` (night-hawk Fira Code, apex-predator Barlow, psychedelic-groove Fredoka One, retro-seventies Fredoka with demoted originals kept as fallbacks).
- `tools/build.mjs`: new kit↔CSS agreement gate (`tools/kit-css-agreement.mjs`) — every built site's kit roles are compared against its shipped `:root` literals (alias table + var-chain resolution + 3/6/8-digit hex equivalence), failing the build with the whole divergence list; the single intentional disagreement (stellar-command primary = gallery beacon cyan aliased past `--color-bg: var(--color-primary)`, contrast-token-pairs law 3) is carried in a documented EXEMPTIONS pin that goes RED if the CSS anchor ever moves off `#0b132b`. Fixture builds without a `css/` tree skip by design. Closes finding phlix-website-005.
- `test`: new `test/kit-css-agreement.test.mjs` (16 tests: unit semantics, exemption stale-pin, build-level redaction of a planted divergence, real-corpus non-vacuity floors); `test/kit-schema.test.mjs` rotated two corpus pins to the regenerated truth (bio-engineering accent `#A05EDA`, night-hawk display head `Fira Code`).

- Generated `sites/<slug>/css/tokens.css` base layer from brand kits (build-emitted, committed, deterministic; hand-authored `:root` stays the override layer — the token `<link>` is injected before the first hand stylesheet and fingerprint-stamped). Roles the hand layer declares non-literally (var-chains/rgb alpha a kit cannot carry) are shadow-skipped, and roles under registered kit↔CSS exemptions are never mirrored; the agreement fence excludes the generated file so it keeps testing hand truth, and a two-directional kit↔tokens mirror assertion (missing/mismatch + stale) in `test/brand-kit-load.test.mjs` guards the committed layer. The link contract (file in dist + reference on every emitted page) is checked on final dist bytes. Closes finding phlix-website-053.

- Brand-kit site pages no longer ship the corpus-wide title/description/keyword
  clones: the build now derives per-kit `<title>` and meta descriptions from the
  kit display name + tagline and the shared/content.json SSOT (findings
  phlix-website-009, phlix-website-024), and check-meta enforces corpus
  uniqueness over the same derived values (declared allowlist: the shared
  product-keywords SSOT join). Shipped pages that carried the off-voice
  "Phlix — Your Media. Your Library. Your Terms." landing title (apex-predator)
  now speak the kit's own headline. (S-website-10)

- The landing page now ships the full social/meta ceremony: the build stamps a
  canonical plus Open Graph and Twitter card tags onto dist/index.html, with
  og/twitter title and description derived verbatim from the root template and
  the card image naming the screenshot the root actually ships
  (assets/img/phlix-web-app-browse.webp); a template that pre-answers the stamp
  aborts the build instead of shipping two ceremonies (finding
  phlix-website-010). Footer years became a build token: sources carry
  `{{YEAR}}` (root footer added, 54 stale 2024/2025 kit footers tokenized), the
  build expands every token to the run year and fails loud on residue, and
  check-meta rule 10 now rejects hard-coded footer years older than the run
  year while accepting the token — no more yearly hand-sweep, no more kits
  shipping 2024 through 2026 (finding phlix-website-011). test/root-meta-year.test.mjs
  pins the ceremony values, the expansion, and the double-stamp teeth; the
  root-value-prop absolute-href allowlist gained the site's own canonical root
  (curl-verified HTTP 200 2026-12-03). (S-website-11)

- Prompt-family + legacy-doc currency (S-website-12): repointed `fix_site_prompt.md`, `review_site_prompt.md`, `new_site_prompt.md` and `plan_site_regen.md` (plus the embedded worker templates in `orchestrator_prompt.md`) at the live review location `sites/<slug>/reviews/` — one `REVIEW.md` (final round `REVIEW-FINAL.md`) written flat there, the `round-<n>/` mandate and the false 2026-06-30-occupancy rationale dropped with the deleted root `reviews/` tree. Stamped `docs/PLAN.md` and `docs/REVIEW_RUBRICS.md` with the sibling `LEGACY — NOT PART OF THE LIVE PIPELINE` banner (variants-era pipeline, removed `phlix-server/docs/brand/` inputs, Node 20 pins superseded by engines >=24, BSD-3-Clause falsehood, dead `reviews/<NN>` paths) and annotated the reviewer prompts' citations accordingly. Rotated 50-era denominators: archetype sampling re-measured from `brand-kits/*.js` against the 79-kit corpus (`narrative-scroll` 21, `immersive` 27 — 48 sites from two archetypes), live steering generalized to "every built site", `plan_site_regen.md` and `orchestrator_prompt.md` carry era stamps so July-2026 audit arithmetic reads as history, and `tools/fix-license-facts.mjs`'s header keeps the PR title quoted verbatim while its sweep counts are reworded to history.

- Per-kit sitemaps became build slices (findings phlix-website-016/-017). The
  committed `sites/<slug>/sitemap.xml` files were hand-maintained rot that
  `keepInSite` shipped verbatim: several advertised their own `404.html` (a
  noindex page as a crawler destination) and one kit's file listed root-style
  URLs from a different era. All 138 source sitemaps were regenerated in place
  from `gen-sitemap.mjs`'s own per-kit walker (canonical slug-prefixed locs,
  404s excluded; 101 files changed), and `tools/build.mjs` now OVERWRITES every
  emitted kit's `dist/<slug>/sitemap.xml` with the exact slice of the root
  sitemap list belonging to that kit (79 slices), failing the build if an
  emitted kit owns zero `<loc>` entries. Stale sources can no longer ship.
- 404 template discipline gate: every shipped `404.html` (root shim + all 77
  themed kit pages, 78 total) must carry a `noindex` robots meta and an `<h1>`;
  the build names offenders. Seven themed sources gained the missing
  `<meta name="robots" content="noindex" />` (demolition-crew, inferno,
  quantum-stream, ricochet, storm-chaser, velocity-rush, volcanic-forge) and
  three gained a real `<h1>` by converting the oversized code element
  (blaze-runner, havoc, neural-link), each with a `letter-spacing: normal` pin
  so the h1 rules' letter-spacing cannot leak into the display numerals.
- Deployed-only links gate: the build scans all 723 shipped HTML pages for
  `href`/`src` values targeting a site directory it never emits (59 authored-
  but-kitless slugs today) and refuses the artifact — the thunder-strike-card
  class, caught zero times by the old source-tree-only checks.
- `test/sitemap-per-kit.test.mjs` pins all three laws on a clean checkout: the
  committed-sitemap census (every loc carries its own slug, zero 404s), a
  planted-bad-loc / planted-404 tooth against the validator, a fixture build
  proving the stale committed copy is overwritten by the correct per-kit slice,
  per-kit ≠ site-wide, and both gates convicted by planted defects. Fixture 404
  stubs across ten suite files gained the conforming noindex+`<h1>` shape.
- Gates: unit 349/349, lint (html/css/js) 0, meta 1252 files OK, full build
  deterministic byte-ident across double builds; a11y ratchet only-downward and
  unmoved.

- Gallery card links and preview iframe sources now use the canonical `./<slug>/`
  form, agreeing with each kit page's `rel=canonical` and `sitemap.xml` instead of
  minting a second URL for the same site (`phlix-website-019`).
- The root `#variants-container` no longer ships empty: the build injects a
  `<ul id="variants-static">` with one static `<li>` kit card per brand kit, so the
  gallery exposes all 79 live links in the served HTML with JavaScript disabled
  (`phlix-website-023`).
- `gallery.js` now enhances that static grid — lazy preview iframes on
  intersection, featured reorder / gallery count / Show-all as filtering of the
  build-emitted rows — and falls back to the unchanged dynamic renderer when no
  static grid is present (build-hint and fixture paths).
- New fail-loud build laws: the template anchor inside `#variants-container` is
  required, emitted card count must equal the kit count, and any
  `./<slug>/index.html` href in the root page aborts the build;
  `test/static-gallery.test.mjs` pins all four contracts.
- Disclosure (pre-existing, untouched): `npm run format:check` flags
  `sites/solarpunk-eden/index.html` on a clean master checkout (file byte-identical
  to HEAD); not introduced or owned by this change.

- **Commit:** 98bd997974e333792b1331efd03566189a91a29b (branch work-20, pushed to master)
- **Finding:** phlix-website-022 (MEDIUM) — shipped kits construct `new IntersectionObserver` with no capability check (throws on Safari<14/old WebViews, kills the whole script) and attach `.addEventListener('change')` on MediaQueryList results (API Safari<14 lacks). new_site.md §7 mandate: "feature-detect and no-op without it."
- **What changed:**
  - 46 sites/*/js/main.js gained per-site IO guards shaped to each reveal mechanism: reduced-motion show-all arms extended, pre-branch show-all + opener extension, in-function early-return with content shown (class or inline-style reveal), lazy-image immediate-src fallback, stub-observer for decorative tip triggers, bare-return for pure-animation triggers; dia-de-muertos' `!window.IntersectionObserver` prose normalized to the acceptance token `'IntersectionObserver' in window`.
  - 60 kits' MediaQueryList change listeners wrapped in `if (VAR.addEventListener) { … }` (abstract-canvas estate precedent); element change-listeners (9 checkbox/toggle sites) left untouched by design.
  - shared/assets/js/gallery.js: dynamic cards observer, static-preview observer (null-tolerant observe loop), and hover-hint all guarded; without IO the gallery renders and simply never lazy-loads previews.
  - New tools/feature-detect.mjs pure scanner = SSOT; wired as tools/selfcheck.mjs check 18 and pinned by new test/feature-detect-gate.test.mjs (synthetic-plant mutation teeth + whole-corpus zero-issues sweep).
  - test/gallery-ux.test.mjs law 6 (red-first, then green): dynamic + static gallery paths survive WITHOUT IntersectionObserver.
  - sites/blitzkrieg/js/blitzkrieg.js sidecar reveal guarded (check 18 caught it beyond the main.js corpus).
- **Supersets disclosed:** finding named 29 IO files (disk truth 46 bare) and 10 MQL kits (disk truth 63 MQL-bearing, 60 needing guards; abstract-canvas + space-station + stardust-observatory already guarded).
- **ES-floor note:** every inserted guard is ES5-safe; scripts/es-floor-gate.mjs baseline rows intentionally untouched (feature-detect ≠ downlevel; SERIAL_POINTER row stays).
- **Gates:** node --test feature-detect-gate 9/9 + gallery-ux 8/8 + es-floor-gate + deploy-gate 39/39; npm run format:check 0; lint:js 0err (117 pre-existing warns exact); lint:es-floor rc0 PASS-warn 27/27 baseline-only; selfcheck --all == 34-site baseline set, zero feature-detect flags; acceptance: zero sites or asset JS constructs `new IntersectionObserver` without the token; node --check clean on every touched file.
- **Serial note (S-website-33):** same main.js corpus; this lane's guards + 33's later edits on the same files will need the queue's serial discipline on whichever lands second — no Prereqs edge existed on disk.

- The 404 takeover no longer concatenates the kit base URL into an HTML
  string for `document.write`: `shared/assets/js/error-shim.js` parses the
  fetched kit page with `DOMParser`, inserts a real `<base>` element via
  property assignment (`baseEl.href = …`), and swaps it in with
  `document.documentElement.replaceWith(…)`, so a manifest-supplied URL can
  never break out of the attribute (finding phlix-website-046). Adopted kit
  `<script>` tags arrive inert — 404 copy and styling are static, and CSP
  `script-src 'self'` already vetoed inline scripts in fetched markup.
- 404 copy is now jargon-free and stops re-typing itself mid-load: the shim
  headline uses the same straight-quote string as the static page ("This
  page doesn't exist"), the kit miss reads "That page isn't part of the rest
  of this site.", and the gallery call-to-action says "All sites" instead of
  "Brand kit gallery" in both the shim and `404.html` (findings
  phlix-website-025, phlix-website-042). The root gallery's hidden
  "Show all brand kits" button and the `gallery.js` runtime label it mirrors
  now read "Show all … sites"; the count line keeps its vocabulary for the
  author-facing kit inventory.

- Fixed the token-vocabulary blind spot that made drifted kits unmeasurable:
  the default CSS variable candidate now kebab-folds underscore role spellings
  (`text_secondary`/`text_muted`/`chaos_cyan`) onto the hyphenated names every
  site actually declares, so those roles COMPARE against the shipped CSS
  instead of reading ABSENT in silence (tools/kit-css-agreement.mjs).
- Flattened the two remaining colour dialects in place, values untouched:
  night-hawk retired its `--nh-*` palette chain (eight semantic tokens now
  carry their literals; non-colour glow/border/transition/scanline decoratives
  keep their names) and terraform retired its `--tf-*` chain the same way.
- stellar-command: `--color-bg` and `--color-text` carry their final literals
  (#0b132b / #fff) where they once chained; the registered primary exemption
  (gallery accent is the beacon cyan, page primary slot is navy) is kept and
  re-voiced to the post-flatten truth.
- havoc: pinned EXEMPTIONS entry for the one real disagreement the widened
  alias exposed — kit `text_muted` #9e9e9e was never themed onto the page;
  the site mutes at #b0b0b0 and page truth wins. The anchor self-reddens if
  either value moves; the emitter stays silent on exempt roles.
- blitzkrieg: `--color-text-muted` renamed to `--color-text-secondary` across
  the site's 30 declarations/uses so it matches its kit's `text_secondary`
  role name (values unchanged, media override included).
- `node tools/a11y.mjs` now gates the vocabulary: every shipped kit's core
  triangle (background/text/primary) must resolve to a literal hex or a
  sanctioned exemption, else the run fails before Chrome is spent. Measured:
  `measurable kits: 79 of 79 shipped (vocabulary denominator)` (was 76/79).
- Regenerated `sites/*/css/tokens.css` (10 files): underscore-emitted lines
  renamed to hyphenated spellings, havoc's exempt role line dropped,
  night-hawk/terraform/stellar-command same-value literals emitted. Zero
  rendered-colour change; failing-page ratchet unchanged at its 464 budget
  (run measured 463 — slack deliberately not re-pinned until attributed).
- Audit-denominator note: 13 of the 24 drift-names the finding counted
  (ambient-pulse, atlantis, backlot, film-reel, glitch-entity, lost-city,
  metal-machine, mountain-summit, oscar-gold, pixel-quest, script-pages,
  vinyl-vault, wild-west) have no shipped kit and already use the canonical
  `--color-*` vocabulary — stale-list evidence, no site action.

- Removed the six "Repo size tripwire (reviews/ archive guard)" legs (lint.yml lint+unit, pages.yml gates+build, linkcheck.yml, lighthouse.yml) — they measured a committed `reviews/` archive that no longer exists in the tree (`git ls-files reviews/` = 0), so the guard could never fire and its baselines were fiction (review phlix-website-035).
- Added `PUPPETEER_SKIP_DOWNLOAD: 1` to every `npm ci` (all six) so puppeteer's install-time postinstall no longer fetches a Chrome binary from a CDN outside the lockfile's integrity model (review phlix-website-049). The lockfile remains the sole npm-side pin.
- lint.yml's `lint` job and pages.yml's `gates` job gained a byte-mirrored "Runner Chrome for puppeteer" step that exports the runner image's google-chrome-stable as `PUPPETEER_EXECUTABLE_PATH`; under bash -e the step reddens if the image ever loses Chrome, so the a11y/render-check gates can never silently run against a phantom browser (deploy-gate's no-`|| true` law honored).
- README's deploy-gate menu updated in the same commit as required by test/readme-gates.test.mjs. Suite green: prettier format-check 1831 files, node --test 337/337 (after `npm run build`, CI order).

fix1 (71944009): test/deploy-gate.test.mjs gains law 9 — every `npm ci` step in
all four workflows must carry env PUPPETEER_SKIP_DOWNLOAD: '1', roster pinned to
the measured 6; mutation-proven (env-strip, bare-7th, env-carrying-7th all convict;
restored byte-identical). Gate battery 46 -> 47 green. No workflow YAML changed.

- The marketed install one-liner is no longer served from a moving ref: every
  shipped page now fetches `install.sh` pinned to server tag `v1.2.3`
  (`phlix-server/v1.2.3/scripts/install.sh`), and each page that shows the
  command shows its SHA-256 beside it — `0fa7962f…56348c` — with the one-line
  verify command (`curl … | sha256sum`) that must print it
  (`phlix-website-037`, supply rider R-003).
- The installer's unattended claim is behavior-true copy now (r2 cure): the
  notes read "runs unattended when piped or given -y — check the download
  against the SHA-256 above first" everywhere — the pinned v1.2.3 install.sh
  auto-detects a TTY and runs unattended when piped with no flag, so both the
  old "runs fully unattended when piped or given -y" claim and r1's opt-in
  re-voice ("only when you pass -y") are convicted by sweep P18 and rewritten
  on every shipped surface; the three popcorn-palace meta descriptions lost
  "fully unattended" for "One pinned, checksummed command."
- Enforcement rotated with the copy: the landing-hero build pin (tools/build.mjs
  + root-value-prop law 5/law 7) now also pins the checksum and verify command
  SSOT fields; root-value-prop law 8 walks the shipped corpus and convicts any
  moving-ref fetch or any command without its checksum; the copy sweep grew P18
  (ref-pin, voice, checksum insertion — its fixed point is pinned by
  copy-sweep-stability law 9); and client-version-truth relieves exactly the
  SSOT-derived pinned shapes, never a hand-typed numeral.

- Lighthouse now grades the ten landing pages users actually enter through
  (root gallery, abstract-canvas, the six README flagship-table kits,
  chrome-velocity, neon-noir) on mobile and desktop, the two form-factor URL
  lists pinned equal by `test/lighthouse-gate.test.mjs`; budgets re-measured
  across all sixty runs — every mobile bound holds unchanged, desktop CLS
  re-derived 0.08 → 0.09 from the new measured max (0.078 +10% rounded
  outward), the 500,000 B transfer ratchet untouched.
- `pages.yml` carries a parallel, deliberately non-blocking `lighthouse` leg
  so a perf regression is visible on the publish run instead of only
  post-hoc; the blocking verdict stays with `lighthouse.yml` (install roster
  6 → 7 pinned in `test/deploy-gate.test.mjs`). Closes finding phlix-website-039.

- Sitemap `<url>` entries now carry `<lastmod>` derived from each page source's git committer date (`tools/gen-sitemap.mjs`: one newest-first `git log --no-renames --name-only` walk, first sighting per path; the memo is keyed by the caller's build root and `tools/build.mjs` passes its own `ROOT` to `buildSitemap()` at both the site-wide and per-kit call sites, so a fixture build can never read another checkout's history — r1 MAJOR-2), and crawlers get a real per-page freshness signal across the 645-URL corpus instead of guessing crawl priority (finding phlix-website-041). Absence is honest: fixture (non-git) and shallow-clone builds — including the depth-1 checkout the Pages deploy builds from, where one graft commit would otherwise stamp every page with the deploy date (r1 MAJOR-3) — emit the bare `<loc>` form. `test/sitemap-lastmod.test.mjs` gates all shapes: count equality and per-source equality against `git log -1 --format=%cI` on full-history checkouts, zero-`<lastmod>` pins on the fixture and shallow arms (r1 MAJOR-1).
- README: new tracked "Search Console — registration status" row recording that Console registration/verification is unrecorded in-repo (status OPEN until the owner stamps it), mirroring the HOST-CONFIG TODO pattern (finding phlix-website-041).

- One clipboard feedback string across the corpus: the copy-consistency tool
  gained a clipboard sweep (P19) that canonicalises every displayed
  `Copied!` / `Copied` / `COPIED!` / `COPIED` / `copied` success voice and
  every bare `Failed` failure voice in the kit `sites/*/js/main.js` files to
  the pair `Copied to clipboard.` / `Copy failed.` — 51 cures across 35 site
  kits. Kit identity lives in colour and markup, not in the word: the colour
  span, the check-SVG template line, the toast plumbing, and the aria
  announcements all keep their shape; non-display carriers (restore
  affordances like `copy`, CSS class slots like `classList.add('copied')`,
  and `console.warn` diagnostics) are anchored-out and untouched (finding
  phlix-website-043). A `CLIPBOARD_ALLOW` valve exists for blessing a future
  deliberate divergence; `test/copy-sweep-stability.test.mjs` law 10 pins it
  empty at tip, pins the one-voice corpus (35 success / 13 failure sites),
  and gives the sweep planted teeth with acquittals and idempotence proofs.

- `sites/stellar-command/SITE.md`, `sites/dia-de-muertos/SITE.md`, `sites/void-walker/SITE.md` now share one identical H2 scheme derived from the newest complete template (stellar-command): Concept & Vision, Aesthetic Direction, Color Palette, Typography, Spatial System, Motion Philosophy, Visual Assets, Component Design Language, Decorative Elements, Accessibility.
- stellar-command: its five `###` component subsections flattened to bold-bullet lists (content verbatim).
- dia-de-muertos: Typography Roles → Typography; Component Notes → Component Design Language; Layout & Structure split across Concept & Vision / Component Design Language; decorative prose moved to Decorative Elements; contrast-ratio paragraph moved to Accessibility.
- void-walker: H1 restyled to template form; Brand Don'ts folded into Aesthetic Direction; Navigation Labels (Kit Override) folded into Component Design Language; new Decorative Elements section grounded in css/theme.css + css/components.css.
- No content lost — every removed line is re-homed or reformatted verbatim. README.md `colour` leg was already cured by S-website-13 (9c3a7ebb); zero README writes needed. Docs-only change: SITE.md is excluded from dist by build.mjs, no shipped-HTML/SSOT sync.
