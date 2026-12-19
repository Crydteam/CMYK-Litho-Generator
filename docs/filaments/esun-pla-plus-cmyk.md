# eSUN PLA+ CMYK

| | |
| --- | --- |
| Status | In the generator since version 1.1.18, with a color table from its own measuring cards |
| Set id | `esun-pla-plus-cmyk` in `data/filaments.js` |
| Color table | `CL.KIT_STACKS['esun-pla-plus-cmyk']`: 120 stacks of up to 7 layers of 0.1 mm |
| Start values | 7 color layers, 1.5 mm relief |

## The color table

Read on 2026-12-18 from measuring card 1, measuring card 2 and a white plate, photographed on an LED panel
(4100 K, full brightness) with its edge covered: raw photos, 50 mm, f/8, ISO 100, each card at 1/200 s and 1/100 s.

- All 272 fields of a card were found on every one of these photos, none is blown out. The photos at 1/15 s are not used.
- The lamp falls to 84 % of its brightest value across the card; cards and white plate correct that.
- The fields of these cards are less even than those of the other sets: some carry light streaks, probably
  bed adhesive. The two copies of a stack on one card differ by 5 %, card 1 and card 2 by 11 %
  (Bavaria Filaments: 3 % and 6 %).
- A second pair of cards, printed on another printer, lets about 15 % more light through in all stacks and is
  not the table. It only helps where the four fields of a stack differ by more than 15 %: there the value is the
  median of these four and of the two cards of the second print, brought to the level of the first. That is the
  case for 52 of the 120 stacks; most of them change by less than 8 %.
- A value of the table is uncertain by 1.6 % in the middle, by less than 4.2 % for nine of ten values, by
  11 % at most.
- 78 of the 360 values came out below 0.002 and are set to 0.002, 6 above the white and are set to 1.
- White lets 58 / 55 / 50 % of the light through per mm (red / green / blue), read from the white steps of the cards.

## The test plate

Printed with version 1.1.18 (7 color layers, 1.5 mm relief, 0.4 mm nozzle): lake, family, macaws and pets on one
plate, photographed on the LED panel at 2900 K, 4100 K and 7100 K (raw, 50 mm, f/8, ISO 100, 1/100 s).

- Colors are strong and the black background of the macaws is dark.
- Light skin and the light fur of the dog come out white with orange edges and patches; the gray cat stays gray.
- Print and preview were compared by eye only, not field by field.
- On the site the four pictures of the plate photos are put in the order of the other sets (lake, family, pets, macaws); the plate itself was printed in another order.

## Earlier calculation from single filament values

What follows describes the calculation used before version 1.1, from single filament values. The generic
mode still works that way; the set itself now uses the table above.

### Measured values (earlier color card)

From a printed color card (0.1 mm layers, photographed backlit) and TD values from the project owner.
Absorption is per mm for red / green / blue.

| Filament | TD | Absorption R / G / B | Light let through |
| --- | --- | --- | --- |
| White | 4.9 | 0.43 / 0.54 / 0.84 | 65 / 58 / 43 % per mm |
| Cyan | 1.4 | 17.82 / 7.75 / 4.35 | 17 / 46 / 65 % per 0.1 mm layer |
| Magenta | 2.5 | 0.46 / 21.39 / 8.68 | 96 / 12 / 42 % per 0.1 mm layer |
| Yellow | 4.3 | 0 / 0 / 15.61 | 100 / 100 / 21 % per 0.1 mm layer |

The blue value of yellow is a lower bound: the fields on the card were black there.

## Findings

### The white is warm

It takes more blue than red (43 % against 65 % per mm), so thick relief darkens and shifts toward
yellow-red at the same time. The solver computes this per pixel and per color channel.

### The colors are strong

One 0.1 mm layer of cyan removes 83 % of the red, one layer of magenta
88 % of the green. Four layers per color are more than enough; most of the picture is made of
stacks with zero to two layers per color.

### One layer of each color is not gray

The stack 1/1/1 (cyan/magenta/yellow) lets through
about 16 / 5 / 6 % and looks reddish brown, because magenta passes almost all red while cyan still
passes some. The neutral dark stack is **2/1/1** (about 2.7 / 2.5 / 3.7 %). This is the stack that
stands for black.

### Mid grays have no stack of their own

With 1.2 mm of relief the bare white only darkens to about half, and the dark stack is far darker
than that even without relief. A gray wedge of eight steps prints as about four distinct steps. More steps would need more relief range or a
gray filament. Colored stacks in between (for example 1/0/0, a teal) have the right lightness but
show as a color cast.

## Rules that follow from this (the tuning at the time of the print)

