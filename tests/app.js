// The page itself (index.html + js/app.js) in node:  node tests/app.js   (node tests/run.js runs it as well, as
// its last step and in the same process: the stand-in sets globals such as document, which nothing before it may see)
// js/app.js runs unchanged in the DOM stand-in tests/dom.js: no browser, no layout, no real canvas (every canvas
// reads back the same synthetic picture), no workers, no network. What is checked here is the flow of the page:
// what a click or an entry does to the fields, to what is stored and to what is computed.
// A single scenario:  node tests/app.js <name>   (the names are the keys of S below)
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
let boot = null; // tests/dom.js, loaded when the scenarios start (it replaces setTimeout for the whole process)
const repo = path.resolve(__dirname, '..');
let fails = 0, count = 0;
function ok(cond, msg) { count++; console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; }

const STORE = 'lithochroma.settings.v4', CARD = 'lithochroma.card.v2';
// Only the page booted last is alive: the pages share the globals (document, localStorage), so a scenario works
// with one page at a time and boots the next only when it is done with the one before.
// The scenarios run with "?sets=all": every set of the list and custom values, as the calculation from single
// filament values needs them. S.offered checks the page as visitors get it.
const page = function (opts) { const e = boot(repo, Object.assign({ location: { search: '?sets=all' } }, opts)); e.fireWindow('pageshow', {}); return e; };
const field = function (e, p) { return e.q('[data-p="' + p + '"]'); };
const set = function (e, p, value) { e.input(field(e, p), value); };
const stored = function (e) { return JSON.parse(e.store[STORE] || '{}'); };
const undoBtn = function (e, id) { return e.$(id).querySelector('button[data-undo]'); };
/** Short fingerprint of a solution: every layer count and the relief (rounded to a thousandth of a millimeter). */
const solHash = function (sol) {
  const h = crypto.createHash('sha256');
  sol.counts.forEach(function (c) { h.update(Buffer.from(Uint8Array.from(c))); });
  h.update(Buffer.from(Int32Array.from(sol.relief, function (x) { return Math.round(x * 1000); }).buffer));
  return h.digest('hex').slice(0, 16);
};
/** A color card library for the generic starting filaments (what a user who measured them would have stored). */
const LIB = { 'white|#ffffff|4': [0.43, 0.54, 0.84], 'cyan|#0086d6|7.2': [17.8, 7.7, 4.3], 'magenta|#ec008c|3.9': [0.46, 21.4, 8.7], 'yellow|#f4ee2a|6.2': [0.1, 0.3, 15] };

const S = {};

// ---------- the page as visitors get it: only sets with a stack table of their own ----------
S.offered = async function () {
  const e = page({ location: { search: '' } }), ready = Object.keys(e.CL.KIT_STACKS), kit = e.$('kit');
  const all = Array.prototype.slice.call(kit.options), opts = all.filter(function (o) { return !o.disabled; }).map(function (o) { return o.value; }), soon = all.filter(function (o) { return o.disabled; });
  const names = all.map(function (o) { return o.textContent.toLowerCase(); }), inOrder = function (v) { return v.every(function (x, i) { return !i || v[i - 1].localeCompare(x, 'en') <= 0; }); };
  ok(inOrder(names.slice(0, opts.length)) && inOrder(names.slice(opts.length)), 'Offered sets: listed by name, A to Z, the coming ones after the usable ones');
  ok(opts.slice().sort().join() === ready.slice().sort().join() && kit.value === opts[0] && opts[0] === 'bambu-pla-basic-cmyk', 'Offered sets: the sets with a stack table of their own can be chosen (' + opts.join(', ') + '), the first one is');
  ok(soon.length >= 3 && soon.every(function (o) { return !e.CL.KIT_STACKS[o.value] && o.value !== 'generic' && o.textContent.indexOf(e.CL.t('res.soon')) > 0; }), 'Offered sets: the other sets are listed grayed out as coming soon (' + soon.length + ')');
  ok(['white', 'cyan', 'magenta', 'yellow'].every(function (r) { return e.CL.FILAMENTS.some(function (f) { return f.kit === ready[0] && f.id === e.val(r + '_db'); }); }),
    'Offered sets: the four filaments are those of the chosen set');
  ok(e.document.body.classList.contains('table-set') && e.val('autolevel') === false, 'Offered sets: nothing to optimize, automatic contrast is off');
  const old = page({ location: { search: '' }, preset: { [STORE]: JSON.stringify({ model: 3, grid: 1, skin0: 1, autolevel: true, white_db: 'esun-pla-plus-cmyk-white', cyan_db: 'esun-pla-plus-cmyk-cyan', magenta_db: 'esun-pla-plus-cmyk-magenta', yellow_db: 'esun-pla-plus-cmyk-yellow' }) } });
  ok(old.$('kit').value === ready[0] && old.val('autolevel') === false, 'Offered sets: stored settings with a set that is not offered move to the first offered one, automatic contrast goes off once');
  const mine = page({ location: { search: '' }, preset: { [STORE]: JSON.stringify({ model: 3, grid: 1, skin0: 1, lvl0: 1, autolevel: true }) } });
  ok(mine.val('autolevel') === true, 'Offered sets: automatic contrast switched on after that stays on');
};

// ---------- "Generic" in pro mode: the user's own filaments ----------
S.generic = async function () {
  const at = { location: { search: '' } }, e = page(at), has = function (p) { return Array.prototype.some.call(p.$('kit').options, function (o) { return o.value === 'generic'; }); }, ready = Object.keys(e.CL.KIT_STACKS)[0];
  const none = has(e); e.input('[data-p="pro"]', true); await e.sleep(250);
  ok(!none && has(e) && e.$('kit').value === ready && e.$('kitOwn').hidden, 'Generic: offered in pro mode only, the chosen set stays');
  e.loadImage('photo.jpg', 900, 600); await e.sleep(400);
  e.input('kit', 'generic'); await e.sleep(400);
  ok(e.$('kit').value === 'generic' && e.val('cyan_db') === 'generic-cyan' && !e.document.body.classList.contains('table-set') && !e.$('kitOwn').hidden && !e.CL.peek().carrier.stacks, 'Generic: choosing it brings the starting values and the calculation from single filaments');
  e.input('[data-p="cyan_td"]', 3.3); e.input('[data-p="cyan_hex"]', '#1188cc'); await e.sleep(400);
  ok(e.$('kit').value === 'generic' && e.val('cyan_db') === '' && e.CL.peek().bands[0].td === 3.3 && e.CL.peek().bands[0].hex === '#1188cc', 'Generic: color and TD entered by hand stand and are computed with');
  // the next visit is checked at the end: page() replaces the globals the page before still uses
  const saved = e.store[STORE];
  e.input('[data-p="pro"]', false); await e.sleep(400);
  const plain = e.$('kit').value === ready && !has(e) && e.val('cyan_db').indexOf('bambu') === 0 && e.document.body.classList.contains('table-set');
  e.input('[data-p="pro"]', true); await e.sleep(400);
  ok(plain && e.$('kit').value === 'generic' && Number(e.val('cyan_td')) === 3.3 && e.val('cyan_hex') === '#1188cc' && e.val('yellow_db') === 'generic-yellow', 'Generic: beginner mode works with the offered set, back in pro mode the own filaments return');
  e.input('kit', ready); await e.sleep(400);
  ok(e.$('kit').value === ready && e.val('own_fil') === false && e.document.body.classList.contains('table-set') && !!e.CL.peek().carrier.stacks && !!e.$('kitMsg').querySelector('button[data-undo]'), 'Generic: back to an offered set uses its table again and offers to undo');
  e.click(e.$('kitMsg').querySelector('button[data-undo]')); await e.sleep(400);
  ok(e.$('kit').value === 'generic' && Number(e.val('cyan_td')) === 3.3 && e.val('cyan_hex') === '#1188cc', 'Generic: undo brings the own filaments back');
  e.input('[data-p="pro"]', false); await e.sleep(250); e.input('[data-p="pro"]', true); e.input('kit', ready); e.input('[data-p="pro"]', false); await e.sleep(250); e.input('[data-p="pro"]', true); await e.sleep(250);
  ok(e.$('kit').value === ready && e.val('cyan_db').indexOf('bambu') === 0, 'Generic: with an offered set the mode switch leaves the set alone');
  const again = page({ location: { search: '' }, preset: { [STORE]: saved } });
  ok(again.$('kit').value === 'generic' && Number(again.val('cyan_td')) === 3.3 && again.val('cyan_hex') === '#1188cc' && again.val('magenta_db') === 'generic-magenta', 'Generic: own filaments are there again on the next visit');
};

