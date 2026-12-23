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
    pro: false, nozzle: 0.4, zone: 5, goal: 0, auto_zone: 0, auto_range: 0, td_from: 0.2, td_to: 10, td_step: 0.1, rot: 0, offX: 0, offY: 0, height: 66.7, lock: true,
    mirror: false, ev: 0, contrast: 1, sat: 1, hi: 0, sh: 0, hue: 0, temp: 0, autolevel: false,
    // slicer slot per filament; counted through the filaments in use, see syncSlots()
    white_slot: 1, cyan_slot: 2, magenta_slot: 3, yellow_slot: 4, grey_slot: 5, black_slot: 6,
    swap: 60, // seconds per filament change, only for the time estimate
    own_fil: false, // pro mode: "Generic" is chosen as the set, see ownOn()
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
    layer: 0.1, first: 0.2, baseLayers: 1, tmin: 0.2, tmax: 1.8, fine: false, cover_on: false, cover: 0.6, skin_lvl: 0, relief2: false, stack_src: 'measured', swap_on: false, lamp: 6500,
    slots: 0,       // filament slots on the printer; 0 = not set, nothing is checked
    stand_gap: 0.3, // play of the print in the slot of the stand (mm, both sides together)
  };

  // Fine color zone: half the layer height, more layers allowed in return
  const ZONE_MAX = 10, ZONE_MAX_FINE = 14;
  // Thinnest layer a common 0.4 mm nozzle profile prints. The fine color zone never goes below it.
  const MIN_LAYER = 0.08, MIN_LAYER_02 = 0.05; // a 0.2 mm nozzle prints thinner layers
  /** Layer height of the color zone: the layer height, or half of it with the fine color zone, never below what the nozzle prints. */
  function zoneH(h, fine, nozzle) { return fine ? Math.min(h, Math.max(h / 2, nozzle <= 0.25 ? MIN_LAYER_02 : MIN_LAYER)) : h; }
  /** The set's measured table for the color layers as they are set now (CL.stackAt); null without one. */
  const tableAt = {};
  function kitTable(kit) {
    const T = (CL.KIT_STACKS || {})[kit]; if (!T) return null;
    const h = zoneH(parseFloat($('layer').value) || T.h, $('fine').checked, parseFloat($('nozzle').value) || 0.4), k = kit + '@' + Math.round(h * 1000);
    return tableAt[k] || (tableAt[k] = CL.stackAt(T, Math.round(h * 1000) / 1000));
  }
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
  // "Delete saved data" has emptied the storage and the page is about to reload: nothing is written any more,
  // or a calculation still on its way would put the old values back.
  let wiped = false;

  // ---------- Settings ----------
  function load() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {};
      // earlier defaults of the color strength (3, then 0.8) move to the current one
      if (saved.model !== MODEL && (saved.power === 3 || saved.power === 0.8)) saved.power = DEFAULTS.power;
      // the earlier coarse grid (0.25 mm pixels, 0.8 mm color cells) showed as blocks: move it to the finer default
      if (!saved.grid && saved.res === 0.25 && saved.cell === 0.8) { saved.res = DEFAULTS.res; saved.cell = DEFAULTS.cell; }
      // skin tones as fine lines were the default (level 3) for a few hours on 2026-12-07 and are off again:
      // settings saved until then go back to off once
      if (!saved.skin0) saved.skin_lvl = DEFAULTS.skin_lvl;
      // automatic contrast was on by default until the stack tables came: a table takes the photo as it is,
      // settings saved until then switch it off once
      if (!saved.lvl0) saved.autolevel = DEFAULTS.autolevel;
    } catch (e) { /* continue without storage */ }
    const all = checkDb(Object.assign({}, DEFAULTS, saved));
    // Keep to the limits of the TD stairs for older saved values as well
    all.td_from = Math.max(CL.TD_STAIRS_MIN, Math.min(CL.TD_STAIRS_TOP, parseFloat(all.td_from) || CL.TD_STAIRS_MIN));
    all.td_to = Math.max(CL.TD_STAIRS_MIN, Math.min(CL.TD_STAIRS_TOP, parseFloat(all.td_to) || CL.TD_STAIRS_TOP));
    apply(all);
  }
  function apply(v) {
    // which filaments the lists offer depends on these two: first they, then the lists, then what is selected in them
    if ('own_fil' in v || 'pro' in v) {
      ['own_fil', 'pro'].forEach(function (k) { if (k in v) document.querySelector('[data-p="' + k + '"]').checked = !!v[k]; });
      relabelLists();
    }
    inputs.forEach(function (el) {
      const k = el.dataset.p;
      if (!(k in v)) return;
      if (el.type === 'checkbox') el.checked = !!v[k]; else el.value = v[k];
    });
    $('zone').max = $('fine').checked ? ZONE_MAX_FINE : ZONE_MAX;
    showRanges();
  }
  /** The settings as they stand in the fields, numbers kept to the limits of their fields. Reads only. */
  function values() {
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
    return v;
  }
  /** The settings as values() gives them, and stores them: for everything that works with a change (compute, exports, files). */
  function read() {
    const v = values();
    if (!wiped) try { localStorage.setItem(STORE, JSON.stringify(Object.assign({ model: MODEL, grid: 1, skin0: 1, lvl0: 1 }, v))); } catch (e) { /* does not matter */ }
    return v;
  }
  function showRanges() {
    document.querySelectorAll('.row input[type=range]').forEach(function (r) {
      const v = parseFloat(r.value);
      const p = r.dataset.p, sign = v > 0 ? '+' : '';
      r.nextElementSibling.textContent = p === 'ev' ? sign + dec(v.toFixed(2)) : p === 'hue' ? sign + Math.round(v) + '°' :
        p === 'hi' || p === 'sh' || p === 'temp' ? sign + Math.round(v * 100) + t('pct') : Math.round(v * 100) + t('pct');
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
    el.addEventListener('input', function () {
      // A set with a color table mixes by its table: there the color is only what the slicer shows, and the set stays.
      if (el.type === 'color' && document.body.classList.contains('table-set')) return;
      const a = {}; a[el.dataset.role + '_db'] = ''; apply(a);
    });
  });
  // ---------- Color window ----------
  // The browser's own color window shows RGB or hex, depending on the browser, so a click on a color field opens
  // this one with both. Every change goes into the color field at once, which then does the rest.
  (function () {
    const dlg = $('colorDlg'), area = $('colorArea'), hue = $('colorHue'), hex = $('colorHex'), rgb = [$('colorR'), $('colorG'), $('colorB')];
    let field = null, H = 0, S = 0, V = 0; // hue 0-360, saturation and value 0-1; kept apart so gray does not lose its hue
    const toHex = function (c) { return '#' + c.map(function (x) { return ('0' + Math.round(x).toString(16)).slice(-2); }).join(''); };
    const toRgb = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); };
    const mix = function (h, s, v) { return [5, 3, 1].map(function (n) { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }); };
    const split = function (c) {
      const hi = Math.max(c[0], c[1], c[2]), d = hi - Math.min(c[0], c[1], c[2]);
      if (d) H = 60 * (hi === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : hi === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4);
      if (hi) S = d / hi;
      V = hi / 255;
    };
    /** Shows color h everywhere except in the field being typed in, and hands it on. */
    const show = function (h, send) {
      const c = toRgb(h), on = document.activeElement;
      rgb.forEach(function (el, i) { if (el !== on || !send) el.value = c[i]; });
      if (hex !== on || !send) hex.value = h.toUpperCase();
      hue.value = Math.round(H);
      area.style.backgroundColor = toHex(mix(H, 1, 1));
      $('colorDot').style.left = S * 100 + '%'; $('colorDot').style.top = (1 - V) * 100 + '%';
      $('colorNow').style.background = h;
      if (send && field && field.value.toLowerCase() !== h) { field.value = h; field.dispatchEvent(new Event('input', { bubbles: true })); }
    };
    const set = function (h) { split(toRgb(h)); show(h, true); };
    const mixed = function () { show(toHex(mix(H, S, V)), true); };
    /** The typed code as #rrggbb, or ''. Three digits count only once the field is left: they are also the start of six. */
    const typed = function (short) {
      let h = hex.value.trim().replace(/^#/, '').toLowerCase();
      if (short && /^[0-9a-f]{3}$/.test(h)) h = h.replace(/./g, '$&$&');
      return /^[0-9a-f]{6}$/.test(h) ? '#' + h : '';
    };
    const listed = function () { const e = field && dbEntry(document.querySelector('select[data-p="' + field.dataset.role + '_db"]').value); return e ? e.hex.toLowerCase() : ''; };
    hex.addEventListener('input', function () { const h = typed(false); if (h) set(h); });
    hex.addEventListener('change', function () { const h = typed(true); if (h) set(h); hex.value = field.value.toUpperCase(); });
    rgb.forEach(function (el) {
      el.addEventListener('input', function () {
        const c = rgb.map(function (x) { return parseFloat(x.value); });
        if (c.every(function (x) { return x >= 0 && x <= 255; })) set(toHex(c));
      });
      el.addEventListener('change', function () { show(field.value.toLowerCase(), false); });
    });
    hue.addEventListener('input', function () { H = parseFloat(hue.value); mixed(); });
    const at = function (ev) {
      const b = area.getBoundingClientRect(), unit = function (n) { return Math.max(0, Math.min(1, n)); };
      S = unit((ev.clientX - b.left) / b.width); V = 1 - unit((ev.clientY - b.top) / b.height); mixed();
    };
    area.addEventListener('pointerdown', function (ev) { area.setPointerCapture(ev.pointerId); at(ev); });
    area.addEventListener('pointermove', function (ev) { if (ev.buttons) at(ev); });
    area.addEventListener('keydown', function (ev) {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key];
      if (!d) return;
      ev.preventDefault();
      S = Math.max(0, Math.min(1, S + d[0] / 50)); V = Math.max(0, Math.min(1, V + d[1] / 50)); mixed();
    });
    $('colorReset').addEventListener('click', function () { const h = listed(); if (h) set(h); });
    $('colorClose').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); }); // beside the window
    document.querySelectorAll('input[type="color"]').forEach(function (el) {
      el.addEventListener('click', function (ev) {
        ev.preventDefault(); // not the browser's window
        field = el; H = S = 0;
        $('colorTitle').textContent = label(el.dataset.role);
        $('colorReset').hidden = !listed();
        split(toRgb(el.value)); show(el.value.toLowerCase(), false);
        dlg.showModal();
        // below the color field, moved as far as needed to stay in the window
        const b = el.getBoundingClientRect(), d = dlg.getBoundingClientRect();
        dlg.style.left = Math.max(8, Math.min(b.left, window.innerWidth - d.width - 8)) + 'px';
        dlg.style.top = Math.max(8, Math.min(b.bottom + 6, window.innerHeight - d.height - 8)) + 'px';
        hex.focus(); hex.select();
      });
    });
  })();
  // Sets: one click applies all filaments of a set
  const KITS = CL.FILAMENT_KITS || {}, kitSel = $('kit');
  // The generator offers the sets that have a stack table from their own measuring cards (CL.KIT_STACKS). The
  // other sets stay in the list of filaments and in the "Which filament?" tab, marked as coming soon.
  const kitReady = function (k) { return !!(CL.KIT_STACKS || {})[k]; };
  // "?sets=all" in the page's address offers every set of the list and custom values again, with the calculation
  // from single filament values: for working on a set whose measuring cards are not read yet, and for the tests.
  const ALL_SETS = /[?&]sets=all(&|$)/.test(String(location.search || ''));
  // Sets are listed by name, A to Z; the first one with a table is the set a first visit starts with.
  const kitSort = function (a, b) { return String(KITS[a]).localeCompare(String(KITS[b]), 'en', { sensitivity: 'base' }); };
  const READY = Object.keys(CL.KIT_STACKS || {}).filter(function (k) { return KITS[k] && (CL.FILAMENTS || []).some(function (e) { return e.kit === k; }); }).sort(kitSort);
  // "Generic" is offered in pro mode only: color and TD of every filament are the user's own entries and the stacks
  // are calculated from them. The choice is a setting of its own (own_fil), because the starting values are the
  // generic ones as well and lead to the first offered set.
  const ownOn = function () { return !ALL_SETS && document.querySelector('[data-p="pro"]').checked && $('own_fil').checked; };
  // Skin tones as fine lines: level 0 to 5 (0 = off, 3 = as calculated). The portrait test card prints all six
  // levels side by side, numbered; the level whose skin looks best is entered as skin_lvl.
  const SKIN_GAIN = [0, 0.5, 0.75, 1, 1.5, 2];
  function skinLevel() { return Math.max(0, Math.min(SKIN_GAIN.length - 1, Math.round(parseFloat($('skin_lvl').value) || 0))); }
  /**
   * Solver tuning of the selected set (data/filaments.js; every set keeps its own, so tuning one leaves the
   * others alone), with what the page adds: the skin level and the color of the lamp.
   */
  /** The maker's stack palette of the selected set, when "Stack choice" asks for it or the set has nothing else; else null. */
  function makerPalette() { const t = stackTable(); return t ? t.palette : null; }
  /**
   * The stack table of the selected set: built from its measuring card (CL.KIT_STACKS, one table for choosing the
   * stack and for the preview), or the maker's own palette when "Stack choice" asks for it or the set has nothing else.
   */
  const tableOf = {};
  function stackTable() {
    const kit = kitSel.value, maker = (CL.KIT_PALETTES || {})[kit], T = kitTable(kit);
    if (maker && ($('stack_src').value === 'maker' || (CL.KIT_PALETTE_ONLY || {})[kit] || !T)) return $('stack_src').value === 'maker' || (CL.KIT_PALETTE_ONLY || {})[kit] ? { palette: maker, lin: null } : null;
    if (!T) return null;
    const key = kit + '@' + T.h;
    return tableOf[key] || (tableOf[key] = CL.stackPalette(T));
  }
  function tuning() {
    const lvl = skinLevel(), o = { skinScreen: skinTest || lvl > 0, skinScreenGain: SKIN_GAIN[lvl] || 1, lamp: CL.lampTint(parseFloat($('lamp').value)) };
    if (skinTest) { const mir = document.querySelector('[data-p="mirror"]'); o.skinScreenCols = mir && mir.checked ? SKIN_GAIN.slice().reverse() : SKIN_GAIN; }
    // a set whose maker's own stack palette is known (data/palettes.js): chosen in the list "Stack choice"
    const tab = stackTable(), pal = tab && tab.palette;
    if (pal) Object.assign(o, { palette: pal, paletteLin: tab.lin, pixRelief: 'image', match: 'pixel', follow: false, soft: 0, adapt: false, screen: false, hair: false, skinScreen: false });
    return Object.assign(CL.tuningFor(kitSel.value), o);
  }
  kitSel.addEventListener('input', function () {
    const a = {}, cur = read(), old = {};
    DB.filter(function (e) { return e.kit === kitSel.value; }).forEach(function (e) {
      a[e.role + '_db'] = e.id; a[e.role + '_hex'] = e.hex; a[e.role + '_td'] = e.td; a[e.role + '_name'] = partName(e);
    });
    if (!ALL_SETS) a.own_fil = kitSel.value === 'generic';
    Object.keys(a).forEach(function (k) { old[k] = cur[k]; });
    // What the set replaces and no list brings back: a color or TD value entered by hand, a part name typed in
    const lost = ROLES.some(function (r) {
      if (!((r + '_db') in a)) return false;
      const own = !cur[r + '_db'] && (String(cur[r + '_hex']).toLowerCase() !== String(a[r + '_hex']).toLowerCase() || cur[r + '_td'] !== a[r + '_td']);
      return own || cur[r + '_name'] !== a[r + '_name'];
    });
    apply(a); syncKit(); schedule(); cardStatus();
    undoDrop('kitMsg'); undoDrop('calKitMsg');
    if (lost) undoOffer(document.body.classList.contains('tab-cal') ? 'calKitMsg' : 'kitMsg', function () { return t('kit.applied'); }, function () { apply(old); syncKit(); calFilaments(); cardStatus(); schedule(); });
  });
  /** (Re)builds the option lists in the current language and keeps what is selected. */
  function relabelLists() {
    const fill = function (sel, items) {
      const keep = sel.value;
      sel.textContent = '';
      items.forEach(function (it) { const o = document.createElement('option'); o.value = it[0]; o.textContent = it[1]; if (it[2]) o.disabled = true; sel.appendChild(o); });
      sel.value = keep;
    };
    document.querySelectorAll('select[data-role]').forEach(function (sel) {
      // a color that an offered set brings is chosen from those sets; the others (gray, black) keep the whole list
      const role = sel.dataset.role, own = DB.filter(function (e) { return e.role === role && READY.indexOf(e.kit) >= 0; });
      fill(sel, own.length && ownOn() ? [['', t('custom.values')]].concat(DB.filter(function (e) { return e.role === role && (isGeneric(e) || READY.indexOf(e.kit) >= 0); }).map(function (e) { return [e.id, dbName(e)]; })) :
        own.length && !ALL_SETS ? own.map(function (e) { return [e.id, dbName(e)]; }) : [['', t('custom.values')]].concat(DB.filter(function (e) { return e.role === role; }).map(function (e) { return [e.id, dbName(e)]; })));
    });
    fill(kitSel, ALL_SETS ? [['', t('kit.custom')]].concat(Object.keys(KITS).filter(function (k) { return DB.some(function (e) { return e.kit === k; }); })
      .map(function (k) { return [k, k === 'generic' ? t('kit.generic') : KITS[k]]; })) : READY.map(function (k) { return [k, KITS[k]]; })
      .concat(document.querySelector('[data-p="pro"]').checked ? [['generic', t('kit.own')]] : [])
      // the sets that are not offered yet: listed and grayed out, they cannot be chosen
      .concat(Object.keys(KITS).filter(function (k) { return k !== 'generic' && !kitReady(k) && DB.some(function (e) { return e.kit === k; }); }).sort(kitSort).map(function (k) { return [k, KITS[k] + ' – ' + t('res.soon'), true]; })));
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
    // anything else (starting values, a set that is not offered yet, colors mixed from several sets) becomes the first offered set
    // except in pro mode with "Generic": there any values stand
    if (!ALL_SETS && !kitReady(found) && ownOn()) found = 'generic';
    else if (!ALL_SETS && !kitReady(found) && READY.length) {
      const a = { own_fil: false }; found = READY[0];
      DB.filter(function (e) { return e.kit === found; }).forEach(function (e) { a[e.role + '_db'] = e.id; a[e.role + '_hex'] = e.hex; a[e.role + '_td'] = e.td; a[e.role + '_name'] = partName(e); });
      apply(a);
    }
    // all four picked from one offered set: that is the set
    if (found !== 'generic' && $('own_fil').checked) apply({ own_fil: false });
    kitSel.value = found;
    $('kitOwn').hidden = ALL_SETS || found !== 'generic';
    // a set with a stack table starts on the values of its measuring card: nothing to optimize
    document.body.classList.toggle('table-set', kitReady(found));
    $('stackSrcRow').hidden = !(CL.KIT_PALETTES || {})[found] || !!(CL.KIT_PALETTE_ONLY || {})[found];
    // shop link of the selected set, if there is one (CL.FILAMENT_LINKS in data/filaments.js)
    const url = (CL.FILAMENT_LINKS || {})[found];
    $('kitBuy').hidden = !url;
    if (url) $('kitBuyLink').href = url;
  }
  document.querySelectorAll('[data-role]').forEach(function (el) { el.addEventListener('input', function () { syncKit(); cardStatus(); }); });
  /** The closed filament lists cut long product names: the full name of what is selected shows as a tooltip. */
  function listTitles() {
    document.querySelectorAll('select[data-role]').forEach(function (sel) { const o = sel.selectedOptions && sel.selectedOptions[0]; sel.title = o ? o.textContent : ''; });
  }
  ['input', 'change', 'click'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(listTitles, 0); }); });
  window.addEventListener('pageshow', function () { setTimeout(listTitles, 0); });

  /** Keep the saved selection only if color and TD still match the database entry. */
  function checkDb(v) {
    ROLES.forEach(function (r) {
      const e = dbEntry(v[r + '_db']);
      if (!e || (!kitReady(e.kit) && String(e.hex).toLowerCase() !== String(v[r + '_hex']).toLowerCase()) || Math.abs(e.td - parseFloat(v[r + '_td'])) > 1e-6) v[r + '_db'] = '';
    });
    return v;
  }

  // ---------- Image source ----------
  let fileName = '', fileError = false, imageSerial = 0; // imageSerial: counts loaded images
  // The file the photo came from, where there is one (not for the example and the test photos). Kept only so
  // a project file can hold the photo exactly as it was loaded; it never leaves the browser.
  let sourceBlob = null;
  // What went wrong with the last file, as a key of the texts ('': nothing). It is shown where the user looks,
  // above the start page or the preview (#fileMsg), and in short in the drop zone of the panel.
  let fileNote = '';
  function showFileName() {
    const el = $('fileName'), msg = $('fileMsg');
    el.textContent = fileError ? t('file.err') : fileName ? t('file.cur', { name: fileName }) : t('file.none');
    el.classList.toggle('warn', fileError);
    msg.textContent = fileNote ? t(fileNote) : ''; msg.hidden = !fileNote;
  }
  function fileFail(key) { fileError = true; fileNote = key; showFileName(); }
  // Portrait test card: skin, lip and hair tones in six numbered columns. While it is loaded (skinTest) every
  // column gets its own strength of the skin screen (SKIN_GAIN), so one print shows all levels; the number
  // above the column that looks best is what the user enters as the level.
  let skinTest = false;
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
    cv.toBlob(function (b) {
      if (b) loadImage(URL.createObjectURL(b), { name: 'portrait-test.png', revoke: true, skin: true, blob: b });
    }, 'image/png');
  }
  let loadSeq = 0; // of several pictures chosen quickly the one chosen last counts, whichever is decoded first
  /**
   * Takes the picture at `url` as the image to print.
   * o: { name, revoke: the URL is an object URL to release, skin: it is the portrait test card, blob: the file itself,
   *      fail: key of the text shown when the browser cannot decode it, done: called when it is in or has failed }
   */
  function loadImage(url, o) {
    const id = ++loadSeq, img = new Image();
    const end = function () { if (o.revoke) URL.revokeObjectURL(url); if (o.done) o.done(); };
    img.onload = function () {
      if (id !== loadSeq) { end(); return; }
      // The photo is kept as the browser decoded it. A smaller working copy was tried and dropped: Chrome reads a
      // large JPEG at a reduced size by itself and remembers that (about 1 ms per calculation after the first),
      // while a copy on a canvas cost about 90 ms each time and gave slightly different pixels.
      source = img; sourceBlob = o.blob || null; skinTest = !!o.skin; imageSerial++; fitWanted = false; optUndo = null; fileName = o.name; fileError = false; fileNote = ''; showFileName();
      undoDrop('setMsg'); // the offer after Reset or a settings file would bring back size and position of the photo before
      plateBack();
      // The card is printed 90 mm wide. Like the test plate it keeps the size the user had set, which comes
      // back with the next image they load (plateBack).
      if (skinTest) { plateKeep = { lock: $('lock').checked, width: numOf('width'), height: numOf('height') }; apply({ lock: true, width: 90 }); }
      fitToImage(); compute(); queueAuto(); end();
    };
    img.onerror = function () { if (id === loadSeq) fileFail(o.fail || 'file.err.format'); end(); };
    img.src = url;
  }
  /** A file picked, dropped or pasted. The type the system reports is not trusted (Windows knows none for HEIC): whatever the browser can decode is taken. */
  function setFile(f) {
    if (!f) return;
    const heic = /\.hei[cf]$/i.test(f.name || '') || /^image\/hei[cf]/i.test(f.type || '');
    loadImage(URL.createObjectURL(f), { name: f.name || '', revoke: true, blob: f, fail: heic ? 'file.err.heic' : 'file.err.format' });
  }
  // The example on the start page: one of the bundled test photos, taken in like a photo of the user's own.
  const EXAMPLE_ID = 'kingfisher-scene', EXAMPLE_URL = 'img/reference/kingfisher-scene.jpg';
  function loadExample() {
    const btn = $('emptyExample'), done = function () { btn.disabled = false; };
    const go = function (url) { loadImage(url, { name: 'kingfisher-scene.jpg', fail: 'file.err.example', done: done }); };
    btn.disabled = true;
    // Opened as a file (file://) no script may read the pixels of img/test/*.jpg; there the photo comes from
    // the pack of data URLs the test plate uses as well.
    if (location.protocol === 'file:') plateImages().then(function (imgs) { go(imgs[EXAMPLE_ID]); }, function () { fileFail('file.err.example'); done(); });
    else go(EXAMPLE_URL + stampQuery());
  }

  // ---------- Automatic settings (simple mode) ----------
  // `light`: what the computation uses as the filament's color in transmitted light. For white that is a
  // warm tone, not the white the slicer shows (see CL.lightHex).
  // ---------- Color card calibration ----------
  // What the color card measured: absorption per filament, kept under role, color and TD value (CL.cardKey).
  // It is stored in this browser, and in data/calibration.json when the page comes from the local server
  // (node tools/serve.js): that file survives clearing the browser data and is shared by all browsers here.
  const CARD_STORE = 'lithochroma.card.v2', CARD_ROLES = ['white', 'cyan', 'magenta', 'yellow'];
  let cardLib = {}, cardFile = false;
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
    if (wiped) return;
    try { localStorage.setItem(CARD_STORE, JSON.stringify(cardLib)); if (cardLocal) localStorage.setItem(CARD_PEND, JSON.stringify(cardPend)); } catch (e) { /* does not matter */ }
  };
  /** The file's library replaces this browser's (the file is what all tabs and browsers share). */
  function cardAdopt(lib) {
    const before = JSON.stringify(cardLib);
    cardLib = lib;
    if (JSON.stringify(cardLib) !== before) schedule();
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
        if (wiped) return;
        // An empty library came back to a mere read, this browser holds measurements, and the server did not say
        // that its file exists (file: true): the file is gone (deleted, another folder served on this port) or
        // the server is an older one. Every entry cost a print and a photo, so an answer like that never empties
        // the browser: its entries go up instead, as on the first sync. An entry removed on purpose is not
        // affected: a removal is sent as a change, and the answer to a change comes from the file just written.
        if (idle && !(d && d.file === true) && !Object.keys(CL.cardLibClean(d && d.filaments)).length && Object.keys(cardLib).length) {
          Object.keys(cardLib).forEach(function (k) { if (!cardPend.set[k]) cardPend.set[k] = cardLib[k]; });
          cardStore(); cardFlush();
          return;
        }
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
    undoDrop('cardUndo'); // the values the offer would put back are no longer the latest
    Object.keys(set).forEach(function (k) { cardLib[k] = set[k]; cardPend.set[k] = set[k]; cardPend.remove = cardPend.remove.filter(function (x) { return x !== k; }); });
    remove.forEach(function (k) { delete cardLib[k]; delete cardPend.set[k]; if (cardPend.remove.indexOf(k) < 0) cardPend.remove.push(k); });
    cardLib = CL.cardLibClean(cardLib);
    // a running optimization would mix absorptions from before and after: start it again
    if (optRun) { optAbort(true); queueAuto(); }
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
  // ---------- Filament slots on the printer ----------
  // The setting "Filament slots on the printer" (pro mode, 0 = not set) is a fact about the printer, so it also
  // counts in beginner mode. White, cyan, magenta and yellow fill four slots; every further key filament
  // takes one more. The slot numbers of the filaments in use run 1..n (syncSlots), so they stay within the
  // printer's slots exactly when n does; when it does not, the line below the key filaments and a warning
  // below the preview say so.
  function slotsNeed(v) { return 3 + Math.max(1, ['white', 'grey', 'black'].filter(function (n) { return v[n + '_on']; }).length); }
  function slotsHave(v) { return v.slots >= 4 ? Math.round(v.slots) : 0; }
  /** The line below the key filaments: carrier, what else darkens, and the slots the print needs when that is more than four. */
  function keyHintShow(v, keys, noKey) {
    const need = slotsNeed(v), have = slotsHave(v), over = have > 0 && need > have, el = $('keyHint');
    el.textContent = (noKey ? t('key.none') : '') + t('key.carrier', { name: keys[0].name }) +
      (keys.length > 1 ? t('key.more', { names: keys.slice(1).map(function (k) { return k.name; }).join(', ') }) : '') +
      (over ? t('key.slots.over', { n: need, m: have }) : need > 4 ? t('key.slots', { n: need }) : '');
    el.classList.toggle('warn', over);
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
    // a set with a measured stack table: its stacks get the table's colors while white is the carrier and all four
    // filaments are the set's own entries with the list's values (a color card of your own comes first)
    const e0 = dbEntry(v.white_db), T = e0 && kitTable(e0.kit);
    if (T && keys[0].id === 'white' && CARD_ROLES.every(function (n) { const e = dbEntry(v[n + '_db']); return e && e.kit === e0.kit && fil(v, n).src === 'list'; })) keys[0] = Object.assign({}, keys[0], { stacks: T });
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
    const tun = CL.tuningFor(kitSel.value), rMax = tun.optRangeMax >= RANGE_MIN ? Math.min(3, tun.optRangeMax) : 3;
    range = Math.round(Math.min(rMax, Math.max(Math.min(1.4, rMax), range)) / h) * h;
    if (v.auto_range > 0) range = v.auto_range;
    return {
      mirror: false, res: 0.2, cell: Math.round(v.nozzle * 10) / 10,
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
  // The filaments entered under "Generic", which beginner mode does not offer, are kept and returned the same way.
  const PRO_KEPT = STORE + '.pro';
  const OWN_KEYS = [].concat.apply(['own_fil'], ROLES.map(function (r) { return [r + '_db', r + '_hex', r + '_td', r + '_name']; }));
  function proKeptDrop() { try { localStorage.removeItem(PRO_KEPT); } catch (e) { /* nothing was kept then */ } }
  function proKeptSave(keep) {
    if (wiped) return;
    // Remove first: if the new values cannot be written (storage full), older ones must not come back in their place
    try { localStorage.removeItem(PRO_KEPT); localStorage.setItem(PRO_KEPT, JSON.stringify(keep)); } catch (e) { /* nothing is kept then */ }
  }
  /** The kept values this version can use, or null. Like settingsLoad: only known keys, only values of the type the field gives (v: read()). */
  function proKeptRead(v) {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(PRO_KEPT) || 'null'); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') return null;
    const take = {};
    Object.keys(autoSettings(v)).concat(d.own_fil === true ? OWN_KEYS : []).forEach(function (k) {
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
      Object.keys(autoSettings(v)).concat(v.own_fil ? OWN_KEYS : []).forEach(function (k) { keep[k] = v[k]; });
      proKeptSave(keep);
      relabelLists(); syncKit(); cardStatus(); calFilaments();
      return;
    }
    relabelLists();
    const kept = proKeptRead(v);
    if (kept) {
      apply(kept.own_fil ? checkDb(kept) : kept);
      const now = read(); // saved at once, before the kept copy goes
      // The list of suggestions marks one as applied. It stays only if color zone and relief are back at that one;
      // after a run in beginner mode they are not, and the button "Optimize" offers a run for the pro settings.
      const e = optResult && optResult.picks[GOAL_W[now.goal] ? now.goal : 0];
      if (e && (e.zone !== now.zone || Math.abs(e.tmaxField - now.tmax) > 1e-6)) { dropAlt(); optSig = null; optNote(''); }
    }
    proKeptDrop();
    syncKit(); cardStatus(); calFilaments();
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
  // Relief with thicker layers: the white relief above the color layers prints with 0.2 mm layers (a height range in the 3MF)
  const RELIEF2 = 0.2;
  function relief2On(v, g) { return !!(v && v.relief2) && g.h < RELIEF2 - 0.01; }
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
      // a color cell is as wide as the nozzle; with a stack table the preview stays as fine as the photo (viewFine)
      m: CL.cellPixels(v.cell, res), h: h, hz: zoneH(h, v.fine, v.nozzle), zone: Math.max(1, Math.round(v.zone)),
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
    g.up = cover; // relief pixels per pixel of the photo: above 1 the photo is enlarged (see the warning in info())
    x.translate(g.iw / 2, g.ih / 2); x.rotate(th);
    x.translate(-v.offX * g.slackX / 2, -v.offY * g.slackY / 2);
    x.scale(cover, cover);
    x.drawImage(source, -sw / 2, -sh / 2);
    const px = x.getImageData(0, 0, g.iw, g.ih).data;
    const lut = new Float32Array(256);
    for (let i = 0; i < 256; i++) lut[i] = CL.srgbToLin(i / 255);
    const out = new Float32Array(g.iw * g.ih * 3), gain = Math.pow(2, v.ev);
    // Color temperature: positive = warmer (more red, less blue). Hue: rotation around the gray axis, brightness kept.
    const tR = 1 + 0.3 * (v.temp || 0), tB = 1 - 0.3 * (v.temp || 0), tone = !!(v.hi || v.sh);
    let H = null;
    if (v.hue) {
      const a = v.hue * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), lr = 0.2126, lg = 0.7152, lb = 0.0722;
      H = [lr + c * (1 - lr) - sn * lr, lg - c * lg - sn * lg, lb - c * lb + sn * (1 - lb),
        lr - c * lr + sn * 0.143, lg + c * (1 - lg) + sn * 0.140, lb - c * lb - sn * 0.283,
        lr - c * lr - sn * (1 - lr), lg - c * lg + sn * lg, lb + c * (1 - lb) + sn * lb];
    }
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
      if (tR !== 1) { r *= tR; b *= tB; }
      if (H) {
        const r1 = H[0] * r + H[1] * gr + H[2] * b, g1 = H[3] * r + H[4] * gr + H[5] * b, b1 = H[6] * r + H[7] * gr + H[8] * b;
        r = r1 < 0 ? 0 : r1; gr = g1 < 0 ? 0 : g1; b = b1 < 0 ? 0 : b1;
      }
      if (tone) {
        // Shadows lift or lower the dark tones, highlights the light ones; black and white stay where they are
        const y = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
        if (y > 1e-5) {
          const s0 = CL.linToSrgb(y > 1 ? 1 : y), s1 = s0 + 1.5 * (v.sh || 0) * s0 * (1 - s0) * (1 - s0) * (1 - s0) + 1.5 * (v.hi || 0) * s0 * s0 * s0 * (1 - s0);
          const f = CL.srgbToLin(s1 < 0 ? 0 : s1 > 1 ? 1 : s1) / (y > 1 ? 1 : y);
          r *= f; gr *= f; b *= f;
        }
      }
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

  // ---------- What a result depends on ----------
  // Two signatures, both made from what is handed to CL.solve plus the geometry and the image, so a new
  // setting is covered without being listed anywhere:
  // solveSig: everything the solved print depends on. While it is unchanged the last solution is reused
  //           (language, part names, slots, seconds per change, TD stairs fields and the like cost no solve).
  // optSig:   the same without what a run of the optimization sets itself (layers of the color zone and
  //           relief thickness). It is the one rule for "does the optimization still fit", see optCheck().
  // Part names and slots are labels for the slicer and are left out of both.
  const SIG_SKIP = { name: 1, slot: 1 }, SIG_OWN = { name: 1, slot: 1, zone: 1, tmax: 1, n: 1 };
  /**
   * The parameters of CL.solve: the one place they are put together, for the preview, the export and every
   * variant the optimization tries, so all of them work with the same model.
   * v: settings, g: geometry(v), f: filaments(v, zone), zone: layers of the color zone, tmax: thickest relief (mm),
   * tune: tuning() (handed in, because a run of the optimization reads it once for all its variants).
   */
  function solveParams(v, g, f, zone, tmax, tune) {
    return { carrier: f.carrier, bands: f.bands, zone: zone, tau: v.tau / 100, k: v.power, h: g.hz, tmin: g.tmin, tmax: tmax, m: g.m, viewFine: g.m > 1 && !!stackTable(), cell: g.m * g.res, scatter: v.mirror ? 0 : SCATTER, thin: g.m * g.res, ...tune };
  }
  /** Everything compute() and optimise() derive from the settings v (v: as read, with the automatic values in beginner mode). */
  function inputsOf(v) {
    const g = geometry(v), f = filaments(v, g.zone);
    const p = solveParams(v, g, f, g.zone, g.tmax, tuning());
    const all = [imageSerial, [v.mirror, v.rot, v.offX, v.offY, v.ev, v.contrast, v.sat, v.hi, v.sh, v.hue, v.temp, v.autolevel], Object.assign({}, g, { warn: '' }), p];
    return {
      g: g, f: f, p: p,
      solveSig: JSON.stringify(all, function (k, x) { return SIG_SKIP[k] ? undefined : x; }),
      optSig: JSON.stringify(all, function (k, x) { return SIG_OWN[k] ? undefined : x; }),
    };
  }

  // ---------- Preview solve off the main thread ----------
  // A change of a setting is solved in a worker, so the page stays usable while a large print is computed;
  // the latest request wins. The worker runs the same CL.solve on the same input, so the result is the same.
  // Everything that needs the result at once (a new image, applying a suggestion, export) calls compute(),
  // which solves here and now. Without workers every change does.
  // later: a change waits for its debounce; job: a solve is on its way in the worker ({ id }); solveW: the
  // worker, kept between solves (a busy one is stopped and replaced, an idle one is used again).
  // waitT: after half a second the note over the preview says that it is being computed.
  let waitT = 0;
  let later = false, job = null, jobSeq = 0, solveUrl = null, solveW = null, solveOff = false;
  function solveWorkerMain() {
    self.onmessage = function (ev) {
      const m = ev.data;
      try { self.postMessage({ id: m.id, sol: self.CL.solve(m.img, m.p) }); } catch (e) { self.postMessage({ id: m.id, error: String((e && e.message) || e) }); }
    };
  }
  function jobDrop() {
    if (job) { solveW.onmessage = solveW.onerror = null; solveW.terminate(); solveW = null; job = null; }
    document.body.classList.remove('solving');
    clearTimeout(waitT); $('wait').hidden = true;
  }
  /** What schedule() leads to: compute() at once if nothing has to be solved, otherwise solve in the worker first. */
  function computeLater() {
    if (!source || solveOff) { compute(); return; }
    let inp, v, data;
    try {
      if (typeof Worker === 'undefined' || !CL.SOURCES || !CL.SOURCES.color || !CL.SOURCES.solver) throw new Error('no workers');
      v = read();
      if (!v.pro) Object.assign(v, autoSettings(v));
      inp = inputsOf(v);
      if (state && state.sig === inp.solveSig) { compute(); return; }
      jobDrop();
      if (!solveUrl) solveUrl = URL.createObjectURL(new Blob(['(' + CL.SOURCES.color + ')(self);(' + CL.SOURCES.solver + ')(self);(' + solveWorkerMain + ')();'], { type: 'text/javascript' }));
      data = readPixels(inp.g, v);
      if (!solveW) solveW = new Worker(solveUrl);
      const mine = job = { id: ++jobSeq };
      const fail = function () { if (job !== mine) return; solveOff = true; compute(); };
      solveW.onerror = function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); fail(); };
      solveW.onmessage = function (ev) {
        if (job !== mine || ev.data.id !== mine.id) return;
        if (ev.data.error || !ev.data.sol) { fail(); return; }
        job = null; // done: the worker stays for the next change
        compute({ sig: inp.solveSig, g: inp.g, data: data, sol: ev.data.sol });
      };
      solveW.postMessage({ id: mine.id, img: { w: inp.g.iw, h: inp.g.ih, data: data }, p: inp.p });
      document.body.classList.add('solving');
      waitT = setTimeout(function () { if (job === mine && $('busy').hidden) $('wait').hidden = false; }, 500);
    } catch (e) {
      solveOff = true; compute();
    }
  }
  /** A change is still waiting to be computed (debounce or worker): compute it now. For everything that reads the result. */
  function settle() { if (later || job) compute(); }

  /** A closed section says in its heading what is set, so nobody has to open it to check. */
  function nowShow(v) {
    $('nowSize').textContent = t('now.size', { w: com(v.width), h: com(v.height) });
    const o = Array.prototype.filter.call($('kit').options, function (x) { return x.value === $('kit').value; })[0];
    $('nowKit').textContent = o ? o.textContent : '';
    // a view that only pro mode offers is left when pro mode is
    if (!v.pro && (view === 'miss' || (view === 'unlit' && !v.cover_on))) document.querySelector('#views [data-view="sim"]').click();
  }
  /** Computes the print for the current settings. solved: what the preview worker returned, see computeLater(). */
  function compute(solved) {
    clearTimeout(timer); later = false; jobDrop();
    const v = read();
    nowShow(v);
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
      keyHintShow(v, keys, noKey);
      optButton();
      return;
    }
    const inp = inputsOf(v), g = inp.g, zone = g.zone, carrier = inp.f.carrier, bands = inp.f.bands, keys = inp.f.keys, solveP = inp.p;
    // Nothing the print depends on changed: keep the solution, only names, slots and texts are new
    const kept = state && state.sig === inp.solveSig ? state : null, got = !kept && solved && solved.sig === inp.solveSig ? solved : null;
    let data, sol;
    if (kept) { data = kept.data; sol = kept.sol; g.slackX = kept.g.slackX; g.slackY = kept.g.slackY; g.up = kept.g.up; }
    else if (got) { data = got.data; sol = got.sol; g.slackX = got.g.slackX; g.slackY = got.g.slackY; g.up = got.g.up; }
    else { data = readPixels(g, v); sol = CL.solve({ w: g.iw, h: g.ih, data: data }, solveP); }
    const zFlat = g.base + sol.zoneLayers * g.hz;
    state = { sig: inp.solveSig, p: solveP, v: v, g: g, data: data, sol: sol, carrier: carrier, bands: bands, zFlat: zFlat, zone: zone, changes: kept ? kept.changes : CL.countChanges(sol), vol: kept ? kept.vol : volumes(g, sol, zFlat, carrier, bands), noKey: !['white', 'grey', 'black'].some(function (n) { return v[n + '_on']; }) };
    if (kept) { state.cmp = kept.cmp; state.miss = kept.miss; state.gap = kept.gap; } // the views and measures computed once per solution
    keyHintShow(v, keys, state.noKey);
    $('debugRow').hidden = false;
    if (!kept) render();
    info(); syncFormat();
    // the suggestions are worded for the mode (see variantLine)
    if (modeChanged && optResult) { altRedraw(); optNote(''); }
    optCheck(v, inp.optSig);
  }
  function schedule(ms) { clearTimeout(timer); later = true; timer = setTimeout(computeLater, ms || 140); }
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
  const PLA = 1.24; // density of PLA in g/cm³: for the weights below the preview and of the TD stairs and the color card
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

  // Deviation view: Oklab distance between the photo and the calculated print (CL.rateMap) from which the
  // tint starts, and at which it is full red.
  const MISS_LO = 0.05, MISS_HI = 0.15;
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
    const dim = (view === 'sim' || compare) && g.cover > 0
      ? CL.absorbOf(state.carrier, state.v.tau / 100, state.v.power).map(function (a) { return Math.exp(-a * g.cover); }) : [1, 1, 1];
    if (view === 'sim' || compare) frame = sol.frameSim.map(function (x, c) { return to8(x * dim[c]); });
    // dividing line in canvas pixels, kept inside the image (the frame is the same on both sides)
    const lineX = compare ? g.F + Math.round(split * g.iw) : 0;
    // Without light (estimate): the carrier reflects room light in its own color; the color zone shows
    // through it only as far as light gets down to it and back, i.e. twice through whatever lies on the
    // viewer's side (the relief, or the base when mirrored).
    // Deviation: the preview in gray, tinted where the calculated color is off the photo. Computed once per result.
    const miss = view === 'miss';
    if (miss && !state.miss) state.miss = CL.rateMap({ w: g.iw, h: g.ih, data: state.data }, sol, 1);
    const unlit = view === 'unlit', aW = unlit ? CL.absorbOf(state.carrier, state.v.tau / 100, state.v.power) : null;
    const cw = unlit ? CL.hexToLin(state.carrier.hex) : null;
    if (unlit) frame = cw.map(to8);
    const vi = ['cyan', 'magenta', 'yellow'].indexOf(view);
    const tint = vi >= 0 ? CL.hexToLin(state.bands[vi].hex) : null;
    const cnt = tint ? sol.counts[vi] : null;
    // Compare: both sides are computed once per result (state is new after every computation), moving the
    // line only copies them. The full loop on every pointer move would stall on large images.
    if (compare && !state.cmp) state.cmp = [state.data, sol.show || sol.sim].map(function (src, side) {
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
        if (view === 'sim') { const sh = sol.show || sol.sim; r = to8(sh[q * 3] * dim[0]); gr = to8(sh[q * 3 + 1] * dim[1]); b = to8(sh[q * 3 + 2] * dim[2]); }
        else if (view === 'orig') { r = to8(state.data[q * 3]); gr = to8(state.data[q * 3 + 1]); b = to8(state.data[q * 3 + 2]); }
        else if (unlit) {
          const e = sol.relief[q] - g.tmin, cover = state.v.mirror ? g.base : sol.relief[q], px3 = [0, 0, 0];
          for (let c = 0; c < 3; c++) {
            const zoneC = Math.min(1, sol.sim[q * 3 + c] * Math.exp(aW[c] * e)); // color of the zone alone
            const vis = Math.exp(-2 * aW[c] * cover);
            px3[c] = to8(cw[c] * (1 - vis + vis * zoneC * zoneC));
          }
          r = px3[0]; gr = px3[1]; b = px3[2];
        }
        else if (miss) {
          const y = 0.2126 * sol.sim[q * 3] + 0.7152 * sol.sim[q * 3 + 1] + 0.0722 * sol.sim[q * 3 + 2];
          const gv = 60 + 0.55 * to8(y < 0 ? 0 : y > 1 ? 1 : y), a = (state.miss.dist[q] - MISS_LO) / (MISS_HI - MISS_LO);
          r = gr = b = gv;
          if (a > 0) { // yellow (#ffd200) where it differs a little, red (#e61e1e) where clearly
            const k = a > 1 ? 1 : a, al = Math.min(1, 0.3 + k);
            r = gv + (255 - 25 * k - gv) * al; gr = gv + (210 - 180 * k - gv) * al; b = gv + (30 * k - gv) * al;
          }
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
    // Layer heights are shown with com(), accurate to 0.01 mm: with one decimal place 0.05 would be shown as 0.1
    const fact = function (label, value, cls) { return '<span class="fact' + (cls ? ' ' + cls : '') + '"><small>' + label + '</small><b>' + value + '</b></span>'; };
    const layers = g.baseLayers + sol.zoneLayers + Math.round(g.tmax / g.h);
    const used = [state.carrier].concat(state.bands).sort(function (a, b) { return a.slot - b.slot; });
    let html = fact(t('info.size'), t('info.size.v', { w: mm(g.X * g.res), h: mm(g.Y * g.res), t: mm(zFlat + g.tmax) })) +
      fact(t('info.swaps'), t('info.swaps.v', { c: state.changes.changes, d: changeTime() }), 'simple-only') +
      fact(t('info.print'), t('info.print.v', { l: layers, c: state.changes.changes }) + t('info.print.time', { d: changeTime(), s: state.v.swap }), 'pro-only') +
      fact(t('info.slicer'), t('info.slicer.v', { h: com(g.h), f: com(state.v.first) }) +
        (g.hz < g.h ? t('info.range', { a: com(g.base), b: com(zFlat), h: com(g.hz) }) : ''), 'pro-only') +
      fact(t('info.fil'), used.map(function (f) { return '<span class="chip" style="background:' + esc(f.hex) + '"></span>' + f.slot + ' ' + esc(f.name) + ' <small>' + grams(f) + '</small>'; }).join(' '), 'wide') +
      // filled in by gapShow() a moment after the result, and only when it matters
      '<span class="fact wide" id="gapFact" hidden><small>' + t('gap.label') + '</small><b></b></span>';
    if (g.cover > 0) {
      // Brightness in transmitted light according to the computation model: the same absorption as in the solver
      const a = CL.absorbOf(state.carrier, state.v.tau / 100, state.v.power);
      const keep = CL.carrierLum(a, g.cover);
      html += fact(t('info.cover'), t('info.cover.simple', { t: com(g.cover), name: esc(state.carrier.name), p: Math.round(keep * 100) }), 'simple-only') +
        fact(t('info.cover'), t('info.cover.v', { t: com(g.cover), name: esc(state.carrier.name), side: t(g.coverRelief ? 'side.relief' : 'side.base'), p: Math.round(keep * 100) }), 'wide pro-only');
    }
    // which values the colors are calculated with, so a calibration can be seen to be in use
    html += fact(t('cal.title'), calLines([state.carrier].concat(state.bands), state.v), 'wide pro-only');
    // Details for pro mode
    html += fact(t('info.relief'), t('info.relief.v', { a: mm(g.tmin), b: mm(g.tmax), x: g.X, y: g.Y }), 'pro-only') +
      fact(t('info.cells'), t('info.cells.v', { x: sol.bx, y: sol.by, s: dec(Math.round(sol.m * g.res * 100) / 100) }), 'pro-only') +
      fact(t('info.contrast'), '1 : ' + (sol.contrast < 100 ? mm(sol.contrast) : Math.round(sol.contrast).toLocaleString(CL.locale())), 'pro-only') +
      fact(t('info.changes'), t('info.changes.v', { l: state.changes.layers, m: state.changes.most }), 'pro-only');
    let plan = '';
    layerPlan().forEach(function (r) {
      plan += '<span class="chip" style="background:' + esc(r[0].hex) + '"></span>' + r[1] + (r[2] > r[1] ? '–' + r[2] : '') + ' ' + esc(r[0].name) + ' <small>' + esc(r[3]) + '</small> ';
    });
    html += '<span class="fact wide pro-only"><small>' + t('cut.label') + '</small>' + crossSection() + '</span>';
    ['cyan', 'magenta', 'yellow'].forEach(function (name, i) {
      const chip = document.querySelector('#views [data-view="' + name + '"] .chip');
      if (chip && state.bands[i]) chip.style.background = state.bands[i].hex;
    });
    html += '<span class="fact wide pro-only"><small>' + t('info.plan') + '</small><span class="plan">' + plan + '</span></span>';
    // Warnings go first: the facts scroll in a low window, and a warning must not be the part that is out of sight
    const facts = html; html = '';
    if (g.warn) html += '<span class="warn">' + g.warn + '</span>';
    // Too few pixels in the photo: one of them comes out wider than a line of the nozzle, which is the finest
    // detail the print can show. Up to there an enlarged photo costs nothing visible.
    if (!skinTest && g.up * g.res > state.v.nozzle * 1.05) {
      html += '<span class="warn">' + t('warn.pixels', { n: Math.round(g.iw / g.up), s: com(g.up * g.res), d: com(state.v.nozzle),
        ok: Math.max(20, Math.floor(g.iw / g.up * state.v.nozzle + 2 * g.F * g.res)) }) + '</span>';
    }
    // more filaments ticked than the printer has slots (only when the number of slots is set)
    const slotsN = slotsNeed(state.v), slotsM = slotsHave(state.v);
    if (slotsM && slotsN > slotsM) html += '<span class="warn">' + t('warn.slots', { n: slotsN, m: slotsM }) + '</span>';
    // with every slot in use, "tick black or gray" is no advice
    if (sol.contrast < FLAT) html += '<span class="warn">' + (slotsM && slotsN >= slotsM ? t('warn.flat.full', { c: mm(sol.contrast), m: slotsM }) : t('warn.flat', { c: mm(sol.contrast) })) + '</span>';
    // pale warm tints (skin) the set cannot mix: say so before the user prints a portrait
    const skin = state.data && sol.sim ? CL.skinMiss({ w: g.iw, h: g.ih, data: state.data }, sol, 12, 0.06, 7) : 0;
    if (skin > 0.1) html += '<span class="warn">' + t('warn.skin', { p: Math.round(skin * 100) }) + '</span>';
    if (state.carrier.td < 1.5) html += '<span class="warn">' + t('warn.carrier', { name: esc(state.carrier.name), td: mm(state.carrier.td) }) + '</span>';
    $('info').innerHTML = html + facts;
    $('info').scrollTop = 0;
    gapShow();
    queueSwap();
  }

  // ---------- Tones the filaments have no step for ----------
  // Sets with strong colors have no neutral stack between the bare carrier and the first dark stack, so part of
  // a picture prints clearly lighter or darker than it should. How much of this picture that is: the share of
  // pixels whose lightness in the preview is more than GAP_LIM off the photo (CL.grayGap; the photo toned to
  // the print's own brightness range, so less contrast as a whole does not count). A line in the facts says so
  // once the share reaches GAP_SHOW. With white as the only key filament the tool also solves a small copy of
  // the picture with the gray of the list added, at the same settings, and says whether that would help
  // (both numbers then come from the small copy, so they compare). Calculated a moment after the result,
  // once per solution (state.gap = { base, grey: share with gray or null, name }).
  const GAP_LIM = 0.1, GAP_SHOW = 0.1, GAP_GAIN = 0.03;
  let gapRun = 0, gapTimer = 0;
  /** The image at most 220 pixels wide (means of blocks), as for CL.solve; null if that leaves too little. */
  function smallCopy(g, src) {
    const f = Math.max(1, Math.ceil(g.iw / 220)), w = Math.floor(g.iw / f), h = Math.floor(g.ih / f);
    if (w < 8 || h < 8) return null;
    const data = new Float32Array(w * h * 3);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let dj = 0; dj < f; dj++) for (let di = 0; di < f; di++) sum += src[((j * f + dj) * g.iw + i * f + di) * 3 + c];
      data[(j * w + i) * 3 + c] = sum / (f * f);
    }
    return { w: w, h: h, data: data };
  }
  function gapShow() {
    const el = $('gapFact');
    if (!el || !state) return;
    const gp = state.gap;
    if (!gp) { el.hidden = true; gapQueue(); return; }
    if (!(gp.base >= GAP_SHOW)) { el.hidden = true; return; }
    el.querySelector('b').textContent = t('gap.v', { p: Math.round(gp.base * 100) }) +
      (gp.grey === null ? '' : t(gp.base - gp.grey >= GAP_GAIN ? 'gap.grey' : 'gap.grey.no', { name: gp.name, q: Math.round(gp.grey * 100) }));
    el.hidden = false;
  }
  function gapQueue() {
    clearTimeout(gapTimer);
    const run = ++gapRun, st = state;
    const mine = function () { return run === gapRun && state === st; };
    const go = function () {
      if (!mine() || plateRunning) return;
      // not while something else is being computed: the optimization uses every core, and its result replaces this one
      if (optRun || later || job) { gapTimer = setTimeout(go, 1000); return; }
      const v = st.v, none = function (share) { st.gap = { base: share, grey: null, name: '' }; gapShow(); };
      let full = 0, img = null;
      try {
        if (!st.miss) st.miss = CL.rateMap({ w: st.g.iw, h: st.g.ih, data: st.data }, st.sol, 1);
        full = CL.grayGap(st.miss, GAP_LIM);
        // gray is tried only where it would be the one further key filament next to white
        if (full >= GAP_SHOW * 0.8 && v.white_on && !v.grey_on && !v.black_on) img = smallCopy(st.g, st.data);
      } catch (e) { return; }
      if (!img) { none(full); return; }
      const share = function (p) { return CL.grayGap(CL.rateMap(img, CL.solve(img, p), 1), GAP_LIM); };
      gapTimer = setTimeout(function () {
        if (!mine()) return;
        let base = 0;
        try { base = share(st.p); } catch (e) { none(full); return; }
        gapTimer = setTimeout(function () {
          if (!mine()) return;
          try {
            const f = filaments(Object.assign({}, v, { grey_on: true }), st.zone);
            if (f.carrier.id !== 'white') { none(base); return; }
            st.gap = { base: base, grey: share(Object.assign({}, st.p, { carrier: f.carrier, bands: f.bands })), name: fil(v, 'grey').name };
          } catch (e) { none(base); return; }
          gapShow();
        }, 0);
      }, 0);
    };
    gapTimer = setTimeout(go, 900);
  }

  // ---------- Filament swap hints (only with the checkbox "swap_on") ----------
  // After a result the tool solves a coarse copy of the image again with one filament replaced at a time: by
  // every measured filament of the same role in the list (other makers), by a filament half as strong, and by
  // every other completely measured set. What clearly lowers the color error is suggested below the preview.
  let swapRun = 0, swapTimer = 0, swapFor = null; // swapFor: the solution and the texts the hints on show (or in the making) belong to
  function queueSwap() {
    const box = $('swapHints');
    if (!$('swap_on').checked || !state || !state.p) { clearTimeout(swapTimer); swapRun++; swapFor = null; box.hidden = true; box.textContent = ''; return; }
    // same solution, same lists, same language: the hints stand (compute() also runs for a new part name or slot)
    const key = CL.LANG + '|' + kitSel.value + '|' + ROLES.map(function (r) { return state.v[r + '_db']; }).join('|');
    if (swapFor && swapFor.sol === state.sol && swapFor.key === key) return;
    clearTimeout(swapTimer); swapRun++;
    swapFor = { sol: state.sol, key: key };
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
      q.carrier = Object.assign({}, p.carrier, { stacks: null }, map.white ? { abs: map.white } : {}); // another filament: the set's stack table no longer holds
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
      } catch (e) { box.textContent = ''; swapFor = null; return; }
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
  /** The measuring set as parts: three objects side by side, 10 mm apart, each to be moved to a plate of its own. */
  function measureParts(fine) {
    const v = read(), cards = CL.measureSet(fine), names = cards.map(function (c, i) { return c.plain ? t('measure.white') : t('measure.card', { n: i + 1 }); });
    syncSlots(v);
    const fils = CARD_ROLES.map(function (n) { return fil(v, n); }), taken = fils.slice(1).map(function (f) { return f.slot; });
    if (!v.white_on && (v.grey_on || v.black_on)) { let s = 1; while (taken.indexOf(s) >= 0) s++; fils[0].slot = s; }
    const list = [];
    let volume = 0, top = 0;
    cards.forEach(function (card, ci) {
      const m = CL.buildMeshes({ X: card.X, Y: card.Y, res: card.res, F: 0, sol: card.sol, h: card.h, base: card.base, tmax: 0 }), dx = ci * (card.X * card.res + 10);
      fils.forEach(function (f, i) {
        const tris = i ? m.bands[i - 1] : m.carrier;
        if (dx) for (let q = 0; q < tris.length; q += 3) tris[q] += dx;
        list.push({ fil: f, tris: tris, group: ci, groupName: names[ci], groupSet: card.plain ? { layer_height: fine ? 0.1 : 0.2 } : fine ? { layer_height: MIN_LAYER_02 } : null }); // the white plate holds no colour layers: twice the layer height, half the time
      });
      volume += card.volume; top = Math.max(top, card.maxHeight);
    });
    const c = cards[0];
    return { list: list, card: { summary: t('measure.summary', { n: cards.length, w: c.X * c.res, h: c.Y * c.res, t: de(top), g: Math.max(1, Math.round(volume / 1000 * PLA)) }) } };
  }
  function mixParts(x, stack) {
    if (stack && stackKind()) return measureParts(stackKind() === 'msetf');
    const v = read(), card = stack ? stackCardNow(false) : x ? CL.expertCard({ cell: Math.round(v.nozzle * 10) / 10 }) : CL.colorCard();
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
    return t('mix.summary', { w: c.X * c.res, h: c.Y * c.res, t: de(c.maxHeight), g: Math.max(1, Math.round(c.volume / 1000 * PLA)) });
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
    const v = values(), on = CARD_ROLES.filter(function (r) { return cardAbs(v, r); }), off = CARD_ROLES.filter(function (r) { return !cardAbs(v, r); });
    const names = function (l) { return l.map(label).join(', '); };
    $('cardState').textContent = !on.length ? '' : (off.length ? t('card.state.part', { names: names(on), lost: names(off) }) : t('card.state.all', { names: names(on) })) + ' ' + t(cardFile ? 'card.saved.file' : 'card.saved.browser');
    $('cardVals').innerHTML = on.length ? calLines(CARD_ROLES.map(function (r) { return fil(v, r); }), v) : '';
    $('cardClear').hidden = !xStatus() && !on.length;
    // the same filaments as lines for the filament list: offered while something is measured, and kept up to date while on show
    const out = $('cardCopyOut');
    $('cardCopyRow').hidden = !on.length;
    if (!on.length) { out.hidden = true; out.value = ''; $('cardCopyMsg').textContent = ''; } else if (!out.hidden) out.value = cardEntries();
  }
  /**
   * White, cyan, magenta and yellow as lines for the list in data/filaments.js (see CONTRIBUTING.md): what the
   * color card measured goes in as `abs`. A filament picked from the list keeps its id, brand, name and set;
   * one with values of its own gets placeholders for them.
   */
  function cardEntries() {
    const v = read(), today = new Date().toISOString().slice(0, 10);
    return CARD_ROLES.map(function (r) {
      const e0 = dbEntry(v[r + '_db']), e = e0 && !isGeneric(e0) ? e0 : null, own = cardAbs(v, r);
      return CL.listEntry({
        id: e ? e.id : 'brand-product-' + r, brand: e ? e.brand : 'Brand', name: e ? e.name : 'Product ' + t('fil.' + r, null, 'en'), role: r, hex: v[r + '_hex'], td: v[r + '_td'],
        abs: own || (e && dbAbs(e)), note: own ? 'abs from a color card (' + CL.CARD_H + ' mm layers), ' + today : (e && e.note) || '', kit: e ? e.kit : 'brand-product',
      });
    }).join('\n');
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
  function xSave() { if (wiped) return; try { localStorage.setItem(X_STORE, JSON.stringify(xLib)); } catch (e) { /* does not matter */ } }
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
    const rec = xLib[setKey(values())], r = rec ? CL.expertFit(rec.readings, CL.PHOTO_FLOOR, rec.caps, rec.stats, { cell: rec.cell }) : null;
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
    const glare = r.glare && r.glare.fields.length > 0; // light the fit cannot explain: never 'good' (see CL.expertFit)
    $('cardResult').textContent = t(bad ? 'card.bad' : r.rms > 0.25 || rd.clipped || glare ? 'card.rough' : 'card.good', { n: 15, p: Math.round(r.rms * 100) }) + (rd.clipped && !bad ? ' ' + t('card.clipnote') : '') + (glare && !bad ? ' ' + t('card.glarenote') : '') + ' ' + t('x.apply.note');
    const ex = function (n, thick) { return CL.cardExpect({ n: n, white: thick - CL.CARD_H * (n[0] + n[1] + n[2]) }, r.abs).map(function (x, ch) { return x * r.k[ch]; }); };
    CL.XCARD_FIELDS.forEach(function (fd, n) {
      const fig = document.createElement('figure'), pair = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'), cap = document.createElement('figcaption');
      const lines = fd.kind === 'lines', e = ex(fd.n, fd.thick), eo = lines ? ex(fd.on, fd.thick) : e, fr = lines ? CL.xcardShare(fd, cw.cell) : 0;
      pair.className = 'pair';
      a.style.background = css(lines && rd.stats && rd.stats[n] ? rd.stats[n].mean : rd.readings[n]);
      b.style.background = css(e.map(function (x, ch) { return lines ? fr * eo[ch] + (1 - fr) * x : x; }));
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
  /** Key of the four filaments of the card together (role, color and TD of each): a photo and a stored reading belong to exactly these. */
  const setKey = function (v) { return CARD_ROLES.map(function (r) { return cardSig(v, r); }).join('/'); };
  function cardStart(x) {
    const v = read(), xm = x !== false; // false: the old card with 10 fields; anything else (a click hands over its event) the color card
    // a photo belongs to the filaments it was taken for, and to its card
    if (!cw || cw.key !== setKey(v) || !!cw.x !== xm) {
      let k = 96 / 25.4; // CSS pixels per millimeter if the screen were what the browser assumes; the slider sets the real value
      try { const s = parseFloat(localStorage.getItem(CARD_SCALE)); if (s >= 2.4 && s <= 8) k = s; } catch (e) { /* does not matter */ }
      cw = { key: setKey(v), x: xm, stage: xm ? CL.XCARD_STAGE : CL.CARD_STAGE, cell: Math.round(v.nozzle * 10) / 10, step: xm ? 1 : 2, fit: null, scale: k, photo: null, read: null, taps: [], note: '', load: 0 };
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
      if (setKey(v) !== cw.key) { cw = null; $('cardDlg').close(); cardStatus(); return; }
      const set = {};
      CARD_ROLES.forEach(function (r) { set[cardSig(v, r)] = cw.fit.abs[r]; });
      if (cw.x) {
        const rec = xCleanOne({ cell: cw.cell, date: new Date().toISOString().slice(0, 10), readings: cw.read.readings, caps: cw.read.caps, stats: cw.read.stats });
        if (rec) { xLib[cw.key] = rec; xSave(); }
      }
      cardChanged(set, []);
      cw = null; // used up: the next card starts fresh
      $('cardDlg').close();
      cardStatus(); schedule();
      return;
    }
    cardShow(); cardFocus();
  }
  /**
   * A step of the card dialog disables or hides the button that was just pressed, and the focus would fall out of
   * the dialog's order. It goes to what comes next: choosing the photo at step 2, else the first button in use.
   */
  function cardFocus() {
    const dlg = $('cardDlg'), a = document.activeElement, usable = function (el) { return el && !el.disabled && !el.hidden && el.getClientRects().length > 0; };
    if (!cw || !dlg.open || (a && a !== document.body && a !== dlg && dlg.contains(a) && usable(a))) return;
    const order = (cw.step === 2 ? [cw.photo ? 'cardAgain' : 'cardPick'] : []).concat(['cardNext', 'cardBack', 'cardCancel']);
    for (let i = 0; i < order.length; i++) { const el = $(order[i]); if (usable(el)) { el.focus(); return; } }
  }
  /** Back to the stage for another photo. */
  function cardRetake() { cw.photo = null; cw.read = null; cw.fit = null; cw.taps = []; cw.note = ''; cardShow(); cardFocus(); }
  function cardBack() {
    if (cw.step === 3) cw.step = 2;
    else if (cw.step === 2) {
      // a dot set by hand is taken back first, then the photo
      if (cw.photo && !cw.read && cw.taps.length) { cw.taps.pop(); cw.note = ''; cardShow(); return; }
      if (cw.photo) { cardRetake(); return; }
      if (cw.x) cw.step = 1;
      cw.note = '';
    }
    cardShow(); cardFocus();
  }
  const de = function (n) { return n.toFixed(1).replace('.', DEC()); };
  /** A number with at most two decimals, in the decimal separator of the language. */
  const com = function (n) { return String(Math.round(n * 100) / 100).replace('.', DEC()); };
  function tdSummary(c) {
    const n = c.values.length;
    return t('td.summary', { n: n, a: de(c.values[0]), b: de(c.values[n - 1]), w: c.X * c.res, h: c.Y * c.res, t: de(c.maxHeight), g: Math.max(1, Math.round(c.volume / 1000 * PLA)) });
  }
  /** Shows below the fields what the TD stairs come to with the entered values. */
  function tdInfo() {
    const from = parseFloat($('td_from').value), to = parseFloat($('td_to').value), step = parseFloat($('td_step').value);
    const vals = CL.tdValues(from, to, step), n = vals.length, cols = Math.min(10, n), rows = Math.ceil(n / cols);
    let vol = 0;
    // an incomplete last row is filled up with the thickness of the last step
    for (let i = 0; i < rows * cols; i++) vol += vals[Math.min(i, n - 1)] * 7.5 * 8;
    $('tdInfo').textContent = t('td.info', { n: n, a: de(vals[0]), b: de(vals[n - 1]), w: de(cols * 7.5), h: rows * 8, g: Math.max(1, Math.round(vol / 1000 * PLA)) }) +
      (n >= CL.TD_STAIRS_MAX ? t('td.limit', { n: CL.TD_STAIRS_MAX }) : '');
  }
  /**
   * Everything the current result was computed with and what came out, as plain data: for finding out why a
   * preview or a print looks the way it does. Also on window.LithoChromaDebug() for the browser console.
   * Holds no image data, only numbers about it.
   */
  function debugReport() {
    settle();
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
      tool: 'LithoChroma', toolVersion: CL.VERSION, written: new Date().toISOString(), page: location.protocol + '//' + location.host, language: document.documentElement.lang,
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
  // Progress of packing for CL.zipPack: the message with the share done. total: the bytes expected (an estimate
  // from the triangles), so the share stops at 99 % until the file is there.
  function packTick(msg, key, total) {
    return function (bytes) { msg.textContent = t(key) + ' ' + Math.max(1, Math.min(99, Math.round(100 * bytes / Math.max(1, total)))) + ' %'; };
  }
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
    ].concat(g.hz < g.h ? [t('pi.fine', { a: n2(g.base), b: n2(state.zFlat), h: n2(g.hz) })] : []).concat(relief2On(v, g) ? [t('pi.relief2', { a: n2(state.zFlat) })] : []).concat([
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
  /** Opens the window with the slicer settings; the same sections go into the text file. stand: the window is for the picture on show, so it offers the stand for it. */
  function showSlicer(sections, stem, stand) {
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
    $('slicerStand').hidden = !stand; $('standMsg').textContent = '';
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
  }
  $('slicerSave').addEventListener('click', function () { download([slicerText], slicerStem + '_' + t('dlg.filename') + '.txt', 'text/plain'); });
  $('slicerClose').addEventListener('click', function () { $('slicerDlg').close(); });
  // A stand for the print just exported: a foot with a slot (CL.stand) that fits its thickness and size, as a
  // 3MF of its own. Offered in the window after the export, when the thickness is final.
  $('slicerStand').addEventListener('click', async function () {
    if (!state) return;
    const g = state.g, msg = $('standMsg'), btn = $('slicerStand'), n1 = function (x) { return com(Math.round(x * 10) / 10); };
    btn.disabled = true;
    try {
      const thick = state.zFlat + g.tmax, frame = g.F * g.res;
      const st = CL.stand({ thick: thick, width: g.X * g.res, height: g.Y * g.res, frame: frame, gap: state.v.stand_gap });
      const stem = 'lithochroma_stand_' + String(Math.round(st.slot * 100) / 100).replace('.', '-') + 'mm';
      const pl = [{ name: t('stand.name'), hex: '#cccccc', tris: st.tris, slot: 1 }];
      download(await CL.zipPack(CL.files3mf(CL.model3mfChunks(pl, stem), CL.config3mf(pl, stem, {}))), stem + '.3mf', 'model/3mf');
      msg.textContent = t('stand.done', { name: stem + '.3mf', l: n1(st.len), d: n1(st.depth), h: n1(st.high), s: com(st.slot), sd: n1(st.slotDepth), t: com(Math.round(thick * 100) / 100) }) +
        (st.slotDepth > frame + 0.05 ? t('stand.covers', { c: n1(st.slotDepth - frame), f: n1(frame) }) : '');
    } catch (e) { msg.textContent = exportFail(e); }
    btn.disabled = false;
  });

  /**
   * An export disables the button that started it, which drops the keyboard focus. Once the buttons are back the
   * focus returns to `el`: at once, or when the window with the slicer settings is closed.
   */
  function focusBack(el) {
    const go = function () {
      const a = document.activeElement;
      if (el && el.isConnected && !el.disabled && el.getClientRects().length > 0 && (!a || a === document.body || a === el || a.disabled)) el.focus();
    };
    if ($('slicerDlg').open) $('slicerDlg').addEventListener('close', function () { setTimeout(go, 0); }, { once: true }); else go();
  }
  /** o (optional): { msg: element for the status line, stem: file name without ending } for an export started somewhere else than the export box. */
  function runExport(kind, o) {
    const x = kind === 'x', stack = kind === 'stack', mix = kind === 'mix' || x || stack, cal = kind === 'cal' || mix; // cal: a calibration print, needs no image; x: the expert card; stack: the stack card
    if (!cal) settle(); // a change still waiting to be computed belongs into the export
    if (!state && !cal) return;
    const msg = (o && o.msg) || $(stack ? 'stackMsg' : mix ? 'mixMsg' : cal ? 'tdMsg' : 'exportMsg'), btns = document.querySelectorAll('#export3mf, #exportZip, #exportCal, #exportMix, #exportX, #exportStack, #skinExport');
    const from = document.activeElement;
    btns.forEach(function (b) { b.disabled = true; });
    msg.textContent = t('exp.mesh');
    setTimeout(async function () {
      try {
        const g = cal ? null : state.g, stairs = mix ? mixParts(x, stack) : cal ? stairsParts() : null, all = cal ? stairs.list : parts();
        const list = all.filter(function (p) { return p.tris.length; });
        const skipped = all.filter(function (p) { return !p.tris.length; }).map(function (p) { return p.fil.name; });
        const stem = o && o.stem ? o.stem : stack ? (stackKind() ? t('stack.stem.set') + (stackKind() === 'msetf' ? '_005' : '') : t('stack.stem') + '_' + $('stackOrder').value) : mix ? t('mix.stem') : cal ? t('td.stem') : 'lithochroma_' + Math.round(g.X * g.res) + 'x' + Math.round(g.Y * g.res) + 'mm';
        let tris = 0;
        list.forEach(function (p) { tris += p.tris.length / 9; });
        if (kind === '3mf' || cal) {
          const pl = list.map(function (p) { return { name: p.fil.name, hex: p.fil.hex, tris: p.tris, slot: p.fil.slot, group: p.group, groupName: p.groupName, groupSet: p.groupSet }; });
          // Fine color zone: pass along the height range with half the layer height for OrcaSlicer / Bambu Studio
          const rl = cal ? [] : (g.hz < g.h ? [{ min: g.base, max: state.zFlat, layer: g.hz }] : []).concat(relief2On(state.v, g) ? [{ min: state.zFlat, max: state.zFlat + g.tmax, layer: RELIEF2 }] : []);
          const fine = rl.length ? CL.ranges3mf(rl) : null;
          // Print settings travel with the object, so the slicer does not need to be set by hand
          const settings = Object.assign({ layer_height: cal ? 0.1 : Math.round(g.h * 1000) / 1000 }, SLICER_PRESET);
          // The model text is written and deflated piece by piece: in one piece it does not fit into memory for a full plate
          const files = CL.files3mf(CL.model3mfChunks(pl, stem), CL.config3mf(pl, stem, settings), fine);
          msg.textContent = t('exp.pack');
          await new Promise(function (ok) { setTimeout(ok, 30); }); // lets the message show before the page is busy
          download(await CL.zipPack(files, packTick(msg, 'exp.pack', tris * 67)), stem + '.3mf', 'model/3mf');
        } else {
          // Deflated like the 3MF (binary STL shrinks to about a quarter), fed in pieces so the deflater never
          // holds a whole part twice
          const PIECE = 4 << 20, pieces = function (u8) { const out = []; for (let o = 0; o < u8.length; o += PIECE) out.push(u8.subarray(o, Math.min(u8.length, o + PIECE))); return out; };
          const files = list.map(function (p) { return { name: p.fil.slot + '_' + p.fil.id + '.stl', chunks: pieces(CL.stl(p.tris)) }; });
          files.push({ name: t('pi.file'), data: new TextEncoder().encode(printInfo(list)) });
          msg.textContent = t('exp.packzip');
          await new Promise(function (ok) { setTimeout(ok, 30); }); // lets the message show before the page is busy
          download(await CL.zipPack(files, packTick(msg, 'exp.packzip', tris * 50)), stem + '.zip', 'application/zip');
        }
        if (cal) {
          const c = stairs.card;
          msg.textContent = t('exp.done.cal', { sum: mix ? c.summary || mixSummary(c) : tdSummary(c), tris: tris.toLocaleString(CL.locale()) });
        } else {
          msg.textContent = t('exp.done', { slots: list.map(function (p) { return p.fil.slot + ' = ' + p.fil.name; }).join(', '), tris: tris.toLocaleString(CL.locale()) }) +
            (g.hz < g.h ? t('exp.fine', { a: com(g.base), b: com(state.zFlat), h: com(g.hz) }) : '') + (relief2On(state.v, g) ? t('exp.relief2', { a: com(state.zFlat) }) : '') + (skipped.length ? t('exp.skipped', { names: skipped.join(', ') }) : '');
        }
        showSlicer(cal ? slicerSections({ first: stack && stackKind() === 'msetf' ? 0.1 : 0.2, layer: stack && stackKind() === 'msetf' ? MIN_LAYER_02 : 0.1, slots: mix ? stairs.list.filter(function (p, i, a) { return a.findIndex(function (q) { return q.fil.slot === p.fil.slot; }) === i; }) : null, range: '', is3mf: true }) : printRows(list, kind === '3mf'), stem, !cal && !skinTest);
      } catch (e) {
        msg.textContent = exportFail(e);
      }
      btns.forEach(function (b) { b.disabled = false; });
      syncActions(); optButton(); // the buttons that depend on the image and on the test card
      focusBack(from);
    }, 30);
  }

  // ---------- Automatic optimization ----------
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
  const FLAT = 4; // brightness range 1 : FLAT, below which info() warns that the image will look flat and a variant wins only if no other is above it
  let optRun = null; // running optimization, for canceling
  let autoTimer = 0;
  // ---------- Does the optimization still fit? ----------
  // One rule, checked in one place (optCheck, called by every compute): the run was made for the inputs with
  // the signature optSig (inputsOf().optSig: image, crop, size, nozzle, filaments, lamp, tuning and, in pro
  // mode, the detail settings, but not what the run sets itself and not the goal, since one run yields the
  // suggestions for all three goals). When the current signature differs, the suggestions go (their "Apply"
  // would set values computed for other settings), the applied values stay as a starting point, and
  // - beginner mode starts a fresh run by itself shortly after the last change,
  // - pro mode offers it with the button "Optimize" next to the views,
  // - a run that is going starts over in both modes.
  let optSig = null;  // inputs of the last run; null: none, canceled, or no longer fitting
  let seenSig = null; // inputs at the last compute: tells a change from a compute that changed nothing
  let optAdopt = false; // the next compute takes its inputs as optimized (a suggestion made for exactly them was applied)
  /** Stops the run that is going. silent: it is replaced by another run, so it leaves no "Canceled". */
  function optAbort(silent) {
    if (!optRun) return;
    optRun.cancel = true; if (silent) optRun.silent = true;
    if (optRun.pool) optRun.pool.close();
  }
  /** Forget the run entirely (settings replaced by a file or reset): beginner mode then starts a new one. */
  function optForget() { dropAlt(); optSig = null; seenSig = null; }
  function optCheck(v, sig) {
    let restart = false;
    if (optAdopt) { optAdopt = false; optSig = sig; seenSig = sig; }
    else if (optSig !== null && sig !== optSig) {
      optSig = null;
      // Not during a test plate, which drives its own runs
      if (optRun && !optRun.cancel && !plateRunning) { optAbort(true); restart = true; }
      // pro mode says why the list is gone; beginner mode starts the new run in a moment, which writes the line
      else if (optResult) optNote(v.pro ? t('opt.stale') : '');
      dropAlt();
    }
    const changed = sig !== seenSig;
    seenSig = sig;
    if (!plateRunning && (restart || (changed && !v.pro))) queueAuto();
    optButton();
  }
  /** The line below "Goal". quiet: shown but not read out by a screen reader (progress, see busy()). */
  function optNote(text, quiet) { $('optMsg').textContent = text; if (!quiet) $('optLive').textContent = text; }
  // The button "Optimize" next to the views is on while the optimization does not fit the settings. In
  // beginner mode the same goes to the export box: nobody should download a print that is not fitted
  // (or still being fitted) without being told.
  // Start values of a measured set (CL.KIT_START) stand in for the automatic run in beginner mode, until the
  // user asks for a fit to the picture (fitWanted, until the next picture or set).
  const TABLE_START = { zone: 7, range: 1.5 }; // a set with a stack table and no start values of its own: the measuring card's 7 color layers
  /** Start values that go with the stack table in use: the maker's own ones only with the maker's table, those of the card table (start) with that one; null without a table. */
  function tableStart() { const tab = stackTable(); return !tab ? null : !tab.lin && (CL.KIT_PALETTE_START || {})[kitSel.value] || tab.lin && CL.KIT_STACKS[kitSel.value].start || TABLE_START; }
  let fitWanted = false, startOnly = false;
  let optUndo = null; // the layer settings as they were before the last optimization, for the button "Undo"
  function startValues() {
    const s = tableStart() || (CL.KIT_START || {})[kitSel.value];
    return s && s.zone >= 2 && s.range >= RANGE_MIN && simple() && !fitWanted && !skinTest ? s : null;
  }
  function applyStart(s) {
    const cur = values();
    if (startOnly && cur.auto_zone === s.zone && Math.abs(cur.auto_range - s.range) < 1e-9) { optSig = seenSig; optButton(); return; } // already in
    dropAlt(); optResult = null;
    optAdopt = true; startOnly = true;
    apply({ auto_zone: s.zone, auto_range: s.range });
    compute();
    optNote(t('opt.start', { z: s.zone, r: com(s.range) }));
    optButton();
  }
  function optButton() {
    const fits = optSig !== null && seenSig === optSig, offer = fits && startOnly && !fitWanted, on = !!state && !optRun && (!fits || offer);
    $('optNow').disabled = !on;
    $('optUndo').disabled = !optUndo || !!optRun;
    $('skinExport').disabled = !(skinTest && state && !optRun);
    skinNote();
    $('optNowHint').textContent = !state || optRun ? '' : t(offer ? 'opt.now.start' : on ? 'opt.now.changed' : 'opt.now.same');
    const warn = !!state && !document.body.classList.contains('pro') && (!!optRun || !fits);
    $('exportStale').hidden = !warn;
    $('exportOpt').hidden = !!optRun;
    $('exportStaleText').textContent = !warn ? '' : t(optRun ? 'exp.wait' : 'exp.stale');
  }
  /**
   * The line below the download button of the portrait test card (Calibration tab): why the button is off, and
   * that the card is in. What an export wrote there stays until the state changes.
   */
  function skinNote() {
    const el = $('skinMsg'), cur = el.textContent, own = !cur || cur === t('skin.first') || cur === t('skin.wait');
    if (!skinTest || !state) el.textContent = t('skin.first');
    else if (optRun) el.textContent = t('skin.wait');
    else if (own) el.textContent = t('skin.loaded', { w: Math.round(state.g.X * state.g.res), h: Math.round(state.g.Y * state.g.res) });
  }
  /**
   * Shortly after the last change: no optimization starts by itself, only the button starts one. A run that
   * is going was made for other settings and is stopped; a measured set gets its start values.
   */
  function queueAuto() {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(function () {
      if (!source || plateRunning) return;
      if (optRun) { optAbort(); return; }
      const st = startValues();
      if (st) applyStart(st);
    }, 600);
  }

  function clearAlt() { $('optAlt').textContent = ''; }
  // Suggestions of the last run for all three goals: { picks, tmin, goal: the one applied, key: the advice to
  // leave out key filaments ({ sub, ref, goal }) or null }. Kept as numbers, so the list can be drawn again
  // in the other language or for the other mode.
  let optResult = null;
  /** The suggestions no longer apply (new image, other filaments, new run): forget them and clear the list. */
  function dropAlt() { optResult = null; clearAlt(); }
  function altRedraw() {
    if (!optResult) return;
    showAlternatives(optResult.picks, optResult.goal, optResult.tmin);
    if (optResult.key) showKeyAdvice(optResult.key.sub, optResult.key.ref, optResult.tmin, optResult.key.goal);
  }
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
    if (optResult) optResult.goal = goal;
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
          if (optResult) optResult.key = null; // the advice was made for the goal applied before
          showAlternatives(picks, i, tmin);
          optNote(t('opt.applied', { line: variantLine(e, tmin) }));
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
        self.postMessage({ id: m.id, err: m.ref.map(function (r) { return self.CL.rateFor(img, sol, r); }), changes: self.CL.countChanges(sol).changes, contrast: sol.contrast });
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
      optAdopt = true; // this variant was computed for exactly these filaments: no new run for it
      applyVariant(sub.e);
      dropAlt();
      optNote(t('key.applied', { names: names, line: variantLine(sub.e, tmin) }));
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
  // One place for the progress of a run: the note over the preview (bar, percent, time left) and the line
  // below "Goal" get the same number. detail: what pro mode shows in that line instead (variant n of N).
  // A screen reader hears the start and every quarter, not every variant; the result follows via optNote().
  let busySaid = -1;
  function busy(f, detail) {
    const box = $('busy');
    if (f === null) { box.hidden = true; return; }
    if (box.hidden || f === 0) { busyT0 = performance.now(); busyLog = []; busySaid = -1; }
    const p = Math.max(0, Math.min(100, Math.round(f * 100))), text = t('opt.simple.progress', { p: p });
    $('busyBar').value = p;
    const s = busyLeft(f);
    $('busyText').textContent = text +
      (s < 0 ? '' : s < 5 ? t('opt.eta.soon') : s < 90 ? t('opt.eta.s', { s: Math.ceil(s / 5) * 5 }) : t('opt.eta.min', { m: Math.ceil(s / 60) }));
    box.hidden = false;
    optNote(simple() || !detail ? text : detail, true);
    const q = Math.min(3, Math.floor(p / 25));
    if (q > busySaid) { busySaid = q; $('optLive').textContent = t('opt.simple.progress', { p: q * 25 }); }
  }
  $('busyCancel').addEventListener('click', function () {
    if (plateRunning) plateRunning.cancel = true; // a test plate in the making stops as a whole, not photo by photo
    clearTimeout(autoTimer);
    optAbort();
  });

  async function optimise() {
    if (optRun) { clearTimeout(autoTimer); optAbort(); return; }
    settle(); // the run starts from what is set now, not from a change still waiting to be computed
    clearTimeout(autoTimer); // after settle(): this run is the one a change just computed would ask for
    if (!state) return;
    const btn = $('optimise');
    startOnly = false;
    const run = optRun = { cancel: false, pool: makePool() };
    btn.textContent = t('opt.cancel');
    dropAlt();
    busy(0);
    let span = [0, 0.85]; // share of the progress bar the current stage fills
    try {
      const v = read();
      const tun = tuning(); // read once: the set may change while the run is going, and one run must not mix two
      const plain = Object.assign({}, v, { auto_zone: 0, auto_range: 0 });
      const base = v.pro ? v : Object.assign({}, v, autoSettings(plain));
      optSig = inputsOf(base).optSig; optButton(); // what this run is made for, see optCheck()
      // coarse first: enough for comparing and much faster
      const coarse = Object.assign({}, base, { res: Math.max(base.res, 0.5) });
      const gC = geometry(coarse), dataC = readPixels(gC, coarse);
      const params = function (g, zone, range, vv) { return solveParams(v, g, filaments(vv || v, zone), zone, g.tmin + range, tun); };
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
            busy(span[0], label(0, list.length, run.pool.size));
            // the expensive variants (many layers) first, the light ones fill the gaps at the end
            const order = list.map(function (_, i) { return i; }).sort(function (a, b) { return list[b][0] - list[a][0]; });
            await Promise.all(order.map(function (i) {
              return run.pool.run(params(g, list[i][0], list[i][1], vv)).then(function (r) {
                out[i] = variant(g, list[i][0], list[i][1], r);
                done++;
                busy(span[0] + (span[1] - span[0]) * done / list.length, label(done, list.length, run.pool.size));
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
            out[i] = variant(g, list[i][0], list[i][1], { err: GOAL_REF.map(function (r) { return CL.rateFor(img, sol, r); }), changes: CL.countChanges(sol).changes, contrast: sol.contrast });
          }
          busy(span[0] + (span[1] - span[0]) * (i + 1) / list.length, label(i + 1, list.length, 1));
          await pause();
          if (run.cancel) return null;
        }
        return out;
      };
      const cancelled = function () { if (!run.silent) optNote(t('opt.cancelled')); };
      const score = function (e, goal) { return e.err[goal] + GOAL_W[goal][0] * e.thick + GOAL_W[goal][1] * e.changes; };
      // A variant below 1 : 4 wins only if no other one is above it
      const better = function (a, b, goal) { return (a.contrast >= FLAT) !== (b.contrast >= FLAT) ? a.contrast >= FLAT : score(a, goal) < score(b, goal); };

      // Grid: every layer count of the color zone, relief in 0.2 mm steps from RANGE_MIN to 3 mm. Not less:
      // the relief follows the image and carries its drawing, and below about 1.2 mm too little of it is left.
      // The key filament check uses the coarse one: every second layer count, relief in 0.4 mm steps.
      const makeGrid = function (quick) {
        const zones = [], ranges = [], grid = [];
        // a set may narrow the grid (optZoneMin, optRangeMax in CL.SOLVER_TUNING)
        const zMin = Math.max(base.fine ? 4 : 2, tun.optZoneMin > 0 ? tun.optZoneMin : 0), rMax = tun.optRangeMax >= RANGE_MIN ? Math.min(3, tun.optRangeMax) : 3;
        for (let z = zMin; z <= (base.fine ? ZONE_MAX_FINE : ZONE_MAX); z += (base.fine ? 2 : 1) * (quick ? 2 : 1)) zones.push(z);
        for (let r = RANGE_MIN; r <= rMax + 0.0001; r += quick ? 0.4 : 0.2) { const q = Math.round(Math.round(r / gC.h) * gC.h * 1000) / 1000; if (q > 0 && ranges.indexOf(q) < 0) ranges.push(q); }
        // Relief outside, layer count inside: without workers, fast and slow variants alternate this way
        for (const r of ranges) for (const z of zones) grid.push([z, r]);
        return grid;
      };
      const grid = makeGrid(false);
      const total = grid.length;
      const table = await runList(gC, dataC, grid, function (n, of, cores) {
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
      const finishing = function () { return t('opt.full'); };
      busy(span[1], finishing());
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

      optUndo = simple() ? { auto_zone: v.auto_zone, auto_range: v.auto_range } : { zone: v.zone, tmax: v.tmax };
      applyVariant(best);
      const pct = function (e) { return (e.err[goal] * 100).toFixed(1).replace('.', DEC()); };
      // The result in words. While the key filament check still runs, the line shows its progress and the
      // result is read out; at the end the line shows the result (plus what the check found).
      const done = simple() ? t('opt.simple.done', { line: variantLine(best, gF.tmin) })
        : t(best === before ? 'opt.best' : 'opt.took') + variantLine(best, gF.tmin) +
          t('opt.tail', { e: pct(best), prev: best === before ? '' : t('opt.prev', { e: pct(before) }), n: total });
      optNote(done);

      optResult = { picks: picks, tmin: gF.tmin, goal: goal, key: null };
      showAlternatives(picks, goal, gF.tmin);

      // Key filaments: does the image get better if one of the additional ones is left out? The carrier (the
      // most translucent ticked one) always stays, otherwise the whole image would get darker, and the score
      // does not measure that. Every smaller selection gets the coarse grid; it is compared with the best result of the current selection at
      // the same resolution. Only what improves the score by more than 2 % is suggested.
      const keysOn = ['white', 'grey', 'black'].filter(function (n) { return v[n + '_on']; });
      if (keysOn.length > 1) {
        const ref = pickFor(goal), small = makeGrid(true);
        let bestSub = null, stopped = false;
        const extra = keysOn.slice().sort(function (a, b) { return v[b + '_td'] - v[a + '_td']; }).slice(1);
        const subsets = (1 << extra.length) - 1;
        for (let mask = 0; mask < subsets && !stopped; mask++) {
          span = [0.95 + 0.05 * mask / subsets, 0.95 + 0.05 * (mask + 1) / subsets];
          const vv = Object.assign({}, v), off = [];
          extra.forEach(function (n, i) { if (!(mask & (1 << i))) { vv[n + '_on'] = false; off.push(n); } });
          const t2 = await runList(gC, dataC, small, function (n, of) { return t('opt.keys.progress', { names: off.map(label).join(' ' + t('and') + ' '), n: n, of: of }); }, vv);
          if (!t2) { stopped = true; break; }
          const e = t2.reduce(function (a, b) { return better(b, a, goal) ? b : a; });
          if (!bestSub || better(e, bestSub.e, goal)) bestSub = { e: e, off: off };
        }
        // quiet: the result itself was read out above
        if (stopped) optNote(done + (simple() ? '' : t('opt.keys.stopped')), true);
        else if (bestSub && better(bestSub.e, ref, goal) && score(ref, goal) - score(bestSub.e, goal) > 0.02 * score(ref, goal)) {
          optNote(done, true);
          if (optResult) optResult.key = { sub: bestSub, ref: ref, goal: goal };
          showKeyAdvice(bestSub, ref, gF.tmin, goal);
        } else optNote(done + (simple() ? '' : t('opt.keys.none')), true);
      }
    } catch (e) {
      optNote(t('opt.fail', { msg: e.message }));
    } finally {
      if (!run.cancel) busyLast = (performance.now() - busyT0) / 1000;
      busy(null);
      if (run.pool) run.pool.close();
      optRun = null;
      btn.textContent = t('opt.run');
      if (run.cancel) optSig = null; // canceled: the button offers the run again
      optButton();
    }
  }
  /** Takes back the last optimization: the layer settings are as before it. */
  $('optUndo').addEventListener('click', function () {
    if (!optUndo || optRun) return;
    const back = optUndo;
    optUndo = null; fitWanted = false; startOnly = false;
    dropAlt(); optResult = null;
    optAdopt = true;
    apply(back); compute();
    const st = startValues();
    if (st && back.auto_zone === st.zone && Math.abs(back.auto_range - st.range) < 1e-9) { startOnly = true; optNote(t('opt.start', { z: st.zone, r: com(st.range) })); }
    else { optSig = null; optNote(t('opt.undone')); }
    optButton();
  });
  $('optimise').addEventListener('click', function () { fitWanted = true; optimise(); });
  $('optNow').addEventListener('click', function () { if (!optRun) { fitWanted = true; optimise(); } });
  $('exportOpt').addEventListener('click', function () { if (!optRun) { fitWanted = true; optimise(); } });
  // Changing the goal takes the suggestion the last run already found for it instead of calculating again.
  // Without a result beginner mode starts a run; a run that is still going is restarted for the new goal.
  $('goal').addEventListener('input', function () {
    const goal = GOAL_W[parseFloat($('goal').value)] ? parseFloat($('goal').value) : 0;
    if (optRun) { queueAuto(); return; }
    // no suggestions at hand (run canceled, or the advice to leave out a key filament was applied)
    if (!optResult) { optSig = null; if (simple()) queueAuto(); else optButton(); return; }
    const e = optResult.picks[goal];
    applyVariant(e);
    optResult.key = null; // the advice was made for the goal applied before
    showAlternatives(optResult.picks, goal, optResult.tmin);
    optNote(t('opt.applied', { line: variantLine(e, optResult.tmin) }));
  });

  // ---------- Dimensions and the place of the photo in the frame ----------
  let aspect = 1;
  const numOf = function (id) { return parseFloat($(id).value); };
  function zoomReset() { $('zoom').value = 1; $('zoom').dispatchEvent(new Event('input')); }
  function syncAspect() { const w = numOf('width'), h = numOf('height'); if (w > 0 && h > 0) aspect = h / w; }
  /** Fit the height to the image format and put the photo back: not rotated, centered. */
  function fitToImage() {
    if (!source) return;
    syncFormat(); // the list may be behind: it follows width and height only when something is computed
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    const w = numOf('width') > 0 ? numOf('width') : DEFAULTS.width;
    // A fixed format (e.g. LED panels) stays in place, only rotation and position are reset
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
    $('sizeNote').hidden = true;
    if (wh.length !== 2) {
      // "Free": back to the format of the photo at the width that is set. Without a photo the ratio of the
      // starting values, so that no fixed format matches any more and the first photo sets its own.
      const w = numOf('width') > 0 ? numOf('width') : DEFAULTS.width, sw = source ? source.naturalWidth || source.width : DEFAULTS.width, sh = source ? source.naturalHeight || source.height : DEFAULTS.height;
      apply({ height: Math.round(w * sh / sw * 10) / 10, offX: 0, offY: 0 });
      zoomReset(); syncAspect(); compute();
      return;
    }
    apply({ width: parseFloat(wh[0]), height: parseFloat(wh[1]), offX: 0, offY: 0 });
    zoomReset(); syncAspect(); compute();
  });
  $('width').addEventListener('input', function () {
    if ($('lock').checked) { if (numOf('width') > 0) apply({ height: Math.round(numOf('width') * aspect * 10) / 10 }); } else syncAspect();
  });
  $('height').addEventListener('input', function () {
    if ($('lock').checked) { if (numOf('height') > 0) apply({ width: Math.round(numOf('height') / aspect * 10) / 10 }); } else syncAspect();
  });
  // A number outside its limits is not what gets computed (see values()). On leaving the field it changes to the
  // value that is used, and a line below says which range there is. With the aspect ratio kept, width and height are
  // brought into their limits together, so the photo keeps its shape.
  document.addEventListener('change', function (ev) {
    const el = ev.target;
    if (!el || el.type !== 'number' || !el.dataset || !el.dataset.p || !el.min || !el.max) return;
    const p = el.dataset.p, lo = parseFloat(el.min), hi = parseFloat(el.max), size = p === 'width' || p === 'height';
    const typed = parseFloat(el.value), n = isFinite(typed) ? Math.max(lo, Math.min(hi, typed)) : DEFAULTS[p];
    let off = n !== typed;
    if (size && $('lock').checked && aspect > 0) {
      const w0 = p === 'width' ? n : n / aspect, wLo = Math.max(lo, lo / aspect), wHi = Math.min(hi, hi / aspect);
      // a photo so narrow that no size has both sides within the limits is left to values()
      const w = wLo <= wHi ? Math.max(wLo, Math.min(wHi, w0)) : w0;
      if (Math.abs(w - w0) > 0.05) off = true;
      if (off) apply(p === 'width' ? { width: Math.round(w * 10) / 10, height: Math.round(w * aspect * 10) / 10 } : { height: Math.round(w * aspect * 10) / 10, width: Math.round(w * 10) / 10 });
    } else if (off) { const o = {}; o[p] = n; apply(o); if (size) syncAspect(); }
    const note = size ? $('sizeNote') : null;
    if (note) { note.hidden = !off; note.textContent = off ? t('size.limit', { a: com(lo), b: com(hi) }) : ''; }
    else if (off) el.title = t('size.limit.any', { a: com(lo), b: com(hi) });
    if (off) schedule();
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
    // after any change of a setting and once the saved settings are in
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
    // The wheel magnifies the preview where it has nothing else to do. Where the page itself scrolls (the narrow
    // layout, or a window so low that the stage scrolls) it keeps scrolling the page and magnifies only with Ctrl
    // held (a pinch on a touchpad arrives as a wheel with Ctrl as well); a short note over the preview says so.
    const pageScrolls = function () {
      const d = document.scrollingElement || document.documentElement, st = $('stage');
      return d.scrollHeight > d.clientHeight + 1 || st.scrollHeight > st.clientHeight + 1;
    };
    let noteTimer = 0;
    cv.addEventListener('wheel', function (e) {
      if (!e.ctrlKey && !e.metaKey && pageScrolls()) {
        const note = $('zoomNote');
        note.textContent = t('zoom.ctrl'); note.hidden = false;
        clearTimeout(noteTimer); noteTimer = setTimeout(function () { note.hidden = true; }, 1600);
        return;
      }
      e.preventDefault(); $('zoomNote').hidden = true;
      const box = cv.parentElement.getBoundingClientRect();
      zoomTo(vz * Math.exp(-e.deltaY * 0.0015), e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2);
    }, { passive: false });
  })();

  // ---------- Events ----------
  // Question marks fold their explanation open and closed
  // Sections that fold: closed when the page opens, a click on the heading opens or closes them
  document.querySelectorAll('section.fold').forEach(function (sec) {
    const h = sec.querySelector('h2'), b = h.querySelector('.foldbtn');
    const set = function (open) { sec.classList.toggle('closed', !open); b.setAttribute('aria-expanded', open ? 'true' : 'false'); };
    h.addEventListener('click', function (ev) {
      if (ev.target.closest('.q')) { if (sec.classList.contains('closed')) set(true); return; } // the explanation lies inside
      set(sec.classList.contains('closed'));
    });
  });
  document.querySelectorAll('.q').forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault();
      const tip = $(b.getAttribute('aria-controls')), open = tip.hidden;
      tip.hidden = !open; b.setAttribute('aria-expanded', String(open));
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
  let plateFixed = false; // the last plate was made with the start values of the set, not fitted photo by photo
  let plateRunning = null, plateResult = null; // plateResult: the finished plate, waiting to be downloaded
  function plateBack() { if (!plateKeep) return; apply(plateKeep); plateKeep = null; syncAspect(); plateDrop(false); plateView(false); }
  /**
   * In the narrow layout the preview and the facts sit above the side panel and the page scrolls. What `change`
   * shows or hides up there moves the panel; the page is scrolled along so `el` stays where it is in the window
   * (the tab or button just pressed stays under the finger). In the wide layout nothing moves.
   */
  function keepPlace(el, change) {
    const y = el.getBoundingClientRect().top;
    change();
    const dy = el.getBoundingClientRect().top - y;
    if (Math.abs(dy) > 1) window.scrollBy(0, dy);
  }
  /** free: the click came from the preview area itself, so the page stays where it is. */
  function plateView(on, free) {
    const set = function () { document.body.classList.toggle('plate-view', !!on); $('plateView').hidden = !on; };
    if (free) set(); else keepPlace($('panel'), set);
  }
  /** A change of any setting makes the finished plate stale: its preview goes, and it has to be created again. */
  function plateDrop(note) {
    if (!plateResult) return;
    plateResult = null; $('plateExport').disabled = true; plateView(false);
    if (note) $('plateMsg').textContent = t('plate.stale');
  }
  $('panel').addEventListener('input', function (ev) { if (!plateRunning) plateDrop(true); });
  $('plateViewClose').addEventListener('click', function () { plateView(false, true); });
  function plateSel() { return Array.prototype.slice.call(document.querySelectorAll('#plateList input:checked')).map(function (el) { return el.value; }); }
  function plateInfo(note) {
    const n = parseFloat($('plateN').value) === 2 ? 2 : 3, size = parseFloat($('plateSize').value) || 66, k = plateSel().length;
    document.querySelectorAll('#plateList label').forEach(function (l) { l.classList.toggle('on', l.querySelector('input').checked); });
    $('plateInfo').textContent = note || t('plate.info', { k: k, n: n * n, w: Math.round(n * size + (n - 1) * PLATE_GAP) });
  }
  // Photos of the user's own on the plate: id -> { name, img, file }. They are added to the list behind the test
  // photos and live in memory only. A test photo is cut to the square of its field; a photo of the user's own
  // goes on whole, in its own format, in the middle of its field (the long side is the photo size).
  const plateOwn = {};
  let plateOwnSeq = 0;
  const plateMax = function () { return parseFloat($('plateN').value) === 2 ? 4 : 9; };
  const plateName = function (id) { return plateOwn[id] ? plateOwn[id].name : t('plate.img.' + id); };
  function plateLabels() { document.querySelectorAll('#plateList label').forEach(function (l) { const name = plateName(l.querySelector('input').value); l.querySelector('span').textContent = name; l.querySelector('img').alt = name; l.title = name; }); }
  /** One photo in the list of the plate: a ticked box over a small picture. Returns the box. */
  function plateEntry(id, src) {
    const l = document.createElement('label'), c = document.createElement('input'), im = document.createElement('img'), sp = document.createElement('span');
    c.type = 'checkbox'; c.value = id; c.checked = true; c.autocomplete = 'off';
    im.src = src; im.loading = 'lazy';
    c.addEventListener('change', function () {
      const n = plateMax();
      if (c.checked && plateSel().length > n) { c.checked = false; plateInfo(t('plate.max', { n: n })); return; }
      plateInfo();
    });
    l.appendChild(c); l.appendChild(im); l.appendChild(sp); $('plateList').appendChild(l);
    return c;
  }
  PLATE_IDS.forEach(function (id) { plateEntry(id, 'img/test/' + id + '.jpg'); });
  $('plateN').addEventListener('input', function () {
    const two = parseFloat($('plateN').value) === 2, boxes = Array.prototype.slice.call(document.querySelectorAll('#plateList input'));
    let left = plateMax();
    $('plateSize').value = two ? 85 : 66;
    // the user's own photos first; then 2 × 2: the first four test photos (portrait, family, colorful, landscape), 3 × 3: all
    boxes.filter(function (c) { return plateOwn[c.value]; }).forEach(function (c) { c.checked = left > 0; if (c.checked) left--; });
    boxes.filter(function (c) { return !plateOwn[c.value]; }).forEach(function (c, i) { c.checked = i < left; });
    plateInfo();
  });
  $('plateAdd').addEventListener('click', function () { $('plateFile').value = ''; $('plateFile').click(); });
  $('plateFile').addEventListener('change', async function () {
    const files = Array.prototype.slice.call($('plateFile').files || []), max = plateMax();
    let added = 0, bad = 0, room = false, full = false;
    for (const f of files) {
      const url = URL.createObjectURL(f);
      let im = null;
      try { im = await plateImage(url); } catch (e) { im = null; }
      if (!im || !(im.naturalWidth > 0 && im.naturalHeight > 0)) { URL.revokeObjectURL(url); bad++; continue; }
      const id = 'own' + (++plateOwnSeq);
      plateOwn[id] = { name: String(f.name || '').replace(/\.[a-z0-9]+$/i, '').slice(0, 60) || id, img: im, file: f };
      const c = plateEntry(id, url); // the URL stays: the small picture in the list shows it
      // make room: test photos give way to the user's own, the last ticked one first
      const tests = Array.prototype.filter.call(document.querySelectorAll('#plateList input:checked'), function (x) { return !plateOwn[x.value]; });
      while (plateSel().length > max && tests.length) { tests.pop().checked = false; room = true; }
      if (plateSel().length > max) { c.checked = false; full = true; }
      added++;
    }
    plateLabels();
    $('plateOwnNote').hidden = !Object.keys(plateOwn).length;
    if (added) plateDrop(true);
    plateInfo();
    if (added || bad) $('plateInfo').textContent = ((added ? t('plate.own.added', { n: added }) : '') + (room ? t('plate.own.room') : '') + (full ? t('plate.own.full') : '') + (bad ? t('plate.own.bad', { n: bad }) : '')).trim() + ' ' + $('plateInfo').textContent;
  });
  $('plateSize').addEventListener('input', function () { plateInfo(); });
  plateLabels(); plateInfo();
  /** The photos come in a script of their own (data URLs), loaded on first use; see tools/make-testimages.js. */
  /** The cache stamp of this page ('?v=…', or '') for files loaded on demand: it is the one on the app.js script tag. */
  function stampQuery() {
    const cur = document.querySelector('script[src*="js/app.js"]'), q = cur ? (cur.getAttribute('src').split('?')[1] || '') : '';
    return q ? '?' + q : '';
  }
  /**
   * The version of the tool this page runs: the cache stamp on the app.js script tag ('' without one). It goes
   * into the diagnosis file, the settings file and the 3MF (js/threemf.js), so a file sent in says what wrote it.
   */
  function toolVersion() { const m = /[?&]v=([\w.-]{1,40})(?:&|$)/.exec(stampQuery()); return m ? m[1] : ''; }
  CL.VERSION = toolVersion();
  if ($('ver') && CL.VERSION) $('ver').textContent = 'v' + CL.VERSION;
  function plateImages() {
    if (CL.TEST_IMAGES) return Promise.resolve(CL.TEST_IMAGES);
    return new Promise(function (ok, fail) {
      const sc = document.createElement('script');
      sc.src = 'data/testimages.js' + stampQuery();
      sc.onload = function () { if (CL.TEST_IMAGES) ok(CL.TEST_IMAGES); else fail(new Error('no data')); };
      sc.onerror = function () { fail(new Error('load')); };
      document.head.appendChild(sc);
    });
  }
  function plateImage(url) { return new Promise(function (ok, fail) { const im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { fail(new Error('image')); }; im.src = url; }); }
  async function runPlate() {
    const btn = $('plateRun'), msg = $('plateMsg');
    if (plateRunning) { plateRunning.cancel = true; optAbort(); return; }
    const ids = plateSel(), n = parseFloat($('plateN').value) === 2 ? 2 : 3;
    const size = Math.max(30, Math.min(150, parseFloat($('plateSize').value) || 66));
    if (!ids.length) { msg.textContent = t('plate.none'); return; }
    const run = plateRunning = { cancel: false }, keep = read();
    // the plate has its own goal (color-accurate unless chosen otherwise); the goal of the first tab comes back with the next image
    apply({ goal: $('plateGoal').value });
    plateResult = null; $('plateExport').disabled = true; plateView(false);
    btn.textContent = t('plate.cancel');
    try {
      msg.textContent = t('plate.load');
      let imgs = {};
      const anyOwn = ids.some(function (id) { return plateOwn[id]; });
      if (ids.some(function (id) { return !plateOwn[id]; })) try { imgs = await plateImages(); } catch (e) { msg.textContent = t('plate.loadfail'); return; }
      const bySlot = {}, tiles = [], items = [], shots = [], rows = Math.ceil(ids.length / n); // rows in use; the first photo sits top left
      let wMm = 0, hMm = 0, hz = 0, hLayer = 0, zTop = 0, base = 0, first = 0, tris = 0;
      for (let i = 0; i < ids.length && !run.cancel; i++) {
        const id = ids[i], name = plateName(id), own = plateOwn[id];
        msg.textContent = t('plate.step', { i: i + 1, k: ids.length, name: name });
        const im = own ? own.img : await plateImage(imgs[id]);
        clearTimeout(autoTimer);
        while (optRun) { optAbort(true); await new Promise(function (r) { setTimeout(r, 100); }); }
        loadSeq++; // a photo still being decoded must not replace the plate's
        source = im; sourceBlob = own ? own.file : null; skinTest = false; imageSerial++; fitWanted = false; optUndo = null; fileName = own ? own.file.name || name : id + '.jpg'; fileError = false; fileNote = ''; showFileName();
        undoDrop('setMsg');
        $('format').value = '';
        // a photo of the user's own keeps its format: the long side is the photo size (no side below the 20 mm the size fields allow)
        const sw = im.naturalWidth || im.width, sh = im.naturalHeight || im.height, r1 = function (x) { return Math.max(20, Math.round(x * 10) / 10); };
        apply({ lock: false, width: own && sh > sw ? r1(size * sw / sh) : size, height: own && sw > sh ? r1(size * sh / sw) : size, rot: 0, offX: 0, offY: 0 });
        zoomReset(); syncAspect(); compute();
        // a set whose stacks come from its measured table (stack choice "pixel") is not fitted photo by photo:
        // the table decides, every photo gets the start values of the set
        const fixed = tableStart() || CL.tuningFor(kitSel.value).match === 'pixel' && (CL.KIT_START || {})[kitSel.value];
        plateFixed = !!fixed;
        if (fixed) { startOnly = false; applyStart(fixed); } else await optimise();
        if (run.cancel || !state) break;
        const g = state.g, col = i % n, row = (i / n) | 0, tw = g.X * g.res, th = g.Y * g.res;
        // the field: the photo itself on a plate of test photos (as before), the square of the photo size once a photo of the user's own is on it
        const fw = anyOwn ? size : tw, fh = anyOwn ? size : th;
        const dx = col * (fw + PLATE_GAP) + (fw - tw) / 2, dy = (rows - 1 - row) * (fh + PLATE_GAP) + (fh - th) / 2;
        // every photo is an object of its own in the file, so the slicer can leave one out or cancel it during the print
        const tile = { name: (i + 1) + ' ' + name, zFlat: state.zFlat, parts: [] }; tiles.push(tile);
        parts().forEach(function (p) {
          const a = p.tris;
          if (!a.length) return;
          for (let q = 0; q < a.length; q += 3) { a[q] += dx; a[q + 1] += dy; }
          if (!bySlot[p.fil.slot]) bySlot[p.fil.slot] = { fil: p.fil };
          tile.parts.push({ fil: p.fil, tris: a }); tris += a.length / 9;
        });
        CL.check3mf(tris); // too large already: say so now, not after the remaining photos
        // the backlit preview of this photo, for the overview of the whole plate
        const cv = document.createElement('canvas'), sim = state.sol.show || state.sol.sim; cv.width = g.iw; cv.height = g.ih;
        const cx = cv.getContext('2d'), id8 = cx.createImageData(g.iw, g.ih);
        for (let q = 0, o = 0; q < g.iw * g.ih; q++, o += 4) { for (let c = 0; c < 3; c++) id8.data[o + c] = Math.round(CL.linToSrgb(Math.max(0, Math.min(1, sim[q * 3 + c]))) * 255); id8.data[o + 3] = 255; }
        cx.putImageData(id8, 0, 0);
        shots.push({ cv: cv, col: col, row: row, name: name });
        items.push(t('plate.item', { name: name, z: state.sol.zoneLayers, t: com(Math.round((state.zFlat + g.tmax) * 100) / 100) }));
        wMm = Math.max(wMm, col * (fw + PLATE_GAP) + fw); hMm = Math.max(hMm, (rows - 1) * (fh + PLATE_GAP) + fh);
        hLayer = g.h; hz = g.hz; base = g.base; first = state.v.first; zTop = Math.max(zTop, state.zFlat);
        await new Promise(function (r) { setTimeout(r, 30); });
      }
      if (run.cancel || !items.length) { msg.textContent = t('plate.stopped'); return; }
      msg.textContent = t('exp.mesh');
      await new Promise(function (r) { setTimeout(r, 30); });
      const list = Object.keys(bySlot).map(function (k) { return bySlot[k]; }).sort(function (a, b) { return a.fil.slot - b.fil.slot; });
      const pl = [];
      tiles.forEach(function (tl, ti) { tl.parts.forEach(function (p) { pl.push({ name: p.fil.name, hex: p.fil.hex, tris: p.tris, slot: p.fil.slot, group: ti, groupName: tl.name }); }); });
      const stem = 'lithochroma_' + (anyOwn ? 'plate_' : 'testplate_') + n + 'x' + n;
      const r2 = !!read().relief2 && hLayer < RELIEF2 - 0.01;
      const fine = hz < hLayer || r2 ? CL.ranges3mf(tiles.map(function (tl) { return (hz < hLayer ? [{ min: base, max: tl.zFlat, layer: hz }] : []).concat(r2 ? [{ min: tl.zFlat, max: tl.zFlat + 5, layer: RELIEF2 }] : []); })) : null;
      const settings = Object.assign({ layer_height: Math.round(hLayer * 1000) / 1000 }, SLICER_PRESET);
      // overview: all photos side by side as they will lie on the plate
      let tile = 0;
      shots.forEach(function (sh) { tile = Math.max(tile, sh.cv.width, sh.cv.height); }); // the long side of a photo fills its field
      const gapPx = Math.max(2, Math.round(tile * PLATE_GAP / size));
      const pc = $('plateCanvas'), colsUsed = Math.min(n, ids.length);
      pc.width = colsUsed * tile + (colsUsed - 1) * gapPx; pc.height = rows * tile + (rows - 1) * gapPx;
      const px = pc.getContext('2d'); px.clearRect(0, 0, pc.width, pc.height);
      shots.forEach(function (sh) {
        const k = tile / Math.max(sh.cv.width, sh.cv.height), dw = sh.cv.width * k, dh = sh.cv.height * k;
        px.drawImage(sh.cv, sh.col * (tile + gapPx) + (tile - dw) / 2, sh.row * (tile + gapPx) + (tile - dh) / 2, dw, dh);
      });
      plateResult = { pl: pl, stem: stem, settings: settings, fine: fine, sections: slicerSections({ first: first, layer: hLayer, slots: list, is3mf: true,
        range: hz < hLayer ? t('dlg.range.v', { a: com(base), b: com(zTop), h: com(hz) }) : '' }) };
      $('plateViewNote').textContent = t(plateFixed ? 'plate.view.note.fixed' : 'plate.view.note');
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
      if (!plateKeep) plateKeep = { lock: keep.lock, width: keep.width, height: keep.height, goal: keep.goal };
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
      let ptris = 0;
      r.pl.forEach(function (p) { ptris += p.tris.length / 9; });
      download(await CL.zipPack(files, packTick(msg, 'exp.pack', ptris * 67)), r.stem + '.3mf', 'model/3mf');
      msg.textContent = t('plate.saved', { name: r.stem + '.3mf' });
      showSlicer(r.sections, r.stem);
    } catch (e) { msg.textContent = exportFail(e, true); }
    btn.disabled = !plateResult;
    focusBack(btn);
  });

  /** Calibration tab: the filament set in use (a second list that follows the one on the first tab) and its filaments. */
  function calFilaments() {
    const sel = $('calKit'), box = $('calFils'), v = values();
    sel.textContent = '';
    Array.prototype.forEach.call(kitSel.options, function (o) { const c = document.createElement('option'); c.value = o.value; c.textContent = o.textContent; c.disabled = !!o.disabled; sel.appendChild(c); });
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
    keepPlace(document.querySelector('.tabs'), function () {
      document.body.classList.toggle('tab-cal', name === 'cal');
      document.body.classList.toggle('tab-res', name === 'res');
      if (name === 'res') resShow();
      if (name === 'cal') { $('skinLvlCal').value = $('skin_lvl').value; calFilaments(); plateView(!!plateResult); } else plateView(false);
    });
    document.querySelectorAll('.tabs button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tab === name)); });
  }
  document.querySelectorAll('.tabs button').forEach(function (b) { b.addEventListener('click', function () { showTab(b.dataset.tab); }); });
  // ---------- Results tab: photos of test prints per filament set ----------
  // The list of photos (data/results.js, written by tools/make-results.js) is loaded when the tab is first opened.
  const RES_IDS = ['portrait-light', 'portrait-dark', 'family', 'lake', 'sunset', 'kingfisher', 'city-night', 'macaws', 'pets'];
  let resLoad = null;
  let resLamp = 0; // color temperature (K) chosen for the print photos; one choice for all sets
  /** The lamp a print photo was taken with, from its name (reference-4100k.jpg -> 4100), 0 if it names none. */
  function resKelvin(file) { const m = /(\d{4,5})\s*k(?![a-z0-9])/i.exec(file); return m ? +m[1] : 0; }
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
    const out = { ref: [], photos: [], plate: [], cal: [], more: [] };
    files.forEach(function (f) {
      const n = f.toLowerCase(), id = RES_IDS.filter(function (x) { return n.indexOf(x) === 0; })[0];
      if (/^(reference|referenz)/.test(n)) out.ref.push({ file: f });
      else if (id) out.photos.push({ file: f, id: id });
      else if (/^(plate|platte)/.test(n)) out.plate.push({ file: f });
      else if (/^(cal|kal)/.test(n)) out.cal.push({ file: f });
      else out.more.push({ file: f });
    });
    out.photos.sort(function (a, b) { return RES_IDS.indexOf(a.id) - RES_IDS.indexOf(b.id) || (a.file < b.file ? -1 : 1); });
    return out;
  }
  // A photo of the tab opens large on the page; a click or Esc closes it. Without the dialog the link opens the file.
  $('results').addEventListener('click', function (ev) {
    const a = ev.target && ev.target.closest ? ev.target.closest('figure a') : null, dlg = $('zoomDlg');
    if (!a || !dlg || !dlg.showModal || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault();
    const img = $('zoomImg'), small = a.querySelector('img:last-of-type');
    img.src = a.getAttribute('href'); img.alt = small ? small.alt : '';
    dlg.showModal();
  });
  if ($('zoomDlg')) $('zoomDlg').addEventListener('click', function () { $('zoomDlg').close(); });
  function resDraw(lib) {
    // sets that can be used come first, the others follow folded up
    const all = Object.keys(CL.FILAMENT_KITS).filter(function (k) { return k !== 'generic'; }).sort(kitSort), soon = all.filter(function (k) { return !kitReady(k); });
    const kits = all.filter(kitReady).concat(soon);
    const url = function (k, f) { return 'img/results/' + encodeURIComponent(k) + '/' + encodeURIComponent(f); };
    const fig = function (k, p, cap) {
      const u = esc(url(k, p.file)), img = '<img src="' + u + '" alt="' + esc(cap) + '" loading="lazy">';
      const body = p.id ? '<div class="duo"><img src="img/test/' + p.id + '.jpg" alt="" loading="lazy">' + img + '</div>' : img;
      return '<figure><a href="' + u + '" target="_blank" rel="noopener">' + body + '</a><figcaption>' + esc(cap) + '</figcaption></figure>';
    };
    const block = function (k, head, list, wide, cap) {
      return list.length ? '<h3>' + esc(head) + '</h3><div class="resgrid' + (wide === true ? ' wide' : wide ? ' ' + wide : '') + '">' + list.map(function (p) { return fig(k, p, cap(p)); }).join('') + '</div>' : '';
    };
    // caption of a photo without a test picture of its own: the measuring cards by name, any other from its file name
    const plain = function (p) {
      const n = p.file.replace(/\.[a-z]+$/i, ''), card = /^calibration-measuring-card-(\d+)$/i.exec(n);
      if (card) return t('res.card', { n: card[1] });
      const words = n.replace(/^calibration\b/i, t('res.cal')).replace(/[-_]+/g, ' ').trim();
      return words.charAt(0).toUpperCase() + words.slice(1);
    };
    // A plate photo whose name lists its test pictures (plate-macaws-lake-family-pets.jpg, row by row) is
    // shown next to those originals, laid out the same way.
    const plateIds = function (file) {
      const n = file.toLowerCase().replace(/\.[a-z]+$/, ''), hits = [];
      RES_IDS.forEach(function (id) { const at = n.search(new RegExp('(^|[-_ ])' + id + '($|[-_ ])')); if (at >= 0) hits.push({ id: id, at: at }); });
      return hits.sort(function (a, b) { return a.at - b.at; }).map(function (h) { return h.id; });
    };
    // The print's place in a pair: several photos of it (one per lamp) share the place, buttons switch between them.
    const printFig = function (k, list) {
      const opts = list.map(function (p) { return { file: p.file, k: resKelvin(p.file) }; }).sort(function (x, y) { return (x.k || 1e9) - (y.k || 1e9) || (x.file < y.file ? -1 : 1); });
      let nr = 0, cur = opts[0];
      opts.forEach(function (o) {
        o.label = o.k ? o.k + ' K' : t('res.shot', { n: ++nr });
        if (o.k && (!cur.k || Math.abs(o.k - (resLamp || 4000)) < Math.abs(cur.k - (resLamp || 4000)))) cur = o;
      });
      if (!cur) return '';
      const u = esc(url(k, cur.file));
      const lamps = opts.length > 1 ? '<div class="lamps" role="group" aria-label="' + esc(t('res.lamp')) + '"><span>' + esc(t('res.lamp')) + '</span>' + opts.map(function (o) {
        return '<button type="button" data-file="' + esc(url(k, o.file)) + '" data-k="' + o.k + '" aria-pressed="' + (o === cur) + '">' + esc(o.label) + '</button>';
      }).join('') + '</div>' : '';
      return '<figure><a href="' + u + '" target="_blank" rel="noopener"><img src="' + u + '" alt="' + esc(t('res.print')) + '" loading="lazy"></a><figcaption>' + esc(t('res.print')) + '</figcaption>' + lamps + '</figure>';
    };
    const plates = function (k, list) {
      const withIds = list.map(function (p) { return { p: p, ids: plateIds(p.file) }; });
      const pairs = withIds.filter(function (x) { return x.ids.length > 1; }), rest = withIds.filter(function (x) { return x.ids.length <= 1; }).map(function (x) { return x.p; });
      // photos of the same plate (same pictures, one per lamp) share one pair
      const groups = [];
      pairs.forEach(function (x) { const key = x.ids.join('-'); let g = groups.filter(function (y) { return y.key === key; })[0]; if (!g) groups.push(g = { key: key, ids: x.ids, list: [] }); g.list.push(x.p); });
      const html = groups.map(function (x) {
        const cols = Math.ceil(Math.sqrt(x.ids.length));
        return '<div class="refpair"><figure><div class="plateorig n' + cols + '">' + x.ids.map(function (id) { return '<img src="img/test/' + id + '.jpg" alt="' + esc(t('plate.img.' + id)) + '" loading="lazy">'; }).join('') + '</div><figcaption>' + esc(t('view.orig')) + '</figcaption></figure>' + printFig(k, x.list) + '</div>';
      }).join('');
      return (pairs.length ? '<h3>' + esc(t('res.plate')) + '</h3>' + html : '') + (rest.length ? (pairs.length ? '<div class="resgrid wide">' + rest.map(function (p) { return fig(k, p, plain(p)); }).join('') + '</div>' : block(k, t('res.plate'), rest, true, plain)) : '');
    };
    // Every set opens with the reference photo: the original on the left, the print of this set on the right
    // (or an empty place for it), so a set can always be judged against the same picture.
    const REF = 'img/reference/kingfisher-scene.jpg';
    const pair = function (k, list) {
      const orig = '<figure><a href="' + REF + '" target="_blank" rel="noopener"><img src="' + REF + '" alt="" loading="lazy"></a><figcaption>' + esc(t('view.orig')) + '</figcaption></figure>';
      if (!list.length) return ''; // no print photo of this set: no pair with an empty half
      const cur = list.length, print = printFig(k, list) || '<figure><div class="refnone">' + esc(t('res.ref.none')) + '</div><figcaption>' + esc(t('res.print')) + '</figcaption></figure>';
      return '<h3>' + esc(t('res.ref')) + '</h3><div class="refpair">' + orig + print + '</div>' + (cur ? '<p class="resnone refnote">' + esc(t('res.ref.note')) + '</p>' : '');
    };
    const open = $('resLater') && $('resLater').open; // a redraw (language) leaves the folded part as it is
    const article = function (k) {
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
      const use = list('res.good.' + k, 'good', 'res.good') + list('res.ok.' + k, 'ok', 'res.ok') + list('res.bad.' + k, 'bad', 'res.bad');
      return '<article id="res_' + esc(k) + '"><header><h2>' + esc(CL.FILAMENT_KITS[k]) + (kitReady(k) ? '' : ' <small class="soon">' + esc(t('res.soon')) + '</small>') + '</h2>' + ((CL.FILAMENT_LINKS || {})[k] ? '<p class="resbuy"><a href="' + esc(CL.FILAMENT_LINKS[k]) + '" target="_blank" rel="sponsored noopener">' + esc(t('kit.buy')) + '</a> ' + esc(t('kit.ad')) + '</p>' : '') + '</header>' +
        '<div class="rescols"><div>' + (use || '<p class="resnone">' + esc(t('res.nouse')) + '</p>') + '</div><div>' + table + '</div></div>' +
        pair(k, s.ref) + block(k, t('res.photos'), s.photos, false, function (p) { return t('plate.img.' + p.id); }) + plates(k, s.plate) +
          // the nozzle of the prints; the note of the reference photo names it already
          (!s.ref.length && s.photos.length + s.plate.length ? '<p class="resnone">' + esc(t('res.nozzle')) + '</p>' : '') +
          block(k, t('res.cal'), s.cal, 'thumbs', plain) + block(k, t('res.more'), s.more, false, plain) + '</article>';
    };
    $('results').innerHTML = all.filter(kitReady).map(article).join('') +
      (soon.length ? '<details id="resLater"' + (open || soon.length === all.length ? ' open' : '') + '><summary>' + esc(t('res.later', { n: soon.length })) + '</summary>' + soon.map(article).join('') + '</details>' : '');
    $('resNav').innerHTML = kits.map(function (k) { return '<button type="button" data-kit="' + esc(k) + '">' + esc(CL.FILAMENT_KITS[k]) + ' <small>· ' + esc(kitReady(k) ? t('res.count', { n: (lib[k] || []).length }) : t('res.soon')) + '</small></button>'; }).join('');
  }
  /**
   * What each set's statements (res.good.<set> / res.ok.<set> / res.bad.<set>: good, suited, less suited; split at |) say about a kind of picture or a wish:
   * [list, number of the statement, weight]. The helper only ever quotes these statements; it has no texts of its own.
   */
  CL.RES_FIT = {
    'esun-pla-plus-cmyk': { green: ['good', 0, 2], color: ['good', 1, 1], contrast: ['good', 2, 1], gray: ['ok', 0, 1], fast: ['ok', 1, 1], face: ['bad', 0, 2], soft: ['bad', 1, 2], fur: ['bad', 2, 1] },
    'snapmaker-snapspeed-pla-cmyk': { warm: ['good', 0, 2], color: ['good', 1, 1], green: ['good', 2, 1], fur: ['good', 3, 1], contrast: ['good', 4, 1], fast: ['ok', 0, 1], face: ['bad', 0, 1], lamp: ['bad', 1, 2], soft: ['bad', 2, 1] },
    'sunlu-pla-plus-cmyk': { color: ['good', 0, 1], contrast: ['good', 1, 1], gray: ['ok', 0, 1], green: ['bad', 0, 2], face: ['bad', 1, 2], soft: ['bad', 2, 2], fur: ['bad', 3, 1], lamp: ['bad', 4, 2] },
    'bavaria-pla-cmyk-lithophane': { color: ['good', 0, 2], green: ['good', 1, 1], fur: ['good', 2, 1], contrast: ['good', 3, 1], soft: ['good', 4, 1], face: ['ok', 0, 1], fast: ['bad', 0, 2], gray: ['bad', 1, 1] },
    'bambu-pla-basic-cmyk': { color: ['good', 0, 2], green: ['good', 1, 1], contrast: ['good', 2, 1], lamp: ['good', 3, 1], fast: ['ok', 0, 1], face: ['bad', 0, 2], fur: ['bad', 1, 1], soft: ['bad', 2, 1], gray: ['bad', 3, 1] }
  };
  /** Only sets with a color table and a photo of their test plate are suggested: their statements come from the cards and that plate. */
  const kitTested = function (k) { return kitReady(k) && ((CL.RESULTS || {})[k] || []).some(function (f) { return /^plate/i.test(f); }); };
  /** The sets that fit a kind of picture and a wish, best first: [{ kit, score, lines: [{ good, text }] }]. The picture counts double. */
  function resFit(what, wish) {
    return Object.keys(CL.RES_FIT).filter(function (k) { return CL.FILAMENT_KITS[k] && kitTested(k); }).map(function (k, i) {
      let score = 0; const lines = [];
      [[what, 2], [wish, 1]].forEach(function (c) {
        const f = c[0] && CL.RES_FIT[k][c[0]];
        if (!f) return;
        const text = (t('res.' + f[0] + '.' + k).split('|')[f[1]] || '').trim();
        score += (f[0] === 'good' ? 1 : f[0] === 'ok' ? 0.5 : -1) * f[2] * c[1];
        if (text && !lines.some(function (l) { return l.text === text; })) lines.push({ tier: f[0], text: text });
      });
      return { kit: k, score: score, lines: lines, at: i };
    }).sort(function (a, b) { return b.score - a.score || a.at - b.at; });
  }
  function resHelp() {
    const what = $('helpWhat').value, wish = $('helpWish').value, out = $('helpOut');
    if (!what && !wish) { out.textContent = ''; return; }
    // The sets that fit or, if none does, every one that has something to say about the choice, with what it is
    // weak at. Only a set that fits has a shop link.
    const list = resFit(what, wish), good = list.filter(function (f) { return f.score > 0; }), now = good.filter(function (f) { return kitReady(f.kit); });
    const use = (now.length ? now : list.filter(function (f) { return kitReady(f.kit) && f.lines.length; })).slice(0, 2);
    const fit = use;
    out.innerHTML = fit.length ? fit.map(function (f, i) {
      const head = !kitReady(f.kit) ? 'help.fits' : f.score <= 0 ? 'help.ready' : !f.lines.some(function (l) { return l.tier === 'good'; }) ? 'help.okay' : i ? 'help.also' : 'help.pick';
      return '<div class="helpkit' + (head === 'help.pick' ? ' first' : '') + '"><small>' + esc(t(head)) + '</small><b>' + esc(CL.FILAMENT_KITS[f.kit]) + '</b>' + (kitReady(f.kit) ? '' : ' <small class="soon">' + esc(t('res.soon')) + '</small>') + '<ul>' +
        f.lines.map(function (l) { return '<li class="' + l.tier + '">' + esc(l.text) + '</li>'; }).join('') + '</ul>' +
        '<button type="button" class="link" data-kit="' + esc(f.kit) + '">' + esc(t('help.show')) + '</button>' +
        // the shop link of the set, marked as what it is; it has no part in which set is suggested
        (kitReady(f.kit) && f.score > 0 && (CL.FILAMENT_LINKS || {})[f.kit] ? '<p class="helpbuy"><a href="' + esc(CL.FILAMENT_LINKS[f.kit]) + '" target="_blank" rel="sponsored noopener">' + esc(t('kit.buy')) + '</a> ' + esc(t('kit.ad')) + '</p>' : '') + '</div>';
    }).join('') : '<p class="resnone">' + esc(t('help.nomatch')) + '</p>';
  }
  ['helpWhat', 'helpWish'].forEach(function (id) { $(id).addEventListener('change', resHelp); });
  /** Scrolls to the set of a button; a set in the folded part is opened first. */
  function resJump(ev) {
    const b = ev.target.closest('button[data-kit]'), el = b && document.getElementById('res_' + b.dataset.kit);
    if (!el) return;
    if ($('resLater') && $('resLater').contains(el)) $('resLater').open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('helpOut').addEventListener('click', resJump);
  function resShow() {
    resList().then(function (lib) { resDraw(lib); resHelp(); }, function () { $('results').innerHTML = '<p class="resnone">' + esc(t('res.fail')) + '</p>'; $('resNav').textContent = ''; });
  }
  // a lamp button swaps the print photo; a color temperature applies to every set that has a photo with it
  $('results').addEventListener('click', function (ev) {
    const b = ev.target.closest('.lamps button');
    if (!b) return;
    const pick = function (btn) {
      const fig = btn.closest('figure');
      fig.querySelector('img').setAttribute('src', btn.dataset.file); fig.querySelector('a').setAttribute('href', btn.dataset.file);
      fig.querySelectorAll('.lamps button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === btn)); });
    };
    pick(b);
    // the same lamp for every set: each other set switches to its photo nearest to that color temperature
    if (+b.dataset.k) {
      resLamp = +b.dataset.k;
      $('results').querySelectorAll('.lamps').forEach(function (grp) {
        if (grp.contains(b)) return;
        let best = null;
        grp.querySelectorAll('button').forEach(function (x) { if (+x.dataset.k && (!best || Math.abs(+x.dataset.k - resLamp) < Math.abs(+best.dataset.k - resLamp))) best = x; });
        if (best) pick(best);
      });
    }
  });
  $('resNav').addEventListener('click', resJump);
  // The test card is an image like any other, but the user stays on this tab: the preview shows the card,
  // and the button below the level exports it (the same export as on the first tab).
  $('skinTest').addEventListener('click', function () { loadSkinTest(); plateView(false); });
  $('skinExport').addEventListener('click', function () { runExport('3mf', { msg: $('skinMsg'), stem: 'lithochroma_portrait_test_card' }); });
  // the level read off the card: the same setting as on the first tab, shown here too
  $('skinLvlCal').addEventListener('input', function () { $('skin_lvl').value = $('skinLvlCal').value; $('skin_lvl').dispatchEvent(new Event('input', { bubbles: true })); });
  $('skin_lvl').addEventListener('input', function () { $('skinLvlCal').value = $('skin_lvl').value; });
  // another stack choice brings its own layers
  $('stack_src').addEventListener('change', function () { fitWanted = false; const st = startValues(); if (st) applyStart(st); });
  const drop = $('drop');
  $('emptyPick').addEventListener('click', function () { $('file').click(); });
  $('emptyExample').addEventListener('click', loadExample);
  ['dragenter', 'dragover'].forEach(function (type) { document.addEventListener(type, function (e) { e.preventDefault(); drop.classList.add('over'); $('empty').classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (type) { document.addEventListener(type, function (e) { e.preventDefault(); drop.classList.remove('over'); $('empty').classList.remove('over'); }); });
  // A drag that started inside this page (a link, marked text) is not a picture being brought in
  let dragInside = false;
  document.addEventListener('dragstart', function () { dragInside = true; });
  document.addEventListener('dragend', function () { dragInside = false; });
  document.addEventListener('drop', function (e) {
    const fs = (e.dataTransfer && e.dataTransfer.files) || [];
    // a picture dragged over from another web page or program may arrive without a file: say so instead of doing nothing
    if (fs.length) setFile(fs[0]); else if (!dragInside) fileFail('file.err.nofile');
    dragInside = false;
  });
  document.addEventListener('paste', function (e) {
    const fs = (e.clipboardData && e.clipboardData.files) || [];
    const f = Array.prototype.find.call(fs, function (x) { return /^image\//.test(x.type); }) || fs[0];
    if (f) setFile(f);
  });
  document.querySelectorAll('#views button').forEach(function (b) {
    b.addEventListener('click', function () {
      view = b.dataset.view;
      $('splitRow').hidden = view !== 'compare';
      $('missNote').hidden = view !== 'miss';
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
  // The view on show as a picture. The canvas has one pixel per relief pixel (about 500 across at 100 mm), so
  // it is enlarged by a whole factor to about 1600 pixels or more on the long side. The magnifier is not part
  // of it; in the compare view the dividing line is.
  const SHOT_NAMES = { sim: 'preview', orig: 'original', compare: 'compare', unlit: 'without_light', miss: 'deviation' };
  $('shotBtn').addEventListener('click', function () {
    settle(); // a change still waiting to be computed belongs into the picture
    if (!state) return;
    const cv = $('view'), g = state.g, k = Math.max(1, Math.min(4, Math.ceil(1600 / Math.max(cv.width, cv.height)))), out = document.createElement('canvas');
    const name = 'lithochroma_' + (SHOT_NAMES[view] || view) + '_' + Math.round(g.X * g.res) + 'x' + Math.round(g.Y * g.res) + 'mm.png';
    try {
      out.width = cv.width * k; out.height = cv.height * k;
      const x = out.getContext('2d');
      x.imageSmoothingEnabled = cv.style.imageRendering !== 'pixelated'; x.imageSmoothingQuality = 'high';
      x.drawImage(cv, 0, 0, out.width, out.height);
      out.toBlob(function (b) {
        if (!b) { $('debugMsg').textContent = t('shot.fail'); return; }
        download([b], name, 'image/png');
        $('debugMsg').textContent = t('shot.done', { name: name, w: out.width, h: out.height });
      }, 'image/png');
    } catch (e) { $('debugMsg').textContent = t('shot.fail'); }
  });
  $('exportX').addEventListener('click', function () { runExport('x'); });
  $('exportStack').addEventListener('click', function () { runExport('stack'); });
  /**
   * Stack card as the filament values predict it: the 64 fields in the colors the current set should give
   * them, lit from behind. Drawn when the box is opened and whenever the set changes while it is open.
   */
  /** 'mset' (0.1 mm color layers) or 'msetf' (0.05 mm, for the 0.2 mm nozzle) while a measuring set is chosen in the list, else ''. */
  function stackKind() { const mv = String($('stackMax').value || ''); return mv.charAt(0) === 'm' ? mv : ''; }
  /** The card chosen in the box: measuring card, or stack card in the chosen order (the preview always shows one order). */
  function stackCardNow(preview) {
    const kind = stackKind(); if (kind) return CL.measureCard(true, 0, false, 0, kind === 'msetf' ? 1 : 0);
    const n = parseInt($('stackMax').value, 10);
    return !preview && $('stackOrder').value === 'all' ? CL.stackCardAll(n) : preview ? CL.stackCard(n) : CL.stackCard(n, $('stackOrder').value);
  }
  function stackDraw() {
    const cv = $('stackView'); if (!cv || !$('cal_stack').open) return;
    const v = read(), card = stackCardNow(true), k = Math.max(4, Math.round(760 / (card.X * card.res))), ctx = cv.getContext('2d');
    cv.width = Math.round(card.X * card.res * k); cv.height = Math.round(card.Y * card.res * k);
    const ab = CARD_ROLES.map(function (n) { return CL.absorbOf(fil(v, n), v.tau / 100, v.power); });
    const T = filaments(v, 3).carrier.stacks; // a set with measured stacks: the card as it was measured
    const px = function (n, white) {
      white = white || card.white;
      const look = T ? CL.stackLook(T, n[0], n[1], n[2], card.h) : null;
      const c = [0, 1, 2].map(function (ch) {
        if (look) return Math.round(CL.linToSrgb(Math.exp(-ab[0][ch] * white) * look[ch]) * 255);
        let d = ab[0][ch] * (white - card.h * (n[0] + n[1] + n[2]));
        for (let f = 0; f < 3; f++) d += card.h * n[f] * ab[f + 1][ch];
        return Math.round(CL.linToSrgb(Math.exp(-d)) * 255);
      });
      return c;
    };
    const css = function (c) { return 'rgb(' + c.join(',') + ')'; };
    ctx.fillStyle = css(px([0, 0, 0])); ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.font = '600 ' + Math.round(card.fields[0].w * 0.3 * k) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    card.fields.forEach(function (f) {
      const c = px(f.n, f.white), plain = f.kind === 'white' || f.kind === 'ref';
      ctx.fillStyle = css(c); ctx.fillRect(f.x * k, f.y * k, f.w * k, f.h * k);
      ctx.fillStyle = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 130 ? '#fff' : '#222';
      // a white field carries its thickness in mm, every other field its stack
      ctx.fillText(plain ? f.white.toLocaleString(CL.locale()) : f.n.join('/'), (f.x + f.w / 2) * k, (f.y + f.h / 2) * k);
    });
    (card.marks || []).concat(card.ids || []).forEach(function (m) { ctx.fillStyle = css(px(card.dark || [3, 2, 2], card.white + 1.2)); ctx.fillRect(m.x * k, m.y * k, m.w * k, m.h * k); });
  }
  $('cal_stack').addEventListener('toggle', stackDraw);
  /** The list "Fields" names the size of the card that will be printed: with all six orders the six-fold card. */
  function stackSizes() {
    const all = $('stackOrder').value === 'all', kind = stackKind();
    // the measuring card has one order only: cyan, magenta, yellow
    $('stackOrderRow').hidden = !!kind; $('stackRead').hidden = !!kind; $('stackReadM').hidden = kind !== 'mset'; $('stackReadSet').hidden = !kind;
    Array.prototype.forEach.call($('stackMax').options, function (o) {
      if (String(o.value).charAt(0) === 'm') return;
      const big = parseInt(o.value, 10) > 3, key = 'stack.' + (all && !big ? 'all' : 'max') + o.value;
      o.disabled = all && big;
      o.setAttribute('data-i18n', key); o.textContent = t(key);
    });
  }
  $('stackMax').addEventListener('change', function () { if (stackKind()) $('stackOrder').value = 'cmy'; stackSizes(); stackDraw(); });
  stackSizes();
  // all six orders on one card: with more than 64 fields each it outgrows the print bed
  $('stackOrder').addEventListener('change', function () { if ($('stackOrder').value === 'all' && parseInt($('stackMax').value, 10) > 3) { $('stackMax').value = '3'; stackDraw(); } stackSizes(); });
  kitSel.addEventListener('input', function () { fitWanted = false; optUndo = null; setTimeout(stackDraw, 0); });
  $('cardOld').addEventListener('click', function () { cardStart(false); });
  $('xSkinSet').addEventListener('click', function () {
    const lvl = $('xSkinSet').dataset.lvl;
    if (!lvl) return;
    $('skin_lvl').value = lvl; $('skin_lvl').dispatchEvent(new Event('input', { bubbles: true }));
    xStatus();
  });
  $('skin_lvl').addEventListener('input', function () { xStatus(); });
  $('xSave').addEventListener('click', function () { if (xLib[setKey(values())]) $('xMsg').textContent = t('x.saved', { name: settingsWrite('colorcard') }); });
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
  $('cardClear').addEventListener('click', function () {
    const v = read(), key = setKey(v), rec = xLib[key], cal = {};
    CARD_ROLES.forEach(function (r) { const a = cardAbs(v, r); if (a) cal[cardSig(v, r)] = a.slice(); });
    cw = null; delete xLib[key]; xSave(); cardChanged({}, CARD_ROLES.map(function (r) { return cardSig(v, r); })); cardStatus(); schedule();
    // the measured values and the stored reading of the card, under the filaments they were measured for
    undoOffer('cardUndo', function () { return t('card.cleared'); }, function () {
      if (rec) { xLib[key] = rec; xSave(); }
      cardChanged(cal, []); cardStatus(); schedule();
    });
  });
  $('cardCopy').addEventListener('click', function () {
    const text = cardEntries(), out = $('cardCopyOut'), msg = $('cardCopyMsg');
    // the lines are shown as well: the user sees what was copied, and can copy them by hand where the browser refuses
    out.value = text; out.hidden = false;
    const done = function (ok) { msg.textContent = t(ok ? 'card.copy.done' : 'card.copy.manual'); };
    const byHand = function () { let ok = false; try { out.focus(); out.select(); ok = document.execCommand('copy'); } catch (e) { ok = false; } done(ok); };
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, byHand);
    else byHand();
  });
  ['td_from', 'td_to', 'td_step'].forEach(function (id) { $(id).addEventListener('input', tdInfo); });
  $('nozzle').addEventListener('input', function () { if (document.body.classList.contains('pro')) apply({ cell: Math.round(parseFloat($('nozzle').value) * 10) / 10 }); });
  // ---------- Settings as a file ----------
  // Everything set in the panel plus what the color card measured for the four filaments in use, so a profile
  // per filament set can be kept and moved to another browser. Not the image, and not what belongs to it
  // (rotation, position inside a fixed format, the result of the optimization). The magnifier is no setting at all.
  const SET_SKIP = ['rot', 'offX', 'offY', 'auto_zone', 'auto_range'];
  /**
   * The settings file as an object. rec, fit: a reading of the expert card that is not applied (yet) and what
   * CL.expertFit made of it; the file then holds its absorptions as the color card's values, so loading the
   * file applies that reading. Without them: the values in use and the stored reading, if there is one.
   */
  function settingsFile(rec, fit) {
    const v = read(), keep = {}, cal = {};
    Object.keys(v).forEach(function (k) { if (SET_SKIP.indexOf(k) < 0) keep[k] = v[k]; });
    CARD_ROLES.forEach(function (r) { const a = fit ? fit.abs[r].map(function (x) { return Math.round(x * 1e4) / 1e4; }) : cardAbs(v, r); if (a) cal[cardSig(v, r)] = a; });
    // model: version of the model's starting values the settings were made with (as in the stored settings, see load())
    const out = { app: 'LithoChroma', kind: 'settings', version: 1, model: MODEL, toolVersion: CL.VERSION, saved: new Date().toISOString(), settings: keep, calibration: cal }, x = rec || xLib[setKey(v)];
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
    const before = settingsSnap();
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
    optForget(); // the file replaces the settings, the result of the optimization included
    apply(checkDb(Object.assign({}, cur, take, { auto_zone: 0, auto_range: 0 })));
    // The format on screen belongs to the open photo, the file was saved with another one: the width of the
    // file is taken, the height follows in the ratio shown so far, so the photo is not cropped anew. A fixed
    // format in the file, or a free size with the aspect lock off, is a setting and is taken as it is.
    if (source && $('lock').checked && cur.width > 0 && cur.height > 0) {
      syncFormat();
      if (!$('format').value) apply({ height: Math.round(numOf('width') * cur.height / cur.width * 10) / 10 });
    }
    // for "Undo": what the file's measurements replace, and which of them are new
    const calOld = {}, calNew = [];
    Object.keys(cal).forEach(function (k) { if (cardLib[k]) calOld[k] = cardLib[k].slice(); else calNew.push(k); });
    if (calN) cardChanged(cal, []);
    let xKey = null, xOld = null;
    { const xr = xCleanOne(d.expert); if (xr) { xKey = setKey(read()); xOld = xLib[xKey] || null; xLib[xKey] = xr; xSave(); } } // a reading of the expert card: belongs to the file's filaments
    syncKit(); cardStatus(); tdInfo(); calFilaments(); $('skinLvlCal').value = $('skin_lvl').value;
    // compute() also without a photo: it shows the mode of the file (pro or beginner), counts the slots and saves
    if (source) syncAspect();
    compute();
    undoOffer('setMsg', function () { return t('set.loaded', { n: n }) + (calN ? t('set.loaded.cal', { n: calN }) : '.'); }, function () {
      if (xKey) { if (xOld) xLib[xKey] = xOld; else delete xLib[xKey]; xSave(); }
      if (calN) cardChanged(calOld, calNew);
      settingsBack(before);
    });
  }
  // ---------- Project file ----------
  // The photo, every setting (rotation, the position inside a fixed format and what the optimization chose
  // included) and the suggestions of the last run, in one file: open it later and the same print is back
  // without choosing the photo and waiting for the optimization again. Not in it: the values of the color
  // card (they belong to the filaments, not to a picture, and "Save settings" holds them); loading a project
  // never changes them. The photo goes in as the file it was loaded from; where the tool has no file (example,
  // test photos) or the file is very large, as a JPEG of the decoded picture, at most 4096 pixels on the long side.
  const PROJ_MAX = 40e6, PROJ_PHOTO = 24e6; // bytes: largest project file that is read, largest photo file that goes in as it is
  /** Short fingerprint of what an optimization was made for: optSig without the running number of the image (it differs per session). */
  function sigHash(sig) {
    const s = String(sig).replace(/^\[\d+,/, '[');
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return ('0000000' + (h >>> 0).toString(16)).slice(-8);
  }
  function blobDataUrl(b) {
    return new Promise(function (ok, fail) {
      const rd = new FileReader();
      rd.onload = function () { ok(String(rd.result)); };
      rd.onerror = function () { fail(new Error('read')); };
      rd.readAsDataURL(b);
    });
  }
  const PROJ_URL = /^data:image\/(?!svg)[a-z0-9.+-]{1,40};base64,[A-Za-z0-9+/]+={0,2}$/;
  /** The photo on show as a data URL (see above). */
  async function sourceDataUrl() {
    if (sourceBlob && sourceBlob.size <= PROJ_PHOTO) {
      try { const u = await blobDataUrl(sourceBlob); if (PROJ_URL.test(u)) return u; } catch (e) { /* the copy below then */ }
    }
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height, k = Math.min(1, 4096 / Math.max(sw, sh));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
    x.drawImage(source, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.92);
  }
  async function projectSave() {
    const msg = $('setMsg');
    undoDrop('setMsg');
    if (!source) { msg.textContent = t('proj.noimage'); return; }
    settle(); // a change still waiting to be computed belongs into the file
    try {
      const v = read(), keep = {};
      Object.keys(v).forEach(function (k) { keep[k] = v[k]; });
      // the result of the optimization goes in only while it fits what is set (the rule of optCheck)
      const fits = !optRun && optSig !== null && seenSig === optSig;
      const out = {
        app: 'LithoChroma', kind: 'project', version: 1, model: MODEL, toolVersion: CL.VERSION, saved: new Date().toISOString(), settings: keep,
        variant: fits ? { for: sigHash(optSig), tmin: optResult ? optResult.tmin : 0, picks: optResult ? optResult.picks : null } : null,
        image: { name: fileName, data: await sourceDataUrl() },
      };
      const name = 'lithochroma_project_' + (String(fileName).replace(/\.[a-z0-9]+$/i, '').replace(/[^a-z0-9_-]+/gi, '_').slice(0, 40) || 'photo') + '.json';
      download([JSON.stringify(out)], name, 'application/json');
      msg.textContent = t('proj.saved', { name: name }) + (CARD_ROLES.some(function (r) { return cardAbs(v, r); }) ? t('proj.saved.cal') : '');
    } catch (e) { msg.textContent = t('exp.fail', { msg: String((e && e.message) || e) }); }
  }
  /** The suggestions of a run from a project file: only numbers of the expected shape, or null. */
  function projVariant(x) {
    const num = function (n) { return typeof n === 'number' && isFinite(n); };
    if (!x || typeof x !== 'object' || typeof x.for !== 'string' || !/^[0-9a-f]{8}$/.test(x.for)) return null;
    const pick = function (e) {
      const good = e && typeof e === 'object' && num(e.zone) && e.zone === Math.round(e.zone) && e.zone >= 2 && e.zone <= ZONE_MAX_FINE && num(e.range) && e.range > 0 && e.range <= 6 &&
        num(e.changes) && e.changes >= 0 && num(e.contrast) && e.contrast > 0 && num(e.thick) && e.thick > 0 && num(e.tmaxField) && e.tmaxField > 0 && Array.isArray(e.err) && e.err.length === GOALS.length && e.err.every(num);
      return good ? { zone: e.zone, range: e.range, err: e.err.slice(), changes: e.changes, contrast: e.contrast, thick: e.thick, tmaxField: e.tmaxField } : null;
    };
    let picks = Array.isArray(x.picks) && x.picks.length === GOALS.length && num(x.tmin) && x.tmin > 0 && x.tmin < 10 ? x.picks.map(pick) : null;
    if (picks && picks.some(function (p) { return !p; })) picks = null;
    return { for: x.for, tmin: picks ? x.tmin : 0, picks: picks };
  }
  /** The slot lists offer only the numbers of the filaments in use now: open them, or a slot from elsewhere finds no entry. */
  function slotsOpen() {
    SLOT_ORDER.forEach(function (r) {
      const sel = document.querySelector('select[data-p="' + r + '_slot"]');
      if (!sel) return;
      sel.textContent = '';
      for (let k = 1; k <= SLOT_ORDER.length; k++) { const o = document.createElement('option'); o.value = k; o.textContent = k; sel.appendChild(o); }
    });
    slotShape = '';
  }
  /**
   * Takes over a project file (d: parsed). Like settingsLoad: only keys this version knows, only values of the
   * type it expects. The photo must decode before anything is changed. The color card values are not touched.
   */
  function projectLoad(d) {
    const msg = $('setMsg'), im = d.image, url = im && typeof im.data === 'string' ? im.data : '';
    let blob = null;
    undoDrop('setMsg');
    if (d.settings && typeof d.settings === 'object' && url.length <= PROJ_MAX * 1.4 && PROJ_URL.test(url)) {
      try {
        const bin = atob(url.slice(url.indexOf(',') + 1)), u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        blob = new Blob([u8], { type: url.slice(5, url.indexOf(';')) });
      } catch (e) { blob = null; }
    }
    if (!blob) { msg.textContent = t(d.settings && typeof d.settings === 'object' ? 'proj.bad.image' : 'set.bad'); return; }
    msg.textContent = t('proj.loading');
    const id = ++loadSeq, img = new Image(), src = URL.createObjectURL(blob);
    img.onerror = function () { URL.revokeObjectURL(src); if (id === loadSeq) msg.textContent = t('proj.bad.image'); };
    img.onload = function () {
      URL.revokeObjectURL(src);
      if (id !== loadSeq) return;
      const prev = { source: source, blob: sourceBlob, skin: skinTest, name: fileName, keep: plateKeep, before: settingsSnap() };
      plateBack(); // a test plate on show goes, as with every new photo
      proKeptDrop(); // the file replaces the settings; pro values kept from before must not come back over it
      const cur = read(), take = {};
      Object.keys(cur).forEach(function (k) {
        const x = d.settings[k];
        if (typeof x !== typeof cur[k]) return;
        if (typeof x === 'number' && !isFinite(x)) return;
        if (typeof x === 'string' && x.length > 200) return;
        take[k] = x;
      });
      optForget();
      slotsOpen();
      apply(checkDb(Object.assign({}, cur, take)));
      source = img; sourceBlob = blob; skinTest = false; imageSerial++; fitWanted = false; optUndo = null; fileName = typeof im.name === 'string' ? im.name.slice(0, 200) : ''; fileError = false; fileNote = ''; showFileName();
      zoomReset(); syncAspect(); syncKit(); cardStatus(); tdInfo(); calFilaments(); $('skinLvlCal').value = $('skin_lvl').value;
      // The result of the optimization is taken only if it was made for exactly what is set now (same filament
      // values, same tuning, same version of the rules): otherwise it runs again, as after any other change.
      const va = projVariant(d.variant);
      let adopted = false;
      if (va && !optRun) {
        const v = read();
        if (!v.pro) Object.assign(v, autoSettings(v));
        if (sigHash(inputsOf(v).optSig) === va.for) {
          adopted = optAdopt = true;
          if (va.picks) optResult = { picks: va.picks, tmin: va.tmin, goal: GOAL_W[v.goal] ? v.goal : 0, key: null };
        }
      }
      compute();
      if (adopted) { altRedraw(); optNote(''); }
      undoOffer('setMsg', function () { return t(adopted ? 'proj.loaded' : va ? 'proj.loaded.opt' : 'proj.loaded.plain'); }, function () {
        loadSeq++;
        source = prev.source; sourceBlob = prev.blob; skinTest = prev.skin; fileName = prev.name; imageSerial++; fitWanted = false; optUndo = null; fileError = false; fileNote = ''; showFileName();
        plateKeep = prev.keep;
        zoomReset(); settingsBack(prev.before);
      });
    };
    img.src = src;
  }
  $('setSave').addEventListener('click', settingsSave);
  $('projSave').addEventListener('click', projectSave);
  $('setLoad').addEventListener('click', function () { $('setFileIn').value = ''; $('setFileIn').click(); });
  $('setFileIn').addEventListener('change', function () {
    const f = $('setFileIn').files && $('setFileIn').files[0];
    if (!f) return;
    if (f.size > PROJ_MAX) { $('setMsg').textContent = t('proj.big'); return; }
    const rd = new FileReader();
    rd.onload = function () {
      const text = String(rd.result);
      let d = null;
      // a project file is told by its kind; everything else goes the way of a settings file, with its limit of 1 MB
      if (/"kind"\s*:\s*"project"/.test(text.slice(0, 400))) { try { d = JSON.parse(text); } catch (e) { d = null; } }
      if (d && typeof d === 'object' && d.app === 'LithoChroma' && d.kind === 'project') projectLoad(d);
      else if (f.size > 1e6) $('setMsg').textContent = t('set.bad');
      else settingsLoad(text);
    };
    rd.onerror = function () { $('setMsg').textContent = t('set.bad'); };
    rd.readAsText(f);
  });
  $('reset').addEventListener('click', function () {
    const before = settingsSnap();
    proKeptDrop(); optForget(); optNote(''); apply(DEFAULTS); syncKit(); cardStatus(); tdInfo(); fitToImage(); compute();
    undoOffer('setMsg', function () { return t('reset.done'); }, function () { settingsBack(before); });
  });
  // "Reset settings" puts the settings back and deletes nothing. This deletes: every entry this page (and its
  // privacy and legal pages) wrote into the browser's storage, all of them under 'lithochroma.'. No undo; the
  // browser's own question comes first. The page then loads anew, so nothing held in memory is written back.
  $('wipe').addEventListener('click', function () {
    if (!window.confirm(t('wipe.ask') + (cardLocal ? ' ' + t('wipe.ask.file') : ''))) return;
    wiped = true; clearTimeout(timer);
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('lithochroma.') === 0) keys.push(k); }
      keys.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) { /* storage blocked: nothing is stored then */ }
    location.reload();
  });

  // ---------- Undo ----------
  // Reset, a settings file, a filament set over values entered by hand and "Remove calibration" replace at one
  // click what took work to get. Each leaves an offer in the status line next to it for a while: the message
  // and a button "Undo" that puts back exactly what was there. One offer per status line (its id); the next
  // action there replaces it. No question before the action.
  const UNDO_MS = 60000, undos = {};
  const undoLive = function (id) { return !!(undos[id] && $(id).querySelector('button[data-undo]')); };
  function undoDrop(id) {
    const u = undos[id];
    if (!u) return;
    clearTimeout(u.timer);
    if (undoLive(id)) $(id).textContent = ''; // not when something else was written there since
    delete undos[id];
  }
  function undoDraw(id) {
    const u = undos[id], el = $(id), b = document.createElement('button');
    el.textContent = u.text() + ' ';
    b.type = 'button'; b.className = 'link'; b.setAttribute('data-undo', ''); b.textContent = t('undo');
    b.addEventListener('click', function () {
      undoDrop(id); u.back();
      const said = t('undo.done');
      el.textContent = said;
      setTimeout(function () { if (el.textContent === said) el.textContent = ''; }, 8000);
    });
    el.appendChild(b);
  }
  /** text: function that gives the message in the current language; back: puts back what was there. */
  function undoOffer(id, text, back) {
    undoDrop(id);
    undos[id] = { text: text, back: back, timer: setTimeout(function () { undoDrop(id); }, UNDO_MS) };
    undoDraw(id);
  }
  /** The settings as they are now, for settingsBack(): every field, and the pro values kept while beginner mode is on. */
  function settingsSnap() {
    let kept = null;
    try { kept = localStorage.getItem(PRO_KEPT); } catch (e) { kept = null; }
    return { v: read(), kept: kept };
  }
  function settingsBack(s) {
    if (!wiped) try { if (s.kept === null) localStorage.removeItem(PRO_KEPT); else localStorage.setItem(PRO_KEPT, s.kept); } catch (e) { /* nothing is kept then */ }
    optForget(); optNote('');
    slotsOpen(); // or a slot of before finds no entry in its list
    apply(s.v);
    syncKit(); cardStatus(); tdInfo(); calFilaments(); $('skinLvlCal').value = $('skin_lvl').value;
    syncAspect(); syncFormat(); compute();
  }
  window.addEventListener('resize', function () { if (state) render(); });

  // ---------- Language ----------
  /** Everything that is not plain markup: lists, default part names, status lines, the facts below the preview. */
  function refreshLanguage() {
    document.querySelectorAll('.lang button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === CL.LANG)); });
    relabelLists(); cardStatus(); if (cw && $('cardDlg').open) cardShow(); syncNames(); showFileName(); showRanges(); tdInfo(); plateLabels(); plateInfo(); calFilaments();
    // status lines were written in the previous language; an offer to undo that is on show is worded anew
    const offers = Object.keys(undos).filter(undoLive);
    ['optMsg', 'optLive', 'exportMsg', 'tdMsg', 'mixMsg', 'xMsg', 'plateMsg', 'setMsg', 'debugMsg', 'skinMsg', 'cardCopyMsg', 'standMsg'].forEach(function (id) { $(id).textContent = ''; });
    offers.forEach(undoDraw);
    if ($('plateViewNote').textContent) $('plateViewNote').textContent = t(plateFixed ? 'plate.view.note.fixed' : 'plate.view.note');
    // labels that say "Cancel" while something runs (applyI18n has put the idle wording back)
    if (optRun) $('optimise').textContent = t('opt.cancel');
    if (plateRunning) $('plateRun').textContent = t('plate.cancel');
    // the suggestions are kept as numbers and worded when drawn: the same list, in the new language
    altRedraw();
  }
  document.querySelectorAll('.lang button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.lang === CL.LANG) return;
      CL.setLang(b.dataset.lang);
      refreshLanguage();
      if (document.body.classList.contains('tab-res')) resShow();
      compute(); // names and texts only: the language is no input of the solve, so nothing is solved again
    });
  });

  CL.applyI18n();
  load();
  refreshLanguage();
  cardSync();
  syncKit();
  // After a reload the browser puts form values back one after another, so the stored settings are applied
  // again. Not when the page comes back whole from the back-forward cache (ev.persisted, e.g. on the way back
  // from the privacy page): the form is intact then, and with storage blocked or full load() would replace
  // what is in it by the starting values or by older ones.
  window.addEventListener('pageshow', function (ev) { if (!(ev && ev.persisted)) load(); syncNames(); syncKit(); tdInfo(); compute(); });
  syncAspect();
  compute();
})();
