/**
 * audit-gate — npm-audit wrapper with an explicit, justified advisory allow-list.
 *
 * WHY THIS EXISTS:
 * The `npm audit --audit-level=moderate` step this replaces is red on master
 * since 2026-10-07 (run 37802257237) purely from registry-side advisory drift —
 * no commit touched dependencies. Six advisories had published patches inside
 * their parents' declared ranges and were cleared lockfile-only by
 * `npm update compression proxy-addr shell-quote source-map-js http-cache-semantics`.
 * The drift resurfaced on 2026-10-29 (lint run 40870590683 at tip 49543526) with
 * three newly-unlisted ids: body-parser GHSA-27r3-jxmh-p828 was cleared
 * lockfile-only (`npm update body-parser`; 1.20.9 is inside express's ~1.20.5
 * declaration), and deepmerge GHSA-gcqx-w48m-w2h4 and zod GHSA-mrhx-c7xc-m3w5
 * join the allow-list below — NEITHER has a reachable fix (proofs per entry).
 * A third drift batch surfaced on 2026-10-30 (lint run 41160570118 at tip
 * 1f76b441, both advisories published that day): glob GHSA-3g3m-2fjr-6pw4 (since
 * CLEARED by the glob 14.0.6 upgrade and its entry removed) and
 * minimatch GHSA-g3hv-75wg-m249. Neither has an in-range fix either — their
 * patched releases are cross-major from the deliberate glob/minimatch override
 * lines this repo maintains, so both join the allow-list below with per-entry
 * proofs and package.json + package-lock.json stay entirely untouched.
 * A fourth drift batch landed on 2026-12-10/11 (lint run 48659975347 + pages
 * gates run 48659975355 at tip fe36f7f98 — the red CI carried for days): the
 * live report grows to 27 advisory ids (16 package keys), 26 of them un-listed —
 * the 22-advisory node-tar 8.0 hardening batch (published 2026-12-01/02; every
 * fix is cross-major from node-gyp 11.5.0's and cacache 19.0.1's ^7.4.3, behind
 * ttf2woff2 8.0.1's node-gyp ^11.2.0 pin), the 3-advisory css-what batch (fixed
 * only at 8.1.0, which no current cheerio/cheerio-select release can consume),
 * and glob GHSA-c6wh-w8c3-cv3g (flagged only at the glob@7.2.3 under the
 * deliberate globby carve-out). `npm audit fix --dry-run` proposes zero actions.
 * All 26 join the allow-list below with per-entry proofs and per-family removal
 * rituals; package.json + package-lock.json again stay entirely untouched.
 * The braces entry from the 2026-10-08 era (GHSA-vfj7-8cjw-p6xm) was REMOVED as
 * dead weight: the advisory was WITHDRAWN upstream on 2026-10-23 (gh api
 * /advisories/GHSA-vfj7-8cjw-p6xm → withdrawn_at 2026-10-23T12:53:02Z; npm audit
 * has not reported it since) — withdrawn entries must not linger as if live.
 * The gate therefore ships as a DOCUMENTED ALLOW-LIST, ported from
 * phlix-windows-client 74fc744/bb9276d: the audit passes only while the reported
 * advisory-id set is a subset of ALLOWED_ADVISORIES below, and turns red the
 * moment ANY other advisory appears — at any severity, unlike the bare
 * --audit-level=moderate step this replaces, which silently passed
 * sub-threshold findings.
 *
 * REACH: every allowed advisory sits in dev tooling only — every package in this
 * repo's tree is devDependency-reachable (site builds output static files; nothing
 * of the audit's chain is served to users). npm's human output counts affected
 * PACKAGES (29 at 2026-10-31; 16 at the 2026-12-11 fourth-batch report); this gate
 * dedupes by advisory id via the JSON parse below (29 package keys → 5 advisory
 * ids in 2026-10; 16 package keys → 27 advisory ids on 2026-12-11).
 *
 * ANTI-NEUTERING LAW:
 * A silent gate is worse than no gate. The script distinguishes "audit clean"
 * from "audit broken": unparseable JSON, an unrecognized report shape, a failed
 * spawn, or a nonzero npm exit that reports ZERO advisories all exit with
 * EXIT_STRUCTURE_ERROR (2) — never 0. Unknown advisories exit EXIT_VIOLATION (1).
 *
 * Exit codes: 0 pass (clean or allowed-only) · 1 allow-list violation ·
 * 2 audit itself failed (structural — the verdict is unusable, not "clean").
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const EXIT_OK = 0;
export const EXIT_VIOLATION = 1;
export const EXIT_STRUCTURE_ERROR = 2;

// Exact GHSA ids the gate tolerates, each with the justification CI prints on
// every run. Subset semantics: ANY advisory id missing here reddens the gate.
export const ALLOWED_ADVISORIES = new Map([
  [
    'GHSA-c475-qrg2-pj4r',
    {
      package: 'basic-ftp',
      justification:
        'dev-chain-only (@lhci/cli -> proxy-agent -> pac-proxy-agent -> get-uri -> ' +
        'basic-ftp; Lighthouse CI proxy machinery, nothing shipped to users — and the ' +
        'vulnerable Client.list() parser only runs when an ftp:// URI is fetched, which ' +
        'no workflow in this repo ever does); a patched release EXISTS (6.2.1, advisory ' +
        'published 2026-10-01) but is UNREACHABLE: get-uri 6.0.5 declares basic-ftp ^5.0.2 ' +
        'and even the newest upstream get-uri 8.0.1 declares ^5.3.1 (registry verified ' +
        '2026-10-08), while the advisory flags <=6.2.0 — every 5.x is vulnerable, so no ' +
        "in-range update clears it. A cross-major override was rejected: this repo's " +
        'S430 discipline ("overrides only when a parent range blocks resolution, never ' +
        'majors", deps-audit-floors.test.mjs header) and never force a major across an ' +
        'unaudited API boundary for a DoS in a code path that never executes. ' +
        'UPSTREAM WATCH (the removal plan): when get-uri declares basic-ftp ^6.2.1+ ' +
        "(or npm's suggested fix ever becomes non-breaking): `npm update basic-ftp` " +
        'clears it — then REMOVE this entry, its justification, and the c475 fixtures ' +
        'in test/audit-gate.test.mjs. Re-verify advisory status by 2027-01-03: ' +
        'https://github.com/advisories/GHSA-c475-qrg2-pj4r',
    },
  ],
  [
    'GHSA-5pm8-86m8-9m6r',
    {
      package: 'basic-ftp',
      justification:
        'dev-chain-only (@lhci/cli -> proxy-agent -> pac-proxy-agent -> get-uri -> ' +
        'basic-ftp; Lighthouse CI proxy machinery, nothing shipped to users — and the ' +
        'vulnerable MLSD directory-listing parser (Client.list() and the dir helpers built on it) only runs when an ftp:// URI is fetched, which no workflow in this ' +
        'repo ever does, and the server-supplied listing line that trips it never arrives); a patched release EXISTS (6.2.4, advisory published ' +
        '2026-11-12) but is UNREACHABLE: get-uri 6.0.5 declares basic-ftp ^5.0.2 and even ' +
        'the newest upstream get-uri 8.0.1 declares ^5.3.1 (registry verified 2026-11-13), ' +
        'while the advisory flags <=6.2.3 — every 5.x is vulnerable, so no in-range update ' +
        "clears it. A cross-major override was rejected: this repo's S430 discipline " +
        '("overrides only when a parent range blocks resolution, never majors", ' +
        'deps-audit-floors.test.mjs header) and never force a major across an unaudited ' +
        'API boundary for a DoS in a code path that never executes. UPSTREAM WATCH (the ' +
        "removal plan): when get-uri declares basic-ftp ^6.2.4+ (or npm's suggested fix " +
        'ever becomes non-breaking): `npm update basic-ftp` clears it — then REMOVE this ' +
        'entry, its justification, and its fixtures in test/audit-gate.test.mjs. ' +
        'Re-verify advisory status by 2027-01-03: ' +
        'https://github.com/advisories/GHSA-5pm8-86m8-9m6r',
    },
  ],
  [
    'GHSA-r4jh-29pc-gfqr',
    {
      package: 'basic-ftp',
      justification:
        'dev-chain-only (@lhci/cli -> proxy-agent -> pac-proxy-agent -> get-uri -> ' +
        'basic-ftp; Lighthouse CI proxy machinery, nothing shipped to users — and the ' +
        'vulnerable Client.login()/downloadTo() control-character path only runs when an ftp:// URI is fetched, which no workflow in this ' +
        'repo ever does, and no FTP credential or remote path is ever supplied); a patched release EXISTS (6.2.3, advisory published ' +
        '2026-11-12) but is UNREACHABLE: get-uri 6.0.5 declares basic-ftp ^5.0.2 and even ' +
        'the newest upstream get-uri 8.0.1 declares ^5.3.1 (registry verified 2026-11-13), ' +
        'while the advisory flags <=6.2.2 — every 5.x is vulnerable, so no in-range update ' +
        "clears it. A cross-major override was rejected: this repo's S430 discipline " +
        '("overrides only when a parent range blocks resolution, never majors", ' +
        'deps-audit-floors.test.mjs header) and never force a major across an unaudited ' +
        'API boundary for a DoS in a code path that never executes. UPSTREAM WATCH (the ' +
        "removal plan): when get-uri declares basic-ftp ^6.2.4+ (or npm's suggested fix " +
        'ever becomes non-breaking): `npm update basic-ftp` clears it — then REMOVE this ' +
        'entry, its justification, and its fixtures in test/audit-gate.test.mjs. ' +
        'Re-verify advisory status by 2027-01-03: ' +
        'https://github.com/advisories/GHSA-r4jh-29pc-gfqr',
    },
  ],
  [
    'GHSA-g3hv-75wg-m249',
    {
      package: 'minimatch',
      justification:
        'dev-chain-only (the hoisted minimatch@10.2.6 backs pattern matching for ' +
        'eslint ^10.2.5 and @eslint/config-array ^10.2.4, and the ' +
        "globby@7 carve-out override's nested glob@7.2.3 pulls minimatch@3.1.5 — " +
        'build and lint tooling only; the site emits static files and nothing of ' +
        'this chain is served to users). The DoS is pattern amplification at ' +
        'optimizationLevel>=2 driven by a HOSTILE glob pattern; every pattern in ' +
        "these chains comes from this repo's own config and package declarations, " +
        'never untrusted input. The advisory range is <11.0.1 and no backport ' +
        'exists: first_patched_version is 11.0.1 only, while 10.2.6 is the newest ' +
        '10.x ever published and 3.1.5 the newest 3.x ever published (registry ' +
        'version lists verified 2026-10-31) — every installable version under the ' +
        "parents' ^10.x/^3.x declarations stays flagged, so `npm update` cannot " +
        'clear it: eslint 10.14.0 (itself the newest eslint) STILL declares ' +
        'minimatch ^10.2.6, and @eslint/config-array is already at its latest ' +
        '0.23.5. A global cross-major override to 11.0.1+ was rejected: this ' +
        'repo\'s S430 discipline ("overrides only when a parent range blocks ' +
        'resolution, never majors", deps-audit-floors.test.mjs header) forbids ' +
        'forcing a major under glob/eslint/config-array, all of which declare ' +
        '^10.x. UPSTREAM WATCH (the removal plan): if 10.2.7/3.1.6 backports ship, ' +
        '`npm update minimatch` clears them inside the existing declarations; when ' +
        'eslint ships a major line declaring minimatch ^11, a reviewed eslint-major ' +
        'cascade closes this one too — either way REMOVE this entry, its ' +
        'justification, and the g3hv fixtures in test/audit-gate.test.mjs. ' +
        'Re-verify advisory status by 2027-01-03: ' +
        'https://github.com/advisories/GHSA-g3hv-75wg-m249',
    },
  ],
  [
    'GHSA-gcqx-w48m-w2h4',
    {
      package: 'deepmerge',
      justification:
        'dev-chain-only (root devDependency google-fonts-helper ^3.7.4 -> deepmerge ' +
        '^4.3.1; font-vendoring tooling on the build side only — the site emits static ' +
        'files and nothing of this chain is served to users); NO patched release exists — ' +
        'the advisory range is >=4.2.0 <=4.3.1 and 4.3.1 is the newest version ever ' +
        'published (registry version list verified 2026-10-29; GitHub advisory lists no ' +
        'first_patched_version), and a downgrade cannot escape: ^4.3.1 makes 4.3.1 the ' +
        'MINIMUM installable under the parent, and every 4.x inside the parent range is ' +
        'flagged. google-fonts-helper 3.7.4 (itself the latest release) is the only ' +
        'declarer. The flaw is prototype poisoning of objects returned by mergeObject() ' +
        "for crafted merge inputs — the inputs here are this repo's own font manifests, " +
        'never untrusted data. UPSTREAM WATCH (the removal plan): the moment a 4.3.2+ ' +
        'lands, `npm update deepmerge` resolves inside the existing ^4.3.1 declaration — ' +
        'then REMOVE this entry, its justification, and the gcqx fixtures in ' +
        'test/audit-gate.test.mjs. Re-verify advisory status by 2027-01-03: ' +
        'https://github.com/advisories/GHSA-gcqx-w48m-w2h4',
    },
  ],
  [
    'GHSA-mrhx-c7xc-m3w5',
    {
      package: 'zod',
      justification:
        'dev-chain-only (pa11y-ci -> pa11y -> puppeteer -> chromium-bidi 17.0.2 -> zod ' +
        '^3.24.1; the accessibility harness drives a LOCAL Chrome and zod parses internal ' +
        'BiDi protocol messages — nothing external reaches the parser and nothing shipped ' +
        'to users); a patched release EXISTS (4.6.6) but is UNREACHABLE at two axes: ' +
        "the fix is CROSS-MAJOR from the parent's ^3.24.1 declaration and zod's newest " +
        'stable 3.x release is 3.25.76 — exactly what is installed, no 3.x backport was ' +
        'ever published (registry version list verified 2026-10-29); and the puppeteer ' +
        "chain is deliberately pinned by this repo's own overrides " +
        '("puppeteer": "25.8.0", "puppeteer-core": "25.8.0") — the S321 cure (34c99e33) ' +
        'that dropped the permanently-unfixed extract-zip advisory (GHSA-jmr9-qjv8-65gv) ' +
        'in favour of @puppeteer/browsers 3.2.1 modern-tar. Moving the chain requires ' +
        're-auditing that cure, and S430 discipline ("overrides only when a parent range ' +
        'blocks resolution, never majors", deps-audit-floors.test.mjs header) rejects ' +
        'forcing a major across an unaudited API boundary for a memory-exhaustion DoS in ' +
        'a code path that parses its own harness traffic. UPSTREAM WATCH (the removal ' +
        'plan): the newest chromium-bidi (159.0.8130-0, verified 2026-10-29) already ' +
        'declares zod ^4.6.5, whose range resolves past 4.6.6 — once a puppeteer release ' +
        'pins a zod-^4.x chromium-bidi while keeping the S321 extract-zip-free ' +
        '@puppeteer/browsers line, raise the overrides accordingly (verify extract-zip ' +
        'stays gone), and REMOVE this entry, its justification, and the mrhx fixtures in ' +
        'test/audit-gate.test.mjs. Re-verify advisory status by 2027-01-03: ' +
        'https://github.com/advisories/GHSA-mrhx-c7xc-m3w5',
    },
  ],
  // ── Fourth drift batch (2026-12-10/11, runs 48659975347/48659975355 at fe36f7f98) ──
  // The node-tar 8.0 hardening batch — 22 ids, one chain, one removal ritual.
  [
    'GHSA-25mm-r35j-6hgm',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a failed-entry UnpackSync extraction ' +
        'that never completes (PEND/UNPEND imbalance)) only fires when node-tar ' +
        'EXTRACTS an attacker-crafted archive while every extraction in this repo ' +
        'consumes official nodejs.org/npm-registry tarballs over HTTPS with pinned ' +
        'hosts); a patched release EXISTS (8.0.0, one of the 22-advisory node-tar ' +
        'hardening batch published 2026-12-01/02, none withdrawn as of 2026-12-11) but ' +
        'is UNREACHABLE: the advisory range >=7.5.22 <8.0.0 covers every 7.x release, ' +
        'tar 7.5.24 is the TOP of the 7.x line ever published (registry version lists ' +
        'verified 2026-12-11 — no backport was issued for any id in the batch), and the ' +
        'patched line is the 8.x major; the first parent release that could consume it ' +
        'is node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 — itself the newest release — ' +
        'pins node-gyp ^11.2.0, so no upstream path reaches 8.x at any depth; cacache ' +
        '21.0.2 drops the tar dependency outright but only behind make-fetch-happen 16 ' +
        '(also cross-major). A cross-major override to tar ^8 under the ^7.4.3 ' +
        'declarations was REJECTED: S430 discipline ("overrides only when a parent ' +
        'range blocks resolution, never majors", deps-audit-floors.test.mjs header) ' +
        'bars forcing node-tar 8\'s changed extraction semantics onto node-gyp ' +
        '11/cacache 19 for an install-time code path that never handles hostile ' +
        'archives. UPSTREAM WATCH (the removal plan): once ttf2woff2 moves to a ' +
        'node-gyp line that can take tar ^8 (or npm\'s own stack replaces the ' +
        'make-fetch-happen/cacache tar users), `npm update` clears every id in this ' +
        'family and ALL 22 tar entries — their justifications and their fixtures in ' +
        'test/audit-gate.test.mjs — leave together in one reviewed prune, no partial ' +
        'removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-25mm-r35j-6hgm',
    },
  ],
  [
    'GHSA-343g-5v7x-x325',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (an uncapped linkpath driving quadratic ' +
        'async path-reservation (getDirs) into an uncatchable OOM) only fires when ' +
        'node-tar EXTRACTS an attacker-crafted archive while every extraction in this ' +
        'repo consumes official nodejs.org/npm-registry tarballs over HTTPS with pinned ' +
        'hosts); a patched release EXISTS (8.0.0, one of the 22-advisory node-tar ' +
        'hardening batch published 2026-12-01/02, none withdrawn as of 2026-12-11) but ' +
        'is UNREACHABLE: the advisory range <8.0.0 covers every 7.x release, tar 7.5.24 ' +
        'is the TOP of the 7.x line ever published (registry version lists verified ' +
        '2026-12-11 — no backport was issued for any id in the batch), and the patched ' +
        'line is the 8.x major; the first parent release that could consume it is ' +
        'node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 — itself the newest release — ' +
        'pins node-gyp ^11.2.0, so no upstream path reaches 8.x at any depth; cacache ' +
        '21.0.2 drops the tar dependency outright but only behind make-fetch-happen 16 ' +
        '(also cross-major). A cross-major override to tar ^8 under the ^7.4.3 ' +
        'declarations was REJECTED: S430 discipline ("overrides only when a parent ' +
        'range blocks resolution, never majors", deps-audit-floors.test.mjs header) ' +
        'bars forcing node-tar 8\'s changed extraction semantics onto node-gyp ' +
        '11/cacache 19 for an install-time code path that never handles hostile ' +
        'archives. UPSTREAM WATCH (the removal plan): once ttf2woff2 moves to a ' +
        'node-gyp line that can take tar ^8 (or npm\'s own stack replaces the ' +
        'make-fetch-happen/cacache tar users), `npm update` clears every id in this ' +
        'family and ALL 22 tar entries — their justifications and their fixtures in ' +
        'test/audit-gate.test.mjs — leave together in one reviewed prune, no partial ' +
        'removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-343g-5v7x-x325',
    },
  ],
  [
    'GHSA-3wwj-8j6r-q339',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a symlink-containment bypass through ' +
        'chained symlinks letting tar.x() create links outside the extraction dir) only ' +
        'fires when node-tar EXTRACTS an attacker-crafted archive while every ' +
        'extraction in this repo consumes official nodejs.org/npm-registry tarballs ' +
        'over HTTPS with pinned hosts); a patched release EXISTS (8.0.0, one of the ' +
        '22-advisory node-tar hardening batch published 2026-12-01/02, none withdrawn ' +
        'as of 2026-12-11) but is UNREACHABLE: the advisory range >=7.5.5 <8.0.0 covers ' +
        'every 7.x release, tar 7.5.24 is the TOP of the 7.x line ever published ' +
        '(registry version lists verified 2026-12-11 — no backport was issued for any ' +
        'id in the batch), and the patched line is the 8.x major; the first parent ' +
        'release that could consume it is node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 ' +
        '— itself the newest release — pins node-gyp ^11.2.0, so no upstream path ' +
        'reaches 8.x at any depth; cacache 21.0.2 drops the tar dependency outright but ' +
        'only behind make-fetch-happen 16 (also cross-major). A cross-major override to ' +
        'tar ^8 under the ^7.4.3 declarations was REJECTED: S430 discipline ("overrides ' +
        'only when a parent range blocks resolution, never majors", ' +
        'deps-audit-floors.test.mjs header) bars forcing node-tar 8\'s changed ' +
        'extraction semantics onto node-gyp 11/cacache 19 for an install-time code path ' +
        'that never handles hostile archives. UPSTREAM WATCH (the removal plan): once ' +
        'ttf2woff2 moves to a node-gyp line that can take tar ^8 (or npm\'s own stack ' +
        'replaces the make-fetch-happen/cacache tar users), `npm update` clears every ' +
        'id in this family and ALL 22 tar entries — their justifications and their ' +
        'fixtures in test/audit-gate.test.mjs — leave together in one reviewed prune, ' +
        'no partial removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-3wwj-8j6r-q339',
    },
  ],
  [
    'GHSA-4pf9-5fpx-xmr6',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a symlink target escaping the extraction ' +
        'dir through an in-archive symlink chain) only fires when node-tar EXTRACTS an ' +
        'attacker-crafted archive while every extraction in this repo consumes official ' +
        'nodejs.org/npm-registry tarballs over HTTPS with pinned hosts); a patched ' +
        'release EXISTS (8.0.0, one of the 22-advisory node-tar hardening batch ' +
        'published 2026-12-01/02, none withdrawn as of 2026-12-11) but is UNREACHABLE: ' +
        'the advisory range >=7.5.5 <8.0.0 covers every 7.x release, tar 7.5.24 is the ' +
        'TOP of the 7.x line ever published (registry version lists verified 2026-12-11 ' +
        '— no backport was issued for any id in the batch), and the patched line is the ' +
        '8.x major; the first parent release that could consume it is node-gyp 13.2.0 ' +
        '(tar ^8.0.2) while ttf2woff2 — itself the newest release — pins node-gyp ' +
        '^11.2.0, so no upstream path reaches 8.x at any depth; cacache 21.0.2 drops ' +
        'the tar dependency outright but only behind make-fetch-happen 16 (also ' +
        'cross-major). A cross-major override to tar ^8 under the ^7.4.3 declarations ' +
        'was REJECTED: S430 discipline ("overrides only when a parent range blocks ' +
        'resolution, never majors", deps-audit-floors.test.mjs header) bars forcing ' +
        'node-tar 8\'s changed extraction semantics onto node-gyp 11/cacache 19 for an ' +
        'install-time code path that never handles hostile archives. UPSTREAM WATCH ' +
        '(the removal plan): once ttf2woff2 moves to a node-gyp line that can take tar ' +
        '^8 (or npm\'s own stack replaces the make-fetch-happen/cacache tar users), `npm ' +
        'update` clears every id in this family and ALL 22 tar entries — their ' +
        'justifications and their fixtures in test/audit-gate.test.mjs — leave together ' +
        'in one reviewed prune, no partial removal. Re-verify advisory status by ' +
        '2027-03-11: ' +
        'https://github.com/advisories/GHSA-4pf9-5fpx-xmr6',
    },
  ],
  [
    'GHSA-5qxq-cgm8-6j7r',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a deep symlink linkpath reaching ' +
        'quadratic getDirs heap-exhaustion during async extraction) only fires when ' +
        'node-tar EXTRACTS an attacker-crafted archive while every extraction in this ' +
        'repo consumes official nodejs.org/npm-registry tarballs over HTTPS with pinned ' +
        'hosts); a patched release EXISTS (8.0.0, one of the 22-advisory node-tar ' +
        'hardening batch published 2026-12-01/02, none withdrawn as of 2026-12-11) but ' +
        'is UNREACHABLE: the advisory range <8.0.0 covers every 7.x release, tar 7.5.24 ' +
        'is the TOP of the 7.x line ever published (registry version lists verified ' +
        '2026-12-11 — no backport was issued for any id in the batch), and the patched ' +
        'line is the 8.x major; the first parent release that could consume it is ' +
        'node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 — itself the newest release — ' +
        'pins node-gyp ^11.2.0, so no upstream path reaches 8.x at any depth; cacache ' +
        '21.0.2 drops the tar dependency outright but only behind make-fetch-happen 16 ' +
        '(also cross-major). A cross-major override to tar ^8 under the ^7.4.3 ' +
        'declarations was REJECTED: S430 discipline ("overrides only when a parent ' +
        'range blocks resolution, never majors", deps-audit-floors.test.mjs header) ' +
        'bars forcing node-tar 8\'s changed extraction semantics onto node-gyp ' +
        '11/cacache 19 for an install-time code path that never handles hostile ' +
        'archives. UPSTREAM WATCH (the removal plan): once ttf2woff2 moves to a ' +
        'node-gyp line that can take tar ^8 (or npm\'s own stack replaces the ' +
        'make-fetch-happen/cacache tar users), `npm update` clears every id in this ' +
        'family and ALL 22 tar entries — their justifications and their fixtures in ' +
        'test/audit-gate.test.mjs — leave together in one reviewed prune, no partial ' +
        'removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-5qxq-cgm8-6j7r',
    },
  ],
  [
    'GHSA-6wwr-g865-f46r',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a nested symlink target escaping the ' +
        'node-tar extraction root) only fires when node-tar EXTRACTS an ' +
        'attacker-crafted archive while every extraction in this repo consumes official ' +
        'nodejs.org/npm-registry tarballs over HTTPS with pinned hosts); a patched ' +
        'release EXISTS (8.0.0, one of the 22-advisory node-tar hardening batch ' +
        'published 2026-12-01/02, none withdrawn as of 2026-12-11) but is UNREACHABLE: ' +
        'the advisory range >=7.5.22 <8.0.0 covers every 7.x release, tar 7.5.24 is the ' +
        'TOP of the 7.x line ever published (registry version lists verified 2026-12-11 ' +
        '— no backport was issued for any id in the batch), and the patched line is the ' +
        '8.x major; the first parent release that could consume it is node-gyp 13.2.0 ' +
        '(tar ^8.0.2) while ttf2woff2 — itself the newest release — pins node-gyp ' +
        '^11.2.0, so no upstream path reaches 8.x at any depth; cacache 21.0.2 drops ' +
        'the tar dependency outright but only behind make-fetch-happen 16 (also ' +
        'cross-major). A cross-major override to tar ^8 under the ^7.4.3 declarations ' +
        'was REJECTED: S430 discipline ("overrides only when a parent range blocks ' +
        'resolution, never majors", deps-audit-floors.test.mjs header) bars forcing ' +
        'node-tar 8\'s changed extraction semantics onto node-gyp 11/cacache 19 for an ' +
        'install-time code path that never handles hostile archives. UPSTREAM WATCH ' +
        '(the removal plan): once ttf2woff2 moves to a node-gyp line that can take tar ' +
        '^8 (or npm\'s own stack replaces the make-fetch-happen/cacache tar users), `npm ' +
        'update` clears every id in this family and ALL 22 tar entries — their ' +
        'justifications and their fixtures in test/audit-gate.test.mjs — leave together ' +
        'in one reviewed prune, no partial removal. Re-verify advisory status by ' +
        '2027-03-11: ' +
        'https://github.com/advisories/GHSA-6wwr-g865-f46r',
    },
  ],
  [
    'GHSA-72fp-85cc-g945',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (an uncaught-exception process crash on a ' +
        '4-byte zstd magic header when the runtime lacks native zstd) only fires when ' +
        'node-tar EXTRACTS an attacker-crafted archive while every extraction in this ' +
        'repo consumes official nodejs.org/npm-registry tarballs over HTTPS with pinned ' +
        'hosts); a patched release EXISTS (8.0.0, one of the 22-advisory node-tar ' +
        'hardening batch published 2026-12-01/02, none withdrawn as of 2026-12-11) but ' +
        'is UNREACHABLE: the advisory range >=7.5.22 <8.0.0 covers every 7.x release, ' +
        'tar 7.5.24 is the TOP of the 7.x line ever published (registry version lists ' +
        'verified 2026-12-11 — no backport was issued for any id in the batch), and the ' +
        'patched line is the 8.x major; the first parent release that could consume it ' +
        'is node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 — itself the newest release — ' +
        'pins node-gyp ^11.2.0, so no upstream path reaches 8.x at any depth; cacache ' +
        '21.0.2 drops the tar dependency outright but only behind make-fetch-happen 16 ' +
        '(also cross-major). A cross-major override to tar ^8 under the ^7.4.3 ' +
        'declarations was REJECTED: S430 discipline ("overrides only when a parent ' +
        'range blocks resolution, never majors", deps-audit-floors.test.mjs header) ' +
        'bars forcing node-tar 8\'s changed extraction semantics onto node-gyp ' +
        '11/cacache 19 for an install-time code path that never handles hostile ' +
        'archives. UPSTREAM WATCH (the removal plan): once ttf2woff2 moves to a ' +
        'node-gyp line that can take tar ^8 (or npm\'s own stack replaces the ' +
        'make-fetch-happen/cacache tar users), `npm update` clears every id in this ' +
        'family and ALL 22 tar entries — their justifications and their fixtures in ' +
        'test/audit-gate.test.mjs — leave together in one reviewed prune, no partial ' +
        'removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-72fp-85cc-g945',
    },
  ],
  [
    'GHSA-7c32-79xj-j3jp',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a small archive exhausting memory or CPU ' +
        'through path-reservation bookkeeping) only fires when node-tar EXTRACTS an ' +
        'attacker-crafted archive while every extraction in this repo consumes official ' +
        'nodejs.org/npm-registry tarballs over HTTPS with pinned hosts); a patched ' +
        'release EXISTS (8.0.2, one of the 22-advisory node-tar hardening batch ' +
        'published 2026-12-01/02, none withdrawn as of 2026-12-11) but is UNREACHABLE: ' +
        'the advisory range <8.0.2 covers every 7.x release, tar 7.5.24 is the TOP of ' +
        'the 7.x line ever published (registry version lists verified 2026-12-11 — no ' +
        'backport was issued for any id in the batch), and the patched line is the 8.x ' +
        'major; the first parent release that could consume it is node-gyp 13.2.0 (tar ' +
        '^8.0.2) while ttf2woff2 — itself the newest release — pins node-gyp ^11.2.0, ' +
        'so no upstream path reaches 8.x at any depth; cacache 21.0.2 drops the tar ' +
        'dependency outright but only behind make-fetch-happen 16 (also cross-major). A ' +
        'cross-major override to tar ^8 under the ^7.4.3 declarations was REJECTED: ' +
        'S430 discipline ("overrides only when a parent range blocks resolution, never ' +
        'majors", deps-audit-floors.test.mjs header) bars forcing node-tar 8\'s changed ' +
        'extraction semantics onto node-gyp 11/cacache 19 for an install-time code path ' +
        'that never handles hostile archives. UPSTREAM WATCH (the removal plan): once ' +
        'ttf2woff2 moves to a node-gyp line that can take tar ^8 (or npm\'s own stack ' +
        'replaces the make-fetch-happen/cacache tar users), `npm update` clears every ' +
        'id in this family and ALL 22 tar entries — their justifications and their ' +
        'fixtures in test/audit-gate.test.mjs — leave together in one reviewed prune, ' +
        'no partial removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-7c32-79xj-j3jp',
    },
  ],
  [
    'GHSA-9239-v992-p74f',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (an unbounded memory allocation bypassing ' +
        'maxDecompressionRatio (DoS)) only fires when node-tar EXTRACTS an ' +
        'attacker-crafted archive while every extraction in this repo consumes official ' +
        'nodejs.org/npm-registry tarballs over HTTPS with pinned hosts); a patched ' +
        'release EXISTS (8.0.0, one of the 22-advisory node-tar hardening batch ' +
        'published 2026-12-01/02, none withdrawn as of 2026-12-11) but is UNREACHABLE: ' +
        'the advisory range <8.0.0 covers every 7.x release, tar 7.5.24 is the TOP of ' +
        'the 7.x line ever published (registry version lists verified 2026-12-11 — no ' +
        'backport was issued for any id in the batch), and the patched line is the 8.x ' +
        'major; the first parent release that could consume it is node-gyp 13.2.0 (tar ' +
        '^8.0.2) while ttf2woff2 — itself the newest release — pins node-gyp ^11.2.0, ' +
        'so no upstream path reaches 8.x at any depth; cacache 21.0.2 drops the tar ' +
        'dependency outright but only behind make-fetch-happen 16 (also cross-major). A ' +
        'cross-major override to tar ^8 under the ^7.4.3 declarations was REJECTED: ' +
        'S430 discipline ("overrides only when a parent range blocks resolution, never ' +
        'majors", deps-audit-floors.test.mjs header) bars forcing node-tar 8\'s changed ' +
        'extraction semantics onto node-gyp 11/cacache 19 for an install-time code path ' +
        'that never handles hostile archives. UPSTREAM WATCH (the removal plan): once ' +
        'ttf2woff2 moves to a node-gyp line that can take tar ^8 (or npm\'s own stack ' +
        'replaces the make-fetch-happen/cacache tar users), `npm update` clears every ' +
        'id in this family and ALL 22 tar entries — their justifications and their ' +
        'fixtures in test/audit-gate.test.mjs — leave together in one reviewed prune, ' +
        'no partial removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-9239-v992-p74f',
    },
  ],
  [
    'GHSA-98v3-7xjr-fg83',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a permanent async-extraction deadlock ' +
        'when an entry linkpath is a hierarchical relative of its own path) only fires ' +
        'when node-tar EXTRACTS an attacker-crafted archive while every extraction in ' +
        'this repo consumes official nodejs.org/npm-registry tarballs over HTTPS with ' +
        'pinned hosts); a patched release EXISTS (8.0.0, one of the 22-advisory ' +
        'node-tar hardening batch published 2026-12-01/02, none withdrawn as of ' +
        '2026-12-11) but is UNREACHABLE: the advisory range >=7.5.22 <8.0.0 covers ' +
        'every 7.x release, tar 7.5.24 is the TOP of the 7.x line ever published ' +
        '(registry version lists verified 2026-12-11 — no backport was issued for any ' +
        'id in the batch), and the patched line is the 8.x major; the first parent ' +
        'release that could consume it is node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 ' +
        '— itself the newest release — pins node-gyp ^11.2.0, so no upstream path ' +
        'reaches 8.x at any depth; cacache 21.0.2 drops the tar dependency outright but ' +
        'only behind make-fetch-happen 16 (also cross-major). A cross-major override to ' +
        'tar ^8 under the ^7.4.3 declarations was REJECTED: S430 discipline ("overrides ' +
        'only when a parent range blocks resolution, never majors", ' +
        'deps-audit-floors.test.mjs header) bars forcing node-tar 8\'s changed ' +
        'extraction semantics onto node-gyp 11/cacache 19 for an install-time code path ' +
        'that never handles hostile archives. UPSTREAM WATCH (the removal plan): once ' +
        'ttf2woff2 moves to a node-gyp line that can take tar ^8 (or npm\'s own stack ' +
        'replaces the make-fetch-happen/cacache tar users), `npm update` clears every ' +
        'id in this family and ALL 22 tar entries — their justifications and their ' +
        'fixtures in test/audit-gate.test.mjs — leave together in one reviewed prune, ' +
        'no partial removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-98v3-7xjr-fg83',
    },
  ],
  [
    'GHSA-9hmx-4f52-v64x',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (in-ratio decompression buffered without ' +
        'backpressure plus zero-size entries queuing without bound) only fires when ' +
        'node-tar EXTRACTS an attacker-crafted archive while every extraction in this ' +
        'repo consumes official nodejs.org/npm-registry tarballs over HTTPS with pinned ' +
        'hosts); a patched release EXISTS (8.0.0, one of the 22-advisory node-tar ' +
        'hardening batch published 2026-12-01/02, none withdrawn as of 2026-12-11) but ' +
        'is UNREACHABLE: the advisory range <8.0.0 covers every 7.x release, tar 7.5.24 ' +
        'is the TOP of the 7.x line ever published (registry version lists verified ' +
        '2026-12-11 — no backport was issued for any id in the batch), and the patched ' +
        'line is the 8.x major; the first parent release that could consume it is ' +
        'node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 — itself the newest release — ' +
        'pins node-gyp ^11.2.0, so no upstream path reaches 8.x at any depth; cacache ' +
        '21.0.2 drops the tar dependency outright but only behind make-fetch-happen 16 ' +
        '(also cross-major). A cross-major override to tar ^8 under the ^7.4.3 ' +
        'declarations was REJECTED: S430 discipline ("overrides only when a parent ' +
        'range blocks resolution, never majors", deps-audit-floors.test.mjs header) ' +
        'bars forcing node-tar 8\'s changed extraction semantics onto node-gyp ' +
        '11/cacache 19 for an install-time code path that never handles hostile ' +
        'archives. UPSTREAM WATCH (the removal plan): once ttf2woff2 moves to a ' +
        'node-gyp line that can take tar ^8 (or npm\'s own stack replaces the ' +
        'make-fetch-happen/cacache tar users), `npm update` clears every id in this ' +
        'family and ALL 22 tar entries — their justifications and their fixtures in ' +
        'test/audit-gate.test.mjs — leave together in one reviewed prune, no partial ' +
        'removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-9hmx-4f52-v64x',
    },
  ],
  [
    'GHSA-ffhw-4r4q-5cwv',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a global PAX extended header injecting ' +
        'an attacker-controlled linkpath past strict-mode validation) only fires when ' +
        'node-tar EXTRACTS an attacker-crafted archive while every extraction in this ' +
        'repo consumes official nodejs.org/npm-registry tarballs over HTTPS with pinned ' +
        'hosts); a patched release EXISTS (8.0.0, one of the 22-advisory node-tar ' +
        'hardening batch published 2026-12-01/02, none withdrawn as of 2026-12-11) but ' +
        'is UNREACHABLE: the advisory range <8.0.0 covers every 7.x release, tar 7.5.24 ' +
        'is the TOP of the 7.x line ever published (registry version lists verified ' +
        '2026-12-11 — no backport was issued for any id in the batch), and the patched ' +
        'line is the 8.x major; the first parent release that could consume it is ' +
        'node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 — itself the newest release — ' +
        'pins node-gyp ^11.2.0, so no upstream path reaches 8.x at any depth; cacache ' +
        '21.0.2 drops the tar dependency outright but only behind make-fetch-happen 16 ' +
        '(also cross-major). A cross-major override to tar ^8 under the ^7.4.3 ' +
        'declarations was REJECTED: S430 discipline ("overrides only when a parent ' +
        'range blocks resolution, never majors", deps-audit-floors.test.mjs header) ' +
        'bars forcing node-tar 8\'s changed extraction semantics onto node-gyp ' +
        '11/cacache 19 for an install-time code path that never handles hostile ' +
        'archives. UPSTREAM WATCH (the removal plan): once ttf2woff2 moves to a ' +
        'node-gyp line that can take tar ^8 (or npm\'s own stack replaces the ' +
        'make-fetch-happen/cacache tar users), `npm update` clears every id in this ' +
        'family and ALL 22 tar entries — their justifications and their fixtures in ' +
        'test/audit-gate.test.mjs — leave together in one reviewed prune, no partial ' +
        'removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-ffhw-4r4q-5cwv',
    },
  ],
  [
    'GHSA-gvrf-jx37-rjv5',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a lexical linkpath escape check letting ' +
        '".." after an in-archive symlink create links outside the extraction dir) only ' +
        'fires when node-tar EXTRACTS an attacker-crafted archive while every ' +
        'extraction in this repo consumes official nodejs.org/npm-registry tarballs ' +
        'over HTTPS with pinned hosts); a patched release EXISTS (8.0.0, one of the ' +
        '22-advisory node-tar hardening batch published 2026-12-01/02, none withdrawn ' +
        'as of 2026-12-11) but is UNREACHABLE: the advisory range <8.0.0 covers every ' +
        '7.x release, tar 7.5.24 is the TOP of the 7.x line ever published (registry ' +
        'version lists verified 2026-12-11 — no backport was issued for any id in the ' +
        'batch), and the patched line is the 8.x major; the first parent release that ' +
        'could consume it is node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 — itself the ' +
        'newest release — pins node-gyp ^11.2.0, so no upstream path reaches 8.x at any ' +
        'depth; cacache 21.0.2 drops the tar dependency outright but only behind ' +
        'make-fetch-happen 16 (also cross-major). A cross-major override to tar ^8 ' +
        'under the ^7.4.3 declarations was REJECTED: S430 discipline ("overrides only ' +
        'when a parent range blocks resolution, never majors", ' +
        'deps-audit-floors.test.mjs header) bars forcing node-tar 8\'s changed ' +
        'extraction semantics onto node-gyp 11/cacache 19 for an install-time code path ' +
        'that never handles hostile archives. UPSTREAM WATCH (the removal plan): once ' +
        'ttf2woff2 moves to a node-gyp line that can take tar ^8 (or npm\'s own stack ' +
        'replaces the make-fetch-happen/cacache tar users), `npm update` clears every ' +
        'id in this family and ALL 22 tar entries — their justifications and their ' +
        'fixtures in test/audit-gate.test.mjs — leave together in one reviewed prune, ' +
        'no partial removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-gvrf-jx37-rjv5',
    },
  ],
  [
    'GHSA-hqgx-p3r3-2cfg',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a SymbolicLink extraction escape on ' +
        'non-Windows hosts via a backslash separator differential) only fires when ' +
        'node-tar EXTRACTS an attacker-crafted archive while every extraction in this ' +
        'repo consumes official nodejs.org/npm-registry tarballs over HTTPS with pinned ' +
        'hosts); a patched release EXISTS (8.0.0, one of the 22-advisory node-tar ' +
        'hardening batch published 2026-12-01/02, none withdrawn as of 2026-12-11) but ' +
        'is UNREACHABLE: the advisory range <8.0.0 covers every 7.x release, tar 7.5.24 ' +
        'is the TOP of the 7.x line ever published (registry version lists verified ' +
        '2026-12-11 — no backport was issued for any id in the batch), and the patched ' +
        'line is the 8.x major; the first parent release that could consume it is ' +
        'node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 — itself the newest release — ' +
        'pins node-gyp ^11.2.0, so no upstream path reaches 8.x at any depth; cacache ' +
        '21.0.2 drops the tar dependency outright but only behind make-fetch-happen 16 ' +
        '(also cross-major). A cross-major override to tar ^8 under the ^7.4.3 ' +
        'declarations was REJECTED: S430 discipline ("overrides only when a parent ' +
        'range blocks resolution, never majors", deps-audit-floors.test.mjs header) ' +
        'bars forcing node-tar 8\'s changed extraction semantics onto node-gyp ' +
        '11/cacache 19 for an install-time code path that never handles hostile ' +
        'archives. UPSTREAM WATCH (the removal plan): once ttf2woff2 moves to a ' +
        'node-gyp line that can take tar ^8 (or npm\'s own stack replaces the ' +
        'make-fetch-happen/cacache tar users), `npm update` clears every id in this ' +
        'family and ALL 22 tar entries — their justifications and their fixtures in ' +
        'test/audit-gate.test.mjs — leave together in one reviewed prune, no partial ' +
        'removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-hqgx-p3r3-2cfg',
    },
  ],
  [
    'GHSA-jmj2-9c5q-vw73',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a symlink linkpath containment bypass ' +
        'through entry paths ending in "/.") only fires when node-tar EXTRACTS an ' +
        'attacker-crafted archive while every extraction in this repo consumes official ' +
        'nodejs.org/npm-registry tarballs over HTTPS with pinned hosts); a patched ' +
        'release EXISTS (8.0.0, one of the 22-advisory node-tar hardening batch ' +
        'published 2026-12-01/02, none withdrawn as of 2026-12-11) but is UNREACHABLE: ' +
        'the advisory range >=7.5.5 <8.0.0 covers every 7.x release, tar 7.5.24 is the ' +
        'TOP of the 7.x line ever published (registry version lists verified 2026-12-11 ' +
        '— no backport was issued for any id in the batch), and the patched line is the ' +
        '8.x major; the first parent release that could consume it is node-gyp 13.2.0 ' +
        '(tar ^8.0.2) while ttf2woff2 — itself the newest release — pins node-gyp ' +
        '^11.2.0, so no upstream path reaches 8.x at any depth; cacache 21.0.2 drops ' +
        'the tar dependency outright but only behind make-fetch-happen 16 (also ' +
        'cross-major). A cross-major override to tar ^8 under the ^7.4.3 declarations ' +
        'was REJECTED: S430 discipline ("overrides only when a parent range blocks ' +
        'resolution, never majors", deps-audit-floors.test.mjs header) bars forcing ' +
        'node-tar 8\'s changed extraction semantics onto node-gyp 11/cacache 19 for an ' +
        'install-time code path that never handles hostile archives. UPSTREAM WATCH ' +
        '(the removal plan): once ttf2woff2 moves to a node-gyp line that can take tar ' +
        '^8 (or npm\'s own stack replaces the make-fetch-happen/cacache tar users), `npm ' +
        'update` clears every id in this family and ALL 22 tar entries — their ' +
        'justifications and their fixtures in test/audit-gate.test.mjs — leave together ' +
        'in one reviewed prune, no partial removal. Re-verify advisory status by ' +
        '2027-03-11: ' +
        'https://github.com/advisories/GHSA-jmj2-9c5q-vw73',
    },
  ],
  [
    'GHSA-mhqm-9wj8-w7r4',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a symlink containment bypass through ' +
        'nested symlink plus ".." against the lexical linkpath check) only fires when ' +
        'node-tar EXTRACTS an attacker-crafted archive while every extraction in this ' +
        'repo consumes official nodejs.org/npm-registry tarballs over HTTPS with pinned ' +
        'hosts); a patched release EXISTS (8.0.0, one of the 22-advisory node-tar ' +
        'hardening batch published 2026-12-01/02, none withdrawn as of 2026-12-11) but ' +
        'is UNREACHABLE: the advisory range <8.0.0 covers every 7.x release, tar 7.5.24 ' +
        'is the TOP of the 7.x line ever published (registry version lists verified ' +
        '2026-12-11 — no backport was issued for any id in the batch), and the patched ' +
        'line is the 8.x major; the first parent release that could consume it is ' +
        'node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 — itself the newest release — ' +
        'pins node-gyp ^11.2.0, so no upstream path reaches 8.x at any depth; cacache ' +
        '21.0.2 drops the tar dependency outright but only behind make-fetch-happen 16 ' +
        '(also cross-major). A cross-major override to tar ^8 under the ^7.4.3 ' +
        'declarations was REJECTED: S430 discipline ("overrides only when a parent ' +
        'range blocks resolution, never majors", deps-audit-floors.test.mjs header) ' +
        'bars forcing node-tar 8\'s changed extraction semantics onto node-gyp ' +
        '11/cacache 19 for an install-time code path that never handles hostile ' +
        'archives. UPSTREAM WATCH (the removal plan): once ttf2woff2 moves to a ' +
        'node-gyp line that can take tar ^8 (or npm\'s own stack replaces the ' +
        'make-fetch-happen/cacache tar users), `npm update` clears every id in this ' +
        'family and ALL 22 tar entries — their justifications and their fixtures in ' +
        'test/audit-gate.test.mjs — leave together in one reviewed prune, no partial ' +
        'removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-mhqm-9wj8-w7r4',
    },
  ],
  [
    'GHSA-mpg7-vg3p-wc3m',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (newline injection in PAX extended-header ' +
        'records forging entry attributes (path overwrite, npm postinstall RCE vector ' +
        'on Windows)) only fires when node-tar EXTRACTS an attacker-crafted archive ' +
        'while every extraction in this repo consumes official nodejs.org/npm-registry ' +
        'tarballs over HTTPS with pinned hosts); a patched release EXISTS (8.0.0, one ' +
        'of the 22-advisory node-tar hardening batch published 2026-12-01/02, none ' +
        'withdrawn as of 2026-12-11) but is UNREACHABLE: the advisory range <8.0.0 ' +
        'covers every 7.x release, tar 7.5.24 is the TOP of the 7.x line ever published ' +
        '(registry version lists verified 2026-12-11 — no backport was issued for any ' +
        'id in the batch), and the patched line is the 8.x major; the first parent ' +
        'release that could consume it is node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 ' +
        '— itself the newest release — pins node-gyp ^11.2.0, so no upstream path ' +
        'reaches 8.x at any depth; cacache 21.0.2 drops the tar dependency outright but ' +
        'only behind make-fetch-happen 16 (also cross-major). A cross-major override to ' +
        'tar ^8 under the ^7.4.3 declarations was REJECTED: S430 discipline ("overrides ' +
        'only when a parent range blocks resolution, never majors", ' +
        'deps-audit-floors.test.mjs header) bars forcing node-tar 8\'s changed ' +
        'extraction semantics onto node-gyp 11/cacache 19 for an install-time code path ' +
        'that never handles hostile archives. UPSTREAM WATCH (the removal plan): once ' +
        'ttf2woff2 moves to a node-gyp line that can take tar ^8 (or npm\'s own stack ' +
        'replaces the make-fetch-happen/cacache tar users), `npm update` clears every ' +
        'id in this family and ALL 22 tar entries — their justifications and their ' +
        'fixtures in test/audit-gate.test.mjs — leave together in one reviewed prune, ' +
        'no partial removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-mpg7-vg3p-wc3m',
    },
  ],
  [
    'GHSA-p96f-8xj2-g85p',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (a ReadEntry pending-PAX-size ' +
        'reapplication smuggling metadata into file bodies) only fires when node-tar ' +
        'EXTRACTS an attacker-crafted archive while every extraction in this repo ' +
        'consumes official nodejs.org/npm-registry tarballs over HTTPS with pinned ' +
        'hosts); a patched release EXISTS (8.0.0, one of the 22-advisory node-tar ' +
        'hardening batch published 2026-12-01/02, none withdrawn as of 2026-12-11) but ' +
        'is UNREACHABLE: the advisory range >=7.0.0 <8.0.0 covers every 7.x release, ' +
        'tar 7.5.24 is the TOP of the 7.x line ever published (registry version lists ' +
        'verified 2026-12-11 — no backport was issued for any id in the batch), and the ' +
        'patched line is the 8.x major; the first parent release that could consume it ' +
        'is node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 — itself the newest release — ' +
        'pins node-gyp ^11.2.0, so no upstream path reaches 8.x at any depth; cacache ' +
        '21.0.2 drops the tar dependency outright but only behind make-fetch-happen 16 ' +
        '(also cross-major). A cross-major override to tar ^8 under the ^7.4.3 ' +
        'declarations was REJECTED: S430 discipline ("overrides only when a parent ' +
        'range blocks resolution, never majors", deps-audit-floors.test.mjs header) ' +
        'bars forcing node-tar 8\'s changed extraction semantics onto node-gyp ' +
        '11/cacache 19 for an install-time code path that never handles hostile ' +
        'archives. UPSTREAM WATCH (the removal plan): once ttf2woff2 moves to a ' +
        'node-gyp line that can take tar ^8 (or npm\'s own stack replaces the ' +
        'make-fetch-happen/cacache tar users), `npm update` clears every id in this ' +
        'family and ALL 22 tar entries — their justifications and their fixtures in ' +
        'test/audit-gate.test.mjs — leave together in one reviewed prune, no partial ' +
        'removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-p96f-8xj2-g85p',
    },
  ],
  [
    'GHSA-qv2w-fc3h-pm27',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (an archive framing differential from PAX ' +
        'size applied to GNU/PAX meta entries) only fires when node-tar EXTRACTS an ' +
        'attacker-crafted archive while every extraction in this repo consumes official ' +
        'nodejs.org/npm-registry tarballs over HTTPS with pinned hosts); a patched ' +
        'release EXISTS (8.0.0, one of the 22-advisory node-tar hardening batch ' +
        'published 2026-12-01/02, none withdrawn as of 2026-12-11) but is UNREACHABLE: ' +
        'the advisory range <8.0.0 covers every 7.x release, tar 7.5.24 is the TOP of ' +
        'the 7.x line ever published (registry version lists verified 2026-12-11 — no ' +
        'backport was issued for any id in the batch), and the patched line is the 8.x ' +
        'major; the first parent release that could consume it is node-gyp 13.2.0 (tar ' +
        '^8.0.2) while ttf2woff2 — itself the newest release — pins node-gyp ^11.2.0, ' +
        'so no upstream path reaches 8.x at any depth; cacache 21.0.2 drops the tar ' +
        'dependency outright but only behind make-fetch-happen 16 (also cross-major). A ' +
        'cross-major override to tar ^8 under the ^7.4.3 declarations was REJECTED: ' +
        'S430 discipline ("overrides only when a parent range blocks resolution, never ' +
        'majors", deps-audit-floors.test.mjs header) bars forcing node-tar 8\'s changed ' +
        'extraction semantics onto node-gyp 11/cacache 19 for an install-time code path ' +
        'that never handles hostile archives. UPSTREAM WATCH (the removal plan): once ' +
        'ttf2woff2 moves to a node-gyp line that can take tar ^8 (or npm\'s own stack ' +
        'replaces the make-fetch-happen/cacache tar users), `npm update` clears every ' +
        'id in this family and ALL 22 tar entries — their justifications and their ' +
        'fixtures in test/audit-gate.test.mjs — leave together in one reviewed prune, ' +
        'no partial removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-qv2w-fc3h-pm27',
    },
  ],
  [
    'GHSA-rgjp-p5j7-w36x',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (PAX extended-header newline-splitting ' +
        'instead of length-delimiting, dropping records and injecting forged fields) ' +
        'only fires when node-tar EXTRACTS an attacker-crafted archive while every ' +
        'extraction in this repo consumes official nodejs.org/npm-registry tarballs ' +
        'over HTTPS with pinned hosts); a patched release EXISTS (8.0.0, one of the ' +
        '22-advisory node-tar hardening batch published 2026-12-01/02, none withdrawn ' +
        'as of 2026-12-11) but is UNREACHABLE: the advisory range >=7.5.0 <8.0.0 covers ' +
        'every 7.x release, tar 7.5.24 is the TOP of the 7.x line ever published ' +
        '(registry version lists verified 2026-12-11 — no backport was issued for any ' +
        'id in the batch), and the patched line is the 8.x major; the first parent ' +
        'release that could consume it is node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 ' +
        '— itself the newest release — pins node-gyp ^11.2.0, so no upstream path ' +
        'reaches 8.x at any depth; cacache 21.0.2 drops the tar dependency outright but ' +
        'only behind make-fetch-happen 16 (also cross-major). A cross-major override to ' +
        'tar ^8 under the ^7.4.3 declarations was REJECTED: S430 discipline ("overrides ' +
        'only when a parent range blocks resolution, never majors", ' +
        'deps-audit-floors.test.mjs header) bars forcing node-tar 8\'s changed ' +
        'extraction semantics onto node-gyp 11/cacache 19 for an install-time code path ' +
        'that never handles hostile archives. UPSTREAM WATCH (the removal plan): once ' +
        'ttf2woff2 moves to a node-gyp line that can take tar ^8 (or npm\'s own stack ' +
        'replaces the make-fetch-happen/cacache tar users), `npm update` clears every ' +
        'id in this family and ALL 22 tar entries — their justifications and their ' +
        'fixtures in test/audit-gate.test.mjs — leave together in one reviewed prune, ' +
        'no partial removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-rgjp-p5j7-w36x',
    },
  ],
  [
    'GHSA-wpwg-r92p-fjjh',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (incomplete NUL-byte truncation in ' +
        'ustar/GNU/PAX names causing name differentials and async crashes) only fires ' +
        'when node-tar EXTRACTS an attacker-crafted archive while every extraction in ' +
        'this repo consumes official nodejs.org/npm-registry tarballs over HTTPS with ' +
        'pinned hosts); a patched release EXISTS (8.0.0, one of the 22-advisory ' +
        'node-tar hardening batch published 2026-12-01/02, none withdrawn as of ' +
        '2026-12-11) but is UNREACHABLE: the advisory range <8.0.0 covers every 7.x ' +
        'release, tar 7.5.24 is the TOP of the 7.x line ever published (registry ' +
        'version lists verified 2026-12-11 — no backport was issued for any id in the ' +
        'batch), and the patched line is the 8.x major; the first parent release that ' +
        'could consume it is node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 — itself the ' +
        'newest release — pins node-gyp ^11.2.0, so no upstream path reaches 8.x at any ' +
        'depth; cacache 21.0.2 drops the tar dependency outright but only behind ' +
        'make-fetch-happen 16 (also cross-major). A cross-major override to tar ^8 ' +
        'under the ^7.4.3 declarations was REJECTED: S430 discipline ("overrides only ' +
        'when a parent range blocks resolution, never majors", ' +
        'deps-audit-floors.test.mjs header) bars forcing node-tar 8\'s changed ' +
        'extraction semantics onto node-gyp 11/cacache 19 for an install-time code path ' +
        'that never handles hostile archives. UPSTREAM WATCH (the removal plan): once ' +
        'ttf2woff2 moves to a node-gyp line that can take tar ^8 (or npm\'s own stack ' +
        'replaces the make-fetch-happen/cacache tar users), `npm update` clears every ' +
        'id in this family and ALL 22 tar entries — their justifications and their ' +
        'fixtures in test/audit-gate.test.mjs — leave together in one reviewed prune, ' +
        'no partial removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-wpwg-r92p-fjjh',
    },
  ],
  [
    'GHSA-xm6h-2993-3ch9',
    {
      package: 'tar',
      justification:
        'dev-chain-only (ttf2woff2 8.0.1 -> node-gyp 11.5.0 -> tar 7.5.24, and node-gyp ' +
        '-> make-fetch-happen 14.0.3 -> cacache 19.0.1 -> tar 7.5.24; both parents ' +
        'declare tar ^7.4.3 and ttf2woff2 embeds fonts through node-gyp\'s install-time ' +
        'native build — site builds output static files, nothing in this chain is ' +
        'served to users, and this flaw class (quadratic PathReservations.getDirs() ' +
        'memory amplification via unbounded symlink linkpath depth (uncatchable OOM ' +
        'kill)) only fires when node-tar EXTRACTS an attacker-crafted archive while ' +
        'every extraction in this repo consumes official nodejs.org/npm-registry ' +
        'tarballs over HTTPS with pinned hosts); a patched release EXISTS (8.0.0, one ' +
        'of the 22-advisory node-tar hardening batch published 2026-12-01/02, none ' +
        'withdrawn as of 2026-12-11) but is UNREACHABLE: the advisory range <8.0.0 ' +
        'covers every 7.x release, tar 7.5.24 is the TOP of the 7.x line ever published ' +
        '(registry version lists verified 2026-12-11 — no backport was issued for any ' +
        'id in the batch), and the patched line is the 8.x major; the first parent ' +
        'release that could consume it is node-gyp 13.2.0 (tar ^8.0.2) while ttf2woff2 ' +
        '— itself the newest release — pins node-gyp ^11.2.0, so no upstream path ' +
        'reaches 8.x at any depth; cacache 21.0.2 drops the tar dependency outright but ' +
        'only behind make-fetch-happen 16 (also cross-major). A cross-major override to ' +
        'tar ^8 under the ^7.4.3 declarations was REJECTED: S430 discipline ("overrides ' +
        'only when a parent range blocks resolution, never majors", ' +
        'deps-audit-floors.test.mjs header) bars forcing node-tar 8\'s changed ' +
        'extraction semantics onto node-gyp 11/cacache 19 for an install-time code path ' +
        'that never handles hostile archives. UPSTREAM WATCH (the removal plan): once ' +
        'ttf2woff2 moves to a node-gyp line that can take tar ^8 (or npm\'s own stack ' +
        'replaces the make-fetch-happen/cacache tar users), `npm update` clears every ' +
        'id in this family and ALL 22 tar entries — their justifications and their ' +
        'fixtures in test/audit-gate.test.mjs — leave together in one reviewed prune, ' +
        'no partial removal. Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-xm6h-2993-3ch9',
    },
  ],
  // The css-what 8.1 batch — 3 ids, no consumer can accept the fix yet.
  [
    'GHSA-2xp8-p559-r942',
    {
      package: 'css-what',
      justification:
        'dev-chain-only (pa11y-ci 5.0.0 -> cheerio 1.2.0 -> cheerio-select 2.1.0 -> ' +
        'css-select 5.2.2 -> css-what 6.2.2; the accessibility harness parses selectors ' +
        'drawn from this repo\'s OWN authored brand-kit stylesheets while scanning local ' +
        'dist — no untrusted selector string reaches the parser and nothing ships to ' +
        'users; the flaw here (a parser call-stack overflow on deeply nested selector ' +
        'input) needs hostile selector text the harness never sees); a patched release ' +
        'EXISTS (8.1.0, css-what advisories published 2026-12-10, not withdrawn as of ' +
        '2026-12-11) but is UNREACHABLE: the advisory range >=2.0.0 <8.1.0 flags every ' +
        'css-what below 8.1.0 including the current 7.x/8.0.x tops, css-what 6.2.2 is ' +
        'the TOP of the 6.x line ever published (registry version lists verified ' +
        '2026-12-11 — no backport), css-select 7.0.0 is the first release declaring ' +
        'css-what ^8.0.0 (resolving past 8.1.0) but cheerio-select 2.1.0 — itself the ' +
        'newest — pins css-select ^5.1.0 and cheerio 1.2.0 — the newest — pins ' +
        'cheerio-select ^2.1.0, so NO current upstream release can consume a patched ' +
        'css-what at any depth. A cross-major override was REJECTED: css-what 7/8 ' +
        'changed parser/serializer AST contracts unaudited for css-select 5, and S430 ' +
        'discipline ("overrides only when a parent range blocks resolution, never ' +
        'majors", deps-audit-floors.test.mjs header) bars forcing that boundary for a ' +
        'DoS/injection class reachable only through hostile stylesheets this repo does ' +
        'not parse. UPSTREAM WATCH (the removal plan): once cheerio/cheerio-select ' +
        'adopt css-select ^7 (or any parent declares css-what >=8.1.0), `npm update` ' +
        'clears the family and all three css-what entries plus their ' +
        'test/audit-gate.test.mjs fixtures come out together in one reviewed prune. ' +
        'Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-2xp8-p559-r942',
    },
  ],
  [
    'GHSA-4x64-245j-54h4',
    {
      package: 'css-what',
      justification:
        'dev-chain-only (pa11y-ci 5.0.0 -> cheerio 1.2.0 -> cheerio-select 2.1.0 -> ' +
        'css-select 5.2.2 -> css-what 6.2.2; the accessibility harness parses selectors ' +
        'drawn from this repo\'s OWN authored brand-kit stylesheets while scanning local ' +
        'dist — no untrusted selector string reaches the parser and nothing ships to ' +
        'users; the flaw here (acceptance and re-emission of raw CSS structural ' +
        'delimiters enabling scope-escape/CSS injection in downstream consumers) needs ' +
        'hostile selector text the harness never sees); a patched release EXISTS ' +
        '(8.1.0, css-what advisories published 2026-12-10, not withdrawn as of ' +
        '2026-12-11) but is UNREACHABLE: the advisory range >=3.0.0 <8.1.0 flags every ' +
        'css-what below 8.1.0 including the current 7.x/8.0.x tops, css-what 6.2.2 is ' +
        'the TOP of the 6.x line ever published (registry version lists verified ' +
        '2026-12-11 — no backport), css-select 7.0.0 is the first release declaring ' +
        'css-what ^8.0.0 (resolving past 8.1.0) but cheerio-select 2.1.0 — itself the ' +
        'newest — pins css-select ^5.1.0 and cheerio 1.2.0 — the newest — pins ' +
        'cheerio-select ^2.1.0, so NO current upstream release can consume a patched ' +
        'css-what at any depth. A cross-major override was REJECTED: css-what 7/8 ' +
        'changed parser/serializer AST contracts unaudited for css-select 5, and S430 ' +
        'discipline ("overrides only when a parent range blocks resolution, never ' +
        'majors", deps-audit-floors.test.mjs header) bars forcing that boundary for a ' +
        'DoS/injection class reachable only through hostile stylesheets this repo does ' +
        'not parse. UPSTREAM WATCH (the removal plan): once cheerio/cheerio-select ' +
        'adopt css-select ^7 (or any parent declares css-what >=8.1.0), `npm update` ' +
        'clears the family and all three css-what entries plus their ' +
        'test/audit-gate.test.mjs fixtures come out together in one reviewed prune. ' +
        'Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-4x64-245j-54h4',
    },
  ],
  [
    'GHSA-9j36-46c5-8qff',
    {
      package: 'css-what',
      justification:
        'dev-chain-only (pa11y-ci 5.0.0 -> cheerio 1.2.0 -> cheerio-select 2.1.0 -> ' +
        'css-select 5.2.2 -> css-what 6.2.2; the accessibility harness parses selectors ' +
        'drawn from this repo\'s OWN authored brand-kit stylesheets while scanning local ' +
        'dist — no untrusted selector string reaches the parser and nothing ships to ' +
        'users; the flaw here (a serializer call-stack exhaustion on deeply nested ' +
        'selector ASTs) needs hostile selector text the harness never sees); a patched ' +
        'release EXISTS (8.1.0, css-what advisories published 2026-12-10, not withdrawn ' +
        'as of 2026-12-11) but is UNREACHABLE: the advisory range >=3.0.0 <8.1.0 flags ' +
        'every css-what below 8.1.0 including the current 7.x/8.0.x tops, css-what ' +
        '6.2.2 is the TOP of the 6.x line ever published (registry version lists ' +
        'verified 2026-12-11 — no backport), css-select 7.0.0 is the first release ' +
        'declaring css-what ^8.0.0 (resolving past 8.1.0) but cheerio-select 2.1.0 — ' +
        'itself the newest — pins css-select ^5.1.0 and cheerio 1.2.0 — the newest — ' +
        'pins cheerio-select ^2.1.0, so NO current upstream release can consume a ' +
        'patched css-what at any depth. A cross-major override was REJECTED: css-what ' +
        '7/8 changed parser/serializer AST contracts unaudited for css-select 5, and ' +
        'S430 discipline ("overrides only when a parent range blocks resolution, never ' +
        'majors", deps-audit-floors.test.mjs header) bars forcing that boundary for a ' +
        'DoS/injection class reachable only through hostile stylesheets this repo does ' +
        'not parse. UPSTREAM WATCH (the removal plan): once cheerio/cheerio-select ' +
        'adopt css-select ^7 (or any parent declares css-what >=8.1.0), `npm update` ' +
        'clears the family and all three css-what entries plus their ' +
        'test/audit-gate.test.mjs fixtures come out together in one reviewed prune. ' +
        'Re-verify advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-9j36-46c5-8qff',
    },
  ],
  // glob, flagged only inside the deliberate globby@7 carve-out.
  [
    'GHSA-c6wh-w8c3-cv3g',
    {
      package: 'glob',
      justification:
        'the ONLY flagged node is the glob@7.2.3 NESTED under globby@7.1.1 (pa11y-ci ' +
        '5.0.0 -> globby 7.1.1 -> glob ^7.1.2) — held there by this repo\'s DELIBERATE ' +
        'overrides carve-out ("globby": {"glob": "^7.2.3"}): the root "glob": "^14.0.6" ' +
        'override pushes every OTHER glob in the tree (the ^10/^11/^13/^14 consumers ' +
        'under cacache, htmlhint, linkinator and @sentry/bundler-plugins) onto the ' +
        'deduped patched 14.0.7, while globby@7 predates glob\'s promise-API rewrite and ' +
        'calls callback signatures removed in v8+; dev-chain-only — globby enumerates ' +
        'LOCAL dist files under this repo\'s own patterns inside the pa11y-ci harness, ' +
        'and the advisory (absolute ignore patterns silently bypassed when root/cwd ' +
        'contains brace characters, published 2026-12-04, not withdrawn as of ' +
        '2026-12-11) matters only for security-relevant ignore lists, which nothing in ' +
        'this tree maintains (the pa11y config carries no ignore globs); a patched ' +
        'release EXISTS (14.0.6) but is UNREACHABLE for globby@7: glob 7.2.3 is the ' +
        'LAST 7.x release ever published (registry version lists verified 2026-12-11 — ' +
        'no backport line), and overriding globby@7 onto 14.x is exactly the ' +
        'cross-major API break the carve-out exists to dodge — forced overrides across ' +
        'majors are rejected per S430 discipline ("overrides only when a parent range ' +
        'blocks resolution, never majors", deps-audit-floors.test.mjs header). UPSTREAM ' +
        'WATCH (the removal plan): when pa11y-ci ships with a globby that runs on glob ' +
        '^10/^11/^14 natively, delete the "globby" carve-out override entirely and ' +
        'REMOVE this entry with its fixtures in the same reviewed prune. Re-verify ' +
        'advisory status by 2027-03-11: ' +
        'https://github.com/advisories/GHSA-c6wh-w8c3-cv3g',
    },
  ],
]);

// The replaced CI step gated at moderate; the bare `--audit-level` flag only
// positions npm's own exit code — the JSON report below carries every advisory
// regardless of level, and decide() reddens on ANY un-allowlisted id, so the
// gate is strictly stronger than the step it replaces.
const AUDIT_ARGS = ['audit', '--json', '--audit-level=moderate'];
const MAX_BUFFER_BYTES = 64 * 1024 * 1024;

export class AuditGateError extends Error {}

/** Run the real `npm audit --json` the same way the replaced CI step did. */
export function runAudit() {
  // CI is linux-only, but the win32 branch is kept for parity with the
  // phlix-windows-client template this gate is ported from: npm there is
  // npm.cmd, which Node refuses to spawn without a shell since the
  // CVE-2024-27980 hardening, and this repo already documents cmd.exe
  // semantics for local dev (test/copyright.test.mjs header). The argv is a
  // fixed constant — no interpolation, no injection surface.
  const result = spawnSync('npm', AUDIT_ARGS, {
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER_BYTES,
    shell: process.platform === 'win32',
  });
  return {
    exitCode: result.status ?? -1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    spawnError: result.error ?? null,
  };
}