// ---------- every offered set with its card table ----------
S.tables = async function () {
  const at = { location: { search: '' } }, e = page(at), ready = Object.keys(e.CL.KIT_STACKS);
  ok(ready.length >= 2 && e.$('kit').value === 'bambu-pla-basic-cmyk', 'Card tables: ' + ready.length + ' sets offered, a first visit starts with Bambu Lab PLA Basic');
  e.loadImage('photo.jpg', 900, 600); await e.sleep(400);
  for (const k of ready.slice(1).concat(ready[0])) { // a change of the set brings its start values
    const range = (e.CL.KIT_STACKS[k].start || { range: 1.5 }).range;
    e.input('kit', k); for (let i = 0; i < 40 && !(Number(e.val('auto_zone')) && Math.abs(Number(e.val('auto_range')) - range) < 1e-6 && e.CL.peek().carrier.stacks === e.CL.KIT_STACKS[k]); i++) await e.sleep(150);
    ok(e.$('kit').value === k && Number(e.val('auto_zone')) === 7 && Math.abs(Number(e.val('auto_range')) - range) < 1e-6 && e.CL.peek().carrier.stacks === e.CL.KIT_STACKS[k], 'Card tables: ' + k + ' starts with 7 color layers, its relief and its own table (' + e.val('auto_zone') + ', ' + e.val('auto_range') + ')');
  }
};

// ---------- start and stored settings ----------
S.start = async function () {
  const e = page();
  ok(e.CL.LANG === 'en' && !e.val('pro') && e.document.body.classList.contains('noimage') && !e.document.body.classList.contains('pro') && e.CL.peek() === null,
    'Start: English, beginner mode, no image, nothing computed');
  ok(e.$('export3mf').disabled && e.$('optimise').disabled && e.$('exportMsg').textContent === e.CL.t('exp.noimage'), 'Start: export and optimization are off and say that a photo is missing');
  ok(Number(e.val('width')) === 100 && Number(e.val('nozzle')) === 0.4 && Number(e.val('skin_lvl')) === 0 && Number(e.val('tmin')) === 0.2 && e.val('white_on') && !e.val('grey_on') && !e.val('black_on'),
    'Start: the starting values are in the fields (100 mm wide, 0.4 mm nozzle, skin level 0, white as the only key filament)');
  const s = stored(e);
  ok(s.model === 3 && s.grid === 1 && s.skin0 === 1 && s.width === 100 && !('zoom' in s), 'Start: the settings are stored with the markers of the one-time corrections; the magnifier is not a setting');

  // one-time corrections of older stored values, limits, and a list entry that no longer fits
  const old = page({ preset: { [STORE]: JSON.stringify({ pro: true, power: 3, res: 0.25, cell: 0.8, skin_lvl: 3, td_from: 0.01, td_to: 99, width: 150, cyan_db: 'no-such-entry', cyan_td: 5.5, magenta_db: 'generic-magenta', magenta_td: 1.1 }) } });
  ok(Number(old.val('power')) === 5 && Number(old.val('res')) === 0.2 && Number(old.val('cell')) === 0.4 && Number(old.val('skin_lvl')) === 0,
    'Stored settings from an earlier version: color strength 3, the coarse grid and skin level 3 move to the current starting values once');
  ok(Number(old.val('td_from')) === old.CL.TD_STAIRS_MIN && Number(old.val('td_to')) === old.CL.TD_STAIRS_TOP && Number(old.val('width')) === 150 && old.val('pro') && old.document.body.classList.contains('pro'),
    'Stored settings: the TD stairs keep to their limits, everything else is taken as stored (width, pro mode)');
  ok(old.val('cyan_db') === '' && Number(old.val('cyan_td')) === 5.5 && old.val('magenta_db') === '' && old.val('yellow_db') === 'generic-yellow',
    'Stored settings: a list entry that does not exist or whose TD was changed shows as custom values, an untouched one stays selected');
  const cur = page({ preset: { [STORE]: JSON.stringify({ model: 3, grid: 1, skin0: 1, pro: true, power: 3, res: 0.25, cell: 0.8, skin_lvl: 3 }) } });
  ok(Number(cur.val('power')) === 3 && Number(cur.val('res')) === 0.25 && Number(cur.val('cell')) === 0.8 && Number(cur.val('skin_lvl')) === 3,
    'Stored settings of this version: the same values are the user\'s own and stay');
  const junk = page({ preset: { [STORE]: '{not json' } });
  ok(Number(junk.val('width')) === 100 && !junk.val('pro'), 'Stored settings that cannot be read: the page starts with the starting values');
  const blocked = page({ storage: 'blocked' });
  set(blocked, 'width', 120); await blocked.sleep(250);
  ok(Number(blocked.val('width')) === 120 && !blocked.document.body.classList.contains('pro'), 'Storage blocked by the browser: the page starts and takes entries');
  const de = page({ preset: { 'lithochroma.lang': 'de' } });
  ok(de.CL.LANG === 'de' && de.document.documentElement.lang === 'de' && de.$('export3mf').textContent === de.CL.I18N_TABLE['exp.3mf'][1], 'Language: a stored choice of German starts the page in German');
  de.click(de.q('.lang button[data-lang="en"]')); await de.sleep(50);
  ok(de.CL.LANG === 'en' && de.store['lithochroma.lang'] === 'en' && de.$('export3mf').textContent === de.CL.I18N_TABLE['exp.3mf'][0], 'Language: the switch rewrites the page and is stored');
  // a question mark folds its explanation open and closed
  const qm = de.q('button.q'), tip = de.$(qm.getAttribute('aria-controls'));
  const wasHidden = tip.hidden;
  de.click(qm);
  const opened = !tip.hidden && qm.getAttribute('aria-expanded') === 'true';
  de.click(qm);
  ok(wasHidden && opened && tip.hidden && qm.getAttribute('aria-expanded') === 'false', 'A question mark opens its explanation, a second click closes it');
};

