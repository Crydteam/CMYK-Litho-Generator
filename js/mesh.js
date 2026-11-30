/* CrydLitho – erzeugt geschlossene Dreiecksnetze für Träger und Bänder.
 *
 * Träger = Außenhülle (Boden, Seitenwände, Relief-Oberfläche) + Hohlräume für die Bänder
 * Bänder = Quader-Säulen pro Farbzelle innerhalb ihres Bands
 *
 * Gebaut wird in Rasterkoordinaten (x = Spalte, y = Bildzeile). Beim Schreiben
 * wird y gespiegelt (Bildzeile 0 = oben) und dafür die Dreiecksrichtung getauscht.
 */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});

  function Buf(res, Y) { this.a = new Float32Array(1 << 16); this.n = 0; this.res = res; this.Y = Y; }
  Buf.prototype.grow = function (need) {
    if (this.n + need <= this.a.length) return;
    let len = this.a.length;
    while (len < this.n + need) len *= 2;
    const b = new Float32Array(len); b.set(this.a.subarray(0, this.n)); this.a = b;
  };
  Buf.prototype.tri = function (ax, ay, az, bx, by, bz, cx, cy, cz) {
    this.grow(9);
    const a = this.a, n = this.n, r = this.res, Y = this.Y;
    a[n] = ax * r; a[n + 1] = (Y - ay) * r; a[n + 2] = az;
    a[n + 3] = cx * r; a[n + 4] = (Y - cy) * r; a[n + 5] = cz;
    a[n + 6] = bx * r; a[n + 7] = (Y - by) * r; a[n + 8] = bz;
    this.n = n + 9;
  };
  Buf.prototype.appendReversed = function (o) {
    this.grow(o.n);
    const a = this.a, s = o.a;
    for (let i = 0, n = this.n; i < o.n; i += 9, n += 9) {
      a[n] = s[i]; a[n + 1] = s[i + 1]; a[n + 2] = s[i + 2];
      a[n + 3] = s[i + 6]; a[n + 4] = s[i + 7]; a[n + 5] = s[i + 8];
      a[n + 6] = s[i + 3]; a[n + 7] = s[i + 4]; a[n + 8] = s[i + 5];
    }
    this.n += o.n;
  };
  Buf.prototype.done = function () { return this.a.subarray(0, this.n); };

  /**
   * g: { X, Y, res, F, sol, bandN, h, base, tmax }
   *    X,Y = Gesamtgröße in Pixeln, F = Rahmenbreite in Pixeln,
   *    sol = Ergebnis von CL.solve (Bildbereich = X-2F × Y-2F),
   *    bandN = Schichten je Band, base = Dicke der Basis (mm)
   * Rückgabe: { carrier, bands: [...] } je Float32Array (9 Werte pro Dreieck, mm)
   */
  CL.buildMeshes = function (g) {
    const X = g.X, Y = g.Y, F = g.F, sol = g.sol, h = g.h;
    const iw = sol.w, ih = sol.h;
    const bandZ = [];
    let zFlat = g.base;
    g.bandN.forEach(function (n) { bandZ.push(zFlat); zFlat += n * h; });
    const frameH = zFlat + g.tmax;

    // --- Weiß: Außenhülle ---
    const white = new Buf(g.res, Y);
    const pix = new Float32Array(X * Y);
    for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) {
      const ii = i - F, jj = j - F;
      pix[j * X + i] = (ii >= 0 && jj >= 0 && ii < iw && jj < ih) ? zFlat + sol.relief[jj * iw + ii] : frameH;
    }
    const VX = X + 1, vz = new Float32Array(VX * (Y + 1));
    for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) {
      let s = 0, c = 0;
      for (let dj = -1; dj <= 0; dj++) for (let di = -1; di <= 0; di++) {
        const pi = i + di, pj = j + dj;
        if (pi >= 0 && pj >= 0 && pi < X && pj < Y) { s += pix[pj * X + pi]; c++; }
      }
      vz[j * VX + i] = s / c;
    }
    for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) {
      const z00 = vz[j * VX + i], z10 = vz[j * VX + i + 1], z01 = vz[(j + 1) * VX + i], z11 = vz[(j + 1) * VX + i + 1];
      white.tri(i, j, z00, i + 1, j, z10, i + 1, j + 1, z11);
      white.tri(i, j, z00, i + 1, j + 1, z11, i, j + 1, z01);
    }
    // Rand als geschlossene Schleife gegen den Uhrzeigersinn
    const loop = [];
    for (let i = 0; i < X; i++) loop.push(i, 0);
    for (let j = 0; j < Y; j++) loop.push(X, j);
    for (let i = X; i > 0; i--) loop.push(i, Y);
    for (let j = Y; j > 0; j--) loop.push(0, j);
    const cx = X / 2, cy = Y / 2, L = loop.length / 2;
    for (let k = 0; k < L; k++) {
      const ax = loop[k * 2], ay = loop[k * 2 + 1];
      const k2 = (k + 1) % L, bx = loop[k2 * 2], by = loop[k2 * 2 + 1];
      const za = vz[ay * VX + ax], zb = vz[by * VX + bx];
      white.tri(ax, ay, 0, bx, by, 0, bx, by, zb);
      white.tri(ax, ay, 0, bx, by, zb, ax, ay, za);
      white.tri(cx, cy, 0, bx, by, 0, ax, ay, 0);
    }

    // --- Farben ---
    const bxN = sol.bx, byN = sol.by, m = sol.m;
    const xs = [], ys = [];
    for (let i = 0; i <= bxN; i++) xs.push(F + Math.min(i * m, iw));
    for (let j = 0; j <= byN; j++) ys.push(F + Math.min(j * m, ih));
    const out = { carrier: null, bands: [] };
    sol.counts.forEach(function (n, f) {
      const buf = new Buf(g.res, Y), z0 = bandZ[f];
      const at = function (bi, bj) { return (bi < 0 || bj < 0 || bi >= bxN || bj >= byN) ? 0 : n[bj * bxN + bi]; };
      // Höhenstufen an einer Rasterecke: alle vier angrenzenden Zellen
      const levels = function (ci, cj, lo, hi) {
        const v = [lo];
        const c = [at(ci - 1, cj - 1), at(ci, cj - 1), at(ci - 1, cj), at(ci, cj)].sort(function (a, b) { return a - b; });
        for (let q = 0; q < 4; q++) if (c[q] > lo && c[q] < hi && c[q] !== v[v.length - 1]) v.push(c[q]);
        v.push(hi);
        return v;
      };
      // Wand von Ecke A nach Ecke B (Zelle liegt links der Laufrichtung)
      const wall = function (ai, aj, bi, bj, lo, hi) {
        const A = levels(ai, aj, lo, hi), B = levels(bi, bj, lo, hi);
        const ax = xs[ai], ay = ys[aj], bx = xs[bi], by = ys[bj];
        let i = 0, j = 0;
        while (i < A.length - 1 || j < B.length - 1) {
          if (j >= B.length - 1 || (i < A.length - 1 && A[i + 1] <= B[j + 1])) {
            buf.tri(ax, ay, z0 + A[i] * h, bx, by, z0 + B[j] * h, ax, ay, z0 + A[i + 1] * h); i++;
          } else {
            buf.tri(ax, ay, z0 + A[i] * h, bx, by, z0 + B[j] * h, bx, by, z0 + B[j + 1] * h); j++;
          }
        }
      };
      for (let bj = 0; bj < byN; bj++) for (let bi = 0; bi < bxN; bi++) {
        const k = n[bj * bxN + bi];
        if (!k) continue;
        const x0 = xs[bi], x1 = xs[bi + 1], y0 = ys[bj], y1 = ys[bj + 1], zt = z0 + k * h;
        buf.tri(x0, y0, z0, x0, y1, z0, x1, y1, z0); buf.tri(x0, y0, z0, x1, y1, z0, x1, y0, z0);
        buf.tri(x0, y0, zt, x1, y0, zt, x1, y1, zt); buf.tri(x0, y0, zt, x1, y1, zt, x0, y1, zt);
        let o;
        if ((o = at(bi, bj - 1)) < k) wall(bi, bj, bi + 1, bj, o, k);
        if ((o = at(bi + 1, bj)) < k) wall(bi + 1, bj, bi + 1, bj + 1, o, k);
        if ((o = at(bi, bj + 1)) < k) wall(bi + 1, bj + 1, bi, bj + 1, o, k);
        if ((o = at(bi - 1, bj)) < k) wall(bi, bj + 1, bi, bj, o, k);
      }
      white.appendReversed(buf);
      out.bands.push(buf.done());
    });
    out.carrier = white.done();
    return out;
  };

  /** Binäres STL aus Float32Array (9 Werte pro Dreieck). */
  CL.stl = function (tris) {
    const n = tris.length / 9, buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf);
    const head = 'CrydLitho';
    for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i));
    dv.setUint32(80, n, true);
    let o = 84;
    for (let t = 0; t < n; t++) {
      const q = t * 9;
      const ux = tris[q + 3] - tris[q], uy = tris[q + 4] - tris[q + 1], uz = tris[q + 5] - tris[q + 2];
      const vx = tris[q + 6] - tris[q], vy = tris[q + 7] - tris[q + 1], vz = tris[q + 8] - tris[q + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      dv.setFloat32(o, nx / len, true); dv.setFloat32(o + 4, ny / len, true); dv.setFloat32(o + 8, nz / len, true);
      for (let k = 0; k < 9; k++) dv.setFloat32(o + 12 + k * 4, tris[q + k], true);
      o += 50;
    }
    return new Uint8Array(buf);
  };
})(typeof window !== 'undefined' ? window : globalThis);
