// feature-detect-gate.test.mjs — teeth for the new_site.md §7 rule (S-website-20).
//
// phlix-website-022 shipped kits that construct `new IntersectionObserver`
// with no capability check and call MediaQueryList `.addEventListener('change')`
// unguarded; either miss throws on the estate's older engines and kills the
// whole script. tools/feature-detect.mjs is the SSOT scanner; this file pins
// that it (a) CONVICTS every planted miss and (b) is SILENT on the entire real
// corpus, so the rule cannot rot into a warning nobody reads.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { featureDetectIssues, IO_TOKEN } from '../tools/feature-detect.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');

/* ── 1. synthetic plants: the scanner must convict every real miss ─────── */

test('convicts a bare new IntersectionObserver with no feature-detect', () => {
  const src = `
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {});
    }, { threshold: 0.1 });
  `;
  const issues = featureDetectIssues(src);
  assert.equal(issues.length, 1, 'one construction, one issue');
  assert.match(issues[0].kind, /bare `new IntersectionObserver`/);
});

test('a guarded IntersectionObserver is silent (token present)', () => {
  const src = `
    if (!('IntersectionObserver' in window)) { return; }
    var revealObserver = new IntersectionObserver(function (entries) {}, { threshold: 0.1 });
  `;
  assert.equal(featureDetectIssues(src).length, 0);
});

test('convicts an unguarded MediaQueryList change listener', () => {
  const src = `
    var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    prefersReducedMotion.addEventListener('change', function () { apply(); });
  `;
  const issues = featureDetectIssues(src);
  assert.equal(issues.length, 1);
  assert.match(issues[0].kind, /unguarded MediaQueryList/);
});

test('respects the if (VAR.addEventListener) { guard (abstract-canvas form)', () => {
  const src = `
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduceMotion.addEventListener) {
      reduceMotion.addEventListener('change', onMotionPreferenceChange);
    }
  `;
  assert.equal(featureDetectIssues(src).length, 0);
});

test('respects the typeof NAME.addEventListener === "function" guard (stardust form)', () => {
  const src = `
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    function listen(mq, fn) {
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', fn);
      else if (typeof mq.addListener === 'function') mq.addListener(fn);
    }
  `;
  assert.equal(featureDetectIssues(src).length, 0);
});

test('does NOT flag element change listeners (checkbox/toggle refs)', () => {
  const src = `
    var intensityToggle = document.getElementById('intensity-toggle');
    intensityToggle.addEventListener('change', function () { update(); });
    var toggle = document.querySelector('.nav-toggle');
    toggle.addEventListener('change', handler);
  `;
  assert.equal(featureDetectIssues(src).length, 0, 'elements are universal EventTargets');
});

/* ── 2. corpus sweep: the real shipped tree must be fully clean ────────── */

function siteSlugs() {
  return readdirSync(SITES).filter((s) => existsSync(join(SITES, s, 'js', 'main.js')));
}

test('every sites/*/js/main.js that builds an IntersectionObserver feature-detects it', () => {
  const offenders = [];
  for (const slug of siteSlugs()) {
    const src = readFileSync(join(SITES, slug, 'js', 'main.js'), 'utf8');
    if (!/new\s+IntersectionObserver\s*\(/.test(src)) continue;
    if (!src.includes(IO_TOKEN)) offenders.push(slug);
  }
  assert.deepEqual(
    offenders,
    [],
    `kits building IntersectionObserver without the token: ${offenders.join(', ')}`,
  );
});

test('the shared root gallery.js feature-detects its IntersectionObservers', () => {
  const src = readFileSync(join(ROOT, 'shared', 'assets', 'js', 'gallery.js'), 'utf8');
  assert.match(
    src,
    /new\s+IntersectionObserver\s*\(/,
    'gallery still uses IO (guards, not removal)',
  );
  assert.ok(src.includes(IO_TOKEN), 'gallery.js carries the feature-detect token');
});

test('the whole corpus reports zero featureDetectIssues', () => {
  const problems = [];
  const jsFiles = [join(ROOT, 'shared', 'assets', 'js', 'gallery.js')];
  for (const slug of siteSlugs()) {
    const jsDir = join(SITES, slug, 'js');
    for (const f of readdirSync(jsDir).filter((x) => x.endsWith('.js'))) {
      jsFiles.push(join(jsDir, f));
    }
  }
  for (const f of jsFiles) {
    for (const issue of featureDetectIssues(readFileSync(f, 'utf8'))) {
      problems.push(`${f.replace(ROOT + '/', '')}:${issue.line} ${issue.kind}`);
    }
  }
  assert.deepEqual(problems, [], `feature-detect regressions:\n  ${problems.join('\n  ')}`);
});
