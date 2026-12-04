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

function esc(s) {
  return String(s == null ? '' : s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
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
      entries.forEach((entry) => {
        const iframe = entry.target.querySelector('iframe');
        if (iframe && entry.isIntersecting) loadIframe(iframe);
      });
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

function attachStaticPreview(card) {
  if (previewedCards.has(card)) return;
  const container = card.querySelector('.preview-container');
  const src = card.getAttribute('href');
  if (!container || !src) return;
  previewedCards.add(card);
  const holder = container.querySelector('.placeholder');
  if (holder && !holder.textContent) holder.textContent = 'Loading preview…';
  const iframe = document.createElement('iframe');
  iframe.setAttribute('src', src);
  iframe.setAttribute('loading', 'lazy');
  iframe.title = `${card.getAttribute('title') || ''} preview`;
  iframe.onload = () => iframe.classList.add('loaded');
  container.appendChild(iframe);
}

function initStaticPreviewObserver() {
  if (!('IntersectionObserver' in window)) return;
  previewObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        previewObserver.unobserve(entry.target);
        attachStaticPreview(entry.target);
      }
    },
    { rootMargin: '100px', threshold: 0.1 },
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
  // Cap the entrance stagger so later cards don't stay hidden for long.
  card.style.animationDelay = `${Math.min(index, 24) * 0.03}s`;

  const accent = kit.accent || '#e8ff47';
  card.style.setProperty('--set-color', accent);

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
             <iframe data-src="./${esc(kit.slug)}/" loading="lazy" title="${esc(kit.name)} preview"></iframe>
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
