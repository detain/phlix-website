#!/usr/bin/env node
/**
 * tools/gen-font-notices.mjs
 *
 * Writes the attribution the vendored fonts legally require:
 *
 *   shared/assets/fonts/OFL.txt                   the SIL OFL 1.1 text
 *   THIRD-PARTY-NOTICES.md                        per-family copyright notices
 *   shared/assets/fonts/THIRD-PARTY-NOTICES.md    byte-identical pool copy
 *
 * WHY: `shared/assets/fonts/` holds 190 WOFF2 files across 71 families (the
 * pool grows with each vendored family — `shared/data/font-sources.json` is the
 * live count), and
 * `shared/data/font-sources.json` records every one of them as **OFL-1.1**. The
 * OFL is not a no-op licence: its "Copies of this Font Software may be ...
 * redistributed" permission is conditional on the copyright notice and the
 * licence text travelling with the files, and `build.mjs` publishes the whole
 * pool to `/assets/fonts/`. Before this tool the repo shipped all 185 fonts with
 * neither, on a live site — a licence violation, and one no gate could see
 * because nothing was checking.
 *
 * Found while confirming there was no obstacle to relicensing the repo itself to
 * MIT. There isn't, for the repo's own code — but a blanket MIT LICENSE over a
 * tree containing OFL fonts is inaccurate unless the fonts' own terms are
 * carried alongside, which is what this produces.
 *
 *   node tools/gen-font-notices.mjs              # fetch notices and write both files
 *   node tools/gen-font-notices.mjs --offline    # rewrite from the cache only
 *
 * The per-family copyright line is the first `Copyright ...` block of each
 * family's upstream OFL.txt (the URL is already in font-sources.json). Responses
 * are cached under .cache/font-licences/ so a re-run is offline and free.
 *
 * Fetches and cache reads are decoded as STRICT UTF-8 (a fatal TextDecoder):
 * invalid bytes fail the leg instead of freezing U+FFFD replacement scars into
 * the cache forever. A cached entry carrying U+FFFD is BUSTED — refetched once
 * online in case upstream healed — and if the scar survives it goes through the
 * documented UPSTREAM_NOTICE_REPAIRS map (google/fonts' boogaloo OFL.txt has
 * shipped literal U+FFFD bytes since its 2015 initial commit, so re-fetching
 * alone can never recover the designer's name). The repaired text persists into
 * the cache, keeping later offline runs byte-identical. Families whose notice
 * is STILL scarred after every leg are reported loudly.
 *
 * @copyright Copyright (c) 2026 Joe Huss <detain@interserver.net>
 * @license   MIT
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');
const CACHE = join(ROOT, '.cache', 'font-licences');
const offline = process.argv.includes('--offline');

const sources = JSON.parse(readFileSync(join(ROOT, 'shared', 'data', 'font-sources.json'), 'utf8'));
const families = sources.families;

mkdirSync(CACHE, { recursive: true });

/** The canonical OFL 1.1 preamble/permission text is identical in every upstream
 *  copy; only the leading copyright block differs per family. Take it from the
 *  first family we successfully fetch, so the text is upstream's rather than
 *  transcribed here by hand. */
function splitOfl(txt) {
  const i = txt.indexOf('SIL OPEN FONT LICENSE');
  const body = i === -1 ? null : txt.slice(i).trim();
  // Upstream's head block is the copyright line(s) followed by the same
  // "This Font Software is licensed under ..." boilerplate every family repeats,
  // then a rule of dashes. Only the copyright itself is per-family, so cut at
  // whichever of those markers comes first — otherwise every row in the table
  // carries an identical paragraph of noise.
  let head = i === -1 ? txt : txt.slice(0, i);
  for (const marker of ['This Font Software is licensed', '-----']) {
    const j = head.indexOf(marker);
    if (j !== -1) head = head.slice(0, j);
  }
  return { copyright: head.trim().replace(/,\s*$/, ''), body };
}

/**
 * Documented repairs for upstream-corrupt notices (finding phlix-website-050).
 *
 * google/fonts' ofl/boogaloo/OFL.txt has contained literal U+FFFD replacement
 * characters since its 2015 initial commit — the surname reads
 * `Beltr\uFFFDn\uFFFD` in the raw blob, so the bytes were already lost before
 * the file ever entered git and NO fetch can recover them. The true surname is
 * Beltrán: the designer's own contact domain inside that same line
 * (www.johnvargasbeltran.com) and his credit on fonts.google.com both carry
 * "John Vargas Beltrán". The OFL makes redistribution conditional on the
 * correct copyright notice, so the generator carries this explicit, key-by-
 * family repair instead of shipping the scar.
 */
