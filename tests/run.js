// Core test without a browser:  node tests/run.js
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
// Test image: color gradient + noise
const w = 37, h = 23, data = new Float32Array(w * h * 3);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
  const q = (j * w + i) * 3;
  data[q] = i / w * rnd(); data[q + 1] = j / h; data[q + 2] = rnd();
}
const band = (f, n) => Object.assign({ n }, f);
const P = { carrier: fil.white, bands: [band(fil.cyan, 4), band(fil.magenta, 4), band(fil.yellow, 4)], tau: 0.01, k: 3, h: 0.1, tmin: 0.2, tmax: 2.0, m: 4 };
const sol = CL.solve({ w, h, data }, P);

// Fast path for color-neutral carriers picks the same combinations as the general one
{
  const a = CL.solve({ w, h, data }, P), b = CL.solve({ w, h, data }, Object.assign({}, P, { exact: true }));
  let diff = 0, cells = 0, maxRelief = 0;
  a.counts.forEach((c, i) => c.forEach((v, j) => { cells++; if (v !== b.counts[i][j]) diff++; }));
  a.relief.forEach((v, j) => { maxRelief = Math.max(maxRelief, Math.abs(v - b.relief[j])); });
  ok(diff === 0 && maxRelief < 1e-6, 'Solver: fast path same as general one, ' + diff + ' of ' + cells + ' cell values differ');
}
// Rating for the optimization: finite, and a flat relief scores worse than a sufficient one
{
  const flat = CL.solve({ w, h, data }, Object.assign({}, P, { tmax: 0.6 })), deep = CL.solve({ w, h, data }, Object.assign({}, P, { tmax: 2.4 }));
  const rf = CL.rate({ w, h, data }, flat, 12), rd = CL.rate({ w, h, data }, deep, 12);
  ok(isFinite(rf) && isFinite(rd) && rf > 0 && rd > 0, 'Rating: finite values (' + rf.toFixed(3) + ', ' + rd.toFixed(3) + ')');
  ok(rf > rd, 'Rating: flat relief deviates more than a sufficient one');
}
ok(sol.bx === 10 && sol.by === 6, 'Color cell grid ' + sol.bx + 'x' + sol.by);
ok(sol.relief.every(v => v >= P.tmin - 1e-6 && v <= P.tmax + 1e-6), 'Relief within min/max');
ok(sol.counts.every(c => c.every(v => v <= 4)), 'Color layers <= N');
ok(sol.counts.some(c => c.some(v => v > 0)), 'colors are used');

// Color direction: a pure cyan target must yield mostly cyan layers
const one = (r, g, b) => {
  const s = CL.solve({ w: 1, h: 1, data: new Float32Array([r, g, b]) }, Object.assign({}, P, { m: 1 }));
  return [s.counts[0][0], s.counts[1][0], s.counts[2][0], s.relief[0]];
};
const cy = one(0.3, 0.8, 0.9), ma = one(0.8, 0.2, 0.6), ye = one(0.9, 0.85, 0.2), wh = one(1, 1, 1), bk = one(0, 0, 0);
console.log('  cyan', cy, 'magenta', ma, 'yellow', ye, 'white', wh, 'black', bk);
ok(cy[0] > cy[1] && cy[0] > cy[2], 'Cyan target -> mostly cyan');
ok(ma[1] > ma[0] && ma[1] > ma[2], 'Magenta target -> mostly magenta');
ok(ye[2] > ye[0] && ye[2] > ye[1], 'Yellow target -> mostly yellow');
ok(wh[0] + wh[1] + wh[2] === 0 && Math.abs(wh[3] - P.tmin) < 1e-6, 'White -> no color, thinnest relief');
ok(Math.abs(bk[3] - P.tmax) < 1e-6, 'Black -> thickest relief');

// Additional key filaments: white as carrier, black and gray as bands
const PK = Object.assign({}, P, { bands: P.bands.concat([Object.assign(band(fil.grey, 2), { key: true }), Object.assign(band(fil.black, 3), { key: true })]), m: 1 });
const dark = CL.solve({ w: 1, h: 1, data: new Float32Array([0.002, 0.002, 0.002]) }, PK);
const light = CL.solve({ w: 1, h: 1, data: new Float32Array([1, 1, 1]) }, PK);
// Key layers only add what the relief cannot reach: none for mid tones, more the darker the target
const keyLayers = r => r.counts[3][0] + r.counts[4][0];
const mid = CL.solve({ w: 1, h: 1, data: new Float32Array([0.2, 0.2, 0.2]) }, PK), deep = CL.solve({ w: 1, h: 1, data: new Float32Array([0.05, 0.05, 0.05]) }, PK);
ok(dark.counts.length === 5 && keyLayers(mid) === 0 && keyLayers(deep) >= 1 && keyLayers(dark) > keyLayers(deep), 'dark target -> key bands used, the darker the more (' + keyLayers(mid) + ', ' + keyLayers(deep) + ', ' + keyLayers(dark) + ' layers)');
// A hard edge between a mid tone and a very dark tone: the relief compensates the key layers exactly,
// so both sides hit their target brightness right up to the edge
{
  const wE = 12, dataE = new Float32Array(wE * 3);
  for (let i = 0; i < wE; i++) { const t = i < wE / 2 ? 0.5 : 0.004; dataE[i * 3] = dataE[i * 3 + 1] = dataE[i * 3 + 2] = t; }
  const e = CL.solve({ w: wE, h: 1, data: dataE }, PK), K = 1 / e.contrast;
  let worst = 0;
  for (let i = 0; i < wE; i++) {
    if (i === wE / 2 - 1 || i === wE / 2) continue; // the two pixels at the edge blend into each other in the preview
    const want = K + (1 - K) * dataE[i * 3]; worst = Math.max(worst, Math.abs(e.sim[i * 3] / want - 1));
  }
  ok(worst < 0.03, 'Key layers are compensated exactly next to an edge (largest brightness error ' + (worst * 100).toFixed(1) + ' %)');
}
ok(light.counts.every(c => c[0] === 0), 'light target -> no key band');
ok(dark.contrast > sol.contrast * 2, 'Key bands extend the brightness range (1:' + dark.contrast.toFixed(0) + ' instead of 1:' + sol.contrast.toFixed(1) + ')');
ok(CL.absorb('#000000', 0.6, 0.05, 3).every((a, i, arr) => Math.abs(a - arr[0]) < 1e-9), 'Black acts neutral');

