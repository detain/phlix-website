// per-site-logo.test.mjs — teeth for the per-site logo law and its generator
// leg (phlix-website-022, step phlix-website::S-web-021).
//
// tools/selfcheck.mjs check 21 fails a deployable site (one with an
// index.html) that ships no img/logo.svg, and tools/gen-icons.mjs
// `--logo-only` emits a palette-tinted monogram fallback ONLY where the file
// is missing, never overwriting an authored logo. Both shipped in 5576bee8
// with zero tests; review r1 for this step (major) pinned the precedent this
// file now follows — test/dangling-var-gate.test.mjs: the gate must CONVICT
// every planted miss shape, stay SILENT on the real corpus, and the
// generator's preserve/idempotence rules must be checked by CI, not by hand.
// Without this file a later refactor of checkSite() can drop or invert the
// existsSync branch and `npm run test:unit` stays green.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

import { monogramLogoSvg } from '../tools/gen-icons.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');
const SELFCHECK = join(ROOT, 'tools', 'selfcheck.mjs');
const GENICONS = join(ROOT, 'tools', 'gen-icons.mjs');

const tempRoots = [];
function tempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempRoots.push(dir);
  return dir;
}
after(() => {
  for (const dir of tempRoots) rmSync(dir, { recursive: true, force: true });
});

/**
 * A throwaway estate holding a copy of one real site: selfcheck resolves
 * ROOT from its own module path and imports `glob` by walking up from there,
 * so the copy carries its own tools/, node_modules symlink, brand-kit and
 * shared/content.json (same shape as test/dangling-var-gate.test.mjs §3).
 * Returns { root, dir } where dir is sites/<slug>/ inside the copy.
 */
function siteCopy(slug) {
  const root = tempDir('phlix-logo-copy-');
  symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
  cpSync(join(ROOT, 'tools'), join(root, 'tools'), { recursive: true });
  mkdirSync(join(root, 'sites'), { recursive: true });
  cpSync(join(SITES, slug), join(root, 'sites', slug), { recursive: true });
  mkdirSync(join(root, 'brand-kits'), { recursive: true });
  cpSync(join(ROOT, 'brand-kits', `${slug}.js`), join(root, 'brand-kits', `${slug}.js`));
  mkdirSync(join(root, 'shared'), { recursive: true });
  cpSync(join(ROOT, 'shared', 'content.json'), join(root, 'shared', 'content.json'));
  return { root, dir: join(root, 'sites', slug) };
}

/** Run a tool, capturing exit code + merged output instead of throwing. */
function runTool(script, args, cwd) {
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { code: r.status ?? 1, out: String(r.stdout ?? '') + String(r.stderr ?? '') };
}

/** A minimal deployable fixture site inside a --sites-root tree. */
function fixtureSites(slug, { accent = '#eb0043', heading = '#f5f5f5', logo = null } = {}) {
  const sitesRoot = tempDir('phlix-logo-sites-');
  const dir = join(sitesRoot, slug);
  mkdirSync(join(dir, 'css'), { recursive: true });
  mkdirSync(join(dir, 'img'), { recursive: true });
  writeFileSync(join(dir, 'index.html'), '<html><body>ok</body></html>\n');
  writeFileSync(
    join(dir, 'css', 'base.css'),
    `:root { --color-accent: ${accent}; --color-heading: ${heading}; }\n`,
  );
  if (logo !== null) writeFileSync(join(dir, 'img', 'logo.svg'), logo);
  // Deliberately NO img/favicon.svg: obsidian-pulse/pop-art-explosion-shaped
  // sites must still get the logo leg (it runs before the favicon skip).
  return { sitesRoot, dir };
}

/* ── 1. the corpus law: every deployable site ships the asset ───────────── */

test('every deployable site dir ships img/logo.svg', () => {
  const deployable = readdirSync(SITES).filter((s) => existsSync(join(SITES, s, 'index.html')));
  assert.ok(
    deployable.length >= 130,
    `expected the bulk of the estate, saw ${deployable.length} sites`,
  );
  const gaps = deployable.filter((s) => !existsSync(join(SITES, s, 'img', 'logo.svg')));
  assert.deepEqual(gaps, [], `sites missing img/logo.svg: ${gaps.join(', ')}`);
});

/* ── 2. check 21 has teeth: a planted miss convicts, the real tree acquits ─ */

test('selfcheck --site FAILS a copy with img/logo.svg removed, naming phlix-website-022', () => {
  const { root, dir } = siteCopy('apex-predator');
  const logoPath = join(dir, 'img', 'logo.svg');
  assert.ok(existsSync(logoPath), 'precondition: the real site carries the asset');
  rmSync(logoPath);

  const r = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', 'apex-predator'], root);
  assert.notEqual(r.code, 0, 'selfcheck must FAIL a site with a missing logo, not warn');
  assert.match(r.out, /img\/logo\.svg is missing/);
  assert.match(r.out, /phlix-website-022/);
  // The failure text promises a fix command; that exact command must work.
  assert.match(r.out, /--logo-only/);
});

