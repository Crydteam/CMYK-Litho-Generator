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
yellow 5 % of the blue. One layer is a big color step, so the picture is built from few, clearly
separate tones.

### How the tool fits this set (since 2026-12-12)

- A tone keeps its hue instead of falling back to the neutral stack: a light blue shirt gets one layer
  of cyan, a pink one of magenta. With the general rules these tones came out olive gray.
- The automatic fit chooses at least 5 color layers and at most 1.6 mm of relief. Darkness then comes
  from the color stacks: a black is several layers of all three colors. With 3 layers and a thick
  relief dark areas came out gray.

Both follow what the files of Bambu Lab's own lithophane tool do (7 color layers, 1.5 mm of relief,
black as 4 cyan, 2 magenta and 1 yellow layer). Calculated on the five test photos, not printed.

### The white is clear and lets less blue through

One millimeter of white lets 67 % of the red and 49 % of the blue through. Thick white therefore
turns yellowish.

### Skin tones

The stack of one magenta and one yellow layer lets 77 % of the red, 17 % of the green and 3 % of the
blue through: that is an orange red, not a skin tone. Faces come out orange with white highlights.

### Open

- The fit described above is calculated on the test photos. The printed reference photo was made before it.
- The reference photo is printed; the test plate with the four pictures is not.
