/* LithoChroma – user interface */
(function () {
  'use strict';
  const CL = window.CL;
  const $ = function (id) { return document.getElementById(id); };
  // v4: values from v3 are not carried over. There, settings could have been saved shifted out of place,
  // because the browser restored form values one after another in order after a reload.
  const STORE = 'lithochroma.settings.v4', MODEL = 3; // MODEL: version of the model default values.
  const t = CL.t, dec = CL.dec;
  const ROLES = ['white', 'grey', 'black', 'cyan', 'magenta', 'yellow'];
  const label = function (n) { return t('fil.' + n); };
  // decimal separator of the current language, for numbers formatted with a dot
  const DEC = function () { return CL.LANG === 'de' ? ',' : '.'; };

  // Starting values – please replace TD with the values of your own filaments
  const DEFAULTS = {
    pro: false, nozzle: 0.4, zone: 5, goal: 0, auto_zone: 0, auto_range: 0, td_from: 0.2, td_to: 10, td_step: 0.1, zoom: 1, rot: 0, offX: 0, offY: 0, height: 66.7, lock: true,
    mirror: false, ev: 0, contrast: 1, sat: 1, autolevel: true,
    // slicer slot per filament; counted through the filaments in use, see syncSlots()
    white_slot: 1, cyan_slot: 2, magenta_slot: 3, yellow_slot: 4, grey_slot: 5, black_slot: 6,
    swap: 60, // seconds per filament change, only for the time estimate
    white_db: 'generic-white', grey_db: 'generic-grey', black_db: 'generic-black', cyan_db: 'generic-cyan', magenta_db: 'generic-magenta', yellow_db: 'generic-yellow',
    white_on: true, white_hex: '#ffffff', white_name: 'White', white_td: 4.0,
    grey_on: false, grey_hex: '#8c8c8c', grey_name: 'Gray', grey_td: 2.0,
    black_on: false, black_hex: '#000000', black_name: 'Black', black_td: 0.6,
    cyan_hex: '#0086d6', cyan_name: 'Cyan', cyan_td: 7.2,
    magenta_hex: '#ec008c', magenta_name: 'Magenta', magenta_td: 3.9,
    yellow_hex: '#f4ee2a', yellow_name: 'Yellow', yellow_td: 6.2,
    // Color strength 5: fitted to two real prints of the same image (Bambu Lab PLA Basic CMYK and
    // eSUN PLA+ CMYK, photographed backlit). With the earlier 0.8 the model took the color filaments
    // for far too weak, stacked too many color layers and the prints came out oversaturated.
    // Phone photos exaggerate saturation, so this is a rough fit (plausible range about 4 to 8).
    tau: 1, power: 5,
    width: 100, frame: 2, res: 0.2, cell: 0.4,
    layer: 0.1, first: 0.2, baseLayers: 1, tmin: 0.2, tmax: 1.8, fine: false, cover_on: false, cover: 0.6, skin_lvl: 0, swap_on: false, lamp: 6500,
  };

  // Fine color zone: half the layer height, more layers allowed in return
  const ZONE_MAX = 10, ZONE_MAX_FINE = 14;
  // Thinnest layer a common 0.4 mm nozzle profile prints. The fine color zone never goes below it.
  const MIN_LAYER = 0.08;
  // Preview only: how far the relief spreads light sideways, as a share of its thickness (estimate, not measured).
  // Not applied when the smooth side faces the viewer (mirrored), because the color zone is then in front.
  // 0.2: a test print still showed single 0.75 mm cells under 2 mm of relief, so the blur is well below one cell there.
  const SCATTER = 0.2;
  const RANGE_MIN = 1.2; // least relief (mm) the automatic fit suggests
  const inputs = Array.prototype.slice.call(document.querySelectorAll('[data-p]'));
  let source = null, view = 'sim', state = null, timer = 0;
  // Compare view: share of the width (0..1) that shows the original, left of the dividing line
  let split = 0.5;
  // For checks from the browser console and for comparing a print photo with what was computed: the current result
  // ({ v, g, data, sol, carrier, bands, ... }) or null.
  CL.peek = function () { return state; };

  // ---------- Settings ----------
  function load() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {};
      // the earlier default value of the color strength (3) was clearly too strong
      // earlier defaults of the color strength (3, then 0.8) move to the current one
      if (saved.model !== MODEL && (saved.power === 3 || saved.power === 0.8)) saved.power = DEFAULTS.power;
      // the earlier coarse grid (0.25 mm pixels, 0.8 mm color cells) showed as blocks: move it to the finer default
      if (!saved.grid && saved.res === 0.25 && saved.cell === 0.8) { saved.res = DEFAULTS.res; saved.cell = DEFAULTS.cell; }
      // skin tones as fine lines were the default (level 3) for a few hours on 2026-12-07 and are off again:
      // settings saved until then go back to off once
      if (!saved.skin0) saved.skin_lvl = DEFAULTS.skin_lvl;
    } catch (e) { /* continue without storage */ }
    const all = checkDb(Object.assign({}, DEFAULTS, saved));
    // Keep to the limits of the TD stairs for older saved values as well
    all.td_from = Math.max(CL.TD_STAIRS_MIN, Math.min(CL.TD_STAIRS_TOP, parseFloat(all.td_from) || CL.TD_STAIRS_MIN));
    all.td_to = Math.max(CL.TD_STAIRS_MIN, Math.min(CL.TD_STAIRS_TOP, parseFloat(all.td_to) || CL.TD_STAIRS_TOP));
    apply(all);
  }
  function apply(v) {
    inputs.forEach(function (el) {
      const k = el.dataset.p;
      if (!(k in v)) return;
      if (el.type === 'checkbox') el.checked = !!v[k]; else el.value = v[k];
    });
    $('zone').max = $('fine').checked ? ZONE_MAX_FINE : ZONE_MAX;
    showRanges();
  }
  function read() {
    const v = {};
    inputs.forEach(function (el) {
      const k = el.dataset.p;
      if (el.type === 'checkbox') v[k] = el.checked;
      else if (el.dataset.str) v[k] = el.value;
      else if (el.type === 'number' || el.type === 'range' || el.tagName === 'SELECT') {
        let n = parseFloat(el.value);
        if (!isFinite(n)) n = DEFAULTS[k];
        if (el.min) n = Math.max(parseFloat(el.min), n);
        if (el.max) n = Math.min(parseFloat(el.max), n);
        v[k] = n;
      } else v[k] = el.value;
    });
    try { localStorage.setItem(STORE, JSON.stringify(Object.assign({ model: MODEL, grid: 1, skin0: 1 }, v))); } catch (e) { /* does not matter */ }
    return v;
  }
  function showRanges() {
    document.querySelectorAll('.row input[type=range]').forEach(function (r) {
      const v = parseFloat(r.value);
      r.nextElementSibling.textContent = r.dataset.p === 'ev' ? (v > 0 ? '+' : '') + dec(v.toFixed(2)) : Math.round(v * 100) + t('pct');
      const rst = document.querySelector('.rst[data-reset="' + r.dataset.p + '"]');
      if (rst) rst.hidden = Math.abs(v - DEFAULTS[r.dataset.p]) < 1e-9;
    });
  }

  // ---------- Filament database ----------
  const DB = CL.FILAMENTS || [];
  const dbEntry = function (id) { return DB.find(function (e) { return e.id === id; }); };
  // The generic starting entries are named by role in the current language
  const isGeneric = function (e) { return e.kit === 'generic'; };
  const dbName = function (e) { return isGeneric(e) ? t('generic') + ' ' + label(e.role) : (e.brand ? e.brand + ' ' : '') + e.name; };
  // Name of the part in the 3MF: just the color. Product names differ per brand ("Key" for black) and confuse in the slicer.
  const partName = function (e) { return label(e.role); };
  document.querySelectorAll('select[data-role]').forEach(function (sel) {
    // Picking from the list applies color, TD and name
    sel.addEventListener('input', function () {
      const e = dbEntry(sel.value), r = sel.dataset.role, a = {};
      if (!e) return;
      a[r + '_hex'] = e.hex; a[r + '_td'] = e.td; a[r + '_name'] = partName(e);
      apply(a);
    });
  });
  // Whoever changes color or TD by hand has "Custom values". Not the part name: it is a label for the slicer,
  // so its field carries no data-role and leaves the list entry, the set and the optimization alone.
  document.querySelectorAll('input[data-role]').forEach(function (el) {
    el.addEventListener('input', function () { const a = {}; a[el.dataset.role + '_db'] = ''; apply(a); });
  });
  // Sets: one click applies all filaments of a set
  const KITS = CL.FILAMENT_KITS || {}, kitSel = $('kit');
  /** Solver tuning of the selected set (data/filaments.js); every set keeps its own, so tuning one leaves the others alone. */
  // Skin tones as fine lines: level 0 to 5 (0 = off, 3 = as calculated). The portrait test card prints all six
  // levels side by side, numbered; the level whose skin looks best is entered as skin_lvl.
  const SKIN_GAIN = [0, 0.5, 0.75, 1, 1.5, 2];
  function skinLevel() { return Math.max(0, Math.min(SKIN_GAIN.length - 1, Math.round(parseFloat($('skin_lvl').value) || 0))); }
  function tuning() {
    const lvl = skinLevel(), o = { skinScreen: skinTest || lvl > 0, skinScreenGain: SKIN_GAIN[lvl] || 1, lamp: CL.lampTint(parseFloat($('lamp').value)) };
    if (skinTest) { const mir = document.querySelector('[data-p="mirror"]'); o.skinScreenCols = mir && mir.checked ? SKIN_GAIN.slice().reverse() : SKIN_GAIN; }
    return Object.assign(CL.tuningFor(kitSel.value), o);
  }
  kitSel.addEventListener('input', function () {
    const a = {};
    DB.filter(function (e) { return e.kit === kitSel.value; }).forEach(function (e) {
      a[e.role + '_db'] = e.id; a[e.role + '_hex'] = e.hex; a[e.role + '_td'] = e.td; a[e.role + '_name'] = partName(e);
    });
    apply(a); syncKit(); clearOpt(); schedule(); cardStatus();
  });
  /** (Re)builds the option lists in the current language and keeps what is selected. */
  function relabelLists() {
    const fill = function (sel, items) {
      const keep = sel.value;
      sel.textContent = '';
      items.forEach(function (it) { const o = document.createElement('option'); o.value = it[0]; o.textContent = it[1]; sel.appendChild(o); });
      sel.value = keep;
    };
    document.querySelectorAll('select[data-role]').forEach(function (sel) {
      fill(sel, [['', t('custom.values')]].concat(DB.filter(function (e) { return e.role === sel.dataset.role; }).map(function (e) { return [e.id, dbName(e)]; })));
    });
    fill(kitSel, [['', t('kit.custom')]].concat(Object.keys(KITS).filter(function (k) { return DB.some(function (e) { return e.kit === k; }); })
      .map(function (k) { return [k, k === 'generic' ? t('kit.generic') : KITS[k]]; })));
    document.querySelectorAll('#nozzle option').forEach(function (o) { o.textContent = dec(o.value); });
  }
  relabelLists();
  /**
   * Part names that are still a default color name (in either language) follow the current language;
   * names the user typed stay as they are. A saved product name from the list (the default of earlier
   * versions) becomes the color name as well.
   */
  function syncNames() {
    const a = {};
    ROLES.forEach(function (r) {
      const el = document.querySelector('input[data-p="' + r + '_name"]'), cur = el ? el.value.trim() : '';
      DEFAULTS[r + '_name'] = label(r);
      const product = DB.some(function (e) { return e.role === r && !isGeneric(e) && dbName(e) === cur; });
      if (!cur || product || cur === t('fil.' + r, null, 'en') || cur === t('fil.' + r, null, 'de')) a[r + '_name'] = label(r);
    });
    apply(a);
  }
  /** Shows the set whose filaments are all currently selected (otherwise "Chosen individually"). */
  function syncKit() {
    const cur = function (role) { const s = document.querySelector('select[data-p="' + role + '_db"]'); return s ? s.value : ''; };
    let found = '', size = 0;
    Object.keys(KITS).forEach(function (k) {
      const es = DB.filter(function (e) { return e.kit === k; });
      // if several sets match, the one with the most colors wins
      if (es.length > size && es.every(function (e) { return cur(e.role) === e.id; })) { found = k; size = es.length; }
    });
    kitSel.value = found;
    // shop link of the selected set, if there is one (CL.FILAMENT_LINKS in data/filaments.js)
    const url = (CL.FILAMENT_LINKS || {})[found];
    $('kitBuy').hidden = !url;
    if (url) $('kitBuyLink').href = url;
  }
  document.querySelectorAll('[data-role]').forEach(function (el) { el.addEventListener('input', function () { syncKit(); clearOpt(); cardStatus(); }); });

  /** Keep the saved selection only if color and TD still match the database entry. */
  function checkDb(v) {
    ROLES.forEach(function (r) {
      const e = dbEntry(v[r + '_db']);
      if (!e || String(e.hex).toLowerCase() !== String(v[r + '_hex']).toLowerCase() || Math.abs(e.td - parseFloat(v[r + '_td'])) > 1e-6) v[r + '_db'] = '';
    });
    return v;
  }

  // ---------- Image source ----------
  let fileName = '', fileError = false, imageSerial = 0; // imageSerial: counts loaded images
  function showFileName() {
    $('fileName').textContent = fileError ? t('file.err') : fileName ? t('file.cur', { name: fileName }) : t('file.none');
  }
  // Portrait test card: skin, lip and hair tones in six numbered columns. While it is loaded (skinTest) every
  // column gets its own strength of the skin screen (SKIN_GAIN), so one print shows all levels; the number
  // above the column that looks best is what the user enters as the level.
  let skinTest = false, skinTestNext = false;
  function loadSkinTest() {
    const cols = SKIN_GAIN.length, FW = 50, FH = 40, LAB = 36, BAR = 10, cv = document.createElement('canvas');
    const tones = ['#f1d6c8', '#e4b9a0', '#cd9678', '#af7858', '#e1968c', '#d7b478'], rows = tones.length + 1;
    cv.width = cols * FW; cv.height = LAB + rows * FH + BAR;
    const x = cv.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, cv.width, cv.height); // the white strip and the black bar keep the automatic contrast from shifting the tones
    x.fillStyle = '#000000'; x.fillRect(0, cv.height - BAR, cv.width, BAR);
    x.font = 'bold 28px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let c = 0; c < cols; c++) {
      x.fillStyle = '#000000'; x.fillText(String(c), c * FW + FW / 2, LAB / 2 + 1);
      tones.forEach(function (tone, n) { x.fillStyle = tone; x.fillRect(c * FW, LAB + n * FH, FW, FH); });
      const gr = x.createLinearGradient(c * FW, 0, (c + 1) * FW, 0); // last row: light to tanned skin
      gr.addColorStop(0, '#f1d6c8'); gr.addColorStop(1, '#af7858');
      x.fillStyle = gr; x.fillRect(c * FW, LAB + tones.length * FH, FW, FH);
    }
    cv.toBlob(function (b) { skinTestNext = true; setFile(new File([b], 'portrait-test.png', { type: 'image/png' })); }, 'image/png');
  }
  function setFile(f) {
    if (!f || !/^image\//.test(f.type)) return;
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = function () { URL.revokeObjectURL(url); source = img; skinTest = skinTestNext; skinTestNext = false; imageSerial++; fileName = f.name; fileError = false; showFileName(); clearOpt(); plateBack(); if (skinTest) apply({ lock: true, width: 90 }); fitToImage(); compute(); queueAuto(true); };
    img.onerror = function () { URL.revokeObjectURL(url); fileError = true; showFileName(); };
    img.src = url;
  }

  // ---------- Automatic settings (simple mode) ----------
  // `light`: what the computation uses as the filament's color in transmitted light. For white that is a
  // warm tone, not the white the slicer shows (see CL.lightHex).
  // ---------- Color card calibration ----------
  // What the color card measured: absorption per filament, kept under role, color and TD value (CL.cardKey).
  // It is stored in this browser, and in data/calibration.json when the page comes from the local server
  // (node tools/serve.js): that file survives clearing the browser data and is shared by all browsers here.
  const CARD_STORE = 'lithochroma.card.v2', CARD_ROLES = ['white', 'cyan', 'magenta', 'yellow'];
  let cardLib = {}, cardFile = false, cardStamp = 0; // cardStamp: counts changes, so results that depend on it are redone
  try {
    cardLib = CL.cardLibClean(JSON.parse(localStorage.getItem(CARD_STORE) || 'null'));
    // the first version kept one set only: { abs: { role: [3] }, sig: { role: 'hex|td' } }
    const old = JSON.parse(localStorage.getItem('lithochroma.card.v1') || 'null');
    if (old && old.abs && old.sig) {
      const add = {};
      CARD_ROLES.forEach(function (r) { if (typeof old.sig[r] === 'string') add[r + '|' + old.sig[r]] = old.abs[r]; });
      cardLib = Object.assign(CL.cardLibClean(add), cardLib);
      localStorage.setItem(CARD_STORE, JSON.stringify(cardLib));
      localStorage.removeItem('lithochroma.card.v1');
    }
  } catch (e) { /* no calibration then */ }
  const cardSig = function (v, n) { return CL.cardKey(n, v[n + '_hex'], v[n + '_td']); };
  const cardAbs = function (v, n) { return cardLib[cardSig(v, n)] || null; };
  const cardLocal = /^https?:$/.test(location.protocol) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // Changes the file does not have yet: { set: { key: abs }, remove: [key] }. Kept across reloads, so a
  // change made while the server was not running reaches the file the next time it is.
  const CARD_PEND = 'lithochroma.card.pending', CARD_SYNCED = 'lithochroma.card.synced';
  let cardPend = { set: {}, remove: [] };
  try {
    const p = JSON.parse(localStorage.getItem(CARD_PEND) || 'null');
    if (p) cardPend = { set: CL.cardLibClean(p.set), remove: (Array.isArray(p.remove) ? p.remove : []).filter(function (k) { return typeof k === 'string'; }) };
  } catch (e) { /* nothing pending then */ }
  const cardStore = function () {
    try { localStorage.setItem(CARD_STORE, JSON.stringify(cardLib)); if (cardLocal) localStorage.setItem(CARD_PEND, JSON.stringify(cardPend)); } catch (e) { /* does not matter */ }
  };
  /** The file's library replaces this browser's (the file is what all tabs and browsers share). */
  function cardAdopt(lib) {
    const before = JSON.stringify(cardLib);
    cardLib = lib;
    if (JSON.stringify(cardLib) !== before) { cardStamp++; clearOpt(); schedule(); }
  }
  /** Sends the pending changes; the server merges them into the file and answers with the whole library. */
  function cardFlush() {
    if (!cardLocal || typeof fetch !== 'function') return;
    // a copy: cardPend goes on changing while the request is on its way
    const sent = { set: Object.assign({}, cardPend.set), remove: cardPend.remove.slice() };
    // nothing to send: only read, so that opening the page does not write the file
    const idle = !Object.keys(sent.set).length && !sent.remove.length;
    fetch('api/calibration', idle ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sent) })
      .then(function (r) { if (!r.ok) throw new Error('save'); return r.json(); })
      .then(function (d) {
        // what was changed while the request was on its way stays pending and goes on top
        const set = {}, remove = cardPend.remove.filter(function (k) { return sent.remove.indexOf(k) < 0; });
        Object.keys(cardPend.set).forEach(function (k) { if (sent.set[k] !== cardPend.set[k]) set[k] = cardPend.set[k]; });
        cardPend = { set: set, remove: remove };
        const lib = CL.cardLibClean(d && d.filaments);
        Object.keys(set).forEach(function (k) { lib[k] = set[k]; });
        remove.forEach(function (k) { delete lib[k]; });
        cardAdopt(lib); cardFile = true;
        try { localStorage.setItem(CARD_SYNCED, '1'); } catch (e) { /* does not matter */ }
        cardStore(); cardStatus();
        if (Object.keys(set).length || remove.length) cardFlush();
      })
      .catch(function () { cardFile = false; cardStatus(); });
  }
  /** A change of the library: set = { key: abs } to add, remove = [key] to delete. */
  function cardChanged(set, remove) {
    Object.keys(set).forEach(function (k) { cardLib[k] = set[k]; cardPend.set[k] = set[k]; cardPend.remove = cardPend.remove.filter(function (x) { return x !== k; }); });
    remove.forEach(function (k) { delete cardLib[k]; delete cardPend.set[k]; if (cardPend.remove.indexOf(k) < 0) cardPend.remove.push(k); });
    cardLib = CL.cardLibClean(cardLib);
    cardStamp++;
    // a running optimization would mix absorptions from before and after: start it again
    if (optRun) { optRun.cancel = true; optRun.silent = true; if (optRun.pool) optRun.pool.close(); queueAuto(true); }
    cardStore();
    cardFlush();
  }
  /** At the start, with the local server: bring this browser and the file together. */
  function cardSync() {
    if (!cardLocal || typeof fetch !== 'function') return;
    // the first time, what this browser already holds goes into the file; after that the file leads,
    // so an entry removed in another browser stays removed
    let first = true;
    try { first = !localStorage.getItem(CARD_SYNCED); } catch (e) { /* treat as first */ }
    if (first) Object.keys(cardLib).forEach(function (k) { if (!cardPend.set[k]) cardPend.set[k] = cardLib[k]; });
    cardFlush();
  }
  /** The measured absorption of a filament list entry, or null if it has none (or a malformed one). */
  function dbAbs(e) {
    const a = e && e.abs;
    return Array.isArray(a) && a.length === 3 && a.every(function (x) { return typeof x === 'number' && isFinite(x) && x >= 0 && x < 1000; }) ? a.slice() : null;
  }
  function fil(v, n) {
    const f = { id: n, hex: v[n + '_hex'], td: v[n + '_td'], name: v[n + '_name'] || label(n), slot: v[n + '_slot'] };
    // a database entry may bring its own measured values (absorption, light color); they only count while the entry is still selected
    const e = dbEntry(v[n + '_db']);
    // the user's own color card comes first, then what the filament list has measured, then the estimate
    const own = cardAbs(v, n), listed = e && dbAbs(e);
    if (own) { f.abs = own; f.src = 'card'; } else if (listed) { f.abs = listed; f.src = 'list'; }
    f.light = CL.lightHex({ hex: f.hex, light: e && e.light });
    // Gray and black are not on the card. Next to a measured white they keep the ratio their TD values give,
    // on the scale of the measurement: the model's scale (set by the residual transmission) and a measured
    // one are unrelated, and the solver works with the difference between a filament and the white.
    const mw = (n === 'grey' || n === 'black') ? (cardAbs(v, 'white') || dbAbs(dbEntry(v.white_db))) : null;
    if (mw) {
      const ew = dbEntry(v.white_db), tau = v.tau / 100, L = CL.LUM;
      const model = CL.absorb(CL.lightHex({ hex: v.white_hex, light: ew && ew.light }), v.white_td, tau, v.power);
      const s = (L[0] * mw[0] + L[1] * mw[1] + L[2] * mw[2]) / Math.max(1e-9, L[0] * model[0] + L[1] * model[1] + L[2] * model[2]);
      f.abs = CL.absorb(f.light, f.td, tau, v.power).map(function (a) { return a * s; });
    }
    return f;
  }
  const SLOT_ORDER = ['white', 'cyan', 'magenta', 'yellow', 'grey', 'black'];
  let slotNow = {}, slotShape = '';
  /**
   * Slicer slots count through the filaments in use, 1..n without gaps, in the order the user chose
   * (default: white, cyan, magenta, yellow, gray, black). Filaments that are not in use come after them
   * and their choice is disabled. Writes the numbers into v and into the selects.
   */
  function syncSlots(v) {
    const keys = ['white', 'grey', 'black'].filter(function (n) { return v[n + '_on']; });
    if (!keys.length) keys.push('white');
    const used = function (r) { return keys.indexOf(r) >= 0 || r === 'cyan' || r === 'magenta' || r === 'yellow'; };
    const num = function (r) { const x = parseFloat(v[r + '_slot']); return isFinite(x) ? x : 99; };
    const order = SLOT_ORDER.slice().sort(function (a, b) {
      return (used(a) ? 0 : 1) - (used(b) ? 0 : 1) || num(a) - num(b) || SLOT_ORDER.indexOf(a) - SLOT_ORDER.indexOf(b);
    });
    const n = order.filter(used).length, shape = order.map(function (r) { return used(r) ? r : '-'; }).join();
    order.forEach(function (r, i) {
      v[r + '_slot'] = i + 1; slotNow[r] = i + 1;
      const sel = document.querySelector('select[data-p="' + r + '_slot"]');
      if (!sel) return;
      if (shape !== slotShape) {
        // rebuild the choices only when the set of filaments in use changed
        sel.textContent = '';
        const add = function (value, text) { const o = document.createElement('option'); o.value = value; o.textContent = text; sel.appendChild(o); };
        if (used(r)) for (let k = 1; k <= n; k++) add(k, k); else add(i + 1, '–');
        sel.disabled = !used(r);
      }
      sel.value = i + 1;
    });
    slotShape = shape;
  }
  // Key filaments sorted by light transmission: the first one is the carrier
  function keyList(v) {
    let k = ['white', 'grey', 'black'].filter(function (n) { return v[n + '_on']; }).map(function (n) { return fil(v, n); });
    if (!k.length) k = [fil(v, 'white')];
    return k.sort(function (a, b) { return b.td - a.td; });
  }
  /** Carrier and color filaments. All colors share the `zone` layers of the color zone. */
  function filaments(v, zone) {
    const keys = keyList(v);
    const bands = ['cyan', 'magenta', 'yellow'].map(function (n) { return Object.assign(fil(v, n), { n: zone }); })
      .concat(keys.slice(1).map(function (k) { return Object.assign(k, { n: zone, key: true }); }));
    return { carrier: keys[0], bands: bands, keys: keys };
  }
  /** Derives all detail settings from nozzle, color buildup and TD values. */
  function autoSettings(v) {
    // auto_zone / auto_range: result of the optimization for the current image (0 = rule of thumb below)
    const zone = v.auto_zone >= 2 ? Math.round(v.auto_zone) : 5, target = 8; // targeted brightness range 1 : 8
    const f = filaments(v, zone);
    const h = 0.1;
    const P = { carrier: f.carrier, bands: f.bands, zone: zone, tau: v.tau / 100, k: v.power, h: h };
    const a = CL.absorbOf(f.carrier, P.tau, P.k);
    // Relief only as thick as needed: what the color zone already darkens, the relief does not have to do.
    // At least 1.4 mm of headroom: every layer is one brightness step, below that the image gets steppy.
    let range = CL.carrierDepth(a, 1 / (target * CL.neutralMin(P)));
    range = Math.round(Math.min(3, Math.max(1.4, range)) / h) * h;
    if (v.auto_range > 0) range = v.auto_range;
    return {
      mirror: false, ev: 0, contrast: 1, sat: 1, frame: 2, res: 0.2, cell: Math.round(v.nozzle * 10) / 10,
      // tmax from the tmin that geometry() rounds to (0.24 mm at 0.08 and 0.12 mm layers), so the range survives the round trip
      layer: h, first: 0.2, baseLayers: 1, zone: zone, tmin: 0.2, tmax: Math.round((Math.max(1, Math.round(0.2 / h)) * h + range) * 1000) / 1000, fine: false, cover: 0.6,
    };
  }
  // ---------- Pro settings kept while beginner mode is on ----------
  // Beginner mode writes the automatic values into the fields (see compute) and the next read() saves them, so
  // one click on the mode switch would wipe what the user had set in pro mode. The switch to beginner therefore
  // keeps those values under a key of their own, and the switch back to pro returns them. Which values: the keys
  // autoSettings() returns, so the two cannot drift apart. With nothing kept (first switch to pro, storage
  // blocked or full) the automatic values stay in the fields.
  const PRO_KEPT = STORE + '.pro';
  function proKeptDrop() { try { localStorage.removeItem(PRO_KEPT); } catch (e) { /* nothing was kept then */ } }
  function proKeptSave(keep) {
    // Remove first: if the new values cannot be written (storage full), older ones must not come back in their place
    try { localStorage.removeItem(PRO_KEPT); localStorage.setItem(PRO_KEPT, JSON.stringify(keep)); } catch (e) { /* nothing is kept then */ }
  }
  /** The kept values this version can use, or null. Like settingsLoad: only known keys, only values of the type the field gives (v: read()). */
  function proKeptRead(v) {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(PRO_KEPT) || 'null'); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') return null;
    const take = {};
    Object.keys(autoSettings(v)).forEach(function (k) {
      const x = d[k];
      if (typeof x !== typeof v[k] || (typeof x === 'number' && !isFinite(x)) || (typeof x === 'string' && x.length > 200)) return;
      take[k] = x;
    });
    return Object.keys(take).length ? take : null;
  }
  const proSwitch = document.querySelector('[data-p="pro"]');
  // Only a click on the switch counts. Reset and a settings file change the mode as well, but they replace the settings.
  proSwitch.addEventListener('input', function () {
    const v = read();
    if (!v.pro) {
      // compute() has not run yet: the fields still hold the pro values
      const keep = {};
      Object.keys(autoSettings(v)).forEach(function (k) { keep[k] = v[k]; });
      proKeptSave(keep);
      return;
    }
    const kept = proKeptRead(v);
    if (kept) {
      apply(kept);
      const now = read(); // saved at once, before the kept copy goes
      // The list of suggestions marks one as applied. It stays only if color zone and relief are back at that one;
      // after a run in beginner mode they are not, and the button "Optimize" offers a run for the pro settings.
      const e = optResult && optResult.picks[GOAL_W[now.goal] ? now.goal : 0];
      if (e && (e.zone !== now.zone || Math.abs(e.tmaxField - now.tmax) > 1e-6)) { dropAlt(); $('optMsg').textContent = ''; }
    }
    proKeptDrop();
    // compute() follows from the listener every setting has (see Events)
  });
  // In pro mode a new nozzle sets the color cell (see Events). The kept cell follows as well, or the switch back
  // to pro would bring the cell of the old nozzle.
  $('nozzle').addEventListener('input', function () {
    if (proSwitch.checked) return;
    const v = read(), kept = proKeptRead(v);
    if (kept && 'cell' in kept) { kept.cell = autoSettings(v).cell; proKeptSave(kept); }
  });
  // ---------- Computation ----------
  function geometry(v) {
    let res = v.res, warn = '';
    const estY = v.height;
    if ((v.width / res) * (estY / res) > 1.2e6) {
      res = Math.sqrt(v.width * estY / 1.2e6);
      warn = t('warn.res', { r: dec(res.toFixed(2)) });
    }
    const X = Math.max(8, Math.round(v.width / res));
    const Yt = Math.max(8, Math.round(v.height / res));
    const F = Math.max(1, Math.min(Math.round(v.frame / res), Math.floor((Math.min(X, Yt) - 2) / 2)));
    const iw = X - 2 * F, ih = Yt - 2 * F;
    const h = v.layer;
    // Cover layer: additional carrier filament between color zone and viewer, so that the colors do not
    // show through without light. The viewer normally sees the relief side (then the relief gets thicker
    // everywhere by the cover layer), with “Mirror” the smooth underside (then the base does).
    // The brightness range (tmax - tmin) stays the same, the light just has to pass through more material.
    const cover = v.cover_on ? Math.max(1, Math.round(v.cover / h)) * h : 0;
    const coverRelief = v.mirror ? 0 : cover, coverBase = v.mirror ? cover : 0;
    const tmin = Math.max(1, Math.round(v.tmin / h)) * h + coverRelief;
    const tmax = Math.max(tmin + h, Math.round(v.tmax / h) * h + coverRelief);
    return {
      X: X, Y: ih + 2 * F, F: F, iw: iw, ih: ih, res: res, warn: warn,
      m: Math.max(1, Math.round(v.cell / res)), h: h, hz: v.fine ? Math.min(h, Math.max(h / 2, MIN_LAYER)) : h, zone: Math.max(1, Math.round(v.zone)),
      base: v.first + (Math.round(v.baseLayers) - 1) * h + coverBase, baseLayers: Math.round(v.baseLayers) + Math.round(coverBase / h),
      cover: cover, coverRelief: coverRelief,
      tmin: tmin, tmax: tmax,
    };
  }

  function readPixels(g, v) {
    const c = document.createElement('canvas'); c.width = g.iw; c.height = g.ih;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.fillRect(0, 0, g.iw, g.ih);
    x.imageSmoothingQuality = 'high';
    if (v.mirror) { x.translate(g.iw, 0); x.scale(-1, 1); }
    // Crop: the image fills the frame completely (even when rotated). With the format of the photo that is the
    // whole photo; only a different format cuts something off, and the offset says where. The zoom of the
    // preview is a magnifier for looking and never changes what is exported.
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    const th = v.rot * Math.PI / 180, ac = Math.abs(Math.cos(th)), as = Math.abs(Math.sin(th));
    const needX = g.iw * ac + g.ih * as, needY = g.iw * as + g.ih * ac;
    const cover = Math.max(needX / sw, needY / sh);
    g.slackX = sw * cover - needX; g.slackY = sh * cover - needY;
    x.translate(g.iw / 2, g.ih / 2); x.rotate(th);
    x.translate(-v.offX * g.slackX / 2, -v.offY * g.slackY / 2);
    x.scale(cover, cover);
    x.drawImage(source, -sw / 2, -sh / 2);
    const px = x.getImageData(0, 0, g.iw, g.ih).data;
    const lut = new Float32Array(256);
    for (let i = 0; i < 256; i++) lut[i] = CL.srgbToLin(i / 255);
    const out = new Float32Array(g.iw * g.ih * 3), gain = Math.pow(2, v.ev);
    // Automatic tonal range: pull the darkest and the brightest spot of the image to black and white, so a
    // dull photo uses the whole brightness range of the print. Half a percent of the pixels may clip on
    // either side; an image that is already full range, or almost uniform, is left alone.
    let lo = 0, stretch = 1;
    if (v.autolevel) {
      const hist = new Uint32Array(256), n = px.length / 4;
      for (let p = 0; p < px.length; p += 4) {
        const y = 0.2126 * lut[px[p]] + 0.7152 * lut[px[p + 1]] + 0.0722 * lut[px[p + 2]];
        hist[Math.min(255, Math.round(CL.linToSrgb(y) * 255))]++;
      }
      let i0 = 0, i1 = 255;
      for (let acc = 0; i0 < 255 && acc + hist[i0] <= n * 0.005; i0++) acc += hist[i0];
      for (let acc = 0; i1 > 0 && acc + hist[i1] <= n * 0.005; i1--) acc += hist[i1];
      const l0 = CL.srgbToLin(i0 / 255), l1 = CL.srgbToLin(i1 / 255);
      if (l1 - l0 > 0.05 && (l0 > 0.002 || l1 < 0.98)) { lo = l0; stretch = 1 / (l1 - l0); }
    }
    for (let p = 0, q = 0; p < px.length; p += 4, q += 3) {
      let r = lut[px[p]], gr = lut[px[p + 1]], b = lut[px[p + 2]];
      if (stretch !== 1 || lo) { r = Math.max(0, (r - lo) * stretch); gr = Math.max(0, (gr - lo) * stretch); b = Math.max(0, (b - lo) * stretch); }
      r *= gain; gr *= gain; b *= gain;
      if (v.sat !== 1) {
        const y = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
        r = y + (r - y) * v.sat; gr = y + (gr - y) * v.sat; b = y + (b - y) * v.sat;
      }
      if (v.contrast !== 1) { r = con(r); gr = con(gr); b = con(b); }
      out[q] = r < 0 ? 0 : r > 1 ? 1 : r; out[q + 1] = gr < 0 ? 0 : gr > 1 ? 1 : gr; out[q + 2] = b < 0 ? 0 : b > 1 ? 1 : b;
    }
    function con(val) {
      const s = (CL.linToSrgb(val) - 0.5) * v.contrast + 0.5;
      return CL.srgbToLin(s < 0 ? 0 : s > 1 ? 1 : s);
    }
    return out;
  }

  function compute() {
    const v = read();
    const modeChanged = document.body.classList.contains('pro') !== v.pro;
    document.body.classList.toggle('pro', v.pro);
    if (!v.pro) { const a = autoSettings(v); Object.assign(v, a); apply(a); }
    syncSlots(v);
    // Without an image there is nothing to calculate: the preview area shows how to start instead
    document.body.classList.toggle('noimage', !source);
    syncActions();
    if (!source) {
      const keys = keyList(v), noKey = !['white', 'grey', 'black'].some(function (n) { return v[n + '_on']; });
      state = null;
      $('keyHint').textContent = (noKey ? t('key.none') : '') + t('key.carrier', { name: keys[0].name }) +
        (keys.length > 1 ? t('key.more', { names: keys.slice(1).map(function (k) { return k.name; }).join(', ') }) : '');
      return;
    }
    const g = geometry(v);
    const data = readPixels(g, v);
    const zone = g.zone;
    const f = filaments(v, zone), carrier = f.carrier, bands = f.bands, keys = f.keys;
    const solveP = {
      carrier: carrier, bands: bands, zone: zone, tau: v.tau / 100, k: v.power, h: g.hz, tmin: g.tmin, tmax: g.tmax, m: g.m, cell: g.m * g.res, scatter: v.mirror ? 0 : SCATTER, thin: g.m * g.res, ...tuning(),
    };
    const sol = CL.solve({ w: g.iw, h: g.ih, data: data }, solveP);
    const zFlat = g.base + sol.zoneLayers * g.hz;
    state = { p: solveP, v: v, g: g, data: data, sol: sol, carrier: carrier, bands: bands, zFlat: zFlat, zone: zone, changes: CL.countChanges(sol), vol: volumes(g, sol, zFlat, carrier, bands), noKey: !['white', 'grey', 'black'].some(function (n) { return v[n + '_on']; }) };
    $('keyHint').textContent = (state.noKey ? t('key.none') : '') + t('key.carrier', { name: carrier.name }) +
      (keys.length > 1 ? t('key.more', { names: keys.slice(1).map(function (k) { return k.name; }).join(', ') }) : '');
    $('debugRow').hidden = false;
    render(); info(); syncFormat();
    // A change of the settings no longer starts the optimization by itself: the button next to the views does
    if (modeChanged && optResult) { showAlternatives(optResult.picks, GOAL_W[v.goal] ? v.goal : 0, optResult.tmin); $('optMsg').textContent = ''; }
    // A run that is going was started for other settings: it starts over, or its result would be applied to
    // settings it was not made for. Not during a test plate, which drives its own runs, and not after a
    // language switch (signature null), which changes no input.
    if (optRun && !optRun.cancel && !plateRunning && optBtnSig !== null && optBtnSignature(v) !== optBtnSig) queueAuto(true);
    optButton(v);
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(compute, ms || 140); }
  /** Export and optimization need an image; the TD stairs do not. Says so below the export button while none is loaded. */
  function syncActions() {
    ['export3mf', 'exportZip', 'optimise'].forEach(function (id) { $(id).disabled = !source; });
    const msg = $('exportMsg'), hint = t('exp.noimage');
    if (!source) msg.textContent = hint; else if (msg.textContent === hint) msg.textContent = '';
  }
  /** Volume per filament in mm³, straight from the solution (no mesh needed): bands by layers and cell area, the carrier is the rest. */
  function volumes(g, sol, zFlat, carrier, bands) {
    const px = g.res * g.res, vol = {};
    let relief = 0, colors = 0;
    for (let q = 0; q < sol.relief.length; q++) relief += sol.relief[q];
    const total = ((g.X * g.Y - g.iw * g.ih) * (zFlat + g.tmax) + relief + sol.relief.length * zFlat) * px;
    bands.forEach(function (b, i) {
      const cnt = sol.counts[i];
      let sum = 0; // layers × cell area in pixels
      for (let cj = 0; cj < sol.by; cj++) {
        const hpx = Math.min((cj + 1) * sol.m, g.ih) - cj * sol.m;
        for (let ci = 0; ci < sol.bx; ci++) sum += cnt[cj * sol.bx + ci] * (Math.min((ci + 1) * sol.m, g.iw) - ci * sol.m) * hpx;
      }
      vol[b.id] = sum * g.hz * px; colors += vol[b.id];
    });
    vol[carrier.id] = Math.max(0, total - colors);
    return vol;
  }
  const PLA = 1.24; // g/cm³, as for the TD stairs
  /** Weight of one filament in the current print, as text: "about 9.8 g". */
  function grams(f) {
    const gr = (state.vol[f.id] || 0) / 1000 * PLA;
    return dec(gr < 10 ? (Math.round(gr * 10) / 10).toFixed(1) : String(Math.round(gr))) + ' g';
  }
  /** Minutes as "45 min" or "1 h 20 min". */
  function duration(min) {
    min = Math.max(1, Math.round(min));
    return min < 90 ? min + ' min' : Math.floor(min / 60) + ' h ' + (min % 60 ? (min % 60) + ' min' : '');
  }
  function changeTime() { return duration(state.changes.changes * state.v.swap / 60).trim(); }

  // ---------- Display ----------
  function render() {
    const g = state.g, sol = state.sol, cv = $('view');
    cv.width = g.X; cv.height = g.Y;
    const ctx = cv.getContext('2d'), im = ctx.createImageData(g.X, g.Y), d = im.data;
    const to8 = function (lin) { return Math.round(CL.linToSrgb(lin) * 255); };
    let frame = [40, 42, 48];
    // Cover layer: with the same lamp the whole image is darker by what the extra carrier material absorbs.
    // The solver leaves that out (it changes neither colors nor the brightness range), so the preview adds it.
    const compare = view === 'compare';
    // From a distance: the preview averaged over about 0.8 mm to each side, roughly what the eye still
    // separates from one meter away. Shows what fine lines and single cells blend into; computed once per result.
    const far = view === 'far';
    if (far && !state.far) {
      const r = Math.max(1, Math.round(0.8 / g.res)), w = g.iw, h = g.ih;
      let a = sol.sim;
      for (let pass = 0; pass < 2; pass++) for (let dir = 0; dir < 2; dir++) {
        const o = new Float32Array(a.length), len = dir ? h : w, lines = dir ? w : h, st = dir ? w * 3 : 3;
        for (let l = 0; l < lines; l++) for (let c = 0; c < 3; c++) {
          const base = (dir ? l * 3 : l * w * 3) + c;
          let sum = 0;
          for (let i = -r; i <= r; i++) sum += a[base + Math.min(len - 1, Math.max(0, i)) * st];
          for (let i = 0; i < len; i++) { o[base + i * st] = sum / (2 * r + 1); sum += a[base + Math.min(len - 1, i + r + 1) * st] - a[base + Math.max(0, i - r) * st]; }
        }
        a = o;
      }
      state.far = a;
    }
    const dim = (view === 'sim' || far || compare) && g.cover > 0
      ? CL.absorbOf(state.carrier, state.v.tau / 100, state.v.power).map(function (a) { return Math.exp(-a * g.cover); }) : [1, 1, 1];
    if (view === 'sim' || far || compare) frame = sol.frameSim.map(function (x, c) { return to8(x * dim[c]); });
    // dividing line in canvas pixels, kept inside the image (the frame is the same on both sides)
    const lineX = compare ? g.F + Math.round(split * g.iw) : 0;
    if (view === 'relief') frame = [0, 0, 0];
    // Without light (estimate): the carrier reflects room light in its own color; the color zone shows
    // through it only as far as light gets down to it and back, i.e. twice through whatever lies on the
    // viewer's side (the relief, or the base when mirrored).
    const unlit = view === 'unlit', aW = unlit ? CL.absorbOf(state.carrier, state.v.tau / 100, state.v.power) : null;
    const cw = unlit ? CL.hexToLin(state.carrier.hex) : null;
    if (unlit) frame = cw.map(to8);
    const vi = ['cyan', 'magenta', 'yellow'].indexOf(view);
    const tint = vi >= 0 ? CL.hexToLin(state.bands[vi].hex) : null;
    const cnt = tint ? sol.counts[vi] : null;
    // Compare: both sides are computed once per result (state is new after every computation), moving the
    // line only copies them. The full loop on every pointer move would stall on large images.
    if (compare && !state.cmp) state.cmp = [state.data, sol.sim].map(function (src, side) {
      const m = ctx.createImageData(g.X, g.Y), e = m.data, k = side ? dim : [1, 1, 1];
      for (let j = 0; j < g.Y; j++) for (let i = 0; i < g.X; i++) {
        const o = (j * g.X + i) * 4, ii = i - g.F, jj = j - g.F;
        let r = frame[0], gr = frame[1], b = frame[2];
        if (ii >= 0 && jj >= 0 && ii < g.iw && jj < g.ih) { const q = (jj * g.iw + ii) * 3; r = to8(src[q] * k[0]); gr = to8(src[q + 1] * k[1]); b = to8(src[q + 2] * k[2]); }
        e[o] = r; e[o + 1] = gr; e[o + 2] = b; e[o + 3] = 255;
      }
      return m;
    });
    if (compare) { ctx.putImageData(state.cmp[0], 0, 0); ctx.putImageData(state.cmp[1], 0, 0, lineX, 0, g.X - lineX, g.Y); }
    else for (let j = 0; j < g.Y; j++) for (let i = 0; i < g.X; i++) {
      const o = (j * g.X + i) * 4, ii = i - g.F, jj = j - g.F;
      let r = frame[0], gr = frame[1], b = frame[2];
      if (ii >= 0 && jj >= 0 && ii < g.iw && jj < g.ih) {
        const q = jj * g.iw + ii;
        if (view === 'sim') { r = to8(sol.sim[q * 3] * dim[0]); gr = to8(sol.sim[q * 3 + 1] * dim[1]); b = to8(sol.sim[q * 3 + 2] * dim[2]); }
        else if (far) { r = to8(state.far[q * 3] * dim[0]); gr = to8(state.far[q * 3 + 1] * dim[1]); b = to8(state.far[q * 3 + 2] * dim[2]); }
        else if (view === 'orig') { r = to8(state.data[q * 3]); gr = to8(state.data[q * 3 + 1]); b = to8(state.data[q * 3 + 2]); }
        else if (view === 'relief') { r = gr = b = Math.round(255 * (1 - (sol.relief[q] - g.tmin) / (g.tmax - g.tmin))); }
        else if (unlit) {
          const e = sol.relief[q] - g.tmin, cover = state.v.mirror ? g.base : sol.relief[q], px3 = [0, 0, 0];
          for (let c = 0; c < 3; c++) {
            const zoneC = Math.min(1, sol.sim[q * 3 + c] * Math.exp(aW[c] * e)); // color of the zone alone
            const vis = Math.exp(-2 * aW[c] * cover);
            px3[c] = to8(cw[c] * (1 - vis + vis * zoneC * zoneC));
          }
          r = px3[0]; gr = px3[1]; b = px3[2];
        }
        else {
          const a = cnt[((jj / sol.m) | 0) * sol.bx + ((ii / sol.m) | 0)] / state.bands[vi].n;
          r = to8(1 + (tint[0] - 1) * a); gr = to8(1 + (tint[1] - 1) * a); b = to8(1 + (tint[2] - 1) * a);
        }
      }
      d[o] = r; d[o + 1] = gr; d[o + 2] = b; d[o + 3] = 255;
    }
    if (!compare) ctx.putImageData(im, 0, 0);
    if (compare) {
      // line and handle in screen pixels: u = canvas pixels per screen pixel
      const u = 1 / Math.max(1e-6, Math.min(cv.clientWidth / g.X, cv.clientHeight / g.Y) || 1), cy = g.Y / 2, R = 13 * u;
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(lineX - 2 * u, 0, 4 * u, g.Y);
      ctx.fillStyle = '#fff'; ctx.fillRect(lineX - u, 0, 2 * u, g.Y);
      ctx.beginPath(); ctx.arc(lineX, cy, R, 0, 2 * Math.PI); ctx.fill();
      ctx.lineWidth = 1.5 * u; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.stroke();
      ctx.fillStyle = '#222'; ctx.beginPath();
      ctx.moveTo(lineX - 9 * u, cy); ctx.lineTo(lineX - 3 * u, cy - 5 * u); ctx.lineTo(lineX - 3 * u, cy + 5 * u); ctx.closePath();
      ctx.moveTo(lineX + 9 * u, cy); ctx.lineTo(lineX + 3 * u, cy - 5 * u); ctx.lineTo(lineX + 3 * u, cy + 5 * u); ctx.closePath();
      ctx.fill();
    }
    // Scale simulation and original smoothly, layer maps show the real cells
    cv.style.imageRendering = tint ? 'pixelated' : 'auto';
  }

  function layerPlan() {
    const g = state.g, c = state.carrier;
    let z = g.baseLayers;
    const rows = [[c, 1, z, t('plan.base')]];
    const all = { hex: 'linear-gradient(90deg,' + state.bands.map(function (b) { return b.hex; }).join(',') + ')', name: state.bands.map(function (b) { return b.name; }).join(' / ') };
    rows.push([all, z + 1, z + state.zone, t('plan.zone', { name: c.name })]); z += state.zone;
    rows.push([c, z + 1, z + Math.round(g.tmax / g.h), t('plan.relief')]);
    return rows;
  }
  /** Cross-section through the middle image row as SVG: x in pixels, y in mm (so exaggerated in height, but
      with the layers in the right proportion). Position of the color layers as in the mesh: sol.lo/sol.hi per cell. */
  function crossSection() {
    const g = state.g, sol = state.sol, zF = state.zFlat, W = g.iw, H = zF + g.tmax;
    const jj = g.ih >> 1, cj = Math.min(sol.by - 1, (jj / sol.m) | 0), n = function (x) { return Math.round(x * 1000) / 1000; };
    const step = Math.max(1, Math.ceil(W / 400));
    let pts = '0,0 ' + W + ',0 ' + W + ',' + n(zF + sol.relief[jj * W + W - 1]);
    for (let i = W - 1; i >= 0; i -= step) pts += ' ' + (i + 0.5) + ',' + n(zF + sol.relief[jj * W + i]);
    pts += ' 0,' + n(zF + sol.relief[jj * W]);
    let s = '<svg class="cut" viewBox="0 0 ' + W + ' ' + n(H) + '" preserveAspectRatio="none" role="img" aria-label="' + esc(t('cut.aria')) + '">' +
      '<g transform="translate(0,' + n(H) + ') scale(1,-1)"><polygon fill="' + esc(state.carrier.hex) + '" points="' + pts + '"/>';
    state.bands.forEach(function (band, b) {
      const lo = sol.lo[b], hi = sol.hi[b];
      for (let ci = 0; ci < sol.bx; ci++) {
        const c = cj * sol.bx + ci;
        if (hi[c] <= lo[c]) continue;
        let run = 1;   // merge identical neighboring cells into one rectangle
        while (ci + run < sol.bx && lo[c + run] === lo[c] && hi[c + run] === hi[c]) run++;
        const x0 = ci * sol.m, x1 = Math.min(W, (ci + run) * sol.m);
        if (x1 > x0) s += '<rect fill="' + esc(band.hex) + '" x="' + x0 + '" y="' + n(g.base + lo[c] * g.hz) + '" width="' + (x1 - x0) + '" height="' + n((hi[c] - lo[c]) * g.hz) + '"/>';
        ci += run - 1;
      }
    });
    return s + '</g></svg>';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /**
   * Facts below the preview. Beginner mode keeps it short: size, filament changes, filaments.
   * The slicer values follow in the window after the export; pro mode lists everything here.
   */
  function info() {
    const g = state.g, sol = state.sol, zFlat = state.zFlat;
    const mm = function (n) { return String(Math.round(n * 10) / 10).replace('.', DEC()); };
    // Layer heights accurate to 0.01 mm: with one decimal place 0.05 would be shown as 0.1
    const mm2 = function (n) { return String(Math.round(n * 100) / 100).replace('.', DEC()); };
    const fact = function (label, value, cls) { return '<span class="fact' + (cls ? ' ' + cls : '') + '"><small>' + label + '</small><b>' + value + '</b></span>'; };
    const layers = g.baseLayers + sol.zoneLayers + Math.round(g.tmax / g.h);
    const used = [state.carrier].concat(state.bands).sort(function (a, b) { return a.slot - b.slot; });
    let html = fact(t('info.size'), t('info.size.v', { w: mm(g.X * g.res), h: mm(g.Y * g.res), t: mm(zFlat + g.tmax) })) +
      fact(t('info.swaps'), t('info.swaps.v', { c: state.changes.changes, d: changeTime() }), 'simple-only') +
      fact(t('info.print'), t('info.print.v', { l: layers, c: state.changes.changes }) + t('info.print.time', { d: changeTime(), s: state.v.swap }), 'pro-only') +
      fact(t('info.slicer'), t('info.slicer.v', { h: mm2(g.h), f: mm2(state.v.first) }) +
        (g.hz < g.h ? t('info.range', { a: mm2(g.base), b: mm2(zFlat), h: mm2(g.hz) }) : ''), 'pro-only') +
      fact(t('info.fil'), used.map(function (f) { return '<span class="chip" style="background:' + esc(f.hex) + '"></span>' + f.slot + ' ' + esc(f.name) + ' <small>' + grams(f) + '</small>'; }).join(' '), 'wide');
    if (g.cover > 0) {
      // Brightness in transmitted light according to the computation model: the same absorption as in the solver
      const a = CL.absorbOf(state.carrier, state.v.tau / 100, state.v.power);
      const keep = CL.carrierLum(a, g.cover);
      html += fact(t('info.cover'), t('info.cover.simple', { t: mm2(g.cover), name: esc(state.carrier.name), p: Math.round(keep * 100) }), 'simple-only') +
        fact(t('info.cover'), t('info.cover.v', { t: mm2(g.cover), name: esc(state.carrier.name), side: t(g.coverRelief ? 'side.relief' : 'side.base'), p: Math.round(keep * 100) }), 'wide pro-only');
    }
    // which values the colors are calculated with, so a calibration can be seen to be in use
    html += fact(t('cal.title'), calLines([state.carrier].concat(state.bands), state.v), 'wide');
    // Details for pro mode
    html += fact(t('info.relief'), t('info.relief.v', { a: mm(g.tmin), b: mm(g.tmax), x: g.X, y: g.Y }), 'pro-only') +
      fact(t('info.cells'), t('info.cells.v', { x: sol.bx, y: sol.by, s: dec(Math.round(sol.m * g.res * 100) / 100) }), 'pro-only') +
      fact(t('info.contrast'), '1 : ' + (sol.contrast < 100 ? mm(sol.contrast) : Math.round(sol.contrast).toLocaleString(CL.locale())), 'pro-only') +
      fact(t('info.changes'), t('info.changes.v', { l: state.changes.layers, m: state.changes.most }), 'pro-only');
    let plan = '';
    layerPlan().forEach(function (r) {
      plan += '<span class="chip" style="background:' + esc(r[0].hex) + '"></span>' + r[1] + (r[2] > r[1] ? '–' + r[2] : '') + ' ' + esc(r[0].name) + ' <small>' + esc(r[3]) + '</small> ';
    });
    html += '<span class="fact wide"><small>' + t('cut.label') + '</small>' + crossSection() + '</span>';
    ['cyan', 'magenta', 'yellow'].forEach(function (name, i) {
      const chip = document.querySelector('#views [data-view="' + name + '"] .chip');
      if (chip && state.bands[i]) chip.style.background = state.bands[i].hex;
    });
    html += '<span class="fact wide pro-only"><small>' + t('info.plan') + '</small><span class="plan">' + plan + '</span></span>';
    if (g.warn) html += '<span class="warn">' + g.warn + '</span>';
    if (sol.contrast < 4) html += '<span class="warn">' + t('warn.flat', { c: mm(sol.contrast) }) + '</span>';
    // pale warm tints (skin) the set cannot mix: say so before the user prints a portrait
    const skin = state.data && sol.sim ? CL.skinMiss({ w: g.iw, h: g.ih, data: state.data }, sol, 12, 0.06, 7) : 0;
    if (skin > 0.1) html += '<span class="warn">' + t('warn.skin', { p: Math.round(skin * 100) }) + '</span>';
    if (state.carrier.td < 1.5) html += '<span class="warn">' + t('warn.carrier', { name: esc(state.carrier.name), td: mm(state.carrier.td) }) + '</span>';
    $('info').innerHTML = html;
    queueSwap();
  }

  // ---------- Filament swap hints (only with the checkbox "swap_on") ----------
  // After a result the tool solves a coarse copy of the image again with one filament replaced at a time: by
  // every measured filament of the same role in the list (other makers), by a filament half as strong, and by
  // every other completely measured set. What clearly lowers the color error is suggested below the preview.
  let swapRun = 0, swapTimer = 0;
  function queueSwap() {
    clearTimeout(swapTimer); swapRun++;
    const box = $('swapHints');
    if (!$('swap_on').checked || !state || !state.p) { box.hidden = true; box.textContent = ''; return; }
    box.hidden = false; box.textContent = t('swap.wait');
    const run = swapRun;
    swapTimer = setTimeout(function () { swapTest(run); }, 1500);
  }
  function swapTest(run) {
    // not while the automatic fitting is running: it uses every core, and its result replaces this one anyway
    if (optRun) { if (run === swapRun) swapTimer = setTimeout(function () { swapTest(run); }, 1000); return; }
    const g = state.g, p = state.p, v = state.v, src = state.data, box = $('swapHints');
    const f = Math.max(1, Math.ceil(g.iw / 220)), w = Math.floor(g.iw / f), h = Math.floor(g.ih / f);
    if (w < 8 || h < 8) { box.textContent = ''; return; }
    const data = new Float32Array(w * h * 3);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let dj = 0; dj < f; dj++) for (let di = 0; di < f; di++) sum += src[((j * f + dj) * g.iw + i * f + di) * 3 + c];
      data[(j * w + i) * 3 + c] = sum / (f * f);
    }
    const img = { w: w, h: h, data: data }, roles = ['white', 'cyan', 'magenta', 'yellow'];
    const carrierIsWhite = v.white_on && !v.grey_on && !v.black_on;
    const cur = function (r) { return r === 'white' ? p.carrier : p.bands[roles.indexOf(r) - 1]; };
    const withFil = function (map) { // map: role -> abs
      const q = Object.assign({}, p);
      if (map.white) q.carrier = Object.assign({}, p.carrier, { abs: map.white });
      q.bands = p.bands.map(function (b, n) { const r = roles[n + 1]; return n < 3 && map[r] ? Object.assign({}, b, { abs: map[r] }) : b; });
      return q;
    };
    const score = function (q) { const sol = CL.solve(img, q); return { err: CL.rate(img, sol, 12), skin: CL.skinMiss(img, sol, 12, 0.06) }; };
    const jobs = [];
    roles.forEach(function (r) {
      if (r === 'white' && !carrierIsWhite) return;
      CL.FILAMENTS.forEach(function (x) {
        if (x.role !== r || !x.abs || x.id === v[r + '_db']) return;
        const m = {}; m[r] = x.abs;
        jobs.push({ role: r, name: x.brand + ' ' + x.name, map: m });
      });
      if (r !== 'white') {
        const m = {}; m[r] = CL.absorbOf(cur(r), v.tau / 100, v.power).map(function (a) { return a * 0.5; });
        jobs.push({ role: r, weak: true, map: m });
      }
    });
    if (carrierIsWhite) Object.keys(CL.FILAMENT_KITS || {}).forEach(function (kit) {
      const m = {}; let n = 0;
      CL.FILAMENTS.forEach(function (x) { if (x.kit === kit && x.abs && roles.indexOf(x.role) >= 0) { m[x.role] = x.abs; n++; } });
      if (n === 4 && kit !== kitSel.value) jobs.push({ kit: CL.FILAMENT_KITS[kit], map: m });
    });
    let base = null, at = 0; const good = [];
    const step = function () {
      if (run !== swapRun) return; // a newer result has started its own test
      try {
        if (!base) base = score(p);
        else {
          const j = jobs[at++], s = score(withFil(j.map)), gain = 1 - s.err / base.err;
          if (gain >= 0.08 || (base.skin - s.skin >= 0.05 && gain > 0)) good.push(Object.assign({ gain: gain, skin: s.skin }, j));
        }
      } catch (e) { box.textContent = ''; return; }
      if (at < jobs.length) { box.textContent = t('swap.wait') + ' ' + Math.round(100 * at / jobs.length) + ' %'; setTimeout(step, 0); return; }
      good.sort(function (a, b) { return b.gain - a.gain; });
      const seen = {}, lines = [];
      good.forEach(function (j) {
        const key = j.kit ? 'kit' : j.role;
        if (seen[key] || lines.length >= 3) return;
        seen[key] = 1;
        const what = j.kit ? t('swap.kit', { name: esc(j.kit) }) : j.weak ? t('swap.weak', { role: t('fil.' + j.role) }) : t('swap.to', { role: t('fil.' + j.role), name: esc(j.name) });
        lines.push('<li>' + what + ' ' + t('swap.gain', { p: Math.round(j.gain * 100) }) + (base.skin - j.skin >= 0.05 ? ' ' + t('swap.skin', { a: Math.round(base.skin * 100), b: Math.round(j.skin * 100) }) : '') + '</li>');
      });
      box.innerHTML = lines.length ? '<b>' + t('swap.title') + '</b><ul>' + lines.join('') + '</ul><small>' + t('swap.note') + '</small>' : t('swap.none');
    };
    setTimeout(step, 0);
  }

  // ---------- Export ----------
  function parts() {
    const g = state.g;
    const m = CL.buildMeshes({ X: g.X, Y: g.Y, res: g.res, F: g.F, sol: state.sol, h: g.hz, base: g.base, tmax: g.tmax });
    const list = [{ fil: state.carrier, tris: m.carrier }];
    state.bands.forEach(function (b, i) { list.push({ fil: b, tris: m.bands[i] }); });
    // in slot order, so file names, messages and the 3MF read 1, 2, 3 …
    return list.sort(function (a, b) { return a.fil.slot - b.fil.slot; });
  }
  /** TD stairs: one single part, independent of the image and of the chosen filaments. */
  function stairsParts() {
    const v = read(), card = CL.tdStairs({ from: v.td_from, to: v.td_to, step: v.td_step });
    const m = CL.buildMeshes({ X: card.X, Y: card.Y, res: card.res, F: 0, sol: card.sol, h: 0.1, base: 0, tmax: 0 });
    return { list: [{ fil: { id: 'td-stairs', name: t('td.name'), hex: '#cccccc' }, tris: m.carrier }], card: card };
  }
  /** Color card: white, cyan, magenta and yellow as chosen, independent of the image. */
  function mixParts(x) {
    const v = read(), card = x ? CL.expertCard({ cell: Math.round(v.nozzle * 10) / 10 }) : CL.colorCard();
    const m = CL.buildMeshes({ X: card.X, Y: card.Y, res: card.res, F: 0, sol: card.sol, h: card.h, base: card.base, tmax: 0 });
    syncSlots(v);
    const fils = CARD_ROLES.map(function (n) { return fil(v, n); });
    // the same slot numbers as for the picture; only a white that is not in use there takes the first free one
    const taken = fils.slice(1).map(function (f) { return f.slot; });
    if (!v.white_on && (v.grey_on || v.black_on)) { let s = 1; while (taken.indexOf(s) >= 0) s++; fils[0].slot = s; }
    const list = fils.map(function (f, i) { return { fil: f, tris: i ? m.bands[i - 1] : m.carrier }; });
    return { list: list.sort(function (a, b) { return a.fil.slot - b.fil.slot; }), card: card };
  }
  function mixSummary(c) {
    return t('mix.summary', { w: c.X * c.res, h: c.Y * c.res, t: de(c.maxHeight), g: Math.max(1, Math.round(c.volume / 1000 * 1.24)) });
  }
  /**
   * One entry per filament: how much red, green and blue light it lets through (white: 1 mm, colors: one
   * layer of 0.1 mm), and whether that was measured with the color card or follows from color and TD value.
   */
  function calLines(fils, v) {
    const pct = function (x) { const p = Math.exp(-x) * 100; return p < 10 ? dec(Math.round(p * 10) / 10) : String(Math.round(p)); };
    return '<span class="cal"><small>' + t('cal.head') + '</small>' + fils.map(function (f, i) {
      const ab = CL.absorbOf(f, v.tau / 100, v.power), d = i ? 0.1 : 1;
      return '<span><span class="chip" style="background:' + esc(f.hex) + '"></span>' + esc(f.name) + ' <small>' + t('cal.line', { d: dec(d), r: pct(ab[0] * d), g: pct(ab[1] * d), b: pct(ab[2] * d) }) + ' · ' + t(f.src === 'card' ? 'cal.measured' : f.src === 'list' ? 'cal.listed' : f.abs ? 'cal.scaled' : 'cal.model') + '</small></span>';
    }).join('') + '</span>';
  }
  /** Says below the button which filaments run on measured values, and offers to remove them. */
  function cardStatus() {
    const v = read(), on = CARD_ROLES.filter(function (r) { return cardAbs(v, r); }), off = CARD_ROLES.filter(function (r) { return !cardAbs(v, r); });
    const names = function (l) { return l.map(label).join(', '); };
    $('cardState').textContent = !on.length ? '' : (off.length ? t('card.state.part', { names: names(on), lost: names(off) }) : t('card.state.all', { names: names(on) })) + ' ' + t(cardFile ? 'card.saved.file' : 'card.saved.browser');
    $('cardVals').innerHTML = on.length ? calLines(CARD_ROLES.map(function (r) { return fil(v, r); }), v) : '';
    $('cardClear').hidden = !xStatus() && !on.length;
  }

  // ---------- Expert mode ----------
  // The color card (CL.expertCard, 30 fields) is read from a photo like the old card with 10 fields. Its
  // readings are kept per set of filaments, and the figures are worked out from them each time
  // (CL.expertFit), so a later version can get more out of an old reading.
  const X_STORE = 'lithochroma.expert.v1';
  let xLib = {};
  try { xLib = xClean(JSON.parse(localStorage.getItem(X_STORE) || 'null')); } catch (e) { xLib = {}; }
  /** A stored reading of the expert card: only numbers of the expected shape are kept, anything else gives null. */
  function xCleanOne(r) {
    const N = CL.XCARD_FIELDS.length, num3 = function (a) { return Array.isArray(a) && a.length === 3 && a.every(function (x) { return typeof x === 'number' && isFinite(x) && x >= 0 && x <= 1; }); };
    if (!r || typeof r !== 'object' || !Array.isArray(r.readings) || r.readings.length !== N || !r.readings.every(num3)) return null;
    const round = function (a) { return a.map(function (x) { return Math.round(x * 1e5) / 1e5; }); };
    const out = { cell: typeof r.cell === 'number' && r.cell >= 0.2 && r.cell <= 1.2 ? r.cell : 0.4, date: typeof r.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(r.date) ? r.date : '', readings: r.readings.map(round), caps: null, stats: null };
    if (Array.isArray(r.caps) && r.caps.length === N && r.caps.every(num3)) out.caps = r.caps.map(round);
    if (Array.isArray(r.stats) && r.stats.length === N && r.stats.every(function (s) { return s && num3(s.mean) && num3(s.mod); })) out.stats = r.stats.map(function (s) { return { mean: round(s.mean), mod: round(s.mod) }; });
    return out;
  }
  function xClean(lib) {
    const out = {};
    if (!lib || typeof lib !== 'object') return out;
    Object.keys(lib).slice(0, 50).forEach(function (k) { if (k.length > 300 || !/^[a-z0-9|#./]+$/.test(k)) return; const r = xCleanOne(lib[k]); if (r) out[k] = r; });
    return out;
  }
  function xSave() { try { localStorage.setItem(X_STORE, JSON.stringify(xLib)); } catch (e) { /* does not matter */ } }
  /** The skin level whose strength of rows is nearest to the factor the card asks for. */
  function xLevel(gain) {
    let lvl = 0, bd = Infinity;
    if (gain > 0) for (let i = 1; i < SKIN_GAIN.length; i++) { const d = Math.abs(Math.log(SKIN_GAIN[i] / gain)); if (d < bd) { bd = d; lvl = i; } }
    return lvl;
  }
  /** What the expert card found (CL.expertFit), as plain numbers for the settings file: to be read, not read back in. */
  function xFigures(r, cell) {
    const F = CL.XCARD_FIELDS, name = function (id) { return F[id - 1].label; };
    const rd = function (x) { return typeof x === 'number' && isFinite(x) ? Math.round(x * 1e4) / 1e4 : null; }, r3 = function (a) { return a.map(rd); };
    const out = { note: 'Worked out from "expert", the readings of the full calibration card. For reading; loading the file ignores this part.', cellMm: cell, deviation: rd(r.rms), lossOfAllFields: r3(r.k), absorptionPerMm: {}, lightLetThrough: {}, layers: {} };
    CARD_ROLES.forEach(function (role, i) {
      out.absorptionPerMm[role] = r3(r.abs[role]);
      out.lightLetThrough[role + (i ? ', per 0.1 mm layer' : ', per 1 mm')] = r.abs[role].map(function (a) { return rd(Math.exp(-a * (i ? 0.1 : 1))); });
    });
    r.layers.forEach(function (l, f) { out.layers[CARD_ROLES[f + 1] + ', per layer in a stack of 1 / 2 / 3'] = l.map(rd); });
    out.stacks = r.mixes.map(function (m) { return { field: name(m.id), measuredByCalculated: r3(m.dev) }; });
    out.upsideDown = r.order.map(function (m) { return { field: name(m.b), against: name(m.a), ratio: r3(m.dev) }; });
    out.white = r.white.map(function (m) { return { mm: m.thick, measuredByCalculated: r3(m.dev) }; });
    out.rows = r.lines.map(function (m) { return { field: name(m.id), measuredByAreaBlend: r3(m.dev), thinnedColorByAreaBlend: rd(m.thin), rowsLeftToSee: rd(m.mod) }; });
    out.blur = r.blur.map(function (b) { return { underMm: b.thick, sigmaMm: rd(b.sigma) }; });
    out.skin = { partOfPerfectBlend: rd(r.skin.part), gain: rd(r.skin.gain), suggestedLevel: r.skin.gain > 0 ? xLevel(r.skin.gain) : null };
    return out;
  }
  /** What the expert card found (CL.expertFit), as HTML. Only numbers and the fields' own labels go in. */
  function xReport(r) {
    const F = CL.XCARD_FIELDS, name = function (id) { return esc(F[id - 1].label); };
    const pc = function (x) { return x === null || x === undefined ? '–' : (x * 100 < 10 ? dec(Math.round(x * 1000) / 10) : String(Math.round(x * 100))) + ' %'; };
    const dv = function (x) { if (x === null || x === undefined) return '–'; const p = Math.round((x - 1) * 100); return (p > 0 ? '+' : p < 0 ? '−' : '±') + Math.abs(p) + ' %'; };
    const row = function (head, cells) { return '<tr><th>' + head + '</th>' + cells.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; };
    const tab = function (head, cols, rows) { return '<h3>' + esc(head) + '</h3><table class="xtab"><thead>' + row('', cols.map(esc)) + '</thead><tbody>' + rows.join('') + '</tbody></table>'; };
    const rgb = [t('x.c.r'), t('x.c.g'), t('x.c.b')];
    let top = tab(t('x.r.abs'), rgb, CARD_ROLES.map(function (role, i) { const d = i ? 0.1 : 1; return row(esc(label(role)), r.abs[role].map(function (a) { return pc(Math.exp(-a * d)); })); }));
    let h = tab(t('x.r.layers'), ['1', '2', '3'], r.layers.map(function (l, f) { return row(esc(label(CARD_ROLES[f + 1]) + ' (' + rgb[f] + ')'), l.map(pc)); }));
    h += tab(t('x.r.mix'), rgb, r.mixes.map(function (m) { return row(name(m.id), m.dev.map(dv)); }));
    h += tab(t('x.r.order'), rgb, r.order.map(function (m) { return row(name(m.b) + ' : ' + name(m.a), m.dev.map(dv)); }));
    h += tab(t('x.r.white'), rgb, r.white.map(function (m) { return row(dec(m.thick) + ' mm', m.dev.map(dv)); }));
    h += tab(t('x.r.lines'), rgb.concat([t('x.c.thin'), t('x.c.mod')]), r.lines.map(function (m) { return row(name(m.id), m.dev.map(dv).concat([dv(m.thin), pc(m.mod)])); }));
    h += '<p>' + r.blur.map(function (b) { return esc(b.sigma === null ? t('x.r.blur.none', { t: dec(b.thick) }) : t('x.r.blur', { t: dec(b.thick), s: dec(Math.round(b.sigma * 100) / 100) })); }).join(' ') + '</p>';
    top += '<p>' + esc(r.skin.gain ? t('x.r.skin', { p: Math.round(r.skin.part * 100), lvl: xLevel(r.skin.gain) }) : t('x.r.skin.none')) + '</p>';
    return top + '<details class="xmore"><summary>' + esc(t('x.more')) + '</summary>' + h + '</details>';
  }
  /** The reading kept for the filaments in use: its figures, the file button, and the button for the suggested skin level. */
  function xStatus() {
    const rec = xLib[cardKey(read())], r = rec ? CL.expertFit(rec.readings, CL.PHOTO_FLOOR, rec.caps, rec.stats, { cell: rec.cell }) : null;
    $('xVals').innerHTML = r && r.ok ? '<p>' + esc(t('x.stored', { date: rec.date || '?' })) + '</p>' + xReport(r) : '';
    $('xSave').hidden = !rec;
    if (!rec) $('xMsg').textContent = '';
    // the level is a suggestion from one measurement: it is set only by this button
    const lvl = r && r.ok && r.skin.gain > 0 ? xLevel(r.skin.gain) : null, sb = $('xSkinSet');
    sb.hidden = lvl === null || String(lvl) === $('skin_lvl').value;
    sb.dataset.lvl = lvl === null ? '' : String(lvl);
    sb.textContent = lvl === null ? '' : t('x.skin.set', { lvl: lvl });
    return !!rec;
  }
  /** Step 3 of the dialog for the expert card: every field next to what the model expects, then the figures. */
  function xShow() {
    const rd = cw.read, r = CL.expertFit(rd.readings, CL.PHOTO_FLOOR, rd.caps, rd.stats, { cell: cw.cell }), pairs = $('cardPairs');
    pairs.textContent = '';
    cw.fit = r.ok ? r : null;
    $('cardNext').textContent = t('card.apply');
    $('cardNext').disabled = !r.ok;
    if (!r.ok) { $('cardResult').textContent = t(r.why === 'weak' ? 'card.weak' : 'card.few'); return; }
    const bad = r.rms > 0.4;
    if (bad) { cw.fit = null; $('cardNext').disabled = true; }
    $('cardSave').disabled = !cw.fit;
    $('cardResult').textContent = t(bad ? 'card.bad' : r.rms > 0.25 || rd.clipped ? 'card.rough' : 'card.good', { n: 15, p: Math.round(r.rms * 100) }) + (rd.clipped && !bad ? ' ' + t('card.clipnote') : '') + ' ' + t('x.apply.note');
    const ex = function (n, thick) { return CL.cardExpect({ n: n, white: thick - CL.CARD_H * (n[0] + n[1] + n[2]) }, r.abs).map(function (x, ch) { return x * r.k[ch]; }); };
    CL.XCARD_FIELDS.forEach(function (fd, n) {
      const fig = document.createElement('figure'), pair = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'), cap = document.createElement('figcaption');
      const lines = fd.kind === 'lines', e = ex(fd.n, fd.thick), eo = lines ? ex(fd.on, fd.thick) : e;
      pair.className = 'pair';
      a.style.background = css(lines && rd.stats && rd.stats[n] ? rd.stats[n].mean : rd.readings[n]);
      b.style.background = css(e.map(function (x, ch) { return lines ? fd.frac * eo[ch] + (1 - fd.frac) * x : x; }));
      cap.textContent = fd.label;
      pair.appendChild(a); pair.appendChild(b); fig.appendChild(pair); fig.appendChild(cap); pairs.appendChild(fig);
    });
    $('cardX').innerHTML = xReport(r);
  }

  // The guided calibration: print the card, photograph it on the screen, apply what the photo says.
  // cw.photo = the chosen photo (pixels), cw.read = what CL.photoRead made of it, cw.taps = corner dots set by hand
  let cw = null;
  const CARD_SCALE = 'lithochroma.card.scale';
  const css = function (lin) { return 'rgb(' + lin.map(function (x) { return Math.round(CL.linToSrgb(Math.max(0, Math.min(1, x))) * 255); }).join(',') + ')'; };
  const cardKey = function (v) { return CARD_ROLES.map(function (r) { return cardSig(v, r); }).join('/'); };
  function cardStart(x) {
    const v = read(), xm = x !== false; // false: the old card with 10 fields; anything else (a click hands over its event) the color card
    // a photo belongs to the filaments it was taken for, and to its card
    if (!cw || cw.key !== cardKey(v) || !!cw.x !== xm) {
      let k = 96 / 25.4; // CSS pixels per millimeter if the screen were what the browser assumes; the slider sets the real value
      try { const s = parseFloat(localStorage.getItem(CARD_SCALE)); if (s >= 2.4 && s <= 8) k = s; } catch (e) { /* does not matter */ }
      cw = { key: cardKey(v), x: xm, stage: xm ? CL.XCARD_STAGE : CL.CARD_STAGE, cell: Math.round(v.nozzle * 10) / 10, step: xm ? 1 : 2, fit: null, scale: k, photo: null, read: null, taps: [], note: '', load: 0 };
    }
    cardShow();
    const dlg = $('cardDlg');
    if (typeof dlg.showModal === 'function' && !dlg.open) dlg.showModal();
  }
  /** Draws what gets photographed: white under the card, gray and color patches, a dot in each corner. */
  function cardStageDraw() {
    const st = cw.stage, k = cw.scale, el = $('cardStage');
    el.textContent = '';
    el.style.width = st.w * k + 'px'; el.style.height = st.h * k + 'px';
    const box = function (at, bg, cls) {
      const d = document.createElement('div');
      d.style.left = at[0] * k + 'px'; d.style.top = at[1] * k + 'px'; d.style.width = at[2] * k + 'px'; d.style.height = at[3] * k + 'px';
      if (bg) d.style.background = bg;
      if (cls) d.className = cls;
      el.appendChild(d);
      return d;
    };
    box(st.white, '#fff');
    box(st.card, '', 'slot').textContent = t('card.here');
    box(st.grip, '', 'slot grip').textContent = t('card.grip');
    // the dialog grows with the stage; if even the window is too small, say so
    const need = Math.ceil(st.w * k) + 70;
    $('cardDlg').style.width = 'min(calc(100vw - 32px), ' + Math.max(860, need) + 'px)';
    $('cardSmall').hidden = need <= window.innerWidth - 32 && st.h * k + 40 <= window.innerHeight;
    st.grays.forEach(function (g) { box(g.at, css([g.lv, g.lv, g.lv])); });
    st.colors.forEach(function (p) { box(p.at, css(p.rgb.map(function (v) { return v * p.lv; }))); });
    st.dots.forEach(function (p) { box([p[0] - st.dotR, p[1] - st.dotR, 2 * st.dotR, 2 * st.dotR], '#f0f', 'dot'); });
  }
  /** Takes a chosen picture file: reads its pixels and tries to find the dots and read the card right away. */
  function cardLoad(file) {
    if (!cw || !file) return;
    // of several pictures chosen quickly the last one counts, whichever is decoded first
    const mine = cw, id = ++cw.load;
    const take = function (pixels, linear) {
      cw.step = 2;
      cw.photo = pixels;
      cw.linear = !!linear; // from a raw file: read as the light itself (CL.photoRead)
      cw.taps = []; cw.read = null; cw.fit = null; cw.note = '';
      const dots = CL.photoDots(cw.photo), r = dots ? CL.photoRead(cw.photo, dots, cw.stage, { linear: cw.linear }) : null;
      if (r && r.ok) cw.read = r;
      cardShow();
    };
    const refuse = function (note) { cw.step = 2; cw.photo = null; cw.read = null; cw.fit = null; cw.note = note; cardShow(); };
    // a camera's raw file: read here, the browser cannot (so far Sony ARW)
    if (/\.arw$/i.test(file.name || '')) {
      const rd = new FileReader();
      rd.onload = function () {
        if (cw !== mine || cw.load !== id) return;
        let p = null;
        try { p = CL.arwDecode(rd.result, mine.x ? 2 : 4); } catch (e) { p = null; } // the expert card has rows to look at: twice the detail
        if (p) take(new ImageData(p.data, p.width, p.height), true); else refuse('card.photo.raw');
      };
      rd.onerror = function () { if (cw === mine && cw.load === id) refuse('card.photo.format'); };
      rd.readAsArrayBuffer(file);
      return;
    }
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = function () {
      URL.revokeObjectURL(url);
      if (cw !== mine || cw.load !== id) return;
      // The expert card has rows 0.4 mm wide to look at. Shrinking a photo mixes neighboring pixels as camera
      // bytes, not as light, which makes fine rows read darker than they are: a 12 megapixel photo is kept whole.
      const k = Math.min(1, (mine.x ? 4800 : 1800) / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(im, 0, 0, cv.width, cv.height);
      take(ctx.getImageData(0, 0, cv.width, cv.height));
    };
    im.onerror = function () { URL.revokeObjectURL(url); if (cw === mine && cw.load === id) refuse('card.photo.format'); };
    im.src = url;
  }
  /** The photo with what was read marked on it, or the dots tapped so far. */
  function cardPaint() {
    const p = cw.photo, cv = $('cardCanvas'), st = cw.stage;
    cv.width = p.width; cv.height = p.height;
    const ctx = cv.getContext('2d'), lw = Math.max(2, p.width / 450);
    ctx.putImageData(p, 0, 0);
    const mark = function (at, h) {
      const q = [[at[0], at[1]], [at[0] + at[2], at[1]], [at[0] + at[2], at[1] + at[3]], [at[0], at[1] + at[3]]].map(function (c) { return CL.project(h, c[0], c[1]); });
      ['#000', '#fff'].forEach(function (col, n) {
        ctx.strokeStyle = col; ctx.lineWidth = n ? lw : lw * 2.2;
        ctx.beginPath(); q.forEach(function (c, i) { if (i) ctx.lineTo(c[0], c[1]); else ctx.moveTo(c[0], c[1]); }); ctx.closePath(); ctx.stroke();
      });
    };
    if (cw.read) {
      st.fields.forEach(function (at) { mark(at, cw.read.h); });
      st.whites.forEach(function (at) { mark(at, cw.read.h); });
      st.room.forEach(function (at) { mark(at, cw.read.h); });
      st.grays.forEach(function (g) { mark(g.at, cw.read.h); });
      cw.read.colors.forEach(function (g) { mark(g.at, cw.read.h); });
      $('cardPhotoMsg').textContent = t(cw.read.clipped ? 'card.photo.clip' : 'card.photo.ok') + (cw.read.room > 0.03 ? ' ' + t('card.photo.room', { p: Math.round(cw.read.room * 100) }) : '');
    } else {
      cw.taps.forEach(function (c) {
        ['#000', '#fff'].forEach(function (col, n) { ctx.strokeStyle = col; ctx.lineWidth = n ? lw : lw * 2.2; ctx.beginPath(); ctx.arc(c[0], c[1], lw * 6, 0, 6.2832); ctx.stroke(); });
      });
      $('cardPhotoMsg').textContent = (cw.note ? t(cw.note) + ' ' : '') + t('card.photo.tap', { n: cw.taps.length });
    }
  }
  /** A click on the photo sets one corner dot by hand; with four the card is read. */
  function cardTap(ev) {
    if (!cw || !cw.photo || cw.read) return;
    const cv = $('cardCanvas'), b = cv.getBoundingClientRect();
    if (!b.width || !b.height) return;
    const p = CL.photoSnap(cw.photo, (ev.clientX - b.left) / b.width * cv.width, (ev.clientY - b.top) / b.height * cv.height);
    // the same dot twice (a double click): not a second corner
    if (cw.taps.some(function (q) { return Math.hypot(q[0] - p[0], q[1] - p[1]) < cv.width * 0.02; })) return;
    cw.taps.push(p);
    cw.note = '';
    if (cw.taps.length === 4) {
      const r = CL.photoRead(cw.photo, cw.taps, cw.stage, { linear: cw.linear });
      if (r.ok) cw.read = r; else cw.note = 'card.photo.miss';
      cw.taps = [];
    }
    cardShow();
  }
  function cardShow() {
    if (cw.step === 3 && !cw.read) cw.step = 2; // nothing read (any more): back to the photo
    const st = cw.step;
    if (st !== 2 || cw.photo) $('cardDlg').style.width = '';
    [1, 2, 3].forEach(function (n) { $('cardP' + n).hidden = n !== st; });
    Array.prototype.forEach.call($('cardSteps').children, function (li, n) { li.classList.toggle('on', n === st - 1); if (n === st - 1) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    $('cardBack').hidden = st === 1 || (!cw.x && st === 2 && !cw.photo); // the old card is no longer printed: it starts at the photo
    $('cardTitle').textContent = t(cw.x ? 'card.open' : 'card.old.title');
    $('cardDlg').classList.toggle('xcard', !!cw.x);
    $('cardPairs').classList.toggle('x', !!cw.x);
    $('cardX').innerHTML = '';
    $('cardSave').hidden = !(st === 3 && cw.x); // the expert card's reading can be kept as a file without applying it
    $('cardSave').disabled = true;
    $('cardSaveMsg').textContent = '';
    $('cardNext').hidden = false;
    $('cardNext').disabled = false;
    if (st === 1) $('cardNext').textContent = t('card.printed');
    if (st === 2) {
      $('cardShot').hidden = !!cw.photo; $('cardPhoto').hidden = !cw.photo;
      $('cardNext').textContent = t('card.finish');
      $('cardNext').disabled = !cw.read;
      if (cw.photo) cardPaint();
      else { $('cardScale').value = cw.scale; cardStageDraw(); $('cardShotMsg').textContent = cw.note ? t(cw.note) : ''; }
    }
    if (st === 3 && cw.x) { xShow(); return; }
    if (st === 3) {
      const readings = cw.read.readings, r = CL.cardFit(readings, CL.PHOTO_FLOOR, cw.read.caps);
      cw.fit = r.ok ? r : null;
      const pairs = $('cardPairs');
      pairs.textContent = '';
      $('cardNext').textContent = t('card.apply');
      $('cardNext').disabled = !r.ok;
      if (!r.ok) { $('cardResult').textContent = t(r.why === 'weak' ? 'card.weak' : 'card.few'); return; }
      const p = Math.round(r.rms * 100);
      // fields that contradict each other this much give values worse than the built-in ones: not offered for use
      const bad = r.spare >= 1 && r.rms > 0.4;
      if (bad) { cw.fit = null; $('cardNext').disabled = true; }
      $('cardResult').textContent = t(bad ? 'card.bad' : r.spare < 2 ? 'card.thin' : r.rms > 0.25 || cw.read.clipped ? 'card.rough' : 'card.good', { n: r.used, p: p }) + (cw.read.clipped && !bad ? ' ' + t('card.clipnote') : '');
      // the fit explains each field up to a common factor (what all fields lose alike): scale it to the readings
      let k = 0, cnt = 0;
      CL.CARD_FIELDS.forEach(function (fd, n) {
        const e = CL.cardExpect(fd, r.abs);
        for (let ch = 0; ch < 3; ch++) { if (readings[n][ch] <= CL.CARD_T_MIN) continue; k += Math.log(readings[n][ch] / Math.max(1e-6, e[ch])); cnt++; }
      });
      k = Math.exp(k / Math.max(1, cnt));
      CL.CARD_FIELDS.forEach(function (fd, n) {
        const fig = document.createElement('figure'), pair = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'), cap = document.createElement('figcaption');
        pair.className = 'pair';
        a.style.background = css(readings[n]);
        b.style.background = css(CL.cardExpect(fd, r.abs).map(function (x) { return x * k; }));
        cap.textContent = fd.id + ' · ' + t('card.f.' + fd.id);
        pair.appendChild(a); pair.appendChild(b); fig.appendChild(pair); fig.appendChild(cap); pairs.appendChild(fig);
      });
    }
  }
  function cardNext() {
    if (cw.step === 1) cw.step = 2;
    else if (cw.step === 2) { if (!cw.read) return; cw.step = 3; }
    else if (cw.fit) {
      const v = read();
      // the filaments were changed behind the open dialog: this photo is not theirs
      if (cardKey(v) !== cw.key) { cw = null; $('cardDlg').close(); cardStatus(); return; }
      const set = {};
      CARD_ROLES.forEach(function (r) { set[cardSig(v, r)] = cw.fit.abs[r]; });
      if (cw.x) {
        const rec = xCleanOne({ cell: cw.cell, date: new Date().toISOString().slice(0, 10), readings: cw.read.readings, caps: cw.read.caps, stats: cw.read.stats });
        if (rec) { xLib[cw.key] = rec; xSave(); }
      }
      cardChanged(set, []);
      cw = null; // used up: the next card starts fresh
      $('cardDlg').close();
      cardStatus(); clearOpt(); schedule();
      return;
    }
    cardShow();
  }
  /** Back to the stage for another photo. */
  function cardRetake() { cw.photo = null; cw.read = null; cw.fit = null; cw.taps = []; cw.note = ''; cardShow(); }
  function cardBack() {
    if (cw.step === 3) cw.step = 2;
    else if (cw.step === 2) {
      // a dot set by hand is taken back first, then the photo
      if (cw.photo && !cw.read && cw.taps.length) { cw.taps.pop(); cw.note = ''; cardShow(); return; }
      if (cw.photo) { cardRetake(); return; }
      if (cw.x) cw.step = 1;
      cw.note = '';
    }
    cardShow();
  }
  const de = function (n) { return n.toFixed(1).replace('.', DEC()); };
  const com = function (n) { return String(Math.round(n * 100) / 100).replace('.', DEC()); };
  function tdSummary(c) {
    const n = c.values.length;
    return t('td.summary', { n: n, a: de(c.values[0]), b: de(c.values[n - 1]), w: c.X * c.res, h: c.Y * c.res, t: de(c.maxHeight), g: Math.max(1, Math.round(c.volume / 1000 * 1.24)) });
  }
  /** Shows below the fields what the TD stairs come to with the entered values. */
  function tdInfo() {
    const from = parseFloat($('td_from').value), to = parseFloat($('td_to').value), step = parseFloat($('td_step').value);
    const vals = CL.tdValues(from, to, step), n = vals.length, cols = Math.min(10, n), rows = Math.ceil(n / cols);
    let vol = 0;
    // an incomplete last row is filled up with the thickness of the last step
    for (let i = 0; i < rows * cols; i++) vol += vals[Math.min(i, n - 1)] * 7.5 * 8;
    $('tdInfo').textContent = t('td.info', { n: n, a: de(vals[0]), b: de(vals[n - 1]), w: de(cols * 7.5), h: rows * 8, g: Math.max(1, Math.round(vol / 1000 * 1.24)) }) +
      (n >= CL.TD_STAIRS_MAX ? t('td.limit', { n: CL.TD_STAIRS_MAX }) : '');
  }
  /**
   * Everything the current result was computed with and what came out, as plain data: for finding out why a
   * preview or a print looks the way it does. Also on window.LithoChromaDebug() for the browser console.
   * Holds no image data, only numbers about it.
   */
  function debugReport() {
    if (!state) return null;
    const v = state.v, g = state.g, sol = state.sol, r4 = function (x) { return Math.round(x * 1e4) / 1e4; };
    const fils = [state.carrier].concat(state.bands).map(function (f, i) {
      const ab = CL.absorbOf(f, v.tau / 100, v.power), d = i ? g.hz : 1, e = dbEntry(v[f.id + '_db']);
      return {
        role: f.id, name: f.name, hex: f.hex, td: f.td, slot: f.slot, layers: i ? f.n : undefined, key: !!f.key, carrier: !i,
        // which values the calculation uses: only one source at a time, they are never combined
        source: f.src === 'card' ? 'own color card (this browser / data/calibration.json)' : f.src === 'list' ? 'filament list (abs)' : f.abs ? 'TD value scaled to the measured white' : 'estimate from color and TD value',
        absorptionPerMm: ab.map(r4),
        ownCard: cardAbs(v, f.id), ownCardKey: CARD_ROLES.indexOf(f.id) >= 0 ? cardSig(v, f.id) : null,
        listEntry: e ? e.id : null, listAbs: e ? dbAbs(e) : null,
        lightThrough: { mm: d, rgb: ab.map(function (a) { return r4(Math.exp(-a * d)); }) },
      };
    });
    const n = sol.bx * sol.by, hist = {};
    for (let c = 0; c < n; c++) { const k = sol.counts.map(function (a) { return a[c]; }).join('/'); hist[k] = (hist[k] || 0) + 1; }
    const stacks = Object.keys(hist).sort(function (a, b) { return hist[b] - hist[a]; }).slice(0, 25).map(function (k) { return { layers: k, share: r4(hist[k] / n) }; });
    const rel = Array.from(sol.relief).sort(function (a, b) { return a - b; }), pc = function (p) { return r4(rel[Math.floor(p * (rel.length - 1))]); };
    const st = Math.max(1, Math.round(0.5 / g.res));
    let sum = 0, cnt = 0, steep = 0;
    for (let j = 0; j < sol.h; j++) for (let i = 0; i + st < sol.w; i++) { const dd = Math.abs(sol.relief[j * sol.w + i] - sol.relief[j * sol.w + i + st]); sum += dd; cnt++; if (dd > 1) steep++; }
    const mean = function (a, o) { let s = 0; for (let q = o; q < a.length; q += 3) s += a[q]; return r4(s / (a.length / 3)); };
    const s = {};
    Object.keys(v).forEach(function (k) { if (typeof v[k] !== 'object' && typeof v[k] !== 'function') s[k] = v[k]; });
    return {
      tool: 'LithoChroma', written: new Date().toISOString(), page: location.protocol + '//' + location.host, language: document.documentElement.lang,
      note: 'Per filament exactly one source of values is used (see filaments[].source): the own color card comes before the filament list, the list before the estimate. They are never added up.',
      settings: s, automatic: v.pro ? null : autoSettings(v),
      geometry: { widthMm: g.X * g.res, heightMm: g.Y * g.res, pixelMm: g.res, cellMm: g.m * g.res, layerMm: g.h, colorLayerMm: g.hz, baseMm: g.base, colorLayers: sol.zoneLayers, reliefMinMm: g.tmin, reliefMaxMm: g.tmax, totalMm: r4(state.zFlat + g.tmax), frameMm: g.F * g.res },
      filaments: fils,
      calibration: { ownCardLibrary: cardLib, savedInFile: cardFile, pendingForFile: cardPend },
      solver: { params: state.p ? Object.assign({}, state.p, { carrier: undefined, bands: undefined }) : null, contrast: r4(sol.contrast), toned: sol.toned, cells: sol.bx + ' x ' + sol.by, stacksCyanMagentaYellowKeys: stacks, filamentChanges: state.changes },
      relief: { minMm: pc(0), p10: pc(0.1), median: pc(0.5), p90: pc(0.9), maxMm: pc(1), meanStepOver05mm: r4(sum / Math.max(1, cnt)), shareOfStepsOver1mm: r4(steep / Math.max(1, cnt)) },
      colors: { imageMeanLinearRgb: [mean(state.data, 0), mean(state.data, 1), mean(state.data, 2)], previewMeanLinearRgb: [mean(sol.sim, 0), mean(sol.sim, 1), mean(sol.sim, 2)], error: r4(CL.rate({ w: g.iw, h: g.ih, data: state.data }, sol, 12)) },
    };
  }
  window.LithoChromaDebug = debugReport;
  function download(blobParts, name, type) {
    const url = URL.createObjectURL(new Blob(blobParts, { type: type })), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }
  /**
   * What the user reads when an export fails. A model that is too large (CL.tooBig), or one the browser has
   * no memory for (it reports that as a RangeError: string, array or buffer too long), gets words that say
   * what to do; the technical message would not.
   */
  function exportFail(e, plate) {
    const text = String((e && e.message) || e);
    const big = (e && e.tooBig) || e instanceof RangeError || /out of memory|allocation/i.test(text);
    return big ? (plate ? t('plate.toobig') : t('exp.toobig')) : t('exp.fail', { msg: text });
  }
  function printInfo(list) {
    const g = state.g, v = state.v, n2 = function (x) { return String(Math.round(x * 100) / 100); };
    const L = [t('pi.title'), '',
      t('pi.size', { w: (g.X * g.res).toFixed(1), h: (g.Y * g.res).toFixed(1), t: (state.zFlat + g.tmax).toFixed(2) }),
      t('pi.layer', { h: g.h, f: v.first }),
    ].concat(g.hz < g.h ? [t('pi.fine', { a: n2(g.base), b: n2(state.zFlat), h: n2(g.hz) })] : []).concat([
      t('pi.fill'),
      t('pi.changes', { c: state.changes.changes, l: state.changes.layers, m: state.changes.most }), '',
      t('pi.load'),
      t('pi.assign')]);
    list.forEach(function (p) { L.push('  ' + p.fil.slot + '_' + p.fil.id + '.stl -> ' + p.fil.name + ' (TD ' + p.fil.td + ' mm, ' + p.fil.hex + ')'); });
    L.push('', t('pi.plan'));
    layerPlan().forEach(function (r) { L.push(t('pi.layerline', { a: r[1], b: r[2], name: r[0].name, what: r[3] })); });
    return L.join('\r\n');
  }
  // ---------- Slicer settings after the export ----------
  /** What has to be set in the slicer for the current print, as [label, value] rows. */
  /**
   * Print settings every export carries as overrides on the object (OrcaSlicer / Bambu Studio keys).
   * Solid and even: a backlit part shows every irregularity of the infill as a brightness blotch.
   * No flushing into the part (it would tint the colors), no ironing (it changes the relief thickness),
   * thin walls on (color cells are only two lines wide), no brim (flat part, would only need trimming).
   */
  const SLICER_PRESET = {
    sparse_infill_density: '100%', wall_loops: 1,
    internal_solid_infill_pattern: 'monotonic', top_surface_pattern: 'monotonic', bottom_surface_pattern: 'monotonic',
    flush_into_infill: 0, flush_into_objects: 0, ironing_type: 'no ironing', detect_thin_wall: 1, brim_type: 'no_brim',
  };
  /**
   * What the window after an export shows: only what has to be done in the slicer.
   * o: { first, layer: mm, slots: [{ fil }] or null, range: text or '', is3mf }
   * A 3MF carries its settings on the object, not in the general print settings, and the first layer
   * height does not exist per object: that one is the only value to set by hand, so it stands first and big.
   * Returns sections { title, note, big, rows: [[label, value]] }.
   */
  function slicerSections(o) {
    const first = [t('dlg.first'), com(o.first) + ' mm'], layer = [t('dlg.layer'), com(o.layer) + ' mm'];
    const fixed = [layer, [t('dlg.infill'), t('dlg.infill.v')], [t('dlg.walls'), '1']].concat(o.range ? [[t('dlg.range'), o.range]] : []);
    const slots = (o.slots || []).map(function (p) { return [t('dlg.slot', { n: p.fil.slot }), p.fil.name]; });
    const out = [];
    if (o.is3mf) {
      out.push({ title: t('dlg.hand'), note: t('dlg.first.note'), big: true, rows: [first] });
      if (slots.length) out.push({ title: t('dlg.load'), note: '', rows: slots });
      out.push({ title: t('dlg.check'), note: t('dlg.check.note'), rows: fixed });
    } else {
      out.push({ title: t('dlg.hand'), note: t('dlg.note.stl'), big: true, rows: [first].concat(fixed, [[t('dlg.more'), t('dlg.more.v')]]) });
      if (slots.length) out.push({ title: t('dlg.assign'), note: '', rows: slots });
    }
    return out;
  }
  function printRows(list, is3mf) {
    const g = state.g;
    return slicerSections({ first: state.v.first, layer: g.h, slots: list, is3mf: is3mf,
      range: g.hz < g.h ? t('dlg.range.v', { a: com(g.base), b: com(state.zFlat), h: com(g.hz) }) : '' });
  }
  let slicerText = '', slicerStem = '';
  /** Opens the window with the slicer settings; the same sections go into the text file. */
  function showSlicer(sections, stem) {
    const dlg = $('slicerDlg'), body = $('slicerBody'), lines = ['LithoChroma – ' + t('dlg.title'), ''];
    body.textContent = '';
    sections.forEach(function (sec) {
      const box = document.createElement('section'), h = document.createElement('h3'), dl = document.createElement('dl');
      if (sec.big) box.className = 'big';
      h.textContent = sec.title; box.appendChild(h);
      lines.push(sec.title.toUpperCase());
      sec.rows.forEach(function (r) {
        const dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = r[0]; dd.textContent = r[1];
        dl.appendChild(dt); dl.appendChild(dd);
        lines.push('  ' + r[0] + ': ' + r[1]);
      });
      box.appendChild(dl);
      if (sec.note) { const p = document.createElement('p'); p.textContent = sec.note; box.appendChild(p); lines.push('  ' + sec.note); }
      lines.push('');
      body.appendChild(box);
    });
    slicerText = lines.join('\r\n');
    slicerStem = stem;
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
  }
  $('slicerSave').addEventListener('click', function () { download([slicerText], slicerStem + '_' + t('dlg.filename') + '.txt', 'text/plain'); });
  $('slicerClose').addEventListener('click', function () { $('slicerDlg').close(); });

  function runExport(kind) {
    const x = kind === 'x', mix = kind === 'mix' || x, cal = kind === 'cal' || mix; // cal: a calibration print, needs no image; x: the expert card
    if (!state && !cal) return;
    const msg = $(mix ? 'mixMsg' : cal ? 'tdMsg' : 'exportMsg'), btns = document.querySelectorAll('#export3mf, #exportZip, #exportCal, #exportMix, #exportX');
    btns.forEach(function (b) { b.disabled = true; });
    msg.textContent = t('exp.mesh');
    setTimeout(async function () {
      try {
        const g = cal ? null : state.g, stairs = mix ? mixParts(x) : cal ? stairsParts() : null, all = cal ? stairs.list : parts();
        const list = all.filter(function (p) { return p.tris.length; });
        const skipped = all.filter(function (p) { return !p.tris.length; }).map(function (p) { return p.fil.name; });
        const stem = mix ? t('mix.stem') : cal ? t('td.stem') : 'lithochroma_' + Math.round(g.X * g.res) + 'x' + Math.round(g.Y * g.res) + 'mm';
        let tris = 0;
        list.forEach(function (p) { tris += p.tris.length / 9; });
        if (kind === '3mf' || cal) {
          const pl = list.map(function (p) { return { name: p.fil.name, hex: p.fil.hex, tris: p.tris, slot: p.fil.slot }; });
          // Fine color zone: pass along the height range with half the layer height for OrcaSlicer / Bambu Studio
          const fine = !cal && g.hz < g.h ? CL.ranges3mf([{ min: g.base, max: state.zFlat, layer: g.hz }]) : null;
          // Print settings travel with the object, so the slicer does not need to be set by hand
          const settings = Object.assign({ layer_height: cal ? 0.1 : Math.round(g.h * 1000) / 1000 }, SLICER_PRESET);
          // The model text is written and deflated piece by piece: in one piece it does not fit into memory for a full plate
          const files = CL.files3mf(CL.model3mfChunks(pl, stem), CL.config3mf(pl, stem, settings), fine);
          msg.textContent = t('exp.pack');
          await new Promise(function (ok) { setTimeout(ok, 30); }); // lets the message show before the page is busy
          download(await CL.zipPack(files), stem + '.3mf', 'model/3mf');
        } else {
          const files = list.map(function (p) { return { name: p.fil.slot + '_' + p.fil.id + '.stl', data: CL.stl(p.tris) }; });
          files.push({ name: t('pi.file'), data: new TextEncoder().encode(printInfo(list)) });
          download(CL.zipParts(files), stem + '.zip', 'application/zip');
        }
        if (cal) {
          const c = stairs.card;
          msg.textContent = t('exp.done.cal', { sum: mix ? mixSummary(c) : tdSummary(c), tris: tris.toLocaleString(CL.locale()) });
        } else {
          msg.textContent = t('exp.done', { slots: list.map(function (p) { return p.fil.slot + ' = ' + p.fil.name; }).join(', '), tris: tris.toLocaleString(CL.locale()) }) +
            (g.hz < g.h ? t('exp.fine', { a: com(g.base), b: com(state.zFlat), h: com(g.hz) }) : '') + (skipped.length ? t('exp.skipped', { names: skipped.join(', ') }) : '');
        }
        showSlicer(cal ? slicerSections({ first: 0.2, layer: 0.1, slots: mix ? stairs.list : null, range: '', is3mf: true }) : printRows(list, kind === '3mf'), stem);
      } catch (e) {
        msg.textContent = exportFail(e);
      }
      btns.forEach(function (b) { b.disabled = false; });
      syncActions();
    }, 30);
  }

  // ---------- Automatic optimization ----------
  /** Discard the optimization when image or filaments change – it applied to the old ones. */
  function clearOpt() {
    if (!(parseFloat($('auto_zone').value) > 0)) return;
    apply({ auto_zone: 0, auto_range: 0 });
    dropAlt();
    $('optMsg').textContent = t('opt.reset');
  }
  /**
   * Tries out layer count of the color zone and relief thickness and applies the best combination.
   *
   * Score per variant: color error (CL.rate) + weight × thickness + weight × filament changes.
   * The color error measures every variant against the same target image, namely the image at a
   * brightness range of 1 : 12. A flat image thus costs by itself, in the same units as a
   * color error, and more range than 1 : 12 gains nothing more. Measuring against the unchanged original
   * would not work: there the thickest relief always wins, because only the black gets darker.
   *
   * Procedure: first the whole grid at coarse resolution, then the three best at full resolution.
   * The suggestions for the two other goals fall out of the same grid.
   */
  const GOALS = [0, 1, 2], goalName = function (i) { return t('goal.' + i); };
  // Weights in units of the color error: per mm of thickness, per filament change
  const GOAL_W = [[0.012, 0.0008], [0.08, 0.004], [0.003, 0.0002]];
  // Brightness range each goal aims for. The color error is measured against the image compressed to this
  // range, so a variant is only penalized for missing contrast up to here. With 1 : 12 for every goal the
  // relief had to be about 2 mm thick no matter what; “balanced” and “thin” now settle for less contrast.
  const GOAL_REF = [8, 5, 12];
  const FLAT = 4; // FLAT: threshold of the warning “The image will look flat” in info()
  let optRun = null; // running optimization, for canceling
  let optDone = null, autoTimer = 0; // optDone: signature of the inputs the last run was started for
  // Everything the result depends on in beginner mode: image, crop, size, nozzle and filaments.
  // Not the goal: one run yields the suggestions for all three goals.
  const OPT_KEYS = ['rot', 'offX', 'offY', 'width', 'height', 'nozzle', 'tau', 'power', 'autolevel', 'lamp', 'skin_lvl', 'white_on', 'grey_on', 'black_on']
    .concat(ROLES.map(function (r) { return r + '_hex'; }), ROLES.map(function (r) { return r + '_td'; }));
  function optSignature(v) { return imageSerial + '|' + cardStamp + '|' + OPT_KEYS.map(function (k) { return v[k]; }).join('|'); }
  // The button "Optimize" next to the views: on only while the settings differ from those of the last run.
  // In pro mode every setting counts, except those the run sets itself and those that only change the view.
  const OPT_OWN = ['zone', 'tmax', 'auto_zone', 'auto_range', 'goal', 'zoom', 'swap', 'swap_on'];
  let optBtnSig = null;
  function optBtnSignature(v) {
    if (!v.pro) return 'b|' + optSignature(v);
    return 'p|' + imageSerial + '|' + cardStamp + '|' + Object.keys(v).filter(function (k) { return OPT_OWN.indexOf(k) < 0; }).sort().map(function (k) { return k + '=' + v[k]; }).join('|');
  }
  function optButton(v) {
    const on = !!state && !optRun && optBtnSignature(v || read()) !== optBtnSig;
    $('optNow').disabled = !on;
    $('skinExport').disabled = !(skinTest && state && !optRun);
    $('optNowHint').textContent = !state || optRun ? '' : t(on ? 'opt.now.changed' : 'opt.now.same');
  }
  /**
   * Starts the optimization by itself shortly after the last change; a running one is restarted.
   * In beginner mode after every change the result depends on; with anyMode also in pro mode
   * (used after a new image, whose old result no longer applies).
   */
  function queueAuto(anyMode) {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(function () {
      if (!state || (!anyMode && document.body.classList.contains('pro'))) return;
      if (optRun) { optRun.cancel = true; optRun.silent = true; if (optRun.pool) optRun.pool.close(); queueAuto(anyMode); return; }
      optimise();
    }, 600);
  }

  function clearAlt() { $('optAlt').textContent = ''; }
  let optResult = null; // suggestions of the last run for all three goals: { picks, tmin }
  /** The suggestions no longer apply (new image, other filaments, new run): forget them and clear the list. */
  function dropAlt() { optResult = null; clearAlt(); }
  /** Apply a variant: in pro mode into the fields, otherwise as a preset for the automatic settings. */
  function applyVariant(e) {
    apply(document.body.classList.contains('pro') ? { zone: e.zone, tmax: e.tmaxField } : { auto_zone: e.zone, auto_range: e.range });
    compute();
  }
  const simple = function () { return !document.body.classList.contains('pro'); };
  /**
   * One variant as a line of text. Beginner mode names what the print costs and how it will look
   * (thickness, filament changes with their time, contrast in words); pro mode gives the settings.
   */
  const variantLine = function (e, tmin) {
    if (simple()) {
      const look = e.contrast >= 8 ? 'look.strong' : e.contrast >= 5 ? 'look.medium' : 'look.soft';
      return t('variant.simple', { t: de(e.thick), c: e.changes, d: duration(e.changes * state.v.swap / 60).trim(), look: t(look) });
    }
    return t('variant', { z: e.zone, r: com(tmin + e.range), t: de(e.thick), c: e.changes, k: de(e.contrast) });
  };
  /**
   * Suggestions for all three goals below the button, always three lines. goal = goal whose suggestion is currently
   * applied. If another goal arrives at the same setting, that is noted there instead of a button.
   */
  function showAlternatives(picks, goal, tmin) {
    const box = $('optAlt');
    clearAlt();
    const same = function (a, b) { return a.zone === b.zone && Math.abs(a.range - b.range) < 1e-6; };
    picks.forEach(function (e, i) {
      const row = document.createElement('div'), text = document.createElement('div'), name = document.createElement('strong'), nums = document.createElement('span');
      row.className = 'alt';
      name.textContent = goalName(i);
      // If another goal yields the same setting as the applied one, it is thereby already applied as well
      const twin = i !== goal && same(e, picks[goal]);
      nums.textContent = variantLine(e, tmin) + (twin ? t('alt.twin', { goal: goalName(goal) }) : '');
      text.appendChild(name); text.appendChild(nums); row.appendChild(text);
      if (i === goal || twin) {
        const on = document.createElement('span');
        on.className = 'alt-on'; on.textContent = t('alt.on');
        row.appendChild(on);
      } else {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = t('alt.apply');
        b.setAttribute('aria-label', t('alt.apply.aria', { goal: goalName(i) }));
        b.addEventListener('click', function () {
          apply({ goal: i }); // the goal selection above follows, so both always say the same
          applyVariant(e);
          showAlternatives(picks, i, tmin);
          $('optMsg').textContent = t('opt.applied', { line: variantLine(e, tmin) });
        });
        row.appendChild(b);
      }
      box.appendChild(row);
    });
  }

  /** Runs in every compute worker: remember the image, then solve and score variants. */
  function workerMain() {
    let img = null;
    self.onmessage = function (ev) {
      const m = ev.data;
      if (m.img) { img = m.img; return; }
      try {
        const sol = self.CL.solve(img, m.p);
        // one color error per goal, because each goal has its own reference brightness range
        self.postMessage({ id: m.id, err: m.ref.map(function (r) { return self.CL.rate(img, sol, r); }), changes: self.CL.countChanges(sol).changes, contrast: sol.contrast });
      } catch (e) {
        self.postMessage({ id: m.id, error: String((e && e.message) || e) });
      }
    };
  }
  /**
   * Compute workers for the optimization: spread the variants across several processor cores and also keep
   * running when the window is in the background. The code comes as a blob from the loaded modules, so that
   * it also works with a locally opened index.html. Returns null if the browser cannot do that.
   */
  function makePool() {
    try {
      if (typeof Worker === 'undefined' || !CL.SOURCES || !CL.SOURCES.color || !CL.SOURCES.solver) return null;
      const src = '(' + CL.SOURCES.color + ')(self);(' + CL.SOURCES.solver + ')(self);(' + workerMain + ')();';
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
      const workers = [], queue = [], pending = new Map();
      let seq = 0, closed = false;
      const fail = function (why) {
        pending.forEach(function (j) { j.reject(new Error(why)); });
        pending.clear();
        queue.splice(0).forEach(function (j) { j.reject(new Error(why)); });
      };
      const pump = function () {
        workers.forEach(function (w) {
          if (w.job || !queue.length) return;
          const j = queue.shift();
          w.job = j; pending.set(j.id, j);
          w.worker.postMessage({ id: j.id, p: j.p, ref: GOAL_REF });
        });
      };
      for (let i = 0; i < n; i++) {
        const w = { worker: new Worker(url), job: null };
        w.worker.onmessage = function (ev) {
          const j = pending.get(ev.data.id);
          if (!j) return;
          pending.delete(ev.data.id); w.job = null;
          if (ev.data.error) j.reject(new Error(ev.data.error)); else j.resolve(ev.data);
          pump();
        };
        w.worker.onerror = function (ev) { if (ev.preventDefault) ev.preventDefault(); fail('compute workers unavailable'); };
        workers.push(w);
      }
      return {
        size: n,
        image: function (img) { workers.forEach(function (w) { w.worker.postMessage({ img: img }); }); },
        run: function (p) {
          return new Promise(function (resolve, reject) {
            if (closed) { reject(new Error('closed')); return; }
            queue.push({ id: ++seq, p: p, resolve: resolve, reject: reject });
            pump();
          });
        },
        close: function () {
          if (closed) return;
          closed = true;
          workers.forEach(function (w) { w.worker.terminate(); });
          URL.revokeObjectURL(url);
          fail('cancelled');
        },
      };
    } catch (e) {
      return null;
    }
  }

  /** Suggestion to leave out key filaments: its own line above the goals, one click unticks them and applies. */
  function showKeyAdvice(sub, ref, tmin, goal) {
    const names = sub.off.map(label).join(' ' + t('and') + ' ');
    const pct = function (e) { return (e.err[goal] * 100).toFixed(1).replace('.', DEC()); };
    const row = document.createElement('div'), text = document.createElement('div'), name = document.createElement('strong'), nums = document.createElement('span'), b = document.createElement('button');
    row.className = 'alt alt-key';
    name.textContent = t('key.better', { names: names });
    nums.textContent = simple() ? t('key.nums.simple', { line: variantLine(sub.e, tmin), c: sub.e.changes, d: ref.changes })
      : t('key.nums', { line: variantLine(sub.e, tmin), a: pct(sub.e), b: pct(ref), c: sub.e.changes, d: ref.changes });
    b.type = 'button'; b.textContent = t('key.btn', { names: names });
    b.setAttribute('aria-label', t('key.btn.aria', { names: names }));
    b.addEventListener('click', function () {
      const a = {};
      sub.off.forEach(function (n) { a[n + '_on'] = false; });
      apply(a);
      applyVariant(sub.e);
      dropAlt();
      $('optMsg').textContent = t('key.applied', { names: names, line: variantLine(sub.e, tmin) });
    });
    text.appendChild(name); text.appendChild(nums); row.appendChild(text); row.appendChild(b);
    $('optAlt').insertBefore(row, $('optAlt').firstChild);
  }

  /**
   * Progress note over the preview while the optimization runs, so a run that started by itself is not
   * mistaken for a hang. f = fraction done (0..1); null hides it. It does not block the controls.
   */
  // Estimated time left: from the pace of the last seconds (the start is slow and the stages do not take
  // the same time per percent, so the pace since the start misleads); once a run has finished in this
  // session, its duration counts half. Rough, hence "about".
  let busyT0 = 0, busyLast = 0, busyLog = [];
  function busyLeft(f) {
    const now = performance.now(), el = (now - busyT0) / 1000;
    busyLog.push([now, f]);
    while (busyLog.length > 2 && now - busyLog[1][0] > 4000) busyLog.shift();
    const a = busyLog[0], old = busyLast > 0 ? Math.max(0, busyLast - el) : -1;
    if (!(f >= 0.2) || !(f > a[1]) || now - a[0] < 2000) return old;
    const pace = (now - a[0]) / 1000 * (1 - f) / (f - a[1]);
    return old >= 0 ? (pace + old) / 2 : pace;
  }
  function busy(f) {
    const box = $('busy');
    if (f === null) { box.hidden = true; return; }
    if (box.hidden || f === 0) { busyT0 = performance.now(); busyLog = []; }
    const p = Math.max(0, Math.min(100, Math.round(f * 100)));
    $('busyBar').value = p;
    const s = busyLeft(f);
    $('busyText').textContent = t('opt.simple.progress', { p: p }) +
      (s < 0 ? '' : s < 5 ? t('opt.eta.soon') : s < 90 ? t('opt.eta.s', { s: Math.ceil(s / 5) * 5 }) : t('opt.eta.min', { m: Math.ceil(s / 60) }));
    box.hidden = false;
  }
  $('busyCancel').addEventListener('click', function () {
    if (plateRunning) plateRunning.cancel = true; // a test plate in the making stops as a whole, not photo by photo
    if (optRun) { optRun.cancel = true; if (optRun.pool) optRun.pool.close(); }
  });

  async function optimise() {
    if (!state) return;
    const btn = $('optimise'), msg = $('optMsg');
    if (optRun) { optRun.cancel = true; if (optRun.pool) optRun.pool.close(); return; }
    const run = optRun = { cancel: false, pool: makePool() };
    btn.textContent = t('opt.cancel');
    dropAlt();
    busy(0);
    let span = [0, 0.85]; // share of the progress bar the current stage fills
    try {
      const v = read();
      optDone = v.pro ? null : optSignature(v); // a pro-mode run says nothing about the beginner settings
      optBtnSig = optBtnSignature(v); optButton(v);
      const tun = tuning(); // read once: the set may change while the run is going, and one run must not mix two
      const plain = Object.assign({}, v, { auto_zone: 0, auto_range: 0 });
      const base = v.pro ? v : Object.assign({}, v, autoSettings(plain));
      // coarse first: enough for comparing and much faster
      const coarse = Object.assign({}, base, { res: Math.max(base.res, 0.5) });
      const gC = geometry(coarse), dataC = readPixels(gC, coarse);
      const params = function (g, zone, range, vv) {
        const f = filaments(vv || v, zone);
        return { carrier: f.carrier, bands: f.bands, zone: zone, tau: v.tau / 100, k: v.power, h: g.hz, tmin: g.tmin, tmax: g.tmin + range, m: g.m, cell: g.m * g.res, scatter: v.mirror ? 0 : SCATTER, thin: g.m * g.res, ...tun };
      };
      const variant = function (g, zone, range, r) {
        return { zone: zone, range: range, err: r.err, changes: r.changes, contrast: r.contrast,
          thick: g.base + zone * g.hz + g.tmin + range, tmaxField: Math.round((g.tmin - g.coverRelief + range) * 100) / 100 };
      };
      const pause = function () { return new Promise(function (res) { setTimeout(res, 0); }); };
      /**
       * Computes a list of variants [color zone, relief]: spread across the workers, otherwise one after another here.
       * Returns them in the order of the list, or null after cancellation.
       */
      const runList = async function (g, data, list, label, vv) {
        const img = { w: g.iw, h: g.ih, data: data }, out = new Array(list.length);
        let done = 0;
        if (run.pool) {
          try {
            run.pool.image(img);
            msg.textContent = label(0, list.length, run.pool.size);
            busy(span[0]);
            // the expensive variants (many layers) first, the light ones fill the gaps at the end
            const order = list.map(function (_, i) { return i; }).sort(function (a, b) { return list[b][0] - list[a][0]; });
            await Promise.all(order.map(function (i) {
              return run.pool.run(params(g, list[i][0], list[i][1], vv)).then(function (r) {
                out[i] = variant(g, list[i][0], list[i][1], r);
                msg.textContent = label(++done, list.length, run.pool.size);
                busy(span[0] + (span[1] - span[0]) * done / list.length);
              });
            }));
            return run.cancel ? null : out;
          } catch (e) {
            if (run.cancel) return null;
            run.pool.close(); run.pool = null; // workers not usable: keep computing without them
          }
        }
        for (let i = 0; i < list.length; i++) {
          if (!out[i]) {
            const sol = CL.solve(img, params(g, list[i][0], list[i][1], vv));
            out[i] = variant(g, list[i][0], list[i][1], { err: GOAL_REF.map(function (r) { return CL.rate(img, sol, r); }), changes: CL.countChanges(sol).changes, contrast: sol.contrast });
          }
          msg.textContent = label(i + 1, list.length, 1);
          busy(span[0] + (span[1] - span[0]) * (i + 1) / list.length);
          await pause();
          if (run.cancel) return null;
        }
        return out;
      };
      const cancelled = function () { if (!run.silent) msg.textContent = t('opt.cancelled'); };
      const score = function (e, goal) { return e.err[goal] + GOAL_W[goal][0] * e.thick + GOAL_W[goal][1] * e.changes; };
      // A variant below 1 : 4 wins only if no other one is above it
      const better = function (a, b, goal) { return (a.contrast >= FLAT) !== (b.contrast >= FLAT) ? a.contrast >= FLAT : score(a, goal) < score(b, goal); };

      // Grid: every layer count of the color zone, relief in 0.2 mm steps from RANGE_MIN to 3 mm. Not less:
      // the relief follows the image and carries its drawing, and below about 1.2 mm too little of it is left.
      // The key filament check uses the coarse one: every second layer count, relief in 0.4 mm steps.
      const makeGrid = function (quick) {
        const zones = [], ranges = [], grid = [];
        for (let z = base.fine ? 4 : 2; z <= (base.fine ? ZONE_MAX_FINE : ZONE_MAX); z += (base.fine ? 2 : 1) * (quick ? 2 : 1)) zones.push(z);
        for (let r = RANGE_MIN; r <= 3.0001; r += quick ? 0.4 : 0.2) { const q = Math.round(Math.round(r / gC.h) * gC.h * 1000) / 1000; if (q > 0 && ranges.indexOf(q) < 0) ranges.push(q); }
        // Relief outside, layer count inside: without workers, fast and slow variants alternate this way
        for (const r of ranges) for (const z of zones) grid.push([z, r]);
        return grid;
      };
      const grid = makeGrid(false);
      const total = grid.length;
      const table = await runList(gC, dataC, grid, function (n, of, cores) {
        if (simple()) return t('opt.simple.progress', { p: Math.round(n / of * 100) });
        return t('opt.progress', { n: n, of: of, cores: cores > 1 ? t('opt.cores', { c: cores }) : '' });
      });
      if (!table) { cancelled(); return; }
      const pickFor = function (goal) { return table.reduce(function (a, b) { return better(b, a, goal) ? b : a; }); };

      // Recompute the three best of every goal at full resolution, plus the current settings. All three
      // goals get the same treatment, so a suggestion does not depend on which goal the run was started for.
      const goal = GOAL_W[v.goal] ? v.goal : 0;
      const tops = GOALS.map(function (i) {
        return table.slice().sort(function (a, b) { return better(a, b, i) ? -1 : better(b, a, i) ? 1 : 0; }).slice(0, 3);
      });
      const finishing = function () { return t(simple() ? 'opt.simple.finish' : 'opt.full'); };
      msg.textContent = finishing();
      await pause();
      const gF = geometry(base), dataF = readPixels(gF, base);
      const check = [[Math.max(2, Math.round(base.zone)), Math.max(gF.h, Math.round((gF.tmax - gF.tmin) * 1000) / 1000)]];
      const same = function (x, y) { return x[0] === y[0] && Math.abs(x[1] - y[1]) < 1e-6; };
      tops.forEach(function (top) { top.forEach(function (e) { const k = [e.zone, e.range]; if (!check.slice(1).some(function (o) { return same(o, k); })) check.push(k); }); });
      span = [0.85, 0.95];
      const full = await runList(gF, dataF, check, finishing);
      if (!full) { cancelled(); return; }
      const before = full[0];
      const picks = GOALS.map(function (i) {
        let pick = null;
        tops[i].forEach(function (e) {
          const f = full[1 + check.slice(1).findIndex(function (o) { return same(o, [e.zone, e.range]); })];
          if (!pick || better(f, pick, i)) pick = f;
        });
        return better(pick, before, i) ? pick : before; // do not make anything worse
      });
      const best = picks[goal];

      applyVariant(best);
      const pct = function (e) { return (e.err[goal] * 100).toFixed(1).replace('.', DEC()); };
      msg.textContent = simple() ? t('opt.simple.done', { line: variantLine(best, gF.tmin) })
        : t(best === before ? 'opt.best' : 'opt.took') + variantLine(best, gF.tmin) +
          t('opt.tail', { e: pct(best), prev: best === before ? '' : t('opt.prev', { e: pct(before) }), n: total });

      optResult = { picks: picks, tmin: gF.tmin };
      showAlternatives(picks, goal, gF.tmin);

      // Key filaments: does the image get better if one of the additional ones is left out? The carrier (the
      // most translucent ticked one) always stays, otherwise the whole image would get darker, and the score
      // does not measure that. Every smaller selection gets the coarse grid; it is compared with the best result of the current selection at
      // the same resolution. Only what improves the score by more than 2 % is suggested.
      const keysOn = ['white', 'grey', 'black'].filter(function (n) { return v[n + '_on']; });
      if (keysOn.length > 1) {
        const done = msg.textContent, ref = pickFor(goal), small = makeGrid(true);
        let bestSub = null, stopped = false;
        const extra = keysOn.slice().sort(function (a, b) { return v[b + '_td'] - v[a + '_td']; }).slice(1);
        const subsets = (1 << extra.length) - 1;
        for (let mask = 0; mask < subsets && !stopped; mask++) {
          span = [0.95 + 0.05 * mask / subsets, 0.95 + 0.05 * (mask + 1) / subsets];
          const vv = Object.assign({}, v), off = [];
          extra.forEach(function (n, i) { if (!(mask & (1 << i))) { vv[n + '_on'] = false; off.push(n); } });
          const t2 = await runList(gC, dataC, small, function (n, of) { return simple() ? t('opt.simple.finish') : t('opt.keys.progress', { names: off.map(label).join(' ' + t('and') + ' '), n: n, of: of }); }, vv);
          if (!t2) { stopped = true; break; }
          const e = t2.reduce(function (a, b) { return better(b, a, goal) ? b : a; });
          if (!bestSub || better(e, bestSub.e, goal)) bestSub = { e: e, off: off };
        }
        if (stopped) msg.textContent = done + (simple() ? '' : t('opt.keys.stopped'));
        else if (bestSub && better(bestSub.e, ref, goal) && score(ref, goal) - score(bestSub.e, goal) > 0.02 * score(ref, goal)) {
          msg.textContent = done;
          showKeyAdvice(bestSub, ref, gF.tmin, goal);
        } else msg.textContent = done + (simple() ? '' : t('opt.keys.none'));
      }
    } catch (e) {
      msg.textContent = t('opt.fail', { msg: e.message });
    } finally {
      if (!run.cancel) busyLast = (performance.now() - busyT0) / 1000;
      busy(null);
      if (run.pool) run.pool.close();
      optRun = null;
      btn.textContent = t('opt.run');
      if (run.cancel && !run.silent) optBtnSig = null; // canceled: the button offers the run again
      optButton();
    }
  }
  $('optimise').addEventListener('click', function () { optimise(); });
  $('optNow').addEventListener('click', function () { if (!optRun) optimise(); });
  // Changing the goal takes the suggestion the last run already found for it instead of calculating again.
  // Without a result beginner mode starts a run; a run that is still going is restarted for the new goal.
  $('goal').addEventListener('input', function () {
    const goal = GOAL_W[parseFloat($('goal').value)] ? parseFloat($('goal').value) : 0;
    if (optRun) { queueAuto(true); return; }
    if (!optResult) { if (!document.body.classList.contains('pro')) { optDone = null; optBtnSig = null; optButton(); } return; }
    const e = optResult.picks[goal];
    applyVariant(e);
    showAlternatives(optResult.picks, goal, optResult.tmin);
    $('optMsg').textContent = t('opt.applied', { line: variantLine(e, optResult.tmin) });
  });

  // ---------- Crop and dimensions ----------
  let aspect = 1;
  const numOf = function (id) { return parseFloat($(id).value); };
  function zoomReset() { $('zoom').value = 1; $('zoom').dispatchEvent(new Event('input')); }
  function syncAspect() { const w = numOf('width'), h = numOf('height'); if (w > 0 && h > 0) aspect = h / w; }
  /** Fit the height to the image format and reset the crop. */
  function fitToImage() {
    if (!source) return;
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    const w = numOf('width') > 0 ? numOf('width') : DEFAULTS.width;
    // A fixed format (e.g. LED panels) stays in place, only the crop is reset
    if ($('format').value) apply({ rot: 0, offX: 0, offY: 0 });
    else apply({ height: Math.round(w * sh / sw * 10) / 10, rot: 0, offX: 0, offY: 0 });
    zoomReset(); syncAspect();
  }
  /** Format selection shows the format that currently matches width and height, otherwise “Free”. */
  function syncFormat() {
    const key = numOf('width') + 'x' + numOf('height'), sel = $('format');
    sel.value = Array.prototype.some.call(sel.options, function (o) { return o.value === key; }) ? key : '';
  }
  $('format').addEventListener('input', function () {
    const wh = $('format').value.split('x');
    if (wh.length !== 2) return;
    apply({ width: parseFloat(wh[0]), height: parseFloat(wh[1]), offX: 0, offY: 0 });
    zoomReset(); syncAspect(); clearOpt(); compute();
  });
  $('width').addEventListener('input', function () {
    if ($('lock').checked) { if (numOf('width') > 0) apply({ height: Math.round(numOf('width') * aspect * 10) / 10 }); } else syncAspect();
  });
  $('height').addEventListener('input', function () {
    if ($('lock').checked) { if (numOf('height') > 0) apply({ width: Math.round(numOf('height') / aspect * 10) / 10 }); } else syncAspect();
  });
  $('fit').addEventListener('click', function () { fitToImage(); compute(); });
  (function () {
    const cv = $('view'), unit = function (n) { return Math.max(-1, Math.min(1, n)); };
    let last = null, onLine = false;
    // Magnifier: enlargement and shift of the preview on screen (CSS pixels). Only for looking, never exported.
    let vz = 1, vx = 0, vy = 0;
    // A finger on the preview scrolls the page as long as dragging has nothing to move: not magnified and no
    // crop to shift (free format with the aspect ratio kept). Otherwise the drag belongs to the preview.
    const touchSet = function () { cv.style.touchAction = vz > 1 || $('format').value !== '' || !$('lock').checked ? 'none' : 'pan-y'; };
    // after any change of a setting (the format switches the aspect lock by itself) and once the saved settings are in
    ['input', 'change', 'click'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(touchSet, 0); }); });
    window.addEventListener('pageshow', function () { setTimeout(touchSet, 0); });
    const viewApply = function () {
      const g = state && state.g, bw = cv.clientWidth, bh = cv.clientHeight;
      const sc = g ? Math.min(bw / g.X, bh / g.Y) : 0, mx = g ? Math.max(0, (g.X * sc * vz - bw) / 2) : 0, my = g ? Math.max(0, (g.Y * sc * vz - bh) / 2) : 0;
      vx = Math.max(-mx, Math.min(mx, vx)); vy = Math.max(-my, Math.min(my, vy));
      cv.style.transform = vz > 1 ? 'translate(' + vx + 'px,' + vy + 'px) scale(' + vz + ')' : '';
      cv.style.imageRendering = vz >= 3 ? 'pixelated' : '';
      touchSet();
    };
    const zoomTo = function (z, px, py) { // px, py: point that stays in place, relative to the middle of the preview
      z = Math.round(Math.max(1, Math.min(8, z)) * 100) / 100;
      vx = px - (px - vx) * z / vz; vy = py - (py - vy) * z / vz; vz = z;
      $('zoom').value = z; showRanges(); viewApply();
    };
    $('zoom').addEventListener('input', function () { zoomTo(parseFloat($('zoom').value) || 1, 0, 0); });
    window.addEventListener('resize', viewApply);
    touchSet();
    // Compare view: position of the pointer as a share of the image width, and whether it is on the dividing line
    const lineAt = function (e) {
      const g = state.g, box = cv.getBoundingClientRect(), sc = Math.min(box.width / g.X, box.height / g.Y);
      const x = (e.clientX - box.left - (box.width - g.X * sc) / 2) / sc; // canvas pixels
      return { share: Math.max(0, Math.min(1, (x - g.F) / g.iw)), hit: Math.abs(x - (g.F + split * g.iw)) * sc <= 16 };
    };
    const setSplit = function (s) { split = s; $('split').value = Math.round(s * 100); render(); };
    cv.addEventListener('pointerdown', function (e) {
      if (!state) return;
      cv.setPointerCapture(e.pointerId);
      if (view === 'compare' && lineAt(e).hit) { onLine = true; return; }
      last = { x: e.clientX, y: e.clientY }; cv.classList.add('dragging');
    });
    cv.addEventListener('pointermove', function (e) {
      if (state && view === 'compare') {
        const p = lineAt(e);
        if (onLine) { setSplit(p.share); return; }
        cv.classList.toggle('online', p.hit && !last);
      } else cv.classList.remove('online');
      if (!last || !state) return;
      if (vz > 1) { vx += e.clientX - last.x; vy += e.clientY - last.y; last = { x: e.clientX, y: e.clientY }; viewApply(); return; }
      const g = state.g, sc = Math.min(cv.clientWidth / g.X, cv.clientHeight / g.Y);
      let dx = (e.clientX - last.x) / sc; const dy = (e.clientY - last.y) / sc;
      last = { x: e.clientX, y: e.clientY };
      if (state.v.mirror) dx = -dx;
      // Convert the movement from the frame into the (rotated) image axes
      const th = numOf('rot') * Math.PI / 180, ix = dx * Math.cos(th) + dy * Math.sin(th), iy = -dx * Math.sin(th) + dy * Math.cos(th);
      apply({
        offX: g.slackX > 0.5 ? unit((numOf('offX') || 0) - 2 * ix / g.slackX) : 0,
        offY: g.slackY > 0.5 ? unit((numOf('offY') || 0) - 2 * iy / g.slackY) : 0,
      });
      schedule(25);
    });
    const end = function () { last = null; onLine = false; cv.classList.remove('dragging'); };
    $('split').addEventListener('input', function () { split = $('split').value / 100; if (state) render(); });
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      const box = cv.parentElement.getBoundingClientRect();
      zoomTo(vz * Math.exp(-e.deltaY * 0.0015), e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2);
    }, { passive: false });
  })();

  // ---------- Events ----------
  // Question marks fold their explanation open and closed
  document.querySelectorAll('.q').forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault();
      const t = $(b.getAttribute('aria-controls')), open = t.hidden;
      t.hidden = !open; b.setAttribute('aria-expanded', String(open));
    });
  });
  inputs.forEach(function (el) {
    el.addEventListener('input', function () { showRanges(); schedule(); });
  });
  $('file').addEventListener('change', function (e) { setFile(e.target.files[0]); });
  // ---------- Test plate ----------
  // Several test photos in one print. Every photo runs through the normal way (crop to a square, compute,
  // optimize) on its own; the meshes are moved to their place in the grid and joined per filament, so the
  // 3MF is one object with one part per filament like every other export.
  const PLATE_IDS = ['portrait-light', 'family', 'macaws', 'lake', 'portrait-dark', 'sunset', 'kingfisher', 'city-night', 'pets'];
  const PLATE_GAP = 2; // mm between two photos
  let plateKeep = null; // size settings from before a test plate, restored when the user loads an image
  let plateRunning = null, plateResult = null; // plateResult: the finished plate, waiting to be downloaded
  function plateBack() { if (!plateKeep) return; apply(plateKeep); plateKeep = null; syncAspect(); plateDrop(false); plateView(false); }
  function plateView(on) { document.body.classList.toggle('plate-view', !!on); $('plateView').hidden = !on; }
  /** A change of any setting makes the finished plate stale: its preview goes, and it has to be created again. */
  function plateDrop(note) {
    if (!plateResult) return;
    plateResult = null; $('plateExport').disabled = true; plateView(false);
    if (note) $('plateMsg').textContent = t('plate.stale');
  }
  $('panel').addEventListener('input', function (ev) { if (!plateRunning) plateDrop(true); });
  $('plateViewClose').addEventListener('click', function () { plateView(false); });
  function plateSel() { return Array.prototype.slice.call(document.querySelectorAll('#plateList input:checked')).map(function (el) { return el.value; }); }
  function plateInfo(note) {
    const n = parseFloat($('plateN').value) === 2 ? 2 : 3, size = parseFloat($('plateSize').value) || 66, k = plateSel().length;
    document.querySelectorAll('#plateList label').forEach(function (l) { l.classList.toggle('on', l.querySelector('input').checked); });
    $('plateInfo').textContent = note || t('plate.info', { k: k, n: n * n, w: Math.round(n * size + (n - 1) * PLATE_GAP) });
  }
  function plateLabels() { document.querySelectorAll('#plateList label').forEach(function (l) { const name = t('plate.img.' + l.querySelector('input').value); l.querySelector('span').textContent = name; l.querySelector('img').alt = name; l.title = name; }); }
  PLATE_IDS.forEach(function (id) {
    const l = document.createElement('label'), c = document.createElement('input'), im = document.createElement('img'), sp = document.createElement('span');
    c.type = 'checkbox'; c.value = id; c.checked = true; c.autocomplete = 'off';
    im.src = 'img/test/' + id + '.jpg'; im.loading = 'lazy';
    c.addEventListener('change', function () {
      const n = parseFloat($('plateN').value) === 2 ? 4 : 9;
      if (c.checked && plateSel().length > n) { c.checked = false; plateInfo(t('plate.max', { n: n })); return; }
      plateInfo();
    });
    l.appendChild(c); l.appendChild(im); l.appendChild(sp); $('plateList').appendChild(l);
  });
  $('plateN').addEventListener('input', function () {
    const two = parseFloat($('plateN').value) === 2;
    $('plateSize').value = two ? 85 : 66;
    // 2 × 2: the first four of the list (portrait, family, colorful, landscape); 3 × 3: all
    document.querySelectorAll('#plateList input').forEach(function (c, i) { c.checked = !two || i < 4; });
    plateInfo();
  });
  $('plateSize').addEventListener('input', function () { plateInfo(); });
  plateLabels(); plateInfo();
  /** The photos come in a script of their own (data URLs), loaded on first use; see tools/make-testimages.js. */
  function plateImages() {
    if (CL.TEST_IMAGES) return Promise.resolve(CL.TEST_IMAGES);
    return new Promise(function (ok, fail) {
      const sc = document.createElement('script'), cur = document.querySelector('script[src*="js/app.js"]'), q = cur ? (cur.getAttribute('src').split('?')[1] || '') : '';
      sc.src = 'data/testimages.js' + (q ? '?' + q : '');
      sc.onload = function () { if (CL.TEST_IMAGES) ok(CL.TEST_IMAGES); else fail(new Error('no data')); };
      sc.onerror = function () { fail(new Error('load')); };
      document.head.appendChild(sc);
    });
  }
  function plateImage(url) { return new Promise(function (ok, fail) { const im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { fail(new Error('image')); }; im.src = url; }); }
  async function runPlate() {
    const btn = $('plateRun'), msg = $('plateMsg');
    if (plateRunning) { plateRunning.cancel = true; if (optRun) { optRun.cancel = true; if (optRun.pool) optRun.pool.close(); } return; }
    const ids = plateSel(), n = parseFloat($('plateN').value) === 2 ? 2 : 3;
    const size = Math.max(30, Math.min(150, parseFloat($('plateSize').value) || 66));
    if (!ids.length) { msg.textContent = t('plate.none'); return; }
    const run = plateRunning = { cancel: false }, keep = read();
    plateResult = null; $('plateExport').disabled = true; plateView(false);
    btn.textContent = t('plate.cancel');
    try {
      msg.textContent = t('plate.load');
      let imgs;
      try { imgs = await plateImages(); } catch (e) { msg.textContent = t('plate.loadfail'); return; }
      const bySlot = {}, items = [], shots = [], rows = Math.ceil(ids.length / n); // rows in use; the first photo sits top left
      let wMm = 0, hMm = 0, hz = 0, hLayer = 0, zTop = 0, base = 0, first = 0, tris = 0;
      for (let i = 0; i < ids.length && !run.cancel; i++) {
        const id = ids[i], name = t('plate.img.' + id);
        msg.textContent = t('plate.step', { i: i + 1, k: ids.length, name: name });
        const im = await plateImage(imgs[id]);
        clearTimeout(autoTimer);
        while (optRun) { optRun.cancel = true; optRun.silent = true; if (optRun.pool) optRun.pool.close(); await new Promise(function (r) { setTimeout(r, 100); }); }
        source = im; skinTest = false; skinTestNext = false; imageSerial++; fileName = id + '.jpg'; fileError = false; showFileName();
        clearOpt(); $('format').value = '';
        apply({ lock: false, width: size, height: size, rot: 0, offX: 0, offY: 0 });
        zoomReset(); syncAspect(); compute();
        await optimise();
        if (run.cancel || !state) break;
        const g = state.g, col = i % n, row = (i / n) | 0, tw = g.X * g.res, th = g.Y * g.res;
        const dx = col * (tw + PLATE_GAP), dy = (rows - 1 - row) * (th + PLATE_GAP);
        parts().forEach(function (p) {
          const a = p.tris;
          if (!a.length) return;
          for (let q = 0; q < a.length; q += 3) { a[q] += dx; a[q + 1] += dy; }
          const e = bySlot[p.fil.slot] || (bySlot[p.fil.slot] = { fil: p.fil, chunks: [], len: 0 });
          e.chunks.push(a); e.len += a.length; tris += a.length / 9;
        });
        CL.check3mf(tris); // too large already: say so now, not after the remaining photos
        // the backlit preview of this photo, for the overview of the whole plate
        const cv = document.createElement('canvas'), sim = state.sol.sim; cv.width = g.iw; cv.height = g.ih;
        const cx = cv.getContext('2d'), id8 = cx.createImageData(g.iw, g.ih);
        for (let q = 0, o = 0; q < g.iw * g.ih; q++, o += 4) { for (let c = 0; c < 3; c++) id8.data[o + c] = Math.round(CL.linToSrgb(Math.max(0, Math.min(1, sim[q * 3 + c]))) * 255); id8.data[o + 3] = 255; }
        cx.putImageData(id8, 0, 0);
        shots.push({ cv: cv, col: col, row: row, name: name });
        items.push(t('plate.item', { name: name, z: state.sol.zoneLayers, t: com(Math.round((state.zFlat + g.tmax) * 100) / 100) }));
        wMm = Math.max(wMm, dx + tw); hMm = Math.max(hMm, (rows - 1) * (th + PLATE_GAP) + th);
        hLayer = g.h; hz = g.hz; base = g.base; first = state.v.first; zTop = Math.max(zTop, state.zFlat);
        await new Promise(function (r) { setTimeout(r, 30); });
      }
      if (run.cancel || !items.length) { msg.textContent = t('plate.stopped'); return; }
      msg.textContent = t('exp.mesh');
      await new Promise(function (r) { setTimeout(r, 30); });
      const list = Object.keys(bySlot).map(function (k) { return bySlot[k]; }).sort(function (a, b) { return a.fil.slot - b.fil.slot; });
      const pl = list.map(function (e) {
        const all = new Float32Array(e.len); let o = 0;
        e.chunks.forEach(function (c) { all.set(c, o); o += c.length; });
        e.chunks = null;
        return { name: e.fil.name, hex: e.fil.hex, tris: all, slot: e.fil.slot };
      });
      const stem = 'lithochroma_testplate_' + n + 'x' + n;
      const fine = hz < hLayer ? CL.ranges3mf([{ min: base, max: zTop, layer: hz }]) : null;
      const settings = Object.assign({ layer_height: Math.round(hLayer * 1000) / 1000 }, SLICER_PRESET);
      // overview: all photos side by side as they will lie on the plate
      const tile = shots[0].cv.width, gapPx = Math.max(2, Math.round(tile * PLATE_GAP / size));
      const pc = $('plateCanvas'), colsUsed = Math.min(n, ids.length);
      pc.width = colsUsed * tile + (colsUsed - 1) * gapPx; pc.height = rows * tile + (rows - 1) * gapPx;
      const px = pc.getContext('2d'); px.clearRect(0, 0, pc.width, pc.height);
      shots.forEach(function (sh) { px.drawImage(sh.cv, sh.col * (tile + gapPx), sh.row * (tile + gapPx), tile, tile); });
      plateResult = { pl: pl, stem: stem, settings: settings, fine: fine, sections: slicerSections({ first: first, layer: hLayer, slots: list, is3mf: true,
        range: hz < hLayer ? t('dlg.range.v', { a: com(base), b: com(zTop), h: com(hz) }) : '' }) };
      $('plateViewNote').textContent = t('plate.view.note');
      msg.textContent = t('plate.done', { k: items.length, w: Math.round(wMm), h: Math.round(hMm), list: items.join('; ') });
      $('plateExport').disabled = false;
      plateView(true);
    } catch (e) {
      msg.textContent = exportFail(e, true);
    } finally {
      plateRunning = null;
      btn.textContent = t('plate.run');
      // The last photo stays loaded as it was optimized, so the result on screen and the button "Optimize"
      // stay true. The size the user had set comes back with the next image they load (see setFile).
      if (!plateKeep) plateKeep = { lock: keep.lock, width: keep.width, height: keep.height };
      optButton();
    }
  }
  $('plateRun').addEventListener('click', function () { runPlate(); });
  $('plateExport').addEventListener('click', async function () {
    const r = plateResult, msg = $('plateMsg'), btn = $('plateExport');
    if (!r || plateRunning) return;
    btn.disabled = true;
    try {
      msg.textContent = t('exp.mesh');
      await new Promise(function (ok) { setTimeout(ok, 30); });
      const files = CL.files3mf(CL.model3mfChunks(r.pl, r.stem), CL.config3mf(r.pl, r.stem, r.settings), r.fine);
      msg.textContent = t('exp.pack');
      await new Promise(function (ok) { setTimeout(ok, 30); });
      download(await CL.zipPack(files), r.stem + '.3mf', 'model/3mf');
      msg.textContent = t('plate.saved', { name: r.stem + '.3mf' });
      showSlicer(r.sections, r.stem);
    } catch (e) { msg.textContent = exportFail(e, true); }
    btn.disabled = !plateResult;
  });

  /** Calibration tab: the filament set in use (a second list that follows the one on the first tab) and its filaments. */
  function calFilaments() {
    const sel = $('calKit'), box = $('calFils'), v = read();
    sel.textContent = '';
    Array.prototype.forEach.call(kitSel.options, function (o) { const c = document.createElement('option'); c.value = o.value; c.textContent = o.textContent; sel.appendChild(c); });
    sel.value = kitSel.value;
    box.textContent = '';
    ROLES.forEach(function (r) {
      if ((r + '_on') in v && !v[r + '_on']) return;
      const sp = document.createElement('span'), dot = document.createElement('i');
      dot.style.background = v[r + '_hex'];
      sp.appendChild(dot);
      sp.appendChild(document.createTextNode(t('cal.fil.item', { name: v[r + '_name'] || label(r), td: String(v[r + '_td']).replace('.', DEC()) })));
      box.appendChild(sp);
    });
  }
  $('calKit').addEventListener('input', function () { kitSel.value = $('calKit').value; kitSel.dispatchEvent(new Event('input')); calFilaments(); });
  $('calFilEdit').addEventListener('click', function () { showTab('make'); const el = document.querySelector('select[data-p="white_db"]'); if (el) el.scrollIntoView({ block: 'center' }); });

  /** The two tabs of the side panel: making a lithophane, and the test prints for calibrating. */
  function showTab(name) {
    document.body.classList.toggle('tab-cal', name === 'cal');
    document.body.classList.toggle('tab-res', name === 'res');
    if (name === 'res') resShow();
    if (name === 'cal') { $('skinLvlCal').value = $('skin_lvl').value; calFilaments(); plateView(!!plateResult); } else plateView(false);
    document.querySelectorAll('.tabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === name)); });
  }
  document.querySelectorAll('.tabs button').forEach(function (b) { b.addEventListener('click', function () { showTab(b.dataset.tab); }); });
  // ---------- Results tab: photos of test prints per filament set ----------
  // The list of photos (data/results.js, written by tools/make-results.js) is loaded when the tab is first opened.
  const RES_IDS = ['portrait-light', 'portrait-dark', 'family', 'lake', 'sunset', 'kingfisher', 'city-night', 'macaws', 'pets'];
  let resLoad = null;
  function resList() {
    if (CL.RESULTS) return Promise.resolve(CL.RESULTS);
    return resLoad || (resLoad = new Promise(function (ok, fail) {
      const sc = document.createElement('script'), cur = document.querySelector('script[src*="js/app.js"]'), q = cur ? (cur.getAttribute('src').split('?')[1] || '') : '';
      sc.src = 'data/results.js' + (q ? '?' + q : '');
      sc.onload = function () { if (CL.RESULTS) ok(CL.RESULTS); else fail(new Error('no data')); };
      sc.onerror = function () { resLoad = null; fail(new Error('load')); };
      document.head.appendChild(sc);
    }));
  }
  /** Sorts the files of one set by what their names say (see img/results/README.md). */
  function resSort(files) {
    const out = { photos: [], plate: [], cal: [], more: [] };
    files.forEach(function (f) {
      const n = f.toLowerCase(), id = RES_IDS.filter(function (x) { return n.indexOf(x) === 0; })[0];
      if (id) out.photos.push({ file: f, id: id });
      else if (/^(plate|platte)/.test(n)) out.plate.push({ file: f });
      else if (/^(cal|kal)/.test(n)) out.cal.push({ file: f });
      else out.more.push({ file: f });
    });
    out.photos.sort(function (a, b) { return RES_IDS.indexOf(a.id) - RES_IDS.indexOf(b.id) || (a.file < b.file ? -1 : 1); });
    return out;
  }
  function resDraw(lib) {
    const kits = Object.keys(CL.FILAMENT_KITS).filter(function (k) { return k !== 'generic'; });
    const url = function (k, f) { return 'img/results/' + encodeURIComponent(k) + '/' + encodeURIComponent(f); };
    const fig = function (k, p, cap) {
      const u = esc(url(k, p.file)), img = '<img src="' + u + '" alt="' + esc(cap) + '" loading="lazy">';
      const body = p.id ? '<div class="duo"><img src="img/test/' + p.id + '.jpg" alt="" loading="lazy">' + img + '</div>' : img;
      return '<figure><a href="' + u + '" target="_blank" rel="noopener">' + body + '</a><figcaption>' + esc(cap) + '</figcaption></figure>';
    };
    const block = function (k, head, list, wide, cap) {
      return list.length ? '<h3>' + esc(head) + '</h3><div class="resgrid' + (wide ? ' wide' : '') + '">' + list.map(function (p) { return fig(k, p, cap(p)); }).join('') + '</div>' : '';
    };
    const plain = function (p) { return p.file.replace(/\.[a-z]+$/i, ''); };
    $('results').innerHTML = kits.map(function (k) {
      const s = resSort(lib[k] || []), n = (lib[k] || []).length;
      const fils = CL.FILAMENTS.filter(function (f) { return f.kit === k; });
      const has = function (key) { return t(key) !== key; };
      const pc = function (ab, d) { const p = Math.exp(-ab * d) * 100; return (p < 10 ? dec(Math.round(p * 10) / 10) : String(Math.round(p))) + ' %'; };
      // one row per filament: color, name, TD, and what it lets through if that was measured
      const meas = fils.some(function (f) { return f.abs; });
      const rows = fils.map(function (f) {
        return '<tr><th><i style="background:' + esc(f.hex) + '"></i>' + esc(f.name) + '</th><td>' + esc(dec(f.td)) + '</td>' +
          (meas ? (f.abs ? f.abs.map(function (ab) { return '<td>' + pc(ab, f.role === 'white' ? 1 : 0.1) + '</td>'; }).join('') : '<td>–</td><td>–</td><td>–</td>') : '') + '</tr>';
      }).join('');
      const table = '<table class="restab"><thead><tr><th>' + esc(t('head.fil')) + '</th><td>TD</td>' + (meas ? ['x.c.r', 'x.c.g', 'x.c.b'].map(function (c) { return '<td>' + esc(t(c)) + '</td>'; }).join('') : '') + '</tr></thead><tbody>' + rows + '</tbody></table>' +
        (meas ? '<p class="resnone">' + esc(t('res.through')) + '</p>' : '');
      const list = function (key, cls, head) {
        return has(key) ? '<div class="resuse ' + cls + '"><h3>' + esc(t(head)) + '</h3><ul>' + t(key).split('|').map(function (x) { return '<li>' + esc(x.trim()) + '</li>'; }).join('') + '</ul></div>' : '';
      };
      const use = list('res.good.' + k, 'good', 'res.good') + list('res.bad.' + k, 'bad', 'res.bad');
      return '<article id="res_' + esc(k) + '"><header><h2>' + esc(CL.FILAMENT_KITS[k]) + '</h2>' + (has('res.status.' + k) ? '<p class="resstatus">' + esc(t('res.status.' + k)) + '</p>' : '') + '</header>' +
        '<div class="rescols"><div>' + (use || '<p class="resnone">' + esc(t('res.nouse')) + '</p>') + '</div><div>' + table + '</div></div>' +
        (n ? block(k, t('res.photos'), s.photos, false, function (p) { return t('plate.img.' + p.id); }) + block(k, t('res.plate'), s.plate, true, plain) +
          block(k, t('res.cal'), s.cal, true, plain) + block(k, t('res.more'), s.more, false, plain) : '<p class="resnone">' + esc(t('res.none')) + '</p>') + '</article>';
    }).join('');
    $('resNav').innerHTML = kits.map(function (k) { return '<button type="button" data-kit="' + esc(k) + '">' + esc(CL.FILAMENT_KITS[k]) + ' <small>· ' + esc(t('res.count', { n: (lib[k] || []).length })) + '</small></button>'; }).join('');
  }
  function resShow() {
    resList().then(resDraw, function () { $('results').innerHTML = '<p class="resnone">' + esc(t('res.fail')) + '</p>'; $('resNav').textContent = ''; });
  }
  $('resNav').addEventListener('click', function (ev) {
    const b = ev.target.closest('button[data-kit]'), el = b && document.getElementById('res_' + b.dataset.kit);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  // The test card is an image like any other, but the user stays on this tab: the preview shows the card,
  // and the button below the level exports it (the same export as on the first tab).
  $('skinTest').addEventListener('click', function () { loadSkinTest(); plateView(false); });
  $('skinExport').addEventListener('click', function () { $('export3mf').click(); });
  // the level read off the card: the same setting as on the first tab, shown here too
  $('skinLvlCal').addEventListener('input', function () { $('skin_lvl').value = $('skinLvlCal').value; $('skin_lvl').dispatchEvent(new Event('input', { bubbles: true })); });
  $('skin_lvl').addEventListener('input', function () { $('skinLvlCal').value = $('skin_lvl').value; });
  const drop = $('drop');
  $('emptyPick').addEventListener('click', function () { $('file').click(); });
  ['dragenter', 'dragover'].forEach(function (t) { document.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); $('empty').classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (t) { document.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('over'); $('empty').classList.remove('over'); }); });
  document.addEventListener('drop', function (e) { if (e.dataTransfer.files.length) setFile(e.dataTransfer.files[0]); });
  document.addEventListener('paste', function (e) {
    const f = Array.prototype.find.call(e.clipboardData.files, function (x) { return /^image\//.test(x.type); });
    if (f) setFile(f);
  });
  document.querySelectorAll('#views button').forEach(function (b) {
    b.addEventListener('click', function () {
      view = b.dataset.view;
      $('splitRow').hidden = view !== 'compare';
      document.querySelectorAll('#views button').forEach(function (o) { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', String(o === b)); });
      if (state) render();
    });
  });
  // Slider back to the starting value; the focus goes to the slider, because the button disappears afterwards
  document.querySelectorAll('.rst').forEach(function (b) {
    b.addEventListener('click', function () {
      const k = b.dataset.reset, a = {};
      a[k] = DEFAULTS[k]; apply(a);
      const r = document.querySelector('input[data-p="' + k + '"]'); if (r) r.focus();
      compute();
    });
  });
  // Fine color zone on/off: adjust the layer count along with it, so that the zone stays about the same thickness
  $('fine').addEventListener('input', function () {
    const on = $('fine').checked, z = Math.round(parseFloat($('zone').value)) || DEFAULTS.zone;
    apply({ zone: on ? Math.min(ZONE_MAX_FINE, z * 2) : Math.max(2, Math.min(ZONE_MAX, Math.round(z / 2))) });
  });
  document.querySelectorAll('select.slot').forEach(function (sel) {
    sel.addEventListener('input', function () {
      const r = sel.dataset.p.replace('_slot', ''), k = parseFloat(sel.value), prev = slotNow[r];
      const other = SLOT_ORDER.filter(function (o) { return o !== r && slotNow[o] === k; })[0];
      if (other && prev) { const a = {}; a[other + '_slot'] = prev; apply(a); }
    });
  });
  $('export3mf').addEventListener('click', function () { runExport('3mf'); });
  $('exportZip').addEventListener('click', function () { runExport('zip'); });
  $('exportCal').addEventListener('click', function () { runExport('cal'); });
  $('debugBtn').addEventListener('click', function () {
    const d = debugReport();
    if (!d) return;
    download([JSON.stringify(d, null, 2)], 'lithochroma_diagnose.json', 'application/json');
    $('debugMsg').textContent = t('debug.done');
  });
  $('exportX').addEventListener('click', function () { runExport('x'); });
  $('cardOld').addEventListener('click', function () { cardStart(false); });
  $('xSkinSet').addEventListener('click', function () {
    const lvl = $('xSkinSet').dataset.lvl;
    if (!lvl) return;
    $('skin_lvl').value = lvl; $('skin_lvl').dispatchEvent(new Event('input', { bubbles: true }));
    xStatus();
  });
  $('skin_lvl').addEventListener('input', function () { xStatus(); });
  $('xSave').addEventListener('click', function () { if (xLib[cardKey(read())]) $('xMsg').textContent = t('x.saved', { name: settingsWrite('colorcard') }); });
  // in the dialog: the reading on show, whether or not it gets applied
  $('cardSave').addEventListener('click', function () {
    if (!cw || !cw.x || !cw.fit || !cw.read) return;
    const rec = xCleanOne({ cell: cw.cell, date: new Date().toISOString().slice(0, 10), readings: cw.read.readings, caps: cw.read.caps, stats: cw.read.stats });
    if (rec) $('cardSaveMsg').textContent = t('x.saved', { name: settingsWrite('colorcard', rec, cw.fit) });
  });
  $('cardOpen').addEventListener('click', cardStart);
  $('cardNext').addEventListener('click', cardNext);
  $('cardBack').addEventListener('click', cardBack);
  $('cardCancel').addEventListener('click', function () { $('cardDlg').close(); });
  $('cardScale').addEventListener('input', function () { cw.scale = parseFloat($('cardScale').value); try { localStorage.setItem(CARD_SCALE, String(cw.scale)); } catch (e) { /* does not matter */ } cardStageDraw(); });
  $('cardPick').addEventListener('click', function () { $('cardFile').click(); });
  $('cardFile').addEventListener('change', function () { const f = $('cardFile').files[0]; $('cardFile').value = ''; cardLoad(f); });
  $('cardAgain').addEventListener('click', cardRetake);
  $('cardCanvas').addEventListener('click', cardTap);
  // the photo may also be dropped onto the dialog or pasted
  // Dropped or pasted pictures belong to the dialog while it is open: they must not reach the page behind
  // it, which would take them as the picture to print.
  $('cardDlg').addEventListener('dragover', function (ev) { ev.preventDefault(); ev.stopPropagation(); });
  $('cardDlg').addEventListener('drop', function (ev) {
    ev.preventDefault(); ev.stopPropagation();
    const f = ev.dataTransfer && ev.dataTransfer.files[0];
    if (cw && cw.step === 2 && f) cardLoad(f);
  });
  $('cardDlg').addEventListener('paste', function (ev) {
    ev.stopPropagation();
    if (!cw || cw.step !== 2 || !ev.clipboardData) return;
    const f = Array.prototype.filter.call(ev.clipboardData.files || [], function (x) { return /^image\//.test(x.type); })[0];
    if (f) { ev.preventDefault(); cardLoad(f); }
  });
  $('cardClear').addEventListener('click', function () { const v = read(); cw = null; delete xLib[cardKey(v)]; xSave(); cardChanged({}, CARD_ROLES.map(function (r) { return cardSig(v, r); })); cardStatus(); clearOpt(); schedule(); });
  ['td_from', 'td_to', 'td_step'].forEach(function (id) { $(id).addEventListener('input', tdInfo); });
  $('nozzle').addEventListener('input', function () { if (document.body.classList.contains('pro')) apply({ cell: Math.round(parseFloat($('nozzle').value) * 10) / 10 }); });
  // ---------- Settings as a file ----------
  // Everything set in the panel plus what the color card measured for the four filaments in use, so a profile
  // per filament set can be kept and moved to another browser. Not the image, and not what belongs to it
  // (crop, rotation, magnifier, the result of the optimization).
  const SET_SKIP = ['rot', 'offX', 'offY', 'zoom', 'auto_zone', 'auto_range'];
  /**
   * The settings file as an object. rec, fit: a reading of the expert card that is not applied (yet) and what
   * CL.expertFit made of it; the file then holds its absorptions as the color card's values, so loading the
   * file applies that reading. Without them: the values in use and the stored reading, if there is one.
   */
  function settingsFile(rec, fit) {
    const v = read(), keep = {}, cal = {};
    Object.keys(v).forEach(function (k) { if (SET_SKIP.indexOf(k) < 0) keep[k] = v[k]; });
    CARD_ROLES.forEach(function (r) { const a = fit ? fit.abs[r].map(function (x) { return Math.round(x * 1e4) / 1e4; }) : cardAbs(v, r); if (a) cal[cardSig(v, r)] = a; });
    const out = { app: 'LithoChroma', kind: 'settings', version: 1, saved: new Date().toISOString(), settings: keep, calibration: cal }, x = rec || xLib[cardKey(v)];
    if (x) {
      out.expert = x;
      const f = fit || CL.expertFit(x.readings, CL.PHOTO_FLOOR, x.caps, x.stats, { cell: x.cell });
      if (f && f.ok) out.report = xFigures(f, x.cell);
    }
    return out;
  }
  /** Writes the settings file; returns its name. stem: 'settings', or 'expert' for the one from the expert card. */
  function settingsWrite(stem, rec, fit) {
    const name = 'lithochroma_' + stem + '_' + (String(kitSel.value || '').replace(/[^a-z0-9-]/gi, '') || 'custom') + '.json';
    download([JSON.stringify(settingsFile(rec, fit), null, 2)], name, 'application/json');
    return name;
  }
  function settingsSave() { $('setMsg').textContent = t('set.saved', { name: settingsWrite('settings') }); }
  /** Takes over a settings file: only keys this version knows, only values of the type it expects. */
  function settingsLoad(text) {
    let d = null;
    try { d = JSON.parse(text); } catch (e) { d = null; }
    if (!d || d.app !== 'LithoChroma' || d.kind !== 'settings' || !d.settings || typeof d.settings !== 'object') { $('setMsg').textContent = t('set.bad'); return; }
    proKeptDrop(); // the file replaces the settings; pro values kept from before must not come back over it
    const cur = read(), take = {};
    let n = 0;
    Object.keys(cur).forEach(function (k) {
      const x = d.settings[k];
      if (SET_SKIP.indexOf(k) >= 0 || typeof x !== typeof cur[k]) return;
      if (typeof x === 'number' && !isFinite(x)) return;
      if (typeof x === 'string' && x.length > 200) return;
      take[k] = x; n++;
    });
    const cal = CL.cardLibClean(d.calibration && typeof d.calibration === 'object' ? d.calibration : {}), calN = Object.keys(cal).length;
    dropAlt(); clearOpt();
    apply(checkDb(Object.assign({}, cur, take, { auto_zone: 0, auto_range: 0 })));
    if (calN) cardChanged(cal, []);
    { const xr = xCleanOne(d.expert); if (xr) { xLib[cardKey(read())] = xr; xSave(); } } // a reading of the expert card: belongs to the file's filaments
    syncKit(); cardStatus(); tdInfo(); calFilaments(); $('skinLvlCal').value = $('skin_lvl').value; optBtnSig = null;
    if (source) { syncAspect(); compute(); } else read();
    $('setMsg').textContent = t('set.loaded', { n: n }) + (calN ? t('set.loaded.cal', { n: calN }) : '.');
  }
  $('setSave').addEventListener('click', settingsSave);
  $('setLoad').addEventListener('click', function () { $('setFileIn').value = ''; $('setFileIn').click(); });
  $('setFileIn').addEventListener('change', function () {
    const f = $('setFileIn').files && $('setFileIn').files[0];
    if (!f) return;
    if (f.size > 1e6) { $('setMsg').textContent = t('set.bad'); return; }
    const rd = new FileReader();
    rd.onload = function () { settingsLoad(String(rd.result)); };
    rd.onerror = function () { $('setMsg').textContent = t('set.bad'); };
    rd.readAsText(f);
  });
  $('reset').addEventListener('click', function () { proKeptDrop(); dropAlt(); $('optMsg').textContent = ''; apply(DEFAULTS); syncKit(); cardStatus(); tdInfo(); fitToImage(); compute(); });
  window.addEventListener('resize', function () { if (state) render(); });

  // ---------- Language ----------
  /** Everything that is not plain markup: lists, default part names, status lines, the facts below the preview. */
  function refreshLanguage() {
    document.querySelectorAll('.lang button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === CL.LANG)); });
    relabelLists(); cardStatus(); if (cw && $('cardDlg').open) cardShow(); syncNames(); showFileName(); showRanges(); tdInfo(); plateLabels(); plateInfo(); calFilaments();
    // status lines were written in the previous language
    $('optMsg').textContent = ''; $('exportMsg').textContent = ''; $('tdMsg').textContent = ''; $('mixMsg').textContent = ''; $('xMsg').textContent = ''; dropAlt();
    if (optRun) $('optimise').textContent = t('opt.cancel');
  }
  document.querySelectorAll('.lang button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.lang === CL.LANG) return;
      CL.setLang(b.dataset.lang);
      optDone = null; optBtnSig = null; // the suggestions were written in the previous language: the button offers a new run
      refreshLanguage();
      if (document.body.classList.contains('tab-res')) resShow();
      compute();
    });
  });

  CL.applyI18n();
  load();
  refreshLanguage();
  cardSync();
  syncKit();
  window.addEventListener('pageshow', function () { load(); syncNames(); syncKit(); tdInfo(); compute(); });
  syncAspect();
  compute();
})();
