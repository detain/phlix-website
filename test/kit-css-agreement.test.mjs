// Guard (S-website-05): every brand kit must agree with the shipped :root of
// the site it brands — finding phlix-website-005 measured 62/79 kits diverging
// before the corpus was regenerated from the shipped tokens. tools/build.mjs
// now fails the build on any divergence; this file pins the checker's semantics
// (units), proves the whole real corpus is green through the same call the
// build makes (with a stated denominator so the pass cannot be vacuous), and
// drives the real build over fixtures both ways: agreeing CSS exits 0, a planted
// hex mismatch exits nonzero naming the pair.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`), which the
// `unit` job in .github/workflows/lint.yml executes on every push and PR.

import { match, ok, strictEqual } from 'node:assert/strict';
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
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { after, describe, it } from 'node:test';

import { SITE_URL } from '../tools/gen-sitemap.mjs';
import {
  checkCorpusAgreement,
  checkKit,
  colorVarCandidates,
  normalizeHex,
} from '../tools/kit-css-agreement.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'tools', 'build.mjs');

const tempRoots = [];
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// units: the comparison semantics, stated on toy tokens
// ---------------------------------------------------------------------------
describe('checkKit: colour agreement semantics', () => {
  const kit = { colors: { primary: '#112233' } };

  it('passes an agreeing literal pair and counts it', () => {
    const r = checkKit(kit, 'alpha', new Map([['--color-primary', '#112233']]));
    strictEqual(r.violations.length, 0);
    strictEqual(r.compared, 1);
  });

  it('convicts a divergent literal pair in both directions', () => {
    const diverge = checkKit(kit, 'alpha', new Map([['--color-primary', '#0000FF']]));
    strictEqual(diverge.violations.length, 1);
    strictEqual(diverge.violations[0].slug, 'alpha');
    strictEqual(diverge.violations[0].kind, 'color');
    match(diverge.violations[0].why, /kit primary #112233 but shipped --color-primary is #0000FF/);
    // the other direction: swapped expectations still convict exactly one
    const swapped = checkKit(
      { colors: { primary: '#0000FF' } },
      'alpha',
      new Map([['--color-primary', '#112233']]),
    );
    strictEqual(swapped.violations.length, 1);
  });

  it('treats #rgb and #rrggbb as the same colour (and #rrggbbaa by its head)', () => {
    strictEqual(normalizeHex('#c20'), '#cc2200');
    strictEqual(normalizeHex('#CC2000'), '#cc2000');
    strictEqual(normalizeHex('#cc200080'), '#cc2000');
    const r = checkKit(
      { colors: { primary: '#c20' } },
      'alpha',
      new Map([['--color-primary', '#CC2200']]),
    );
    strictEqual(r.violations.length, 0, 'shorthand must not read as divergence');
    strictEqual(r.compared, 1);
  });

  it('silently skips roles the CSS states as a chain, not a literal', () => {
    const r = checkKit(kit, 'alpha', new Map([['--color-primary', 'var(--brand)']]));
    strictEqual(r.violations.length, 0);
    strictEqual(r.compared, 0, 'a chain value is not a comparable colour fact');
  });

  it('skips roles with no candidate var at all (kit may declare more than the site themes)', () => {
    const r = checkKit(
      { colors: { hero: '#112233' } },
      'alpha',
      new Map([['--color-primary', '#0000ff']]),
    );
    strictEqual(r.violations.length, 0);
    strictEqual(r.compared, 0);
  });

  it('reads descriptor-object roles by their hex', () => {
    const r = checkKit(
      { colors: { primary: { name: 'Mid', hex: '#112233' } } },
      'alpha',
      new Map([['--color-primary', '#112233']]),
    );
    strictEqual(r.violations.length, 0);
    strictEqual(r.compared, 1);
  });

  it('walks the documented alias table before the kebab default', () => {
    ok(colorVarCandidates('background').includes('--color-bg'), 'background aliases to --color-bg');
    ok(colorVarCandidates('darkMid').includes('--color-dark-mid'), 'camel roles kebab');
    const r = checkKit(
      { colors: { background: '#0d1117' } },
      'alpha',
      new Map([['--color-bg', '#0d1117']]),
    );
    strictEqual(r.violations.length, 0);
    strictEqual(r.compared, 1, 'the alias hit must COUNT, not skip');
  });

  it('folds underscore role spellings onto the hyphenated CSS default (S-website-22)', () => {
    // The old default candidate for `text_secondary` was the literal
    // `--color-text_secondary`, which no stylesheet declares — the role read
    // ABSENT and the fence stayed blind (the drift vocabulary the finding
    // counted). The default now kebab-folds `_` to `-`; alias-table lookups
    // and the font path are untouched.
    ok(
      colorVarCandidates('text_secondary').includes('--color-text-secondary'),
      'kit spelling finds site spelling',
    );
    ok(colorVarCandidates('text_muted').includes('--color-text-muted'));
    ok(colorVarCandidates('chaos_cyan').includes('--color-chaos-cyan'));
    const r = checkKit(
      { colors: { text_secondary: '#94A3B8' } },
      'alpha',
      new Map([['--color-text-secondary', '#94a3b8']]),
    );
    strictEqual(r.violations.length, 0);
    strictEqual(r.compared, 1, 'an underscore-spelled role must now COMPARE, not read absent');
  });
});

describe('checkKit: font agreement', () => {
  it('compares the first family head, de-quoted and case-insensitively', () => {
    const kit = { colors: { primary: '#112233' }, fonts: { headline: { family: 'Inter' } } };
    const agree = checkKit(kit, 'alpha', new Map([['--font-headline', `'inter', sans-serif`]]));
    strictEqual(agree.violations.length, 0);
    strictEqual(agree.compared, 1, 'colour pair plus font pair = two compared tokens');
    const diverge = checkKit(kit, 'alpha', new Map([['--font-headline', `'Roboto', sans-serif`]]));
    strictEqual(diverge.violations.length, 1);
    strictEqual(diverge.violations[0].kind, 'font');
    match(
      diverge.violations[0].why,
      /font head "Inter" but shipped --font-headline leads with "Roboto"/,
    );
  });

  it('skips kits whose fonts declare no family (shape with scale only)', () => {
    const kit = { colors: { primary: '#112233' }, typography: { scale: { h1: '2rem' } } };
    const r = checkKit(kit, 'alpha', new Map([['--font-display', 'Inter']]));
    strictEqual(r.violations.length, 0);
  });
});

describe('EXEMPTIONS: the intentional disagreements stay honest', () => {
  const stellar = { colors: { primary: '#5BC0BE', secondary: '#1C2541' } };

  it('exempts the pinned alias pair AND counts it', () => {
    const r = checkKit(
      stellar,
      'stellar-command',
      new Map([
        ['--color-primary', '#0b132b'],
        ['--color-secondary', '#1c2541'],
      ]),
    );
    strictEqual(r.violations.length, 0);
    strictEqual(r.exempt, 1, 'the exemption is visible in the denominator, not silent');
    strictEqual(r.compared, 1, 'secondary still compared normally');
  });

  it('goes RED when the shipped CSS moves off the aliased value (stale-pin)', () => {
    const r = checkKit(stellar, 'stellar-command', new Map([['--color-primary', '#111111']]));
    strictEqual(r.violations.length, 1);
    match(r.violations[0].why, /no longer resolves to the pinned #0b132b/);
  });

  it('goes RED when the exemption anchor disappears entirely', () => {
    const r = checkKit(stellar, 'stellar-command', new Map([['--color-secondary', '#1c2541']]));
    strictEqual(r.violations.length, 1);
    match(r.violations[0].cssValue, /\(unset\)/);
  });

  it('exempts the havoc muted disagreement AND counts it (S-website-22)', () => {
    // kit text_muted #9e9e9e was never themed onto the page — the site mutes
    // at #b0b0b0. The underscore-name blind spot hid this until S-website-22;
    // the pinned anchor keeps the disagreement honest instead of silent.
    const r = checkKit(
      { colors: { text_muted: '#9E9E9E' } },
      'havoc',
      new Map([['--color-text-muted', '#b0b0b0']]),
    );
    strictEqual(r.violations.length, 0, 'a sanctioned exemption never reports a divergence');
    strictEqual(r.exempt, 1, 'the exemption is visible in the denominator, not silent');
    strictEqual(r.compared, 0, 'the exempted pair is counted exempt, not compared');
  });

  it('havoc exemption goes RED if either value moves (stale-pin)', () => {
    const r = checkKit(
      { colors: { text_muted: '#9E9E9E' } },
      'havoc',
      new Map([['--color-text-muted', '#111111']]),
    );
    strictEqual(r.violations.length, 1);
    match(r.violations[0].why, /no longer resolves to the pinned #b0b0b0/);
  });
});

// ---------------------------------------------------------------------------
// the real corpus, through the same entry point the build uses
// ---------------------------------------------------------------------------
describe('the shipped corpus agrees with its shipped CSS', () => {
  it('zero divergences across every kit that has a site css/ tree', async () => {
    const entries = [];
    for (const file of readdirSync(join(ROOT, 'brand-kits'))
      .filter((n) => n.endsWith('.js'))
      .sort()) {
      const mod = await import(pathToFileURL(join(ROOT, 'brand-kits', file)).href);
      const kit = mod.default ?? mod.brandKit;
      if (kit) entries.push({ slug: kit.slug || basename(file, '.js'), kit });
    }
    strictEqual(entries.length, 79, 'the corpus the finding measured is still the corpus we pin');
    const { kits, compared, exempt, violations } = checkCorpusAgreement(
      entries,
      join(ROOT, 'sites'),
    );
    if (violations.length) {
      throw new Error(
        `kit↔CSS regressions:\n${violations.map((v) => `  ✗ ${v.slug}: ${v.why}`).join('\n')}`,
      );
    }
    // State the denominator: a checker that silently compared nothing would
    // also have "zero violations" (see kit-inventory-gate: an empty corpus is
    // the way these fences rot). The floors sit well under the measured 79/1423/1
    // so an intentional kit/CSS deletion can re-bless from its own red, but a
    // broken extraction that stops matching ANY token cannot.
    ok(kits >= 60, `expected the bulk of the corpus to have agreement surface, saw ${kits}`);
    ok(compared >= 1000, `expected a substantial literal-token denominator, saw ${compared}`);
    strictEqual(
      exempt,
      2,
      'stellar-command primary + havoc text_muted are the only intended exemptions; if this moves, re-adjudicate',
    );
  });
});

// ---------------------------------------------------------------------------
// the build-level fence, driven over minimal fixtures both ways
// ---------------------------------------------------------------------------
describe('tools/build.mjs reddles a kit/CSS disagreement', () => {
  const kitAlpha = `export default { slug: 'alpha', name: 'Alpha', colors: { primary: '#112233' } };\n`;

  function makeFixture(cssPrimary) {
    const dir = mkdtempSync(join(tmpdir(), 'phlix-agree-'));
    tempRoots.push(dir);
    mkdirSync(join(dir, 'brand-kits'), { recursive: true });
    mkdirSync(join(dir, 'sites', 'alpha', 'css'), { recursive: true });
    mkdirSync(join(dir, 'sites', 'alpha', 'img'), { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }, null, 2), 'utf8');
    writeFileSync(join(dir, 'brand-kits', 'alpha.js'), kitAlpha, 'utf8');
    writeFileSync(
      join(dir, 'brand-kits', 'expected-kits.json'),
      JSON.stringify({ count: 1, kits: ['alpha.js'] }, null, 2),
      'utf8',
    );
    writeFileSync(
      join(dir, 'sites', 'alpha', 'index.html'),
      '<html><head></head><body>x</body></html>',
      'utf8',
    );
    writeFileSync(join(dir, 'sites', 'alpha', 'img', 'og.png'), 'png', 'utf8');
    writeFileSync(
      join(dir, 'sites', 'alpha', 'css', 'base.css'),
      `:root {\n  --color-primary: ${cssPrimary};\n}\n`,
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

  it('exits 0 when the site :root matches the kit', () => {
    const { code, stdout, stderr } = runBuild(makeFixture('#112233'));
    strictEqual(code, 0, stdout + stderr);
    match(
      stdout,
      /kit↔CSS agreement: 1 kit\(s\), 1 token\(s\) compared/,
      'the denominator must be stated on the happy path too',
    );
  });

  it('exits nonzero and names the pair when the shipped CSS contradicts the kit', () => {
    const { code, stdout, stderr } = runBuild(makeFixture('#0000FF'));
    ok(code !== 0, 'a planted hex divergence must fail the build, not warn');
    match(stdout + stderr, /kit↔CSS divergence/);
    match(stdout + stderr, /alpha: kit primary #112233 but shipped --color-primary is #0000FF/);
  });

  it('stays green on a built site whose CSS tree is absent (fixture minimal)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'phlix-agree-nocss-'));
    tempRoots.push(dir);
    mkdirSync(join(dir, 'brand-kits'), { recursive: true });
    mkdirSync(join(dir, 'sites', 'alpha'), { recursive: true });
    mkdirSync(join(dir, 'sites', 'alpha', 'img'), { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }, null, 2), 'utf8');
    writeFileSync(join(dir, 'brand-kits', 'alpha.js'), kitAlpha, 'utf8');
    writeFileSync(
      join(dir, 'brand-kits', 'expected-kits.json'),
      JSON.stringify({ count: 1, kits: ['alpha.js'] }, null, 2),
      'utf8',
    );
    writeFileSync(
      join(dir, 'sites', 'alpha', 'index.html'),
      '<html><head></head><body>x</body></html>',
      'utf8',
    );
    writeFileSync(join(dir, 'sites', 'alpha', 'img', 'og.png'), 'png', 'utf8');
    writeFileSync(join(dir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8'), 'utf8');
    writeFileSync(
      join(dir, '404.html'),
      `<html><head><meta name="robots" content="noindex" /></head><body><h1>404</h1><a href="${SITE_URL}/">home</a></body></html>`,
      'utf8',
    );
    const { code, stdout, stderr } = runBuild(dir);
    strictEqual(code, 0, stdout + stderr);
    strictEqual(
      existsSync(join(dir, 'sites', 'alpha', 'css')),
      false,
      'this fixture is specifically the no-css shape',
    );
    match(
      stdout,
      /kit↔CSS agreement: 0 kit\(s\), 0 token\(s\) compared/,
      'absence must print as zero surface, not vanish from the summary',
    );
  });
});
