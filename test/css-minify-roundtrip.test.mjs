// Guard: the build's CSS minifier must treat quoted strings as CONTENT, not
// as formatting (finding phlix-website-006).
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR.
//
// WHY THIS FILE EXISTS
// --------------------
// tools/build.mjs minified CSS with a chain of global regexes that ran
// straight through quoted strings:
//
//     .replace(/\s+/g, ' ')
//     .replace(/\s*([{}:;,>])\s*/g, '$1')
//
// Real shipped copy died on that. copper-steampunk's mascot line
// `content: 'Cogsworth: ';` and pixel-dungeon's `content: 'Blip: ';` — a
// label and a VISIBLE TRAILING SPACE — minified to `content:'Cogsworth:'` and
// `content:'Blip:'`: the colon/whitespace inside the quotes is payload text,
// and the deployed pages rendered "Cogsworth:Name" with no gap. The same
// hazard covers quoted `url("data:...")` SVGs, where commas, colons and runs
// of spaces inside the string are path/viewBox data — collapsing them corrupts
// the image bytes.
//
// A check that claims "quotes survive" must run the REAL shipped builder, not
// a reimplementation kept in a test file — a reimplementation drifts the day
// the builder changes, and green would mean nothing. So this builds actual
// fixture roots (same pattern as test/brand-kit-load.test.mjs law 4) by
// exec'ing tools/build.mjs with cwd pointed at them, and reads what the build
// wrote into the fixture's dist/.
//
// WHAT IT ASSERTS
// ---------------
//   1. The source anchors: the exact buggy literals are still in the two real
//      site stylesheets, so the fixture bytes cannot drift away from the
//      content this law exists to protect.
//   2. Real-byte round trip: copies of the two REAL components.css files go
//      through the actual build, and the minified dist bytes still contain
//      `content:'Cogsworth: '` and `content:'Blip: '` — trailing space and
//      all.
//   3. Exact-bytes round trip on a synthetic adversarial sheet: a known
//      minified output is asserted whole, covering a prose apostrophe in a
//      comment (must not open a fake string), a string packed with CSS
//      structural punctuation, and a quoted data URI whose interior double
//      space is image data.
//   4. Anti-laziness: the fix must not be "stop minifying". The same dist
//      files are pinned to still be whitespace-squeezed, comment-free and
//      smaller than the source.
//
// WHEN THIS FAILS
// ---------------
// If the minifier was touched and a string lost bytes, the round-trip arms
// below convict the change. Restore the string-aware scan in
// tools/build.mjs; do not relax the expected bytes here — they are the bug
// report made executable.

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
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

// The two real-world cases, quoted exactly as they must survive.
const COGSWORTH_SRC = "content: 'Cogsworth: ';";
const COGSWORTH_MIN = "content:'Cogsworth: '";
const BLIP_SRC = "content: 'Blip: ';";
const BLIP_MIN = "content:'Blip: '";

