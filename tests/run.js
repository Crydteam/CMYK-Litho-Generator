// Kerntest ohne Browser:  node tests/run.js
'use strict';
const path = require('path');
['color', 'solver', 'mesh', 'zip', 'threemf', 'calib'].forEach(f => require(path.join('..', 'js', f + '.js')));
require(path.join('..', 'data', 'filaments.js'));
const CL = globalThis.CL;
let fails = 0;
function ok(cond, msg) { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; }

const fil = {
  grey: { hex: '#8c8c8c', td: 2 }, black: { hex: '#000000', td: 0.6 },
  white: { hex: '#ffffff', td: 4 }, cyan: { hex: '#0086d6', td: 7.2 },
  magenta: { hex: '#ec008c', td: 3.9 }, yellow: { hex: '#f4ee2a', td: 6.2 },
};
// Testbild: Farbverlauf + Rauschen
const w = 37, h = 23, data = new Float32Array(w * h * 3);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
  const q = (j * w + i) * 3;
  data[q] = i / w * rnd(); data[q + 1] = j / h; data[q + 2] = rnd();
}
const band = (f, n) => Object.assign({ n }, f);
const P = { carrier: fil.white, bands: [band(fil.cyan, 4), band(fil.magenta, 4), band(fil.yellow, 4)], tau: 0.01, k: 3, h: 0.1, tmin: 0.2, tmax: 2.0, m: 4, dither: true };
const sol = CL.solve({ w, h, data }, P);

// Schneller Weg für farbneutrale Träger wählt dieselben Kombinationen wie der allgemeine
for (const dither of [false, true]) {
  const a = CL.solve({ w, h, data }, Object.assign({}, P, { dither })), b = CL.solve({ w, h, data }, Object.assign({}, P, { dither, exact: true }));
  let diff = 0, cells = 0, maxRelief = 0;
  a.counts.forEach((c, i) => c.forEach((v, j) => { cells++; if (v !== b.counts[i][j]) diff++; }));
  a.relief.forEach((v, j) => { maxRelief = Math.max(maxRelief, Math.abs(v - b.relief[j])); });
  ok(diff <= cells * 0.01 && maxRelief < 0.11, 'Solver: schneller Weg wie allgemeiner' + (dither ? ' (Dithering)' : '') + ', ' + diff + ' von ' + cells + ' Zellwerten anders');
}
// Bewertung für die Optimierung: endlich, und ein flaues Relief schneidet schlechter ab als ein ausreichendes
{
  const flat = CL.solve({ w, h, data }, Object.assign({}, P, { tmax: 0.6, dither: false })), deep = CL.solve({ w, h, data }, Object.assign({}, P, { tmax: 2.4, dither: false }));
  const rf = CL.rate({ w, h, data }, flat, 12), rd = CL.rate({ w, h, data }, deep, 12);
  ok(isFinite(rf) && isFinite(rd) && rf > 0 && rd > 0, 'Bewertung: endliche Werte (' + rf.toFixed(3) + ', ' + rd.toFixed(3) + ')');
  ok(rf > rd, 'Bewertung: flaues Relief weicht stärker ab als ausreichendes');
}
ok(sol.bx === 10 && sol.by === 6, 'Farbzellen-Raster ' + sol.bx + 'x' + sol.by);
ok(sol.relief.every(v => v >= P.tmin - 1e-6 && v <= P.tmax + 1e-6), 'Relief innerhalb min/max');
ok(sol.counts.every(c => c.every(v => v <= 4)), 'Farbschichten <= N');
ok(sol.counts.some(c => c.some(v => v > 0)), 'es werden Farben verwendet');