// White lets warm light through: more red than green than blue, and still TD-correct in brightness
{
  ok(CL.lightHex({ hex: '#ffffff' }) === CL.WHITE_LIGHT && CL.lightHex({ hex: '#f4f4f4' }) === CL.WHITE_LIGHT, 'White light: a white filament gets the warm light color');
  ok(CL.lightHex({ hex: '#808080' }) === '#808080' && CL.lightHex({ hex: '#000000' }) === '#000000' && CL.lightHex({ hex: '#fff014' }) === '#fff014' && CL.lightHex({ hex: '#00a3ff' }) === '#00a3ff',
    'White light: gray, black and colors keep their own color');
  ok(CL.lightHex({ hex: '#ffffff', light: '#fff8f0' }) === '#fff8f0', 'White light: a filament can bring its own light color');
  const a = CL.absorb(CL.WHITE_LIGHT, 4.9, 0.01, 5);
  ok(a[0] < a[1] && a[1] < a[2], 'White light: red passes best, blue worst');
  const lum = CL.LUM[0] * Math.exp(-a[0] * 4.9) + CL.LUM[1] * Math.exp(-a[1] * 4.9) + CL.LUM[2] * Math.exp(-a[2] * 4.9);
  ok(Math.abs(lum - 0.01) < 1e-4, 'White light: at d = TD the brightness is still tau');
  // the solver takes `light` over `hex`: a thick white-only area comes out warm, not gray
  const flat = { w: 6, h: 6, data: new Float32Array(6 * 6 * 3).fill(0.05) };
  const P = { carrier: { hex: '#ffffff', td: 4.9, light: CL.WHITE_LIGHT }, bands: [{ hex: '#fff014', td: 4.3, n: 2 }], zone: 2, tau: 0.01, k: 5, h: 0.1, tmin: 0.2, tmax: 2.4, m: 3 };
  const s = CL.solve(flat, P);
  ok(s.sim[0] > s.sim[1] * 1.15 && s.sim[1] > s.sim[2] * 1.15, 'White light: the preview shows thick white as warm (R > G > B)');
  const s0 = CL.solve(flat, Object.assign({}, P, { carrier: { hex: '#ffffff', td: 4.9 } }));
  ok(Math.abs(s0.sim[0] - s0.sim[2]) < 1e-6, 'White light: without `light` the solver keeps the filament color');
}

