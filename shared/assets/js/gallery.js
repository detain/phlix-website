// gallery.js — the root brand-kit gallery renderer.
//
// Extracted verbatim from the inline <script> island in root index.html
// (review website__writer R-WEBSITE-06): the shipped CSP now runs
// script-src 'self', so every executable in a page must be a FILE. The
// build rewrites the template's reference to assets/js/gallery.js and
// emits the kit manifest it reads as assets/js/kit-manifest.js; opening
// this file's page directly from the repo (no build) still works — the
// manifest is absent and the page shows its build hint.

const KITS =
  typeof window !== 'undefined' && Array.isArray(window.__PHLIX_KITS__)
    ? window.__PHLIX_KITS__
    : null;

// Relative luminance of a #rrggbb colour (0 = black, 1 = white).
function hexLum(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Palette for chip borders: drop near-black / near-white so every chip
// border stays visible on the dark panel. Falls back to the accent.
function chipPalette(colors, accent) {
  const cols = (colors || []).filter((c) => {
    const l = hexLum(c);
    return l > 0.22 && l < 0.9;
  });
  return cols.length ? cols : [accent];
}

// ---------------------------------------------------------------------------
// Legibility mirror (S-web-018, finding phlix-website-019).
//
// Byte-exact copy of tools/legibility.mjs — the shared helper that picks the
// .set-tag foreground by measuring contrast instead of always painting
// --bg-deep (the error-shim's isLegible/accentTextColor model). This file is
// a browser classic script and cannot import the ESM module, so the mirror is
// deliberate; test/set-tag-legibility.test.mjs pins every function below
// against Function.prototype.toString() of the module export, so drift fails
// the suite rather than resting on a comment.
// ---------------------------------------------------------------------------

// The gallery's two label tones: index.html --bg-deep and --text-primary.
const ON_DARK = '#0c0c0f';
const ON_LIGHT = '#f0f0f0';

/** Relative luminance per WCAG 2.x (sRGB linearised), or null if unparseable. */
function wcagLuminance(hex) {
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
function contrastRatio(hexA, hexB) {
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
function accentTextColor(hex) {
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
function chipTextColor(accent) {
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

function esc(s) {
  return String(s == null ? '' : s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}

// Per-kit card accent (finding phlix-website-039, step phlix-website::S-web-038):
// the kit's own accent, else the first colour of its OWN palette — never an
// inherited root-page lime. Mirror of tools/build.mjs; byte-exactness pinned by
// test/corpus-governance.test.mjs. ES2019 spelling (no ??): the es-floor gate
// parses this file.
function cardAccentHex(kit) {
  return kit.accent || (Array.isArray(kit.colors) && kit.colors[0]) || 'currentColor';
}

// Desktop width each site is rendered at inside its preview iframe. The
// frame is then CSS-scaled down to the card's width (see the iframe rule
// above) so the whole site width is visible. Must match the iframe
// `width` in CSS.
const PREVIEW_WIDTH = 1280;
// Must match --zoom-x in CSS; used only to keep the popout on-screen.
const HOVER_ZOOM_X = 3;

// Set --preview-scale on a card's preview container from its current
// width, so width:1280px * scale renders exactly the container width.
// Also anchor the hover-zoom origin to the left/right edge for the edge
// columns so the enlarged popout doesn't spill off-screen.
function applyAllPreviewScales() {
  const containers = Array.from(
    document.querySelectorAll('.variant-card:not(.unbuilt) .preview-container'),
  );
  const viewportWidth = document.documentElement.clientWidth;
  const measures = containers.map((container) => ({
    width: container.clientWidth,
    rect: container.getBoundingClientRect(),
  }));
  containers.forEach((container, i) => {
    const { width, rect } = measures[i];
    if (width <= 0) return;
    container.style.setProperty('--preview-scale', (width / PREVIEW_WIDTH).toFixed(4));
    const spill = (width * (HOVER_ZOOM_X - 1)) / 2;
    let ox = 'center';
    if (rect.left < spill) ox = 'left';
    else if (viewportWidth - rect.right < spill) ox = 'right';
    container.style.transformOrigin = `${ox} center`;
  });
}

// Size every shipped preview to its card width once (cards are laid out),
// then keep them correct as the grid reflows on resize. One batched
// measure/write pass, and the resize listener is bound at most once per page.
let resizeBound = false;
function bindPreviewScaleResize() {
  applyAllPreviewScales();
  if (resizeBound) return;
  resizeBound = true;
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyAllPreviewScales, 150);
  });
}

// IntersectionObserver for lazy loading iframes
let iframeObserver;
const loadedIframes = new WeakSet();

function initIntersectionObserver() {
  // new_site.md §7 / finding phlix-website-022: the observer is an optional
  // enhancement. Without it no iframe ever loads — cards stay clickable and
  // the placeholder copy explains itself. Never construct, never assume.
  if (!('IntersectionObserver' in window)) return;
  iframeObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) onPreviewEntry(entry);
    },
    {
      rootMargin: '100px',
      threshold: 0.1,
    },
  );
}

