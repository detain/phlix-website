#!/usr/bin/env node
/**
 * tools/fix-copy-consistency.mjs
 *
 * One-shot copy-consistency sweep for the W-min193/194/196/197 website minors
 * batches (minors-space IDs). Sixteen passes, each measured before it fires:
 *
 *  P1 orthography (M-WEBSITE-24): British → US spellings in VISIBLE text
 *     only — HTML text runs, meta/title attribute values. Deliberately NOT
 *     renamed: CSS/HTML identifiers (e.g. pop-art-explosion's `footer-licence`
 *     class, 11 sites/*.css hits), tooling comments whose wording test/
 *     literals pin (tools/gen-*.mjs "rasterise" family). They are invisible
 *     to every reader of the shipped artifact.
 *  P2 Oxford comma (M-WEBSITE-27): the three-item license clause
 *     "…libraries, plugins and clients are MIT" → "…, plugins, and clients",
 *     in every shipped prefix form (SSOT "the shared libraries, …" plus the
 *     kit-voice re-casts swiss-modernist/apex-predator/psychedelic-groove
 *     carry), matching the already-correct SSOT sentence in
 *     shared/content.json. The two-item clause ("; plugins and clients are
 *     MIT" — obsidian-pulse) needs no serial comma and stays untouched.
 *  P3 title separator (M-WEBSITE-26): the 19 storm-chaser/thunder-strike/
 *     android-dreams pages whose <title> joined clauses with " | " while all
 *     1317 other titles use " — ".
 *  P4 security link (M-WEBSITE-23): inserts a footer <li> linking the
 *     documented disclosure policy
 *     https://detain.github.io/phlix-docs/security/vulnerability-disclosure.html
 *     (authority: phlix-docs docs/security/vulnerability-disclosure.md, live
 *     in the published dist) directly before each footer's License (MPL…) li.
 *     Pages with two <footer> blocks are matched on the one holding the
 *     License li (five kit index pages ship a decorative footer first).
 *
 *  P5 feature revoice (M-WEBSITE-07/10, W-min194): the eight flagship feature
 *     bodies — rewritten jargon→plain in shared/content.json — swapped verbatim
 *     into every kit page that still carries the old sentence ("Sign in once.
 *     Reverse-tunnel relay handles NAT" family, 243 files; Weighted-mean 243,
 *     QualitySelector 237, Argon2ID 231, ItemRepository 31). Kit-voice re-casts
 *     that already paraphrase into plain language are untouched; P5b sweeps the
 *     near-verbatim jargon families that survive inside kit-shaped sentences.
 *  P6 cost line (M-WEBSITE-08): the footer tagline gains the plain price answer
 *     ("free" appeared in visible copy zero times across canonical variants).
 *     Same swap mechanism; the root index.html footer moves with it.
 *  P7 releases tell (M-WEBSITE-12): each kit's download.html gains a one-line link
 *     to the server's GitHub releases (version + changelog tell) right after the
 *     primary install-command block — first block only, idempotent on the URL,
 *     per-file misses reported.
 *  P8 extended bodies (M-WEBSITE-15/20, W-min196): the grown auth/transcode/
 *     plugins/hub bodies (identity providers, hardware profiles, named scrobblers,
 *     hub-to-hub federation) — litGrow keeps the old head intact and appends the
 *     new tail; guards prevent double-application.
 *  P9 roster bullet mirror (M-WEBSITE-18/19, W-min197): the pitch_bullets
 *     client enumeration — lives in REVOCED (it mirrors content.json exactly).
 *  P10 roster claims (M-WEBSITE-18/19, W-min197): ROSTER_CLAIMS — kit narrative
 *     sentences that count the SSOT roster (4 + DLNA → 7 surfaces); page-internal
 *     grid counts are deliberately untouched (authoring wave disclosed in-report).
 *  P11 natives re-adjudication (M-WEBSITE-18/19, W-min197): RENATIVES — the
 *     four→five native-client count the §19.14 law binds, swept across sites/
 *     AND brand-kits/ copy sources (the kit spec files are copy data for the
 *     engine's law-5 pairings).
 *  P12 cost line on kit-voiced footers (M-WEBSITE-08 r2, W-min194 review): P6
 *     swapped only the verbatim canonical tagline, so the 38 deployed kits
 *     shipping a kit-voiced footer tagline never answered the cost question
 *     (327/721 deployed pages carried it, 38 kits zero). The footer tagline is
 *     the one text carrier shipped on every canonical page of a kit: append
 *     the plain cost sentence inside it (class-token match across the three
 *     shipped shapes; targeted footer-scoped carriers for three footers without
 *     a classed tagline paragraph; brand-kits footer_tagline strings move with
 *     their pages). Pages that ship no tagline carrier are reported, not
 *     invented into; per-kit misses disclosed in the batch report.
 *
 *  P13 rostered orthography cure (TW-080, w17): the two British stems the P1
 *     BRIT list never carried — `organisation` and `programme` — cured in
 *     VISIBLE copy, but ONLY on a named roster of unsanctioned carriers. The
 *     stems cannot join BRIT: three carriers are SANCTIONED voice and P1 must
 *     never touch them — brand-kits/cosmic-horror.js declares "colour" (and
 *     sites/cosmic-horror/hub.html carries "organisations" in that voice),
 *     brand-kits/art-nouveau-garden.js writes "programme" (and its
 *     index.html rides it), and brand-kits/speakeasy-gold.js holds jazz-era
 *     "the evening's programme" phrase copy (no visible page carrier). The
 *     policy that ratifies the split is new_site.md §18 clause 5. Inert for
 *     every file outside the roster; idempotent (cured forms never rematch).
 *  P14 mobile acquisition CTA (TW-083, w17): the FAQ (shared/content.json)
 *     promises "Android installs from the release APK on GitHub" while most
 *     kit download pages stopped at a View-source link. Every download page
 *     that href-links the mobile repo root and does NOT yet carry the
 *     /releases form gains a `Download the APK` primary link to
 *     https://github.com/detain/phlix-mobile-client/releases placed BEFORE
 *     the existing repo link — releases is the acquisition action, the repo
 *     stays as the secondary. The four M-WEBSITE-08 structural cures
 *     (nexus-core, bamboo-sanctuary, inferno, cyber-pursuit) are skipped by
 *     the idempotence guard and keep their per-voiced shapes; roster-shape
 *     pages with no repo-root mobile href at all are outside the population
 *     (their clients.html#mobile rows are the M8 disposition 7/8 adjudicated
 *     acquisition path). test/mobile-acquisition-structure.test.mjs law 1
 *     floor (>= 4 /releases carriers) grows with the sweep, law 2/3 pins stay
 *     green because the original hrefs are kept.
 *  P15 installer env-key name cure (TW-084, w17): the install prose named a
 *     generated PHLIX_SECRET_KEY in /etc/phlix/env, but the native installer
 *     writes JWT_SECRET (phlix-server scripts/install.sh, JWT_SECRET=
 *     rand_hex at the env-file leg; its own comments call PHLIX_SECRET_KEY a
 *     docker-only alias that newer installers no longer emit). Swept
 *     literally across the content.json SSOT and every site carrier; the
 *     replacement is shorter, so `npm run format` re-wraps the paragraphs.
 *     Idempotent (the old token cannot survive a sweep).
 *  P16 install-HTTPS truth (TW-092, w20): the one-liner copy promised "an
 *     HAProxy reverse proxy with an auto-renewing Let's Encrypt certificate"
 *     and default ports ":80/:443", but the bare `curl … | sudo bash` run
 *     serves PLAIN HTTP — certbot and the :443 frontends live behind the
 *     installer's TLS_ENABLED gate, set only when the run passes --domain
 *     and --admin-email (or --tls). Measured from scripts/install.sh at
 *     phlix-server tip 209496d6 (TLS assign branches :1854/:1858, the --tls
 *     guard dies at :1853, guarded certbot leg :2321). Every false shape — generic cert tails, verb+HTTPS claims,
 *     ":80/:443" port clauses, kit specials (arctic/wilderness/art-nouveau/
 *     movie-camera/mid-century/stardust-swiss/velocity-x FAQ/midnight-jazz
 *     chip) — re-cast as plain HTTP plus the opt-in flags; honest conditional
 *     sentences ("Provision HTTPS in the same run", "if you passed --domain",
 *     "optional HTTPS proxy with Let's Encrypt") are excluded by case law and
 *     lookbehinds. Idempotent by construction (replacements carry neither the
 *     "Let's Encrypt" token nor a verb+HTTPS adjacency); residual shapes are
 *     reported per file, never silently left.
 *     w17 L7 re-cure (REVIEW-w20L9website.md Major): the verb+tail well was
 *     blind to ten attribute/enumeration claims that assert HTTPS as included
 *     without an LE-adjacent tail or a lowercase verb — "with/and automatic|
 *     auto-provisioned HTTPS (via LE)", "fully running/configured … with
 *     HTTPS", an HTTPS list item mid- or end-enumeration, and "HTTPS, …
 *     handled automatically". Each family ships as ONE shape source wired to
 *     both a sweep arm and a residual arm (the one well, pinned by test/
 *     copy-sweep-stability.test.mjs law 6/7), plus one general wire that
 *     outgrows its narrow sweep in law 5's port idiom. The cures drop or
 *     re-cast the false item; none re-introduces its shape token, so the ten
 *     carriers are one live pass from the new fixed point.
 *     w17 L7 round 3 (RE-REVIEW-w17L7website.md): the re-cure vocabulary still
 *     missed three occurrences — an enumeration-TAIL claim ("…systemd service,
 *     and HTTPS in a single command", thunder-strike docs), a keyword-FREE
 *     cert claim ("…provisions Let's Encrypt certificate via HAProxy", with no
 *     HTTPS token for any HTTPS-keyed arm to see, desert-mirage download), and
 *     this sweep's own doubled-optin splice on leaderboard-elite download. The
 *     first two ship as report-only residual wires with sentence-scoped
 *     --domain/--admin-email/--tls acquittal guards (no safe generic re-join
 *     exists for arbitrary enumeration tails or flag-position copy); the third
 *     ships as one shape source wired to both a sweep collapse and a residual
 *     arm. The P16 infinitive guard also became case-insensitive: the sentence-
 *     initial "To provision HTTPS in the same run:" is the honest loading-
 *     screen instructional class this sweep had been mis-rewriting. The three
 *     survivor sentences were recast by hand in the same commit as the arms
 *     that now convict them when planted (red-first pinned by test/copy-sweep-
 *     stability.test.mjs laws 3/6/7).
 *  P17 identity-provider roster (WEB-12, round-2026-11-11 WEB-S2): the auth
 *     body's "Bring your existing identity too" sentence named OIDC, LDAP,
 *     and passkeys but not GitHub sign-in, which the server ships alongside
 *     them (phlix-server src/Plugins/Github/GithubOAuthProvider.php next to
 *     src/Plugins/{Oidc,Ldap}). One whitespace-tolerant literal swap inserts
 *     GitHub into the list on every carrier AND in the shared/content.json
 *     SSOT tail block, so mirrors and source move together. Idempotent: the
 *     cured list ("OIDC, LDAP, GitHub, and passkeys") cannot re-match.
 *
 *  P19 clipboard feedback voice (phlix-website-043, S-website-33): the install
 *     copy button answered the same action in four voices — "Copied!",
 *     "Copied", a shouting "COPIED!" and a bare "Failed". Every displayed
 *     clipboard feedback slot (textContent, aria-label, toast, colour-span
 *     embed, template word line) now says 'Copied to clipboard.' /
 *     'Copy failed.'; kit identity stays in the surrounding colour, never in
 *     the words. Arms anchor on the assignment shape, so affordance labels,
 *     CSS class names and console diagnostics cannot match. CLIPBOARD_ALLOW
 *     is the bless-the-divergence valve (empty at this tip).
 *
 *  P20 verify-above-run (website-010, S-web-009): the pinned SHA-256 paragraph
 *     shipped BELOW the `curl | sudo bash` one-liner, so a top-down reader ran
 *     the command and only then met the check that was meant to gate it — the
 *     digest was honest and positioned to be skipped. Both install arms now
 *     anchor on the command block's OPENING tag: a page carrying no paragraph
 *     gets it inserted above the command (the relocated P18 insert), and a page
 *     carrying it below the command has the paragraph moved up
 *     (installVerifyMoved). The anchor is a one-way ratchet — a paragraph that
 *     already precedes its command stays exactly where the author put it — so
 *     the hand-authored landing can sit above its label while the swept corpus
 *     sits above its command, and both are fixed points. The finder walks back
 *     from the pinned URL, in text position only (a copy button's
 *     data-copy="…" attribute is markup, not the command the reader sees): it
 *     absorbs the command's own head text (`curl -fsSL`, bare or in phrasing
 *     spans) without ever splicing into the visible command, consumes the
 *     contiguous run of opening wrapper tags, then climbs out of any still-open
 *     <code>/<pre>/<p> carrier so the paragraph never lands inside the command's
 *     own markup. A page whose command markup it cannot resolve is reported
 *     (installChecksumMisses), never guessed at.
 *
 *  P21 rolling-release digests (website-035, S-web-034): three SSOT clients
 *     (roku/tizen/windows) hand out `releases/tag/latest` URLs — a rolling
 *     prerelease that can never name the bytes it serves, and no semver tag
 *     exists to link instead (test/client-version-truth.test.mjs header:
 *     probed 2026-10-31, re-probed 2026-12-23). The finding's cure is the
 *     install.sh practice already on these very pages: print the sha256
 *     beside the button. Each download page's client card gains a
 *     `<p class="release-digest">` naming the release's real artifacts and
 *     their digests, derived ENTIRELY from shared/content.json
 *     clients[].release_assets (name + sha256, measured against GitHub's
 *     release-asset API on release_measured) — never hand-typed, so SSOT and
 *     mirrors move together. Placement walks to the end of the card that
 *     hosts the button — or, where the card IS the link (a whole-card
 *     <a class="download-card"> tile), inside it, the kit's own nesting
 *     shape — link-free there, since a nested <a> in the card anchor is
 *     invalid HTML and the parser hoists the whole paragraph out of the
 *     card (S-web-034 r1): the sums reference rides as <code> text: the walk skips whitespace, comments and sibling
 *     anchors (the paired Source button), climbs inline/paragraph carriers
 *     and wrapper-classed action <div>s, and stops at the first card-shaped
 *     block container. Shapes it cannot resolve are reported
 *     (releaseDigestMisses), never guessed at. Idempotence: a page whose
 *     client already prints at least as many SSOT digests as it carries
 *     anchors is a fixed point.
 *
 *  P22 ld+json normalization (website-028, S-web-027): the shipped JSON-LD
 *     spoke 11 distinct SoftwareApplication `description` strings and four
 *     license URL forms (plus license-less nodes) for ONE product, and this
 *     tool had zero ld+json handling, so no sweep could catch it. The arm
 *     parses every application/ld+json block in the swept HTML, walks it at any
 *     nesting (top-level, @graph, foreign arrays), and normalizes every
 *     SoftwareApplication node to the SSOT: `description` := shared/content.json
 *     meta.description — the same string the meta ceremony ships, the "(beta)"
 *     mobile fact included, read at run time like P21's release_assets so the
 *     mirrors and the source move together (a tree whose SSOT carries no
 *     meta.description is inert on this key — the pass never invents a
 *     description from a hand-typed literal); `license` := the SPDX canon
 *     tools/build.mjs already folds the dist onto (ORG_LICENSE_SPDX — source
 *     and dist must speak ONE URL or the sweep is only a fixed point of the
 *     source). A license-less SoftwareApplication node gains the canon; every
 *     other @type keeps its own description (those nodes describe their own
 *     entities) but an existing license on any node folds too, mirroring the
 *     build fold's key-based rule 1. Touched blocks re-emit via JSON round-trip
 *     (author key order preserved — the build's top-off idiom); a block that
 *     fails to parse is reported (ldJsonMisses), never rewritten. Idempotent:
 *     canonical values cannot re-match, and an untouched block is returned
 *     byte-identical.
 *
 *  P23 footer attribution SSOT (website-033, S-web-032): the merged finding
 *     measured three drift axes on the shipped copyright line — personal
 *     attribution (`© 2026 Joe Huss …` heads on 11 sites), a year policy
 *     frozen mid-migration (1,105 literal `© 2026` heads rot in January
 *     against 55 `{{YEAR}}` tokens), and the maintainer email published in
 *     footer copy plus one JSON-LD contactPoint. The owner ruling of
 *     2026-12-28 (RULINGS.tsv, bulk go) decided all three axes: ONE
 *     attribution form — `© {{YEAR}} Phlix`, the corpus-dominant project
 *     voice, with each kit's own tail sentence kept; the build year token
 *     on EVERY head (tools/build.mjs expandYearTokens ships the run year,
 *     tools/check-meta.mjs rule 10 already reads the token as the honest
 *     long-term shape); and REPLACE the exposed email — the contact routes
 *     on the public surface are GitHub (sameAs and the about-page links)
 *     and the security-disclosure policy (P4's footer li), never a
 *     harvested address. Attribution cures first (its pattern consumes
 *     the name AND the entity email, so the contact policy lands in the
 *     same sweep), then the year arm tokenizes every remaining literal
 *     head (a `2024–2026` range collapses to the rolling token — none
 *     ship today; the shape must not rot later). A report-only wire names
 *     any email surviving on a shipped page outside the source-notice classes:
 *     the license-header stamp (site css and js assets, brand-kits/, and the
 *     copies inlined into two 404 pages) and the brand-kit spec author/
 *     maintainer keys are copyright/build-input notice, not contact copy, and
 *     stay untouched. The single hand-authored contactPoint node
 *     (sites/neon-blossom/index.html) was deleted in the same commit as
 *     the wire that convicts its class on regrowth. Idempotent: cured
 *     heads speak the token, which neither pattern can re-match.
 *     test/copy-sweep-stability.test.mjs law 13 pins the template
 *     corpus-wide, the teeth on planted drift, and the wire.
 *
 * House doctrine (carved by tools/fix-license-facts.mjs PASS 2): matching is
 * whitespace-tolerant because Prettier owns wrapping and mid-sentence breaks
 * silently defeat single-line literals; every pass is idempotent; --dry-run
 * reports per-pass counts without writing. Run `npm run format` after
 * applying so inserted markup adopts each file's prettier shape.
 *
 *   node tools/fix-copy-consistency.mjs --dry-run
 *   node tools/fix-copy-consistency.mjs
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { globSync } from 'glob';

const DRY = process.argv.includes('--dry-run');

const SEC_URL = 'https://detain.github.io/phlix-docs/security/vulnerability-disclosure.html';

// Explicit stem pairs; occurrence census (tip, shipped scope) drove the list.
const BRIT = [
  ['licence', 'license'],
  ['rasterise', 'rasterize'],
  ['behaviour', 'behavior'],
  ['theatre', 'theater'],
  ['colour', 'color'],
  ['favourite', 'favorite'],
  ['centre', 'center'],
];
function restyle(us, match) {
  if (/^[A-Z]{2,}$/.test(match)) return us.toUpperCase();
  if (/^[A-Z]/.test(match)) return us[0].toUpperCase() + us.slice(1);
  return us;
}

const VISIBLE_ATTRS = /\b(content|alt|title|aria-label|placeholder)="([^"]*)"/g;

function ortho(text) {
  let n = 0;
  for (const [uk, us] of BRIT) {
    const re = new RegExp(`\\b${uk}(?:s|d)?\\b`, 'gi');
    text = text.replace(re, (m) => {
      n++;
      const suffix = m.slice(m.toLowerCase().indexOf(uk) + uk.length);
      return restyle(us, m) + suffix;
    });
  }
  return [text, n];
}

// Text runs between tags. [^<>] spans newlines, so Prettier-wrapped copy is
// matched as one run (fix-license-facts PASS 2 lesson).
function sweepHtml(t) {
  let count = 0;
  t = t.replace(/>([^<>]+)</g, (_m, run, off) => {
    const [fixed, n] = ortho(run);
    count += n;
    return n ? `>${fixed}<` : _m;
  });
  t = t.replace(VISIBLE_ATTRS, (m, attr, val) => {
    const [fixed, n] = ortho(val);
    count += n;
    return n ? `${attr}="${fixed}"` : m;
  });
  return [t, count];
}

function sweepTitles(t) {
  let n = 0;
  t = t.replace(/<title>([^<]*)<\/title>/g, (m, inner) => {
    if (!inner.includes(' | ')) return m;
    n++;
    return `<title>${inner.replaceAll(' | ', ' — ')}</title>`;
  });
  return [t, n];
}

// The three-item license clause in all its shipped prefixes: SSOT form
// ("the shared libraries, …") plus the kit-voice re-casts "swiss-modernist"
// kept un-swept and apex-predator/psychedelic-groove carry. The two-item
// clause ("; plugins and clients are MIT" — obsidian-pulse) takes NO serial
// comma and is deliberately NOT matched: the pattern anchors on "libraries,".
const OXFORD = /libraries,\s+plugins\s+and\s+clients\s+are\s+MIT/gi;
function sweepOxford(t) {
  let n = 0;
  t = t.replace(OXFORD, (m) => {
    n++;
    return m.replace(/plugins\s+and\s+clients/, 'plugins, and clients');
  });
  return [t, n];
}

// Whole <footer> blocks only; insert before the li whose visible text starts
// at "Licen[cs]e (MPL" — bounded hop that cannot cross into a nested li.
// Shape 1 (1064+ files): <li ...> ... License ... </li>
// Shape 2 (root index.html, foot-links divs): bare <a> ... License ... </a>
const LIC_LI =
  /([ \t]*)(<li[ >](?:(?!<li[ >]|<\/li>)[\s\S]){0,300}?Licen[cs]e\s*\(MPL[\s\S]*?<\/li>)/;
const LIC_A = /([ \t]*)(<a(?:(?!<\/a>)[\s\S]){0,300}?Licen[cs]e\s*\(MPL[\s\S]*?<\/a\s*>)/;
function sweepSecurity(t) {
  if (t.includes('vulnerability-disclosure')) return [t, 0];
  // Five kit index pages (abstract-canvas, afrofuturism, bollywood-dreams,
  // marina-breeze, mid-century-modern) carry TWO <footer> blocks and the
  // License li lives in the second one — the first-footer match silently
  // skipped them. Pick the first footer that actually holds the license li.
  const blocks = [...t.matchAll(/<footer[\s\S]*?<\/footer>/g)].map((m) => m[0]);
  if (!blocks.length) return [t, -1]; // no footer at all
  const footer = blocks.find((b) => /Licen[cs]e\s*\(MPL/.test(b));
  if (!footer) return [t, -1];
  const lm = footer.match(LIC_LI);
  if (lm) {
    const indent = lm[1];
    const li = `${indent}<li>\n${indent}  <a href="${SEC_URL}" rel="noopener noreferrer">Security</a>\n${indent}</li>\n`;
    return [t.replace(footer, footer.replace(lm[0], li + lm[0])), 1];
  }
  const am = footer.match(LIC_A);
  if (am) {
    const indent = am[1];
    const a = `${indent}<a href="${SEC_URL}" rel="noopener noreferrer">Security</a>\n`;
    return [t.replace(footer, footer.replace(am[0], a + am[0])), 1];
  }
  return [t, -1];
}

// P5/P6: literal old→new swaps tolerant of Prettier wrapping (a mid-sentence
// newline silently defeats single-line literals — fix-license-facts PASS 2).
// The OLD strings must stay byte-faithful to the pre-W-min194 copy or the sweep
// goes vacuous; the NEW strings mirror shared/content.json at this tip.
function litSwap(oldText, newText) {
  const re = new RegExp(
    oldText
      .split(/\s+/)
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('\\s+'),
    'g',
  );
  return (t) => {
    let n = 0;
    const out = t.replace(re, () => {
      n++;
      return newText;
    });
    return [out, n];
  };
}

const REVOCED = [
  [
    'Folder-watcher hashes mtimes, scanner parses S01E02 / (2020) titles, ItemRepository hydrates metadata_json. Add a file, see it appear.',
    'Add a file, see it appear. Phlix watches your folders for changes, recognizes naming like S01E02 and (2020), and fills in the titles, descriptions, and artwork for you — no renaming rituals, no manual entry.',
  ],
  [
    'Weighted-mean NTP offset over 5 samples keeps every device locked to the same frame. Play, pause, seek — everyone moves together.',
    "Watch together, perfectly in step. Phlix keeps every device's playback clock tightly synced, so play, pause, and seek move together for everyone in the room — or an ocean away.",
  ],
  [
    'QualitySelector profiles for mobile-low, mobile-high, web, and tv-4k. libx264/libx265 transcoding (H.264 defaults to CRF 23) with HLS master and variant playlists.',
    "Every device gets the right quality on its own — dedicated profiles for phones, web, and 4K TVs. When a file won't play directly, Phlix transcodes it on the fly with FFmpeg (H.264 defaults to CRF 23, the sweet spot between quality and size) and delivers it as adaptive HLS that rides out network hiccups.",
  ],
  [
    'JWT auth with refresh tokens, Argon2ID password hashing, up to 5 profiles per user, 4- or 6-digit PINs, rating filter from G to NC-17.',
    "One account, up to 5 personal profiles by default, each lockable with a 4- or 6-digit PIN. Passwords are protected with Argon2ID — today's strongest widely recommended hashing — and sign-ins stay secure with tokens that refresh themselves. Rating filters from G to NC-17 keep kids' profiles to kids' content.",
  ],
  [
    "ChannelManager, GuideManager, and Recorder give you scheduled recordings and a guide that doesn't make you click through menus.",
    "Watch, pause, and record live TV. Schedule a recording once and it happens on time; the on-screen guide opens straight to what's on now — no clicking through menus.",
  ],
  [
    "ContentDirectory, AvTransport, and a DeviceRegistry mean your old smart TV doesn't need a new app.",
    'Phlix speaks DLNA — the streaming standard already built into most older smart TVs, game consoles, and receivers — so the devices you own can play your library with no app to install.',
  ],
  [
    'LifecycleInterface + manifest schema. Install a plugin from Settings → Plugins and enable it. See phlix-plugin-example.',
    'Install plugins straight from Settings → Plugins and switch them on — extra metadata sources, account scrobblers, and add-ons. Want to build your own? A versioned contract and a minimal starter repo (phlix-plugin-example) show you the way in.',
  ],
  [
    'Sign in once. Reverse-tunnel relay handles NAT. Fully self-hostable — you run the hub, you own the relay.',
    'The hub is a small server you run in the cloud that connects your devices to your home server — no ports to open, no third-party tunnel. Sign in once and watch your library from anywhere. You run the hub, you own the relay.',
  ],
  [
    'Open-source media, on your terms.',
    'Open-source media, on your terms — free to use, no subscription. You pay only for your own hardware and bandwidth.',
  ],
  // M-WEBSITE-18/19 (review website__pm m2/m4): the roster bullet named four
  // device apps + DLNA site-wide; the shipped Linux console and the browser
  // portal were silently dropped. New text ends in DLNA — the shape law 13's
  // roster acquittal keys on — and makes no hub-mode claim. Mirrors
  // pitch_bullets in shared/content.json exactly.
  [
    'Native clients on Roku, Samsung Tizen, Windows, Mobile, plus any DLNA device',
    'Native apps for Roku, Samsung Tizen, Windows, Mobile (beta), and the Linux console — plus the web portal and any DLNA device',
  ],
].map(([o, n]) => litSwap(o, n));

// ROSTER-CLAIMS — (M-WEBSITE-18/19) per-kit narrative sentences that count the
// SSOT client roster rather than the page's own grid. Page-internal counts
// ("Five stations, five materials", download-card/section tallies) stay
// truthful against their own cards and are deliberately NOT swept — extending
// the per-kit client card grids is an authoring wave (cure-spec in the W-min197
// report). Not in content.json: hand-authored kit prose.
const ROSTER_CLAIMS = [
  [
    'Five clients that talk to the server you control',
    'Seven clients that talk to the server you control',
  ],
].map(([o, n]) => litSwap(o, n));

// ROSTER_BETA — (WEB-S1 follow-on) the SSOT bullet now marks Mobile as beta
// ("Windows, Mobile (beta), and the Linux console"). Kit pages already swept to
// the pre-beta wording get the marker; the beta-marked text no longer matches,
// so the pass is idempotent. Whitespace-tolerant via litSwap.
const ROSTER_BETA = [
  ['Windows, Mobile, and the Linux console', 'Windows, Mobile (beta), and the Linux console'],
].map(([o, n]) => litSwap(o, n));

// NEAR_ROSTERS — (M-WEBSITE-18/19) the six kit-voiced roster sentences where the
// SSOT bullet survived with small tail ornaments ((beta) markers, &nbsp;, strong
// splits, kit metaphors). Targeted, context-anchored, whitespace-tolerant rules;
// each replacement keeps the kit's own tail and stays hub-word-free / DLNA-
// terminated (law 13 acquittal shapes). The four meta og:description carriers on
// clients pages and page-internal grid counts stay authored against their own
// cards — authoring-wave disclosure in the W-min197 report, not swept.
const NEAR_ROSTERS = [
  [
    /Native\s+clients\s+on\s+Roku,\s+Samsung\s+Tizen,\s+Windows,\s+Mobile<\/strong>,\s+plus\s+any\s+DLNA\s+device/g,
    'Native apps for Roku, Samsung Tizen, Windows, Mobile (beta), and the Linux console</strong>, plus the web portal and any DLNA device',
  ],
  [
    /Native\s+clients\s+on\s+Roku,\s+Samsung\s+Tizen,\s+Windows,\s+Mobile\s+\(beta\)<\/strong>,\s+plus\s+any\s+DLNA\s+device/g,
    'Native apps for Roku, Samsung Tizen, Windows, Mobile (beta), the Linux console and the web portal</strong>, plus any DLNA device',
  ],
  [
    /Native\s+clients\s+on\s+Roku,\s+Samsung\s+Tizen,\s+Windows,\s+Mobile,\s+plus\s+any\s+DLNA&nbsp;device/g,
    'Native apps for Roku, Samsung Tizen, Windows, Mobile (beta), and the Linux console — plus the web portal and any DLNA&nbsp;device',
  ],
  [
    /Native\s+clients\s+on\s+Roku,\s+Samsung\s+Tizen,\s+Windows,\s+Mobile\s+\(beta\),\s+plus\s+any\s+DLNA\s+device/g,
    'Native apps for Roku, Samsung Tizen, Windows, Mobile (beta), the Linux console and the web portal — plus any DLNA device',
  ],
  [
    /Native\s+clients\s+on\s+Roku,\s+Samsung\s+Tizen,\s+Windows,\s+and\s+mobile\s+\(beta\)\.\s+Plus\s+any\s+DLNA\s+device\s+you\s+already\s+own/g,
    'Native apps for Roku, Samsung Tizen, Windows, mobile (beta), the Linux console and the web portal. Plus any DLNA device you already own',
  ],
  [
    /Native\s+clients\s+on\s+Roku,\s+Samsung\s+Tizen,\s+Windows,\s+and\s+Mobile\s+\(iOS\s*\+\s*Android\)\s+—\s+plus\s+any\s+DLNA\s+device\s+that\s+shares\s+your\s+network\.\s+Five\s+sanctuaries/g,
    'Native apps for Roku, Samsung Tizen, Windows, Mobile (iOS + Android), the Linux console and the web portal — plus any DLNA device that shares your network. Seven sanctuaries',
  ],
];

// RENATIVES — (P11, M-WEBSITE-18/19 W-min197 §19.14 re-adjudication) the native-
// client COUNT tokens bound to the noun by law 5's engine: four→five now that the
// Linux console client (phlix-console-client, shipped + localized) joins the
// lineup. Lookahead-only rules: they rewrite the number and leave the noun text
// exactly as the kit wrote it; case-shaped so prose keeps its shape (Four→Five).
// Idempotent: the post-swap digit/word no longer matches. Cross-element and kit-
// voice pairings the raw lookahead cannot see come back as reds from
// test/variant-copy-truth law 5 and are fixed by hand — this pass is the floor.
const RENATIVES = [
  [/\b4(?=[\s\u00a0]+[Nn]ative(?:[\s\u00a0]+[A-Za-z][\w-]*){0,2}[\s\u00a0]+[Cc]lients?\b)/g, '5'],
  [
    /\bFour(?=[\s\u00a0]+[Nn]ative(?:[\s\u00a0]+[A-Za-z][\w-]*){0,2}[\s\u00a0]+[Cc]lients?\b)/g,
    'Five',
  ],
  [
    /\bfour(?=[\s\u00a0]+[Nn]ative(?:[\s\u00a0]+[A-Za-z][\w-]*){0,2}[\s\u00a0]+[Cc]lients?\b)/g,
    'five',
  ],
  // Cross-element stat-grid shapes: the count lives in its own node and the noun
  // in the sibling label — the hop window matches what law 5 sees after markup
  // collapses, so these pairings move with the floor.
  [/\b4(?=<\/(?:div|span|p|dd|dt|strong|em|b)>[\s\S]{0,60}?(?:[Nn]ative\s+[Cc]lients?\b))/g, '5'],
  [
    /\bFour(?=<\/(?:div|span|p|dd|dt|strong|em|b)>[\s\S]{0,60}?(?:[Nn]ative\s+[Cc]lients?\b))/g,
    'Five',
  ],
  [
    /\bfour(?=<\/(?:div|span|p|dd|dt|strong|em|b)\s*>[\s\S]{0,60}?(?:[Nn]ative\s+[Cc]lients?\b))/g,
    'five',
  ],
  // Prettier's tag-split shape: >4</span\n> then the label span — the closing
  // tag may be broken across lines before its '>'.
  [/\b4(?=<\/(?:span|div|p|h3)\s*\n\s*>[\s\S]{0,160}?(?:[Nn]ative\s+[Cc]lients?\b))/g, '5'],
  [/\bFour(?=<\/(?:span|div|p|h3)\s*\n\s*>[\s\S]{0,160}?(?:[Nn]ative\s+[Cc]lients?\b))/g, 'Five'],
  [/\bfour(?=<\/(?:span|div|p|h3)\s*\n\s*>[\s\S]{0,160}?(?:[Nn]ative\s+[Cc]lients?\b))/g, 'five'],
  // Heading-number shapes: the count stands alone inside its heading node and
  // the next element's text starts with the noun (speakeasy-gold proof-card).
  [/\b4(?=\s*<\/h3>\s*<p\s*>[\s\S]{0,24}?Native\s+clients)/g, '5'],
  // Label-first shapes: <dt>Native clients</dt><dd>[count-word] — …</dd> and the
  // kit stat object with label "Native Clients" and a digit value.
  [/((?:[Nn]ative\s+[Cc]lients?)<\/dt>\s*<dd>)Four\b/g, '$1Five'],
  [/((?:[Nn]ative\s+[Cc]lients?)<\/dt>\s*<dd>)four\b/g, '$1five'],
  [/(label:\s*"Native Clients",\s*value:\s*")4("\s*})/g, '$15$2'],
];

// P5b near-verbatim families (M-WEBSITE-07 census tail): kit re-casts that kept
// the old jargon inside their own sentence shapes ("Sign in once. Reverse-tunnel
// relay handles NAT. Fully self-hostable." ×190; "LifecycleInterface + manifest
// schema" ×285 as meta/lead fragments; Folder-watcher/Weighted-mean/… openers).
// Phrase-level, case-shaped replacements that preserve the kit's own tail.
// Ordered specific-before-generic. Whitespace is \s+-tolerant (Prettier owns
// wrapping). Idempotent: no replacement re-matches any pattern. Decorative chips
// (<span class="wall-chip">AvTransport</span>), the mobile-low/tv-4k profile
// enumerations on deep about pages, and code samples (`implements
// LifecycleInterface {`) are deliberately out of scope: visible-styled widgets,
// factual option names, and developer documentation respectively.
const PHRASES = [
  [
    /The\s+Hub's\s+reverse-tunnel\s+relay\s+handles\s+NAT\s+traversal/g,
    'The Hub reaches your home server through an encrypted relay',
  ],
  [
    /\b([Rr])everse-tunnel\s+relay\s+handles\s+(?:the\s+)?NAT(?:\s+traversal)?\b/g,
    (m, c) =>
      `${c === 'R' ? 'A' : 'a'} relay you run reaches your home server without opening ports`,
  ],
  [
    /([Ww])eighted-mean\s+NTP\s+offset\s+over\s+\d+\s+samples/g,
    (m, c) => `${c === 'W' ? 'A' : 'a'} tightly-synchronized playback clock`,
  ],
  [/Weighted-mean\s+NTP\s+timing/g, 'Tight playback timing'],
  [/Folder-watcher\s+hashes\s+mtimes/g, 'Phlix watches your folders for changes'],
  // r2 (W-min194 review): the P5b era-rule [/scanner parses/ → 'recognizes']
  // shipped "the scanner parses" as "the recognizes" wherever the kit sentence
  // carried its own subject. These two rules repair the artifact and forbid
  // the recurrence; the bare rule below stays for the comma-list form
  // ("…for changes, scanner parses…") where the subject is elided.
  [/([Tt])he\s+scanner\s+parses/g, (m, c) => `${c}he scanner recognizes`],
  [/([Tt])he\s+recognizes/g, (m, c) => `${c}he scanner recognizes`],
  [/scanner\s+parses/g, 'recognizes'],
  [
    /ItemRepository\s+hydrates\s+metadata_json/g,
    'Phlix fills in titles, artwork, and descriptions',
  ],
  [/JWT\s+auth\s+with\s+refresh\s+tokens/g, 'secure sign-in that renews itself'],
  [
    /ChannelManager,\s+GuideManager,\s+and\s+Recorder/g,
    'Built-in scheduling, the guide, and the recorder',
  ],
  [
    /ContentDirectory\s+and\s+AvTransport\s+over\s+DLNA/g,
    'the DLNA directory and transport protocols',
  ],
  [
    /ContentDirectory,\s+AvTransport,\s+and\s+a\s+DeviceRegistry/g,
    'the DLNA directory and transport protocols',
  ],
  [/ContentDirectory\s+and\s+AvTransport/g, 'the DLNA directory and transport protocols'],
  [
    /QualitySelector\s+profiles\s+for\s+mobile-low,\s+mobile-high,\s+web,\s+and\s+tv-4k/g,
    'Dedicated quality profiles for phones, web, and 4K TVs',
  ],
  [/QualitySelector\s+profiles/g, 'quality profiles'],
  [/libx264\/libx265\s+transcoding/g, 'FFmpeg transcoding'],
  [/LifecycleInterface\s+\+\s+manifest\s+schema/g, 'A versioned plugin contract'],
  [/Implement\s+the\s+LifecycleInterface\b/g, 'Implement the plugin contract'],
  [/Implement\s+LifecycleInterface\b/g, 'Implement the plugin contract'],
  [/implement\s+LifecycleInterface\b/g, 'implement the plugin contract'],
];
function sweepPhrases(t) {
  let n = 0;
  for (const [re, repl] of PHRASES) {
    t = t.replace(re, (...args) => {
      n++;
      return typeof repl === 'function' ? repl(...args) : repl;
    });
  }
  return [t, n];
}

// P8 differentiator + BYO extensions (M-WEBSITE-11/15/20, W-min196): grow the
// just-revoiced bodies and pitch bullet with the facts the review says have no
// marketing surface — OIDC/LDAP/passkeys (server src/Plugins/{Oidc,Ldap},
// WebAuthn F7 quintet), VAAPI hardware profiles (config/hwaccel_profiles.php),
// hub federation Ed25519 proof-of-key (hub H-4/H-5), named scrobble plugins,
// and the explicit bring-your-own-media line. OLD literals are this tip's new
// bodies; they mirror shared/content.json byte-for-byte.

// Like litSwap, but for EXTENDED pairs whose NEW text literally begins with
// the OLD text (a grown sentence). Without the lookahead the grown shape would
// re-match its own output on the next run — the house idempotency law.
function litGrow(oldText, newText) {
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tail = newText.startsWith(oldText) ? newText.slice(oldText.length) : '';
  const tailGuard = tail
    ? '(?!\\s+' + tail.trim().split(/\s+/).slice(0, 4).map(esc).join('\\s+') + ')'
    : '';
  const re = new RegExp(oldText.split(/\s+/).map(esc).join('\\s+') + tailGuard, 'g');
  return (t) => {
    let n = 0;
    const out = t.replace(re, () => {
      n++;
      return newText;
    });
    return [out, n];
  };
}

const EXTENDED = [
  [
    '100% self-hostable — your library never leaves your hardware unless you say so',
    'Bring your own media — Phlix plays the files you own, on hardware you control, and your library never leaves it unless you say so. Free and open source; no subscription, no catalog to buy',
  ],
  [
    "One account, up to 5 personal profiles by default, each lockable with a 4- or 6-digit PIN. Passwords are protected with Argon2ID — today's strongest widely recommended hashing — and sign-ins stay secure with tokens that refresh themselves. Rating filters from G to NC-17 keep kids' profiles to kids' content.",
    "One account, up to 5 personal profiles by default, each lockable with a 4- or 6-digit PIN. Passwords are protected with Argon2ID — today's strongest widely recommended hashing — and sign-ins stay secure with tokens that refresh themselves. Rating filters from G to NC-17 keep kids' profiles to kids' content. Bring your existing identity too: OIDC, LDAP, GitHub, and passkeys all work, so Phlix fits the sign-in you already run.",
  ],
  [
    "Every device gets the right quality on its own — dedicated profiles for phones, web, and 4K TVs. When a file won't play directly, Phlix transcodes it on the fly with FFmpeg (H.264 defaults to CRF 23, the sweet spot between quality and size) and delivers it as adaptive HLS that rides out network hiccups.",
    "Every device gets the right quality on its own — dedicated profiles for phones, web, and 4K TVs. When a file won't play directly, Phlix transcodes it on the fly with FFmpeg (H.264 defaults to CRF 23, the sweet spot between quality and size) and delivers it as adaptive HLS that rides out network hiccups. If your server has a compatible Intel or AMD GPU, hardware profiles run the heavy work on it instead of the CPU.",
  ],
  [
    'Install plugins straight from Settings → Plugins and switch them on — extra metadata sources, account scrobblers, and add-ons. Want to build your own? A versioned contract and a minimal starter repo (phlix-plugin-example) show you the way in.',
    "Install plugins straight from Settings → Plugins and switch them on — Trakt and Last.fm keep your watch history in step on services you already use (that's what scrobbling means), extra metadata providers sharpen artwork and subtitles, and more add-ons ship every month. Want to build your own? A versioned contract and a minimal starter repo (phlix-plugin-example) show you the way in.",
  ],
  [
    'The hub is a small server you run in the cloud that connects your devices to your home server — no ports to open, no third-party tunnel. Sign in once and watch your library from anywhere. You run the hub, you own the relay.',
    'The hub is a small server you run in the cloud that connects your devices to your home server — no ports to open, no third-party tunnel. Sign in once and watch your library from anywhere. You run the hub, you own the relay. Hubs can even link up with each other, each proving its identity with an Ed25519 signature.',
  ],
].map(([o, n]) => litGrow(o, n));

// P17 identity-provider roster (WEB-12): add GitHub sign-in to the auth body's
// provider list. NEW text never re-matches OLD (house idempotency law).
const IDP_ROSTER_OLD = /OIDC,\s+LDAP,\s+and\s+passkeys/g;
const IDP_ROSTER_NEW = 'OIDC, LDAP, GitHub, and passkeys';
function sweepIdpRoster(t) {
  let n = 0;
  const out = t.replace(IDP_ROSTER_OLD, () => {
    n++;
    return IDP_ROSTER_NEW;
  });
  return [out, n];
}

// P18 (S-website-28) — the marketed install command fetched `master`, a moving
// target: what a reader copies today is not what shipped when we wrote it, and
// `curl | sudo bash` asked them to trust whatever was there. Pin the fetch to
// the newest server tag, publish the script's SHA-256 beside the command, and
// state the installer's run modes truthfully. The r1 re-voice ("only when you
// pass -y") was itself false-to-behavior: v1.2.3 auto-detects a TTY and runs
// unattended when piped with no flag at all, so the clause now names both
// modes. The three passes are intrinsic-idempotent: the pinned URL never
// re-matches the master literal, the revoiced clause carries neither the
// "fully unattended" nor the "only when you pass" trigger, and the checksum
// paragraph guards on the hash token itself.
const INSTALL_REF_OLD = 'phlix-server/master/scripts/install.sh';
const INSTALL_REF_NEW = 'phlix-server/v1.2.3/scripts/install.sh';
const INSTALL_SHA256 = '0fa7962f3cb87b1c0179e8ff85f84c7e174b8e334423b9bdd1944cd90056348c';
const INSTALL_VERIFY_CMD = `curl -fsSL https://raw.githubusercontent.com/detain/${INSTALL_REF_NEW} | sha256sum`;
const INSTALL_CHECKSUM_P = `<p>Pinned to server tag <code>v1.2.3</code> — check the download before you run it: <code>${INSTALL_VERIFY_CMD}</code> must print <code>${INSTALL_SHA256}</code>.</p>`;
function sweepInstallRef(t) {
  const n = t.split(INSTALL_REF_OLD).length - 1;
  if (!n) return [t, 0];
  return [t.split(INSTALL_REF_OLD).join(INSTALL_REF_NEW), n];
}
// Clause family, whitespace-tolerant across the corpus's wraps. Two arms, one
// honest output: the original claim family — "runs fully unattended when piped
// or given X" and "runs fully unattended with X" — and the r1 re-voice family
// — "runs unattended only when you pass X" — which was itself false (the
// pinned v1.2.3 install.sh auto-detects a TTY: piped stdin runs unattended
// with NO flag; -y only forces non-interactivity). Both arms re-voice to the
// behavior-true clause, which contains neither trigger word, so the pass is
// intrinsically idempotent. X is -y plain or -y inside any <code> shape. Also
// the popcorn-palace meta description family: "One command, fully unattended."
const UNATTENDED_CLAUSE =
  /runs\s+fully\s+unattended\s+(?:when\s+piped\s+or\s+given|with)\s+(<code[^>]*>\s*-y\s*<\/code>|-y)|runs\s+unattended\s+only\s+when\s+you\s+pass\s+(<code[^>]*>\s*-y\s*<\/code>|-y)/g;
const UNATTENDED_META = /One command, fully unattended\./g;
function sweepUnattendedVoice(t) {
  let n = 0;
  let out = t.replace(UNATTENDED_CLAUSE, (_m, origY, r1Y) => {
    n++;
    return `runs unattended when piped or given ${origY ?? r1Y} — check the download against the SHA-256 above first`;
  });
  out = out.replace(UNATTENDED_META, () => {
    n++;
    return 'One pinned, checksummed command.';
  });
  return [out, n];
}
// P20 (website-010, S-web-009) — verify above the run. The P18 paragraph
// shipped BELOW the `curl | sudo bash` one-liner: a top-down reader copies the
// runnable command before meeting the check that gates it. The paragraph now
// anchors on the primary command block's OPENING: a page carrying no paragraph
// gets it inserted above (installChecksumInserted, the P18 duty re-homed), and
// a page carrying it below the command has the paragraph moved up
// (installVerifyMoved). The command finder walks the pinned URL in TEXT
// position — a copy button's data-copy="…" is markup, not the command a reader
// sees — whose tag-stripped tail begins `| sudo bash` with no `-s` tail, so the
// with_https variant and the `| sha256sum` verify twin never match. From the
// URL it walks back over a contiguous run of opening phrasing/code tags, then
// climbs out of any still-open one so the <p> never lands inside the command's
// own markup nor in an illegal container. Pages whose block shape the walk
// cannot resolve are reported (installChecksumMisses), never guessed at.
// Idempotence is positional and one-way: once the paragraph precedes its
// command the test can never re-fire, so hand-authored copy that already sits
// above its command (the root landing's variants, kit specials) is a fixed
// point, while every below-the-run carrier converges to the verified-first
// order.
const INSTALL_URL = `https://raw.githubusercontent.com/detain/${INSTALL_REF_NEW}`;
const INSTALL_CMD_HEAD = 'curl -fsSL';
// Tags whose content cannot legally (or sanely) host a <p> sibling: the
// walk-back consumes their opening tags, the climb-out escapes them.
const VERIFY_ABOVE_CLIMB = [
  'pre',
  'code',
  'p',
  'span',
  'a',
  'button',
  'em',
  'strong',
  'i',
  'b',
  'label',
  'small',
  'tt',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
];
function lastUnclosedOpener(t, pos, name) {
  const opens = [...t.slice(0, pos).matchAll(new RegExp('<' + name + '(?=[\\s>/])', 'g'))];
  const closes = [...t.slice(0, pos).matchAll(new RegExp('</' + name + '\\s*>', 'g'))].length;
  return opens.length > closes ? opens[opens.length - 1].index : -1;
}
// The primary command block's opening, from a pinned-URL text occurrence.
// Three stages, each protecting the command's contiguity (the paragraph may
// never splice INTO the visible command — an autumn-harvest-shape block keeps
// `curl -fsSL` in the same text run as its URL, and a naive tag-walk-back
// swallows it): (1) absorb the command's own head text — bare runs and
// balanced phrasing pairs (<span>curl -fsSL</span>) whose flattened interior
// continues the head; stop at any other text or opening tag; (2) consume a
// contiguous run of OPENING tags (the block's own wrappers); stop at a closing
// tag — a sibling's; (3) climb out of any container still open at that point,
// so the <p> never lands inside a <pre>/<code>/<p>/heading.
function walkBackToBlockStart(t, u) {
  const skipWs = (p) => {
    while (p > 0 && /\s/.test(t[p - 1])) p--;
    return p;
  };
  let pos = u;
  let acc = ''; // head text absorbed so far, reading order
  for (;;) {
    const p = skipWs(pos);
    if (p === 0) {
      pos = 0;
      break;
    }
    if (t[p - 1] !== '>') {
      // a text token ending at p
      const start = t.lastIndexOf('>', p - 1) + 1;
      const flat = t.slice(start, p).replace(/\s+/g, ' ').trim();
      if (!flat) {
        pos = start;
        continue;
      }
      const next = flat + (acc ? ' ' + acc : '');
      if (!INSTALL_CMD_HEAD.startsWith(next)) break;
      acc = next;
      pos = start;
      continue;
    }
    const open = t.lastIndexOf('<', p - 1);
    if (open < 0) break;
    const tag = t.slice(open, p);
    const close = /^<\/([a-z0-9]+)\s*>$/i.exec(tag);
    if (!close) break; // opening tag: the head text is not behind it
    // a balanced phrasing pair whose interior continues the head
    const q = skipWs(open);
    const opOpen = t.lastIndexOf('<', q - 1);
    if (opOpen < 0) break;
    const opener = t.slice(opOpen, q);
    if (!new RegExp('^<' + close[1] + '(?=[\\s>/])[^>]*>$', 'i').test(opener)) break;
    const interior = t
      .slice(opOpen + opener.length, open)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!interior) {
      pos = opOpen;
      continue;
    }
    const next = interior + (acc ? ' ' + acc : '');
    if (!INSTALL_CMD_HEAD.startsWith(next)) break;
    acc = next;
    pos = opOpen;
  }
  for (;;) {
    const p = skipWs(pos);
    if (p === 0) {
      pos = 0;
      break;
    }
    if (t[p - 1] !== '>') break;
    const open = t.lastIndexOf('<', p - 1);
    if (open < 0) break;
    if (/^<\//.test(t.slice(open, p))) break; // a sibling's closer: the block starts here
    pos = open;
  }
  for (let g = 0; g < 8; g++) {
    let nxt = -1;
    for (const name of VERIFY_ABOVE_CLIMB) {
      const c = lastUnclosedOpener(t, pos, name);
      if (c >= 0 && c < pos && c > nxt) nxt = c;
    }
    if (nxt < 0) break;
    pos = nxt;
  }
  return pos;
}
// Every primary-install-command block start, in document order.
function commandBlockStarts(t) {
  const starts = [];
  for (let u = t.indexOf(INSTALL_URL); u >= 0; u = t.indexOf(INSTALL_URL, u + INSTALL_URL.length)) {
    if (t.lastIndexOf('>', u) < t.lastIndexOf('<', u)) continue; // inside a tag: an attribute, not a command
    const flat = t
      .slice(u + INSTALL_URL.length, u + INSTALL_URL.length + 320)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ');
    if (!/^\s*\|\s*sudo bash(?! -s)/.test(flat)) continue; // verify twin, with_https, prose mentions
    starts.push(walkBackToBlockStart(t, u));
  }
  return starts;
}
function sweepInstallChecksum(t) {
  if (!t.includes(INSTALL_SHA256)) {
    const starts = commandBlockStarts(t);
    if (!starts.length) return [t, -1];
    const pos = starts[starts.length - 1];
    return [t.slice(0, pos) + INSTALL_CHECKSUM_P + '\n' + t.slice(pos), 1];
  }
  const sha = t.indexOf(INSTALL_SHA256);
  const pOpens = [...t.slice(0, sha).matchAll(/<p(?=[\s>])/g)];
  const pEndTok = t.indexOf('</p>', sha);
  if (!pOpens.length || pEndTok < 0) return [t, -1];
  const pStart = pOpens[pOpens.length - 1].index;
  const before = commandBlockStarts(t).filter((s) => s < pStart);
  if (!before.length) return [t, 0]; // already above its command — the ratchet
  const pos = before[before.length - 1];
  const pEnd = pEndTok + 4;
  const lead = /[ \t]*\r?\n[ \t]*$/.exec(t.slice(0, pStart))?.[0] ?? '';
  const trail = /^[ \t]*\r?\n/.exec(t.slice(pEnd))?.[0] ?? '';
  const cut = t.slice(0, pStart - lead.length) + t.slice(pEnd + trail.length);
  return [cut.slice(0, pos) + INSTALL_CHECKSUM_P + '\n' + cut.slice(pos), 2];
}

// P7: the primary install-command block ends at `sudo bash` closed through any
// of the three shipped shapes (`</code></pre>`, span-wrapped, or a wrapped
// `</code\n>` inside a div). Insert after it, consuming only the closers that
// sit immediately behind so the <p> lands inside the same card.
const RELEASES_URL = 'https://github.com/detain/phlix-server/releases';
const RELEASES_P = `<p>Every Phlix release ships with its changelog — see the <a href="${RELEASES_URL}">latest server releases on GitHub</a> for the current version and what's new.</p>`;
function sweepReleases(t) {
  if (t.includes(RELEASES_URL)) return [t, 0];
  const m = t.match(
    /sudo\s+bash\s*(?:<\/span\s*>)?\s*(?:<\/code\s*>|<\/pre\s*>|<\/p\s*>|<\/div\s*>)/,
  );
  if (!m) return [t, -1];
  const after = m.index + m[0].length;
  const closers = t
    .slice(after)
    .match(/^(\s*<\/pre>)?(\s*<\/p\s*>)?(\s*<\/div>)?(\s*<button[\s\S]{0,120}?<\/button>)?/)[0];
  return [
    t.slice(0, after + closers.length) + '\n' + RELEASES_P + t.slice(after + closers.length),
    1,
  ];
}

// P12 — the plain cost sentence, appended inside footer tagline carriers of
// the 38 deployed kits the W-min194 review measured at zero coverage. Joiner
// law: a carrier ending in sentence punctuation takes the cost as a new
// sentence; a bare prompt-style line (cyber-pursuit's per-page
// "root@phlix:~# cat error.log" taglines) takes it as an em-dash clause so the
// terminal voice survives. Intrinsic idempotence: the grown shape never
// re-matches; classed carriers also guard on 'no subscription'.
const COST_SENTENCE =
  ' Free to use, no subscription. You pay only for your own hardware and bandwidth.';
const COST_CLAUSE =
  ' — free to use, no subscription. You pay only for your own hardware and bandwidth.';
const COST_KITS = new Set([
  'abstract-canvas',
  'art-nouveau-garden',
  'celtic-twilight',
  'chrome-velocity',
  'copper-steampunk',
  'cosmic-odyssey',
  'cottagecore-bloom',
  'cyber-pursuit',
  'demolition-crew',
  'desert-horizon',
  'dia-de-muertos',
  'digital-combat-zone',
  'editorial-underground',
  'egyptian-dusk',
  'festive-lantern',
  'holographic-future',
  'ice-cathedral',
  'inferno',
  'library-amber',
  'manga-studio',
  'marble-atrium',
  'midnight-jazz',
  'neon-noir',
  'nexus-core',
  'pixel-dungeon',
  'quantum-stream',
  'renaissance-atelier',
  'ricochet',
  'solarpunk-eden',
  'soundwave-studio',
  'speakeasy-gold',
  'stardust-observatory',
  'storm-chaser',
  'street-mural',
  'swiss-modernist',
  'velocity-rush',
  'wabi-sabi',
  'wilderness-trail',
]);
function costJoin(pText) {
  return /[.!?]\s*$/.test(pText) ? COST_SENTENCE : COST_CLAUSE;
}
function sweepCostFooters(t) {
  let n = 0;
  let classed = 0;
  t = t.replace(
    /(<p\b[^>]*class="[^"]*\bfooter(?:-{1,2}|_{1,2})tagline\b[^"]*"[^>]*>)([\s\S]*?)(<\/p\s*>)/g,
    (m, open, inner, close) => {
      classed++;
      if (/no\s+subscription/i.test(inner)) return m;
      n++;
      return open + inner + costJoin(inner) + close;
    },
  );
  if (classed) return [t, n];
  // Unclassed footer carriers: three kits ship a footer sentence the class
  // matcher cannot see. Element-anchored (brand div / inline-styled p /
  // copyright p), footer-region scoped — the same sentences appear as hero
  // copy outside it and are not taglines.
  const fi = t.indexOf('<footer');
  if (fi === -1) return [t, 0];
  const footer = t
    .slice(fi)
    .replace(
      /(<div class="site-footer__brand">\s*<img[^>]*\/?>\s*<p>)([\s\S]*?)(<\/p\s*>)/g,
      (m, open, inner, close) => {
        if (/no\s+subscription/i.test(inner)) return m;
        n++;
        return open + inner + costJoin(inner) + close;
      },
    )
    .replace(
      /(<p style="color: var\(--color-text-muted\); font-size: 0\.9375rem">)([\s\S]*?)(<\/p\s*>)/g,
      (m, open, inner, close) => {
        if (/no\s+subscription/i.test(inner)) return m;
        n++;
        return open + inner + costJoin(inner) + close;
      },
    )
    .replace(/(<p class="footer-copyright">)([\s\S]*?)(<\/p\s*>)/g, (m, open, inner, close) => {
      if (/no\s+subscription/i.test(inner)) return m;
      n++;
      return open + inner + costJoin(inner) + close;
    });
  return n ? [t.slice(0, fi) + footer, n] : [t, 0];
}

// P13 — the rostered British-stem cure (TW-080). `organisation` and
// `programme` were never in BRIT because sweeping them corpus-wide would
// convict SANCTIONED voice: cosmic-horror's kit declares British spelling
// ("colour"), art-nouveau-garden's declares "programme", and speakeasy-gold's
// kit holds jazz-era programme phrase copy. Those carriers (and everything
// else not listed here) stay untouched; the roster below is the measured set
// of UNSANCTIONED visible carriers (no kit declaration), re-grounded at this
// tip. Stems match whole words only, so "programmed"/"programmes" never
// rematch, and restyle carries capitalization.
const BRIT_ROSTER_STEMS = [
  ['organisation', 'organization'],
  ['programme', 'program'],
];
const BRIT_ROSTER = new Set([
  'sites/abstract-canvas/about.html', // "GitHub organisation" x2 (community section + link label)
  'sites/ice-cathedral/about.html', // "GitHub organisation."
  'sites/swiss-modernist/about.html', // "GitHub organisation."
  'sites/space-station/about.html', // "GitHub organisation" x2 (same family as abstract-canvas)
  'sites/stardust-observatory/about.html', // "detain organisation on GitHub" x2 (same section, re-voiced)
  'sites/library-amber/hub.html', // "organisations who need" — kit declares no British voice
  'sites/neon-blossom/features.html', // "programme guide" + "Click a programme" (corpus form is "program guide")
  'sites/bollywood-dreams/movie-night-guide.html', // "the evening's programme in advance"
  'sites/renaissance-atelier/features.html', // "The evening programme is waiting"
]);
function sweepBritRoster(t) {
  let n = 0;
  for (const [uk, us] of BRIT_ROSTER_STEMS) {
    t = t.replace(new RegExp(`\\b${uk}(s)?\\b`, 'gi'), (m, plural) => {
      n++;
      return restyle(us, m) + (plural ? 's' : '');
    });
  }
  return [t, n];
}

// P14 — mobile acquisition CTA (TW-083). Population: download pages that
// href-link the mobile repo root (exact href, closing quote) and do not yet
// carry the /releases form. Mechanism: prepend a releases anchor riding the
// page's own btn-primary idiom, immediately BEFORE the existing repo link,
// so releases is the acquisition action and the repo link survives as the
// secondary (every structural pin in
// test/mobile-acquisition-structure.test.mjs keys off the repo href or the
// /releases presence and stays green). The anchor match is the FIRST mobile
// repo-root <a> opening tag; [^>]* cannot hop a '>' so the match stays
// inside one tag even when Prettier wraps attributes across lines.
const MOBILE_REPO = 'https://github.com/detain/phlix-mobile-client';
const MOBILE_RELEASES = `${MOBILE_REPO}/releases`;
const MOBILE_A_OPEN = new RegExp(`([ \\t]*)(<a\\b[^>]*href="${MOBILE_REPO}"[^>]*>)`);
const MOBILE_ANCHOR = (indent) =>
  `${indent}<a href="${MOBILE_RELEASES}" class="btn btn-primary" rel="noopener noreferrer">Download the APK</a>\n`;
function sweepMobileAcquisition(t) {
  if (t.includes(MOBILE_RELEASES)) return [t, 0]; // cured (idempotence + the four M8 shapes)
  if (!t.includes(`href="${MOBILE_REPO}"`)) return [t, 0]; // outside the population
  const m = t.match(MOBILE_A_OPEN);
  if (!m) return [t, -1]; // repo href present but no anchor shape matched — report, never invent
  const idx = m.index + m[1].length;
  return [t.slice(0, idx) + MOBILE_ANCHOR(m[1]) + t.slice(idx), 1];
}

// P15 — installer env-key name cure (TW-084). Literal token swap; the old
// name cannot survive, so re-running is inert. Applied to every swept file
// (49 site carriers) and to shared/content.json in the tail block (the SSOT).
function sweepSecretKey(t) {
  const n = (t.match(/PHLIX_SECRET_KEY/g) ?? []).length;
  return n ? [t.replaceAll('PHLIX_SECRET_KEY', 'JWT_SECRET'), n] : [t, 0];
}

// P19 (S-website-33) — one clipboard feedback string across the corpus
// (phlix-website-043). The install-code copy button answered the same action
// in four voices: "Copied!" (21 kits), a clipped "Copied" (8), a shouting
// "COPIED!" (3) and a bare "Failed" for the failure leg (1 at census; the
// family had grown to 12 by tip, plus ricochet's "Failed to copy" toast).
// The corpus now answers with one canonical pair — 'Copied to clipboard.' /
// 'Copy failed.' — everywhere the feedback WORD is displayed: textContent
// assignments, aria-label feedback, the toast call, cyber-pursuit's
// colour-span embed and velocity-x's template-literal word line. Kit
// identity rides the surrounding colour (cyber-pursuit's primary-colour
// span, apex-predator's success background, each kit's own label restore),
// never the words — that is the finding's "kit colour, not kit words".
// Every arm anchors on the assignment/call shape, never a bare quoted
// token, so the affordance labels ("Copy to clipboard", "Copy install
// command"), the CSS class names (classList.add('copied'),
// 'install-box__copy--copied') and console diagnostics ("Copy failed:" in
// a console.warn) can never match. CLIPBOARD_ALLOW is the finding's
// bless-the-divergence valve: a site listed there keeps its own voice by
// adjudication, not by drift, and is skipped wholesale. Currently empty —
// every kit adopted the canonical pair at this tip.
const CLIPBOARD_ALLOW = new Set();
const CLIPBOARD_ARMS = [
  // Success voices on the displayed assignment.
  [/(\.textContent\s*=\s*)(['"])Copied!\2/g, '$1$2Copied to clipboard.$2'],
  [/(\.textContent\s*=\s*)(['"])Copied\2/g, '$1$2Copied to clipboard.$2'],
  [/(\.textContent\s*=\s*)(['"])COPIED!\2/g, '$1$2Copied to clipboard.$2'],
  [/(\.textContent\s*=\s*)(['"])COPIED\2/g, '$1$2Copied to clipboard.$2'],
  [/(\.textContent\s*=\s*)(['"])copied\2/g, '$1$2Copied to clipboard.$2'],
  // Failure voice on the displayed assignment.
  [/(\.textContent\s*=\s*)(['"])Failed\2/g, '$1$2Copy failed.$2'],
  // Aria feedback (festive-lantern's shout, premiere-lens's bare canonical).
  [/(setAttribute\(\s*['"]aria-label['"]\s*,\s*)(['"])Copied!\2/g, '$1$2Copied to clipboard.$2'],
  [
    /(setAttribute\(\s*['"]aria-label['"]\s*,\s*)(['"])Copied to clipboard\2/g,
    '$1$2Copied to clipboard.$2',
  ],
  // Toast feedback (ricochet): canonical words, wrong terminators.
  [/showToast\(\s*(['"])Copied to clipboard!\1/g, 'showToast($1Copied to clipboard.$1'],
  [/showToast\(\s*(['"])Failed to copy\1/g, 'showToast($1Copy failed.$1'],
  // Colour-span embed (cyber-pursuit): the kit colour stays, the word moves.
  [/(>)\s*Copied!\s*(<\/span>)/g, '$1Copied to clipboard.$2'],
  // Template-literal word line (velocity-x): the check-svg markup is untouched.
  [/^([ \t]*)Copied[ \t]*$/gm, '$1Copied to clipboard.'],
];
function sweepClipboardVoices(t) {
  let n = 0;
  for (const [re, newText] of CLIPBOARD_ARMS) {
    const hit = t.match(re);
    if (hit) {
      n += hit.length;
      t = t.replace(re, newText);
    }
  }
  return [t, n];
}

// P16 — install copy overpromises HTTPS on the default one-liner (TW-092, w20).
// A bare `curl … | sudo bash` run sets up an HAProxy frontend serving PLAIN HTTP
// on :80; the Let's Encrypt leg (certbot + the :443 frontend binds) fires only
// when the run passes --domain and --admin-email (or explicit --tls). Authority:
// phlix-server scripts/install.sh at tip 209496d6 — TLS_ENABLED=yes is set in
// exactly those two flag branches (:1854/:1858; the --tls guard die sits at
// :1853) and the certbot call sits inside the TLS_ENABLED guard (:2321). The
// shipped copy promised a default/auto-renewing
// certificate and advertised ":80/:443" as default ports across the content.json
// SSOT, the root landing and the kit mirrors. Specialized shapes run before the
// generic tails so nothing lands half-cured; every pass is idempotent — the
// replacements carry no "Let's Encrypt" token and no verb+HTTPS adjacency, the two
// anchors every pattern requires. Honest opt-in sentences are excluded by design:
// sentence-initial "Provision HTTPS" labels (case-sensitive verbs), the infinitive
// "…to provision HTTPS…" (lookbehind), the conditional "if you passed --domain",
// and the already-honest "optional HTTPS proxy with Let's Encrypt" (lookbehind).
// Both lookbehinds tolerate prettier's line wraps ("to\n…provision"), and the
// residual detector below shares the sweep's exact verb body and guards — the
// w20 defect class was a wrapped honest run defeating the single-whitespace
// guard while the detector's weaker verb list printed a clean residual report
// over a tip that was not the sweep's fixed point. test/copy-sweep-stability
// .test.mjs pins the fixed point, the wraps, and the shared-body law.
// The w17 L7 re-cure widens the well with the adjective/enumeration families
// below: every one ships as a single shape source consumed by BOTH its sweep
// construction and its residual arm, so neither side can drift shape-blind
// again; the "fully" lead and the general "handled automatically" wire stay
// sentence- and markup-local on purpose (no "." or "<" inside the run), the
// same clause-binding discipline the verb arms follow.
const HTTPS_LE = "Let(?:'|’|&rsquo;)s\\s+Encrypt";
const HTTPS_OPTIN = 'optional HTTPS via --domain and --admin-email';
const HTTPS_PORT_TAIL =
  '(:443 once HTTPS is provisioned in the same run via --domain and --admin-email)';
const HTTPS_SPECIALS = [
  // velocity-x FAQ: no admin-panel certificate generator exists in the server.
  [
    new RegExp(
      `The\\s+admin\\s+panel\\s+has\\s+a\\s+built-?in\\s+SSL\\s+certificate\\s+generator\\s+via\\s+${HTTPS_LE}\\s+if\\s+you\\s+want\\s+direct\\s+HTTPS\\s+access\\.`,
      'g',
    ),
    `The installer can provision a certificate in the same run when you add --domain and --admin-email, for direct HTTPS access.`,
  ],
  // wilderness-trail index: certificate claim welded to "via HAProxy".
  [
    new RegExp(
      `starts\\s+a\\s+systemd\\s+service\\s+with\\s+an\\s+auto-?renewing\\s+${HTTPS_LE}\\s+certificate\\s+via\\s+HAProxy\\.`,
      'g',
    ),
    `starts a systemd service behind HAProxy with ${HTTPS_OPTIN}.`,
  ],
  // art-nouveau-garden "plain terms" block.
  [
    /sets\s+up\s+a\s+reverse\s+proxy\s+with\s+free\s+HTTPS\s*[—–-]\s*all\s+automatic\./g,
    `sets up a reverse proxy (plain HTTP; ${HTTPS_OPTIN}).`,
  ],
  // movie-camera CTA banner fragments.
  [
    /One\s+command\.\s+Full\s+HTTPS\.\s+Auto-?renewing\s+certificates?\./g,
    `One command. Plain HTTP out of the box — HTTPS with auto-renewing certificates is one flag away (--domain and --admin-email).`,
  ],
  // mid-century-modern closer.
  [
    /HTTPS,\s+database,\s+systemd\s+service\s*[—–-]\s*all\s+yours\./g,
    `Database, systemd service and a plain-HTTP reverse proxy — all yours; HTTPS is one flag away (--domain and --admin-email).`,
  ],
  // stardust-observatory/swiss-modernist: next sentence already states the opt-in.
  [
    /registers\s+a\s+systemd\s+service\s+behind\s+HAProxy\s+with\s+an\s+auto-?renewing\s+certificate\./g,
    'registers a systemd service behind HAProxy.',
  ],
  // atlantis meta: the enumeration head lists HTTPS as included; the generic
  // tail already made the opt-in explicit, so the head token just drops out.
  [/Includes\s+HTTPS,\s+/g, 'Includes '],
  // "…with HAProxy and Let's Encrypt…" list welding (generic tail would orphan it).
  [
    new RegExp(
      `with\\s+HAProxy\\s+and\\s+(?:an?\\s+)?(?:auto-?renewing\\s+)?${HTTPS_LE}(?:\\s+certificates?)?`,
      'g',
    ),
    `with ${HTTPS_OPTIN}`,
  ],
  // "…and HTTPS with Let's Encrypt." enumeration tails.
  [new RegExp(`and\\s+HTTPS\\s+with\\s+${HTTPS_LE}`, 'g'), `and ${HTTPS_OPTIN}`],
];
// Shared verb body + exemption guards: the sweep and the residual detector both
// consume these constants (test/copy-sweep-stability.test.mjs pins the reference
// count), so the detector can never lag the sweep into a silent report again.
// The guards are whitespace-tolerant (`\s*`): prettier may wrap "to\n…provision"
// or "optional HTTPS proxy\n…with" anywhere honest copy sits, and a
// single-whitespace lookbehind there lets the sweep rewrite honest text — the
// non-idempotent tip this lane's review caught. Widening a guard can only
// REMOVE matches, so the swept counts at the honest tip can only fall to zero.
// Round 3 widens the infinitive guard to the CAPITAL "To": a sentence-initial
// "To provision HTTPS in the same run:" (loading-screen's honest instructional
// line) is the same infinitive class, and the case-sensitive guard did not
// exempt it — cure-1's sweep rewrote that honest sentence into the garbled
// "…provision plain HTTP with optional HTTPS…in the same run:" the reopen
// review booked as a Minor. Restoring the copy without widening the guard
// would let the sweep mangle it again on the next run.
const HTTPS_VERB_BODY = String.raw`provides?|provisions?|sets?\s+up|configures?|wires?`;
const HTTPS_TO_GUARD = String.raw`(?<!(?:[Tt]o)\s*)`;
const HTTPS_PROXY_GUARD = String.raw`(?<!optional\s+HTTPS\s+proxy\s*)`;
// Verb+HTTPS claims (lowercase verbs only — the honest "Provision HTTPS" labels
// are sentence-initial and capitalized). Optional tails absorb "automatically",
// "with Let's Encrypt", "via HAProxy" and a port pair so no orphan residue stays.
const HTTPS_VERB_RE = new RegExp(
  String.raw`${HTTPS_TO_GUARD}((${HTTPS_VERB_BODY})\s+)(?:an?\s+)?HTTPS` +
    String.raw`(?:\s+automatically)?(?:\s+(?:with\s+${HTTPS_LE}|via\s+HAProxy))?` +
    String.raw`(?:\s+on\s+(?:<code>)?:80(?:<\/code>)?\s*(?:\/|\s+and\s+)\s*(?:<code>)?:443(?:<\/code>)?)?`,
  'g',
);
// The generic "with/and/, [an] [auto-renewing] Let's Encrypt [cert…]" tails,
// plus the "— all provisioned automatically" trailer where it rides along.
const HTTPS_TAIL_RE = new RegExp(
  String.raw`${HTTPS_PROXY_GUARD}(with|and|,)\s+(?:an?\s+)?(?:auto-?renewing\s+)?` +
    HTTPS_LE +
    String.raw`(?:\s+certificates?|\s+certs?|\s+HTTPS)?(?:\s*[—–-]\s*all\s+provisioned\s+automatically)?`,
  'g',
);
// w17 L7 re-cure families (REVIEW-w20L9website.md Major): each shape source is
// built ONCE and consumed by both a sweep construction and a residual arm —
// the one-well law test/copy-sweep-stability.test.mjs pins per source. None of
// the replacements re-introduces its shape token, so every pass is idempotent.
// "[with/and/,] automatic|auto-provisioned HTTPS (via LE)" — the adjective that
// claims default certs while the bare run stays plain HTTP (bollywood/holographic metas).
const HTTPS_ADJ_SHAPE = String.raw`(with|and|,)\s+(?:automatic|auto-?provisioned)\s+HTTPS(?:\s+via\s+${HTTPS_LE})?`;
// "fully running|configured <server phrase> with HTTPS, <item>, and <rest>" —
// the hero/CTA sentences that enumerate HTTPS among shipped defaults. The LEAD
// ("fully" + running|configured + ≤3 words, sentence- and markup-local) is
// shared by the sweep and a residual arm that outgrows it: any lead-shaped
// "with HTTPS" convicts even where the list is too long for the sweep to
// re-join (law 5's port idiom). "fully" is load-bearing: it is the word that
// claims a complete default install — the adjudicated-honest adjacencies
// ("a running server with HTTPS", desert-mirage's "fully installed,
// HTTPS-ready") sit outside this lead on purpose.
const HTTPS_FULLY_LEAD = String.raw`(fully\s+(?:running|configured)\s+(?:\w+\s+){0,3}with\s+)`;
// An HTTPS item standing mid- (autumn metas "FFmpeg, HTTPS, and systemd") or
// end- ("packages, database, service, HTTPS.") in an enumeration: the item
// drops, the list re-joins around it and keeps its Oxford comma.
const HTTPS_ENUM_MID_SHAPE = String.raw`,\s*HTTPS,\s+and\s+`;
const HTTPS_ENUM_END_SHAPE = String.raw`,\s*HTTPS\s*\.`;
// "HTTPS, database, and systemd service (are) (all) handled automatically." —
// the mid-century meta pair. The sweep repairs the shipped sentence; the wire
// below outgrows it for future copy claiming HTTPS "handled automatically".
const HTTPS_HEAD_AUTO_SHAPE = String.raw`HTTPS,\s+database,\s+and\s+systemd\s+service\s+(?:are\s+)?(?:all\s+)?handled\s+automatically\.`;
const HTTPS_HANDLED_WIRE = String.raw`HTTPS\b[^.<]{0,60}?handled\s+automatically`;
// w17 L7 ROUND 3 families (RE-REVIEW-w17L7website.md Majors 1-3). Two report-
// only wires for the shapes every previous vocabulary was structurally blind
// to, and one sweep+residual well collapsing cure-1's doubled-optin splice
// artifact. The cert wire keys on the CLAIM, not the HTTPS token — its
// survivor sentence contains no HTTPS word at all; the tail wire keys on the
// enumeration conjunct. Both ride a sentence-scoped flag acquittal: copy
// naming --domain / --admin-email / --tls anywhere inside its own sentence
// (< or . bounded, newline-tolerant like every guard here) is conditional-
// honest and must not convict. LAW 6 pins each source's reference count.
const HTTPS_FLAG_HINT = String.raw`--(?:domain|admin-email|tls)\b`;
const HTTPS_SENTENCE_NO_FLAGS_BEFORE = String.raw`(?<![.<]*${HTTPS_FLAG_HINT}[^.<]*)`;
const HTTPS_SENTENCE_NO_FLAGS_AFTER = String.raw`(?![^.<]*${HTTPS_FLAG_HINT})`;
// Enumeration-TAIL scheme claim: HTTPS as the last conjunct of a shipped-list
// ("…systemd service, and HTTPS in a single command") — no ", HTTPS," item
// shape, no comma-ending ", HTTPS." tail, no verb adjacency, no LE tail. The
// "(single|one) command" witness keeps the wire claim-shaped. Report-only: no
// generic re-join is safe across arbitrary enumeration tails, the shipped
// thunder-strike occurrence was recast by hand in this commit's copy pass.
const HTTPS_TAIL_ENUM_WIRE =
  HTTPS_SENTENCE_NO_FLAGS_BEFORE +
  String.raw`\band\s+HTTPS\b[^.<]{0,80}?\b(?:single|one)\s+command\b` +
  HTTPS_SENTENCE_NO_FLAGS_AFTER;
// Keyword-free cert-provisioning claim ("…sets up systemd service, provisions
// Let's Encrypt certificate via HAProxy."): asserts the default run ships a
// certificate with no HTTPS token for the HTTPS-keyed families to see. Shares
// the infinitive guard — "Adds --domain and --admin-email to provision a
// Let's Encrypt certificate" (wilderness-trail) is case law. Also report-only.
const HTTPS_CERT_SHAPE = String.raw`provisions?\s+(?:an?\s+)?(?:auto-?renewing\s+)?${HTTPS_LE}\s+(?:certificates?|certs?)`;
const HTTPS_CERT_WIRE =
  HTTPS_SENTENCE_NO_FLAGS_BEFORE +
  HTTPS_TO_GUARD +
  HTTPS_CERT_SHAPE +
  HTTPS_SENTENCE_NO_FLAGS_AFTER;
// The doubled-optin splice: cure-1's cert-tail and verb arms fired
// sequentially over one span and emitted the replacement twice (leaderboard-
// elite). The collapse is deterministic, so this family ships the full one
// well: a sweep arm de-duplicates and the residual arm re-uses the source.
// Whitespace-tolerant like every literal pass here — Prettier owns wrapping
// and the shipped splice rides a mid-phrase line break, so a single-space
// backreference never matches it (measured dry-run 0 before this was fixed).
// The collapse emits the canonical single-space phrase and re-normalizes the
// wrap. Idempotent: one surviving optin cannot re-match the pair shape.
const HTTPS_OPTIN_ESC = HTTPS_OPTIN.split(/\s+/)
  .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('\\s+');
const HTTPS_OPTIN_DUP_SHAPE = `(${HTTPS_OPTIN_ESC})(?:\\s+(?:with|and)\\s+|,\\s*(?:and\\s+)?)${HTTPS_OPTIN_ESC}`;
const HTTPS_ADJ_RE = new RegExp(HTTPS_ADJ_SHAPE, 'g');
const HTTPS_FULLY_RE = new RegExp(
  HTTPS_FULLY_LEAD + String.raw`HTTPS,\s+([^,.<]+?),\s+and\s+`,
  'g',
);
const HTTPS_ENUM_MID_RE = new RegExp(HTTPS_ENUM_MID_SHAPE, 'g');
const HTTPS_ENUM_END_RE = new RegExp(HTTPS_ENUM_END_SHAPE, 'g');
const HTTPS_HEAD_AUTO_RE = new RegExp(HTTPS_HEAD_AUTO_SHAPE, 'g');
const HTTPS_OPTIN_DUP_RE = new RegExp(HTTPS_OPTIN_DUP_SHAPE, 'g');
const HTTPS_PORT_RE =
  /behind\s+((?:an?\s+)?(?:the\s+)?(?:HAProxy|reverse\s+proxy))\s+on\s+(?:<code>)?:80(?:<\/code>)?\s*(?:\/|\s+and\s+)\s*(?:<code>)?:443(?:<\/code>)?/gi;
const HTTPS_CHIP_RE = /behind\s+HAProxy\s+:80\s*\/\s*:443\)/g;
function sweepHttpsClaims(t) {
  let n = 0;
  for (const [re, newText] of HTTPS_SPECIALS) {
    n += (t.match(re) ?? []).length;
    t = t.replaceAll(re, () => newText);
  }
  t = t.replace(HTTPS_VERB_RE, (m, verb) => {
    n++;
    return `${verb}plain HTTP with ${HTTPS_OPTIN}`;
  });
  t = t.replace(HTTPS_TAIL_RE, (m, lead) => {
    n++;
    return `${lead} ${HTTPS_OPTIN}`;
  });
  t = t.replace(HTTPS_ADJ_RE, (m, lead) => {
    n++;
    return `${lead} ${HTTPS_OPTIN}`;
  });
  t = t.replace(HTTPS_FULLY_RE, (m, lead, item) => {
    n++;
    return `${lead}${item} and `;
  });
  t = t.replace(HTTPS_ENUM_MID_RE, () => {
    n++;
    return ', and ';
  });
  t = t.replace(HTTPS_ENUM_END_RE, () => {
    n++;
    return '.';
  });
  t = t.replace(HTTPS_HEAD_AUTO_RE, () => {
    n++;
    return 'Database and systemd service are handled automatically.';
  });
  // Round 3: collapse cure-1-style doubled opt-in phrases. Runs LAST in the
  // family so any splice a preceding arm creates in this same call is caught.
  t = t.replace(HTTPS_OPTIN_DUP_RE, () => {
    n++;
    return HTTPS_OPTIN;
  });
  return [t, n];
}
function sweepHttpsPorts(t) {
  let n = 0;
  t = t.replace(HTTPS_PORT_RE, (m, proxy) => {
    n++;
    return `behind ${proxy} on :80 ${HTTPS_PORT_TAIL}`;
  });
  t = t.replaceAll(HTTPS_CHIP_RE, () => {
    n++;
    return 'behind HAProxy :80)';
  });
  return [t, n];
}
// Post-sweep false-shape detector for the residual report (same guards and verb
// body as the passes — honest opt-in prose never trips it, and by construction
// it can no longer be weaker than the sweep that just ran over the same text).
const HTTPS_RESIDUALS = [
  [
    new RegExp(
      String.raw`${HTTPS_PROXY_GUARD}(?:with|and|,)\s+(?:an?\s+)?(?:auto-?renewing\s+)?` + HTTPS_LE,
    ),
    'cert-tail',
  ],
  [
    new RegExp(String.raw`${HTTPS_TO_GUARD}(?:${HTTPS_VERB_BODY})\s+(?:an?\s+)?HTTPS\b`),
    'https-verb',
  ],
  [
    /behind\s+(?:an?\s+)?(?:the\s+)?(?:HAProxy|reverse\s+proxy)\s+on\s+(?:<code>)?:80(?:<\/code>)?\s*(?:\/|\s+and\s+)/i,
    'port',
  ],
  [/behind\s+HAProxy\s+:80\s*\/\s*:443/, 'chip'],
  // w17 L7 families. The adjective/enum arms mirror their sweeps exactly (one
  // well); the "fully" and "handled" arms are wires that OUTGROW the narrow
  // sweeps, so copy the sweeps cannot re-join (4+ item lists, other
  // enumerations) is still reported — law 5's port idiom, never silent.
  [new RegExp(HTTPS_ADJ_SHAPE), 'https-adjective'],
  [new RegExp(HTTPS_FULLY_LEAD + String.raw`HTTPS\b`), 'https-fully'],
  [new RegExp(HTTPS_ENUM_MID_SHAPE), 'https-enum-mid'],
  [new RegExp(HTTPS_ENUM_END_SHAPE), 'https-enum-end'],
  [new RegExp(HTTPS_HANDLED_WIRE), 'https-handled-wire'],
  // w17 L7 round 3: the tail-enum and cert survivors convicted by their own
  // wires (report-only — law 5's idiom), and the doubled-optin shape re-
  // consumed from the sweep's source so the well can never lag its collapse.
  [new RegExp(HTTPS_TAIL_ENUM_WIRE), 'https-tail-enum'],
  [new RegExp(HTTPS_CERT_WIRE), 'https-cert'],
  [new RegExp(HTTPS_OPTIN_DUP_SHAPE), 'https-optin-dup'],
];
function sweepHttpsResidual(t) {
  const hits = [];
  for (const [re, label] of HTTPS_RESIDUALS) if (re.test(t)) hits.push(label);
  return hits;
}

// P21 (website-035, S-web-034) — rolling `latest` download buttons print
// their checksum story. The digest paragraphs are derived ENTIRELY from
// shared/content.json clients[].release_assets; a tree whose SSOT carries no
// digest data (the stability test's scratch roots hold an empty content.json)
// is inert, so the pass never fires from a hand-typed literal.
function digestTargets() {
  let ssot;
  try {
    ssot = JSON.parse(readFileSync('shared/content.json', 'utf8'));
  } catch {
    return [];
  }
  return (ssot.clients ?? []).filter(
    (c) =>
      (c.releases_url || '').endsWith('/releases/tag/latest') && (c.release_assets ?? []).length,
  );
}
const RELEASE_DIGEST_TARGETS = digestTargets();
const digestEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function releaseDigestP(c, inCardAnchor = false) {
  const many = c.release_assets.length > 1;
  const clauses = c.release_assets.map(
    (a) => `<code>sha256sum ${a.name}</code> must print <code>${a.sha256}</code>`,
  );
  // S-web-034 r1 (major): <a> is transparent content and may not carry
  // interactive content, so a sums <a> inside a whole-card <a> is invalid
  // HTML — the parser's adoption-agency repair closes the card at the nested
  // anchor and hoists the digest paragraph out of the card into the grid.
  // Card-hosted digests print the sums URL as <code> text; every other host
  // keeps the link.
  const sums = !c.release_sums_url
    ? ''
    : inCardAnchor
      ? ` — the release ships an official sums file at <code>${c.release_sums_url}</code>`
      : ` — the release ships an <a href="${c.release_sums_url}" rel="noopener noreferrer">official sums file</a>`;
  return (
    `<p class="release-digest">Check ${many ? 'these downloads' : 'this download'} before you run ${many ? 'them' : 'it'}: ` +
    `${clauses.join(' and ')}${sums}.</p>`
  );
}
// Wrapper-class heuristics: an action/button row is climbed through (the
// digest belongs to the CARD, not inside the button flex row); a card-shaped
// class is a stop. A classless <div>/<section> is treated as a wrapper.
const DIGEST_WRAP_CLASS =
  /\bactions?\b|\bbtn|button|\blinks?\b|\brows?\b|\bgroup\b|\bgrid\b|\bmeta\b|\bcta\b|certifications|\bicon\b/i;
// Containers a <p> may not live inside: the walk climbs their closers.
const DIGEST_CLIMB_CLOSER =
  /^(?:span|p|em|strong|small|code|a|b|i|sub|sup|tt|kbd|label|button|ul|ol|table|thead|tbody|tfoot|tr|th|td|caption|dl|dt|h[1-6]|svg|g|main|body|html)$/i;
function openerTagOf(t, closePos, name) {
  const re = new RegExp('^</?' + name + '\\b[^>]*>', 'i');
  let depth = 0;
  for (let i = closePos - 1; i >= 0; i--) {
    if (t[i] !== '<') continue;
    const tok = re.exec(t.slice(i));
    if (!tok) continue;
    if (tok[0][1] === '/') depth++;
    else if (depth === 0) return tok[0];
    else depth--;
  }
  return '';
}
// A whole-card link: the <a> IS the download card (space-station's
// `class="download-card"` tiles). Its digest belongs INSIDE the card, before
// the anchor's own closer — the kit already nests <p>/<h3> in these <a>s, so
// a <p> there is the card's own shape. Button-classed links (btn/badge/
// link/repo/cta/store tokens) are never cards, even when their class names
// ride card BEM prefixes (`client-card-link`, `download-card__btn`).
function wholeCardAnchor(openTag) {
  const cls = /class="([^"]*)"/i.exec(openTag)?.[1] ?? '';
  const tokens = cls.split(/\s+/).filter(Boolean);
  return (
    tokens.some((tk) => /(?:^|[-_])card$/i.test(tk)) &&
    !tokens.some((tk) => /btn|badge|link|repo|cta|store/i.test(tk))
  );
}
// The insertion offset for a digest whose anchor ends at `from`: the end of
// the hosting card, or -1 when the walk leaves the document unresolved.
function digestInsertPos(t, from) {
  let p = from;
  for (let g = 0; g < 40; g++) {
    p += /^\s*(?:<!--[\s\S]*?-->\s*)*/.exec(t.slice(p))[0].length;
    const rest = t.slice(p);
    const sib = /^<a\b[\s\S]*?<\/a\s*>/i.exec(rest);
    if (sib) {
      if (wholeCardAnchor(/^<a\b[^>]*>/i.exec(sib[0])[0])) return p; // next card starts: our digest closes ours
      p += sib[0].length;
      continue;
    }
    const closer = /^<\/([a-z0-9]+)\s*>/i.exec(rest);
    if (!closer) return p; // next content (text or block opener): the digest closes the group
    const name = closer[1].toLowerCase();
    if (name === 'div' || name === 'section') {
      const opener = openerTagOf(t, p, name);
      const cls = /class="([^"]*)"/i.exec(opener)?.[1] ?? '';
      if (!cls || DIGEST_WRAP_CLASS.test(cls)) {
        p += closer[0].length;
        continue;
      }
      return p; // card-shaped container: the digest lands as its last child
    }
    if (DIGEST_CLIMB_CLOSER.test(name)) {
      p += closer[0].length;
      continue;
    }
    return p; // article/li/dd/aside/figure: a legal <p> host
  }
  return -1;
}
function sweepReleaseDigests(t) {
  const jobs = [];
  let miss = false;
  for (const [order, c] of RELEASE_DIGEST_TARGETS.entries()) {
    const re = new RegExp(
      '<a\\b[^>]*href="' + digestEsc(c.releases_url) + '"[^>]*>[\\s\\S]*?</a\\s*>',
      'gi',
    );
    const anchors = [...t.matchAll(re)];
    if (!anchors.length) continue; // page outside the population
    const stamped = (t.match(new RegExp(digestEsc(c.release_assets[0].sha256), 'g')) ?? []).length;
    if (stamped >= anchors.length) continue; // fixed point (measured corpus: one anchor per card)
    for (const m of anchors) {
      const openTag = /^<a\b[^>]*>/i.exec(m[0])[0];
      if (wholeCardAnchor(openTag)) {
        // the anchor IS the card: the digest lands as the card's last child,
        // link-free (see releaseDigestP's sums branch)
        const closer = /<\/a\s*>$/i.exec(m[0]);
        jobs.push({
          pos: m.index + m[0].length - closer[0].length,
          order,
          text: releaseDigestP(c, true),
        });
        continue;
      }
      const pos = digestInsertPos(t, m.index + m[0].length);
      if (pos < 0) {
        miss = true; // report, never invent
        continue;
      }
      jobs.push({ pos, order, text: releaseDigestP(c, false) });
    }
  }
  // Document order at a shared stop (a card holding several latest buttons):
  // later jobs splice first, so the reader meets roku, tizen, windows.
  jobs.sort((a, b) => b.pos - a.pos || b.order - a.order);
  for (const j of jobs) t = t.slice(0, j.pos) + j.text + '\n' + t.slice(j.pos);
  return [t, jobs.length, miss];
}