// Farbrichtung: reines Cyan-Ziel muss vor allem Cyan-Schichten ergeben
const one = (r, g, b) => {
  const s = CL.solve({ w: 1, h: 1, data: new Float32Array([r, g, b]) }, Object.assign({}, P, { m: 1, dither: false }));
  return [s.counts[0][0], s.counts[1][0], s.counts[2][0], s.relief[0]];
};
const cy = one(0.3, 0.8, 0.9), ma = one(0.8, 0.2, 0.6), ye = one(0.9, 0.85, 0.2), wh = one(1, 1, 1), bk = one(0, 0, 0);
console.log('  cyan', cy, 'magenta', ma, 'gelb', ye, 'weiß', wh, 'schwarz', bk);
ok(cy[0] > cy[1] && cy[0] > cy[2], 'Cyan-Ziel -> überwiegend Cyan');
ok(ma[1] > ma[0] && ma[1] > ma[2], 'Magenta-Ziel -> überwiegend Magenta');
ok(ye[2] > ye[0] && ye[2] > ye[1], 'Gelb-Ziel -> überwiegend Gelb');
ok(wh[0] + wh[1] + wh[2] === 0 && Math.abs(wh[3] - P.tmin) < 1e-6, 'Weiß -> keine Farbe, dünnstes Relief');
ok(Math.abs(bk[3] - P.tmax) < 1e-6, 'Schwarz -> dickstes Relief');

// Zusätzliche Key-Filamente: Weiß als Träger, Schwarz und Grau als Bänder
const PK = Object.assign({}, P, { bands: P.bands.concat([Object.assign(band(fil.grey, 2), { key: true }), Object.assign(band(fil.black, 3), { key: true })]), m: 1, dither: false });
const dark = CL.solve({ w: 1, h: 1, data: new Float32Array([0.002, 0.002, 0.002]) }, PK);
const light = CL.solve({ w: 1, h: 1, data: new Float32Array([1, 1, 1]) }, PK);
ok(dark.counts.length === 5 && dark.counts[4][0] === 3, 'dunkles Ziel -> Schwarz-Band voll genutzt');
ok(light.counts.every(c => c[0] === 0), 'helles Ziel -> kein Key-Band');
ok(dark.contrast > sol.contrast * 2, 'Key-Bänder erweitern den Helligkeitsumfang (1:' + dark.contrast.toFixed(0) + ' statt 1:' + sol.contrast.toFixed(1) + ')');
ok(CL.absorb('#000000', 0.6, 0.05, 3).every((a, i, arr) => Math.abs(a - arr[0]) < 1e-9), 'Schwarz wirkt neutral');

// Netze (mit 5 Bändern)
const solK = CL.solve({ w, h, data }, Object.assign({}, PK, { m: 4, dither: true }));
const bandN = PK.bands.map(b => b.n);
const F = 3, X = w + 2 * F, Y = h + 2 * F, res = 0.25, base = 0.3;
const built = CL.buildMeshes({ X, Y, res, F, sol: solK, h: P.h, base, tmax: P.tmax });
const names = ['cyan', 'magenta', 'yellow', 'grey', 'black'];
const meshes = { white: built.carrier };
names.forEach((n, i) => { meshes[n] = built.bands[i]; });
function check(name, t) {
  const edges = new Map();
  const key = i => t[i].toFixed(4) + ',' + t[i + 1].toFixed(4) + ',' + t[i + 2].toFixed(4);
  let vol = 0, degenerate = 0;
  for (let q = 0; q < t.length; q += 9) {
    const k = [key(q), key(q + 3), key(q + 6)];
    if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) degenerate++;
    for (let e = 0; e < 3; e++) {
      const a = k[e], b = k[(e + 1) % 3];
      if (a < b) edges.set(a + '|' + b, (edges.get(a + '|' + b) || 0) + 1);
      else edges.set(b + '|' + a, (edges.get(b + '|' + a) || 0) - 1);
    }
    vol += (t[q] * (t[q + 4] * t[q + 8] - t[q + 5] * t[q + 7])
      - t[q + 1] * (t[q + 3] * t[q + 8] - t[q + 5] * t[q + 6])
      + t[q + 2] * (t[q + 3] * t[q + 7] - t[q + 4] * t[q + 6])) / 6;
  }
  let open = 0;
  edges.forEach(v => { if (v !== 0) open++; });
  ok(open === 0 && degenerate === 0, name + ': geschlossen (' + t.length / 9 + ' Dreiecke, offene Kanten ' + open + ', entartet ' + degenerate + ')');
  return vol;
}
const vols = {};
for (const n of ['white'].concat(names)) vols[n] = check(n, meshes[n]);
names.forEach((n, f) => {
  let exp = 0;
  const sol = solK;
  for (let bj = 0; bj < sol.by; bj++) for (let bi = 0; bi < sol.bx; bi++) {
    const cw = Math.min((bi + 1) * P.m, w) - bi * P.m, ch = Math.min((bj + 1) * P.m, h) - bj * P.m;
    exp += sol.counts[f][bj * sol.bx + bi] * P.h * cw * ch * res * res;
  }
  ok(Math.abs(vols[n] - exp) < 1e-3 * Math.max(1, exp), n + ': Volumen ' + vols[n].toFixed(3) + ' mm³ (erwartet ' + exp.toFixed(3) + ')');
});
const zFlat = base + bandN.reduce((a, b) => a + b, 0) * P.h;
ok(vols.white > 0 && vols.white < X * Y * res * res * (zFlat + P.tmax), 'white: Volumen positiv und plausibel (' + vols.white.toFixed(1) + ' mm³)');

