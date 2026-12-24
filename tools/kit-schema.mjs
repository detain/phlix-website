#!/usr/bin/env node
/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// Unified brand-kit schema normalizer (finding phlix-website-004 High,
// phlix-website-028 Medium; step S-website-04).
//
// Kit files in brand-kits/ grew up speaking three dialects of the same three
// facts:
//
//   * colours live under `colors` on most kits but under `palette` on five
//     (bio-engineering, dyson-sphere, neural-link, night-hawk,
//     synthetic-soul);
//   * type lives under `fonts` on most but under `typography` on seven (those
//     five plus stellar-command and terraform) — and `typography` itself has
//     five sub-shapes (role→{fontFamily,…}, role→string stack, flat
//     `<role>Font` strings, metadata keys mixed in, and android-dreams'
//     `fonts`-side {name,weights} alias);
//   * the human display name is top-level `name` on most, `meta.name` on
//     three (bio-engineering, dyson-sphere, synthetic-soul).
//
// Before this file, build.mjs read only the canonical spellings and fell back
// silently: a palette-only kit reached the gallery manifest with zero colours,
// a null accent and its slug as its name, and `kit-brief` reported
// "no fonts declared" for kits that declare five type roles. The data was
// there; the readers were partial. tools/selfcheck.mjs even *recommended*
// migrating the minority dialects INTO the majority one — pushing the corpus
// away from the shape the ui theme files actually ship.
//
// The fix is one normalizer both readers share, with a deliberate posture:
//
//   * `colors` beats `palette`, `fonts` beats `typography` (stellar-command
//     and terraform carry both spellings; the canonical one wins and the
//     brief shows it — documented precedence, not a bug);
//   * anything that maps to NO known shape THROWS. Fail-loud is the whole
//     point: a kit in a shape nobody has seen must stop the build at the
//     reading site, not publish an empty swatch row. The build imports kits
//     inside a try/catch for *load* failures only; these normalizers run
//     after that, so a throw here is a red build naming the offending slug.
//
// Pure functions over a kit object — no fs, no build state — so tests import
// them against the real kit files without dragging build.mjs's side effects
// in (build.mjs writes dist/ at module scope; a test importing it would wipe
// and rewrite the publish root).

/** Canonical gallery swatch order (was inlined in build.mjs's kitColors).
 *  S-website-06: exported so tools/kit-tokens.mjs emits kit roles in the SAME
 *  canonical order the gallery swatches use (deterministic, shared law). */
export const COLOR_ORDER = [
  'primary',
  'secondary',
  'tertiary',
  'accent',
  'neutral',
  'background',
  'surface',
  'surface_alt',
  'text',
  'success',
  'warning',
  'error',
  'info',
];

/** Hex strings only; rgba()/gradients/nested groups fail this and are skipped. */
const HEX_RE = /^#[0-9a-f]{3,8}$/i;

/** A typography entry that names a metric, not a font role (neural/stellar). */
const TYPE_METADATA_RE = /LetterSpacing|LineHeight|Transform|Style$|^(?:size|scale)$/i;

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * The kit's human display name: top-level `name`, else `meta.name`, else the
 * shape is unknown and we throw. `slug` is an identifier, not a name — the
 * manifest must never carry it where a name belongs.
 */
export function kitDisplayName(kit, slug = kit && kit.slug) {
  if (typeof kit?.name === 'string' && kit.name.trim()) return kit.name;
  if (typeof kit?.meta?.name === 'string' && kit.meta.name.trim()) return kit.meta.name;
  throw new Error(
    `kit-schema: no display name for \`${slug}\` — expected a top-level \`name\` ` +
      `string or \`meta.name\`. Neither exists; refusing to label the card with a slug.`,
  );
}

/**
 * The kit's colour GROUP object: `colors` when it is one, else `palette`,
 * else throw. Arrays are not a group shape (neural-link's `colors` array of
 * ramp hexes under its `palette` group fails here on the group test, so the
 * canonical `palette` branch is what carries it).
 */