// P22 (website-028, S-web-027) — normalize the JSON-LD entity graph. The
// block regex and the license canon mirror tools/build.mjs (LD_BLOCK_RE,
// ORG_LICENSE_SPDX) so source and dist fold onto the same URL; the
// description canon is read from shared/content.json meta.description at run
// time, P21's release_assets idiom — a tree whose SSOT carries no
// meta.description is inert on that key, so the pass never invents copy from
// a hand-typed literal. Nodes are walked at any nesting (top-level, @graph,
// foreign arrays); a touched block re-emits via JSON round-trip (author key
// order preserved — the build's top-off idiom) and an untouched block is
// returned byte-identical, so prettier's own re-indentation of the body can
// never re-trigger a rewrite. An unparseable block is reported
// (ldJsonMisses), never rewritten.
const LD_JSON_BLOCK_RE = /(<script\b[^>]*application\/ld\+json[^>]*>)([\s\S]*?)(<\/script>)/gi;
const LD_APP_TYPE = 'SoftwareApplication';
const LD_LICENSE_SPDX = 'https://spdx.org/licenses/MPL-2.0.html';
function ldDescriptionCanon() {
  let ssot;
  try {
    ssot = JSON.parse(readFileSync('shared/content.json', 'utf8'));
  } catch {
    return null;
  }
  const d = ssot?.meta?.description;
  return typeof d === 'string' && d ? d : null;
}
const LD_DESC_CANON = ldDescriptionCanon();
function isLdSoftwareApplication(node) {
  const ty = node['@type'];
  return Array.isArray(ty) ? ty.includes(LD_APP_TYPE) : ty === LD_APP_TYPE;
}
function walkLdNodes(n, cb) {
  if (Array.isArray(n)) {
    for (const x of n) walkLdNodes(x, cb);
    return;
  }
  if (n && typeof n === 'object') {
    cb(n);
    for (const k of Object.keys(n)) walkLdNodes(n[k], cb);
  }
}
function sweepLdJson(t) {
  if (!t.includes('application/ld+json')) return [t, 0, false];
  let n = 0;
  let miss = false;
  const out = t.replace(LD_JSON_BLOCK_RE, (match, open, body, close) => {
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      miss = true; // report, never rewrite an unparseable entity block
      return match;
    }
    let touched = 0;
    walkLdNodes(data, (node) => {
      if (isLdSoftwareApplication(node)) {
        if (LD_DESC_CANON && node.description !== LD_DESC_CANON) {
          node.description = LD_DESC_CANON;
          touched++;
        }
        if (node.license !== LD_LICENSE_SPDX) {
          node.license = LD_LICENSE_SPDX;
          touched++;
        }
        return;
      }
      // The build's rule-1 fold is key-based, not type-based: any node that
      // already speaks `license` folds too (measured corpus: none but
      // SoftwareApplication nodes carry one — this arm is drift insurance).
      if (node.license !== undefined && node.license !== LD_LICENSE_SPDX) {
        node.license = LD_LICENSE_SPDX;
        touched++;
      }
    });
    if (!touched) return match;
    n += touched;
    return open + JSON.stringify(data, null, 2) + close;
  });
  return [out, n, miss];
}

