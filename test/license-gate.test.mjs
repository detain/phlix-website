// Guard: licence truth + font-notice integrity (findings phlix-website-007, phlix-website-036).
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR.
//
// WHY THIS FILE EXISTS
// --------------------
// Two shipped defects had no gate anywhere:
//
//   1. A street-mural mascot tip claimed "BSD license means you own every
//      pixel." — the project has never been BSD-licensed (MPL-2.0 server/hub,
//      MIT everything else per shared/content.json FAQ + new_site.md §16, which
//      also forbids single-licence "across the board" claims; a solarpunk
//      proof-quote fabricated exactly such a claim and attributed it to a
//      content.json FAQ line that does not exist).
//   2. The font pipeline had no registry<->disk bijection and no shipped copy
//      of THIRD-PARTY-NOTICES.md: the notices lived only at the repository
//      root while shared/assets/fonts/OFL.txt's own header pointed readers at
//      them, and the deploy root shipped the pool WITHOUT the notices — a
//      visitor to /assets/fonts/ saw the licence pointer but no notices file.
//
// WHAT IS THE CONTRACT
// --------------------
//   - shared/data/font-sources.json <-> shared/assets/fonts/ are bijective at
//     family granularity: every registered family has disk files, every disk
//     woff2 belongs to a registered family, every registered face file exists
//     on disk, everything is OFL-1.1 from google/fonts' ofl/ tree.
//   - THIRD-PARTY-NOTICES.md exists at BOTH the repository root and beside the
//     font pool, byte-identical, its table lists exactly the registered
//     families, and NO row carries the generator's "notice not retrieved"
//     placeholder (phlix-website-025: a placeholder row is a redistribution
//     condition unmet that leg 2's name-bijection cannot see). The builder ships the pool copy byte-identically into
//     dist/assets/fonts/ (verified by exec'ing the REAL tools/build.mjs
//     against a fixture root — same law as test/font-url-gate.test.mjs: a
//     reimplementation in the test would drift the day the builder changes).
//   - No published page anywhere carries the false-licence phrases. "BSD" is
//     permitted only as (Free|Open|Net)BSD in OS lists; the rule strips those
//     contexts first, then convicts any surviving bsd mention, plus any
//     "across the board" licence claim. Scan surface = the PUBLISHED corpus:
//     sites/** filtered to the extensions tools/build.mjs's keepInSite ships,
//     with authoring `reviews/` directories skipped (they are not shipped and
//     legitimately quote the phrases they audit), and dist/** when built.
//   - Teeth: the planted-mutation arms below prove each leg convicts.
//
// TOOLING SYNC (cured in phlix-website-050 / S-website-36)
// --------------------------------------------------------
// tools/gen-font-notices.mjs is the single source of all three artefacts this
// gate pins: it writes the shared OFL.txt header with the both-locations
// pointer wording, and it regenerates BOTH THIRD-PARTY-NOTICES.md copies from
// one string. Regenerating therefore reproduces this contract instead of
// reverting it — the byte/phrase legs below are the tripwire if that ever
// drifts again.
//
// WHEN THIS FAILS
// ---------------
// A planted-phrase or bijection conviction that BUILDS/SCANS green means a leg
// was disabled or narrowed — restore it. Do not relax the clean arms: they are
// the no-false-positive contract over 50+ shipped kits.