// ---------- Pro / Beginner ----------
S.mode = async function () {
  const e = page();
  set(e, 'pro', true); await e.sleep(250);
  ok(e.document.body.classList.contains('pro') && stored(e).pro === true, 'Pro mode: the switch shows the detail settings and is stored');
  set(e, 'tmax', 2.4); set(e, 'zone', 7); set(e, 'cell', 0.6); set(e, 'mirror', true); set(e, 'frame', 3); await e.sleep(250);
  set(e, 'pro', false); await e.sleep(250);
  ok(!e.document.body.classList.contains('pro') && Number(e.val('tmax')) !== 2.4 && Number(e.val('zone')) === 5 && Number(e.val('cell')) === 0.4 && !e.val('mirror') && Number(e.val('frame')) === 3,
    'Pro -> Beginner: the fields show the automatic values; the frame is a beginner setting and stays');
  set(e, 'pro', true); await e.sleep(250);
  ok(Number(e.val('tmax')) === 2.4 && Number(e.val('zone')) === 7 && Number(e.val('cell')) === 0.6 && e.val('mirror') === true && Number(e.val('frame')) === 3,
    'Pro -> Beginner -> Pro: the values set in pro mode are back');
  // the same across a reload, and the kept color cell follows a new nozzle
  set(e, 'pro', false); await e.sleep(250);
  const again = page({ preset: Object.assign({}, e.store) });
  ok(!again.val('pro') && Number(again.val('zone')) === 5, 'Beginner mode after a reload: still the automatic values');
  set(again, 'nozzle', 0.6); await again.sleep(250);
  set(again, 'pro', true); await again.sleep(250);
  ok(Number(again.val('tmax')) === 2.4 && Number(again.val('zone')) === 7 && again.val('mirror') === true && Number(again.val('cell')) === 0.6 && Number(again.val('nozzle')) === 0.6,
    'Pro values survive a reload in beginner mode');
  set(again, 'pro', false); await again.sleep(250);
  set(again, 'nozzle', 0.8); await again.sleep(250);
  set(again, 'pro', true); await again.sleep(250);
  ok(Number(again.val('cell')) === 0.8 && Number(again.val('tmax')) === 2.4, 'A nozzle changed in beginner mode sets the color cell that comes back with pro mode; the other pro values stay');
  // reset: starting values, with an offer to undo
  again.click('reset'); await again.sleep(250);
  ok(!again.val('pro') && Number(again.val('nozzle')) === 0.4 && !!undoBtn(again, 'setMsg'), 'Reset: starting values, and the status line offers "Undo"');
  undoBtn(again, 'setMsg').click(); await again.sleep(250);
  ok(again.val('pro') && Number(again.val('nozzle')) === 0.8 && Number(again.val('tmax')) === 2.4 && Number(again.val('zone')) === 7, 'Reset undone: every value is back');
};

// ---------- color window ----------
S.sizeLimits = async function () {
  const e = page(), set = function (id, v) { e.input(id, v); return e.val('width') + 'x' + e.val('height') + (e.$('sizeNote').hidden ? '' : '!'); };
  e.loadImage('portrait.jpg', 800, 1200); await e.sleep(400);
  const a = set('width', '9999'), b = set('width', '5'), c = set('height', '90'), d = set('width', '');
  ok(a === '266.7x400!' && b === '20x30!' && c === '60x90' && d === '100x150!', 'Size: a width or height outside the limits changes to the one that is used, keeps the shape of the photo and says which range there is (' + [a, b, c, d].join(', ') + ')');
  e.input('lock', false); const f = set('width', '9999');
  ok(/^400x150!$/.test(f), 'Size: without the fixed aspect ratio only the typed side changes (' + f + ')');
};
S.colorWindow = async function () {
  const cw = page(); cw.input('kit', 'esun-pla-plus-cmyk'); await cw.sleep(250);
  // the color window: hex and RGB side by side, both going into the color field
  const sw = cw.q('[data-p="cyan_hex"]'), fire = function (id, v, type) { cw.$(id).value = v; cw.$(id).dispatchEvent({ type: type, bubbles: true, target: cw.$(id) }); };
  const rgbNow = function () { return ['colorR', 'colorG', 'colorB'].map(function (id) { return Number(cw.$(id).value); }).join(); };
  cw.click(sw);
  const at0 = [cw.$('colorDlg').open, cw.$('colorHex').value, rgbNow()].join('|');
  fire('colorHex', '12ab', 'input'); const halfHex = cw.val('cyan_hex');
  fire('colorHex', '12aBcd', 'input'); const fullHex = cw.val('cyan_hex') + '|' + rgbNow();
  fire('colorHex', '#0f8', 'change'); const shortHex = cw.val('cyan_hex');
  fire('colorHex', 'blue', 'change'); const badHex = cw.val('cyan_hex') + cw.$('colorHex').value;
  cw.$('colorR').focus(); fire('colorR', '255', 'input'); const viaRgb = cw.val('cyan_hex');
  ok(at0 === 'true|#00A3FF|0,163,255' && halfHex === '#00a3ff' && fullHex === '#12abcd|18,171,205' && shortHex === '#00ff88' && badHex === '#00ff88#00FF88' && viaRgb === '#ffff88' && cw.$('colorHex').value === '#FFFF88',
    'Color window: opens at the color field with its color, takes a hex code (six digits, or three on leaving the field) or RGB, and refuses anything else');
  cw.click('colorClose');
  cw.input('kit', 'esun-pla-plus-cmyk'); await cw.sleep(250);
  ok(!cw.$('colorDlg').open && cw.val('cyan_hex') === '#00a3ff', 'Color window: closes, and choosing a set brings its colors back');
  // in a set with a color table an own color stays, and so does the set
  const tb = page(); tb.input('kit', 'bambu-pla-basic-cmyk'); await tb.sleep(250);
  tb.click(tb.q('[data-p="cyan_hex"]')); tb.input('colorHex', '12abcd'); await tb.sleep(350);
  const reload = page({ preset: Object.assign({}, tb.store) });
  ok(tb.val('cyan_hex') === '#12abcd' && tb.$('kit').value === 'bambu-pla-basic-cmyk' && reload.val('cyan_hex') === '#12abcd' && reload.$('kit').value === 'bambu-pla-basic-cmyk',
    'Color window: in a set with a color table the own color stays, also after a reload, and the set stays selected');
  tb.click('colorReset');
  ok(tb.val('cyan_hex') === '#0086d6', 'Color window: "Color from the list" brings the color of the set back');
};

