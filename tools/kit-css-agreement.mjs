/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// tools/kit-css-agreement.mjs — S-website-05: brand kits must be the truth of the
// shipped CSS they brand.
//
// Finding phlix-website-005 measured 62/79 kits diverging from their site's
// shipped :root tokens (a kit advertising background #F0F4F8 for a page whose
// --color-bg is #0d1117 is a datasheet for a site that does not exist). The
// corpus was regenerated from the shipped tokens; this module is the fence that
// keeps it that way — the same byte-pin discipline the manifest gate applies to
// kit COUNTS, applied to kit VALUES.
//
// Comparison semantics (deliberately narrow, documented at every skip):
//   * CSS side: every :root block in sites/<slug>/css/*.css (files sorted; first
//     definition wins), same extraction as build/contrast law tests. The
//     generated css/tokens.css base layer (TOKENS_FILE, S-website-06) is
//     EXCLUDED from this map: comparing kit values against a file the build
//     emitted from those same kit values would make this fence vacuous. A declared
//     var(--x) chain is NOT resolved — only a literal #hex on either side is a
//     comparable fact. (S-website-22 flattened the last vocabulary chains —
//     stellar-command's old `--color-bg: var(--color-primary)`, the night-hawk
//     and terraform `--nh-*`/`--tf-*` dialects — onto canonical literals, so a
//     chain anywhere else is drift and skips in silence; a deliberate
//     disagreement carries an explicit exemption below, never chain-guessing.)
//   * kit side: the winning colour group per kit-schema (`kitColorSource`), and
//     the normalised font view (`kitFontsView`). #rgb/#rrggbb/#rrggbbaa compare
//     after 3→6 expansion, case-insensitive; font heads compare de-quoted and
//     case-insensitively via firstFamily.
//   * roles with no candidate CSS var, or whose CSS var is missing/non-hex, are
//     SKIPPED (a kit may declare more than a site themes; absence is silence,
//     not licence).
//   * kits whose site has no css/ directory are SKIPPED entirely — fixture
//     minimal builds (kit-inventory-gate) have brand sites with no stylesheets,
//     and the build must stay green on them.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { kitColorSource, kitFontsView, firstFamily } from './kit-schema.mjs';

// The generated base layer file (S-website-06). Declared on the fence side —
// not in the emitter — because THIS scanner must exclude it (kit vs
// kit-generation is vacuous) while tools/kit-tokens.mjs must import it, so the
// fence's law owns the name. Shared single source for emitter, mirror test and
// this fence.
export const TOKENS_FILE = 'tokens.css';

// Roles whose shipped token is NOT `--color-<kebab(role)>`; first candidate that
// exists on the site wins. Mirrors the estate's actual :root spellings.
const COLOR_ALIAS = {
  background: ['--color-bg', '--color-background'],
  text: ['--color-text', '--color-text-primary'],
  muted: ['--color-text-muted', '--color-muted'],
  darkMid: ['--color-dark-mid'],
  dark: ['--color-dark'],
  surfaceAlt: ['--color-surface-alt'],
  surface_alt: ['--color-surface-alt'],
};

const kebab = (role) => role.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()).toLowerCase();

// Candidate CSS var names for a kit role (colour or font — fonts are always the
// plain `--font-<kebab>` head; the alias table is colour-shaped names only).
export function colorVarCandidates(role) {
  // S-website-22: the kebab default folds `_` to `-`. Kit roles are spelled
  // text_secondary / text_muted / chaos_cyan while every site ships the
  // hyphenated CSS name; the old default candidate (--color-text_muted) was
  // declared nowhere, so the role read as absent and the fence stayed blind —
  // the exact drift vocabulary the audit counted. Alias-table lookups above
  // are hand-spelled and unchanged; checkKit's font path calls kebab()
  // directly, never through here, so font law is byte-identical.
  return COLOR_ALIAS[role] ?? COLOR_ALIAS[kebab(role)] ?? ['--color-' + kebab(role).replace(/_/g, '-')];
}