import { execFileSync } from 'node:child_process';
import {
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
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { SITE_URL } from '../tools/gen-sitemap.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'tools', 'build.mjs');
const FONT_DIR = join(ROOT, 'shared', 'assets', 'fonts');
const REGISTRY = join(ROOT, 'shared', 'data', 'font-sources.json');
const NOTICES_ROOT = join(ROOT, 'THIRD-PARTY-NOTICES.md');
const NOTICES_POOL = join(FONT_DIR, 'THIRD-PARTY-NOTICES.md');

const tempRoots = [];
after(() => {
  // Literal paths owned by THIS file (mkdtempSync results), same cleanup law
  // as test/font-url-gate.test.mjs. Never a glob, never a variable root.
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

function scratch() {
  const dir = mkdtempSync(join(tmpdir(), 'phlix-licensegate-'));
  tempRoots.push(dir);
  return dir;
}

// ---------------------------------------------------------------------------
// Leg 1: registry <-> disk bijection over the font pool.
// ---------------------------------------------------------------------------

const slugify = (name) => name.toLowerCase().replace(/\s+/g, '-');

// Un-declared disk files are legitimate only if their family slug claims them
// (the legacy '<slug>-700-latin.woff2' residue whose families are all
// registered — per-family notice coverage holds). Family slugs can end in
// digits ('source-serif-4') so no single regex carves weights: match the
// LONGEST registered slug prefix whose remainder starts with '-<digit>'.
// Neither pass covers everything: a declared file's stem need not equal the
// family slug ('Fredoka One' declares 'fredoka-600-latin.woff2' — vendor
// naming), which is why declared-ness is checked first and separately.
function ownerOf(file, familySlugs) {
  let best = null;
  for (const s of familySlugs) {
    if (
      file.startsWith(s + '-') &&
      /^-\d/.test(file.slice(s.length)) &&
      (!best || s.length > best.length)
    ) {
      best = s;
    }
  }
  return best;
}

function poolFindings(registry, fontDir) {
  const findings = [];
  const families = registry.families;
  const familySlugs = new Set(Object.keys(families).map(slugify));
  const diskFiles = readdirSync(fontDir).filter((f) => f.endsWith('.woff2'));
  const declared = new Set();
  for (const fam of Object.values(families)) {
    for (const face of Object.values(fam.faces || {})) declared.add(face.file);
  }
  for (const [name, fam] of Object.entries(families)) {
    const lic = fam.licence || {};
    if (lic.spdx !== 'OFL-1.1') {
      findings.push(
        `registry family ${name}: licence.spdx is ${JSON.stringify(lic.spdx)}, expected OFL-1.1`,
      );
    }
    if (
      typeof lic.url !== 'string' ||
      !lic.url.startsWith('https://raw.githubusercontent.com/google/fonts/main/ofl/')
    ) {
      findings.push(
        `registry family ${name}: licence.url is not the google/fonts ofl/ source: ${JSON.stringify(lic.url)}`,
      );
    }
    const faceFiles = Object.values(fam.faces || {}).map((f) => f.file);
    if (faceFiles.length === 0) findings.push(`registry family ${name}: declares zero face files`);
    if (!faceFiles.some((f) => existsSync(join(fontDir, f)))) {
      findings.push(`registry family ${name}: none of its declared face files are present on disk`);
    }
    for (const f of faceFiles) {
      if (!existsSync(join(fontDir, f)))
        findings.push(`registry family ${name}: declared face file ${f} missing from ${fontDir}`);
    }
  }
  for (const file of diskFiles) {
    if (declared.has(file)) continue;
    if (!ownerOf(file, familySlugs))
      findings.push(
        `disk file ${file}: neither a declared face nor owned by a registered family slug`,
      );
  }
  return findings;
}

// ---------------------------------------------------------------------------
// Leg 2: notices table lists exactly the registry families.
// ---------------------------------------------------------------------------

function noticesTableFamilies(noticesText) {
  // | Family | Licence | Copyright | rows; header + separator skipped.
  const rows = noticesText.split('\n').filter((l) => /^\|\s*[^|-]/.test(l) && l.includes('|'));
  const names = [];
  for (const row of rows) {
    const first = row.split('|')[1].trim();
    if (/^:?-+:?$/.test(first) || first.toLowerCase() === 'family') continue;
    names.push(first);
  }
  return names;
}

function noticesFindings(noticesText, registry, label) {
  const findings = [];
  const listed = noticesTableFamilies(noticesText);
  const seen = new Set();
  for (const n of listed) {
    if (seen.has(n)) findings.push(`${label}: family ${n} listed twice in notices table`);
    seen.add(n);
    if (!registry.families[n])
      findings.push(`${label}: notices lists ${n} which is not a registry family`);
  }
  for (const n of Object.keys(registry.families)) {
    if (!seen.has(n)) findings.push(`${label}: registry family ${n} missing from notices table`);
  }
  return findings;
}

// The exact string tools/gen-font-notices.mjs emits when a family ends up with
// neither a fetched notice nor a documented UPSTREAM_NOTICE_PINS entry
// (phlix-website-025). Two families shipped it for years because the family-
// name bijection above never looks at the Copyright column — the placeholder
// passed CI while the OFL/Apache notice it stands for went unshipped.
const NOTICE_PLACEHOLDER = '**notice not retrieved — see the licence URL**';

function placeholderFindings(noticesText, label) {
  const findings = [];
  const lines = noticesText.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].includes(NOTICE_PLACEHOLDER)) {
      const fam = lines[i].startsWith('|') ? lines[i].split('|')[1].trim() : '(non-table line)';
      findings.push(
        `${label}: row ${fam}: Copyright column is the "${NOTICE_PLACEHOLDER}" placeholder — ` +
          'retrieve the real notice (or add a documented UPSTREAM_NOTICE_PINS entry in tools/gen-font-notices.mjs)',
      );
    }
  }
  return findings;
}