// GHSA ids are case-insensitive by spec. Extraction preserves the reported
// case for display; ALLOW-LIST MATCHING IS CASE-INSENSITIVE (decide() below
// lowercases both sides), so authoring a key as GHSA-… or ghsa-… both work.
function ghsaFromUrl(url) {
  const match = typeof url === 'string' ? /\/(GHSA-[0-9a-z]+(-[0-9a-z]+){2,3})$/i.exec(url) : null;
  return match ? match[1] : null;
}

function advisoryIdOf(via) {
  const fromUrl = ghsaFromUrl(via.url);
  if (fromUrl) return fromUrl;
  if (typeof via.github_advisory_id === 'string' && /^GHSA-/i.test(via.github_advisory_id)) {
    return via.github_advisory_id;
  }
  throw new AuditGateError(
    `advisory entry carries no resolvable GHSA id (url=${JSON.stringify(via.url ?? null)}); ` +
      `refusing to certify an unnamed advisory — ${JSON.stringify(via).slice(0, 200)}`,
  );
}

/** Parse npm audit JSON (report v3 `vulnerabilities`, legacy v2 `advisories`) into a Set of GHSA ids. */
export function collectAdvisoryIds(stdout) {
  let report;
  try {
    report = JSON.parse(stdout);
  } catch {
    throw new AuditGateError(
      `npm audit --json produced unparseable output: ${JSON.stringify(String(stdout).slice(0, 300))}`,
    );
  }
  if (report === null || typeof report !== 'object') {
    throw new AuditGateError(
      `npm audit --json produced a non-object report: ${JSON.stringify(report).slice(0, 200)}`,
    );
  }

  const ids = new Set();
  if (report.vulnerabilities && typeof report.vulnerabilities === 'object') {
    for (const node of Object.values(report.vulnerabilities)) {
      for (const via of node?.via ?? []) {
        // v3 (and npm 12's `auditReportVersion: 2` variant that still carries
        // a `vulnerabilities` map): `via` strings name affected dependents;
        // objects ARE the advisories.
        if (typeof via === 'object' && via !== null) ids.add(advisoryIdOf(via));
      }
    }
    return ids;
  }
  if (report.advisories && typeof report.advisories === 'object') {
    for (const advisory of Object.values(report.advisories)) {
      if (advisory && typeof advisory === 'object') ids.add(advisoryIdOf(advisory));
    }
    return ids;
  }
  throw new AuditGateError(
    'unrecognized npm audit JSON shape (no `vulnerabilities`/`advisories` key) — ' +
      `refusing to guess at an audit we cannot read: keys=[${Object.keys(report).join(',')}]`,
  );
}