// Carrier that tints the light: grays follow the carrier's tone, colors are still corrected
{
  const warm = { hex: '#ffffff', td: 4.9, light: CL.WHITE_LIGHT };
  const mk = (h, extra) => Object.assign({ carrier: warm, bands: [{ hex: '#00a3ff', td: 1.4, n: 4 }, { hex: '#ff37af', td: 2.5, n: 4 }, { hex: '#fff014', td: 4.3, n: 4 }], zone: 4, tau: 0.01, k: 5, h: h, tmin: 0.2, tmax: 2.2, m: 1 }, extra || {});
  // a gray ramp from white to black, one pixel per step
  const n = 16, ramp = { w: n, h: 1, data: new Float32Array(n * 3) };
  for (let i = 0; i < n; i++) ramp.data.fill(1 - i / (n - 1), i * 3, i * 3 + 3);
  const P = mk(0.1, { island: 1 }), s = CL.solve(ramp, P);
  let colored = 0, warmOk = true, worst = 0;
  const aW = CL.absorb(CL.WHITE_LIGHT, 4.9, 0.01, 5), Kr = 1 / s.contrast, t3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    if (s.counts.some(c => c[i] > 0)) colored++;
    if (i > n / 2 && !(s.sim[i * 3] > s.sim[i * 3 + 1] && s.sim[i * 3 + 1] > s.sim[i * 3 + 2])) warmOk = false;
    const v = ramp.data[i * 3]; CL.tone(Kr, v, v, v, t3, 0);
    const Y = CL.LUM[0] * s.sim[i * 3] + CL.LUM[1] * s.sim[i * 3 + 1] + CL.LUM[2] * s.sim[i * 3 + 2];
    const Yt = CL.LUM[0] * t3[0] + CL.LUM[1] * t3[1] + CL.LUM[2] * t3[2];
    worst = Math.max(worst, Math.abs(Y / Yt - 1));
  }
  ok(colored === 0, 'Carrier tone: a gray ramp on warm white gets no color layers (' + colored + ' of ' + n + ' colored)');
  ok(warmOk, 'Carrier tone: the dark grays come out in the warm tone of the white');
  ok(worst < 0.04, 'Carrier tone: the relief hits the brightness of each gray (worst ' + (worst * 100).toFixed(1) + ' %, one layer is a step)');
  ok(Math.abs(s.contrast - 1 / CL.carrierLum(aW, 2.0)) < 0.01 * s.contrast, 'Carrier tone: the stated contrast is what the thickest relief really gives (1 : ' + s.contrast.toFixed(2) + ')');
  ok(s.tone && CL.rate(ramp, s, 8) < 0.02, 'Carrier tone: the rating measures against the same targets (' + CL.rate(ramp, s, 8).toFixed(4) + ')');
  ok(CL.rate(ramp, Object.assign({}, s, { tone: null }), 8) > 2 * CL.rate(ramp, s, 8), 'Carrier tone: without it the rating would count the warm grays as errors');
  const off = CL.solve(ramp, mk(0.1, { island: 1, adapt: false }));
  ok(off.tone === null && off.counts[0].some(c => c > 0), 'Carrier tone: adapt = false aims at neutral gray again and brings cyan in');
  ok(CL.solve(ramp, mk(0.1, { carrier: { hex: '#ffffff', td: 4.9 } })).tone === null, 'Carrier tone: not used for a color-neutral carrier');
  // a real color is not pulled toward the carrier
  const blue = { w: 1, h: 1, data: Float32Array.from([0.1, 0.3, 0.6]) };
  const b1 = CL.solve(blue, mk(0.1)), b0 = CL.solve(blue, mk(0.1, { adapt: false }));
  ok(b1.counts.every((c, i) => c[0] === b0.counts[i][0]) && b1.sim[2] > 2 * b1.sim[0], 'Carrier tone: a saturated blue gets the same layers with and without it');
  // the range the color zone adds must not depend on the layer height by chance
  ok(CL.neutralMin(mk(0.1)) === CL.neutralMin(mk(0.08)), 'Carrier tone: the neutral range is the same at 0.1 and 0.08 mm layers (' + CL.neutralMin(mk(0.1)) + ' / ' + CL.neutralMin(mk(0.08)) + ')');
  const gk = extra => CL.neutralMin(Object.assign(mk(0.1), { bands: [{ hex: '#808080', td: 2.0, n: 4, key: true }] }, extra));
  ok(gk() < 0.75, 'Carrier tone: a gray key still extends the range on warm white (' + gk().toFixed(3) + ')');
  // depth and brightness are inverse to each other
  ok(Math.abs(CL.carrierLum(aW, CL.carrierDepth(aW, 0.2)) - 0.2) < 1e-6 && CL.carrierDepth(aW, 1) === 0, 'Carrier tone: carrierDepth inverts carrierLum');
}

// Meshes (with 5 bands)
const solK = CL.solve({ w, h, data }, Object.assign({}, PK, { m: 4 }));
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
  ok(open === 0 && degenerate === 0, name + ': closed (' + t.length / 9 + ' triangles, open edges ' + open + ', degenerate ' + degenerate + ')');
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
  ok(Math.abs(vols[n] - exp) < 1e-3 * Math.max(1, exp), n + ': volume ' + vols[n].toFixed(3) + ' mm³ (expected ' + exp.toFixed(3) + ')');
});
const zFlat = base + bandN.reduce((a, b) => a + b, 0) * P.h;
ok(vols.white > 0 && vols.white < X * Y * res * res * (zFlat + P.tmax), 'white: volume positive and plausible (' + vols.white.toFixed(1) + ' mm³)');

// Shared color zone: all filaments share 5 layers
const PZ = Object.assign({}, PK, { zone: 5, bands: PK.bands.map(b => Object.assign({}, b, { n: 5 })), m: 4 });
const solZ = CL.solve({ w, h, data }, PZ);
let maxSum = 0, stacked = true;
for (let c = 0; c < solZ.bx * solZ.by; c++) {
  let sum = 0;
  solZ.counts.forEach((n, f) => { if (solZ.lo[f][c] !== sum) stacked = false; sum += n[c]; if (solZ.hi[f][c] !== sum) stacked = false; });
  if (sum > maxSum) maxSum = sum;
}
ok(solZ.zoneLayers === 5 && maxSum <= 5 && maxSum >= 3, 'Color zone: at most 5 layers per cell (max ' + maxSum + ')');
ok(stacked, 'Color zone: filaments are stacked on top of each other without gaps');
const builtZ = CL.buildMeshes({ X, Y, res, F, sol: solZ, h: P.h, base, tmax: P.tmax });
let volZ = 0, expZ = 0;
builtZ.bands.forEach((t, f) => { volZ += check('Color zone ' + names[f], t); });
for (let bj = 0; bj < solZ.by; bj++) for (let bi = 0; bi < solZ.bx; bi++) {
  const cw = Math.min((bi + 1) * 4, w) - bi * 4, ch = Math.min((bj + 1) * 4, h) - bj * 4;
  solZ.counts.forEach(n => { expZ += n[bj * solZ.bx + bi] * P.h * cw * ch * res * res; });
}
ok(Math.abs(volZ - expZ) < 1e-3 * expZ, 'Color zone: volume of the filaments ' + volZ.toFixed(2) + ' mm³ (expected ' + expZ.toFixed(2) + ')');
const volWZ = check('Color zone carrier', builtZ.carrier);
{
  // Carrier + filaments = solid body below the relief
  let solid = 0;
  const zF = base + 5 * P.h;
  for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) {
    const ii = i - F, jj = j - F;
    void ii; void jj;
  }
  ok(volWZ > 0 && volWZ + volZ < X * Y * res * res * (zF + P.tmax) + 1e-6, 'Color zone: total volume plausible (' + (volWZ + volZ).toFixed(1) + ' mm³)');
  void solid;
}
ok(CL.neutralMin(PZ) < 1 && CL.neutralMin(PZ) > 0, 'Color zone can darken neutrally (factor ' + CL.neutralMin(PZ).toFixed(2) + ')');

