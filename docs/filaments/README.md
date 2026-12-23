# Filament sets

Since version 1.1 a set works from a color table made from its own measuring cards (see "How the
colors are chosen" in the [guide](../guide.md)). The generator offers the sets that have one.
The others are listed in the "Which filament?" tab as coming soon; their pages describe the earlier
calculation from single filament values.

| Set | In the generator | Color table | Page |
| --- | --- | --- | --- |
| Bambu Lab PLA Basic CMYK | yes | 120 stacks from two measuring cards and the white plate, read on 2026-12-14 | [bambu-pla-basic-cmyk.md](bambu-pla-basic-cmyk.md) |
| eSUN PLA+ CMYK | yes | 120 stacks from two measuring cards and a white plate, read on 2026-12-18 | [esun-pla-plus-cmyk.md](esun-pla-plus-cmyk.md) |
| SUNLU PLA+ CMYK Lithophane | yes | 120 stacks from two measuring cards and a white plate, read on 2026-12-19 | [sunlu-pla-plus-cmyk.md](sunlu-pla-plus-cmyk.md) |
| Snapmaker SnapSpeed PLA CMYK | yes | 120 stacks from two measuring cards and the white plate, read on 2026-12-15 | [snapmaker-snapspeed-pla-cmyk.md](snapmaker-snapspeed-pla-cmyk.md) |
| Bavaria Filaments PLA CMYK Lithophane | yes | 120 stacks from two measuring cards and a white plate, read on 2026-12-18 | [bavaria-pla-cmyk-lithophane.md](bavaria-pla-cmyk-lithophane.md) |
| Bavaria Filaments PLA CMYK Lithophane V2 | yes (branch `bavaria-testing`) | 120 stacks from two measuring cards and the white plate, read on 2026-12-23 | [bavaria-pla-cmyk-lithophane-v2.md](bavaria-pla-cmyk-lithophane-v2.md) |
| Extrudr PLA Litho | coming soon | none yet | none yet |
| Bambu Lab PLA Palette | coming soon | none yet | none yet |

## Where a set shows up in the tool

- In the list "Filament set" on the first tab and on the "Calibration" tab, once it has a color table.
- On the "Which filament?" tab, with or without a table: what the set suits (texts `res.good.<set>`
  and `res.bad.<set>` in `js/i18n.js`), its values, and the photos in `img/results/<set>/`
  (see [img/results/README.md](../../img/results/README.md); run `node tools/make-results.js` after
  adding photos).

## How a set is stored

- **Filament values** (color, TD, absorption per mm): `CL.FILAMENTS` in `data/filaments.js`. With
  a color table only the white's absorption is used, for the relief.
- **Color table**: `CL.KIT_STACKS[set]` in the same file: layer height, the largest stack, and one
  line of linear red, green, blue per stack, relative to the white of the card. The order is yellow
  layers outermost, then magenta, then cyan.
- **Rule from measured color to picture color**: `CL.VIEW_RULE` in `js/solver.js`, one rule for all
  sets, fitted on Bambu Lab PLA Basic CMYK.

## From measuring cards to a table

1. Print the 3MF of the "Calibration" tab, box 1: measuring card 1 and 2 with 0.1 mm layers, the
   white plate with 0.2 mm.
2. Photograph each on the lamp as raw files: dark room, lamp around the card covered, camera on a
   tripod in manual mode with a fixed white balance, one exposure that keeps the white below the
   sensor's limit and one about seven times longer.
3. Upload the raw photos as a pull request on GitHub, into `measurements/<set id>/`
   ([measurements/README.md](../../measurements/README.md) lists the file names;
   [CONTRIBUTING.md](../../CONTRIBUTING.md) has all steps). The photos are read outside the page for
   now: the fields are found from the card's corner marks, the white plate gives the fall-off of the
   lamp, the long exposure the dark fields, and the median of all readings of a stack becomes its
   line in the table, which is added to the pull request.
4. `node tests/run.js` checks the table (120 stacks, white first) and the page with it.

## The earlier calculation

Sets without a table still have their solver tuning (`CL.SOLVER_TUNING` in `data/filaments.js`, one
block per set, `default` otherwise) and the known results of the test picture in `tests/run.js`
(`node tests/run.js --gold` prints them). Adding `?sets=all` to the page's address offers these sets
and custom values again. This part goes when every set has its table.
