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
| Jade White | 6.1 | 47 / 47 / 47 % per mm |
| Cyan | 1.4 | 10 / 49 / 87 % per 0.1 mm layer |
| Magenta | 2.9 | 90 / 19 / 56 % per 0.1 mm layer |
| Yellow | 5.4 | 93 / 91 / 33 % per 0.1 mm layer |

The TD values were replaced on 2026-12-12 (before: white 5.0, cyan 8.0, magenta 5.48, yellow 6.0).
Everything below is calculated with the new values.

## What follows from this

### Cyan and magenta are strong

One layer of this cyan lets 10 % of the red through, one layer of magenta 19 % of the green. A few
color layers are enough.

Calculated on two photos (0.1 mm layers, relief range 2.0 mm):

| Color layers | Family photo: color error | Reference scene: color error | Reference scene: neutral tones that come out colored |
| --- | --- | --- | --- |
| 2 | 0.056 | 0.080 | 26 % |
| 3 | 0.056 | 0.059 | 1 % |
| 4 | 0.055 | 0.047 | 1 % |
| 5 | 0.055 | 0.048 | 1 % |

Use 4 color layers for a colorful picture. With 2 layers the dark, neutral parts of the reference
scene come out colored.

### Skin tones

The stack of one magenta and one yellow layer lets 84 % of the red, 17 % of the green and 18 % of the
blue through: that is a red, not a skin tone. Light skin therefore stays close to the white.

### Open

- No color card of this set has been printed and measured. Real cyan, magenta and yellow differ from
  the model; the numbers above can shift.
- In the calculation a plain light wall broke into patches of bare white and a light gray stack
  (1 / 1 / 1). Whether that shows in a print is open.
- No print made with this tool has confirmed the set.
