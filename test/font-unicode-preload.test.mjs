// Guard: the two halves of the hero-font fix — every shipped @font-face for a
// latin-subset pool binary declares its unicode-range slice, and every built
// kit landing preloads its hero face (finding phlix-website-013, S-web-012).
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR.
//
// WHY THIS FILE EXISTS
// --------------------
// The audit measured `rel="preload"` on 0 of 723 dist pages: a kit page could
// not start its WOFF2 fetch until the browser had downloaded, parsed and
// applied base.css — one full round-trip into the critical path — while the
// heaviest kits carried ~435 KB of fonts per page. The same sweep found the
// generated @font-face blocks (tools/vendor-fonts.mjs, the region that became
// managedBlock's emit loop) dropping the css2 `unicode-range` on the floor: a
// latin-subset binary declared with no range tells the browser nothing, so the
// file is treated as the family's whole coverage and the slice discipline that
// keeps CJK and other full files off latin-only pages is invisible to the
// matcher.
//
// WHAT THIS FILE ASSERTS
// ----------------------
//  On the REAL tree (cheap, read-only):
//    1. every sites/**/*.css @font-face whose src is a pool -latin.woff2
//       declares a unicode-range starting at U+0000-00FF — including the
//       hand-authored layer outside the vendor-fonts sentinels, which is why
//       the corpus migration ran alongside the generator change;
//    2. the managed block survives the repo's own prettier gate (the wrap
//       unicodeRangeDecl hand-computes is the wrap prettier prints);
//  On a FIXTURE tree (the real tools run, not a reimplementation):
//    3. --emit writes the range, verbatim when the registry captured one and
//       the LATIN constant when the face predates the capture;
//    4. the build stamps exactly one `rel="preload" as="font"` per built kit
//       page, riding AFTER the CSP meta so `font-src 'self'` governs it, and
//       naming a file that really ships in dist/assets/fonts/;
//    5. the stamp is resolved from the site's OWN shipped CSS: a kit naming a
//       hero family its stylesheet never declares is left unstamped — no
//       preload for a face the page cannot paint;
//    6. the root landing and root 404 carry no font preload at all (the
//       gallery's measured refusal, test/csp-gate.test.mjs law 8, stays
//       refused rather than silently re-widened);
//    7. teeth — a page authored with its own font preload aborts the build
//       rather than shipping two, in every attribute order and quoting the
//       HTML allows (r1 MINOR-3: the original literal guard caught only the
//       canonical spelling);
//    8. a hero face declared only in the PAGE's own inline <style> — the
//       hand-authored layer two kits wrote into the page instead of a
//       stylesheet (r1 MAJOR-1) — still gets its stamp, resolved from the
//       page's own bytes.

import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The root 404 fixture must speak the real site.url: build.mjs pins the
// no-JS gallery link against it (errorPage), same discipline as
// test/social-meta.test.mjs.
import { SITE_URL } from '../tools/gen-sitemap.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'tools', 'build.mjs');
const FONTS = join(ROOT, 'tools', 'vendor-fonts.mjs');

// Must stay byte-identical to LATIN_UNICODE_RANGE in tools/vendor-fonts.mjs.
const LATIN_RANGE =
  'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, ' +
  'U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';

const tempRoots = [];
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

function fixture(pattern) {
  const dir = mkdtempSync(join(tmpdir(), pattern));
  tempRoots.push(dir);
  return dir;
}

/** Every @font-face body in a CSS string, with the file it points at. */
function faces(css) {
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => {
    const body = m[1];
    return {
      body,
      pool: (body.match(/assets\/fonts\/([a-z0-9-]+\.woff2)/) || [])[1] ?? null,
    };
  });
}

// ---------------------------------------------------------------------------
// laws 1-2: the real corpus
// ---------------------------------------------------------------------------

