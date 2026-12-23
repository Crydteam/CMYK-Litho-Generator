// Core test without a browser:  node tests/run.js
'use strict';
const path = require('path');
['color', 'solver', 'mesh', 'zip', 'threemf', 'calib'].forEach(f => require(path.join('..', 'js', f + '.js')));
require(path.join('..', 'data', 'filaments.js'));
require(path.join('..', 'data', 'palettes.js'));
const STACK_TABLE = require(path.join(__dirname, 'fixtures', 'stack-table.js')); // a measured stack table as an example
const CL = globalThis.CL;
let fails = 0;
const waits = []; // checks that finish later; the run ends only after them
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
// Warm lamp: grays keep the stack and relief of cool white light and are only shown warmer; a color is still aimed at cooler
{
  const lampOne = (r, g, b, K) => CL.solve({ w: 1, h: 1, data: new Float32Array([r, g, b]) }, Object.assign({}, P, { m: 1, lamp: CL.lampTint(K) }));
  const key = s => [s.counts[0][0], s.counts[1][0], s.counts[2][0], Math.round(s.relief[0] * 1000)].join(',');
  let same = true, warmer = true;
  [0.03, 0.12, 0.3, 0.55, 0.8].forEach(function (v) {
    const cold = lampOne(v, v, v, 6500);
    [4000, 3000].forEach(function (K) { const s = lampOne(v, v, v, K); if (key(s) !== key(cold)) same = false; if (!(s.sim[0] > cold.sim[0] && s.sim[2] < cold.sim[2])) warmer = false; });
  });
  ok(same, 'Lamp: a gray gets the same layers and relief under a warm lamp as in cool white light');
  ok(warmer, 'Lamp: the preview shows that gray warmer');
  const T = CL.lampTint(3000), c = [0.15, 0.3, 0.8], cold = lampOne(c[0], c[1], c[2], 6500), warm = lampOne(c[0], c[1], c[2], 3000);
  ok(!!warm.lamp && warm.lamp[0] > 1 && warm.lamp[2] < 1 && !cold.lamp, 'Lamp: a warm lamp is noted in the result, cool white is not');
  ok(warm.sim[0] / T[0] < cold.sim[0] - 1e-4 || warm.sim[2] / T[2] > cold.sim[2] + 1e-4 || key(warm) !== key(cold), 'Lamp: a strong color is aimed at cooler than in cool white light');
}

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
  // a fixed, clearly warm light color, so the block does not depend on how warm CL.WHITE_LIGHT is set
  const WARM = '#ffeedc', warm = { hex: '#ffffff', td: 4.9, light: WARM };
  const mk = (h, extra) => Object.assign({ carrier: warm, bands: [{ hex: '#00a3ff', td: 1.4, n: 4 }, { hex: '#ff37af', td: 2.5, n: 4 }, { hex: '#fff014', td: 4.3, n: 4 }], zone: 4, tau: 0.01, k: 5, h: h, tmin: 0.2, tmax: 2.2, m: 1 }, extra || {});
  // a gray ramp from white to black, one pixel per step
  const n = 16, ramp = { w: n, h: 1, data: new Float32Array(n * 3) };
  for (let i = 0; i < n; i++) ramp.data.fill(1 - i / (n - 1), i * 3, i * 3 + 3);
  const P = mk(0.1, { island: 1 }), s = CL.solve(ramp, P);
  let colored = 0, warmOk = true, worst = 0;
  const aW = CL.absorb(WARM, 4.9, 0.01, 5), Kr = 1 / s.contrast, t3 = [0, 0, 0];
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
  // the rating measures against the image itself, so warm grays count as an error
  const flatP = mk(0.1, { island: 1, carrier: { hex: '#ffffff', td: 4.9 } }), sFlat = CL.solve(ramp, flatP);
  ok(sFlat.toned === false && CL.rate(ramp, sFlat, 8) < 0.015, 'Carrier tone: not used for a color-neutral carrier, its grays rate as close (' + sFlat.toned + ', ' + CL.rate(ramp, sFlat, 8).toFixed(4) + ')');
  ok(s.toned === true && CL.rate(ramp, s, 8) > 3 * CL.rate(ramp, sFlat, 8), 'Carrier tone: warm grays count as an error in the rating (' + CL.rate(ramp, s, 8).toFixed(4) + ')');
  // adapt = false always aims at neutral: with coarse layers a single layer of cyan comes in (teal)
  const mk2 = (h, zone, extra) => Object.assign(mk(h, extra), { zone: zone, tmax: 2.4, bands: mk(h).bands.map(b => Object.assign({}, b, { n: zone })) });
  const coarse = CL.solve(ramp, mk2(0.1, 2, { island: 1 })), coarseOff = CL.solve(ramp, mk2(0.1, 2, { island: 1, adapt: false }));
  const only = (sol, i) => sol.counts.map(c => c[i]).join('');
  ok(coarseOff.toned === false && only(coarseOff, n - 1) === '100', 'Carrier tone: adapt = false brings a lone cyan layer into the darkest gray (' + only(coarseOff, n - 1) + ')');
  ok(coarse.counts.every(c => c.every(x => x === 0)), 'Carrier tone: with two coarse layers the grays stay pure carrier instead');
  // thinner layers: one layer each of C, M and Y cancels the cast in the darkest gray
  const chroma = (sol, i) => {
    const r = sol.sim[i * 3], g = sol.sim[i * 3 + 1], b = sol.sim[i * 3 + 2];
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), q = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return Math.hypot(1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * q);
  };
  // by default grays stay pure carrier at 0.08 mm too: mixing them from colors needs measured strengths
  ok(CL.solve(ramp, mk2(0.08, 3, { island: 1 })).counts.every(c => c.every(x => x === 0)), 'Carrier tone: grays are not mixed from colors unless grayMix is set');
  const fine = CL.solve(ramp, mk2(0.08, 3, { island: 1, grayMix: true }));
  ok(only(fine, n - 1) === '111' && chroma(fine, n - 1) < 0.5 * chroma(coarse, n - 1),
    'Carrier tone: with grayMix at 0.08 mm the darkest gray gets C+M+Y and less than half the cast (' + chroma(fine, n - 1).toFixed(3) + ' vs ' + chroma(coarse, n - 1).toFixed(3) + ')');
  ok(CL.grayMiss(mk2(0.08, 3)) < CL.grayMiss(mk2(0.1, 3)) - 0.1 && CL.grayMiss(flatP) === 0,
    'Carrier tone: grayMiss sees that 0.08 mm layers get more dark grays neutral (' + CL.grayMiss(mk2(0.08, 3)).toFixed(2) + ' vs ' + CL.grayMiss(mk2(0.1, 3)).toFixed(2) + ')');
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
/** Is the mesh closed (every edge once in each direction, no degenerate triangle), and what is its volume? Says nothing by itself. */
function closed(t) {
  const edges = new Map(), ids = new Map(), id = function (i) { const k = Math.round(t[i] * 1e4) + ',' + Math.round(t[i + 1] * 1e4) + ',' + Math.round(t[i + 2] * 1e4); let n = ids.get(k); if (n === undefined) { n = ids.size; ids.set(k, n); } return n; };
  let vol = 0, degenerate = 0;
  for (let q = 0; q < t.length; q += 9) {
    const k = [id(q), id(q + 3), id(q + 6)];
    if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) degenerate++;
    for (let e = 0; e < 3; e++) {
      const a = k[e], b = k[(e + 1) % 3];
      if (a < b) { const key = a * 4294967296 + b; edges.set(key, (edges.get(key) || 0) + 1); } else { const key = b * 4294967296 + a; edges.set(key, (edges.get(key) || 0) - 1); }
    }
    vol += (t[q] * (t[q + 4] * t[q + 8] - t[q + 5] * t[q + 7])
      - t[q + 1] * (t[q + 3] * t[q + 8] - t[q + 5] * t[q + 6])
      + t[q + 2] * (t[q + 3] * t[q + 7] - t[q + 4] * t[q + 6])) / 6;
  }
  let open = 0;
  edges.forEach(v => { if (v !== 0) open++; });
  return { ok: open === 0 && degenerate === 0, vol: vol, open: open, degenerate: degenerate };
}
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
ok(vols.white > 0 && vols.white < X * Y * res * res * (zFlat + P.tmax), 'white: volume positive and below the bounding box (' + vols.white.toFixed(1) + ' mm³); the exact sum is checked further down');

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

