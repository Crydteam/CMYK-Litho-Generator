/* CrydLitho – Oberfläche */
(function () {
  'use strict';
  const CL = window.CL;
  const $ = function (id) { return document.getElementById(id); };
  const STORE = 'crydlitho.settings.v1';
  const NAMES = ['white', 'cyan', 'magenta', 'yellow'];
  const LABEL = { white: 'Weiß', cyan: 'Cyan', magenta: 'Magenta', yellow: 'Gelb' };

  // Startwerte – TD bitte durch die Werte der eigenen Filamente ersetzen
  const DEFAULTS = {
    mirror: false, ev: 0, contrast: 1, sat: 1,
    white_hex: '#ffffff', white_name: 'Weiß', white_td: 4.0,
    cyan_hex: '#0086d6', cyan_name: 'Cyan', cyan_td: 7.2,
    magenta_hex: '#ec008c', magenta_name: 'Magenta', magenta_td: 3.9,
    yellow_hex: '#f4ee2a', yellow_name: 'Gelb', yellow_td: 6.2,
    tau: 5, power: 3,
    width: 100, frame: 2, res: 0.25, cell: 0.8,
    layer: 0.1, first: 0.2, baseLayers: 1, N: 5, tmin: 0.2, tmax: 2.4, dither: true,
  };

  const inputs = Array.prototype.slice.call(document.querySelectorAll('[data-p]'));
  let source = null, view = 'sim', state = null, timer = 0;

  // ---------- Einstellungen ----------
  function load() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { /* ohne Speicher weiter */ }
    apply(Object.assign({}, DEFAULTS, saved));
  }
  function apply(v) {
    inputs.forEach(function (el) {
      const k = el.dataset.p;
      if (!(k in v)) return;
      if (el.type === 'checkbox') el.checked = !!v[k]; else el.value = v[k];
    });
    showRanges();
  }
  function read() {
    const v = {};
    inputs.forEach(function (el) {
      const k = el.dataset.p;
      if (el.type === 'checkbox') v[k] = el.checked;
      else if (el.type === 'number' || el.type === 'range') {
        let n = parseFloat(el.value);
        if (!isFinite(n)) n = DEFAULTS[k];
        if (el.min !== '') n = Math.max(parseFloat(el.min), n);
        if (el.max !== '') n = Math.min(parseFloat(el.max), n);
        v[k] = n;
      } else v[k] = el.value;
    });
    try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* egal */ }
    return v;
  }
  function showRanges() {
    document.querySelectorAll('.row input[type=range]').forEach(function (r) {
      const v = parseFloat(r.value);
      r.nextElementSibling.textContent = r.dataset.p === 'ev' ? (v > 0 ? '+' : '') + v.toFixed(2) : Math.round(v * 100) + ' %';
    });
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
    img.onload = function () { URL.revokeObjectURL(url); source = img; $('fileName').textContent = 'Aktuell: ' + f.name; compute(); };
    img.onerror = function () { URL.revokeObjectURL(url); $('fileName').textContent = 'Dieses Bild konnte nicht gelesen werden.'; };
    img.src = url;
  }

  // ---------- Berechnung ----------
  function geometry(v) {
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    let res = v.res, warn = '';
    const estY = v.width * sh / sw;
    if ((v.width / res) * (estY / res) > 1.2e6) {
      res = Math.sqrt(v.width * estY / 1.2e6);
      warn = 'Auflösung auf ' + res.toFixed(2) + ' mm/px begrenzt, damit die Dateien handhabbar bleiben.';
    }
    const X = Math.max(8, Math.round(v.width / res));
    const F = Math.max(1, Math.min(Math.round(v.frame / res), Math.floor((X - 2) / 2)));
    const iw = X - 2 * F, ih = Math.max(1, Math.round(iw * sh / sw));
    const h = v.layer, N = Math.round(v.N);
    const tmin = Math.max(1, Math.round(v.tmin / h)) * h;
    const tmax = Math.max(tmin + h, Math.round(v.tmax / h) * h);
    return {
      X: X, Y: ih + 2 * F, F: F, iw: iw, ih: ih, res: res, warn: warn,
      m: Math.max(1, Math.round(v.cell / res)), h: h, N: N,
      base: v.first + (Math.round(v.baseLayers) - 1) * h, baseLayers: Math.round(v.baseLayers),
      tmin: tmin, tmax: tmax,
    };
  }

  function readPixels(g, v) {
    const c = document.createElement('canvas'); c.width = g.iw; c.height = g.ih;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.fillRect(0, 0, g.iw, g.ih);
    x.imageSmoothingQuality = 'high';
    if (v.mirror) { x.translate(g.iw, 0); x.scale(-1, 1); }
    x.drawImage(source, 0, 0, g.iw, g.ih);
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
    const v = read(), g = geometry(v);
    const data = readPixels(g, v);
    const fil = {};
    NAMES.forEach(function (n) { fil[n] = { hex: v[n + '_hex'], td: v[n + '_td'], name: v[n + '_name'] || LABEL[n] }; });
    const sol = CL.solve({ w: g.iw, h: g.ih, data: data }, {
      fil: fil, tau: v.tau / 100, k: v.power, N: g.N, h: g.h, tmin: g.tmin, tmax: g.tmax, m: g.m, dither: v.dither,
    });
    state = { v: v, g: g, data: data, sol: sol, fil: fil };
    render(); info();
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(compute, 140); }

  // ---------- Anzeige ----------
  function render() {
    const g = state.g, sol = state.sol, cv = $('view');
    cv.width = g.X; cv.height = g.Y;
    const ctx = cv.getContext('2d'), im = ctx.createImageData(g.X, g.Y), d = im.data;
    const to8 = function (lin) { return Math.round(CL.linToSrgb(lin) * 255); };
    let frame = [40, 42, 48];
    if (view === 'sim') frame = sol.frameSim.map(to8);
    if (view === 'relief') frame = [0, 0, 0];
    const tint = view === 'cyan' || view === 'magenta' || view === 'yellow' ? CL.hexToLin(state.fil[view].hex) : null;
    const cnt = tint ? sol.counts[NAMES.indexOf(view) - 1] : null;
    for (let j = 0; j < g.Y; j++) for (let i = 0; i < g.X; i++) {
      const o = (j * g.X + i) * 4, ii = i - g.F, jj = j - g.F;
      let r = frame[0], gr = frame[1], b = frame[2];
      if (ii >= 0 && jj >= 0 && ii < g.iw && jj < g.ih) {
        const q = jj * g.iw + ii;
        if (view === 'sim') { r = to8(sol.sim[q * 3]); gr = to8(sol.sim[q * 3 + 1]); b = to8(sol.sim[q * 3 + 2]); }
        else if (view === 'orig') { r = to8(state.data[q * 3]); gr = to8(state.data[q * 3 + 1]); b = to8(state.data[q * 3 + 2]); }
        else if (view === 'relief') { r = gr = b = Math.round(255 * (1 - (sol.relief[q] - g.tmin) / (g.tmax - g.tmin))); }
        else {
          const a = cnt[((jj / sol.m) | 0) * sol.bx + ((ii / sol.m) | 0)] / g.N;
          r = to8(1 + (tint[0] - 1) * a); gr = to8(1 + (tint[1] - 1) * a); b = to8(1 + (tint[2] - 1) * a);
        }
      }
      d[o] = r; d[o + 1] = gr; d[o + 2] = b; d[o + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
    // scharf vergrößern, weich verkleinern
    cv.style.imageRendering = g.X < cv.clientWidth ? 'pixelated' : 'auto';
  }

  function layerPlan() {
    const g = state.g, b = g.baseLayers, N = g.N, rl = Math.round(g.tmax / g.h);
    const rows = [['white', 1, b, 'Basis']];
    ['cyan', 'magenta', 'yellow'].forEach(function (n, i) { rows.push([n, b + i * N + 1, b + (i + 1) * N, '+ Weiß']); });
    rows.push(['white', b + 3 * N + 1, b + 3 * N + rl, 'Relief']);
    return rows;
  }
  function info() {
    const g = state.g, sol = state.sol, zFlat = g.base + 3 * g.N * g.h;
    const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    let html = '<span>Größe <b>' + (g.X * g.res).toFixed(1) + ' × ' + (g.Y * g.res).toFixed(1) + ' mm</b></span>' +
      '<span>Dicke <b>' + (zFlat + g.tmin).toFixed(2) + ' – ' + (zFlat + g.tmax).toFixed(2) + ' mm</b></span>' +
      '<span>Relief <b>' + g.X + ' × ' + g.Y + ' px</b></span>' +
      '<span>Farbzellen <b>' + sol.bx + ' × ' + sol.by + '</b> à ' + (sol.m * g.res).toFixed(2) + ' mm</span>' +
      '<span>Helligkeitsumfang <b>1 : ' + sol.contrast.toFixed(1) + '</b></span>';
    html += '<span class="layers">Schichten:';
    layerPlan().forEach(function (r) {
      html += '<span class="chip" style="background:' + esc(state.fil[r[0]].hex) + '"></span>' + r[1] + (r[2] > r[1] ? '–' + r[2] : '') + ' ' + esc(state.fil[r[0]].name) + ' <small>' + r[3] + '</small>';
    });
    html += '</span>';
    if (g.warn) html += '<span class="warn">' + g.warn + '</span>';
    if (sol.contrast < 4) html += '<span class="warn">Geringer Helligkeitsumfang – „Relief max.“ erhöhen oder ein Weiß mit kleinerem TD verwenden.</span>';
    $('info').innerHTML = html;
  }

  // ---------- Export ----------
  function meshes() {
    const g = state.g;
    return CL.buildMeshes({ X: g.X, Y: g.Y, res: g.res, F: g.F, sol: state.sol, N: g.N, h: g.h, base: g.base, tmax: g.tmax });
  }
  function download(parts, name, type) {
    const url = URL.createObjectURL(new Blob(parts, { type: type })), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }
  function printInfo() {
    const g = state.g, v = state.v, zFlat = g.base + 3 * g.N * g.h;
    const L = ['CrydLitho – Druckinfo', '',
      'Größe: ' + (g.X * g.res).toFixed(1) + ' x ' + (g.Y * g.res).toFixed(1) + ' mm, Dicke bis ' + (zFlat + g.tmax).toFixed(2) + ' mm',
      'Schichthöhe: ' + g.h + ' mm, erste Schicht: ' + v.first + ' mm (im Slicer genau so einstellen)',
      'Füllung: 100 %, flach auf dem Druckbett drucken', '',
      'Alle STL-Dateien zusammen in den Slicer laden und als EIN Objekt mit mehreren Teilen importieren.',
      'Jedem Teil sein Filament zuweisen:'];
    NAMES.forEach(function (n, i) { L.push('  ' + (i + 1) + '_' + n + '.stl -> ' + state.fil[n].name + ' (TD ' + state.fil[n].td + ' mm, ' + state.fil[n].hex + ')'); });
    L.push('', 'Schichtaufbau:');
    layerPlan().forEach(function (r) { L.push('  Schicht ' + r[1] + '-' + r[2] + ': ' + state.fil[r[0]].name + ' ' + r[3]); });
    return L.join('\r\n');
  }
  function runExport(which) {
    if (!state) return;
    const msg = $('exportMsg'), btns = document.querySelectorAll('#exportZip, .single button');
    btns.forEach(function (b) { b.disabled = true; });
    msg.textContent = 'Netze werden berechnet …';
    setTimeout(function () {
      try {
        const m = meshes(), g = state.g;
        const stem = 'crydlitho_' + Math.round(g.X * g.res) + 'x' + Math.round(g.Y * g.res) + 'mm';
        if (which === 'zip') {
          const files = [], skipped = [];
          NAMES.forEach(function (n, i) {
            if (m[n].length) files.push({ name: (i + 1) + '_' + n + '.stl', data: CL.stl(m[n]) }); else skipped.push(LABEL[n]);
          });
          files.push({ name: 'DRUCKINFO.txt', data: new TextEncoder().encode(printInfo()) });
          download(CL.zipParts(files), stem + '.zip', 'application/zip');
          let tris = 0; NAMES.forEach(function (n) { tris += m[n].length / 9; });
          msg.textContent = 'Fertig: ' + (files.length - 1) + ' STL-Dateien, ' + tris.toLocaleString('de-DE') + ' Dreiecke.' +
            (skipped.length ? ' Nicht benötigt: ' + skipped.join(', ') + '.' : '');
        } else if (!m[which].length) {
          msg.textContent = LABEL[which] + ' wird für dieses Bild nicht benötigt.';
        } else {
          download([CL.stl(m[which])], stem + '_' + which + '.stl', 'model/stl');
          msg.textContent = 'Fertig: ' + LABEL[which] + ', ' + (m[which].length / 9).toLocaleString('de-DE') + ' Dreiecke.';
        }
      } catch (e) {
        msg.textContent = 'Export fehlgeschlagen: ' + e.message;
      }
      btns.forEach(function (b) { b.disabled = false; });
    }, 30);
  }

  // ---------- Ereignisse ----------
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
      document.querySelectorAll('#views button').forEach(function (o) { o.classList.toggle('on', o === b); });
      if (state) render();
    });
  });
  $('exportZip').addEventListener('click', function () { runExport('zip'); });
  document.querySelectorAll('[data-stl]').forEach(function (b) { b.addEventListener('click', function () { runExport(b.dataset.stl); }); });
  $('reset').addEventListener('click', function () { apply(DEFAULTS); compute(); });
  window.addEventListener('resize', function () { if (state) render(); });

  load();
  source = demoImage();
  compute();
})();