function loadIframe(iframe) {
  if (loadedIframes.has(iframe)) return;
  const src = iframe.dataset.src;
  if (!src) return;
  // website-004, backstop: the card template already carries this attribute,
  // but a frame that reaches here by any other route must not be a tab stop.
  iframe.setAttribute('tabindex', '-1');
  iframe.src = src;
  iframe.onload = () => {
    iframe.classList.add('loaded');
  };
  loadedIframes.add(iframe);
}

// ---------------------------------------------------------------------------
// Static enhancement (S-website-17, finding phlix-website-023).
//
// The built page ships its cards as <li> markup from the build. A static
// card deliberately carries NO iframe node — 79 parallel document loads at a
// visitor who turned JavaScript off would be hostile — so the preview frame
// is CREATED on first intersection and pointed at the card's own canonical
// href (the ./<slug>/ form the card already carries: phlix-website-019).
// ---------------------------------------------------------------------------
let previewObserver;
const previewedCards = new WeakSet();

// ---------------------------------------------------------------------------
// Live-preview budget (S-web-004, findings phlix-website-004 + website-005).
//
// website-004: a preview iframe inside a link card is a tab stop into a
// nested browsing context — the CSS pointer-events:none stops the mouse but
// nothing stopped Tab, so walking the grid stepped through every embedded
// document. Every frame the gallery creates or loads now carries
// tabindex="-1".
//
// website-005: frames were created on intersection and never evicted, so one
// "Show all" click left up to 79 live embedded documents for the rest of the
// visit. Both observers feed ONE entry handler: a card entering the viewport
// gets its preview (created or loaded) and the frame joins the live list; a
// card leaving drops its frame, and the list is capped LRU-style at
// MAX_LIVE_PREVIEWS — beyond the cap the oldest live frame is destroyed. A
// dropped card stays observed, so scrolling back re-creates its preview.
// ---------------------------------------------------------------------------
const MAX_LIVE_PREVIEWS = 12; // matches the featured set: a screenful stays live
const livePreviews = []; // frames holding a live embedded document, oldest first
const previewOwners = new WeakMap(); // frame -> the card it previews

function registerPreview(iframe, card) {
  previewOwners.set(iframe, card);
  const at = livePreviews.indexOf(iframe);
  if (at !== -1) livePreviews.splice(at, 1); // re-entry refreshes LRU position
  livePreviews.push(iframe);
  while (livePreviews.length > MAX_LIVE_PREVIEWS) dropPreview(livePreviews[0]);
}

function dropPreview(iframe) {
  const at = livePreviews.indexOf(iframe);
  if (at === -1) return; // never went live — nothing to evict
  livePreviews.splice(at, 1);
  if (iframe.dataset && iframe.dataset.src) {
    // Dynamic-fallback frame: the node belongs to the card's own markup, so
    // park it instead of removing it — the embedded document unloads and the
    // next intersection refills the src (loadIframe is re-armed here).
    iframe.src = 'about:blank';
    loadedIframes.delete(iframe);
    return;
  }
  // Static frame: gallery.js created the node — destroy it and re-arm the
  // card so a scroll-back re-creates the preview.
  const card = previewOwners.get(iframe);
  if (card) previewedCards.delete(card);
  if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
}