// Color card: ten fields of known layers, and the absorptions read back from what they let through
{
  const card = CL.colorCard(), s = card.sol, F = CL.CARD_FIELDS, zoneTop = card.base + s.zoneLayers * card.h;
  ok(card.X * card.res === 75 && card.Y * card.res === 46 && card.grip === 12 && F.length === 10, 'Color card: 75 x 46 mm, 10 fields on 75 x 34 mm and a 12 mm grip below');
  { // the grip carries no color and no field, and the stage keeps everything out from under the hand
    let colored = 0, st = CL.CARD_STAGE;
    for (let q = 34 * card.sol.bx; q < card.sol.bx * card.sol.by; q++) colored += card.sol.counts[0][q] + card.sol.counts[1][q] + card.sol.counts[2][q];
    const low = st.card[1] + st.card[3];
    ok(colored === 0 && st.grays.concat(st.colors).every(p => p.at[1] + p.at[3] < st.card[1]) && st.whites.every(a => a[1] + a[3] <= low) && st.dots.every(d => d[1] - st.dotR > 0 && d[1] + st.dotR < st.h && (d[0] + st.dotR < st.white[0] || d[0] - st.dotR > st.white[0] + st.white[2])),
      'Color card: nothing to read lies on the grip or below the card, the dots sit beside the white');
  }
  ok(F.slice(0, 3).every((f, i) => f.white === i + 1 && f.n.join('') === '000') && F.slice(3).every(f => f.thick === 1 && Math.abs(f.white + 0.1 * (f.n[0] + f.n[1] + f.n[2]) - 1) < 1e-9),
    'Color card: three white fields of 1, 2, 3 mm, seven color fields of 1 mm');
  ok(['200', '020', '002', '011', '101', '110', '111'].every((k, i) => F[i + 3].n.join('') === k), 'Color card: each color alone, each pair, all three');
  // per field: the layers in the mesh data are the listed ones, stacked, and the measuring area is flat at the listed thickness
  let fine = true, labelled = 0;
  F.forEach((f, i) => {
    const x0 = (i % 5) * 60, y0 = ((i / 5) | 0) * 68;
    for (let j = 4; j < 52; j++) for (let k = 4; k < 56; k++) {
      const q = (((y0 + j) / s.m) | 0) * s.bx + (((x0 + k) / s.m) | 0);
      let at = 0;
      for (let c = 0; c < 3; c++) { if (s.counts[c][q] !== f.n[c] || s.lo[c][q] !== at || s.hi[c][q] !== at + f.n[c]) fine = false; at += f.n[c]; }
      if (Math.abs(zoneTop + s.relief[(y0 + j) * s.w + x0 + k] - f.thick) > 1e-6) fine = false;
    }
    let raised = 0;
    for (let j = 56; j < 68; j++) for (let k = 0; k < 60; k++) if (s.relief[(y0 + j) * s.w + x0 + k] > 1 - zoneTop + 1e-6) raised++;
    if (raised >= 20) labelled++;
  });
  ok(fine, 'Color card: every measuring area has the listed layers and thickness, without lettering');
  ok(labelled === 10, 'Color card: every field is numbered below its frame');
  let outside = 0;
  for (let q = 0; q < s.bx * s.by; q++) if (s.counts[0][q] + s.counts[1][q] + s.counts[2][q] > 0 && ((q % s.bx) % 15 === 0 || (q % s.bx) % 15 === 14)) outside++;
  ok(outside === 0, 'Color card: white between the fields');
  const m = CL.buildMeshes({ X: card.X, Y: card.Y, res: card.res, F: 0, sol: s, h: card.h, base: card.base, tmax: 0 });
  let vol = check('Color card white', m.carrier);
  m.bands.forEach((b, c) => { const v = check('Color card color ' + c, b); vol += v; ok(Math.abs(v - 5 * 13 * 12 * 0.1) < 0.01, 'Color card: color ' + c + ' has 5 layers of 13 x 12 mm (' + v.toFixed(1) + ' mm³)'); });
  ok(Math.abs(vol - card.volume) < 0.01 * card.volume, 'Color card: parts fill the card (' + (vol / 1000).toFixed(2) + ' cm³)');

  // reading it back
  const truth = { white: [0.6, 0.9, 1.4], cyan: [18, 4, 1.5], magenta: [2, 20, 7], yellow: [0.4, 2.5, 15] };
  const seen = (loss, noise) => F.map((f, i) => CL.cardExpect(f, truth).map((t, ch) => t * loss * (noise ? 1 + noise * Math.sin(7 * i + 3 * ch) : 1)));
  const worst = r => Math.max(...Object.keys(truth).map(k => Math.max(...truth[k].map((a, ch) => Math.abs(r.abs[k][ch] - a) / Math.max(1, a)))));
  const exact = CL.cardFit(seen(0.7));
  ok(exact.ok && exact.used === 10 && worst(exact) < 1e-6 && exact.rms < 1e-9, 'Color card: exact readings give back the absorptions, whatever all fields lose alike');
  const noisy = CL.cardFit(seen(0.8, 0.08));
  ok(noisy.ok && worst(noisy) < 0.35 && noisy.rms > 0.01 && noisy.rms < 0.1, 'Color card: readings 8 % off stay close (worst ' + (worst(noisy) * 100).toFixed(0) + ' %, deviation ' + noisy.rms.toFixed(3) + ')');
  const drop = (r, ids) => r.map((t, i) => ids.indexOf(i + 1) >= 0 ? null : t);
  const part = CL.cardFit(drop(seen(0.7), [3, 10]));
  ok(part.ok && part.used === 8 && worst(part) < 1e-6, 'Color card: skipped fields are left out, the rest still gives the result');
  ok(CL.cardFit(drop(seen(0.7), [2, 3])).why === 'few' && CL.cardFit(drop(seen(0.7), [4, 8, 9, 10])).why === 'few' && CL.cardFit(drop(seen(1), [1, 2, 3, 4, 5, 6])).why === 'few',
    'Color card: not enough fields to tell white, or a color, apart is refused');
  ok(CL.cardFit(F.map(() => [0.5, 0.5, 0.5])).why === 'weak', 'Color card: all fields alike is refused');
  // a reading that would need a negative absorption: held at zero, the others still fitted
  const odd = seen(0.7); odd[5] = odd[5].map((t, ch) => ch === 0 ? t * 1.6 : t);
  const held = CL.cardFit(odd);
  ok(held.ok && Object.keys(held.abs).every(k => held.abs[k].every(a => a >= 0)), 'Color card: no negative absorption comes out (yellow, red: ' + held.abs.yellow[0].toFixed(2) + ')');
  ok(exact.spare === 5 && CL.cardFit(drop(seen(0.7, 0.3), [2, 7, 8, 9, 10])).spare === 0 && CL.cardFit(drop(seen(0.7, 0.3), [2, 7, 8, 9, 10])).ok, 'Color card: five fields give a result, flagged as unchecked (nothing left to compare the readings with)');
  { // the stated deviation is the error of the readings, however many fields were read
    const rnd = (() => { let x = 12345; return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; }; })();
    const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2831853 * rnd());
    let s10 = 0, s7 = 0, runs = 300;
    for (let k = 0; k < runs; k++) {
      const rd = F.map(f => CL.cardExpect(f, truth).map(t => t * Math.exp(0.12 * gauss())));
      s10 += CL.cardFit(rd).rms ** 2; s7 += CL.cardFit(drop(rd, [3, 9, 10])).rms ** 2;
    }
    const e10 = Math.sqrt(s10 / runs), e7 = Math.sqrt(s7 / runs);
    ok(Math.abs(e10 - 0.12) < 0.02 && Math.abs(e7 - 0.12) < 0.03, 'Color card: readings 12 % off are reported as about 12 % (10 fields: ' + (e10 * 100).toFixed(1) + ' %, 7 fields: ' + (e7 * 100).toFixed(1) + ' %)');
  }
  { // a color so dense that its field reads as black in one channel: that reading is left out, not taken as a value
    const dense = Object.assign({}, truth, { cyan: [40, 4, 1.5] });
    const rd = F.map(f => CL.cardExpect(f, dense).map(t => Math.max(t * 0.7, 0)));
    ok(rd[3][0] < CL.CARD_T_MIN, 'Color card: two layers of a dense cyan read below the floor in red (' + rd[3][0].toExponential(1) + ')');
    const r = CL.cardFit(rd);
    ok(r.ok && Math.abs(r.abs.cyan[0] - 40) < 0.5 && Math.abs(r.abs.magenta[0] - 2) < 0.1 && Math.abs(r.abs.white[0] - 0.6) < 0.05, 'Color card: the dense cyan is still found from its mixes (red: ' + r.abs.cyan[0].toFixed(1) + ' per mm), the others stay right');
  }
  const near = (a, b, e) => a.every((x, i) => Math.abs(x - b[i]) <= e);
  // reading the card from a photo: a photo is made up here from the stage, the card and a camera
  {
    const st = CL.CARD_STAGE;
    const inBox = (a, x, y) => x >= a[0] && x < a[0] + a[2] && y >= a[1] && y < a[1] + a[3];
    // what the screen plus card send out at a point of the stage, linear [R,G,B]
    const scene = (x, y, tr) => {
      if (inBox(st.card, x, y)) {
        const fx = x - st.card[0], fy = y - st.card[1], i = Math.min(4, (fx / 15) | 0) + 5 * Math.min(1, (fy / 17) | 0), u = fx % 15, v = fy % 17;
        if (u >= 1 && u < 14 && v >= 1 && v < 13) return CL.cardExpect(F[i], tr);
        return CL.cardExpect({ white: 1, n: [0, 0, 0] }, tr);
      }
      if (inBox(st.white, x, y)) return [1, 1, 1];
      for (const d of st.dots) if ((x - d[0]) ** 2 + (y - d[1]) ** 2 < st.dotR ** 2) return [1, 0, 1];
      for (const g of st.grays) if (inBox(g.at, x, y)) return [g.lv, g.lv, g.lv];
      for (const c of st.colors) if (inBox(c.at, x, y)) return c.rgb.map(v => v * c.lv);
      return [0, 0, 0];
    };
    // o: { quad: where the stage's corners (0,0),(w,0),(w,h),(0,h) land in the photo, W, H, gain, mix, gamma, noise, shade, tr }
    const shoot = o => {
      const back = CL.homography(o.quad, [[0, 0], [st.w, 0], [st.w, st.h], [0, st.h]]), data = new Uint8ClampedArray(o.W * o.H * 4);
      let seed = 7;
      const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; };
      const K = o.mix || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      for (let py = 0; py < o.H; py++) for (let px = 0; px < o.W; px++) {
        const p = CL.project(back, px + 0.5, py + 0.5);
        let c = [0.02, 0.02, 0.02]; // the room around the screen
        if (p[0] >= 0 && p[0] < st.w && p[1] >= 0 && p[1] < st.h) {
          const g = o.glow || [0, 0, 0], onCard = inBox(st.card, p[0], p[1]), tw = onCard ? scene(p[0], p[1], o.tr || truth) : null;
          const s0 = scene(p[0], p[1], o.tr || truth), s = onCard ? s0 : inBox(st.grip, p[0], p[1]) ? [0, 0, 0] : s0.map((v, ch) => g[ch] + (1 - g[ch]) * v), sh = 1 + (o.shade || 0) * (p[0] / st.w - 0.5) + (o.shade || 0) * 0.5 * (p[1] / st.h - 0.5);
          c = s.map(v => v * sh + (o.room && (inBox(st.card, p[0], p[1]) || inBox(st.grip, p[0], p[1])) ? o.room : 0));
        }
        const q = (py * o.W + px) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const v = (K[ch][0] * c[0] + K[ch][1] * c[1] + K[ch][2] * c[2]) * (o.gain || 0.9) + 0.004;
          data[q + ch] = Math.round(255 * Math.pow(Math.min(1, Math.max(0, v)), 1 / (o.gamma || 2.2)) + (o.noise || 0) * rnd());
        }
        data[q + 3] = 255;
      }
      return { data, width: o.W, height: o.H };
    };
    const want = (tr) => F.map(f => CL.cardExpect(f, tr || truth));
    // worst error of the readings, as a share, over everything a photo can tell from black
    const off = (r, tr) => { let w = 0; want(tr).forEach((t, i) => t.forEach((x, ch) => { if (x > 0.02) w = Math.max(w, Math.abs(r.readings[i][ch] - x) / x); })); return w; };
    ok(near(CL.project(CL.homography([[0, 0], [4, 0], [4, 2], [0, 2]], [[10, 10], [50, 14], [46, 40], [8, 30]]), 4, 2), [46, 40], 1e-9) && CL.homography([[0, 0], [1, 1], [2, 2], [3, 3]], [[0, 0], [1, 0], [1, 1], [0, 1]]) === null,
      'Photo: four points fix the view, four on a line are refused');
    const straight = [[60, 40], [860, 40], [860, 660], [60, 660]];
    const plain = shoot({ quad: straight, W: 920, H: 700 });
    const dots = CL.photoDots(plain);
    ok(dots && dots.every((p, i) => Math.hypot(p[0] - CL.project(CL.homography([[0, 0], [st.w, 0], [st.w, st.h], [0, st.h]], straight), st.dots[i][0], st.dots[i][1])[0], p[1] - CL.project(CL.homography([[0, 0], [st.w, 0], [st.w, st.h], [0, st.h]], straight), st.dots[i][0], st.dots[i][1])[1]) < 2),
      'Photo: the four corner dots are found, not the magenta field of the card');
    const r0 = CL.photoRead(plain, dots);
    ok(r0.ok && !r0.clipped && off(r0) < 0.04, 'Photo: a straight, clean photo gives back what the fields let through (worst ' + (off(r0) * 100).toFixed(1) + ' %)');
    { const dn = Object.assign({}, truth, { cyan: [40, 4, 1.5] }), pd = shoot({ quad: straight, W: 920, H: 700, tr: dn }), rd = CL.photoRead(pd, CL.photoDots(pd)), fd = CL.cardFit(rd.readings, CL.PHOTO_FLOOR, rd.caps);
      ok(rd.ok && rd.readings[3][0] === 0 && fd.ok && Math.abs(fd.abs.cyan[0] - 40) < 6, 'Photo: a field too dark to tell from black reads as 0 and is left out of the fit (dense cyan, red: ' + fd.abs.cyan[0].toFixed(1) + ' per mm)'); }
    const f0 = CL.cardFit(r0.readings);
    ok(f0.ok && worst(f0) < 0.12 && f0.rms < 0.05, 'Photo: the absorptions come back from the photo (worst ' + (worst(f0) * 100).toFixed(0) + ' %, deviation ' + f0.rms.toFixed(3) + ')');
    // a real one: taken at an angle, the camera's own brightness curve, colors bleeding into each other, uneven light, noise
    const hard = { quad: [[130, 90], [820, 40], [870, 640], [70, 600]], W: 940, H: 700, gain: 0.8, gamma: 1.9, noise: 6, shade: 0.25, mix: [[0.8, 0.15, 0.05], [0.1, 0.8, 0.1], [0.03, 0.17, 0.8]] };
    const ph = shoot(hard), r1 = CL.photoRead(ph, CL.photoDots(ph));
    ok(r1.ok && off(r1) < 0.12, 'Photo: angle, camera curve, bleeding colors, uneven light and noise cost at most ' + (r1.ok ? (off(r1) * 100).toFixed(0) : '?') + ' %');
    const f1 = CL.cardFit(r1.readings);
    ok(f1.ok && worst(f1) < 0.4 && f1.rms < 0.1, 'Photo: the absorptions from that photo stay close (worst ' + (worst(f1) * 100).toFixed(0) + ' %, deviation ' + f1.rms.toFixed(3) + ')');
    // the same without the camera correction would be far off: the gray patches and colors are what make it work
    const raw = st.fields.map(at => { const p = CL.project(r1.h, at[0] + 3, at[1] + 3), o = ((p[1] | 0) * ph.width + (p[0] | 0)) * 4; return [0, 1, 2].map(ch => CL.srgbToLin(ph.data[o + ch] / 255)); });
    ok(off({ readings: raw }) > 3 * off(r1), 'Photo: taking the pixels as they are would be several times worse');
    // photo turned on its side or upside down: the patches say which way is up
    const turned = n => { let q = hard.quad.map(p => p.slice()), W = hard.W, H = hard.H; for (let k = 0; k < n; k++) { q = q.map(p => [H - p[1], p[0]]); const t = W; W = H; H = t; } return shoot(Object.assign({}, hard, { quad: q, W, H })); };
    ok([1, 2, 3].every(n => { const p = turned(n), r = CL.photoRead(p, CL.photoDots(p)); return r.ok && off(r) < 0.12; }), 'Photo: turned by 90, 180 or 270 degrees it reads the same');
    // tapped by hand: any order, roughly on the dots
    const tapped = [2, 0, 3, 1].map(i => { const d = CL.photoDots(ph)[i]; return CL.photoSnap(ph, d[0] + 9, d[1] - 7); });
    const r2 = CL.photoRead(ph, tapped);
    ok(r2.ok && off(r2) < 0.12, 'Photo: four taps near the dots, in any order, do as well');
    ok(CL.photoSnap(ph, 470, 350).join() === '470,350', 'Photo: a tap far from any dot stays where it is');
    ok(CL.photoRead(ph, [[100, 100], [500, 120], [480, 400], [90, 380]]).why === 'refs' && CL.photoRead(ph, [[1, 1], [2, 2], [3, 3], [4, 4]]).ok === false && CL.photoRead(ph, null).why === 'dots',
      'Photo: points that are not the dots are refused');
    const over = shoot(Object.assign({}, hard, { gain: 1.6 })), r3 = CL.photoRead(over, CL.photoDots(over));
    ok(r3.ok && r3.clipped, 'Photo: an overexposed photo is flagged');
    const night = shoot(Object.assign({}, hard, { gain: 0.03 }));
    ok(!CL.photoDots(night) || !CL.photoRead(night, CL.photoDots(night)).ok, 'Photo: a photo far too dark is refused');
    ok(CL.photoDots({ data: new Uint8ClampedArray(200 * 100 * 4), width: 200, height: 100 }) === null, 'Photo: no dots in a black picture');
    // a room that is not dark: the card throws light back, seen alone on the grip (which lies on black) and taken off
    const lit = shoot(Object.assign({}, hard, { room: 0.08 })), r5 = CL.photoRead(lit, CL.photoDots(lit));
    ok(r5.ok && Math.abs(r5.room - 0.08) < 0.015 && off(r5) < 0.15 && r1.room < 0.01, 'Photo: room light on the card is measured on the grip (' + (r5.room * 100).toFixed(1) + ' %) and taken off the fields (worst ' + (off(r5) * 100).toFixed(0) + ' %)');
    { // without that, the white fields would look almost alike and the white far too clear
      const st2 = r5.readings.map(t => t.map(x => x + r5.room)), f5 = CL.cardFit(r5.readings, CL.PHOTO_FLOOR), f6 = CL.cardFit(st2, CL.PHOTO_FLOOR);
      ok(f5.ok && worst(f5) < 0.3 && (!f6.ok || (f6.abs.white[0] < 0.9 * truth.white[0] && worst(f6) > 1.5 * worst(f5))), 'Photo: with the room light left in, the white would come out much too clear (' + (f6.ok ? f6.abs.white[0].toFixed(2) : 'refused') + ' instead of ' + truth.white[0] + ' per mm in red)');
    }
    { // a yellow that lets no blue through in any of its fields: no refusal, it is at least as dense as the floor allows
      const dn = Object.assign({}, truth, { yellow: [0.4, 2.5, 70] }), rd = F.map(f => CL.cardExpect(f, dn).map(t => t < CL.PHOTO_FLOOR ? 0 : t)), fd = CL.cardFit(rd, CL.PHOTO_FLOOR);
      ok([5, 6, 7, 9].every(i => rd[i][2] === 0) && fd.ok && fd.abs.yellow[2] > 25 && Math.abs(fd.abs.yellow[1] - 2.5) < 0.1 && Math.abs(fd.abs.white[2] - 1.4) < 0.1 && Math.abs(fd.abs.cyan[2] - 1.5) < 0.2,
        'Color card: a yellow that is black in blue in all its fields comes out as at least that dense (' + (fd.ok ? fd.abs.yellow[2].toFixed(0) : '?') + ' per mm), the rest stays right');
    }
    { // a phone that pushes colors apart (pure red redder than the red in white) and a screen whose black glows blue
      const vivid = shoot(Object.assign({}, hard, { mix: [[1.5, -0.3, -0.2], [-0.25, 1.45, -0.2], [-0.1, -0.4, 1.5]], glow: [0.001, 0.006, 0.03] })), rv = CL.photoRead(vivid, CL.photoDots(vivid));
      const fv = rv.ok ? CL.cardFit(rv.readings, CL.PHOTO_FLOOR, rv.caps) : { ok: false };
      
      const offv = (() => { let w = 0; want().forEach((t, i) => t.forEach((x, ch) => { if (x > 0.02 && !rv.caps[i][ch]) w = Math.max(w, Math.abs(rv.readings[i][ch] - x) / x); })); return w; })();
      // blue is cut off in half the fields there, so only red and green can be expected to come back well
      const rg = fv.ok ? Math.max(...Object.keys(truth).map(k => Math.max(...[0, 1].map(ch => Math.abs(fv.abs[k][ch] - truth[k][ch]) / Math.max(1, truth[k][ch]))))) : 9;
      ok(rv.ok && offv < 0.2 && fv.ok && rg < 0.3 && fv.abs.yellow[2] > 5 && rv.caps.some(c => c[2] > 0), 'Photo: a color-boosting phone and a glowing black are taken out (uncut readings worst ' + (offv * 100).toFixed(0) + ' %, absorptions in red and green worst ' + (rg * 100).toFixed(0) + ' %)');
    }
    { // a photo of the earlier stage, with three color patches at full brightness in other places: still read
      const now = st.colors; st.colors = st.colors3;
      const oldShot = shoot(hard); st.colors = now;
      const ro = CL.photoRead(oldShot, CL.photoDots(oldShot));
      ok(ro.ok && ro.colors === st.colors3 && off(ro) < 0.12 && r1.colors === st.colors, 'Photo: a photo of the earlier stage (three color patches) is recognized and read as well (worst ' + (ro.ok ? (off(ro) * 100).toFixed(0) : '?') + ' %)');
    }
    { // a Sony raw file, made up here: blocks of one value each, stored the way the camera does
      const W = 128, H = 72, dataOff = 512, buf = new Uint8Array(dataOff + W * H), dv = new DataView(buf.buffer);
      buf[0] = buf[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, 8, true);
      const put = (off, tags) => { dv.setUint16(off, tags.length, true); let ext = off + 2 + tags.length * 12 + 4; tags.forEach((tg, i) => { const e = off + 2 + i * 12; dv.setUint16(e, tg[0], true); dv.setUint16(e + 2, tg[1], true); dv.setUint32(e + 4, tg[2].length, true); const size = tg[1] === 3 ? 2 : 4; let vo = e + 8; if (size * tg[2].length > 4) { vo = ext; dv.setUint32(e + 8, ext, true); ext += size * tg[2].length; } tg[2].forEach((v, k) => size === 2 ? dv.setUint16(vo + 2 * k, v, true) : dv.setUint32(vo + 4 * k, v, true)); }); };
      put(8, [[0x14a, 4, [64]]]);
      put(64, [[0x100, 3, [W]], [0x101, 3, [H]], [0x103, 3, [32767]], [0x111, 4, [dataOff]], [0x7010, 3, [8000, 10400, 12900, 14100]], [0x7310, 3, [512, 512, 512, 512]], [0x7313, 3, [2048, 1024, 1024, 1536]], [0x828e, 3, [0, 1, 1, 2]], [0xc61d, 3, [16383]]]);
      // stored value v (11 bit) for sixteen pixels of one color: largest at place 0, smallest at place 1, the rest "smallest + 0"
      const block = (o, v) => dv.setUint32(o, (v | v << 11 | 0 << 22 | 1 << 26) >>> 0, true);
      // left half: red 300, green 600, blue 150; right half: all 40 (near black, which is 512 / 4 / 2 = 64 stored... below it)
      for (let row = 0; row < H; row++) for (let b = 0; b < W / 16; b++) {
        const left = b < W / 32, firstColor = b % 2 === 0, red = row % 2 === 0;
        block(dataOff + row * W + b * 16, !left ? 70 : red ? (firstColor ? 300 : 600) : (firstColor ? 600 : 150));
      }
      const im = CL.arwDecode(buf.buffer), px = (x, y) => Array.from(im.data.slice((y * im.width + x) * 4, (y * im.width + x) * 4 + 3));
      // stored 300 -> sensor 600 (curve is 1:1 up to 2000, then doubled index), minus black 512, of 15871; times white balance 2 / 1 / 1.5
      const lin = (v, wb) => (v * 2 - 512) / (16383 - 512) * wb, exp = [lin(300, 2), lin(600, 1), lin(150, 1.5)], g = 0.85 / (Math.round(lin(600, 1) * 1023) / 1023);
      const want8 = exp.map(v => Math.round(255 * CL.linToSrgb(Math.max(0, Math.min(1, v * g)))));
      ok(im && im.width === 32 && im.height === 18 && px(3, 5).every((v, c) => Math.abs(v - want8[c]) <= 1) && px(28, 5).every(v => v < 12),
        'Sony raw: stored values come back as picture, white balanced and exposed (' + (im ? px(3, 5).join(',') : '?') + ' for ' + want8.join(',') + ')');
      const bad = buf.slice(); bad[64 + 2 + 2 * 12 + 8] = 1; // "uncompressed"
      ok(CL.arwDecode(bad.buffer) === null && CL.arwDecode(new Uint8Array(100).buffer) === null && CL.arwDecode(buf.buffer.slice(0, 2000)) === null, 'Sony raw: other kinds of file, and cut-off ones, are refused');
    }
    // other filaments, e.g. a much clearer white: still read right
    const clear = { white: [0.25, 0.3, 0.4], cyan: [9, 2, 0.8], magenta: [1, 11, 4], yellow: [0.2, 1.2, 8] };
    const pc = shoot(Object.assign({}, hard, { tr: clear })), r4 = CL.photoRead(pc, CL.photoDots(pc));
    ok(r4.ok && off(r4, clear) < 0.12, 'Photo: lighter filaments read as well (worst ' + (r4.ok ? (off(r4, clear) * 100).toFixed(0) : '?') + ' %)');
  }
  // the library the measured values are kept in
  ok(CL.cardKey('cyan', ' #00A3FF', '1.40') === 'cyan|#00a3ff|1.4' && CL.cardKey('white', '#ffffff', 4.9) !== CL.cardKey('white', '#ffffff', 5), 'Color card: one entry per role, color and TD value');
  const lib = CL.cardLibClean({ 'cyan|#00a3ff|1.4': [22.123456, 6, 1], 'grey|#808080|2': [1, 1, 1], 'cyan|#00a3ff|x': [1, 1, 1], 'magenta|#ff37af|2.5': [1, NaN, 1], 'yellow|#fff014|4.3': [1, 2], '__proto__': [1, 2, 3] });
  ok(Object.keys(lib).join() === 'cyan|#00a3ff|1.4' && lib['cyan|#00a3ff|1.4'][0] === 22.1235 && Object.keys(CL.cardLibClean(null)).length === 0 && Object.keys(CL.cardLibClean('x')).length === 0, 'Color card: a stored library keeps only well-formed entries');
  // ---------- expert card ----------
  {
    const xc = CL.expertCard({ cell: 0.4 }), xs = xc.sol, XF = CL.XCARD_FIELDS, zt = xc.base + xs.zoneLayers * xc.h, xst = CL.XCARD_STAGE;
    ok(xc.X * xc.res === 72 && xc.Y * xc.res === 72 && XF.length === 30 && xc.cell === 0.4 && XF.filter(f => f.kind === 'single').length === 9 && XF.filter(f => f.kind === 'mix').length === 6 && XF.filter(f => f.kind === 'white').length === 6 && XF.filter(f => f.kind === 'lines').length === 9,
      'Expert card: 72 x 72 mm, 30 fields: 9 single, 6 stacked, 6 white, 9 with rows');
    let good = true, share = true, flatOk = true;
    XF.forEach((f, i) => {
      const x0 = (i % 6) * 60, y0 = ((i / 6) | 0) * 60;
      let on = 0, rows = 0;
      for (let j = 6; j < 54; j += 2) {
        const q = ((y0 + j) / xs.m) * xs.bx + (x0 + 30) / xs.m, isOn = f.kind === 'lines' && [0, 1, 2].every(c => xs.counts[c][q] === f.on[c]) && f.on.join() !== f.n.join();
        const n = isOn ? f.on : f.n;
        let at = 0;
        f.order.forEach(c => { if (xs.counts[c][q] !== n[c] || xs.lo[c][q] !== at || xs.hi[c][q] !== at + n[c]) good = false; at += n[c]; });
        rows++; if (isOn) on++;
      }
      if (f.kind === 'lines' && Math.abs(on / rows - f.frac) > 1e-9) share = false;
      if (f.kind !== 'lines' && on) share = false;
      for (let j = 8; j < 52; j += 4) for (let k = 8; k < 52; k += 4) if (Math.abs(zt + xs.relief[(y0 + j) * xs.w + x0 + k] - f.thick) > 1e-6) flatOk = false;
    });
    ok(good, 'Expert card: every cell has the listed layers, stacked in the listed order');
    ok(share, 'Expert card: fields with rows have a quarter, half or three quarters of their rows colored');
    ok(flatOk, 'Expert card: every measuring area is flat at the listed thickness');
    ok(xs.lo[2][((120 + 30) / xs.m) * xs.bx + 30 / xs.m] === 0 && xs.lo[1][((120 + 30) / xs.m) * xs.bx + 30 / xs.m] === 1 && XF[12].label === 'Y+M', 'Expert card: the stack upside down has yellow at the bottom');
    let onGrip = 0;
    for (let q = 150 * xs.bx; q < xs.bx * xs.by; q++) onGrip += xs.counts[0][q] + xs.counts[1][q] + xs.counts[2][q];
    ok(onGrip === 0 && xst.fields.length === 30 && xst.fields.every(a => a[0] >= xst.card[0] && a[0] + a[2] <= xst.card[0] + xst.card[2] && a[1] >= xst.card[1] && a[1] + a[3] <= xst.card[1] + xst.card[3]) && xst.dots.every(d => d[0] + xst.dotR < xst.white[0] || d[0] - xst.dotR > xst.white[0] + xst.white[2]),
      'Expert card: no color on the grip, every measuring area on the card, the dots beside the white');
    const xm = CL.buildMeshes({ X: xc.X, Y: xc.Y, res: xc.res, F: 0, sol: xs, h: xc.h, base: xc.base, tmax: 0 });
    let xv = check('Expert card white', xm.carrier);
    xm.bands.forEach((b, c) => { xv += check('Expert card color ' + c, b); });
    ok(Math.abs(xv - xc.volume) < 0.01 * xc.volume, 'Expert card: parts fill the card (' + (xv / 1000).toFixed(2) + ' cm³)');
    const c2 = CL.expertCard({ cell: 0.2 }), c7 = CL.expertCard({ cell: 1.4 });
    ok(c2.sol.m === 1 && c2.cell === 0.2 && c7.sol.m === 2 && c7.cell === 0.4, 'Expert card: cells as wide as the nozzle, 0.4 mm where the fields cannot be cut into that width');

    // reading it: made-up readings from known filaments
    const tr = { white: [0.6, 0.9, 1.4], cyan: [9, 2, 0.8], magenta: [1, 10, 3.5], yellow: [0.2, 1.2, 8] };
    const ex = (n, thick, t) => CL.cardExpect({ n, white: thick - 0.1 * (n[0] + n[1] + n[2]) }, t || tr);
    const made = (blend, t2) => XF.map(f => {
      if (f.kind !== 'lines') return ex(f.n, f.thick, f.kind === 'single' && f.n[0] + f.n[1] + f.n[2] > 1 ? t2 : null).map(x => x * 0.8);
      const a = ex(f.on, f.thick), b = ex(f.n, f.thick);
      return a.map((x, ch) => 0.8 * (blend === 'log' ? Math.pow(x, f.frac) * Math.pow(b[ch], 1 - f.frac) : f.frac * x + (1 - f.frac) * b[ch]));
    });
    const e1 = CL.expertFit(made(), 0, null, null, { cell: 0.4 });
    ok(e1.ok && Object.keys(tr).every(k => tr[k].every((a, ch) => Math.abs(e1.abs[k][ch] - a) < 1e-6)) && e1.k.every(x => Math.abs(x - 0.8) < 1e-9), 'Expert card: the absorptions come back from the plain fields, and what all fields lose');
    ok(e1.layers.every((l, f) => l.every(x => Math.abs(x - Math.exp(-0.1 * [tr.cyan, tr.magenta, tr.yellow][f][f])) < 1e-6)) && e1.mixes.every(m => m.dev.every(x => Math.abs(x - 1) < 1e-6)) && e1.order.length === 2 && e1.order.every(m => m.dev.every(x => Math.abs(x - 1) < 1e-6)) && e1.white.every(m => m.dev.every(x => Math.abs(x - 1) < 1e-6)),
      'Expert card: a print that follows the model reads as that: layers alike, stacks and white as calculated');
    ok(e1.lines.length === 9 && e1.lines.every(l => l.dev.every(x => Math.abs(x - 1) < 1e-6) && l.thin < 0.99) && Math.abs(e1.skin.part - 1) < 1e-6 && Math.abs(e1.skin.gain - 1) < 1e-6, 'Expert card: rows whose light adds up read as calculated, skin rows as a perfect blend');
    const e2 = CL.expertFit(made('log'), 0, null, null, { cell: 0.4 });
    ok(e2.ok && e2.lines.every(l => l.dev.some(x => x < 0.97) && l.dev.every(x => x < 1 + 1e-9)) && e2.skin.part > 1.1, 'Expert card: rows that act like one thinned color read darker than calculated, and as more color than a blend of light');
    // second and third layer weaker than the first: seen as layers that let more through
    const weak = { white: tr.white, cyan: tr.cyan.map(a => a * 0.8), magenta: tr.magenta.map(a => a * 0.8), yellow: tr.yellow.map(a => a * 0.8) };
    const e3 = CL.expertFit(made('', weak), 0, null, null, { cell: 0.4 });
    ok(e3.ok && e3.layers.every(l => l[1] > l[0] + 0.01), 'Expert card: layers that do not multiply show as a different share per layer');
    ok(CL.expertFit(null).ok === false && CL.expertFit(made().slice(1)).ok === false && CL.expertFit(XF.map(() => [0.5, 0.5, 0.5])).ok === false, 'Expert card: missing or meaningless readings are refused');

    // from a photo: the stage with the card on it, rows drawn as rows
    const inB = (a, x, y) => x >= a[0] && x < a[0] + a[2] && y >= a[1] && y < a[1] + a[3];
    const sceneX = (x, y) => {
      if (inB(xst.card, x, y)) {
        const fx = x - xst.card[0], fy = y - xst.card[1], i = Math.min(5, (fx / 12) | 0) + 6 * Math.min(4, (fy / 12) | 0), u = fx % 12, v = fy % 12, f = XF[i];
        if (u >= 1.2 && u < 10.8 && v >= 1.2 && v < 10.8) return ex(f.kind === 'lines' && CL.xcardRow(f.frac, Math.floor((v - 1.2) / 0.4)) ? f.on : f.n, f.thick);
        return ex([0, 0, 0], 1);
      }
      if (inB(xst.white, x, y)) return [1, 1, 1];
      for (const d of xst.dots) if ((x - d[0]) ** 2 + (y - d[1]) ** 2 < xst.dotR ** 2) return [1, 0, 1];
      for (const g of xst.grays) if (inB(g.at, x, y)) return [g.lv, g.lv, g.lv];
      for (const c of xst.colors) if (inB(c.at, x, y)) return c.rgb.map(v => v * c.lv);
      return [0, 0, 0];
    };
    const PW = 1400, PH = 1250, quad = [[40, 30], [1360, 30], [1360, 1200], [40, 1200]], back = CL.homography(quad, [[0, 0], [xst.w, 0], [xst.w, xst.h], [0, xst.h]]), data = new Uint8ClampedArray(PW * PH * 4);
    for (let py = 0; py < PH; py++) for (let px = 0; px < PW; px++) {
      const p = CL.project(back, px + 0.5, py + 0.5), c = p[0] >= 0 && p[0] < xst.w && p[1] >= 0 && p[1] < xst.h ? sceneX(p[0], p[1]) : [0.02, 0.02, 0.02], q = (py * PW + px) * 4;
      for (let ch = 0; ch < 3; ch++) data[q + ch] = Math.round(255 * Math.pow(Math.min(1, Math.max(0, c[ch] * 0.9 + 0.004)), 1 / 2.2));
      data[q + 3] = 255;
    }
    const shot = { data, width: PW, height: PH }, xd = CL.photoDots(shot), xr = xd ? CL.photoRead(shot, xd, xst) : { ok: false };
    ok(xr.ok && xr.readings.length === 30 && xr.stats && xr.stats.length === 30 && xr.stats.every(Boolean), 'Expert card photo: found and read, with the rows of every field');
    if (xr.ok && xr.stats) {
      let w = 0;
      XF.forEach((f, i) => { if (f.kind === 'lines') return; ex(f.n, f.thick).forEach((x, ch) => { if (x > 0.03) w = Math.max(w, Math.abs(xr.readings[i][ch] - x) / x); }); });
      ok(w < 0.08, 'Expert card photo: the plain fields are read right (worst ' + (w * 100).toFixed(1) + ' % off)');
      const ef = CL.expertFit(xr.readings, CL.PHOTO_FLOOR, xr.caps, xr.stats, { cell: 0.4 });
      const plainMod = Math.max(...XF.map((f, i) => f.kind === 'lines' ? 0 : xr.stats[i].mod[1])), half = XF.findIndex(f => f.kind === 'lines' && f.frac === 0.5 && f.thick === 1 && f.on.join() === '0,1,1' && !f.n[2]);
      ok(ef.ok && xr.stats[half].mod[1] > 0.3 && plainMod < 0.05 && ef.lines.every(l => l.mod > 0.05), 'Expert card photo: rows are seen as rows, plain fields as plain (' + xr.stats[half].mod[1].toFixed(2) + ' against ' + plainMod.toFixed(3) + ')');
      ok(ef.ok && ef.lines.every(l => l.dev.every(x => x === null || Math.abs(x - 1) < 0.06)) && ef.skin.part > 0.85 && ef.skin.part < 1.15 && ef.blur.length === 2 && ef.blur.every(b => b.sigma !== null && b.sigma < 0.2),
        'Expert card photo: sharp rows that add up read as that (worst ' + (ef.ok ? (100 * Math.max(...ef.lines.map(l => Math.max(...l.dev.map(x => x === null ? 0 : Math.abs(x - 1)))))).toFixed(1) : '?') + ' % off, skin rows ' + (ef.ok ? Math.round(ef.skin.part * 100) : '?') + ' % of a perfect blend, blur ' + (ef.ok ? ef.blur.map(b => b.sigma === null ? '-' : b.sigma.toFixed(2)).join(' / ') : '?') + ' mm)');
    }
    // the photo of the card with 30 fields, read as the old card with 10: an answer either way, never an exception
    let asOld = null, threwOld = '';
    try { asOld = CL.photoRead(shot, xd); if (asOld.ok) asOld = { ok: true, fit: CL.cardFit(asOld.readings, CL.PHOTO_FLOOR, asOld.caps) }; } catch (e) { threwOld = String(e && e.message || e); }
    ok(!threwOld && asOld && typeof asOld.ok === 'boolean' && (!asOld.ok || typeof asOld.fit.ok === 'boolean'), 'Expert card photo: read as the old color card it gives an answer and does not throw' + (threwOld ? ' (' + threwOld + ')' : ''));
  }
  // thickness for a brightness also when the white lets one channel through completely
  ok(Math.abs(CL.carrierLum([0, 0.5, 0.9], CL.carrierDepth([0, 0.5, 0.9], 0.4)) - 0.4) < 1e-6 && CL.carrierDepth([0, 0, 0], 0.5) === 0 && isFinite(CL.carrierDepth([0, 0.5, 0.9], 0.01)), 'Color card: carrierDepth works for a measured white with a channel at zero');
  const dark = CL.cardFit(seen(0.7).map(t => t.map(x => x * 1e-6)));
  ok(!dark.ok || Object.keys(dark.abs).every(k => dark.abs[k].every(isFinite)), 'Color card: black readings give a refusal or finite values, never NaN');
  // measured absorptions take the place of color and TD value in the calculation
  const a = CL.absorb('#00a3ff', 1.4, 0.01, 5);
  ok(CL.absorbOf({ hex: '#00a3ff', td: 1.4 }, 0.01, 5).every((x, i) => x === a[i]) && CL.absorbOf({ hex: '#ffffff', td: 9, abs: [1, 2, 3] }, 0.01, 5).join() === '1,2,3', 'Color card: a filament with measured absorption uses it, others the model');
  const img = { w: 4, h: 1, data: Float32Array.from([0.8, 0.2, 0.2, 0.2, 0.7, 0.3, 0.2, 0.3, 0.8, 0.5, 0.5, 0.5]) };
  const P = bands => ({ carrier: { hex: '#ffffff', td: 4.9 }, bands, zone: 4, tau: 0.01, k: 5, h: 0.1, tmin: 0.2, tmax: 2.2, m: 1, island: 1 });
  const B = [['#00a3ff', 1.4], ['#ff37af', 2.5], ['#fff014', 4.3]];
  const s1 = CL.solve(img, P(B.map(b => ({ hex: b[0], td: b[1], n: 4 })))), s2 = CL.solve(img, P(B.map(b => ({ hex: '#888888', td: 50, n: 4, abs: CL.absorb(b[0], b[1], 0.01, 5) }))));
  ok(s1.counts.every((c, i) => c.join() === s2.counts[i].join()) && s1.sim.join() === s2.sim.join(), 'Color card: the solver gets the same result from measured absorptions as from the model they came from');
  const s3 = CL.solve(img, P(B.map((b, i) => ({ hex: b[0], td: b[1], n: 4, abs: [truth.cyan, truth.magenta, truth.yellow][i] }))));
  ok(s3.sim.join() !== s1.sim.join(), 'Color card: other measured absorptions change the preview');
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

