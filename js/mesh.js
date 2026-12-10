/* LithoChroma – generates closed triangle meshes for carrier and bands, and indexes them for the 3MF.
 *
 * Carrier   = outer shell (bottom, side walls, relief surface) + one cavity for all
 *             color filaments together (union, so that no duplicate inner faces arise)
 * Filaments = cuboid columns per color cell, position per cell from sol.lo / sol.hi
 *
 * Building is done in grid coordinates (x = column, y = image row). When writing,
 * y is mirrored (image row 0 = top) and the triangle winding is swapped in return.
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
   * g: { X, Y, res, F, sol, h, base, tmax }
   *    X,Y = total size in pixels, F = frame width in pixels,
   *    sol = result of CL.solve (image area = X-2F × Y-2F),
   *    base = thickness of the base (mm)
   * Returns: { carrier, bands: [...] } each a Float32Array (9 values per triangle, mm)
   */
  CL.buildMeshes = function (g) {
    const X = g.X, Y = g.Y, F = g.F, sol = g.sol, h = g.h;
    const iw = sol.w, ih = sol.h;
    const Lz = sol.zoneLayers, zFlat = g.base + Lz * h, frameH = zFlat + g.tmax;

    // --- White: outer shell ---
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
    // Border as a closed loop, counterclockwise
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

    // --- Color filaments ---
    const bxN = sol.bx, byN = sol.by, m = sol.m, cells = bxN * byN, z0 = g.base;
    const xs = [], ys = [];
    for (let i = 0; i <= bxN; i++) xs.push(F + Math.min(i * m, iw));
    for (let j = 0; j <= byN; j++) ys.push(F + Math.min(j * m, ih));

    /** Mesh of a body from occupancy occ[cell * Lz + layer] (0/1). */
    const body = function (occ) {
      const buf = new Buf(g.res, Y);
      const get = function (bi, bj, k) {
        return (bi < 0 || bj < 0 || bi >= bxN || bj >= byN || k < 0 || k >= Lz) ? 0 : occ[(bj * bxN + bi) * Lz + k];
      };
      const trans = function (bi, bj, k) { return get(bi, bj, k - 1) !== get(bi, bj, k); };
      // Height levels at a grid corner: transitions of all four adjacent cells
      const levels = function (ci, cj, lo, hi) {
        const v = [lo];
        for (let k = lo + 1; k < hi; k++) {
          if (trans(ci - 1, cj - 1, k) || trans(ci, cj - 1, k) || trans(ci - 1, cj, k) || trans(ci, cj, k)) v.push(k);
        }
        v.push(hi);
        return v;
      };
      // Wall from corner A to corner B (cell lies to the left of the direction of travel)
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
      // Side face toward the neighboring cell: wherever the cell is occupied and the neighbor is not
      const side = function (bi, bj, ni, nj, ai, aj, ci, cj) {
        let s = -1;
        for (let k = 0; k <= Lz; k++) {
          const open = k < Lz && get(bi, bj, k) && !get(ni, nj, k);
          if (open && s < 0) s = k;
          else if (!open && s >= 0) { wall(ai, aj, ci, cj, s, k); s = -1; }
        }
      };
      for (let bj = 0; bj < byN; bj++) for (let bi = 0; bi < bxN; bi++) {
        const x0 = xs[bi], x1 = xs[bi + 1], y0 = ys[bj], y1 = ys[bj + 1];
        let any = false;
        for (let k = 0; k <= Lz; k++) {
          const below = get(bi, bj, k - 1), above = get(bi, bj, k), z = z0 + k * h;
          if (above) any = true;
          if (!below && above) { buf.tri(x0, y0, z, x0, y1, z, x1, y1, z); buf.tri(x0, y0, z, x1, y1, z, x1, y0, z); }
          else if (below && !above) { buf.tri(x0, y0, z, x1, y0, z, x1, y1, z); buf.tri(x0, y0, z, x1, y1, z, x0, y1, z); }
        }
        if (!any) continue;
        side(bi, bj, bi, bj - 1, bi, bj, bi + 1, bj);
        side(bi, bj, bi + 1, bj, bi + 1, bj, bi + 1, bj + 1);
        side(bi, bj, bi, bj + 1, bi + 1, bj + 1, bi, bj + 1);
        side(bi, bj, bi - 1, bj, bi, bj + 1, bi, bj);
      }
      return buf;
    };

    const out = { carrier: null, bands: [] };
    const union = new Uint8Array(cells * Lz);
    sol.counts.forEach(function (_, f) {
      const occ = new Uint8Array(cells * Lz), lo = sol.lo[f], hi = sol.hi[f];
      for (let c = 0; c < cells; c++) for (let k = lo[c]; k < hi[c]; k++) { occ[c * Lz + k] = 1; union[c * Lz + k] = 1; }
      out.bands.push(body(occ).done());
    });
    white.appendReversed(body(union));
    out.carrier = white.done();
    return out;
  };

  /**
   * Indexed mesh from a triangle soup: identical points (to 1 µm) become one vertex, degenerate
   * triangles are dropped.
   *
   * Where two blocks of a body touch only along an edge, that edge would belong to four faces. Slicers
   * report that as non-manifold edges and flipped faces. Such vertices are therefore split: same
   * position, own index, so that every edge has exactly two faces. The shape does not change.
   *
   * Returns { pos: number[] (3 per vertex), tri: Int32Array (3 per triangle), split, unresolved }.
   */
  CL.indexMesh = function (t) {
    const ids = new Map(), pos = [];
    const vid = function (q) {
      const key = (Math.round(t[q] * 1000) * 524288 + Math.round(t[q + 1] * 1000)) * 16384 + Math.round(t[q + 2] * 1000);
      let id = ids.get(key);
      if (id === undefined) { id = ids.size; ids.set(key, id); pos.push(t[q], t[q + 1], t[q + 2]); }
      return id;
    };
    let tri = new Int32Array(t.length / 3), nt = 0;
    for (let q = 0; q < t.length; q += 9) {
      const a = vid(q), b = vid(q + 3), c = vid(q + 6);
      if (a === b || b === c || a === c) continue;
      tri[nt * 3] = a; tri[nt * 3 + 1] = b; tri[nt * 3 + 2] = c; nt++;
    }
    tri = tri.subarray(0, nt * 3);
    const nv = pos.length / 3;

    // Edges with more than two faces, as lo * nv + hi
    const keys = new Float64Array(nt * 3);
    for (let i = 0; i < nt * 3; i += 3) for (let e = 0; e < 3; e++) {
      const a = tri[i + e], b = tri[i + (e + 1) % 3];
      keys[i + e] = a < b ? a * nv + b : b * nv + a;
    }
    keys.sort();
    const bad = [];
    for (let i = 0; i < keys.length;) {
      let j = i + 1;
      while (j < keys.length && keys[j] === keys[i]) j++;
      if (j - i > 2) bad.push(keys[i]);
      i = j;
    }
    if (!bad.length) return { pos: pos, tri: tri, split: 0, unresolved: 0 };

    // The faces around every vertex of such an edge
    const fans = new Map();
    bad.forEach(function (k) { fans.set(Math.floor(k / nv), []); fans.set(k % nv, []); });
    for (let f = 0; f < nt; f++) for (let c = 0; c < 3; c++) {
      const l = fans.get(tri[f * 3 + c]);
      if (l) l.push(f);
    }

    /**
     * Which faces around the edge lo–hi belong together. Sorted by angle around the edge, material and
     * air alternate; a face either pairs with its neighbor across the material (two separate blocks) or
     * across the air (one block with a pinched gap). Returns Map face → partner, or null if the faces
     * do not alternate in direction.
     */
    const pairEdge = function (lo, hi, faces, acrossAir) {
      const ux = pos[lo * 3], uy = pos[lo * 3 + 1], uz = pos[lo * 3 + 2];
      let dx = pos[hi * 3] - ux, dy = pos[hi * 3 + 1] - uy, dz = pos[hi * 3 + 2] - uz;
      const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
      const rec = faces.map(function (f) {
        const a = tri[f * 3], b = tri[f * 3 + 1], c = tri[f * 3 + 2];
        const w = a !== lo && a !== hi ? a : b !== lo && b !== hi ? b : c;
        const fwd = (a === lo && b === hi) || (b === lo && c === hi) || (c === lo && a === hi);
        let px = pos[w * 3] - ux, py = pos[w * 3 + 1] - uy, pz = pos[w * 3 + 2] - uz;
        const along = px * dx + py * dy + pz * dz;
        px -= along * dx; py -= along * dy; pz -= along * dz;
        return { f: f, fwd: fwd, p: [px, py, pz], ang: 0 };
      });
      const p0 = rec[0].p, l0 = Math.hypot(p0[0], p0[1], p0[2]);
      const e1 = [p0[0] / l0, p0[1] / l0, p0[2] / l0];
      const e2 = [dy * e1[2] - dz * e1[1], dz * e1[0] - dx * e1[2], dx * e1[1] - dy * e1[0]];
      rec.forEach(function (r) {
        r.ang = Math.atan2(r.p[0] * e2[0] + r.p[1] * e2[1] + r.p[2] * e2[2], r.p[0] * e1[0] + r.p[1] * e1[1] + r.p[2] * e1[2]);
      });
      rec.sort(function (a, b) { return a.ang - b.ang; });
      const n = rec.length, out = new Map();
      if (n % 2) return null;
      for (let i = 0; i < n; i++) if (rec[i].fwd === rec[(i + 1) % n].fwd) return null;
      // A face running lo → hi has its material on the side of decreasing angle
      for (let i = 0; i < n; i++) if (rec[i].fwd) {
        const j = (i + (acrossAir ? 1 : n - 1)) % n;
        out.set(rec[i].f, rec[j].f); out.set(rec[j].f, rec[i].f);
      }
      return out;
    };

    /** Groups the faces around each vertex into fans that hang together; returns them and the open edges. */
    const acrossAir = new Set();
    const resolve = function () {
      const pairs = new Map(), cls = new Map();
      fans.forEach(function (faces, u) {
        const by = new Map(), parent = new Map();
        faces.forEach(function (f) {
          parent.set(f, f);
          for (let c = 0; c < 3; c++) {
            const y = tri[f * 3 + c];
            if (y === u) continue;
            const l = by.get(y);
            if (l) l.push(f); else by.set(y, [f]);
          }
        });
        const find = function (f) { while (parent.get(f) !== f) f = parent.get(f); return f; };
        const union = function (a, b) { a = find(a); b = find(b); if (a !== b) parent.set(b, a); };
        by.forEach(function (fs, y) {
          if (fs.length === 2) { union(fs[0], fs[1]); return; }
          if (fs.length < 2) return;
          const lo = Math.min(u, y), hi = Math.max(u, y), key = lo * nv + hi;
          let m = pairs.get(key);
          if (m === undefined) { m = pairEdge(lo, hi, fs, acrossAir.has(key)); pairs.set(key, m); }
          if (m) m.forEach(function (b, a) { union(a, b); });
          else for (let i = 1; i < fs.length; i++) union(fs[0], fs[i]);
        });
        const of = new Map();
        faces.forEach(function (f) { of.set(f, find(f)); });
        cls.set(u, of);
      });
      // An edge is settled once its pairs of faces no longer use the same two vertices
      const open = [];
      bad.forEach(function (key) {
        const m = pairs.get(key), lo = Math.floor(key / nv), hi = key % nv;
        if (!m) { open.push(key); return; }
        const seen = new Set();
        m.forEach(function (b, a) { seen.add(cls.get(lo).get(a) + '|' + cls.get(hi).get(a)); });
        if (seen.size * 2 !== m.size) open.push(key);
      });
      return { cls: cls, open: open };
    };
    // Start with separate blocks; where that leaves an edge open, pair across the air instead
    let best = resolve();
    for (let pass = 0; pass < 6 && best.open.length; pass++) {
      best.open.forEach(function (key) { if (acrossAir.has(key)) acrossAir.delete(key); else acrossAir.add(key); });
      const next = resolve();
      if (next.open.length >= best.open.length) break;
      best = next;
    }

    // Every further fan at a vertex gets its own copy of that vertex
    let split = 0;
    best.cls.forEach(function (of, u) {
      const copy = new Map();
      of.forEach(function (root, f) {
        let id = copy.get(root);
        if (id === undefined) {
          if (copy.size === 0) id = u;
          else { id = pos.length / 3; pos.push(pos[u * 3], pos[u * 3 + 1], pos[u * 3 + 2]); split++; }
          copy.set(root, id);
        }
        if (id !== u) for (let c = 0; c < 3; c++) if (tri[f * 3 + c] === u) tri[f * 3 + c] = id;
      });
    });
    return { pos: pos, tri: tri, split: split, unresolved: best.open.length };
  };

  /** Triangles of a simple polygon given counterclockwise ([[x, y], ...]), as indices (ear clipping). */
  function earClip(P) {
    const idx = P.map(function (_, i) { return i; }), out = [];
    const cross = function (a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); };
    let guard = 0;
    while (idx.length > 3 && guard++ < 10000) {
      const n = idx.length;
      let cut = -1;
      for (let i = 0; i < n && cut < 0; i++) {
        const a = P[idx[(i + n - 1) % n]], b = P[idx[i]], c = P[idx[(i + 1) % n]];
        if (cross(a, b, c) <= 1e-9) continue; // a reflex corner is no ear
        let free = true;
        for (let k = 0; k < n && free; k++) {
          const p = P[idx[k]];
          if (p === a || p === b || p === c) continue;
          if (cross(a, b, p) >= -1e-9 && cross(b, c, p) >= -1e-9 && cross(c, a, p) >= -1e-9) free = false;
        }
        if (free) cut = i;
      }
      if (cut < 0) break;
      out.push(idx[(cut + n - 1) % n], idx[cut], idx[(cut + 1) % n]);
      idx.splice(cut, 1);
    }
    if (idx.length === 3) out.push(idx[0], idx[1], idx[2]);
    return out;
  }

  /**
   * A stand for the finished print: a foot with a slot along its whole length that the print is put into
   * upright. Printed as it lies: the slot opens upward and its mouth widens a little, the outer sides slope
   * down to a low edge, so nothing overhangs and no supports are needed.
   * o: { thick: total thickness of the print, width, height: its size, frame: width of its frame,
   *      gap: play in the slot, both sides together } (all mm)
   * The slot is 3 mm deeper than the frame is wide (5 to 12 mm): only the frame has the full thickness, so it
   * is the frame the slot holds, at the bottom and at both ends; what is deeper than the frame hides picture.
   * Returns { tris: Float32Array (9 values per triangle, mm), len, depth, high, slot, slotDepth, volume }.
   */
  CL.stand = function (o) {
    const r2 = function (x) { return Math.round(x * 100) / 100; }, lim = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
    const num = function (x, d) { x = parseFloat(x); return isFinite(x) ? x : d; };
    const slot = r2(lim(num(o.thick, 2), 0.6, 20) + lim(num(o.gap, 0.3), 0, 2));
    const slotDepth = r2(lim(num(o.frame, 2) + 3, 5, 12));
    const FLOOR = 2, CH = 0.6, WALL = 4, EDGE = 3; // under the slot, chamfer at its mouth, flat top beside it, height of the outer edge
    const high = FLOOR + slotDepth;
    const len = r2(lim(num(o.width, 100) * 0.6, 30, 150));
    const depth = r2(Math.max(lim(num(o.height, 70) * 0.4, 30, 90), slot + 2 * (CH + WALL) + 10));
    const y1 = r2((depth - slot) / 2), y2 = r2(y1 + slot);
    // cross-section in y (depth) and z (height), counterclockwise
    const P = [[0, 0], [depth, 0], [depth, EDGE], [y2 + CH + WALL, high], [y2 + CH, high], [y2, high - CH], [y2, FLOOR],
      [y1, FLOOR], [y1, high - CH], [y1 - CH, high], [y1 - CH - WALL, high], [0, EDGE]];
    const cap = earClip(P), tris = new Float32Array((cap.length / 3 * 2 + P.length * 2) * 9);
    let n = 0, area = 0;
    const put = function (x, p) { tris[n++] = x; tris[n++] = p[0]; tris[n++] = p[1]; };
    for (let i = 0; i < cap.length; i += 3) {
      const a = P[cap[i]], b = P[cap[i + 1]], c = P[cap[i + 2]];
      put(len, a); put(len, b); put(len, c); // the end at x = len faces +x
      put(0, a); put(0, c); put(0, b);       // the end at x = 0 faces -x
    }
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      put(0, a); put(0, b); put(len, b);
      put(0, a); put(len, b); put(len, a);
      area += (a[0] * b[1] - b[0] * a[1]) / 2;
    }
    return { tris: tris, len: len, depth: depth, high: r2(high), slot: slot, slotDepth: slotDepth, volume: area * len };
  };

  /** Binary STL from a Float32Array (9 values per triangle). */
  CL.stl = function (tris) {
    const n = tris.length / 9, buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf);
    const head = 'LithoChroma';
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