export function kitColorSource(kit, slug = kit && kit.slug) {
  if (isPlainObject(kit?.colors)) return kit.colors;
  if (isPlainObject(kit?.palette)) return kit.palette;
  throw new Error(
    `kit-schema: no colour group for \`${slug}\` — expected an object under \`colors\` ` +
      `or \`palette\`, found ${kit?.colors === undefined && kit?.palette === undefined ? 'neither key' : `colors=${typeof kit?.colors} palette=${typeof kit?.palette}`}. ` +
      `Refusing to publish a kit with an unmappable palette shape.`,
  );
}

/**
 * Flatten a kit's colour groups into the ordered hex list the gallery
 * swatches and card tinting consume. Accepts a hex string or an object
 * carrying `.hex` per role (both spellings exist in the corpus); dedupes
 * case-insensitively; skips rgba strings, gradient sub-objects and nested
 * groups (night-hawk's `text: {primary, secondary, muted}` has no `.hex`).
 * At least one hex must survive — a kit whose every role is a non-hex value
 * is an unknown shape, and throws.
 */
export function kitColors(kit, slug = kit && kit.slug) {
  const source = kitColorSource(kit, slug);
  const seen = new Set();
  const out = [];
  const push = (v) => {
    const hex = typeof v === 'string' ? v : isPlainObject(v) ? v.hex : null;
    if (typeof hex === 'string' && HEX_RE.test(hex) && !seen.has(hex.toLowerCase())) {
      seen.add(hex.toLowerCase());
      out.push(hex);
    }
  };
  for (const key of COLOR_ORDER) if (source[key]) push(source[key]);
  if (!out.length) {
    throw new Error(
      `kit-schema: no usable hex colours for \`${slug}\` — the colour group exists but ` +
        `none of its canonical roles (${COLOR_ORDER.join(', ')}) carries a \`#hex\`. ` +
        `Refusing to publish a kit with zero swatches.`,
    );
  }
  return out;
}

/** Vivid card accent: primary, else secondary, else first flattened hex. */
export function kitAccent(kit, slug = kit && kit.slug) {
  const source = kitColorSource(kit, slug);
  const hex = (v) => (typeof v === 'string' ? v : (isPlainObject(v) && v.hex)) || null;
  return hex(source.primary) || hex(source.secondary) || kitColors(kit, slug)[0];
}

/**
 * design_tokens.color token → canonical colour role. Tokens OUTSIDE this map
 * are brand extras (`--color-focus`, `--color-glow`, `--color-ember-glow`, …)
 * with no richer-block twin to contradict; they are never compared.
 */
const TOKEN_ROLE = {
  '--color-primary': 'primary',
  '--color-secondary': 'secondary',
  '--color-tertiary': 'tertiary',
  '--color-accent': 'accent',
  '--color-neutral': 'neutral',
  '--color-bg': 'background',
  '--color-background': 'background',
  '--color-surface': 'surface',
  '--color-surface-alt': 'surface_alt',
  '--color-surface_alt': 'surface_alt',
  '--color-text': 'text',
  '--color-success': 'success',
  '--color-warning': 'warning',
  '--color-error': 'error',
  '--color-info': 'info',
};

/** Comparable hex key: lower-cased, 3-digit expanded to 6; null if not a hex. */
function hexKey(v) {
  if (typeof v !== 'string' || !HEX_RE.test(v)) return null;
  const body = v.slice(1).toLowerCase();
  return body.length === 3 ? body.split('').map((c) => c + c).join('') : body;
}