// 3MF: vertices merged, all triangles present, objects named
// the model in pieces is the model in one string, and a zip packed from pieces unpacks to the same bytes
{
  const two = [{ name: 'Weiß <1>', hex: '#ffffff', tris: meshes.white }, { name: 'Cyan', hex: '#0086d6', tris: meshes.cyan }];
  const whole = CL.model3mf(two), pieces = Array.from(CL.model3mfChunks(two));
  ok(pieces.length > 3 && pieces.join('') === whole && pieces.every(p => p.length < 2e6), '3MF: the model comes in pieces that join to the same text');
  let threw = false; try { CL.check3mf(7e7); } catch (e) { threw = !!e.tooBig; }
  ok(threw, '3MF: a model past the zip limit is refused with the "too big" mark');
  const fs = require('fs'), fz = require('zlib'), src = fs.readFileSync(path.join(__dirname, '..', 'js', 'i18n.js'), 'utf8'), html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  // a long pack must let the page breathe: pieces that take 30 ms each, a timer of the page has to get its turn in between
  {
    const slow = function* () { for (let i = 0; i < 8; i++) { const t0 = Date.now(); while (Date.now() - t0 < 30); yield 'piece ' + i + '\n'; } };
    let turns = 0, ticks = [], going = true;
    const beat = function () { if (going) { turns++; setTimeout(beat, 5); } }; setTimeout(beat, 5);
    waits.push(CL.zipPack([{ name: 'a.txt', data: new TextEncoder().encode('hello') }, { name: 'slow.txt', chunks: slow() }], function (n) { ticks.push(n); }).then(function (zp) {
      going = false;
      ok(turns >= 2 && ticks.length >= 2 && ticks.every(function (n, i) { return n >= 5 && n <= 5 + 8 * 8 && (!i || n > ticks[i - 1]); }), 'ZIP: a long pack pauses for the page and reports its progress (' + turns + ' turns of the page, ' + ticks.length + ' reports)');
    }));
  }
  waits.push(CL.zipPack([{ name: 'a.txt', data: new TextEncoder().encode('hello') }, { name: 'm.model', chunks: CL.model3mfChunks(two) }]).then(function (zp) {
    const z = Buffer.concat(zp.map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength)));
    // walk the central directory: sizes, method and CRC of the second file, then inflate it
    const eo = z.length - 22, cd = z.readUInt32LE(eo + 16), n = z.readUInt16LE(eo + 10);
    let o = cd, last = null;
    for (let i = 0; i < n; i++) { last = { method: z.readUInt16LE(o + 10), crc: z.readUInt32LE(o + 16), size: z.readUInt32LE(o + 20), usize: z.readUInt32LE(o + 24), at: z.readUInt32LE(o + 42) }; o += 46 + z.readUInt16LE(o + 28) + z.readUInt16LE(o + 30) + z.readUInt16LE(o + 32); }
    const st = last.at + 30 + z.readUInt16LE(last.at + 26) + z.readUInt16LE(last.at + 28), body = z.subarray(st, st + last.size);
    const text = (last.method === 8 ? fz.inflateRawSync(body) : body).toString('utf8');
    ok(n === 2 && text === whole && last.usize === Buffer.byteLength(whole) && last.crc === (fz.crc32 ? fz.crc32(Buffer.from(whole)) : last.crc), '3MF: the packed model unpacks to the same text, with the right size and checksum');
  }).catch(function (e) { ok(false, '3MF: packing from pieces failed: ' + e.message); }));
  const keys = (src.match(/^\s*'[^']+': \[/gm) || []).map(k => k.trim()), ids = (html.match(/\sid="[^"]+"/g) || []);
  ok(keys.length > 300 && new Set(keys).size === keys.length, 'Texts: no key is defined twice (' + keys.filter((k, i) => keys.indexOf(k) !== i).join(' ') + ')');
  ok(new Set(ids).size === ids.length, 'Page: no id occurs twice (' + ids.filter((k, i) => ids.indexOf(k) !== i).join(' ') + ')');
}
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
// Several objects in one file (test plate): every group is an object and an item of its own
{
  const tri = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0]);
  const gp = [{ name: 'W', hex: '#ffffff', tris: tri, slot: 1, group: 0, groupName: '1 A' }, { name: 'C', hex: '#0086d6', tris: tri, slot: 2, group: 0, groupName: '1 A' },
    { name: 'W', hex: '#ffffff', tris: tri, slot: 1, group: 1, groupName: '2 B' }];
  const gx = CL.model3mf(gp, 'plate'), gc = CL.config3mf(gp, 'plate', { layer_height: 0.1 });
  ok((gx.match(/<base /g) || []).length === 2 && (gx.match(/<item objectid=/g) || []).length === 2 && /<item objectid="5"\/>\n<item objectid="6"\/>/.test(gx) &&
    /<object id="5" type="model" name="1 A">\n<components>\n<component objectid="2"\/>\n<component objectid="3"\/>\n<\/components>/.test(gx) &&
    /<object id="6" type="model" name="2 B">\n<components>\n<component objectid="4"\/>\n<\/components>/.test(gx) && /id="4" type="model" name="W" pid="1" pindex="0"/.test(gx),
    '3MF: parts with a group become one object and one plate item per group, the same filament is one material');
  ok((gc.match(/<object id=/g) || []).length === 2 && (gc.match(/key="layer_height"/g) || []).length === 2 && /<object id="6">\n    <metadata key="name" value="2 B"\/>[\s\S]*<part id="4"[\s\S]*key="extruder" value="1"/.test(gc),
    '3MF settings: every object carries the print settings and its own parts with their slots');
  const gr = CL.ranges3mf([[{ min: 0.2, max: 0.7, layer: 0.08 }], [{ min: 0.2, max: 0.9, layer: 0.08 }]]);
  ok(/<object id="1">\n  <range min_z="0.2" max_z="0.7">/.test(gr) && /<object id="2">\n  <range min_z="0.2" max_z="0.9">/.test(gr), '3MF height ranges: one list per object');
}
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

// The relief follows the image (p.follow): thick where the image is dark, whatever the color layers are
{
  const m = { white: { hex: '#ffffff', td: 4, abs: [0.45, 0.54, 0.82] }, cyan: { hex: '#0086d6', td: 7.2, abs: [17.5, 7.8, 4.3] },
    magenta: { hex: '#ec008c', td: 3.9, abs: [0.8, 21, 8.7] }, yellow: { hex: '#f4ee2a', td: 6.2, abs: [0, 0, 16] } };
  const W = 64, d = new Float32Array(W * W * 3), cols = ['#000000', '#3a2416', '#808080', '#ffffff', '#ffe000', '#f4ee2a', '#2040d0', '#e02020'];
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) d.set(CL.hexToLin(cols[i >> 3]), (j * W + i) * 3);
  const pf = { carrier: m.white, bands: [m.cyan, m.magenta, m.yellow].map(function (x) { return Object.assign({ n: 5 }, x); }), zone: 5, tau: 0.04, k: 3, h: 0.1, tmin: 0.2, tmax: 2.1, m: 4, follow: true };
  const sol = CL.solve({ w: W, h: W, data: d }, pf);
  const rel = function (c) { return sol.relief[32 * W + c * 8 + 4]; }, sim = function (c) { const q = (32 * W + c * 8 + 4) * 3; return [sol.sim[q], sol.sim[q + 1], sol.sim[q + 2]]; };
  const lay = function (c) { const q = 8 * sol.bx + c * 2; return sol.counts.map(function (a) { return a[q]; }); };
  ok(Math.abs(rel(0) - 2.1) < 1e-6 && Math.abs(rel(3) - 0.2) < 1e-6 && rel(1) > rel(3) && rel(2) > rel(3) && rel(1) <= rel(0) && rel(2) <= rel(0), 'Relief follows the image: black is thickest (' + rel(0).toFixed(2) + '), white thinnest (' + rel(3).toFixed(2) + '), the tones between');
  ok(Math.abs(rel(4) - rel(3)) < 0.45 && rel(5) < 0.9, 'Relief follows the image: a pure yellow stays about as thin as white (' + rel(4).toFixed(2) + ' mm), the layers make the color');
  const bk = sim(0), Y = 0.2126 * bk[0] + 0.7152 * bk[1] + 0.0722 * bk[2], lb = lay(0);
  ok(Y < 0.03 && lb[0] >= 2 && lb[1] >= 1 && lb[2] >= 1, 'Relief follows the image: black gets the dark stack ' + lb.join('/') + ' (brightness ' + Y.toFixed(3) + ')');
  ok(lay(3).join('/') === '0/0/0' && lay(4)[2] >= 1 && lay(4)[0] === 0 && lay(6)[0] >= 1 && lay(7)[1] >= 1, 'Relief follows the image: white stays white, yellow, blue and red get their colors');
  // the same image in gray has the same relief wherever the strongest channel is the same: no step from the layers
  const g2 = new Float32Array(W * W * 3); for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 3; if (i < 32) { g2[o] = 0.5; g2[o + 1] = 0.5; g2[o + 2] = 0.5; } else { g2[o] = 0.5; g2[o + 1] = 0.05; g2[o + 2] = 0.05; } }
  const s2 = CL.solve({ w: W, h: W, data: g2 }, pf);
  ok(Math.abs(s2.relief[32 * W + 10] - s2.relief[32 * W + 50]) < 0.55 && s2.counts[1][8 * s2.bx + 12] > 0, 'Relief follows the image: where gray meets red of the same strength the relief steps by no more than the allowed correction');
}
// Thin peaks: a dark line one pixel wide must not become a wall as high as the relief goes
{
  const W = 48, d = new Float32Array(W * W * 3).fill(0.8);
  for (let j = 0; j < W; j++) { const q = (j * W + 20) * 3; d[q] = d[q + 1] = d[q + 2] = 0; }      // a line, 1 pixel = 0.25 mm
  for (let j = 0; j < W; j++) for (let i = 30; i < 44; i++) { const q = (j * W + i) * 3; d[q] = d[q + 1] = d[q + 2] = 0; } // a bar, 3.5 mm
  const base = Object.assign({}, P, { m: 4, cell: 1 }), img = { w: W, h: W, data: d };
  const free = CL.solve(img, base), lim = CL.solve(img, Object.assign({ thin: 1, rise: 0.6 }, base));
  const at = function (s, i) { return s.relief[24 * W + i]; };
  ok(at(free, 20) - at(free, 10) > 1 && at(lim, 20) - at(lim, 10) <= 0.6 + 1e-6 && at(lim, 20) > at(lim, 10), 'Thin peaks: a line 0.25 mm wide rises ' + (at(lim, 20) - at(lim, 10)).toFixed(2) + ' mm instead of ' + (at(free, 20) - at(free, 10)).toFixed(2) + ' mm');
  ok(Math.abs(at(lim, 37) - at(free, 37)) < 1e-6 && Math.abs(at(lim, 10) - at(free, 10)) < 1e-6, 'Thin peaks: a wide dark area and the light ground keep their height');
  ok(lim.sim[(24 * W + 20) * 3 + 1] > free.sim[(24 * W + 20) * 3 + 1], 'Thin peaks: the preview shows the line as light as it is then printed');
}

// Gray stays gray, and a tone between two stacks is screened in rows (p.follow)
{
  const fl = { white: { hex: '#ffffff', td: 4.9, abs: [0.43, 0.54, 0.84] }, cyan: { hex: '#00a3ff', td: 1.4, abs: [17.82, 7.75, 4.35] }, magenta: { hex: '#ff37af', td: 2.5, abs: [0.46, 21.39, 8.68] }, yellow: { hex: '#fff014', td: 4.3, abs: [0, 0, 15.61] } };
  const P = (x) => Object.assign({ carrier: fl.white, bands: [fl.cyan, fl.magenta, fl.yellow].map(f => Object.assign({ n: 4 }, f)), zone: 4, tau: 0.01, k: 5, h: 0.1, tmin: 0.2, tmax: 1.4, m: 2, cell: 0.4, scatter: 0.2, follow: true, followBlur: 0 }, x);
  // gray wedge from black to white, 8 steps of 12 px
  const W = 96, H = 24, d = new Float32Array(W * H * 3);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = CL.srgbToLin(((i / 12) | 0) / 7); d[(j * W + i) * 3] = d[(j * W + i) * 3 + 1] = d[(j * W + i) * 3 + 2] = v; }
  const sg = CL.solve({ w: W, h: H, data: d }, P({ screen: true }));
  const used = new Set(); for (let c = 0; c < sg.bx * sg.by; c++) used.add(sg.counts.map(a => a[c]).join('/'));
  ok([...used].every(k => k === '0/0/0' || k === '2/1/1'), 'Gray wedge: only the bare carrier and the dark stack (' + [...used].join(', ') + ')');
  // a flat tone halfway between 1/1/1 and 1/1/2 (in blue): rows alternate with the screen, one stack without
  const tb = { w: 48, h: 48, data: new Float32Array(48 * 48 * 3) }, pad = { w: 48, h: 48, data: tb.data };
  for (let q = 0; q < 48 * 48; q++) { const top = q < 48 * 4, bot = q >= 48 * 44; tb.data[q * 3] = top ? 1 : bot ? 0 : 0.16; tb.data[q * 3 + 1] = top ? 1 : bot ? 0 : 0.054; tb.data[q * 3 + 2] = top ? 1 : bot ? 0 : 0.027; }
  const kinds = (s) => { const u = new Set(); for (let bj = 6; bj < 18; bj++) for (let bi = 2; bi < 22; bi++) u.add(s.counts.map(a => a[bj * s.bx + bi]).join('/')); return [...u].sort(); };
  const off = kinds(CL.solve(pad, P({}))), on = CL.solve(pad, P({ screen: true })), onK = kinds(on);
  let rows = true; for (let bj = 6; bj < 18; bj++) { const k = on.counts.map(a => a[bj * on.bx + 2]).join('/'); for (let bi = 3; bi < 22; bi++) if (on.counts.map(a => a[bj * on.bx + bi]).join('/') !== k) rows = false; }
  ok(off.length === 1 && onK.length === 2 && rows, 'Line screen: whole rows alternate between two neighboring stacks (' + off.join(', ') + ' -> ' + onK.join(', ') + ')');
}

