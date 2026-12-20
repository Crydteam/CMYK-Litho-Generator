# SUNLU PLA+ CMYK Lithophane

| | |
| --- | --- |
| Status | In the generator since version 1.1.22, with a color table from its own measuring cards |
| Set id | `sunlu-pla-plus-cmyk` in `data/filaments.js` |
| Color table | `CL.KIT_STACKS['sunlu-pla-plus-cmyk']`: 120 stacks of up to 7 layers of 0.1 mm |
| Start values | 7 color layers, 2.6 mm thick at most |

## The color table

Read on 2026-12-19 from measuring card 1, measuring card 2 and a white plate, photographed on an LED panel
(4100 K, full brightness) with its edge covered: raw photos, 50 mm, f/8, ISO 100, each card at 1/200 s, 1/100 s and 1/15 s.

- The set is dense: one layer each of cyan, magenta and yellow lets about 2 % of the light through. The photos
  at 1/15 s are therefore used too, they carry the dark stacks. Of the 272 fields of a card, 252 and 257 were
  bright enough at 1/100 s, 242 and 243 were not blown out at 1/15 s.
- The lamp falls to about 81 % of its brightest value across the card; cards and white plate correct that. On
  these photos only the left arc of the lamp shows, so its position under the cards is known to about 10 mm.
- The cards are blotchy from adhesive spray. The two copies of a stack on one card differ by 11 %, card 1 and
  card 2 by 14 % (eSUN: 5 % and 11 %). A field far off the others of its stack counts less; no second print
  was there to help.
- A value of the table is uncertain by 1.5 % in the middle, by less than 4 % for nine of ten values, by
  19 % at most.
- 47 of the 360 values came out below 0.002 and are set to 0.002, 21 above the white and are set to 1.
- White lets 47 / 39 / 30 % of the light through per mm (red / green / blue), read from the white steps of the cards.

## The test plate

Printed with this table (version 1.1.22, 7 color layers): lake, family, macaws and pets on one plate,
photographed on the LED panel at 2900 K, 4100 K and 7100 K (raw, 50 mm, f/8, ISO 100, 1/100 s).

- Red and yellow are strong, the black background of the macaws is dark, the gray cat stays gray.
- Green and blue come out weaker than the preview shows them: the meadow is yellowish, forest and lake are
  almost black, the sky is a dull dark blue.
- Light skin and the light fur of the dog come out white, with red-brown shadows and red patches.
- Print and preview were compared by eye only, not field by field.
- On the site the four pictures of the plate photos are put in the order of the other sets (lake, family, pets, macaws); the plate itself was printed in another order.

## Earlier calculation from single filament values

What follows describes the calculation used before the color table.

### Measured values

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
