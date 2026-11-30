// Erzeugt eine kleine Test-3MF ohne Browser:  node tests/make3mf.js [ziel.3mf]
'use strict';
const path = require('path'), fs = require('fs'), zlib = require('zlib');
['color', 'solver', 'mesh', 'zip', 'threemf'].forEach(f => require(path.join('..', 'js', f + '.js')));
const CL = globalThis.CL;

const fils = [
  { name: 'Weiß', hex: '#ffffff', td: 4 }, { name: 'Cyan', hex: '#0086d6', td: 7.2, n: 5 },
  { name: 'Magenta', hex: '#ec008c', td: 3.9, n: 5 }, { name: 'Gelb', hex: '#f4ee2a', td: 6.2, n: 5 },
  { name: 'Schwarz', hex: '#000000', td: 0.6, n: 3, key: true },
];
const w = 112, h = 72, data = new Float32Array(w * h * 3);
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
  const q = (j * w + i) * 3, v = 1 - j / h;
  data[q] = v * (0.5 + 0.5 * Math.cos(i / w * 6.28));
  data[q + 1] = v * (0.5 + 0.5 * Math.cos(i / w * 6.28 + 2.09));
  data[q + 2] = v * (0.5 + 0.5 * Math.cos(i / w * 6.28 + 4.19));
}
const bands = fils.slice(1);
const sol = CL.solve({ w, h, data }, { carrier: fils[0], bands, tau: 0.01, k: 3, h: 0.1, tmin: 0.2, tmax: 2.4, m: 3, dither: true });
const F = 4, m = CL.buildMeshes({ X: w + 2 * F, Y: h + 2 * F, res: 0.25, F, sol, bandN: bands.map(b => b.n), h: 0.1, base: 0.2, tmax: 2.4 });
const parts = [{ name: fils[0].name, hex: fils[0].hex, tris: m.carrier }]
  .concat(bands.map((b, i) => ({ name: b.name, hex: b.hex, tris: m.bands[i] }))).filter(p => p.tris.length);
const files = CL.files3mf(CL.model3mf(parts, 'crydlitho_test'), CL.config3mf(parts, 'crydlitho_test'));
files.forEach(f => { f.comp = new Uint8Array(zlib.deflateRawSync(f.data)); });
const out = process.argv[2] || path.join(__dirname, 'test.3mf');
fs.writeFileSync(out, Buffer.concat(CL.zipParts(files).map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength))));
console.log(out + ': ' + parts.map(p => p.name + ' ' + p.tris.length / 9).join(', '));