// Ridges narrower than the nozzle: one pixel wide rises one layer at most, two pixels wide keeps its height
{
  const fl = { white: { hex: '#ffffff', td: 4.9, abs: [0.43, 0.54, 0.84] }, cyan: { hex: '#00a3ff', td: 1.4, abs: [17.82, 7.75, 4.35] }, magenta: { hex: '#ff37af', td: 2.5, abs: [0.46, 21.39, 8.68] }, yellow: { hex: '#fff014', td: 4.3, abs: [0, 0, 15.61] } };
  const W = 60, H = 40, d = new Float32Array(W * H * 3).fill(0.8);
  for (let j = 0; j < H; j++) { for (const i of [15, 40, 41]) { d[(j * W + i) * 3] = d[(j * W + i) * 3 + 1] = d[(j * W + i) * 3 + 2] = 0.3; } }
  for (let i = 0; i < W; i++) for (let c = 0; c < 3; c++) { d[i * 3 + c] = 1; d[((H - 1) * W + i) * 3 + c] = 0; }
  const P = (x) => Object.assign({ carrier: fl.white, bands: [fl.cyan, fl.magenta, fl.yellow].map(f => Object.assign({ n: 4 }, f)), zone: 4, tau: 0.01, k: 5, h: 0.1, tmin: 0.2, tmax: 1.4, m: 2, cell: 0.4, scatter: 0.2, thin: 0.4, follow: true, followBlur: 0 }, x);
  const a = CL.solve({ w: W, h: H, data: d }, P({ narrow: false })).relief, b = CL.solve({ w: W, h: H, data: d }, P({})).relief, q = 20 * W;
  const r1 = b[q + 15] - Math.max(b[q + 13], b[q + 17]), r1off = a[q + 15] - Math.max(a[q + 13], a[q + 17]), r2 = b[q + 40] - b[q + 37], r2off = a[q + 40] - a[q + 37];
  ok(r1off > 0.25 && r1 <= 0.1 + 1e-6 && r1 > 0 && Math.abs(r2 - r2off) < 1e-6 && r2 > 0.25, 'Narrow ridges: one pixel wide rises ' + r1.toFixed(2) + ' mm instead of ' + r1off.toFixed(2) + ', two pixels wide keeps its ' + r2.toFixed(2) + ' mm');
}

// Tuning blocks: a set with its own block must name every switch 'default' has, so a new rule is decided
// for each set and none falls back to the solver's built-in value by accident.
{
  const def = Object.keys(CL.SOLVER_TUNING['default']);
  Object.keys(CL.SOLVER_TUNING).forEach(function (kit) {
    const miss = def.filter(k => !(k in CL.SOLVER_TUNING[kit]));
    ok(!miss.length, 'Tuning block ' + kit + ': all ' + def.length + ' switches set' + (miss.length ? ' (missing: ' + miss.join(', ') + ')' : ''));
  });
}

// Stack choice "pixel" (p.match: 'pixel', Bambu Lab PLA Basic): every cell gets the nearest stack of the measured table
{
  const kit = 'bambu-pla-basic-cmyk', by = {};
  CL.FILAMENTS.filter(e => e.kit === kit).forEach(e => { by[e.role] = { hex: e.hex, td: e.td, abs: e.abs }; });
  by.white.stacks = STACK_TABLE;
  const P = [[245, 243, 238], [150, 185, 225], [225, 170, 185], [205, 150, 120], [128, 128, 128], [8, 8, 8]], pw = 24, W = pw * P.length, H = pw, data = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) data[(y * W + x) * 3 + k] = CL.srgbToLin(P[(x / pw) | 0][k] / 255);
  // one cell of blue in the middle of the white patch
  for (let y = 10; y < 12; y++) for (let x = 10; x < 12; x++) for (let k = 0; k < 3; k++) data[(y * W + x) * 3 + k] = CL.srgbToLin(P[1][k] / 255);
  const base = { carrier: by.white, bands: ['cyan', 'magenta', 'yellow'].map(r => Object.assign({ n: 7 }, by[r])), zone: 7, tau: 0.01, k: 5, h: 0.1, tmin: 0.2, tmax: 1.7, m: 2, cell: 0.4, scatter: 0.2, thin: 0.4 };
  const at = function (sol, i) { const c = Math.floor(pw / 4) * sol.bx + Math.floor((i * pw + pw / 2) / 2); return sol.counts.map(a => a[c]).join('/'); };
  const sum = function (t) { return t.split('/').reduce((x, y) => x + +y, 0); };
  const px = CL.solve({ w: W, h: H, data: data }, Object.assign({}, base, CL.tuningFor(kit)));
  ok(CL.tuningFor(kit).match === 'pixel', 'Bambu Lab PLA Basic uses the stack choice "pixel"');
  ok(at(px, 0) === '0/0/0', 'Pixel: a white gets no color layer (' + at(px, 0) + ')');
  ok(at(px, 1) === '1/0/0', 'Pixel: a light blue gets one layer of cyan (' + at(px, 1) + ')');
  ok(/^0\/1\/0$/.test(at(px, 2)) && /^0\/[12]\/[123]$/.test(at(px, 3)), 'Pixel: a pink gets magenta, a skin tone magenta and yellow, neither any cyan (' + at(px, 2) + ', ' + at(px, 3) + ')');
  ok(sum(at(px, 5)) >= 5 && sum(at(px, 5)) <= 7, 'Pixel: a black gets a stack of many layers (' + at(px, 5) + ')');
  const one = px.counts.map(a => a[5 * px.bx + 5]).join('/');
  ok(one === '1/0/0' && px.counts[0][5 * px.bx + 4] === 0 && px.counts[0][4 * px.bx + 5] === 0, 'Pixel: a single cell of another color keeps its own stack, nothing merges it into its surroundings (' + one + ')');
}

// Stack card: every stack of 0..3 layers per color once, layers stacked without gaps, colors only inside the fields
{
  const c = CL.stackCard(3), s = c.sol, set = new Set(c.fields.map(f => f.n.join('/')));
  ok(c.fields.length === 64 && set.size === 64 && s.zoneLayers === 9, 'Stack card: 64 fields, every stack of 0 to 3 layers of cyan, magenta and yellow once');
  const big = CL.stackCard(), mid = CL.stackCard(4), bs = big.sol;
  let bigFine = new Set(big.fields.map(f => f.n.join('/'))).size === 216, bigCol = 0;
  big.fields.forEach(function (f) { const q = Math.round(f.y / big.res / bs.m + 3) * bs.bx + Math.round(f.x / big.res / bs.m + 3); for (let b = 0; b < 3; b++) if (bs.counts[b][q] !== f.n[b]) bigFine = false; });
  for (let q = 0; q < bs.bx * bs.by; q++) if (bs.counts[0][q] + bs.counts[1][q] + bs.counts[2][q]) bigCol++;
  ok(bigFine && big.fields.length === 216 && bs.zoneLayers === 15 && bigCol === 215 * 49 && big.X * big.res === 166 && big.Y * big.res === 110 && big.maxHeight === 2.4 &&
    mid.fields.length === 125 && mid.X * mid.res === 142 && mid.Y * mid.res === 94, 'Stack card: by default 216 fields (0 to 5 layers per color) on 166 x 110 mm, 125 fields on 142 x 94 mm');
  let fine = true, colored = 0;
  c.fields.forEach(function (f) {
    const q = Math.round(f.y / c.res / s.m + 4) * s.bx + Math.round(f.x / c.res / s.m + 4);
    let k = 0;
    for (let b = 0; b < 3; b++) { if (s.counts[b][q] !== f.n[b] || s.lo[b][q] !== k || s.hi[b][q] !== k + f.n[b]) fine = false; k += f.n[b]; }
  });
  for (let q = 0; q < s.bx * s.by; q++) if (s.counts[0][q] + s.counts[1][q] + s.counts[2][q]) colored++;
  ok(fine && colored === 63 * 81, 'Stack card: each field holds its layers from the bottom up (cyan, magenta, yellow), 9 x 9 mm of color per field and none outside (' + colored + ' cells)');
  // every order: the same fields and layer counts, the colors stacked without gaps in the order asked for
  let ordFine = CL.STACK_ORDERS.length === 6;
  CL.STACK_ORDERS.forEach(function (o) {
    const d = CL.stackCard(3, o), ds = d.sol, seq = o.split('').map(ch => 'cmy'.indexOf(ch)), f = d.fields.find(x => x.n.join('/') === '1/2/3');
    const q = Math.round(f.y / d.res / ds.m + 4) * ds.bx + Math.round(f.x / d.res / ds.m + 4);
    let k = 0;
    seq.forEach(function (b) { if (ds.counts[b][q] !== f.n[b] || ds.lo[b][q] !== k || ds.hi[b][q] !== k + f.n[b]) ordFine = false; k += f.n[b]; });
    if (d.order !== o || k !== 6) ordFine = false;
    const dm = CL.buildMeshes({ X: d.X, Y: d.Y, res: d.res, F: 0, sol: ds, h: d.h, base: d.base, tmax: 0 });
    if (!dm.bands.every(b => b.length > 0)) ordFine = false;
  });
  ok(ordFine && CL.stackCard(3, 'xyz').order === 'cmy', 'Stack card: all six orders of the colors can be built, each stacks its layers bottom up in the order asked for');
  // measured stacks of a set
  {
    const T = STACK_TABLE, at = (c, m, y) => T.t[c + 4 * (m + 4 * y)];
    ok(T.t.length === 64 && T.t.every(t => t.length === 3 && t.every(x => x > 0 && x <= 1)) && at(0, 0, 0).join() === '1,1,1' &&
      Object.keys(CL.KIT_STACKS).every(k => CL.FILAMENT_KITS[k]), 'Measured stacks: the table of a set has a color for each of its 64 stacks, white is 1, every table belongs to a set');
    {
      // a table of the measuring card: only the stacks up to `sum` layers, in the card's order
      const order = CL.measureCard(false).fields.filter(f => f.kind === 'stack').map(f => f.n), tabs = Object.keys(CL.KIT_STACKS).map(k => CL.KIT_STACKS[k]).filter(q => q.sum);
      const M = { h: 0.1, max: 7, sum: 7, t: order.map(n => [Math.pow(0.5, n[0]), Math.pow(0.6, n[1]), Math.pow(0.7, n[2])]) };
      const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9), tall = CL.stackLook(M, 6, 3, 0, 0.1), half = CL.stackLook(M, 2, 0, 0, 0.05);
      ok(order.length === 120 && order.every(n => near(CL.stackLook(M, n[0], n[1], n[2], 0.1), [Math.pow(0.5, n[0]), Math.pow(0.6, n[1]), Math.pow(0.7, n[2])])) &&
        near(tall, [Math.pow(0.5, 6), Math.pow(0.6, 3), 1]) && near(half, [0.5, 1, 1]) &&
        tabs.every(q => q.t.length === 120 && q.t[0].join() === '1,1,1' && q.t.every(t => t.length === 3 && t.every(x => x > 0 && x <= 1))),
        'Measured stacks: a table of the measuring card is read in the card\'s order; a taller stack darkens on like its tallest color; every such table has its 120 stacks');
    }
    const one = CL.stackLook(T, 1, 2, 3, 0.1), far = CL.stackLook(T, 5, 0, 0, 0.1), thin = CL.stackLook(T, 0, 0, 1, 0.05);
    ok(one.join() === at(1, 2, 3).join() && far.every((x, ch) => x <= at(3, 0, 0)[ch] && Math.abs(x - at(3, 0, 0)[ch] * Math.pow(Math.min(1, at(3, 0, 0)[ch] / at(2, 0, 0)[ch]), 2)) < 1e-12) &&
      thin.every((x, ch) => Math.abs(x - Math.sqrt(at(0, 0, 1)[ch])) < 1e-12),
      'Measured stacks: a measured stack gets its color from the table, more layers than the card had darken like the last measured one, half the layer height is half the material');
    const of = r => CL.FILAMENTS.find(e => e.kit === 'bambu-pla-basic-cmyk' && e.role === r), f = r => ({ hex: of(r).hex, td: of(r).td, abs: of(r).abs.slice() });
    const im = { w: 16, h: 16, data: new Float32Array(16 * 16 * 3) };
    for (let q = 0; q < 256; q++) { im.data[q * 3] = 0.9; im.data[q * 3 + 1] = 0.85; im.data[q * 3 + 2] = 0.1; }
    const pp = st => Object.assign({ carrier: Object.assign(f('white'), st ? { stacks: T } : {}), bands: ['cyan', 'magenta', 'yellow'].map(r => Object.assign({ n: 3 }, f(r))), zone: 3, tau: 0.01, k: 5, h: 0.1, tmin: 0.2, tmax: 1.8, m: 2, cell: 0.4, scatter: 0, thin: 0.4 }, CL.tuningFor('default'));
    const withT = CL.solve(im, pp(true)), without = CL.solve(im, pp(false));
    let diff = 0;
    for (let q = 0; q < withT.sim.length; q++) diff = Math.max(diff, Math.abs(withT.sim[q] - without.sim[q]));
    ok(diff > 0.01 && withT.sim.every(isFinite), 'Measured stacks: a set with a table solves and previews with the table\'s colors, not the calculated ones (largest difference in the preview ' + diff.toFixed(3) + ')');
    const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'app.js'), 'utf8');
    ok(/e0 && kitTable\(e0\.kit\)/.test(app) && /e\.kit === e0\.kit && fil\(v, n\)\.src === 'list'/.test(app) && /\{ stacks: null \}/.test(app),
      'Measured stacks: the app uses the table only while all four filaments are the set\'s own list entries, and not when another filament is tried');
  }
  // all six orders on one card
  const all = CL.stackCardAll(2), as = all.sol;
  let allFine = all.fields.length === 6 * 27 && all.parts.length === 6 && all.X * all.res === 190 && all.Y * all.res === 138 && CL.stackCardAll(3).X * all.res === 238 && CL.stackCardAll(5).max === 3 &&
    [CL.stackCard(5), CL.stackCard(4), CL.stackCard(3), CL.stackCard(2), CL.stackCardAll(3)].every(k => k.X * k.res <= 250 && k.Y * k.res <= 220);
  CL.STACK_ORDERS.forEach(function (o) {
    const f = all.fields.find(x => x.order === o && x.n.join('/') === '1/2/2'), seq = o.split('').map(ch => 'cmy'.indexOf(ch));
    const q = Math.round(f.y / all.res / as.m + 4) * as.bx + Math.round(f.x / all.res / as.m + 4);
    let k = 0;
    seq.forEach(function (b) { if (as.counts[b][q] !== f.n[b] || as.lo[b][q] !== k) allFine = false; k += f.n[b]; });
  });
  const am = CL.buildMeshes({ X: all.X, Y: all.Y, res: all.res, F: 0, sol: as, h: all.h, base: all.base, tmax: 0 });
  ok(allFine && am.bands.every(b => b.length > 0), 'Stack card: all six orders on one card (27 fields each on 190 x 138 mm, 64 on 238 x 170 mm), every part stacked in its own order; no card is larger than 250 x 220 mm');
  // the sizes named in the list "Fields" are the sizes of the cards
  const sizeIn = function (key) { const mm = /(\d+) × (\d+) mm/.exec(CL.I18N_TABLE[key][0]); return mm[1] + 'x' + mm[2]; }, sizeOf = function (k) { return k.X * k.res + 'x' + k.Y * k.res; };
  ok([2, 3, 4, 5].every(n => sizeIn('stack.max' + n) === sizeOf(CL.stackCard(n))) && [2, 3].every(n => sizeIn('stack.all' + n) === sizeOf(CL.stackCardAll(n))), 'Stack card: the list of fields names the real size of every card, also of the one with all six orders');
  {
    const m1 = CL.measureCard(false), m2 = CL.measureCard(true), key = f => f.kind + ':' + f.n.join('/') + '@' + f.white, st = m1.fields.filter(f => f.kind === 'stack'), n2 = m2.fields.length, ms = m2.sol;
    let fine = st.length === 120 && new Set(st.map(key)).size === 120 && st.every(f => f.n[0] + f.n[1] + f.n[2] <= CL.MEASURE_ZONE && f.white === 1.2) &&
      m1.fields.filter(f => f.kind === 'white').map(f => f.white).join() === '1.4,1.6,1.8,2,2.2,2.4,2.6,2.8' && m1.fields.filter(f => f.kind === 'check').length === 4 && m1.fields.length === 132 && n2 === 272;
    // the large card: every field of the small one twice, the second mirrored through the middle
    m1.fields.forEach(function (f, i) { const a = m2.fields[i], b = m2.fields[n2 - 1 - i]; if (key(a) !== key(f) || key(b) !== key(f) || a.copy !== 1 || b.copy !== 2) fine = false; });
    const f = m2.fields.find(x => x.n.join('/') === '2/3/1' && x.copy === 2), q = Math.round(f.y / m2.res / ms.m + 5) * ms.bx + Math.round(f.x / m2.res / ms.m + 5);
    const w = m2.fields.find(x => x.kind === 'white' && x.white === 2.4), wp = Math.round(w.y / m2.res + 20) * m2.X + Math.round(w.x / m2.res + 20);
    fine = fine && ms.zoneLayers === 7 && ms.counts[0][q] === 2 && ms.lo[0][q] === 0 && ms.lo[1][q] === 2 && ms.hi[1][q] === 5 && ms.hi[2][q] === 6 && Math.abs(ms.relief[wp] - 1.5) < 1e-6 && m2.marks.length === 3 && m2.maxHeight === 2.8;
    const mm = CL.buildMeshes({ X: m1.X, Y: m1.Y, res: m1.res, F: 0, sol: m1.sol, h: m1.h, base: m1.base, tmax: 0 });
    ok(fine && mm.bands.every(b => b.length > 0) && [m1, m2].every(k => Math.max(k.X, k.Y) * k.res <= 250 && Math.min(k.X, k.Y) * k.res <= 220) && sizeIn('stack.m1') === sizeOf(m1) && sizeIn('stack.m2') === sizeOf(m2),
      'Measuring card: 120 stacks of up to 7 layers, eight white steps and four check fields; the large card holds every field twice, mirrored; no card is larger than 250 x 220 mm and the list names the real sizes');
    // the set: card 2 holds the fields of card 1 at other places, the white plate holds no color
    const set = CL.measureSet(), b = set[1], wpl = set[2], sorted = k => k.fields.map(key).sort().join('|');
    let moved = 0;
    b.fields.forEach(function (x, i) { if (key(x) !== key(m2.fields[i])) moved++; });
    const noColor = wpl.sol.counts.every(cn => cn.every(x => x === 0)), wm = CL.buildMeshes({ X: wpl.X, Y: wpl.Y, res: wpl.res, F: 0, sol: wpl.sol, h: wpl.h, base: wpl.base, tmax: 0 });
    ok(set.length === 3 && sorted(b) === sorted(m2) && moved > 200 && b.fields.every((x, i) => x.kind === 'ref' || key(b.fields[n2 - 1 - i]) === key(x)) && set.map(k => k.id + ':' + k.ids.length).join() === '1:1,2:2,3:3' &&
      set.every(k => k.X === m2.X && k.Y === m2.Y) && noColor && wm.bands.every(x => x.length === 0) && wm.carrier.length > 0 && /199 × 188 mm/.test(CL.I18N_TABLE['stack.set'][0]),
      'Measuring set: card 2 holds the same fields as card 1 at other places, still mirrored; the white plate is the same size without any color; every object carries its number as marks');
    // the set for the 0.2 mm nozzle: three cards with every stack of up to 14 layers of 0.05 mm, each on two cards
    const fset = CL.measureSet(true), fc = fset[0], fm = CL.buildMeshes({ X: fc.X, Y: fc.Y, res: fc.res, F: 0, sol: fc.sol, h: fc.h, base: fc.base, tmax: 0 }), seen = {};
    let fzTop = 0; fm.bands.forEach(function (tr) { for (let z = 2; z < tr.length; z += 3) if (tr[z] > fzTop) fzTop = tr[z]; });
    fset.forEach(function (c, ci) { c.fields.forEach(function (x) { if (x.kind === 'stack') (seen[x.n.join('/')] = seen[x.n.join('/')] || []).push(ci); }); });
    const fk = Object.keys(seen), fw = fset[3];
    ok(fset.length === 4 && fk.length === 680 && fk.every(k => seen[k].length === 2 && seen[k][0] !== seen[k][1]) && fset.every(c => c.h === 0.05 && c.white === 1.2 && c.X === fc.X && c.Y === fc.Y && Math.max(c.X, c.Y) * c.res <= 210) &&
      fset.map(c => c.id + ':' + c.ids.length).join() === '1:1,2:2,3:3,4:4' && fw.plain && fw.sol.counts.every(cn => cn.every(x => x === 0)) && fset.slice(0, 3).every(c => c.fields.filter(x => x.kind === 'white').length === 8 && c.fields.filter(x => x.kind === 'check').length === 4 && c.fields.every(x => x.w === 7)) &&
      Math.abs(fzTop - 0.9) < 1e-6 && fc.maxHeight === m2.maxHeight && sizeIn('stack.setf') === sizeOf(fc) && CL.measureSet().length === 3,
      'Measuring set for the 0.2 mm nozzle: three cards hold all 680 stacks of up to 14 layers of 0.05 mm, each on two cards, with white steps and check fields on every card; the white plate is the fourth object');
    {
      const T = CL.KIT_STACKS['snapmaker-snapspeed-pla-cmyk'], F = CL.stackAt(T, 0.05), own = { h: 0.05, sum: 7, t: [] }, T2 = Object.assign({}, T, { fine: own });
      let same = F.sum === 14 && F.t.length === 680 && CL.stackAt(T, 0.1) === T && CL.stackAt(T2, 0.05) === own;
      [[2, 2, 2], [4, 2, 0], [0, 6, 8], [14, 0, 0]].forEach(function (n) { const a = CL.stackLook(F, n[0], n[1], n[2], 0.05), b = CL.stackLook(T, n[0] / 2, n[1] / 2, n[2] / 2, 0.1); for (let ch = 0; ch < 3; ch++) if (Math.abs(a[ch] - b[ch]) > 1e-9) same = false; });
      const one = CL.stackLook(F, 1, 0, 0, 0.05), full = CL.stackLook(T, 1, 0, 0, 0.1);
      ok(same && [0, 1, 2].every(ch => Math.abs(one[ch] * one[ch] - full[ch]) < 1e-9) && CL.stackPalette(F).palette.length === 680 * 6,
        'Stack table for 0.05 mm layers: twice the layers, every second stack is the measured one, one thin layer darkens half as much; a table measured at 0.05 mm comes first');
    }
    const tri = new Float32Array(9), cfg = CL.config3mf([{ name: 'w', hex: '#fff', tris: tri, group: 0, groupName: 'A' }, { name: 'w', hex: '#fff', tris: tri, group: 1, groupName: 'B', groupSet: { layer_height: 0.2 } }], 't', { layer_height: 0.1, wall_loops: 1 });
    const objs = cfg.split('<object ').slice(1), flatH = [...new Set(Array.from(wpl.sol.relief, x => Math.round((wpl.base + wpl.max * wpl.h + x) * 1000)))];
    ok(/"layer_height" value="0.1"/.test(objs[0]) && /"layer_height" value="0.2"/.test(objs[1]) && !/"layer_height" value="0.1"/.test(objs[1]) && /wall_loops/.test(objs[1]) && flatH.every(x => x % 200 === 0),
      '3MF: an object can carry its own settings; the white plate has only heights that 0.2 mm layers can print');
  }
  const m = CL.buildMeshes({ X: c.X, Y: c.Y, res: c.res, F: 0, sol: s, h: c.h, base: c.base, tmax: 0 });
  ok(m.carrier.length > 0 && m.bands.every(b => b.length > 0) && c.X * c.res === 94 && c.maxHeight === 1.8, 'Stack card: builds a white part and three color parts, 94 x 94 mm, 1.8 mm high');
}

