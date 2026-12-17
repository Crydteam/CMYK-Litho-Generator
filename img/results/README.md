# Photos of test prints

One folder per filament set. The "Which filament?" tab of the page shows what is in here.

## File names

Format: `.jpg`, `.png` or `.webp`. Longest side at most about 2000 pixels, so the page loads quickly.

| Name starts with | Meaning |
| --- | --- |
| `portrait-light`, `portrait-dark`, `family`, `lake`, `sunset`, `kingfisher`, `city-night`, `macaws`, `pets` | photo of the print of this test picture, lit from behind |
| `reference` | print of the reference photo (`img/reference/kingfisher-scene.jpg`); shown at the top of every set next to the original |
| `plate` | the whole test plate. Name the test pictures on it, row by row, and the page shows the originals next to it: `plate-macaws-lake-family-pets.jpg`. Add the lamp for one photo per lamp: `plate-macaws-lake-family-pets-2900k.jpg` |
| `calibration` | color card on the screen or in front of a lamp, screenshots of the evaluation |
| anything else | appears under "More photos" |

Reference print under several lamps: put the color temperature into the name, for example `reference-2900k.jpg`,
`reference-4100k.jpg`, `reference-7100k.jpg`. The page then shows buttons to switch between them; the choice applies
to all sets.

Several photos of the same kind get an ending: `plate-1.jpg`, `plate-2.jpg`, `calibration-1.png`.
The test plate photos of the Bambu Lab and Snapmaker sets are straightened and sharpened: the print itself scatters light, which
softens its edges in a photo. Colors are as photographed.


## After adding photos

```
node tools/make-results.js
```

This rewrites `data/results.js`. The tests report when this step is missing.
