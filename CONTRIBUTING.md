# Adding a filament to the database

The filament list in the tool comes from the file [`data/filaments.js`](data/filaments.js). The
tool cannot add to it; new filaments come in by pull request.

## What an entry needs

```js
{ id: 'brand-product-color', brand: 'Brand', name: 'PLA Basic Cyan', role: 'cyan', hex: '#0086d6', td: 7.2, note: 'PLA, TD measured with TD-1, 100 mm test print on K3' },
```

| Field | Meaning |
|---|---|
| `id` | Unique. Only lowercase letters, digits and hyphens. |
| `brand` | Manufacturer. |
| `name` | Product name and color, as printed on the spool. |
| `role` | Under which color the filament can be selected: `white`, `grey`, `black`, `cyan`, `magenta` or `yellow`. |
| `hex` | Color as `#rrggbb`. |
| `abs` | Optional. Measured absorption per mm for red, green and blue light, `[r, g, b]`, as the color card in the tool measured it. Do not work it out from the percentages the tool shows; let the tool write the lines (see [Measured values from the color card](#measured-values-from-the-color-card)). With it the tool computes with the measurement instead of the estimate from `hex` and `td`. Give all four filaments of a set from the same card. |
| `light` | Optional. Color of the light the filament lets through, if it differs from `hex`. Whites get a warm tone by default; set it only if you measured your white against a backlight. |
| `td` | Transmission distance in mm. |
| `note` | Optional: material, how the TD value was measured, printer, anything special. |
| `kit` | Optional: key of a set. If several filaments belong together (a CMYK bundle, for example), they get the same key and can be selected together in the tool. Add new sets at the top of the file under `CL.FILAMENT_KITS` with a display name. At most one filament per `role` in a set. |

## How to proceed

1. Fork the repository and open `data/filaments.js`.
2. Add your entry as a new line in the list, ideally next to the other entries of the same
   manufacturer.
3. Check that the file is valid:

   ```
   node tests/run.js
   ```

   The test reports missing fields, invalid colors, duplicate ids and measured values of the wrong
   form. It must end with "All tests passed"; GitHub runs the same command on your pull request.
   For a new set it prints a line "Set ... with its tuning" with the result of a small test
   picture; nothing to do there.
4. Open `index.html` and check that the filament shows up in the list and, for a new set, on the
   "Which filament?" tab.
5. Open a pull request. Say where the TD value comes from and, if you have already printed with
   it, how well preview and print matched. A photo of the backlit print helps.

Please only enter values you have measured yourself or taken from a traceable source, and name the
source in the pull request.

## A color table for a set

Since version 1.1 the generator offers a set once it has a color table from its own measuring cards
(`CL.KIT_STACKS` in `data/filaments.js`). The page cannot read the photos of the cards yet. If you
want a set in the list:

1. Print the 3MF of the tab "Calibration", box 1 (measuring card 1 and 2 with 0.1 mm layers, the
   white plate with 0.2 mm), with the four filaments of the set.
2. Photograph each object as [docs/filaments](docs/filaments/README.md) describes (raw files, lamp
   edge covered, two exposures per card).
3. Open an issue with the set's name, the printer, nozzle and lamp, and a link to the raw photos.
   The table is built from them and added to the list.

The filament entries themselves (name, color, TD) come in as described above.

## Measured values from the color card

This section belongs to the earlier calculation from single filament values (address with
`?sets=all`); a set with a color table does not need it.

If you have measured your set with the color card (tab "Calibration", box 1: the card with 30 fields
and no numbers; hold it grip down with the three ridges toward you when you photograph it), the tool
writes the list entries for you:

1. Select the four filaments the card was printed with, so that the box says "Calibrated with the color
   card" for them.
2. Click "Copy as entries for the filament list" in that box. The four lines are now in the clipboard
   and shown below the button: white, cyan, magenta and yellow with `hex`, `td` and the measured
   `abs`, rounded to two decimals, in the format of the list.
3. Paste them into `data/filaments.js`. A filament that was picked from the list keeps its `id`,
   `brand`, `name` and `kit`: replace the existing lines of that set. For values you entered
   yourself the lines carry placeholders (`brand-product-cyan`, `Brand`, `Product Cyan`,
   `brand-product`): put in the real ones, and add the set under `CL.FILAMENT_KITS` if it is new.
4. Say in `note` and in the pull request how the card was photographed (screen, raw photo or not).

A filament that was not measured comes without `abs` (or with the one the list already has).

## Sets confirmed by a print

A new set calculates with the `default` solver tuning. A set that needs other values gets its own
tuning block and a page under [docs/filaments](docs/filaments/README.md); the page says what was
measured and whether a print has confirmed the current values.

## Photos of test prints

Photos of a backlit print of a set go into `img/results/<key of the set>/`
([img/results/README.md](img/results/README.md) has the file names). Then run

```
node tools/make-results.js
```

which rewrites `data/results.js`, the list the "Which filament?" tab shows. Commit both.

## Working on the code

- No build step and no dependencies: `index.html` loads the scripts in `js/` and `data/` as they
  are. Everything hangs on the one global `CL`.
- `node tests/run.js` runs all tests (about 40 seconds). It covers the color model, the solver with
  the tuning of every set, meshes, 3MF and ZIP, the card readings, the local server and the page
  itself: `tests/app.js` runs `js/app.js` unchanged in `tests/dom.js`, a small stand-in for the
  browser (no layout, no real canvas, no workers). `node tests/app.js <name>` runs one scenario.
- Two checks compare results with known values ("the result is the known one"). They fail when a
  change alters what a user gets for the same settings. If that is what you mean to do, say so in
  the pull request and enter the new values the test prints (`node tests/run.js --gold` for the
  solver, `node tests/app.js photo` for the page).
- A new solver rule gets a switch in every block of `CL.SOLVER_TUNING` (`data/filaments.js`).
- `index.html` carries a Content-Security-Policy: no inline scripts, no inline event handlers, no
  `style` attributes in the markup, nothing loaded from another host. The tests check that.
- `node tools/serve.js` serves the folder at http://localhost:8137 and keeps color card values in
  `data/calibration.json` (not committed).

## Code and language

Code, comments and documentation are in English. The interface texts live in
[`js/i18n.js`](js/i18n.js) with an English and a German wording for every key; a new text needs
both.

## License

By opening a pull request you put your contribution under the same license as the project
([PolyForm Noncommercial 1.0.0](LICENSE.md)).
