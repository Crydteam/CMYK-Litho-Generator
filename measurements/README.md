# Photos of measuring cards

Raw photos of the measuring cards of a filament set, one folder per set. The color table of the set
is made from them (see [CONTRIBUTING.md](../CONTRIBUTING.md), "A color table for a set"). The page
does not read these photos itself; they are read by the project after the pull request.

## What goes into a folder

`measurements/<set id>/`, with the set id of `data/filaments.js` (for a new set: brand and product
in lower case with hyphens, such as `brand-pla-cmyk`):

| File | What |
| --- | --- |
| `card-1-short` | Measuring card 1, the exposure that keeps the white below the sensor's limit |
| `card-1-long` | Measuring card 1, about seven times longer |
| `card-2-short`, `card-2-long` | The same for measuring card 2 |
| `white-plate` | The white plate, with the short exposure |
| `notes.md` | Filaments (brand, product, the four colors), printer, nozzle, layer height, lamp (model, color temperature), camera, lens, aperture, ISO and the two exposure times |

The files keep the camera's raw format and its ending (`.arw`, `.dng`, `.cr3` …). Sony `.arw` is
read as it is; for another camera name the model in `notes.md`. JPEGs are not enough: they hold 8 bits
and the camera's own tone curve, and the dark fields are lost in them.

GitHub takes files of up to 100 MB each in a pull request. If your photos are larger, put a link to
them into `notes.md` instead.