// #rgb / #rrggbb / #rrggbbaa → lowercase #rrggbb, or null when not a hex.
export function normalizeHex(value) {
  if (typeof value !== 'string') return null;
  const h = value.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(h)) return '#' + [...h.slice(1)].map((c) => c + c).join('');
  if (/^#[0-9a-f]{6}$/.test(h)) return h;
  if (/^#[0-9a-f]{8}$/.test(h)) return h.slice(0, 7);
  return null;
}

// Merged :root custom properties for a slug's shipped CSS, as a Map (files
// sorted for determinism; first definition wins). null when the site has no
// css/ directory — the caller must treat that as "no agreement surface".
export function cssRootTokens(slug, sitesDir) {
  const dir = join(sitesDir, slug, 'css');
  if (!existsSync(dir)) return null;
  const out = new Map();
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.css') && n !== TOKENS_FILE).sort()) {
    const css = readFileSync(join(dir, f), 'utf8');
    for (const block of css.matchAll(/:root\s*\{([\s\S]*?)\n\}/g)) {
      for (const m of block[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
        if (!out.has(m[1])) out.set(m[1], m[2].trim());
      }
    }
  }
  return out;
}

// The one intentional disagreement in the corpus. stellar-command's page
// background IS its primary (since S-website-22 the shipped navy #0b132b sits
// literally on both --color-bg and --color-primary; the old chain said the same
// thing), so
// the CSS primary slot cannot also hold the beacon cyan — the cyan lives in the
// kit (and in --color-accent) because it is what the gallery card tints
// (test/contrast-token-pairs.test.mjs law 3 + the kit docblock). Pinned by
// expectCss: if the shipped CSS ever moves --color-primary off this value, the
// alias this exemption exists for is gone and the exemption itself goes red.
export const EXEMPTIONS = {
  'stellar-command': {
    primary: {
      kind: 'color',
      cssVar: '--color-primary',
      expectCss: '#0b132b',
      reason:
        'S-website-01 gallery-accent alias: CSS --color-primary is the page background (navy #0b132b — since S-website-22 --color-bg carries that literal directly where it once chained); the kit primary carries the beacon cyan the built card tints (contrast-token-pairs law 3)',
    },
  },
  havoc: {
    text_muted: {
      kind: 'color',
      cssVar: '--color-text-muted',
      expectCss: '#b0b0b0',
      reason:
        'kit text_muted #9e9e9e never themed onto the page — the site mutes at #b0b0b0 on --color-text-muted. The underscore-name blind spot (old default candidate --color-text_muted, declared nowhere) hid the pair until S-website-22 widened the kebab default; page truth wins, and the emitter stays silent on the exempt role so no #9e9e9e shadow is minted. Re-adjudicate if either value moves.',
    },
  },
};

// Check one kit against pre-resolved tokens. Returns
// {compared, exempt, violations[]} where each violation is
// {slug, role, kind, kitValue, cssVar, cssValue, why}.
export function checkKit(kit, slug, tokens) {
  const violations = [];
  let compared = 0;
  let exempt = 0;

  const group = kitColorSource(kit, slug);
  const kitExemptions = EXEMPTIONS[slug] ?? {};
  for (const [role, value] of Object.entries(group)) {
    const exemption = kitExemptions[role];
    if (exemption && exemption.kind === 'color') {
      const anchor = tokens.get(exemption.cssVar);
      const anchorHex = anchor === undefined ? null : normalizeHex(anchor);
      if (anchorHex !== exemption.expectCss) {
        violations.push({
          slug,
          role,
          kind: 'color',
          kitValue: typeof value === 'string' ? value : (value?.hex ?? String(value)),
          cssVar: exemption.cssVar,
          cssValue: anchor ?? '(unset)',
          why: `exempted pair but shipped ${exemption.cssVar} no longer resolves to the pinned ${exemption.expectCss} — the alias this exemption documents has moved; re-adjudicate`,
        });
      } else {
        exempt++;
      }
      continue;
    }
    const raw = typeof value === 'string' ? value : (value && typeof value === 'object' ? value.hex : null);
    const kitHex = normalizeHex(raw);
    if (!kitHex) continue; // a role that doesn't carry a #hex is not a colour fact
    let cssVal = null;
    let cssVar = null;
    for (const c of colorVarCandidates(role)) {
      if (tokens.has(c)) {
        cssVal = tokens.get(c);
        cssVar = c;
        break;
      }
    }
    if (cssVal === null || !/^#/.test(cssVal)) continue; // var-chain/gradient: not a literal colour
    const cssHex = normalizeHex(cssVal);
    if (!cssHex) continue;
    compared++;
    if (kitHex !== cssHex) {
      violations.push({
        slug,
        role,
        kind: 'color',
        kitValue: raw,
        cssVar,
        cssValue: cssVal,
        why: `kit ${role} ${raw} but shipped ${cssVar} is ${cssVal}`,
      });
    }
  }

  let fonts;
  try {
    fonts = kitFontsView(kit, slug);
  } catch {
    fonts = {}; // nothing declares a family: no font facts to contradict
  }
  for (const [role, fv] of Object.entries(fonts)) {
    const cssVar = '--font-' + kebab(role);
    if (!tokens.has(cssVar)) continue;
    const cssVal = tokens.get(cssVar);
    if (typeof cssVal !== 'string' || !cssVal.trim()) continue;
    const kitHead = typeof fv?.family === 'string' ? firstFamily(fv.family).toLowerCase() : null;
    if (!kitHead) continue;
    compared++;
    const cssHead = firstFamily(cssVal).toLowerCase();
    if (kitHead !== cssHead) {
      violations.push({
        slug,
        role,
        kind: 'font',
        kitValue: fv.family,
        cssVar,
        cssValue: cssVal,
        why: `kit ${role} font head "${firstFamily(fv.family)}" but shipped ${cssVar} leads with "${firstFamily(cssVal)}"`,
      });
    }
  }

  return { compared, exempt, violations };
}

// Check a corpus of {slug, kit} entries against sites/<slug>/css. Skips entries
// whose site has no css/ directory (fixture builds). Returns aggregate
// {kits, compared, exempt, violations[]} (violations already carry their slug).
export function checkCorpusAgreement(entries, sitesDir) {
  let kits = 0;
  let compared = 0;
  let exempt = 0;
  const violations = [];
  for (const { slug, kit } of entries) {
    const tokens = cssRootTokens(slug, sitesDir);
    if (tokens === null) continue;
    kits++;
    const r = checkKit(kit, slug, tokens);
    compared += r.compared;
    exempt += r.exempt;
    violations.push(...r.violations);
  }
  return { kits, compared, exempt, violations };
}