const UPSTREAM_NOTICE_REPAIRS = {
  Boogaloo: [{ from: 'Beltr\uFFFDn\uFFFD', to: 'Beltrán' }],
};

/**
 * Documented real notices for families google/fonts publishes NO OFL.txt for
 * (finding phlix-website-025).
 *
 * Permanent Marker and Special Elite sit in google/fonts' **apache/** tree:
 * each family's METADATA.pb records `license: "APACHE2"`, and the
 * ofl/permanentmarker/OFL.txt / ofl/specialelite/OFL.txt URLs
 * font-sources.json still carries 404 — which is exactly why both rows shipped
 * as "notice not retrieved" placeholders: the fetch could never succeed.
 * Apache-2.0 §4 makes the copyright notice a redistribution condition too, so
 * the rows must carry the real text. Each string below is that family's
 * `copyright` field from
 *   https://raw.githubusercontent.com/google/fonts/main/apache/<dir>/METADATA.pb
 * cross-checked against the name-table copyright record of the vendored woff2
 * in shared/assets/fonts/ (byte-identical once the name table's line wrapping
 * is collapsed, the same collapse the loop below applies to fetched notices).
 *
 * A pin is consulted ONLY when the fetch/cache produced no notice, so it never
 * overrides a healthy upstream row, and offline re-runs stay byte-identical
 * without depending on the untracked .cache. That the registry still calls
 * these two families OFL-1.1 is stale licence-column truth owned by the
 * leg-1 registry bijection (test/license-gate.test.mjs), not by the notice.
 */
const UPSTREAM_NOTICE_PINS = {
  'Permanent Marker': 'Copyright (c) 2010 by Font Diner, Inc. All rights reserved.',
  'Special Elite':
    'Copyright (c) 2010 by Brian J. Bonislawsky DBA Astigmatic (AOETI). All rights ' +
    'reserved. Available under the Apache 2.0 licence. ' +
    'http://www.apache.org/licenses/LICENSE-2.0.html',
};

const REPLACEMENT_CHAR = '\uFFFD';

/** Strict UTF-8: invalid bytes THROW instead of silently becoming scars. */
function decodeStrictUtf8(bytes) {
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function repairNotice(name, txt) {
  let out = txt;
  for (const { from, to } of UPSTREAM_NOTICE_REPAIRS[name] ?? []) {
    out = out.split(from).join(to);
  }
  return out;
}

/** Persist this family's licence text (repairs applied) into the cache. */
function settleCache(key, name, raw) {
  const repaired = repairNotice(name, raw);
  writeFileSync(key, repaired);
  if (repaired.includes(REPLACEMENT_CHAR)) scarred.push(name);
  return repaired;
}

async function fetchLicence(name, url) {
  const key = join(CACHE, `${name.replace(/[^\w-]+/g, '_')}.txt`);

  // A cached entry is trusted only when it is strict UTF-8 AND free of the
  // U+FFFD mojibake signature; anything else gets busted by the refetch below.
  let cached = null;
  if (existsSync(key)) {
    try {
      cached = decodeStrictUtf8(readFileSync(key));
    } catch {
      cached = null; // corrupt cache entry — bust it
    }
  }
  if (cached !== null && !cached.includes(REPLACEMENT_CHAR)) {
    return repairNotice(name, cached); // healthy entry; repairs no-op on clean text
  }

  if (!offline && url) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (res.ok) {
        return settleCache(key, name, decodeStrictUtf8(await res.arrayBuffer()));
      }
    } catch {
      // Strict decode refused the upstream bytes, or the fetch failed: fall
      // back onto the cache below. Never write or emit invalid UTF-8.
    }
  }

  return cached === null ? null : settleCache(key, name, cached);
}

const rows = [];
let oflBody = null;
const missing = [];
const scarred = [];

for (const [name, meta] of Object.entries(families)) {
  const lic = meta.licence ?? {};
  const txt = await fetchLicence(name, lic.url);
  const parsed = txt ? splitOfl(txt) : null;
  if (parsed?.body && !oflBody) oflBody = parsed.body;
  // Collapse the notice to one line; upstream wraps it and some add a blank line
  // before the Reserved Font Name clause.
  const notice = parsed?.copyright ? parsed.copyright.replace(/\s*\n\s*/g, ' ').trim() : null;
  // A documented pin fills the row too; only families that still end up with
  // no notice at all belong in the missing warning.
  const finalNotice = notice ?? UPSTREAM_NOTICE_PINS[name] ?? null;
  if (!finalNotice) missing.push(name);
  rows.push({
    name,
    spdx: lic.spdx ?? '(unrecorded)',
    url: lic.url ?? null,
    notice: finalNotice,
    files: Object.values(meta.faces ?? {}).map((f) => f.file),
  });
}