describe('the shipped corpus declares the latin slice on every pool face', () => {
  const sheets = [];
  for (const slug of readdirSync(join(ROOT, 'sites')).sort()) {
    const dir = join(ROOT, 'sites', slug, 'css');
    if (!existsSync(dir)) continue;
    const walk = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.css')) sheets.push(p);
      }
    };
    walk(dir);
  }

  it('law 1: every @font-face pointing at a pool -latin.woff2 carries unicode-range', () => {
    const offenders = [];
    let poolFaces = 0;
    for (const sheet of sheets) {
      const css = readFileSync(sheet, 'utf8');
      for (const f of faces(css)) {
        if (!f.pool || !f.pool.endsWith('-latin.woff2')) continue;
        poolFaces++;
        const range = (f.body.match(/unicode-range:\s*([^;]+);/) || [])[1]?.trim();
        if (!range || !/^U\+0000-00FF\b/i.test(range)) {
          offenders.push(`${sheet.slice(ROOT.length + 1)} → ${f.pool}`);
        }
      }
    }
    // Non-vacuity: the sweep must actually be looking at pool faces, or a
    // changed glob would keep this green over an empty set.
    assert.ok(poolFaces > 500, `expected the corpus's pool faces, measured ${poolFaces}`);
    assert.deepEqual(offenders, [], `${offenders.length} pool face(s) ship without a latin range`);
  });

  it('law 2: the generated block is prettier-stable (format:check gate)', () => {
    // The hand-wrapped unicodeRangeDecl shape must be what prettier prints, or
    // every regenerated site reds `npm run format:check` in CI. Checked over
    // every site stylesheet that carries the managed block.
    const managed = sheets.filter((s) => readFileSync(s, 'utf8').includes('vendor-fonts:begin'));
    assert.ok(managed.length > 10, `expected managed sites, measured ${managed.length}`);
    const out = runPrettierCheck(managed);
    assert.equal(
      out.status,
      0,
      `prettier would rewrap the generated block:\n${out.stdout}${out.stderr}`,
    );
  });
});