// ---------- filaments: sets, part names, slots ----------
S.filaments = async function () {
  const e = page();
  set(e, 'pro', true); set(e, 'width', 30); await e.sleep(250);
  e.input('kit', 'esun-pla-plus-cmyk'); await e.sleep(250);
  ok(e.val('cyan_db') === 'esun-pla-plus-cmyk-cyan' && e.val('cyan_hex') === '#00a3ff' && Number(e.val('cyan_td')) === 1.4 && e.val('cyan_name') === 'Cyan' && e.$('kit').value === 'esun-pla-plus-cmyk',
    'Filament set: one choice fills color, TD and list entry of its filaments; the part name is just the color');
  e.loadImage('p.jpg', 3000, 2000); await e.sleep(300);
  const st0 = e.CL.peek(), cy0 = st0 && st0.bands[0];
  ok(!!st0 && cy0.src === 'list' && cy0.abs.join() === e.CL.FILAMENTS.find(function (f) { return f.id === 'esun-pla-plus-cmyk-cyan'; }).abs.join(), 'Photo loaded in pro mode: computed at once, with the measured values of the list entry');
  ok(e.$('busy').hidden && !e.$('optNow').disabled, 'Pro mode: no optimization starts by itself, the button "Optimize" offers it');
  set(e, 'cyan_name', 'My cyan <b>'); await e.sleep(350);
  const st1 = e.CL.peek();
  ok(e.val('cyan_db') === 'esun-pla-plus-cmyk-cyan' && e.$('kit').value === 'esun-pla-plus-cmyk' && st1.bands[0].name === 'My cyan <b>' && st1.bands[0].src === 'list' && st1.bands[0].abs.join() === cy0.abs.join(),
    'Part name typed in: list entry, set and measured values stay');
  ok(st1.sol === st0.sol, 'Part name typed in: nothing is solved again');
  ok(e.$('info').innerHTML.indexOf('My cyan <b>') < 0 && e.$('info').innerHTML.indexOf('My cyan &lt;b&gt;') >= 0, 'Part name with markup in it is shown as text');
  set(e, 'cyan_td', 2.2); await e.sleep(350);
  const st2 = e.CL.peek();
  ok(e.val('cyan_db') === '' && e.$('kit').value !== 'esun-pla-plus-cmyk' && st2.bands[0].src !== 'list' && st2.sol !== st0.sol && e.val('cyan_name') === 'My cyan <b>',
    'TD changed by hand: the filament has custom values (no list entry, no measured values), the set no longer shows as chosen, the result is new');
  // the user's own color card wins and survives the same edits
  const own = page({ preset: { [CARD]: JSON.stringify(LIB), [STORE]: JSON.stringify({ model: 3, grid: 1, skin0: 1, pro: true, width: 30 }) } });
  own.loadImage('p.jpg', 3000, 2000); await own.sleep(300);
  const o0 = own.CL.peek();
  ok(o0.bands.every(function (b) { return b.src === 'card'; }) && o0.carrier.src === 'card' && o0.bands[0].abs.join() === LIB['cyan|#0086d6|7.2'].join(), 'Own color card: its values are used for the four filaments it was made for');
  set(own, 'cyan_name', 'C1'); set(own, 'cyan_slot', 3); await own.sleep(350);
  ok(own.CL.peek().bands[0].src === 'card' && own.CL.peek().sol === o0.sol && own.store[CARD] === JSON.stringify(LIB), 'Own color card: part name and slot leave the measured values and the stored card alone');

  // slots count 1..n through the filaments in use
  const slots = function (x) { return ['white', 'cyan', 'magenta', 'yellow', 'grey', 'black'].map(function (r) { return Number(x.val(r + '_slot')); }).join(); };
  const p = page();
  set(p, 'pro', true); await p.sleep(250);
  ok(slots(p) === '1,2,3,4,5,6' && field(p, 'grey_slot').disabled && field(p, 'white_slot').options.length === 4, 'Slots: white, cyan, magenta, yellow are 1 to 4; filaments not in use come after and cannot be chosen');
  set(p, 'black_on', true); await p.sleep(250);
  ok(slots(p) === '1,2,3,4,6,5' && !field(p, 'black_slot').disabled && field(p, 'black_slot').options.length === 5, 'Slots: black ticked takes slot 5, the numbers stay 1..n without a gap');
  set(p, 'black_slot', 1); await p.sleep(250);
  const sl = slots(p).split(',').map(Number), inUse = [sl[0], sl[1], sl[2], sl[3], sl[5]].sort().join();
  ok(Number(p.val('black_slot')) === 1 && inUse === '1,2,3,4,5', 'Slots: a slot chosen by hand moves the others on, still 1..n (' + slots(p) + ')');
  set(p, 'white_on', false); await p.sleep(250);
  const sl2 = slots(p).split(',').map(Number);
  ok([sl2[1], sl2[2], sl2[3], sl2[5]].sort().join() === '1,2,3,4' && field(p, 'white_slot').disabled, 'Slots: with black as the only key filament four slots are in use');
};