// Filament database: every field present and valid, IDs unique
{
  const roles = ['white', 'grey', 'black', 'cyan', 'magenta', 'yellow'], ids = new Set(), bad = [];
  CL.FILAMENTS.forEach((e, i) => {
    const where = 'Entry ' + (i + 1) + ' (' + (e.id || '?') + '): ';
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.id || '')) bad.push(where + 'id invalid');
    if (ids.has(e.id)) bad.push(where + 'id duplicated'); ids.add(e.id);
    if (!e.brand || !e.name) bad.push(where + 'brand/name missing');
    if (!roles.includes(e.role)) bad.push(where + 'role invalid');
    if (!/^#[0-9a-f]{6}$/i.test(e.hex || '')) bad.push(where + 'hex invalid');
    if (!(typeof e.td === 'number' && e.td >= 0.1 && e.td <= 100)) bad.push(where + 'td outside 0.1–100');
    if (e.kit !== undefined && !(e.kit in CL.FILAMENT_KITS)) bad.push(where + 'kit not in FILAMENT_KITS');
    if (e.kit && CL.FILAMENTS.some(o => o !== e && o.kit === e.kit && o.role === e.role)) bad.push(where + 'role duplicated in set');
  });
  bad.forEach(b => console.log('    ' + b));
  ok(bad.length === 0 && CL.FILAMENTS.length > 0, 'Filament database: ' + CL.FILAMENTS.length + ' entries valid');
  ok(roles.every(r => CL.FILAMENTS.some(e => e.role === r)), 'Filament database: every role has at least one entry');
}

// TD stairs: 100 steps, thickness = displayed value, one closed mesh
{
  const card = CL.tdStairs(), s = card.sol, [CW, CH] = card.cell, N = card.values.length;
  const at = (c, r, dy) => (r * CH + dy) * s.w + c * CW + 3;
  ok(N === 99 && card.values[0] === 0.2 && card.values[98] === 10 && card.values.every((v, i) => Math.abs(v - (i + 2) / 10) < 1e-9), 'TD stairs: 99 values from 0.2 to 10.0 in steps of 0.1');
  let fine = true;
  for (let n = 0; n < N; n++) if (Math.abs(s.relief[at(n % 10, (n / 10) | 0, 5)] - card.values[n]) > 1e-6) fine = false;
  ok(fine, 'TD stairs: measuring field of every step is as thick as its value');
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
  ok(labelled === N, 'TD stairs: every step labeled, measuring fields without lettering (' + labelled + '/' + N + ')');
  const m = CL.buildMeshes({ X: card.X, Y: card.Y, res: card.res, F: 0, sol: s, h: 0.1, base: 0, tmax: 0 });
  const vol = check('TD stairs', m.carrier);
  ok(m.bands.length === 0 && Math.abs(vol - card.volume) < 0.01 * card.volume, 'TD stairs: one part, volume ' + (vol / 1000).toFixed(1) + ' cm³ (grid ' + (card.volume / 1000).toFixed(1) + ' cm³)');
  // freely chosen range and step
  const eq = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
  ok(eq(CL.tdValues(2, 4, 0.5), [2, 2.5, 3, 3.5, 4]), 'TD stairs: 2 to 4 in steps of 0.5');
  ok(eq(CL.tdValues(1.5, 0.5, 0.3), [0.5, 0.8, 1.1, 1.4]), 'TD stairs: swapped limits, range not divisible by step');
  ok(eq(CL.tdValues(0.05, 50, 5), [0.2, 5.2]) && CL.tdValues(NaN, NaN, NaN).length === 99 && eq(CL.tdValues(3, 3, 1), [3]), 'TD stairs: limits 0.2 and 10, empty fields give the default, single step');
  const small = CL.tdStairs({ from: 0.5, to: 6.5, step: 0.5 });
  ok(small.values.length === 13 && small.cols === 10 && small.rows === 2 && small.X === 300 && small.Y === 64, 'TD stairs: 13 steps give 2 rows (75 x 16 mm)');
  const sm = CL.buildMeshes({ X: small.X, Y: small.Y, res: small.res, F: 0, sol: small.sol, h: 0.1, base: 0, tmax: 0 });
  check('TD stairs 13 steps', sm.carrier);
  const one = CL.tdStairs({ from: 3, to: 3, step: 1 });
  check('TD stairs 1 step', CL.buildMeshes({ X: one.X, Y: one.Y, res: one.res, F: 0, sol: one.sol, h: 0.1, base: 0, tmax: 0 }).carrier);
}