// P23 (website-033, S-web-032) — footer attribution SSOT. The owner ruling of
// 2026-12-28 (RULINGS.tsv bulk go) decided the finding's three axes: ONE
// attribution head — `© {{YEAR}} Phlix`, the corpus-dominant project voice,
// each kit's own tail sentence staying kit copy, not drift — the rolling build
// token in place of every literal-year head (1,105 files rot in January), and
// REPLACE the maintainer email on the public surface (the contact routes are
// GitHub sameAs/about links and the P4 disclosure-policy li, never a harvested
// address). Attribution runs FIRST: its pattern consumes the name AND the
// entity-escaped email, so the contact policy lands in the same sweep; the
// year arm then tokenizes every remaining literal head (a `2024–2026` range
// collapses to the rolling token — none ship today; the shape must not rot
// later). Matching is whitespace-tolerant per house doctrine; idempotence is
// by construction — a cured head speaks {{YEAR}}, which neither pattern can
// re-match.
const ATTRIB_HEAD_RE =
  /(©|&copy;)\s*(?:20\d\d(?:\s*[–—-]\s*20\d\d)?\s*)?Joe\s+Huss\b(?:\s*(?:&lt;|<)\s*[\w.+-]+@[\w.-]+\s*(?:&gt;|>))?/g;