// ---------------------------------------------------------------------------
// Leg 3: banned licence phrases over a published corpus.
// ---------------------------------------------------------------------------

// Extensions tools/build.mjs's keepInSite ships (minus binaries for .txt-style
// reading); .md deliberately absent — authoring logs (sites/*/BUILD_LOG.md)
// legitimately QUOTE the phrases they are retiring; convicting the paperwork
// would cement the phrase into a gate that can never ship a note about it.
/**
 * phlix-website-050: the notices and the shared OFL header must be STRICT
 * UTF-8 and free of the U+FFFD replacement character — the signature of the
 * mojibake that sat in the Boogaloo row for years (upstream google/fonts has
 * shipped those bytes since 2015; the generator carries a documented repair).
 * Findings-shaped like every other leg here so the teeth arms reuse it.
 */
function utf8Findings(bytes, label) {
  const findings = [];
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    findings.push(`${label}: bytes are not valid UTF-8`);
    return findings;
  }
  if (text.includes('\uFFFD')) {
    findings.push(`${label}: contains U+FFFD (mojibake signature)`);
  }
  return findings;
}

const BELTRAN_ATTRIBUTION = 'John Vargas Beltrán';

const PUBLISHED_TEXT_EXT = new Set([
  '.html',
  '.css',
  '.js',
  '.json',
  '.xml',
  '.txt',
  '.svg',
  '.webmanifest',
]);
const BINARY_EXT = new Set([
  '.woff2',
  '.woff',
  '.ttf',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
]);

function walkPublished(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name === 'reviews' || entry.name.startsWith('.')) continue; // not shipped
      out.push(...walkPublished(join(dir, entry.name)));
      continue;
    }
    if (!entry.isFile()) continue;
    const ext = entry.name.slice(entry.name.lastIndexOf('.'));
    if (BINARY_EXT.has(ext)) continue;
    if (ext === '.md') continue;
    if (!PUBLISHED_TEXT_EXT.has(ext)) continue;
    out.push(join(dir, entry.name));
  }
  return out;
}

// "BSD" is true of operating systems, never of this project. Strip legitimate
// (Free|Open|Net)BSD mentions (velocity-x/docs.html runs an OS list) before
// convicting any remaining bsd token.
const OS_BSD = /(free|open|net)[- ]?bsd/gi;
const RULES = [
  { name: 'across-the-board licence claim', re: /across the board/i, strip: null },
  { name: 'false BSD licence claim', re: /bsd/i, strip: OS_BSD },
];

function phraseFindingsInFiles(files, rootLabel) {
  const findings = [];
  for (const file of files) {
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue; // unreadable binary-ish noise never convicts published copy
    }
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      for (const rule of RULES) {
        const hay = rule.strip ? lines[i].replace(rule.strip, '') : lines[i];
        if (rule.re.test(hay)) {
          findings.push(
            `${rootLabel}:${file.slice(rootLabel.length)}:${i + 1}: ${rule.name}: ${lines[i].trim().slice(0, 100)}`,
          );
        }
      }
    }
  }
  return findings;
}

// ---------------------------------------------------------------------------
// Real-builder fixture (font-url-gate makeRoot pattern, trimmed to our needs).
// ---------------------------------------------------------------------------

