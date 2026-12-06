// Creates a small test 3MF without a browser:  node tests/make3mf.js [target.3mf]
'use strict';
const path = require('path'), fs = require('fs'), zlib = require('zlib');
['color', 'solver', 'mesh', 'zip', 'threemf'].forEach(f => require(path.join('..', 'js', f + '.js')));
const CL = globalThis.CL;

const fils = [
  { name: 'White', hex: '#ffffff', td: 4 }, { name: 'Cyan', hex: '#0086d6', td: 7.2, n: 5 },
  { name: 'Magenta', hex: '#ec008c', td: 3.9, n: 5 }, { name: 'Yellow', hex: '#f4ee2a', td: 6.2, n: 5 },
  { name: 'Black', hex: '#000000', td: 0.6, n: 5 },
];
const w = 112, h = 72, data = new Float32Array(w * h * 3);
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
  const q = (j * w + i) * 3, v = 1 - j / h;
  data[q] = v * (0.5 + 0.5 * Math.cos(i / w * 6.28));
  data[q + 1] = v * (0.5 + 0.5 * Math.cos(i / w * 6.28 + 2.09));
  data[q + 2] = v * (0.5 + 0.5 * Math.cos(i / w * 6.28 + 4.19));
}
const bands = fils.slice(1);
const sol = CL.solve({ w, h, data }, { carrier: fils[0], bands, zone: 5, tau: 0.01, k: 3, h: 0.1, tmin: 0.2, tmax: 1.6, m: 3 });
const F = 4, m = CL.buildMeshes({ X: w + 2 * F, Y: h + 2 * F, res: 0.25, F, sol, h: 0.1, base: 0.2, tmax: 1.6 });
const parts = [{ name: fils[0].name, hex: fils[0].hex, tris: m.carrier }]
  .concat(bands.map((b, i) => ({ name: b.name, hex: b.hex, tris: m.bands[i] }))).filter(p => p.tris.length);
const files = CL.files3mf(CL.model3mf(parts, 'lithochroma_test'), CL.config3mf(parts, 'lithochroma_test', { layer_height: 0.1, sparse_infill_density: '100%', wall_loops: 1, internal_solid_infill_pattern: 'monotonic', top_surface_pattern: 'monotonic', bottom_surface_pattern: 'monotonic', flush_into_infill: 0, flush_into_objects: 0, ironing_type: 'no ironing', detect_thin_wall: 1, brim_type: 'no_brim' }));
files.forEach(f => { f.comp = new Uint8Array(zlib.deflateRawSync(f.data)); });
const out = process.argv[2] || path.join(__dirname, 'test.3mf');
fs.writeFileSync(out, Buffer.concat(CL.zipParts(files).map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength))));
console.log(out + ': ' + parts.map(p => p.name + ' ' + p.tris.length / 9).join(', '));