function sweepAttribution(t) {
  if (!/Joe\s+Huss/.test(t)) return [t, 0];
  let n = 0;
  const out = t.replace(ATTRIB_HEAD_RE, (m, glyph) => {
    n++;
    return `${glyph} {{YEAR}} Phlix`;
  });
  return [out, n];
}

const LITERAL_YEAR_HEAD_RE = /(©|&copy;)\s*20\d\d(?:\s*[–—-]\s*20\d\d)?/g;

function sweepYearToken(t) {
  if (!/(?:©|&copy;)\s*20\d\d/.test(t)) return [t, 0];
  let n = 0;
  const out = t.replace(LITERAL_YEAR_HEAD_RE, (m, glyph) => {
    n++;
    return `${glyph} {{YEAR}}`;
  });
  return [out, n];
}

// Report-only wire: the maintainer email surviving on a swept carrier OUTSIDE
// two source-notice classes: the @copyright license-header stamp
// scripts/lib/copyright.mjs puts on every site asset (neural-link's speaks
// `Phlix <email>`, the rest `Joe Huss <email>`, and two 404 pages inline a
// copy of it), and the brand-kit spec `author:`/`maintainer:` keys — build
// INPUT the engine never renders (dist carries no brand-kits/), the same
// source-notice class. Anything else is contact surface and is NAMED, never
// silently rewritten — a JSON-LD key deletion is a data edit, not a text swap
// (the one shipped contactPoint node went by hand in the same commit as this
// wire).
const HEADER_COPYRIGHT_EMAIL_RE =
  /@copyright\s+20\d\d\s+(?:Joe\s+Huss|Phlix)\s*(?:&lt;|<)\s*[\w.+-]+@[\w.-]+\s*(?:&gt;|>)/g;
