// Guard: tools/kit-schema.mjs — the unified brand-kit normalizer — maps every
// dialect in the corpus and refuses every shape it has not been taught.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR.
//
// WHY THIS FILE EXISTS
// --------------------
// Findings phlix-website-004 (High) and phlix-website-028 (Medium): five kits
// spell their colours `palette` instead of `colors`, seven spell their type
// `typography` (in four sub-shapes) instead of `fonts`, and three carry their
// display name under `meta.name`. build.mjs and kit-brief.mjs each read only
// the canonical spelling and fell back SILENTLY: the five palette-only kits
// shipped to the gallery manifest with zero swatches, a null accent, and their
// slug as their name; every typography kit's brief claimed
// "no fonts.*.family declared" for kits declaring five type roles.
//
// The normalizer's posture is the point of tests 3 and 5 below: a shape it
// does not know THROWS naming the slug. `|| []` and `?? {}` fallbacks are how
// the old readers hid the problem for months; a guard that tolerates the next
// unknown shape would recreate the bug it guards. Test 6 proves the posture
// end-to-end against the real build: an unmappable kit reds it by name, and —
// the control — a palette-only kit now goes GREEN with its colours IN the
// manifest, which pre-step was publishable only as an empty swatch row.

import { deepStrictEqual, match, notStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { after, describe, it } from 'node:test';

import { SITE_URL } from '../tools/gen-sitemap.mjs';
import { firstFamily, kitAccent, kitColorSource, kitColors, kitDesignTokenDivergences, kitDisplayName, kitFontsView } from '../tools/kit-schema.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KITS_DIR = join(ROOT, 'brand-kits');
const BUILD = join(ROOT, 'tools', 'build.mjs');

/** Import a real kit module from the corpus (same loader shape as build.mjs). */
async function realKit(slug) {
  const mod = await import(pathToFileURL(join(KITS_DIR, `${slug}.js`)).href);
  return mod.default ?? mod.brandKit;
}

/* ── 1. display names ──────────────────────────────────────────────────── */

describe('kit-schema: display names', () => {
  it('reads top-level name', () => {
    strictEqual(kitDisplayName({ name: 'Neon Noir' }, 'neon-noir'), 'Neon Noir');
  });

  it('falls back to meta.name (bio-engineering / dyson-sphere / synthetic-soul)', async () => {
    for (const [slug, name] of [
      ['bio-engineering', 'Bio-Engineering'],
      ['dyson-sphere', 'Dyson Sphere'],
      ['synthetic-soul', 'Synthetic Soul'],
    ]) {
      strictEqual(kitDisplayName(await realKit(slug), slug), name);
    }
  });

  it('THROWS rather than label a card with the slug', () => {
    strictEqual(kitDisplayName({ name: 'X' }, 'x'), 'X'); // control: names work
    for (const bad of [{}, { name: 42 }, { name: '   ' }, { meta: { name: {} } }]) {
      match(String(throws(() => kitDisplayName(bad, 'anon'))), /no display name/);
    }
  });
});

/* ── 2. colour flattening across dialects ──────────────────────────────── */

describe('kit-schema: colours', () => {
  it('flattens a palette-only kit in canonical order (bio-engineering)', async () => {
    const kit = await realKit('bio-engineering');
    const colors = kitColors(kit, 'bio-engineering');
    ok(colors.length >= 4, 'bio-engineering declares at least primary/secondary/accent/background');
    strictEqual(colors[0], '#00FF87'); // primary first
    strictEqual(colors[1], '#00B4D8'); // secondary second
    strictEqual(colors[2], '#A05EDA'); // accent third (its own position, not insertion order)
    strictEqual(kitAccent(kit, 'bio-engineering'), '#00FF87');
  });

  it('skips non-hex and hex-less-group values inside the chosen source', async () => {
    // dyson-sphere: `palette.shadow.{primary,secondary,accent}` are rgba glow
    // strings and its gradient group has no `.hex` — both must vanish.
    const dyson = await realKit('dyson-sphere');
    ok(kitColors(dyson, 'dyson-sphere').every((h) => /^#[0-9a-f]{3,8}$/i.test(h)));
    // night-hawk: `palette.text` is a nested {primary,secondary,muted} group
    // with no `.hex` — skipped, but its canonical roles still survive.
    const hawk = await realKit('night-hawk');
    ok(kitColors(hawk, 'night-hawk').length >= 3);
  });

  it('colors BEATS palette where a kit carries both (stellar-command, terraform)', async () => {
    for (const slug of ['stellar-command', 'terraform']) {
      const kit = await realKit(slug);
      strictEqual(kitColorSource(kit, slug), kit.colors, `${slug}: colors is the canonical spelling`);
    }
  });

  it('THROWS on a kit with no mappable colour group', () => {
    match(String(throws(() => kitColors({}, 'ghost'))), /no colour group/);
    match(String(throws(() => kitColors({ colors: '#112233' }, 'ghost'))), /no colour group/);
    match(String(throws(() => kitColors({ colors: {} }, 'ghost'))), /no usable hex/);
    match(String(throws(() => kitColors({ palette: { bg: 'rgba(0,0,0,.5)' } }, 'ghost'))), /no usable hex/);
    // accent reaches the same wall as colors (it is derived from the same source)
    match(String(throws(() => kitAccent({}, 'ghost'))), /no colour group/);
  });
});

/* ── 3. font roles across all four typography sub-shapes ───────────────── */

describe('kit-schema: type', () => {
  it('passes a canonical `fonts` object through entry-identically (neon-noir)', async () => {
    const kit = await realKit('neon-noir');
    const view = kitFontsView(kit, 'neon-noir');
    strictEqual(view.display, kit.fonts.display); // same role objects, no copying
    ok(Object.keys(view).length >= 1);
  });

  it('folds the `fonts` alias dialect {name, weights} (android-dreams)', async () => {
    const kit = await realKit('android-dreams');
    const view = kitFontsView(kit, 'android-dreams');
    strictEqual(view.display.family, 'Orbitron'); // from `name`
    deepStrictEqual(view.display.weight, [400, 500, 600, 700, 800, 900]); // from `weights`
    strictEqual(view.body.family, 'Share Tech Mono');
  });

  it('shape a — role→{fontFamily, weights:[..]} (bio-engineering)', async () => {
    const view = kitFontsView(await realKit('bio-engineering'), 'bio-engineering');
    strictEqual(view.display.family, 'Playfair Display'); // stack de-quoted, head taken
    deepStrictEqual(view.display.weight, [400, 700, 900]);
    strictEqual(view.body.family, 'Source Sans 3');
    ok(!('scale' in view), 'a scale sub-object with no fontFamily is not a font role');
  });

  it('shape b — role→{fontFamily, fontWeight:"700" STRING} (dyson-sphere)', async () => {
    const view = kitFontsView(await realKit('dyson-sphere'), 'dyson-sphere');
    strictEqual(view.display.family, 'Orbitron');
    strictEqual(view.display.weight, 700); // coerced from "700"
    strictEqual(view.body.weight, 400);
  });

  it('shape c — role→{fontFamily, weight:700 scalar}; sibling metrics ignored (night-hawk)', async () => {
    const view = kitFontsView(await realKit('night-hawk'), 'night-hawk');
    strictEqual(view.display.family, 'Fira Code'); // S-website-05: kit head follows shipped --font-display
    strictEqual(view.display.weight, 700);
  });

  it('shape d — flat <role>Font stacks with <role>Weights siblings; metadata keys skipped (neural-link, stellar-command)', async () => {
    const neural = kitFontsView(await realKit('neural-link'), 'neural-link');
    strictEqual(neural.display.family, 'Orbitron');
    strictEqual(neural.body.family, 'Exo 2');
    strictEqual(neural.accent.family, 'Share Tech Mono');

    const stellar = kitFontsView(await realKit('stellar-command'), 'stellar-command');
    deepStrictEqual(stellar.display.weight, [700, 900]); // from displayWeights
    deepStrictEqual(stellar.body.weight, [400, 500, 600]); // from bodyWeights
    ok(!('displayLetterSpacing' in stellar), 'letter-spacing metadata is not a font role');
    ok(!('bodyLineHeight' in stellar), 'line-height metadata is not a font role');
  });

  it('shape e — role→bare stack-string (synthetic-soul, terraform)', async () => {
    const synth = kitFontsView(await realKit('synthetic-soul'), 'synthetic-soul');
    strictEqual(synth.display.family, 'Cormorant Garamond');
    strictEqual(synth.mono.family, 'IBM Plex Mono');
    ok(!('scale' in synth), 'the scale sub-object is not a font role');

    const tf = kitFontsView(await realKit('terraform'), 'terraform');
    strictEqual(tf.heading.family, 'Exo 2');
  });

  it('THROWS when nothing declares a family (a typography full of scale only)', () => {
    match(
      String(throws(() => kitFontsView({ typography: { scale: { base: '16px' } } }, 'ghost'))),
      /no usable font role/,
    );
    match(String(throws(() => kitFontsView({ typography: { displayLetterSpacing: '1px' } }, 'ghost'))), /no usable font role/);
    match(String(throws(() => kitFontsView({}, 'ghost'))), /no type declaration/);
    match(
      String(throws(() => kitFontsView({ fonts: { scale: { base: '1rem' } } }, 'ghost'))),
      /no role with a `family`/,
    );
  });

  it('firstFamily parses CSS stack heads', () => {
    strictEqual(firstFamily("'IBM Plex Mono', 'Courier New', monospace"), 'IBM Plex Mono');
    strictEqual(firstFamily('system-ui, sans-serif'), 'system-ui');
    strictEqual(firstFamily('"Orbitron", "Rajdhani", sans-serif'), 'Orbitron');
  });
});

/* ── 4. the whole corpus normalizes ────────────────────────────────────── */

describe('kit-schema: every shipped kit maps through the normalizer', () => {
  const pin = JSON.parse(readFileSync(join(KITS_DIR, 'expected-kits.json'), 'utf8'));

  it('the pin is the denominator (>= 79 kits, each normalized four ways)', async () => {
    ok(pin.count >= 79, `expected at least the 79 shipped kits, pin says ${pin.count}`);
    const files = readdirSync(KITS_DIR).filter((f) => f.endsWith('.js') && !f.endsWith('.worklog.js'));
    strictEqual(files.length, pin.count, 'pin and directory must agree before normalizing anything');

    const broken = [];
    for (const slug of pin.kits.map((f) => f.replace(/\.js$/, ''))) {
      const kit = await realKit(slug);
      try {
        ok(kitColors(kit, slug).length > 0, 'colors');
        ok(kitAccent(kit, slug), 'accent');
        notStrictEqual(kitDisplayName(kit, slug), slug, 'display name must differ from slug');
        ok(
          Object.values(kitFontsView(kit, slug)).some((v) => v && typeof v === 'object' && v.family),
          'at least one family-bearing font role',
        );
      } catch (err) {
        broken.push(`${slug}: ${err.message}`);
      }
    }
    deepStrictEqual(broken, [], 'kits that will not normalize:\n' + broken.join('\n'));
  });
});

/* ── 5-6. end-to-end against the real build ────────────────────────────── */

const tempRoots = [];
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

/** Minimal real project root (machinery shared with brand-kit-load.test.mjs). */
function makeFixture(kits, { pinFiles = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'phlix-kitschema-'));
  tempRoots.push(dir);
  mkdirSync(join(dir, 'brand-kits'), { recursive: true });
  mkdirSync(join(dir, 'sites'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }, null, 2), 'utf8');
  for (const [name, body] of Object.entries(kits)) {
    writeFileSync(join(dir, 'brand-kits', name), body, 'utf8');
    const slug = name.replace(/\.js$/, '');
    mkdirSync(join(dir, 'sites', slug), { recursive: true });
    writeFileSync(join(dir, 'sites', slug, 'index.html'), '<html><head></head><body>x</body></html>', 'utf8');
    mkdirSync(join(dir, 'sites', slug, 'img'), { recursive: true });
    writeFileSync(join(dir, 'sites', slug, 'img', 'og.png'), 'png', 'utf8');
  }
  const files = pinFiles ?? Object.keys(kits).sort();
  writeFileSync(
    join(dir, 'brand-kits', 'expected-kits.json'),
    JSON.stringify({ count: files.length, kits: files }, null, 2),
    'utf8',
  );
  writeFileSync(join(dir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8'), 'utf8');
  writeFileSync(
    join(dir, '404.html'),
    `<html><head><meta name="robots" content="noindex" /></head><body><h1>404</h1><a href="${SITE_URL}/">home</a></body></html>`,
    'utf8',
  );
  return dir;
}

/** Run tools/build.mjs in `cwd`; never throws, always reports what happened. */
function runBuild(cwd) {
  try {
    const stdout = execFileSync(process.execPath, [BUILD], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, stdout, stderr: '' };
  } catch (err) {
    return { code: err.status ?? 1, stdout: err.stdout ?? '', stderr: err.stderr ?? '' };
  }
}

/** The manifest build.mjs emits, parsed back out of `window.__PHLIX_KITS__=`. */
function readManifest(dir) {
  const src = readFileSync(join(dir, 'dist', 'assets', 'js', 'kit-manifest.js'), 'utf8');
  return JSON.parse(src.replace(/^window\.__PHLIX_KITS__\s*=\s*/, '').replace(/;\s*$/, ''));
}

describe('tools/build.mjs through the normalizer', () => {
  it('a palette-only / meta.name kit publishes its REAL data (not the old empty row)', () => {
    const dir = makeFixture({
      'ghost-palette.js':
        "export default { slug: 'ghost-palette', meta: { name: 'Ghost Palette' }, " +
        "palette: { secondary: '#223344', primary: '#112233' }, " +
        "typography: { display: \"'Ghost Serif', serif\" } };\n",
    });
    const { code, stderr } = runBuild(dir);
    strictEqual(code, 0, `expected a clean build, got:\n${stderr}`);
    const row = readManifest(dir).find((k) => k.slug === 'ghost-palette');
    deepStrictEqual(row.colors, ['#112233', '#223344']); // canonical ORDER, not key order
    strictEqual(row.accent, '#112233'); // primary wins over secondary
    strictEqual(row.name, 'Ghost Palette'); // meta.name, not the slug
  });

  it('reds on an unknown colour shape, naming the kit (THE MUTATION PROOF)', () => {
    const dir = makeFixture({
      'alpha.js': "export default { slug: 'alpha', name: 'Alpha', colors: { primary: '#112233' } };\n",
      'unknown-shape.js':
        "export default { slug: 'unknown-shape', name: 'Unknown', hues: { primary: '#112233' } };\n",
    });
    const { code, stderr } = runBuild(dir);
    notStrictEqual(code, 0, 'a kit in an unmappable shape must red the build');
    match(stderr, /unknown-shape/, 'the failure must name the offending kit');
    match(stderr, /no colour group/, 'the failure must say which fact was unmappable');
  });

  it('reds on a kit with NO display name at all (the normalizer throw path)', () => {
    const dir = makeFixture({
      'nameless.js': "export default { slug: 'nameless', colors: { primary: '#112233' } };\n",
    });
    const { code, stderr } = runBuild(dir);
    notStrictEqual(code, 0, 'a kit with no display name must red the build');
    match(stderr, /nameless/, 'the failure must name the kit');
    match(stderr, /no display name/, 'the failure must say which fact was missing');
  });
});

/** Throws-and-returns-the-error helper (assert.throws' message matching is per
 *  regex; here the tests compare the thrown error's text, so capture it). */
function throws(fn) {
  try {
    fn();
  } catch (err) {
    return err;
  }
  throw new Error('expected a throw, got none');
}

/* ── 7. design_tokens-vs-roles agreement (phlix-website-001) ───────────── */

// The finding's disk-proven instance: apex-predator ships
// colors.primary.hex "#EB0043" while its design_tokens carry
// "--color-primary": "#C70039" — and the shipped base.css follows the roles
// block. No tool compared the copies before S-web-001; these legs are that
// comparison's teeth: planted divergence convicts, agreement acquits even
// across case/length dialects, brand-extra tokens are never compared, and the
// unknown shape throws.

describe('kit-schema: design_tokens-vs-roles agreement (phlix-website-001)', () => {
  it('a planted design_tokens-vs-roles hex divergence convicts (apex-predator values)', () => {
    const findings = kitDesignTokenDivergences(
      {
        slug: 'planted',
        colors: { primary: { hex: '#EB0043' } },
        design_tokens: { color: { '--color-primary': '#C70039' } },
      },
      'planted',
    );
    strictEqual(findings.length, 1);
    match(findings[0], /--color-primary/);
    match(findings[0], /#C70039/);
    match(findings[0], /#EB0043/);
    match(findings[0], /colors\.primary/);
  });

  it('agreement acquits across case and 3-digit/6-digit hex dialects', () => {
    deepStrictEqual(
      kitDesignTokenDivergences(
        {
          slug: 'ok',
          colors: { primary: { hex: '#EB0043' }, text: { hex: '#111111' } },
          design_tokens: { color: { '--color-primary': '#eb0043', '--color-text': '#111' } },
        },
        'ok',
      ),
      [],
    );
  });

  it('brand-extra tokens with no role twin (--color-focus, --color-glow) are never compared', () => {
    // apex-predator's real shape: #C70039 survives as --color-focus, which is
    // NOT colors.primary's twin — only mapped roles convict.
    deepStrictEqual(
      kitDesignTokenDivergences(
        {
          slug: 'extras',
          colors: { primary: { hex: '#EB0043' } },
          design_tokens: {
            color: { '--color-primary': '#EB0043', '--color-focus': '#C70039', '--color-glow': '#FF8800' },
          },
        },
        'extras',
      ),
      [],
    );
  });

  it('the palette dialect names palette.<role> in the finding, and a .hex-less group is skipped', () => {
    const findings = kitDesignTokenDivergences(
      {
        slug: 'pal',
        palette: { background: { hex: '#101010' }, text: { primary: '#EEE', muted: '#999' } },
        design_tokens: { color: { '--color-bg': '#202020', '--color-text': '#FF0000' } },
      },
      'pal',
    );
    strictEqual(findings.length, 1, 'nested text group has no .hex — nothing to contradict');
    match(findings[0], /palette\.background/);
  });

  it('no design_tokens block acquits (the block is optional); a non-object color THROWS', () => {
    deepStrictEqual(kitDesignTokenDivergences({ slug: 'bare', colors: { primary: '#112233' } }, 'bare'), []);
    deepStrictEqual(
      kitDesignTokenDivergences({ slug: 'nocolor', colors: { primary: '#112233' }, design_tokens: { spacing: {} } }, 'nocolor'),
      [],
    );
    match(
      String(throws(() => kitDesignTokenDivergences(
        { slug: 'bad', colors: { primary: '#112233' }, design_tokens: { color: '#AABBCC' } }, 'bad',
      ))),
      /not an object/,
    );
    // tokens present but no mappable colour group — the fail-loud wall of this file
    match(
      String(throws(() => kitDesignTokenDivergences(
        { slug: 'ghost', design_tokens: { color: { '--color-primary': '#112233' } } }, 'ghost',
      ))),
      /no colour group/,
    );
  });

  it('THE REAL apex-predator convicts, naming both hexes of the shipped contradiction', async () => {
    const findings = kitDesignTokenDivergences(await realKit('apex-predator'), 'apex-predator');
    ok(findings.length >= 1, 'apex-predator ships the documented divergence');
    ok(
      findings.some((f) => f.includes('--color-primary') && f.includes('#C70039') && f.includes('#EB0043')),
      `the primary contradiction must be named, got:\n${findings.join('\n')}`,
    );
  });

  it('the schema template itself acquits — brand_kit_schema.js must not ship a lying mirror', async () => {
    const mod = await import(pathToFileURL(join(ROOT, 'brand_kit_schema.js')).href);
    deepStrictEqual(kitDesignTokenDivergences(mod.default ?? mod.brandKit, 'brand_kit_schema'), []);
  });

  it('selfcheck --site fails on the divergence and names it; an agreeing kit shows no such line', () => {
    const SELFCHECK = join(ROOT, 'tools', 'selfcheck.mjs');
    const run = (slug) => {
      try {
        return { code: 0, out: execFileSync(process.execPath, [SELFCHECK, '--site', slug], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) };
      } catch (err) {
        return { code: err.status ?? 1, out: String(err.stdout ?? '') + String(err.stderr ?? '') };
      }
    };
    const bad = run('apex-predator');
    notStrictEqual(bad.code, 0, 'selfcheck must fail a divergent kit');
    match(bad.out, /apex-predator/);
    match(bad.out, /design_tokens\.color\["--color-primary"\].*contradicts/);
    const good = run('android-dreams'); // carries design_tokens, tokens agree with roles
    ok(
      !/contradicts the authoritative colour block/.test(good.out),
      `an agreeing kit must show no divergence line, got:\n${good.out}`,
    );
  });
});