// ---------- settings file ----------
S.settings = async function () {
  let fetched = 0;
  const e = page({ preset: { [CARD]: JSON.stringify(LIB) }, fetch: function () { fetched++; return Promise.reject(new Error('no network in tests')); } });
  set(e, 'pro', true); await e.sleep(250);
  set(e, 'width', 140); set(e, 'tmax', 2.6); set(e, 'cyan_name', 'Cyan A'); set(e, 'lamp', 4000); set(e, 'grey_on', true); set(e, 'swap', 45); await e.sleep(300);
  const cardBefore = e.store[CARD];
  e.click('setSave'); await e.sleep(50);
  const dl = e.downloads[e.downloads.length - 1], text = await e.fileText(dl), d = JSON.parse(text);
  ok(/^lithochroma_settings_[a-z0-9-]+\.json$/.test(dl.name) && d.app === 'LithoChroma' && d.kind === 'settings' && d.version === 1 && d.model === 3 && d.toolVersion === e.CL.VERSION,
    'Settings file: saved as ' + dl.name + ' with kind and versions');
  ok(d.settings.width === 140 && d.settings.tmax === 2.6 && d.settings.cyan_name === 'Cyan A' && d.settings.lamp === 4000 && d.settings.grey_on === true && d.settings.pro === true &&
    ['rot', 'offX', 'offY', 'zoom', 'auto_zone', 'auto_range'].every(function (k) { return !(k in d.settings); }),
    'Settings file: every setting of the panel, nothing that belongs to the photo (rotation, position, result of the optimization)');
  ok(JSON.stringify(d.calibration) === JSON.stringify(LIB) && !d.expert, 'Settings file: holds the color card values of the four filaments in use');
  // change everything, then load the file
  set(e, 'width', 80); set(e, 'tmax', 1.6); set(e, 'cyan_name', 'x'); set(e, 'lamp', 6500); set(e, 'grey_on', false); set(e, 'pro', false); await e.sleep(300);
  e.choose('setFileIn', new File([text], dl.name, { type: 'application/json' })); await e.sleep(300);
  ok(Number(e.val('width')) === 140 && Number(e.val('tmax')) === 2.6 && e.val('cyan_name') === 'Cyan A' && Number(e.val('lamp')) === 4000 && e.val('grey_on') === true && e.val('pro') === true && e.document.body.classList.contains('pro'),
    'Settings file loaded: the fields are as saved, pro mode included');
  ok(e.store[CARD] === cardBefore && !!undoBtn(e, 'setMsg'), 'Settings file loaded: the stored color card is unchanged (the file held the same values), and "Undo" is offered');
  undoBtn(e, 'setMsg').click(); await e.sleep(300);
  ok(Number(e.val('width')) === 80 && e.val('cyan_name') === 'x' && e.val('pro') === false && e.store[CARD] === cardBefore, 'Settings file undone: the values from before the file are back');

  // a file without measurements never empties the card; values of the wrong kind are left out
  const before = JSON.stringify(e.qa('[data-p]').map(function (el) { return el.type === 'checkbox' ? el.checked : el.value; }));
  const hostile = { app: 'LithoChroma', kind: 'settings', version: 1, settings: { width: '300', nozzle: null, cyan_name: 'y'.repeat(300), pro: 'yes', tmax: [2], evil: 1, __proto__x: 2, zoom: 3, rot: 90, auto_zone: 9, swap: 30 },
    calibration: { 'cyan|#0086d6|7.2': ['a', 1, 2], 'bad key': [1, 2, 3], '__proto__': [1, 2, 3] }, expert: { readings: 'no' } };
  e.choose('setFileIn', new File([JSON.stringify(hostile)], 'x.json', { type: 'application/json' })); await e.sleep(300);
  const after = e.qa('[data-p]').map(function (el) { return el.type === 'checkbox' ? el.checked : el.value; });
  ok(Number(e.val('swap')) === 30 && Number(e.val('width')) === 80 && e.val('cyan_name') === 'x' && e.val('pro') === false && Number(e.val('rot')) === 0 &&
    JSON.parse(before).filter(function (x, i) { return String(x) !== String(after[i]); }).length === 1,
    'Settings file with values of the wrong type, too long, unknown or belonging to the photo: only the one valid value is taken');
  ok(e.store[CARD] === cardBefore && !e.store['lithochroma.expert.v1'], 'Settings file with malformed measurements: the stored color card is untouched');
  e.choose('setFileIn', new File(['{"app":"LithoChroma","kind":"settings"'], 'broken.json')); await e.sleep(200);
  ok(e.$('setMsg').textContent === e.CL.t('set.bad') && Number(e.val('swap')) === 30, 'Settings file that cannot be read: a message, nothing changes');
  e.choose('setFileIn', new File([JSON.stringify({ app: 'Other', kind: 'settings', settings: { width: 50 } })], 'other.json')); await e.sleep(200);
  ok(e.$('setMsg').textContent === e.CL.t('set.bad') && Number(e.val('width')) === 80, 'File of another program: refused');
  ok(fetched === 0, 'Opened as a file (not from the local server): no request is made at all');

  // a file with other measurements replaces only its own entries, and undo puts the old ones back
  const other = JSON.parse(text); other.calibration = { 'cyan|#0086d6|7.2': [9, 9, 9] };
  e.choose('setFileIn', new File([JSON.stringify(other)], 'o.json')); await e.sleep(300);
  const lib2 = JSON.parse(e.store[CARD]);
  ok(lib2['cyan|#0086d6|7.2'].join() === '9,9,9' && lib2['white|#ffffff|4'].join() === LIB['white|#ffffff|4'].join() && Object.keys(lib2).length === 4, 'Settings file with a new measurement: that entry is replaced, the others stay');
  undoBtn(e, 'setMsg').click(); await e.sleep(300);
  ok(e.store[CARD] === cardBefore, 'Undo puts the replaced measurement back');
};

// ---------- photo, automatic optimization, export ----------
S.photo = async function () {
  const e = page();
  set(e, 'width', 30); await e.sleep(250);
  e.loadImage('holiday photo.jpg', 3000, 2000); await e.sleep(300);
  const st = e.CL.peek();
  ok(!!st && !e.document.body.classList.contains('noimage') && !e.$('export3mf').disabled && e.$('exportMsg').textContent === '' && Number(e.val('height')) === 20,
    'Photo loaded: computed at once, export is on, the height follows the format of the photo (30 x 20 mm)');
  ok(st.g.X === 150 && st.g.Y === 100 && st.g.m === 2 && st.g.iw === 130 && st.g.ih === 80 && Math.abs(st.g.tmin - 0.2) < 1e-9, 'Geometry at the starting values: 0.2 mm pixels, 0.4 mm color cells, 2 mm frame');
  // the fingerprint guards "the same settings give the same print": geometry, automatic settings, filament model,
  // tuning of the set and solver together, on the stand-in's synthetic picture. A change here is a change of every
  // user's result and has to be meant.
  const h0 = solHash(st.sol);
  ok(h0 === GOLD.first, 'Starting values, before the optimization: the result is the known one (' + h0 + ')');
  ok(!e.$('exportStale').hidden, 'Beginner mode: until the optimization is through, the export box says the print is not fitted yet');
  await e.sleep(1600);
  ok(e.$('busy').hidden && Number(e.val('auto_zone')) === 0 && !e.$('optNow').disabled && e.$('optUndo').disabled, 'Beginner mode: no optimization starts by itself, the button "Optimize" offers it');
  e.click('optNow');
  const ms = await e.untilIdle(60000);
  const s2 = e.CL.peek();
  ok(e.$('busy').hidden && Number(e.val('auto_zone')) >= 2 && Number(e.val('auto_range')) >= 1.2 && e.$('exportStale').hidden && e.$('optNow').disabled,
    'Beginner mode: the optimization ran after the button (' + (ms / 1000).toFixed(1) + ' s) and its result is applied: ' + e.val('auto_zone') + ' color layers, ' + e.val('auto_range') + ' mm relief range');
  const h1 = e.val('auto_zone') + '/' + e.val('auto_range') + '/' + solHash(s2.sol);
  ok(h1 === GOLD.fitted, 'After the optimization: the chosen variant and its result are the known ones (' + h1 + ')');
  ok(/^Fitted to your image/.test(e.$('optMsg').textContent) && !e.$('optUndo').disabled, 'Beginner mode: the line below says what was fitted, and "Undo" is on');
  // a change that does not touch the print: no new run
  set(e, 'swap', 75); await e.sleep(900);
  ok(e.$('busy').hidden && e.CL.peek().sol === s2.sol, 'Seconds per filament change: nothing is solved or optimized again');
  // export
  e.click('export3mf');
  ok(await e.until(function () { return e.downloads.length > 0; }, 30000), 'Export: a file is offered for download');
  const dl = e.downloads[0], buf = dl && dl.blob ? Buffer.from(await dl.blob.arrayBuffer()) : Buffer.alloc(0);
  ok(dl && dl.name === 'lithochroma_30x20mm.3mf' && buf.readUInt32LE(0) === 0x04034b50 && buf.indexOf('3D/3dmodel.model') > 0 && buf.indexOf('[Content_Types].xml') > 0,
    'Export: lithochroma_30x20mm.3mf, a zip with the model in it (' + buf.length + ' bytes)');
  ok(e.$('slicerDlg').open && /Filament slots: \d/.test(e.$('exportMsg').textContent), 'Export: the window with the slicer settings opens, the status line names the slots');
  e.click('slicerClose');
  // language: the same solution, the texts in German
  e.click(e.q('.lang button[data-lang="de"]')); await e.sleep(300);
  ok(e.CL.peek().sol === s2.sol && e.$('busy').hidden && /Farbschichten|Farbzone|Relief/.test(e.$('info').innerHTML), 'Language switch with a result on show: nothing is solved again, the facts are in German');
  e.click(e.q('.lang button[data-lang="en"]')); await e.sleep(100);
  // the magnifier is a view, never a setting; there is no crop
  e.input('zoom', 3); await e.sleep(300);
  ok(e.CL.peek().sol === s2.sol && !('zoom' in stored(e)) && !e.q('[data-p="crop"]') && !e.$('crop'), 'Magnifier: changes neither the result nor the stored settings; the page has no crop control');
  // a second photo replaces the first and starts over
  e.loadImage('other.png', 1000, 1000); await e.sleep(300);
  ok(Number(e.val('height')) === 30 && e.CL.peek().g.Y === 150 && e.CL.peek().sol !== s2.sol && !e.$('exportStale').hidden, 'A new photo: its format sets the height, and the export box says it is not fitted yet');
  await e.sleep(1500);
  ok(!e.busy() && !e.$('optNow').disabled && e.$('optUndo').disabled, 'A new photo: no optimization starts by itself, the button offers it and Undo is off again');
  e.click('optNow');
  ok(await e.until(function () { return e.busy(); }, 3000), 'A new photo: the button starts the optimization');
  e.click('busyCancel'); await e.sleep(100);
  ok(await e.until(function () { return !e.busy(); }, 5000) && e.$('optMsg').textContent === e.CL.t('opt.cancelled'), 'Optimization: "Cancel" stops the run and says so');
};