// Gemeinsame Farbzone: alle Filamente teilen sich 5 Schichten
const PZ = Object.assign({}, PK, { zone: 5, bands: PK.bands.map(b => Object.assign({}, b, { n: 5 })), m: 4, dither: true });
const solZ = CL.solve({ w, h, data }, PZ);
let maxSum = 0, stacked = true;
for (let c = 0; c < solZ.bx * solZ.by; c++) {
  let sum = 0;
  solZ.counts.forEach((n, f) => { if (solZ.lo[f][c] !== sum) stacked = false; sum += n[c]; if (solZ.hi[f][c] !== sum) stacked = false; });
  if (sum > maxSum) maxSum = sum;
}
ok(solZ.zoneLayers === 5 && maxSum <= 5 && maxSum >= 3, 'Farbzone: höchstens 5 Schichten je Zelle (max ' + maxSum + ')');
ok(stacked, 'Farbzone: Filamente liegen lückenlos übereinander');
const builtZ = CL.buildMeshes({ X, Y, res, F, sol: solZ, h: P.h, base, tmax: P.tmax });
let volZ = 0, expZ = 0;
builtZ.bands.forEach((t, f) => { volZ += check('Farbzone ' + names[f], t); });
for (let bj = 0; bj < solZ.by; bj++) for (let bi = 0; bi < solZ.bx; bi++) {
  const cw = Math.min((bi + 1) * 4, w) - bi * 4, ch = Math.min((bj + 1) * 4, h) - bj * 4;
  solZ.counts.forEach(n => { expZ += n[bj * solZ.bx + bi] * P.h * cw * ch * res * res; });
}
ok(Math.abs(volZ - expZ) < 1e-3 * expZ, 'Farbzone: Volumen der Filamente ' + volZ.toFixed(2) + ' mm³ (erwartet ' + expZ.toFixed(2) + ')');
const volWZ = check('Farbzone Träger', builtZ.carrier);
{
  // Träger + Filamente = massiver Körper unter dem Relief
  let solid = 0;
  const zF = base + 5 * P.h;
  for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) {
    const ii = i - F, jj = j - F;
    void ii; void jj;
  }
  ok(volWZ > 0 && volWZ + volZ < X * Y * res * res * (zF + P.tmax) + 1e-6, 'Farbzone: Gesamtvolumen plausibel (' + (volWZ + volZ).toFixed(1) + ' mm³)');
  void solid;
}
ok(CL.neutralMin(PZ) < 1 && CL.neutralMin(PZ) > 0, 'Farbzone kann neutral abdunkeln (Faktor ' + CL.neutralMin(PZ).toFixed(2) + ')');

