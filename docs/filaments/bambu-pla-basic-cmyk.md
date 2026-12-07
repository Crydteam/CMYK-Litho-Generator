# Bambu Lab PLA Basic CMYK

| | |
| --- | --- |
| Status | TD values only, no color card measured, not validated by a print of this tool |
| Set id | `bambu-pla-basic-cmyk` in `data/filaments.js` |
| Solver tuning | `default` |

## Values

Only the TD values are stored. The light transmission below is what the tool's model derives from TD
and the color code, not a measurement.

| Filament | TD | Light let through by the model (red / green / blue) |
| --- | --- | --- |
| Jade White | 5.0 | 40 / 40 / 40 % per mm |
| Cyan | 8.0 | 67 / 88 / 98 % per 0.1 mm layer |
| Magenta | 5.48 | 95 / 41 / 74 % per 0.1 mm layer |
| Yellow | 6.0 | 94 / 92 / 37 % per 0.1 mm layer |

## What follows from this

### The colors are weak, so the set needs more color layers

One layer of this magenta still lets 41 % of the green through; the magenta of eSUN, SUNLU and
Snapmaker lets through 12 to 15 %. One layer of cyan removes only a third of the red. Each layer is
a small step, so the set gets its colors from many layers.

Calculated on one family photo (0.1 mm layers, relief range 1.2 and 1.6 mm):

| Color layers | Contrast | Color error | Pale skin missed |
| --- | --- | --- | --- |
| 2 | 1 : 3 to 4 | 0.061 to 0.085 | 2 to 3 % |
| 3 to 4 | 1 : 3 to 4 | 0.061 to 0.085 | below 1 % |
| 5 | 1 : 13 to 19 | 0.038 to 0.039 | below 1 % |
| 7 | 1 : 14 to 20 | 0.038 to 0.039 | below 1 % |

Use at least 5 color layers (the starting value of the tool). Below that the dark tones are missing
and the picture stays flat. 7 layers gain nothing more on this photo and cost 6 more filament changes.

For comparison, the SUNLU set on the same photo: color error 0.057, 19 % pale skin missed.

### Skin tones

The stack of one magenta and one yellow layer is a light skin tone with this set, not a red. Faces
therefore keep their color, which is why this set suits portraits. Bambu Lab's own generator uses the
same stack for skin; a file made with it had 0.1 mm color layers, up to 7 of them, in the order cyan,
magenta, yellow, in fixed 0.44 mm blocks.

### Open

- No color card of this set has been printed and measured. Real cyan, magenta and yellow differ from
  the model; the numbers above can shift.
- In the calculation a plain light wall broke into patches of bare white and a light gray stack
  (1 / 1 / 1). Whether that shows in a print is open.
- No print made with this tool has confirmed the set.