// Start values per measured set: within what the automatic fit may choose, and wired into beginner mode
{
  const fs = require('fs');
  const ids = Object.keys(CL.KIT_START), kits = new Set(CL.FILAMENTS.map(e => e.kit));
  ok(ids.length >= 5 && ids.every(function (k) { const s = CL.KIT_START[k], tn = CL.tuningFor(k); return kits.has(k) && s.zone >= 2 && s.zone <= 10 && s.range >= 1.2 && s.range <= 3 && (!tn.optZoneMin || s.zone >= tn.optZoneMin) && (!tn.optRangeMax || s.range <= tn.optRangeMax); }),
    'Start values: every measured set has color layers and relief range inside what the automatic fit may choose (' + ids.length + ' sets)');
  const appSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  ok(/const st = startValues\(\);\s+if \(st\) applyStart\(st\);\s+\}, 600\);/.test(appSrc) && /imageSerial\+\+; fitWanted = false;/.test(appSrc) && /'opt.start'/.test(fs.readFileSync(path.join(__dirname, '..', 'js', 'i18n.js'), 'utf8')),
    'Start values: beginner mode applies them instead of the automatic run, until a fit is asked for; a new picture starts over');
}

// Cache stamp: every local script and the stylesheet in index.html carry the same ?v=
{
  const fs = require('fs'), html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const refs = (html.match(/(?:src|href)="(?:data|js|css)\/[^"]+"/g) || []), stamps = new Set(refs.map(r => (r.match(/\?v=([^"]+)"/) || [])[1]));
  ok(refs.length === 11 && stamps.size === 1 && !stamps.has(undefined), 'Cache stamp: ' + refs.length + ' files with one stamp (' + [...stamps].join(', ') + ')');
}

// the list of result photos is what the folders hold
{
  const fs = require('fs'), mr = require(path.join(__dirname, '..', 'tools', 'make-results.js'));
  ok(fs.existsSync(mr.out) && fs.readFileSync(mr.out, 'utf8').replace(/\r\n/g, '\n') === mr.text(), 'Results: data/results.js matches img/results (else run: node tools/make-results.js)');
}
// Cell width in pixels: never narrower than asked for, also where the pixel cap makes the pixel larger
{
  let under = '', big = 0;
  for (const cell of [0.2, 0.4, 0.6, 0.8]) for (let size = 20; size <= 400; size += 1) {
    let res = 0.2;
    if ((size / res) * (size / res) > 1.2e6) res = Math.sqrt(size * size / 1.2e6); // the page's pixel cap (geometry() in js/app.js)
    const m = CL.cellPixels(cell, res);
    if (m * res < cell - 1e-9 && !under) under = cell + ' mm on ' + size + ' mm: ' + (m * res).toFixed(3) + ' mm';
    if (m * res > big) big = m * res;
  }
  ok(!under && [0.2, 0.4, 0.6, 0.8].map(c => CL.cellPixels(c, 0.2)).join() === '1,2,3,4' && CL.cellPixels(0.4, 0.3) === 2 && CL.cellPixels(0.6, 0.25) === 3 && CL.cellPixels(0.05, 0.2) === 1,
    'Cell width: at least the nozzle on every plate from 20 to 400 mm' + (under ? ' (too narrow: ' + under + ')' : '') + ', the usual 1, 2, 3, 4 pixels at 0.2 mm');
}

// Gray gradient with a key filament (keyL): the key layers come one after another, no stack returns once it was left
{
  // fixed values (a dense measured set), so the check does not move when the filament list does
  const FL = { white: { hex: '#ffffff', td: 4.9, abs: [0.43, 0.54, 0.84] }, cyan: { hex: '#00a3ff', td: 1.4, abs: [17.82, 7.75, 4.35] }, magenta: { hex: '#ff37af', td: 2.5, abs: [0.46, 21.39, 8.68] }, yellow: { hex: '#fff014', td: 4.3, abs: [0, 0, 15.61] }, black: { hex: '#000000', td: 0.6 } };
  const N = 48, CW = 12, H = 8, d = new Float32Array(N * CW * H * 3);
  for (let j = 0; j < H; j++) for (let i = 0; i < N * CW; i++) d.fill(CL.srgbToLin(1 - ((i / CW) | 0) / (N - 1)), (j * N * CW + i) * 3, (j * N * CW + i) * 3 + 3);
  const img = { w: N * CW, h: H, data: d };
  const run = function (kit, key, keyL) {
    const f = r => Object.assign({}, FL[r]);
    const w = f('white'), bands = ['cyan', 'magenta', 'yellow'].map(r => Object.assign({ n: 5 }, f(r)));
    if (key) {
      // as the page does it: the black's absorption from color and TD value, scaled to the measured white
      const b = FL.black, L = CL.LUM, model = CL.absorb(CL.lightHex({ hex: w.hex }), w.td, 0.01, 5);
      const s = (L[0] * w.abs[0] + L[1] * w.abs[1] + L[2] * w.abs[2]) / (L[0] * model[0] + L[1] * model[1] + L[2] * model[2]);
      bands.push({ n: 5, key: true, hex: b.hex, td: b.td, abs: CL.absorb(b.hex, b.td, 0.01, 5).map(a => a * s) });
    }
    const p = Object.assign({ carrier: w, bands: bands, zone: 5, tau: 0.01, k: 5, h: 0.1, tmin: 0.2, tmax: 1.8, m: 2, cell: 0.4, scatter: 0.2, thin: 0.4 }, CL.tuningFor(kit));
    if (keyL !== undefined) p.keyL = keyL;
    return CL.solve(img, p);
  };
  const walk = function (sol) {
    const seen = [], cj = (sol.by / 2) | 0;
    let back = 0, prev = null;
    for (let st = 0; st < N; st++) {
      const c = cj * sol.bx + (((st + 0.5) * CW / sol.m) | 0), stack = sol.counts.map(cn => cn[c]).join('');
      if (stack !== prev) { if (seen.indexOf(stack) >= 0) back++; seen.push(stack); prev = stack; }
    }
    return { back: back, changes: seen.length - 1 };
  };
  const kit = 'esun-pla-plus-cmyk', on = walk(run(kit, true)), off = walk(run(kit, true, 0));
  ok(on.back === 0 && off.back > 0 && on.changes <= off.changes, 'Key filament: a gray gradient walks up the black layers one way (' + on.changes + ' changes, none back; without the rule ' + off.changes + ' changes, ' + off.back + ' back to an earlier stack)');
  const a = run(kit, false), b = run(kit, false, 0);
  ok(a.counts.every((c, i) => c.every((v, q) => v === b.counts[i][q])) && a.relief.every((v, q) => v === b.relief[q]) && a.sim.every((v, q) => v === b.sim[q]), 'Key filament: the rule changes nothing without gray or black');
}

// Expert card at 0.8 mm cells: the measuring window holds 4 of 6 rows of the three-quarter pattern
{
  const XF = CL.XCARD_FIELDS, st = CL.XCARD_STAGE, tq = XF.find(f => f.kind === 'lines' && f.frac === 0.75);
  let same = true, counted = true;
  for (const cell of [0.2, 0.4, 0.6, 0.8]) {
    const c = CL.expertCard({ cell: cell }), s = c.sol;
    XF.forEach(function (f, i) {
      if (f.kind !== 'lines') return;
      if (cell < 0.8 && CL.xcardShare(f, cell) !== f.frac) same = false;
      // count on the card itself, along the middle of the window
      const at = st.fields[i], x = at[0] - st.card[0] + at[2] / 2, y0 = at[1] - st.card[1], NN = 960;
      let on = 0;
      for (let j = 0; j < NN; j++) { const q = Math.floor((y0 + at[3] * (j + 0.5) / NN) / c.res / s.m) * s.bx + Math.floor(x / c.res / s.m); if ([0, 1, 2].every(k => s.counts[k][q] === f.on[k])) on++; }
      if (Math.abs(on / NN - CL.xcardShare(f, cell)) > 0.002) counted = false;
    });
  }
  ok(same && counted && Math.abs(CL.xcardShare(tq, 0.8) - 2 / 3) < 1e-5 && CL.expertCard({ cell: 0.6 }).cell === 0.6, 'Expert card: the share of rows in the measuring window is counted from the card (three quarters at 0.8 mm cells: ' + CL.xcardShare(tq, 0.8).toFixed(3) + ')');
  // readings of a card with 0.8 mm cells whose rows add up: read as that only with the real share
  const tr = { white: [0.6, 0.9, 1.4], cyan: [9, 2, 0.8], magenta: [1, 10, 3.5], yellow: [0.2, 1.2, 8] };
  const ex = (n, thick) => CL.cardExpect({ n, white: thick - 0.1 * (n[0] + n[1] + n[2]) }, tr);
  const made = XF.map(function (f) {
    if (f.kind !== 'lines') return ex(f.n, f.thick);
    const a = ex(f.on, f.thick), b = ex(f.n, f.thick), fr = CL.xcardShare(f, 0.8);
    return a.map((x, ch) => fr * x + (1 - fr) * b[ch]);
  });
  const e8 = CL.expertFit(made, 0, null, null, { cell: 0.8 }), e4 = CL.expertFit(made, 0, null, null, { cell: 0.4 });
  const l8 = e8.lines.find(l => l.id === tq.id), l4 = e4.lines.find(l => l.id === tq.id);
  ok(e8.ok && e8.lines.every(l => l.dev.every(x => x === null || Math.abs(x - 1) < 1e-6)) && l4.dev.some(x => x !== null && Math.abs(x - 1) > 0.05), 'Expert card: a card with 0.8 mm cells reads as calculated (taken as 0.4 mm cells the three-quarter field would be ' + Math.round(100 * Math.max(...l4.dev.map(x => x === null ? 0 : Math.abs(x - 1)))) + ' % off)');
  // light from elsewhere: a field brighter than the fit in all three channels
  const clean = e8.glare, lit = made.map((r, i) => i === 3 || i === 4 || i === 9 || i === 10 ? r.map(x => x + 0.05) : r), eg = CL.expertFit(lit, 0, null, null, { cell: 0.8 });
  const oneCh = made.map((r, i) => i === 3 ? [r[0] + 0.05, r[1], r[2]] : r), e1 = CL.expertFit(oneCh, 0, null, null, { cell: 0.8 });
  ok(clean && clean.max < 1e-6 && clean.fields.length === 0 && eg.ok && eg.glare.fields.length > 0 && eg.glare.max > CL.XCARD_GLARE && e1.ok && e1.glare.fields.length === 0,
    'Expert card: fields with light added in all three channels are noticed (' + (eg.ok ? (eg.glare.max * 100).toFixed(1) : '?') + ' % of white beyond the fit; a clean card ' + (clean ? (clean.max * 100).toFixed(2) : '?') + ' %, one channel alone is not taken for it)');
}

// STL download: the parts go into the zip deflated, in pieces, and come out as they went in
{
  const fz = require('zlib'), tris = new Float32Array(9 * 4000);
  for (let i = 0; i < tris.length; i++) tris[i] = (i * 7919 % 1000) / 10;
  const stl = CL.stl(tris), PIECE = 50000, pieces = [];
  for (let o = 0; o < stl.length; o += PIECE) pieces.push(stl.subarray(o, Math.min(stl.length, o + PIECE)));
  waits.push(CL.zipPack([{ name: '1_white.stl', chunks: pieces }, { name: 'info.txt', data: new TextEncoder().encode('x') }]).then(function (zp) {
    const z = Buffer.concat(zp.map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength)));
    const method = z.readUInt16LE(8), size = z.readUInt32LE(18), usize = z.readUInt32LE(22), st = 30 + z.readUInt16LE(26) + z.readUInt16LE(28), body = z.subarray(st, st + size);
    const back = method === 8 ? fz.inflateRawSync(body) : body;
    ok(usize === stl.length && back.length === stl.length && back.equals(Buffer.from(stl.buffer, stl.byteOffset, stl.byteLength)) && (method === 0 || size < usize * 0.8),
      'STL zip: a part fed in pieces unpacks to the same bytes' + (method === 8 ? ', deflated to ' + Math.round(100 * size / usize) + ' %' : ' (stored: this node has no CompressionStream)'));
  }).catch(function (e) { ok(false, 'STL zip: packing failed: ' + e.message); }));
}
// Start language: a stored choice wins, then ?lang= of the address, then the browser's language (German for
// de*, English otherwise). In node (no document) the modules stay English whatever the machine's language is.
{
  const p = CL.pickLang;
  ok(CL.LANG === 'en', 'Start language: English in node, whatever navigator.language says here (' + (typeof navigator !== 'undefined' && navigator.language) + ')');
  ok(p(null, '', 'de-DE') === 'de' && p(null, '', 'de') === 'de' && p(null, '', 'DE-at') === 'de' && p(undefined, undefined, 'de_CH') === 'de', 'Start language: a German browser starts in German');
  ok(p(null, '', 'en-US') === 'en' && p(null, '', 'fr-FR') === 'en' && p(null, '', 'del') === 'en' && p(null, '', '') === 'en' && p(null, '', undefined) === 'en', 'Start language: every other browser starts in English');
  ok(p('en', '?lang=de', 'de-DE') === 'en' && p('de', '', 'en-US') === 'de' && p('xx', '', 'de') === 'de', 'Start language: the stored choice wins, an unknown stored value does not count');
  ok(p(null, '?lang=en', 'de-DE') === 'en' && p(null, '?r=1&lang=de', 'en-US') === 'de' && p(null, '?lang=fr', 'en') === 'en' && p(null, '?slang=de', 'en') === 'en', 'Start language: ?lang=en|de in the address comes before the browser language');
}