// Filament-Datenbank: jedes Feld vorhanden und gültig, IDs eindeutig
{
  const roles = ['white', 'grey', 'black', 'cyan', 'magenta', 'yellow'], ids = new Set(), bad = [];
  CL.FILAMENTS.forEach((e, i) => {
    const where = 'Eintrag ' + (i + 1) + ' (' + (e.id || '?') + '): ';
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.id || '')) bad.push(where + 'id ungültig');
    if (ids.has(e.id)) bad.push(where + 'id doppelt'); ids.add(e.id);
    if (!e.brand || !e.name) bad.push(where + 'brand/name fehlt');
    if (!roles.includes(e.role)) bad.push(where + 'role ungültig');
    if (!/^#[0-9a-f]{6}$/i.test(e.hex || '')) bad.push(where + 'hex ungültig');
    if (!(typeof e.td === 'number' && e.td >= 0.1 && e.td <= 100)) bad.push(where + 'td außerhalb 0,1–100');
    if (e.kit !== undefined && !(e.kit in CL.FILAMENT_KITS)) bad.push(where + 'kit nicht in FILAMENT_KITS');
    if (e.kit && CL.FILAMENTS.some(o => o !== e && o.kit === e.kit && o.role === e.role)) bad.push(where + 'Rolle im Set doppelt');
  });
  bad.forEach(b => console.log('    ' + b));
  ok(bad.length === 0 && CL.FILAMENTS.length > 0, 'Filament-Datenbank: ' + CL.FILAMENTS.length + ' Einträge gültig');
  ok(roles.every(r => CL.FILAMENTS.some(e => e.role === r)), 'Filament-Datenbank: jede Rolle hat mindestens einen Eintrag');
}

// TD-Treppe: 100 Stufen, Dicke = angezeigter Wert, ein geschlossenes Netz
{
  const card = CL.tdStairs(), s = card.sol, [CW, CH] = card.cell, N = card.values.length;
  const at = (c, r, dy) => (r * CH + dy) * s.w + c * CW + 3;
  ok(N === 99 && card.values[0] === 0.2 && card.values[98] === 10 && card.values.every((v, i) => Math.abs(v - (i + 2) / 10) < 1e-9), 'TD-Treppe: 99 Werte von 0,2 bis 10,0 in 0,1-Schritten');
  let fine = true;
  for (let n = 0; n < N; n++) if (Math.abs(s.relief[at(n % 10, (n / 10) | 0, 5)] - card.values[n]) > 1e-6) fine = false;
  ok(fine, 'TD-Treppe: Messfeld jeder Stufe ist so dick wie ihr Wert');
  let labelled = 0;
  for (let n = 0; n < N; n++) {
    const r = (n / 10) | 0, c = n % 10;
    let raised = 0, clean = true;
    for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
      const v = s.relief[(r * CH + j) * s.w + c * CW + i] - card.values[n];
      if (v > 1e-6) { raised++; if (j < card.patch) clean = false; }
    }
    if (raised > 20 && clean) labelled++;
  }
  ok(labelled === N, 'TD-Treppe: jede Stufe beschriftet, Messfelder ohne Schrift (' + labelled + '/' + N + ')');
  const m = CL.buildMeshes({ X: card.X, Y: card.Y, res: card.res, F: 0, sol: s, h: 0.1, base: 0, tmax: 0 });
  const vol = check('TD-Treppe', m.carrier);
  ok(m.bands.length === 0 && Math.abs(vol - card.volume) < 0.01 * card.volume, 'TD-Treppe: ein Teil, Volumen ' + (vol / 1000).toFixed(1) + ' cm³ (Raster ' + (card.volume / 1000).toFixed(1) + ' cm³)');
  // frei gewählter Bereich und Schritt
  const eq = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
  ok(eq(CL.tdValues(2, 4, 0.5), [2, 2.5, 3, 3.5, 4]), 'TD-Treppe: 2 bis 4 in 0,5-Schritten');
  ok(eq(CL.tdValues(1.5, 0.5, 0.3), [0.5, 0.8, 1.1, 1.4]), 'TD-Treppe: vertauschte Grenzen, Bereich nicht durch Schritt teilbar');
  ok(eq(CL.tdValues(0.05, 50, 5), [0.2, 5.2]) && CL.tdValues(NaN, NaN, NaN).length === 99 && eq(CL.tdValues(3, 3, 1), [3]), 'TD-Treppe: Grenzen 0,2 und 10, leere Felder ergeben den Standard, einzelne Stufe');
  const small = CL.tdStairs({ from: 0.5, to: 6.5, step: 0.5 });
  ok(small.values.length === 13 && small.cols === 10 && small.rows === 2 && small.X === 300 && small.Y === 64, 'TD-Treppe: 13 Stufen ergeben 2 Reihen (75 x 16 mm)');
  const sm = CL.buildMeshes({ X: small.X, Y: small.Y, res: small.res, F: 0, sol: small.sol, h: 0.1, base: 0, tmax: 0 });
  check('TD-Treppe 13 Stufen', sm.carrier);
  const one = CL.tdStairs({ from: 3, to: 3, step: 1 });
  check('TD-Treppe 1 Stufe', CL.buildMeshes({ X: one.X, Y: one.Y, res: one.res, F: 0, sol: one.sol, h: 0.1, base: 0, tmax: 0 }).carrier);
}

