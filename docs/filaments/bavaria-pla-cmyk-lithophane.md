# Bavaria Filaments PLA CMYK Lithophane

> **Coming soon in the generator.** Since version 1.1 a set needs a color table from its own measuring
> cards; this set's cards are not read yet. Until then it is not in the list "Filament set". What follows
> describes the earlier calculation from single filament values (address with `?sets=all`).

| | |
| --- | --- |
| Status | Measured with the full calibration card on 2026-12-10, not validated by a print |
| Set id | `bavaria-pla-cmyk-lithophane` in `data/filaments.js` |
| Solver tuning | `default` |

## Measured values

From one printed full calibration card (30 fields, 0.1 mm layers, 0.4 mm nozzle), photographed three times
as a raw file on a screen. The photos were read together; they agree within 2 points of light let
through, except yellow in blue (22 to 28 %).

| Filament | TD | Light let through (red / green / blue) |
| --- | --- | --- |
| White | 7.2 | 68 / 66 / 53 % per mm |
| Cyan | 2.5 | 34 / 69 / 92 % per 0.1 mm layer |
| Magenta | 4.2 | 95 / 34 / 72 % per 0.1 mm layer |
| Yellow | 6.2 | 97 / 99 / 25 % per 0.1 mm layer |

A layer lets the same share through whether it lies alone or in a stack of two or three (cyan
34 / 36 / 32 %, magenta 32 / 34 / 34 %, yellow 29 / 26 %; three layers of yellow were too dark to read).

## What follows from this

- **Mild colors.** One layer lets about a third of its own color through. Light tones get fine
  steps, and the set needs several layers: with 2 color layers
  the calculation reaches a contrast of only 1:2 to 1:3.5, so use at least 3, better 4.
- **Clean colors.** The cyan lets 69 % of green and 92 % of blue through, the magenta 72 % of
  blue. The yellow takes almost nothing but blue.
- **A very clear, warm white.** 2 mm of it still let 46 / 43 / 29 % through.
  The relief therefore gives little contrast (calculated 1:12 to 1:20 with 4 color layers), dark tones have to come from stacked colors, and thick relief shifts toward yellow.

Calculated color error on four test photos (0.4 mm nozzle, relief 1.8 mm, lower is better):

| Photo | 4 color layers |
| --- | --- |
| Family | 0.060 |
| Dog and cat | 0.054 |
| Macaws | 0.049 |
| Mountain lake | 0.063 |

With the same three colors and a neutral white that lets 45 % per mm through, the calculation gives
0.048 for the family and 0.052 for dog and cat: the white is what holds this set back.

## What the card showed that the model does not have

- **Stacks with cyan and magenta let more red through than calculated**: C+M 46 % more, C+M+Y 47 % more
  (and 25 % more blue). C+Y and M+Y fit within a few percent. Printing magenta or yellow onto cyan is
  the same mechanically, so the cause is in the light or in the measurement: a magenta that glows red
  under green light, or a camera and screen that do not separate red from green well enough. Not
  settled.
- **The order matters.** The same stack upside down differs by about 20 % (Y+M against M+Y: 19 % more
  red, 26 % more blue; Y+M+C against C+M+Y: 20 % less red).
- **Rows of color blend.** Under 1 mm of white, rows 0.4 mm wide left 0 to 3 % of stripe contrast in
  the photo. Rows of magenta + yellow shift the color about 1.4 times as far as their share of the area
  says.

The solver does not use these three findings yet. Blue, violet and dark neutral tones may therefore
print redder and lighter than the preview shows.

These statements come from the measurement and the calculation. No print has confirmed them yet.
