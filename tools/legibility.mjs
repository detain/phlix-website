// legibility.mjs — the shared WCAG legibility helper (finding phlix-website-019).
//
// The model is the one error-shim.js has shipped for the root 404 tint since
// R-WEBSITE-06 (isLegible/accentTextColor, error-shim.js:80-82): measure the
// real contrast ratio on WCAG 2.x relative luminance and let the measurement
// pick the label tone. The root gallery never used it — .set-tag painted
// --bg-deep text over the kit accent unconditionally, so a dark accent lost
// the chip outright (the reviewer measured autumn-harvest 2.11 and havoc
// 3.89 against the palette each kit shipped with at review time).
//
// This module is the Node-side source of truth. tools/build.mjs computes each
// static card's --set-tag-fg with it at build time; shared/assets/js/gallery.js
// is a browser classic script and cannot import ESM, so it carries a
// byte-exact mirror of the functions below. test/set-tag-legibility.test.mjs
// pins every mirrored function against Function.prototype.toString() of the
// module export — the deliberate-mirror discipline of build.mjs's
// galleryChipPalette, made drift-proof by the pin.
//
// @copyright Copyright (c) 2026 Joe Huss <detain@interserver.net>

/** The gallery's two label tones: index.html --bg-deep and --text-primary. */
export const ON_DARK = '#0c0c0f';
export const ON_LIGHT = '#f0f0f0';

/** Relative luminance per WCAG 2.x (sRGB linearised), or null if unparseable. */
export function wcagLuminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const chan = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

/** WCAG contrast ratio between two #rrggbb colours, or null if either fails. */
export function contrastRatio(hexA, hexB) {
  const a = wcagLuminance(hexA);
  const b = wcagLuminance(hexB);
  if (a === null || b === null) return null;
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Label colour for text sitting ON an accent — the error-shim model:
 * whichever of the two tones contrasts better, but only once it clears the
 * 4.5:1 normal-text floor. Returns null when neither tone works; callers
 * that can veto the tint (the 404 CTA) should.
 */
export function accentTextColor(hex) {
  const a = wcagLuminance(hex);
  if (a === null) return null;
  const candidates = [ON_DARK, ON_LIGHT];
  let best = null;
  let bestRatio = 0;
  for (const c of candidates) {
    const t = wcagLuminance(c);
    const ratio = (Math.max(a, t) + 0.05) / (Math.min(a, t) + 0.05);
    if (ratio > bestRatio) {
      bestRatio = ratio;
      best = c;
    }
  }
  return bestRatio >= 4.5 ? best : null;
}

/**
 * The .set-tag chip foreground. A chip always paints, so the model's null
 * (neither tone clears 4.5:1) resolves to the stronger tone instead of a
 * veto: the pick is always the max-contrast tone, which can only improve on
 * the fixed --bg-deep paint it replaced, never worsen it.
 */
export function chipTextColor(accent) {
  const cleared = accentTextColor(accent);
  if (cleared) return cleared;
  const rd = contrastRatio(accent, ON_DARK);
  const rl = contrastRatio(accent, ON_LIGHT);
  if (rd === null && rl === null) return ON_DARK; // unparseable accent: today's CSS default
  // ES2019 spelling (no ??): shared/assets/js/gallery.js mirrors this file
  // byte-for-byte and the es-floor gate parses that copy at ES2019.
  const darkScore = rd === null ? -1 : rd;
  const lightScore = rl === null ? -1 : rl;
  return lightScore > darkScore ? ON_LIGHT : ON_DARK;
}
