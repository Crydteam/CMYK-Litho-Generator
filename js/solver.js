/* LithoChroma – computes the layer count of each filament per color cell and the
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

  /**
   * Compresses a color into the printable brightness range: K is the darkest printable brightness relative
   * to the brightest. The brightness is lifted (Y -> K + (1 - K) * Y) and the colorfulness is kept: in Oklab
   * the lightness moves by as much as a gray of that brightness would, a and b stay. So a dark brown becomes
   * a lighter brown. Two simpler ways both look wrong: adding K to every channel mixes gray into every dark
   * color (the brown turns gray), keeping the channel ratio makes it far more vivid than the original (the
   * brown turns red). A color that would leave the range is scaled back. Writes three values to out at o.
   */
  CL.tone = function (K, r, g, b, out, o) {
    const Y = LR * r + LG * g + LB * b, Yt = K + (1 - K) * Y;
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s + Math.cbrt(Yt) - Math.cbrt(Y);
    const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    const l3 = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3), m3 = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3), s3 = Math.pow(L - 0.0894841775 * A - 1.2914855480 * B, 3);
    let tr = Math.max(0, 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3);
    let tg = Math.max(0, -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3);
    let tb = Math.max(0, -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3);
    // exact brightness, then back into range if a channel overshoots
    const y2 = LR * tr + LG * tg + LB * tb, f = y2 > 1e-9 ? Yt / y2 : 0;
    if (f) { tr *= f; tg *= f; tb *= f; } else { tr = tg = tb = Yt; }
    const mx = tr > tg ? (tr > tb ? tr : tb) : (tg > tb ? tg : tb);
    if (mx > 1) { tr /= mx; tg /= mx; tb /= mx; }
    out[o] = tr; out[o + 1] = tg; out[o + 2] = tb;
  };

  /**
   * Gray scale of a carrier that lets colored light through (white: warm, see CL.WHITE_LIGHT).
   *
   * Such a carrier cannot show a neutral gray by thickness alone: the thicker, the warmer. So a gray is
   * aimed at the carrier's own tone at that brightness: the print then looks like the image in the
   * carrier's light, as a plain white lithophane does, and the eye takes that tone for gray. This only
   * applies to grays; it fades out with the colorfulness of the target (ADAPT_C: Oklab chroma at which
   * half of it is left), real colors are always corrected for what the carrier adds.
   *
   * mixGray (p.grayMix, off by default) tries to do better: less carrier and a little of every color
   * below it, so that the color layers cancel the cast. Per brightness, `reach` is how close to neutral
   * the best combination gets (Oklab chroma, each combination at the relief that gives this brightness);
   * below REACH_OK grays are aimed at as they are in the image, above REACH_OFF they fall back to the
   * carrier's tone. It is off because it stands or falls with how exactly the strengths of cyan, magenta
   * and yellow are known: a test print (eSUN PLA+, 0.08 mm layers, one layer each under 1.1 mm of white)
   * came out purple where the model promised gray. It needs measured strengths before it can be used.
   *
   * Returns a function that shifts a tone-mapped color [r,g,b] at out[o..o+2] in place and keeps its
   * brightness, or null where nothing is to shift (color-neutral carrier, or neutral in reach everywhere).
   * E = relief range in mm, C = candidates(p), eOf = relief for a darkening (see CL.solve).
   */
  const ADAPT_C = 0.1, REACH_OK = 0.02, REACH_OFF = 0.05;
  function carrierTone(aW, E, C, eOf, mixGray) {
    const aY = LR * aW[0] + LG * aW[1] + LB * aW[2];
    if (!(aY > 0) || (Math.abs(aW[0] - aW[1]) <= 1e-6 * aY && Math.abs(aW[0] - aW[2]) <= 1e-6 * aY)) return null;
    // per brightness step: the color of pure carrier of that brightness, as factors around brightness 1
    const STEPS = 256, tab = new Float64Array(STEPS * 3);
    const lum = function (e) { return LR * Math.exp(-aW[0] * e) + LG * Math.exp(-aW[1] * e) + LB * Math.exp(-aW[2] * e); };
    for (let i = 0; i < STEPS; i++) {
      const Y = (i + 0.5) / STEPS;
      let lo = 0, hi = E;
      if (lum(E) >= Y) lo = E; // darker than the thickest relief: the color zone darkens, the carrier adds no more
      else for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (lum(mid) > Y) lo = mid; else hi = mid; }
      const y = lum(lo);
      for (let c = 0; c < 3; c++) tab[i * 3 + c] = Math.exp(-aW[c] * lo) / y;
    }
    // per brightness: 0 = a combination gets neutral there, 1 = none does (fall back to the carrier's tone)
    const RS = 64, fall = new Float64Array(RS + 1), part = new Float64Array(RS + 1), sMin = lum(E);
    let any = false;
    for (let i = 0; i <= RS; i++) {
      const Y = Math.max(i / RS, 0.5 / RS);
      let best = Infinity, same = Infinity;
      // the pure carrier's tone at this brightness (Oklab a, b)
      const ti = Math.min(STEPS - 1, (Y * STEPS) | 0) * 3;
      const l0 = Math.cbrt(Y * (0.4122214708 * tab[ti] + 0.5363325363 * tab[ti + 1] + 0.0514459929 * tab[ti + 2]));
      const m0 = Math.cbrt(Y * (0.2119034982 * tab[ti] + 0.6806995451 * tab[ti + 1] + 0.1073969566 * tab[ti + 2]));
      const q0 = Math.cbrt(Y * (0.0883024619 * tab[ti] + 0.2817188376 * tab[ti + 1] + 0.6299787005 * tab[ti + 2]));
      const A0 = 1.9779984951 * l0 - 2.4285922050 * m0 + 0.4505937099 * q0, B0 = 0.0259040371 * l0 + 0.7827717662 * m0 - 0.8086757660 * q0, n0 = A0 * A0 + B0 * B0;
      for (let k = 0; k < C.nc; k++) {
        const s = Y / C.candY[k];
        if (s > 1.02 || s < sMin * 0.98) continue; // this brightness is out of the relief's range for k
        let e = eOf(-Math.log(s));
        if (e < 0) e = 0; else if (e > E) e = E;
        const r = C.cand[k * 3] * Math.exp(-aW[0] * e), g = C.cand[k * 3 + 1] * Math.exp(-aW[1] * e), b = C.cand[k * 3 + 2] * Math.exp(-aW[2] * e);
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
        const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
        const q = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
        const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * q, B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * q;
        const ch = A * A + B * B;
        if (ch < best) best = ch;
        // same hue as the carrier, only less of it (gray key layers under less carrier)
        if (ch < same && A * A0 + B * B0 > 0.9 * Math.sqrt(ch * n0)) same = ch;
      }
      part[i] = same < n0 ? Math.sqrt(same / n0) : 1;
      // nothing reaches this brightness at all (darker than every stack): the value of the step above stands in
      fall[i] = best === Infinity ? -1 : Math.min(1, Math.max(0, (Math.sqrt(best) - REACH_OK) / (REACH_OFF - REACH_OK)));
    }
    for (let i = RS; i >= 0; i--) if (fall[i] < 0) fall[i] = i < RS ? fall[i + 1] : 1;
    if (!mixGray) fall.fill(1);
    // With a gray key the fallback aims no further than the least tinted combination of the carrier's hue:
    // gray layers under less carrier are warm too, only less so, and must not be dropped for pure carrier.
    for (let i = 0; i <= RS; i++) { fall[i] *= part[i]; if (fall[i] > 0) any = true; }
    if (!any) return null;
    // share of the dark grays that falls back: from the darkest pure carrier up to three times its brightness.
    // That is where the carrier is thick and its cast strongest; light grays are thin carrier and barely tinted.
    let miss = 0, steps = 0;
    for (let i = Math.ceil(sMin * RS); i <= Math.min(RS, Math.ceil(3 * sMin * RS)); i++) { miss += fall[i]; steps++; }
    const shift = function (out, o) {
      const r = out[o], g = out[o + 1], b = out[o + 2], Y = LR * r + LG * g + LB * b;
      if (!(Y > 1e-6)) return;
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
      const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
      const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
      const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
      const fy = Math.min(RS, Y * RS), f0 = fy | 0, f1 = f0 < RS ? f0 + 1 : RS;
      const w = (fall[f0] + (fall[f1] - fall[f0]) * (fy - f0)) / (1 + (A * A + B * B) / (ADAPT_C * ADAPT_C));
      if (w < 0.01) return;
      const i = Math.min(STEPS - 1, (Y * STEPS) | 0) * 3;
      let tr = r * Math.pow(tab[i], w), tg = g * Math.pow(tab[i + 1], w), tb = b * Math.pow(tab[i + 2], w);
      const f = Y / (LR * tr + LG * tg + LB * tb);
      tr *= f; tg *= f; tb *= f;
      const mx = tr > tg ? (tr > tb ? tr : tb) : (tg > tb ? tg : tb);
      if (mx > 1) { tr /= mx; tg /= mx; tb /= mx; }
      out[o] = tr; out[o + 1] = tg; out[o + 2] = tb;
    };
    shift.miss = steps ? miss / steps : 0;
    return shift;
  }

  /**
   * Relief thickness for a darkening D = -ln(brightness factor), as a function. A color-neutral carrier:
   * D / absorption. A carrier that tints the light gets darker more slowly than its mean absorption says
   * (the channel that passes best keeps the brightness up), so its curve is inverted from a table. Exact
   * for cells without color layers, close for the others. Outside 0..E it continues straight; callers clamp.
   */
  function reliefOf(aW, E) {
    const aWY = LR * aW[0] + LG * aW[1] + LB * aW[2], invA = aWY > 1e-9 ? 1 / aWY : 0;
    const flat = Math.abs(aW[0] - aW[1]) <= 1e-6 * aWY && Math.abs(aW[0] - aW[2]) <= 1e-6 * aWY;
    if (flat || !(E > 0)) return function (D) { return D * invA; };
    const TS = 512, dTab = new Float64Array(TS + 1);
    for (let i = 0; i <= TS; i++) dTab[i] = -Math.log(CL.carrierLum(aW, E * i / TS));
    const dMax = dTab[TS], endSlope = (E / TS) / (dTab[TS] - dTab[TS - 1]);
    return function (D) {
      if (!(D > 0)) return D * invA;
      if (D >= dMax) return E + (D - dMax) * endSlope;
      let lo = 0, hi = TS;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (dTab[mid] <= D) lo = mid; else hi = mid; }
      return (lo + (D - dTab[lo]) / (dTab[hi] - dTab[lo])) * E / TS;
    };
  }

  /**
   * For p.grayMix: how much of the dark grays these filaments and layers cannot print neutrally: 0 = every dark gray
   * has a combination that cancels the carrier's cast, 1 = none has (they come out in the carrier's
   * tone). Needs no image. p as for CL.solve.
   */
  CL.grayMiss = function (p) {
    const C = candidates(p), E = Math.max(0, p.tmax - p.tmin);
    const tone = carrierTone(C.aW, E, C, reliefOf(C.aW, E), true);
    return tone ? tone.miss : 0;
  };

  /** All allowed layer combinations and their color relative to the pure carrier stack. */
  /**
   * From a measured stack color to the picture color that stack stands for.
   *
   * A stack measured against the light (linear, relative to white) is darker and stronger than the picture color
   * a print of it is taken for: the eye adapts to the lamp. CL.VIEW_RULE turns one into the other in L, a, b
   * (constant, linear and second-order terms per channel). It was fitted on the one set where both are known
   * for 120 stacks, the measuring card of Bambu Lab PLA Basic and the colors Bambu's own tool names for the
   * same stacks (median difference 4 delta E 94; held out half 4). Tried on the cards of Snapmaker SnapSpeed
   * PLA: without the rule both sets pick too few layers in the same way, with it that is gone for cyan and magenta.
   * CL.viewLab(r, g, b, out) gives L, a, b; CL.viewLin(r, g, b, out) the same as linear sRGB, clipped to 0..1.
   */
  CL.VIEW_RULE = [[5.05018,1.4321,-0.21883,-0.216926,-0.00552037,0.000160171,-0.000505042,0.00133142,0.00178156,-0.000673168],[9.17077,-0.667258,1.19673,-0.029232,0.0059856,-0.00116446,-0.00211976,-0.00449546,0.00168491,0.000535938],[12.8535,-0.20671,-0.550482,1.33275,0.000439177,0.00289047,0.00305728,0.00219563,-0.00808574,-0.00233947]];
  const vF = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }, vG = function (t) { return t > 6 / 29 ? t * t * t : 3 * (6 / 29) * (6 / 29) * (t - 4 / 29); };
  CL.viewLab = function (r, g, b, out) {
    const x = vF((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), y = vF(r * 0.2126 + g * 0.7152 + b * 0.0722), z = vF((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
    const L = 116 * y - 16, A = 500 * (x - y), B = 200 * (y - z), R = CL.VIEW_RULE;
    for (let c = 0; c < 3; c++) { const k = R[c]; out[c] = k[0] + k[1] * L + k[2] * A + k[3] * B + k[4] * L * L + k[5] * A * A + k[6] * B * B + k[7] * L * A + k[8] * L * B + k[9] * A * B; }
    if (out[0] < 0) out[0] = 0; else if (out[0] > 100) out[0] = 100;
    return out;
  };
  CL.viewLin = function (r, g, b, out) {
    CL.viewLab(r, g, b, out);
    const fy = (out[0] + 16) / 116, X = 0.95047 * vG(fy + out[1] / 500), Y = vG(fy), Z = 1.08883 * vG(fy - out[2] / 200);
    out[0] = 3.2406 * X - 1.5372 * Y - 0.4986 * Z; out[1] = -0.9689 * X + 1.8758 * Y + 0.0415 * Z; out[2] = 0.0557 * X - 0.2040 * Y + 1.0570 * Z;
    for (let c = 0; c < 3; c++) out[c] = out[c] < 0 ? 0 : out[c] > 1 ? 1 : out[c];
    return out;
  };
  /**
   * The color a stack is shown with in the preview: hue and strength as CL.viewLab gives them, the lightness
   * of the light measured through it. Photos of the test plates of three sets against the light (Bambu Lab PLA
   * Basic, Snapmaker SnapSpeed PLA, Bavaria Filaments, 2026-12-18) agree with the picture color in hue and
   * strength, but dark stacks are darker on them than the picture color (6 to 14 of 100 in lightness in the
   * middle); with the measured lightness that is 1, 5 and -3. The stacks are still chosen by CL.viewLab.
   */
  CL.showLin = function (r, g, b, out) {
    CL.viewLab(r, g, b, out);
    let y = r * 0.2126 + g * 0.7152 + b * 0.0722; if (y < 0) y = 0; else if (y > 1) y = 1;
    const fy = vF(y), X = 0.95047 * vG(fy + out[1] / 500), Z = 1.08883 * vG(fy - out[2] / 200);
    out[0] = 3.2406 * X - 1.5372 * y - 0.4986 * Z; out[1] = -0.9689 * X + 1.8758 * y + 0.0415 * Z; out[2] = 0.0557 * X - 0.2040 * y + 1.0570 * Z;
    for (let c = 0; c < 3; c++) out[c] = out[c] < 0 ? 0 : out[c] > 1 ? 1 : out[c];
    return out;
  };
  /**
   * The stack palette of a set from its measured table T (see CL.stackLook): one entry per stack of the table.
   * palette: L, a, b, cyan, magenta, yellow layers per entry (the picture color of the stack, by CL.viewLab),
   * for p.palette; lin: the measured linear r, g, b per entry, for p.paletteLin.
   */
  CL.stackPalette = function (T) {
    const pal = [], lin = [], o = [0, 0, 0], Z = T.sum || 0, M = T.sum ? T.sum : T.max;
    for (let y = 0; y <= M; y++) for (let m = 0; m <= M; m++) for (let c = 0; c <= M; c++) {
      if (Z && c + m + y > Z) continue;
      const t = CL.stackLook(T, c, m, y, T.h);
      CL.viewLab(t[0], t[1], t[2], o);
      pal.push(+o[0].toFixed(2), +o[1].toFixed(2), +o[2].toFixed(2), c, m, y); lin.push(t[0], t[1], t[2]);
    }
    return { palette: pal, lin: lin };
  };
  /**
   * Light that a stack of c, m, y layers of the three colors lets through, from a set's measured table T
   * (CL.KIT_STACKS), relative to white of the same thickness; h: layer height in mm. More layers of a color
   * than the card had: each further layer darkens like the last measured one. Another layer height than the
   * card's counts as that much more or less of the same material.
   * A table of a measuring card (T.sum) holds only the stacks with at most T.sum layers in all, in the order of the
   * card: yellow, then magenta, then cyan counting up. A taller stack: its tallest color loses layers until it fits,
   * each darkening like that color's last layer does alone.
   */
  /**
   * The table of a set for color layers of h mm, from its measured table T (a card table, T.sum): T itself at the
   * card's layer height, T.fine when the set was measured at h, else a table estimated from T. The estimate reads
   * every stack at its place between the measured ones (c, m, y layers of h mm are c * h / T.h layers of the card;
   * between whole layers the darkening is spread evenly). It holds as many layers as fit the card's color zone.
   */
  CL.stackAt = function (T, h) {
    if (!T || !T.sum || !(h > 0) || Math.abs(h - T.h) < 1e-6) return T;
    if (T.fine && Math.abs(h - T.fine.h) < 1e-6) return T.fine;
    const F = T.h / h, Z = Math.floor(T.sum * F + 1e-6), t = [];
    for (let y = 0; y <= Z; y++) for (let m = 0; m <= Z - y; m++) for (let c = 0; c <= Z - y - m; c++) {
      const g = [c / F, m / F, y / F], lo = g.map(Math.floor), fr = g.map(function (x, i) { return x - lo[i]; }), v = [0, 0, 0];
      for (let k = 0; k < 8; k++) {
        const d = [k & 1, (k >> 1) & 1, (k >> 2) & 1];
        let w = 1;
        for (let i = 0; i < 3; i++) w *= d[i] ? fr[i] : 1 - fr[i];
        if (w < 1e-9) continue;
        const e = CL.stackLook(T, lo[0] + d[0], lo[1] + d[1], lo[2] + d[2], T.h);
        for (let ch = 0; ch < 3; ch++) v[ch] += w * Math.log(Math.max(1e-4, e[ch]));
      }
      t.push(v.map(function (x) { return Math.min(1, Math.exp(x)); }));
    }
    return { h: h, max: Z, sum: Z, t: t };
  };
  CL.stackLook = function (T, c, m, y, h) {
    if (T.sum) {
      const Z = T.sum, at = function (c, m, y) {
        let i = 0;
        for (let q = 0; q < y; q++) i += (Z - q + 1) * (Z - q + 2) / 2;
        for (let q = 0; q < m; q++) i += Z - y - q + 1;
        return T.t[i + c];
      };
      const n = [c, m, y], f = [1, 1, 1];
      while (n[0] + n[1] + n[2] > Z) {
        const j = n[0] >= n[1] && n[0] >= n[2] ? 0 : n[1] >= n[2] ? 1 : 2, k = Math.min(n[j], Z), a = [0, 0, 0], b = [0, 0, 0];
        a[j] = k; b[j] = k - 1;
        const hi = at(a[0], a[1], a[2]), lo = at(b[0], b[1], b[2]);
        for (let ch = 0; ch < 3; ch++) f[ch] *= Math.min(1, hi[ch] / lo[ch]);
        n[j]--;
      }
      const t = at(n[0], n[1], n[2]), e = h > 0 ? h / T.h : 1;
      return [0, 1, 2].map(function (ch) { const x = t[ch] * f[ch]; return Math.abs(e - 1) < 1e-9 ? x : Math.pow(x, e); });
    }
    const N = T.max + 1, t = T.t[Math.min(c, T.max) + N * (Math.min(m, T.max) + N * Math.min(y, T.max))], out = [t[0], t[1], t[2]];
    [[c, 1], [m, N], [y, N * N]].forEach(function (a) {
      const extra = a[0] - T.max;
      if (extra <= 0) return;
      const hi = T.t[T.max * a[1]], lo = T.t[(T.max - 1) * a[1]];
      for (let ch = 0; ch < 3; ch++) out[ch] *= Math.pow(Math.min(1, hi[ch] / lo[ch]), extra);
    });
    const e = h > 0 ? h / T.h : 1;
    return Math.abs(e - 1) < 1e-9 ? out : out.map(function (x) { return Math.pow(x, e); });
  };

  function candidates(p) {
    const aW = CL.absorbOf(p.carrier, p.tau, p.k);
    const nb = p.bands.length;
    const aF = p.bands.map(function (f) { return CL.absorbOf(f, p.tau, p.k); });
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
    // a set with measured stacks (p.carrier.stacks): the three colors of a candidate get the color the table gives
    const T = p.carrier && p.carrier.stacks && nb >= 3 && !isKey[0] && !isKey[1] && !isKey[2] ? p.carrier.stacks : null;
    let neutralMin = 1; // darkest approximately neutral combination
    // darkY: the stack that a black is printed with when the relief follows the image (p.follow): the least
    // colorful one among those that leave at most a quarter of the light (colorfulness relative to lightness)
    let darkY = 1, darkScore = Infinity;
    const aMean = LR * aW[0] + LG * aW[1] + LB * aW[2];
    const tinted = Math.abs(aW[0] - aW[1]) > 1e-6 * aMean || Math.abs(aW[0] - aW[2]) > 1e-6 * aMean;
    for (let k = 0; k < nc; k++) {
      let s0 = 0, s1 = 0, s2 = 0, c0 = 0, c1 = 0, c2 = 0, keyed = false;
      for (let b = 0; b < nb; b++) {
        const n = digits[k * nb + b];
        s0 += n * (aF[b][0] - aW[0]); s1 += n * (aF[b][1] - aW[1]); s2 += n * (aF[b][2] - aW[2]);
        if (isKey[b]) { if (n) keyed = true; } else { c0 += n * (aF[b][0] - aW[0]); c1 += n * (aF[b][1] - aW[1]); c2 += n * (aF[b][2] - aW[2]); }
      }
      if (T) {
        const t = CL.stackLook(T, digits[k * nb], digits[k * nb + 1], digits[k * nb + 2], p.h);
        const x0 = -Math.log(t[0]) / p.h, x1 = -Math.log(t[1]) / p.h, x2 = -Math.log(t[2]) / p.h;
        s0 += x0 - c0; s1 += x1 - c1; s2 += x2 - c2; c0 = x0; c1 = x1; c2 = x2;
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
      // Neutral = the tone a gray target gets: pure carrier of the same brightness (carrierTone). For a
      // color-neutral carrier that is chroma 0. Key filaments alone always count, they are what grays are made of.
      let A0 = 0, B0 = 0;
      if (tinted && candY[k] < 1) {
        const e = CL.carrierDepth(aW, candY[k]);
        const r0 = Math.exp(-aW[0] * e), g0 = Math.exp(-aW[1] * e), b0 = Math.exp(-aW[2] * e);
        const l0 = Math.cbrt(0.4122214708 * r0 + 0.5363325363 * g0 + 0.0514459929 * b0);
        const m0 = Math.cbrt(0.2119034982 * r0 + 0.6806995451 * g0 + 0.1073969566 * b0);
        const q0 = Math.cbrt(0.0883024619 * r0 + 0.2817188376 * g0 + 0.6299787005 * b0);
        A0 = 1.9779984951 * l0 - 2.4285922050 * m0 + 0.4505937099 * q0;
        B0 = 0.0259040371 * l0 + 0.7827717662 * m0 - 0.8086757660 * q0;
      }
      const keyOnly = keyed && c0 === 0 && c1 === 0 && c2 === 0;
      if (candY[k] <= 0.25 && candY[k] >= 0.005) {
        const sc = Math.sqrt(A * A + B * B) / (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s);
        if (sc < darkScore) { darkScore = sc; darkY = candY[k]; }
      }
      if ((keyOnly || (A - A0) * (A - A0) + (B - B0) * (B - B0) < 0.03 * 0.03) && candY[k] < neutralMin) neutralMin = candY[k];
    }
    // The color zone may at most quadruple the tonal range. Very dense filaments
    // (tiny TD) would otherwise stretch the whole image to a range that only they reach.
    neutralMin = Math.max(neutralMin, 0.25);
    return { aW: aW, nb: nb, nc: nc, digits: digits, cand: cand, candY: candY, candKey: candKey, hasKey: isKey.indexOf(true) >= 0, neutralMin: neutralMin, darkY: darkY < 1 ? darkY : neutralMin, zone: zone };
  }

  /**
   * Edge of a color cell in pixels for a cell of `cell` mm on pixels of `res` mm: the whole number of pixels
   * that is at least as wide as the cell. Never rounded down: on a large plate the pixel grows (the page caps
   * the pixel count), and a cell narrower than the nozzle cannot be printed as designed.
   */
  CL.cellPixels = function (cell, res) { return Math.max(1, Math.ceil(cell / res - 1e-6)); };

  /** How much the color zone alone can darken neutrally (1 = not at all). */
  CL.neutralMin = function (p) { return candidates(p).neutralMin; };

  /**
   * img: { w, h, data: Float32Array(w*h*3) }  linear RGB 0..1
   * p:   { carrier:{hex,td,light}, bands:[{hex,td,n,light}], zone, tau, k, h, tmin, tmax, m, soft, mix, scatter, cell, island, chromaKeep, adapt, grayMix, thin, rise, follow, followL, followKnee, followBlur, followHue, followFix, followGray, grayTo, screen, screenDL, hair, calm, calmMm, calmN, islandArea, narrow, grayC, grayG, screenGain, hairDL, overC, overK, over0, overL, skinScreen, skinScreenDL, skinScreenL, keyL }
   *      (the tuning switches come per filament set from CL.SOLVER_TUNING in data/filaments.js)
   *      light = color of the light a filament lets through, if it differs from its own color (white),
   *      h = layer height, tmin/tmax = relief thickness above the color zone (mm),
   *      m = edge length of a color cell in pixels, n = max. layers of the filament,
   *      soft = smoothing radius of the brightness compensation in cells (default 3, 0 = off)
   */
  /**
   * Tint of the lamp behind the print as the viewer sees it, relative to the light the filament values
   * were measured in (a screen, about 6500 K): factors for red, green, blue with brightness 1, or null
   * for that light itself. The eye gets used to the color of a lamp, so only a part of its tint counts
   * (LAMP_SEEN, an assumption, not measured). Linear RGB of the lamps from the usual color temperature tables.
   */
  const LAMP_SEEN = 0.3, LAMP_RGB = { 4000: [1, 0.62, 0.38], 3000: [1, 0.44, 0.156] };
  CL.lampTint = function (kelvin) {
    const L = LAMP_RGB[Math.round(kelvin)];
    if (!L) return null;
    const e = L.map(function (x) { return Math.pow(x, LAMP_SEEN); }), y = LR * e[0] + LG * e[1] + LB * e[2];
    return e.map(function (x) { return x / y; });
  };

  CL.solve = function (img, p) {
    // p.lamp (see CL.lampTint): the print is seen in tinted light. The image is aimed at with that tint taken
    // out, as far as the print can (nothing gets brighter than the bare carrier), and the result is shown with it.
    // Only colors are aimed at that way, grays keep the stack they get in cool white light (LAMP_C: Oklab chroma
    // of the image color at which half of the tint is taken out). A gray with a warm lamp's tint taken out is a
    // pale blue gray, and a set with strong colors has no such stack: its nearest one is one or two layers of
    // cyan alone, which the lamp's tint does not bring back to gray (calculated on a gray scale with the tables
    // of Bambu Lab PLA Basic, eSUN PLA+ and Snapmaker SnapSpeed PLA; the preview showed those grays turquoise).
    if (p.lamp) {
      const T = p.lamp, d = new Float32Array(img.data.length), src = img.data, LAMP_C = 0.1;
      for (let q = 0; q < d.length; q += 3) {
        const r = src[q], g = src[q + 1], b = src[q + 2];
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
        const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s, c2 = A * A + B * B, wt = c2 / (c2 + LAMP_C * LAMP_C);
        d[q] = Math.min(1, r / Math.pow(T[0], wt)); d[q + 1] = Math.min(1, g / Math.pow(T[1], wt)); d[q + 2] = Math.min(1, b / Math.pow(T[2], wt));
      }
      const sol = CL.solve({ w: img.w, h: img.h, data: d }, Object.assign({}, p, { lamp: null }));
      if (sol.sim) for (let q = 0; q < sol.sim.length; q++) sol.sim[q] = Math.min(1, sol.sim[q] * T[q % 3]);
      if (sol.show) for (let q = 0; q < sol.show.length; q++) sol.show[q] = Math.min(1, sol.show[q] * T[q % 3]);
      sol.lamp = T;
      return sol;
    }
    const w = img.w, H = img.h, data = img.data;
    const C = candidates(p), aW = C.aW, nb = C.nb, nc = C.nc, cand = C.cand, candY = C.candY, digits = C.digits;
    const aWY = LR * aW[0] + LG * aW[1] + LB * aW[2];
    const invA = aWY > 1e-9 ? 1 / aWY : 0;
    const E = Math.max(0, p.tmax - p.tmin);
    // darkest reachable neutral relative to the brightest: thickest relief + darkest neutral color zone
    // p.follow: the relief follows the image alone (thick where the image is dark), the color layers are
    // chosen under it. Without it the relief makes up for what the color layers of each cell darken: more
    // exact by the numbers, but the relief then has a step wherever the layers change, and every error of
    // the model shows as a patch. With p.follow a black is the thickest relief over the dark stack.
    const follow = p.follow === true, FOLLOW_L = p.followL >= 0 ? p.followL : 0.25, FOLLOW_FIX = p.followFix >= 0 ? p.followFix : Infinity;
    // Stack choice "pixel": the image keeps its tonal range down to the darkest stack under the full relief,
    // so a black of the image is compared with the stacks as a black and gets the darkest of them.
    let pixDark = 1; if (p.match === 'pixel' && !follow) for (let k = 0; k < nc; k++) if (candY[k] < pixDark) pixDark = candY[k];
    const K = CL.carrierLum(aW, E) * (pixDark < 1 ? Math.max(0.004, pixDark) : follow ? C.darkY : C.neutralMin);
    const eOf = reliefOf(aW, E);
    const fE1 = E * (p.followKnee >= 0 ? p.followKnee : 0.7), fD1 = -Math.log(CL.carrierLum(aW, fE1)), fBlack = [0, 0, 0];
    const pixE = follow ? new Float32Array(w * H) : null, cellE = follow ? new Float32Array(Math.ceil(w / Math.max(1, p.m | 0)) * Math.ceil(H / Math.max(1, p.m | 0))) : null;

    // Target values: compress the tonal range to what is printable, then average per color cell
    const mB = Math.max(1, p.m | 0);
    const bx = Math.ceil(w / mB), by = Math.ceil(H / mB);
    const tgt = new Float32Array(bx * by * 3), cnt = new Uint32Array(bx * by);
    // Stack choice "pixel" with p.pixRelief: 'image': the relief is that of a plain lithophane, set by the image
    // alone (thin where it is light, thick where it is dark, in a straight line over the gamma-encoded
    // lightness), and the stack is chosen under it. Read from a probe picture run through the maker's own
    // lithophane tool: there the white above a field is 1.0 mm for white and 2.5 mm for black, whatever lies below.
    // p.palette (flat: L, a, b and the layers of the first three colors per entry, see data/palettes.js): the
    // stack is looked up in that list by delta E 94 instead, and the relief follows the image as above
    const PAL = p.match === 'pixel' && !follow && p.palette && p.palette.length >= 6 ? p.palette : null;
    const PIX_IMG = p.match === 'pixel' && !follow && (p.pixRelief === 'image' || !!PAL);
    const imgE = PIX_IMG ? new Float32Array(w * H) : null, imgCellE = PIX_IMG ? new Float32Array(bx * by) : null, imgT = PIX_IMG ? new Float32Array(bx * by * 3) : null;
    const rawT = p.match === 'hue' ? new Float32Array(bx * by * 3) : null; // targets without the carrier's tint, see nearestHue
    let hueCell = -1;
    const pixY = new Float32Array(w * H), tone3 = [0, 0, 0];
    // p.adapt: false = always aim at the image colors as they are; p.grayMix: true = cancel the carrier's
    // cast in grays with color layers where the model says that works (see carrierTone)
    const adapt = p.adapt === false ? null : carrierTone(aW, E, C, eOf, p.grayMix === true);
    // the darkest tone there is (a black of the image) gets the whole relief
    CL.tone(K, 0, 0, 0, fBlack, 0);
    if (adapt) adapt(fBlack, 0);
    const fDmax = Math.max(fD1 + 1e-6, -Math.log(Math.max(1e-5, fBlack[0], fBlack[1], fBlack[2])));
    for (let j = 0; j < H; j++) {
      const bj = (j / mB) | 0;
      for (let i = 0; i < w; i++) {
        const q = (j * w + i) * 3, b = bj * bx + ((i / mB) | 0);
        if (PIX_IMG) {
          const e = E * (1 - (0.299 * CL.linToSrgb(data[q]) + 0.587 * CL.linToSrgb(data[q + 1]) + 0.114 * CL.linToSrgb(data[q + 2])));
          imgE[j * w + i] = e > 0 ? (e < E ? e : E) : 0; imgCellE[b] += imgE[j * w + i];
          imgT[b * 3] += data[q]; imgT[b * 3 + 1] += data[q + 1]; imgT[b * 3 + 2] += data[q + 2];
        }
        CL.tone(K, data[q], data[q + 1], data[q + 2], tone3, 0);
        if (rawT) { rawT[b * 3] += tone3[0]; rawT[b * 3 + 1] += tone3[1]; rawT[b * 3 + 2] += tone3[2]; }
        if (adapt) adapt(tone3, 0);
        const r = tone3[0], g = tone3[1], bl = tone3[2];
        tgt[b * 3] += r; tgt[b * 3 + 1] += g; tgt[b * 3 + 2] += bl; cnt[b]++;
        pixY[j * w + i] = LR * r + LG * g + LB * bl;
        if (follow) {
          // Thickness by the strongest channel: a pure color stays thin, the color layers take away what the
          // other channels have too much. Light tones get exactly the thickness that dims the white to
          // them. Below the knee the rest of the relief is spread over all darker tones, so the dark parts of
          // the image keep their drawing in the relief; their darkness comes from the color layers.
          const D = -Math.log(Math.max(1e-5, r > g ? (r > bl ? r : bl) : (g > bl ? g : bl)));
          let e = D <= fD1 ? eOf(D) : fE1 + (E - fE1) * (D - fD1) / (fDmax - fD1);
          if (!(e > 0)) e = 0; else if (e > E) e = E;
          pixE[j * w + i] = e; cellE[b] += e;
        }
      }
    }
    for (let b = 0; b < bx * by; b++) {
      const inv = 1 / Math.max(1, cnt[b]);
      tgt[b * 3] *= inv; tgt[b * 3 + 1] *= inv; tgt[b * 3 + 2] *= inv;
      if (rawT) { rawT[b * 3] *= inv; rawT[b * 3 + 1] *= inv; rawT[b * 3 + 2] *= inv; }
    }

    if (follow && p.followBlur !== 0 && bx > 2 && by > 2) {
      const bl = boxBlur(tgt, bx, by, 1), f = p.followBlur > 0 ? p.followBlur : 0.5;
      for (let q = 0; q < tgt.length; q++) tgt[q] = (1 - f) * tgt[q] + f * bl[q];
    }
    const choice = new Uint32Array(bx * by);
    const cb = Math.cbrt;
    // Carrier color-neutral (all channels attenuated equally)? Then the fast path in nearest() applies.
    // p.exact forces the general path (for the comparison test).
    const neutral = !p.exact && Math.abs(aW[0] - aW[1]) <= 1e-6 * aWY && Math.abs(aW[0] - aW[2]) <= 1e-6 * aWY;
    const sMin = CL.carrierLum(aW, E), candLab = new Float64Array(nc * 3), candLE = new Float64Array(nc), pre = new Float64Array(nc);
    /**
     * Nearest combination to a target color. Without eFix every combination is rated at the relief
     * thickness that would match its brightness (brightness is free). With eFix (extra relief in mm)
     * all combinations are rated at that one thickness: this is what mixing needs, because the real
     * relief only follows the smoothed brightness of the color zone and cannot follow single cells.
     */
    const nearest = function (tr, tg, tb, eFix) {
      if (HUE_MATCH && eFix !== undefined && follow && hueCell >= 0) { const k = nearestHue(Math.max(1e-4, rawT[hueCell * 3]), Math.max(1e-4, rawT[hueCell * 3 + 1]), Math.max(1e-4, rawT[hueCell * 3 + 2]), eFix); if (k >= 0) return k; }
      const Yt = LR * tr + LG * tg + LB * tb;
      let l = cb(0.4122214708 * tr + 0.5363325363 * tg + 0.0514459929 * tb);
      let m = cb(0.2119034982 * tr + 0.6806995451 * tg + 0.1073969566 * tb);
      let s = cb(0.0883024619 * tr + 0.2817188376 * tg + 0.6299787005 * tb);
      const tL = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
      const tA = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
      const tB = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
      // Colorfulness of the target. A combination that is less colorful than the target costs extra
      // (CHROMA_KEEP): with strong filaments one layer is a big step, and where a muted color lies between
      // "no color" and "one layer" the plain distance flips between the two from cell to cell. That leaves
      // gray islands in a colored area. Losing color reads as a fault, a bit too much color does not.
      // Two limits keep this from doing harm: color only counts as kept in the target's own hue (within
      // 45 degrees), so a pale skin tone does not get a yellow layer just for being colorful; and the
      // preference fades out for almost neutral targets (below KEEP_FROM), so a slightly tinted gray stays gray.
      const tC = Math.sqrt(tA * tA + tB * tB);
      const keepW = tC >= KEEP_FROM ? CHROMA_KEEP : CHROMA_KEEP * (tC / KEEP_FROM) * (tC / KEEP_FROM);
      const keep = function (dA, dB) {
        if (!(keepW > 0)) return 0;
        const par = ((tA + dA) * tA + (tB + dB) * tB) / tC, perp = Math.abs(dA * tB - dB * tA) / tC;
        const loss = tC - (par > perp ? par : 0);
        return loss > 0 ? keepW * loss * loss : 0;
      };
      // Too much color (p.overC, off without it): a pale tint such as skin lies between the bare carrier and
      // one layer of a strong filament. Scaled to the target's lightness that layer is several times as
      // colorful as the target, and a face comes out red. Colorfulness beyond OVER_K times the target's costs
      // extra, so such a tint keeps the bare carrier: pale instead of red. Only for light targets (fading in
      // above OVER_L); a dark, muted color needs the stack for its darkness.
      const overW = OVER_C > 0 && eFix !== undefined && follow ? OVER_C * Math.max(0, Math.min(1, (tL - OVER_L) / 0.1)) : 0;
      const over = function (dA, dB) {
        if (!(overW > 0)) return 0;
        const x = Math.sqrt((tA + dA) * (tA + dA) + (tB + dB) * (tB + dB)) - OVER_K * tC - OVER_0;
        return x > 0 ? overW * x * x : 0;
      };
      let best = 0, bestCost = Infinity;
      let lim = Infinity;
      // p.follow: the relief is given, so a stack cannot be made lighter or darker by it. The hue decides:
      // stack and target are compared at the same lightness, and how far the lightness is off counts less.
      // Otherwise a dark yellow (brass) would get a brown stack for being dark, where yellow under the
      // relief it has anyway is the better print.
      // An (almost) gray target stays gray: for it the lightness counts even less (down to a tenth below
      // GRAY_TO), so it gets the bare carrier or the dark stack with the wrong lightness, not a blue-green or
      // reddish stack with the right one. A color cast in a gray reads as a fault, a lightness step does not.
      // Not for dark targets (below GRAY_DARK): everything dark has little color, and there the lightness is
      // what counts, a black must come out black.
      // With a key filament (p.keyL, off without it or without a key): gray or black layers are neutral stacks of
      // every lightness, so for a gray the lightness counts after all, with the weight keyL, at the relief the
      // image gives the cell. Without that, hue differences far below what an eye sees decided between "two
      // layers of black" and "four", and a smooth gray gradient jumped back and forth between them, with a step
      // in the relief each time.
      const hue = eFix !== undefined && follow && p.followHue !== false, gf = p.followGray === false ? 1 : Math.max(0.1, Math.min(1, tC * tC / (GRAY_TO * GRAY_TO)), Math.min(1, (GRAY_DARK - tL) / 0.05)), wL = eFix !== undefined && follow ? (KEY_L > 0 ? Math.max(FOLLOW_L * gf, KEY_L * (1 - gf) / 0.9) : FOLLOW_L * gf) : 1;
      // and it needs nothing denser than the dark stack that stands for black (the tone range ends there)
      const grayT = eFix !== undefined && follow && gf < 1, grayY = C.darkY * 0.999;
      // What the relief cannot darken counts in full: the relief evens out the lightness of every pixel, but a
      // stack that stays lighter than the target even under the full relief shows that in the print. A black
      // with a warm tinge would otherwise get a brown stack for its hue and come out brown instead of black.
      // Only for dark targets with little color (below GRAY_DARK and REACH_C): a dark but colorful one, such as
      // brass, keeps its hue (see p.follow above).
      const wU = eFix !== undefined && follow && p.followReach !== false ? Math.max(0, Math.min(1, (GRAY_DARK - tL) / 0.05)) * Math.max(0, Math.min(1, (REACH_C - tC) / (REACH_C / 2))) : 0; // hardly at all for a gray of medium lightness, see above
      // A gray of medium lightness has no stack of its own here: the bare carrier is too light for it even under
      // the full relief, the dark stack too dark even under none. Which of the two it gets is decided by which
      // comes closer (wG), and a stack with a color of its own costs more for it (wC). Without this the choice
      // fell to chance: a faint reflection on a black frame came out as a white line.
      const gk = eFix !== undefined && follow ? (1 - gf) / 0.9 : 0, wC = 1 + GRAY_C * gk, wG = GRAY_G * gk, any = wU > 0 || wG > 0;
      const reach = function (k) { const lo = tL < candLE[k] ? candLE[k] - tL : 0, hi = tL > candLab[k * 3] ? tL - candLab[k * 3] : 0; return wU * lo * lo + wG * (lo + hi) * (lo + hi); };
      if (eFix !== undefined && neutral) {
        // color-neutral carrier at a fixed relief: every combination is just scaled, no exp / cube root per combination
        const c = cb(Math.exp(-aWY * eFix));
        for (let k = 0; k < nc; k++) {
          if (grayT && candY[k] < grayY) continue;
          const cL = c * candLab[k * 3], hs = hue && cL > 1e-6 ? tL / cL : 1;
          const dL = cL - tL, dA = hs * c * candLab[k * 3 + 1] - tA, dB = hs * c * candLab[k * 3 + 2] - tB;
          let cost = wL * dL * dL + wC * (dA * dA + dB * dB) + keep(dA, dB) + over(dA, dB) + (any ? reach(k) : 0);
          if (hasKey) { const kp = candKey[k] * KEYPREF; cost += kp * kp; }
          if (cost < bestCost) { bestCost = cost; best = k; }
        }
        return best;
      }
      if (neutral && eFix === undefined) {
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
          let cost = wL * dL * dL + dA * dA + dB * dB + keep(dA, dB);
          if (hasKey) { const kp = candKey[k] * KEYPREF; cost += kp * kp; }
          pre[k] = cost;
          if (cost < min) min = cost;
        }
        lim = min + 1e-10;
      }
      // With a given relief the carrier above dims every combination alike: its three factors are worked out once
      const fixed = eFix !== undefined;
      let x0 = 1, x1 = 1, x2 = 1;
      if (fixed) { let e = eFix; if (!(e > 0)) e = 0; else if (e > E) e = E; x0 = Math.exp(-aW[0] * e); x1 = Math.exp(-aW[1] * e); x2 = Math.exp(-aW[2] * e); }
      for (let k = 0; k < nc; k++) {
        if (!fixed && pre[k] > lim) continue;
        if (grayT && candY[k] < grayY) continue;
        if (!fixed) {
          // Choose the relief thickness so that the brightness is right
          let e = eOf(Math.log(candY[k] / Yt));
          if (!(e > 0)) e = 0; else if (e > E) e = E;
          x0 = Math.exp(-aW[0] * e); x1 = Math.exp(-aW[1] * e); x2 = Math.exp(-aW[2] * e);
        }
        const r = cand[k * 3] * x0;
        const g = cand[k * 3 + 1] * x1;
        const bl = cand[k * 3 + 2] * x2;
        l = cb(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl);
        m = cb(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl);
        s = cb(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
        const cL = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, hs = hue && cL > 1e-6 ? tL / cL : 1;
        const dL = cL - tL;
        const dA = hs * (1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s) - tA;
        const dB = hs * (0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s) - tB;
        const d = wL * dL * dL + wC * (dA * dA + dB * dB);
        let cost = d + keep(dA, dB) + over(dA, dB) + (any ? reach(k) : 0);
        if (hasKey) { const kp = candKey[k] * KEYPREF; cost += kp * kp; }
        if (cost < bestCost) { bestCost = cost; best = k; }
      }
      return best;
    };
    // Key filaments (gray, black) darken in large steps, and a neutral tone can be reached in several ways:
    // more key layers with less relief, or the other way round. Without a preference the choice between
    // such equal matches is arbitrary and jumps from cell to cell. KEYPREF prefers the combination that
    // darkens least with key filaments: the relief does the work, key layers only add what it cannot reach.
    // The weight is far below a visible color difference, so it only decides between equal matches.
    const KEYPREF = 0.002, candKey = C.candKey, hasKey = C.hasKey, KEY_L = hasKey && p.keyL > 0 ? p.keyL : 0;
    /**
     * Stack choice "hue first" (p.match: 'hue'), for sets whose single layer is already a strong color. Used in
     * place of the rules above where the relief follows the image.
     *
     * With such a set nearly every tone of a picture lies between the bare carrier and one layer, and by the
     * plain color distance "too colorful" costs as much as "no color": a light blue shirt came out gray,
     * although one layer of cyan is a blue the eye accepts for it. Here
     * - colors are judged against the carrier's own white at that relief: the image is aimed at as it is (no
     *   p.adapt) and the carrier's tint is taken out of every stack, as the eye does with the white of a print,
     *   so a yellowish carrier does not turn the hue of a pale pink toward orange;
     * - the hue counts on its own (HUE_W): the stack must point the same way as the target;
     * - what a stack is more colorful than the target counts only in part (HUE_SOFT), a lightness that is
     *   off counts less for colors than for grays (HUE_L);
     * - among equal matches the stack with fewer layers wins.
     * Only for targets with a color of their own (from HUE_FROM on, fading in below it down to half of it): a
     * gray or black keeps the rules above, which were tuned on prints. Dark colors (below HUE_DARK) get the full
     * weight on lightness again: a dark brown needs a dense stack, not a light red one.
     */
    const HUE_MATCH = p.match === 'hue', HUE_W = p.hueW >= 0 ? p.hueW : 8, HUE_SOFT = p.hueSoft > 0 ? p.hueSoft : 0.3, HUE_L = p.hueL >= 0 ? p.hueL : 0.25, HUE_FROM = p.hueFrom > 0 ? p.hueFrom : 0.05, HUE_LAYER = p.hueLayer >= 0 ? p.hueLayer : 1e-3, HUE_DARK = p.hueDark > 0 ? p.hueDark : 0.6;
    const candN = new Uint8Array(nc), hLab = [0, 0, 0];
    for (let k = 0; k < nc; k++) { let n = 0; for (let b = 0; b < nb; b++) n += digits[k * nb + b]; candN[k] = n; }
    const hueLab = function (r, g, bl) {
      const l = cb(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl), m = cb(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl), q = cb(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
      hLab[0] = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * q; hLab[1] = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * q; hLab[2] = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * q;
    };
    const nearestHue = function (tr, tg, tb, eFix) {
      let e = eFix; if (!(e > 0)) e = 0; else if (e > E) e = E;
      const x0 = Math.exp(-aW[0] * e), x1 = Math.exp(-aW[1] * e), x2 = Math.exp(-aW[2] * e);
      hueLab(x0, x1, x2); const nL = hLab[0] > 1e-6 ? hLab[0] : 1e-6, nA = hLab[1], nB = hLab[2];
      hueLab(tr, tg, tb); const tL = hLab[0], tA = hLab[1], tB = hLab[2], tC = Math.sqrt(tA * tA + tB * tB);
      if (tC < HUE_FROM / 2) return -1;
      const col = Math.min(1, (tC - HUE_FROM / 2) / (HUE_FROM / 2)), soft = 1 - (1 - HUE_SOFT) * col, dark = Math.max(0, Math.min(1, (HUE_DARK - tL) / 0.2));
      const wL = 1 - (1 - HUE_L) * col * (1 - dark), wH = HUE_W * col * tC * tC;
      let best = 0, bestCost = Infinity;
      for (let k = 0; k < nc; k++) {
        hueLab(cand[k * 3] * x0, cand[k * 3 + 1] * x1, cand[k * 3 + 2] * x2);
        const cL = hLab[0], hs = cL > 1e-6 ? tL / cL : 1;
        let cA = hs * (hLab[1] - nA * cL / nL), cB = hs * (hLab[2] - nB * cL / nL);
        const cC = Math.sqrt(cA * cA + cB * cB);
        let cost = wL * (cL - tL) * (cL - tL) + HUE_LAYER * candN[k];
        if (wH > 0) cost += cC > 1e-6 ? wH * (1 - (cA * tA + cB * tB) / (cC * tC)) : wH;
        if (cC > tC && cC > 1e-9) { const f = (tC + soft * (cC - tC)) / cC; cA *= f; cB *= f; }
        cost += (cA - tA) * (cA - tA) + (cB - tB) * (cB - tB);
        if (cost < bestCost) { bestCost = cost; best = k; }
      }
      return best;
    };
    const OVER_C = p.overC > 0 ? p.overC : 0, OVER_K = p.overK > 0 ? p.overK : 1, OVER_0 = p.over0 >= 0 ? p.over0 : 0.02, OVER_L = p.overL > 0 ? p.overL : 0.6;
    const CHROMA_KEEP = p.chromaKeep >= 0 ? p.chromaKeep : 2, KEEP_FROM = 0.03, GRAY_TO = p.grayTo > 0 ? p.grayTo : 0.06, GRAY_DARK = Math.cbrt(C.darkY) + 0.05, REACH_C = p.reachC > 0 ? p.reachC : 0.08, GRAY_C = p.grayC >= 0 ? p.grayC : 3, GRAY_G = p.grayG >= 0 ? p.grayG : 0.15; // a little lighter than the dark stack without relief
    for (let k = 0; k < nc; k++) {
      const r = cand[k * 3], g = cand[k * 3 + 1], bl = cand[k * 3 + 2];
      const l = cb(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl);
      const m = cb(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl);
      const s = cb(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
      candLab[k * 3] = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
      candLab[k * 3 + 1] = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
      candLab[k * 3 + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
      const rE = r * Math.exp(-aW[0] * E), gE = g * Math.exp(-aW[1] * E), bE = bl * Math.exp(-aW[2] * E);
      candLE[k] = 0.2104542553 * cb(0.4122214708 * rE + 0.5363325363 * gE + 0.0514459929 * bE) + 0.7936177850 * cb(0.2119034982 * rE + 0.6806995451 * gE + 0.1073969566 * bE) - 0.0040720468 * cb(0.0883024619 * rE + 0.2817188376 * gE + 0.6299787005 * bE);
    }
    // Mixing by neighboring cells (p.mix: true; off by default): one layer of a strong filament is a big color step,
    // so in-between tones such as a dark brown are not available as a single combination. The error of
    // every cell is therefore passed on to its neighbors (error diffusion); over a few cells the average
    // matches the target. The light scatters in the relief above, so the single cells blend.
    //
    // The relief cannot follow single cells (it only compensates the smoothed brightness of the zone,
    // see below). So each cell is chosen at the relief thickness its unmixed choice would get, and the
    // whole error is passed on, brightness included. Otherwise mixing would alternate between
    // combinations of very different density and leave a brightness ripple from cell to cell.
    //
    // Mixed cells only look right where the relief above blurs them. With p.scatter and p.cell given, a
    // cell therefore mixes only as far as the relief over it is thick enough: fully from a blur radius of
    // one cell (MIX_FULL), not at all under a thin relief, where single cells would stay visible as dots.
    // Without scatter (smooth side faces the viewer) nothing blurs, so nothing is mixed.
    //
    // Off by default: a test print (100 mm, 0.4 mm nozzle, 0.75 mm cells) showed the mixed cells as
    // speckle even under 2 mm of relief. The relief blurs them far less than assumed here.
    // Line screen (p.screen, only with p.follow): one layer of a strong filament is a big color step, so a
    // tone between two stacks (a muted brown between "one" and "two" yellow layers, a gray between a reddish
    // and a bluish stack) otherwise falls to one side over a whole area and shows as a colored patch. Here
    // every fourth or every second ROW of cells takes the second stack, so the area averages to the tone in
    // between. Whole rows, not single cells: a nozzle prints lines well and dots badly. Only stacks of
    // similar lightness are paired (SCREEN_DL), because the relief cannot even out single rows.
    const SCREEN = follow && p.screen === true ? [0.125, 0.625, 0.375, 0.875] : null;
    const SCREEN_DL = p.screenDL > 0 ? p.screenDL : 0.08, SCREEN_MIN = 0.01, SCREEN_GAIN = p.screenGain > 0 ? p.screenGain : 0.5, labK = new Float64Array(3);
    // Skin screen (p.skinScreen, off without it): a pale tint such as skin lies between the bare carrier and a
    // stack that is far more colorful AND far darker, so the line screen above (similar lightness only) does
    // not apply and the tint comes out either pale or red. Here every fourth or every second row of cells takes
    // the colored stack anyway. The relief is then set for the mean of both rows (farY), not row by row, and
    // the rows are laid in after small islands were merged, so that step does not clump them into blocks.
    const FAR = SCREEN && p.skinScreen === true, FAR_DL = p.skinScreenDL > 0 ? p.skinScreenDL : 0.45, FAR_L = p.skinScreenL > 0 ? p.skinScreenL : 0.35, FAR_X0 = p.skinScreenFrom > 0 ? Math.round(bx * p.skinScreenFrom) : 0;
    const FAR_WL = p.skinScreenWL >= 0 ? p.skinScreenWL : 0.01;
    // Strength of the skin screen: the share of colored rows is multiplied by it before it is rounded to
    // whole rows (1 = as calculated, below paler, above redder; above 1 three of four rows are allowed).
    // skinScreenCols gives one strength per column band instead, left to right: the portrait test card
    // prints the levels side by side, and the level read off the print is then set as skinScreenGain.
    const FAR_G = p.skinScreenGain > 0 ? p.skinScreenGain : 1, FAR_COLS = Array.isArray(p.skinScreenCols) && p.skinScreenCols.length ? p.skinScreenCols : null;
    let FAR_W = -1; // the bare carrier: no layer of any filament (only without key filaments)
    if (FAR && !hasKey) for (let k = 0; k < nc && FAR_W < 0; k++) { let n = 0; for (let q = 0; q < nb; q++) n += digits[k * nb + q]; if (!n) FAR_W = k; } // only right of FAR_X0: the portrait test card shows both ways side by side
    const farK = FAR ? new Int32Array(bx * by).fill(-1) : null, farF = FAR ? new Float32Array(bx * by) : null, farBase = FAR ? new Int32Array(bx * by) : null, farY = FAR ? new Float32Array(bx * by).fill(NaN) : null;
    // Oklab of a color under e mm of carrier; a and b scaled to the lightness refL (the relief sets the lightness)
    const labAt = function (r, g, bl, e, refL) {
      if (e > 0) { r *= Math.exp(-aW[0] * e); g *= Math.exp(-aW[1] * e); bl *= Math.exp(-aW[2] * e); }
      const l = cb(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl);
      const m = cb(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl);
      const s = cb(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
      const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, hs = refL > 0 && L > 1e-6 ? refL / L : 1;
      labK[0] = L; labK[1] = hs * (1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s); labK[2] = hs * (0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s);
    };
    // The stacks next to a stack (by layers that differ, summed over the filaments: from..to), in rising order.
    // Found once per stack that is asked for, not once per cell: the line screen asks for every cell.
    const nextTo = function (cache, a, from, to, sameKey) {
      let l = cache[a];
      if (l) return l;
      const list = [];
      for (let k = 0; k < nc; k++) {
        if (sameKey && candKey[k] !== candKey[a]) continue;
        let step = 0; for (let n = 0; n < nb; n++) step += Math.abs(digits[k * nb + n] - digits[a * nb + n]);
        if (step >= from && step <= to) list.push(k);
      }
      return (cache[a] = Int32Array.from(list));
    };
    const near1 = SCREEN ? new Array(nc) : null, near2 = FAR ? new Array(nc) : null;
    const scatterOn = p.scatter > 0 && p.cell > 0, MIX_FULL = 1;
    const mix = p.mix === true && bx * by > 1 && (scatterOn || p.scatter === undefined);
    const errC = mix ? new Float32Array(bx * by * 3) : null;
    /**
     * Stack choice "pixel" (p.match: 'pixel'), for a set with a measured table of its stacks: every cell gets,
     * on its own, the stack whose color is nearest to the cell's color (Oklab). No rule on top, no smoothing, no merging of small areas: the table says what a
     * stack looks like, so the nearest one is the right one. Of two equally near the one with fewer layers.
     */
    const PIXEL = p.match === 'pixel' && !follow;
    const pixLayers = PIXEL ? new Uint8Array(nc) : null;
    if (PIXEL) for (let k = 0; k < nc; k++) { let n = 0; for (let q = 0; q < nb; q++) n += digits[k * nb + q]; pixLayers[k] = n; }
    const okl = function (r, g, bl, o) {
      const l = cb(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl), m = cb(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl), q = cb(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
      o[0] = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * q; o[1] = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * q; o[2] = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * q;
    };
    // The stack is rated as it is, without the relief (p.pixL: weight of the lightness, 1 without it): a tone
    // between the bare carrier and a far stronger stack (skin, a pale shirt) then goes to the stack of its hue
    // instead of staying white, and a dark tone gets the many layers that make it dark.
    // A tone with hardly any color of its own (gray, beige, fur: Oklab chroma below p.pixGray0, fading out up to
    // p.pixGray1) is rated the other way: every stack under the relief that brings it to the tone's brightness.
    // A gray then stays on the bare carrier and gets its darkness from the relief, a black gets the dark
    // stack, and no gray turns into the green or violet stack that happens to be as light as it. That is what
    // the files of the maker's own lithophane tool show: the white above one and the same stack is thin
    // where the image is light and thick where it is dark.
    const PIX_G0 = p.pixGray0 >= 0 ? p.pixGray0 : 0.03, PIX_G1 = p.pixGray1 > PIX_G0 ? p.pixGray1 : PIX_G0 + 0.02;
    const pT = [0, 0, 0], pK = [0, 0, 0], PIX_L = p.pixL >= 0 ? p.pixL : 1, pixLab = PIXEL ? new Float64Array(nc * 3) : null;
    if (PIXEL) for (let k = 0; k < nc; k++) { okl(cand[k * 3], cand[k * 3 + 1], cand[k * 3 + 2], pK); pixLab[k * 3] = pK[0]; pixLab[k * 3 + 1] = pK[1]; pixLab[k * 3 + 2] = pK[2]; }
    // the stack whose color under e mm of carrier is nearest to the color itself
    const nearestUnder = function (tr, tg, tb, e) {
      okl(tr, tg, tb, pT);
      const w0 = Math.exp(-aW[0] * e), w1 = Math.exp(-aW[1] * e), w2 = Math.exp(-aW[2] * e);
      let best = 0, bd = Infinity;
      for (let k = 0; k < nc; k++) {
        okl(cand[k * 3] * w0, cand[k * 3 + 1] * w1, cand[k * 3 + 2] * w2, pK);
        const dL = pK[0] - pT[0], dA = pK[1] - pT[1], dB = pK[2] - pT[2], d = PIX_L * dL * dL + dA * dA + dB * dB + 2e-6 * pixLayers[k];
        if (d < bd) { bd = d; best = k; }
      }
      return best;
    };
    // palette entries whose stack is among the candidates (fewer color layers allowed: the others are left out)
    let palK = null;
    if (PAL) {
      const at = {};
      for (let k = 0; k < nc; k++) { let key = 0, rest = 0; for (let q = 0; q < nb; q++) { if (q < 3) key = key * 16 + digits[k * nb + q]; else rest += digits[k * nb + q]; } if (!rest) at[key] = k; }
      palK = new Int32Array(PAL.length / 6);
      for (let i = 0; i < palK.length; i++) { const k = at[(PAL[i * 6 + 3] * 16 + PAL[i * 6 + 4]) * 16 + PAL[i * 6 + 5]]; palK[i] = k === undefined ? -1 : k; }
    }
    const labF = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
    // the palette's entry for a color: the smallest delta E 94; -1 without one
    const nearestEntry = function (r, g, b) {
      const x = labF((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), y = labF(r * 0.2126 + g * 0.7152 + b * 0.0722), z = labF((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
      const L = 116 * y - 16, A = 500 * (x - y), B = 200 * (y - z), c1 = Math.sqrt(A * A + B * B), sc = 1 + 0.045 * c1, sh = 1 + 0.015 * c1;
      let best = -1, bd = Infinity;
      for (let i = 0; i < palK.length; i++) {
        if (palK[i] < 0) continue;
        const dL = L - PAL[i * 6], dA = A - PAL[i * 6 + 1], dB = B - PAL[i * 6 + 2], dC = c1 - Math.sqrt(PAL[i * 6 + 1] * PAL[i * 6 + 1] + PAL[i * 6 + 2] * PAL[i * 6 + 2]);
        const dH2 = Math.max(0, dA * dA + dB * dB - dC * dC), d = dL * dL + (dC / sc) * (dC / sc) + dH2 / (sh * sh);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    };
    // p.paletteLin (linear r, g, b per entry: the stack as measured against the light, relative to white): the
    // preview shows every cell as its entry under the relief above it, turned into a picture color by CL.viewLin.
    // So the table that chooses the stack also draws it.
    const VIEW = PAL && p.paletteLin && p.paletteLin.length === PAL.length / 2 ? p.paletteLin : null, entryOf = VIEW ? new Int16Array(bx * by) : null, view3 = [0, 0, 0];
    // With such a table every stack stands for several picture colors: itself, and itself under more white, in
    // VIEW_LV steps up to p.paletteSpan of the relief range (a maker's table lists a stack several times the same
    // way). A cell gets the stack of the nearest of all these colors (delta E 94), and the preview shows that
    // color; the relief follows the image's brightness. p.paletteBare: true knows each stack once, bare.
    const VIEW_LV = VIEW && p.paletteBare !== true ? 9 : 1, VIEW_SPAN = isFinite(p.paletteSpan) ? Math.max(0, Math.min(1, p.paletteSpan)) : 0.75, viewLab = VIEW ? new Float32Array(VIEW_LV * palK.length * 3) : null, lvOf = VIEW ? new Uint8Array(bx * by) : null, lvW = new Float32Array(VIEW_LV * 3);
    for (let lv = 0; lv < VIEW_LV; lv++) { const e = VIEW_LV > 1 ? E * VIEW_SPAN * lv / (VIEW_LV - 1) : 0; lvW[lv * 3] = Math.exp(-aW[0] * e); lvW[lv * 3 + 1] = Math.exp(-aW[1] * e); lvW[lv * 3 + 2] = Math.exp(-aW[2] * e); }
    if (viewLab) for (let lv = 0; lv < VIEW_LV; lv++) for (let i = 0; i < palK.length; i++) { CL.viewLab(VIEW[i * 3] * lvW[lv * 3], VIEW[i * 3 + 1] * lvW[lv * 3 + 1], VIEW[i * 3 + 2] * lvW[lv * 3 + 2], view3); const o = (lv * palK.length + i) * 3; viewLab[o] = view3[0]; viewLab[o + 1] = view3[1]; viewLab[o + 2] = view3[2]; }
    // the same colors sorted by lightness, for the search below: number, L, a, b, chroma and a trace of the layer count
    const viewOrd = [];
    if (viewLab) for (let q = 0; q < VIEW_LV * palK.length; q++) if (palK[q % palK.length] >= 0) viewOrd.push(q);
    viewOrd.sort(function (x, y) { return viewLab[x * 3] - viewLab[y * 3] || x - y; });
    const viewL = Float64Array.from(viewOrd, function (q) { return viewLab[q * 3]; }), viewA = Float64Array.from(viewOrd, function (q) { return viewLab[q * 3 + 1]; }), viewB = Float64Array.from(viewOrd, function (q) { return viewLab[q * 3 + 2]; });
    const viewC = Float64Array.from(viewOrd, function (q) { return Math.sqrt(viewLab[q * 3 + 1] * viewLab[q * 3 + 1] + viewLab[q * 3 + 2] * viewLab[q * 3 + 2]); });
    const viewN = Float64Array.from(viewOrd, function (q) { const i = q % palK.length; return 1e-4 * (PAL[i * 6 + 3] + PAL[i * 6 + 4] + PAL[i * 6 + 5]); });
    // the nearest of all stacks and levels: level * entries + entry; -1 without one. Photos repeat their colors,
    // so the answer is kept per color (8 bits a channel of the square root, finer than the photo's own steps).
    const viewSeen = new Map();
    const nearestView = function (r, g, b) {
      const key = (Math.round(Math.sqrt(r) * 255) << 16) | (Math.round(Math.sqrt(g) * 255) << 8) | Math.round(Math.sqrt(b) * 255), seen = viewSeen.get(key);
      if (seen !== undefined) return seen;
      const hit = nearestViewRaw(r, g, b); viewSeen.set(key, hit); return hit;
    };
    const nearestViewRaw = function (r, g, b) {
      const x = labF((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), y = labF(r * 0.2126 + g * 0.7152 + b * 0.0722), z = labF((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
      const L = 116 * y - 16, A = 500 * (x - y), B = 200 * (y - z), c1 = Math.sqrt(A * A + B * B), sc = 1 + 0.045 * c1, sh = 1 + 0.015 * c1;
      // The entries stand sorted by lightness (viewOrd). The search starts at the color's own lightness and goes
      // outward on both sides; once the difference in lightness alone is larger than the best distance so far,
      // nothing further out can be nearer. Of equally near entries the first of the table wins.
      const n = viewOrd.length;
      let best = -1, bd = Infinity, hi = 0, top = n;
      while (hi < top) { const mid = (hi + top) >> 1; if (viewL[mid] < L) hi = mid + 1; else top = mid; }
      let lo = hi - 1;
      while (lo >= 0 || hi < n) {
        const dl = lo >= 0 ? L - viewL[lo] : Infinity, dh = hi < n ? viewL[hi] - L : Infinity;
        const s = dl < dh ? lo-- : hi++, dL = dl < dh ? dl : dh;
        if (dL * dL > bd) break;
        const dA = A - viewA[s], dB = B - viewB[s], dC = c1 - viewC[s];
        const dH2 = Math.max(0, dA * dA + dB * dB - dC * dC), d = dL * dL + (dC / sc) * (dC / sc) + dH2 / (sh * sh) + viewN[s];
        if (d < bd || (d === bd && viewOrd[s] < best)) { bd = d; best = viewOrd[s]; }
      }
      return best;
    };
    const nearestPixel = function (tr, tg, tb) {
      okl(tr, tg, tb, pT);
      const tL = pT[0], tA = pT[1], tB = pT[2], ch = Math.sqrt(tA * tA + tB * tB);
      // share of the rating "stack as it is"; the rest rates the stack under the relief that matches the brightness
      const wB = ch >= PIX_G1 ? 1 : ch <= PIX_G0 ? 0 : (ch - PIX_G0) / (PIX_G1 - PIX_G0), lY = wB < 1 ? Math.log(LR * tr + LG * tg + LB * tb) : 0;
      let best = 0, bd = Infinity;
      for (let k = 0; k < nc; k++) {
        const dL = pixLab[k * 3] - tL, dA = pixLab[k * 3 + 1] - tA, dB = pixLab[k * 3 + 2] - tB;
        let d = PIX_L * dL * dL + dA * dA + dB * dB;
        if (wB < 1) {
          let e = eOf(Math.log(candY[k]) - lY);
          if (!(e > 0)) e = 0; else if (e > E) e = E;
          okl(cand[k * 3] * Math.exp(-aW[0] * e), cand[k * 3 + 1] * Math.exp(-aW[1] * e), cand[k * 3 + 2] * Math.exp(-aW[2] * e), pK);
          const eL = pK[0] - tL, eA = pK[1] - tA, eB = pK[2] - tB;
          d = wB * d + (1 - wB) * (eL * eL + eA * eA + eB * eB);
        }
        d += 2e-6 * pixLayers[k];
        if (d < bd) { bd = d; best = k; }
      }
      return best;
    };
    const lim3 = function (x) { return x > 0.25 ? 0.25 : x < -0.25 ? -0.25 : x; };
    for (let bj = 0; bj < by; bj++) for (let bi = 0; bi < bx; bi++) {
      const b = bj * bx + bi;
      const r0 = Math.max(1e-4, tgt[b * 3]), g0 = Math.max(1e-4, tgt[b * 3 + 1]), b0 = Math.max(1e-4, tgt[b * 3 + 2]);
      if (PAL) { const n1 = 1 / Math.max(1, cnt[b]), r1 = Math.min(1, imgT[b * 3] * n1), g1 = Math.min(1, imgT[b * 3 + 1] * n1), b1 = Math.min(1, imgT[b * 3 + 2] * n1), hit = viewLab ? nearestView(r1, g1, b1) : nearestEntry(r1, g1, b1), en = hit < 0 ? -1 : hit % palK.length; choice[b] = en < 0 ? 0 : palK[en]; if (entryOf) { entryOf[b] = en; lvOf[b] = hit < 0 ? 0 : (hit / palK.length) | 0; } continue; }
      if (PIX_IMG) { const n1 = 1 / Math.max(1, cnt[b]); choice[b] = nearestUnder(Math.max(1e-4, imgT[b * 3] * n1), Math.max(1e-4, imgT[b * 3 + 1] * n1), Math.max(1e-4, imgT[b * 3 + 2] * n1), p.pixBare === true ? 0 : imgCellE[b] * n1); continue; }
      if (PIXEL) { choice[b] = nearestPixel(r0, g0, b0); continue; }
      if (follow) {
        hueCell = b;
        const eC = cellE[b] / Math.max(1, cnt[b]), k1 = nearest(r0, g0, b0, eC);
        hueCell = -1;
        choice[b] = k1;
        if (!SCREEN) continue;
        // Line screen: where the color lies between two stacks, single rows of cells take the second one
        labAt(r0, g0, b0, 0, 0); const tL = labK[0], tA = labK[1], tB = labK[2];
        labAt(cand[k1 * 3], cand[k1 * 3 + 1], cand[k1 * 3 + 2], eC, tL); const L1 = labK[0], a1 = labK[1], b1 = labK[2];
        const dA = tA - a1, dB = tB - b1, d1 = dA * dA + dB * dB;
        if (d1 < SCREEN_MIN * SCREEN_MIN) continue;
        let k2 = -1, f2 = 0, res2 = d1 * SCREEN_GAIN;
        const n1 = nextTo(near1, k1, 1, 1, false); // only the next stack: one layer of one filament more or less
        for (let qi = 0; qi < n1.length; qi++) {
          const k = n1[qi];
          labAt(cand[k * 3], cand[k * 3 + 1], cand[k * 3 + 2], eC, tL);
          if (Math.abs(labK[0] - L1) > SCREEN_DL) continue;
          const vx = labK[1] - a1, vy = labK[2] - b1, vv = vx * vx + vy * vy;
          if (vv < 1e-8) continue;
          let fr = (dA * vx + dB * vy) / vv;
          if (fr <= 0) continue; if (fr > 0.5) fr = 0.5;
          const ex = dA - fr * vx, ey = dB - fr * vy, res = ex * ex + ey * ey;
          if (res < res2) { res2 = res; k2 = k; f2 = fr; }
        }
        if (k2 >= 0 && SCREEN[bj & 3] < f2) choice[b] = k2;
        const farG = !FAR ? 0 : FAR_COLS ? FAR_COLS[Math.min(FAR_COLS.length - 1, (bi * FAR_COLS.length / bx) | 0)] : FAR_G;
        if (farG > 0 && bi >= FAR_X0 && tL >= FAR_L && tA * tA + tB * tB >= GRAY_TO * GRAY_TO) {
          // Two bases are tried: the stack chosen above and the bare carrier. The carrier as the base keeps a
          // face in one piece: without it a tone at the border between two stacks (white and one yellow layer,
          // say) got a plain patch of the second stack in the middle of the lined area.
          // Among the pairs that match the color, the one whose two stacks are closest in lightness wins
          // (FAR_WL): its rows hardly show, where carrier next to red shows as stripes.
          let kf = -1, ff = 0, kb = -1, resF = d1 * SCREEN_GAIN, rank = Infinity;
          for (let t = 0; t < 2; t++) {
            const kB = t ? k1 : FAR_W;
            if (kB < 0 || (!t && kB === k1) || (t && k2 >= 0)) continue;
            labAt(cand[kB * 3], cand[kB * 3 + 1], cand[kB * 3 + 2], eC, tL);
            const LB = labK[0], aB = labK[1], bB = labK[2], dAB = tA - aB, dBB = tB - bB;
            const n2 = nextTo(near2, kB, 1, 2, true);
            for (let qi = 0; qi < n2.length; qi++) {
              const k = n2[qi];
              labAt(cand[k * 3], cand[k * 3 + 1], cand[k * 3 + 2], eC, tL);
              const dLp = labK[0] - LB;
              if (Math.abs(dLp) > FAR_DL) continue;
              const vx = labK[1] - aB, vy = labK[2] - bB, vv = vx * vx + vy * vy;
              if (vv < 1e-8) continue;
              let fr = farG * (dAB * vx + dBB * vy) / vv;
              if (fr <= 0.125) continue; fr = fr > 0.375 ? (farG > 1 && fr > 0.625 ? 0.75 : 0.5) : 0.25; // whole rows: every fourth or every second
              const ex = dAB - fr * vx, ey = dBB - fr * vy, res = ex * ex + ey * ey;
              if (res < resF && res + FAR_WL * dLp * dLp < rank) { rank = res + FAR_WL * dLp * dLp; kf = k; ff = fr; kb = kB; }
            }
          }
          if (kf >= 0) { choice[b] = kb; farK[b] = kf; farF[b] = ff; farBase[b] = kb; farY[b] = Math.log((1 - ff) * candY[kb] + ff * candY[kf]); }
        }
        continue;
      }
      const k0 = nearest(r0, g0, b0); // the choice without mixing
      if (!mix) { choice[b] = k0; continue; }
      // relief this neighborhood gets: the one that matches the unmixed choice
      let e = eOf(Math.log(candY[k0] / (LR * r0 + LG * g0 + LB * b0)));
      if (!(e > 0)) e = 0; else if (e > E) e = E;
      // share of mixing this cell takes part in: 0 under a thin relief, 1 where the relief blurs a whole cell
      const wm = scatterOn ? Math.min(1, p.scatter * (p.tmin + e) / p.cell / MIX_FULL) : 1;
      const tr = Math.max(1e-4, r0 + wm * errC[b * 3]), tg = Math.max(1e-4, g0 + wm * errC[b * 3 + 1]), tb = Math.max(1e-4, b0 + wm * errC[b * 3 + 2]);
      const k = wm > 0.02 ? nearest(tr, tg, tb, e) : k0;
      choice[b] = k;
      const er = wm * lim3(tr - cand[k * 3] * Math.exp(-aW[0] * e)), eg = wm * lim3(tg - cand[k * 3 + 1] * Math.exp(-aW[1] * e)), eb = wm * lim3(tb - cand[k * 3 + 2] * Math.exp(-aW[2] * e));
      const pass = function (x, y, f) {
        if (x < 0 || x >= bx || y >= by) return;
        const o = (y * bx + x) * 3;
        errC[o] += er * f; errC[o + 1] += eg * f; errC[o + 2] += eb * f;
      };
      pass(bi + 1, bj, 7 / 16); pass(bi - 1, bj + 1, 3 / 16); pass(bi, bj + 1, 5 / 16); pass(bi + 1, bj + 1, 1 / 16);
    }

    // Without mixing: merge small islands into their surroundings. A patch of fewer than ISLAND cells with
    // its own combination is below what prints cleanly (a few nozzle widths, with a filament change for
    // each) and shows as speckle; its color detail is lost, the brightness detail stays in the relief.
    // Each small island takes the combination it shares the longest border with, one after another and
    // smallest first, so a cluster of tiny ones merges step by step instead of just swapping places.
    const ISLAND_MM2 = p.islandArea > 0 ? p.islandArea : 1;
    if (!mix && !PIXEL) {
      // at least 4 cells, and with small cells as many as make up ISLAND_MM2: the nozzle does not get finer with them
      const ISLAND = p.island >= 1 ? Math.round(p.island) : Math.max(4, p.cell > 0 ? Math.round(ISLAND_MM2 / (p.cell * p.cell)) : 4), N = bx * by;
      const around = function (c, fn) {
        const ci = c % bx, cj = (c / bx) | 0;
        if (ci > 0) fn(c - 1);
        if (ci < bx - 1) fn(c + 1);
        if (cj > 0) fn(c - bx);
        if (cj < by - 1) fn(c + bx);
      };
      // Every round that changes anything lowers the number of patches, so this ends; 32 is a safety cap.
      for (let round = 0; round < 32; round++) {
        const comp = new Int32Array(N).fill(-1), sizes = [], cells = [];
        for (let c0 = 0; c0 < N; c0++) {
          if (comp[c0] >= 0) continue;
          const id = sizes.length, me = choice[c0], list = [c0];
          comp[c0] = id;
          for (let q = 0; q < list.length; q++) around(list[q], function (d) { if (comp[d] < 0 && choice[d] === me) { comp[d] = id; list.push(d); } });
          sizes.push(list.length); cells.push(list.length < ISLAND ? list : null);
        }
        const order = [];
        for (let id = 0; id < sizes.length; id++) if (sizes[id] < ISLAND) order.push(id);
        order.sort(function (x, y) { return sizes[x] - sizes[y] || x - y; });
        const grown = new Uint8Array(sizes.length);
        let changed = false;
        for (let o = 0; o < order.length; o++) {
          const id = order[o], list = cells[id];
          if (grown[id]) continue; // a neighbor merged into it this round: measure it again next round
          const m = new Map();
          for (let q = 0; q < list.length; q++) around(list[q], function (d) { if (comp[d] !== id) m.set(choice[d], (m.get(choice[d]) || 0) + 1); });
          let best = -1, len = 0;
          m.forEach(function (v, k) { if (v > len || (v === len && k < best)) { len = v; best = k; } });
          if (best < 0) continue; // the whole image is one combination
          // each merge takes effect at once, so later islands of this round see their new neighbors
          for (let q = 0; q < list.length; q++) choice[list[q]] = best;
          for (let q = 0; q < list.length; q++) around(list[q], function (d) { if (choice[d] === best) grown[comp[d]] = 1; });
          grown[id] = 1; changed = true;
        }
        if (!changed) break;
      }
    }
    // Hairlines (p.follow): a row or column of cells only one cell wide whose stack is much lighter
    // than the stacks on both sides, such as a faint reflection along a black edge that gets the bare carrier.
    // One nozzle width of a very different density does not print as that: light leaks in from the sides, and a
    // slot without color in a dark area glares. Such a cell takes the stack next to it; the line itself stays
    // in the relief, which gets thinner or thicker there. Stacks of similar lightness are left alone (HAIR_DL),
    // so fine color detail and the rows of the line screen stay.
    // Only light in dark: a dark hairline in a light area (lettering, an outline) is detail and prints as such.
    if (follow && p.hair !== false && bx > 2 && by > 2) {
      const HAIR_DL = p.hairDL > 0 ? p.hairDL : 0.2;
      for (let pass = 0; pass < 2; pass++) {
        const old = Int32Array.from(choice);
        for (let bj = 0; bj < by; bj++) for (let bi = 0; bi < bx; bi++) {
          const c = bj * bx + bi, l = candLab[old[c] * 3];
          for (let dir = 0; dir < 2; dir++) {
            const a = dir ? (bj > 0 ? c - bx : -1) : (bi > 0 ? c - 1 : -1), b = dir ? (bj < by - 1 ? c + bx : -1) : (bi < bx - 1 ? c + 1 : -1);
            if (a < 0 || b < 0) continue;
            const la = candLab[old[a] * 3], lb = candLab[old[b] * 3];
            if (l - la > HAIR_DL && l - lb > HAIR_DL) { choice[c] = Math.abs(la - l) < Math.abs(lb - l) ? old[a] : old[b]; break; }
          }
        }
      }
    }

    // Skin screen: lay the rows in now (see FAR above). A cell whose stack was changed since keeps what it got.
    if (FAR) for (let bj = 0; bj < by; bj++) for (let bi = 0; bi < bx; bi++) {
      const b = bj * bx + bi;
      if (farK[b] < 0) continue;
      if (choice[b] !== farBase[b]) { farY[b] = NaN; continue; }
      if (SCREEN[bj & 3] < farF[b]) choice[b] = farK[b];
    }
    // With mixing: drop filament/layer slots that hardly any cell uses. Error diffusion now and then emits
    // a combination with one more layer; a slot used by a handful of scattered cells would still cost a
    // full filament change in that layer. Cells in such a slot (at most 0.5 % of all cells use it) move to
    // the nearest combination that needs none. The empty combination uses no slot, so one always exists.
    if (mix) {
      const Lz = C.zone || p.bands.reduce(function (a, bd) { return a + bd.n; }, 0), N = bx * by, rareMax = Math.max(1, Math.floor(N * 0.005));
      const slots = function (k, fn) { // same from/to rule as the block below
        let pos = 0, off = 0;
        for (let b = 0; b < nb; b++) {
          const n = digits[k * nb + b], st = C.zone ? pos : off;
          for (let q = st; q < st + n; q++) fn(b * Lz + q);
          pos += n; off += p.bands[b].n;
        }
      };
      for (let round = 0; round < 4; round++) {
        const use = new Uint32Array(nb * Lz);
        for (let c = 0; c < N; c++) slots(choice[c], function (o) { use[o]++; });
        const bad = new Uint8Array(nc);
        for (let k = 0; k < nc; k++) slots(k, function (o) { if (use[o] <= rareMax) bad[k] = 1; });
        const to = new Int32Array(nc).fill(-2); // replacement per combination, found once per round
        let any = false;
        for (let c = 0; c < N; c++) {
          const me = choice[c];
          if (!bad[me]) continue;
          if (to[me] === -2) {
            let best = -1, bd = Infinity;
            for (let k = 0; k < nc; k++) {
              if (bad[k]) continue;
              const dL = candLab[k * 3] - candLab[me * 3], dA = candLab[k * 3 + 1] - candLab[me * 3 + 1], dB = candLab[k * 3 + 2] - candLab[me * 3 + 2];
              const d = dL * dL + dA * dA + dB * dB;
              if (d < bd) { bd = d; best = k; }
            }
            to[me] = best;
          }
          if (to[me] >= 0) { choice[c] = to[me]; any = true; }
        }
        if (!any) break;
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
    const rawY = function (c) { return FAR && farY[c] === farY[c] ? farY[c] : Math.log(candY[choice[c]]); };
    for (let c = 0; c < bx * by; c++) zoneY[c] = rawY(c) + candKey[choice[c]];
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
    // A step far larger than one color layer (gray: no layers next to one of each color) has to reach the
    // relief, or the cells on both sides of it come out much too bright and too dark. So the smoothing may
    // move a cell's value only by SOFT_MAX (ln brightness).
    const SOFT_MAX = 0.25;
    if (soft > 0) for (let c = 0; c < bx * by; c++) {
      const raw = rawY(c) + candKey[choice[c]];
      if (zoneY[c] > raw + SOFT_MAX) zoneY[c] = raw + SOFT_MAX; else if (zoneY[c] < raw - SOFT_MAX) zoneY[c] = raw - SOFT_MAX;
    }
    if (hasKey) for (let c = 0; c < bx * by; c++) zoneY[c] -= candKey[choice[c]];

    // Scatter in the preview (p.scatter and p.cell given): the relief above the color zone spreads the light
    // sideways, the more the thicker it is. So under a thick relief (dark areas) single color cells blur
    // into their neighbors, under a thin one they stay crisp. Modeled as an average of the zone colors
    // over a radius of p.scatter × relief thickness; p.cell is the cell size in mm. This is an estimate,
    // not a measured value, and it only applies when the relief faces the viewer.
    const blurLv = [];
    if (scatterOn) {
      const base = new Float32Array(bx * by * 3);
      for (let c = 0; c < bx * by; c++) { const k = choice[c] * 3; base[c * 3] = cand[k]; base[c * 3 + 1] = cand[k + 1]; base[c * 3 + 2] = cand[k + 2]; }
      blurLv.push(base);
      for (let r = 1; r <= 3; r++) blurLv.push(boxBlur(boxBlur(base, bx, by, r), bx, by, r));
    }

    // Relief per pixel: what the smoothed color zone leaves to do for the brightness of the pixel
    const relief = new Float32Array(w * H), sim = new Float32Array(w * H * 3);
    // show: the preview as it is drawn (CL.showLin); sim stays the color the stacks were chosen for, which all ratings read
    const show = VIEW ? new Float32Array(w * H * 3).fill(-1) : null, show3 = [0, 0, 0]; // without a table: sim is drawn
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < w; i++) {
        let fx = (i + 0.5) / mB - 0.5, fy = (j + 0.5) / mB - 0.5;
        if (fx < 0) fx = 0; if (fy < 0) fy = 0;
        let x0 = fx | 0, y0 = fy | 0;
        if (x0 > bx - 1) x0 = bx - 1; if (y0 > by - 1) y0 = by - 1;
        const x1 = x0 < bx - 1 ? x0 + 1 : x0, y1 = y0 < by - 1 ? y0 + 1 : y0;
        const tx = Math.min(1, fx - x0), ty = Math.min(1, fy - y0);
        const zy = zoneY[y0 * bx + x0] * (1 - tx) * (1 - ty) + zoneY[y0 * bx + x1] * tx * (1 - ty) + zoneY[y1 * bx + x0] * (1 - tx) * ty + zoneY[y1 * bx + x1] * tx * ty;
        let e = PIX_IMG ? imgE[j * w + i] : eOf(zy - Math.log(Math.max(1e-5, pixY[j * w + i])));
        if (follow) {
          // The layers were chosen under the relief of the image; the relief then makes up what they leave
          // too light or too dark, pixel by pixel. Without that every cell whose stack is a little off shows
          // as a block (tried: the preview turned into tiles and thin objects fell apart). p.followFix (mm)
          // limits how far the relief may leave the image's own for it: calmer to print, blockier to look at.
          const e0 = pixE[j * w + i];
          if (e > e0 + FOLLOW_FIX) e = e0 + FOLLOW_FIX; else if (e < e0 - FOLLOW_FIX) e = e0 - FOLLOW_FIX;
        }
        if (!(e > 0)) e = 0; else if (e > E) e = E;
        relief[j * w + i] = e;
      }
    }
    // Thin peaks (p.thin, p.rise, both in mm; needs p.cell): a dark line in the image becomes a wall as
    // narrow as the line and as high as the relief goes. The nozzle knocks against such walls and pulls
    // strings between them. So whatever is narrower than p.thin may stand at most p.rise above the relief
    // that is left when it is taken away (an erosion followed by a dilation). The line gets lighter by
    // that; the preview below shows it as it is then printed. Grooves stay: they hurt no print.
    // Calm relief (p.calm): a single pixel that sticks out above or sinks below all 8 around it is brought back
    // to the highest or lowest of them. That is noise and grain of the image; it prints as a dot and makes the
    // nozzle knock. Everything two pixels and more in any direction (lines, edges, lettering) has a neighbor
    // of its own height and stays exactly as it is, so nothing gets softer.
    if (p.calm === true && E > 0 && w > 2 && H > 2) {
      const src = Float32Array.from(relief);
      for (let j = 1; j < H - 1; j++) for (let i = 1; i < w - 1; i++) {
        let lo = Infinity, hi = -Infinity;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!dj && !di) continue; const x = src[(j + dj) * w + i + di]; if (x < lo) lo = x; if (x > hi) hi = x; }
        const x = src[j * w + i]; if (x > hi) relief[j * w + i] = hi; else if (x < lo) relief[j * w + i] = lo;
      }
      // Then the ripple: every pixel becomes the mean of those around it (2 pixels to each side) that are at
      // about its own height (within CALM_MM, about one layer). A ripple smaller than a layer does not print as
      // a ripple: the slicer rounds it to layers, and a surface that wavers around a layer boundary comes out
      // dotted. Across a real step nothing is averaged, so edges stay as steep and exactly where they are.
      const CALM_MM = p.calmMm > 0 ? p.calmMm : 0.15, s2 = new Float32Array(w * H);
      for (let pass = 0, np = p.calmN > 0 ? p.calmN : 3; pass < np; pass++) { s2.set(relief);for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) {
        const x = s2[j * w + i]; let sum = 0, n = 0;
        for (let dj = -2; dj <= 2; dj++) { const y = j + dj; if (y < 0 || y >= H) continue;
          for (let di = -2; di <= 2; di++) { const xx = i + di; if (xx < 0 || xx >= w) continue; const v = s2[y * w + xx]; if (v - x <= CALM_MM && x - v <= CALM_MM) { sum += v; n++; } } }
        relief[j * w + i] = sum / n;
      } }
    }
    if (p.thin > 0 && p.cell > 0 && E > 0) {
      const rad = Math.max(1, Math.round(p.thin / (p.cell / mB) / 2)), rise = p.rise >= 0 ? p.rise : 0.6;
      const runs = function (src, len, lines, step, lineStep, min, lo, hi) {
        if (lo === undefined) { lo = -rad; hi = rad; }
        const out = new Float32Array(src.length);
        for (let l = 0; l < lines; l++) for (let i = 0; i < len; i++) {
          let v = min ? Infinity : -Infinity;
          for (let d = lo; d <= hi; d++) {
            const x = i + d < 0 ? 0 : i + d >= len ? len - 1 : i + d, s = src[l * lineStep + x * step];
            if (min ? s < v : s > v) v = s;
          }
          out[l * lineStep + i * step] = v;
        }
        return out;
      };
      // First what is narrower than the nozzle itself (p.thin across, at least 2 pixels): a ridge or a point one
      // pixel wide. The slicer cannot lay a line there; it leaves it out in one layer and prints a dot in the
      // next, which then hangs in the air ("floating regions") and strings. Such a ridge may stand one layer
      // (p.h) above what is left without it, no more.
      if (p.narrow !== false) {
        // p.narrowX (1 without it): the width that counts as printable, in nozzle widths. A slicer lays lines a
        // little wider than the nozzle (0.42 mm and more for 0.4 mm), so a ridge exactly as wide as the nozzle
        // is still left out in single layers; 1.5 asks for a ridge of three pixels at 0.2 mm.
        const k = Math.max(2, Math.round(p.thin * (p.narrowX > 1 ? p.narrowX : 1) / (p.cell / mB))) - 1, one = p.h > 0 ? p.h : 0.1;
        const o2 = runs(runs(runs(runs(relief, w, H, 1, w, true, 0, k), H, w, w, 1, true, 0, k), w, H, 1, w, false, -k, 0), H, w, w, 1, false, -k, 0);
        for (let q = 0; q < relief.length; q++) if (relief[q] > o2[q] + one) relief[q] = o2[q] + one;
      }
      const open = runs(runs(runs(runs(relief, w, H, 1, w, true), H, w, w, 1, true), w, H, 1, w, false), H, w, w, 1, false);
      for (let q = 0; q < relief.length; q++) if (relief[q] > open[q] + rise) relief[q] = open[q] + rise;
    }

    // The frame is the carrier at full thickness. A narrow rim loses about half of its light through its side:
    // FRAME_EDGE (red, green, blue) is what the photos of the printed test plate show (three lamps, frame against the
    // white shirt on the same photo: 0.30 / 0.25 / 0.19 at 1.5 mm) divided by what the white lets through at that depth.
    const FRAME_EDGE = [0.54, 0.47, 0.55];
    const frameSim = FRAME_EDGE.map(function (x, c) { return x * Math.exp(-aW[c] * E); });
    // Simulation per pixel. The picture color of every stack and level is worked out once (hitLin).
    const hitShow = viewLab ? new Float64Array(viewLab.length) : null, hitLin = viewLab ? new Float64Array(viewLab.length) : null, hitDone = viewLab ? new Uint8Array(viewLab.length / 3) : null;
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
        let cr = cand[k00] * w00 + cand[k10] * w10 + cand[k01] * w01 + cand[k11] * w11;
        let cg = cand[k00 + 1] * w00 + cand[k10 + 1] * w10 + cand[k01 + 1] * w01 + cand[k11 + 1] * w11;
        let cbl = cand[k00 + 2] * w00 + cand[k10 + 2] * w10 + cand[k01 + 2] * w01 + cand[k11 + 2] * w11;
        const e = relief[q];
        relief[q] = p.tmin + e;
        if (VIEW && viewLab && p.viewFine === true && mB > 1) {
          // p.viewFine: the cells are as wide as the nozzle, the preview stays as fine as the photo: every pixel as
          // the table color nearest to its own color
          const hit = nearestView(Math.min(1, data[q * 3]), Math.min(1, data[q * 3 + 1]), Math.min(1, data[q * 3 + 2]));
          if (hit >= 0) {
            if (!hitDone[hit]) {
              const en = (hit % palK.length) * 3, l = ((hit / palK.length) | 0) * 3;
              CL.viewLin(VIEW[en] * lvW[l], VIEW[en + 1] * lvW[l + 1], VIEW[en + 2] * lvW[l + 2], view3); hitLin[hit * 3] = view3[0]; hitLin[hit * 3 + 1] = view3[1]; hitLin[hit * 3 + 2] = view3[2]; hitDone[hit] = 1;
              CL.showLin(VIEW[en] * lvW[l], VIEW[en + 1] * lvW[l + 1], VIEW[en + 2] * lvW[l + 2], show3); hitShow[hit * 3] = show3[0]; hitShow[hit * 3 + 1] = show3[1]; hitShow[hit * 3 + 2] = show3[2];
            }
            sim[q * 3] = hitLin[hit * 3]; sim[q * 3 + 1] = hitLin[hit * 3 + 1]; sim[q * 3 + 2] = hitLin[hit * 3 + 2];
            show[q * 3] = hitShow[hit * 3]; show[q * 3 + 1] = hitShow[hit * 3 + 1]; show[q * 3 + 2] = hitShow[hit * 3 + 2]; continue;
          }
        }
        if (VIEW) {
          // each cell as the color its stack was chosen for; between the cell centers they run into each other
          const e00 = entryOf[y0 * bx + x0], e10 = entryOf[y0 * bx + x1], e01 = entryOf[y1 * bx + x0], e11 = entryOf[y1 * bx + x1];
          if (e00 >= 0 && e10 >= 0 && e01 >= 0 && e11 >= 0) {
            const c00 = y0 * bx + x0, c10 = y0 * bx + x1, c01 = y1 * bx + x0, c11 = y1 * bx + x1, l00 = lvOf[c00] * 3, l10 = lvOf[c10] * 3, l01 = lvOf[c01] * 3, l11 = lvOf[c11] * 3;
            const vr = VIEW[e00 * 3] * lvW[l00] * w00 + VIEW[e10 * 3] * lvW[l10] * w10 + VIEW[e01 * 3] * lvW[l01] * w01 + VIEW[e11 * 3] * lvW[l11] * w11, vg = VIEW[e00 * 3 + 1] * lvW[l00 + 1] * w00 + VIEW[e10 * 3 + 1] * lvW[l10 + 1] * w10 + VIEW[e01 * 3 + 1] * lvW[l01 + 1] * w01 + VIEW[e11 * 3 + 1] * lvW[l11 + 1] * w11, vb = VIEW[e00 * 3 + 2] * lvW[l00 + 2] * w00 + VIEW[e10 * 3 + 2] * lvW[l10 + 2] * w10 + VIEW[e01 * 3 + 2] * lvW[l01 + 2] * w01 + VIEW[e11 * 3 + 2] * lvW[l11 + 2] * w11;
            CL.viewLin(vr, vg, vb, view3); sim[q * 3] = view3[0]; sim[q * 3 + 1] = view3[1]; sim[q * 3 + 2] = view3[2];
            CL.showLin(vr, vg, vb, show3); show[q * 3] = show3[0]; show[q * 3 + 1] = show3[1]; show[q * 3 + 2] = show3[2]; continue;
          }
        }
        if (scatterOn) {
          // blur radius in cells for this pixel, blended between the precomputed levels 0..3
          let rho = p.scatter * (p.tmin + e) / p.cell;
          if (rho > 3) rho = 3;
          const l0 = rho | 0, l1 = l0 < 3 ? l0 + 1 : 3, f = rho - l0;
          const A = blurLv[l0], B = blurLv[l1];
          const o00 = (y0 * bx + x0) * 3, o10 = (y0 * bx + x1) * 3, o01 = (y1 * bx + x0) * 3, o11 = (y1 * bx + x1) * 3;
          const at = function (L, c) { return L[o00 + c] * w00 + L[o10 + c] * w10 + L[o01 + c] * w01 + L[o11 + c] * w11; };
          cr = at(A, 0) * (1 - f) + at(B, 0) * f; cg = at(A, 1) * (1 - f) + at(B, 1) * f; cbl = at(A, 2) * (1 - f) + at(B, 2) * f;
        }
        sim[q * 3] = cr * Math.exp(-aW[0] * e);
        sim[q * 3 + 1] = cg * Math.exp(-aW[1] * e);
        sim[q * 3 + 2] = cbl * Math.exp(-aW[2] * e);
      }
    }
    if (show) for (let q = 0; q < show.length; q++) if (show[q] < 0) show[q] = sim[q]; // no table color there: as calculated
    return {
      w: w, h: H, bx: bx, by: by, m: mB, mix: mix, counts: counts, lo: lo, hi: hi, zoneLayers: zoneLayers,
      relief: relief, sim: sim, show: show, contrast: 1 / K, toned: !!adapt,
      frameSim: frameSim,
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
  /** Mean over a (2r+1)² window, edges clamped. src: Float32Array(w*h*3), returns a new array. */
  function boxBlur(src, w, h, r) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    for (let pass = 0; pass < 2; pass++) {
      const a = pass ? tmp : src, o = pass ? out : tmp, len = pass ? h : w, lines = pass ? w : h;
      const step = pass ? w * 3 : 3, lineStep = pass ? 3 : w * 3;
      for (let l = 0; l < lines; l++) for (let c = 0; c < 3; c++) {
        const base = l * lineStep + c;
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += a[base + Math.min(len - 1, Math.max(0, i)) * step];
        for (let i = 0; i < len; i++) {
          o[base + i * step] = sum / (2 * r + 1);
          sum += a[base + Math.min(len - 1, i + r + 1) * step] - a[base + Math.max(0, i - r) * step];
        }
      }
    }
    return out;
  }

  CL.rate = function (img, sol, ref) {
    const n = img.w * img.h, cb = Math.cbrt, tone3 = [0, 0, 0];
    const K = Math.min(1 / sol.contrast, 1 / (ref || 12));
    // Mixed cells are meant to blend: a per-pixel comparison would count the dot pattern itself as error.
    // So with mixing, image and preview are both averaged over about one cell to each side first.
    let data = img.data, sim = sol.sim;
    if (sol.mix && sol.m > 0) {
      const r = sol.m;
      if (!img.blur || img.blur.r !== r) img.blur = { r: r, data: boxBlur(img.data, img.w, img.h, r) };
      data = img.blur.data; sim = boxBlur(sol.sim, img.w, img.h, r);
    }
    // Measured against the image as it is, not against the carrier-toned grays the solver may have had to
    // aim at (carrierTone): a setting that gets the grays neutral has to rate better than one that cannot.
    let sum = 0;
    for (let q = 0; q < n; q++) {
      const o = q * 3;
      CL.tone(K, data[o], data[o + 1], data[o + 2], tone3, 0);
      const tr = tone3[0], tg = tone3[1], tb = tone3[2];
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

  /**
   * The comparison of CL.rate per pixel instead of as one mean: dist = Oklab distance between the target and
   * the preview, dL = Oklab lightness of the preview minus that of the target (Float32Array(w*h) each). The
   * target is the same (the image toned to 1 : ref, or to the print's own range if that is less; ref 1 = always
   * the print's own range), and so is the averaging over about a cell when the solution mixes. The mean of
   * dist is CL.rate. For the deviation view and CL.grayGap.
   */
  CL.rateMap = function (img, sol, ref) {
    const n = img.w * img.h, cb = Math.cbrt, tone3 = [0, 0, 0], dist = new Float32Array(n), dLs = new Float32Array(n);
    const K = Math.min(1 / sol.contrast, 1 / (ref || 12));
    let data = img.data, sim = sol.sim;
    if (sol.mix && sol.m > 0) {
      const r = sol.m;
      if (!img.blur || img.blur.r !== r) img.blur = { r: r, data: boxBlur(img.data, img.w, img.h, r) };
      data = img.blur.data; sim = boxBlur(sol.sim, img.w, img.h, r);
    }
    for (let q = 0; q < n; q++) {
      const o = q * 3;
      CL.tone(K, data[o], data[o + 1], data[o + 2], tone3, 0);
      const tr = tone3[0], tg = tone3[1], tb = tone3[2];
      const sr = sim[o] > 0 ? sim[o] : 0, sg = sim[o + 1] > 0 ? sim[o + 1] : 0, sb = sim[o + 2] > 0 ? sim[o + 2] : 0;
      const l = cb(0.4122214708 * tr + 0.5363325363 * tg + 0.0514459929 * tb) - cb(0.4122214708 * sr + 0.5363325363 * sg + 0.0514459929 * sb);
      const m = cb(0.2119034982 * tr + 0.6806995451 * tg + 0.1073969566 * tb) - cb(0.2119034982 * sr + 0.6806995451 * sg + 0.1073969566 * sb);
      const s = cb(0.0883024619 * tr + 0.2817188376 * tg + 0.6299787005 * tb) - cb(0.0883024619 * sr + 0.2817188376 * sg + 0.6299787005 * sb);
      const dL = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
      const dA = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
      const dB = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
      dist[q] = Math.sqrt(dL * dL + dA * dA + dB * dB); dLs[q] = -dL;
    }
    return { w: img.w, h: img.h, dist: dist, dL: dLs };
  };
  /**
   * Share of the picture (0..1) whose lightness in the preview is more than lim (Oklab, default 0.1) off the
   * target: tones for which the filaments have no step, such as the grays between the bare carrier and the
   * first dark stack of a set with strong colors. map: what CL.rateMap returned.
   */
  CL.grayGap = function (map, lim) {
    const d = map.dL, L = lim > 0 ? lim : 0.1;
    let off = 0;
    for (let q = 0; q < d.length; q++) if (d[q] > L || d[q] < -L) off++;
    return d.length ? off / d.length : 0;
  };

  /**
   * Share of the image (0..1) that is a pale warm tint (skin, also blond hair or light wood) AND whose color
   * the print misses by more than lim: hue and colorfulness only (Oklab a/b), lightness left out. Such a tint
   * lies between the bare carrier and one layer of a strong filament, so a set either prints it pale or far
   * too red, and a face is where that shows most. Other misses (a saturated color that comes out weaker) are
   * left out on purpose: they do not make a print look wrong. Every step-th pixel.
   */
  CL.skinMiss = function (img, sol, ref, lim, step) {
    const n = img.w * img.h, cb = Math.cbrt, tone3 = [0, 0, 0], data = img.data, sim = sol.sim;
    const K = Math.min(1 / sol.contrast, 1 / (ref || 12)), L2 = (lim > 0 ? lim : 0.06) * (lim > 0 ? lim : 0.06), st = step >= 1 ? step : 1;
    let off = 0, cnt = 0;
    for (let q = 0; q < n; q += st) {
      const o = q * 3;
      CL.tone(K, data[o], data[o + 1], data[o + 2], tone3, 0);
      const tr = tone3[0], tg = tone3[1], tb = tone3[2];
      cnt++;
      const tl = cb(0.4122214708 * tr + 0.5363325363 * tg + 0.0514459929 * tb), tm = cb(0.2119034982 * tr + 0.6806995451 * tg + 0.1073969566 * tb), ts = cb(0.0883024619 * tr + 0.2817188376 * tg + 0.6299787005 * tb);
      const tL = 0.2104542553 * tl + 0.7936177850 * tm - 0.0040720468 * ts, tA = 1.9779984951 * tl - 2.4285922050 * tm + 0.4505937099 * ts, tB = 0.0259040371 * tl + 0.7827717662 * tm - 0.8086757660 * ts;
      const tC2 = tA * tA + tB * tB;
      // pale warm tint: light enough, a little color, hue between red-orange and yellow-orange (about 25 to 75 degrees)
      if (tL < 0.4 || tC2 < 0.04 * 0.04 || tC2 > 0.14 * 0.14 || tA <= 0 || tB < 0.466 * tA || tB > 3.73 * tA) continue;
      const sr = sim[o] > 0 ? sim[o] : 0, sg = sim[o + 1] > 0 ? sim[o + 1] : 0, sb = sim[o + 2] > 0 ? sim[o + 2] : 0;
      const l = tl - cb(0.4122214708 * sr + 0.5363325363 * sg + 0.0514459929 * sb);
      const m = tm - cb(0.2119034982 * sr + 0.6806995451 * sg + 0.1073969566 * sb);
      const s = ts - cb(0.0883024619 * sr + 0.2817188376 * sg + 0.6299787005 * sb);
      const dA = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, dB = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
      if (dA * dA + dB * dB > L2) off++;
    }
    return cnt ? off / cnt : 0;
  };

  /**
   * Share of the image (0..1) that is near neutral in the photo (black, gray, white: Oklab chroma up to 0.04)
   * AND comes out clearly colored in the preview: hue and colorfulness only (Oklab a/b off by more than lim,
   * default 0.09), lightness left out. A dense set has no dark neutral mix with few color layers: a black
   * background then turns green or blue, which the mean color error of CL.rate hardly tells from a brown
   * one, while the eye does. Every step-th pixel. With a lamp tint (sol.lamp) both sides are compared with
   * the tint taken out: how far a warm lamp hides a color cast is an assumption (LAMP_SEEN), and a print
   * made on it came out green in front of the lamp.
   */
  CL.neutralMiss = function (img, sol, ref, lim, step) {
    const n = img.w * img.h, cb = Math.cbrt, tone3 = [0, 0, 0], data = img.data, sim = sol.sim;
    const K = Math.min(1 / sol.contrast, 1 / (ref || 12)), L2 = (lim > 0 ? lim : 0.09) * (lim > 0 ? lim : 0.09), st = step >= 1 ? step : 1;
    const T = sol.lamp || [1, 1, 1];
    let off = 0, cnt = 0;
    for (let q = 0; q < n; q += st) {
      const o = q * 3;
      CL.tone(K, data[o], data[o + 1], data[o + 2], tone3, 0);
      const tr = tone3[0], tg = tone3[1], tb = tone3[2];
      cnt++;
      const tl = cb(0.4122214708 * tr + 0.5363325363 * tg + 0.0514459929 * tb), tm = cb(0.2119034982 * tr + 0.6806995451 * tg + 0.1073969566 * tb), ts = cb(0.0883024619 * tr + 0.2817188376 * tg + 0.6299787005 * tb);
      const tA = 1.9779984951 * tl - 2.4285922050 * tm + 0.4505937099 * ts, tB = 0.0259040371 * tl + 0.7827717662 * tm - 0.8086757660 * ts;
      if (tA * tA + tB * tB > 0.04 * 0.04) continue;
      const sr = sim[o] > 0 ? sim[o] / T[0] : 0, sg = sim[o + 1] > 0 ? sim[o + 1] / T[1] : 0, sb = sim[o + 2] > 0 ? sim[o + 2] / T[2] : 0;
      const l = cb(0.4122214708 * sr + 0.5363325363 * sg + 0.0514459929 * sb), m = cb(0.2119034982 * sr + 0.6806995451 * sg + 0.1073969566 * sb), s = cb(0.0883024619 * sr + 0.2817188376 * sg + 0.6299787005 * sb);
      const dA = tA - (1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s), dB = tB - (0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s);
      if (dA * dA + dB * dB > L2) off++;
    }
    return cnt ? off / cnt : 0;
  };

  /**
   * What the optimization compares variants by: the mean color error (CL.rate) plus NEUTRAL_W for every share
   * of the picture whose neutral tones come out colored (CL.neutralMiss). Weight chosen on the reference photo
   * (calculated, not printed): with a dense set it makes three color layers win over two, whose black turns
   * green; the lighter sets keep their choice, their neutrals stay neutral with any layer count.
   */
  const NEUTRAL_W = 0.05;
  CL.rateFor = function (img, sol, ref) { return CL.rate(img, sol, ref) + NEUTRAL_W * CL.neutralMiss(img, sol, ref, 0.09, 1); };
})(typeof window !== 'undefined' ? window : globalThis);
