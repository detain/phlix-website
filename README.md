# phlix-website

[![Pages](https://github.com/detain/phlix-website/actions/workflows/pages.yml/badge.svg)](https://github.com/detain/phlix-website/actions/workflows/pages.yml)
[![Lint](https://github.com/detain/phlix-website/actions/workflows/lint.yml/badge.svg)](https://github.com/detain/phlix-website/actions/workflows/lint.yml)
[![Link Check](https://github.com/detain/phlix-website/actions/workflows/linkcheck.yml/badge.svg)](https://github.com/detain/phlix-website/actions/workflows/linkcheck.yml)
[![Lighthouse](https://github.com/detain/phlix-website/actions/workflows/lighthouse.yml/badge.svg)](https://github.com/detain/phlix-website/actions/workflows/lighthouse.yml)

The marketing / landing site for **[Phlix](https://github.com/detain/phlix-server)** — a self-hostable PHP media server with native apps for Roku, Samsung Tizen, Windows, Mobile (beta), and the Linux console, plus a web portal and any DLNA device.

This repo ships **one site per brand kit**: each site is **hand-authored** under `sites/<slug>/`, and `npm run build` copies them into `dist/<slug>/` — dropping authoring artifacts (`SITE.md`, `BUILD_LOG.md`, `PROMPTS.md`, `REGEN_PLAN.md`, any `*.worklog.md`, review files, per-site `reviews/`, dotfiles; the filter is a known-deployable-extension allowlist, so a new authoring stray stays out of `dist/` by default) and applying exactly ten transformations — the authoritative enumeration is `tools/build.mjs`'s own header comment, and `test/readme-truth.test.mjs` pins this count to it, so neither side can drift silently. The root gallery, `404.html`, `robots.txt`, `sitemap.xml`, and the kit manifest under `dist/` are build-generated, not authored in any site. `shared/content.json` is the shared **fact source**, not a runtime template: kit pages must _agree_ with its facts — a house sweep tool (`tools/fix-copy-consistency.mjs`) walks the whole corpus whenever that copy changes — while carrying each kit's own voice on top of its own visual language. The earlier five-variant `variants/` tree was removed on 2026-06-30 — its renderer, `tools/render.mjs`, was later retired (removed from the repo) and is no longer part of the deploy path.

| Site                                        | Brand kit                       | Live Preview                                            |
| ------------------------------------------- | ------------------------------- | ------------------------------------------------------- |
| [`stellar-command`](sites/stellar-command/) | `brand-kits/stellar-command.js` | https://detain.github.io/phlix-website/stellar-command/ |
| [`storm-chaser`](sites/storm-chaser/)       | `brand-kits/storm-chaser.js`    | https://detain.github.io/phlix-website/storm-chaser/    |
| [`swiss-modernist`](sites/swiss-modernist/) | `brand-kits/swiss-modernist.js` | https://detain.github.io/phlix-website/swiss-modernist/ |
| [`terraform`](sites/terraform/)             | `brand-kits/terraform.js`       | https://detain.github.io/phlix-website/terraform/       |
| [`velocity-x`](sites/velocity-x/)           | `brand-kits/velocity-x.js`      | https://detain.github.io/phlix-website/velocity-x/      |
| [`void-walker`](sites/void-walker/)         | `brand-kits/void-walker.js`     | https://detain.github.io/phlix-website/void-walker/     |

Every other kit follows the same pattern — `brand-kits/` holds the kits, `sites/` holds the hand-authored pages, and `npm run build` publishes `dist/<slug>/` for the kits pinned in `brand-kits/expected-kits.json` (79 today), plus a top-level gallery. `sites/` also holds directories with no loadable kit (59 at the time of writing): they are authored-not-deployed backlog — `build` publishes none of them, though `npm run dev` serves them locally like any other site (its discovery is by directory, not by the kit pin) — and pruning them is an owner call. One kit (`chrome-velocity`) still carries a local `sites/<slug>/content.json` mirror of the shared facts; new kits must not add one.

## Quick start

```bash
npm install
npm run dev                                       # all 138 authored site dirs at http://localhost:5173/<slug>/
node tools/dev-server.mjs --site abstract-canvas  # serve a single site
npm run preview                                   # kit index + the 79 deployable kits at http://localhost:5174/
npm run build                                     # static dist/ with each site under dist/<slug>/
npm run test                                      # unit tests + lint + link check (after build) + meta audit
```

Per-site checks used while authoring, reviewing, or fixing a site:

```bash
npm run lint                                       # htmlhint + stylelint + eslint (incl. brand-kits/*.js)
npm run a11y                                       # pa11y-ci sweep (A11Y_STRICT=1 gates on findings)
npm run linkcheck                                  # linkinator over dist/**/*.html — run npm run build first
npm run meta                                       # per-page SEO / social meta audit
node tools/kit-brief.mjs --site <slug>             # everything an authoring agent needs, in one call
node tools/render-check.mjs --site <slug> --shots  # real-browser render defects + PNGs
```

No PHP, no backend — the site is pure static HTML/CSS/JS. The Phlix server itself lives in [`detain/phlix-server`](https://github.com/detain/phlix-server).

## Repo layout

```
phlix-website/
├── brand-kits/<slug>.js      one brand kit per site: palette, type, motion, voice
├── brand-kits/expected-kits.json
│                             the pinned list of kits the build expects (see below)
├── shared/
│   ├── content.json          single source of marketing copy
│   ├── data/                 font-sources.json (SHA-256-pinned font registry)
│   └── assets/fonts/         vendored OFL font families + OFL.txt
├── sites/<slug>/
│   ├── index.html
│   ├── features.html
│   ├── clients.html
│   ├── download.html
│   ├── plugins.html
│   ├── docs.html             link-out + summary
│   ├── about.html
│   ├── hub.html
│   ├── 404.html
│   ├── SITE.md               kit brief the site was built from
│   ├── BUILD_LOG.md
│   ├── css/
│   ├── js/
│   ├── img/                  site-specific brand artwork
│   └── reviews/
├── scripts/                  audit-gate.mjs (npm-audit allow-list gate),
│                             es-floor-gate.mjs (ES2019 floor), add-copyright.mjs, lib/
├── test/                     node:test suites pinning the build + lint/a11y/link gates
├── tools/                    dev-server, build, lint, a11y, og, sitemap, kit-brief,
│                             kit-inventory (kit walker shared by preview-all +
│                             vendor-fonts; build keeps a pinned inline twin),
│                             gen-icons, retired/ (dead pre-pipeline font fetchers)
├── new_site.md               brand-agnostic rulebook: what a site must contain
├── plan_site_regen.md        the live site-regen program plan (phases, waves; counts stamped 2026-07)
├── brand_kit_ideas.md        backlog of 90 future-kit ideas — none ships until it lands in brand-kits/
├── brand_kit_schema.js       base (parent) brand-kit schema: the "creative operating manual" shape
├── brand_kit_variation_schema.js
│                             variation (child) kit schema tied to a base kit
├── orchestrator_prompt.md    agent pipeline driver (spawns author/review/fix workers)
├── new_site_prompt.md        author-worker prompt
├── regen_site_prompt.md      regenerate an existing site against its kit's experience schema
├── review_site_prompt.md     review-worker prompt
├── fix_site_prompt.md        fix-worker prompt
├── .worker-*.txt             worker prompt seeds the orchestrator loads (orchestrator_prompt.md §7)
├── docs/
│   ├── PLAN.md               LEGACY pre-kit (`variants/`-era) plan — see its banner; the live
│   │                             programs are plan_site_regen.md + the root prompt files
│   ├── AGENT_CONTRACTS.md    worker input/output contracts (legacy — pre-kit `variants/` era; see its banner)
│   ├── REVIEW_RUBRICS.md     scoring rubric per review dimension
│   ├── history/              archived `variants/`-era artefacts (brand-kits.json,
│   │                             an orphan kit worklog) — see its README
│   └── HANDOFF_PROMPT.md     paste-into-fresh-session kickoff prompt (legacy — pre-kit `variants/` era; see its banner)
└── .github/workflows/
    ├── pages.yml             GH Pages deploy, gated: gates -> build -> deploy,
    │                         plus a parallel non-blocking lighthouse leg
    ├── lint.yml              html/css/js + a11y + node:test unit job
    ├── linkcheck.yml         npm run build, then broken-link sweep of dist/
    └── lighthouse.yml        Lighthouse CI budgets, ten landing pages + rotating heavy-kit cohort
```

## Docs map — the top-level `.md` cluster

Ten planning/prompt/spec documents sit at the repo root beside this README.
They are **not** interchangeable, so this is the one place that says which is
which (finding phlix-website-038; there is deliberately no `CONTRIBUTING.md` —
contribution rules are the `new_site.md` Definition of Done plus the gates below,
and this map is the entry point instead).

| File | What it is |
| ---- | ---------- |
| [`new_site.md`](new_site.md) | The **site scaffold rulebook** — file layout, the 8 pages, the shared shell, the SEO/a11y/perf gates, and the Definition of Done. The structure of a site is defined here. |
| [`new_site_prompt.md`](new_site_prompt.md) | The **author-worker prompt**: how one kit drives the look, feel and copy of a fresh site. |
| [`regen_site_prompt.md`](regen_site_prompt.md) | The **regenerate-an-existing-site** prompt, driven by its kit's experience schema. |
| [`review_site_prompt.md`](review_site_prompt.md) | The **review-worker prompt** for the adversarial review loop. |
| [`fix_site_prompt.md`](fix_site_prompt.md) | The **fix-worker prompt** that applies the review loop's ❌/⚠️. |
| [`orchestrator_prompt.md`](orchestrator_prompt.md) | The agent-pipeline **driver** that spawns the author/review/fix workers. |
| [`plan_site_regen.md`](plan_site_regen.md) | The **program plan** (phases, waves, exit bar). Historical — its counts are the 2026-07 starting state, stamped at the top. |
| [`brand_kit_ideas.md`](brand_kit_ideas.md) | **90 theme ideas** for future brand kits, each built around a Phlix feature or media concept. A backlog of raw ideas — none is a shipped kit until it appears in `brand-kits/`. |
| [`CHANGELOG.md`](CHANGELOG.md) | Release history. |
| [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md) | Licences for the vendored OFL fonts (regenerated by `tools/gen-font-notices.mjs`). |

## Brand source of truth

The brand source of truth lives in this repo: **facts** in
`shared/content.json`, **visual language** per site in `brand-kits/<slug>.js`.
(The former `phlix-server/docs/brand/` directory was removed after the
phlix-docs merge — server commit `77e681fd` — and those files exist nowhere in
the estate; do not point at it.) `shared/content.json` is a fact source, not a
template engine: the root landing page's hero/install copy is pinned against it
at build time (`assertLandingHero` in `tools/build.mjs`), the `check-meta` and
`kit-brief` tooling derives from it, and `tools/fix-copy-consistency.mjs`
mirrors its copy changes through the authored site corpus. Kit pages must
_agree_ with those facts while speaking in their kit's voice — do not invent
new colors, fonts, or facts.

## Image generation

No AI image-generation model is currently wired in. SVG and CSS-only artwork is preferred. The scaffold contract (`new_site.md`) calls for a `PROMPTS.md` in each site's `img/` folder holding the exact SVG/Midjourney/DALL·E prompt that should produce the artwork once a model is available — but the corpus does not fully honour that yet: 17 of the 79 deployed kits have no `img/PROMPTS.md` on disk, a count `test/readme-truth.test.mjs` re-measures against `sites/` and reddens on drift.

## Tooling notes

### Adding or removing a brand kit — update `brand-kits/expected-kits.json`

`npm run build` fails if `brand-kits/*.js` does not match the list pinned in
`brand-kits/expected-kits.json`, and it fails if any kit will not `import()`.
Both are deliberate. Adding a kit is therefore a two-file change: drop in
`brand-kits/<slug>.js` **and** add the filename to the pin (`kits` and `count`).
The build error names the exact file and what to do.

Why the pin exists at all: the build used to warn and skip past any kit it
could not load, then report the length of the list it had just filtered. 79 kit
files were reported as "76 brand kit(s), 76 built site(s)", exit 0 — both
numbers counted the survivors, so the sentence was self-consistent no matter
how many kits broke. Three kits had been silently dropped for months, each with
a complete site subtree that was never published. A count taken from the
directory would have caught those, but it still self-adjusts to a _deletion_
(78/78/78 is just as self-consistent), so the expected list is pinned
independently and compared as an exact set in both directions. It is
hand-maintained on purpose: there is no regeneration flag, because a manifest a
tool can rewrite from its own subject is not a pin.

`tools/preview-all.mjs` and `tools/vendor-fonts.mjs` walk the kits through the
shared `tools/kit-inventory.mjs`, so an unloadable kit, an empty corpus and a
pin mismatch are fatal in both. `tools/build.mjs` keeps its own inline copy of
the same logic — pinned by `test/brand-kit-load.test.mjs`, with
`test/kit-inventory-gate.test.mjs` asserting the two agree on the same fixture.
`node tools/preview-all.mjs --check` validates the corpus and binds no port.
`tools/lint.mjs` checks the same pin against the `brand-kits/*.js` slice of the
`lint:js` corpus.

A kit must be an ES module — this package is `"type": "module"`, so
`module.exports = kit` or `window.X = kit` exports **nothing**. Use
`export default kit`.

### Stylelint v18 / `stylelint-config-standard` v41

The dev stack pins `stylelint@^18`, `stylelint-config-standard@^41`
(which brings `stylelint-config-recommended@^19`). **Do not** mix these
majors — v41 of the standard config peers on `stylelint@^18`, and
older pairings surface a peer-dep conflict at `npm install` time. If
you need to bump stylelint, bump the standard config in the same change.
Stylelint 18's value validator rejects genuinely invalid CSS (e.g.
`-var(--x)`, `rgb(var(--hex), .1)`, a color layer in `background-image`):
fix the declaration, never disable the rule.

### eslint config

`eslint.config.js` (flat config; `js.configs.recommended` +
`globals.browser`) runs zero-warning on `brand-kits/*.js`, every site in
`sites/`, and `tools/*.mjs`.
Unused parameters are silenced via the standard
`argsIgnorePattern: '^_'` convention — prefix any deliberately-unused
parameter with `_` rather than disabling the rule inline.

### Node 24

`engines.node` is `>=24`. The CI workflows use Node-24-native action
majors (`actions/checkout@v7`, `actions/setup-node@v7`) — the older
`FORCE_JAVASCRIPT_ACTIONS_TO_NODE24` env shim is no longer needed and
has been removed. See
[`phlix-docs / dev / contributing`](https://detain.github.io/phlix-docs/dev/contributing#ci-github-actions-policy)
for the cross-repo action-version policy.

### Production deploys are gated

**Deploy blocked when gates red.** A push to `master` reaches GitHub Pages only
through `pages.yml`'s `gates` job, which mirrors `lint.yml`'s `lint` + `unit`
jobs step-for-step. The gates, in `pages.yml` order:
`npm ci`, the "Runner Chrome for puppeteer" resolution probe (phlix-website-049 —
installs skip puppeteer's unpinned browser download; the gates use the runner
image's Chrome), the "Pinned Chrome for render parity" probe (PLATE2-WEBTRIAGE —
installs puppeteer's pinned chrome@152.0.7977.42 with its binary sha256-verified,
and points only the render-parity leg at it, so the ratchet measures against the
browser build its floor was pinned on; every other leg keeps the runner's Chrome),
`npm run format:check`, `npm run lint:html`, `npm run lint:css`,
`npm run lint:js`, `node scripts/audit-gate.mjs`,
`npm run meta`, `npm run near-dup`, `npm run build`, the "Build determinism (build x2, diff -r)"
leg (website-027 — a second build must reproduce the first byte-for-byte),
`npm run lint:es-floor` (website-031 / step S-web-030 moved it below the build:
its corpus now also covers the generated `dist/assets/js/*.js`, kit-manifest
included, which exist only after `npm run build`), `npm run lint:html-dist`
(website-031 — htmlhint over the shipped `dist/**/*.html`, the validity twin of
`links`' dist scope), `npm run test:unit`, `npm run a11y`,
`npm run selfcheck`, `npm run render-check:all`, and
`npm run linkcheck:internal`; `build` runs with `needs: gates` and `deploy`
with `needs: build`, so a red gate means no Pages artifact is ever produced.
The dist-judging legs that run after `build` (es-floor, html-dist, a11y,
selfcheck, render-check) judge the freshly built `dist/` itself:
pa11y-ci may report at most 452 failing pages across the whole shipped corpus
(`A11Y_FAILING_PAGES_BUDGET`), selfcheck must find zero unreferenced artifacts,
and render-check's shipped-surface probe may report at most 759 layout defects
across the 81 shipped pages (`RENDER_ALL_DEFECT_BUDGET`). Both numbers are
only-downward ratchets pinned from measured baselines: a new failing page or a
new layout defect reddens the deploy path, and lowering a budget is a written
re-pin with justification, never silent drift. On top of the counts, both gates
enforce a PER-SITE zero-fail law (finding phlix-website-020): every site in the
build manifest must ship zero failing pages / zero layout defects unless it is
named on that gate's burn-down roster (`A11Y_DEBT_SITES` /
`RENDER_ALL_DEBT_SITES`), each run states coverage in sites against the
manifest denominator, and a roster entry whose site measures clean must be
removed — so a new site is born red, never inside a budget, and the rosters
only shrink. The shared policy is `tools/site-ratchet.mjs`, pinned by
`test/site-ratchet.test.mjs`.
`test/deploy-gate.test.mjs` pins the mirror command-for-command as the drift
tripwire — it executes in both workflows' unit legs, so adding or dropping a
lint.yml gate without mirroring it immediately blocks the deploy path instead
of silently narrowing it. `test/readme-gates.test.mjs` pins this very menu
against the workflow — in both directions and in order — so a gates step
missing from the README, or a README command the workflow never runs, reddens
the suite. (GitHub
Actions `needs:` cannot span workflows, which is why the commands are mirrored
rather than referenced.) One caveat lives outside this repo and cannot be
enforced from it: `master` has no branch protection and the `github-pages`
environment is default-only, so required status checks on `Lint`/`unit` and
environment protection rules remain owner settings actions
(`Settings → Branches / Environments`) — the workflow gating closes the
publish path, not a bypass via a differently-triggered action.

The publish run carries one more leg that is deliberately not in this menu:
`pages.yml` also runs a parallel `lighthouse` job (S-website-30) that grades
the ten-page mobile budget set described in `lighthouse.yml`. Nothing `needs`
it, so it never blocks a deploy — but a perf regression is now visible on the
publish run itself instead of only post-hoc, and the blocking verdict stays
with `lighthouse.yml` on PRs and master pushes.

**`dist/` is never committed — the deployed site is built from source.** `dist/`
is gitignored; the Pages artifact is produced fresh on every deploy by
`pages.yml`'s `build` job (`npm run build`, then `upload-pages-artifact`). A
claim that reads false on the deployed page is therefore always a SOURCE bug,
and `test/public-hub-truth.test.mjs` guards both layers: it scans every build
input and a real throwaway-root build of them, so the fabricated
public-hub domains (`hub.phlix.io/.org/.dev/.app/.tv`) removed by the
content-truth sweep can never ride back in, and law 4 reddens if the CI ever
stops rebuilding at deploy time (which would make a stale committed tree
load-bearing again).

## Security headers — the honest split (what ships vs what the host must do)

This site is served by **GitHub Pages**, which ignores `_headers` entirely: it
has no custom-response-header mechanism. So the repo separates what it can
enforce from the artifact alone from what only a fronting host could do
(review `website__devops` M-WEBSITE-03):

| Surface                             | Form                                                                                                      | Live on GitHub Pages?                                                                                                          |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `tools/build.mjs` + `tools/csp.mjs` | CSP as `<meta http-equiv>` injected into **every** page emitted to `dist/` (725 HTML files, pinned to a fresh build by `test/readme-truth.test.mjs`) | **Yes** — this is the shipped CSP                                                                                              |
| `_headers` (repo root; **not** copied into `dist/` since S-web-008, 2026-12-28) | CSP header + `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`          | Only if the origin is ever fronted by a headers-supporting host (Cloudflare Pages/Workers, nginx, …) that reads this file as config — kept ready for that day |
| `tools/dev-server.mjs`              | The header form served locally during `npm run dev`                                                       | Yes (dev only)                                                                                                                 |

**HOST-CONFIG TODO — tracked owner decision (opened 2026-12-03; finding
`phlix-website-029`)**

Four surfaces are inert on today's host: the three response headers held in
`_headers` — `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`,
`Referrer-Policy: strict-origin-when-cross-origin` — plus the CSP's own
`frame-ancestors 'self'` directive (browsers ignore `frame-ancestors` inside a
`<meta>`), so every page remains frameable. GitHub Pages reads none of them;
they go live only once a headers-capable front serves `_headers`. This is
deliberately a decision row, not prose that silently expires: the owner picks
one of the three below and stamps the choice with its date on this row. Until
a stamp lands, the decision is OPEN.

**Repo-side action landed 2026-12-28 (S-web-008, owner go ruling 2026-12-28):**
the misleading publicly-fetchable `dist/_headers` copy is gone —
`tools/build.mjs` no longer copies this file into `dist/`. A `curl -I` probe of
the live surface the same day confirmed why the copy was a lie: GitHub Pages
serves no `X-Content-Type-Options`/`X-Frame-Options`/`Referrer-Policy` on any
response, yet published the comment-stripped copy as a plain fetchable file at
`/_headers` (HTTP 200, `application/octet-stream`) — config-shaped bytes
claiming an enforcement the host cannot deliver. The root file stays checked in
as the exact config to activate on the day option 1 or 2 lands; the
front/move/accept choice itself remains an owner action outside this repo and
is still OPEN.

1. **Front the Pages host** (Cloudflare Pages/Workers, nginx, …) so
   `_headers` is actually read as config — all four go live. (Since S-web-008
   the build no longer copies the file into `dist/`; a front that reads its
   deploy root — e.g. Cloudflare Pages — needs the copy restored or an
   equivalent config placed there.)
   When a front exists, wire a served-headers probe into the Lighthouse
   workflow (the `phlix-website-029` fix leg) so the directives can never lapse
   back to inert unnoticed.
2. **Move hosts** to any headers-capable origin — same effect, bigger commit.
3. **Accept the gap** — the frameable surface plus the nosniff/referrer gaps
   stay open by owner ruling; `_headers` stays checked in as the exact config
   for the day a front arrives.

The `_headers` file carries only a pointer comment to this row — the decision
is never restated there, so the two places cannot drift.

The allowances in the policy are measured, not aspirational. `script-src`
ships **without** `'unsafe-inline'` (review `website__writer` R-WEBSITE-06):
the gallery renderer, the 404 shim, and every kit page island were extracted
into js files, and the build fails if any executable inline script or `on*=`
handler ever rides back into `dist/`. `style-src 'unsafe-inline'` remains
because 497 of the 725 HTML pages in the shipped artifact carry inline
`style=` attributes (numbers re-swept 2026-12-24 against a fresh
`tools/build.mjs` build, and pinned to the build by
`test/readme-truth.test.mjs`). And since review
`website__writer` R-WEBSITE-07 the policy names **no** Google Fonts hosts:
the root gallery's last external font source — its `fonts.googleapis.com`
stylesheet — became `@font-face` rules against the same self-hosted woff2
pool the kits use, so `style-src`/`font-src` carry no remote allowance at
all, and a new csp-gate law fails the suite if either host ever rides back
in.
`test/csp-gate.test.mjs` pins all of it: meta/header forms split at exactly the
platform boundary, `_headers` byte-matches the single source in
`tools/csp.mjs`, both a constructed fixture build **and** the real repo build
must stamp the meta tag as the first element of every emitted page, the
shipped tree must contain zero inline executables, and zero Google Fonts
references may exist in either policy form or on the gallery page.

## Search Console — registration status (tracked row)

**OPEN — status UNRECORDED (opened 2026-12-03; finding `phlix-website-041`)**

Nothing in this repo records whether the site is registered and verified in
Google Search Console, so the estate cannot tell whether the published sitemap
is consumed at all. The repo-side signals are now honest about their real
surface (S-web-029, finding `phlix-website-030`): RFC 9309 gives `robots.txt` —
and the `Sitemap:` line inside it — crawler meaning only at the **host root**,
and GitHub Pages serves this project at a path (`<host>/<repo>/…`), so the
`Sitemap:` pointer in the build-generated `dist/robots.txt` is itself only read
if the property is ever served from a domain root. The 138 committed
per-kit `sites/<slug>/robots.txt` + `sitemap.xml` pairs were therefore measured
cruft — never fetched, and rotting silently (the `phlix-website-016`/`-017`
census) — and are pruned; `tools/build.mjs` `keepInSite` drops the names so
they cannot ride back in, and `tools/scaffold-new-variants.mjs` no longer
writes them. What still ships, all build-generated from what actually builds:
`dist/robots.txt` + `dist/sitemap.xml` at the deploy root, and a regenerated
`dist/<slug>/sitemap.xml` slice per emitted kit. Site-wide and per-kit maps
carry per-page `<lastmod>` values derived from each source page's git
committer date (`git log -1 --format=%cI`) **when the build runs from a
full-history git checkout** — and since S-web-029 the Pages publish build
(`build` job, `.github/workflows/pages.yml`) is exactly that: it checks out
with `fetch-depth: 0`, so the DEPLOYED map carries the freshness signal the
README used to describe only for dev clones. Shallow audit builds (the
`gates`/`lighthouse` legs) and fixture builds still emit the bare `<loc>`
form: a one-graft-date clone would stamp every page "deployed today", which
is noise dressed as signal, and an absent tag beats a false one.
`test/sitemap-lastmod.test.mjs` gates both shapes. Whether anyone is listening
is an **owner action outside the repo**: register the property (DNS TXT on the
origin is the GitHub-Pages-compatible path), submit `<site.url>/sitemap.xml`,
and stamp the outcome and date on this row — mirroring how the HOST-CONFIG TODO
above is kept honest. Until a stamp lands, treat every SEO signal in this repo
as best-effort-by-crawl, not Console-confirmed. On today's project-path host
the only crawler-facing lever left is host-level (Search Console property on
the domain, or a move to a custom-domain root, which is the same front/move
decision the HOST-CONFIG TODO above records).

## Trademarks and nominative use

Third-party product names appear in this corpus **factually and comparatively
only**, and that is a posture, not an accident. Kit copy may say Phlix is
self-hostable "like Plex / Jellyfin / Emby" and may list the platforms Phlix
runs on (Roku, Samsung Tizen, Windows, Android, DLNA); that framing comes from
`shared/content.json`, and the authoring contract (`new_site.md` §16) forbids a
kit from inventing competitor claims beyond it. Measured on the authored tree on
2026-12-23: 671 of the 1,252 pages under `sites/` name Plex as a brand — the
`grep -rliw plex sites --include='*.html'` tally is 673, and the two extra pages
carry the word only inside an `IBM Plex` font reference. The same tally finds 649
pages naming Jellyfin and 135 naming Emby.
Naming someone's product to say what yours replaces or runs beside is nominative
use: it needs no licence, and it is the only use made here. No line of copy
claims affiliation with, sponsorship by or endorsement from any of those owners,
and no third-party logo is reproduced anywhere in the tree — the marks exist as
words, and the only `plex` bytes inside any `.svg` are `font-family` references
to the OFL-licensed IBM Plex typeface.

One kit **slug** does ride a mark: `sites/android-dreams/` publishes at
`/phlix-website/android-dreams/` under the kit name "Android Dreams". The name is
that kit's own fiction — a sentient android, not Google's platform — and its
keep / renew / disposition note is
[`sites/android-dreams/SITE.md`](sites/android-dreams/SITE.md) §Naming
disposition. That note is authoring-side: `tools/build.mjs` ships only
known-deployable extensions, so no `.md` from `sites/` reaches `dist/`.

Plex, Emby, Jellyfin, Android, Google, Roku, Samsung and Tizen are trademarks of
their respective owners.

## License

MIT. See [LICENSE](LICENSE).

This repository's own contents are MIT. The fonts vendored under
`shared/assets/fonts/` are **not** ours — all 80 families (the live count in
`shared/data/font-sources.json`) are under the SIL Open Font License 1.1 and are redistributed under its terms, which require their
copyright notices to travel with them. Those are in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md), with the license text bundled
beside the fonts at `shared/assets/fonts/OFL.txt`. Regenerate both after adding
a family:

```bash
node tools/gen-font-notices.mjs
```

Note that the **sites** this repo builds describe Phlix the software, which is
licensed separately: Phlix Server and the Hub are MPL-2.0, and the shared
libraries, plugins, and clients are MIT. `shared/content.json` is the authority
for what the sites may claim.
