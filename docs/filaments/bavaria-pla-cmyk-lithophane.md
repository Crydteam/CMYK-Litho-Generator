# Bavaria Filaments PLA CMYK Lithophane

| | |
| --- | --- |
| Status | In the generator since version 1.1.14, with a color table from its own measuring cards |
| Set id | `bavaria-pla-cmyk-lithophane` in `data/filaments.js` |
| Color table | `CL.KIT_STACKS['bavaria-pla-cmyk-lithophane']`: 120 stacks of up to 7 layers of 0.1 mm |
| Start values | 7 color layers, 3 mm relief |

## The color table

Read on 2026-12-18 from measuring card 1, measuring card 2 and a white plate, photographed on an LED panel
(4100 K, full brightness) with its edge covered: raw photos, 50 mm, f/8, ISO 100, each card at 1/200 s and 1/100 s.

- All 272 fields of a card were found on every one of these photos, none is blown out.
- The photos at 1/15 s are not used: the darkest field is already well above the camera's black at 1/200 s.
- The left side of card 2 lifted off the print bed. Its columns 1 to 3 do not differ more from their mirrored
  copies and from card 1 than the rest. With or without them the table changes by about 0.8 %, so they are in.
- The lamp falls to 78 % of its brightest value across the card; cards and white plate correct that. Without
  the plate the table changes by 2 % in red and green and by 4 % in blue.
- A value of the table is uncertain by 0.7 % in the middle, by less than 1.5 % for nine of ten values, by
  3 % at most. The two copies of a stack on one card differ by 3.1 %, card 1 and card 2 by 5.6 %.
- 23 of the 360 values came out below 0.002 and are set to 0.002, 13 above the white and are set to 1.

## Single filament values

From an earlier color card, kept for the list and for the relief:

| Filament | TD | Light let through (red / green / blue) |
| --- | --- | --- |
| White | 7.2 | 68 / 66 / 53 % per mm |
| Cyan | 2.5 | 34 / 69 / 92 % per 0.1 mm layer |
| Magenta | 4.2 | 95 / 34 / 72 % per 0.1 mm layer |
| Yellow | 6.2 | 97 / 99 / 25 % per 0.1 mm layer |

With the color table only the white's values are used. The white steps of the new cards agree with them:
1.6 mm more white let through 56 / 51 / 41 % before the color conversion, calculated are 54 / 52 / 36 %.

## What the table shows

- **Mild colors.** One layer of each color is light, so light tones get fine steps. Strong and dark tones need
  many layers.
- **A warm white.** 1 mm lets 68 / 66 / 53 % of the light through (Bambu Lab PLA Basic: 68 / 66 / 49 %); it turns
  yellowish where it is thick.
- **Black is the weak point.** On the macaws test picture the dark background comes out dark gray to brown in the
  preview, although it already uses all three colors (mostly 4 cyan, 2 magenta, 1 yellow).
  The colors are mild (the darkest stack of 7 layers lets 6 to 12 % through, with Bambu Lab PLA Basic 2 to 3 %),
  so the relief has to be thick and carry more of the dark tones. Calculated color error (lower is better):

  | Relief | Family | Lake | Macaws | Pets |
  | --- | --- | --- | --- | --- |
  | 2 mm | 0.059 | 0.065 | 0.114 | 0.057 |
  | 3 mm | 0.065 | 0.071 | 0.101 | 0.058 |
  | 4 mm | 0.073 | 0.080 | 0.094 | 0.067 |

  With 2 mm the pictures look pale. 3 mm is the start value: shadows get clearly deeper at little cost. From 4 mm on
  skin and meadow get restless.

## The test plate

The test plate (family, macaws, lake, pets) is printed; its photos under three lamps (2900 K, 4100 K, 7100 K, raw,
1/100 s, f/8, ISO 100) are in the "Which filament?" tab.

- The dark background of the macaws lets through about 4 % of the light of the white shirt in the family picture.
  The preview showed it twice as light. Since version 1.1.16 the preview takes its lightness from the measured light
  (`CL.showLin` in `js/solver.js`); compared field by field, preview and photo then differ by 3 of 100 in lightness.
- The lightest parts of the faces are white with a visible edge.
- The lower right corner of the family picture came off the print bed and is rough there.
- On the site the four pictures of the plate photos are put in the order of the other sets (lake, family, pets, macaws); the plate itself was printed in another order.

## Open

- The earlier photos of test prints of this set were made with the earlier calculation; they are in
  `img/results/bavaria-pla-cmyk-lithophane/archive/` and not shown on the page.
