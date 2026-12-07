# Filament sets

One page per filament set: what was measured, what that means for the color mix, which solver tuning
the set uses and whether a print has confirmed it.

| Set | Status | Use it for | Page |
| --- | --- | --- | --- |
| eSUN PLA+ CMYK | Validated by a test print, tuning frozen | Any photo; the safe choice, and the best greens of the three | [esun-pla-plus-cmyk.md](esun-pla-plus-cmyk.md) |
| Snapmaker SnapSpeed PLA CMYK | Measured with the color card, not printed | Any photo; colors close to eSUN, denser white, so darker shadows and a brighter lamp | [snapmaker-snapspeed-pla-cmyk.md](snapmaker-snapspeed-pla-cmyk.md) |
| SUNLU PLA+ CMYK Lithophane | Measured with the color card, not printed | Pictures with blue, red and warm tones; weak in green and turquoise, faces come out sallow; thin prints, bright lamp | [sunlu-pla-plus-cmyk.md](sunlu-pla-plus-cmyk.md) |
| Bambu Lab PLA Basic CMYK | TD values only, calculated, not printed | Portraits: the weak colors give skin tones; needs at least 5 color layers | [bambu-pla-basic-cmyk.md](bambu-pla-basic-cmyk.md) |
| Bambu Lab PLA Palette, Bavaria Filaments, Extrudr | TD values only, not measured | No recommendation yet | none yet |

The column "Use it for" comes from the measured light transmission and the calculation. Only the eSUN
row rests on a print.

## How a set is stored

- **Filament values** (color, TD, absorption per mm): `CL.FILAMENTS` in `data/filaments.js`.
- **Solver tuning** (the rules that choose the color stacks and shape the relief): `CL.SOLVER_TUNING`
  in the same file, one complete block per set. A set without its own block uses `default`.

## Tuning the next set without touching a confirmed one

1. Copy the `default` block under the id of the new set and change values only there.
2. If a set needs a rule the solver does not have yet, add it behind a new switch and leave that
   switch off (or at the old value) in every frozen block.
3. Run `node tests/run.js`. The test "Frozen set" computes a test image with the frozen set and
   compares the result with a stored checksum. If it fails, the change has altered a confirmed set.
   Put the change behind a switch and leave the stored checksum alone.
4. When a print confirms the new set, freeze it the same way: add a page here and a checksum test.
