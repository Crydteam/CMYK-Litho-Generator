/* LithoChroma – probe picture for reading how another lithophane tool turns colors into layers.
 * node tools/make-probe.js  ->  img/reference/stack-probe.png (1200 x 1200, 12 x 12 fields of 100 px)
 * CL_PROBE.fields(): the sRGB color of every field, for the evaluation of the file the other tool makes of it.
 * Rows from the top: 0 grays white to black | 1-3 twelve hues, pale / medium / full | 4-5 the hues dark and
 * very dark | 6 the hues muted | 7 skin tones light to dark | 8 near-grays with a tint (warm, cool, green,
 * rose at three lightnesses) | 9 smooth gray ramp | 10 smooth hue circle | 11 smooth white - skin - brown. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const N = 12, F = 100, W = N * F;
function hsv(h, s, v) { const f = function (n) { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); }; return [f(5), f(3), f(1)]; }
const mix = function (a, b, t) { return a.map(function (x, i) { return Math.round(x + (b[i] - x) * t); }); };
const SKIN = [[255, 233, 214], [250, 220, 196], [241, 204, 176], [232, 190, 160], [222, 175, 142], [205, 156, 122], [186, 136, 102], [164, 114, 82], [140, 94, 66], [114, 74, 52], [88, 56, 40], [62, 40, 30]];
const TINT = [[1.04, 1, 0.94], [0.95, 1, 1.05], [0.96, 1.03, 0.96], [1.05, 0.96, 0.99]], TL = [205, 140, 80];
function field(col, row) {
  if (row === 0) { const g = Math.round(255 * (1 - col / (N - 1))); return [g, g, g]; }
  if (row >= 1 && row <= 6) { const sv = [[0.25, 1], [0.5, 1], [1, 1], [1, 0.6], [1, 0.3], [0.5, 0.6]][row - 1]; return hsv(col * 30, sv[0], sv[1]); }
  if (row === 7) return SKIN[col];
  if (row === 8) { const l = TL[(col / 4) | 0], t = TINT[col % 4]; return t.map(function (x) { return Math.max(0, Math.min(255, Math.round(l * x))); }); }
  return null;
}
function smooth(x, row) {
  const t = x / (W - 1);
  if (row === 9) { const g = Math.round(255 * (1 - t)); return [g, g, g]; }
  if (row === 10) return hsv(t * 360, 1, 1);
  return t < 0.5 ? mix([255, 255, 255], [222, 175, 142], t * 2) : mix([222, 175, 142], [62, 40, 30], t * 2 - 1);
}
const fields = function () { const o = []; for (let r = 0; r < 9; r++) for (let c = 0; c < N; c++) o.push({ col: c, row: r, rgb: field(c, r) }); return o; };
module.exports = { N: N, fields: fields, smooth: smooth };
if (require.main === module) {
  const raw = Buffer.alloc((W * 3 + 1) * W);
  for (let y = 0; y < W; y++) { const row = (y / F) | 0, o = y * (W * 3 + 1); raw[o] = 0;
    for (let x = 0; x < W; x++) { const c = field((x / F) | 0, row) || smooth(x, row); raw[o + 1 + x * 3] = c[0]; raw[o + 2 + x * 3] = c[1]; raw[o + 3 + x * 3] = c[2]; } }
  const tab = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; tab.push(c >>> 0); }
  const crc = function (b) { let c = 0xffffffff; for (const x of b) c = tab[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = function (t, d) { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(W, 4); ih[8] = 8; ih[9] = 2;
  const out = path.join(__dirname, '..', 'img', 'reference', 'stack-probe.png');
  fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
  console.log('wrote', out, fs.statSync(out).size, 'bytes,', fields().length, 'fields and 3 smooth rows');
}