/**
 * Pure decision: audit-run facts in, gate verdict out.
 * Returns { code, clean, allowed[], unknown[], problems[] }.
 */
export function decide({ exitCode, stdout, spawnError = null }) {
  if (spawnError) {
    return {
      code: EXIT_STRUCTURE_ERROR,
      clean: false,
      allowed: [],
      unknown: [],
      problems: [`npm audit could not be executed: ${spawnError.message}`],
    };
  }

  let ids;
  try {
    ids = collectAdvisoryIds(stdout);
  } catch (error) {
    return {
      code: EXIT_STRUCTURE_ERROR,
      clean: false,
      allowed: [],
      unknown: [],
      problems: [
        error instanceof AuditGateError ? error.message : `audit parse failed: ${error.message}`,
      ],
    };
  }

  const canonicalKeyByLowerId = new Map(
    [...ALLOWED_ADVISORIES.keys()].map((key) => [key.toLowerCase(), key]),
  );
  const allowed = [...ids]
    .filter((id) => canonicalKeyByLowerId.has(id.toLowerCase()))
    .map((id) => canonicalKeyByLowerId.get(id.toLowerCase()))
    .sort();
  const unknown = [...ids].filter((id) => !canonicalKeyByLowerId.has(id.toLowerCase())).sort();
  const problems = [];
  if (unknown.length > 0) {
    problems.push(
      `${unknown.length} advisory id(s) are NOT on the allow-list: ${unknown.join(', ')} — ` +
        'fix the dependency (preferred) or justify a deliberate, reviewed ALLOWED_ADVISORIES entry.',
    );
  }
  // Anti-neutering: nonzero exit with nothing allow-listable means the audit
  // command itself failed — an unread verdict is never a green verdict.
  if (exitCode !== 0 && ids.size === 0) {
    problems.push(
      `npm audit exited ${exitCode} while reporting ZERO advisories — the audit command failed; ` +
        'refusing to treat a broken audit as a clean one.',
    );
  }
  if (problems.length > 0) {
    return {
      code: unknown.length > 0 ? EXIT_VIOLATION : EXIT_STRUCTURE_ERROR,
      clean: false,
      allowed,
      unknown,
      problems,
    };
  }
  return { code: EXIT_OK, clean: exitCode === 0 && ids.size === 0, allowed, unknown, problems };
}

export function main() {
  const audit = runAudit();
  const verdict = decide(audit);

  for (const id of verdict.allowed) {
    const entry = ALLOWED_ADVISORIES.get(id);
    console.log(`audit-gate: ALLOWED ${id} (${entry.package}) — ${entry.justification}`);
  }
  for (const problem of verdict.problems) {
    console.error(`audit-gate: ${problem}`);
  }
  if (verdict.code === EXIT_OK) {
    console.log(
      verdict.clean
        ? 'audit-gate: PASS — npm audit clean (0 advisories, exit 0)'
        : `audit-gate: PASS — ${verdict.allowed.length} advisory id(s) reported, every one allow-listed (npm audit exit ${audit.exitCode})`,
    );
  }
  return verdict.code;
}

// Main guard: importing this module (test/audit-gate.test.mjs does) never execs
// an audit — only `node scripts/audit-gate.mjs` does.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