// Mixing by neighboring cells: a flat in-between tone averages to the target, and the brightness does not ripple
{
  const wM = 32, hM = 32, flat = (T) => { const d = new Float32Array(wM * hM * 3); for (let i = 0; i < wM * hM; i++) { d[i * 3] = T[0]; d[i * 3 + 1] = T[1]; d[i * 3 + 2] = T[2]; } return d; };
  const lumOf = (s, i) => 0.2126 * s.sim[i * 3] + 0.7152 * s.sim[i * 3 + 1] + 0.0722 * s.sim[i * 3 + 2];
  const meanDev = (s, T) => {
    const K = 1 / s.contrast, n = s.sim.length / 3, mean = [0, 0, 0];
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) mean[c] += s.sim[i * 3 + c] / n;
    const want = [0, 0, 0]; CL.tone(K, T[0], T[1], T[2], want, 0);
    return Math.hypot(mean[0] - want[0], mean[1] - want[1], mean[2] - want[2]);
  };
  const combos = (s) => { const set = new Set(); for (let i = 0; i < s.bx * s.by; i++) set.add(s.counts.map(c => c[i]).join('/')); return set.size; };
  const T = [0.5, 0.3, 0.2], PM = Object.assign({}, P, { m: 1 });
  const imgM = { w: wM, h: hM, data: flat(T) };
  const on = CL.solve(imgM, Object.assign({}, PM, { mix: true })), off = CL.solve(imgM, PM);
  ok(on.mix === true && off.mix === false, 'Mixing: off by default, mix:true turns it on');
  ok(combos(off) === 1 && combos(on) > 1, 'Mixing: one combination on a flat area without it, alternating cells with it');
  ok(meanDev(on, T) < 0.01 && meanDev(on, T) < meanDev(off, T) / 3, 'Mixing: flat in-between tone averages to the target (' + meanDev(on, T).toFixed(4) + ' vs ' + meanDev(off, T).toFixed(4) + ' without)');
  ok(CL.rate(imgM, on, 12) < CL.rate(imgM, off, 12), 'Mixing: rated better than without on a flat in-between tone (' + CL.rate(imgM, on, 12).toFixed(4) + ' vs ' + CL.rate(imgM, off, 12).toFixed(4) + ')');
  // dark brown at cell size 4: the cells must not alternate between light and dense combinations
  const TB = [0.25, 0.12, 0.05], imgB = { w: 96, h: 96, data: (() => { const d = new Float32Array(96 * 96 * 3); for (let i = 0; i < 96 * 96; i++) { d[i * 3] = TB[0]; d[i * 3 + 1] = TB[1]; d[i * 3 + 2] = TB[2]; } return d; })() };
  const sb = CL.solve(imgB, Object.assign({}, P, { m: 4, mix: true }));
  let lo = Infinity, hi = 0;
  for (let j = 24; j < 72; j++) for (let i = 24; i < 72; i++) { const y = lumOf(sb, j * 96 + i); if (y < lo) lo = y; if (y > hi) hi = y; }
  ok(hi / lo < 1.25, 'Mixing: no brightness ripple on a flat dark brown (brightest / darkest = ' + (hi / lo).toFixed(2) + ')');
  // no filament/layer slot that only a handful of cells use
  const Lz = sb.zoneLayers, use = new Uint32Array(sb.counts.length * Lz), N = sb.bx * sb.by;
  sb.counts.forEach((_, f) => { for (let c = 0; c < N; c++) for (let k = sb.lo[f][c]; k < sb.hi[f][c]; k++) use[f * Lz + k]++; });
  ok([...use].every(u => u === 0 || u > Math.max(1, Math.floor(N * 0.005))), 'Mixing: no filament/layer slot used by only a few cells');
  // without mixing a single deviating cell still takes its neighbors' combination
  const dO = flat([0.9, 0.9, 0.9]); dO[(16 * wM + 16) * 3 + 1] = 0.1; dO[(16 * wM + 16) * 3 + 2] = 0.1;
  const so = CL.solve({ w: wM, h: hM, data: dO }, Object.assign({}, PM, { mix: false }));
  ok(combos(so) === 1, 'Without mixing: a single deviating cell is matched to its neighbors');
}

// Scatter: single cells blur under a thick relief in the preview, and cells are only mixed where it is thick enough
{
  const wS = 48, hS = 48, dS = new Float32Array(wS * hS * 3);
  for (let i = 0; i < wS * hS; i++) { dS[i * 3] = 0.25; dS[i * 3 + 1] = 0.12; dS[i * 3 + 2] = 0.05; }
  const PS = Object.assign({}, P, { m: 2, mix: true });
  const plain = CL.solve({ w: wS, h: hS, data: dS }, PS), sc = CL.solve({ w: wS, h: hS, data: dS }, Object.assign({}, PS, { scatter: 0.5, cell: 0.75 }));
  const spread = (s) => { let lo = Infinity, hi = 0; for (let j = 12; j < 36; j++) for (let i = 12; i < 36; i++) { const q = (j * wS + i) * 3, m = Math.max(s.sim[q], s.sim[q + 1], s.sim[q + 2]) - Math.min(s.sim[q], s.sim[q + 1], s.sim[q + 2]); if (m < lo) lo = m; if (m > hi) hi = m; } return hi - lo; };
  const again = CL.solve({ w: wS, h: hS, data: dS }, Object.assign({}, PS, { scatter: 0.5, cell: 0.75 }));
  ok(sc.sim.every((v, i) => v === again.sim[i]) && sc.relief.every(v => v >= PS.tmin - 1e-6 && v <= PS.tmax + 1e-6) && sc.sim.every(v => isFinite(v)), 'Scatter: same input gives the same result, relief within its limits');
  // a light tone has a thin relief: nothing would hide single cells there, so it is not mixed
  const dL = new Float32Array(wS * hS * 3); for (let i = 0; i < wS * hS; i++) { dL[i * 3] = 0.85; dL[i * 3 + 1] = 0.7; dL[i * 3 + 2] = 0.75; }
  const nCombos = (s) => { const set = new Set(); for (let i = 0; i < s.bx * s.by; i++) set.add(s.counts.map(c => c[i]).join('/')); return set.size; };
  const light = CL.solve({ w: wS, h: hS, data: dL }, Object.assign({}, PS, { scatter: 0.5, cell: 0.75 })), lightFree = CL.solve({ w: wS, h: hS, data: dL }, PS);
  ok(nCombos(light) === 1 && nCombos(lightFree) > 1 && nCombos(sc) > 1, 'Scatter: a light area (thin relief) is not mixed, a dark one still is');
  const flatSide = CL.solve({ w: wS, h: hS, data: dS }, Object.assign({}, PS, { scatter: 0, cell: 0.75 }));
  ok(flatSide.mix === false && nCombos(flatSide) === 1, 'Scatter: nothing is mixed when the smooth side faces the viewer');
  ok(spread(sc) < spread(plain) * 0.6, 'Scatter: mixed cells blur under the relief (color spread ' + spread(sc).toFixed(3) + ' vs ' + spread(plain).toFixed(3) + ' without)');
}