/**
 * design_tokens-vs-roles agreement (finding phlix-website-001 Critical,
 * step phlix-website::S-web-001).
 *
 * `design_tokens.color` is a THIRD copy of the kit's colour facts: the richer
 * `colors`/`palette` blocks are the authority the shipped CSS is built from,
 * yet new_site_prompt.md §17 claimed the copy "wins" and no tool validated a
 * single hex — measured on disk, 48 of the 67 kits carrying the block
 * contradicted their own roles block (the disk-proven instance: apex-predator
 * ships `colors.primary.hex #EB0043` while its `--color-primary` token says
 * `#C70039`, the value its `--color-focus` token also carries). This is the
 * check the precedence claim always lacked: every token that maps to a
 * canonical role is compared, hex-normalised and case-insensitively, against
 * that role's value in the colour group. Returns one finding string per
 * divergence, naming the token and both hexes; an empty array means the
 * copies agree wherever both exist.
 *
 * Posture:
 *  * no `design_tokens` block, or one without a `color` sub-map — returns []
 *    (the block is optional; 12 kits ship without it);
 *  * a `color` that is present but not an object, or a kit carrying colour
 *    tokens with no mappable colour group, THROWS — the unknown-shape
 *    fail-loud law of this file;
 *  * role values that are nested groups without `.hex` (night-hawk's `text`)
 *    or non-hex strings have nothing to compare and are skipped.
 */
export function kitDesignTokenDivergences(kit, slug = kit && kit.slug) {
  if (!isPlainObject(kit?.design_tokens)) return [];
  const tokens = kit.design_tokens.color;
  if (tokens === undefined) return [];
  if (!isPlainObject(tokens)) {
    throw new Error(
      `kit-schema: \`design_tokens.color\` on \`${slug}\` is not an object — unknown token ` +
        `shape; refusing to guess which hexes it claims.`,
    );
  }
  const source = kitColorSource(kit, slug);
  const groupLabel = kit.colors === source ? 'colors' : 'palette';
  const findings = [];
  for (const [token, role] of Object.entries(TOKEN_ROLE)) {
    const tokHex = hexKey(tokens[token]);
    if (!tokHex) continue;
    const roleVal = source[role];
    const roleHex = hexKey(isPlainObject(roleVal) ? roleVal.hex : roleVal);
    if (!roleHex) continue; // nested group or non-hex — nothing to contradict
    if (tokHex !== roleHex) {
      findings.push(
        `design_tokens.color["${token}"] is ${tokens[token]} but ${groupLabel}.${role} ` +
          `is ${isPlainObject(roleVal) ? roleVal.hex : roleVal} — the token copy contradicts ` +
          `the authoritative colour block (phlix-website-001)`,
      );
    }
  }
  return findings;
}

/**
 * Required meta + enum law (finding phlix-website-021 Medium,
 * step phlix-website::S-web-020).
 *
 * The governance fields were decorative: 25 of the 79 kits shipped no
 * `schema_version`, a dozen-odd shipped no `kit_type`, and `depth` — an
 * enum documented in brand_kit_schema.js as
 * `"flat" | "slightly_layered" | "layered" | "3d"` — carried nine off-enum
 * lines on disk. Nothing in tools/ read any of them (measured: zero
 * references before this section), so a kit could omit or invent these
 * values freely and still publish.
 *
 * The posture is the same one-reader law as the rest of the file: the
 * documented dialects pass, anything else is named and convicted.
 * `kitDesignTokenDivergences` above is the shape precedent — findings
 * array out, unknown container shapes throw.
 */

/** Documented `kit_type` values (brand_kit_schema.js: "base" is a parent kit, variations use "variation"). */
export const KIT_TYPE_VALUES = ['base', 'variation'];

/**
 * Accepted `depth` values: the four canonical enum members from
 * brand_kit_schema.js, plus the six descriptive spatial dialects the corpus
 * actually ships — each names a composable spatial structure with a
 * rendering instruction attached, so the step folds them into the enum
 * rather than flattening six kits' art direction. What the enum does NOT
 * admit is pure affect: void-walker's "membranous" and cosmic-horror /
 * event-horizon's "vertiginous" describe a feeling, not a layout, and were
 * corrected to "layered" (their measured composition) in this step.
 */
export const DEPTH_VALUES = [
  'flat',
  'slightly_layered',
  'layered',
  '3d',
  'shallow', // wabi-sabi
  'flat_with_shadow', // mid-century-modern
  'layered_tiles', // pixel-dungeon
  'layered_orbital', // nexus-core
  'layered_with_ambient_glow', // desert-mirage
  'layered with scanline and glitch overlays', // cyber-pursuit
];