function onPreviewEntry(entry) {
  const card = entry.target;
  if (entry.isIntersecting) {
    let iframe = card.querySelector('iframe');
    if (iframe) {
      loadIframe(iframe); // dynamic fallback: fill the data-src frame
    } else {
      iframe = attachStaticPreview(card); // static page: create the frame
    }
    if (iframe) registerPreview(iframe, card);
    return;
  }
  const iframe = card.querySelector('iframe');
  if (iframe) dropPreview(iframe);
}

function attachStaticPreview(card) {
  if (previewedCards.has(card)) return null;
  const container = card.querySelector('.preview-container');
  const src = card.getAttribute('href');
  if (!container || !src) return null;
  previewedCards.add(card);
  const holder = container.querySelector('.placeholder');
  if (holder && !holder.textContent) holder.textContent = 'Loading preview…';
  const iframe = document.createElement('iframe');
  iframe.setAttribute('src', src);
  iframe.setAttribute('loading', 'lazy');
  // website-004: the preview is decoration inside a link — never a tab stop.
  iframe.setAttribute('tabindex', '-1');
  iframe.title = `${card.getAttribute('title') || ''} preview`;
  iframe.onload = () => iframe.classList.add('loaded');
  container.appendChild(iframe);
  return iframe;
}

function initStaticPreviewObserver() {
  if (!('IntersectionObserver' in window)) return;
  previewObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) onPreviewEntry(entry);
    },
    { rootMargin: '100px', threshold: 0.1 },
  );
}