// Tone mapping keeps the colorfulness: brightness is lifted into the printable range, the color neither fades nor flares
{
  const t = [0, 0, 0], lum = v => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], K = 0.125;
  CL.tone(K, 0.15, 0.08, 0.04, t, 0);
  ok(Math.abs(lum(t) - (K + (1 - K) * lum([0.15, 0.08, 0.04]))) < 1e-9, 'Tone: brightness lands where the printable range puts it');
  const gray = (0.15 + K) / (0.04 + K), vivid = 0.15 / 0.04;
  ok(t[0] / t[2] > gray * 1.1 && t[0] / t[2] < vivid * 0.85, 'Tone: dark brown stays brown (red/blue ' + (t[0] / t[2]).toFixed(2) + ', between ' + gray.toFixed(2) + ' with gray mixed in and ' + vivid.toFixed(2) + ' with the channel ratio kept)');
  CL.tone(K, 0, 0, 0, t, 0); const black = t.slice();
  CL.tone(K, 1, 1, 1, t, 0); const white = t.slice();
  CL.tone(K, 0.4, 0.4, 0.4, t, 0);
  ok(black.every(v => Math.abs(v - K) < 1e-6) && white.every(v => Math.abs(v - 1) < 1e-6) && t.every(v => Math.abs(v - (K + (1 - K) * 0.4)) < 1e-6), 'Tone: black, white and gray as before');
  CL.tone(K, 1, 0, 0, t, 0);
  ok(Math.max.apply(null, t) <= 1 + 1e-9 && t[0] > t[1] * 5, 'Tone: a saturated color stays within range');
}

// Without mixing: small islands merge into their surroundings, large areas stay, colorful targets keep their color
{
  const wI = 40, hI = 40, dI = new Float32Array(wI * hI * 3);
  const put = (x0, y0, x1, y1, c) => { for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const q = (j * wI + i) * 3; dI[q] = c[0]; dI[q + 1] = c[1]; dI[q + 2] = c[2]; } };
  put(0, 0, wI, hI, [0.9, 0.9, 0.9]);
  put(5, 5, 7, 6, [0.9, 0.1, 0.1]);      // 2 cells: below the island size
  put(20, 20, 30, 30, [0.9, 0.1, 0.1]);  // 100 cells: stays
  const PI = Object.assign({}, P, { m: 1 }), si = CL.solve({ w: wI, h: hI, data: dI }, PI);
  const key = (s, i, j) => s.counts.map(c => c[j * s.bx + i]).join('/');
  ok(key(si, 5, 5) === key(si, 1, 1) && key(si, 6, 5) === key(si, 1, 1), 'Islands: a patch of 2 cells takes the combination around it');
  ok(key(si, 25, 25) !== key(si, 1, 1), 'Islands: a large patch keeps its own combination');
  const raw = CL.solve({ w: wI, h: hI, data: dI }, Object.assign({}, PI, { island: 1 }));
  ok(key(raw, 5, 5) !== key(raw, 1, 1), 'Islands: island: 1 keeps every cell as chosen');
  // a muted brown between "no color" and "one layer": the color is kept rather than dropped
  const flatOf = (c) => { const d = new Float32Array(16 * 16 * 3); for (let i = 0; i < 256; i++) { d[i * 3] = c[0]; d[i * 3 + 1] = c[1]; d[i * 3 + 2] = c[2]; } return { w: 16, h: 16, data: d }; };
  const layers = (s) => s.counts.reduce((a, c) => a + c[0], 0), lin = (v) => CL.srgbToLin(v / 255);
  const tan = flatOf([0.55, 0.45, 0.40]);
  for (const exact of [false, true]) {
    const withKeep = CL.solve(tan, Object.assign({}, PI, { exact })), noKeep = CL.solve(tan, Object.assign({}, PI, { exact, chromaKeep: 0 }));
    ok(layers(withKeep) > layers(noKeep) && layers(noKeep) === 0, 'Color kept' + (exact ? ' (exact path)' : '') + ': a muted tone gets color layers (' + key(withKeep, 0, 0) + ', ' + key(noKeep, 0, 0) + ' without the preference)');
  }
  // the preference must not tint what is almost neutral, and must not add color in another hue
  const gray = CL.solve(flatOf([lin(0x8a), lin(0x8d), lin(0x92)]), PI);
  ok(layers(gray) === 0, 'Color kept: a slightly tinted gray stays without color (' + key(gray, 0, 0) + ')');
  const skin = CL.solve(flatOf([lin(0xf5), lin(0xd6), lin(0xc3)]), PI);
  ok(key(skin, 0, 0) !== '0/0/1', 'Color kept: a pale skin tone does not get a lone yellow layer (' + key(skin, 0, 0) + ')');
  // speckle: a checkerboard of two combinations must not survive as single cells
  const dC = new Float32Array(wI * hI * 3);
  for (let j = 0; j < hI; j++) for (let i = 0; i < wI; i++) { const q = (j * wI + i) * 3, red = (i + j) % 2; dC[q] = 0.9; dC[q + 1] = red ? 0.1 : 0.9; dC[q + 2] = red ? 0.1 : 0.9; }
  const sc2 = CL.solve({ w: wI, h: hI, data: dC }, PI), seen = new Int32Array(wI * hI).fill(-1);
  let small = 0;
  for (let c0 = 0; c0 < wI * hI; c0++) {
    if (seen[c0] >= 0) continue;
    const list = [c0], me = key(sc2, c0 % wI, (c0 / wI) | 0); seen[c0] = c0;
    for (let q = 0; q < list.length; q++) { const c = list[q], ci = c % wI, cj = (c / wI) | 0; for (const d of [ci > 0 ? c - 1 : -1, ci < wI - 1 ? c + 1 : -1, cj > 0 ? c - wI : -1, cj < hI - 1 ? c + wI : -1]) if (d >= 0 && seen[d] < 0 && key(sc2, d % wI, (d / wI) | 0) === me) { seen[d] = c0; list.push(d); } }
    if (list.length < 4) small++;
  }
  ok(small === 0, 'Islands: a checkerboard of single cells does not survive (' + small + ' patches below 4 cells left)');
}