/**
 * Required-meta + enum check for one kit. Returns one finding string per
 * governance failure; an empty array means the kit is stamped and its
 * declared enums are on-enum. Posture:
 *  * `schema_version` is REQUIRED (non-empty string) under `metadata` or at
 *    top level — nexus-core's top-level stamp is a real dialect, `metadata`
 *    beats it where both exist;
 *  * `kit_type` is REQUIRED and must be one of KIT_TYPE_VALUES;
 *  * `depth` is optional (seven kits ship none) but when present must be a
 *    string inside DEPTH_VALUES;
 *  * a `metadata` that exists but is not a plain object THROWS — the
 *    unknown-shape law of this file.
 */
export function kitMetaProblems(kit, slug = kit && kit.slug) {
  if (kit?.metadata !== undefined && !isPlainObject(kit.metadata)) {
    throw new Error(
      `kit-schema: \`metadata\` on \`${slug}\` is not an object — unknown meta shape; ` +
        `refusing to guess which stamp it carries.`,
    );
  }
  const meta = isPlainObject(kit?.metadata) ? kit.metadata : {};
  const pick = (key) => (meta[key] !== undefined ? meta[key] : kit?.[key]);
  const findings = [];

  const sv = pick('schema_version');
  if (sv === undefined) {
    findings.push(
      `kit has no \`schema_version\` (expected a non-empty string under \`metadata\` or at top level) — ` +
        `the unstamped-corpus failure of phlix-website-021`,
    );
  } else if (typeof sv !== 'string' || !sv.trim()) {
    findings.push(
      `schema_version is ${JSON.stringify(sv)} — expected a non-empty string naming the schema shape ` +
        `(see brand_kit_schema.js metadata.schema_version)`,
    );
  }

  const kt = pick('kit_type');
  if (kt === undefined) {
    findings.push(
      `kit has no \`kit_type\` (expected ${KIT_TYPE_VALUES.map((v) => `"${v}"`).join(' | ')}) — ` +
        `every kit must declare whether it is a base parent or a variation`,
    );
  } else if (typeof kt !== 'string' || !KIT_TYPE_VALUES.includes(kt)) {
    findings.push(
      `kit_type is ${JSON.stringify(kt)} — off-enum; expected one of ${KIT_TYPE_VALUES.join(', ')}`,
    );
  }

  if (kit?.depth !== undefined) {
    const d = kit.depth;
    if (typeof d !== 'string' || !DEPTH_VALUES.includes(d)) {
      findings.push(
        `depth is ${JSON.stringify(d)} — off-enum; expected one of ${DEPTH_VALUES.join(', ')} ` +
          `(the documented enum plus the accepted spatial dialects; pure affect is not a depth)`,
      );
    }
  }

  return findings.map((f) => `${slug}: ${f}`);
}

