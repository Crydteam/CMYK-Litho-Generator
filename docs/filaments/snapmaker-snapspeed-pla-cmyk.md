# Snapmaker SnapSpeed PLA CMYK

> **Coming soon in the generator.** Since version 1.1 a set needs a color table from its own measuring
> cards; this set's cards are not read yet. Until then it is not in the list "Filament set". What follows
> describes the earlier calculation from single filament values (address with `?sets=all`).

| | |
| --- | --- |
| Status | Measured with the color card, not validated by a print |
| Set id | `snapmaker-snapspeed-pla-cmyk` in `data/filaments.js` |
| Solver tuning | `default` |

## Measured values

From a printed color card (0.1 mm layers, photographed backlit). The values were read off the tool as
whole percent, so they are coarse.

| Filament | TD | Light let through (red / green / blue) |
| --- | --- | --- |
| White | 5.0 | 53 / 43 / 35 % per mm |
| Cyan | 1.5 | 20 / 49 / 65 % per 0.1 mm layer |
| Magenta | 2.2 | 99 / 15 / 52 % per 0.1 mm layer |
| Yellow | 4.6 | 100 / 100 / 18 % per 0.1 mm layer |

## What follows from this

The three colors are strong: one layer takes most of its own color. The magenta lets about half
of the blue through, which helps purple and pink.

The white is dense: 2 mm of it let through about 28 / 19 / 12 %. The relief therefore gives dark
shadows and much contrast, and the whole picture needs a bright lamp. It is also warm, so thick
relief shifts toward yellow-red.

These statements come from the measurement and the calculation. No print has confirmed them yet.
