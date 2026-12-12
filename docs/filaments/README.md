# Filament sets

One page per filament set: what was measured, what that means for the color mix, which solver tuning
the set uses and whether a print has confirmed it.

| Set | Status | Use it for | Page |
| --- | --- | --- | --- |
| eSUN PLA+ CMYK | Validated by a test print on 2026-12-05; tuned further since, not printed again | Landscapes and saturated colors; strong greens | [esun-pla-plus-cmyk.md](esun-pla-plus-cmyk.md) |
| Snapmaker SnapSpeed PLA CMYK | Measured with the color card; photos of test prints in the "Which filament?" tab | Sunsets and colorful pictures; dense white, so a bright lamp | [snapmaker-snapspeed-pla-cmyk.md](snapmaker-snapspeed-pla-cmyk.md) |
| SUNLU PLA+ CMYK Lithophane | Measured with the color card; photos of test prints in the "Which filament?" tab | Pictures with blue, red and warm tones; weak in green and turquoise, faces come out sallow; thin prints, bright lamp | [sunlu-pla-plus-cmyk.md](sunlu-pla-plus-cmyk.md) |
| Bambu Lab PLA Basic CMYK | Measured with the color card; photos of test prints in the "Which filament?" tab | Colorful pictures: strong, saturated colors in few clear steps; faces come out orange | [bambu-pla-basic-cmyk.md](bambu-pla-basic-cmyk.md) |
| Bavaria Filaments PLA CMYK Lithophane | Measured with the full calibration card; photos of test prints in the "Which filament?" tab | Colorful pictures and sunsets; mild colors, so at least 3 color layers (better 4); very clear white, so thick relief and little contrast | [bavaria-pla-cmyk-lithophane.md](bavaria-pla-cmyk-lithophane.md) |
| Extrudr PLA Litho | Measured with the old color card (10 fields), whole percent only | No recommendation yet | none yet |
| Bambu Lab PLA Palette | TD values only, not measured | No recommendation yet | none yet |

The column "Use it for" comes from the measured light transmission and the calculation. Only the eSUN
row rests on a print.

## Where a set shows up in the tool

- In the list "Filament set" on the first tab and on the "Calibration" tab.
- On the "Which filament?" tab: what the set suits (texts `res.good.<set>` and `res.bad.<set>` in
  `js/i18n.js`), its values, and the photos of test prints in `img/results/<set>/`
  (see [img/results/README.md](../../img/results/README.md); run `node tools/make-results.js` after
  adding photos).

## How a set is stored

- **Filament values** (color, TD, absorption per mm): `CL.FILAMENTS` in `data/filaments.js`.
- **Solver tuning** (the rules that choose the color stacks and shape the relief): `CL.SOLVER_TUNING`
  in the same file, one complete block per set. A set without its own block uses `default`.

## Tuning a set

1. A set without its own block uses `default`. To give a set other values, copy the `default` block
   under the id of the set and change values only there.
2. A new solver rule gets a switch, and every block names it: the test "Tuning block" in
   `tests/run.js` fails when a block misses a switch that `default` has.
3. Run `node tests/run.js`. The check "Set ... with its tuning: the result is the known one" fails when
   the change alters the result of the test picture for that set. That is expected for a tuning
   change: run `node tests/run.js --gold` and enter the printed line for the set in `GOLD` in
   `tests/run.js`. The same run prints, per set, the brightness range without and with black.
4. No set is frozen any more (eSUN was until 2026-12-07). When a tuning changes, the page of the set
   says so, and a print made before the change no longer confirms the current values.
