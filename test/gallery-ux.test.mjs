// Guard: the root brand-kit gallery's UX contract (WEB-S8 — review findings
// WEB-16, WEB-22).
//
// Run with `npm run test:unit` (`node --test "test/**/*.test.mjs"`).
//
// The laws:
//
//   1. ONE instruction verb: the static .subtitle line and the floating
//      .hover-hint chip both say "hover to enlarge" / "click to open" — the
//      chip's old "Hover to preview" contradicted the line above the grid;
//   2. the instruction is PERSISTENT: it lives in the static .subtitle node
//      and gallery.js never addresses that node (the renderer used to
//      overwrite it with the kit count, deleting the instruction on load);
//      the count gets its own .gallery-count node;
//   3. FEATURED DEFAULT, measured by RUNNING the real renderer against a
//      minimal fake DOM: the grid is actually attached to #variants-container
//      (R-WEBSITE-07 ff4 had dropped the append — the cards were built into a
//      detached node and the gallery shipped empty), the default view is the
//      featured set in FEATURED_SLUGS order, the instruction text survives,
//      and "Show all" appends the rest below through the same per-frame
//      chunker (CARDS_PER_FRAME — the R-WEBSITE-07 frame budget) and moves
//      focus to the first revealed card;
//   4. no featured match (a fixture build) degrades to the full grid with no
//      "Show all" button;
//   5. every FEATURED_SLUGS entry is a real, pinned, BUILT kit — a typo or a
//      deleted kit reddens here instead of silently shrinking the showcase;
//   6. IntersectionObserver is OPTIONAL (new_site.md §7 — S-website-20, finding
//      phlix-website-022): with no IO in the environment NEITHER gallery path
//      throws — the dynamic renderer still attaches the full grid (cards stay
//      clickable, lazy iframes simply keep their placeholder), and the static
//      enhancement still reorders/counts — previews are never created.
//   7. preview iframes are UNFOCUSABLE and BOUNDED (S-web-004 — findings
//      phlix-website-004/005): every frame the gallery creates or loads
//      carries tabindex="-1" (pointer-events:none stops the mouse, only the
//      attribute stops Tab), and the live-preview budget (MAX_LIVE_PREVIEWS,
//      LRU destroy on observer exit) bounds "Show all" to N embedded
//      documents — never the whole grid.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import vm from 'node:vm';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GALLERY_SRC = readFileSync(join(ROOT, 'shared', 'assets', 'js', 'gallery.js'), 'utf8');
const TEMPLATE = readFileSync(join(ROOT, 'index.html'), 'utf8');
const fold = (s) => s.replace(/\s+/g, ' ').trim();

const featuredMatch = /const FEATURED_SLUGS = \[([\s\S]*?)\];/.exec(GALLERY_SRC);
const FEATURED = featuredMatch
  ? [...featuredMatch[1].matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1])
  : [];

function textOf(cls) {
  const m = new RegExp(`<(\\w+) class="${cls}"[^>]*>([\\s\\S]*?)</\\1>`).exec(TEMPLATE);
  return m ? fold(m[2]) : null;
}

/** A DOM just deep enough for gallery.js — every node it touches is recorded. */
function makeEl(tag, cls = '') {
  return {
    tagName: tag.toUpperCase(),
    className: cls,
    children: [],
    attrs: {},
    textContent: '',
    innerHTML: '',
    hidden: false,
    style: { setProperty() {}, animationDelay: '' },
    focused: false,
    appendChild(child) {
      if (child.parentNode) {
        const i = child.parentNode.children.indexOf(child);
        if (i !== -1) child.parentNode.children.splice(i, 1);
      }
      this.children.push(child);
      child.parentNode = this;
      return child;
    },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i !== -1) this.children.splice(i, 1);
      child.parentNode = null;
      return child;
    },
    addEventListener(type, fn) {
      (this.handlers ||= {})[type] = fn;
    },
    getAttribute(name) {
      return this.attrs[name] ?? null;
    },
    setAttribute(name, value) {
      this.attrs[name] = String(value);
    },
    querySelector(sel) {
      const parts = /^(\w+)?((?:\.[\w-]+)*)$/.exec(sel);
      if (!parts) return null;
      const classes = parts[2].split('.').filter(Boolean);
      const match = (node) =>
        (!parts[1] || node.tagName === parts[1].toUpperCase()) &&
        classes.every((c) => (node.className || '').split(' ').includes(c));
      for (const child of this.children) {
        if (match(child)) return child;
        if (child.querySelector) {
          const hit = child.querySelector(sel);
          if (hit) return hit;
        }
      }
      return null;
    },
    focus() {
      this.focused = true;
    },
  };
}

