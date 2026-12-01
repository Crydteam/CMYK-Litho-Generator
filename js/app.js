/* CrydLitho – Oberfläche */
(function () {
  'use strict';
  const CL = window.CL;
  const $ = function (id) { return document.getElementById(id); };
  // v4: Werte aus v3 werden nicht übernommen. Dort konnten Einstellungen verrutscht gespeichert sein,
  // weil der Browser Formularwerte nach dem Neuladen der Reihe nach wiederhergestellt hat.
  const STORE = 'crydlitho.settings.v4', MODEL = 2; // MODEL: Stand der Modell-Standardwerte
  const LABEL = { white: 'Weiß', grey: 'Grau', black: 'Schwarz', cyan: 'Cyan', magenta: 'Magenta', yellow: 'Gelb' };

  // Startwerte – TD bitte durch die Werte der eigenen Filamente ersetzen
  const DEFAULTS = {
    pro: false, nozzle: 0.4, zone: 5, goal: 0, search: 1, auto_zone: 0, auto_range: 0, td_from: 0.2, td_to: 10, td_step: 0.1, zoom: 1, rot: 0, offX: 0, offY: 0, height: 66.7, lock: true,
    mirror: false, ev: 0, contrast: 1, sat: 1,
    white_db: 'generic-white', grey_db: 'generic-grey', black_db: 'generic-black', cyan_db: 'generic-cyan', magenta_db: 'generic-magenta', yellow_db: 'generic-yellow',
    white_on: true, white_hex: '#ffffff', white_name: 'Weiß', white_td: 4.0,
    grey_on: false, grey_hex: '#8c8c8c', grey_name: 'Grau', grey_td: 2.0,
    black_on: false, black_hex: '#000000', black_name: 'Schwarz', black_td: 0.6,
    cyan_hex: '#0086d6', cyan_name: 'Cyan', cyan_td: 7.2,
    magenta_hex: '#ec008c', magenta_name: 'Magenta', magenta_td: 3.9,
    yellow_hex: '#f4ee2a', yellow_name: 'Gelb', yellow_td: 6.2,
    // Farbkraft 0,8: damit ist eine Farbe nach etwa 5 Schichten gesättigt. Das passt zu den
    // Schichtzahlen, die Snapmakers eigenes Lithophan-Tool für sein CMYK-Set verwendet.
    tau: 1, power: 0.8,
    width: 100, frame: 2, res: 0.25, cell: 0.8,
    layer: 0.1, first: 0.2, baseLayers: 1, tmin: 0.2, tmax: 1.8, dither: false, fine: false, cover_on: false, cover: 0.6,
  };

  // Feine Farbzone: halbe Schichthöhe, dafür mehr Schichten erlaubt
  const ZONE_MAX = 10, ZONE_MAX_FINE = 14;
  const inputs = Array.prototype.slice.call(document.querySelectorAll('[data-p]'));
  let source = null, view = 'sim', state = null, timer = 0;

  // ---------- Einstellungen ----------
  function load() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {};
      // früherer Standardwert der Farbkraft (3) war deutlich zu kräftig
      if (saved.model !== MODEL && saved.power === 3) saved.power = DEFAULTS.power;
    } catch (e) { /* ohne Speicher weiter */ }
    const all = checkDb(Object.assign({}, DEFAULTS, saved));
    // Grenzen der TD-Treppe auch für ältere gespeicherte Werte einhalten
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
    try { localStorage.setItem(STORE, JSON.stringify(Object.assign({ model: MODEL }, v))); } catch (e) { /* egal */ }
    return v;
  }
  function showRanges() {
    document.querySelectorAll('.row input[type=range]').forEach(function (r) {
      const v = parseFloat(r.value);
      r.nextElementSibling.textContent = r.dataset.p === 'ev' ? (v > 0 ? '+' : '') + v.toFixed(2) : Math.round(v * 100) + ' %';
      const rst = document.querySelector('.rst[data-reset="' + r.dataset.p + '"]');
      if (rst) rst.hidden = Math.abs(v - DEFAULTS[r.dataset.p]) < 1e-9;
    });
  }

  // ---------- Filament-Datenbank ----------
  const DB = CL.FILAMENTS || [];
  const dbEntry = function (id) { return DB.find(function (e) { return e.id === id; }); };
  const dbName = function (e) { return (e.brand ? e.brand + ' ' : '') + e.name; };
  // Name des Teils in der 3MF: bei den generischen Startwerten nur die Farbe
  const partName = function (e) { return e.brand === 'Generisch' ? e.name : dbName(e); };
  document.querySelectorAll('select[data-role]').forEach(function (sel) {
    const add = function (value, text) { const o = document.createElement('option'); o.value = value; o.textContent = text; sel.appendChild(o); };
    add('', 'Eigene Werte');
    DB.filter(function (e) { return e.role === sel.dataset.role; }).forEach(function (e) {
      add(e.id, dbName(e));
    });
    // Auswahl aus der Liste übernimmt Farbe, TD und Name
    sel.addEventListener('input', function () {
      const e = dbEntry(sel.value), r = sel.dataset.role, a = {};
      if (!e) return;
      a[r + '_hex'] = e.hex; a[r + '_td'] = e.td; a[r + '_name'] = partName(e);
      apply(a);
    });
  });
  // Wer Farbe, TD oder Name von Hand ändert, hat "Eigene Werte"
  document.querySelectorAll('input[data-role]').forEach(function (el) {
    el.addEventListener('input', function () { const a = {}; a[el.dataset.role + '_db'] = ''; apply(a); });
  });
  // Sets: ein Klick übernimmt alle Filamente eines Sets
  const KITS = CL.FILAMENT_KITS || {}, kitSel = $('kit');
  (function () {
    const add = function (value, text) { const o = document.createElement('option'); o.value = value; o.textContent = text; kitSel.appendChild(o); };
    add('', 'Einzeln gewählt');
    Object.keys(KITS).forEach(function (k) { if (DB.some(function (e) { return e.kit === k; })) add(k, KITS[k]); });
    kitSel.addEventListener('input', function () {
      const a = {};
      DB.filter(function (e) { return e.kit === kitSel.value; }).forEach(function (e) {
        a[e.role + '_db'] = e.id; a[e.role + '_hex'] = e.hex; a[e.role + '_td'] = e.td; a[e.role + '_name'] = partName(e);
      });
      apply(a); syncKit(); clearOpt(); schedule();
    });
  })();
  /** Zeigt das Set an, dessen Filamente gerade alle ausgewählt sind (sonst "Einzeln gewählt"). */
  function syncKit() {
    const cur = function (role) { const s = document.querySelector('select[data-p="' + role + '_db"]'); return s ? s.value : ''; };
    let found = '', size = 0;
    Object.keys(KITS).forEach(function (k) {
      const es = DB.filter(function (e) { return e.kit === k; });
      // bei mehreren passenden Sets gewinnt das mit den meisten Farben
      if (es.length > size && es.every(function (e) { return cur(e.role) === e.id; })) { found = k; size = es.length; }
    });
    kitSel.value = found;
  }
  document.querySelectorAll('[data-role]').forEach(function (el) { el.addEventListener('input', function () { syncKit(); clearOpt(); }); });

  /** Gespeicherte Auswahl nur behalten, wenn Farbe und TD noch zum Datenbank-Eintrag passen. */
  function checkDb(v) {
    ['white', 'grey', 'black', 'cyan', 'magenta', 'yellow'].forEach(function (r) {
      const e = dbEntry(v[r + '_db']);
      if (!e || String(e.hex).toLowerCase() !== String(v[r + '_hex']).toLowerCase() || Math.abs(e.td - parseFloat(v[r + '_td'])) > 1e-6) v[r + '_db'] = '';
    });
    return v;
  }

  // ---------- Bildquelle ----------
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
  function setFile(f) {
    if (!f || !/^image\//.test(f.type)) return;
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = function () { URL.revokeObjectURL(url); source = img; $('fileName').textContent = 'Aktuell: ' + f.name; clearOpt(); fitToImage(); compute(); };
    img.onerror = function () { URL.revokeObjectURL(url); $('fileName').textContent = 'Dieses Bild konnte nicht gelesen werden.'; };
    img.src = url;
  }

  // ---------- Automatik (Einfach-Modus) ----------
  function fil(v, n) { return { id: n, hex: v[n + '_hex'], td: v[n + '_td'], name: v[n + '_name'] || LABEL[n] }; }
  // Key-Filamente nach Lichtdurchlässigkeit sortiert: das erste ist der Träger
  function keyList(v) {
    let k = ['white', 'grey', 'black'].filter(function (n) { return v[n + '_on']; }).map(function (n) { return fil(v, n); });
    if (!k.length) k = [fil(v, 'white')];
    return k.sort(function (a, b) { return b.td - a.td; });
  }
  /** Träger und Farbfilamente. Alle Farben teilen sich die `zone` Schichten der Farbzone. */
  function filaments(v, zone) {
    const keys = keyList(v);
    const bands = ['cyan', 'magenta', 'yellow'].map(function (n) { return Object.assign(fil(v, n), { n: zone }); })
      .concat(keys.slice(1).map(function (k) { return Object.assign(k, { n: zone, key: true }); }));
    return { carrier: keys[0], bands: bands, keys: keys };
  }
  /** Leitet alle Detail-Einstellungen aus Düse, Farbaufbau und TD-Werten ab. */
  function autoSettings(v) {
    // auto_zone / auto_range: Ergebnis der Optimierung für das aktuelle Bild (0 = Faustregel unten)
    const h = 0.1, zone = v.auto_zone >= 2 ? Math.round(v.auto_zone) : 5, target = 8; // angestrebter Helligkeitsumfang 1 : 8
    const f = filaments(v, zone);
    const P = { carrier: f.carrier, bands: f.bands, zone: zone, tau: v.tau / 100, k: v.power, h: h };
    const a = CL.absorb(f.carrier.hex, f.carrier.td, P.tau, P.k), aW = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
    // Relief nur so dick wie nötig: was die Farbzone schon abdunkelt, muss das Relief nicht leisten.
    // Mindestens 1,4 mm Spielraum: jede Schicht ist eine Helligkeitsstufe, darunter wird das Bild stufig.
    let range = Math.log(target * CL.neutralMin(P)) / Math.max(aW, 1e-6);
    range = Math.round(Math.min(3, Math.max(1.4, range)) / h) * h;
    if (v.auto_range > 0) range = v.auto_range;
    return {
      mirror: false, ev: 0, contrast: 1, sat: 1, frame: 2, res: 0.25, cell: Math.round(v.nozzle * 20) / 10,
      layer: h, first: 0.2, baseLayers: 1, zone: zone, tmin: 0.2, tmax: Math.round((0.2 + range) * 10) / 10, dither: false, fine: false, cover: 0.6,
    };
  }
  function countChanges(sol) { return CL.countChanges(sol); }

  // ---------- Berechnung ----------
  function geometry(v) {
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    let res = v.res, warn = '';
    const estY = v.height;
    if ((v.width / res) * (estY / res) > 1.2e6) {
      res = Math.sqrt(v.width * estY / 1.2e6);
      warn = 'Auflösung auf ' + res.toFixed(2) + ' mm/px begrenzt, damit die Dateien handhabbar bleiben.';
    }
    const X = Math.max(8, Math.round(v.width / res));
    const Yt = Math.max(8, Math.round(v.height / res));
    const F = Math.max(1, Math.min(Math.round(v.frame / res), Math.floor((Math.min(X, Yt) - 2) / 2)));
    const iw = X - 2 * F, ih = Yt - 2 * F;
    const h = v.layer;
    // Deckschicht: zusätzliches Träger-Filament zwischen Farbzone und Betrachter, damit die Farben ohne
    // Licht nicht durchscheinen. Betrachter sieht normalerweise die Reliefseite (dann wird das Relief
    // überall um die Deckschicht dicker), mit „Spiegeln“ die glatte Unterseite (dann die Basis).
    // Der Helligkeitsumfang (tmax - tmin) bleibt gleich, das Licht muss nur durch mehr Material.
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
    // Ausschnitt: Bild füllt den Rahmen immer ganz (auch gedreht), Zoom und Versatz kommen dazu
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
      carrier: carrier, bands: bands, zone: zone, tau: v.tau / 100, k: v.power, h: g.hz, tmin: g.tmin, tmax: g.tmax, m: g.m, dither: v.dither,
    });
    const zFlat = g.base + sol.zoneLayers * g.hz;
    state = { v: v, g: g, data: data, sol: sol, carrier: carrier, bands: bands, zFlat: zFlat, zone: zone, changes: countChanges(sol), noKey: !['white', 'grey', 'black'].some(function (n) { return v[n + '_on']; }) };
    $('keyHint').textContent = (state.noKey ? 'Kein Key gewählt, es wird Weiß verwendet. ' : '') + 'Träger: ' + carrier.name +
      (keys.length > 1 ? ' · dunkelt zusätzlich ab: ' + keys.slice(1).map(function (k) { return k.name; }).join(', ') : '');
    render(); info(); syncFormat();
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(compute, ms || 140); }

  // ---------- Anzeige ----------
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
    // Simulation und Original weich skalieren, Schichtkarten zeigen die echten Zellen
    cv.style.imageRendering = tint ? 'pixelated' : 'auto';
  }

  function layerPlan() {
    const g = state.g, c = state.carrier;
    let z = g.baseLayers;
    const rows = [[c, 1, z, 'Basis']];
    const all = { hex: 'linear-gradient(90deg,' + state.bands.map(function (b) { return b.hex; }).join(',') + ')', name: state.bands.map(function (b) { return b.name; }).join(' / ') };
    rows.push([all, z + 1, z + state.zone, '+ ' + c.name + ' (Farbzone)']); z += state.zone;
    rows.push([c, z + 1, z + Math.round(g.tmax / g.h), 'Relief']);
    return rows;
  }
  /** Querschnitt durch die mittlere Bildzeile als SVG: x in Bildpunkten, y in mm (also überhöht, aber im
      richtigen Verhältnis der Schichten). Lage der Farbschichten wie im Netz: sol.lo/sol.hi je Zelle. */
  function crossSection() {
    const g = state.g, sol = state.sol, zF = state.zFlat, W = g.iw, H = zF + g.tmax;
    const jj = g.ih >> 1, cj = Math.min(sol.by - 1, (jj / sol.m) | 0), n = function (x) { return Math.round(x * 1000) / 1000; };
    const step = Math.max(1, Math.ceil(W / 400));
    let pts = '0,0 ' + W + ',0 ' + W + ',' + n(zF + sol.relief[jj * W + W - 1]);
    for (let i = W - 1; i >= 0; i -= step) pts += ' ' + (i + 0.5) + ',' + n(zF + sol.relief[jj * W + i]);
    pts += ' 0,' + n(zF + sol.relief[jj * W]);
    let s = '<svg class="cut" viewBox="0 0 ' + W + ' ' + n(H) + '" preserveAspectRatio="none" role="img" aria-label="Querschnitt durch die Bildmitte: Basis, Farbzone und Relief">' +
      '<g transform="translate(0,' + n(H) + ') scale(1,-1)"><polygon fill="' + esc(state.carrier.hex) + '" points="' + pts + '"/>';
    state.bands.forEach(function (band, b) {
      const lo = sol.lo[b], hi = sol.hi[b];
      for (let ci = 0; ci < sol.bx; ci++) {
        const c = cj * sol.bx + ci;
        if (hi[c] <= lo[c]) continue;
        let run = 1;   // gleiche Nachbarzellen zu einem Rechteck zusammenfassen
        while (ci + run < sol.bx && lo[c + run] === lo[c] && hi[c + run] === hi[c]) run++;
        const x0 = ci * sol.m, x1 = Math.min(W, (ci + run) * sol.m);
        if (x1 > x0) s += '<rect fill="' + esc(band.hex) + '" x="' + x0 + '" y="' + n(g.base + lo[c] * g.hz) + '" width="' + (x1 - x0) + '" height="' + n((hi[c] - lo[c]) * g.hz) + '"/>';
        ci += run - 1;
      }
    });
    return s + '</g></svg>';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  /** Angaben unter der Vorschau: oben das, was man zum Drucken braucht, Details nur im Profi-Modus. */
  function info() {
    const g = state.g, sol = state.sol, zFlat = state.zFlat;
    const mm = function (n) { return String(Math.round(n * 10) / 10).replace('.', ','); };
    // Schichthöhen auf 0,01 mm genau: mit einer Nachkommastelle würde 0,05 als 0,1 angezeigt
    const mm2 = function (n) { return String(Math.round(n * 100) / 100).replace('.', ','); };
    const fact = function (label, value, cls) { return '<span class="fact' + (cls ? ' ' + cls : '') + '"><small>' + label + '</small><b>' + value + '</b></span>'; };
    const layers = g.baseLayers + sol.zoneLayers + Math.round(g.tmax / g.h);
    const used = [state.carrier].concat(state.bands);
    let html = fact('Größe', mm(g.X * g.res) + ' × ' + mm(g.Y * g.res) + ' mm, bis ' + mm(zFlat + g.tmax) + ' mm dick') +
      fact('Druck', layers + ' Schichten, etwa ' + state.changes.changes + ' Filamentwechsel') +
      fact('Im Slicer einstellen', 'Schichthöhe ' + mm2(g.h) + ' mm · erste Schicht ' + mm2(state.v.first) + ' mm · 100 % Füllung' +
        (g.hz < g.h ? ' · Höhenbereich ' + mm2(g.base) + ' bis ' + mm2(zFlat) + ' mm mit ' + mm2(g.hz) + ' mm' : '')) +
      fact('Filamente', used.map(function (f) { return '<span class="chip" style="background:' + esc(f.hex) + '"></span>' + esc(f.name); }).join(' '), 'wide');
    // Details für den Profi-Modus
    if (g.cover > 0) {
      // Helligkeit im Durchlicht laut Rechenmodell: dieselbe Absorption wie im Solver
      const a = CL.absorb(state.carrier.hex, state.carrier.td, state.v.tau / 100, state.v.power);
      const keep = Math.exp(-(0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]) * g.cover);
      html += fact('Deckschicht', mm2(g.cover) + ' mm ' + esc(state.carrier.name) + ' zur ' + (g.coverRelief ? 'Reliefseite' : 'glatten Unterseite') +
        ' · durchleuchtet noch etwa ' + Math.round(keep * 100) + ' % der Helligkeit (Rechenwert), Farben und Helligkeitsumfang bleiben gleich', 'wide');
    }
    html += fact('Relief', mm(g.tmin) + ' bis ' + mm(g.tmax) + ' mm, ' + g.X + ' × ' + g.Y + ' Punkte', 'pro-only') +
      fact('Farbzellen', sol.bx + ' × ' + sol.by + ' à ' + String(Math.round(sol.m * g.res * 100) / 100).replace('.', ',') + ' mm', 'pro-only') +
      fact('Helligkeitsumfang', '1 : ' + (sol.contrast < 100 ? mm(sol.contrast) : Math.round(sol.contrast).toLocaleString('de-DE')), 'pro-only') +
      fact('Wechsel', 'in ' + state.changes.layers + ' Schichten, bis zu ' + state.changes.most + ' Filamente pro Schicht', 'pro-only');
    let plan = '';
    layerPlan().forEach(function (r) {
      plan += '<span class="chip" style="background:' + esc(r[0].hex) + '"></span>' + r[1] + (r[2] > r[1] ? '–' + r[2] : '') + ' ' + esc(r[0].name) + ' <small>' + esc(r[3]) + '</small> ';
    });
    html += '<span class="fact wide"><small>Querschnitt durch die Bildmitte, Höhe überhöht</small>' + crossSection() + '</span>';
    ['cyan', 'magenta', 'yellow'].forEach(function (name, i) {
      const chip = document.querySelector('#views [data-view="' + name + '"] .chip');
      if (chip && state.bands[i]) chip.style.background = state.bands[i].hex;
    });
    html += '<span class="fact wide pro-only"><small>Schichtaufbau</small><span class="plan">' + plan + '</span></span>';
    if (g.warn) html += '<span class="warn">' + g.warn + '</span>';
    if (sol.contrast < 4) html += '<span class="warn">Das Bild wird flau: Zwischen der hellsten und der dunkelsten Stelle liegt nur Faktor ' + mm(sol.contrast) + '. Schwarz oder Grau als zusätzliches Key-Filament anhaken<span class="pro-only"> oder „Relief max.“ erhöhen</span>.</span>';
    if (state.carrier.td < 1.5) html += '<span class="warn">' + esc(state.carrier.name) + ' lässt als Träger sehr wenig Licht durch (TD ' + mm(state.carrier.td) + ' mm). Nimm ein helleres Key-Filament dazu, am besten Weiß.</span>';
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
  /** TD-Treppe: ein einziges Teil, unabhängig vom Bild und von den gewählten Filamenten. */
  function stairsParts() {
    const v = read(), card = CL.tdStairs({ from: v.td_from, to: v.td_to, step: v.td_step });
    const m = CL.buildMeshes({ X: card.X, Y: card.Y, res: card.res, F: 0, sol: card.sol, h: 0.1, base: 0, tmax: 0 });
    return { list: [{ fil: { id: 'td-treppe', name: 'TD-Treppe', hex: '#cccccc' }, tris: m.carrier }], card: card };
  }
  const de = function (n) { return n.toFixed(1).replace('.', ','); };
  const com = function (n) { return String(Math.round(n * 100) / 100).replace('.', ','); };
  function tdSummary(c) {
    const n = c.values.length;
    return n + ' Stufen von ' + de(c.values[0]) + ' bis ' + de(c.values[n - 1]) + ' mm, ' + (c.X * c.res) + ' × ' + (c.Y * c.res) + ' mm, bis ' +
      de(c.maxHeight) + ' mm hoch, etwa ' + Math.max(1, Math.round(c.volume / 1000 * 1.24)) + ' g PLA.';
  }
  /** Zeigt unter den Feldern, was die TD-Treppe mit den eingetragenen Werten ergibt. */
  function tdInfo() {
    const from = parseFloat($('td_from').value), to = parseFloat($('td_to').value), step = parseFloat($('td_step').value);
    const vals = CL.tdValues(from, to, step), n = vals.length, cols = Math.min(10, n), rows = Math.ceil(n / cols);
    let vol = 0;
    // eine unvollständige letzte Reihe wird mit der Dicke der letzten Stufe aufgefüllt
    for (let i = 0; i < rows * cols; i++) vol += vals[Math.min(i, n - 1)] * 7.5 * 8;
    $('tdInfo').textContent = n + ' Stufen von ' + de(vals[0]) + ' bis ' + de(vals[n - 1]) + ' mm, ' + de(cols * 7.5) + ' × ' + (rows * 8) + ' mm, etwa ' +
      Math.max(1, Math.round(vol / 1000 * 1.24)) + ' g PLA.' + (n >= CL.TD_STAIRS_MAX ? ' Auf ' + CL.TD_STAIRS_MAX + ' Stufen begrenzt. Schritt vergrößern oder Bereich verkleinern.' : '');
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
    const L = ['CrydLitho – Druckinfo', '',
      'Größe: ' + (g.X * g.res).toFixed(1) + ' x ' + (g.Y * g.res).toFixed(1) + ' mm, Dicke bis ' + (state.zFlat + g.tmax).toFixed(2) + ' mm',
      'Schichthöhe: ' + g.h + ' mm, erste Schicht: ' + v.first + ' mm (im Slicer genau so einstellen)',
    ].concat(g.hz < g.h ? ['Feine Farbzone: von ' + n2(g.base) + ' bis ' + n2(state.zFlat) + ' mm Höhe einen Höhenbereich mit ' + n2(g.hz) + ' mm Schichthöhe anlegen'] : []).concat([
      'Füllung: 100 %, flach auf dem Druckbett drucken',
      'Filamentwechsel: ca. ' + state.changes.changes + ' in ' + state.changes.layers + ' Schichten, bis zu ' + state.changes.most + ' Filamente pro Schicht', '',
      'Alle STL-Dateien zusammen in den Slicer laden und als EIN Objekt mit mehreren Teilen importieren.',
      'Jedem Teil sein Filament zuweisen:']);
    list.forEach(function (p, i) { L.push('  ' + (i + 1) + '_' + p.fil.id + '.stl -> ' + p.fil.name + ' (TD ' + p.fil.td + ' mm, ' + p.fil.hex + ')'); });
    L.push('', 'Schichtaufbau:');
    layerPlan().forEach(function (r) { L.push('  Schicht ' + r[1] + '-' + r[2] + ': ' + r[0].name + ' ' + r[3]); });
    return L.join('\r\n');
  }
  function runExport(kind) {
    if (!state) return;
    const cal = kind === 'cal';
    const msg = $(cal ? 'tdMsg' : 'exportMsg'), btns = document.querySelectorAll('#export3mf, #exportZip, #exportCal');
    btns.forEach(function (b) { b.disabled = true; });
    msg.textContent = 'Netze werden berechnet …';
    setTimeout(async function () {
      try {
        const g = state.g, stairs = cal ? stairsParts() : null, all = cal ? stairs.list : parts();
        const list = all.filter(function (p) { return p.tris.length; });
        const skipped = all.filter(function (p) { return !p.tris.length; }).map(function (p) { return p.fil.name; });
        const stem = cal ? 'crydlitho_td_treppe' : 'crydlitho_' + Math.round(g.X * g.res) + 'x' + Math.round(g.Y * g.res) + 'mm';
        let tris = 0;
        list.forEach(function (p) { tris += p.tris.length / 9; });
        if (kind === '3mf' || cal) {
          const pl = list.map(function (p) { return { name: p.fil.name, hex: p.fil.hex, tris: p.tris }; });
          // Feine Farbzone: Höhenbereich mit der halben Schichthöhe für OrcaSlicer / Bambu Studio mitgeben
          const fine = !cal && g.hz < g.h ? CL.ranges3mf([{ min: g.base, max: state.zFlat, layer: g.hz }]) : null;
          const files = CL.files3mf(CL.model3mf(pl, stem), CL.config3mf(pl, stem), fine);
          msg.textContent = '3MF wird gepackt …';
          for (const f of files) { const c = await deflate(f.data); if (c) f.comp = c; }
          download(CL.zipParts(files), stem + '.3mf', 'model/3mf');
        } else {
          const files = list.map(function (p, i) { return { name: (i + 1) + '_' + p.fil.id + '.stl', data: CL.stl(p.tris) }; });
          files.push({ name: 'DRUCKINFO.txt', data: new TextEncoder().encode(printInfo(list)) });
          download(CL.zipParts(files), stem + '.zip', 'application/zip');
        }
        if (cal) {
          const c = stairs.card;
          msg.textContent = 'Fertig. ' + tdSummary(c) + ' ' + tris.toLocaleString('de-DE') + ' Dreiecke.';
        } else {
          msg.textContent = 'Fertig. Filament-Slots: ' + list.map(function (p, i) { return (i + 1) + ' = ' + p.fil.name; }).join(', ') + '. ' +
            tris.toLocaleString('de-DE') + ' Dreiecke.' + (g.hz < g.h ? ' Feine Farbzone: Im Slicer prüfen, ob von ' + com(g.base) + ' bis ' + com(state.zFlat) + ' mm ein Höhenbereich mit ' + com(g.hz) + ' mm Schichthöhe angelegt ist, sonst von Hand anlegen.' : '') + (skipped.length ? ' Für dieses Bild nicht benötigt: ' + skipped.join(', ') + '.' : '');
        }
      } catch (e) {
        msg.textContent = 'Export fehlgeschlagen: ' + e.message;
      }
      btns.forEach(function (b) { b.disabled = false; });
    }, 30);
  }

  // ---------- Automatische Optimierung ----------
  /** Optimierung verwerfen, wenn Bild oder Filamente sich ändern – sie galt für die alten. */
  function clearOpt() {
    if (!(parseFloat($('auto_zone').value) > 0)) return;
    apply({ auto_zone: 0, auto_range: 0 });
    clearAlt();
    $('optMsg').textContent = 'Bild oder Filamente wurden geändert, die Optimierung ist zurückgesetzt.';
  }
  /**
   * Probiert Schichtzahl der Farbzone und Reliefdicke durch und übernimmt die beste Kombination.
   *
   * Bewertung je Variante: Farbabweichung (CL.rate) + Gewicht × Dicke + Gewicht × Filamentwechsel.
   * Die Farbabweichung misst jede Variante gegen dasselbe Zielbild, nämlich das Bild bei einem
   * Helligkeitsumfang von 1 : 12. Ein flaues Bild kostet damit von selbst, in denselben Einheiten wie ein
   * Farbfehler, und mehr Umfang als 1 : 12 bringt nichts mehr ein. Gegen das unveränderte Original zu
   * messen ginge nicht: Dort gewinnt immer das dickste Relief, weil nur das Schwarz dunkler wird.
   *
   * Ablauf: erst das ganze Raster in grober Auflösung, dann die drei besten in voller Auflösung.
   * Aus demselben Raster fallen die Vorschläge für die beiden anderen Ziele ab.
   */
  const GOALS = ['Ausgewogen', 'Möglichst dünn und schnell', 'Möglichst farbtreu'];
  // Gewichte in Einheiten der Farbabweichung: je mm Dicke, je Filamentwechsel
  const GOAL_W = [[0.012, 0.0008], [0.08, 0.004], [0.003, 0.0002]];
  const REF_CONTRAST = 12, FLAT = 4; // FLAT: Schwelle der Warnung „Das Bild wird flau“ in info()
  let optRun = null; // laufende Optimierung, zum Abbrechen

  function clearAlt() { $('optAlt').textContent = ''; }
  /** Variante übernehmen: im Profi-Modus in die Felder, sonst als Vorgabe für die Automatik. */
  function applyVariant(e, pro, tmin) {
    apply(pro ? { zone: e.zone, tmax: e.tmaxField } : { auto_zone: e.zone, auto_range: e.range });
    compute();
  }
  const variantLine = function (e, tmin) {
    return e.zone + ' Schichten Farbzone, Relief bis ' + com(tmin + e.range) + ' mm · ' + de(e.thick) + ' mm dick · ca. ' + e.changes + ' Wechsel · 1 : ' + de(e.contrast);
  };
  /**
   * Vorschläge für alle drei Ziele unter dem Knopf, immer drei Zeilen. goal = Ziel, dessen Vorschlag gerade
   * übernommen ist. Kommt ein anderes Ziel auf dieselbe Einstellung, steht das dabei statt eines Knopfs.
   */
  function showAlternatives(picks, goal, pro, tmin) {
    const box = $('optAlt');
    clearAlt();
    const same = function (a, b) { return a.zone === b.zone && Math.abs(a.range - b.range) < 1e-6; };
    picks.forEach(function (e, i) {
      const row = document.createElement('div'), text = document.createElement('div'), name = document.createElement('strong'), nums = document.createElement('span');
      row.className = 'alt';
      name.textContent = GOALS[i];
      // Ergibt ein anderes Ziel dieselbe Einstellung wie das übernommene, ist es damit auch schon übernommen
      const twin = i !== goal && same(e, picks[goal]);
      nums.textContent = variantLine(e, tmin) + (twin ? ' · gleiche Einstellung wie „' + GOALS[goal] + '“' : '');
      text.appendChild(name); text.appendChild(nums); row.appendChild(text);
      if (i === goal || twin) {
        const on = document.createElement('span');
        on.className = 'alt-on'; on.textContent = 'übernommen';
        row.appendChild(on);
      } else {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = 'Übernehmen';
        b.setAttribute('aria-label', GOALS[i] + ' übernehmen');
        b.addEventListener('click', function () {
          applyVariant(e, pro, tmin);
          showAlternatives(picks, i, pro, tmin);
          $('optMsg').textContent = 'Übernommen: ' + variantLine(e, tmin) + '.';
        });
        row.appendChild(b);
      }
      box.appendChild(row);
    });
  }

  /** Läuft in jedem Rechen-Worker: Bild merken, dann Varianten lösen und bewerten. */
  function workerMain() {
    let img = null;
    self.onmessage = function (ev) {
      const m = ev.data;
      if (m.img) { img = m.img; return; }
      try {
        const sol = self.CL.solve(img, m.p);
        self.postMessage({ id: m.id, err: self.CL.rate(img, sol, m.ref), changes: self.CL.countChanges(sol).changes, contrast: sol.contrast });
      } catch (e) {
        self.postMessage({ id: m.id, error: String((e && e.message) || e) });
      }
    };
  }
  /**
   * Rechen-Worker für die Optimierung: verteilen die Varianten auf mehrere Prozessorkerne und laufen auch
   * weiter, wenn das Fenster im Hintergrund liegt. Der Code kommt als Blob aus den geladenen Modulen, damit
   * es auch mit einer lokal geöffneten index.html geht. Rückgabe null, wenn der Browser das nicht kann.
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
          w.worker.postMessage({ id: j.id, p: j.p, ref: REF_CONTRAST });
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
        w.worker.onerror = function (ev) { if (ev.preventDefault) ev.preventDefault(); fail('Rechen-Worker nicht nutzbar'); };
        workers.push(w);
      }
      return {
        size: n,
        image: function (img) { workers.forEach(function (w) { w.worker.postMessage({ img: img }); }); },
        run: function (p) {
          return new Promise(function (resolve, reject) {
            if (closed) { reject(new Error('geschlossen')); return; }
            queue.push({ id: ++seq, p: p, resolve: resolve, reject: reject });
            pump();
          });
        },
        close: function () {
          if (closed) return;
          closed = true;
          workers.forEach(function (w) { w.worker.terminate(); });
          URL.revokeObjectURL(url);
          fail('abgebrochen');
        },
      };
    } catch (e) {
      return null;
    }
  }

  /** Vorschlag, Key-Filamente wegzulassen: eigene Zeile über den Zielen, ein Klick hakt sie ab und übernimmt. */
  function showKeyAdvice(sub, ref, pro, tmin) {
    const names = sub.off.map(function (n) { return LABEL[n]; }).join(' und ');
    const pct = function (e) { return (e.err * 100).toFixed(1).replace('.', ','); };
    const row = document.createElement('div'), text = document.createElement('div'), name = document.createElement('strong'), nums = document.createElement('span'), b = document.createElement('button');
    row.className = 'alt alt-key';
    name.textContent = 'Besser ohne ' + names;
    nums.textContent = variantLine(sub.e, tmin) + ' · Farbabweichung ' + pct(sub.e) + ' statt ' + pct(ref) + ', ' + sub.e.changes + ' statt ' + ref.changes + ' Wechsel';
    b.type = 'button'; b.textContent = names + ' abwählen';
    b.setAttribute('aria-label', names + ' abwählen und diese Einstellung übernehmen');
    b.addEventListener('click', function () {
      const a = {};
      sub.off.forEach(function (n) { a[n + '_on'] = false; });
      apply(a);
      applyVariant(sub.e, pro, tmin);
      clearAlt();
      $('optMsg').textContent = 'Übernommen ohne ' + names + ': ' + variantLine(sub.e, tmin) + '. Für die Vorschläge zu den anderen Zielen die Optimierung noch einmal starten.';
    });
    text.appendChild(name); text.appendChild(nums); row.appendChild(text); row.appendChild(b);
    $('optAlt').insertBefore(row, $('optAlt').firstChild);
  }

  async function optimise() {
    if (!state) return;
    const btn = $('optimise'), msg = $('optMsg');
    if (optRun) { optRun.cancel = true; if (optRun.pool) optRun.pool.close(); return; }
    const run = optRun = { cancel: false, pool: makePool() };
    btn.textContent = 'Abbrechen';
    clearAlt();
    try {
      const v = read();
      const plain = Object.assign({}, v, { auto_zone: 0, auto_range: 0 });
      const base = v.pro ? v : Object.assign({}, v, autoSettings(plain));
      // erst grob: reicht zum Vergleichen und ist viel schneller
      const coarse = Object.assign({}, base, { res: Math.max(base.res, 0.5) });
      const gC = geometry(coarse), dataC = readPixels(gC, coarse);
      const params = function (g, zone, range, vv) {
        const f = filaments(vv || v, zone);
        return { carrier: f.carrier, bands: f.bands, zone: zone, tau: v.tau / 100, k: v.power, h: g.hz, tmin: g.tmin, tmax: g.tmin + range, m: g.m, dither: base.dither };
      };
      const variant = function (g, zone, range, r) {
        return { zone: zone, range: range, err: r.err, changes: r.changes, contrast: r.contrast,
          thick: g.base + zone * g.hz + g.tmin + range, tmaxField: Math.round((g.tmin - g.coverRelief + range) * 100) / 100 };
      };
      const pause = function () { return new Promise(function (res) { setTimeout(res, 0); }); };
      /**
       * Rechnet eine Liste von Varianten [Farbzone, Relief]: verteilt auf die Worker, sonst nacheinander hier.
       * Rückgabe in der Reihenfolge der Liste, oder null nach Abbruch.
       */
      const runList = async function (g, data, list, label, vv) {
        const img = { w: g.iw, h: g.ih, data: data }, out = new Array(list.length);
        let done = 0;
        if (run.pool) {
          try {
            run.pool.image(img);
            msg.textContent = label(0, list.length, run.pool.size);
            // die aufwendigen Varianten (viele Schichten) zuerst, die leichten füllen am Ende die Lücken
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
            run.pool.close(); run.pool = null; // Worker nicht nutzbar: ohne sie weiterrechnen
          }
        }
        for (let i = 0; i < list.length; i++) {
          if (!out[i]) {
            const sol = CL.solve(img, params(g, list[i][0], list[i][1], vv));
            out[i] = variant(g, list[i][0], list[i][1], { err: CL.rate(img, sol, REF_CONTRAST), changes: countChanges(sol).changes, contrast: sol.contrast });
          }
          msg.textContent = label(i + 1, list.length, 1);
          await pause();
          if (run.cancel) return null;
        }
        return out;
      };
      const cancelled = function () { msg.textContent = 'Abgebrochen. Die Einstellungen sind unverändert.'; };
      const score = function (e, goal) { return e.err + GOAL_W[goal][0] * e.thick + GOAL_W[goal][1] * e.changes; };
      // Eine Variante unter 1 : 4 gewinnt nur, wenn keine andere darüber liegt
      const better = function (a, b, goal) { return (a.contrast >= FLAT) !== (b.contrast >= FLAT) ? a.contrast >= FLAT : score(a, goal) < score(b, goal); };

      // Raster. Gründlich: alle Schichtzahlen der Farbzone, Relief in 0,2-mm-Schritten zwischen 0,8 und 3 mm.
      // Schnell: jede zweite Schichtzahl, Relief in 0,4-mm-Schritten ab 1 mm – etwa ein Viertel der Varianten.
      const makeGrid = function (quick) {
        const zones = [], ranges = [], grid = [];
        for (let z = base.fine ? 4 : 2; z <= (base.fine ? ZONE_MAX_FINE : ZONE_MAX); z += (base.fine ? 2 : 1) * (quick ? 2 : 1)) zones.push(z);
        for (let r = quick ? 1.0 : 0.8; r <= 3.0001; r += quick ? 0.4 : 0.2) { const q = Math.round(Math.round(r / gC.h) * gC.h * 1000) / 1000; if (q > 0 && ranges.indexOf(q) < 0) ranges.push(q); }
        // Relief außen, Schichtzahl innen: ohne Worker wechseln so schnelle und langsame Varianten ab
        for (const r of ranges) for (const z of zones) grid.push([z, r]);
        return grid;
      };
      const grid = makeGrid(v.search === 0);
      const total = grid.length;
      const table = await runList(gC, dataC, grid, function (n, of, cores) {
        return 'Rechne Variante ' + n + ' von ' + of + (cores > 1 ? ' auf ' + cores + ' Prozessorkernen' : '') + ' …';
      });
      if (!table) { cancelled(); return; }
      const pickFor = function (goal) { return table.reduce(function (a, b) { return better(b, a, goal) ? b : a; }); };

      // Die drei besten für das gewählte Ziel in voller Auflösung nachrechnen, dazu die aktuellen Einstellungen
      const goal = GOAL_W[v.goal] ? v.goal : 0;
      const top = table.slice().sort(function (a, b) { return better(a, b, goal) ? -1 : better(b, a, goal) ? 1 : 0; }).slice(0, 3);
      msg.textContent = 'Prüfe die besten Varianten in voller Auflösung …';
      await pause();
      const gF = geometry(base), dataF = readPixels(gF, base);
      const check = [[Math.max(2, Math.round(base.zone)), Math.max(gF.h, Math.round((gF.tmax - gF.tmin) * 1000) / 1000)]].concat(top.map(function (c) { return [c.zone, c.range]; }));
      const full = await runList(gF, dataF, check, function () { return 'Prüfe die besten Varianten in voller Auflösung …'; });
      if (!full) { cancelled(); return; }
      const before = full[0];
      let best = null;
      full.slice(1).forEach(function (e) { if (!best || better(e, best, goal)) best = e; });
      if (!better(best, before, goal)) best = before; // nichts verschlechtern

      applyVariant(best, v.pro, gF.tmin);
      const pct = function (e) { return (e.err * 100).toFixed(1).replace('.', ','); };
      msg.textContent = (best === before ? 'Die aktuellen Einstellungen sind für dieses Ziel schon die besten: ' : 'Übernommen: ') + variantLine(best, gF.tmin) +
        ', Farbabweichung ' + pct(best) + (best === before ? '' : ' (vorher ' + pct(before) + ')') + '. ' + total +
        ' Varianten gerechnet. Die Abweichung ist ein Rechenwert des Farbmodells (kleiner = näher am Bild), kein Messwert.';
      const picks = GOALS.map(function (_, i) { return i === goal ? best : pickFor(i); });
      showAlternatives(picks, goal, v.pro, gF.tmin);

      // Key-Filamente: Wird das Bild besser, wenn eines der zusätzlichen wegbleibt? Der Träger (das
      // lichtdurchlässigste angehakte) bleibt immer, sonst würde das ganze Bild dunkler, und das misst die
      // Wertung nicht. Jede kleinere Auswahl bekommt das grobe Raster; verglichen wird mit dem besten Ergebnis der aktuellen Auswahl bei
      // gleicher Auflösung. Vorgeschlagen wird nur, was die Wertung um mehr als 2 % verbessert.
      const keysOn = ['white', 'grey', 'black'].filter(function (n) { return v[n + '_on']; });
      if (keysOn.length > 1) {
        const done = msg.textContent, ref = pickFor(goal), small = makeGrid(true);
        let bestSub = null, stopped = false;
        const extra = keysOn.slice().sort(function (a, b) { return v[b + '_td'] - v[a + '_td']; }).slice(1);
        for (let mask = 0; mask < (1 << extra.length) - 1 && !stopped; mask++) {
          const vv = Object.assign({}, v), off = [];
          extra.forEach(function (n, i) { if (!(mask & (1 << i))) { vv[n + '_on'] = false; off.push(n); } });
          const t = await runList(gC, dataC, small, function (n, of) { return 'Prüfe Key-Filamente (ohne ' + off.map(function (x) { return LABEL[x]; }).join(' und ') + '): Variante ' + n + ' von ' + of + ' …'; }, vv);
          if (!t) { stopped = true; break; }
          const e = t.reduce(function (a, b) { return better(b, a, goal) ? b : a; });
          if (!bestSub || better(e, bestSub.e, goal)) bestSub = { e: e, off: off };
        }
        if (stopped) msg.textContent = done + ' Die Prüfung der Key-Filamente wurde abgebrochen.';
        else if (bestSub && better(bestSub.e, ref, goal) && score(ref, goal) - score(bestSub.e, goal) > 0.02 * score(ref, goal)) {
          msg.textContent = done;
          showKeyAdvice(bestSub, ref, v.pro, gF.tmin);
        } else msg.textContent = done + ' Key-Filamente geprüft: Mit weniger davon wird dieses Bild nicht besser.';
      }
    } catch (e) {
      msg.textContent = 'Optimierung fehlgeschlagen: ' + e.message;
    } finally {
      if (run.pool) run.pool.close();
      optRun = null;
      btn.textContent = 'Beste Einstellungen finden';
    }
  }
  $('optimise').addEventListener('click', optimise);

  // ---------- Ausschnitt und Maße ----------
  let aspect = 1;
  const numOf = function (id) { return parseFloat($(id).value); };
  function syncAspect() { const w = numOf('width'), h = numOf('height'); if (w > 0 && h > 0) aspect = h / w; }
  /** Höhe ans Bildformat anpassen und Ausschnitt zurücksetzen. */
  function fitToImage() {
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    const w = numOf('width') > 0 ? numOf('width') : DEFAULTS.width;
    // Ein festes Format (z. B. LED-Platten) bleibt stehen, nur der Ausschnitt wird zurückgesetzt
    if ($('format').value) apply({ zoom: 1, rot: 0, offX: 0, offY: 0 });
    else apply({ height: Math.round(w * sh / sw * 10) / 10, zoom: 1, rot: 0, offX: 0, offY: 0 });
    syncAspect();
  }
  /** Format-Auswahl zeigt das Format, das gerade zu Breite und Höhe passt, sonst „Frei“. */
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
      // Bewegung vom Rahmen in die (gedrehten) Bildachsen umrechnen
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

  // ---------- Ereignisse ----------
  // Fragezeichen klappen ihre Erklärung auf und zu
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
  // Regler auf den Startwert zurück; der Fokus geht auf den Regler, weil der Knopf danach verschwindet
  document.querySelectorAll('.rst').forEach(function (b) {
    b.addEventListener('click', function () {
      const k = b.dataset.reset, a = {};
      a[k] = DEFAULTS[k]; apply(a);
      const r = document.querySelector('input[data-p="' + k + '"]'); if (r) r.focus();
      compute();
    });
  });
  // Feine Farbzone an/aus: Schichtzahl mitziehen, damit die Zone etwa gleich dick bleibt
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

  load();
  syncKit();
  tdInfo();
  window.addEventListener('pageshow', function () { load(); syncKit(); tdInfo(); compute(); });
  source = demoImage();
  syncAspect();
  compute();
})();