// ---------- Filament sets tab ----------
S.results = async function () {
  const e = page();
  e.click(e.q('.tabs button[data-tab="res"]')); await e.sleep(100);
  const kits = Object.keys(e.CL.FILAMENT_KITS).filter(function (k) { return k !== 'generic'; }), html = e.$('results').innerHTML, lib = e.CL.RESULTS || {};
  ok(e.document.body.classList.contains('tab-res') && e.q('.tabs button[data-tab="res"]').getAttribute('aria-pressed') === 'true' && !!e.CL.RESULTS, 'Filament sets tab: opening it loads the list of photos (data/results.js)');
  ok(kits.length >= 5 && kits.every(function (k) { return html.indexOf('<article id="res_' + k + '">') >= 0 && html.indexOf('<h2>' + e.CL.FILAMENT_KITS[k].replace(/&/g, '&amp;') + (e.CL.KIT_STACKS[k] ? '</h2>' : ' <small class="soon">')) >= 0; }),
    'Filament sets tab: one section per set of the filament list (' + kits.length + '); a set without a stack table of its own is marked as coming soon');
  ok(kits.every(function (k) { return e.$('resNav').innerHTML.indexOf('data-kit="' + k + '"') >= 0; }), 'Filament sets tab: a jump button per set');
  const shops = Object.keys(e.CL.FILAMENT_LINKS || {}).map(function (k) { return e.CL.FILAMENT_LINKS[k]; });
  const allSrcs = (html.match(/(?:src|href)="[^"]+"/g) || []).map(function (x) { return x.replace(/^(src|href)="/, '').replace(/"$/, '').replace(/&amp;/g, '&'); });
  const srcs = allSrcs.filter(function (u) { return shops.indexOf(u) < 0; });
  ok(Object.keys(e.CL.FILAMENT_LINKS || {}).every(function (k) { const at = html.indexOf('<article id="res_' + k + '">'), end = html.indexOf('</header>', at), head = html.slice(at, end); return at >= 0 && head.indexOf('<p class="resbuy"><a href="' + e.CL.FILAMENT_LINKS[k].replace(/&/g, '&amp;') + '" target="_blank" rel="sponsored noopener">') >= 0 && head.indexOf(e.CL.t('kit.ad')) >= 0; }) && html.split('class="resbuy"').length - 1 === shops.length,
    'Filament sets tab: a set with a shop link shows it in its section, marked as an affiliate link; the others show none (' + shops.length + ')');
  const missing = srcs.filter(function (u) { return !fs.existsSync(path.join(repo, decodeURIComponent(u))); });
  ok(srcs.length > 0 && srcs.every(function (u) { return /^img\/(results|reference|test)\//.test(u); }) && missing.length === 0, 'Filament sets tab: every picture and link is a file of this folder that exists (' + srcs.length + ' addresses' + (missing.length ? ', missing: ' + missing.join(', ') : '') + ')');
  ok(Object.keys(lib).every(function (k) { return lib[k].every(function (f) { return html.indexOf('img/results/' + encodeURIComponent(k) + '/' + encodeURIComponent(f)) >= 0; }); }), 'Filament sets tab: every photo listed in data/results.js is shown');
  const withRef = Object.keys(lib).filter(function (k) { return lib[k].some(function (f) { return /^reference/i.test(f); }); }).length;
  ok((html.match(/class="refpair"/g) || []).length >= withRef && html.indexOf('class="refnone"') < 0, 'Filament sets tab: a set with a print of the reference picture shows it beside the original, a set without shows no empty pair (' + withRef + ' with a print)');
  ok(Object.keys(lib).every(function (k) { const at = html.indexOf('id="res_' + k + '"'), part = html.slice(at, html.indexOf('</article>', at)), has = function (r) { return lib[k].some(function (f) { return r.test(f); }); }; return (part.indexOf(e.CL.t('res.nozzle')) >= 0) === (!has(/^reference/i) && has(/^(plate|portrait|family|lake|sunset|kingfisher|city-night|macaws|pets)/i)); }), 'Filament sets tab: photos of printed pictures name the nozzle they were printed with');
  // the helper: every entry of its table points at a statement that exists in both languages, and a choice names a set
  const fit = e.CL.RES_FIT, T = e.CL.I18N_TABLE, badRef = [];
  Object.keys(fit).forEach(function (k) { Object.keys(fit[k]).forEach(function (c) { const f = fit[k][c], row = T['res.' + f[0] + '.' + k]; if (!kits.includes(k) || !row || row.some(function (x) { return !(x.split('|')[f[1]] || '').trim(); })) badRef.push(k + '/' + c); }); });
  ok(Object.keys(fit).length >= 5 && badRef.length === 0, 'Set helper: every entry quotes a statement of its set that exists in English and German' + (badRef.length ? ' (' + badRef.join(', ') + ')' : ''));
  ok(e.$('helpOut').innerHTML === '', 'Set helper: nothing is suggested before a choice');
  e.input('helpWhat', 'green'); e.$('helpWhat').dispatchEvent({ type: 'change', bubbles: true, target: e.$('helpWhat') });
  const h1 = e.$('helpOut').innerHTML;
  ok(h1.indexOf('data-kit="snapmaker-snapspeed-pla-cmyk"') >= 0 && h1.indexOf('sunlu') < 0 && h1.indexOf(T['res.good.snapmaker-snapspeed-pla-cmyk'][0].split('|')[2]) >= 0, 'Set helper: a landscape suggests a set whose statement names it, with that statement');
  ok(h1.indexOf('sunlu-pla') < 0 && h1.indexOf('extrudr') < 0 && h1.indexOf(e.CL.t('res.soon')) < 0 && h1.indexOf(e.CL.t('help.fits')) < 0, 'Set helper: a set without a color table is not suggested');
  e.input('helpWhat', 'color'); e.$('helpWhat').dispatchEvent({ type: 'change', bubbles: true, target: e.$('helpWhat') });
  const h2 = e.$('helpOut').innerHTML, bl = e.CL.FILAMENT_LINKS['bambu-pla-basic-cmyk'];
  ok(h2.indexOf('data-kit="bambu-pla-basic-cmyk"') >= 0 && h2.indexOf('data-kit="bavaria') >= 0 && (h2.indexOf('data-kit="esun') < 0 || h2.indexOf('data-kit="bambu') < h2.indexOf('data-kit="esun')) && h2.indexOf(e.CL.t('help.pick')) >= 0, 'Set helper: a colorful picture suggests the sets that are strong there');
  ok(!bl || (h2.indexOf('href="' + bl.replace(/&/g, '&amp;') + '"') >= 0 && h2.indexOf('rel="sponsored noopener"') >= 0 && h2.indexOf(e.CL.t('kit.ad')) >= 0), 'Set helper: a usable set with a shop link shows it, marked as an affiliate link');
  e.input('helpWhat', 'face'); e.$('helpWhat').dispatchEvent({ type: 'change', bubbles: true, target: e.$('helpWhat') });
  const h3 = e.$('helpOut').innerHTML;
  ok(h3.indexOf(e.CL.t('help.okay')) >= 0 && h3.indexOf('class="ok"') >= 0 && h3.indexOf('data-kit="bavaria') >= 0 && h3.indexOf(e.CL.t('help.pick')) < 0 && h3.indexOf('extrudr') < 0, 'Set helper: a portrait shows the set that is suited, marked as suited and not as the suggestion');
  const tested = Object.keys(fit).filter(function (k) { return (e.CL.RESULTS[k] || []).some(function (f) { return /^plate/.test(f); }); }), none = ['face', 'green', 'fur', 'color', 'warm', 'soft', 'gray', 'fast', 'contrast', 'lamp'].filter(function (c) { return !tested.some(function (k) { return fit[k][c] && fit[k][c][0] !== 'bad'; }); });
  ok(tested.length >= 4 && none.length === 0, 'Set helper: every kind of picture and every wish has a set that is good or suited' + (none.length ? ' (' + none.join(', ') + ')' : ''));
  const ready = kits.filter(function (k) { return e.CL.KIT_STACKS[k]; }), fold = html.indexOf('id="resLater"');
  ok(fold > 0 && kits.every(function (k) { const at = html.indexOf('id="res_' + k + '"'); return ready.includes(k) ? at < fold : at > fold; }), 'Filament sets tab: usable sets first, the coming ones folded below');
  ok(html.indexOf('<figcaption>calibration-') < 0 && html.indexOf('<figcaption>' + e.CL.t('res.card', { n: 1 })) >= 0, 'Filament sets tab: the measuring cards have a caption instead of their file name');
  e.input('helpWish', 'lamp'); e.$('helpWish').dispatchEvent({ type: 'change', bubbles: true, target: e.$('helpWish') });
  e.input('helpWhat', 'gray'); e.$('helpWhat').dispatchEvent({ type: 'change', bubbles: true, target: e.$('helpWhat') });
  ok(e.$('helpOut').innerHTML.indexOf('class="ok"') >= 0 && e.$('helpOut').innerHTML.indexOf('data-kit="esun') >= 0 && e.$('helpOut').innerHTML.indexOf('extrudr') < 0 && e.$('helpOut').innerHTML.indexOf('sunlu') < 0 && e.$('helpOut').innerHTML.indexOf(e.CL.t('help.pick')) < 0, 'Set helper: black and white with a weak lamp shows the set that is suited, never one without a test plate');
  e.input('helpWhat', ''); e.input('helpWish', 'lamp'); e.$('helpWhat').dispatchEvent({ type: 'change', bubbles: true, target: e.$('helpWhat') });
  ok(e.$('helpOut').innerHTML.indexOf('data-kit="bambu-pla-basic-cmyk"') >= 0 && e.$('helpOut').innerHTML.indexOf('sunlu') < 0, 'Set helper: a wish alone gives a suggestion too');
  e.input('helpWish', ''); e.$('helpWish').dispatchEvent({ type: 'change', bubbles: true, target: e.$('helpWish') });
  e.click(e.q('.lang button[data-lang="de"]')); await e.sleep(100);
  ok(e.$('results').innerHTML !== html && e.$('results').innerHTML.indexOf(e.CL.I18N_TABLE['res.good'][1]) >= 0, 'Filament sets tab: the language switch redraws it in German');
  e.click(e.q('.tabs button[data-tab="make"]')); await e.sleep(50);
  ok(!e.document.body.classList.contains('tab-res') && !e.document.body.classList.contains('tab-cal'), 'Back on the Lithophane tab');
  // without the list (file missing) the tab says so instead of staying empty
  const off = page({ scriptFail: true });
  off.click(off.q('.tabs button[data-tab="res"]')); await off.sleep(100);
  ok(off.$('results').innerHTML.indexOf(off.CL.t('res.fail')) >= 0, 'Filament sets tab: when the list cannot be loaded it says so');
};

// ---------- Calibration tab: the color card dialog ----------
S.card = async function () {
  let fetched = 0;
  const e = page({ fetch: function () { fetched++; return Promise.reject(new Error('no network in tests')); } });
  const CL = e.CL, XF = CL.XCARD_FIELDS, $ = e.$;
  e.click(e.q('.tabs button[data-tab="cal"]')); await e.sleep(50);
  ok(e.document.body.classList.contains('tab-cal') && XF.length === 30, 'Calibration tab opens; the color card has 30 fields');
  const status0 = $('cardStatus') ? $('cardStatus').textContent : '';
  e.click('cardOpen'); await e.sleep(20);
  ok($('cardDlg').open && !$('cardP1').hidden && $('cardP2').hidden && $('cardP3').hidden && $('cardBack').hidden && $('cardNext').textContent === CL.t('card.printed') && $('cardTitle').textContent === CL.t('card.open'),
    'Color card, step 1: print the card; "Back" is not offered');
  e.click('cardNext'); await e.sleep(20);
  ok($('cardP1').hidden && !$('cardP2').hidden && !$('cardShot').hidden && $('cardPhoto').hidden && $('cardNext').disabled && !$('cardBack').hidden && $('cardNext').textContent === CL.t('card.finish'),
    'Color card, step 2: the screen shows what to photograph; "Evaluate" stays off without a photo');
  // a photo in which no card is found
  e.choose('cardFile', new File(['x'], 'desk.jpg', { type: 'image/jpeg' })); await e.sleep(50);
  ok($('cardShot').hidden && !$('cardPhoto').hidden && $('cardNext').disabled && $('cardP3').hidden, 'Color card, step 2: a photo without the card is shown but cannot be evaluated');
  e.click('cardBack'); await e.sleep(20);
  ok(!$('cardShot').hidden && $('cardPhoto').hidden && !$('cardP2').hidden, 'Color card: "Back" drops the photo first');
  e.click('cardBack'); await e.sleep(20);
  ok(!$('cardP1').hidden && $('cardP2').hidden, 'Color card: "Back" again returns to step 1');
  e.click('cardNext'); await e.sleep(20);
  // a photo of a card printed with known filaments: what CL.photoRead hands on is made up here (reading a
  // photo has its own tests in tests/run.js), everything after it is the page's own way
  const tr = { white: [0.6, 0.9, 1.4], cyan: [9, 2, 0.8], magenta: [1, 10, 3.5], yellow: [0.2, 1.2, 8] };
  const ex = function (n, thick) { return CL.cardExpect({ n: n, white: thick - 0.1 * (n[0] + n[1] + n[2]) }, tr); };
  const made = XF.map(function (f) {
    if (f.kind !== 'lines') return ex(f.n, f.thick).map(function (x) { return x * 0.8; });
    const a = ex(f.on, f.thick), b = ex(f.n, f.thick), fr = CL.xcardShare(f, 0.4);
    return a.map(function (x, ch) { return 0.8 * (fr * x + (1 - fr) * b[ch]); });
  });
  const realDots = CL.photoDots, realRead = CL.photoRead;
  let seen = made;
  CL.photoDots = function () { return [[10, 10], [90, 10], [90, 90], [10, 90]]; };
  CL.photoRead = function () { return { ok: true, readings: seen, caps: null, stats: null, clipped: false, room: 0, colors: [], h: [1, 0, 0, 0, 1, 0, 0, 0, 1] }; };
  // a photo with a reflection across four fields (light the filaments cannot explain) is never rated good
  seen = made.map(function (r, i) { return i === 3 || i === 4 || i === 9 || i === 10 ? r.map(function (x) { return x + 0.05; }) : r; });
  e.choose('cardFile', new File(['x'], 'glare.jpg', { type: 'image/jpeg' })); await e.sleep(50);
  e.click('cardNext'); await e.sleep(20);
  const glareText = $('cardResult').textContent;
  ok(!$('cardP3').hidden && /fit together only roughly|contradict/.test(glareText) && !/fit together well/.test(glareText) && glareText.indexOf(CL.t('card.glarenote')) >= 0,
    'Color card, step 3: a photo with a reflection is not rated good, and the result says why');
  e.click('cardBack'); await e.sleep(20); e.click('cardBack'); await e.sleep(20);
  ok(!$('cardP2').hidden && !$('cardShot').hidden, 'Color card: back at the screen for another photo');
  seen = made;
  e.choose('cardFile', new File(['x'], 'card.jpg', { type: 'image/jpeg' })); await e.sleep(50);
  ok(!$('cardPhoto').hidden && !$('cardNext').disabled, 'Color card, step 2: with the card found in the photo "Evaluate" is on');
  e.click('cardNext'); await e.sleep(20);
  ok(!$('cardP3').hidden && $('cardP2').hidden && $('cardNext').textContent === CL.t('card.apply') && !$('cardNext').disabled && !$('cardSave').hidden && !$('cardSave').disabled && $('cardPairs').children.length === 30,
    'Color card, step 3: 30 fields as photographed and as calculated, "Apply" and "Save reading" are on');
  ok($('cardResult').textContent.indexOf(CL.t('card.good', { n: 15, p: 0 })) === 0 && $('cardX').innerHTML.length > 100, 'Color card, step 3: a clean reading is rated good and the report is shown');
  ok(!e.store[CARD] && !e.store['lithochroma.expert.v1'], 'Color card: nothing is stored before "Apply"');
  // saving the reading as a file applies nothing
  e.click('cardSave'); await e.sleep(50);
  const file = JSON.parse(await e.fileText(e.downloads[e.downloads.length - 1]));
  ok(/^lithochroma_colorcard_/.test(e.downloads[e.downloads.length - 1].name) && file.kind === 'settings' && Object.keys(file.calibration).length === 4 && file.expert && file.expert.readings.length === 30 && !e.store[CARD],
    'Color card: "Save reading" writes a settings file with the reading and its values, and still stores nothing');
  e.click('cardBack'); await e.sleep(20);
  ok(!$('cardP2').hidden && $('cardP3').hidden, 'Color card: "Back" from the result returns to the photo');
  e.click('cardNext'); await e.sleep(20);
  e.click('cardNext'); await e.sleep(50); // "Apply" (in the stand-in: its own storage, no server)
  const lib = JSON.parse(e.store[CARD] || '{}'), keys = ['white|#ffffff|4', 'cyan|#0086d6|7.2', 'magenta|#ec008c|3.9', 'yellow|#f4ee2a|6.2'];
  ok(!$('cardDlg').open && Object.keys(lib).sort().join() === keys.slice().sort().join() && ['white', 'cyan', 'magenta', 'yellow'].every(function (r, i) { return lib[keys[i]].every(function (a, ch) { return Math.abs(a - tr[r][ch]) < 0.01; }); }),
    'Color card applied: the dialog closes and the four filaments are stored under role, color and TD with the values of the print');
  const xl = JSON.parse(e.store['lithochroma.expert.v1'] || '{}');
  ok(Object.keys(xl).length === 1 && xl[Object.keys(xl)[0]].readings.length === 30 && xl[Object.keys(xl)[0]].cell === 0.4, 'Color card applied: the reading itself is kept as well, for the report');
  ok($('cardStatus') ? $('cardStatus').textContent !== status0 : true, 'Color card applied: the status on the tab changes');
  CL.photoDots = realDots; CL.photoRead = realRead;
  e.loadImage('p.jpg', 600, 400); await e.sleep(300);
  ok(e.CL.peek().bands.every(function (b) { return b.src === 'card'; }), 'Color card applied: the next print is computed with the measured values');
  // a filament changed afterwards has no measurement
  set(e, 'pro', true); await e.sleep(250); set(e, 'cyan_td', 6); await e.sleep(350);
  ok(e.CL.peek().bands[0].src !== 'card' && e.CL.peek().bands[1].src === 'card', 'Color card: a filament whose TD is changed afterwards is no longer the measured one, the others are');
  // the old card with 10 fields can still be read: it starts at the photo
  e.click('cardOld'); await e.sleep(20);
  ok($('cardDlg').open && !$('cardP2').hidden && $('cardBack').hidden && $('cardTitle').textContent === CL.t('card.old.title') && $('cardSave').hidden, 'Old card with 10 fields: only read, the dialog starts at the photo');
  e.click('cardCancel'); await e.sleep(20);
  ok(!$('cardDlg').open && fetched === 0, 'Color card: "Cancel" closes the dialog; opened as a file, the page made no request');
};

// Known results for the stand-in's synthetic picture (see S.photo). When a change of the solver, of the automatic
// settings or of the starting values is meant, run  node tests/app.js photo  and enter what it prints.
const GOLD = { first: '7b4342845bd41f20', fitted: '6/1.2/ede8ff5439f2aa55' };

/** Runs the scenarios (all, or the one named) and returns { count, fails }. */
async function run(only) {
  boot = require('./dom.js');
  const names = Object.keys(S).filter(function (n) { return !only || n === only; });
  if (!names.length) { console.log('No scenario "' + only + '". There are: ' + Object.keys(S).join(', ')); return { count: 0, fails: 1 }; }
  for (const n of names) {
    try { await S[n](); } catch (err) { ok(false, 'Scenario "' + n + '" stopped: ' + (err && err.stack || err)); }
  }
  return { count: count, fails: fails };
}
module.exports = run;
if (require.main === module) {
  run(process.argv[2]).then(function (r) {
    console.log(r.fails ? '\n' + r.fails + ' of ' + r.count + ' page check(s) failed' : '\nPage: all ' + r.count + ' checks passed');
    process.exit(r.fails ? 1 : 0);
  });
}
