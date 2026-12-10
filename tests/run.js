// Core test without a browser:  node tests/run.js
'use strict';
const path = require('path');
['color', 'solver', 'mesh', 'zip', 'threemf', 'calib'].forEach(f => require(path.join('..', 'js', f + '.js')));
require(path.join('..', 'data', 'filaments.js'));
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
    ok(CL.photoRead(shot, xd).ok === false || CL.cardFit(CL.photoRead(shot, xd).readings).ok !== undefined, 'Expert card photo: read as the color card it does not crash');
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
const parts = CL.zipParts([{ name: 'a.stl', data: stl }]);
ok(parts.length === 6, 'ZIP parts created');

// 3MF: vertices merged, all triangles present, objects named
// the model in pieces is the model in one string, and a zip packed from pieces unpacks to the same bytes
{
  const two = [{ name: 'Weiß <1>', hex: '#ffffff', tris: meshes.white }, { name: 'Cyan', hex: '#0086d6', tris: meshes.cyan }];
  const whole = CL.model3mf(two), pieces = Array.from(CL.model3mfChunks(two));
  ok(pieces.length > 3 && pieces.join('') === whole && pieces.every(p => p.length < 2e6), '3MF: the model comes in pieces that join to the same text');
  let threw = false; try { CL.check3mf(7e7); } catch (e) { threw = !!e.tooBig; }
  ok(threw, '3MF: a model past the zip limit is refused with the "too big" mark');
  const fs = require('fs'), fz = require('zlib'), src = fs.readFileSync(path.join(__dirname, '..', 'js', 'i18n.js'), 'utf8'), html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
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

// Cache stamp: every local script and the stylesheet in index.html carry the same ?v=
{
  const fs = require('fs'), html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const refs = (html.match(/(?:src|href)="(?:data|js|css)\/[^"]+"/g) || []), stamps = new Set(refs.map(r => (r.match(/\?v=([^"]+)"/) || [])[1]));
  ok(refs.length === 10 && stamps.size === 1 && !stamps.has(undefined), 'Cache stamp: ' + refs.length + ' files with one stamp (' + [...stamps].join(', ') + ')');
}

// the list of result photos is what the folders hold
{
  const fs = require('fs'), mr = require(path.join(__dirname, '..', 'tools', 'make-results.js'));
  ok(fs.existsSync(mr.out) && fs.readFileSync(mr.out, 'utf8').replace(/\r\n/g, '\n') === mr.text(), 'Results: data/results.js matches img/results (else run: node tools/make-results.js)');
}
Promise.all(waits).then(function () {
  console.log(fails ? '\n' + fails + ' test(s) failed' : '\nAll tests passed');
  process.exit(fails ? 1 : 0);
});