test('the fix named in the failure text regenerates the logo and acquits the site', () => {
  const { root, dir } = siteCopy('apex-predator');
  rmSync(join(dir, 'img', 'logo.svg'));
  const gen = runTool(
    join(root, 'tools', 'gen-icons.mjs'),
    ['--logo-only', '--site', 'apex-predator'],
    root,
  );
  assert.equal(gen.code, 0, `--logo-only --site must exit 0: ${gen.out}`);
  assert.match(gen.out, /1 logo fallback\(s\)/);
  assert.ok(existsSync(join(dir, 'img', 'logo.svg')), 'the leg must write the file back');

  const recheck = runTool(join(root, 'tools', 'selfcheck.mjs'), ['--site', 'apex-predator'], root);
  assert.ok(
    !/img\/logo\.svg is missing/.test(recheck.out),
    'after the fallback the logo law must be silent',
  );
});

test('selfcheck --site shows no logo failure on the intact real tree', () => {
  const r = runTool(SELFCHECK, ['--site', 'apex-predator'], ROOT);
  assert.ok(!/img\/logo\.svg is missing/.test(r.out), 'a site shipping the asset cannot convict');
});

/* ── 3. generator leg: writes where missing, never overwrites, idempotent ── */

test('--logo-only writes a palette-tinted monogram for a site missing the file', () => {
  const { sitesRoot, dir } = fixtureSites('tint-check');
  const r = runTool(GENICONS, ['--logo-only', '--sites-root', sitesRoot], ROOT);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /1 logo fallback\(s\)/, 'the walk must count the write');
  const svg = readFileSync(join(dir, 'img', 'logo.svg'), 'utf8');
  assert.match(svg, /<svg /);
  assert.match(svg, />Phlix<\/text>/, 'the wordmark is the canonical scaffold shape');
  assert.match(svg, /fill="#eb0043"/, 'the tile takes the site accent, not a default');
  assert.match(
    svg,
    /font-weight="700"[^>]*fill="#f5f5f5"/,
    'the wordmark takes the site heading colour',
  );
});

test('--logo-only never overwrites an authored logo', () => {
  const authored = '<svg><!-- hand-authored, must survive --></svg>\n';
  const { sitesRoot, dir } = fixtureSites('preserve-check', { logo: authored });
  const r = runTool(GENICONS, ['--logo-only', '--sites-root', sitesRoot], ROOT);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /0 logo fallback\(s\)/, 'an existing file is authored data, not a gap');
  assert.equal(readFileSync(join(dir, 'img', 'logo.svg'), 'utf8'), authored);
});

test('--logo-only is idempotent: the re-run writes 0 and bytes are unchanged', () => {
  const { sitesRoot, dir } = fixtureSites('rerun-check');
  const first = runTool(GENICONS, ['--logo-only', '--sites-root', sitesRoot], ROOT);
  assert.match(first.out, /1 logo fallback\(s\)/);
  const logoPath = join(dir, 'img', 'logo.svg');
  const bytes = readFileSync(logoPath, 'utf8');
  const mtime = statSync(logoPath).mtimeMs;

  const second = runTool(GENICONS, ['--logo-only', '--sites-root', sitesRoot], ROOT);
  assert.equal(second.code, 0, second.out);
  assert.match(second.out, /0 logo fallback\(s\)/);
  assert.equal(readFileSync(logoPath, 'utf8'), bytes, 're-run must not rewrite the file');
  assert.equal(statSync(logoPath).mtimeMs, mtime, 're-run must not touch the file at all');
});

test('monogramLogoSvg is deterministic and picks a readable glyph on the tile', () => {
  const { dir } = fixtureSites('pure-call', { accent: '#16003a' });
  const a = monogramLogoSvg(dir);
  const b = monogramLogoSvg(dir);
  assert.equal(a, b, 'same palette in, same bytes out');
  // readableOn(): white glyph on the dark tile (luminance below the 0.179
  // white/black crossover), black glyph on a light one. #eb0043 sits a hair
  // ABOVE that crossover (L≈0.181) and really does get a black glyph — the
  // write-path test above pins that case's tile fill, this one pins the
  // two clear sides of the rule.
  assert.match(a, /d="M11 15 L20 20 L11 25 Z" fill="#ffffff"/);
  const { dir: light } = fixtureSites('pure-call-light', { accent: '#ffe97a' });
  assert.match(monogramLogoSvg(light), /d="M11 15 L20 20 L11 25 Z" fill="#000000"/);
});
