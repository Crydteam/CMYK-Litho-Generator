/* CrydLitho – berechnet pro Farbzelle die Anzahl Cyan/Magenta/Gelb-Schichten
 * und pro Pixel die Dicke des weißen Reliefs.
 *
 * Aufbau des Drucks (von unten nach oben):
 *   weiße Basis | Cyan-Band | Magenta-Band | Gelb-Band | weißes Relief
 * Jedes Farbband ist N Schichten hoch. Pro Farbzelle sind davon n Schichten
 * farbig, der Rest des Bands wird mit Weiß aufgefüllt.
 */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});

  /**
   * img: { w, h, data: Float32Array(w*h*3) }  lineares RGB 0..1
   * p:   { fil:{white,cyan,magenta,yellow:{hex,td}}, tau, k, N, h, tmin, tmax, m, dither }
   *      h = Schichthöhe, tmin/tmax = Reliefdicke über den Farbbändern (mm),
   *      m = Kantenlänge einer Farbzelle in Pixeln
   */
  CL.solve = function (img, p) {
    const w = img.w, H = img.h, data = img.data;
    const aW = CL.absorb(p.fil.white.hex, p.fil.white.td, p.tau, p.k);
    const aF = [p.fil.cyan, p.fil.magenta, p.fil.yellow].map(function (f) {
      return CL.absorb(f.hex, f.td, p.tau, p.k);
    });
    const LR = CL.LUM[0], LG = CL.LUM[1], LB = CL.LUM[2];
    const aWY = LR * aW[0] + LG * aW[1] + LB * aW[2];
    const invA = aWY > 1e-9 ? 1 / aWY : 0;
    const E = Math.max(0, p.tmax - p.tmin);
    // dunkelstes erreichbares Neutral relativ zum hellsten (nur Weiß, dünnste Stelle)
    const K = Math.exp(-aWY * E);

    // Kandidaten: alle Kombinationen (c,m,y) in 0..N, relativ zum reinen Weiß-Stapel
    const N = p.N, n1 = N + 1, nc = n1 * n1 * n1;
    const cand = new Float32Array(nc * 3), candY = new Float32Array(nc);
    for (let c = 0; c <= N; c++) for (let m = 0; m <= N; m++) for (let y = 0; y <= N; y++) {
      const k = (c * n1 + m) * n1 + y;
      for (let ch = 0; ch < 3; ch++) {
        cand[k * 3 + ch] = Math.exp(-p.h * (
          c * (aF[0][ch] - aW[ch]) + m * (aF[1][ch] - aW[ch]) + y * (aF[2][ch] - aW[ch])));
      }
      candY[k] = LR * cand[k * 3] + LG * cand[k * 3 + 1] + LB * cand[k * 3 + 2];
    }

    // Zielwerte: Tonwertumfang auf das Druckbare stauchen, dann pro Farbzelle mitteln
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

    const choice = new Uint16Array(bx * by);
    const err = new Float32Array(bx * by * 3);
    const cb = Math.cbrt;
    for (let bj = 0; bj < by; bj++) for (let bi = 0; bi < bx; bi++) {
      const b = bj * bx + bi;
      const tr = Math.max(1e-4, tgt[b * 3] + err[b * 3]);
      const tg = Math.max(1e-4, tgt[b * 3 + 1] + err[b * 3 + 1]);
      const tb = Math.max(1e-4, tgt[b * 3 + 2] + err[b * 3 + 2]);
      const Yt = LR * tr + LG * tg + LB * tb;
      let l = cb(0.4122214708 * tr + 0.5363325363 * tg + 0.0514459929 * tb);
      let m = cb(0.2119034982 * tr + 0.6806995451 * tg + 0.1073969566 * tb);
      let s = cb(0.0883024619 * tr + 0.2817188376 * tg + 0.6299787005 * tb);
      const tL = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
      const tA = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
      const tB = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
      let best = 0, bestD = Infinity, pr = 0, pg = 0, pb = 0;
      for (let k = 0; k < nc; k++) {
        // Weißdicke so wählen, dass die Helligkeit stimmt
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
        if (d < bestD) { bestD = d; best = k; pr = r; pg = g; pb = bl; }
      }
      choice[b] = best;
      if (p.dither) {
        // nur den Farbfehler weitergeben – die Helligkeit regelt das Relief pro Pixel
        let er = tr - pr, eg = tg - pg, eb = tb - pb;
        const eY = LR * er + LG * eg + LB * eb;
        er = clamp(er - eY); eg = clamp(eg - eY); eb = clamp(eb - eY);
        spread(bi + 1, bj, 7 / 16); spread(bi - 1, bj + 1, 3 / 16);
        spread(bi, bj + 1, 5 / 16); spread(bi + 1, bj + 1, 1 / 16);
        function spread(x, y, f) {
          if (x < 0 || x >= bx || y >= by) return;
          const o = (y * bx + x) * 3;
          err[o] += er * f; err[o + 1] += eg * f; err[o + 2] += eb * f;
        }
      }
    }
    function clamp(v) { return v > 0.2 ? 0.2 : v < -0.2 ? -0.2 : v; }

    const counts = [new Uint8Array(bx * by), new Uint8Array(bx * by), new Uint8Array(bx * by)];
    for (let b = 0; b < bx * by; b++) {
      const k = choice[b];
      counts[0][b] = (k / (n1 * n1)) | 0;
      counts[1][b] = ((k / n1) | 0) % n1;
      counts[2][b] = k % n1;
    }

    // Relief und Simulation pro Pixel
    const relief = new Float32Array(w * H), sim = new Float32Array(w * H * 3);
    for (let j = 0; j < H; j++) {
      const bj = (j / mB) | 0;
      for (let i = 0; i < w; i++) {
        const k = choice[bj * bx + ((i / mB) | 0)], q = j * w + i;
        let e = Math.log(candY[k] / Math.max(1e-5, pixY[q])) * invA;
        if (!(e > 0)) e = 0; else if (e > E) e = E;
        relief[q] = p.tmin + e;
        sim[q * 3] = cand[k * 3] * Math.exp(-aW[0] * e);
        sim[q * 3 + 1] = cand[k * 3 + 1] * Math.exp(-aW[1] * e);
        sim[q * 3 + 2] = cand[k * 3 + 2] * Math.exp(-aW[2] * e);
      }
    }
    return {
      w: w, h: H, bx: bx, by: by, m: mB, counts: counts, relief: relief, sim: sim,
      contrast: 1 / K,
      frameSim: [Math.exp(-aW[0] * E), Math.exp(-aW[1] * E), Math.exp(-aW[2] * E)],
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