const KIT_AUTHORSHIP_EMAIL_RE = /\b(?:author|maintainer):\s*"[^"\n]*@[^"\n]*"/g;
const CONTACT_EMAIL_RE = /detain@interserver\.net/g;

function sweepContactEmail(t) {
  if (!t.includes('detain@interserver.net')) return 0;
  const stripped = t.replace(HEADER_COPYRIGHT_EMAIL_RE, '').replace(KIT_AUTHORSHIP_EMAIL_RE, '');
  return (stripped.match(CONTACT_EMAIL_RE) ?? []).length;
}

let files = [
  ...globSync('sites/**/*.html', { ignore: 'sites/*/reviews/**' }),
  ...globSync('sites/**/*.js'),
  ...globSync('brand-kits/*.js'),
  'brand_kit_schema.js',
  'index.html',
];
const counts = {
  ortho: 0,
  oxford: 0,
  titles: 0,
  secInserted: 0,
  secMiss: [],
  revoiced: 0,
  phrases: 0,
  extended: 0,
  roster: 0,
  near: 0,
  natives: 0,
  releasesInserted: 0,
  releasesMiss: [],
  costFooters: 0,
  costKitJs: 0,
  costMiss: [],
  britRoster: 0,
  britRosterZero: [],
  mobileCtaInserted: 0,
  mobileCtaMiss: [],
  secretKeyCured: 0,
  clipboardCured: 0,
  httpsClaims: 0,
  httpsPorts: 0,
  idpRoster: 0,
  httpsResidual: [],
  installRefPinned: 0,
  unattendedRevoiced: 0,
  installChecksumInserted: 0,
  installVerifyMoved: 0,
  installChecksumMiss: [],
  releaseDigests: 0,
  releaseDigestMiss: [],
  ldJsonCured: 0,
  ldJsonMiss: [],
  attrib: 0,
  yearTok: 0,
  contactEmail: [],
};
for (const f of files) {
  let t = readFileSync(f, 'utf8');
  const orig = t;
  let o;
  // The HTML-shape passes (visible-text orthography census, footer <li>
  // insertion, Oxford-in-boilerplate) match markup and belong to the shipped
  // page corpus only; the copy passes below also run on the .js copy sources
  // (brand-kit spec strings, kit main.js) added for P11.
  if (f.endsWith('.html')) {
    [t, o] = sweepHtml(t);
    counts.ortho += o;
    if (BRIT_ROSTER.has(f)) {
      [t, o] = sweepBritRoster(t);
      counts.britRoster += o;
      if (!o) counts.britRosterZero.push(f);
    }
    [t, o] = sweepOxford(t);
    counts.oxford += o;
    [t, o] = sweepSecurity(t);
    if (o === 1) counts.secInserted++;
    else if (o === -1 && /Licen[cs]e\s*\(MPL/.test(t)) counts.secMiss.push(f);
  }
  [t, o] = sweepTitles(t);
  counts.titles += o;
  for (const swap of REVOCED) {
    [t, o] = swap(t);
    counts.revoiced += o;
  }
  [t, o] = sweepPhrases(t);
  counts.phrases += o;
  for (const swap of EXTENDED) {
    [t, o] = swap(t);
    counts.extended += o;
  }
  [t, o] = sweepIdpRoster(t);
  counts.idpRoster += o;
  for (const swap of ROSTER_CLAIMS) {
    [t, o] = swap(t);
    counts.roster += o;
  }
  for (const swap of ROSTER_BETA) {
    [t, o] = swap(t);
    counts.roster += o;
  }
  for (const [re, newText] of NEAR_ROSTERS) {
    t = t.replace(re, () => {
      counts.near++;
      return newText;
    });
  }
  for (const [re, newText] of RENATIVES) {
    const hit = t.match(re);
    if (hit) {
      counts.natives += hit.length;
      t = t.replace(re, newText);
    }
  }
  // P12 — deployed-kit footer cost line (html) + the kit's own declared
  // footer_tagline string, so the copy source and the shipped pages agree.
  if (f.endsWith('.html')) {
    const slug = f.startsWith('sites/') ? f.split('/')[1] : null;
    if (slug && COST_KITS.has(slug)) {
      [t, o] = sweepCostFooters(t);
      counts.costFooters += o;
      // A true miss = the page has NO carrier and NO cost line at all;
      // zero-append pages that already answer the cost are covered.
      if (o === 0 && !/no\s+subscription/i.test(t)) counts.costMiss.push(f);
    }
  } else if (f.startsWith('brand-kits/') && f.endsWith('.js')) {
    const slug = f.slice('brand-kits/'.length, -3);
    if (COST_KITS.has(slug)) {
      t = t.replace(/(footer_tagline:\s*")((?:[^"\\]|\\.)*)(")/g, (m, open, inner, close) => {
        if (/no\s+subscription/i.test(inner)) return m;
        counts.costKitJs++;
        return open + inner + costJoin(inner) + close;
      });
    }
  }
  if (f.endsWith('/download.html')) {
    [t, o] = sweepReleases(t);
    if (o === 1) counts.releasesInserted++;
    else if (o === -1) counts.releasesMiss.push(f);
    [t, o] = sweepMobileAcquisition(t);
    if (o === 1) counts.mobileCtaInserted++;
    else if (o === -1) counts.mobileCtaMiss.push(f);
    // P21 — rolling-release digests beside the `latest` download buttons.
    let digestMiss;
    [t, o, digestMiss] = sweepReleaseDigests(t);
    counts.releaseDigests += o;
    if (digestMiss) counts.releaseDigestMiss.push(f);
  }
  // P15 — every swept carrier; the token also sits in shared/content.json,
  // cured in the tail block below.
  [t, o] = sweepSecretKey(t);
  counts.secretKeyCured += o;
  // P16 — install-copy HTTPS overpromise: claims and port clauses on every
  // carrier; residual shapes are reported, never silently left.
  [t, o] = sweepHttpsClaims(t);
  counts.httpsClaims += o;
  [t, o] = sweepHttpsPorts(t);
  counts.httpsPorts += o;
  const resid = sweepHttpsResidual(t);
  if (resid.length) counts.httpsResidual.push(`${f}: ${resid.join(', ')}`);
  // P18 — pinned install ref + opt-in unattended voice on every carrier
  // (html and js copy sources alike); the checksum paragraph belongs to the
  // shipped HTML surfaces only.
  [t, o] = sweepInstallRef(t);
  counts.installRefPinned += o;
  [t, o] = sweepUnattendedVoice(t);
  counts.unattendedRevoiced += o;
  if (f.endsWith('.html') && t.includes(INSTALL_REF_NEW)) {
    [t, o] = sweepInstallChecksum(t);
    if (o === 1) counts.installChecksumInserted++;
    else if (o === 2) counts.installVerifyMoved++;
    else if (o === -1) counts.installChecksumMiss.push(f);
  }
  // P19 — clipboard feedback voice on the kit copy sources only (the
  // displayed word lives in sites/*/js/main.js); allowlisted slugs keep
  // their adjudicated voice wholesale.
  if (/^sites\/[^/]+\/js\/main\.js$/.test(f) && !CLIPBOARD_ALLOW.has(f)) {
    [t, o] = sweepClipboardVoices(t);
    counts.clipboardCured += o;
  }
  // P22 — ld+json description/license normalization on the shipped HTML
  // surfaces only (the entity graph lives in the pages); unparseable blocks
  // are reported, never rewritten.
  if (f.endsWith('.html')) {
    let ldMiss;
    [t, o, ldMiss] = sweepLdJson(t);
    counts.ldJsonCured += o;
    if (ldMiss) counts.ldJsonMiss.push(f);
  }
  // P23 — footer attribution SSOT (website-033): attribution head first (it
  // consumes the entity email), then the rolling-year tokenization of every
  // remaining literal head; the contact-email wire names survivors on ALL
  // swept carriers (html, kit js, brand-kit js) and never rewrites.
  [t, o] = sweepAttribution(t);
  counts.attrib += o;
  [t, o] = sweepYearToken(t);
  counts.yearTok += o;
  {
    const nEmail = sweepContactEmail(t);
    if (nEmail) counts.contactEmail.push(`${f}: ${nEmail}`);
  }
  if (t !== orig && !DRY) writeFileSync(f, t);
}

