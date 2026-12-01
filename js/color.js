/* CrydLitho – Farbmodell auf Basis von TD-Werten (Transmission Distance).
 *
 * Lambert-Beer pro Farbkanal:  T_c(d) = exp(-a_c * d)
 *
 * Der TD-Wert sagt, bei welcher Dicke ein Filament optisch "dicht" ist. Er wird über die
 * Helligkeit bestimmt, nicht pro Farbkanal. Deshalb gilt hier:
 *
 *   Bei d = TD ist die HELLIGKEIT des durchgelassenen Lichts auf tau gefallen.
 *
 * Wie sich die Absorption auf Rot, Grün und Blau verteilt, legt die Filamentfarbe fest:
 *   u_c = base + (1 - base) * (-ln c_c / -ln 0.02)      (0.02 = dunkelster gewerteter Kanal)
 *   a_c = s * u_c,  s so gewählt, dass  sum_c L_c * exp(-s * u_c * TD) = tau
 *
 * c_c  = Filamentfarbe (linear, auf hellsten Kanal = 1 normiert)
 * base = Anteil, den auch der hellste Kanal abbekommt (Streuung). base = 1 / (1 + 3k),
 *        k = "Farbkraft": höher = die eigene Farbe kommt klarer durch
 * tau  = Rest-Helligkeit bei d = TD
 *
 * Folgen: Weiß, Grau und Schwarz dämpfen alle Kanäle gleich (a = -ln(tau) / TD).
 * Ein Cyan mit kleinem TD schluckt Rot sehr stark, lässt Blau aber weiter durch.
 * Ein Stapel aus mehreren Filamenten ist die Summe a_c * d.
 */
(function crydColor(root) {
  'use strict';
  const CL = (root.CL = root.CL || {});
  // Quelltext des Moduls, damit app.js daraus Rechen-Worker bauen kann (geht auch ohne Server)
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

  /** Absorption pro mm für [R,G,B]. */
  CL.absorb = function (hex, td, tau, k) {
    if (!(k >= 0)) k = 1;
    const c = CL.hexToLin(hex);
    const mx = Math.max(c[0], c[1], c[2], 1e-6);
    const t = Math.min(Math.max(tau, 0.001), 0.9);
    const d = Math.max(td, 0.05);
    const base = 1 / (1 + 3 * k), FLOOR = 0.02;
    const u = c.map(function (v) {
      const cn = mx < 1e-4 ? 1 : Math.max(v / mx, FLOOR); // Schwarz/Grau = neutral
      return base + (1 - base) * (Math.log(cn) / Math.log(FLOOR));
    });
    // x = s * TD per Bisektion: Helligkeit bei d = TD soll tau sein
    const L = CL.LUM, lum = function (x) { return L[0] * Math.exp(-x * u[0]) + L[1] * Math.exp(-x * u[1]) + L[2] * Math.exp(-x * u[2]); };
    let lo = 0, hi = -Math.log(t) / Math.min(u[0], u[1], u[2]);
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (lum(mid) > t) lo = mid; else hi = mid; }
    const x = (lo + hi) / 2;
    return u.map(function (v) { return x * v / d; });
  };
})(typeof window !== 'undefined' ? window : globalThis);
