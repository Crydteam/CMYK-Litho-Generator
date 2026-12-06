/* LithoChroma – color model based on TD values (transmission distance).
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
 *
 * White is the exception to "white attenuates all channels equally": a white filament scatters blue
 * light more than red, so what comes through gets warmer with every millimeter, from cream to orange
 * brown. A filament can therefore carry a second color, `light`: the color of the light it lets through.
 * It replaces the filament color in the formula above (CL.lightHex).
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

  // Light that a white filament lets through: with TD 4.9 and color strength 5 this gives 0.77 / 1.01 /
  // 1.26 per mm for red / green / blue. Set between two backlit test prints of eSUN PLA+ white, measured
  // against the layers read from their 3MF files. A phone photo of the first (1.1 to 3.3 mm of white) showed
  // a strong orange cast, about twice this; one of the second (0.9 to 2.8 mm) showed almost none, and to the
  // eye 2.8 mm of white looked gray there. Phone cameras bend both contrast and saturation, so neither
  // photo is a measurement. An earlier print with Bambu Lab white was warm as well.
  CL.WHITE_LIGHT = '#fff6ed';
  /**
   * Color that goes into the absorption model for a filament { hex, light }: its own `light` if it has
   * one, CL.WHITE_LIGHT for a white (bright and without a color cast), else the filament color.
   */
  CL.lightHex = function (f) {
    if (f.light) return f.light;
    const m = /^#?([0-9a-f]{6})$/i.exec(String(f.hex).trim());
    if (!m) return f.hex;
    const n = parseInt(m[1], 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const lo = Math.min(r, g, b), hi = Math.max(r, g, b);
    return lo >= 216 && hi - lo <= 12 ? CL.WHITE_LIGHT : f.hex;
  };

  /** Brightness left behind d mm of a material with absorption a = [R,G,B] per mm. */
  CL.carrierLum = function (a, d) {
    return CL.LUM[0] * Math.exp(-a[0] * d) + CL.LUM[1] * Math.exp(-a[1] * d) + CL.LUM[2] * Math.exp(-a[2] * d);
  };
  /**
   * Thickness in mm at which the brightness has dropped to Y (0 for Y >= 1). The inverse of CL.carrierLum.
   * For a material that tints the light this is more than -ln(Y) / mean absorption: the channel that
   * passes best keeps the brightness up.
   */
  CL.carrierDepth = function (a, Y) {
    if (!(Y < 1)) return 0;
    const y = Math.max(Y, 1e-9);
    if (!(Math.max(a[0], a[1], a[2]) > 1e-9)) return 0; // absorbs nothing at all
    // bracket by doubling: a measured absorption may be zero in one channel, then no channel alone gives a bound
    let lo = 0, hi = 1;
    while (hi < 1e4 && CL.carrierLum(a, hi) > y) hi *= 2;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (CL.carrierLum(a, mid) > y) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  };

  /**
   * Absorption per mm of a filament { hex, light, td, abs }: its measured one (`abs`, from the color card)
   * if it has one, else what the model makes of color and TD value.
   */
  CL.absorbOf = function (f, tau, k) {
    return f.abs ? [f.abs[0], f.abs[1], f.abs[2]] : CL.absorb(f.light || f.hex, f.td, tau, k);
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
