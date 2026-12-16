// Markdown-Editor – GPL-3.0 (see LICENSE)
// Behavior tests for the scroll-sync in js/preview.js (blockwise mapping,
// proportional fallback, sync-lock). The preview children are built from the
// real collectBlocks() output, so the sync map is tested against the real
// parser, not hand-picked values.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const { parse, collectBlocks } = require('../js/markdown.js');

// ---------- DOM stubs ----------
let rafCb = null; // capture rAF callbacks; tests flush them synchronously

// Collect window listeners so tests can fire resize (the only path that
// rebuilds the sync map without an editor content change).
const winListeners = {};
global.window = {
  mermaid: null,
  matchMedia: () => ({ matches: false }),
  addEventListener: (t, fn) => { (winListeners[t] ||= []).push(fn); },
};
global.document = {
  getElementById: () => null, // btn-paper absent -> no paper cycling in tests
  createElement: () => ({ className: '', innerHTML: '', appendChild: () => {}, remove: () => {}, children: [] }),
  body: { dataset: { view: 'split' } },
};
global.getComputedStyle = () => ({ paddingTop: '0', paddingBottom: '0', marginTop: '0', marginBottom: '0' });
global.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
// Capture console.warn: preview.js logs block-count mismatches here.
const warnCalls = [];
global.console = Object.assign({}, console, { warn: (...args) => warnCalls.push(args.map(String).join(' ')) });
global.Markdown = { parse, collectBlocks };
global.MDConfig = { A4_HEIGHT_MM: 297, PX_PER_MM: 3.78, RENDER_DEBOUNCE_MS: 150 };

// Load the module once (it defines window.PreviewModule via eval).
eval(fs.readFileSync(path.join(__dirname, '..', 'js', 'preview.js'), 'utf8'));

const flush = () => new Promise((r) => setTimeout(r, 0));
const fireRaf = () => { const cb = rafCb; rafCb = null; if (cb) cb(); };

// ---------- Helpers ----------
// Panes with a fixed viewport (scrollHeight 1000, clientHeight 400).
// Setting innerHTML rebuilds children from the top-level HTML split, like a
// real DOM (parse() emits one element per top-level block, joined by \n).
// Children get stacked tops (block i -> top = i * step) to imitate layout.
function makePane(step) {
  const pane = {
    scrollTop: 0, scrollHeight: 1000, clientHeight: 400, children: [],
    classList: { toggle: () => {} }, querySelectorAll: () => [],
    getBoundingClientRect: () => ({ top: 0 }), addEventListener: () => {},
  };
  Object.defineProperty(pane, 'innerHTML', {
    set(v) {
      this._html = v;
      this.children = v.split('\n').filter((p) => p.trim()).map((p, i) => ({
        offsetHeight: step, getBoundingClientRect: () => ({ top: i * step }),
      }));
    },
    get() { return this._html; },
  });
  return pane;
}

// Build a ctx: preview children sit at fixed tops (block i -> top = i * step).
// Scroll listeners are captured so tests can dispatch real 'scroll' events.
function setup(md, opts = {}) {
  const step = opts.step ?? 100;
  const scrollFns = [];
  const editor = { value: md, scrollTop: 0, scrollHeight: 1000, clientHeight: 400, addEventListener: (t, fn) => { if (t === 'scroll') scrollFns.push(fn); } };
  const preview = makePane(step);
  const ranges = collectBlocks(md);
  preview.children = ranges.map((r, i) => {
    const top = i * step;
    return { offsetHeight: step, getBoundingClientRect: () => ({ top }) };
  });
  const ctx = { editor, preview };
  global.window.PreviewModule.init(ctx);
  editor._scrollListeners = scrollFns;
  return { editor, preview, ctx };
}

// Dispatch a scroll event on the editor and run the pending rAF callback.
function scrollEditor(editor, top) {
  editor.scrollTop = top;
  editor._scrollListeners.forEach((fn) => fn());
  fireRaf();
}

// Fire a window event (resize) and run the pending rAF callback.
function fireWindow(type) {
  (winListeners[type] || []).forEach((fn) => fn());
  fireRaf();
}

// ---------- Tests ----------

test('sync: editor scroll maps blockwise onto preview (1:1 blocks)', async () => {
  // 3 blocks at lines 0, 2, 4; preview tops 0, 100, 200; editor max 600.
  const md = '# Titel\n\nText.\n\n## Sub';
  const { editor, preview } = setup(md);
  await flush();
  scrollEditor(editor, 500); // pos = 500/600*4 = 3.33 -> block line 2, frac 0.67
  assert.strictEqual(preview.scrollTop, 167);
});

test('sync: content change rebuilds the map and stays aligned', async () => {
  const md = '# Titel\n\nText.\n\n## Sub';
  const { editor, preview, ctx } = setup(md);
  await flush();
  preview.scrollTop = 0;
  editor.value = '# Titel\n\nText.\n\n## Sub\n\nNeuer Absatz'; // 4 blocks, lines 0,2,4,6
  editor.scrollTop = 500; // pos = 500/600*6 = 5 -> block line 4, frac 0.5
  ctx.render();           // rebuilds children from the new HTML
  await flush();
  assert.strictEqual(preview.scrollTop, 250);
});

test('sync: proportional fallback + visible warning when block counts diverge', async () => {
  const md = '# Titel\n\nText.';
  const { editor, preview } = setup(md);
  await flush();
  preview.children.pop();  // break the 1:1 invariant (kids=1, source=2)
  warnCalls.length = 0;
  editor.scrollTop = 500;
  fireWindow('resize');    // rebuilds the map -> mismatch detected
  // Proportional fallback: 500/600 * 600 = 500.
  assert.strictEqual(preview.scrollTop, 500);
  assert.ok(warnCalls.some((w) => w.includes('block count mismatch')), 'mismatch must be visible in normal mode');
});

test('sync: sync-lock freezes a second scroll echo until the lock clears', async () => {
  const md = '# Titel\n\nText.\n\n## Sub';
  const { editor, preview } = setup(md);
  await flush();
  // First scroll: preview moves to blockwise target 167 and arms the lock.
  scrollEditor(editor, 500);
  assert.strictEqual(preview.scrollTop, 167);
  // Immediate second scroll (lock still armed): ignored, preview must not move.
  scrollEditor(editor, 0);
  assert.strictEqual(preview.scrollTop, 167);
  // After the lock clears (setTimeout 0), a real scroll works again.
  await flush();
  scrollEditor(editor, 500);
  assert.strictEqual(preview.scrollTop, 167);
});