function fakeDom({ subtitleText, withMore = true, withIO = true, staticChildren = null }) {
  const frames = [];
  const listeners = {};
  const created = []; // every node document.createElement makes (law 7 inspects attrs)
  const observers = []; // live IntersectionObserver instances (law 7 fires entries)
  const el = makeEl;
  const container = el('div');
  container.id = 'variants-container';
  const staticGrid = staticChildren ? el('ul', 'variants-static-grid') : null;
  if (staticGrid) for (const li of staticChildren) staticGrid.appendChild(li);
  const subtitle = el('p', 'subtitle');
  subtitle.textContent = subtitleText;
  const count = el('p', 'gallery-count');
  const more = withMore ? el('button', 'gallery-more') : null;
  if (more) more.hidden = true;
  const hint = el('div', 'hover-hint');
  hint.classList = { toggle() {} };
  const bySelector = {
    '.subtitle': subtitle,
    '.gallery-count': count,
    '.gallery-more': more,
    '.hover-hint': hint,
  };
  const document = {
    documentElement: { clientWidth: 1280 },
    getElementById: (id) =>
      id === 'variants-container' ? container : id === 'variants-static' ? staticGrid : null,
    querySelector: (sel) => bySelector[sel] ?? null,
    querySelectorAll: () => [],
    createElement: (tag) => {
      const node = el(tag);
      created.push(node);
      return node;
    },
  };
  class IntersectionObserver {
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
      this.observed = [];
      observers.push(this);
    }
    observe(node) {
      this.observed.push(node);
    }
    unobserve(node) {
      const i = this.observed.indexOf(node);
      if (i !== -1) this.observed.splice(i, 1);
    }
    disconnect() {
      this.observed.length = 0;
    }
  }
  const window = {
    addEventListener: (type, fn) => (listeners[type] = fn),
  };
  const ctx = {
    document,
    window,
    requestAnimationFrame: (fn) => frames.push(fn),
    setTimeout,
    clearTimeout,
  };
  if (withIO) {
    // Real browsers expose IO on window (and as the global) — mirror that, the
    // no-IO law 6 pin below checks the ABSENCE of both.
    ctx.IntersectionObserver = IntersectionObserver;
    window.IntersectionObserver = IntersectionObserver;
  }
  return {
    ctx,
    window,
    frames,
    container,
    subtitle,
    count,
    more,
    staticGrid,
    created,
    observers,
    observerClass: IntersectionObserver,
  };
}

function drain(frames) {
  let n = 0;
  while (frames.length) {
    frames.shift()();
    n++;
    assert.ok(n < 1000, 'renderer never stopped scheduling frames');
  }
  return n;
}

function run(kits, opts = {}) {
  const dom = fakeDom({ subtitleText: 'INSTRUCTION', ...opts });
  dom.window.__PHLIX_KITS__ = kits;
  vm.runInNewContext(GALLERY_SRC, dom.ctx, { filename: 'gallery.js' });
  return dom;
}

const kit = (slug) => ({ slug, built: true, name: slug, colors: ['#336699'], accent: '#e8ff47' });

test('law 1: one instruction verb across the static line and the hover chip', () => {
  const subtitle = textOf('subtitle');
  const chip = textOf('hover-hint');
  assert.ok(subtitle, 'the gallery instruction line (.subtitle) vanished from index.html');
  assert.ok(chip, 'the hover chip (.hover-hint) vanished from index.html');
  assert.match(subtitle, /hover to enlarge/i, 'the instruction line lost "hover to enlarge"');
  assert.match(subtitle, /click to open/i, 'the instruction line lost "click to open"');
  assert.match(chip, /hover to enlarge/i, 'the chip no longer uses the instruction line verb');
  assert.match(chip, /click to open/i, 'the chip lost "click to open"');
  assert.doesNotMatch(
    TEMPLATE,
    /hover to preview/i,
    'the contradicting "Hover to preview" verb is back',
  );
});

