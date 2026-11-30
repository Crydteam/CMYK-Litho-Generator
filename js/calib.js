/* CrydLitho – Kalibrierkarte
 *
 * Eine kleine Platte mit Testfeldern, um Vorschau und echten Druck zu vergleichen.
 *
 *   Reihen (von oben):   je Farbfilament eine Reihe, darunter eine Reihe nur mit Träger
 *   Spalten (von links): Farbreihen: 1, 2, ... `zone` Schichten des Filaments, Relief minimal
 *                        Trägerreihe: Reliefdicke von minimal bis maximal in gleichen Schritten
 *
 * Zwischen den Feldern liegt ein dunkler Steg (dickstes Relief). Das helle Quadrat in der
 * Ecke oben links zeigt, wie herum die Karte liegt.
 */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});

  /**
   * o: { nb, zone, tmin, tmax }   nb = Anzahl Farbfilamente, zone = Schichten der Farbzone
   * Rückgabe: { sol, X, Y, F, res, cols, rows, patch, gap }  – sol passt zu CL.buildMeshes
   */
  CL.calibCard = function (o) {
    const res = 0.5, P = 20, G = 4, F = 4; // Feld 10 mm, Steg 2 mm, Rahmen 2 mm
    const cols = o.zone, rows = o.nb + 1;
    const w = cols * P + (cols + 1) * G, h = rows * P + (rows + 1) * G;
    const counts = [], lo = [], hi = [];
    for (let b = 0; b < o.nb; b++) { counts.push(new Uint8Array(w * h)); lo.push(new Uint8Array(w * h)); hi.push(new Uint8Array(w * h)); }
    const relief = new Float32Array(w * h).fill(o.tmax);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x0 = G + c * (P + G), y0 = G + r * (P + G);
      const t = r < o.nb ? o.tmin : o.tmin + (cols > 1 ? c / (cols - 1) : 0) * (o.tmax - o.tmin);
      for (let j = y0; j < y0 + P; j++) for (let i = x0; i < x0 + P; i++) {
        const q = j * w + i;
        relief[q] = t;
        if (r < o.nb) { counts[r][q] = c + 1; hi[r][q] = c + 1; }
      }
    }
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) relief[j * w + i] = o.tmin; // Markierung oben links
    return {
      sol: { w: w, h: h, bx: w, by: h, m: 1, counts: counts, lo: lo, hi: hi, zoneLayers: o.zone, relief: relief },
      X: w + 2 * F, Y: h + 2 * F, F: F, res: res, cols: cols, rows: rows, patch: P * res, gap: G * res,
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