// content.json is prettier-ignored; fix the one British word in its note and
// cure the installer env-key name in the install SSOT (P15, TW-084). The P16
// families and the P17 identity-provider roster run here too so the SSOT moves
// with the mirrors, not against them.
{
  const f = 'shared/content.json';
  let t = readFileSync(f, 'utf8');
  const [orthoFixed, n] = ortho(t);
  const [secKey, n2] = sweepSecretKey(orthoFixed);
  const [claims, n3] = sweepHttpsClaims(secKey);
  const [ported, n4] = sweepHttpsPorts(claims);
  const [rostered, n5] = sweepIdpRoster(ported);
  const [refPinned, n6] = sweepInstallRef(rostered);
  const [voiced, n7] = sweepUnattendedVoice(refPinned);
  // P23 — the SSOT moves with its mirrors: a footer head or contact email
  // planted into content.json cures (or convicts the wire) here too.
  const [attributed, n8] = sweepAttribution(voiced);
  const [yeared, n9] = sweepYearToken(attributed);
  const fixed = yeared;
  const changed = n || n2 || n3 || n4 || n5 || n6 || n7 || n8 || n9;
  if (changed && !DRY) writeFileSync(f, fixed);
  counts.idpRoster += n5;
  counts.installRefPinned += n6;
  counts.unattendedRevoiced += n7;
  counts.ortho += n;
  counts.secretKeyCured += n2;
  counts.httpsClaims += n3;
  counts.httpsPorts += n4;
  counts.attrib += n8;
  counts.yearTok += n9;
  const nEmail = sweepContactEmail(fixed);
  if (nEmail) counts.contactEmail.push(`${f}: ${nEmail}`);
  const resid = sweepHttpsResidual(fixed);
  if (resid.length) counts.httpsResidual.push(`${f}: ${resid.join(', ')}`);
}

