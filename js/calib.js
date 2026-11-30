/* CrydLitho – TD-Treppe
 *
 * Eine Stufenplatte aus EINEM Filament, um dessen TD-Wert (Transmission Distance) abzulesen.
 * 100 Stufen, jede so dick wie der TD-Wert, den sie anzeigt: 0,1 mm bis 10,0 mm in 0,1-mm-Schritten.
 * Von hinten beleuchtet: Die dünnste Stufe, durch die kein Licht mehr kommt, ist der TD-Wert.
 *
 * Aufbau: 10 Reihen x 10 Spalten, oben links 0,1, zeilenweise aufsteigend, unten rechts 10,0.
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

  /**
   * Rückgabe: { sol, X, Y, F, res, cols, rows, values, volume }
   *   sol passt zu CL.buildMeshes (ohne Farbzone, Basis 0), volume in mm³
   */
  CL.tdStairs = function () {
    const res = 0.25, CW = 30, CH = 32, PATCH = 20; // Stufe 7,5 x 8 mm, davon 5 mm Messfeld
    const cols = 10, rows = 10, S = 2, EMBOSS = 0.4; // Schrift: 2 Pixel je Punkt, 0,4 mm erhaben
    const X = cols * CW, Y = rows * CH;
    const relief = new Float32Array(X * Y), values = [];
    let volume = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const value = (r * cols + c + 1) / 10, x0 = c * CW, y0 = r * CH;
      values.push(value);
      for (let j = y0; j < y0 + CH; j++) for (let i = x0; i < x0 + CW; i++) relief[j * X + i] = value;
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
      X: X, Y: Y, F: 0, res: res, cols: cols, rows: rows, values: values, volume: volume,
      cell: [CW, CH], patch: PATCH,
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