// Reduced motion (S-web-017): the entrance stagger below is motion, so a
// visitor who asked for reduced motion gets the cards with no staged
// delay. The index.html `prefers-reduced-motion` block clamps the CSS
// side too (its !important beats the inline animationDelay even if this
// probe is skipped); this guard keeps the staggered appearance off the
// cards at the source. matchMedia is feature-checked, not assumed —
// the same capability discipline tools/feature-detect.mjs enforces.
function prefersReducedMotion() {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

// Render one brand-kit card. Built kits are clickable anchors with a
// live iframe preview; unbuilt kits are dimmed, non-interactive tiles.
function renderKitCard(kit, index) {
  const built = !!kit.built;
  const card = document.createElement(built ? 'a' : 'div');
  card.className = 'variant-card' + (built ? '' : ' unbuilt');
  if (built) {
    // Canonical directory form (phlix-website-019): the same URL
    // <link rel="canonical"> and sitemap.xml advertise. The ./<slug>/index.html
    // suffix worked only by riding a Pages 301 — an extra round-trip and a
    // Referer leak on every card click, and a second URL identity per kit.
    card.href = `./${kit.slug}/`;
  } else {
    // Unbuilt tiles are non-interactive divs; tabindex=-1 keeps them out of the
    // tab order but lets "Show all" move focus onto one when it is the first
    // card revealed (focus() is a no-op on a plain div).
    card.tabIndex = -1;
  }
  card.title = built ? kit.name : `${kit.name} (site not built yet)`;
  // Cap the entrance stagger so later cards don't stay hidden for long,
  // and give no stagger at all under prefers-reduced-motion (S-web-017).
  if (!prefersReducedMotion()) {
    card.style.animationDelay = `${Math.min(index, 24) * 0.03}s`;
  }

  const accent = cardAccentHex(kit);
  card.style.setProperty('--set-color', accent);
  // S-web-018: the .set-tag foreground is chosen by the shared legibility
  // helper, not hard-painted --bg-deep — the same pick the build stamps on
  // the static cards.
  card.style.setProperty('--set-tag-fg', chipTextColor(accent));

  const tagline = kit.tagline || kit.archetype || '';
  const personality = Array.isArray(kit.personality) ? kit.personality.slice(0, 3) : [];
  const colors = (kit.colors || []).slice(0, 6);
  const chipCols = chipPalette(kit.colors, accent);

  const taglineHtml = tagline ? `<div class="variant-variation">${esc(tagline)}</div>` : '';
  const personalityHtml = personality.length
    ? `<div class="variant-personality">${personality
        .map(
          (p, i) =>
            `<span class="chip" style="--chip-color:${esc(chipCols[i % chipCols.length])}">${esc(p)}</span>`,
        )
        .join('')}</div>`
    : '';
  const swatchHtml = colors
    .map((c) => `<span class="swatch" style="background:${esc(c)}"></span>`)
    .join('');

  const previewHtml = built
    ? `<div class="placeholder">Loading preview…</div>
             <iframe data-src="./${esc(kit.slug)}/" tabindex="-1" loading="lazy" title="${esc(kit.name)} preview"></iframe>
             <div class="preview-overlay"></div>`
    : `<div class="pending">Site not built yet</div>`;

  const statusTag = built
    ? `<span class="set-tag">Live</span>`
    : `<span class="status-tag pending-tag">Pending</span>`;

  card.innerHTML = `
          <div class="preview-container">
              ${previewHtml}
          </div>
          <div class="variant-info">
              <div class="variant-name">${esc(kit.name)}</div>
              ${taglineHtml}
              ${personalityHtml}
              <div class="variant-swatches">
                  ${statusTag}
                  ${swatchHtml}
              </div>
          </div>
      `;

  if (built && iframeObserver) {
    iframeObserver.observe(card);
  }

  return card;
}

// The gallery's default view: a curated dozen that spans the range of looks
// (editorial, neon, organic, retro, ornate, playful), so the section reads as
// a showcase instead of a 79-iframe wall. Everything else is one click away
// ("Show all"). Order here is display order. Slugs that are missing or not
// built are skipped; if none match (e.g. a fixture build), every kit shows.
// test/gallery-ux.test.mjs pins each slug to a built kit.
const FEATURED_SLUGS = [
  'swiss-modernist',
  'neon-noir',
  'art-nouveau-garden',
  'cyber-tokyo',
  'wabi-sabi',
  'retro-seventies',
  'speakeasy-gold',
  'solarpunk-eden',
  'pixel-dungeon',
  'afrofuturism',
  'ice-cathedral',
  'pop-art-explosion',
];

function splitFeatured(kits) {
  const bySlug = new Map(kits.map((k) => [k.slug, k]));
  const featured = FEATURED_SLUGS.map((slug) => bySlug.get(slug)).filter((k) => k && k.built);
  if (!featured.length) return { featured: kits, rest: [] };
  const picked = new Set(featured);
  return { featured, rest: kits.filter((k) => !picked.has(k)) };
}

// Turn the build's static grid into the same showcase the dynamic renderer
// produces: featured rows first (appendChild of an existing child is a
// move), the tail hidden behind "Show all", the count line written, and lazy
// previews attached. If the shipped markup and the manifest disagree — one
// edited without the other — nothing is touched: the static page is already
// a complete, canonical gallery, and JS must not fight a page it misreads.
function enhanceStaticGallery(grid) {
  const items = Array.from(grid.children);
  const bySlug = new Map();
  for (const li of items) bySlug.set(li.getAttribute('data-slug'), li);

  const builtCount = KITS.filter((k) => k.built).length;
  const { featured, rest } = splitFeatured(KITS);
  const rows = [];
  for (const k of featured.concat(rest)) {
    const li = bySlug.get(k.slug);
    if (li) rows.push(li);
  }
  if (rows.length !== items.length) return;

  for (const li of rows) grid.appendChild(li);
  for (let i = featured.length; i < rows.length; i++) rows[i].hidden = true;

  const count = document.querySelector('.gallery-count');
  function setCount(shown) {
    if (!count) return;
    count.textContent =
      shown < KITS.length
        ? `${shown} featured of ${KITS.length} brand kits · ${builtCount} live`
        : `${KITS.length} brand kits · ${builtCount} live`;
  }
  setCount(featured.length);

  initStaticPreviewObserver();
  if (previewObserver) {
    for (const li of items) {
      if (li.getAttribute('data-built') !== '1') continue;
      const card = li.querySelector('a.variant-card');
      if (card) previewObserver.observe(card);
    }
  }

  const more = document.querySelector('.gallery-more');
  if (more && rest.length) {
    more.textContent = `Show all ${KITS.length} sites`;
    more.hidden = false;
    more.addEventListener(
      'click',
      () => {
        more.hidden = true;
        setCount(KITS.length);
        let firstRevealed = null;
        for (const k of rest) {
          const li = bySlug.get(k.slug);
          li.hidden = false;
          if (!firstRevealed) firstRevealed = li.querySelector('.variant-card');
        }
        // The tail was display:none while measured — (re)size every visible
        // preview now, and keep them correct as the grid reflows.
        bindPreviewScaleResize();
        // Keep keyboard users in place: focus moves to the first card the
        // click revealed, not back to the top of the page.
        if (firstRevealed && typeof firstRevealed.focus === 'function') {
          firstRevealed.focus({ preventScroll: true });
        }
      },
      { once: true },
    );
  }
  bindPreviewScaleResize();
}

// The hover instruction belongs to the gallery, not to the page: only show
// it while the gallery section is actually on screen.
function wireHoverHint(container) {
  const hint = document.querySelector('.hover-hint');
  if (hint && 'IntersectionObserver' in window) {
    new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          hint.classList.toggle('shown', entry.isIntersecting);
        }
      },
      { rootMargin: '-20% 0px -20% 0px' },
    ).observe(container);
  }
}

