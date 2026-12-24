// Guard (S-web-007, finding phlix-website-008 High): a kit's declared
// spacing_scale must be the truth of the --space-* ladder its site ships, the
// same byte-pin discipline tools/kit-css-agreement.mjs applies to colours.
// Before this step the finding measured 62/79 kits declaring an identical
// ladder while the corpus shipped 27 distinct hand --space-* maps, 8 kits
// declared nothing at all, and tools/kit-tokens.mjs emitted colours only.
//
// Two fences, two objects, exactly as the colour leg splits:
//   * tools/kit-tokens.mjs spacingTokenEntries() feeds the GENERATED
//     css/tokens.css (the build emits the declared ladder there);
//   * spacingAgreementFindings() is the fence on the HAND layer — kit vs the
//     site's own :root — wired into tools/selfcheck.mjs check 24.
// This file pins the comparison semantics on toy tokens, proves the whole real
// corpus is green through the same call selfcheck makes (with a stated
// denominator so the pass cannot be vacuous), and drives the fence both ways:
// an agreeing pair acquits, a planted mismatch convicts naming both px values.
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`).

import { deepStrictEqual, match, ok, strictEqual, throws } from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, it } from 'node:test';

import { cssRootTokens } from '../tools/kit-css-agreement.mjs';
import {
  SPACING_DIALECTS,
  normalizeSpacingPx,
  spacingAgreementFindings,
  spacingTokenEntries,
  spacingVarName,
} from '../tools/kit-tokens.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------------------
// units: the naming law and the length normalizer, stated on toy values
// ---------------------------------------------------------------------------
describe('spacing token naming + length normalization', () => {
  it('names a step by the corpus value/4 law (4px is --space-1, 96px is --space-24)', () => {
    strictEqual(spacingVarName(4), '--space-1');
    strictEqual(spacingVarName(16), '--space-4');
    strictEqual(spacingVarName(96), '--space-24');
    // A 2px step names --space-0.5: dots are legal in custom-property names
    // (stylelint custom-property-pattern is off; probed before this law shipped).
    strictEqual(spacingVarName(2), '--space-0.5');
  });

  it('normalizes px, rem (16px root) and unitless zero; chains and calc are not facts', () => {
    strictEqual(normalizeSpacingPx('24px'), 24);
    strictEqual(normalizeSpacingPx(' 1.5rem '), 24);
    strictEqual(normalizeSpacingPx('0'), 0);
    strictEqual(
      normalizeSpacingPx('var(--gap)'),
      null,
      'a chain is CSS-side business, not a literal',
    );
    strictEqual(normalizeSpacingPx('calc(100% - 4px)'), null);
    strictEqual(normalizeSpacingPx('auto'), null);
  });
});

describe('spacingAgreementFindings: hand-layer agreement semantics', () => {
  const kit16 = { spacing_scale: [16] };

  it('acquits an agreeing literal pair', () => {
    const r = spacingAgreementFindings(kit16, 'alpha', new Map([['--space-4', '16px']]));
    strictEqual(r.length, 0);
  });

  it('convicts a divergent literal pair, naming both px values', () => {
    const r = spacingAgreementFindings(kit16, 'alpha', new Map([['--space-4', '20px']]));
    strictEqual(r.length, 1);
    match(
      r[0],
      /kit alpha spacing_scale declares 16px \(--space-4\) but shipped --space-4 is 20px \(20px\)/,
    );
    match(r[0], /phlix-website-008/);
  });

  it('compares a rem hand value against the px ladder by its px head', () => {
    // 1rem == 16px at the root the corpus assumes: agreeing, so silent.
    strictEqual(
      spacingAgreementFindings(kit16, 'alpha', new Map([['--space-4', '1rem']])).length,
      0,
    );
    // 1.25rem == 20px != 16px: a real divergence, so it convicts.
    strictEqual(
      spacingAgreementFindings(kit16, 'alpha', new Map([['--space-4', '1.25rem']])).length,
      1,
    );
  });

  it('skips a hand value stated as a chain, not a literal (colours-fence law)', () => {
    const r = spacingAgreementFindings(kit16, 'alpha', new Map([['--space-4', 'var(--grid)']]));
    strictEqual(r.length, 0, 'a chain is not a comparable length fact');
  });

  it('is silent when the site does not ship the value/4 name at all (absence is silence)', () => {
    const r = spacingAgreementFindings(kit16, 'alpha', new Map([['--space-8', '32px']]));
    strictEqual(r.length, 0, 'the kit may declare a step the site never themes');
  });

  it('mutes a declared SPACING_DIALECT slug even on a real mismatch', () => {
    // android-dreams names --space-5 by index (24px), not value/4 (20px): the
    // second vocabulary is documented, so the fence must not double-report it.
    ok(SPACING_DIALECTS.has('android-dreams'));
    const r = spacingAgreementFindings(
      { spacing_scale: [20] },
      'android-dreams',
      new Map([['--space-5', '24px']]),
    );
    strictEqual(r.length, 0, 'a dialect slug is mute — the hand layer owns the vocabulary');
  });

  it('a kit that declares NO spacing_scale is itself a finding (website-008 returning)', () => {
    const r = spacingAgreementFindings(
      { colors: { primary: '#112233' } },
      'alpha',
      new Map([['--space-4', '16px']]),
    );
    strictEqual(r.length, 1);
    match(r[0], /declares no spacing_scale/);
  });

  it('skips a site with no css tree entirely (the -05 fence skip class)', () => {
    strictEqual(spacingAgreementFindings(kit16, 'alpha', null).length, 0);
  });
});

describe('spacingTokenEntries: the generated-layer emission semantics', () => {
  it('emits the ladder under value/4 names in order', () => {
    const e = spacingTokenEntries({ spacing_scale: [4, 16, 96] }, 'alpha', null);
    strictEqual(e.length, 3);
    strictEqual(e[0].varName, '--space-1');
    strictEqual(e[0].value, '4px');
    strictEqual(e[2].varName, '--space-24');
    ok(
      e[0].role.startsWith('spacing:'),
      'entries carry a spacing: role the mirror compares as lengths',
    );
  });

  it('shadow-skips a name the hand layer owns with a DIFFERENT value (no generated contradiction)', () => {
    // The colour leg refuses to mint a shadow-divergence; so does spacing: the
    // hand value wins and the emitter stays silent on that name.
    const e = spacingTokenEntries(
      { spacing_scale: [16] },
      'alpha',
      new Map([['--space-4', '20px']]),
    );
    strictEqual(e.length, 0);
  });

  it('emits a name the hand layer already states identically (redundant, consistent)', () => {
    const e = spacingTokenEntries(
      { spacing_scale: [16] },
      'alpha',
      new Map([['--space-4', '16px']]),
    );
    strictEqual(e.length, 1);
  });

  it('ships NO spacing for a dialect slug (the hand layer owns the vocabulary)', () => {
    const e = spacingTokenEntries({ spacing_scale: [4, 16] }, 'android-dreams', new Map());
    strictEqual(e.length, 0, 'a dialect site gets no generated ladder — no dead hybrid tokens');
  });

  it('a non-px step and a colliding ladder both fail loud, never a silent drop', () => {
    throws(
      () => spacingTokenEntries({ spacing_scale: ['4px'] }, 'alpha', null),
      /not a positive px number/,
    );
    throws(
      () => spacingTokenEntries({ spacing_scale: [16, 16] }, 'alpha', null),
      /collide at --space-4/,
    );
  });
});

// ---------------------------------------------------------------------------
// the real corpus, through the same entry point selfcheck uses
// ---------------------------------------------------------------------------
describe('the shipped corpus agrees with its declared spacing', () => {
  it('every kit declares a spacing_scale (the 8 keyless dialect kits are cured)', async () => {
    const missing = [];
    for (const file of readdirSync(join(ROOT, 'brand-kits'))
      .filter((n) => n.endsWith('.js'))
      .sort()) {
      const mod = await import(pathToFileURL(join(ROOT, 'brand-kits', file)).href);
      const kit = mod.default ?? mod.brandKit;
      if (!kit) continue;
      if (!Array.isArray(kit.spacing_scale)) missing.push(basename(file, '.js'));
    }
    strictEqual(missing.length, 0, `kits still missing spacing_scale: ${missing.join(', ')}`);
  });

  it('zero spacing divergences across every non-dialect kit with a css tree', async () => {
    const findings = [];
    let compared = 0;
    let surface = 0;
    for (const file of readdirSync(join(ROOT, 'brand-kits'))
      .filter((n) => n.endsWith('.js'))
      .sort()) {
      const mod = await import(pathToFileURL(join(ROOT, 'brand-kits', file)).href);
      const kit = mod.default ?? mod.brandKit;
      if (!kit) continue;
      const slug = kit.slug || basename(file, '.js');
      const hand = cssRootTokens(slug, join(ROOT, 'sites'));
      if (hand === null) continue;
      surface += 1;
      if (!SPACING_DIALECTS.has(slug)) {
        // Count how many declared steps this non-dialect site actually themes
        // by the value/4 name — the denominator that makes the green real.
        for (const step of kit.spacing_scale) if (hand.has(spacingVarName(step))) compared += 1;
      }
      for (const f of spacingAgreementFindings(kit, slug, hand)) findings.push(`${slug}: ${f}`);
    }
    deepStrictEqual(findings, [], `kit↔spacing regressions:\n  ${findings.join('\n  ')}`);
    // State the denominator: a fence that compared nothing would also report
    // zero. The floors sit well under the measured corpus so an intentional
    // deletion can re-bless from its own red, but a broken extraction cannot.
    ok(surface >= 60, `expected the bulk of the corpus to have spacing surface, saw ${surface}`);
    ok(compared >= 300, `expected a substantial literal-length denominator, saw ${compared}`);
    ok(SPACING_DIALECTS.size >= 8, 'the dialect roster is a stated, countable admission');
  });

  it('a planted hand-layer mismatch reddens the fence on a real slug', async () => {
    // Take a law-consistent non-dialect site, flip one shipped --space-* to a
    // value the kit does not declare, and prove check 24's own function convicts.
    let target = null;
    for (const file of readdirSync(join(ROOT, 'brand-kits'))
      .filter((n) => n.endsWith('.js'))
      .sort()) {
      const mod = await import(pathToFileURL(join(ROOT, 'brand-kits', file)).href);
      const kit = mod.default ?? mod.brandKit;
      const slug = kit?.slug || basename(file, '.js');
      const hand = cssRootTokens(slug, join(ROOT, 'sites'));
      if (!hand || SPACING_DIALECTS.has(slug) || !Array.isArray(kit?.spacing_scale)) continue;
      const step = kit.spacing_scale.find((s) => hand.has(spacingVarName(s)));
      if (step !== undefined) {
        target = { slug, kit, hand, name: spacingVarName(step), step };
        break;
      }
    }
    ok(target, 'the corpus must contain at least one non-dialect kit that themes a declared step');
    const tampered = new Map(target.hand);
    tampered.set(target.name, `${target.step + 7}px`);
    const r = spacingAgreementFindings(target.kit, target.slug, tampered);
    strictEqual(r.length, 1, `the planted mismatch must convict exactly once, got ${r.length}`);
    match(r[0], new RegExp(`--space-\\S+ is ${target.step + 7}px`));
  });
});
