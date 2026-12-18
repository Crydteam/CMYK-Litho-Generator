# Snapmaker SnapSpeed PLA CMYK

| | |
| --- | --- |
| Status | In the generator since version 1.1.10, with a color table from its own measuring cards |
| Set id | `snapmaker-snapspeed-pla-cmyk` in `data/filaments.js` |
| Color table | `CL.KIT_STACKS['snapmaker-snapspeed-pla-cmyk']`: 120 stacks of up to 7 layers of 0.1 mm |
| Start values | 7 color layers, 1.5 mm relief |

## The color table

Read on 2026-12-15 from measuring card 1, measuring card 2 and the white plate, photographed on an LED
panel with its edge covered: raw photos, 50 mm, f/8, ISO 100, each card at 1/100 s, 1/50 s and 1/15 s.

- **Cyan and magenta were exchanged on the printed cards.** A field meant as 3 cyan + 1 magenta is
  3 magenta + 1 cyan. The cards hold every mix up to 7 layers, so no stack is missing; the table names what
  is really there. On these cards magenta lies below cyan, the generator prints cyan below magenta.
- All 272 fields of a card were found on the short exposures.
- The green of the white plate's photos is blown out (1/50 s). The fall-off of the lamp (to 80 %) comes
  from their red and blue and from the cards. Without the white plate the table changes by about 2 %.
- A value of the table is uncertain by 1.0 % in the middle, by less than 2.3 % for nine of ten values, by
  5 % at most. The two copies of a stack on one card differ by 4.8 %, card 1 and card 2 by 7.3 %.
- 67 of the 360 values are darker than the camera could tell and are set to 0.002.
- The photos of both cards are in the "Which filament?" tab, straightened, colors as photographed. They show the
  exchanged order: the first row starts with magenta.

## Compared with Snapmaker's and Bambu Lab's own tables

| | Bambu Lab PLA Basic | Snapmaker SnapSpeed PLA |
| --- | --- | --- |
| Lightness, measured minus maker's table | -13.7 | -13.9 |
| Same stack picked, measured colors as they are | 23 % | 24 % |
| Same stack picked, with the rule of the generator | 59 % | 32 % |
| At most one layer off, with the rule | 88 % | 61 % |

- The two makers' tables are far apart (median delta E 94 of 13 for the same stacks), the two measurements
  are close (3.7).
- Both sets are measured darker than their maker's table by the same amount. The rule from measured color to
  picture color takes that out.
- The camera measures brightness evenly: twice the exposure gives 2.00 times the reading, from the
  lightest to the darkest fields. So the shared darkness is not an error of its brightness scale. An error in how
  it sees strong colors cannot be told from these photos.
- A rule fitted on Snapmaker's table picks Snapmaker's stacks more often (44 % the same, 80 % at most one
  layer off, on entries it was not fitted on), but turns grays brown and a pink sweater gray on the test
  pictures. The generator keeps one rule for all sets.

## Single filament values

From an earlier color card, kept for the list and for the relief:

| Filament | TD | Light let through (red / green / blue) |
| --- | --- | --- |
| White | 5.0 | 53 / 47 / 35 % per mm |
| Cyan | 1.5 | 15 / 51 / 81 % per 0.1 mm layer |
| Magenta | 2.2 | 80 / 12 / 54 % per 0.1 mm layer |
| Yellow | 4.6 | 93 / 94 / 5 % per 0.1 mm layer |

With the color table only the white's values are used. The white is dense: 2 mm of it let through about
28 / 22 / 12 %, so a picture has much contrast and needs a bright lamp.

## Open

- Compared field by field, the middle tones of the test plate's photos are darker than calculated (about half the
  light); the cause is open. The preview is 5 of 100 lighter there than the photo.
- The test plate (lake, family, pets, macaws) is printed; its photos under three lamps are in the "Which filament?" tab.
  Raw photos of 2026-12-17, f/8, 1/100 s, ISO 100, straightened and sharpened like those of the Bambu Lab set. Black areas
  are as dark as on the Bambu Lab plate, fur looks natural, the lightest skin turns white.