const tempRoots = [];
after(() => {
  // Literal paths owned by THIS file (mkdtempSync results), the same shape as
  // test/brand-kit-load.test.mjs cleanup. Never a glob, never a variable root.
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

/**
 * A minimal-but-real project root tools/build.mjs can run against: one kit
 * per entry of `sites` (slug -> { css: { relPath: text } }), the repo's real
 * landing template, and the 404 root the build's url-pin demands — the same
 * fixture anatomy as brand-kit-load.test.mjs.
 */
function makeRoot(sites) {
  const dir = mkdtempSync(join(tmpdir(), 'phlix-cssroundtrip-'));
  tempRoots.push(dir);
  mkdirSync(join(dir, 'brand-kits'), { recursive: true });
  mkdirSync(join(dir, 'sites'), { recursive: true });
  // The build's font-url gate (phlix-website-003) validates every relative
  // url() in emitted CSS against the shipped pool, so a fixture that copies
  // REAL sites must also carry the real shared/ tree the build copies into
  // dist/assets/. Without it the gate would convict the fixture, not the
  // minifier this law is about.
  cpSync(join(ROOT, 'shared'), join(dir, 'shared'), { recursive: true, dereference: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }, null, 2), 'utf8');
  writeFileSync(join(dir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8'), 'utf8');
  writeFileSync(
    join(dir, '404.html'),
    `<html><head><meta name="robots" content="noindex" /></head><body><h1>404</h1><a href="${SITE_URL}/">home</a></body></html>`,
    'utf8',
  );

  const pinned = [];
  for (const [slug, entry] of Object.entries(sites)) {
    writeFileSync(
      join(dir, 'brand-kits', `${slug}.js`),
      `export default { slug: '${slug}', name: '${slug}', colors: { primary: '#112233' } };\n`,
      'utf8',
    );
    pinned.push(`${slug}.js`);
    mkdirSync(join(dir, 'sites', slug, 'img'), { recursive: true });
    writeFileSync(
      join(dir, 'sites', slug, 'index.html'),
      '<html><head></head><body>x</body></html>',
      'utf8',
    );
    writeFileSync(join(dir, 'sites', slug, 'img', 'og.png'), 'png', 'utf8');
    for (const [rel, text] of Object.entries(entry.css)) {
      const out = join(dir, 'sites', slug, rel);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, text, 'utf8');
    }
    if (entry.copyRealSite) {
      // cpSync the REAL subtree (html/css/js/img...), dereferencing symlinks
      // so the fixture is plain files; build.mjs' own keepInSite filter still
      // runs on the copy into dist/, exactly as in a production build.
      cpSync(join(ROOT, 'sites', slug), join(dir, 'sites', slug), {
        recursive: true,
        dereference: true,
      });
      // S-website-05: the real subtree carries a real :root, so the kit must
      // be the real one too — the kit↔CSS agreement gate would otherwise
      // convict the synthetic #112233 stand-in, not the minifier law at test.
      cpSync(join(ROOT, 'brand-kits', `${slug}.js`), join(dir, 'brand-kits', `${slug}.js`));
    }
  }
  writeFileSync(
    join(dir, 'brand-kits', 'expected-kits.json'),
    JSON.stringify({ count: pinned.length, kits: pinned.sort() }, null, 2),
    'utf8',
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
    return { code: err.status ?? 1, stderr: err.stderr ?? '' };
  }
}

// The synthetic adversarial sheet (law 3). Every byte of its expected
// minified form is pinned: a comment whose prose apostrophe must not fake a
// string; a content string loaded with the exact punctuation the old regex
// ate (`, : ; { }` and the single spaces around them); a quoted data URI
// whose double space is image data; and the squeeze that must STILL happen
// around all of it.
const NASTY_SRC = `/* don't let a prose apostrophe fake a string */
.lab {
  content: "a, b: c {d} e; f";
  background: url("data:image/svg+xml,<svg viewBox='0  0 24 24'%3E%3C/svg%3E");
}
`;
const NASTY_MIN =
  `.lab{content:"a, b: c {d} e; f";` +
  `background:url("data:image/svg+xml,<svg viewBox='0  0 24 24'%3E%3C/svg%3E")}`;

describe('css minifier round trip (phlix-website-006)', () => {
  it('the two real-world literals this law exists for are still in sites/', () => {
    const copper = readFileSync(
      join(ROOT, 'sites', 'copper-steampunk', 'css', 'components.css'),
      'utf8',
    );
    const pixel = readFileSync(
      join(ROOT, 'sites', 'pixel-dungeon', 'css', 'components.css'),
      'utf8',
    );
    assert.ok(
      copper.includes(COGSWORTH_SRC),
      `copper-steampunk components.css no longer carries ${JSON.stringify(COGSWORTH_SRC)} — ` +
        'if the copy changed deliberately, update this law and the fixture in the same commit',
    );
    assert.ok(
      pixel.includes(BLIP_SRC),
      `pixel-dungeon components.css no longer carries ${JSON.stringify(BLIP_SRC)} — ` +
        'if the copy changed deliberately, update this law and the fixture in the same commit',
    );
  });

  it('the REAL build preserves the shipped mascot labels byte-exact', () => {
    const dir = makeRoot({
      'copper-steampunk': { copyRealSite: true, css: {} },
      'pixel-dungeon': { copyRealSite: true, css: {} },
    });
    const { code, stderr } = runBuild(dir);
    assert.equal(code, 0, `fixture build of the two real sites failed:\n${stderr}`);

    const copper = readFileSync(
      join(dir, 'dist', 'copper-steampunk', 'css', 'components.css'),
      'utf8',
    );
    const pixel = readFileSync(join(dir, 'dist', 'pixel-dungeon', 'css', 'components.css'), 'utf8');
    assert.ok(
      copper.includes(COGSWORTH_MIN),
      'the minifier ate the trailing space (or colon gap) again: ' +
        `expected ${JSON.stringify(COGSWORTH_MIN)} in dist/copper-steampunk/css/components.css`,
    );
    assert.ok(
      pixel.includes(BLIP_MIN),
      `expected ${JSON.stringify(BLIP_MIN)} in dist/pixel-dungeon/css/components.css`,
    );

    // Anti-laziness (law 4 on the real bytes): the same files are still
    // minified — no newlines, no comments, smaller than the source. "Stop
    // minifying" would satisfy the preserve-arms above and must not pass here.
    for (const [name, min, src] of [
      [
        'copper-steampunk',
        copper,
        readFileSync(join(ROOT, 'sites', 'copper-steampunk', 'css', 'components.css'), 'utf8'),
      ],
      [
        'pixel-dungeon',
        pixel,
        readFileSync(join(ROOT, 'sites', 'pixel-dungeon', 'css', 'components.css'), 'utf8'),
      ],
    ]) {
      assert.ok(
        !min.includes('\n'),
        `dist/${name}/css/components.css carries newlines — not minified`,
      );
      assert.ok(
        !min.includes('/*'),
        `dist/${name}/css/components.css carries a comment — not minified`,
      );
      assert.ok(
        min.length < src.length,
        `dist/${name}/css/components.css is not smaller than its source`,
      );
    }
  });

  it('the REAL build round-trips an adversarial sheet to its exact bytes', () => {
    const dir = makeRoot({
      'string-lab': { css: { 'css/components.css': NASTY_SRC } },
    });
    const { code, stderr } = runBuild(dir);
    assert.equal(code, 0, `fixture build failed:\n${stderr}`);
    const out = join(dir, 'dist', 'string-lab', 'css', 'components.css');
    assert.ok(existsSync(out), 'string-lab css never reached dist/');
    assert.equal(
      readFileSync(out, 'utf8'),
      NASTY_MIN,
      'minified bytes diverged from the pinned string-aware expectation',
    );
  });
});