test('law 2: the instruction node is never script-written; the count has its own node', () => {
  assert.ok(
    !/['"`]\.subtitle['"`]/.test(GALLERY_SRC),
    'gallery.js addresses .subtitle again — the render would overwrite the instruction',
  );
  assert.ok(GALLERY_SRC.includes("'.gallery-count'"), 'gallery.js no longer writes .gallery-count');
  assert.match(
    TEMPLATE,
    /<p class="gallery-count"[^>]*><\/p>/,
    'the empty .gallery-count node vanished',
  );
  const subAt = TEMPLATE.indexOf('class="subtitle"');
  const countAt = TEMPLATE.indexOf('class="gallery-count"');
  const gridAt = TEMPLATE.indexOf('id="variants-container"');
  const moreAt = TEMPLATE.indexOf('class="btn btn-secondary gallery-more"');
  assert.ok(
    subAt !== -1 && subAt < countAt && countAt < gridAt,
    'instruction → count → grid order broke',
  );
  assert.ok(moreAt > gridAt, 'the "Show all" button must follow the grid');
  assert.match(
    TEMPLATE,
    /<button type="button" class="btn btn-secondary gallery-more" hidden>/,
    'the "Show all" button must ship hidden (no-JS visitors get no dead control)',
  );
});

test('law 3: featured default renders attached, keeps the instruction, and "Show all" chunks the rest', () => {
  assert.equal(FEATURED.length, 12, 'FEATURED_SLUGS no longer parses as a 12-slug literal');
  const others = Array.from({ length: 60 }, (_, i) => kit(`zz-kit-${String(i).padStart(2, '0')}`));
  // Manifest order is alphabetical (build.mjs); featured slugs are interleaved
  // so the renderer has to RE-ORDER, not just slice.
  const kits = [...others.slice(0, 30), ...FEATURED.map(kit).reverse(), ...others.slice(30)];
  const dom = run(kits);
  drain(dom.frames);

  assert.equal(dom.container.children.length, 1, 'the grid is not attached to #variants-container');
  const grid = dom.container.children[0];
  assert.equal(grid.className, 'variants-grid');
  assert.deepEqual(
    grid.children.map((c) => c.title),
    FEATURED,
    'the default view is not the featured set in FEATURED_SLUGS order',
  );
  assert.equal(
    dom.subtitle.textContent,
    'INSTRUCTION',
    'the render overwrote the instruction line',
  );
  assert.equal(
    dom.count.textContent,
    `12 featured of ${kits.length} brand kits · ${kits.length} live`,
  );
  assert.equal(dom.more.hidden, false, '"Show all" stayed hidden although kits are held back');
  assert.equal(dom.more.textContent, `Show all ${kits.length} sites`);

  dom.more.handlers.click();
  const frames = drain(dom.frames);
  assert.ok(
    frames >= Math.ceil(60 / 24),
    `"Show all" built 60 cards in ${frames} frame(s) — frame budget broken`,
  );
  assert.equal(grid.children.length, kits.length, '"Show all" did not reveal every kit');
  assert.deepEqual(
    grid.children.slice(0, 12).map((c) => c.title),
    FEATURED,
    'featured cards moved',
  );
  assert.equal(
    new Set(grid.children.map((c) => c.title)).size,
    kits.length,
    'a kit was rendered twice',
  );
  assert.equal(grid.children[12].focused, true, 'focus did not move to the first revealed card');
  assert.equal(dom.more.hidden, true, '"Show all" is still offered after showing all');
  assert.equal(dom.count.textContent, `${kits.length} brand kits · ${kits.length} live`);
  assert.equal(dom.subtitle.textContent, 'INSTRUCTION');
});

test('law 4: no featured match degrades to the full grid with no "Show all"', () => {
  const kits = Array.from({ length: 30 }, (_, i) => kit(`fixture-${i}`));
  const dom = run(kits);
  const frames = drain(dom.frames);
  assert.ok(frames >= 2, 'a 30-card grid was built in one frame — frame budget broken');
  assert.equal(dom.container.children[0].children.length, 30);
  assert.equal(dom.more.hidden, true, '"Show all" offered with nothing held back');
  assert.equal(dom.count.textContent, '30 brand kits · 30 live');
});

test('law 5: every featured slug is a pinned, built kit', () => {
  const pinned = new Set(
    JSON.parse(readFileSync(join(ROOT, 'brand-kits', 'expected-kits.json'), 'utf8')).kits,
  );
  assert.equal(new Set(FEATURED).size, FEATURED.length, 'FEATURED_SLUGS lists a kit twice');
  for (const slug of FEATURED) {
    assert.ok(
      pinned.has(`${slug}.js`),
      `featured "${slug}" is not in brand-kits/expected-kits.json`,
    );
    assert.ok(
      existsSync(join(ROOT, 'sites', slug, 'index.html')),
      `featured "${slug}" has no built site (sites/${slug}/index.html)`,
    );
  }
});

// WEB-S8 follow-up: "Show all" focuses the first revealed card; an unbuilt
// tile is a plain <div>, whose focus() is a no-op unless it has a tabindex.
test('unbuilt kit tiles are programmatically focusable (tabindex -1)', () => {
  assert.match(
    GALLERY_SRC,
    /else\s*\{[^}]*card\.tabIndex\s*=\s*-1/,
    'renderKitCard must give unbuilt (div) cards tabIndex = -1 so the Show-all focus lands',
  );
});

// S-website-20 (finding phlix-website-022) — law 6: IntersectionObserver is
// feature-detected, never assumed. Red before the guards: with no IO in the
// context both paths die on `new IntersectionObserver(...) is not a
// constructor`; the whole page script aborts and the gallery never renders.
test('law 6: dynamic renderer survives WITHOUT IntersectionObserver (grid still attaches)', () => {
  const kits = Array.from({ length: 30 }, (_, i) => kit(`fixture-${i}`));
  const dom = run(kits, { withIO: false });
  drain(dom.frames);
  assert.equal(dom.container.children.length, 1, 'no-IO run must still attach the grid');
  assert.equal(dom.container.children[0].children.length, 30, 'cards were not all rendered');
  assert.equal(dom.more.hidden, true);
  assert.equal(dom.count.textContent, '30 brand kits · 30 live');
});

test('law 6: static enhancement survives WITHOUT IntersectionObserver (no previews, no throw)', () => {
  const kits = FEATURED.map(kit); // every featured slug, all built, in order
  const items = FEATURED.map((slug) => {
    const li = makeEl('li');
    li.setAttribute('data-slug', slug);
    li.setAttribute('data-built', '1');
    const card = makeEl('a', 'variant-card');
    card.setAttribute('href', `./${slug}/`);
    li.appendChild(card);
    return li;
  });
  const dom = fakeDom({ subtitleText: 'INSTRUCTION', withIO: false, staticChildren: items });
  dom.window.__PHLIX_KITS__ = kits;
  vm.runInNewContext(GALLERY_SRC, dom.ctx, { filename: 'gallery.js' });
  assert.equal(dom.staticGrid.children.length, 12, 'static grid lost its rows');
  assert.equal(dom.count.textContent, '12 brand kits · 12 live', 'no-IO run skipped the count');
  assert.equal(dom.subtitle.textContent, 'INSTRUCTION');
  const withIframes = dom.staticGrid.children.filter(
    (li) => li.children.some((c) => c.tagName === 'IFRAME'),
  );
  assert.equal(withIframes.length, 0, 'a preview iframe was created without IntersectionObserver');
});

// S-web-004 (findings phlix-website-004 + website-005) — law 7: the preview
// iframes are UNFOCUSABLE and BOUNDED. CSS pointer-events:none stops the
// mouse but never stopped Tab, so every frame must carry tabindex="-1"; and
// frames used to accumulate until "Show all" left the whole grid embedded —
// the observer entry handler now caps the live set at MAX_LIVE_PREVIEWS,
// LRU-destroying the oldest frame beyond it.
test('law 7: every created preview iframe is unfocusable (tabindex -1)', () => {
  // Dynamic fallback: the attribute ships in the card template itself…
  assert.match(
    GALLERY_SRC,
    /<iframe data-src="[^"]*" tabindex="-1"/,
    'the dynamic card template mints a focusable preview iframe again',
  );
  // …and loadIframe forces it as a backstop before the src lands.
  assert.match(
    GALLERY_SRC,
    /function loadIframe\(iframe\) \{[\s\S]*?iframe\.setAttribute\('tabindex', '-1'\);[\s\S]*?iframe\.src = src;/,
    'loadIframe no longer pins tabindex="-1" before loading the frame',
  );

  // Static path: run the real enhancement and inspect the created nodes.
  const slugs = FEATURED.concat(
    Array.from({ length: 18 }, (_, i) => `zz-kit-${String(i).padStart(2, '0')}`),
  );
  const kits = slugs.map(kit);
  const items = slugs.map((slug) => {
    const li = makeEl('li');
    li.setAttribute('data-slug', slug);
    li.setAttribute('data-built', '1');
    const card = makeEl('a', 'variant-card');
    card.setAttribute('href', `./${slug}/`);
    card.setAttribute('title', slug);
    card.appendChild(makeEl('div', 'preview-container'));
    li.appendChild(card);
    return li;
  });
  const dom = fakeDom({ subtitleText: 'INSTRUCTION', staticChildren: items });
  dom.window.__PHLIX_KITS__ = kits;
  vm.runInNewContext(GALLERY_SRC, dom.ctx, { filename: 'gallery.js' });

  const cards = items.map((li) => li.querySelector('a.variant-card'));
  const previewObserver = dom.observers.find((o) => o.observed.includes(cards[0]));
  assert.ok(previewObserver, 'the static preview observer never observed the shipped cards');

  const capMatch = /const MAX_LIVE_PREVIEWS = (\d+);/.exec(GALLERY_SRC);
  assert.ok(capMatch, 'gallery.js no longer declares the live-preview cap MAX_LIVE_PREVIEWS');
  const CAP = Number(capMatch[1]);

  const liveFrames = () =>
    dom.created.filter(
      (e) => e.tagName === 'IFRAME' && e.parentNode && e.attrs.src !== 'about:blank',
    );

  let maxLive = 0;
  for (const card of cards) {
    previewObserver.callback([{ target: card, isIntersecting: true }], previewObserver);
    maxLive = Math.max(maxLive, liveFrames().length);
  }
  assert.ok(
    maxLive <= CAP,
    `a full scroll sweep peaked at ${maxLive} live preview documents — the cap is ${CAP}`,
  );
  assert.equal(liveFrames().length, CAP, 'the live set did not settle at the cap after the sweep');
  const iframes = dom.created.filter((e) => e.tagName === 'IFRAME');
  assert.ok(
    iframes.length > CAP,
    'the sweep never created more frames than the cap — eviction was not exercised',
  );
  for (const f of iframes) {
    assert.equal(
      f.attrs.tabindex,
      '-1',
      'a created preview iframe is a tab stop (no tabindex="-1" at creation)',
    );
  }

  // Exit destroys the frame; re-entry re-creates it (bounded, not frozen).
  const oldest = liveFrames()[0];
  const exited = cards.find((c) => c.querySelector('iframe') === oldest);
  previewObserver.callback([{ target: exited, isIntersecting: false }], previewObserver);
  assert.equal(oldest.parentNode, null, 'an exited card kept its embedded document live');
  assert.equal(liveFrames().length, CAP - 1, 'the exit did not drop the frame from the live set');
  previewObserver.callback([{ target: exited, isIntersecting: true }], previewObserver);
  const reborn = exited.querySelector('iframe');
  assert.ok(reborn && reborn !== oldest, 're-entering the viewport did not re-create the preview');
  assert.equal(reborn.attrs.tabindex, '-1', 'the re-created frame is a tab stop again');
  assert.ok(liveFrames().length <= CAP, 'the re-created frame pushed the live set past the cap');
});
