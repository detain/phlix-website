// safe-storage-gate.test.mjs — teeth for the website-011 guarded-storage rule
// (step phlix-website::S-web-010).
//
// Private-browsing and storage-disabled engines throw a SecurityError on the
// `localStorage`/`sessionStorage` access itself, so one bare
// `localStorage.getItem(...)` at module top level kills every subsequent
// wiring in the file. The finding measured 38 shipped files with such calls
// (worst instance `sites/midnight-jazz/js/main.js:16,20`, also :158/:355);
// the cure is the in-house `sites/abstract-canvas/js/main.js` `safeStore()`
// idiom. tools/safe-storage.mjs is the SSOT scanner; this file pins that it
// (a) CONVICTS every planted miss shape, (b) acquits every legitimate guard,
// (c) is SILENT on the entire real corpus, (d) bites through
// `selfcheck --site`, and (e) the acceptance contract holds: a patched kit's
// main.js runs to completion under a localStorage that throws.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  readFileSync,
  readdirSync,
  existsSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { safeStorageIssues } from '../tools/safe-storage.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITES = join(ROOT, 'sites');
const SELFCHECK = join(ROOT, 'tools', 'selfcheck.mjs');
const tempRoots = [];
test.after(() => {
  for (const r of tempRoots) rmSync(r, { recursive: true, force: true });
});

/* ── 1. synthetic plants: the scanner must convict every real miss ─────── */

test('convicts a bare top-level localStorage.getItem', () => {
  const src = `
    (function () {
      'use strict';
      var dismissed = localStorage.getItem('mascot-dismissed');
    })();
  `;
  const issues = safeStorageIssues(src);
  assert.equal(issues.length, 1, 'one call, one issue');
  assert.match(issues[0].kind, /localStorage\.getItem/);
});

test('convicts a bare top-level setItem, and the window. prefix spelling', () => {
  const src = `
    localStorage.setItem('a', '1');
    window.localStorage.setItem('b', '2');
  `;
  assert.equal(safeStorageIssues(src).length, 2);
});

test('convicts sessionStorage.getItem/setItem with the same teeth', () => {
  const src = `
    var seen = sessionStorage.getItem('seen');
    sessionStorage.setItem('seen', '1');
  `;
  const issues = safeStorageIssues(src);
  assert.equal(issues.length, 2);
  assert.match(issues[0].kind, /sessionStorage\.getItem/);
  assert.match(issues[1].kind, /sessionStorage\.setItem/);
});

test('convicts a call inside a function that is not inside a try', () => {
  // The throw only moves to the call site — kit init functions run from top
  // level, so a wrapped-but-unguarded call is the same defect.
  const src = `
    function load() {
      return localStorage.getItem('x');
    }
    load();
  `;
  assert.equal(safeStorageIssues(src).length, 1);
});

test('convicts a call sitting in an object literal at top level (midnight-jazz shape)', () => {
  const src = `
    const state = {
      mascotDismissed: localStorage.getItem('miles-dismissed') === 'true',
      calmMode: localStorage.getItem('intensity-calm') === 'true',
    };
  `;
  assert.equal(safeStorageIssues(src).length, 2);
});

/* ── 2. acquittals: every legitimate guarded shape stays silent ────────── */

test('acquits the safeStore() idiom (abstract-canvas model)', () => {
  const src = readFileSync(join(SITES, 'abstract-canvas', 'js', 'main.js'), 'utf8');
  assert.deepEqual(safeStorageIssues(src), [], 'the model file itself must be clean');
});

test('acquits a planted safeStore adoption: helper calls sit in try, use sites do not', () => {
  const src = `
    (function () {
      'use strict';
      function safeStore(which) {
        return {
          get: function (k) {
            try {
              return window[which].getItem(k);
            } catch {
              return null;
            }
          },
          set: function (k, v) {
            try {
              window[which].setItem(k, v);
            } catch {
              /* not persisted */
            }
          },
        };
      }
      var store = safeStore('localStorage');
      var v = store.get('k');
      store.set('k', '1');
    })();
  `;
  assert.equal(safeStorageIssues(src).length, 0);
});

