// Kerntest ohne Browser:  node tests/run.js
'use strict';
const path = require('path');
['color', 'solver', 'mesh', 'zip'].forEach(f => require(path.join('..', 'js', f + '.js')));
const CL = globalThis.CL;
let fails = 0;
function ok(cond, msg) { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; }

const fil = {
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
const P = { fil, tau: 0.05, k: 3, N: 4, h: 0.1, tmin: 0.2, tmax: 2.0, m: 4, dither: true };
const sol = CL.solve({ w, h, data }, P);

ok(sol.bx === 10 && sol.by === 6, 'Farbzellen-Raster ' + sol.bx + 'x' + sol.by);
ok(sol.relief.every(v => v >= P.tmin - 1e-6 && v <= P.tmax + 1e-6), 'Relief innerhalb min/max');
ok(sol.counts.every(c => c.every(v => v <= P.N)), 'Farbschichten <= N');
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

// Netze
const F = 3, X = w + 2 * F, Y = h + 2 * F, res = 0.25, base = 0.3;
const meshes = CL.buildMeshes({ X, Y, res, F, sol, N: P.N, h: P.h, base, tmax: P.tmax });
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
for (const n of ['white', 'cyan', 'magenta', 'yellow']) vols[n] = check(n, meshes[n]);
['cyan', 'magenta', 'yellow'].forEach((n, f) => {
  let exp = 0;
  for (let bj = 0; bj < sol.by; bj++) for (let bi = 0; bi < sol.bx; bi++) {
    const cw = Math.min((bi + 1) * P.m, w) - bi * P.m, ch = Math.min((bj + 1) * P.m, h) - bj * P.m;
    exp += sol.counts[f][bj * sol.bx + bi] * P.h * cw * ch * res * res;
  }
  ok(Math.abs(vols[n] - exp) < 1e-3 * Math.max(1, exp), n + ': Volumen ' + vols[n].toFixed(3) + ' mm³ (erwartet ' + exp.toFixed(3) + ')');
});
const zFlat = base + 3 * P.N * P.h;
ok(vols.white > 0 && vols.white < X * Y * res * res * (zFlat + P.tmax), 'white: Volumen positiv und plausibel (' + vols.white.toFixed(1) + ' mm³)');

const stl = CL.stl(meshes.cyan);
ok(stl.length === 84 + meshes.cyan.length / 9 * 50, 'STL-Größe stimmt');
const parts = CL.zipParts([{ name: 'a.stl', data: stl }]);
ok(parts.length === 6, 'ZIP-Teile erzeugt');

console.log(fails ? '\n' + fails + ' Test(s) fehlgeschlagen' : '\nAlle Tests bestanden');
process.exit(fails ? 1 : 0);