console.log(
  JSON.stringify(
    {
      dryRun: DRY,
      filesScanned: files.length,
      orthography: counts.ortho,
      oxfordComma: counts.oxford,
      titleSeparators: counts.titles,
      securityLiInserted: counts.secInserted,
      securityMisses: counts.secMiss,
      revoicedSwaps: counts.revoiced,
      phrasesSwapped: counts.phrases,
      extendedSwaps: counts.extended,
      rosterSwaps: counts.roster,
      nearRosterSwaps: counts.near,
      nativesSwaps: counts.natives,
      releasesPInserted: counts.releasesInserted,
      releasesMisses: counts.releasesMiss,
      costFooterAppends: counts.costFooters,
      costKitJsAppends: counts.costKitJs,
      costCarrierMisses: counts.costMiss,
      britRosterCures: counts.britRoster,
      britRosterNoMatch: counts.britRosterZero,
      mobileCtaInserted: counts.mobileCtaInserted,
      mobileCtaMisses: counts.mobileCtaMiss,
      secretKeyCured: counts.secretKeyCured,
      clipboardCured: counts.clipboardCured,
      httpsClaimsCured: counts.httpsClaims,
      httpsPortsCured: counts.httpsPorts,
      idpRosterSwaps: counts.idpRoster,
      installRefPinned: counts.installRefPinned,
      unattendedRevoiced: counts.unattendedRevoiced,
      installChecksumInserted: counts.installChecksumInserted,
      installVerifyMoved: counts.installVerifyMoved,
      installChecksumMisses: counts.installChecksumMiss,
      releaseDigestsInserted: counts.releaseDigests,
      releaseDigestMisses: counts.releaseDigestMiss,
      ldJsonCured: counts.ldJsonCured,
      ldJsonMisses: counts.ldJsonMiss,
      footerAttribution: counts.attrib,
      footerYearTokens: counts.yearTok,
      contactEmailResiduals: counts.contactEmail,
      httpsResiduals: counts.httpsResidual,
    },
    null,
    2,
  ),
);
