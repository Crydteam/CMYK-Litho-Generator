/* CrydLitho – TD-Treppe
 *
 * Eine Stufenplatte aus EINEM Filament, um dessen TD-Wert (Transmission Distance) abzulesen.
 * Jede Stufe ist so dick wie der TD-Wert, den sie anzeigt. Bereich und Schrittweite sind frei wählbar
 * zwischen 0,2 mm und 10,0 mm (Standard: der ganze Bereich in 0,1-mm-Schritten = 99 Stufen).
 * Gedruckt wird mit 0,1 mm Schichthöhe, 0,2 mm erster Schicht und 100 % Füllung. Wegen der
 * ersten Schicht ist 0,2 mm die dünnste mögliche Stufe.
 * Von hinten beleuchtet: Die dünnste Stufe, durch die kein Licht mehr kommt, ist der TD-Wert.
 *
 * Aufbau: bis zu 10 Spalten, oben links der kleinste Wert, zeilenweise aufsteigend.
 * Jede Stufe hat oben ein glattes Messfeld und darunter ihren Wert als erhabene Zahl.
 */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});

  // 3x5-Punktschrift, Zeilen von oben; '.' ist eine Spalte breit
  const FONT = {
    '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
    '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
    '.': ['0', '0', '0', '0', '1'],
  };

  CL.TD_STAIRS_MIN = 0.2; // dünnste Stufe = erste Schicht
  CL.TD_STAIRS_TOP = 10;  // dickste Stufe
  CL.TD_STAIRS_MAX = 200; // mehr Stufen werden nicht erzeugt

  /** Werte von `from` bis `to` in Schritten von `step` (auf 0,1 gerundet, höchstens TD_STAIRS_MAX). */
  CL.tdValues = function (from, to, step) {
    const r = function (v) { return Math.round(v * 10) / 10; };
    const lim = function (v, d) { return r(Math.max(CL.TD_STAIRS_MIN, Math.min(CL.TD_STAIRS_TOP, v > 0 ? v : d))); };
    let a = lim(from, CL.TD_STAIRS_MIN), b = lim(to, CL.TD_STAIRS_TOP);
    if (b < a) { const t = a; a = b; b = t; }
    const s = Math.max(0.1, r(step || 0.1)), out = [];
    for (let i = 0; out.length < CL.TD_STAIRS_MAX; i++) { const v = r(a + i * s); if (v > b + 1e-9) break; out.push(v); }
    return out;
  };

  /**
   * o: { from, to, step } in mm (optional)
   * Rückgabe: { sol, X, Y, F, res, cols, rows, values, volume, maxHeight }
   *   sol passt zu CL.buildMeshes (ohne Farbzone, Basis 0), volume in mm³
   */
  CL.tdStairs = function (o) {
    o = o || {};
    const list = CL.tdValues(o.from, o.to, o.step);
    const res = 0.25, CW = 30, CH = 32, PATCH = 20; // Stufe 7,5 x 8 mm, davon 5 mm Messfeld
    const cols = Math.min(10, list.length), rows = Math.ceil(list.length / cols), S = 2, EMBOSS = 0.4; // Schrift: 2 Pixel je Punkt, 0,4 mm erhaben
    const X = cols * CW, Y = rows * CH;
    const relief = new Float32Array(X * Y), values = [];
    let volume = 0;
    // Felder einer unvollständigen letzten Reihe bekommen die Dicke der letzten Stufe, ohne Zahl
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const n = r * cols + c, value = list[Math.min(n, list.length - 1)], x0 = c * CW, y0 = r * CH;
      if (n < list.length) values.push(value);
      for (let j = y0; j < y0 + CH; j++) for (let i = x0; i < x0 + CW; i++) relief[j * X + i] = value;
      if (n >= list.length) continue;
      // Beschriftung mittig im Streifen unter dem Messfeld
      const text = value.toFixed(1);
      let tw = -1;
      for (const ch of text) tw += FONT[ch][0].length + 1;
      let px = x0 + Math.round((CW - tw * S) / 2);
      const py = y0 + PATCH + Math.round((CH - PATCH - 5 * S) / 2);
      for (const ch of text) {
        const g = FONT[ch];
        for (let fy = 0; fy < 5; fy++) for (let fx = 0; fx < g[0].length; fx++) {
          if (g[fy][fx] !== '1') continue;
          for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) relief[(py + fy * S + dy) * X + px + fx * S + dx] = value + EMBOSS;
        }
        px += (g[0].length + 1) * S;
      }
    }
    for (let q = 0; q < relief.length; q++) volume += relief[q] * res * res;
    return {
      sol: { w: X, h: Y, bx: 1, by: 1, m: Math.max(X, Y), counts: [], lo: [], hi: [], zoneLayers: 0, relief: relief },
      X: X, Y: Y, F: 0, res: res, cols: cols, rows: rows, values: values, volume: volume, maxHeight: list[list.length - 1] + EMBOSS,
      cell: [CW, CH], patch: PATCH,
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
