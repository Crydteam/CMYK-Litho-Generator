# Bambu Lab PLA Basic CMYK

| | |
| --- | --- |
| Status | Measured with the color card on 2026-12-12; the reference photo is printed, photos under three lamps in the "Which filament?" tab |
| Set id | `bambu-pla-basic-cmyk` in `data/filaments.js` |
| Solver tuning | `default` |

## Values

Read from the color card (0.1 mm layers, 0.4 mm nozzle), photographed twice on a screen in a dark
room as a camera raw file; both photos fitted together. The fit leaves a deviation of 0.074. The two
photos differ by 1.7 % per field on average, 6.2 % at most. A third photo could not be read (one of
the four dots was outside the picture).

| Filament | TD | Light let through (red / green / blue) |
| --- | --- | --- |
| Jade White | 6.1 | 67 / 66 / 49 % per mm |
| Cyan | 1.4 | 13 / 48 / 80 % per 0.1 mm layer |
| Magenta | 2.9 | 82 / 18 / 58 % per 0.1 mm layer |
| Yellow | 5.4 | 94 / 97 / 5 % per 0.1 mm layer |

The TD values were entered by the project owner on 2026-12-12 (before: white 5.0, cyan 8.0,
magenta 5.48, yellow 6.0). The calculation uses the measured light transmission, not the TD values.

## What follows from this

### All three colors are strong

One layer of cyan lets 13 % of the red through, one layer of magenta 18 % of the green, one layer of
yellow 5 % of the blue. A few color layers are enough.

Calculated on two photos (0.1 mm layers, relief range 2.4 mm):

| Color layers | Family photo: color error | Reference scene: color error | Reference scene: neutral tones that come out colored |
| --- | --- | --- | --- |
| 2 | 0.070 | 0.085 | 21 % |
| 3 | 0.071 | 0.060 | 3 % |
| 4 | 0.071 | 0.060 | 3 % |
| 5 | 0.078 | 0.072 | 3 % |

Use 3 color layers for a colorful picture. With 2 layers the dark, neutral parts of the reference
scene come out colored.

### The white is clear and lets less blue through

One millimeter of white lets 67 % of the red and 49 % of the blue through. Thick white therefore
turns yellowish.

### Skin tones

The stack of one magenta and one yellow layer lets 77 % of the red, 17 % of the green and 3 % of the
blue through: that is a red, not a skin tone. Light skin therefore stays close to the white. On the
family photo 81 % of the area is bare white with 3 color layers.

### Open

- In the calculation a plain light wall broke into patches of bare white and a light gray stack
  (1 / 1 / 1). Whether that shows in a print is open.
- The reference photo is printed; the test plate with the four pictures is not.