| Rule | Switches | What it does |
| --- | --- | --- |
| Hue first, relief sets lightness | `follow`, `followL: 0.25`, `followBlur: 0` | The stack is chosen for its hue; the white relief evens out the lightness per pixel. |
| Gray stays gray | `followGray`, `grayTo: 0.06`, `grayC: 3`, `grayG: 0.15` | A target with little color takes only the bare white or the dark stack, never a colored one. Removed the blue patch in gray areas. |
| Black comes out black | `followReach`, `reachC: 0.08` | A dark target with little color takes the dark stack even if a brown stack matches its hue better. Removed the brown on black filament spools. |
| Line screen | `screen`, `screenDL: 0.08`, `screenGain: 0.5` | A tone between two neighboring stacks alternates between them in whole rows of cells. Softens patches such as a reddish reflection on a gray table. |
| Minimum patch size | `islandArea: 1` (mm²) | Smaller patches of one stack are merged into their surroundings. |
| Hairlines | `hair`, `hairDL: 0.2` | A light line one cell wide in a dark area takes the stack next to it; the line stays in the relief. Removed the white line from a reflection on a black frame. |
| Calm relief | `calm`, `calmMm: 0.15`, `calmN: 3`, `soft: 3` | Single pixels that stick out are clamped; heights within 0.15 mm of each other are averaged, edges stay. Less dotted surface at unchanged sharpness. |
| Narrow ridges | `narrow`, `rise: 0.6` | A ridge narrower than the line width rises at most one layer above its surroundings, a wider one at most 0.6 mm. Added after the slicer warned about floating regions: the sliced file had dots of under 1 mm² per layer with nothing below them. An export with the rule slices in Creality Print without the warning. |
| Skin stays pale, not red | `overC: 20`, `overK: 1.3`, `over0: 0.03`, `overL: 0.35` | A light, pale tint such as skin keeps the bare white instead of a stack that is far more colorful than the tint. Added on 2026-12-06 after a family portrait came out with red faces. Calculated only; the confirming print had no skin in it. |

### What the code uses today

The table above is the state of the print. The block `esun-pla-plus-cmyk` in `data/filaments.js` has
moved on since 2026-12-07; none of these changes has been printed:

| Switch | At the print | Today | Why |
| --- | --- | --- | --- |
| `overK`, `over0` | 1.3, 0.03 | 1, 0 | The milder values left solid red patches in faces and fur. |
| `overL` | 0.35 | 0.45 | With 0.35 the dark background of a picture turned teal with this set. |
| `narrowX` | not there | 1.5 | A relief ridge must be 1.5 nozzle widths wide to rise more than one layer. |
| `keyL` | not there | 0.5 | Only with gray or black ticked: a gray gradient walks up the key layers one way. |

## Confirmed print

- 150 × 150 mm, 0.4 mm nozzle, pixel 0.2 mm, color cell 0.4 mm
- Layer height 0.1 mm, first layer 0.2 mm, 19 layers, 12 filament changes, about 5 hours
- Creality K3, sliced with Creality Print

The print was made before the narrow-ridge rule was added. The test file below includes the rule
and slices without warnings; it has not been printed yet. The rule only changes ridges 0.2 mm wide.

## Test file

[files/esun-pla-plus-cmyk_test_150x150mm.3mf](files/esun-pla-plus-cmyk_test_150x150mm.3mf) (25 MB) is a
finished export for this set (the file is in the repository on GitHub; "Download ZIP" leaves it out
to keep the download small), so you can check your own eSUN spools without setting anything up in
the tool. The picture shows filament spools, a color card with a gray wedge and a caliper, which
covers black, grays, saturated colors and fine lines.

- Size 150 × 150 mm, 2.0 mm thick
- Slots: 1 white, 2 cyan, 3 magenta, 4 yellow
- Set in the slicer: layer height 0.1 mm, first layer 0.2 mm, 100 % infill, 0.4 mm nozzle. The
  other values (one wall loop, monotonic surfaces, no flushing into the part, no ironing, no brim)
  are attached to the object in the file.
- Print flat on the bed, then light it from behind.

The file was exported with the tuning of 2026-12-05, including the narrow-ridge rule of that day. Creality Print slices
it without warnings.

## Known limits

- A gray wedge shows about four of eight steps.
- A reddish-gray reflection keeps a faint reddish shimmer: it is close to the stack 1/1/1.
- Very fine dark lines (one pixel wide) print slightly lighter than in the photo (narrow ridges).
- Skin has no stack of its own: faces print pale in the warm tone of the white. Pale pink and light blue
  lose their color the same way.
- The test file was exported before the skin rule; a new export of the same picture can differ in light,
  pale areas.
