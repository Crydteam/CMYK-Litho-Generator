# SUNLU PLA+ CMYK Lithophane

| | |
| --- | --- |
| Status | Measured with the color card, not validated by a print |
| Set id | `sunlu-pla-plus-cmyk` in `data/filaments.js` |
| Solver tuning | `default` |

## Measured values

From a printed color card (0.1 mm layers, photographed backlit). The values were read off the tool as
whole percent, so they are less exact than those of the eSUN set.

| Filament | TD | Light let through (red / green / blue) |
| --- | --- | --- |
| White | 2.5 | 41 / 44 / 27 % per mm |
| Cyan | 0.1 | 10 / 16 / 55 % per 0.1 mm layer |
| Magenta | 3.2 | 71 / 14 / 43 % per 0.1 mm layer |
| Yellow | 3.9 | 100 / 100 / 33 % per 0.1 mm layer |

## What follows from this

### The cyan is closer to a blue

One layer lets only 16 % of the green through; the cyan of eSUN and Snapmaker lets through 46 to
49 %. The project owner confirms that the filament really takes this much green. Blue comes out
strong. Green and turquoise come out dark and dull, because every layer of cyan that removes red
also removes most of the green. In the calculation a medium green turns yellow-green.

### The white is dense

2 mm of it let through about 17 / 19 / 7 %, against 42 / 34 / 19 % for the eSUN white. Prints can be
thinner for the same contrast, and they need a bright lamp. The white lets slightly more green than
red through; whether that is the filament or a color cast in the photo is open.

### The yellow is weak

One layer still lets 33 % of the blue through (eSUN 21 %, Snapmaker 18 %), so a saturated yellow or
orange takes one layer more.

These statements come from the measurement and the calculation. No print has confirmed them yet.
