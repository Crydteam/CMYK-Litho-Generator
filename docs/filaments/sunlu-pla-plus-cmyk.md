# SUNLU PLA+ CMYK Lithophane

> **Coming soon in the generator.** Since version 1.1 a set needs a color table from its own measuring
> cards; this set's cards are not read yet. Until then it is not in the list "Filament set". What follows
> describes the earlier calculation from single filament values (address with `?sets=all`).

| | |
| --- | --- |
| Status | Measured with the color card, not validated by a print |
| Set id | `sunlu-pla-plus-cmyk` in `data/filaments.js` |
| Solver tuning | `default` |

## Measured values

From a printed color card (0.1 mm layers, photographed backlit). The values were read off the tool as
whole percent, so they are coarse.

| Filament | TD | Light let through (red / green / blue) |
| --- | --- | --- |
| White | 2.5 | 41 / 44 / 27 % per mm |
| Cyan | 0.1 | 10 / 16 / 55 % per 0.1 mm layer |
| Magenta | 3.2 | 71 / 14 / 43 % per 0.1 mm layer |
| Yellow | 3.9 | 100 / 100 / 33 % per 0.1 mm layer |

## What follows from this

### The cyan is closer to a blue

One layer lets only 16 % of the green through. The project owner confirms that the filament really takes this much green. Blue comes out
strong. Green and turquoise come out dark and dull, because every layer of cyan that removes red
also removes most of the green. In the calculation a medium green turns yellow-green.

### The white is dense

2 mm of it let through about 17 / 19 / 7 %. Prints can be
thinner for the same contrast, and they need a bright lamp. The white lets slightly more green than
red through; whether that is the filament or a color cast in the photo is open.

### The yellow is weak

One layer still lets 33 % of the blue through, so a saturated yellow or
orange takes one layer more.

These statements come from the measurement and the calculation. No print has confirmed them yet.

## Skin tones

Pale skin lies halfway between the bare white and the stack of one magenta and one yellow layer, and
no stack sits in between: one 0.1 mm layer of magenta already removes 86 % of the green. Without a
rule the solver took the red stack and faces came out red. The `default` tuning now keeps the bare
white for light, pale tints (`overC`, `overK`, `over0`, `overL`). Faces then take the color of the
white, which for this set is yellowish green, so portraits look pale and slightly sallow. This set
is therefore not the one for portraits. Calculated on one family
photo, not printed. Below the preview the tool warns when a large part of the image consists of such
tints.