function makeRoot() {
  const dir = scratch();
  mkdirSync(join(dir, 'brand-kits'), { recursive: true });
  mkdirSync(join(dir, 'sites', 'probe', 'css'), { recursive: true });
  mkdirSync(join(dir, 'sites', 'probe', 'img'), { recursive: true });
  mkdirSync(join(dir, 'shared', 'assets', 'fonts'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }, null, 2), 'utf8');
  writeFileSync(join(dir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8'), 'utf8');
  writeFileSync(
    join(dir, '404.html'),
    `<html><head><meta name="robots" content="noindex" /></head><body><h1>404</h1><a href="${SITE_URL}/">home</a></body></html>`,
    'utf8',
  );
  writeFileSync(
    join(dir, 'brand-kits', 'probe.js'),
    "export default { slug: 'probe', name: 'probe', colors: { primary: '#112233' } };\n",
    'utf8',
  );
  writeFileSync(
    join(dir, 'brand-kits', 'expected-kits.json'),
    JSON.stringify({ count: 1, kits: ['probe.js'] }, null, 2),
    'utf8',
  );
  writeFileSync(
    join(dir, 'sites', 'probe', 'index.html'),
    '<html><head></head><body>x</body></html>',
    'utf8',
  );
  writeFileSync(join(dir, 'sites', 'probe', 'img', 'og.png'), 'png', 'utf8');
  writeFileSync(join(dir, 'sites', 'probe', 'css', 'base.css'), '.x { color: red; }\n', 'utf8');
  // The pool notice documents, at their real bytes.
  writeFileSync(
    join(dir, 'shared', 'assets', 'fonts', 'OFL.txt'),
    readFileSync(join(FONT_DIR, 'OFL.txt')),
  );
  writeFileSync(
    join(dir, 'shared', 'assets', 'fonts', 'THIRD-PARTY-NOTICES.md'),
    readFileSync(NOTICES_POOL),
  );
  return dir;
}

function runBuild(cwd) {
  try {
    execFileSync(process.execPath, [BUILD], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, stderr: '' };
  } catch (err) {
    return { code: err.status ?? 1, stderr: String(err.stderr ?? '') + String(err.message ?? '') };
  }
}

// ---------------------------------------------------------------------------

const registry = JSON.parse(readFileSync(REGISTRY, 'utf8'));

describe('font pool registry<->disk bijection (phlix-website-036)', () => {
  it('the shipped pool and registry agree, family by family', () => {
    const findings = poolFindings(registry, FONT_DIR);
    assert.equal(findings.length, 0, `pool bijection broken:\n${findings.join('\n')}`);
  });

  it('teeth: a registry family silently deleted convicts (acceptance mutation)', () => {
    const doctored = JSON.parse(JSON.stringify(registry));
    delete doctored.families['Abril Fatface']; // its file IS on disk, declared only here
    const findings = poolFindings(doctored, FONT_DIR);
    assert.ok(
      findings.some((f) => f.includes('abril-fatface-400-latin.woff2')),
      `deleting a family must convict via its orphaned disk file, got:\n${findings.join('\n')}`,
    );
  });

  it('teeth: a declared face file that does not exist convicts', () => {
    const doctored = JSON.parse(JSON.stringify(registry));
    const fam = Object.values(doctored.families)[0];
    fam.faces['999'] = { file: 'ghost-family-999-latin.woff2', url: 'https://example.invalid' };
    const findings = poolFindings(doctored, FONT_DIR);
    assert.ok(
      findings.some(
        (f) => f.includes('ghost-family-999-latin.woff2') && f.includes('missing from'),
      ),
      'a registry file with no disk bytes must convict',
    );
  });
});

describe('THIRD-PARTY-NOTICES.md — one document, both homes (phlix-website-036)', () => {
  it('root and pool copies exist and are byte-identical', () => {
    const a = readFileSync(NOTICES_ROOT);
    const b = readFileSync(NOTICES_POOL);
    assert.ok(
      a.equals(b),
      'root vs shared/assets/fonts copies differ — the OFL.txt pointer says they are the same document',
    );
  });

  it('the notices table lists exactly the registered families, both copies', () => {
    const findings = [
      ...noticesFindings(readFileSync(NOTICES_ROOT, 'utf8'), registry, 'root'),
      ...noticesFindings(readFileSync(NOTICES_POOL, 'utf8'), registry, 'pool'),
    ];
    assert.equal(findings.length, 0, `notices/registry drift:\n${findings.join('\n')}`);
  });

  it('OFL.txt header names BOTH notice locations (the pointer cure stays cured)', () => {
    const text = readFileSync(join(FONT_DIR, 'OFL.txt'), 'utf8');
    assert.match(text, /THIRD-PARTY-NOTICES\.md/);
    assert.match(
      text,
      /\/assets\/fonts\//,
      'pointer must tell deploy visitors where the notices ship',
    );
    assert.match(text, /repository root/, 'pointer must still name the authoring location');
  });

  it('no row carries the "notice not retrieved" placeholder, both copies (phlix-website-025)', () => {
    const findings = [
      ...placeholderFindings(readFileSync(NOTICES_ROOT, 'utf8'), 'root'),
      ...placeholderFindings(readFileSync(NOTICES_POOL, 'utf8'), 'pool'),
    ];
    assert.equal(findings.length, 0, `placeholder notices shipped:\n${findings.join('\n')}`);
  });

  it('teeth: a planted placeholder convicts the notices leg (acceptance mutation)', () => {
    const text = readFileSync(NOTICES_ROOT, 'utf8');
    const line = text.split('\n').find((l) => l.startsWith('| Abril Fatface |'));
    assert.ok(line, 'fixture assumes Abril Fatface row exists');
    const noticeCell = line.split('|')[3];
    assert.ok(noticeCell.includes('Copyright'), 'fixture assumes the row carries a real notice');
    const planted = text.replace(line, line.replace(noticeCell, ` ${NOTICE_PLACEHOLDER} `));
    assert.ok(planted.includes(NOTICE_PLACEHOLDER), 'fixture must be able to break the row');
    const findings = placeholderFindings(planted, 'doctored');
    assert.ok(
      findings.some((f) => f.includes('Abril Fatface')),
      `a planted placeholder must convict, got:\n${findings.join('\n')}`,
    );
  });

  it('teeth: a notices row deleted convicts the table leg', () => {
    const text = readFileSync(NOTICES_ROOT, 'utf8').split('\n');
    const idx = text.findIndex((l) => l.startsWith('| Abril Fatface |'));
    assert.ok(idx > 0, 'fixture assumes Abril Fatface row exists');
    text.splice(idx, 1);
    const findings = noticesFindings(text.join('\n'), registry, 'doctored');
    assert.ok(
      findings.some((f) => f.includes('Abril Fatface missing')),
      'a dropped row must convict',
    );
  });

  it('the REAL builder ships both notice documents byte-identically into dist/', () => {
    const dir = makeRoot();
    const r = runBuild(dir);
    assert.equal(r.code, 0, `fixture build must pass:\n${r.stderr}`);
    const distFonts = join(dir, 'dist', 'assets', 'fonts');
    for (const [file, source] of [
      ['OFL.txt', join(FONT_DIR, 'OFL.txt')],
      ['THIRD-PARTY-NOTICES.md', NOTICES_POOL],
    ]) {
      const shipped = join(distFonts, file);
      assert.ok(existsSync(shipped), `builder dropped ${file} from dist/assets/fonts/`);
      assert.ok(
        readFileSync(shipped).equals(readFileSync(source)),
        `builder rewrote ${file} — ships non-byte-identical`,
      );
    }
    // The header-stamp gates must not touch these: a stamped copy would drift
    // the pointer text the deploy serves next to the licence it points at.
    assert.match(readFileSync(join(distFonts, 'OFL.txt'), 'utf8'), /THIRD-PARTY-NOTICES\.md/);
  });

  it('repo dist/ (when a build is on disk) carries the same bytes', () => {
    const dist = join(ROOT, 'dist');
    if (!existsSync(dist)) return; // the CI `unit` job checks out without building
    for (const file of ['OFL.txt', 'THIRD-PARTY-NOTICES.md']) {
      const shipped = join(dist, 'assets', 'fonts', file);
      assert.ok(existsSync(shipped), `stale/absent dist copy of ${file} — rebuild before testing`);
      assert.ok(
        readFileSync(shipped).equals(readFileSync(join(FONT_DIR, file))),
        `dist ${file} drifted from source`,
      );
    }
  });
});

describe('notices are strict UTF-8 and mojibake-free (phlix-website-050)', () => {
  it('both notices copies and the shared OFL.txt are valid UTF-8 without U+FFFD', () => {
    const targets = [
      ['root notices', readFileSync(NOTICES_ROOT)],
      ['pool notices', readFileSync(NOTICES_POOL)],
      ['pool OFL.txt', readFileSync(join(FONT_DIR, 'OFL.txt'))],
    ];
    const distRoot = join(ROOT, 'dist');
    if (existsSync(distRoot)) {
      // The byte-equality legs above pin what ships; when a build is on disk
      // the published copies ride the same UTF-8 law (their equality to the
      // pool is owned by the 'carries the same bytes' test).
      targets.push([
        'dist notices',
        readFileSync(join(distRoot, 'assets', 'fonts', 'THIRD-PARTY-NOTICES.md')),
      ]);
      targets.push(['dist OFL.txt', readFileSync(join(distRoot, 'assets', 'fonts', 'OFL.txt'))]);
    }
    const findings = targets.flatMap(([label, bytes]) => utf8Findings(bytes, label));
    assert.equal(findings.length, 0, `mojibake gate:\n${findings.join('\n')}`);
  });

  it('the Boogaloo row carries the repaired attribution, both copies', () => {
    for (const [label, file] of [
      ['root', NOTICES_ROOT],
      ['pool', NOTICES_POOL],
    ]) {
      const line = readFileSync(file, 'utf8')
        .split('\n')
        .find((l) => l.startsWith('| Boogaloo |'));
      assert.ok(line, `${label} notices lost the Boogaloo row`);
      assert.ok(
        line.includes(BELTRAN_ATTRIBUTION),
        `${label} notices Boogaloo row must credit "${BELTRAN_ATTRIBUTION}" — got: ${line}`,
      );
    }
  });

  it('teeth: planted invalid bytes, scars and name-loss each convict (acceptance mutations)', () => {
    // (a) a lone lead byte with a non-continuation after it is not UTF-8 —
    // the fatal decoder must convict, not launder it into U+FFFD.
    assert.ok(
      utf8Findings(
        Buffer.concat([Buffer.from('Beltr'), Buffer.from([0xc3, 0x28])]),
        'planted',
      ).some((f) => f.includes('not valid UTF-8')),
      'invalid UTF-8 bytes must convict the strict leg',
    );
    // (b) the historical scar: re-break the live row's surname. The U+FFFD leg
    // convicts even though the doctored bytes are perfectly valid UTF-8 —
    // replacement characters are themselves clean, so these are two teeth.
    const scarred = readFileSync(NOTICES_ROOT, 'utf8').replace(
      BELTRAN_ATTRIBUTION,
      'John Vargas Beltr\uFFFDn\uFFFD',
    );
    assert.ok(
      scarred.includes('Beltr\uFFFDn\uFFFD'),
      'fixture assumes the attribution is present to break',
    );
    assert.ok(
      utf8Findings(Buffer.from(scarred, 'utf8'), 'doctored').some((f) => f.includes('U+FFFD')),
      'a planted U+FFFD must convict the scar leg',
    );
    // (c) attribution leg stands alone: clean UTF-8, name still wrong.
    const gutted = readFileSync(NOTICES_ROOT, 'utf8').replace(
      BELTRAN_ATTRIBUTION,
      'John Vargas Beltrn',
    );
    assert.deepEqual(
      utf8Findings(Buffer.from(gutted, 'utf8'), 'doctored'),
      [],
      'sanity: name-loss is valid UTF-8',
    );
    const row = gutted.split('\n').find((l) => l.startsWith('| Boogaloo |'));
    assert.ok(!row.includes(BELTRAN_ATTRIBUTION), 'name-loss must defeat the attribution assert');
  });
});

describe('banned licence phrases absent from published copy (phlix-website-007)', () => {
  it('sites/ corpus is clean', () => {
    const files = walkPublished(join(ROOT, 'sites'));
    assert.ok(files.length > 100, `sanity: expected a broad corpus, walked ${files.length} files`);
    const findings = phraseFindingsInFiles(files, join(ROOT, 'sites'));
    assert.equal(findings.length, 0, `false licence claims shipped:\n${findings.join('\n')}`);
  });

  it('dist/ corpus is clean (when a build is on disk)', () => {
    const dist = join(ROOT, 'dist');
    if (!existsSync(dist)) return;
    const findings = phraseFindingsInFiles(walkPublished(dist), dist);
    assert.equal(findings.length, 0, `false licence claims in dist:\n${findings.join('\n')}`);
  });

  it('the cured pages say the true thing', () => {
    assert.match(
      readFileSync(join(ROOT, 'sites', 'street-mural', 'about.html'), 'utf8'),
      /MPL-2\.0 server, MIT clients/,
    );
    assert.match(
      readFileSync(join(ROOT, 'sites', 'street-mural', 'js', 'main.js'), 'utf8'),
      /MPL-2\.0 server, MIT clients/,
    );
    const sp = readFileSync(join(ROOT, 'sites', 'solarpunk-eden', 'index.html'), 'utf8');
    assert.match(sp, /Phlix Server and the Hub are MPL-2\.0/);
    // The quote must be a true excerpt of the content.json FAQ answer.
    const faq = readFileSync(join(ROOT, 'shared', 'content.json'), 'utf8');
    assert.ok(
      faq.includes('MPL-2.0') && faq.includes('shared libraries, plugins, and clients are MIT'),
    );
  });

  it('teeth: planted phrases convict; OS-list FreeBSD does not (acceptance mutation)', () => {
    const dir = scratch();
    writeFileSync(
      join(dir, 'bad-tip.html'),
      '<p>BSD license means you own every pixel.</p>\n',
      'utf8',
    );
    writeFileSync(
      join(dir, 'bad-quote.html'),
      '<p>"MPL-2.0/MIT across the board" — the project</p>\n',
      'utf8',
    );
    writeFileSync(
      join(dir, 'bad-board.txt'),
      'the docs say the stack is MIT across the board\n',
      'utf8',
    );
    writeFileSync(
      join(dir, 'fine-os.html'),
      '<p>Runs on Linux, FreeBSD, OpenBSD and NetBSD hosts.</p>\n',
      'utf8',
    );
    writeFileSync(
      join(dir, 'notes.md'),
      'we removed the "BSD license means" phrase here in notes\n',
      'utf8',
    );
    const findings = phraseFindingsInFiles(walkPublished(dir), dir);
    assert.ok(
      findings.some((f) => f.includes('bad-board.txt')),
      '.txt is published and must convict',
    );
    assert.ok(
      findings.some((f) => f.includes('bad-tip.html') && f.includes('false BSD')),
      'planted BSD phrase must convict',
    );
    assert.ok(
      findings.some((f) => f.includes('bad-quote.html') && f.includes('across-the-board')),
      'planted across-the-board must convict',
    );
    assert.ok(
      !findings.some((f) => f.includes('fine-os.html')),
      'pure OS-list FreeBSD/OpenBSD/NetBSD context must not convict',
    );
    assert.ok(
      !findings.some((f) => f.includes('notes.md')),
      '.md authoring notes are outside the published corpus',
    );
    const clean = scratch();
    writeFileSync(
      join(clean, 'index.html'),
      '<p>Phlix Server and the Hub are MPL-2.0 — shared libraries, plugins and clients are MIT.</p>\n',
      'utf8',
    );
    assert.deepEqual(
      phraseFindingsInFiles(walkPublished(clean), clean),
      [],
      'the true split wording must not convict',
    );
  });

  it('teeth: a reviews/ archive quoting the phrases does not convict (not shipped)', () => {
    const dir = scratch();
    mkdirSync(join(dir, 'reviews'), { recursive: true });
    writeFileSync(
      join(dir, 'reviews', 'REVIEW.md'),
      'the site said "BSD license means you own every pixel."\n',
      'utf8',
    );
    writeFileSync(
      join(dir, 'reviews', 'ledger.txt'),
      'quote: "across the board" was wrong\n',
      'utf8',
    );
    assert.deepEqual(
      phraseFindingsInFiles(walkPublished(dir), dir),
      [],
      'authoring archives are build-excluded and gate-excluded',
    );
  });
});