function init() {
  const container = document.getElementById('variants-container');

  // S-website-17: the built page ships its cards as static markup; in that
  // world gallery.js only filters and previews. The dynamic renderer below
  // stays the fallback for pages that carry no static grid (a fixture root,
  // an older deploy).
  const staticGrid = document.getElementById('variants-static');
  if (staticGrid) {
    if (KITS) enhanceStaticGallery(staticGrid);
    wireHoverHint(container);
    return;
  }

  if (!KITS) {
    container.innerHTML =
      '<p style="font-family:\'Space Mono\',monospace;color:var(--text-secondary);text-align:center;padding:3rem 1rem;">' +
      'Run <code>npm run build</code> to generate the brand-kit gallery, then open <code>dist/index.html</code>.</p>';
    return;
  }

  initIntersectionObserver();

  const grid = document.createElement('div');
  grid.className = 'variants-grid';

  const builtCount = KITS.filter((k) => k.built).length;
  const { featured, rest } = splitFeatured(KITS);

  // The count lives in its OWN node. The instruction line (.subtitle) is
  // static template copy and is never written by script, so it survives
  // the render.
  const count = document.querySelector('.gallery-count');
  function setCount(shown) {
    if (!count) return;
    count.textContent =
      shown < KITS.length
        ? `${shown} featured of ${KITS.length} brand kits · ${builtCount} live`
        : `${KITS.length} brand kits · ${builtCount} live`;
  }
  setCount(featured.length);

  // R-WEBSITE-07 forward-fix 4 — the grid is appended a few cards per
  // FRAME instead of all 79 inside one task. Building and laying out the
  // whole webfont-shaped document synchronously is a single ~200-240ms
  // long task (Lighthouse desktop TBT 131-133ms against the 80ms cap —
  // attributed to this file in the run traces). Yielding between chunks
  // spreads the same total work frame-by-frame, below the blocking
  // threshold. Appends only grow the grid downward; nothing painted above
  // them can shift, and the entrance stagger (animationDelay) already
  // staged the cards' appearance. "Show all" reuses the same chunker.
  const CARDS_PER_FRAME = 24;
  function appendCards(list, onFirstChunk) {
    let cursor = 0;
    function buildNextChunk() {
      const end = Math.min(cursor + CARDS_PER_FRAME, list.length);
      const first = cursor;
      for (; cursor < end; cursor++) grid.appendChild(renderKitCard(list[cursor], cursor));
      if (first === 0 && onFirstChunk) onFirstChunk();
      if (cursor < list.length) {
        requestAnimationFrame(buildNextChunk);
        return;
      }
      // Cards are laid out now — size every preview to its card width and
      // keep them correct as the grid reflows on resize.
      bindPreviewScaleResize();
    }
    requestAnimationFrame(buildNextChunk);
  }

  container.appendChild(grid);
  appendCards(featured);

  const more = document.querySelector('.gallery-more');
  if (more && rest.length) {
    more.textContent = `Show all ${KITS.length} sites`;
    more.hidden = false;
    more.addEventListener(
      'click',
      () => {
        more.hidden = true;
        setCount(KITS.length);
        // Keep keyboard users in place: focus moves to the first card the
        // click revealed, not back to the top of the page.
        const firstNew = featured.length;
        appendCards(rest, () => {
          const card = grid.children[firstNew];
          if (card && typeof card.focus === 'function') card.focus({ preventScroll: true });
        });
      },
      { once: true },
    );
  }

  // The hover instruction belongs to the gallery, not to the page: only
  // show it while the gallery section is actually on screen.
  wireHoverHint(container);
}

init();
