// Minimal DOM stand-in to run the page's own scripts (index.html + js/*.js) in node. Used by tests/app.js.
// It is NOT a browser: no layout, no real canvas (a canvas reads back a fixed synthetic picture), no workers,
// no network. Enough to follow the control flow of js/app.js: form values, events with bubbling, dialogs,
// storage, images that "load" with a size you set, downloads collected in env.downloads.
//   const env = boot(repoFolder, { preset: { storageKey: value }, storage: 'blocked' | 'full', hash, location, fetch, clipboard });
// Every boot() starts the page afresh (its scripts run again on an empty globalThis.CL).
'use strict';
const fs = require('fs'), path = require('path');

// One page at a time: timers of the page before (debounces, a run of the optimization) must not fire into the
// next one, which shares the globals. Every timer set since the last boot() is cleared by the next.
const pending = new Set(), realSet = setTimeout, realClear = clearTimeout;
globalThis.setTimeout = function (fn, ms) { const a = Array.prototype.slice.call(arguments, 2); const id = realSet(function () { pending.delete(id); fn.apply(null, a); }, ms); pending.add(id); return id; };
globalThis.clearTimeout = function (id) { pending.delete(id); realClear(id); };

function boot(repo, opts) {
  opts = opts || {};
  pending.forEach(function (id) { realClear(id); }); pending.clear();
  const env = { downloads: [], images: [], imgAuto: true, imgSize: { w: 3000, h: 2000 }, winLs: {}, docLs: {}, scriptFail: !!opts.scriptFail };

  // ---------- nodes ----------
  class El {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.attrs = {}; this.nodes = []; this.parentElement = null; this._ls = {}; this.style = {}; this._checked = undefined; this._value = undefined; this._sel = undefined; }
    // tree
    get children() { return this.nodes.filter(function (n) { return n instanceof El; }); }
    get firstChild() { return this.nodes[0] || null; }
    get nextElementSibling() { const p = this.parentElement; if (!p) return null; const c = p.children, i = c.indexOf(this); return c[i + 1] || null; }
    appendChild(n) { if (n instanceof El) { if (n.parentElement) n.remove(); n.parentElement = this; } this.nodes.push(n); if (n instanceof El && n.tagName === 'SCRIPT' && env.onScript) env.onScript(n); return n; }
    insertBefore(n, ref) { if (n instanceof El) { if (n.parentElement) n.remove(); n.parentElement = this; } const i = ref ? this.nodes.indexOf(ref) : -1; if (i < 0) this.nodes.push(n); else this.nodes.splice(i, 0, n); return n; }
    remove() { const p = this.parentElement; if (p) { p.nodes.splice(p.nodes.indexOf(this), 1); this.parentElement = null; } }
    get textContent() { return this.nodes.map(function (n) { return n instanceof El ? n.textContent : n.text; }).join(''); }
    set textContent(s) { this.nodes.forEach(function (n) { if (n instanceof El) n.parentElement = null; }); this.nodes = []; if (this.tagName === 'SELECT') this._sel = undefined; s = String(s); if (s) this.nodes.push({ text: s }); }
    get innerHTML() { return this._html || ''; }
    set innerHTML(s) { this.textContent = ''; this._html = String(s); if (s) this.nodes.push({ text: String(s).replace(/<[^>]*>/g, ' ') }); }
    // attributes
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    removeAttribute(k) { delete this.attrs[k]; }
    get id() { return this.attrs.id || ''; } set id(v) { this.attrs.id = String(v); }
    get className() { return this.attrs.class || ''; } set className(v) { this.attrs.class = String(v); }
    get hidden() { return 'hidden' in this.attrs; } set hidden(v) { if (v) this.attrs.hidden = ''; else delete this.attrs.hidden; }
    get disabled() { return 'disabled' in this.attrs; } set disabled(v) { if (v) this.attrs.disabled = ''; else delete this.attrs.disabled; }
    get open() { return 'open' in this.attrs; } set open(v) { if (v) this.attrs.open = ''; else delete this.attrs.open; }
    get type() { return this.attrs.type || (this.tagName === 'INPUT' ? 'text' : this.tagName === 'SELECT' ? 'select-one' : this.tagName === 'BUTTON' ? 'submit' : ''); } set type(v) { this.attrs.type = String(v); }
    get min() { return this.attrs.min || ''; } set min(v) { this.attrs.min = String(v); }
    get max() { return this.attrs.max || ''; } set max(v) { this.attrs.max = String(v); }
    get title() { return this.attrs.title || ''; } set title(v) { this.attrs.title = String(v); }
    get dataset() { const a = this.attrs; return new Proxy({}, { get: function (t, k) { return a['data-' + String(k)]; }, set: function (t, k, v) { a['data-' + String(k)] = String(v); return true; } }); }
    get classList() {
      const el = this, list = function () { return (el.attrs.class || '').split(/\s+/).filter(Boolean); }, put = function (l) { el.attrs.class = l.join(' '); };
      return {
        contains: function (c) { return list().indexOf(c) >= 0; },
        add: function (c) { const l = list(); if (l.indexOf(c) < 0) { l.push(c); put(l); } },
        remove: function (c) { put(list().filter(function (x) { return x !== c; })); },
        toggle: function (c, on) { const has = list().indexOf(c) >= 0; if (on === undefined) on = !has; if (on && !has) this.add(c); if (!on && has) this.remove(c); return on; },
      };
    }
    // form state
    get options() { const out = []; (function walk(n) { n.children.forEach(function (c) { if (c.tagName === 'OPTION') out.push(c); else walk(c); }); })(this); return out; }
    get checked() { return this._checked === undefined ? 'checked' in this.attrs : this._checked; } set checked(v) { this._checked = !!v; }
    get value() {
      if (this.tagName === 'OPTION') return 'value' in this.attrs ? this.attrs.value : this.textContent;
      if (this.tagName === 'SELECT') {
        const o = this.options;
        if (this._sel === null) return '';
        if (this._sel && o.indexOf(this._sel) >= 0) return this._sel.value;
        return o.length ? o[0].value : '';
      }
      if (this.tagName === 'INPUT') {
        const t = this.type;
        if (t === 'checkbox') return 'value' in this.attrs ? this.attrs.value : 'on';
        if (this._value === undefined) {
          if (t === 'range') return this._range(this.attrs.value);
          if (t === 'color') return this._color(this.attrs.value);
          return this.attrs.value || '';
        }
        return this._value;
      }
      return this._value === undefined ? '' : this._value;
    }
    set value(v) {
      if (this.tagName === 'OPTION') { this.attrs.value = String(v); return; }
      if (this.tagName === 'SELECT') { const s = String(v), hit = this.options.filter(function (o) { return o.value === s; })[0]; this._sel = hit || null; return; }
      if (this.tagName === 'INPUT') {
        const t = this.type, s = String(v);
        if (t === 'checkbox') { this.attrs.value = s; return; }
        if (t === 'number') { this._value = /^-?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s.trim()) ? s.trim() : ''; return; }
        if (t === 'range') { this._value = this._range(s); return; }
        if (t === 'color') { this._value = this._color(s); return; }
        if (t === 'file') { this._value = ''; return; }
        this._value = s; return;
      }
      this._value = String(v);
    }
    _range(s) {
      const lo = parseFloat(this.attrs.min || '0'), hi = parseFloat(this.attrs.max || '100'), st = parseFloat(this.attrs.step || '1');
      let n = parseFloat(s); if (!isFinite(n)) n = (lo + hi) / 2;
      n = Math.max(lo, Math.min(hi, n));
      if (isFinite(st) && st > 0) n = lo + Math.round((n - lo) / st) * st;
      return String(Math.round(n * 1e6) / 1e6);
    }
    _color(s) { return /^#[0-9a-fA-F]{6}$/.test(String(s || '')) ? String(s).toLowerCase() : '#000000'; }
    // events
    addEventListener(type, fn) { (this._ls[type] = this._ls[type] || []).push(fn); }
    dispatchEvent(ev) {
      let stop = false;
      const mine = !(typeof Event !== 'undefined' && ev instanceof Event);
      if (mine) { if (!ev.target) ev.target = this; ev.stopPropagation = function () { stop = true; }; if (!ev.preventDefault) ev.preventDefault = function () {}; }
      let n = this;
      while (n && !stop) { (n._ls[ev.type] || []).slice().forEach(function (fn) { fn.call(n, ev); }); if (!ev.bubbles) return true; n = n.parentElement; }
      if (!stop && ev.bubbles) (env.docLs[ev.type] || []).slice().forEach(function (fn) { fn(ev); });
      return true;
    }
    click() {
      if (this.disabled) return;
      if (this.tagName === 'A' && this.download) { const d = { name: this.download, href: this.href, blob: env.blobs[this.href] || null }; env.downloads.push(d); return; }
      this.dispatchEvent({ type: 'click', bubbles: true, clientX: 0, clientY: 0 });
    }
    select() {} focus() { if (!this.disabled) document.activeElement = this; } blur() {} scrollIntoView() {} setPointerCapture() {} releasePointerCapture() {}
    getClientRects() { let n = this; while (n) { if (n.hidden) return []; n = n.parentElement; } return [{}]; }
    contains(el) { while (el) { if (el === this) return true; el = el.parentElement; } return false; }
    get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === top; }
    closest(sel) { const c = parseCompound(sel); let n = this; while (n && n !== top) { if (matches(n, c)) return n; n = n.parentElement; } return null; }
    get href() { return this._href === undefined ? (this.attrs.href || '') : this._href; } set href(v) { this._href = String(v); }
    get download() { return this.attrs.download || ''; } set download(v) { this.attrs.download = String(v); }
    get src() { return this.attrs.src || ''; } set src(v) { this.attrs.src = String(v); }
    get clientWidth() { return 600; } get clientHeight() { return 400; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 600, height: 400 }; }
    // dialog
    showModal() { this.open = true; } close() { this.open = false; }
    // canvas
    getContext() { if (!this._ctx) this._ctx = ctx2d(this); return this._ctx; }
    toBlob(cb, type) { const b = new Blob(['fake'], { type: type || 'image/png' }); setTimeout(function () { cb(b); }, 0); }
    // queries
    querySelectorAll(sel) { return query(this, sel); }
    querySelector(sel) { return query(this, sel)[0] || null; }
  }

  function ctx2d(cv) {
    const real = {
      canvas: cv,
      getImageData: function (x, y, w, h) {
        const d = new Uint8ClampedArray(w * h * 4);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (j * w + i) * 4; d[o] = 255 * i / w; d[o + 1] = 255 * j / h; d[o + 2] = ((i >> 3) + (j >> 3)) % 2 ? 200 : 40; d[o + 3] = 255; }
        return { data: d, width: w, height: h };
      },
      createImageData: function (w, h) { return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }; },
      createLinearGradient: function () { return { addColorStop: function () {} }; },
    };
    return new Proxy(real, { get: function (t, k) { return k in t ? t[k] : function () {}; }, set: function (t, k, v) { t[k] = v; return true; } });
  }

  // ---------- selectors ----------
  function parseCompound(s) {
    const c = { tag: null, id: null, cls: [], attrs: [], checked: false };
    let m, rest = s;
    while (rest) {
      if ((m = /^[a-zA-Z][a-zA-Z0-9]*/.exec(rest))) c.tag = m[0].toUpperCase();
      else if ((m = /^#([\w-]+)/.exec(rest))) c.id = m[1];
      else if ((m = /^\.([\w-]+)/.exec(rest))) c.cls.push(m[1]);
      else if ((m = /^\[([\w-]+)(?:([*^$]?=)"?([^"\]]*)"?)?\]/.exec(rest))) c.attrs.push({ k: m[1], op: m[2] || '', v: m[3] });
      else if ((m = /^:checked/.exec(rest))) c.checked = true;
      else throw new Error('selector not supported: ' + s);
      rest = rest.slice(m[0].length);
    }
    return c;
  }
  function matches(el, c) {
    if (c.tag && el.tagName !== c.tag) return false;
    if (c.id && el.attrs.id !== c.id) return false;
    const cl = (el.attrs.class || '').split(/\s+/);
    if (!c.cls.every(function (x) { return cl.indexOf(x) >= 0; })) return false;
    if (c.checked && !el.checked) return false;
    return c.attrs.every(function (a) {
      if (!(a.k in el.attrs)) return false;
      const v = el.attrs[a.k];
      return a.op === '' ? true : a.op === '=' ? v === a.v : a.op === '*=' ? v.indexOf(a.v) >= 0 : a.op === '^=' ? v.indexOf(a.v) === 0 : v.slice(-a.v.length) === a.v;
    });
  }
  function query(rootEl, sel) {
    const chains = sel.split(',').map(function (s) { return s.trim().split(/\s+/).map(parseCompound); });
    const out = [];
    (function walk(n) {
      n.children.forEach(function (el) {
        const hit = chains.some(function (ch) {
          if (!matches(el, ch[ch.length - 1])) return false;
          let i = ch.length - 2, p = el.parentElement;
          while (i >= 0 && p) { if (matches(p, ch[i])) i--; p = p.parentElement; }
          return i < 0;
        });
        if (hit) out.push(el);
        walk(el);
      });
    })(rootEl);
    return out;
  }

  // ---------- parse index.html ----------
  const VOID = { INPUT: 1, META: 1, LINK: 1, BR: 1, IMG: 1, HR: 1 };
  const html = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');
  const top = new El('#root');
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z0-9]+)\s*>|<([a-zA-Z0-9]+)((?:\s+[^\s=>\/]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/gi;
  let cur = top, m;
  while ((m = re.exec(html))) {
    if (m[1]) { let n = cur; while (n && n.tagName !== m[1].toUpperCase()) n = n.parentElement; if (n && n.parentElement) cur = n.parentElement; }
    else if (m[2]) {
      const el = new El(m[2]); let a; const ra = /([^\s=>\/]+)(?:="([^"]*)")?/g;
      while ((a = ra.exec(m[3] || ''))) el.attrs[a[1]] = a[2] === undefined ? '' : a[2].replace(/&amp;/g, '&').replace(/&quot;/g, '"');
      el.parentElement = cur; cur.nodes.push(el);
      if (!VOID[el.tagName]) cur = el;
    } else if (m[4] !== undefined && m[4].trim()) cur.nodes.push({ text: m[4] });
  }
  const find = function (tag) { return query(top, tag)[0]; };
  const document = {
    documentElement: find('html'), head: find('head'), body: find('body'), title: '',
    getElementById: function (id) { let hit = null; (function walk(n) { n.children.some(function (el) { if (el.attrs.id === id) { hit = el; return true; } walk(el); return !!hit; }); })(top); return hit; },
    querySelectorAll: function (s) { return query(top, s); },
    querySelector: function (s) { return query(top, s)[0] || null; },
    createElement: function (tag) { return new El(tag); },
    createTextNode: function (s) { return { text: String(s) }; },
    activeElement: null,
    addEventListener: function (type, fn) { (env.docLs[type] = env.docLs[type] || []).push(fn); },
  };

  // ---------- globals ----------
  const store = {};
  const ls = opts.storage === 'blocked'
    ? { getItem: function () { throw new Error('SecurityError'); }, setItem: function () { throw new Error('SecurityError'); }, removeItem: function () { throw new Error('SecurityError'); } }
    : { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { if (opts.storage === 'full') throw new Error('QuotaExceededError'); store[k] = String(v); }, removeItem: function (k) { delete store[k]; }, key: function (i) { return Object.keys(store)[i] || null; }, get length() { return Object.keys(store).length; } };
  Object.keys(opts.preset || {}).forEach(function (k) { store[k] = opts.preset[k]; });
  env.store = store;
  class FakeImage {
    constructor() { this.naturalWidth = 0; this.naturalHeight = 0; this.width = 0; this.height = 0; }
    set src(u) { this._src = u; const s = env.imgSize; this._w = s.w; this._h = s.h; env.images.push(this); const im = this; if (env.imgAuto) setTimeout(function () { im.fire(); }, 0); }
    get src() { return this._src; }
    fire() { this.naturalWidth = this._w; this.naturalHeight = this._h; if (this.onload) this.onload(); }
  }
  class FakeReader { readAsText(f) { const r = this; f.text().then(function (t) { r.result = t; if (r.onload) r.onload(); }); } readAsArrayBuffer(f) { const r = this; f.arrayBuffer().then(function (b) { r.result = b; if (r.onload) r.onload(); }); } }
  const g = globalThis;
  g.window = g; g.document = document;
  Object.defineProperty(g, 'localStorage', { value: ls, configurable: true, writable: true });
  g.location = Object.assign({ protocol: 'file:', hostname: '', host: '', hash: opts.hash || '', reload: function () { env.reloads = (env.reloads || 0) + 1; } }, opts.location || {});
  g.confirm = function (q) { env.asked = q; return env.confirmAnswer !== false; };
  if (opts.fetch) g.fetch = opts.fetch; else delete g.fetch;
  env.clip = null;
  Object.defineProperty(g, 'navigator', { value: Object.assign({ language: opts.language || 'en' }, opts.clipboard ? { clipboard: { writeText: function (s) { env.clip = s; return Promise.resolve(); } } } : {}), configurable: true, writable: true });
  // what a download link points to: the Blob behind every object URL the page makes, so a test can read the file
  env.blobs = {};
  if (!URL.createObjectURL.patched) {
    const make = URL.createObjectURL;
    URL.createObjectURL = function (b) { const u = make.call(URL, b); (globalThis.__lithoEnv || env).blobs[u] = b; return u; };
    URL.createObjectURL.patched = true;
  }
  g.__lithoEnv = env;
  if (typeof g.File === 'undefined') g.File = require('buffer').File;
  if (typeof g.ImageData === 'undefined') g.ImageData = function (data, w, h) { this.data = data; this.width = w; this.height = h; };
  g.Image = FakeImage; g.FileReader = FakeReader;
  g.innerWidth = 1600; g.innerHeight = 1000;
  g.addEventListener = function (type, fn) { (env.winLs[type] = env.winLs[type] || []).push(fn); };
  env.fireWindow = function (type, extra) { (env.winLs[type] || []).slice().forEach(function (fn) { fn(Object.assign({ type: type }, extra || {})); }); };
  env.onScript = function (sc) {
    const src = String(sc.src || sc.attrs.src || '');
    setTimeout(function () {
      if (env.scriptFail) { if (sc.onerror) sc.onerror(); return; }
      try { require(path.join(repo, src.split('?')[0])); if (sc.onload) sc.onload(); } catch (e) { if (sc.onerror) sc.onerror(); }
    }, 0);
  };
  // the page's own scripts, in the order index.html names them
  const scripts = query(top, 'script[src]').map(function (s) { return s.attrs.src.split('?')[0]; });
  // a fresh page: the scripts run again, on an empty CL
  ['js', 'data'].forEach(function (dir) { Object.keys(require.cache).forEach(function (k) { if (k.indexOf(path.join(repo, dir) + path.sep) === 0) delete require.cache[k]; }); });
  delete g.CL;
  if (opts.before) opts.before(g);
  scripts.forEach(function (s) { require(path.join(repo, s)); });

  // ---------- what a user does ----------
  const $ = document.getElementById;
  env.$ = $; env.document = document; env.CL = g.CL; env.top = top;
  env.q = function (s) { return document.querySelector(s); };
  env.qa = function (s) { return document.querySelectorAll(s); };
  env.input = function (el, value) { if (typeof el === 'string') el = $(el) || document.querySelector(el); if (el.type === 'checkbox') el.checked = !!value; else el.value = value; el.dispatchEvent({ type: 'input', bubbles: true }); el.dispatchEvent({ type: 'change', bubbles: true }); };
  env.click = function (el) { if (typeof el === 'string') el = $(el) || document.querySelector(el); el.click(); };
  env.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  env.loadImage = function (name, w, h) { env.imgSize = { w: w, h: h }; const f = new File(['x'], name, { type: 'image/jpeg' }); const inp = $('file'); inp.files = [f]; inp.dispatchEvent({ type: 'change', bubbles: true, target: inp }); };
  env.val = function (p) { const el = document.querySelector('[data-p="' + p + '"]'); return el.type === 'checkbox' ? el.checked : el.value; };
  env.busy = function () { return !$('busy').hidden; };
  /** A download as text (the Blob behind the link). */
  env.fileText = function (d) { return d && d.blob ? d.blob.text() : Promise.resolve(null); };
  /** Hands a file to a file input, as choosing it in the dialog does. */
  env.choose = function (id, file) { const inp = $(id); inp.files = [file]; inp.dispatchEvent({ type: 'change', bubbles: true, target: inp }); };
  /** Waits until cond() holds (checked every 20 ms), at most maxMs. Returns whether it did. */
  env.until = async function (cond, maxMs) { const t0 = Date.now(); while (!cond()) { if (Date.now() - t0 > (maxMs || 10000)) return false; await env.sleep(20); } return true; };
  env.untilIdle = async function (maxMs) { const t0 = Date.now(); await env.sleep(900); while (env.busy() && Date.now() - t0 < (maxMs || 240000)) await env.sleep(100); await env.sleep(250); return Date.now() - t0; };
  return env;
}
module.exports = boot;