if (!oflBody) {
  console.error(
    '[gen-font-notices] could not obtain the OFL 1.1 body text (no cache, and no fetch succeeded).\n' +
      '  Re-run online, or place any upstream OFL.txt in .cache/font-licences/ first.',
  );
  process.exit(1);
}

/* ── shared/assets/fonts/OFL.txt ──────────────────────────────────────────── */
// Lives beside the .woff2 files, and build.mjs copies shared/assets → dist/assets
// wholesale, so this ships with the fonts it covers without any build change.
writeFileSync(
  join(ROOT, 'shared', 'assets', 'fonts', 'OFL.txt'),
  `${[
    'This directory contains fonts licensed under the SIL Open Font License 1.1.',
    'The per-family copyright notices are in THIRD-PARTY-NOTICES.md — the copy',
    'beside these files (also published at /assets/fonts/ on the deployed site)',
    'and the copy at the repository root are the same document.',
    'The licence text follows.',
    '',
    oflBody,
  ].join('\n')}\n`,
);

/* ── THIRD-PARTY-NOTICES.md ───────────────────────────────────────────────── */
// DISTINCT files, not face entries: a clamped or substituted weight points at
// another weight's file, so summing per-family face counts over-reports (190 vs
// the 185 files actually in the pool).
const totalFiles = new Set(rows.flatMap((r) => r.files)).size;
const md = [
  '# Third-party notices',
  '',
  'The repository itself is MIT licensed (see [LICENSE](LICENSE)). This file covers',
  'material in the tree that is **not** ours and is redistributed under its own terms.',
  '',
  '## Fonts',
  '',
  `${totalFiles} WOFF2 files across ${rows.length} families are vendored under`,
  '`shared/assets/fonts/` and published at `/assets/fonts/` by `tools/build.mjs`.',
  'All are under the **SIL Open Font License 1.1**, whose text is bundled beside them',
  'at [shared/assets/fonts/OFL.txt](shared/assets/fonts/OFL.txt).',
  '',
  'The OFL permits redistribution only with the copyright notice and licence',
  'included, so this list is a redistribution condition, not a courtesy.',
  '',
  'Regenerate with `node tools/gen-font-notices.mjs`.',
  '',
  '| Family | Licence | Copyright |',
  '| --- | --- | --- |',
  ...rows
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((r) => {
      const lic = r.url ? `[${r.spdx}](${r.url})` : r.spdx;
      const notice = (r.notice ?? '**notice not retrieved — see the licence URL**').replace(
        /\|/g,
        '\\|',
      );
      return `| ${r.name} | ${lic} | ${notice} |`;
    }),
  '',
  '## Trademarks',
  '',
  'Third-party product names (Plex, Emby, Jellyfin, Android, Google, Roku,',
  'Samsung, Tizen) appear in the built sites as words only, used factually',
  'and comparatively — to name what Phlix runs beside or replaces. That is',
  'nominative use: it needs no licence, claims no affiliation, sponsorship',
  'or endorsement, and no third-party logo is reproduced anywhere in this',
  'repository. The marks belong to their respective owners; the posture is',
  'stated in full in the [README](README.md).',
  '',
].join('\n');
writeFileSync(join(ROOT, 'THIRD-PARTY-NOTICES.md'), md);
// The pool copy ships with the fonts (build.mjs copies shared/assets →
// dist/assets wholesale); the licence gate pins both copies byte-identical,
// so the generator writes both.
writeFileSync(join(ROOT, 'shared', 'assets', 'fonts', 'THIRD-PARTY-NOTICES.md'), md);

if (missing.length) {
  console.log(`  ⚠ no copyright notice retrieved for ${missing.length}: ${missing.join(', ')}`);
}
if (scarred.length) {
  console.log(
    `  ⚠ U+FFFD mojibake survives upstream for ${scarred.length}: ${scarred.join(', ')} — ` +
      'verify the true attribution and add a documented UPSTREAM_NOTICE_REPAIRS entry',
  );
}
console.log(
  `[gen-font-notices] wrote THIRD-PARTY-NOTICES.md (${rows.length} families, ${totalFiles} files) ` +
    `at the repository root and beside the font pool, and shared/assets/fonts/OFL.txt`,
);