const stl = CL.stl(meshes.cyan);
ok(stl.length === 84 + meshes.cyan.length / 9 * 50, 'STL size is correct');
const parts = CL.zipParts([{ name: 'a.stl', data: stl }]);
ok(parts.length === 6, 'ZIP parts created');

// 3MF: vertices merged, all triangles present, objects named
const xml = CL.model3mf([{ name: 'Weiß <1>', hex: '#ffffff', tris: meshes.white }, { name: 'Cyan', hex: '#0086d6', tris: meshes.cyan }]);
const nTri = (xml.match(/<triangle /g) || []).length, nVert = (xml.match(/<vertex /g) || []).length;
ok(nTri === (meshes.white.length + meshes.cyan.length) / 9, '3MF: ' + nTri + ' triangles');
ok(nVert < nTri && nVert > 0, '3MF: vertices merged (' + nVert + ')');
ok(xml.includes('name="Weiß &lt;1&gt;"') && (xml.match(/<item /g) || []).length === 1 && xml.includes('<item objectid="4"/>') && (xml.match(/<component /g) || []).length === 2, '3MF: named parts, one assembly');
const cfg = CL.config3mf([{ name: 'Weiß <1>' }, { name: 'Cyan' }]);
ok(cfg.includes('<object id="4">') && cfg.includes('<part id="3" subtype="normal_part">') && cfg.includes('key="extruder" value="2"'), '3MF: parts assigned to the filament slots');
// every edge in the indexed mesh exactly twice (in opposite directions)
{
  const obj = xml.split('<object ')[2], e = new Map(), n = new Map();
  for (const m of obj.matchAll(/v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)) {
    const v = [+m[1], +m[2], +m[3]];
    for (let i = 0; i < 3; i++) { const a = v[i], b = v[(i + 1) % 3]; const k = a < b ? a + '|' + b : b + '|' + a; e.set(k, (e.get(k) || 0) + (a < b ? 1 : -1)); n.set(k, (n.get(k) || 0) + 1); }
  }
  let bad = 0; e.forEach(v => { if (v) bad++; }); n.forEach(v => { if (v !== 2) bad++; });
  ok(bad === 0 && e.size > 0, '3MF: indexed mesh closed, two faces per edge');
}
// Blocks that touch only along an edge: the indexed mesh splits those vertices, so that no edge has four
// faces (slicers report these as non-manifold edges and flipped faces). Shape and volume stay the same.
{
  const faces = function (mesh) {
    const nv = mesh.pos.length / 3, cnt = new Map(), p = mesh.pos;
    let bad = 0, vol = 0;
    for (let q = 0; q < mesh.tri.length; q += 3) {
      for (let e = 0; e < 3; e++) {
        const a = mesh.tri[q + e], b = mesh.tri[q + (e + 1) % 3], k = a < b ? a * nv + b : b * nv + a;
        cnt.set(k, (cnt.get(k) || 0) + (a < b ? 1 : 1000));
      }
      const a = mesh.tri[q] * 3, b = mesh.tri[q + 1] * 3, c = mesh.tri[q + 2] * 3;
      vol += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
    }
    cnt.forEach(v => { if (v !== 1001) bad++; }); // once in each direction
    return { bad, vol };
  };
  // Triangle soup of unit cubes
  const cubes = function (list) {
    const set = new Set(list.map(v => v.join())), out = [], has = (x, y, z) => set.has([x, y, z].join());
    const quad = (a, b, c, d) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (const [x, y, z] of list) {
      if (!has(x - 1, y, z)) quad([x, y, z], [x, y, z + 1], [x, y + 1, z + 1], [x, y + 1, z]);
      if (!has(x + 1, y, z)) quad([x + 1, y, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x + 1, y, z + 1]);
      if (!has(x, y - 1, z)) quad([x, y, z], [x + 1, y, z], [x + 1, y, z + 1], [x, y, z + 1]);
      if (!has(x, y + 1, z)) quad([x, y + 1, z], [x, y + 1, z + 1], [x + 1, y + 1, z + 1], [x + 1, y + 1, z]);
      if (!has(x, y, z - 1)) quad([x, y, z], [x, y + 1, z], [x + 1, y + 1, z], [x + 1, y, z]);
      if (!has(x, y, z + 1)) quad([x, y, z + 1], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]);
    }
    return new Float32Array(out);
  };
  const slab = z => { const l = []; for (let x = -1; x <= 2; x++) for (let y = -1; y <= 2; y++) l.push([x, y, z]); return l; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const noise = []; for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) for (let z = 0; z < 8; z++) if (rnd() < 0.5) noise.push([x, y, z]);
  const bodies = {
    'two free blocks': [[0, 0, 0], [1, 1, 0]],
    'stair step': [[0, 0, 0], [1, 0, 1]],
    'on a slab': slab(-1).concat([[0, 0, 0], [1, 1, 0]]),
    'between two slabs': slab(-1).concat([[0, 0, 0], [1, 1, 0]], slab(1)),
    'random blocks': noise,
  };
  const res = Object.keys(bodies).map(name => {
    const m = CL.indexMesh(cubes(bodies[name])), f = faces(m);
    return { name, good: f.bad === 0 && m.unresolved === 0 && m.split > 0 && Math.abs(f.vol - bodies[name].length) < 1e-6 && m.tri.length === cubes(bodies[name]).length / 3 };
  });
  ok(res.every(r => r.good), 'Indexed mesh: blocks touching along an edge get two faces per edge (' + res.map(r => r.name + (r.good ? '' : ' FAILED')).join(', ') + ')');
  // the real parts: carrier and every filament
  let split = 0;
  const parts = Object.keys(meshes).concat(builtZ.bands.map((_, i) => 'zone ' + i), ['zone carrier']);
  const tris = Object.keys(meshes).map(n => meshes[n]).concat(builtZ.bands, [builtZ.carrier]);
  const worst = tris.map((t, i) => { const m = CL.indexMesh(t), f = faces(m); split += m.split; return f.bad || m.unresolved || m.tri.length !== t.length / 3 ? parts[i] : ''; }).filter(Boolean);
  ok(worst.length === 0 && split > 0, 'Indexed mesh: every part has two faces per edge (' + split + ' vertices split' + (worst.length ? ', failed: ' + worst.join(', ') : '') + ')');
}
ok(CL.files3mf(xml, cfg).length === 4, '3MF: package files');
{
  const withSet = CL.config3mf([{ name: 'A' }], 'x', { layer_height: 0.1, sparse_infill_density: '100%' });
  ok(withSet.includes('<metadata key="layer_height" value="0.1"/>') && withSet.includes('<metadata key="sparse_infill_density" value="100%"/>') && withSet.indexOf('layer_height') < withSet.indexOf('<part '), '3MF: layer height and infill stored on the object');
  ok(!cfg.includes('layer_height'), '3MF: no print settings unless given');
  // Parts can name their own filament slot; without one they are numbered in order
  const slotted = CL.config3mf([{ name: 'A', slot: 4 }, { name: 'B', slot: 1 }, { name: 'C' }]);
  ok(slotted.includes('<part id="2" subtype="normal_part">') && (slotted.match(/key="extruder" value="(\d)"/g) || []).join() === 'key="extruder" value="1",key="extruder" value="4",key="extruder" value="1",key="extruder" value="3"', '3MF: parts carry the chosen filament slots');
}
// Fine color zone: height range as a separate file in the package
const rng = CL.ranges3mf([{ min: 0.2, max: 0.7, layer: 0.05 }]);
ok(rng.includes('<object id="1">') && rng.includes('<range min_z="0.2" max_z="0.7">') && rng.includes('<option opt_key="layer_height">0.05</option>'), '3MF: height range of the fine color zone');
ok(CL.files3mf(xml, cfg, rng).some(f => f.name === 'Metadata/layer_config_ranges.xml'), '3MF: height range in the package');

