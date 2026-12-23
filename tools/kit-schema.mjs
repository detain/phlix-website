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
