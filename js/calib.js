/* LithoChroma – TD stairs
 *
 * A stepped plate made of ONE filament, used to read off its TD value (Transmission Distance).
 * Each step is as thick as the TD value it shows. Range and step size can be chosen freely
 * between 0.2 mm and 10.0 mm (default: the whole range in 0.1 mm steps = 99 steps).
 * It is printed with 0.1 mm layer height, a 0.2 mm first layer and 100 % infill. Because of the
 * first layer, 0.2 mm is the thinnest possible step.
 * Lit from behind: the thinnest step that no light gets through any more is the TD value.
 *
 * Layout: up to 10 columns, the smallest value at the top left, ascending row by row.
 * Each step has a smooth measuring field at the top and, below it, its value as a raised number.
 */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});

  // 3x5 dot font, rows from the top; '.' is one column wide
  const FONT = {
    '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
    '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
    '.': ['0', '0', '0', '0', '1'],
  };

  CL.TD_STAIRS_MIN = 0.2; // thinnest step = first layer
  CL.TD_STAIRS_TOP = 10;  // thickest step
  CL.TD_STAIRS_MAX = 200; // no more steps than this are generated

  /** Values from `from` to `to` in steps of `step` (rounded to 0.1, at most TD_STAIRS_MAX). */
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
   * Returns: { sol, X, Y, F, res, cols, rows, values, volume, maxHeight }
   *   sol fits CL.buildMeshes (no color zone, base 0), volume in mm³
   */
  CL.tdStairs = function (o) {
    o = o || {};
    const list = CL.tdValues(o.from, o.to, o.step);
    const res = 0.25, CW = 30, CH = 32, PATCH = 20; // step 7.5 x 8 mm, 5 mm of it measuring field
    const cols = Math.min(10, list.length), rows = Math.ceil(list.length / cols), S = 2, EMBOSS = 0.4; // font: 2 pixels per dot, raised by 0.4 mm
    const X = cols * CW, Y = rows * CH;
    const relief = new Float32Array(X * Y), values = [];
    let volume = 0;
    // Fields of an incomplete last row get the thickness of the last step, without a number
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const n = r * cols + c, value = list[Math.min(n, list.length - 1)], x0 = c * CW, y0 = r * CH;
      if (n < list.length) values.push(value);
      for (let j = y0; j < y0 + CH; j++) for (let i = x0; i < x0 + CW; i++) relief[j * X + i] = value;
      if (n >= list.length) continue;
      // Label centered in the strip below the measuring field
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
  // ---------- Color card ----------
  /*
   * A card that measures what the filaments really do to the light, alone and mixed.
   *
   * TD values say how much light a filament stops, and the slicer color says what the spool looks like.
   * Neither says how the color mixes with the others in thin layers: with both entered correctly a gray
   * can still print purple, and a red orange.
   *
   * The card has 10 framed fields of known layers (0.1 mm layers on a 0.2 mm first layer):
   *   1 to 3   white only, 1 / 2 / 3 mm thick
   *   4 to 6   two layers of cyan, magenta, yellow
   *   7 to 9   one layer each of magenta + yellow, cyan + yellow, cyan + magenta
   *   10       one layer each of all three
   * The color fields are 1 mm thick in total (white below and above the color).
   *
   * It is laid flat on a screen that shows white. Next to it the app shows a patch, and the user sets the
   * patch until it looks like the field. Patch value / white is then the share of light the field lets
   * through, per color channel: a measurement, by eye, against the very light that shines through the card.
   * From the 10 fields the absorption of white, cyan, magenta and yellow follows by least squares
   * (CL.cardFit). The mixed fields are in the same equations, so the result is the one that explains the
   * mixes best, not only each color on its own.
   */
  CL.CARD_H = 0.1;      // layer height of the card
  CL.CARD_BASE = 0.2;   // first layer, white
  CL.CARD_ZONE = 3;     // layers of the color zone
  CL.CARD_THICK = 1;    // total thickness of a color field and of the card around the fields
  /** The fields in reading order: n = layers of [cyan, magenta, yellow], white = mm of white in the light path. */
  CL.CARD_FIELDS = [
    [1, 0, 0, 0], [2, 0, 0, 0], [3, 0, 0, 0],
    [1, 2, 0, 0], [1, 0, 2, 0], [1, 0, 0, 2],
    [1, 0, 1, 1], [1, 1, 0, 1], [1, 1, 1, 0], [1, 1, 1, 1],
  ].map(function (f, i) {
    const n = f.slice(1);
    return { id: i + 1, thick: f[0], n: n, white: Math.round((f[0] - CL.CARD_H * (n[0] + n[1] + n[2])) * 1000) / 1000 };
  });

  /**
   * Stack card: every stack of 0 to max layers of cyan, magenta and yellow as a field of its own
   * (max 3: 64 fields, 4: 125, 5: 216), all at the same total thickness. Not for measuring: for looking at, to see which colors a set can make and
   * which stack makes them.
   *
   * Layout: one block per count of yellow layers, in reading order (two blocks per row up to max 3, else three).
   * Inside a block the columns are the cyan layers (number above), the rows the magenta layers (number at the
   * left); the block's yellow layers are the large number in its top left corner.
   * order: the colors from the bottom up, as letters ('cmy' = cyan lowest, yellow on top; any of the six
   * orders in CL.STACK_ORDERS). The fields stay where they are, only the layers inside a field swap places.
   * Returns the same shape as CL.colorCard, with fields: [{ n: [c, m, y], x, y, w, h }] in mm.
   */
  CL.STACK_ORDERS = ['cmy', 'cym', 'mcy', 'myc', 'ycm', 'ymc'];
  CL.STACK_MAX = 5;
  CL.stackCard = function (max, order, compact) {
    max = max >= 1 && max <= 5 ? Math.round(max) : CL.STACK_MAX;
    order = CL.STACK_ORDERS.indexOf(order) >= 0 ? order : 'cmy';
    const seq = order.split('').map(function (ch) { return 'cmy'.indexOf(ch); });
    const res = 0.25, M = 4, F = max <= 3 && !compact ? 40 : 32, MARG = 24, GAP = 8, EMBOSS = 0.4, N = max + 1; // cell 1 mm, field 10 or 8 mm, label margin 6 mm
    const cols = N <= 4 ? 2 : 3, rws = Math.ceil(N / cols);
    const B = MARG + N * F, X = cols * B + (cols - 1) * GAP, Y = rws * B + (rws - 1) * GAP, bx = X / M, by = Y / M, Lz = 3 * max;
    const zoneTop = CL.CARD_BASE + Lz * CL.CARD_H, flat = 0.3;
    const relief = new Float32Array(X * Y).fill(flat), fields = [];
    const counts = [], lo = [], hi = [];
    for (let f = 0; f < 3; f++) { counts.push(new Uint8Array(bx * by)); lo.push(new Uint8Array(bx * by)); hi.push(new Uint8Array(bx * by)); }
    const digit = function (d, cx, cy, S) { // centered on (cx, cy), in pixels
      const g = FONT[String(d)], px = Math.round(cx - g[0].length * S / 2), py = Math.round(cy - 5 * S / 2);
      for (let fy = 0; fy < 5; fy++) for (let fx = 0; fx < g[0].length; fx++) {
        if (g[fy][fx] !== '1') continue;
        for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) relief[(py + fy * S + dy) * X + px + fx * S + dx] = flat + EMBOSS;
      }
    };
    for (let y = 0; y < N; y++) {
      const X0 = (y % cols) * (B + GAP), Y0 = ((y / cols) | 0) * (B + GAP);
      digit(y, X0 + MARG / 2, Y0 + MARG / 2, 4);
      for (let i = 0; i < N; i++) { digit(i, X0 + MARG + i * F + F / 2, Y0 + MARG / 2, 2); digit(i, X0 + MARG / 2, Y0 + MARG + i * F + F / 2, 2); }
      for (let m = 0; m < N; m++) for (let c = 0; c < N; c++) {
        const fx = X0 + MARG + c * F, fy = Y0 + MARG + m * F, n = [c, m, y];
        fields.push({ n: n, x: fx * res, y: fy * res, w: (F - M) * res, h: (F - M) * res });
        // color in all cells of the field but the last row and column, which stay white as a gap to the next field
        for (let cj = 0; cj < F / M - 1; cj++) for (let ci = 0; ci < F / M - 1; ci++) {
          const q = (fy / M + cj) * bx + fx / M + ci;
          let k = 0;
          seq.forEach(function (f) { counts[f][q] = n[f]; lo[f][q] = k; k += n[f]; hi[f][q] = k; });
        }
      }
    }
    let volume = 0;
    for (let q = 0; q < relief.length; q++) volume += (zoneTop + relief[q]) * res * res;
    return {
      sol: { w: X, h: Y, bx: bx, by: by, m: M, counts: counts, lo: lo, hi: hi, zoneLayers: Lz, relief: relief },
      X: X, Y: Y, F: 0, res: res, h: CL.CARD_H, base: CL.CARD_BASE, fields: fields, max: max, order: order, flat: flat, white: Math.round((zoneTop + flat) * 1000) / 1000,
      volume: volume, maxHeight: Math.round((zoneTop + flat + EMBOSS) * 100) / 100,
    };
  };

  /**
   * All six orders on one card: six stack cards side by side (three per row), each below a strip with its
   * number, 1 to 6 in the order of CL.STACK_ORDERS. To see in one print whether the order of the layers
   * changes the colors. fields carry their order; parts: [{ order, no, x, y, w, h }] in mm.
   */
  CL.stackCardAll = function (max) {
    // 8 mm fields and at most 0 to 3 layers per color: the card stays below 250 x 220 mm, room for a purge tower
    max = max >= 1 && max <= 3 ? Math.round(max) : 3;
    const subs = CL.STACK_ORDERS.map(function (o) { return CL.stackCard(max, o, true); }), a = subs[0], M = a.sol.m, G = 8, HEAD = 24, EMBOSS = 0.4;
    const X = 3 * a.X + 2 * G, Y = 2 * (a.Y + HEAD) + G, bx = X / M, by = Y / M, flat = a.flat;
    const relief = new Float32Array(X * Y).fill(flat), counts = [], lo = [], hi = [], fields = [], parts = [];
    for (let f = 0; f < 3; f++) { counts.push(new Uint8Array(bx * by)); lo.push(new Uint8Array(bx * by)); hi.push(new Uint8Array(bx * by)); }
    subs.forEach(function (c, i) {
      const X0 = (i % 3) * (a.X + G), Y0 = ((i / 3) | 0) * (a.Y + HEAD + G), s = c.sol;
      // the number of the order, in the strip above its card
      const g = FONT[String(i + 1)], S = 4, px = X0 + 6, py = Y0 + 2;
      for (let fy = 0; fy < 5; fy++) for (let fx = 0; fx < g[0].length; fx++) {
        if (g[fy][fx] !== '1') continue;
        for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) relief[(py + fy * S + dy) * X + px + fx * S + dx] = flat + EMBOSS;
      }
      for (let y = 0; y < c.Y; y++) for (let x = 0; x < c.X; x++) relief[(Y0 + HEAD + y) * X + X0 + x] = s.relief[y * c.X + x];
      for (let y = 0; y < s.by; y++) for (let x = 0; x < s.bx; x++) {
        const q = y * s.bx + x, p = ((Y0 + HEAD) / M + y) * bx + X0 / M + x;
        for (let f = 0; f < 3; f++) { counts[f][p] = s.counts[f][q]; lo[f][p] = s.lo[f][q]; hi[f][p] = s.hi[f][q]; }
      }
      c.fields.forEach(function (f) { fields.push({ n: f.n, order: c.order, x: f.x + X0 * a.res, y: f.y + (Y0 + HEAD) * a.res, w: f.w, h: f.h }); });
      parts.push({ order: c.order, no: i + 1, x: X0 * a.res, y: Y0 * a.res, w: a.X * a.res, h: (a.Y + HEAD) * a.res });
    });
    const zoneTop = a.base + a.sol.zoneLayers * a.h;
    let volume = 0;
    for (let q = 0; q < relief.length; q++) volume += (zoneTop + relief[q]) * a.res * a.res;
    return {
      sol: { w: X, h: Y, bx: bx, by: by, m: M, counts: counts, lo: lo, hi: hi, zoneLayers: a.sol.zoneLayers, relief: relief },
      X: X, Y: Y, F: 0, res: a.res, h: a.h, base: a.base, fields: fields, parts: parts, max: a.max, order: 'all', flat: flat, white: a.white,
      volume: volume, maxHeight: a.maxHeight,
    };
  };

  /**
   * Measuring card: the print a set's color table is made from, photographed on the lamp.
   *
   * - every stack of cyan, magenta and yellow layers with at most CL.MEASURE_ZONE layers in all (120 stacks),
   *   cyan lowest, yellow on top, in a color zone of CL.MEASURE_ZONE layers; all at the same thickness
   * - white steps: fields without color, 0.2 mm thicker from step to step (the relief of a picture)
   * - four stacks below 2 mm of white, to check that white on top darkens every stack alike
   * twice = true: every field a second time, mirrored through the middle of the card, so uneven light
   * averages out, and eight white fields in the middle. Three dark corner marks, none at the bottom right.
   * variant 1: the same fields in another order, so every stack has other neighbours and another place.
   * plain = true: the white plate, the same card without any color, to see how evenly lamp and camera
   * show the area (its corner marks are thicker white). ids: one mark per number of the card (variant + 1,
   * white plate 3) in the bottom margin.
   * h: layer height of the color layers in mm (default CL.CARD_H); a thinner one leaves more white on top, so the
   * card is as thick as ever and the stacks are the thin ones a fine color zone prints.
   * fine = 1, 2 or 3: a card of the set for the 0.2 mm nozzle. Its color zone has CL.MEASURE_ZONE_FINE layers of
   * CL.CARD_H_FINE mm, as thick as the normal one, and its fields are 7 mm wide. The three cards hold every stack
   * of up to that many layers (680) twice in all: once in sorted order on one card, once scattered and mirrored on
   * the next, so a blotch or uneven light hits the two copies differently. plain with fine: their white plate.
   * Fields in reading order: { n: [c, m, y], white: mm in all, kind: 'stack' | 'white' | 'check' | 'ref',
   * copy: 1 | 2, col, row, x, y, w, h } (mm). Rows and columns carry their number in the margin.
   */
  CL.MEASURE_ZONE = 7;
  CL.MEASURE_ZONE_FINE = 14; CL.CARD_H_FINE = 0.05;
  CL.measureCard = function (twice, variant, plain, h, fine) {
    fine = fine >= 1 && fine <= 3 ? Math.round(fine) : 0;
    if (fine) { twice = true; variant = 0; h = CL.CARD_H_FINE; }
    variant = variant === 1 ? 1 : 0;
    const HZ = h > 0 ? h : CL.CARD_H, res = 0.25, M = 4, P = fine ? 32 : 44, MARG = 24, EMBOSS = 0.4, Z = fine ? CL.MEASURE_ZONE_FINE : CL.MEASURE_ZONE, flat = Math.round((0.3 + CL.MEASURE_ZONE * CL.CARD_H - Z * HZ) * 1000) / 1000; // cell 1 mm, field 11 mm, margin 6 mm: the large card fits a lamp 21 cm wide
    const zoneTop = CL.CARD_BASE + Z * HZ, thin = Math.round((zoneTop + flat) * 1000) / 1000;
    const list = [];
    for (let y = 0; y <= Z; y++) for (let m = 0; m + y <= Z; m++) for (let c = 0; c + m + y <= Z; c++) list.push({ n: [c, m, y], white: thin, kind: 'stack' });
    for (let i = 1; i <= 8; i++) list.push({ n: [0, 0, 0], white: Math.round((thin + 0.2 * i) * 1000) / 1000, kind: 'white' });
    [[1, 1, 1], [2, 2, 1], [0, 3, 2], [3, 2, 0]].forEach(function (n) { list.push({ n: fine ? n.map(function (x) { return 2 * x; }) : n, white: 2, kind: 'check' }); }); // the same stacks in thin layers
    const cols = fine ? 23 : twice ? 17 : 12, rows = fine ? 22 : twice ? 16 : 11, slots = new Array(cols * rows).fill(null), base = list.slice();
    if (fine) {
      // card k: its third of the stacks in order, then the white steps and check fields; from the end backwards the
      // third of the card before it, scattered
      const all = base.filter(function (f) { return f.kind === 'stack'; }), rest = base.filter(function (f) { return f.kind !== 'stack'; }), n3 = Math.ceil(all.length / 3);
      const third = function (k) { return all.slice(k * n3, (k + 1) * n3); }, own = third(fine - 1), other = third((fine + 1) % 3);
      list.length = 0;
      own.concat(rest).forEach(function (f) { list.push(f); });
      if (!plain) other.forEach(function (f, j) { const g = other[(j * 29 + 7) % other.length]; slots[cols * rows - 1 - j] = { n: g.n, white: g.white, kind: g.kind, copy: 2 }; });
    }
    if (variant) for (let j = 0; j < base.length; j++) list[j] = base[(j * 29 + 7) % base.length]; // 29 and 132 share no factor: every field once
    if (plain) list.length = 0;
    list.forEach(function (f, i) {
      slots[i] = { n: f.n, white: f.white, kind: f.kind, copy: 1 };
      if (twice && !fine) slots[cols * rows - 1 - i] = { n: f.n, white: f.white, kind: f.kind, copy: 2 };
    });
    for (let i = 0; i < slots.length; i++) if (!slots[i]) slots[i] = { n: [0, 0, 0], white: thin, kind: 'ref', copy: 1 };
    const X = 2 * MARG + cols * P, Y = 2 * MARG + rows * P, bx = X / M, by = Y / M;
    const relief = new Float32Array(X * Y).fill(flat), counts = [], lo = [], hi = [], fields = [], marks = [], ids = [], id = plain ? (fine ? 4 : 3) : fine || variant + 1;
    for (let f = 0; f < 3; f++) { counts.push(new Uint8Array(bx * by)); lo.push(new Uint8Array(bx * by)); hi.push(new Uint8Array(bx * by)); }
    const fill = function (cx, cy, cw, ch, n, top) { // cells, colored with the stack n below `top` mm of white above the zone
      for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
        const q = (cy + j) * bx + cx + i;
        let k = 0;
        for (let f = 0; f < 3; f++) { counts[f][q] = n[f]; lo[f][q] = k; k += n[f]; hi[f][q] = k; }
        for (let dy = 0; dy < M; dy++) for (let dx = 0; dx < M; dx++) relief[((cy + j) * M + dy) * X + (cx + i) * M + dx] = top;
      }
    };
    const number = function (v, cx, cy) { // centered on (cx, cy), in pixels
      const str = String(v), S = 2;
      let tw = -1;
      for (const ch of str) tw += FONT[ch][0].length + 1;
      let px = Math.round(cx - tw * S / 2);
      const py = Math.round(cy - 5 * S / 2);
      for (const ch of str) {
        const g = FONT[ch];
        for (let fy = 0; fy < 5; fy++) for (let fx = 0; fx < g[0].length; fx++) {
          if (g[fy][fx] !== '1') continue;
          for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) relief[(py + fy * S + dy) * X + px + fx * S + dx] = flat + EMBOSS;
        }
        px += (g[0].length + 1) * S;
      }
    };
    for (let c = 0; c < cols; c++) number(c + 1, MARG + c * P + (P - M) / 2, MARG / 2);
    for (let r = 0; r < rows; r++) number(r + 1, MARG / 2, MARG + r * P + (P - M) / 2);
    slots.forEach(function (f, i) {
      const col = i % cols, row = (i / cols) | 0, fx = MARG + col * P, fy = MARG + row * P;
      // color in all cells of the field but the last row and column, which stay white as a gap to the next field
      fill(fx / M, fy / M, P / M - 1, P / M - 1, f.n, Math.round((f.white - zoneTop) * 1000) / 1000);
      fields.push({ n: f.n, white: f.white, kind: f.kind, copy: f.copy, col: col + 1, row: row + 1, x: fx * res, y: fy * res, w: (P - M) * res, h: (P - M) * res });
    });
    // corner marks 4 x 4 mm, as dark as the card gets: where the card lies in a photo and which way up
    const dark = plain ? [0, 0, 0] : fine ? [6, 4, 4] : [3, 2, 2];
    [[1, 1], [bx - 5, 1], [1, by - 5]].forEach(function (p) {
      fill(p[0], p[1], 4, 4, dark, flat + 1.2);
      marks.push({ x: p[0] * M * res, y: p[1] * M * res, w: 4 * M * res, h: 4 * M * res });
    });
    // the number of the card: so many marks in the middle of the bottom margin
    for (let i = 0; i < id; i++) {
      const cx = Math.round(bx / 2) - 3 * id + 6 * i + 1;
      fill(cx, by - 5, 4, 4, dark, flat + 1.2);
      ids.push({ x: cx * M * res, y: (by - 5) * M * res, w: 4 * M * res, h: 4 * M * res });
    }
    let volume = 0, top = 0;
    for (let q = 0; q < relief.length; q++) { volume += (zoneTop + relief[q]) * res * res; if (relief[q] > top) top = relief[q]; }
    return {
      sol: { w: X, h: Y, bx: bx, by: by, m: M, counts: counts, lo: lo, hi: hi, zoneLayers: Z, relief: relief },
      X: X, Y: Y, F: 0, res: res, h: HZ, base: CL.CARD_BASE, fields: fields, marks: marks, ids: ids, id: id, variant: variant, fine: fine, dark: dark, plain: !!plain, cols: cols, rows: rows, twice: !!twice, max: Z, order: 'cmy', flat: flat, white: thin,
      volume: volume, maxHeight: Math.round((zoneTop + top) * 100) / 100,
    };
  };

  /** The measuring set: card 1, card 2 (the same fields in another order) and the white plate, all the same size. fine: the set for the 0.2 mm nozzle instead, three cards and their white plate (see CL.measureCard). */
  CL.measureSet = function (fine) {
    if (fine) return [1, 2, 3].map(function (k) { return CL.measureCard(true, 0, false, 0, k); }).concat([CL.measureCard(true, 0, true, 0, 1)]);
    return [CL.measureCard(true, 0), CL.measureCard(true, 1), CL.measureCard(true, 0, true)];
  };

  /**
   * Returns: { sol, X, Y, F, res, h, base, fields, cols, rows, volume, maxHeight }
   *   sol fits CL.buildMeshes (bands in the order cyan, magenta, yellow)
   */
  CL.colorCard = function () {
    const res = 0.25, M = 4, FW = 60, FH = 68, S = 2, EMBOSS = 0.4; // cell 1 mm, field 15 x 17 mm
    // below the fields a strip to hold the card by, so no finger lies on a field or on the screen around it
    const GRIP = 48; // 12 mm
    const cols = 5, rows = 2, X = cols * FW, Y = rows * FH + GRIP, bx = X / M, by = Y / M, Lz = CL.CARD_ZONE;
    const zoneTop = CL.CARD_BASE + Lz * CL.CARD_H, flat = CL.CARD_THICK - zoneTop;
    const relief = new Float32Array(X * Y).fill(flat);
    const counts = [], lo = [], hi = [];
    for (let f = 0; f < 3; f++) { counts.push(new Uint8Array(bx * by)); lo.push(new Uint8Array(bx * by)); hi.push(new Uint8Array(bx * by)); }
    CL.CARD_FIELDS.forEach(function (fd, i) {
      const x0 = (i % cols) * FW, y0 = ((i / cols) | 0) * FH, top = fd.thick - zoneTop;
      // framed block 14.5 x 13.5 mm: a raised rim 0.5 mm wide, inside it the measuring area at the field's thickness
      for (let j = 1; j <= 54; j++) for (let k = 1; k <= 58; k++) {
        const rim = j <= 2 || j >= 53 || k <= 2 || k >= 57;
        relief[(y0 + j) * X + x0 + k] = top + (rim ? EMBOSS : 0);
      }
      // color in the cells 1..13 x 1..12 of the field: 13 x 12 mm
      for (let cj = 1; cj <= 12; cj++) for (let ci = 1; ci <= 13; ci++) {
        const q = (y0 / M + cj) * bx + x0 / M + ci;
        let k = 0;
        for (let f = 0; f < 3; f++) { counts[f][q] = fd.n[f]; lo[f][q] = k; k += fd.n[f]; hi[f][q] = k; }
      }
      // number below the block
      const str = String(fd.id);
      let tw = -1;
      for (const ch of str) tw += FONT[ch][0].length + 1;
      let px = x0 + Math.round((FW - tw * S) / 2);
      const py = y0 + 57;
      for (const ch of str) {
        const g = FONT[ch];
        for (let fy = 0; fy < 5; fy++) for (let fx = 0; fx < g[0].length; fx++) {
          if (g[fy][fx] !== '1') continue;
          for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) relief[(py + fy * S + dy) * X + px + fx * S + dx] = flat + EMBOSS;
        }
        px += (g[0].length + 1) * S;
      }
    });
    // three ridges on the grip, to feel which side is the bottom
    for (let r = 0; r < 3; r++) for (let j = 0; j < 4; j++) for (let k = 40; k < X - 40; k++) relief[(rows * FH + 10 + r * 12 + j) * X + k] = flat + EMBOSS;
    let volume = 0;
    for (let q = 0; q < relief.length; q++) volume += (zoneTop + relief[q]) * res * res;
    return {
      sol: { w: X, h: Y, bx: bx, by: by, m: M, counts: counts, lo: lo, hi: hi, zoneLayers: Lz, relief: relief },
      X: X, Y: Y, F: 0, res: res, h: CL.CARD_H, base: CL.CARD_BASE, fields: CL.CARD_FIELDS, cols: cols, rows: rows, grip: GRIP * res,
      volume: volume, maxHeight: 3 + EMBOSS,
    };
  };

  /**
   * Share of light [R,G,B] a field lets through, for absorptions abs = { white, cyan, magenta, yellow }
   * (each [R,G,B] per mm). What the model expects to see before anything is measured.
   */
  CL.cardExpect = function (field, abs) {
    const a = [abs.cyan, abs.magenta, abs.yellow];
    return [0, 1, 2].map(function (ch) {
      let d = abs.white[ch] * field.white;
      for (let f = 0; f < 3; f++) d += CL.CARD_H * field.n[f] * a[f][ch];
      return Math.exp(-d);
    });
  };

  /**
   * Absorptions from the readings of the card.
   * readings: per field of CL.CARD_FIELDS the share of light [R,G,B] it lets through (linear, 0..1), or null
   * for a field that was skipped.
   *
   * Per channel: -ln(reading) = loss + white * aWhite + 0.1 * (nC * aCyan + nM * aMagenta + nY * aYellow).
   * `loss` is whatever all fields have in common (surfaces, the diffusing of the light, a patch that was set
   * a little too dark throughout); it is fitted and thrown away, the preview only needs the absorptions.
   * Five unknowns per channel, up to ten equations, least squares, absorptions not below zero.
   *
   * Returns { ok, abs: { white, cyan, magenta, yellow } each [R,G,B] per mm, rms: how far the readings are
   * from what the result explains (in ln units; 0.1 = about 10 % in brightness; counted per equation beyond
   * the five unknowns), used: number of fields, spare: equations beyond the unknowns in the weakest channel
   * (0 = nothing to check the readings against), why: 'few' | 'weak' when not ok }.
   */
  CL.CARD_T_MIN = 0.003; // darkest reading that still counts (a patch at about 5 % of the slider)
  CL.cardFit = function (readings, floor, caps, fields) {
    const T_MIN = floor > 0 ? floor : CL.CARD_T_MIN, FD = fields || CL.CARD_FIELDS; // fields: another card's plain fields (CL.expertFit)
    // yb: where a reading is only "at most this bright", the darkness it stands for at least; else 0
    const all = [], ya = [[], [], []], yb = [[], [], []];
    FD.forEach(function (fd, i) {
      const t = readings[i];
      if (!t) return;
      all.push([1, fd.white, CL.CARD_H * fd.n[0], CL.CARD_H * fd.n[1], CL.CARD_H * fd.n[2]]);
      for (let ch = 0; ch < 3; ch++) {
        const cap = caps && caps[i] && caps[i][ch] > 0 ? Math.min(1, Math.max(T_MIN, caps[i][ch])) : !(t[ch] > T_MIN) ? T_MIN : 0;
        ya[ch].push(-Math.log(Math.min(1, Math.max(T_MIN, t[ch]))));
        yb[ch].push(cap ? -Math.log(cap) - 1e-9 : 0);
      }
    });
    const fail = function (why) { return { ok: false, why: why, abs: null, rms: 0, used: all.length, spare: 0 }; };
    if (all.length < 5) return fail('few');
    /** Least squares over the columns in `free`; null when they cannot be told apart from these fields. */
    const solve = function (rows, y, free) {
      const n = free.length, A = [];
      for (let a = 0; a < n; a++) {
        A.push(new Float64Array(n + 1));
        for (let b = 0; b < n; b++) { let s = 0; for (const r of rows) s += r[free[a]] * r[free[b]]; A[a][b] = s; }
        let s = 0; rows.forEach(function (r, i) { s += r[free[a]] * y[i]; }); A[a][n] = s;
      }
      for (let p = 0; p < n; p++) {
        let best = p;
        for (let r = p + 1; r < n; r++) if (Math.abs(A[r][p]) > Math.abs(A[best][p])) best = r;
        if (Math.abs(A[best][p]) < 1e-9) return null;
        const t = A[p]; A[p] = A[best]; A[best] = t;
        for (let r = 0; r < n; r++) {
          if (r === p) continue;
          const f = A[r][p] / A[p][p];
          for (let q = p; q <= n; q++) A[r][q] -= f * A[p][q];
        }
      }
      const x = [0, 0, 0, 0, 0];
      free.forEach(function (col, a) { x[col] = A[a][n] / A[a][a]; });
      return x;
    };
    const abs = { white: [0, 0, 0], cyan: [0, 0, 0], magenta: [0, 0, 0], yellow: [0, 0, 0] }, names = ['white', 'cyan', 'magenta', 'yellow'];
    // A reading at the floor only says "at least this dark". Taken as a value it would make a dense color
    // look weaker than it is and push the difference into the others, so it is left out of that channel,
    // unless the result would then let more light through there than the floor: then it is held at the
    // floor. A color that is black in a channel in every field it is in (yellow in blue) cannot be
    // measured there at all; it gets the smallest value that makes all its fields as dark as the floor:
    // "at least this dense".
    // least squares over the columns `cols` with no absorption below zero; null when the rows do not determine them
    const fitRows = function (rows, y, cols) {
      if (rows.length < cols.length || !solve(rows, y, cols)) return null;
      let free = cols.slice(), x = null;
      for (let round = 0; round < 5; round++) {
        x = solve(rows, y, free);
        if (!x) return null;
        let worst = -1;
        for (let col = 1; col < 5; col++) if (x[col] < 0 && (worst < 0 || x[col] < x[worst])) worst = col;
        if (worst < 0) break;
        free = free.filter(function (col) { return col !== worst; }); // an absorption cannot be negative: hold it at zero
      }
      for (let col = 1; col < 5; col++) if (x[col] < 0) x[col] = 0;
      return x;
    };
    let sum = 0, spare = Infinity;
    for (let ch = 0; ch < 3; ch++) {
      const idx = all.map(function (_, i) { return i; });
      const open = idx.filter(function (i) { return !yb[ch][i]; }), dark = idx.filter(function (i) { return yb[ch][i] > 0; });
      // a filament none of whose fields can be read in this channel
      const blind = [1, 2, 3, 4].filter(function (col) { return !open.some(function (i) { return all[i][col] > 0; }); });
      const cols = [0, 1, 2, 3, 4].filter(function (col) { return blind.indexOf(col) < 0; });
      // the white itself, or a filament with no field at all (not even a dark one): nothing to go on
      if (blind.indexOf(1) >= 0 || blind.some(function (col) { return !dark.some(function (i) { return all[i][col] > 0; }); })) return fail('few');
      const pred = function (x, i) { let p = 0; for (let col = 0; col < 5; col++) p += all[i][col] * x[col]; return p; };
      const hasBlind = function (i) { return blind.some(function (col) { return all[i][col] > 0; }); };
      let held = [], x = null, rows = null, y = null;
      const run = function () {
        const use = open.concat(held);
        rows = use.map(function (i) { return all[i]; }); y = use.map(function (i) { return yb[ch][i] || ya[ch][i]; });
        return fitRows(rows, y, cols);
      };
      x = run();
      // not enough fields with a real reading: the upper limits have to serve as readings
      if (!x) { held = dark.filter(function (i) { return !hasBlind(i); }); x = run(); }
      if (!x) return fail('few');
      for (let guard = 0; guard < dark.length; guard++) {
        let worst = -1, by = 1e-6;
        dark.forEach(function (i) {
          if (held.indexOf(i) >= 0 || hasBlind(i)) return;
          if (yb[ch][i] - pred(x, i) > by) { by = yb[ch][i] - pred(x, i); worst = i; }
        });
        if (worst < 0) break;
        held.push(worst);
        const nx = run();
        if (!nx) { held.pop(); run(); break; }
        x = nx;
      }
      blind.forEach(function (col) {
        let need = 0;
        dark.forEach(function (i) { if (all[i][col] > 0) need = Math.max(need, (yb[ch][i] - pred(x, i)) / all[i][col]); });
        x[col] = need;
      });
      for (let col = 1; col < 5; col++) abs[names[col - 1]][ch] = x[col];
      let part = 0;
      rows.forEach(function (r, i) { const d = pred(x, open.concat(held)[i]) - y[i]; part += d * d; });
      // per equation beyond the unknowns: with exactly as many there is nothing left to check the readings against
      sum += part / Math.max(1, rows.length - cols.length);
      spare = Math.min(spare, rows.length - cols.length);
    }
    // every filament has to stop light somewhere, and none can be denser than anything printable
    const strong = function (a) { const m = Math.max(a[0], a[1], a[2]); return m > 0.05 && m < 80; };
    if (!names.every(function (nm) { return strong(abs[nm]); })) return fail('weak');
    return { ok: true, why: '', abs: abs, rms: Math.sqrt(sum / 3), used: all.length, spare: spare };
  };

  /**
   * The measured absorptions are kept per filament, under role, color and TD value: "cyan|#00a3ff|1.4".
   * Another spool (other color or TD value) gets its own entry, and going back to a filament that was
   * measured before brings its values back.
   */
  CL.cardKey = function (role, hex, td) {
    return role + '|' + String(hex).trim().toLowerCase() + '|' + (Math.round(parseFloat(td) * 1e4) / 1e4);
  };
  /**
   * A filament as a line for the list in data/filaments.js, in the format the list is written in.
   * f: { id, brand, name, role, hex, td, abs: [r, g, b] or nothing, note, kit }; abs is rounded to two decimals.
   */
  CL.listEntry = function (f) {
    const q = function (s) { return "'" + String(s).replace(/[\r\n]+/g, ' ').replace(/[\\']/g, '\\$&') + "'"; };
    const td = Number(f.td), n2 = function (x) { return String(Math.round(x * 100) / 100); };
    let s = '{ id: ' + q(f.id) + ', brand: ' + q(f.brand) + ', name: ' + q(f.name) + ', role: ' + q(f.role) + ', hex: ' + q(String(f.hex).toLowerCase()) + ', td: ' + (Number.isInteger(td) ? td.toFixed(1) : String(td));
    if (Array.isArray(f.abs) && f.abs.length === 3) s += ', abs: [' + f.abs.map(n2).join(', ') + ']';
    if (f.note) s += ', note: ' + q(f.note);
    if (f.kit) s += ', kit: ' + q(f.kit);
    return s + ' },';
  };
  /** Keeps the well-formed entries of a stored library { key: [r,g,b] }; anything else is dropped. */
  CL.cardLibClean = function (lib) {
    const out = {};
    if (!lib || typeof lib !== 'object') return out;
    Object.keys(lib).forEach(function (k) {
      const a = lib[k];
      if (!/^(white|cyan|magenta|yellow)\|#[0-9a-f]{6}\|\d{1,3}(\.\d{1,4})?$/.test(k)) return;
      if (!Array.isArray(a) || a.length !== 3 || !a.every(function (x) { return typeof x === 'number' && isFinite(x) && x >= 0 && x < 1000; })) return;
      out[k] = a.map(function (x) { return Math.round(x * 1e4) / 1e4; });
    });
    return out;
  };

  // ---------- Reading the color card from a photo ----------
  // The card lies on the screen inside a "stage" the app draws: a white area under the card, gray patches
  // of known brightness, the screen's three colors alone, and a pink dot in each corner. A photo of all of
  // it is enough: the dots say where everything is, the gray patches say how the camera renders
  // brightness, the three colors how it mixes the screen's colors, and the white next to the card what
  // "all light" looks like at that spot. What comes out is the share of the screen's red, green and blue
  // each field lets through, without anybody judging a color by eye.

  /**
   * The stage in millimeters, origin top left. Regions are [x, y, w, h].
   *   dots: centers of the four corner dots (top left, top right, bottom right, bottom left)
   *   grays: patches with the linear brightness `lv`; colors: the screen's red, green, blue at full
   *   whites: places beside the card where the bare white is read
   */
  CL.CARD_STAGE = (function () {
    // From top to bottom: gray patches, colors, then the card on white with its grip hanging out at the
    // bottom. Nothing lies below the card, where the hand holding it is; the lower dots sit beside it.
    // The gray patches are not sorted by brightness: the brightest sit in the middle and bright and dark
    // alternate, so a backlight that is brighter on one side does not tilt the whole scale.
    const W = 124, H = 84, lv = [0.06, 0.25, 0.015, 0.7, 1, 0.5, 0, 0.35, 0.03, 0.12];
    const st = { w: W, h: H, dotR: 3.5, dots: [[6, 6], [W - 6, 6], [W - 6, 74], [6, 74]],
      white: [14, 28, 96, 41], card: [24.5, 35, 75, 34], grip: [24.5, 69, 75, 12], grays: [], colors: [], fields: [],
      // The grip lies on black: what is seen of it there is room light thrown back by the card, not light
      // coming through. Two places, at the ends of the grip, where no finger should be.
      room: [[26, 73.5, 6, 6], [92, 73.5, 6, 6]],
      // bare white left of, right of and above the card; not below, where fingers may be
      whites: [[17, 36, 4.5, 8], [102.5, 36, 4.5, 8], [17, 58, 4.5, 8], [102.5, 58, 4.5, 8], [52, 29.5, 20, 3]] };
    lv.forEach(function (l, i) { st.grays.push({ lv: l, at: [12.7 + i * 10, 4, 8.6, 9] }); });
    // the screen's three colors alone and in pairs, at half brightness (so a camera that
    // pushes colors has room above them): from these
    // the camera's way of mixing colors is read
    [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 0]].forEach(function (c, i) { st.colors.push({ rgb: c, lv: 0.5, at: [25 + i * 13, 16, 9, 9] }); });
    // an earlier version of the stage showed only the three colors, at full brightness: photos of it are still read
    st.colors3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(function (c, i) { return { rgb: c, lv: 1, at: [40.5 + i * 17, 16, 9, 9] }; });
    // measuring area of field i: the middle 6 x 6 mm of its 13 x 12 mm of color (see CL.colorCard)
    CL.CARD_FIELDS.forEach(function (f, i) { st.fields.push([st.card[0] + (i % 5) * 15 + 4.5, st.card[1] + ((i / 5) | 0) * 17 + 4, 6, 6]); });
    return st;
  })();
  CL.PHOTO_FLOOR = 0.006; // below this share a photo cannot tell a field from black

  /** 3x3 matrix (9 numbers, row by row) that takes the four points `from` to the four points `to`; null if they do not span a quadrilateral. */
  CL.homography = function (from, to) {
    const A = [];
    for (let i = 0; i < 4; i++) {
      const x = from[i][0], y = from[i][1], u = to[i][0], v = to[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let p = 0; p < 8; p++) {
      let best = p;
      for (let r = p + 1; r < 8; r++) if (Math.abs(A[r][p]) > Math.abs(A[best][p])) best = r;
      if (Math.abs(A[best][p]) < 1e-10) return null;
      const t = A[p]; A[p] = A[best]; A[best] = t;
      for (let r = 0; r < 8; r++) {
        if (r === p) continue;
        const f = A[r][p] / A[p][p];
        for (let q = p; q <= 8; q++) A[r][q] -= f * A[p][q];
      }
    }
    const h = [];
    for (let p = 0; p < 8; p++) h.push(A[p][8] / A[p][p]);
    h.push(1);
    return h;
  };
  CL.project = function (h, x, y) {
    const w = h[6] * x + h[7] * y + h[8];
    return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
  };

  // a pixel of a corner dot: red and blue bright, green clearly below both
  const pink = function (d, o) { const m = Math.min(d[o], d[o + 2]); return m > 110 && d[o + 1] < 0.75 * m; };

  /**
   * Finds the four corner dots in a photo { data: RGBA bytes, width, height }.
   * Returns their centers [[x,y] x4] in the order top left, top right, bottom right, bottom left as they
   * lie in the photo, or null. Whether they really are the dots is decided by CL.photoRead.
   */
  CL.photoDots = function (img) {
    const W = img.width, H = img.height, d = img.data, s = Math.max(1, Math.round(Math.max(W, H) / 900));
    const w = Math.floor(W / s), h = Math.floor(H / s), mask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (pink(d, (y * s * W + x * s) * 4)) mask[y * w + x] = 1;
    const blobs = [], stack = [];
    for (let q0 = 0; q0 < w * h; q0++) {
      if (mask[q0] !== 1) continue;
      let n = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
      stack.push(q0); mask[q0] = 2;
      while (stack.length) {
        const q = stack.pop(), x = q % w, y = (q / w) | 0;
        n++; sx += x; sy += y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && mask[q - 1] === 1) { mask[q - 1] = 2; stack.push(q - 1); }
        if (x < w - 1 && mask[q + 1] === 1) { mask[q + 1] = 2; stack.push(q + 1); }
        if (y > 0 && mask[q - w] === 1) { mask[q - w] = 2; stack.push(q - w); }
        if (y < h - 1 && mask[q + w] === 1) { mask[q + w] = 2; stack.push(q + w); }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      // a dot is roundish and filled; a pink field of the card or a reflection is not kept apart here by
      // shape alone, so size decides below
      if (n >= 12 && bw < 3 * bh && bh < 3 * bw && n > 0.5 * bw * bh) blobs.push({ n: n, x: (sx / n + 0.5) * s, y: (sy / n + 0.5) * s });
    }
    if (blobs.length < 4) return null;
    // the four dots are equally large: of all blobs, take those closest in size to the median of the largest ones
    blobs.sort(function (a, b) { return b.n - a.n; });
    const top = blobs.slice(0, 8), out = [];
    // outermost in each diagonal direction
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (dir) {
      let best = null, bv = -Infinity;
      top.forEach(function (b) { const v = dir[0] * b.x + dir[1] * b.y; if (v > bv) { bv = v; best = b; } });
      out.push(best);
    });
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (out[i] === out[j]) return null;
    const ns = out.map(function (b) { return b.n; });
    if (Math.max.apply(null, ns) > 4 * Math.min.apply(null, ns)) return null;
    return out.map(function (b) { return [b.x, b.y]; });
  };

  /** Center of the pink dot around a tapped point, or the point itself when there is none. */
  CL.photoSnap = function (img, x, y) {
    const W = img.width, H = img.height, d = img.data, r = Math.round(Math.max(W, H) * 0.03);
    let n = 0, sx = 0, sy = 0;
    for (let v = Math.max(0, Math.round(y) - r); v <= Math.min(H - 1, Math.round(y) + r); v++)
      for (let u = Math.max(0, Math.round(x) - r); u <= Math.min(W - 1, Math.round(x) + r); u++)
        if (pink(d, (v * W + u) * 4)) { n++; sx += u; sy += v; }
    return n >= 12 ? [sx / n + 0.5, sy / n + 0.5] : [x, y];
  };

  /** Puts four points in the order top left, top right, bottom right, bottom left (clockwise, starting nearest the top left). */
  CL.photoOrder = function (pts) {
    const cx = (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) / 4, cy = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) / 4;
    const p = pts.slice().sort(function (a, b) { return Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx); });
    let first = 0;
    for (let i = 1; i < 4; i++) if (p[i][0] + p[i][1] < p[first][0] + p[first][1]) first = i;
    return [0, 1, 2, 3].map(function (i) { return p[(first + i) % 4]; });
  };

  // solves the linear equations given as rows [a1 .. an, b]; null if they do not have one answer
  const gauss = function (A) {
    const n = A.length;
    for (let p = 0; p < n; p++) {
      let best = p;
      for (let r = p + 1; r < n; r++) if (Math.abs(A[r][p]) > Math.abs(A[best][p])) best = r;
      if (Math.abs(A[best][p]) < 1e-12) return null;
      const t = A[p]; A[p] = A[best]; A[best] = t;
      for (let r = 0; r < n; r++) {
        if (r === p) continue;
        const f = A[r][p] / A[p][p];
        for (let q = p; q <= n; q++) A[r][q] -= f * A[p][q];
      }
    }
    return A.map(function (row, p) { return row[n] / row[p]; });
  };
  // camera bytes of a region -> share of each of the screen's colors, with a scale and a color matrix of CL.photoRead
  const toScreen = function (m, tone, inv) {
    const q = [tone(0, m[0]), tone(1, m[1]), tone(2, m[2])];
    return inv.map(function (row) { return row[0] * q[0] + row[1] * q[1] + row[2] * q[2]; });
  };

  /**
   * Reads the stage from a photo.
   *   img: { data: RGBA bytes, width, height }, dots: the four corner dots in the photo (any order)
   *   stage: the stage that was photographed (default CL.CARD_STAGE)
   *   opt: { linear: the picture comes from a raw file (CL.arwDecode): its values are the light itself }
   * Returns { ok, why, readings, clipped, room, h, turn }
   *   room: room light thrown back by the card, as a share of the screen's white (already taken off the readings)
   *   readings[i]: [R,G,B] share of the screen's light field i lets through (0 = too dark to tell)
   *   caps[i]: [R,G,B], above 0 where the reading is only an upper limit (pass both to CL.cardFit)
   *   why: 'dots' (no quadrilateral), 'refs' (the gray patches are not where they should be, or not
   *        told apart: wrong points, or a photo too dark, too bright or too blurred)
   *   clipped: the white is at the camera's limit, bright fields may read too dark
   *   h: stage millimeters -> photo pixels, for drawing what was read
   */
  CL.photoRead = function (img, dots, stage, opt) {
    const linear = !!(opt && opt.linear);
    const st = stage || CL.CARD_STAGE, W = img.width, H = img.height, d = img.data;
    const fail = function (why) { return { ok: false, why: why, readings: null, caps: null, clipped: false, room: 0, h: null, turn: 0 }; };
    if (!dots || dots.length !== 4) return fail('dots');
    const ord = CL.photoOrder(dots);
    // median of each color over a region, in camera bytes
    const med = function (h, at) {
      const N = 13, v = [[], [], []];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const p = CL.project(h, at[0] + at[2] * (0.2 + 0.6 * (i + 0.5) / N), at[1] + at[3] * (0.2 + 0.6 * (j + 0.5) / N));
        const x = Math.round(p[0] - 0.5), y = Math.round(p[1] - 0.5);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const o = (y * W + x) * 4;
        v[0].push(d[o]); v[1].push(d[o + 1]); v[2].push(d[o + 2]);
      }
      if (v[0].length < N * N / 2) return null;
      return v.map(function (a) { a.sort(function (p, q) { return p - q; }); return (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2; });
    };
    const byLevel = st.grays.map(function (p, i) { return i; }).sort(function (a, b) { return st.grays[b].lv - st.grays[a].lv; });
    // the photo may be turned: take the turn in which grays and colors lie where the stage has them
    let bestH = null, bestScore = -1, bestTurn = 0, G = null, C = null;
    let colors = st.colors;
    for (let turn = 0; turn < 8; turn++) {
      const set = turn < 4 ? st.colors : st.colors3; // first the stage as it is, then the earlier one
      if (!set) continue;
      const h = CL.homography(st.dots, [0, 1, 2, 3].map(function (i) { return ord[(i + turn) % 4]; }));
      if (!h) continue;
      const g = st.grays.map(function (p) { return med(h, p.at); }), c = set.map(function (p) { return med(h, p.at); });
      if (g.some(function (x) { return !x; }) || c.some(function (x) { return !x; })) continue;
      // brightness of the patches, from the brightest level to black: has to fall all the way
      const lum = byLevel.map(function (i) { return g[i][0] + g[i][1] + g[i][2]; });
      let score = 0;
      for (let i = 1; i < lum.length; i++) if (lum[i] < lum[i - 1]) score++;
      c.slice(0, 3).forEach(function (x, i) { if (x[i] > x[(i + 1) % 3] + 12 && x[i] > x[(i + 2) % 3] + 12) score++; });
      if (lum[0] - lum[lum.length - 1] < 150) score = 0; // white and black hardly differ: not the patches
      if (score > bestScore) { bestScore = score; bestH = h; bestTurn = turn % 4; G = g; C = c; colors = set; }
    }
    if (!bestH) return fail('dots');
    if (bestScore < 10) return fail('refs');
    // The backlight of a screen is not even, and a photo is darker toward its corners. The bare white
    // around the card shows by how much: a plane through five places gives, for every point of the stage,
    // how bright "all light" is there. The gray and color patches lie elsewhere on the stage than the
    // card, so they are corrected with the same plane; since the plane itself is read through the gray
    // patches, this is done in a few rounds.
    const dec = function (b) { return CL.srgbToLin(b / 255); };
    const mid = function (at) { return [at[0] + at[2] / 2, at[1] + at[3] / 2]; };
    const wm = st.whites.map(function (at) { return med(bestH, at); });
    if (wm.some(function (m) { return !m; })) return fail('refs');
    // What the camera makes of no light at all: the darkest of the picture. A screen's black is not that:
    // it glows, seen from the side often clearly and bluish, and a field of the card can be darker than
    // the black patch because the filament holds that glow back too.
    const zero = (function () {
      // the darkest patch of the picture (median of a small area each, so single noisy pixels do not count)
      const cell = Math.max(8, Math.round(Math.max(W, H) / 48)), v = [[], [], []];
      let best = null, sum = Infinity;
      for (let y0 = 0; y0 + cell <= H; y0 += cell) for (let x0 = 0; x0 + cell <= W; x0 += cell) {
        v[0].length = v[1].length = v[2].length = 0;
        for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
          const o = ((y0 + ((j + 0.5) * cell / 5 | 0)) * W + x0 + ((i + 0.5) * cell / 5 | 0)) * 4;
          v[0].push(d[o]); v[1].push(d[o + 1]); v[2].push(d[o + 2]);
        }
        const m = v.map(function (a) { a.sort(function (p, q) { return p - q; }); return a[12]; });
        if (m[0] + m[1] + m[2] < sum) { sum = m[0] + m[1] + m[2]; best = m; }
      }
      const blk = G[byLevel[byLevel.length - 1]];
      // (one channel alone may read lower elsewhere, where a camera that pushes colors has cut it off: that is not black)
      const use = best && sum < blk[0] + blk[1] + blk[2] ? best : blk;
      return use.map(dec);
    })();
    let plane = null, tone = null, inv = null, diag = null;
    const shade = function (ch, p) { return plane ? Math.max(0.5, Math.min(1.5, (plane[ch].m + plane[ch].gx * (p[0] - plane[ch].x) + plane[ch].gy * (p[1] - plane[ch].y)) / plane[ch].m)) : 1; };
    for (let round = 0; round < 4; round++) {
      // The glow of the screen's black, as a share of its white: where the three darkest patches, taken
      // as a straight line, say the camera's "no light" lies.
      const glow = [0, 1, 2].map(function (ch) {
        const pt = byLevel.slice(-3).map(function (i) { return [dec(G[i][ch]), st.grays[i].lv * shade(ch, mid(st.grays[i].at))]; });
        let mc = 0, ml = 0, scc = 0, scl = 0;
        pt.forEach(function (p) { mc += p[0] / 3; ml += p[1] / 3; });
        pt.forEach(function (p) { scc += (p[0] - mc) * (p[0] - mc); scl += (p[0] - mc) * (p[1] - ml); });
        if (!(scc > 1e-12) || !(scl > 0)) return 0;
        return Math.max(0, Math.min(0.08, -(ml + scl / scc * (zero[ch] - mc))));
      });
      // camera byte -> brightness on the screen, per color, through the gray patches
      const curve = [0, 1, 2].map(function (ch) {
        const pts = st.grays.map(function (p, i) { return { c: dec(G[i][ch]), l: (glow[ch] + (1 - glow[ch]) * p.lv) * shade(ch, mid(p.at)), n: 1 }; });
        pts.push({ c: zero[ch], l: 0, n: 1 });
        pts.sort(function (a, b) { return a.l - b.l; });
        // from dark to bright; where noise makes a darker patch read brighter, both get their mean
        for (let i = 1; i < pts.length; i++) {
          if (pts[i].c > pts[i - 1].c + 1e-9) continue;
          const a = pts[i - 1], b = pts[i];
          pts.splice(i - 1, 2, { c: (a.c * a.n + b.c * b.n) / (a.n + b.n), l: (a.l * a.n + b.l * b.n) / (a.n + b.n), n: a.n + b.n });
          i = Math.max(0, i - 2);
        }
        return pts;
      });
      if (!linear && curve.some(function (p) { return p.length < 5; })) return fail('refs');
      tone = function (ch, b) {
        const p = curve[ch], c = dec(b);
        if (c <= p[0].c) return p[0].l;
        for (let i = 1; i < p.length; i++) {
          if (c > p[i].c) continue;
          const a = p[i - 1], b = p[i];
          // between two patches a camera curve runs like a power, not like a straight line; next to black only a line can be drawn
          if (a.l >= 0.01 && a.c > 0) return a.l * Math.pow(c / a.c, Math.log(b.l / a.l) / Math.log(b.c / a.c));
          return a.l + (b.l - a.l) * (c - a.c) / (b.c - a.c);
        }
        // brighter than the brightest patch: go on along the last piece, within reason
        const lo = p[p.length - 2], hi = p[p.length - 1];
        return Math.min(2.5, hi.l + (hi.l - lo.l) * (c - hi.c) / (hi.c - lo.c));
      };
      if (linear) {
        // A raw file holds the light itself: brightness is the camera's value above its black, in units of
        // the white patch. No curve through the gray patches. That curve would have to be carried on beyond
        // its brightest patch, because the bare white beside the card is often brighter than the patches
        // (they sit near the edge of the picture, where a lens is darker), and it would take the screen's
        // own curve for the camera's: two photos of one card came out 40 % apart in red that way.
        const topG = byLevel[0], unit = [0, 1, 2].map(function (ch) { return 1 / Math.max(1e-6, dec(G[topG][ch]) - zero[ch]); });
        tone = function (ch, b) { return Math.max(0, dec(b) - zero[ch]) * unit[ch]; };
      }
      // How the camera mixes the screen's colors: camera = M x screen. Phones push colors apart (a pure
      // red comes out redder than the red in white), which means negative shares of the other two colors.
      // Those cannot be seen on a pure color, where the camera has nothing to take away from; they show on
      // the mixed patches. Each row sums to 1, because gray stays gray, as the gray patches say.
      const M = [];
      for (let r = 0; r < 3; r++) {
        // unknowns: the three shares of row r and the multiplier of "sum = 1"
        const A = [[0, 0, 0, 1, 1], [0, 0, 0, 1, 0], [0, 0, 0, 1, 0], [1, 1, 1, 0, 1]];
        A[0][4] = 0;
        let seen = 0;
        colors.forEach(function (p, k) {
          const q = tone(r, C[k][r]);
          if (!(q > 1e-4)) return; // at the camera's black: only says "nothing or less"
          const sh = shade(r, mid(p.at)), lv = p.lv || 1, s = p.rgb.map(function (v, j) { return (glow[j] + (1 - glow[j]) * v * lv) * sh; });
          for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += s[i] * s[j]; A[i][4] += s[i] * q; }
          seen++;
        });
        if (!seen) return fail('refs');
        // where the patches leave it open how the taking-away is split between the other two colors: evenly
        const a = (r + 1) % 3, b = (r + 2) % 3, lam = 1e-3 * seen;
        A[a][a] += lam; A[b][b] += lam; A[a][b] -= lam; A[b][a] -= lam;
        let x = null;
        if (linear) {
          // the color patches may all be darker than the plane says (edge of the picture): only their
          // proportions count, so the shares are fitted freely and then brought to a sum of 1
          const f = gauss(A.slice(0, 3).map(function (row) { return [row[0], row[1], row[2], row[4]]; })), sum = f ? f[0] + f[1] + f[2] : 0;
          x = sum > 0.2 ? f.map(function (v) { return v / sum; }) : null;
        } else x = gauss(A);
        if (!x) return fail('refs');
        M.push([x[0], x[1], x[2]]);
      }
      const det = M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
      if (!(det > 0.05)) return fail('refs'); // the camera does not keep the three colors apart
      inv = [
        [(M[1][1] * M[2][2] - M[1][2] * M[2][1]) / det, (M[0][2] * M[2][1] - M[0][1] * M[2][2]) / det, (M[0][1] * M[1][2] - M[0][2] * M[1][1]) / det],
        [(M[1][2] * M[2][0] - M[1][0] * M[2][2]) / det, (M[0][0] * M[2][2] - M[0][2] * M[2][0]) / det, (M[0][2] * M[1][0] - M[0][0] * M[1][2]) / det],
        [(M[1][0] * M[2][1] - M[1][1] * M[2][0]) / det, (M[0][1] * M[2][0] - M[0][0] * M[2][1]) / det, (M[0][0] * M[1][1] - M[0][1] * M[1][0]) / det],
      ];
      diag = { glow: glow, zero: zero, mix: M };
      // the plane through the white places, least squares
      const ws = st.whites.map(function (at, i) { const p = mid(at); return { x: p[0], y: p[1], t: toScreen(wm[i], tone, inv) }; });
      if (ws.some(function (p) { return Math.min(p.t[0], p.t[1], p.t[2]) < 0.3; })) return fail('refs');
      const n = ws.length;
      let mx = 0, my = 0;
      ws.forEach(function (p) { mx += p.x / n; my += p.y / n; });
      plane = [0, 1, 2].map(function (ch) {
        let m = 0, sxx = 0, sxy = 0, syy = 0, sxt = 0, syt = 0;
        ws.forEach(function (p) { m += p.t[ch] / n; });
        ws.forEach(function (p) { const dx = p.x - mx, dy = p.y - my, dt = p.t[ch] - m; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; sxt += dx * dt; syt += dy * dt; });
        const dd = sxx * syy - sxy * sxy;
        return { m: m, x: mx, y: my, gx: (sxt * syy - syt * sxy) / dd, gy: (syt * sxx - sxt * sxy) / dd };
      });
    }
    // each plane is in the units of the scale its round built, so the last round's scale has to read the white once more
    const level = [0, 1, 2].map(function (ch) { return plane[ch].m; });
    // Room light on the card: the darker of the two places on the grip (a finger on one of them is
    // brighter than the card). The fields throw back about as much, so it is taken off them.
    let room = null;
    st.room.forEach(function (at) {
      const m = med(bestH, at);
      if (!m) return;
      const t = toScreen(m, tone, inv).map(function (x) { return Math.max(0, x); }); // room light does not follow the backlight: kept as it is
      if (!room || t[0] + t[1] + t[2] < room[0] + room[1] + room[2]) room = t;
    });
    if (!room) room = [0, 0, 0];
    // A color the camera shows as black in a field was cut off there: a camera that pushes colors takes
    // the other two away from it and stops at black. What comes out for it is then only the most it can
    // have been, and is handed on as such (caps), not as a reading.
    const caps = [];
    const readings = st.fields.map(function (at) {
      const m = med(bestH, at);
      if (!m) return null;
      const t = toScreen(m, tone, inv), p = mid(at), cap = [0, 0, 0];
      const out = t.map(function (x, ch) {
        const r = (x - room[ch]) / Math.max(0.05, level[ch] * shade(ch, p));
        if (r >= CL.PHOTO_FLOOR && tone(ch, m[ch]) < 0.002) { cap[ch] = Math.min(1, r); return cap[ch]; }
        return r < CL.PHOTO_FLOOR ? 0 : Math.min(1, r);
      });
      caps.push(cap);
      return out;
    });
    if (readings.some(function (r) { return !r; })) return fail('refs');
    // A stage whose card has fields with a pattern of lines (st.lines): per field the mean over the whole
    // measuring area, row by row, instead of the median, and how much of the pattern is left to see.
    // Done for every field: the plain ones show what noise alone gives.
    let stats = null;
    if (st.lines) stats = st.fields.map(function (at) {
      const N = 48, rows = [], p = mid(at);
      for (let j = 0; j < N; j++) {
        const sum = [0, 0, 0];
        let n = 0;
        for (let i = 0; i < N; i++) {
          // between the four pixels around the point: a point on the edge of a row counts for both sides
          const q = CL.project(bestH, at[0] + at[2] * (i + 0.5) / N, at[1] + at[3] * (j + 0.5) / N), x = Math.floor(q[0] - 0.5), y = Math.floor(q[1] - 0.5);
          if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) continue;
          const u = q[0] - 0.5 - x, v = q[1] - 0.5 - y, o = (y * W + x) * 4, o2 = o + W * 4;
          const a = toScreen([d[o], d[o + 1], d[o + 2]], tone, inv), b = toScreen([d[o + 4], d[o + 5], d[o + 6]], tone, inv), c = toScreen([d[o2], d[o2 + 1], d[o2 + 2]], tone, inv), e = toScreen([d[o2 + 4], d[o2 + 5], d[o2 + 6]], tone, inv);
          const t = [0, 1, 2].map(function (ch) { return (a[ch] * (1 - u) + b[ch] * u) * (1 - v) + (c[ch] * (1 - u) + e[ch] * u) * v; }); // mixed as light, not as camera bytes
          sum[0] += t[0]; sum[1] += t[1]; sum[2] += t[2]; n++;
        }
        if (n) rows.push(sum.map(function (v, ch) { return Math.max(0, (v / n - room[ch]) / Math.max(0.05, level[ch] * shade(ch, p))); }));
      }
      if (rows.length < N / 2) return null;
      const mean = [0, 1, 2].map(function (ch) { let m = 0; rows.forEach(function (r) { m += r[ch] / rows.length; }); return Math.min(1, m); });
      // the brightest and the darkest quarter of the rows: (bright - dark) / (bright + dark)
      const mod = [0, 1, 2].map(function (ch) {
        const a = rows.map(function (r) { return r[ch]; }).sort(function (u, v) { return u - v; }), q = Math.max(1, a.length >> 2);
        let lo = 0, hi = 0;
        for (let i = 0; i < q; i++) { lo += a[i]; hi += a[a.length - 1 - i]; }
        return hi + lo > 1e-6 ? (hi - lo) / (hi + lo) : 0;
      });
      return { mean: mean, mod: mod };
    });
    const clipped = G[byLevel[0]].some(function (b) { return b >= 252; });
    return { ok: true, why: '', readings: readings, caps: caps, clipped: clipped, room: Math.max(room[0] / level[0], room[1] / level[1], room[2] / level[2]), stats: stats, diag: diag, colors: colors, h: bestH, turn: bestTurn };
  };

  // ---------- Expert card ----------
  // One card for everything the model takes for granted and a photo can check: each color in 1, 2 and 3
  // layers (does the second layer hold back as much as the first?), the colors stacked (do they multiply,
  // does the order matter?), white in six thicknesses (does it darken along a straight line, which way does
  // it tint?), and rows of color next to rows without (do they blend into one tone under the relief, and
  // how much of the rows is left to see?). 30 fields of 12 x 12 mm on 72 x 60 mm, a grip below.
  // It is read like the color card, on its own stage (CL.XCARD_STAGE), and is not offered in the normal
  // interface: the app shows it only in its hidden expert mode.
  CL.XCARD_COLS = 6;
  CL.XCARD_PITCH = 12; // mm from field to field
  /**
   * The fields in reading order.
   *   kind: 'single' | 'mix' | 'white' | 'lines', thick: mm in total, n: layers of [cyan, magenta, yellow],
   *   order: the filaments from the bottom up, white: mm of white in the light path,
   *   lines only: every row or rows of the cells get the stack `on` instead of n (frac: share of those rows)
   */
  CL.XCARD_FIELDS = (function () {
    const F = [], L = ['C', 'M', 'Y'];
    const name = function (n, order) { return order.filter(function (f) { return n[f] > 0; }).map(function (f) { return L[f] + (n[f] > 1 ? n[f] : ''); }).join('+'); };
    const add = function (o) {
      o.order = o.order || [0, 1, 2];
      o.id = F.length + 1;
      o.white = Math.round((o.thick - CL.CARD_H * (o.n[0] + o.n[1] + o.n[2])) * 1000) / 1000;
      F.push(o);
    };
    [0, 1, 2].forEach(function (f) { [1, 2, 3].forEach(function (k) { const n = [0, 0, 0]; n[f] = k; add({ kind: 'single', thick: 1, n: n, label: L[f] + ' ×' + k }); }); });
    [[[1, 1, 0]], [[1, 0, 1]], [[0, 1, 1]], [[0, 1, 1], [2, 1, 0]], [[1, 1, 1]], [[1, 1, 1], [2, 1, 0]]].forEach(function (m) { add({ kind: 'mix', thick: 1, n: m[0], order: m[1], label: name(m[0], m[1] || [0, 1, 2]) }); });
    [0.6, 0.8, 1, 1.4, 2, 3].forEach(function (d) { add({ kind: 'white', thick: d, n: [0, 0, 0], label: 'W ' + d }); });
    const fr = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
    [[1, [0, 0, 0], [0, 1, 1], 0.25], [1, [0, 0, 0], [0, 1, 1], 0.5], [1, [0, 0, 0], [0, 1, 1], 0.75], [1, [0, 0, 1], [0, 1, 1], 0.25], [1, [0, 0, 1], [0, 1, 1], 0.5],
      [2, [0, 0, 0], [0, 1, 1], 0.5], [2, [0, 0, 0], [0, 1, 1], 0.25], [1, [0, 0, 0], [1, 0, 0], 0.5], [1, [0, 0, 0], [0, 1, 0], 0.5]].forEach(function (l) {
      const base = l[1][0] + l[1][1] + l[1][2] ? name(l[1], [0, 1, 2]) : 'W';
      add({ kind: 'lines', thick: l[0], n: l[1], on: l[2], frac: l[3], label: name(l[2], [0, 1, 2]) + ' ' + fr[l[3]] + ' / ' + base + (l[0] !== 1 ? ' · ' + l[0] + ' mm' : '') });
    });
    return F;
  })();
  /** Whether cell row `cj` of a lines field gets the stack `on`: every fourth row, every second, or three of four. */
  CL.xcardRow = function (frac, cj) { return frac <= 0.25 ? (cj & 3) === 0 : frac <= 0.5 ? (cj & 1) === 0 : (cj & 3) !== 3; };

  /** Pixels (of 0.2 mm) per cell of the card for a cell width in mm; a width the fields cannot be cut into gets the common one. */
  const xcardM = function (cell) {
    const P = Math.round(CL.XCARD_PITCH / 0.2), M = Math.max(1, Math.round((cell || 0.4) / 0.2));
    return P % M ? 2 : M;
  };
  /**
   * Share of a lines field's measuring window (the middle 4.8 mm, see CL.XCARD_STAGE) that lies on rows with
   * the stack `on`, for a card printed with cells of `cell` mm. The window holds whole periods of the patterns
   * up to 0.6 mm cells, so the share is fd.frac there. At 0.8 mm it holds one and a half periods of four
   * cells, and the three-of-four pattern has 4 of its 6 rows inside: 0.667, not 0.75.
   */
  CL.xcardShare = function (fd, cell) {
    const mm = xcardM(cell) * 0.2, M = xcardM(cell), c0 = Math.ceil(6 / M), c1 = Math.floor(54 / M), a = 3.6, b = 8.4;
    let on = 0;
    for (let cj = c0; cj < c1; cj++) {
      const lo = Math.max(a, cj * mm), hi = Math.min(b, (cj + 1) * mm);
      if (hi > lo && CL.xcardRow(fd.frac, cj - c0)) on += hi - lo;
    }
    return Math.round(on / (b - a) * 1e6) / 1e6;
  };

  /**
   * o: { cell: width of a color cell in mm = nozzle width (default 0.4) }
   * Returns the same as CL.colorCard, plus cell.
   */
  CL.expertCard = function (o) {
    const res = 0.2, P = Math.round(CL.XCARD_PITCH / res), EMBOSS = 0.4, GRIP = 60; // field 60 px, grip 12 mm
    const M = xcardM(o && o.cell);
    const cols = CL.XCARD_COLS, F = CL.XCARD_FIELDS, rows = Math.ceil(F.length / cols), X = cols * P, Y = rows * P + GRIP, bx = X / M, by = Y / M, Lz = CL.CARD_ZONE;
    const zoneTop = CL.CARD_BASE + Lz * CL.CARD_H, flat = CL.CARD_THICK - zoneTop;
    const relief = new Float32Array(X * Y).fill(flat);
    const counts = [], lo = [], hi = [];
    for (let f = 0; f < 3; f++) { counts.push(new Uint8Array(bx * by)); lo.push(new Uint8Array(bx * by)); hi.push(new Uint8Array(bx * by)); }
    const c0 = Math.ceil(6 / M), c1 = Math.floor(54 / M); // color in the cells c0 .. c1-1 of a field: inside the rim
    F.forEach(function (fd, i) {
      const x0 = (i % cols) * P, y0 = ((i / cols) | 0) * P, top = fd.thick - zoneTop;
      // framed block 10.8 x 10.8 mm: a raised rim 0.6 mm wide, inside it the measuring area at the field's thickness
      for (let j = 3; j <= 56; j++) for (let k = 3; k <= 56; k++) {
        const rim = j <= 5 || j >= 54 || k <= 5 || k >= 54;
        relief[(y0 + j) * X + x0 + k] = top + (rim ? EMBOSS : 0);
      }
      for (let cj = c0; cj < c1; cj++) {
        const n = fd.kind === 'lines' && CL.xcardRow(fd.frac, cj - c0) ? fd.on : fd.n;
        for (let ci = c0; ci < c1; ci++) {
          const q = (y0 / M + cj) * bx + x0 / M + ci;
          let k = 0;
          fd.order.forEach(function (f) { counts[f][q] = n[f]; lo[f][q] = k; k += n[f]; hi[f][q] = k; });
        }
      }
    });
    // three ridges on the grip, to feel which side is the bottom
    for (let r = 0; r < 3; r++) for (let j = 0; j < 5; j++) for (let k = 40; k < X - 40; k++) relief[(rows * P + 12 + r * 15 + j) * X + k] = flat + EMBOSS;
    let volume = 0;
    for (let q = 0; q < relief.length; q++) volume += (zoneTop + relief[q]) * res * res;
    return {
      sol: { w: X, h: Y, bx: bx, by: by, m: M, counts: counts, lo: lo, hi: hi, zoneLayers: Lz, relief: relief },
      X: X, Y: Y, F: 0, res: res, h: CL.CARD_H, base: CL.CARD_BASE, fields: F, cols: cols, rows: rows, grip: GRIP * res, cell: Math.round(M * res * 100) / 100,
      volume: volume, maxHeight: 3 + EMBOSS,
    };
  };

  /** The stage of the expert card: laid out like CL.CARD_STAGE, with a taller place for the card. */
  CL.XCARD_STAGE = (function () {
    const W = 124, H = 110, lv = [0.06, 0.25, 0.015, 0.7, 1, 0.5, 0, 0.35, 0.03, 0.12], cx = 26, cy = 35, P = CL.XCARD_PITCH;
    const st = { w: W, h: H, dotR: 3.5, dots: [[6, 6], [W - 6, 6], [W - 6, 100], [6, 100]],
      white: [14, 28, 96, 67], card: [cx, cy, 72, 60], grip: [cx, 95, 72, 12], grays: [], colors: [], fields: [], lines: true,
      room: [[28, 99.5, 6, 6], [90, 99.5, 6, 6]],
      whites: [[17, 36, 4.5, 8], [102.5, 36, 4.5, 8], [17, 61, 4.5, 8], [102.5, 61, 4.5, 8], [17, 85, 4.5, 8], [102.5, 85, 4.5, 8], [52, 29.5, 20, 3]] };
    lv.forEach(function (l, i) { st.grays.push({ lv: l, at: [12.7 + i * 10, 4, 8.6, 9] }); });
    [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 0]].forEach(function (c, i) { st.colors.push({ rgb: c, lv: 0.5, at: [25 + i * 13, 16, 9, 9] }); });
    // measuring area: the middle 4.8 x 4.8 mm of a field's 9.6 mm of color: whole periods of the line patterns at 0.4 mm cells
    CL.XCARD_FIELDS.forEach(function (f, i) { st.fields.push([cx + (i % CL.XCARD_COLS) * P + 3.6, cy + ((i / CL.XCARD_COLS) | 0) * P + 3.6, 4.8, 4.8]); });
    return st;
  })();

  // linear sRGB -> Oklab
  const oklab = function (c) {
    const l = Math.cbrt(0.4122214708 * c[0] + 0.5363325363 * c[1] + 0.0514459929 * c[2]), m = Math.cbrt(0.2119034982 * c[0] + 0.6806995451 * c[1] + 0.1073969566 * c[2]), s = Math.cbrt(0.0883024619 * c[0] + 0.2817188376 * c[1] + 0.6299787005 * c[2]);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };

  /**
   * What a reading of the expert card says.
   *   readings, caps, stats: as CL.photoRead gives them for CL.XCARD_STAGE; o: { cell: mm, of the printed card }
   * The absorptions come from the plain fields (each color alone, white): CL.cardFit over 15 fields. All
   * else is compared with what those absorptions make the model expect.
   * Returns { ok, why, abs, rms, k, layers, mixes, order, white, lines, blur, skin }
   *   k: [R,G,B] what all fields lose alike (a factor per color, as CL.cardFit takes it)
   *   layers[f][n-1]: share of its own color's light ONE layer lets through, as seen in a stack of n layers
   *     (f: cyan in red, magenta in green, yellow in blue; null = too dark to tell). Alike for 1, 2, 3 = layers multiply.
   *   mixes: [{ id, dev: [R,G,B] }] reading / expected (1 = as the model says; null = too dark)
   *   order: [{ a, b, dev }] the same stack upside down: reading of field b / field a
   *   white: [{ id, thick, dev }] reading / the straight line through all white fields
   *   lines: [{ id, dev, thin, mod }] dev: [R,G,B] reading / what the two stacks give when their light adds up by
   *     area (as the solver takes it); thin: the same ratio if the rows acted like one evenly thinned color instead
   *     (in the channel where the two stacks differ most); mod: how much of the rows is left to see, above what
   *     plain fields show (0..1)
   *   blur: [{ thick, sigma }] width in mm of the blur that turns the printed rows into what the photo shows
   *     (camera included, so an upper limit; null = rows not seen any more)
   *   skin: { eff: [{ id, frac, eff, ideal }], part, gain } how far rows on white move the color from white toward
   *     the full stack (eff), against what a perfect blend of light would (ideal); part = eff / ideal over the
   *     fields, gain = 1 / part: the factor on the rows that would make up for it
   * Rows count with the share of the measuring window they really fill at this cell width (CL.xcardShare).
   *   glare: { max, fields: [id] } light that the fit cannot explain: per plain field the smallest of its three
   *     channels' reading minus what the fit expects (as a share of the screen's white), max = the largest of
   *     them, fields = those above CL.XCARD_GLARE. A filament takes light away, in one channel more than in
   *     another; a field that is brighter than the fit in all three channels got light from elsewhere: a
   *     reflection on the card, or a flaw in the print. Which field shows it says little about where the
   *     reflection lies, because the fit bends toward it.
   */
  // Light in all three channels beyond the fit, as a share of the screen's white, from which on a field counts
  // as lit from elsewhere. Three raw photos of one real card stayed at 0.45 to 0.6 %; made-up photos without a
  // reflection (noise, room light, shading, a tone curve) below 0.2 %; made-up reflections that put the main
  // absorptions off by more than 10 % were above it in 23 of 33 cases (the deviation alone caught 2 of them).
  // It cannot tell a reflection from stacks that hold back less than their single layers say: second and third
  // layers 10 to 20 % weaker than the first give 1.5 to 3 % as well. The page says both.
  CL.XCARD_GLARE = 0.015;
  CL.expertFit = function (readings, floor, caps, stats, o) {
    const F = CL.XCARD_FIELDS, T_MIN = floor > 0 ? floor : CL.CARD_T_MIN, Hh = CL.CARD_H, cell = (o && o.cell) || 0.4;
    const bad = function (why) { return { ok: false, why: why }; };
    if (!readings || readings.length !== F.length || readings.some(function (r) { return !r; })) return bad('few');
    const idx = function (pred) { const out = []; F.forEach(function (f, i) { if (pred(f)) out.push(i); }); return out; };
    const pure = idx(function (f) { return f.kind === 'single' || f.kind === 'white'; });
    const fit = CL.cardFit(pure.map(function (i) { return readings[i]; }), floor, caps ? pure.map(function (i) { return caps[i]; }) : null, pure.map(function (i) { return F[i]; }));
    if (!fit.ok) return bad(fit.why);
    const abs = fit.abs;
    const expect = function (n, thick) { return CL.cardExpect({ n: n, white: thick - Hh * (n[0] + n[1] + n[2]) }, abs); };
    const seen = function (i, ch) { return readings[i][ch] > T_MIN && !(caps && caps[i] && caps[i][ch] > 0); };
    const k = [0, 1, 2].map(function (ch) {
      let ks = 0, kn = 0;
      pure.forEach(function (i) { if (seen(i, ch)) { ks += Math.log(readings[i][ch] / Math.max(1e-9, expect(F[i].n, F[i].thick)[ch])); kn++; } });
      return kn ? Math.exp(ks / kn) : 1;
    });
    const dev = function (i) { const e = expect(F[i].n, F[i].thick); return [0, 1, 2].map(function (ch) { return seen(i, ch) && k[ch] * e[ch] > T_MIN ? readings[i][ch] / (k[ch] * e[ch]) : null; }); };
    const glare = { max: 0, fields: [] };
    idx(function (f) { return f.kind !== 'lines'; }).forEach(function (i) {
      const e = expect(F[i].n, F[i].thick);
      let g = Infinity;
      for (let ch = 0; ch < 3; ch++) if (!(caps && caps[i] && caps[i][ch] > 0)) g = Math.min(g, readings[i][ch] - k[ch] * e[ch]);
      if (g === Infinity) return;
      if (g > glare.max) glare.max = g;
      if (g > CL.XCARD_GLARE) glare.fields.push(F[i].id);
    });
    const single = idx(function (f) { return f.kind === 'single'; });
    const layers = [0, 1, 2].map(function (f) {
      return single.filter(function (i) { return F[i].n[f] > 0; }).map(function (i) {
        if (!seen(i, f)) return null;
        const T = readings[i][f] / (k[f] * Math.exp(-abs.white[f] * F[i].white));
        return Math.pow(Math.min(1, Math.max(1e-6, T)), 1 / F[i].n[f]);
      });
    });
    const mixIdx = idx(function (f) { return f.kind === 'mix'; });
    const mixes = mixIdx.map(function (i) { return { id: F[i].id, dev: dev(i) }; });
    const order = [];
    mixIdx.forEach(function (i) {
      if (F[i].order[0] === 0) return;
      const a = mixIdx.filter(function (j) { return F[j].order[0] === 0 && F[j].n.join() === F[i].n.join(); })[0];
      if (a === undefined) return;
      order.push({ a: F[a].id, b: F[i].id, dev: [0, 1, 2].map(function (ch) { return seen(a, ch) && seen(i, ch) ? readings[i][ch] / readings[a][ch] : null; }) });
    });
    const white = idx(function (f) { return f.kind === 'white'; }).map(function (i) { return { id: F[i].id, thick: F[i].thick, dev: dev(i) }; });
    // a stack as the card shows it plain, where it has such a field at 1 mm; else, and for other thicknesses, by the model
    const ref = function (n, thick, ch) {
      const i = idx(function (f) { return f.kind !== 'lines' && f.thick === 1 && f.order[0] === 0 && f.n.join() === n.join(); })[0];
      const v = i !== undefined && seen(i, ch) ? readings[i][ch] : k[ch] * expect(n, 1)[ch];
      return v * Math.exp(-abs.white[ch] * (thick - 1));
    };
    const plain = idx(function (f) { return f.kind !== 'lines'; });
    const noise = [0, 1, 2].map(function (ch) {
      if (!stats) return 0;
      const a = plain.filter(function (i) { return stats[i]; }).map(function (i) { return stats[i].mod[ch]; }).sort(function (u, v) { return u - v; });
      return a.length ? a[a.length >> 1] : 0;
    });
    const lineIdx = idx(function (f) { return f.kind === 'lines'; }), blur = [];
    const lines = lineIdx.map(function (i) {
      const fd = F[i], m = stats && stats[i] ? stats[i].mean : readings[i], fr = CL.xcardShare(fd, cell);
      let best = 0, bestD = 0;
      const dv = [0, 1, 2].map(function (ch) {
        const on = ref(fd.on, fd.thick, ch), off = ref(fd.n, fd.thick, ch), lin = fr * on + (1 - fr) * off;
        if (off - on > bestD) { bestD = off - on; best = ch; }
        return lin > T_MIN && m[ch] > T_MIN ? m[ch] / lin : null;
      });
      const on = ref(fd.on, fd.thick, best), off = ref(fd.n, fd.thick, best), m0 = on + off > 0 ? (off - on) / (off + on) : 0;
      const thin = Math.pow(on, fr) * Math.pow(off, 1 - fr) / Math.max(1e-9, fr * on + (1 - fr) * off);
      const mod = stats && stats[i] ? Math.max(0, stats[i].mod[best] - noise[best]) : null;
      if (fd.frac === 0.5 && fd.on[1] && fd.on[2] && !fd.n[2] && mod !== null) {
        // rows every second cell: a wave of 2 cells; what a blur of width sigma leaves of it (first harmonic, read as above)
        const P = 2 * cell;
        blur.push({ thick: fd.thick, sigma: mod > 0.004 && m0 > 0 ? P / (Math.PI * Math.SQRT2) * Math.sqrt(Math.max(0, Math.log(1.146 * m0 / mod))) : null });
      }
      return { id: fd.id, dev: dv, thin: thin, mod: mod };
    });
    // Rows on white, as the skin screen lays them: how far they move the color from white toward the full
    // stack, against the share of rows (the solver takes that to be the same).
    const wI = idx(function (f) { return f.kind === 'white' && f.thick === 1; })[0], sI = idx(function (f) { return f.kind === 'mix' && f.n.join() === '0,1,1' && f.order[0] === 0; })[0];
    const sc = 1 / Math.max(1e-6, readings[wI][0], readings[wI][1], readings[wI][2]);
    const lab = function (c) { return oklab(c.map(function (x) { return Math.max(0, x * sc); })); };
    const w = lab(readings[wI]), s = lab(readings[sI]), vx = s[1] - w[1], vy = s[2] - w[2], vv = vx * vx + vy * vy;
    const eff = [];
    let gs = 0, gn = 0;
    lineIdx.forEach(function (i) {
      const fd = F[i];
      if (fd.thick !== 1 || fd.n[0] + fd.n[1] + fd.n[2] || fd.on.join() !== '0,1,1') return;
      const proj = function (c) { return vv > 1e-8 ? ((c[1] - w[1]) * vx + (c[2] - w[2]) * vy) / vv : 0; };
      const fr = CL.xcardShare(fd, cell);
      const e = proj(lab(stats && stats[i] ? stats[i].mean : readings[i])), ideal = proj(lab(readings[sI].map(function (x, ch) { return fr * x + (1 - fr) * readings[wI][ch]; })));
      eff.push({ id: fd.id, frac: fd.frac, eff: e, ideal: ideal });
      if (e > 0.02 && ideal > 0.02) { gs += Math.log(ideal / e); gn++; }
    });
    return { ok: true, why: '', abs: abs, rms: fit.rms, spare: fit.spare, k: k, layers: layers, mixes: mixes, order: order, white: white, lines: lines, blur: blur, glare: glare,
      skin: { eff: eff, part: gn ? Math.exp(-gs / gn) : null, gain: gn ? Math.exp(gs / gn) : null } };
  };

  // ---------- Sony raw files ----------
  // A camera's raw file holds what the sensor saw, before the camera brightens shadows or pushes colors.
  // For measuring that is the better picture. Browsers cannot open raw files, so the one kind met so far
  // is read here: Sony ARW with Sony's own compression (one byte per pixel).

  /**
   * Reads a Sony ARW file (ArrayBuffer). bin: 4 (default) or 2 sensor pixels per picture pixel and side.
   * Returns { data: RGBA bytes (sRGB), width, height } at a quarter (or half) of the sensor's width and height, white balanced as shot and exposed so the brightest parts are near white;
   * or null when the file is not one this reader knows.
   */
  CL.arwDecode = function (buf, bin) {
    const f = new Uint8Array(buf), n = f.length;
    if (n < 16 || f[0] !== 0x49 || f[1] !== 0x49 || f[2] !== 42) return null; // little-endian TIFF
    const u16 = function (o) { return o + 1 < n ? f[o] | f[o + 1] << 8 : 0; };
    const u32 = function (o) { return o + 3 < n ? (f[o] | f[o + 1] << 8 | f[o + 2] << 16 | f[o + 3] << 24) >>> 0 : 0; };
    // tag -> numbers of a directory (short and long values only, that is all that is needed)
    const dir = function (off) {
      const t = {};
      if (!off || off + 2 > n) return t;
      const cnt = u16(off);
      for (let i = 0; i < cnt && off + 14 + i * 12 <= n; i++) {
        const e = off + 2 + i * 12, type = u16(e + 2), c = Math.min(u32(e + 4), 64), size = type === 3 || type === 8 ? 2 : type === 4 ? 4 : 0;
        if (!size) continue;
        const vo = size * c <= 4 ? e + 8 : u32(e + 8), v = [];
        for (let k = 0; k < c; k++) v.push(size === 2 ? u16(vo + 2 * k) : u32(vo + 4 * k));
        t[u16(e)] = v;
      }
      return t;
    };
    const top = dir(u32(4));
    let raw = null;
    (top[0x14a] || []).forEach(function (o) { const s = dir(o); if (s[0x103] && s[0x103][0] === 32767) raw = s; });
    if (!raw || !raw[0x100] || !raw[0x101] || !raw[0x111] || !raw[0x7010]) return null;
    const W = raw[0x100][0], H = raw[0x101][0], off = raw[0x111][0];
    if (!(W > 64 && H > 64) || W % 32 || off + W * H > n) return null; // one byte per pixel, or it is another kind of ARW
    const black = raw[0x7310] ? raw[0x7310][0] : 512, white = raw[0xc61d] ? raw[0xc61d][0] : 16383;
    const wbT = raw[0x7313] && raw[0x7313][1] > 0 ? raw[0x7313] : [1, 1, 1, 1], wb = [wbT[0] / wbT[1], 1, wbT[3] / wbT[1]];
    const pat = raw[0x828e] || [0, 1, 1, 2];
    if (pat.join() !== '0,1,1,2') return null; // red top left, as on every Sony so far
    // Sony's curve: the stored 11-bit steps get coarser toward the bright end
    const curve = new Uint16Array(0x4001), pts = [0, 0, 0, 0, 0, 4095];
    for (let i = 0; i < 4; i++) pts[i + 1] = raw[0x7010][i] >> 2 & 0xfff;
    for (let i = 0; i < 0x4001; i++) curve[i] = i;
    for (let i = 0; i < 5; i++) for (let j = pts[i] + 1; j <= pts[i + 1]; j++) curve[j] = curve[j - 1] + (1 << i);
    // Sixteen pixels of one color per 16 bytes: the largest and smallest value in full, the others as
    // 7-bit steps above the smallest.
    const R = new Uint16Array(W * H), pix = new Uint16Array(16);
    for (let row = 0; row < H; row++) {
      for (let dp = off + row * W, col = 0; col < W - 30; dp += 16) {
        const val = u32(dp), max = val & 0x7ff, min = val >>> 11 & 0x7ff, imax = val >>> 22 & 15, imin = val >>> 26 & 15;
        let sh = 0;
        while (sh < 4 && 0x80 << sh <= max - min) sh++;
        for (let bit = 30, i = 0; i < 16; i++) {
          if (i === imax) pix[i] = max;
          else if (i === imin) pix[i] = min;
          else { const p = ((u16(dp + (bit >> 3)) >> (bit & 7) & 0x7f) << sh) + min; pix[i] = p > 0x7ff ? 0x7ff : p; bit += 7; }
        }
        for (let i = 0; i < 16; i++, col += 2) R[row * W + col] = curve[pix[i] << 1];
        col -= col & 1 ? 1 : 31;
      }
    }
    // the part of the sensor the picture uses (left, top / width, height), if stated
    let x0 = 0, y0 = 0, cw = W, ch = H;
    if (raw[0x74c7] && raw[0x74c8] && raw[0x74c7][0] + raw[0x74c8][0] <= W && raw[0x74c7][1] + raw[0x74c8][1] <= H) { x0 = raw[0x74c7][0] & ~1; y0 = raw[0x74c7][1] & ~1; cw = raw[0x74c8][0]; ch = raw[0x74c8][1]; }
    // 4 x 4 sensor pixels (four red, eight green, four blue) -> one picture pixel, linear; or 2 x 2 for fine detail
    const B = bin === 2 ? 2 : 4, nq = B * B / 4, ow = Math.floor(cw / B), oh = Math.floor(ch / B), L = new Float32Array(ow * oh * 3), rng = white - black, hist = new Uint32Array(1024);
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < B; j += 2) for (let i = 0; i < B; i += 2) {
        const o = (y0 + y * B + j) * W + x0 + x * B + i;
        r += R[o]; g += R[o + 1] + R[o + W]; b += R[o + W + 1];
      }
      const q = (y * ow + x) * 3;
      L[q] = (r / nq - black) / rng; L[q + 1] = (g / (2 * nq) - black) / rng; L[q + 2] = (b / nq - black) / rng;
      hist[Math.max(0, Math.min(1023, Math.round(L[q + 1] * 1023)))]++;
    }
    // exposure: the brightest 0.3 % of the picture end up near white
    let acc = 0, topBin = 1023;
    while (topBin > 1 && acc + hist[topBin] < ow * oh * 0.003) acc += hist[topBin--];
    const gain = 0.85 / Math.max(1e-4, topBin / 1023), data = new Uint8ClampedArray(ow * oh * 4);
    for (let i = 0; i < ow * oh; i++) {
      for (let c = 0; c < 3; c++) {
        const v = L[i * 3 + c];
        // at the sensor's limit the value is not a measurement any more: shown as full white, which the reading flags
        data[i * 4 + c] = v > 0.985 ? 255 : Math.round(255 * CL.linToSrgb(Math.max(0, Math.min(1, v * wb[c] * gain))));
      }
      data[i * 4 + 3] = 255;
    }
    return { data: data, width: ow, height: oh };
  };
})(typeof window !== 'undefined' ? window : globalThis);
