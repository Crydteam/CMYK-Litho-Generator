/* CrydLitho – Farbmodell auf Basis von TD-Werten (Transmission Distance).
 *
 * Modell (Lambert-Beer pro Farbkanal):
 *   T_c(d) = (tau * c_c^k) ^ (d / TD)
 * d   = Materialdicke in mm
 * TD  = Transmission Distance des Filaments in mm
 * tau = Resttransmission, die bei d = TD im hellsten Kanal noch durchkommt
 * c_c = Filamentfarbe (linear, auf hellsten Kanal = 1 normiert)
 * k   = Farbkraft: wie stark die Pigmente die übrigen Kanäle zusätzlich schlucken
 *
 * Daraus folgt ein Absorptionskoeffizient pro mm:  a_c = -(ln(tau) + k * ln(c_c)) / TD
 * Ein Stapel aus mehreren Filamenten ist dann einfach die Summe a_c * d.
 */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});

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

  /** Absorption pro mm für [R,G,B]. */
  CL.absorb = function (hex, td, tau, k) {
    if (!(k >= 0)) k = 1;
    const c = CL.hexToLin(hex);
    const mx = Math.max(c[0], c[1], c[2], 1e-6);
    const t = Math.min(Math.max(tau, 0.001), 0.9);
    const d = Math.max(td, 0.05);
    return c.map(function (v) {
      const cn = mx < 1e-4 ? 1 : Math.max(v / mx, 0.02); // Schwarz/Grau = neutral
      return -(Math.log(t) + k * Math.log(cn)) / d;
    });
  };

  CL.LUM = [0.2126, 0.7152, 0.0722];
})(typeof window !== 'undefined' ? window : globalThis);
