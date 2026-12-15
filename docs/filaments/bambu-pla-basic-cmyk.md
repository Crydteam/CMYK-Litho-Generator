# Bambu Lab PLA Basic CMYK

| | |
| --- | --- |
| Status | In the generator since version 1.1, with a color table from its own measuring cards |
| Set id | `bambu-pla-basic-cmyk` in `data/filaments.js` |
| Color table | `CL.KIT_STACKS['bambu-pla-basic-cmyk']`: 120 stacks of up to 7 layers of 0.1 mm |
| Start values | 7 color layers, 1.5 mm relief |

## The color table

Read on 2026-12-14 from measuring card 1, measuring card 2 and the white plate (0.4 mm nozzle,
0.1 mm layers, white plate 0.2 mm), photographed on an LED panel with its edge covered: five raw
photos, 50 mm, f/8, ISO 100, each card at 1/100 s and 1/15 s.

- All 272 fields of a card were found on both short exposures. The long exposures give the dark
  fields; their light fields are blown out and left aside.
- The lamp falls to 82 % of its brightest value across the card; the white plate corrects that.
- A value of the table is uncertain by 1.4 % in the middle, by less than 3.4 % for nine of ten
  values, by 7 % at most.
- The two copies of a stack on one card differ by 4.8 % on average, card 1 and card 2 by 7.1 %.
  A first series of photos with another setup gave the same 7 %, so that difference comes from the
  prints, not from the photos.
- 63 of the 360 values are darker than the camera could tell and are set to 0.002.

## Single filament values

From an earlier color card (2026-12-12), kept for the list and for the relief:

| Filament | TD | Light let through (red / green / blue) |
| --- | --- | --- |
| Jade White | 6.1 | 67 / 66 / 49 % per mm |
| Cyan | 1.4 | 13 / 48 / 80 % per 0.1 mm layer |
| Magenta | 2.9 | 82 / 18 / 58 % per 0.1 mm layer |
| Yellow | 5.4 | 94 / 97 / 5 % per 0.1 mm layer |

The TD values were entered by the project owner. With the color table only the white's values are
used. The white steps of the measuring cards give somewhat different values for the white (about
0.47 / 0.52 / 0.62 per mm before the color conversion against 0.39 / 0.42 / 0.71 stored); the stored
ones are unchanged.

## What the table shows

- **All three colors are strong.** One layer of cyan is a clear, fairly dark blue, not a pale sky
  blue. A light blue shirt therefore comes out as a strong cyan.
- **Thick stacks of magenta and yellow** agree well with what Bambu Lab's own lithophane tool
  assumes for them; cyan and all thin stacks are darker than that tool assumes.
- **Skin** is built from one or two layers of magenta and yellow with white highlights; light
  skin shows gray patches where the tone is nearer to white than to the lightest skin stack.

## Compared with Bambu Lab's own tool

On the family test photo 71 % of the pixels get the same stack as from the table of Bambu Lab's
tool and 91 % a stack at most one layer off. The most frequent difference: a tone that tool leaves
white gets one layer of magenta and one of yellow here.

## Open

- The test plate (lake, family, pets, macaws) is printed; its photos under three lamps are in the "Which filament?" tab.
- The rule from measured color to picture color was fitted on this set alone; what it does with a second set
  is on the page of [Snapmaker SnapSpeed PLA](snapmaker-snapspeed-pla-cmyk.md).
- The earlier photos of test prints of this set were made with the earlier calculation; they are in
  `img/results/bambu-pla-basic-cmyk/archive/` and not shown on the page.