test('acquits hand-wrapped try/catch calls', () => {
  const src = `
    var v;
    try {
      v = localStorage.getItem('k');
    } catch (e) {
      v = null;
    }
  `;
  assert.equal(safeStorageIssues(src).length, 0);
});

test('is silent on prose and string mentions of the API', () => {
  const src = `
    /* historically: localStorage.getItem('k') killed this file (website-011) */
    var msg = 'localStorage.setItem is not allowed here';
    // localStorage.getItem in a line comment
  `;
  assert.equal(safeStorageIssues(src).length, 0);
});

test('a brace inside a string cannot desync the try-depth tracker', () => {
  // If `{` in the string opened a phantom block, the later call would look
  // "inside" it — but only if the rule mistook any block for a try. The real
  // desync risk is a `{`/`}` pair inside a string around a try; pin it.
  const src = `
    var s = '}{';
    var v;
    try {
      v = localStorage.getItem('k');
    } catch {
      v = null;
    }
    var w = localStorage.getItem('other');
  `;
  const issues = safeStorageIssues(src);
  assert.equal(issues.length, 1, 'only the post-try call is convicted');
  assert.match(issues[0].kind, /getItem/);
});

/* ── 3. corpus sweep: the real shipped tree must be fully clean ────────── */

test('the whole sites/**/js corpus reports zero safeStorageIssues', () => {
  const problems = [];
  let files = 0;
  for (const slug of readdirSync(SITES)) {
    const jsDir = join(SITES, slug, 'js');
    if (!existsSync(jsDir)) continue;
    for (const f of readdirSync(jsDir).filter((x) => x.endsWith('.js'))) {
      files += 1;
      for (const issue of safeStorageIssues(readFileSync(join(jsDir, f), 'utf8'))) {
        problems.push(`sites/${slug}/js/${f}:${issue.line} ${issue.kind}`);
      }
    }
  }
  assert.ok(files >= 130, `sweep must see the whole corpus (saw ${files})`);
  assert.deepEqual(problems, [], `unguarded storage access:\n  ${problems.join('\n  ')}`);
});

test('the shared root gallery.js is clean too', () => {
  const src = readFileSync(join(ROOT, 'shared', 'assets', 'js', 'gallery.js'), 'utf8');
  assert.equal(safeStorageIssues(src).length, 0);
});

/* ── 4. selfcheck integration: the rule bites through the CLI ──────────── */