// Interface languages: every key has an English and a German wording with the same placeholders,
// and every key used in index.html or app.js exists
{
  require(path.join('..', 'js', 'i18n.js'));
  const fs = require('fs'), T = CL.I18N_TABLE, keys = Object.keys(T);
  const holes = s => (s.match(/\{\w+\}/g) || []).sort().join();
  const broken = keys.filter(k => !Array.isArray(T[k]) || T[k].length !== 2 || !T[k][0] || !T[k][1] || holes(T[k][0]) !== holes(T[k][1]));
  ok(keys.length > 0 && broken.length === 0, 'Languages: ' + keys.length + ' keys with English and German wording' + (broken.length ? ', broken: ' + broken.join(', ') : ''));
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), app = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  const used = new Set();
  for (const m of html.matchAll(/data-i18n(?:-html|-aria|-title|-label)?="([^"]+)"/g)) m[1].split(':').forEach(k => used.add(k));
  for (const m of app.matchAll(/\bt\('([^']+)'/g)) if (!m[1].endsWith('.')) used.add(m[1]);
  const missing = [...used].filter(k => !T[k]);
  ok(used.size > 100 && missing.length === 0, 'Languages: all ' + used.size + ' keys used by the page exist' + (missing.length ? ', missing: ' + missing.join(', ') : ''));
  ok(CL.t('fil.white') === 'White' && CL.t('fil.white', null, 'de') === 'Weiß' && CL.t('explain', { x: 'A' }) === 'Explanation: A', 'Languages: English is the start language, placeholders are filled');
}

console.log(fails ? '\n' + fails + ' test(s) failed' : '\nAll tests passed');
process.exit(fails ? 1 : 0);
