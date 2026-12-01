/* CrydLitho – color model based on TD values (transmission distance).
 *
 * Beer-Lambert per color channel:  T_c(d) = exp(-a_c * d)
 *
 * The TD value says at which thickness a filament is optically "opaque". It is determined via
 * the brightness, not per color channel. Therefore the following applies here:
 *
 *   At d = TD the BRIGHTNESS of the transmitted light has dropped to tau.
 *
 * How the absorption is distributed across red, green and blue is set by the filament color:
 *   u_c = base + (1 - base) * (-ln c_c / -ln 0.02)      (0.02 = darkest channel counted)
 *   a_c = s * u_c,  s chosen so that  sum_c L_c * exp(-s * u_c * TD) = tau
 *
 * c_c  = filament color (linear, normalized to brightest channel = 1)
 * base = share that the brightest channel also receives (scattering). base = 1 / (1 + 3k),
 *        k = "color strength": higher = the filament's own color comes through more clearly
 * tau  = residual brightness at d = TD
 *
 * Consequences: white, gray and black attenuate all channels equally (a = -ln(tau) / TD).
 * A cyan with a small TD absorbs red very strongly but still lets blue through.
 * A stack of several filaments is the sum a_c * d.
 */
(function crydColor(root) {
  'use strict';
  const CL = (root.CL = root.CL || {});
  // Source text of the module, so that app.js can build compute workers from it (also works without a server)
  (CL.SOURCES = CL.SOURCES || {}).color = crydColor;
  CL.LUM = [0.2126, 0.7152, 0.0722];

  CL.srgbToLin = function (v) {
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  CL.linToSrgb = function (v) {
    if (v <= 0) return 0;
    if (v >= 1) return 1;
    return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  };

  CL.hexToLin = function (hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    const n = m ? parseInt(m[1], 16) : 0xffffff;
    return [
      CL.srgbToLin(((n >> 16) & 255) / 255),
      CL.srgbToLin(((n >> 8) & 255) / 255),
      CL.srgbToLin((n & 255) / 255),
    ];
  };

  /** Absorption per mm for [R,G,B]. */
  CL.absorb = function (hex, td, tau, k) {
    if (!(k >= 0)) k = 1;
    const c = CL.hexToLin(hex);
    const mx = Math.max(c[0], c[1], c[2], 1e-6);
    const t = Math.min(Math.max(tau, 0.001), 0.9);
    const d = Math.max(td, 0.05);
    const base = 1 / (1 + 3 * k), FLOOR = 0.02;
    const u = c.map(function (v) {
      const cn = mx < 1e-4 ? 1 : Math.max(v / mx, FLOOR); // black/gray = neutral
      return base + (1 - base) * (Math.log(cn) / Math.log(FLOOR));
    });
    // x = s * TD by bisection: brightness at d = TD should be tau
    const L = CL.LUM, lum = function (x) { return L[0] * Math.exp(-x * u[0]) + L[1] * Math.exp(-x * u[1]) + L[2] * Math.exp(-x * u[2]); };
    let lo = 0, hi = -Math.log(t) / Math.min(u[0], u[1], u[2]);
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (lum(mid) > t) lo = mid; else hi = mid; }
    const x = (lo + hi) / 2;
    return u.map(function (v) { return x * v / d; });
  };
})(typeof window !== 'undefined' ? window : globalThis);
