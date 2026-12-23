/**
 * Phlix brand kit configuration.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

// meta-derive.mjs — per-kit <title>/description/keywords derivation (S-website-10).
//
// Findings this closes:
//   phlix-website-009 (HIGH): 1,252 authored pages shipped ~62 distinct titles
//     and a single ~550-page description clone; every brand kit's Features/
//     Download/Plugins/About/Docs/404 pages carried the same string, and the
//     old check-meta.mjs was blind to duplicates by construction (it only
//     compared canonical/og:url/og:image/twitter:card).
//   phlix-website-024 (MEDIUM): 49 shipped kit pages carried the pre-'(beta)'
//     description while shared/content.json's meta.description is the SSOT.
//
// The cure is a single shared predicate module used by BOTH tools:
//   - tools/build.mjs applies deriveSiteMeta() to each copied dist/<slug>/ page
//     (a fifth build transformation), re-voicing generic titles/descriptions
//     into kit-specific forms and normalizing kit-duplicated keywords;
//   - tools/check-meta.mjs evaluates the SAME functions against the sites/
//     sources because CI runs `npm run meta` BEFORE `npm run build` — the gate
//     must see the EFFECTIVE post-derivation value or it would judge bytes that
//     never ship. Derivation predicates living anywhere else drift apart.
//
// Derivation rules (all idempotent: a derived value keeps its site name and is
// therefore stable under re-application):
//   title        landing pages speaking the generic 'Phlix — …' slogan family
//                become '<SiteName> — <tagline>' (or '— Phlix' when the kit
//                carries no tagline); any other title ending in '— Phlix' (with
//                an optional extra segment) that does not speak the site name
//                gets its 'Phlix' tail replaced by the site name.
//   description  any description that does not speak the site name is rebuilt
//                as '<SiteName> — <tagline>. <SSOT meta.description>' (404 pages
//                gain a 'Page not found.' lead) — collapsing the ~550-page
//                clone family and regenerating the pre-'(beta)' 49 onto the
//                content.json SSOT verbatim. Every effective value is then
//                capped to the first-sentence prefix <=160 chars, ellipsis-free
//                (finding phlix-website-016).
//   keywords     a keyword string shared across kit dirs (measured: only the
//                SSOT six-key join and no others after normalization) is
//                prefixed with the kit name; the SSOT join itself is a DECLARED
//                allowlist — the product-keyword meta tag is an estate-wide
//                constant by design and stays shared.
//
// Site identity: brand kits contribute kitDisplayName(kit, slug) + tagline from
// brand-kits/*.js; site dirs without a kit file (unshipped backlog kits) get a
// Title-Cased slug fallback so the predicates stay total over all 138 dirs.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { kitDisplayName } from './kit-schema.mjs';

/** SERP window for a meta description (finding phlix-website-016). Google
 *  truncates mid-sentence past ~160 chars, so both the derivation predicate
 *  and tools/check-meta.mjs (which share this module by design) fence on the
 *  same number — one SSOT for the cap, gate and artifact can never drift. */
export const MAX_DESCRIPTION_LEN = 160;

/** Decode the handful of entities these pages actually use, then casefold +
 *  collapse whitespace, so '&amp;', '&', '& amp;' spellings compare equal. */
