# Bavaria Filaments PLA CMYK Lithophane V2

The maker's second blend of the set, received in December 2026. It is a set of its own in the generator, next to
the first blend ([bavaria-pla-cmyk-lithophane.md](bavaria-pla-cmyk-lithophane.md)).

| | |
| --- | --- |
| Status | On the branch `bavaria-testing`, with a color table from its own measuring cards |
| Set id | `bavaria-pla-cmyk-lithophane-v2` in `data/filaments.js` |
| Color table | `CL.KIT_STACKS['bavaria-pla-cmyk-lithophane-v2']`: 120 stacks of up to 7 layers of 0.1 mm |
| Start values | 7 color layers, 1.5 mm of relief |
| Nozzle | measured with 0.4 mm |

## The color table

Read on 2026-12-23 from measuring card 1, measuring card 2 and the white plate, photographed on an LED panel with
its edge covered: raw photos, 42 mm, f/8, ISO 100, each card at 1/200 s, 1/100 s and 1/15 s, the white plate at
1/100 s. The camera looked at the lamp at a slant; the reading takes the slant out.

- All 272 fields of a card were read at 1/100 s and 1/200 s, 178 and 177 were not blown out at 1/15 s. The
  long photos carry the dark stacks.
- The lamp falls to about 81 % of its brightest value across the card; cards and white plate correct that.
- The cards are clean. The two copies of a stack on one card differ by 6.7 %, card 1 and card 2 by 7.8 %.
- A value of the table is uncertain by 1.0 % in the middle, by less than 2.5 % for nine of ten values, by
  4.9 % at most.
- 58 of the 360 values came out below 0.002 and are set to 0.002, 8 above the white and are set to 1.
- White lets 69 / 64 / 57 % of the light through per mm (red / green / blue), read from the white steps of the cards.

## Against the first blend

One layer each of cyan, magenta and yellow lets 20 / 8 / 18 % of the light through (red / green / blue); the
first blend lets 39 / 21 / 25 % through. The second blend is about twice as strong, most of all its magenta.

## Not done yet

No test plate is printed with this table. The statements "suits" in the tool stay empty until one is.
