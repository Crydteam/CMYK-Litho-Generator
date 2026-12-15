# LithoChroma

LithoChroma turns a photo into a color lithophane for multi-color 3D printers: a flat plate of white,
cyan, magenta and yellow filament that shows its image as soon as light shines through from
behind. The tool runs as a single HTML page in the browser, with no installation and no server;
your image never leaves your computer.

**Open it in the browser: https://crydteam.github.io/CMYK-Litho-Generator/**

[![YouTube: CrydTeam Printing (English)](https://img.shields.io/badge/YouTube-CrydTeam%20Printing%20(English)-red?logo=youtube&logoColor=white)](https://www.youtube.com/@crydteamprinting)
[![YouTube: CrydTeam 3D-Druck (Deutsch)](https://img.shields.io/badge/YouTube-CrydTeam%203D--Druck%20(Deutsch)-red?logo=youtube&logoColor=white)](https://www.youtube.com/@Crydteam3D-Druck)
[![Support on Patreon](https://img.shields.io/badge/Patreon-Support%20the%20project-f96854?logo=patreon&logoColor=white)](https://www.patreon.com/cw/crydteamprint)

<table>
<tr>
<td width="33%" valign="top"><a href="docs/lithochroma.jpg"><img src="docs/lithochroma.jpg" alt="Lithophane tab: settings on the left, the backlit preview of the reference photo on the right, below it size, filament changes and filament weights"></a><br><sub><b>Lithophane.</b> Load a photo, pick the filament set, and the tool finds color layers and relief by itself. The preview shows the print lit from behind; the download is a 3MF with one part per filament.</sub></td>
<td width="33%" valign="top"><a href="docs/lithochroma-sets.jpg"><img src="docs/lithochroma-sets.jpg" alt="Which filament? tab: a helper that suggests a set for a kind of picture, and a card per set with what it suits, its measured values and photos of test prints"></a><br><sub><b>Which filament?</b> Say what you want to print and get a suggestion. Every set has a card with what it suits, its measured values and photos of test prints under three lamps.</sub></td>
<td width="33%" valign="top"><a href="docs/lithochroma-calibration.jpg"><img src="docs/lithochroma-calibration.jpg" alt="Calibration tab: the filaments in use and the test prints color card, test plate, TD stairs and portrait test card"></a><br><sub><b>Calibration.</b> A color card measures your filaments from a photo, a test plate prints several small photos at once, and TD stairs give the TD value of an unknown filament.</sub></td>
</tr>
</table>

A filament set works from a color table made from its own measuring cards, the way the filament
makers' lithophane tools do: the table chooses the color layers of every pixel and draws the
preview. The generator offers the sets that have such a table, at present Bambu Lab PLA Basic
CMYK. The “Which filament?” tab lists the other sets as coming soon.

The interface is in English and German. The first visit takes the browser's language (German for German browsers, English otherwise; a link can ask for one with `?lang=de` or `?lang=en`), and the EN / DE buttons at the top switch it; that choice is remembered.

## What you need

- A current browser (tested with Chrome).
- A multi-color printer with four filaments: white, cyan, magenta and yellow, of a set the
  generator offers (see [Filaments](#filaments)).
- A slicer. Loading has been tested in OrcaSlicer. Creality Print also sliced the file with all
  four colors. I have not tried other slicers; for those, pro mode offers separate STL files.

The page has three tabs: **Lithophane** (photo to print), **Which filament?** (a helper that suggests
a set, what each set in the list suits, its measured values and photos) and
**Calibration** (the measuring cards a set's color table is made from, and a test plate).

## How to use it

1. Open **https://crydteam.github.io/CMYK-Litho-Generator/** in the browser. To run it offline
   instead, click **Code → Download ZIP** on the GitHub page, unpack the ZIP file and double-click
   `index.html` (or start the [local server](#local-server-optional)).
2. Until you load an image, the preview area lists these steps and offers an example photo.
3. **Image:** Drag a photo into the window, click to choose one or paste it with Ctrl+V. The
   height follows the format of the photo, so the whole photo is exported. The mouse wheel and
   the “Magnifier” slider only enlarge the preview for a closer look and never change the print.
   There is no crop tool. “Automatic contrast” is off; switched on, it stretches a dull photo to
   the full brightness range before the colors are chosen. “Lamp” is the light you will put behind
   the print (cool, neutral or warm white).
4. **Size:** Choose width and nozzle. For LED backlight panels made of 48 × 145 mm strips,
   “Format” offers ready-made sizes (2, 3 or 4 panels); for another fixed size such as
   100 × 100 mm, turn off “Keep aspect ratio” and enter width and height. A fixed size that does
   not have the format of the photo shows the part that fits; drag the preview to move it, and
   “Show whole image” sets the height back to the format of the photo (a format chosen in the
   list stays and the photo is centered again).
5. **Filaments:** Pick your set from the list. The list offers the sets that have a stack table
   from their own measuring cards (see “How the colors are chosen” below); the other sets are
   shown in the “Which filament?” tab as coming soon. If your spools sit in a different order in
   the printer, choose the slicer slot for each filament under “Slot”.
6. **Layers:** Nothing to do. A set brings the color layers and the relief of its measuring
   cards (Bambu Lab PLA Basic CMYK: 7 color layers of 0.1 mm, 1.5 mm relief).
7. **Export:** Click **Download 3MF** and open the file in the slicer. A window then lists
   everything to set in the slicer; you can save it as a text file.
   The same window offers a
   stand as a second 3MF: a foot with a slot that fits the thickness of your print, printed
   without supports.

Also there:

- **Save project (with photo)** at the bottom of the side panel writes one file with the photo,
  all settings; “Load settings or project” brings it back.
  The file contains your photo, so think before you pass it on. The values of a color card are
  not in it (“Save settings” has those).
- **Save settings** writes everything set in the panel into a file, together with the color
  card values of the four filaments in use; “Load settings or project” reads it back, in this or
  another browser. Not in it: the photo and what belongs to it. Loading, “Reset settings” and a
  filament set chosen over values you entered by hand each offer “Undo” for a minute.
- **Delete saved data** removes everything the page has stored in this browser (settings,
  language, color card values). It asks first and cannot be undone. With the
  [local server](#local-server-optional) the color card values in its file stay.
- **Save this view as a picture (PNG)** below the preview saves what the preview shows.
- **Save diagnosis file** writes the settings and the numbers of the calculation (not your
  image) into a file you can attach to a bug report.
- On the “Calibration” tab the test plate also takes photos of your own (“Add photos of your
  own”), so several pictures share one print job and its filament changes.

## In the slicer

The 3MF loads as one object with one part per filament. The parts are already assigned to the
filament slots you chose (by default white, cyan, magenta, yellow in slots 1 to 4). Below the
preview you see the slot and the weight of each filament and how long the filament changes take;
the time is an estimate from a value per change that you can set in pro mode.

Set the values from the window that opens after the export. In beginner mode these are 0.1 mm
layer height, 0.2 mm first layer and 100% infill; pro mode also lists them below the preview
under “Set in the slicer”. Print the part flat on the bed.

## Relief with 0.2 mm layers

“Relief with 0.2 mm layers (faster)” under “Layers” prints the white relief above the color layers
with 0.2 mm layers; the color layers keep their height. The relief needs half as many layers. In
return the brightness has half as many steps, and soft gradients in light areas get a little
coarser. The 3MF carries the height range for OrcaSlicer and Bambu Studio; the window after the
export names the values, so you can add the range by hand if your slicer does not take it.

## Hiding colors without light

If the colors of your print show through even without light, turn on “Hide colors without light”
under “Layers”. It adds an extra layer of the carrier filament between the color zone and the
viewer (starting value 0.6 mm, adjustable in pro mode). Backlit, colors and brightness range stay
the same, but the whole image gets darker; the preview shows that for the same lamp, and the
value is listed below it. The view “Without light” estimates how strongly the colors show through.
Only a test print shows how thick the layer has to be for your filament.

## Pro mode

The switch at the top of the side panel shows more settings: brightness, contrast and saturation
of the image, layer heights, relief and the export as separate STL files.

- **Filament slots on the printer** (under “Filaments”) tells the tool how many filaments your
  printer can load. Left at “not set”, nothing is checked.
- Values you set in pro mode are kept while you switch to beginner mode and come back.
- Layer height and color layers belong to the table: it was measured with 0.1 mm layers, and a
  print with other layers does not match it.

## The Calibration tab

**1 · Measure the colors (measuring cards).** The print a set's color table is made from: one
3MF with three objects, to be moved to a plate each.

- **Measuring card 1 and 2** (199 × 188 mm each, 0.1 mm layers): every stack of up to 7 layers
  of cyan, magenta and yellow, 120 stacks, each twice per card and at different places on the
  two cards, plus eight white steps from 1.4 to 2.8 mm. Rows and columns are numbered, three
  dark corners show which way up a card lies.
- **White plate** (0.2 mm layers): shows how evenly lamp and camera see the area.

Photograph each object flat on the lamp in a dark room, the lamp around it covered with black
cardboard, the camera on a tripod and in manual mode with a fixed white balance, as raw files.
Two exposures per card help: one that keeps the white below the sensor's limit and one about
seven times longer for the dark fields. A longer lens from further away (about 50 mm) sees the
fields at the edge straighter than a wide one from close up.

The page builds and shows the cards; it does not read the photos yet. To get a set into the
generator, upload the raw photos as a pull request on GitHub, into `measurements/<set id>/`; the
table is made from them and added to that pull request. [CONTRIBUTING.md](CONTRIBUTING.md)
(“A color table for a set”) has the steps, [measurements/README.md](measurements/README.md) the
file names.

**2 · Check the filament set (test plate).** Four or nine small test photos (skin, green, sky,
strong colors, dark scenes) in one print, as one 3MF with one object per photo. It shows what a
set is good for before you print a large picture. Your own photos can go onto the plate as well.

The tab also holds the test prints of the earlier calculation from single filament values (color
card for the screen, TD stairs, portrait test card). A set with a color table does not need them.

## The “Which filament?” tab

One section per set of the filament list: what the set suits, its values (color, TD and, if
measured, how much red, green and blue light the filament lets through) and photos of test prints lit from
behind, next to the photo they were made from. The photos are files in `img/results/<set>/`;
[img/results/README.md](img/results/README.md) explains the file names. After adding photos run

```
node tools/make-results.js
```

which rewrites the list `data/results.js`; the tests report when that step is missing.

## How the colors are chosen

1. **The table.** The measuring cards give the color of every stack of up to 7 color layers as
   the camera sees it against the lamp, relative to the white of the card.
2. **Picture colors.** A fixed rule turns a measured color into the color of a photo it stands
   for (a print against a lamp is darker and more saturated than a screen). Every stack stands
   for several such colors: itself, and itself under more white.
3. **Stack per cell.** A color cell is as wide as the nozzle (0.4 mm with a 0.4 mm nozzle, 0.2 mm
   with a 0.2 mm nozzle). Every cell gets the stack whose color is nearest (delta E 94). A light
   gray is white under more white and gets no color layers.
4. **Relief.** The white relief above the color layers follows the brightness of the photo, as
   in a plain lithophane.
5. **Preview.** It shows every pixel of the photo (0.2 mm) in its table color, so with a 0.4 mm
   nozzle it is finer than the print.

The rule of step 2 was fitted on Bambu Lab PLA Basic CMYK, where both are known: the measured
stacks and the colors Bambu Lab's own tool names for them. On a test photo 71 % of the pixels get
the same stack as from Bambu Lab's table and 91 % a stack at most one layer off.

The earlier calculation from single filament values (TD, light let through per layer) with its
optimization is still in the code for the sets whose measuring cards are not read yet. Adding
`?sets=all` to the page's address offers those sets and custom values again.

## Filaments

| Set | In the generator |
| --- | --- |
| Bambu Lab PLA Basic CMYK | yes, color table from its measuring cards |
| eSUN PLA+ CMYK | coming soon |
| SUNLU PLA+ CMYK Lithophane | coming soon |
| Snapmaker SnapSpeed PLA CMYK | coming soon |
| Bavaria Filaments PLA CMYK Lithophane | coming soon |
| Bambu Lab PLA Palette, Extrudr PLA Litho | coming soon |

A set is offered once its measuring cards are printed, photographed and read. The filament
values are in `data/filaments.js` (`CL.FILAMENTS`, the tables in `CL.KIT_STACKS`), what is known
about each set under [docs/filaments](docs/filaments/README.md). The tool cannot add to the
list; further sets come in by pull request, and [CONTRIBUTING.md](CONTRIBUTING.md) explains how.

## Local server (optional)

The page works when opened as a file. If you have Node.js, you can also start it with

```
node tools/serve.js
```

and open http://localhost:8137. The server also keeps color card values of the earlier
calculation in the file `data/calibration.json` in the project folder. It listens on this computer only, answers only as
`localhost`, serves no hidden folders, and nothing is sent anywhere else.

## Privacy by construction

The page loads nothing from other hosts and sends nothing to them: no fonts, no analytics, no
upload. A Content-Security-Policy in `index.html` makes the browser enforce that (scripts, styles
and requests only from the page's own folder; pictures also from memory; workers only from the
page's own code). You can check it in the network tab of the browser's developer tools.

## Tests

```
node tests/run.js
```

runs everything without a browser and without dependencies and ends with “All tests passed” (a few
minutes): the color model and the solver, the stack tables, the meshes and files, the card
readings, the local server, and the page itself (`tests/app.js` runs
`js/app.js` in a small DOM stand-in, `tests/dom.js`). On GitHub the same command runs on every
push and pull request.

## License

LithoChroma is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You may use,
modify and share it privately and for other noncommercial purposes. Commercial use is not
permitted.

Required Notice: Copyright 2026 Fragmon (https://github.com/Crydteam/CMYK-Litho-Generator)

## Legal notice and privacy

- [Legal notice (Impressum)](https://crydteam.github.io/CMYK-Litho-Generator/impressum.html?lang=en)
- [Privacy policy (Datenschutzerklärung)](https://crydteam.github.io/CMYK-Litho-Generator/datenschutz.html?lang=en)

The filament links in the tool and in the release notes are affiliate links: if you buy through them,
the project receives a small commission at no extra cost to you.