/** First family of a CSS font stack, de-quoted: `'Playfair Display', serif` → `Playfair Display`. */
export function firstFamily(stack) {
  const head = String(stack).split(',')[0].trim();
  return head.replace(/^['"]|['"]$/g, '').trim();
}

/** Coerce a declared weight (array | scalar | numeric string | null) into what the role says. */
function weightValue(w) {
  if (Array.isArray(w)) return w.map(Number).filter((n) => Number.isFinite(n));
  if (typeof w === 'number' && Number.isFinite(w)) return w;
  if (typeof w === 'string' && /^\d{3}$/.test(w.trim())) return Number(w.trim());
  return null;
}

/**
 * The kit's font ROLES as `{ role: { family, weight } }` — the shape
 * `tools/kit-brief.mjs` consumes. `fonts` passes through entry-identically
 * (its role entries already speak `{family, weight, …}`; android-dreams'
 * `{name, weights}` alias is folded); `typography` is transformed.
 *
 * Typography sub-shapes accepted (all five exist in the corpus):
 *
 *   a. role → { fontFamily, weights: [..] }             (bio-engineering)
 *   b. role → { fontFamily, fontWeight: "700" }         (dyson-sphere)
 *   c. role → { fontFamily, weight: 700 }               (night-hawk)
 *   d. flat `<role>Font: stack-string` with sibling
 *      `<role>Weights: [..]` / `<role>Weight: n`        (neural-link, stellar-command)
 *   e. role → bare stack-string under a role key        (synthetic-soul, terraform)
 *
 * Metadata-only keys (`displayLetterSpacing`, `bodyLineHeight`, …) and
 * non-string/non-object values are skipped; a `scale`-shaped sub-object is
 * skipped unless it declares a family. If NOTHING yields a family the shape is
 * unknown and we throw.
 */
export function kitFontsView(kit, slug = kit && kit.slug) {
  if (isPlainObject(kit?.fonts)) {
    // Canonical shape: role entries carrying `family` pass through BY ENTRY
    // (the result is a fresh object only when the kit actually uses the
    // alias dialect). android-dreams spells its roles `{name, weights}` —
    // `family` or nothing is the same one-reader-dialect disease this whole
    // file exists to end, so `name` is admitted as the family alias here.
    const out = {};
    for (const [role, v] of Object.entries(kit.fonts)) {
      if (isPlainObject(v) && typeof v.family === 'string' && v.family.trim()) {
        out[role] = v;
      } else if (isPlainObject(v) && typeof v.name === 'string' && v.name.trim()) {
        const weight = weightValue(v.weights) ?? weightValue(v.weight);
        out[role] = { ...v, family: v.name, ...(weight != null ? { weight } : {}) };
      }
      // else: a scale/size sub-object — not a font role, skipped.
    }
    if (!Object.keys(out).length) {
      throw new Error(
        `kit-schema: \`fonts\` on \`${slug}\` declares no role with a \`family\` (or the ` +
          `\`name\` alias) — nothing to brief. Refusing to report a font-bearing kit as fontless.`,
      );
    }
    return out;
  }
  if (!isPlainObject(kit?.typography)) {
    throw new Error(
      `kit-schema: no type declaration for \`${slug}\` — expected a \`fonts\` or ` +
        `\`typography\` object. Refusing to brief a kit whose type shape is unknown.`,
    );
  }
  const t = kit.typography;
  const view = {};
  for (const [key, value] of Object.entries(t)) {
    if (isPlainObject(value)) {
      // Role → descriptor object (a/b/c), or a scale sub-object to skip.
      if (typeof value.fontFamily === 'string' && value.fontFamily.trim()) {
        const weight =
          weightValue(value.weights) ??
          weightValue(value.weight) ??
          weightValue(value.fontWeight) ??
          weightValue(value.fontWeights);
        view[key] = { family: firstFamily(value.fontFamily), ...(weight != null ? { weight } : {}) };
      }
      continue;
    }
    if (typeof value !== 'string') continue;
    if (!value.trim() || TYPE_METADATA_RE.test(key)) continue;
    const fontMatch = /^([A-Za-z]+)Font$/.exec(key);
    if (fontMatch) {
      // Flat `<role>Font` stack (shape d); sibling `<role>Weights`/`<role>Weight`.
      const role = fontMatch[1].toLowerCase();
      const weight =
        weightValue(t[`${fontMatch[1]}Weights`]) ?? weightValue(t[`${fontMatch[1]}Weight`]);
      view[role] = { family: firstFamily(value), ...(weight != null ? { weight } : {}) };
      continue;
    }
    // Shape e: bare stack-string under a role name (`display`, `body`, `mono`).
    view[key] = { family: firstFamily(value) };
  }
  if (!Object.keys(view).length) {
    throw new Error(
      `kit-schema: \`typography\` on \`${slug}\` declares no usable font role — every key is ` +
        `metadata (letterspacing/line-height/weights) or an unrecognised shape. ` +
        `Refusing to brief a font-bearing kit as fontless.`,
    );
  }
  return view;
}