function runPrettierCheck(files) {
  try {
    const stdout = execFileSync(
      join(ROOT, 'node_modules', '.bin', 'prettier'),
      ['--check', ...files],
      {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return { status: err.status ?? 1, stdout: err.stdout ?? '', stderr: err.stderr ?? '' };
  }
}

// ---------------------------------------------------------------------------
// law 3: vendor-fonts --emit writes the range
// ---------------------------------------------------------------------------

describe('vendor-fonts --emit preserves the unicode-range slice', () => {
  /**
   * One kit, one site, a two-family registry: `Anton` carries a captured
   * range (the post-S-web-012 shape) and `Bebas Neue` carries none (the
   * pre-existing shape every committed face speaks). The emit must declare
   * the captured value verbatim and the latin constant for the older face.
   */
  function makeEmitFixture() {
    const dir = fixture('phlix-w013-emit-');
    mkdirSync(join(dir, 'tools'), { recursive: true });
    mkdirSync(join(dir, 'brand-kits'), { recursive: true });
    mkdirSync(join(dir, 'shared', 'data'), { recursive: true });
    mkdirSync(join(dir, 'shared', 'assets', 'fonts'), { recursive: true });
    mkdirSync(join(dir, 'sites', 'alpha-kit', 'css'), { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }), 'utf8');
    // vendor-fonts' block guard imports prettier, which must resolve from the
    // fixture: a symlink (not a copy) keeps the run cheap, and the copied
    // .prettierrc.json is what resolveConfig finds.
    symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
    cpSync(FONTS, join(dir, 'tools', 'vendor-fonts.mjs'));
    cpSync(join(ROOT, 'tools', 'kit-inventory.mjs'), join(dir, 'tools', 'kit-inventory.mjs'));
    cpSync(join(ROOT, '.prettierrc.json'), join(dir, '.prettierrc.json'));

    writeFileSync(
      join(dir, 'brand-kits', 'alpha-kit.js'),
      `export default { slug: 'alpha-kit', name: 'Alpha', fonts: { headline: { family: 'Anton', weight: [400] }, display: { family: 'Bebas Neue', weight: [400] } } };\n`,
      'utf8',
    );
    // kit-inventory refuses a corpus without the hand-maintained pin.
    writeFileSync(
      join(dir, 'brand-kits', 'expected-kits.json'),
      JSON.stringify({ count: 1, kits: ['alpha-kit.js'] }),
      'utf8',
    );
    writeFileSync(
      join(dir, 'sites', 'alpha-kit', 'index.html'),
      '<!doctype html><html lang="en"><head><title>Alpha</title></head><body><h1>Alpha</h1></body></html>',
      'utf8',
    );
    writeFileSync(
      join(dir, 'sites', 'alpha-kit', 'css', 'base.css'),
      ':root {\n  --font-headline: Anton, sans-serif;\n}\n',
      'utf8',
    );

    const face = (file) => ({
      file,
      url: `https://fonts.gstatic.com/s/x/${file}`,
      sha256: '0'.repeat(64),
      sourceWeight: 400,
      clamped: false,
    });
    const registry = {
      $schema: './font-sources-1.schema.json',
      description: 'fixture',
      generatedBy: 'fixture',
      pool: 'shared/assets/fonts',
      webPrefix: '../../assets/fonts',
      families: {
        Anton: {
          source: 'google-fonts',
          sourceFamily: 'Anton',
          category: 'Display',
          licence: { spdx: 'OFL-1.1', name: 'OFL', url: 'https://example.invalid/OFL.txt' },
          substitution: null,
          weights: ['400'],
          faces: {
            400: { ...face('anton-400-latin.woff2'), unicodeRange: 'U+0000-00FF, U+0152-0153' },
          },
          usedBy: ['alpha-kit:headline'],
        },
        'Bebas Neue': {
          source: 'google-fonts',
          sourceFamily: 'Bebas Neue',
          category: 'Display',
          licence: { spdx: 'OFL-1.1', name: 'OFL', url: 'https://example.invalid/OFL.txt' },
          substitution: null,
          weights: ['400'],
          faces: { 400: face('bebas-neue-400-latin.woff2') },
          usedBy: ['alpha-kit:headline'],
        },
      },
    };
    writeFileSync(
      join(dir, 'shared', 'data', 'font-sources.json'),
      JSON.stringify(registry, null, 2),
      'utf8',
    );
    for (const f of ['anton-400-latin.woff2', 'bebas-neue-400-latin.woff2']) {
      writeFileSync(join(dir, 'shared', 'assets', 'fonts', f), 'wOF2-fixture');
    }
    return dir;
  }

  it('law 3: a captured range rides verbatim; a face predating the capture gets the latin constant', () => {
    const dir = makeEmitFixture();
    execFileSync(
      process.execPath,
      [join(dir, 'tools', 'vendor-fonts.mjs'), '--emit', '--site', 'alpha-kit'],
      {
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    const css = readFileSync(join(dir, 'sites', 'alpha-kit', 'css', 'base.css'), 'utf8');
    // The wrapped declaration is prettier's multi-line shape; compare the
    // VALUE with its line-wrapping folded away.
    const rangeOf = (body) =>
      (body.match(/unicode-range:\s*([^;]+);/) || [])[1]?.replace(/\s*\n\s*/g, ' ').trim();
    const byFamily = Object.fromEntries(
      faces(css).map((f) => [
        (f.body.match(/font-family:\s*([^;]+);/) || [])[1]?.trim().replace(/^['"]|['"]$/g, ''),
        rangeOf(f.body),
      ]),
    );
    assert.equal(
      byFamily['Anton'],
      'U+0000-00FF, U+0152-0153',
      'captured range did not ride verbatim',
    );
    assert.equal(
      byFamily['Bebas Neue'],
      LATIN_RANGE,
      'uncaptured face did not get the latin constant',
    );
    // The wrapped declaration must be exactly what prettier prints — the
    // emitter's own assertPrettierStable ran during --emit, and it throws
    // rather than writing, so reaching here already proves the shape; this
    // re-proves it from the outside.
    const check = runPrettierCheck([join(dir, 'sites', 'alpha-kit', 'css', 'base.css')]);
    assert.equal(
      check.status,
      0,
      `emitted block is not prettier-stable:\n${check.stdout}${check.stderr}`,
    );
  });
});

// ---------------------------------------------------------------------------
// laws 4-7: the build's preload stamp
// ---------------------------------------------------------------------------

describe('build stamps the hero-face preload', () => {
  /**
   * A minimal buildable root (same shape as test/social-meta.test.mjs), with
   * one real font fact added: the kit's headline family is a pool face the
   * site's own CSS declares, and the binary ships under shared/assets/fonts.
   *
   * `siteCss` lets a law plant a stylesheet whose faces do NOT match the kit
   * (law 5), `extraHead` lets a page author its own preload (law 7), and
   * `inlineStyle` puts an @font-face layer into every page's own <style> —
   * the shape two real kits ship (law 8).
   */
  function makeBuildFixture({ siteCss, extraHead = '', inlineStyle = '' } = {}) {
    const dir = fixture('phlix-w013-build-');
    mkdirSync(join(dir, 'brand-kits'), { recursive: true });
    mkdirSync(join(dir, 'sites', 'alpha-kit', 'css'), { recursive: true });
    mkdirSync(join(dir, 'sites', 'alpha-kit', 'js'), { recursive: true });
    mkdirSync(join(dir, 'sites', 'alpha-kit', 'img'), { recursive: true });
    mkdirSync(join(dir, 'shared', 'assets', 'fonts'), { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }), 'utf8');

    writeFileSync(
      join(dir, 'brand-kits', 'alpha-kit.js'),
      `export default { slug: 'alpha-kit', name: 'Alpha', colors: { primary: '#112233' }, fonts: { headline: { family: 'Anton', weight: [400] } } };\n`,
      'utf8',
    );
    writeFileSync(
      join(dir, 'brand-kits', 'expected-kits.json'),
      JSON.stringify({ count: 1, kits: ['alpha-kit.js'] }),
      'utf8',
    );
    writeFileSync(
      join(dir, 'sites', 'alpha-kit', 'css', 'theme.css'),
      'body{color:#112233}\n',
      'utf8',
    );
    writeFileSync(
      join(dir, 'sites', 'alpha-kit', 'js', 'main.js'),
      'console.log("alpha");\n',
      'utf8',
    );
    writeFileSync(join(dir, 'sites', 'alpha-kit', 'img', 'og.png'), 'png', 'utf8');
    writeFileSync(
      join(dir, 'sites', 'alpha-kit', 'css', 'base.css'),
      siteCss ??
        `:root { --font-headline: 'Anton', sans-serif; }\n` +
          `h1 { font-family: var(--font-headline); font-weight: 400; }\n` +
          `@font-face {\n  font-family: 'Anton';\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;\n  src: url('../../assets/fonts/anton-400-latin.woff2') format('woff2');\n}\n`,
      'utf8',
    );
    writeFileSync(
      join(dir, 'shared', 'assets', 'fonts', 'anton-400-latin.woff2'),
      'wOF2-fixture',
      'utf8',
    );

    const page = (title) =>
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>${extraHead}` +
      `${inlineStyle}` +
      `<link rel="stylesheet" href="css/base.css"><link rel="stylesheet" href="css/theme.css"></head>` +
      `<body><h1>Alpha</h1><script src="js/main.js" defer></script></body></html>`;
    for (const [name, title] of [
      ['index.html', 'Alpha — Phlix'],
      ['features.html', 'Features — Alpha'],
    ]) {
      writeFileSync(join(dir, 'sites', 'alpha-kit', name), page(title), 'utf8');
    }
    writeFileSync(
      join(dir, 'sites', 'alpha-kit', '404.html'),
      `<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex" />${extraHead}${inlineStyle}</head><body><h1>404</h1></body></html>`,
      'utf8',
    );
    writeFileSync(join(dir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8'), 'utf8');
    writeFileSync(
      join(dir, '404.html'),
      `<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex" /></head>` +
        `<body><h1>404</h1><a href="${SITE_URL}/">home</a></body></html>`,
      'utf8',
    );
    return dir;
  }

  function runBuild(cwd) {
    try {
      return {
        code: 0,
        out: execFileSync(process.execPath, [BUILD], {
          cwd,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        }),
      };
    } catch (err) {
      return { code: err.status ?? 1, out: `${err.stdout ?? ''}${err.stderr ?? ''}` };
    }
  }

  const PRELOAD = /<link rel="preload" href="([^"]+)" as="font" type="font\/woff2" crossorigin>/g;

  it('law 4: every built kit page carries exactly one hero preload, after the CSP meta, naming a shipped file', () => {
    const dir = makeBuildFixture();
    const r = runBuild(dir);
    assert.equal(r.code, 0, r.out);
    for (const page of ['index.html', 'features.html', '404.html']) {
      const html = readFileSync(join(dir, 'dist', 'alpha-kit', page), 'utf8');
      const hits = [...html.matchAll(PRELOAD)];
      assert.equal(
        hits.length,
        1,
        `${page}: expected exactly one font preload, found ${hits.length}`,
      );
      assert.equal(hits[0][1], '../assets/fonts/anton-400-latin.woff2', `${page}: wrong hero file`);
      assert.ok(
        existsSync(resolve(join(dir, 'dist', 'alpha-kit'), hits[0][1])),
        `${page}: preload names a file dist does not ship`,
      );
      // The meta CSP governs only what follows it (tools/csp.mjs + injectCspMeta),
      // so the preload must be behind the tag or `font-src 'self'` cannot reach it.
      assert.ok(
        html.indexOf('http-equiv="Content-Security-Policy"') < html.indexOf('rel="preload"'),
        `${page}: preload rides ahead of the CSP meta — an ungoverned fetch`,
      );
    }
    assert.match(r.out, /hero font preload: 1 face\(s\) preloaded on 3 kit page\(s\)/);
  });

  it('law 5: a hero the site CSS never declares is left unstamped', () => {
    // The kit's word alone is not permission to preload: the href is resolved
    // from the shipped stylesheet, so a page that would never paint the face
    // gets no bandwidth spent on it.
    const dir = makeBuildFixture({
      siteCss:
        `:root { --font-headline: 'Anton', sans-serif; }\n` +
        `h1 { font-family: var(--font-headline); }\n` +
        `@font-face {\n  font-family: 'Other';\n  font-weight: 400;\n  src: url('../../assets/fonts/anton-400-latin.woff2') format('woff2');\n}\n`,
    });
    const r = runBuild(dir);
    assert.equal(r.code, 0, r.out);
    const html = readFileSync(join(dir, 'dist', 'alpha-kit', 'index.html'), 'utf8');
    assert.equal(
      [...html.matchAll(PRELOAD)].length,
      0,
      'stamped a face the site CSS does not declare',
    );
    assert.match(r.out, /hero font preload: 0 face\(s\) preloaded on 0 kit page\(s\)/);
  });

  it('law 6: the root landing and root 404 carry no font preload (gallery refusal)', () => {
    const dir = makeBuildFixture();
    assert.equal(runBuild(dir).code, 0);
    // The root gallery's own preload experiment measured a TBT regression
    // (test/csp-gate.test.mjs law 8) and the page rides a single ranged
    // variable face; the stamp is scoped to kit pages, not the corpus.
    for (const page of ['index.html', '404.html']) {
      const html = readFileSync(join(dir, 'dist', page), 'utf8');
      assert.equal([...html.matchAll(PRELOAD)].length, 0, `root ${page} gained a font preload`);
    }
  });

  it('law 7: teeth — an authored font preload aborts the build in every legal spelling (r1 MINOR-3)', () => {
    // The guard reads the <link> tag and its two attributes independently of
    // order and quoting: the original single-shape literal let `<link as="font"
    // … rel="preload">` and the fully unquoted form ship two preloads for one
    // binary, which is exactly the waste the refusal exists to prevent.
    const spellings = [
      '<link rel="preload" href="assets/fonts/anton-400-latin.woff2" as="font" type="font/woff2" crossorigin>',
      '<link as="font" href="assets/fonts/anton-400-latin.woff2" rel="preload" type="font/woff2" crossorigin>',
      '<link rel=preload href=assets/fonts/anton-400-latin.woff2 as=font>',
    ];
    for (const extraHead of spellings) {
      const dir = makeBuildFixture({ extraHead });
      const r = runBuild(dir);
      assert.notEqual(r.code, 0, `double preload shipped green for: ${extraHead}`);
      assert.match(r.out, /refusing to double-inject/);
    }
  });

  it('law 8: a hero declared only in an inline <style> is stamped from the page (r1 MAJOR-1)', () => {
    // neon-blossom and pastel-dreamscape write their hero @font-face blocks
    // into the page, not a stylesheet: the css/ scan alone never saw them, and
    // 18 pages shipped a self-hosted hero face with no preload. The resolver
    // falls back to the page's OWN inline bytes, same weight ladder, same
    // ships-in-dist rule.
    const dir = makeBuildFixture({
      siteCss: `:root { --font-headline: 'Anton', sans-serif; }\nh1 { font-family: var(--font-headline); }\n`,
      inlineStyle:
        `<style>\n` +
        `@font-face {\n  font-family: 'Anton';\n  src: url('../assets/fonts/anton-400-latin.woff2') format('woff2');\n` +
        `  font-weight: 400;\n  font-style: normal;\n  font-display: swap;\n}\n</style>`,
    });
    const r = runBuild(dir);
    assert.equal(r.code, 0, r.out);
    for (const page of ['index.html', 'features.html', '404.html']) {
      const html = readFileSync(join(dir, 'dist', 'alpha-kit', page), 'utf8');
      const hits = [...html.matchAll(PRELOAD)];
      assert.equal(
        hits.length,
        1,
        `${page}: expected exactly one font preload, found ${hits.length}`,
      );
      assert.equal(
        hits[0][1],
        '../assets/fonts/anton-400-latin.woff2',
        `${page}: inline-layer hero not resolved`,
      );
    }
    assert.match(r.out, /hero font preload: 1 face\(s\) preloaded on 3 kit page\(s\)/);
  });
});
