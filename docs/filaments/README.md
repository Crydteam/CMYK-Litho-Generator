# Filament sets

One page per filament set: what was measured, what that means for the color mix, which solver tuning
the set uses and whether a print has confirmed it.

| Set | Status | Use it for | Page |
| --- | --- | --- | --- |
| eSUN PLA+ CMYK | Validated by a test print on 2026-12-05; tuned further since, not printed again | Any photo; the safe choice, and the best greens of the three | [esun-pla-plus-cmyk.md](esun-pla-plus-cmyk.md) |
| Snapmaker SnapSpeed PLA CMYK | Measured with the color card, not printed | Any photo; colors close to eSUN, denser white, so darker shadows and a brighter lamp | [snapmaker-snapspeed-pla-cmyk.md](snapmaker-snapspeed-pla-cmyk.md) |
| SUNLU PLA+ CMYK Lithophane | Measured with the color card, not printed | Pictures with blue, red and warm tones; weak in green and turquoise, faces come out sallow; thin prints, bright lamp | [sunlu-pla-plus-cmyk.md](sunlu-pla-plus-cmyk.md) |
| Bambu Lab PLA Basic CMYK | TD values only, calculated, not printed | Portraits: the weak colors give skin tones; needs at least 5 color layers | [bambu-pla-basic-cmyk.md](bambu-pla-basic-cmyk.md) |
| Bavaria Filaments PLA CMYK Lithophane | Measured with the full calibration card, not printed | Colorful pictures and animals; weaker, cleaner colors, so at least 3 color layers (better 4); very clear white, so thick relief and little contrast | [bavaria-pla-cmyk-lithophane.md](bavaria-pla-cmyk-lithophane.md) |
| Extrudr PLA Litho | Measured with the old color card (10 fields), whole percent only | No recommendation yet | none yet |
| Bambu Lab PLA Palette | TD values only, not measured | No recommendation yet | none yet |

The column "Use it for" comes from the measured light transmission and the calculation. Only the eSUN
row rests on a print.

## How a set is stored

- **Filament values** (color, TD, absorption per mm): `CL.FILAMENTS` in `data/filaments.js`.
- **Solver tuning** (the rules that choose the color stacks and shape the relief): `CL.SOLVER_TUNING`
  in the same file, one complete block per set. A set without its own block uses `default`.

## Tuning a set

1. A set without its own block uses `default`. To give a set other values, copy the `default` block
   under the id of the set and change values only there.
2. A new solver rule gets a switch, and every block names it: the test "Tuning block" in
   `tests/run.js` fails when a block misses a switch that `default` has.
3. Run `node tests/run.js`.
4. No set is frozen any more (eSUN was until 2026-12-07). When a tuning changes, the page of the set
   says so, and a print made before the change no longer confirms the current values.