test('selfcheck --site FAILS (exit nonzero) on a planted bare call and names it', () => {
  // Throwaway estate in the dangling-var-gate shape: real tools/ + a
  // night-hawk copy with a bare localStorage.getItem punched into main.js.
  const root = mkdtempSync(join(tmpdir(), 'phlix-safestore-cli-'));
  tempRoots.push(root);
  // selfcheck.mjs imports 'glob'; resolution walks up from the COPY's path,
  // so the fixture needs a node_modules of its own.
  symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
  cpSync(join(ROOT, 'tools'), join(root, 'tools'), { recursive: true });
  mkdirSync(join(root, 'sites'), { recursive: true });
  cpSync(join(SITES, 'night-hawk'), join(root, 'sites', 'night-hawk'), { recursive: true });
  mkdirSync(join(root, 'brand-kits'), { recursive: true });
  cpSync(join(ROOT, 'brand-kits', 'night-hawk.js'), join(root, 'brand-kits', 'night-hawk.js'));
  mkdirSync(join(root, 'shared'), { recursive: true });
  cpSync(join(ROOT, 'shared', 'content.json'), join(root, 'shared', 'content.json'));

  const mainPath = join(root, 'sites', 'night-hawk', 'js', 'main.js');
  const src = readFileSync(mainPath, 'utf8');
  writeFileSync(
    mainPath,
    src.replace(
      "'use strict';",
      "'use strict';\n  var planted = localStorage.getItem('phlix-planted');",
    ),
  );

  let code = 0;
  let out;
  try {
    out = execFileSync(
      process.execPath,
      [join(root, 'tools', 'selfcheck.mjs'), '--site', 'night-hawk'],
      {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
  } catch (err) {
    code = err.status ?? 1;
    out = String(err.stdout ?? '') + String(err.stderr ?? '');
  }
  assert.notEqual(code, 0, 'selfcheck must FAIL a site with a bare storage call, not warn');
  assert.match(out, /localStorage\.getItem/);
  assert.match(out, /safeStore/);
});

/* ── 5. acceptance contract: throwing storage no longer kills the wiring ─ */

function makeEl() {
  const style = {
    setProperty() {},
    removeProperty() {
      return '';
    },
    getPropertyValue() {
      return '';
    },
  };
  return {
    style,
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() {
        return false;
      },
    },
    setAttribute() {},
    getAttribute() {
      return null;
    },
    removeAttribute() {},
    hasAttribute() {
      return false;
    },
    addEventListener() {},
    removeEventListener() {},
    appendChild(c) {
      return c;
    },
    removeChild(c) {
      return c;
    },
    insertBefore(c) {
      return c;
    },
    contains() {
      return false;
    },
    focus() {},
    blur() {},
    click() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    insertAdjacentHTML() {},
    textContent: '',
    innerHTML: '',
    children: [],
    dataset: {},
    attributes: [],
    getBoundingClientRect: () => ({
      top: 0,
      left: 0,
      width: 100,
      height: 100,
      bottom: 100,
      right: 100,
    }),
    scrollIntoView() {},
    closest() {
      return null;
    },
    remove() {},
    dispatchEvent() {
      return true;
    },
    offsetTop: 0,
    offsetHeight: 100,
    scrollHeight: 100,
    clientHeight: 100,
    scrollTop: 0,
  };
}

function storageThatThrows(name) {
  return new Proxy(
    {},
    {
      get(_t, p) {
        if (
          p === 'getItem' ||
          p === 'setItem' ||
          p === 'removeItem' ||
          p === 'key' ||
          p === 'clear' ||
          p === 'length'
        ) {
          throw new DOMException(`${name} access denied`, 'SecurityError');
        }
        return undefined;
      },
    },
  );
}

function runWithThrowingStorage(slug) {
  const src = readFileSync(join(SITES, slug, 'js', 'main.js'), 'utf8');
  const doc = {
    documentElement: makeEl(),
    body: makeEl(),
    head: makeEl(),
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    getElementsByClassName: () => [],
    addEventListener() {},
    removeEventListener() {},
    createElement: () => makeEl(),
    createDocumentFragment: () => makeEl(),
    createTextNode: (t) => ({ textContent: t }),
    readyState: 'complete',
    visibilityState: 'visible',
    title: '',
    cookie: '',
    activeElement: null,
  };
  class IO {
    constructor() {}
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  class MO {
    constructor() {}
    observe() {}
    disconnect() {}
  }
  class RO {
    constructor() {}
    observe() {}
    disconnect() {}
  }
  // Kits schedule reveal loops and tip timers that never stop; unref each
  // handle so the harness cannot hold the test process open after the sync
  // wiring completes.
  const handles = [];
  const timer =
    (spawn) =>
    (fn, ms, ...a) => {
      const h = spawn(fn, ms, ...a);
      if (h && typeof h.unref === 'function') {
        h.unref();
        handles.push(h);
      }
      return h;
    };
  const setTimeoutU = timer(setTimeout);
  const setIntervalU = timer(setInterval);
  const win = {
    document: doc,
    location: {
      pathname: `/${slug}/index.html`,
      href: `https://example.test/${slug}/`,
      search: '',
      hash: '',
      origin: 'https://example.test',
      assign() {},
      replace() {},
    },
    localStorage: storageThatThrows('localStorage'),
    sessionStorage: storageThatThrows('sessionStorage'),
    matchMedia: () => ({
      matches: false,
      media: '',
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent() {
        return true;
      },
    }),
    addEventListener() {},
    removeEventListener() {},
    setTimeout: setTimeoutU,
    clearTimeout,
    setInterval: setIntervalU,
    clearInterval,
    requestAnimationFrame: (f) => setTimeoutU(() => f(1), 0),
    cancelAnimationFrame: clearTimeout,
    innerWidth: 1280,
    innerHeight: 800,
    scrollY: 0,
    scrollTo() {},
    navigator: {
      userAgent: 'node',
      clipboard: { writeText: () => Promise.resolve() },
      maxTouchPoints: 0,
      language: 'en-US',
      platform: 'node',
    },
    history: { pushState() {}, replaceState() {}, scrollRestoration: '' },
    getComputedStyle: () => ({ getPropertyValue: () => '', setProperty() {} }),
    DOMException,
    IntersectionObserver: IO,
    MutationObserver: MO,
    ResizeObserver: RO,
    Image: function () {
      return makeEl();
    },
    performance: { now: () => 0 },
    screen: { width: 1280, height: 800 },
    devicePixelRatio: 1,
  };
  const ctx = vm.createContext({
    window: win,
    document: doc,
    localStorage: win.localStorage,
    sessionStorage: win.sessionStorage,
    navigator: win.navigator,
    location: win.location,
    history: win.history,
    matchMedia: win.matchMedia,
    addEventListener: win.addEventListener,
    removeEventListener: win.removeEventListener,
    setTimeout: setTimeoutU,
    clearTimeout,
    setInterval: setIntervalU,
    clearInterval,
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame,
    getComputedStyle: win.getComputedStyle,
    DOMException,
    IntersectionObserver: IO,
    MutationObserver: MO,
    ResizeObserver: RO,
    console,
    Image: win.Image,
    performance: win.performance,
    screen: win.screen,
    devicePixelRatio: 1,
    innerWidth: 1280,
    innerHeight: 800,
    scrollY: 0,
    scrollTo() {},
  });
  ctx.globalThis = ctx;
  try {
    vm.runInContext(src, ctx, { timeout: 2000 });
  } finally {
    for (const h of handles) {
      clearTimeout(h);
      clearInterval(h);
    }
  }
}

test('the worst measured instance (midnight-jazz) completes its wiring under a throwing localStorage', () => {
  // Pre-fix, `localStorage.getItem` inside the STATE literal at :16 threw and
  // the whole IIFE died. Now safeStore swallows it and the file runs.
  assert.doesNotThrow(() => runWithThrowingStorage('midnight-jazz'));
});

test('every patched kit still completes under a throwing localStorage (no SecurityError leak)', () => {
  // Corpus-wide leg of the acceptance: a storage throw may not escape any
  // shipped main.js. Stub-shape deaths unrelated to storage are the DOM
  // harness's business, not this law — but a SecurityError is exactly this
  // law's business, so any leak fails.
  const leaks = [];
  for (const slug of readdirSync(SITES)) {
    const main = join(SITES, slug, 'js', 'main.js');
    if (!existsSync(main)) continue;
    if (!/localStorage|sessionStorage/.test(readFileSync(main, 'utf8'))) continue;
    try {
      runWithThrowingStorage(slug);
    } catch (e) {
      if (e instanceof DOMException || /SecurityError|access denied/.test(String(e))) {
        leaks.push(`${slug}: ${String(e).slice(0, 140)}`);
      }
    }
  }
  assert.deepEqual(leaks, [], `storage throws escaped the file scope:\n  ${leaks.join('\n  ')}`);
});