// One rule for "does the optimization fit" and one place that reads the progress out: the page and the code
// agree on the elements (the logic itself runs in the browser only)
{
  const fs = require('fs'), html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), app = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  const tag = function (id) { const m = new RegExp('<[a-z]+[^>]*\\bid="' + id + '"[^>]*>').exec(html); return m ? m[0] : ''; };
  ok(tag('optLive').indexOf('role="status"') > 0 && tag('optMsg') && tag('optMsg').indexOf('role=') < 0 && tag('busy') && tag('busy').indexOf('role=') < 0 && tag('busyBar').indexOf('data-i18n-aria=') > 0,
    'Progress: read out in one place (#optLive); the progress note and the line below "Goal" are not live regions, the bar has a name');
  ok(tag('exportStale').indexOf('hidden') > 0 && tag('exportOpt') && html.indexOf('id="exportStale"') < html.indexOf('id="export3mf"'), 'Export: the note "not optimized yet" stands above the download button and is hidden at the start');
  ok(!/\bclearOpt\b|\boptBtnSig\b|\bOPT_KEYS\b|\bOPT_OWN\b/.test(app) && (app.match(/function optCheck\(/g) || []).length === 1 && (app.match(/\boptCheck\(v, /g) || []).length === 2,
    'Optimization: one rule decides whether it still fits (optCheck, called from compute only)');
}

// Loading a photo, formats and the settings file: the page and the code agree on the elements and the rules
// (the behavior itself runs in the browser only)
{
  require(path.join('..', 'js', 'i18n.js'));
  const fs = require('fs'), html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), app = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8'), T = CL.I18N_TABLE;
  const tag = function (id) { const m = new RegExp('<[a-z]+[^>]*\\bid="' + id + '"[^>]*>').exec(html); return m ? m[0] : ''; }, at = function (id) { return html.indexOf('id="' + id + '"'); };
  ok(tag('fileMsg').indexOf('role="alert"') > 0 && tag('fileMsg').indexOf('hidden') > 0 && at('fileMsg') > at('stage') && at('fileMsg') < at('empty'),
    'Image file: a file that cannot be read is reported above the start page and the preview (#fileMsg, an alert, hidden at the start)');
  const fileKeys = [];
  for (const m of app.matchAll(/'(file\.err\.[a-z]+)'/g)) if (fileKeys.indexOf(m[1]) < 0) fileKeys.push(m[1]);
  ok(fileKeys.length >= 4 && fileKeys.every(function (k) { return T[k]; }) && /JPG/.test(T['file.err.format'][0]) && /JPG/.test(T['file.err.format'][1]) && /JPG/.test(T['file.err.heic'][0]) && /JPG/.test(T['file.err.heic'][1]),
    'Image file: every message for a file that cannot be read exists in both languages and names JPG as the way out (' + fileKeys.join(', ') + ')');
  const setFile = (/function setFile\(f\) \{[\s\S]*?\n  \}/.exec(app) || [''])[0];
  ok(setFile && !/f\.type\)\) return/.test(setFile) && /loadImage\(/.test(setFile) && /id !== loadSeq/.test(app),
    'Image file: whatever the browser can decode is taken (the reported file type decides nothing), and the photo chosen last wins');
  ok(tag('emptyExample') && at('emptyExample') > at('emptyPick') && at('emptyExample') < at('plateView') && /EXAMPLE_ID = '([a-z-]+)'/.test(app) && fs.existsSync(path.join(__dirname, '..', 'img', 'reference', /EXAMPLE_ID = '([a-z-]+)'/.exec(app)[1] + '.jpg')) &&
    fs.readFileSync(path.join(__dirname, '..', 'data', 'testimages.js'), 'utf8').indexOf("'" + /EXAMPLE_ID = '([a-z-]+)'/.exec(app)[1] + "': 'data:image/jpeg;base64," + fs.readFileSync(path.join(__dirname, '..', 'img', 'reference', /EXAMPLE_ID = '([a-z-]+)'/.exec(app)[1] + '.jpg')).toString('base64')) > 0,
    'Start page: a button loads the reference photo, and the bundled copy for a page opened from disk is the same picture');
  ok(tag('shotBtn') && at('shotBtn') > at('debugRow') && /toBlob\(function \(b\) \{[\s\S]{0,200}download\(\[b\], name, 'image\/png'\)/.test(app), 'Preview: the view on show can be saved as a PNG');
  ok(tag('skinMsg').indexOf('role="status"') > 0 && at('skinTest') < at('skinExport') && at('skinExport') < at('skinMsg') && at('skinMsg') < at('skinLvlCal') &&
    /#exportStack, #skinExport'/.test(app) && /runExport\('3mf', \{ msg: \$\('skinMsg'\), stem: 'lithochroma_portrait_test_card' \}\)/.test(app),
    'Portrait test card: load, download, status line, then the level; the download reports next to its button and has its own file name');
  ok(/if \(skinTest\) \{ plateKeep = \{ lock: [^}]+\}; apply\(\{ lock: true, width: 90 \}\); \}/.test(app), 'Portrait test card: the size set before is kept and comes back with the next photo (plateKeep)');
  const fit = (/function fitToImage\(\) \{[\s\S]*?\n  \}/.exec(app) || [''])[0];
  ok(fit.indexOf('syncFormat();') > 0 && fit.indexOf('syncFormat();') < fit.indexOf("$('format').value"), 'Format: fitting to the photo reads the format list only after bringing it up to date');
  ok(/if \(wh\.length !== 2\) \{[\s\S]{0,700}apply\(\{ height: [\s\S]{0,120}compute\(\);\s+return;/.test(app), 'Format: "Free" sets the height from the photo and computes');
  ok(/kind: 'settings', version: 1, model: MODEL,/.test(app) && /if \(source && \$\('lock'\)\.checked && cur\.width > 0 && cur\.height > 0\) \{\s+syncFormat\(\);/.test(app),
    'Settings file: carries the model version; loading it keeps the ratio of the open photo unless the file sets a fixed format or has the aspect lock off');
  ok(/g\.up \* g\.res > state\.v\.nozzle/.test(app) && T['warn.pixels'] && /g\.up = kept\.g\.up/.test(app) && /g\.up = got\.g\.up/.test(app), 'Image file: a warning says when one photo pixel prints wider than a line of the nozzle');
  ok(!/id="crop|data-p="crop/.test(html), 'No crop control: the magnifier is the only way to look closer');
}

// Safety of what the user has stored: undo, the card library and the local server, deleting, versions in the files
{
  const fs = require('fs'), rd = function (f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); };
  const app = rd('js/app.js'), html = rd('index.html'), serve = rd('tools/serve.js'), priv = rd('datenschutz.html'), T = CL.I18N_TABLE;
  const at = function (id) { return html.indexOf('id="' + id + '"'); };
  // undo: the four actions that replace values at one click leave an offer, in a status line next to them
  const fn = function (start) { const i = app.indexOf(start); return i < 0 ? '' : app.slice(i, app.indexOf('\n  });', i)); };
  const reset = fn("$('reset').addEventListener('click'"), clear = fn("$('cardClear').addEventListener('click'"), kit = fn("kitSel.addEventListener('input'");
  const load = (/function settingsLoad\(text\) \{[\s\S]*?\n  \}/.exec(app) || [''])[0];
  ok(/const before = settingsSnap\(\);\s+proKeptDrop\(\);[^\n]*apply\(DEFAULTS\)/.test(reset) && /undoOffer\('setMsg',[^\n]*settingsBack\(before\)/.test(reset),
    'Undo: "Reset settings" keeps what was set and offers it back');
  ok(/const before = settingsSnap\(\);\s+proKeptDrop\(\);/.test(load) && /undoOffer\('setMsg'/.test(load) && /cardChanged\(calOld, calNew\)/.test(load) && /settingsBack\(before\)/.test(load),
    'Undo: a settings file offers back the settings, the measured values and the card reading it replaced');
  ok(/cal\[cardSig\(v, r\)\] = a\.slice\(\)/.test(clear) && clear.indexOf('cardChanged({}') < clear.indexOf("undoOffer('cardUndo'") && /xLib\[key\] = rec; xSave\(\);/.test(clear) && /cardChanged\(cal, \[\]\)/.test(clear),
    'Undo: "Remove calibration" offers back the measured values and the stored reading of the card');
  ok(/const lost = ROLES\.some/.test(kit) && /if \(lost\) undoOffer\(/.test(kit) && /apply\(old\)/.test(kit), 'Undo: a filament set over values entered by hand offers them back');
  ok(['kitMsg', 'calKitMsg', 'cardUndo', 'setMsg'].every(function (id) { return at(id) > 0 && /role="status"/.test(html.slice(at(id), html.indexOf('>', at(id)))); }) &&
    at('kitMsg') > at('kit') && at('calKitMsg') > at('calKit') && at('cardUndo') > at('cardClear') && at('cardUndo') < at('cardOld') && ['undo', 'undo.done', 'reset.done', 'card.cleared', 'kit.applied'].every(function (k) { return T[k]; }),
    'Undo: every offer has a status line next to its control and its texts in both languages');
  ok(!/confirm\(/.test(reset + clear + kit + load), 'Undo: none of these actions asks first');
  // card library and the local server
  ok(/idle && !\(d && d\.file === true\) && !Object\.keys\(CL\.cardLibClean\(d && d\.filaments\)\)\.length && Object\.keys\(cardLib\)\.length/.test(app),
    'Color card: an empty answer of the local server never empties the browser unless the server says its file exists');
  ok(/file: fs\.existsSync\(calFile\)/.test(serve) && /json\(res, 200, \{ version: 1, file: true, filaments: lib \}\)/.test(serve) && /if \(e\.code === 'ENOENT'\) return \{\}; throw e;/.test(serve),
    'Local server: says whether data/calibration.json exists, and a file that cannot be read is an error, not an empty library');
  // back from the privacy page
  ok(/addEventListener\('pageshow', function \(ev\) \{ if \(!\(ev && ev\.persisted\)\) load\(\);/.test(app), 'Settings: a page that comes back from the back-forward cache keeps its form (no load() over it)');
  // deleting what is stored
  const wipe = fn("$('wipe').addEventListener('click'");
  ok(/if \(!window\.confirm\(t\('wipe\.ask'\)/.test(wipe) && /k\.indexOf\('lithochroma\.'\) === 0/.test(wipe) && /localStorage\.removeItem\(k\)/.test(wipe) && /wiped = true;/.test(wipe) && /location\.reload\(\)/.test(wipe) && !/undoOffer/.test(wipe),
    'Delete saved data: asks, removes every lithochroma.* entry, loads the page anew, no undo');
  const names = [];
  for (const m of (app + rd('js/i18n.js') + priv + rd('impressum.html')).matchAll(/'(lithochroma\.[a-z0-9.]+)'/g)) if (names.indexOf(m[1]) < 0) names.push(m[1]);
  ok(names.length >= 8 && /const PRO_KEPT = STORE \+ '\.pro';/.test(app) && !/sessionStorage|indexedDB|document\.cookie/.test(app), 'Delete saved data: everything the pages store is under lithochroma.* in localStorage (' + names.length + ' names)');
  ok(/if \(!wiped\) try \{ localStorage\.setItem\(STORE,/.test(app) && /const cardStore = function \(\) \{\s+if \(wiped\) return;/.test(app) && /function xSave\(\) \{ if \(wiped\) return;/.test(app) && /function proKeptSave\(keep\) \{\s+if \(wiped\) return;/.test(app),
    'Delete saved data: nothing is written back before the page loads anew');
  ok(at('wipe') > at('reset') && priv.indexOf('“' + T.wipe[0] + '”') > 0 && priv.indexOf('„' + T.wipe[1] + '“') > 0 && !/delete it at any time with “Reset settings”/.test(priv) && !/löschen, mit „Einstellungen zurücksetzen“/.test(priv) &&
    priv.indexOf('“' + T['reset.all'][0] + '” only') > 0 && priv.indexOf('„' + T['reset.all'][1] + '“ setzt nur') > 0,
    'Privacy policy: names the button that deletes the stored data, in both languages, and says that "Reset settings" deletes nothing');
  // which version wrote a file
  ok(/CL\.VERSION = toolVersion\(\);/.test(app) && /tool: 'LithoChroma', toolVersion: CL\.VERSION,/.test(app) && /model: MODEL, toolVersion: CL\.VERSION,/.test(app), 'Version: the diagnosis file and the settings file name the version of the page (its cache stamp)');
  const one = [{ name: 'a', hex: '#ffffff', tris: meshes.cyan }], had = CL.VERSION;
  CL.VERSION = '2026-01-02a'; const withV = Array.from(CL.model3mfChunks(one))[0];
  CL.VERSION = ''; const noV = Array.from(CL.model3mfChunks(one))[0];
  CL.VERSION = had;
  ok(withV.includes('<metadata name="Application">LithoChroma 2026-01-02a</metadata>') && noV.includes('<metadata name="Application">LithoChroma</metadata>'), 'Version: the 3MF names it in its Application entry');
  // measured filaments as list entries
  const src = rd('data/filaments.js'), es = CL.FILAMENTS.filter(function (e) { return e.kit === 'esun-pla-plus-cmyk'; });
  ok(es.length === 4 && es.every(function (e) { return src.indexOf(CL.listEntry(e)) > 0; }), 'List entries: CL.listEntry writes a filament exactly as the list has it (the four eSUN lines)');
  const back = CL.FILAMENTS.every(function (e) {
    const o = (new Function('return [' + CL.listEntry(e) + '][0];'))();
    return ['id', 'brand', 'name', 'role', 'td', 'note', 'kit'].every(function (k) { return o[k] === e[k]; }) && o.hex === String(e.hex).toLowerCase() && JSON.stringify(o.abs) === JSON.stringify(e.abs ? e.abs.map(function (x) { return Math.round(x * 100) / 100; }) : undefined);
  });
  const odd = (new Function('return [' + CL.listEntry({ id: 'x', brand: "O'Neil \\ Co", name: 'a\nb', role: 'cyan', hex: '#00A3FF', td: 4, abs: [20.3549, 0.004, 1.625] }) + '][0];'))();
  ok(back && odd.brand === "O'Neil \\ Co" && odd.name === 'a b' && odd.hex === '#00a3ff' && JSON.stringify(odd.abs) === '[20.35,0,1.63]' && /td: 4\.0, abs: \[20\.35, 0, 1\.63\] \},$/.test(CL.listEntry({ id: 'x', brand: 'b', name: 'n', role: 'cyan', hex: '#00a3ff', td: 4, abs: [20.3549, 0.004, 1.625] })),
    'List entries: every line reads back as the filament it was written from; abs has two decimals, quotes are escaped');
  ok(at('cardCopy') > at('cardVals') && at('cardCopy') < at('cardClear') && at('cardCopyOut') > at('cardCopy') && /abs: own \|\| \(e && dbAbs\(e\)\)/.test(app) && /navigator\.clipboard\.writeText\(text\)\.then\(function \(\) \{ done\(true\); \}, byHand\)/.test(app) &&
    T['card.copy'] && T['card.copy.done'] && T['card.copy.manual'] && /Copy as entries for the filament list/.test(rd('CONTRIBUTING.md')),
    'List entries: the color card box copies its four filaments for data/filaments.js, shows the lines, and CONTRIBUTING.md says how');
}

// Layout: the preview keeps its height, the narrow layout keeps the Optimize row with the preview, lists show
// their entries, the wheel leaves a scrolling page alone, focus comes back, and the page describes itself
{
  const fs = require('fs'), rd = function (f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); };
  const app = rd('js/app.js'), html = rd('index.html'), css = rd('css/style.css'), T = CL.I18N_TABLE;
  const rule = function (text, sel) { const m = text.match(new RegExp('(?:^|\\n)\\s*' + sel.replace(/[.*+?^${}()|[\]\\#]/g, '\\$&') + ' \\{([^}]*)\\}')); return m ? m[1] : ''; };
  const cut = css.indexOf('@media (max-width: 800px) {'), wide = css.slice(0, cut), narrow = css.slice(cut, css.indexOf('@media (max-width: 800px) and (max-height: 699px)'));
  ok(cut > 0 && /flex: 1 0 clamp\(\d+px, \d+vh, \d+px\)/.test(rule(wide, '#canvasWrap')) && /overflow-y: auto/.test(rule(wide, '#info')) && /flex: 0 1 auto/.test(rule(wide, '#info')) &&
    /overflow-y: auto/.test(rule(wide, '#stage')) && /min-height: 0/.test(rule(wide, '#stage')),
    'Layout: the preview has a height of its own in the wide layout, the facts below it shrink and scroll');
  ok(/const facts = html; html = '';/.test(app) && /\$\('info'\)\.innerHTML = html \+ facts;/.test(app), 'Layout: warnings stand above the facts, so they are not what scrolls out of sight');
  ok(/position: relative/.test(rule(wide, '#panel')) && /scroll-padding: 56px 0 170px/.test(rule(wide, '#panel')) && /scroll-padding-bottom: 170px/.test(rule(narrow, 'html')),
    'Layout: the side panel holds its hidden status lines (no scrolling window) and keeps focused fields clear of the sticky Export box');
  ok(/order: -3/.test(rule(narrow, '#optRow')) && /order: -2/.test(rule(narrow, '#plateView')) && /order: -1/.test(rule(narrow, '#swapHints')) && /overflow: visible/.test(rule(narrow, '#info')) &&
    html.indexOf('id="views"') < html.indexOf('id="optRow"') && html.indexOf('id="optRow"') < html.indexOf('id="canvasWrap"') && html.indexOf('id="info"') < html.indexOf('id="swapHints"'),
    'Narrow layout: Optimize row, test plate preview and swap hints stay with the preview, above the settings');
  // lists beside a label: the ones with long entries take the free width
  const rowOf = function (id) { const i = html.indexOf('<select id="' + id + '"'), j = html.lastIndexOf('<div class="', i); return html.slice(j, html.indexOf('>', j)); };
  ok(['lamp', 'format', 'goal', 'plateN', 'skinLvlCal'].every(function (id) { return rowOf(id) === '<div class="row pick"'; }) && rowOf('skin_lvl') === '<div class="lab stacked pro-only"' && !/<select[^>]*class="span2"/.test(html) &&
    /fit-content\(45%\) minmax\(0, 1fr\)/.test(rule(wide, '.row.pick')), 'Lists: lamp, format, goal, plate and skin level get the width their entries need');
  ok(/function listTitles\(\)/.test(app) && /sel\.title = o \? o\.textContent : ''/.test(app), 'Lists: a filament list shows the full name of its selection as a tooltip');
  // wheel: zooms only where it cannot scroll the page, or with Ctrl
  const wh = app.slice(app.indexOf("cv.addEventListener('wheel'"), app.indexOf("{ passive: false }", app.indexOf("cv.addEventListener('wheel'")));
  ok(wh.indexOf('if (!e.ctrlKey && !e.metaKey && pageScrolls())') > 0 && wh.indexOf('return;') > 0 && wh.indexOf('return;') < wh.indexOf('e.preventDefault()') && wh.indexOf("t('zoom.ctrl')") > 0 &&
    /d\.scrollHeight > d\.clientHeight \+ 1 \|\| st\.scrollHeight > st\.clientHeight \+ 1/.test(app) && html.indexOf('id="zoomNote"') > html.indexOf('id="canvasWrap"'),
    'Wheel: over the preview it scrolls the page where the page scrolls and magnifies only with Ctrl; a note says so');
  ok(T['zoom.ctrl'] && /Ctrl/.test(T['zoom.ctrl'][0]) && /Strg/.test(T['zoom.ctrl'][1]) && /hold Ctrl/.test(T['h.image'][0]) && /Strg/.test(T['h.image'][1]) && /Ctrl/.test(T['canvas.aria'][0]) && /Strg/.test(T['canvas.aria'][1]) &&
    html.indexOf('>' + T['h.image'][0] + '<') > 0 && html.indexOf('aria-label="' + T['canvas.aria'][0] + '"') > 0, 'Wheel: the explanation of the image section and the label of the preview name the Ctrl key, in both languages');
  // keyboard
  ok(/const from = document\.activeElement;\s+btns\.forEach\(function \(b\) \{ b\.disabled = true; \}\);/.test(app) && /focusBack\(from\);/.test(app) && /focusBack\(btn\);/.test(app) &&
    /\$\('slicerDlg'\)\.addEventListener\('close', function \(\) \{ setTimeout\(go, 0\); \}, \{ once: true \}\)/.test(app), 'Keyboard: after an export the focus returns to the button that started it, also after the slicer window');
  ok((app.match(/cardShow\(\); cardFocus\(\);/g) || []).length === 3 && /cw\.step === 2 \? \[cw\.photo \? 'cardAgain' : 'cardPick'\] : \[\]/.test(app), 'Keyboard: a step of the card dialog moves the focus to what comes next');
  ok(!/role="tab(list)?"/.test(html) && !/aria-selected/.test(html + app + css) && /<div class="tabs" role="group" data-i18n-aria="tabs\.aria"/.test(html) && (html.match(/aria-pressed="(true|false)" data-tab=/g) || []).length === 3 &&
    /b\.setAttribute\('aria-pressed', String\(b\.dataset\.tab === name\)\)/.test(app) && T['tabs.aria'], 'Keyboard: the three sections are plain toggle buttons, not half a tab pattern');
  ok(/function keepPlace\(el, change\)/.test(app) && /keepPlace\(document\.querySelector\('\.tabs'\), function \(\) \{/.test(app), 'Narrow layout: switching the tab keeps the tab bar where it was pressed');
  // the page describes itself, and loads nothing for it
  const head = html.slice(0, html.indexOf('</head>')), meta = function (k) { const m = head.match(new RegExp('<meta (?:name|property)="' + k + '" content="([^"]*)"')); return m ? m[1] : ''; };
  const icon = (head.match(/<link rel="icon" type="image\/svg\+xml" href="([^"]*)">/) || [])[1] || '';
  ok(meta('description').length > 80 && meta('description').length < 320 && meta('og:description') === meta('description') && meta('og:title') && meta('og:type') === 'website' && meta('theme-color') === '#161514' &&
    /^https:\/\/crydteam\.github\.io\/CMYK-Litho-Generator\/$/.test(meta('og:url')) && meta('og:image') === meta('og:url') + 'docs/lithochroma.jpg' && fs.existsSync(path.join(__dirname, '..', 'docs', 'lithochroma.jpg')) && rd('README.md').indexOf(meta('og:url')) > 0,
    'Page head: description and share preview, with the picture that is in docs/');
  ok(/^data:image\/svg\+xml,%3Csvg /.test(icon) && icon.indexOf('#') < 0 && /%3C\/svg%3E$/.test(icon) && ['impressum.html', 'datenschutz.html'].every(function (f) { return rd(f).indexOf('href="' + icon + '"') > 0; }) &&
    !/<(?:link|script|img)[^>]+(?:href|src)="(?:https?:)?\/\//.test(html), 'Page head: the icon is part of the page (SVG data URL), the same on the legal pages; nothing is loaded from another host');
}

// Views group: the deviation map, tones without a step, slots of the printer, own photos on the plate, the
// stand and the project file (what a node test can cover; the behavior itself runs in the browser)
{
  // deviation map: the same comparison as CL.rate, per pixel
  const img = { w, h, data }, r12 = CL.rate(img, sol, 12), m12 = CL.rateMap(img, sol, 12), own = CL.rateMap(img, sol, 1);
  let sum = 0;
  m12.dist.forEach(function (x) { sum += x; });
  ok(m12.dist.length === w * h && m12.dL.length === w * h && Math.abs(sum / (w * h) - r12) < 1e-6, 'Deviation map: its mean is the color error of CL.rate (' + (sum / (w * h)).toFixed(4) + ' / ' + r12.toFixed(4) + ')');
  const mixP = Object.assign({}, P, { m: 2, cell: 0.4, thin: 0.4, zone: 4 }, CL.tuningFor('default')), solM = CL.solve(img, mixP), mm = CL.rateMap(img, solM, 12);
  let sumM = 0;
  mm.dist.forEach(function (x) { sumM += x; });
  ok(Math.abs(sumM / (w * h) - CL.rate({ w, h, data }, solM, 12)) < 1e-6, 'Deviation map: also for a solution with the default tuning (mixed cells: ' + !!solM.mix + ')');
  ok(own.dist.every(function (x) { return isFinite(x) && x >= 0; }) && own.dL.every(function (x, q) { return Math.abs(x) <= own.dist[q] + 1e-6; }), 'Deviation map: finite, and the lightness part is never more than the whole distance');
  // a preview that is the toned photo itself deviates nowhere
  const K = 1 / sol.contrast, same = new Float32Array(data.length), t3 = [0, 0, 0];
  for (let q = 0; q < w * h; q++) { CL.tone(K, data[q * 3], data[q * 3 + 1], data[q * 3 + 2], t3, 0); same.set(t3, q * 3); }
  const zero = CL.rateMap(img, Object.assign({}, sol, { sim: same }), 1);
  {
    const g = new Float32Array(4 * 3).fill(0.2), green = new Float32Array(4 * 3), red = new Float32Array([0.5, 0.02, 0.02, 0.5, 0.02, 0.02, 0.5, 0.02, 0.02, 0.5, 0.02, 0.02]);
    for (let q = 0; q < 4; q++) { green[q * 3] = 0.05; green[q * 3 + 1] = 0.3; green[q * 3 + 2] = 0.05; }
    const im = { w: 4, h: 1, data: g }, same = { sim: g.slice(), contrast: 1e6 }, off = { sim: green, contrast: 1e6 };
    ok(CL.neutralMiss(im, same, 12) === 0 && CL.neutralMiss(im, off, 12) === 1, 'Neutral tones: a gray that stays gray counts 0, a gray that comes out green counts fully');
    ok(CL.neutralMiss({ w: 4, h: 1, data: red }, off, 12) === 0, 'Neutral tones: a colored part of the photo is left out, whatever the preview shows');
    ok(Math.abs(CL.rateFor(im, same, 12) - CL.rate(im, same, 12)) < 1e-9 && CL.rateFor(im, off, 12) > CL.rate(im, off, 12) + 0.04, 'Optimization: a variant whose neutral tones turn colored rates worse by that share');
  }
  ok(zero.dist.every(function (x) { return x < 1e-6; }) && CL.grayGap(zero) === 0, 'Deviation map: a preview equal to the photo at the print\'s brightness range gives zero everywhere');
  ok(CL.grayGap({ dL: new Float32Array([0.2, -0.2, 0.05, 0]) }) === 0.5 && CL.grayGap({ dL: new Float32Array([0.2, -0.2, 0.05, 0]) }, 0.01) === 0.75 && CL.grayGap({ dL: new Float32Array(0) }) === 0,
    'Tones without a step: the share of pixels more than the limit off in lightness, lighter or darker');
  // a gray ramp on a set with strong colors has such tones; the number is a share
  const W = 96, ramp = new Float32Array(W * 8 * 3);
  for (let j = 0; j < 8; j++) for (let i = 0; i < W; i++) ramp.fill(CL.srgbToLin(i / (W - 1)), (j * W + i) * 3, (j * W + i) * 3 + 3);
  const es = function (id) { return CL.FILAMENTS.find(function (e) { return e.id === 'esun-pla-plus-cmyk-' + id; }); };
  const pe = Object.assign({ carrier: es('white'), bands: ['cyan', 'magenta', 'yellow'].map(function (n) { return Object.assign({ n: 5 }, es(n)); }), zone: 5, tau: 0.01, k: 5, h: 0.1, tmin: 0.2, tmax: 1.8, m: 2, cell: 0.4, thin: 0.4 }, CL.tuningFor('esun-pla-plus-cmyk'));
  const rimg = { w: W, h: 8, data: ramp }, gap = CL.grayGap(CL.rateMap(rimg, CL.solve(rimg, pe), 1));
  ok(gap >= 0 && gap <= 1, 'Tones without a step: a gray ramp with the eSUN set gives a share (' + Math.round(gap * 100) + ' % more than 0.1 off)');

  // the stand: closed, right way round, printable as it lies
  [[2.4, 100, 66.7, 2, 0.3], [5.6, 192, 145, 2, 0.3], [1.1, 20, 20, 0.8, 0], [3, 400, 400, 30, 1]].forEach(function (c) {
    const st = CL.stand({ thick: c[0], width: c[1], height: c[2], frame: c[3], gap: c[4] }), t = st.tris, vol = check('Stand for ' + c[0] + ' mm', t);
    let lo = Infinity, hi = -Infinity, over = 0, maxX = 0, maxY = 0;
    for (let q = 0; q < t.length; q += 9) {
      const nz = (t[q + 3] - t[q]) * (t[q + 7] - t[q + 1]) - (t[q + 4] - t[q + 1]) * (t[q + 6] - t[q]);
      for (let k = 0; k < 9; k += 3) { lo = Math.min(lo, t[q + k + 2]); hi = Math.max(hi, t[q + k + 2]); maxX = Math.max(maxX, t[q + k]); maxY = Math.max(maxY, t[q + k + 1]); }
      // a face that looks down must lie on the bed: anything else would be an overhang
      if (nz < -1e-6 && Math.max(t[q + 2], t[q + 5], t[q + 8]) > 1e-6) over++;
    }
    ok(vol > 0 && Math.abs(vol - st.volume) < 1e-3 * st.volume && Math.abs(lo) < 1e-6 && Math.abs(hi - st.high) < 1e-4 && Math.abs(maxX - st.len) < 1e-4 && Math.abs(maxY - st.depth) < 1e-4,
      'Stand for ' + c[0] + ' mm: ' + st.len + ' x ' + st.depth + ' x ' + st.high + ' mm, volume ' + Math.round(vol) + ' mm3, faces point outward');
    ok(over === 0 && Math.abs(st.slot - (c[0] + c[4])) < 1e-6 && st.slotDepth >= 5 && st.slotDepth <= 12 && st.high - st.slotDepth >= 2 - 1e-6 && st.depth >= st.slot + 19,
      'Stand for ' + c[0] + ' mm: no overhang, the slot is as wide as the print plus the play (' + st.slot + ' mm) and ' + st.slotDepth + ' mm deep');
    const ix = CL.indexMesh(t);
    ok(ix.split === 0 && ix.unresolved === 0 && ix.tri.length === t.length / 3, 'Stand for ' + c[0] + ' mm: indexes for the 3MF without split or dropped faces');
  });

  // the page and the code agree on the new elements
  const fs = require('fs'), rd = function (f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); };
  const app = rd('js/app.js'), html = rd('index.html'), T = CL.I18N_TABLE;
  const tag = function (id) { const m = new RegExp('<[a-z]+[^>]*\\bid="' + id + '"[^>]*>').exec(html); return m ? m[0] : ''; }, at = function (id) { return html.indexOf('id="' + id + '"'); };
  const fn = function (name) { return (new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}').exec(app) || [''])[0]; };
  ok(/data-view="miss"[^>]*data-i18n="view\.miss"/.test(html) && tag('missNote').indexOf('hidden') > 0 && at('missNote') > at('splitRow') && at('missNote') < at('canvasWrap') &&
    /\$\('missNote'\)\.hidden = view !== 'miss';/.test(app) && /calculat/.test(T['view.miss'][0]) && /berechn/.test(T['view.miss'][1]) && /not a measurement/.test(T['view.miss.note'][0]) && /keine Messung/.test(T['view.miss.note'][1]),
    'Deviation view: one more view button, with a note that says it is calculated and what it leaves out');
  ok(/id="gapFact" hidden/.test(app) && /if \(!\(gp\.base >= GAP_SHOW\)\) \{ el\.hidden = true; return; \}/.test(fn('gapShow')) && /if \(optRun \|\| later \|\| job\)/.test(fn('gapQueue')) && T['gap.v'] && T['gap.grey'] && T['gap.grey.no'],
    'Tones without a step: the line in the facts shows only from the limit on and is worked out after the result, not during an optimization');
  ok(/<select id="slots" autocomplete="off" data-p="slots"><option value="0"/.test(html) && html.lastIndexOf('pro-only', at('slots')) > html.lastIndexOf('<div', at('slots')) && /slots: 0, /.test(app) &&
    /function slotsHave\(v\) \{ return v\.slots >= 4 \? Math\.round\(v\.slots\) : 0; \}/.test(app) && /if \(slotsM && slotsN > slotsM\)/.test(app) && T['warn.slots'] && T['key.slots.over'] && T['warn.flat.full'],
    'Slots of the printer: a pro setting that starts as "not set"; with more filaments ticked than slots the page warns');
  const need = new Function('v', (/function slotsNeed\(v\) \{ (return .*;) \}\r?\n/.exec(app) || ['', 'return 0;'])[1]);
  ok(need({ white_on: true }) === 4 && need({ white_on: true, grey_on: true }) === 5 && need({ white_on: true, grey_on: true, black_on: true }) === 6 && need({}) === 4 && need({ black_on: true }) === 4,
    'Slots of the printer: white, cyan, magenta and yellow need four, every further key filament one more');
  ok(/<input type="file" id="plateFile"[^>]*accept="image\/\*"[^>]*multiple/.test(html) && at('plateAdd') > at('plateList') && at('plateAdd') < at('plateRun') && /const im = own \? own\.img : await plateImage\(imgs\[id\]\);/.test(app) &&
    /const fw = anyOwn \? size : tw, fh = anyOwn \? size : th;/.test(app) && /\(anyOwn \? 'plate_' : 'testplate_'\)/.test(app) && T['plate.add'] && T['plate.own.note'],
    'Plate: photos of the user\'s own can be added; a plate of test photos alone is laid out and named as before');
  ok(at('slicerStand') > at('slicerBody') && tag('slicerStand').indexOf('hidden') > 0 && tag('standMsg').indexOf('role="status"') > 0 && /data-p="stand_gap"/.test(html) && /stand_gap: 0\.3,/.test(app) &&
    /CL\.stand\(\{ thick: thick, width: g\.X \* g\.res, height: g\.Y \* g\.res, frame: frame, gap: state\.v\.stand_gap \}\)/.test(app) && /stem, !cal && !skinTest\);/.test(app),
    'Stand: offered in the window after the export of the picture, built for its thickness, size and frame');
  const pl = fn('projectLoad'), ps = fn('projectSave');
  ok(pl && ps && tag('projSave') && at('projSave') < at('setLoad') && /kind: 'project', version: 1, model: MODEL, toolVersion: CL\.VERSION,/.test(ps) && !/calibration|expert|crop/.test(ps) &&
    !/cardChanged|cardLib|cardPend|cardFlush|xLib|xSave|calibration/.test(pl) && /typeof x !== typeof cur\[k\]/.test(pl) && /x\.length > 200/.test(pl) && /!isFinite\(x\)/.test(pl) && /PROJ_URL\.test\(url\)/.test(pl) &&
    /undoOffer\('setMsg'/.test(pl) && /settingsBack\(prev\.before\)/.test(pl) && !/confirm\(/.test(pl) && /\(\?!svg\)/.test(app),
    'Project file: photo, settings and the result of the optimization; loading takes only known keys of the right type, never touches the color card values and can be undone');
  ok(/if \(sigHash\(inputsOf\(v\)\.optSig\) === va\.for\) \{\s+adopted = optAdopt = true;/.test(pl) && /const fits = !optRun && optSig !== null && seenSig === optSig;/.test(ps) &&
    /if \(f\.size > PROJ_MAX\)/.test(app) && /else if \(f\.size > 1e6\) \$\('setMsg'\)\.textContent = t\('set\.bad'\);/.test(app),
    'Project file: the saved result is taken only when it was made for exactly what is set after loading; a settings file keeps its limit of 1 MB');
}

// ---------- Infrastructure: the solver as the page runs it, printable files, the local server, the page's policy ----------
// Every filament set, solved with its own tuning block the way the page hands it over (js/app.js, solveParams):
// with and without black, the parts closed and filling the solid exactly, and the result the known one.
// Not asserted: that black never narrows the brightness range. With the rules as they are it does for dense
// measured sets (the stack a black is printed with becomes the lightest key-only one, see darkY in js/solver.js);
// the ranges are printed with every run, and the known results below hold the behavior still until a rule is chosen.
{
  const crypto = require('crypto');
  // a small photo-like picture: a sky gradient, a skin-toned patch, saturated stripes, a dark corner, some noise
  const W = 96, H = 64, d = new Float32Array(W * H * 3);
  let sd = 11; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const q = (j * W + i) * 3, u = i / (W - 1), v = j / (H - 1);
    let c = [0.25 + 0.5 * (1 - v), 0.45 + 0.4 * (1 - v), 0.9 - 0.2 * v];                              // sky
    if (v > 0.55) c = [0.08 + 0.3 * u, 0.25 + 0.3 * u, 0.06 + 0.1 * u];                                // meadow
    if ((u - 0.3) * (u - 0.3) + (v - 0.45) * (v - 0.45) < 0.03) c = [0.78, 0.5, 0.36];                  // skin
    if (u > 0.7 && v > 0.2 && v < 0.5) c = [[0.9, 0.1, 0.1], [0.95, 0.8, 0.05], [0.05, 0.2, 0.8]][((v - 0.2) / 0.1) | 0] || c; // stripes
    if (u > 0.8 && v > 0.8) c = [0.004, 0.004, 0.006];                                                  // deep shadow
    for (let ch = 0; ch < 3; ch++) d[q + ch] = Math.max(0, Math.min(1, c[ch] * (0.95 + 0.1 * rn())));
  }
  const img = { w: W, h: H, data: d };
  const absOf = e => Array.isArray(e.abs) && e.abs.length === 3 && e.abs.every(x => typeof x === 'number' && isFinite(x) && x >= 0 && x < 1000) ? e.abs.slice() : null;
  // a filament as fil() in js/app.js makes it from a list entry
  const filOf = function (e) { const f = { hex: e.hex, td: e.td, light: CL.lightHex({ hex: e.hex, light: e.light }) }; const a = absOf(e); if (a) f.abs = a; return f; };
  const hashOf = function (sol) {
    const hsh = crypto.createHash('sha256');
    sol.counts.forEach(c => hsh.update(Buffer.from(Uint8Array.from(c))));
    hsh.update(Buffer.from(Int32Array.from(sol.relief, x => Math.round(x * 1000)).buffer));
    return hsh.digest('hex').slice(0, 12);
  };
  // Known results per set (layer counts and relief of the picture above: without black / with black). They guard
  // speed-ups and clean-ups of the solver against silent changes. When a change of a rule or of a set's values is
  // meant, run  node tests/run.js --gold  and enter the lines it prints. A set without a line here is only printed.
  const GOLD = {
    'generic': 'c2aaae6ab041/a73ba635579f',
    'esun-pla-plus-cmyk': '70f3c23d5d7f/7efe14a39ae9',
    'sunlu-pla-plus-cmyk': 'a6354ab039f2/63412da2e5d4',
    'snapmaker-snapspeed-pla-cmyk': 'b8189d49004c/13069ca4a117',
    'bavaria-pla-cmyk-lithophane': '81382393db7b/5c1e856a1fdc',
    'bambu-pla-basic-cmyk': '291d9c3b585f/4210d4187faf',
    'bambu-pla-palette': '5f929cac995e/8539e633e9bf',
    'extrudr-pla-litho': '92b5a3d978f2/21dce053bc21',
  };
  const lum = (s, q) => CL.LUM[0] * s[q] + CL.LUM[1] * s[q + 1] + CL.LUM[2] * s[q + 2];
  const res = 0.2, F = 10, X = W + 2 * F, Y = H + 2 * F, base = 0.2, tmin = 0.2, tmax = 1.8, zone = 5, m = 2;
  const printed = [];
  Object.keys(CL.FILAMENT_KITS).forEach(function (kit) {
    const of = r => CL.FILAMENTS.find(e => e.kit === kit && e.role === r) || CL.FILAMENTS.find(e => e.kit === 'generic' && e.role === r);
    const white = filOf(of('white')), cmy = ['cyan', 'magenta', 'yellow'].map(r => Object.assign({ n: zone }, filOf(of(r))));
    if (CL.KIT_STACKS[kit]) white.stacks = CL.KIT_STACKS[kit]; // filaments() in js/app.js: a set with measured stacks solves with its table
    // black next to a measured white keeps the ratio the TD values give, on the scale of the measurement (fil() in js/app.js)
    const be = of('black'), black = Object.assign({ n: zone, key: true }, filOf(be));
    if (white.abs) {
      const L = CL.LUM, model = CL.absorb(white.light, white.td, 0.01, 5), s = (L[0] * white.abs[0] + L[1] * white.abs[1] + L[2] * white.abs[2]) / Math.max(1e-9, L[0] * model[0] + L[1] * model[1] + L[2] * model[2]);
      black.abs = CL.absorb(black.light, black.td, 0.01, 5).map(a => a * s);
    }
    const tune = Object.assign(CL.tuningFor(kit), { skinScreen: false, skinScreenGain: 1, lamp: CL.lampTint(6500) }); // tuning() in js/app.js at skin level 0, daylight lamp
    const params = bands => Object.assign({ carrier: white, bands: bands, zone: zone, tau: 0.01, k: 5, h: 0.1, tmin: tmin, tmax: tmax, m: m, cell: m * res, scatter: 0.2, thin: m * res }, tune);
    const plain = CL.solve(img, params(cmy)), keyed = CL.solve(img, params(cmy.concat([black])));
    let closedAll = true, worstVol = 0;
    [plain, keyed].forEach(function (sol) {
      const built = CL.buildMeshes({ X: X, Y: Y, res: res, F: F, sol: sol, h: 0.1, base: base, tmax: tmax });
      const zFlat = base + sol.zoneLayers * 0.1;
      let solid = (X * Y - W * H) * (zFlat + tmax), sum = 0;
      for (let q = 0; q < W * H; q++) solid += zFlat + sol.relief[q];
      solid *= res * res;
      [built.carrier].concat(built.bands).forEach(function (t) { const r = closed(t); if (!r.ok) closedAll = false; sum += r.vol; });
      worstVol = Math.max(worstVol, Math.abs(sum / solid - 1));
    });
    ok(closedAll && worstVol < 1e-3, 'Set ' + kit + ' with its tuning: every part closed, the parts fill the solid (off by ' + (worstVol * 100).toFixed(4) + ' %), with and without black');
    let darkP = 1, darkK = 1;
    for (let q = 0; q < W * H * 3; q += 3) { darkP = Math.min(darkP, lum(plain.sim, q)); darkK = Math.min(darkK, lum(keyed.sim, q)); }
    console.log('    range 1 : ' + plain.contrast.toFixed(1) + ' without black, 1 : ' + keyed.contrast.toFixed(1) + ' with; darkest tone ' + darkP.toFixed(4) + ' -> ' + darkK.toFixed(4) + (keyed.contrast < plain.contrast * 0.98 ? '  (black narrows the range, see the note above)' : ''));
    let over = 0;
    for (let c = 0; c < keyed.bx * keyed.by; c++) { if (keyed.counts.reduce((a, n) => a + n[c], 0) > zone) over++; if (plain.counts.reduce((a, n) => a + n[c], 0) > zone) over++; }
    ok(over === 0 && plain.contrast > 1 && keyed.contrast > 1 && isFinite(plain.contrast) && isFinite(keyed.contrast) && plain.sim.every(isFinite) && keyed.sim.every(isFinite),
      'Set ' + kit + ' with its tuning: no cell has more layers than the color zone, range and preview are finite numbers');
    const hsh = hashOf(plain) + '/' + hashOf(keyed);
    printed.push("'" + kit + "': '" + hsh + "',");
    if (GOLD[kit]) ok(GOLD[kit] === hsh, 'Set ' + kit + ' with its tuning: the result is the known one (' + hsh + ')' + (GOLD[kit] === hsh ? '' : ' - expected ' + GOLD[kit] + '; if the change is meant, enter the new value in GOLD in tests/run.js'));
  });
  if (process.argv.indexOf('--gold') >= 0) console.log('    ' + printed.join('\n    '));

  // Size of the model: triangles per pixel and text per triangle stay within what a plate at the pixel limit can
  // carry as a 3MF (a zip entry holds 4 GB, see CL.check3mf). Measured on noise at the 0.2 mm cell of a fine nozzle
  // and on a colorful pattern at the usual 0.4 mm cell.
  {
    const of = r => CL.FILAMENTS.find(e => e.kit === 'generic' && e.role === r);
    const measure = function (w2, h2, m2, fill) {
      const d2 = new Float32Array(w2 * h2 * 3);
      for (let j = 0; j < h2; j++) for (let i = 0; i < w2; i++) fill(d2, (j * w2 + i) * 3, i, j);
      const p = Object.assign({ carrier: filOf(of('white')), bands: ['cyan', 'magenta', 'yellow'].map(r => Object.assign({ n: 5 }, filOf(of(r)))), zone: 5, tau: 0.01, k: 5, h: 0.1, tmin: 0.2, tmax: 1.8, m: m2, cell: m2 * 0.2, scatter: 0.2, thin: m2 * 0.2 }, CL.tuningFor('default'), { lamp: CL.lampTint(6500) });
      const sol = CL.solve({ w: w2, h: h2, data: d2 }, p), built = CL.buildMeshes({ X: w2 + 20, Y: h2 + 20, res: 0.2, F: 10, sol: sol, h: 0.1, base: 0.2, tmax: 1.8 });
      const partsN = [{ name: 'White', hex: '#ffffff', tris: built.carrier }].concat(built.bands.map((t, i) => ({ name: 'C' + i, hex: '#000000', tris: t })));
      let tris = 0, chars = 0;
      partsN.forEach(x => { tris += x.tris.length / 9; });
      for (const piece of CL.model3mfChunks(partsN)) chars += piece.length;
      return { perPx: tris / ((w2 + 20) * (h2 + 20)), perTri: chars / tris };
    };
    const noise = measure(200, 150, 1, function (d2, q) { d2[q] = rn(); d2[q + 1] = rn(); d2[q + 2] = rn(); });
    const tiles = measure(200, 150, 2, function (d2, q, i, j) { const k = ((i >> 3) * 7 + (j >> 3) * 13) % 11; d2[q] = (k % 3) / 2 * (0.6 + 0.4 * rn()); d2[q + 1] = ((k >> 1) % 3) / 2 * (0.6 + 0.4 * rn()); d2[q + 2] = (k % 4) / 3 * (0.6 + 0.4 * rn()); });
    const perPx = Math.max(noise.perPx, tiles.perPx), perTri = Math.max(noise.perTri, tiles.perTri), cap = 1.2e6; // cap: the page's pixel limit (geometry() in js/app.js)
    let fits = true; try { CL.check3mf(Math.round(perPx * cap)); } catch (e) { fits = false; }
    ok(perPx < 12 && perTri < 70 && fits && perPx * cap * 75 < 0xffffffff, 'Model size: ' + noise.perPx.toFixed(1) + ' (noise) and ' + tiles.perPx.toFixed(1) + ' (pattern) triangles per pixel, ' + perTri.toFixed(0) + ' characters per triangle: a plate at the pixel limit stays writable (' + (perPx * cap / 1e6).toFixed(1) + ' million triangles, about ' + (perPx * cap * 75 / 1e6).toFixed(0) + ' MB of text before packing)');
  }
}

// The carrier is the solid minus the colors: parts that left out the cavity (and would overlap in the slicer) fail here
{
  const solidOf = function (sol, tmaxV) {
    const zF = base + sol.zoneLayers * P.h;
    let s = (X * Y - w * h) * (zF + tmaxV);
    for (let q = 0; q < w * h; q++) s += zF + sol.relief[q];
    return s * res * res;
  };
  const sumK = Object.keys(vols).reduce((a, n) => a + vols[n], 0), solidK = solidOf(solK, P.tmax);
  ok(solK.zoneLayers === bandN.reduce((a, b) => a + b, 0) && Math.abs(sumK / solidK - 1) < 1e-3, 'Carrier + filaments = the solid body exactly (' + sumK.toFixed(2) + ' of ' + solidK.toFixed(2) + ' mm³)');
  const solidZ = solidOf(solZ, P.tmax);
  ok(Math.abs((volWZ + volZ) / solidZ - 1) < 1e-3, 'Color zone: carrier + filaments = the solid body exactly (' + (volWZ + volZ).toFixed(2) + ' of ' + solidZ.toFixed(2) + ' mm³)');
  // the check itself can fail: a carrier that is the whole solid (no cavity for the colors) is off by the colors' volume
  ok(Math.abs((solidZ + volZ) / solidZ - 1) > 1e-3, 'Color zone: a carrier without the cavity for the colors would be noticed (' + (volZ / solidZ * 100).toFixed(1) + ' % too much)');
}

// ZIP: what zipParts writes reads back entry by entry (names, sizes, CRC, bytes), for stored files
{
  const fz = require('zlib');
  const crc32 = fz.crc32 || function (buf) { let c, crc = ~0; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; };
  const files = [{ name: '1_cyan.stl', data: stl }, { name: 'Ordner/über.txt', data: new TextEncoder().encode('grüße') }, { name: 'empty.bin', data: new Uint8Array(0) }];
  const z = Buffer.concat(CL.zipParts(files).map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength)));
  const eo = z.length - 22, n = z.readUInt16LE(eo + 10), cdSize = z.readUInt32LE(eo + 12), cd = z.readUInt32LE(eo + 16);
  let o = cd, good = z.readUInt32LE(eo) === 0x06054b50 && n === files.length && cd + cdSize === eo && z.readUInt16LE(eo + 8) === n;
  for (let i = 0; i < n && good; i++) {
    const want = Buffer.from(files[i].data), nameLen = z.readUInt16LE(o + 28), name = z.subarray(o + 46, o + 46 + nameLen).toString('utf8'), at = z.readUInt32LE(o + 42);
    const method = z.readUInt16LE(o + 10), crc = z.readUInt32LE(o + 16), size = z.readUInt32LE(o + 20), usize = z.readUInt32LE(o + 24);
    const st = at + 30 + z.readUInt16LE(at + 26) + z.readUInt16LE(at + 28), body = z.subarray(st, st + size), back = method === 8 ? fz.inflateRawSync(body) : body;
    good = z.readUInt32LE(o) === 0x02014b50 && z.readUInt32LE(at) === 0x04034b50 && name === files[i].name && z.subarray(at + 30, at + 30 + z.readUInt16LE(at + 26)).toString('utf8') === name &&
      (z.readUInt16LE(o + 8) & 0x800) === 0x800 && usize === want.length && crc === crc32(want) && z.readUInt32LE(at + 14) === crc && z.readUInt32LE(at + 18) === size && back.equals(want);
    o += 46 + nameLen + z.readUInt16LE(o + 30) + z.readUInt16LE(o + 32);
  }
  ok(good && o === eo, 'ZIP: ' + n + ' files read back from the directory with name (UTF-8), sizes, checksum and the same bytes');
}

// Filament list: the measured values, the light color and the shop links are of the form the page relies on
{
  const bad = [];
  CL.FILAMENTS.forEach(function (e) {
    if (e.abs !== undefined && !(Array.isArray(e.abs) && e.abs.length === 3 && e.abs.every(x => typeof x === 'number' && isFinite(x) && x >= 0 && x < 1000))) bad.push(e.id + ': abs is not three numbers from 0 to below 1000');
    if (e.light !== undefined && !/^#[0-9a-f]{6}$/i.test(e.light)) bad.push(e.id + ': light is not #rrggbb');
    if (e.abs && !e.kit) bad.push(e.id + ': measured values without a set');
  });
  Object.keys(CL.FILAMENT_LINKS || {}).forEach(function (k) {
    if (!(k in CL.FILAMENT_KITS)) bad.push('link for unknown set ' + k);
    if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s"'<>]*)?$/i.test(String(CL.FILAMENT_LINKS[k]))) bad.push('link of ' + k + ' is not a plain https address');
  });
  Object.keys(CL.FILAMENT_KITS).forEach(function (k) { if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(k)) bad.push('set key ' + k + ' invalid'); });
  bad.forEach(b => console.log('    ' + b));
  ok(bad.length === 0, 'Filament database: measured values, light colors, set keys and shop links are well-formed');
}

// The page's policy, the workflow and the archive rule: files a browser or GitHub reads, checked as text
{
  const fs = require('fs'), rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = rd('index.html'), csp = (/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html) || [])[1] || '';
  const dir = {}; csp.split(';').forEach(function (x) { const p = x.trim().split(/\s+/); if (p[0]) dir[p[0]] = p.slice(1).join(' '); });
  ok(dir['default-src'] === "'none'" && dir['script-src'] === "'self'" && dir['connect-src'] === "'self'" && dir['worker-src'] === 'blob:' && dir['img-src'] === "'self' blob: data:" && dir['style-src'] === "'self' 'unsafe-inline'" &&
    dir['base-uri'] === "'none'" && dir['form-action'] === "'none'" && !/https?:|\*|unsafe-eval/.test(csp) && html.indexOf('Content-Security-Policy') < html.indexOf('<script') && html.indexOf('Content-Security-Policy') < html.indexOf('<link'),
    'Policy: index.html allows scripts, styles and requests from its own folder only, pictures also from memory, workers from its own code; no other host, no eval');
  const body = html.slice(html.indexOf('<body'));
  const js = ['app', 'calib', 'color', 'i18n', 'mesh', 'solver', 'threemf', 'zip'].map(f => rd('js/' + f + '.js')).join('\n');
  ok(!/<script(?![^>]*\ssrc=)[^>]*>/.test(html) && !/\son[a-z]+="/.test(body) && !/\sstyle="/.test(body) && !/<(?:script|link|img|iframe)[^>]*(?:src|href)="(?:https?:)?\/\//.test(html),
    'Policy: index.html has no inline script, no inline handler, no style attribute and loads nothing from another host');
  ok(!/\beval\s*\(|new Function\s*\(|importScripts\s*\(|document\.write\s*\(/.test(js) && !/fetch\(\s*['"](?:https?:)?\/\//.test(js) && (js.match(/\bfetch\(/g) || []).length === 1 && /fetch\('api\/calibration'/.test(js),
    'Policy: the scripts use no eval and make one kind of request, to the local server\'s api/calibration');
  ok(['impressum.html', 'datenschutz.html'].every(function (f) { const s = rd(f), c = (/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(s) || [])[1] || ''; return /default-src 'none'/.test(c) && !/https?:|\*|unsafe-eval|connect-src/.test(c) && !/<(?:script|link|img|iframe)[^>]*(?:src|href)="(?:https?:)?\/\//.test(s); }),
    'Policy: the legal pages load and send nothing either');
  const wf = rd('.github/workflows/test.yml'), rel = rd('.github/workflows/release.yml'), ga = fs.existsSync(path.join(__dirname, '..', '.gitattributes')) ? rd('.gitattributes') : '';
  ok(/pull_request/.test(wf) && /\bpush\b/.test(wf) && /node tests\/run\.js/.test(wf) && /node --check/.test(wf) && /contents: read/.test(wf) && /tags: \['v\*'\]/.test(rel),
    'Workflow: the tests run on every push and pull request, with read-only rights; the release workflow is still there');
  ok(/^docs\/filaments\/files\/\*\.3mf\s+export-ignore\s*$/m.test(ga), 'Archive: sample 3MF files are left out of "Download ZIP" (.gitattributes)');
}

// The local server (tools/serve.js), started here on a free port with a calibration file in the temp folder:
// it answers only as localhost, serves no dot folders, and names picture types
{
  const fs = require('fs'), os = require('os'), http = require('http'), net = require('net'), cp = require('child_process');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lithochroma-test-')), cal = path.join(tmp, 'calibration.json');
  const freePort = () => new Promise(function (done, fail) { const s = net.createServer(); s.on('error', fail); s.listen(0, '127.0.0.1', function () { const p = s.address().port; s.close(function () { done(p); }); }); });
  waits.push(freePort().then(function (port) {
    const child = cp.spawn(process.execPath, [path.join(__dirname, '..', 'tools', 'serve.js')], { env: Object.assign({}, process.env, { PORT: String(port), LITHOCHROMA_CAL: cal }), stdio: ['ignore', 'pipe', 'pipe'] });
    const up = new Promise(function (done, fail) { child.stdout.on('data', function (c) { if (/running/.test(String(c))) done(); }); child.on('error', function (e) { fail(new Error('server could not be started: ' + e.message)); }); child.on('exit', function () { fail(new Error('server stopped')); }); setTimeout(function () { fail(new Error('server did not start')); }, 15000).unref(); });
    const get = function (p, o) {
      o = o || {};
      return new Promise(function (done) {
        const headers = Object.assign({ Host: o.host || 'localhost:' + port }, o.headers || {});
        const rq = http.request({ host: '127.0.0.1', port: port, path: p, method: o.method || 'GET', headers: headers, setHost: false, agent: false }, function (rs) { let b = ''; rs.on('data', function (c) { b += c; }); rs.on('end', function () { done({ code: rs.statusCode, type: rs.headers['content-type'] || '', sniff: rs.headers['x-content-type-options'] || '', body: b }); }); });
        rq.on('error', function (e) { done({ code: 0, type: '', sniff: '', body: '', error: String(e && e.message || e) }); });
        if (o.body) rq.write(o.body);
        rq.end();
      });
    };
    return up.then(async function () {
      const home = await get('/'), viaIp = await get('/index.html', { host: '127.0.0.1:' + port }), v6 = await get('/', { host: '[::1]:' + port });
      ok(home.code === 200 && /text\/html/.test(home.type) && home.sniff === 'nosniff' && /Content-Security-Policy/.test(home.body) && viaIp.code === 200 && v6.code === 200, 'Local server: serves the page as localhost, 127.0.0.1 and [::1], with "nosniff"' + (home.error ? ' (' + home.error + ')' : ''));
      const evil = await get('/', { host: 'evil.example:' + port }), evilApi = await get('/api/calibration', { host: 'evil.example:' + port }), noHost = await get('/js/app.js', { host: 'localhost.evil.example' });
      ok(evil.code === 403 && evilApi.code === 403 && noHost.code === 403 && evil.body.indexOf('<html') < 0, 'Local server: a request under another host name gets 403, for files and for the calibration');
      const dots = await Promise.all(['/.git/HEAD', '/.git/config', '/.github/workflows/release.yml', '/.gitignore', '/js/%2e%2e/.git/HEAD', '/docs/.hidden', '/%2e%2e/%2e%2e/x', '/..%5c..%5cx', '/js/..%2f..%2fx'].map(p => get(p)));
      ok(dots.every(r => r.code === 403), 'Local server: nothing whose name starts with a dot is served (.git, .github, ..), codes ' + dots.map(r => r.code).join(' '));
      const jpg = await get('/docs/lithochroma.jpg'), js = await get('/js/app.js?v=1'), none = await get('/nothing-here.txt'), post = await get('/index.html', { method: 'POST', body: 'x' });
      ok(/^image\/jpeg/.test(jpg.type) && jpg.code === 200 && /^text\/javascript/.test(js.type) && none.code === 404 && post.code === 405, 'Local server: pictures and scripts are named by type, a missing file is 404, only GET for files');
      const api = await get('/api/calibration'), lib = api.code === 200 ? JSON.parse(api.body) : {};
      const foreign = await get('/api/calibration', { method: 'POST', headers: { Origin: 'http://evil.example', 'Content-Type': 'application/json' }, body: '{"set":{"cyan|#00a3ff|1.4":[1,2,3]}}' });
      const plainText = await get('/api/calibration', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{"set":{"cyan|#00a3ff|1.4":[1,2,3]}}' });
      ok(lib.version === 1 && lib.file === false && Object.keys(lib.filaments).length === 0 && foreign.code === 403 && plainText.code === 415 && !fs.existsSync(cal), 'Local server: the calibration reads as empty without a file; a write from another page or not as JSON is refused and writes nothing');
      const own = await get('/api/calibration', { method: 'POST', headers: { Origin: 'http://localhost:' + port, 'Content-Type': 'application/json' }, body: '{"set":{"cyan|#00a3ff|1.4":[1,2,3],"bad":[1]}}' });
      const saved = fs.existsSync(cal) ? JSON.parse(fs.readFileSync(cal, 'utf8')) : {};
      ok(own.code === 200 && saved.version === 1 && Object.keys(saved.filaments).join() === 'cyan|#00a3ff|1.4' && JSON.parse(own.body).file === true, 'Local server: a write from its own page lands in the calibration file (here: one in the temp folder), malformed entries left out');
    }).catch(function (e) { ok(false, 'Local server: ' + e.message); }).then(function () { child.kill(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* the temp folder is cleaned by the system then */ } });
  }));
}

// The page itself (js/app.js in a DOM stand-in) is checked by tests/app.js. The stand-in sets globals of its own
// (document, window, timers) and loads the scripts anew, so it runs here as the very last step, after everything
// above is through, and nothing may come after it.
// Stack choice by the maker's palette: every palette color gets its own stack, and the relief follows the image alone
// The table of a measuring card: one table chooses the stack and draws the preview
(function () {
  const kit = 'bambu-pla-basic-cmyk', T = CL.KIT_STACKS[kit], tab = CL.stackPalette(T), P = tab.palette, n = P.length / 6, by = {};
  CL.FILAMENTS.filter(function (e) { return e.kit === kit; }).forEach(function (e) { by[e.role] = { hex: e.hex, td: e.td, abs: e.abs }; });
  ok(n === 120 && tab.lin.length === n * 3 && !P[3] && !P[4] && !P[5] && tab.lin[0] === 1 && P.every(function (v) { return isFinite(v); }), 'Card table: a palette entry for each of the 120 stacks, white first');
  const g = [0, 0, 0], d = [0, 0, 0];
  CL.viewLab(1, 1, 1, g); CL.viewLab(0.2, 0.2, 0.2, d);
  ok(g[0] > 85 && g[0] <= 100 && d[0] < g[0] - 20 && d[0] > 20, 'Card table: the rule keeps white light and lifts dark tones (white L ' + g[0].toFixed(0) + ', a fifth of the light L ' + d[0].toFixed(0) + ')');
  // one field per stack color: with p.paletteBare the bare picture color of a stack gets that stack
  const pick = [0, 1, 8, 36, 64, 100], w = pick.length * 8, h = 8, data = new Float32Array(w * h * 3), o = [0, 0, 0];
  pick.forEach(function (i, k) { CL.viewLin(tab.lin[i * 3], tab.lin[i * 3 + 1], tab.lin[i * 3 + 2], o); for (let y = 0; y < h; y++) for (let x = k * 8; x < k * 8 + 8; x++) for (let c = 0; c < 3; c++) data[(y * w + x) * 3 + c] = o[c]; });
  const base = Object.assign({ carrier: by.white, bands: [by.cyan, by.magenta, by.yellow].map(function (b) { return Object.assign({ n: 7 }, b); }), zone: 7, tau: 0.01, k: 5, h: 0.1, tmin: 0.2, tmax: 1.7, m: 2, cell: 0.4, scatter: 0.2, thin: 0.4 },
    CL.tuningFor(kit), { palette: P, paletteLin: tab.lin, pixRelief: 'image', match: 'pixel', follow: false, soft: 0, adapt: false, screen: false, hair: false, skinScreen: false });
  const bare = CL.solve({ w: w, h: h, data: data }, Object.assign({}, base, { paletteBare: true })), sol = CL.solve({ w: w, h: h, data: data }, base);
  let off = 0, look = 0;
  pick.forEach(function (i, k) {
    const cell = ((4 / sol.m) | 0) * sol.bx + (((k * 8 + 4) / sol.m) | 0), q = 4 * w + k * 8 + 4;
    for (let c = 0; c < 3; c++) if (bare.counts[c][cell] !== P[i * 6 + 3 + c]) off++;
    // with the lightness steps too, and the preview shows the color the stack was chosen for: the field's own
    for (let c = 0; c < 3; c++) { if (sol.counts[c][cell] !== P[i * 6 + 3 + c]) off++; if (Math.abs(sol.sim[q * 3 + c] - data[q * 3 + c]) > 2e-3) look++; }
  });
  // a light gray, white under 0.5625 mm more white (a step of the table), is one of white's own colors
  const ge = 0.5625, gray = CL.viewLin(Math.exp(-by.white.abs[0] * ge), Math.exp(-by.white.abs[1] * ge), Math.exp(-by.white.abs[2] * ge), [0, 0, 0]), gd = new Float32Array(w * h * 3);
  for (let q = 0; q < w * h; q++) for (let c = 0; c < 3; c++) gd[q * 3 + c] = gray[c];
  const gs = CL.solve({ w: w, h: h, data: gd }, base), gq = 4 * w + 12, gc = ((4 / gs.m) | 0) * gs.bx + ((12 / gs.m) | 0);
  const grayOk = gs.counts[0][gc] + gs.counts[1][gc] + gs.counts[2][gc] === 0 && [0, 1, 2].every(function (c) { return Math.abs(gs.sim[gq * 3 + c] - gray[c]) < 0.02; });
  // cells as wide as the nozzle, preview as fine as the photo: two colors inside one cell are both shown
  const fd = new Float32Array(data); const fo = [0, 0, 0]; CL.viewLin(tab.lin[36 * 3], tab.lin[36 * 3 + 1], tab.lin[36 * 3 + 2], fo); for (let c = 0; c < 3; c++) fd[(4 * w + 5) * 3 + c] = fo[c];
  const fs2 = CL.solve({ w: w, h: h, data: fd }, Object.assign({}, base, { viewFine: true })), fq = 4 * w + 5, fn = 4 * w + 4;
  ok(fs2.m === 2 && [0, 1, 2].every(function (c) { return Math.abs(fs2.sim[fq * 3 + c] - fd[fq * 3 + c]) < 2e-3 && Math.abs(fs2.sim[fn * 3 + c] - fd[fn * 3 + c]) < 2e-3; }), 'Card table: with cells as wide as the nozzle the preview still shows every pixel in its own table color');
  ok(off === 0, 'Card table: the bare picture color of a stack gets that stack (' + off + ' layers off)');
  const rim = sol.frameSim.map(function (x) { return Math.round(CL.linToSrgb(x) * 255); });
  ok(Math.abs(rim[0] - 149) < 4 && Math.abs(rim[1] - 137) < 4 && Math.abs(rim[2] - 121) < 4, 'Card table: the frame is as dark as on the photos of the printed plate (' + rim.join(', ') + ')');
  ok(look === 0, 'Card table: the preview shows the color a stack was chosen for (' + look + ' values off)');
  ok(grayOk, 'Card table: a light gray is white under more white, without color layers, and shown as that gray');
})();
Object.keys(CL.KIT_PALETTES).forEach(function (kit) {
  const P = CL.KIT_PALETTES[kit], n = P.length / 6, by = {}, st = CL.KIT_PALETTE_START[kit];
  CL.FILAMENTS.filter(function (e) { return e.kit === kit; }).forEach(function (e) { by[e.role] = e; });
  ok(st && st.zone >= 2 && st.range > 0 && ['white', 'cyan', 'magenta', 'yellow'].every(function (r) { return by[r]; }), 'Palette ' + kit + ': the set exists and the palette brings its layers');
  let most = 0; for (let i = 0; i < n; i++) most = Math.max(most, P[i * 6 + 3] + P[i * 6 + 4] + P[i * 6 + 5]);
  ok(P.length % 6 === 0 && most === st.zone, 'Palette ' + kit + ': ' + n + ' entries, the largest stack fills the ' + st.zone + ' color layers');
  const fInv = function (t) { return t * t * t > 0.008856 ? t * t * t : (t - 16 / 116) / 7.787; };
  const W = Math.ceil(Math.sqrt(n)), cellPx = 6, w = W * cellPx, data = new Float32Array(w * w * 3).fill(1);
  for (let i = 0; i < n; i++) {
    const fy = (P[i * 6] + 16) / 116, X = fInv(fy + P[i * 6 + 1] / 500) * 0.95047, Y = fInv(fy), Z = fInv(fy - P[i * 6 + 2] / 200) * 1.08883;
    const rgb = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z].map(function (u) { return Math.max(0, Math.min(1, u)); });
    for (let y = 0; y < cellPx; y++) for (let x = 0; x < cellPx; x++) { const q = ((((i / W) | 0) * cellPx + y) * w + (i % W) * cellPx + x) * 3; data[q] = rgb[0]; data[q + 1] = rgb[1]; data[q + 2] = rgb[2]; }
  }
  const T = (CL.KIT_STACKS || {})[kit];
  const p = Object.assign(CL.tuningFor(kit), { carrier: T ? Object.assign({}, by.white, { stacks: T }) : by.white, bands: ['cyan', 'magenta', 'yellow'].map(function (r) { return Object.assign({ n: st.zone }, by[r]); }),
    zone: st.zone, tau: 0.01, k: 5, h: 0.1, tmin: 0.2, tmax: 0.2 + st.range, m: 1, cell: 0.4, scatter: 0, thin: 0, calm: false, narrow: false,
    palette: P, pixRelief: 'image', match: 'pixel', follow: false, soft: 0, adapt: false, screen: false, hair: false, skinScreen: false });
  const sol = CL.solve({ data: data, w: w, h: w }, p);
  ok(sol && sol.counts, 'Palette ' + kit + ': the solver runs with the palette');
  let same = 0;
  if (sol && sol.counts) for (let i = 0; i < n; i++) { const b = (((i / W) | 0) * cellPx + 3) * sol.bx + (i % W) * cellPx + 3; if (sol.counts[0][b] === P[i * 6 + 3] && sol.counts[1][b] === P[i * 6 + 4] && sol.counts[2][b] === P[i * 6 + 5]) same++; }
  ok(same >= n * 0.93, 'Palette ' + kit + ': a field in a palette color gets that entry\'s stack (' + same + ' of ' + n + ')');
});
Promise.all(waits).then(function () {
  console.log('\nThe page (tests/app.js):');
  return require(path.join(__dirname, 'app.js'))().then(function (r) {
    fails += r.fails;
    ok(r.count >= 80, 'Page: the scenarios of tests/app.js ran through, ' + r.count + ' checks');
  }, function (e) { ok(false, 'Page: tests/app.js stopped: ' + (e && e.stack || e)); });
}).then(function () {
  console.log(fails ? '\n' + fails + ' test(s) failed' : '\nAll tests passed');
  process.exit(fails ? 1 : 0);
});