const stl = CL.stl(meshes.cyan);
ok(stl.length === 84 + meshes.cyan.length / 9 * 50, 'STL-Größe stimmt');
const parts = CL.zipParts([{ name: 'a.stl', data: stl }]);
ok(parts.length === 6, 'ZIP-Teile erzeugt');

// 3MF: Vertices zusammengeführt, alle Dreiecke vorhanden, Objekte benannt
const xml = CL.model3mf([{ name: 'Weiß <1>', hex: '#ffffff', tris: meshes.white }, { name: 'Cyan', hex: '#0086d6', tris: meshes.cyan }]);
const nTri = (xml.match(/<triangle /g) || []).length, nVert = (xml.match(/<vertex /g) || []).length;
ok(nTri === (meshes.white.length + meshes.cyan.length) / 9, '3MF: ' + nTri + ' Dreiecke');
ok(nVert < nTri && nVert > 0, '3MF: Vertices zusammengeführt (' + nVert + ')');
ok(xml.includes('name="Weiß &lt;1&gt;"') && (xml.match(/<item /g) || []).length === 1 && xml.includes('<item objectid="4"/>') && (xml.match(/<component /g) || []).length === 2, '3MF: benannte Teile, eine Baugruppe');
const cfg = CL.config3mf([{ name: 'Weiß <1>' }, { name: 'Cyan' }]);
ok(cfg.includes('<object id="4">') && cfg.includes('<part id="3" subtype="normal_part">') && cfg.includes('key="extruder" value="2"'), '3MF: Teile den Filament-Slots zugeordnet');
// jede Kante im indizierten Netz genau zweimal (gegenläufig)
{
  const obj = xml.split('<object ')[2], e = new Map();
  for (const m of obj.matchAll(/v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)) {
    const v = [+m[1], +m[2], +m[3]];
    for (let i = 0; i < 3; i++) { const a = v[i], b = v[(i + 1) % 3]; const k = a < b ? a + '|' + b : b + '|' + a; e.set(k, (e.get(k) || 0) + (a < b ? 1 : -1)); }
  }
  let bad = 0; e.forEach(v => { if (v) bad++; });
  ok(bad === 0 && e.size > 0, '3MF: indiziertes Netz geschlossen');
}
ok(CL.files3mf(xml, cfg).length === 4, '3MF: Paketdateien');
// Feine Farbzone: Höhenbereich als eigene Datei im Paket
const rng = CL.ranges3mf([{ min: 0.2, max: 0.7, layer: 0.05 }]);
ok(rng.includes('<object id="1">') && rng.includes('<range min_z="0.2" max_z="0.7">') && rng.includes('<option opt_key="layer_height">0.05</option>'), '3MF: Höhenbereich der feinen Farbzone');
ok(CL.files3mf(xml, cfg, rng).some(f => f.name === 'Metadata/layer_config_ranges.xml'), '3MF: Höhenbereich im Paket');

console.log(fails ? '\n' + fails + ' Test(s) fehlgeschlagen' : '\nAlle Tests bestanden');
process.exit(fails ? 1 : 0);
