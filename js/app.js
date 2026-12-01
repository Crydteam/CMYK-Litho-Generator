/* CrydLitho – user interface */
(function () {
  'use strict';
  const CL = window.CL;
  const $ = function (id) { return document.getElementById(id); };
  // v4: values from v3 are not carried over. There, settings could have been saved shifted out of place,
  // because the browser restored form values one after another in order after a reload.
  const STORE = 'crydlitho.settings.v4', MODEL = 2; // MODEL: version of the model default values
  const t = CL.t, dec = CL.dec;
  const ROLES = ['white', 'grey', 'black', 'cyan', 'magenta', 'yellow'];
  const label = function (n) { return t('fil.' + n); };
  // decimal separator of the current language, for numbers formatted with a dot
  const DEC = function () { return CL.LANG === 'de' ? ',' : '.'; };

  // Starting values – please replace TD with the values of your own filaments
  const DEFAULTS = {
    pro: false, nozzle: 0.4, zone: 5, goal: 0, auto_zone: 0, auto_range: 0, td_from: 0.2, td_to: 10, td_step: 0.1, zoom: 1, rot: 0, offX: 0, offY: 0, height: 66.7, lock: true,
    mirror: false, ev: 0, contrast: 1, sat: 1,
    white_db: 'generic-white', grey_db: 'generic-grey', black_db: 'generic-black', cyan_db: 'generic-cyan', magenta_db: 'generic-magenta', yellow_db: 'generic-yellow',
    white_on: true, white_hex: '#ffffff', white_name: 'White', white_td: 4.0,
    grey_on: false, grey_hex: '#8c8c8c', grey_name: 'Gray', grey_td: 2.0,
    black_on: false, black_hex: '#000000', black_name: 'Black', black_td: 0.6,
    cyan_hex: '#0086d6', cyan_name: 'Cyan', cyan_td: 7.2,
    magenta_hex: '#ec008c', magenta_name: 'Magenta', magenta_td: 3.9,
    yellow_hex: '#f4ee2a', yellow_name: 'Yellow', yellow_td: 6.2,
    // Color strength 0.8: with this, a color is saturated after about 5 layers. That matches the
    // layer counts that Snapmaker's own lithophane tool uses for its CMYK set.
    tau: 1, power: 0.8,
    width: 100, frame: 2, res: 0.25, cell: 0.8,
    layer: 0.1, first: 0.2, baseLayers: 1, tmin: 0.2, tmax: 1.8, fine: false, cover_on: false, cover: 0.6,
  };

  // Fine color zone: half the layer height, more layers allowed in return
  const ZONE_MAX = 10, ZONE_MAX_FINE = 14;
  const inputs = Array.prototype.slice.call(document.querySelectorAll('[data-p]'));
  let source = null, view = 'sim', state = null, timer = 0;

  // ---------- Settings ----------
  function load() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {};
      // the earlier default value of the color strength (3) was clearly too strong
      if (saved.model !== MODEL && saved.power === 3) saved.power = DEFAULTS.power;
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
    try { localStorage.setItem(STORE, JSON.stringify(Object.assign({ model: MODEL }, v))); } catch (e) { /* does not matter */ }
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
  // Name of the part in the 3MF: for the generic starting values just the color
  const partName = function (e) { return isGeneric(e) ? label(e.role) : dbName(e); };
  document.querySelectorAll('select[data-role]').forEach(function (sel) {
    // Picking from the list applies color, TD and name
    sel.addEventListener('input', function () {
      const e = dbEntry(sel.value), r = sel.dataset.role, a = {};
      if (!e) return;
      a[r + '_hex'] = e.hex; a[r + '_td'] = e.td; a[r + '_name'] = partName(e);
      apply(a);
    });
  });
  // Whoever changes color, TD or name by hand has "Custom values"
  document.querySelectorAll('input[data-role]').forEach(function (el) {
    el.addEventListener('input', function () { const a = {}; a[el.dataset.role + '_db'] = ''; apply(a); });
  });
  // Sets: one click applies all filaments of a set
  const KITS = CL.FILAMENT_KITS || {}, kitSel = $('kit');
  kitSel.addEventListener('input', function () {
    const a = {};
    DB.filter(function (e) { return e.kit === kitSel.value; }).forEach(function (e) {
      a[e.role + '_db'] = e.id; a[e.role + '_hex'] = e.hex; a[e.role + '_td'] = e.td; a[e.role + '_name'] = partName(e);
    });
    apply(a); syncKit(); clearOpt(); schedule();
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
   * names the user typed stay as they are.
   */
  function syncNames() {
    const a = {};
    ROLES.forEach(function (r) {
      const el = document.querySelector('input[data-p="' + r + '_name"]'), cur = el ? el.value.trim() : '';
      DEFAULTS[r + '_name'] = label(r);
      if (!cur || cur === t('fil.' + r, null, 'en') || cur === t('fil.' + r, null, 'de')) a[r + '_name'] = label(r);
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
  }
  document.querySelectorAll('[data-role]').forEach(function (el) { el.addEventListener('input', function () { syncKit(); clearOpt(); }); });

  /** Keep the saved selection only if color and TD still match the database entry. */
  function checkDb(v) {
    ROLES.forEach(function (r) {
      const e = dbEntry(v[r + '_db']);
      if (!e || String(e.hex).toLowerCase() !== String(v[r + '_hex']).toLowerCase() || Math.abs(e.td - parseFloat(v[r + '_td'])) > 1e-6) v[r + '_db'] = '';
    });
    return v;
  }

  // ---------- Image source ----------
  function demoImage() {
    const c = document.createElement('canvas'); c.width = 600; c.height = 400;
    const x = c.getContext('2d');
    for (let i = 0; i < 600; i++) {
      const g = x.createLinearGradient(0, 0, 0, 300);
      g.addColorStop(0, '#fff'); g.addColorStop(0.5, 'hsl(' + (i * 0.6) + ',100%,50%)'); g.addColorStop(1, '#000');
      x.fillStyle = g; x.fillRect(i, 0, 1, 300);
    }
    const g2 = x.createLinearGradient(0, 0, 600, 0); g2.addColorStop(0, '#000'); g2.addColorStop(1, '#fff');
    x.fillStyle = g2; x.fillRect(0, 300, 600, 50);
    ['#00ffff', '#ff00ff', '#ffff00', '#ff0000', '#00ff00', '#0000ff', '#ffffff', '#808080'].forEach(function (col, i) {
      x.fillStyle = col; x.fillRect(i * 75, 350, 75, 50);
    });
    return c;
  }
  let fileName = '', fileError = false, imageSerial = 0; // imageSerial: counts loaded images
  function showFileName() {
    $('fileName').textContent = fileError ? t('file.err') : fileName ? t('file.cur', { name: fileName }) : t('file.demo');
  }
  function setFile(f) {
    if (!f || !/^image\//.test(f.type)) return;
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = function () { URL.revokeObjectURL(url); source = img; imageSerial++; fileName = f.name; fileError = false; showFileName(); clearOpt(); fitToImage(); compute(); queueAuto(true); };
    img.onerror = function () { URL.revokeObjectURL(url); fileError = true; showFileName(); };
    img.src = url;
  }

  // ---------- Automatic settings (simple mode) ----------
  function fil(v, n) { return { id: n, hex: v[n + '_hex'], td: v[n + '_td'], name: v[n + '_name'] || label(n) }; }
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
    const h = 0.1, zone = v.auto_zone >= 2 ? Math.round(v.auto_zone) : 5, target = 8; // targeted brightness range 1 : 8
    const f = filaments(v, zone);
    const P = { carrier: f.carrier, bands: f.bands, zone: zone, tau: v.tau / 100, k: v.power, h: h };
    const a = CL.absorb(f.carrier.hex, f.carrier.td, P.tau, P.k), aW = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
    // Relief only as thick as needed: what the color zone already darkens, the relief does not have to do.
    // At least 1.4 mm of headroom: every layer is one brightness step, below that the image gets steppy.
    let range = Math.log(target * CL.neutralMin(P)) / Math.max(aW, 1e-6);
    range = Math.round(Math.min(3, Math.max(1.4, range)) / h) * h;
    if (v.auto_range > 0) range = v.auto_range;
    return {
      mirror: false, ev: 0, contrast: 1, sat: 1, frame: 2, res: 0.25, cell: Math.round(v.nozzle * 20) / 10,
      layer: h, first: 0.2, baseLayers: 1, zone: zone, tmin: 0.2, tmax: Math.round((0.2 + range) * 10) / 10, fine: false, cover: 0.6,
    };
  }
  function countChanges(sol) { return CL.countChanges(sol); }

  // ---------- Computation ----------
  function geometry(v) {
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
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
      m: Math.max(1, Math.round(v.cell / res)), h: h, hz: v.fine ? h / 2 : h, zone: Math.max(1, Math.round(v.zone)),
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
    // Crop: the image always fills the frame completely (even when rotated), zoom and offset are added on top
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    const th = v.rot * Math.PI / 180, ac = Math.abs(Math.cos(th)), as = Math.abs(Math.sin(th));
    const needX = g.iw * ac + g.ih * as, needY = g.iw * as + g.ih * ac;
    const cover = Math.max(needX / sw, needY / sh) * v.zoom;
    g.slackX = sw * cover - needX; g.slackY = sh * cover - needY;
    x.translate(g.iw / 2, g.ih / 2); x.rotate(th);
    x.translate(-v.offX * g.slackX / 2, -v.offY * g.slackY / 2);
    x.scale(cover, cover);
    x.drawImage(source, -sw / 2, -sh / 2);
    const px = x.getImageData(0, 0, g.iw, g.ih).data;
    const lut = new Float32Array(256);
    for (let i = 0; i < 256; i++) lut[i] = CL.srgbToLin(i / 255);
    const out = new Float32Array(g.iw * g.ih * 3), gain = Math.pow(2, v.ev);
    for (let p = 0, q = 0; p < px.length; p += 4, q += 3) {
      let r = lut[px[p]] * gain, gr = lut[px[p + 1]] * gain, b = lut[px[p + 2]] * gain;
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
    if (!source) return;
    const v = read();
    document.body.classList.toggle('pro', v.pro);
    if (!v.pro) { const a = autoSettings(v); Object.assign(v, a); apply(a); }
    const g = geometry(v);
    const data = readPixels(g, v);
    const zone = g.zone;
    const f = filaments(v, zone), carrier = f.carrier, bands = f.bands, keys = f.keys;
    const sol = CL.solve({ w: g.iw, h: g.ih, data: data }, {
      carrier: carrier, bands: bands, zone: zone, tau: v.tau / 100, k: v.power, h: g.hz, tmin: g.tmin, tmax: g.tmax, m: g.m,
    });
    const zFlat = g.base + sol.zoneLayers * g.hz;
    state = { v: v, g: g, data: data, sol: sol, carrier: carrier, bands: bands, zFlat: zFlat, zone: zone, changes: countChanges(sol), noKey: !['white', 'grey', 'black'].some(function (n) { return v[n + '_on']; }) };
    $('keyHint').textContent = (state.noKey ? t('key.none') : '') + t('key.carrier', { name: carrier.name }) +
      (keys.length > 1 ? t('key.more', { names: keys.slice(1).map(function (k) { return k.name; }).join(', ') }) : '');
    render(); info(); syncFormat();
    // Beginner mode: optimize by itself whenever something the result depends on has changed
    if (!v.pro && optSignature(v) !== optDone) queueAuto();
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(compute, ms || 140); }

  // ---------- Display ----------
  function render() {
    const g = state.g, sol = state.sol, cv = $('view');
    cv.width = g.X; cv.height = g.Y;
    const ctx = cv.getContext('2d'), im = ctx.createImageData(g.X, g.Y), d = im.data;
    const to8 = function (lin) { return Math.round(CL.linToSrgb(lin) * 255); };
    let frame = [40, 42, 48];
    if (view === 'sim') frame = sol.frameSim.map(to8);
    if (view === 'relief') frame = [0, 0, 0];
    const vi = ['cyan', 'magenta', 'yellow'].indexOf(view);
    const tint = vi >= 0 ? CL.hexToLin(state.bands[vi].hex) : null;
    const cnt = tint ? sol.counts[vi] : null;
    for (let j = 0; j < g.Y; j++) for (let i = 0; i < g.X; i++) {
      const o = (j * g.X + i) * 4, ii = i - g.F, jj = j - g.F;
      let r = frame[0], gr = frame[1], b = frame[2];
      if (ii >= 0 && jj >= 0 && ii < g.iw && jj < g.ih) {
        const q = jj * g.iw + ii;
        if (view === 'sim') { r = to8(sol.sim[q * 3]); gr = to8(sol.sim[q * 3 + 1]); b = to8(sol.sim[q * 3 + 2]); }
        else if (view === 'orig') { r = to8(state.data[q * 3]); gr = to8(state.data[q * 3 + 1]); b = to8(state.data[q * 3 + 2]); }
        else if (view === 'relief') { r = gr = b = Math.round(255 * (1 - (sol.relief[q] - g.tmin) / (g.tmax - g.tmin))); }
        else {
          const a = cnt[((jj / sol.m) | 0) * sol.bx + ((ii / sol.m) | 0)] / state.bands[vi].n;
          r = to8(1 + (tint[0] - 1) * a); gr = to8(1 + (tint[1] - 1) * a); b = to8(1 + (tint[2] - 1) * a);
        }
      }
      d[o] = r; d[o + 1] = gr; d[o + 2] = b; d[o + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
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
  /** Facts below the preview: at the top what you need for printing, details only in pro mode. */
  function info() {
    const g = state.g, sol = state.sol, zFlat = state.zFlat;
    const mm = function (n) { return String(Math.round(n * 10) / 10).replace('.', DEC()); };
    // Layer heights accurate to 0.01 mm: with one decimal place 0.05 would be shown as 0.1
    const mm2 = function (n) { return String(Math.round(n * 100) / 100).replace('.', DEC()); };
    const fact = function (label, value, cls) { return '<span class="fact' + (cls ? ' ' + cls : '') + '"><small>' + label + '</small><b>' + value + '</b></span>'; };
    const layers = g.baseLayers + sol.zoneLayers + Math.round(g.tmax / g.h);
    const used = [state.carrier].concat(state.bands);
    let html = fact(t('info.size'), t('info.size.v', { w: mm(g.X * g.res), h: mm(g.Y * g.res), t: mm(zFlat + g.tmax) })) +
      fact(t('info.print'), t('info.print.v', { l: layers, c: state.changes.changes })) +
      fact(t('info.slicer'), t('info.slicer.v', { h: mm2(g.h), f: mm2(state.v.first) }) +
        (g.hz < g.h ? t('info.range', { a: mm2(g.base), b: mm2(zFlat), h: mm2(g.hz) }) : '')) +
      fact(t('info.fil'), used.map(function (f) { return '<span class="chip" style="background:' + esc(f.hex) + '"></span>' + esc(f.name); }).join(' '), 'wide');
    // Details for pro mode
    if (g.cover > 0) {
      // Brightness in transmitted light according to the computation model: the same absorption as in the solver
      const a = CL.absorb(state.carrier.hex, state.carrier.td, state.v.tau / 100, state.v.power);
      const keep = Math.exp(-(0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]) * g.cover);
      html += fact(t('info.cover'), t('info.cover.v', { t: mm2(g.cover), name: esc(state.carrier.name), side: t(g.coverRelief ? 'side.relief' : 'side.base'), p: Math.round(keep * 100) }), 'wide');

    }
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
    if (state.carrier.td < 1.5) html += '<span class="warn">' + t('warn.carrier', { name: esc(state.carrier.name), td: mm(state.carrier.td) }) + '</span>';
    $('info').innerHTML = html;
  }

  // ---------- Export ----------
  function parts() {
    const g = state.g;
    const m = CL.buildMeshes({ X: g.X, Y: g.Y, res: g.res, F: g.F, sol: state.sol, h: g.hz, base: g.base, tmax: g.tmax });
    const list = [{ fil: state.carrier, tris: m.carrier }];
    state.bands.forEach(function (b, i) { list.push({ fil: b, tris: m.bands[i] }); });
    return list;
  }
  /** TD stairs: one single part, independent of the image and of the chosen filaments. */
  function stairsParts() {
    const v = read(), card = CL.tdStairs({ from: v.td_from, to: v.td_to, step: v.td_step });
    const m = CL.buildMeshes({ X: card.X, Y: card.Y, res: card.res, F: 0, sol: card.sol, h: 0.1, base: 0, tmax: 0 });
    return { list: [{ fil: { id: 'td-stairs', name: t('td.name'), hex: '#cccccc' }, tris: m.carrier }], card: card };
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
  function download(blobParts, name, type) {
    const url = URL.createObjectURL(new Blob(blobParts, { type: type })), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }
  async function deflate(u8) {
    if (typeof CompressionStream === 'undefined') return null;
    const s = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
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
    list.forEach(function (p, i) { L.push('  ' + (i + 1) + '_' + p.fil.id + '.stl -> ' + p.fil.name + ' (TD ' + p.fil.td + ' mm, ' + p.fil.hex + ')'); });
    L.push('', t('pi.plan'));
    layerPlan().forEach(function (r) { L.push(t('pi.layerline', { a: r[1], b: r[2], name: r[0].name, what: r[3] })); });
    return L.join('\r\n');
  }
  function runExport(kind) {
    if (!state) return;
    const cal = kind === 'cal';
    const msg = $(cal ? 'tdMsg' : 'exportMsg'), btns = document.querySelectorAll('#export3mf, #exportZip, #exportCal');
    btns.forEach(function (b) { b.disabled = true; });
    msg.textContent = t('exp.mesh');
    setTimeout(async function () {
      try {
        const g = state.g, stairs = cal ? stairsParts() : null, all = cal ? stairs.list : parts();
        const list = all.filter(function (p) { return p.tris.length; });
        const skipped = all.filter(function (p) { return !p.tris.length; }).map(function (p) { return p.fil.name; });
        const stem = cal ? t('td.stem') : 'crydlitho_' + Math.round(g.X * g.res) + 'x' + Math.round(g.Y * g.res) + 'mm';
        let tris = 0;
        list.forEach(function (p) { tris += p.tris.length / 9; });
        if (kind === '3mf' || cal) {
          const pl = list.map(function (p) { return { name: p.fil.name, hex: p.fil.hex, tris: p.tris }; });
          // Fine color zone: pass along the height range with half the layer height for OrcaSlicer / Bambu Studio
          const fine = !cal && g.hz < g.h ? CL.ranges3mf([{ min: g.base, max: state.zFlat, layer: g.hz }]) : null;
          // Layer height and 100 % infill travel with the object, so the slicer does not need to be set by hand
          const settings = { layer_height: Math.round(g.h * 1000) / 1000, sparse_infill_density: '100%' };
          const files = CL.files3mf(CL.model3mf(pl, stem), CL.config3mf(pl, stem, settings), fine);
          msg.textContent = t('exp.pack');
          for (const f of files) { const c = await deflate(f.data); if (c) f.comp = c; }
          download(CL.zipParts(files), stem + '.3mf', 'model/3mf');
        } else {
          const files = list.map(function (p, i) { return { name: (i + 1) + '_' + p.fil.id + '.stl', data: CL.stl(p.tris) }; });
          files.push({ name: t('pi.file'), data: new TextEncoder().encode(printInfo(list)) });
          download(CL.zipParts(files), stem + '.zip', 'application/zip');
        }
        if (cal) {
          const c = stairs.card;
          msg.textContent = t('exp.done.cal', { sum: tdSummary(c), tris: tris.toLocaleString(CL.locale()) });
        } else {
          msg.textContent = t('exp.done', { slots: list.map(function (p, i) { return (i + 1) + ' = ' + p.fil.name; }).join(', '), tris: tris.toLocaleString(CL.locale()) }) +
            (g.hz < g.h ? t('exp.fine', { a: com(g.base), b: com(state.zFlat), h: com(g.hz) }) : '') + (skipped.length ? t('exp.skipped', { names: skipped.join(', ') }) : '');
        }
      } catch (e) {
        msg.textContent = t('exp.fail', { msg: e.message });
      }
      btns.forEach(function (b) { b.disabled = false; });
    }, 30);
  }

  // ---------- Automatic optimization ----------
  /** Discard the optimization when image or filaments change – it applied to the old ones. */
  function clearOpt() {
    if (!(parseFloat($('auto_zone').value) > 0)) return;
    apply({ auto_zone: 0, auto_range: 0 });
    clearAlt();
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
  // Everything the result depends on in beginner mode: image, crop, size, nozzle, filaments and goal
  const OPT_KEYS = ['zoom', 'rot', 'offX', 'offY', 'width', 'height', 'nozzle', 'goal', 'tau', 'power', 'white_on', 'grey_on', 'black_on']
    .concat(ROLES.map(function (r) { return r + '_hex'; }), ROLES.map(function (r) { return r + '_td'; }));
  function optSignature(v) { return imageSerial + '|' + OPT_KEYS.map(function (k) { return v[k]; }).join('|'); }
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
  /** Apply a variant: in pro mode into the fields, otherwise as a preset for the automatic settings. */
  function applyVariant(e, pro, tmin) {
    apply(pro ? { zone: e.zone, tmax: e.tmaxField } : { auto_zone: e.zone, auto_range: e.range });
    compute();
  }
  const variantLine = function (e, tmin) {
    return t('variant', { z: e.zone, r: com(tmin + e.range), t: de(e.thick), c: e.changes, k: de(e.contrast) });
  };
  /**
   * Suggestions for all three goals below the button, always three lines. goal = goal whose suggestion is currently
   * applied. If another goal arrives at the same setting, that is noted there instead of a button.
   */
  function showAlternatives(picks, goal, pro, tmin) {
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
          applyVariant(e, pro, tmin);
          showAlternatives(picks, i, pro, tmin);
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
  function showKeyAdvice(sub, ref, pro, tmin, goal) {
    const names = sub.off.map(label).join(' ' + t('and') + ' ');
    const pct = function (e) { return (e.err[goal] * 100).toFixed(1).replace('.', DEC()); };
    const row = document.createElement('div'), text = document.createElement('div'), name = document.createElement('strong'), nums = document.createElement('span'), b = document.createElement('button');
    row.className = 'alt alt-key';
    name.textContent = t('key.better', { names: names });
    nums.textContent = t('key.nums', { line: variantLine(sub.e, tmin), a: pct(sub.e), b: pct(ref), c: sub.e.changes, d: ref.changes });
    b.type = 'button'; b.textContent = t('key.btn', { names: names });
    b.setAttribute('aria-label', t('key.btn.aria', { names: names }));
    b.addEventListener('click', function () {
      const a = {};
      sub.off.forEach(function (n) { a[n + '_on'] = false; });
      apply(a);
      applyVariant(sub.e, pro, tmin);
      clearAlt();
      $('optMsg').textContent = t('key.applied', { names: names, line: variantLine(sub.e, tmin) });
    });
    text.appendChild(name); text.appendChild(nums); row.appendChild(text); row.appendChild(b);
    $('optAlt').insertBefore(row, $('optAlt').firstChild);
  }

  async function optimise() {
    if (!state) return;
    const btn = $('optimise'), msg = $('optMsg');
    if (optRun) { optRun.cancel = true; if (optRun.pool) optRun.pool.close(); return; }
    const run = optRun = { cancel: false, pool: makePool() };
    btn.textContent = t('opt.cancel');
    clearAlt();
    try {
      const v = read();
      optDone = v.pro ? null : optSignature(v); // a pro-mode run says nothing about the beginner settings
      const plain = Object.assign({}, v, { auto_zone: 0, auto_range: 0 });
      const base = v.pro ? v : Object.assign({}, v, autoSettings(plain));
      // coarse first: enough for comparing and much faster
      const coarse = Object.assign({}, base, { res: Math.max(base.res, 0.5) });
      const gC = geometry(coarse), dataC = readPixels(gC, coarse);
      const params = function (g, zone, range, vv) {
        const f = filaments(vv || v, zone);
        return { carrier: f.carrier, bands: f.bands, zone: zone, tau: v.tau / 100, k: v.power, h: g.hz, tmin: g.tmin, tmax: g.tmin + range, m: g.m };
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
            // the expensive variants (many layers) first, the light ones fill the gaps at the end
            const order = list.map(function (_, i) { return i; }).sort(function (a, b) { return list[b][0] - list[a][0]; });
            await Promise.all(order.map(function (i) {
              return run.pool.run(params(g, list[i][0], list[i][1], vv)).then(function (r) {
                out[i] = variant(g, list[i][0], list[i][1], r);
                msg.textContent = label(++done, list.length, run.pool.size);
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
            out[i] = variant(g, list[i][0], list[i][1], { err: GOAL_REF.map(function (r) { return CL.rate(img, sol, r); }), changes: countChanges(sol).changes, contrast: sol.contrast });
          }
          msg.textContent = label(i + 1, list.length, 1);
          await pause();
          if (run.cancel) return null;
        }
        return out;
      };
      const cancelled = function () { if (!run.silent) msg.textContent = t('opt.cancelled'); };
      const score = function (e, goal) { return e.err[goal] + GOAL_W[goal][0] * e.thick + GOAL_W[goal][1] * e.changes; };
      // A variant below 1 : 4 wins only if no other one is above it
      const better = function (a, b, goal) { return (a.contrast >= FLAT) !== (b.contrast >= FLAT) ? a.contrast >= FLAT : score(a, goal) < score(b, goal); };

      // Grid: every layer count of the color zone, relief in 0.2 mm steps from 0.8 to 3 mm.
      // The key filament check uses the coarse one: every second layer count, relief in 0.4 mm steps from 1 mm.
      const makeGrid = function (quick) {
        const zones = [], ranges = [], grid = [];
        for (let z = base.fine ? 4 : 2; z <= (base.fine ? ZONE_MAX_FINE : ZONE_MAX); z += (base.fine ? 2 : 1) * (quick ? 2 : 1)) zones.push(z);
        for (let r = quick ? 1.0 : 0.8; r <= 3.0001; r += quick ? 0.4 : 0.2) { const q = Math.round(Math.round(r / gC.h) * gC.h * 1000) / 1000; if (q > 0 && ranges.indexOf(q) < 0) ranges.push(q); }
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

      // Recompute the three best for the chosen goal at full resolution, plus the current settings
      const goal = GOAL_W[v.goal] ? v.goal : 0;
      const top = table.slice().sort(function (a, b) { return better(a, b, goal) ? -1 : better(b, a, goal) ? 1 : 0; }).slice(0, 3);
      msg.textContent = t('opt.full');
      await pause();
      const gF = geometry(base), dataF = readPixels(gF, base);
      const check = [[Math.max(2, Math.round(base.zone)), Math.max(gF.h, Math.round((gF.tmax - gF.tmin) * 1000) / 1000)]].concat(top.map(function (c) { return [c.zone, c.range]; }));
      const full = await runList(gF, dataF, check, function () { return t('opt.full'); });
      if (!full) { cancelled(); return; }
      const before = full[0];
      let best = null;
      full.slice(1).forEach(function (e) { if (!best || better(e, best, goal)) best = e; });
      if (!better(best, before, goal)) best = before; // do not make anything worse

      applyVariant(best, v.pro, gF.tmin);
      const pct = function (e) { return (e.err[goal] * 100).toFixed(1).replace('.', DEC()); };
      msg.textContent = t(best === before ? 'opt.best' : 'opt.took') + variantLine(best, gF.tmin) +
        t('opt.tail', { e: pct(best), prev: best === before ? '' : t('opt.prev', { e: pct(before) }), n: total });

      const picks = GOALS.map(function (i) { return i === goal ? best : pickFor(i); });
      showAlternatives(picks, goal, v.pro, gF.tmin);

      // Key filaments: does the image get better if one of the additional ones is left out? The carrier (the
      // most translucent ticked one) always stays, otherwise the whole image would get darker, and the score
      // does not measure that. Every smaller selection gets the coarse grid; it is compared with the best result of the current selection at
      // the same resolution. Only what improves the score by more than 2 % is suggested.
      const keysOn = ['white', 'grey', 'black'].filter(function (n) { return v[n + '_on']; });
      if (keysOn.length > 1) {
        const done = msg.textContent, ref = pickFor(goal), small = makeGrid(true);
        let bestSub = null, stopped = false;
        const extra = keysOn.slice().sort(function (a, b) { return v[b + '_td'] - v[a + '_td']; }).slice(1);
        for (let mask = 0; mask < (1 << extra.length) - 1 && !stopped; mask++) {
          const vv = Object.assign({}, v), off = [];
          extra.forEach(function (n, i) { if (!(mask & (1 << i))) { vv[n + '_on'] = false; off.push(n); } });
          const t2 = await runList(gC, dataC, small, function (n, of) { return t('opt.keys.progress', { names: off.map(label).join(' ' + t('and') + ' '), n: n, of: of }); }, vv);
          if (!t2) { stopped = true; break; }
          const e = t2.reduce(function (a, b) { return better(b, a, goal) ? b : a; });
          if (!bestSub || better(e, bestSub.e, goal)) bestSub = { e: e, off: off };
        }
        if (stopped) msg.textContent = done + t('opt.keys.stopped');
        else if (bestSub && better(bestSub.e, ref, goal) && score(ref, goal) - score(bestSub.e, goal) > 0.02 * score(ref, goal)) {
          msg.textContent = done;
          showKeyAdvice(bestSub, ref, v.pro, gF.tmin, goal);
        } else msg.textContent = done + t('opt.keys.none');
      }
    } catch (e) {
      msg.textContent = t('opt.fail', { msg: e.message });
    } finally {
      if (run.pool) run.pool.close();
      optRun = null;
      btn.textContent = t('opt.run');
    }
  }
  $('optimise').addEventListener('click', function () { optimise(); });

  // ---------- Crop and dimensions ----------
  let aspect = 1;
  const numOf = function (id) { return parseFloat($(id).value); };
  function syncAspect() { const w = numOf('width'), h = numOf('height'); if (w > 0 && h > 0) aspect = h / w; }
  /** Fit the height to the image format and reset the crop. */
  function fitToImage() {
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    const w = numOf('width') > 0 ? numOf('width') : DEFAULTS.width;
    // A fixed format (e.g. LED panels) stays in place, only the crop is reset
    if ($('format').value) apply({ zoom: 1, rot: 0, offX: 0, offY: 0 });
    else apply({ height: Math.round(w * sh / sw * 10) / 10, zoom: 1, rot: 0, offX: 0, offY: 0 });
    syncAspect();
  }
  /** Format selection shows the format that currently matches width and height, otherwise “Free”. */
  function syncFormat() {
    const key = numOf('width') + 'x' + numOf('height'), sel = $('format');
    sel.value = Array.prototype.some.call(sel.options, function (o) { return o.value === key; }) ? key : '';
  }
  $('format').addEventListener('input', function () {
    const wh = $('format').value.split('x');
    if (wh.length !== 2) return;
    apply({ width: parseFloat(wh[0]), height: parseFloat(wh[1]), zoom: 1, offX: 0, offY: 0 });
    syncAspect(); clearOpt(); compute();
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
    let last = null;
    cv.addEventListener('pointerdown', function (e) { if (!state) return; last = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); cv.classList.add('dragging'); });
    cv.addEventListener('pointermove', function (e) {
      if (!last || !state) return;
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
    const end = function () { last = null; cv.classList.remove('dragging'); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      apply({ zoom: Math.round(Math.max(1, Math.min(4, (numOf('zoom') || 1) * Math.exp(-e.deltaY * 0.0015))) * 100) / 100 });
      schedule(25);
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
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach(function (t) { document.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (t) { document.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  document.addEventListener('drop', function (e) { if (e.dataTransfer.files.length) setFile(e.dataTransfer.files[0]); });
  document.addEventListener('paste', function (e) {
    const f = Array.prototype.find.call(e.clipboardData.files, function (x) { return /^image\//.test(x.type); });
    if (f) setFile(f);
  });
  document.querySelectorAll('#views button').forEach(function (b) {
    b.addEventListener('click', function () {
      view = b.dataset.view;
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
  $('export3mf').addEventListener('click', function () { runExport('3mf'); });
  $('exportZip').addEventListener('click', function () { runExport('zip'); });
  $('exportCal').addEventListener('click', function () { runExport('cal'); });
  ['td_from', 'td_to', 'td_step'].forEach(function (id) { $(id).addEventListener('input', tdInfo); });
  $('nozzle').addEventListener('input', function () { if (document.body.classList.contains('pro')) apply({ cell: Math.round(parseFloat($('nozzle').value) * 20) / 10 }); });
  $('reset').addEventListener('click', function () { clearAlt(); $('optMsg').textContent = ''; apply(DEFAULTS); syncKit(); tdInfo(); fitToImage(); compute(); });
  window.addEventListener('resize', function () { if (state) render(); });

  // ---------- Language ----------
  /** Everything that is not plain markup: lists, default part names, status lines, the facts below the preview. */
  function refreshLanguage() {
    document.querySelectorAll('.lang button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === CL.LANG)); });
    relabelLists(); syncNames(); showFileName(); showRanges(); tdInfo();
    // status lines were written in the previous language
    $('optMsg').textContent = ''; $('exportMsg').textContent = ''; $('tdMsg').textContent = ''; clearAlt();
    if (optRun) $('optimise').textContent = t('opt.cancel');
  }
  document.querySelectorAll('.lang button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.lang === CL.LANG) return;
      CL.setLang(b.dataset.lang);
      optDone = null; // the suggestions were written in the previous language: let beginner mode run again
      refreshLanguage();
      compute();
    });
  });

  CL.applyI18n();
  load();
  refreshLanguage();
  syncKit();
  window.addEventListener('pageshow', function () { load(); syncNames(); syncKit(); tdInfo(); compute(); });
  source = demoImage();
  syncAspect();
  compute();
})();
