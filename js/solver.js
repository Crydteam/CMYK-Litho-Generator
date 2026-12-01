/* CrydLitho – computes the layer count of each filament per color cell and the
 * thickness of the relief per pixel.
 *
 * Structure of the print (from bottom to top):
 *   base | color zone | relief
 * Base, relief and fill consist of the carrier filament (brightest key filament).
 *
 * Two kinds of color zone:
 *   shared (zone > 0): all filaments share `zone` layers. Per color cell they lie
 *     directly on top of each other, together at most `zone` layers, carrier above.
 *   separate (zone = 0): each filament has its own band with n layers.
 */
(function crydSolver(root) {
  'use strict';
  const CL = (root.CL = root.CL || {});
  (CL.SOURCES = CL.SOURCES || {}).solver = crydSolver;
  const LR = CL.LUM[0], LG = CL.LUM[1], LB = CL.LUM[2];

  /** All allowed layer combinations and their color relative to the pure carrier stack. */
  function candidates(p) {
    const aW = CL.absorb(p.carrier.hex, p.carrier.td, p.tau, p.k);
    const nb = p.bands.length;
    const aF = p.bands.map(function (f) { return CL.absorb(f.hex, f.td, p.tau, p.k); });
    const zone = p.zone > 0 ? Math.round(p.zone) : 0;
    const radix = p.bands.map(function (b) { return (zone ? Math.min(b.n, zone) : b.n) + 1; });
    let total = 1;
    radix.forEach(function (r) { total *= r; });
    const d = new Uint8Array(nb), list = [];
    for (let k = 0; k < total; k++) {
      let r = k, sum = 0;
      for (let b = nb - 1; b >= 0; b--) { d[b] = r % radix[b]; r = (r / radix[b]) | 0; sum += d[b]; }
      if (zone && sum > zone) continue;
      for (let b = 0; b < nb; b++) list.push(d[b]);
    }
    const nc = list.length / nb, digits = Uint8Array.from(list);
    const cand = new Float32Array(nc * 3), candY = new Float32Array(nc);
    // candKey: darkening by the key filaments alone, as log(brightness without them / brightness with them)
    const candKey = new Float32Array(nc), isKey = p.bands.map(function (b) { return !!b.key; });
    let neutralMin = 1; // darkest approximately neutral combination
    for (let k = 0; k < nc; k++) {
      let s0 = 0, s1 = 0, s2 = 0, c0 = 0, c1 = 0, c2 = 0, keyed = false;
      for (let b = 0; b < nb; b++) {
        const n = digits[k * nb + b];
        s0 += n * (aF[b][0] - aW[0]); s1 += n * (aF[b][1] - aW[1]); s2 += n * (aF[b][2] - aW[2]);
        if (isKey[b]) { if (n) keyed = true; } else { c0 += n * (aF[b][0] - aW[0]); c1 += n * (aF[b][1] - aW[1]); c2 += n * (aF[b][2] - aW[2]); }
      }
      const r = Math.exp(-p.h * s0), g = Math.exp(-p.h * s1), bl = Math.exp(-p.h * s2);
      cand[k * 3] = r; cand[k * 3 + 1] = g; cand[k * 3 + 2] = bl;
      candY[k] = LR * r + LG * g + LB * bl;
      if (keyed) candKey[k] = Math.log((LR * Math.exp(-p.h * c0) + LG * Math.exp(-p.h * c1) + LB * Math.exp(-p.h * c2)) / candY[k]);
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl);
      const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl);
      const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
      const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
      const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
      if (A * A + B * B < 0.03 * 0.03 && candY[k] < neutralMin) neutralMin = candY[k];
    }
    // The color zone may at most quadruple the tonal range. Very dense filaments
    // (tiny TD) would otherwise stretch the whole image to a range that only they reach.
    neutralMin = Math.max(neutralMin, 0.25);
    return { aW: aW, nb: nb, nc: nc, digits: digits, cand: cand, candY: candY, candKey: candKey, hasKey: isKey.indexOf(true) >= 0, neutralMin: neutralMin, zone: zone };
  }

  /** How much the color zone alone can darken neutrally (1 = not at all). */
  CL.neutralMin = function (p) { return candidates(p).neutralMin; };

  /**
   * img: { w, h, data: Float32Array(w*h*3) }  linear RGB 0..1
   * p:   { carrier:{hex,td}, bands:[{hex,td,n}], zone, tau, k, h, tmin, tmax, m, dither, soft }
   *      h = layer height, tmin/tmax = relief thickness above the color zone (mm),
   *      m = edge length of a color cell in pixels, n = max. layers of the filament,
   *      soft = smoothing radius of the brightness compensation in cells (default 3, 0 = off)
   */
  CL.solve = function (img, p) {
    const w = img.w, H = img.h, data = img.data;
    const C = candidates(p), aW = C.aW, nb = C.nb, nc = C.nc, cand = C.cand, candY = C.candY, digits = C.digits;
    const aWY = LR * aW[0] + LG * aW[1] + LB * aW[2];
    const invA = aWY > 1e-9 ? 1 / aWY : 0;
    const E = Math.max(0, p.tmax - p.tmin);
    // darkest reachable neutral relative to the brightest: thickest relief + darkest neutral color zone
    const K = Math.exp(-aWY * E) * C.neutralMin;

    // Target values: compress the tonal range to what is printable, then average per color cell
    const mB = Math.max(1, p.m | 0);
    const bx = Math.ceil(w / mB), by = Math.ceil(H / mB);
    const tgt = new Float32Array(bx * by * 3), cnt = new Uint32Array(bx * by);
    const pixY = new Float32Array(w * H);
    for (let j = 0; j < H; j++) {
      const bj = (j / mB) | 0;
      for (let i = 0; i < w; i++) {
        const q = (j * w + i) * 3, b = bj * bx + ((i / mB) | 0);
        const r = K + (1 - K) * data[q], g = K + (1 - K) * data[q + 1], bl = K + (1 - K) * data[q + 2];
        tgt[b * 3] += r; tgt[b * 3 + 1] += g; tgt[b * 3 + 2] += bl; cnt[b]++;
        pixY[j * w + i] = LR * r + LG * g + LB * bl;
      }
    }
    for (let b = 0; b < bx * by; b++) {
      const inv = 1 / Math.max(1, cnt[b]);
      tgt[b * 3] *= inv; tgt[b * 3 + 1] *= inv; tgt[b * 3 + 2] *= inv;
    }

    const choice = new Uint32Array(bx * by);
    const err = new Float32Array(bx * by * 3);
    const cb = Math.cbrt;
    const clamp = function (v) { return v > 0.25 ? 0.25 : v < -0.25 ? -0.25 : v; };
    // Nearest combination to a target color. ref >= 0: density (log candY) of the neighboring cells; combinations
    // with a different density cost extra, because the relief only compensates the smoothed brightness of the zone
    // and single denser or thinner cells would otherwise remain as bright or dark dots.
    let pr = 0, pg = 0, pb = 0, bestD = 0;
    // Carrier color-neutral (all channels attenuated equally)? Then the fast path in nearest() applies.
    // p.exact forces the general path (for the comparison test).
    const neutral = !p.exact && Math.abs(aW[0] - aW[1]) <= 1e-6 * aWY && Math.abs(aW[0] - aW[2]) <= 1e-6 * aWY;
    const sMin = Math.exp(-aWY * E), candLab = new Float64Array(nc * 3), pre = new Float64Array(nc);
    const nearest = function (tr, tg, tb, ref) {
      const Yt = LR * tr + LG * tg + LB * tb;
      let l = cb(0.4122214708 * tr + 0.5363325363 * tg + 0.0514459929 * tb);
      let m = cb(0.2119034982 * tr + 0.6806995451 * tg + 0.1073969566 * tb);
      let s = cb(0.0883024619 * tr + 0.2817188376 * tg + 0.6299787005 * tb);
      const tL = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
      const tA = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
      const tB = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
      let best = 0, bestCost = Infinity;
      let lim = Infinity;
      if (neutral) {
        // Preselection for a color-neutral carrier: the relief darkens all channels equally, so the color
        // of a combination is only scaled by s. In Oklab that means: times the cube root of s.
        // This saves exp and two of three cube roots per combination. Only the combinations that are
        // practically level with the best one are recomputed exactly below; this way the result stays
        // the same as without preselection, even in case of a tie.
        let min = Infinity;
        for (let k = 0; k < nc; k++) {
          let sc = invA ? Yt / candY[k] : 1;
          if (sc > 1) sc = 1; else if (sc < sMin) sc = sMin;
          const c = cb(sc);
          const dL = c * candLab[k * 3] - tL, dA = c * candLab[k * 3 + 1] - tA, dB = c * candLab[k * 3 + 2] - tB;
          let cost = dL * dL + dA * dA + dB * dB;
          if (hasKey) { const kp = candKey[k] * KEYPREF; cost += kp * kp; }
          if (ref === ref) { const dl = (candLog[k] - ref) * DENSITY; cost += dl * dl; }
          pre[k] = cost;
          if (cost < min) min = cost;
        }
        lim = min + 1e-10;
      }
      for (let k = 0; k < nc; k++) {
        if (pre[k] > lim) continue;
        // Choose the relief thickness so that the brightness is right
        let e = Math.log(candY[k] / Yt) * invA;
        if (!(e > 0)) e = 0; else if (e > E) e = E;
        const r = cand[k * 3] * Math.exp(-aW[0] * e);
        const g = cand[k * 3 + 1] * Math.exp(-aW[1] * e);
        const bl = cand[k * 3 + 2] * Math.exp(-aW[2] * e);
        l = cb(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl);
        m = cb(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl);
        s = cb(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
        const dL = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s - tL;
        const dA = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s - tA;
        const dB = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s - tB;
        const d = dL * dL + dA * dA + dB * dB;
        let cost = d;
        if (hasKey) { const kp = candKey[k] * KEYPREF; cost += kp * kp; }
        if (ref === ref) { const dl = (candLog[k] - ref) * DENSITY; cost += dl * dl; }
        if (cost < bestCost) { bestCost = cost; bestD = d; best = k; pr = r; pg = g; pb = bl; }
      }
      return best;
    };
    // Dithering (Floyd–Steinberg error diffusion across the color cells), with four safeguards against dot patterns:
    //  - Threshold: if the nearest combination already almost hits the cell (DEAD0), nothing is mixed at all.
    //    Otherwise the dithering chases invisible deviations with clearly visible single cells.
    //  - The color error is passed on relative to the brightness, not absolutely: an error from a
    //    bright cell would otherwise completely recolor a dark neighboring cell.
    //  - Nothing is passed on across edges in the image.
    //  - Rows run alternately to the right and to the left, which avoids directional streaks.
    const DEAD0 = 0.005, DEAD1 = 0.012, DENSITY = 0.06, EDGE0 = 0.08, EDGE1 = 0.25;
    // Key filaments (gray, black) darken in large steps, and a neutral tone can be reached in several ways:
    // more key layers with less relief, or the other way round. Without a preference the choice between
    // such equal matches is arbitrary and jumps from cell to cell. KEYPREF prefers the combination that
    // darkens least with key filaments: the relief does the work, key layers only add what it cannot reach.
    // The weight is far below a visible color difference, so it only decides between equal matches.
    const KEYPREF = 0.002, candKey = C.candKey, hasKey = C.hasKey;
    const candLog = new Float32Array(nc);
    for (let k = 0; k < nc; k++) candLog[k] = Math.log(candY[k]);
    for (let k = 0; k < nc; k++) {
      const r = cand[k * 3], g = cand[k * 3 + 1], bl = cand[k * 3 + 2];
      const l = cb(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl);
      const m = cb(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl);
      const s = cb(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
      candLab[k * 3] = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
      candLab[k * 3 + 1] = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
      candLab[k * 3 + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    }
    for (let bj = 0; bj < by; bj++) {
      const dir = p.dither && (bj & 1) ? -1 : 1;
      for (let step = 0; step < bx; step++) {
        const bi = dir > 0 ? step : bx - 1 - step, b = bj * bx + bi;
        const r0 = Math.max(1e-4, tgt[b * 3]), g0 = Math.max(1e-4, tgt[b * 3 + 1]), b0 = Math.max(1e-4, tgt[b * 3 + 2]);
        let best = nearest(r0, g0, b0, NaN);
        if (p.dither) {
          const gate = Math.min(1, Math.max(0, (Math.sqrt(bestD) - DEAD0) / (DEAD1 - DEAD0)));
          if (gate > 0) {
            const Y0 = LR * r0 + LG * g0 + LB * b0;
            const tr = Math.max(1e-4, r0 + gate * err[b * 3] * Y0);
            const tg = Math.max(1e-4, g0 + gate * err[b * 3 + 1] * Y0);
            const tb = Math.max(1e-4, b0 + gate * err[b * 3 + 2] * Y0);
            // Density of the neighbors already chosen (previous cell of the row, cell above)
            let ref = 0, nref = 0;
            if (step > 0) { ref += candLog[choice[b - dir]]; nref++; }
            if (bj > 0) { ref += candLog[choice[b - bx]]; nref++; }
            best = nearest(tr, tg, tb, nref ? ref / nref : NaN);
            // pass on only the color error – the relief handles the brightness per pixel
            let er = tr - pr, eg = tg - pg, eb = tb - pb;
            const eY = LR * er + LG * eg + LB * eb;
            er = clamp((er - eY) / Y0) * gate; eg = clamp((eg - eY) / Y0) * gate; eb = clamp((eb - eY) / Y0) * gate;
            const spread = function (x, y, f) {
              if (x < 0 || x >= bx || y >= by) return;
              const o = (y * bx + x) * 3;
              const Y1 = Math.max(1e-4, LR * tgt[o] + LG * tgt[o + 1] + LB * tgt[o + 2]);
              // Similarity of the two target colors: hue (brightness-adjusted) and brightness
              const d = Math.max(Math.abs(tgt[o] / Y1 - r0 / Y0), Math.abs(tgt[o + 1] / Y1 - g0 / Y0), Math.abs(tgt[o + 2] / Y1 - b0 / Y0)) + 0.3 * Math.abs(Math.log(Y1 / Y0));
              const k = d <= EDGE0 ? 1 : d >= EDGE1 ? 0 : (EDGE1 - d) / (EDGE1 - EDGE0);
              if (k <= 0) return;
              err[o] += er * f * k; err[o + 1] += eg * f * k; err[o + 2] += eb * f * k;
            };
            spread(bi + dir, bj, 7 / 16); spread(bi - dir, bj + 1, 3 / 16);
            spread(bi, bj + 1, 5 / 16); spread(bi + dir, bj + 1, 1 / 16);
          }
        }
        choice[b] = best;
      }
    }

    // Without dithering: match single outlier cells to their neighbors. Every deviating
    // cell otherwise creates a bump in the relief, because the relief compensates its brightness.
    if (!p.dither) {
      const src = choice.slice();
      for (let bj = 0; bj < by; bj++) for (let bi = 0; bi < bx; bi++) {
        const c = bj * bx + bi, me = src[c], nb4 = [];
        if (bi > 0) nb4.push(src[c - 1]);
        if (bi < bx - 1) nb4.push(src[c + 1]);
        if (bj > 0) nb4.push(src[c - bx]);
        if (bj < by - 1) nb4.push(src[c + bx]);
        if (nb4.indexOf(me) >= 0) continue;
        let bestN = me, bestC = 1;
        for (let a = 0; a < nb4.length; a++) {
          let n = 0;
          for (let q = 0; q < nb4.length; q++) if (nb4[q] === nb4[a]) n++;
          if (n > bestC) { bestC = n; bestN = nb4[a]; }
        }
        choice[c] = bestN;
      }
    }

    // Layer count and position (from/to, in layers from the bottom edge of the color zone) per filament and cell
    const counts = [], lo = [], hi = [];
    let zoneLayers = C.zone, offset = 0;
    for (let b = 0; b < nb; b++) { counts.push(new Uint8Array(bx * by)); lo.push(new Uint8Array(bx * by)); hi.push(new Uint8Array(bx * by)); }
    if (!C.zone) { zoneLayers = 0; p.bands.forEach(function (b) { zoneLayers += b.n; }); }
    for (let b = 0; b < nb; b++) {
      for (let c = 0; c < bx * by; c++) {
        const n = digits[choice[c] * nb + b];
        const start = C.zone ? (b ? hi[b - 1][c] : 0) : offset;
        counts[b][c] = n; lo[b][c] = start; hi[b][c] = start + n;
      }
      offset += p.bands[b].n;
    }

    // Brightness of the color zone per cell, softly smoothed (mean over ±soft cells, twice).
    // The relief compensates only this smoothed brightness. Otherwise every boundary
    // between two color combinations would press into the relief as a step in the cell grid.
    const soft = p.soft >= 0 ? Math.round(p.soft) : 3;
    let zoneY = new Float32Array(bx * by);
    // Only the part caused by the color filaments is smoothed. Key layers darken far more per layer; if their
    // steps were smoothed away too, the relief would miss them and the cells would stand out bright or dark.
    for (let c = 0; c < bx * by; c++) zoneY[c] = Math.log(candY[choice[c]]) + candKey[choice[c]];
    for (let pass = 0; pass < 2 && soft > 0; pass++) {
      const tmp = new Float32Array(bx * by), out = new Float32Array(bx * by);
      for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++) {
        let s = 0, n = 0;
        for (let d = -soft; d <= soft; d++) { const x = i + d; if (x >= 0 && x < bx) { s += zoneY[j * bx + x]; n++; } }
        tmp[j * bx + i] = s / n;
      }
      for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++) {
        let s = 0, n = 0;
        for (let d = -soft; d <= soft; d++) { const y = j + d; if (y >= 0 && y < by) { s += tmp[y * bx + i]; n++; } }
        out[j * bx + i] = s / n;
      }
      zoneY = out;
    }
    if (hasKey) for (let c = 0; c < bx * by; c++) zoneY[c] -= candKey[choice[c]];

    // Relief and simulation per pixel
    const relief = new Float32Array(w * H), sim = new Float32Array(w * H * 3);
    for (let j = 0; j < H; j++) {
      const bj = (j / mB) | 0;
      for (let i = 0; i < w; i++) {
        const q = j * w + i;
        // The relief above the color zone scatters the light, the edges of the color cells blur.
        // For the preview the color of the zone is therefore interpolated between the cell centers.
        let fx = (i + 0.5) / mB - 0.5, fy = (j + 0.5) / mB - 0.5;
        if (fx < 0) fx = 0; if (fy < 0) fy = 0;
        let x0 = fx | 0, y0 = fy | 0;
        if (x0 > bx - 1) x0 = bx - 1; if (y0 > by - 1) y0 = by - 1;
        const x1 = x0 < bx - 1 ? x0 + 1 : x0, y1 = y0 < by - 1 ? y0 + 1 : y0;
        const tx = Math.min(1, fx - x0), ty = Math.min(1, fy - y0);
        const k00 = choice[y0 * bx + x0] * 3, k10 = choice[y0 * bx + x1] * 3, k01 = choice[y1 * bx + x0] * 3, k11 = choice[y1 * bx + x1] * 3;
        const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
        const cr = cand[k00] * w00 + cand[k10] * w10 + cand[k01] * w01 + cand[k11] * w11;
        const cg = cand[k00 + 1] * w00 + cand[k10 + 1] * w10 + cand[k01 + 1] * w01 + cand[k11 + 1] * w11;
        const cbl = cand[k00 + 2] * w00 + cand[k10 + 2] * w10 + cand[k01 + 2] * w01 + cand[k11 + 2] * w11;
        const zy = zoneY[y0 * bx + x0] * w00 + zoneY[y0 * bx + x1] * w10 + zoneY[y1 * bx + x0] * w01 + zoneY[y1 * bx + x1] * w11;
        let e = (zy - Math.log(Math.max(1e-5, pixY[q]))) * invA;
        if (!(e > 0)) e = 0; else if (e > E) e = E;
        relief[q] = p.tmin + e;
        sim[q * 3] = cr * Math.exp(-aW[0] * e);
        sim[q * 3 + 1] = cg * Math.exp(-aW[1] * e);
        sim[q * 3 + 2] = cbl * Math.exp(-aW[2] * e);
      }
    }
    return {
      w: w, h: H, bx: bx, by: by, m: mB, counts: counts, lo: lo, hi: hi, zoneLayers: zoneLayers,
      relief: relief, sim: sim, contrast: 1 / K,
      frameSim: [Math.exp(-aW[0] * E), Math.exp(-aW[1] * E), Math.exp(-aW[2] * E)],
    };
  };

  /** Filament changes in the color zone: per layer (number of filaments - 1), the carrier is always included. */
  CL.countChanges = function (sol) {
    const Lz = sol.zoneLayers, used = new Uint8Array(Lz * sol.counts.length);
    sol.counts.forEach(function (_, b) {
      const lo = sol.lo[b], hi = sol.hi[b];
      for (let c = 0; c < lo.length; c++) for (let k = lo[c]; k < hi[c]; k++) used[b * Lz + k] = 1;
    });
    let changes = 0, layers = 0, most = 1;
    for (let k = 0; k < Lz; k++) {
      let n = 0;
      for (let b = 0; b < sol.counts.length; b++) n += used[b * Lz + k];
      changes += n; if (n) layers++; if (n + 1 > most) most = n + 1;
    }
    return { changes: changes, layers: layers, most: most };
  };

  /**
   * Color error of a solution against the image: mean Oklab distance between the simulation and the
   * image, compressed to the brightness range 1 : ref. Variants with less range are still measured against
   * this target (so a flat image deviates), variants with more range against their own
   * (more than 1 : ref gains nothing and costs nothing).
   * img: { w, h, data } as for CL.solve, sol: result of CL.solve
   */
  CL.rate = function (img, sol, ref) {
    const data = img.data, n = img.w * img.h, sim = sol.sim, cb = Math.cbrt;
    const K = Math.min(1 / sol.contrast, 1 / (ref || 12));
    let sum = 0;
    for (let q = 0; q < n; q++) {
      const o = q * 3;
      const tr = K + (1 - K) * data[o], tg = K + (1 - K) * data[o + 1], tb = K + (1 - K) * data[o + 2];
      const sr = sim[o] > 0 ? sim[o] : 0, sg = sim[o + 1] > 0 ? sim[o + 1] : 0, sb = sim[o + 2] > 0 ? sim[o + 2] : 0;
      const l = cb(0.4122214708 * tr + 0.5363325363 * tg + 0.0514459929 * tb) - cb(0.4122214708 * sr + 0.5363325363 * sg + 0.0514459929 * sb);
      const m = cb(0.2119034982 * tr + 0.6806995451 * tg + 0.1073969566 * tb) - cb(0.2119034982 * sr + 0.6806995451 * sg + 0.1073969566 * sb);
      const s = cb(0.0883024619 * tr + 0.2817188376 * tg + 0.6299787005 * tb) - cb(0.0883024619 * sr + 0.2817188376 * sg + 0.6299787005 * sb);
      const dL = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
      const dA = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
      const dB = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
      sum += Math.sqrt(dL * dL + dA * dA + dB * dB);
    }
    return sum / n;
  };
})(typeof window !== 'undefined' ? window : globalThis);