export function normalizeMeta(value) {
  if (value == null) return '';
  const decoded = String(value)
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
  return decoded.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** 'achievement-unlocked' -> 'Achievement Unlocked'; fallback identity for site
 *  dirs whose brand kit file is not authored yet (all 138 names measured
 *  distinct under this rule, kit display names included). */
export function prettifySlug(slug) {
  return String(slug)
    .split(/[-_ ]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

const LANDING_SLOGAN_RE = /^Phlix — Your media\. Your library\. Your (Phlix|terms)\.$/i;
const GENERIC_TAIL_RE = /^(.+) — Phlix(?: [^—]+)?$/i;

/** @returns {string} the effective title for this page. */
export function deriveTitle({ title, file, name, tagline = '' }) {
  if (title == null || !name) return title;
  const t = String(title);
  // Landing pages speaking the product slogan (or any 'Phlix — ' opener) take
  // the kit identity + tagline. This rule runs FIRST because a title like
  // 'Phlix — Your Terms. Your Media. Your Phlix.' both opens with the brand and
  // contains the (eventual) name — rule order decides its fate.
  if (file === 'index.html' && (LANDING_SLOGAN_RE.test(t) || /^Phlix — /i.test(t))) {
    const tl = String(tagline || '').trim();
    return `${name} — ${tl || 'Phlix'}`;
  }
  // Already speaks its site name → hand-authored, keep.
  if (normalizeMeta(t).includes(normalizeMeta(name))) return t;
  // Generic '… — Phlix' (± a trailing segment) tail → re-voice to the kit.
  const m = GENERIC_TAIL_RE.exec(t);
  if (m) return `${m[1].trim()} — ${name}`;
  return t;
}

/** Ellipsis-free cap to the SERP window (finding phlix-website-016): select
 *  the longest prefix of WHOLE sentences that fits 160 chars and still speaks
 *  the site name; when no sentence prefix qualifies, trim to the last word
 *  boundary inside the window (again only if the name survives the cut).
 *  The name requirement is what keeps deriveDescription idempotent — a capped
 *  value that lost its site name would, on the next derivation, fall onto the
 *  rebuild branch and ship a different string. Returns null when neither move
 *  can keep the name, telling the caller to rebuild instead. */
function capDescription(text, name) {
  if (text.length <= MAX_DESCRIPTION_LEN) return text;
  const nameSpoken = (s) => normalizeMeta(s).includes(normalizeMeta(name));
  const sentences = text.split(/(?<=[.!?])\s+/);
  let best = null;
  for (let i = 1; i <= sentences.length; i += 1) {
    const prefix = sentences.slice(0, i).join(' ');
    if (prefix.length > MAX_DESCRIPTION_LEN) break; // prefixes only grow
    if (nameSpoken(prefix)) best = prefix;
  }
  if (best != null) return best;
  // No whole-sentence prefix fits — trim to the last word boundary inside the
  // window. Ellipsis-free by law: a mid-word cut is honest truncation, a '…'
  // would claim a sentence that never follows.
  const window = text.slice(0, MAX_DESCRIPTION_LEN);
  const trimmed = window.slice(0, Math.max(window.lastIndexOf(' '), 0)).trimEnd();
  return trimmed.length <= MAX_DESCRIPTION_LEN && nameSpoken(trimmed) ? trimmed : null;
}

/** @returns {string|null} the effective description for this page. */
export function deriveDescription({ description, file, name, tagline = '', ssot }) {
  if (description == null || !name) return description;
  const d = String(description);
  const tl = String(tagline || '').trim().replace(/\.$/, '');
  const body = tl ? `${name} — ${tl}. ${ssot}` : `${name} brand kit. ${ssot}`;
  const rebuilt = file === '404.html' ? `Page not found. ${body}` : body;
  // Kit-specific copy survives; the un-named clone families (pre-'(beta)',
  // '(beta)' SSOT repeats, shared custom strings) are rebuilt onto the SSOT.
  const out = normalizeMeta(d).includes(normalizeMeta(name)) ? d : rebuilt;
  // Cap onto the 160-char SERP window (finding phlix-website-016). The rebuild
  // branch speaks the name in its first sentence, so its cap always lands; a
  // hand-authored value whose name sits past the window cannot be trimmed in
  // place without losing kit identity, so it is rebuilt instead — the only
  // form that is both ≤160 and stable under re-derivation.
  const capped = capDescription(out, name);
  return capped != null ? capped : capDescription(rebuilt, name) ?? rebuilt;
}

/** @returns {string|null} the effective keywords meta for this page. */
export function deriveKeywords({ keywords, name, duplicateKeys, ssotKeywords }) {
  if (keywords == null || !name) return keywords;
  const k = String(keywords);
  const norm = normalizeMeta(k);
  // Declared allowlist: the product-keywords SSOT join is shared corpus-wide by
  // design (it enumerates the product, not the kit) and stays untouched.
  if (norm === normalizeMeta(ssotKeywords.join(', '))) return k;
  if (norm.includes(normalizeMeta(name))) return k;
  if (duplicateKeys.has(norm)) return `${name.toLowerCase()}, ${k}`;
  return k;
}

// ---------------------------------------------------------------------------
// page reading
// ---------------------------------------------------------------------------

const META_TAG_RE = /<meta\b[^>]*>/gi;
const META_KEY_RE = /(?:\bname|\bproperty)\s*=\s*(["'])([^"']+?)\1/i;
const META_CONTENT_RE = /(\bcontent\s*=\s*)(["'])([\s\S]*?)\2/i;
const TITLE_RE = /(<title[^>]*>)([\s\S]*?)(<\/title>)/i;

/** First {key, content} pair of every <meta> with a name/property attribute.
 *  Handles both attribute orders (content-before-name appears in-tree). */
function* metaTags(html) {
  for (const m of html.matchAll(META_TAG_RE)) {
    const key = META_KEY_RE.exec(m[0]);
    const content = META_CONTENT_RE.exec(m[0]);
    if (key && content) yield { tag: m[0], index: m.index, key: key[2], value: content[3] };
  }
}

/** Effective (raw-text) values of the fields the uniqueness laws measure. */
export function extractPageMeta(html) {
  const title = TITLE_RE.exec(html);
  const out = {
    title: title ? decodeMetaText(title[2]) : null,
    description: null,
    keywords: null,
    ogTitle: null,
    ogDescription: null,
    twitterTitle: null,
    twitterDescription: null,
  };
  for (const tag of metaTags(html)) {
    const k = tag.key.toLowerCase();
    if (out[k] == null && k in out) out[k] = decodeMetaText(tag.value);
  }
  return out;
}

// ---------------------------------------------------------------------------
// page rewriting (build side)
// ---------------------------------------------------------------------------

function decodeMetaText(value) {
  return String(value)
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function encodeMetaText(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function encodeMetaAttr(value) {
  return encodeMetaText(value).replace(/"/g, '&quot;');
}

const TITLE_KEYS = new Set(['og:title', 'twitter:title']);
const DESCRIPTION_KEYS = new Set(['description', 'og:description', 'twitter:description']);
const KEYWORD_KEYS = new Set(['keywords']);

/**
 * Apply the derivation predicates to ONE page's HTML.
 *
 * @param {string} html
 * @param {{file: string, name: string, tagline: string, ssotDescription: string,
 *          ssotKeywords: string[], duplicateKeywordKeys: Set<string>}} ctx
 * @returns {{html: string, changed: boolean, titles: number, descriptions: number, keywords: number}}
 */
export function derivePageHtml(html, ctx) {
  const { file, name, tagline = '', ssotDescription, ssotKeywords, duplicateKeywordKeys } = ctx;
  let titles = 0;
  let descriptions = 0;
  let keywords = 0;

  let out = html.replace(TITLE_RE, (whole, open, inner, close) => {
    const derived = deriveTitle({ title: decodeMetaText(inner), file, name, tagline });
    if (derived == null || derived === decodeMetaText(inner)) return whole;
    titles += 1;
    return `${open}${encodeMetaText(derived)}${close}`;
  });

  out = out.replace(META_TAG_RE, (tag) => {
    const keyMatch = META_KEY_RE.exec(tag);
    if (!keyMatch) return tag;
    const key = keyMatch[2].toLowerCase();
    const contentMatch = META_CONTENT_RE.exec(tag);
    if (!contentMatch) return tag;
    const raw = contentMatch[3];
    const decoded = decodeMetaText(raw);
    let derived = decoded;
    if (TITLE_KEYS.has(key)) derived = deriveTitle({ title: decoded, file, name, tagline });
    else if (DESCRIPTION_KEYS.has(key))
      derived = deriveDescription({ description: decoded, file, name, tagline, ssot: ssotDescription });
    else if (KEYWORD_KEYS.has(key))
      derived = deriveKeywords({ keywords: decoded, name, duplicateKeys: duplicateKeywordKeys, ssotKeywords });
    else return tag;
    if (derived == null || derived === decoded) return tag;
    if (TITLE_KEYS.has(key)) titles += 1;
    else if (DESCRIPTION_KEYS.has(key)) descriptions += 1;
    else keywords += 1;
    return tag.replace(
      META_CONTENT_RE,
      (m, prefix, quote) => `${prefix}${quote}${encodeMetaAttr(derived)}${quote}`,
    );
  });

  return { html: out, changed: out !== html, titles, descriptions, keywords };
}

/**
 * Derive meta on every top-level page of one built site dir (non-recursive —
 * the exact file shape tools/check-meta.mjs globs, so gate and build judge the
 * same population).
 */
export function deriveSiteMeta(dir, ctx) {
  const totals = { pages: 0, changedPages: 0, titles: 0, descriptions: 0, keywords: 0 };
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.html')).sort()) {
    const path = join(dir, file);
    const before = readFileSync(path, 'utf8');
    totals.pages += 1;
    const result = derivePageHtml(before, { ...ctx, file });
    totals.titles += result.titles;
    totals.descriptions += result.descriptions;
    totals.keywords += result.keywords;
    if (result.changed) {
      totals.changedPages += 1;
      writeFileSync(path, result.html, 'utf8');
    }
  }
  return totals;
}

// ---------------------------------------------------------------------------
// corpus readers (shared by build + check-meta; both run over sites/ sources)
// ---------------------------------------------------------------------------

/**
 * Map every sites/<dir> to its identity {name, tagline}: brand-kits/*.js
 * supply kit files; unshipped backlog dirs fall back to prettifySlug.
 * @returns {Promise<Map<string, {name: string, tagline: string}>>}
 */
export async function loadSiteNames({ sitesDir, kitsDir }) {
  const byKit = new Map();
  const kitFiles = readdirSync(kitsDir)
    .filter((f) => f.endsWith('.js') && !f.endsWith('.worklog.js'))
    .sort();
  for (const file of kitFiles) {
    try {
      const mod = await import(pathToFileURL(join(kitsDir, file)).href);
      const kit = mod.default ?? mod.brandKit;
      if (!kit || typeof kit !== 'object') continue;
      const slug = kit.slug || basename(file, '.js');
      byKit.set(slug, {
        name: kitDisplayName(kit, slug),
        tagline: kit.tagline_primary || kit.tagline || '',
      });
    } catch {
      // build.mjs itself fails loud on unloadable kits; this reader only needs
      // identity for the uniqueness predicates, so an unloadable file simply
      // falls back to the slug prettify below.
    }
  }
  const names = new Map();
  for (const entry of readdirSync(sitesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    names.set(entry.name, byKit.get(entry.name) ?? { name: prettifySlug(entry.name), tagline: '' });
  }
  return names;
}

/**
 * Normalized keyword strings carried by MORE THAN ONE site dir — minus the
 * declared SSOT allowlist. deriveKeywords() prefixes a kit name onto these so
 * each dir's keywords meta becomes unique; everything else is left alone.
 */
export function collectKeywordDuplicates({ sitesDir, names, ssotKeywords }) {
  const ssotKey = normalizeMeta(ssotKeywords.join(', '));
  const owners = new Map(); // normalized keywords -> first slug seen
  const duplicates = new Set();
  for (const [slug, _ident] of names) {
    const dir = join(sitesDir, slug);
    let files;
    try {
      files = readdirSync(dir).filter((f) => f.endsWith('.html'));
    } catch {
      continue;
    }
    for (const file of files) {
      const meta = extractPageMeta(readFileSync(join(dir, file), 'utf8'));
      if (meta.keywords == null) continue;
      const key = normalizeMeta(meta.keywords);
      if (key === ssotKey) continue; // declared allowlist
      if (owners.has(key)) {
        if (owners.get(key) !== slug) duplicates.add(key);
      } else {
        owners.set(key, slug);
      }
    }
  }
  return duplicates;
}
