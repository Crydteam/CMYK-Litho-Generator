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
| `abs` | Optional. Measured absorption per mm for red, green and blue light, `[r, g, b]`, as the color card in the tool gives it (shown under the preview as "Colors in the calculation"). With it the tool computes with the measurement instead of the estimate from `hex` and `td`. Give all four filaments of a set from the same card. |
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

   The test reports missing fields, invalid colors and duplicate ids.
4. Open `index.html` and check that the filament shows up in the list.
5. Open a pull request. Say where the TD value comes from and, if you have already printed with
   it, how well preview and print matched. A photo of the backlit print helps.

Please only enter values you have measured yourself or taken from a traceable source, and name the
source in the pull request.

## Sets confirmed by a print

A new set calculates with the `default` solver tuning. A set that needs other values gets its own
tuning block and a page under [docs/filaments](docs/filaments/README.md); the page says what was
measured and whether a print has confirmed the current values.

## Code and language

Code, comments and documentation are in English. The interface texts live in
[`js/i18n.js`](js/i18n.js) with an English and a German wording for every key; a new text needs
both.

## License

By opening a pull request you put your contribution under the same license as the project
([PolyForm Noncommercial 1.0.0](LICENSE.md)).
