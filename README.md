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

The preview shows what the calculation model expects. How far that has been checked differs per
filament set: [docs/filaments](docs/filaments/README.md) says for each one whether it was measured
with the color card and whether a print has confirmed it, and the “Which filament?” tab of the tool
shows photos of test prints. With a set that no print has confirmed, start with a small test print.

The interface is in English and German. The first visit takes the browser's language (German for German browsers, English otherwise; a link can ask for one with `?lang=de` or `?lang=en`), and the EN / DE buttons at the top switch it; that choice is remembered.

## What you need

- A current browser (tested with Chrome).
- A multi-color printer with four filaments: white, cyan, magenta and yellow. You can add gray or
  black as further key filaments; they darken where the relief alone is not enough, so the print
  can stay thinner.
- A slicer. Loading has been tested in OrcaSlicer. Creality Print also sliced the file with all
  four colors. I have not tried other slicers; for those, pro mode offers separate STL files.
- The TD value of your filaments. It is already stored for some CMYK sets (see
  [Filaments](#filaments)); otherwise you measure it with the [TD stairs](#measuring-the-td-value-yourself).

The page has three tabs: **Lithophane** (photo to print), **Which filament?** (a helper that suggests
a set, what each set in the list suits, its measured values and photos of test prints) and
**Calibration** (test prints that measure your filaments).

## How to use it

1. Open **https://crydteam.github.io/CMYK-Litho-Generator/** in the browser. To run it offline
   instead, click **Code → Download ZIP** on the GitHub page, unpack the ZIP file and double-click
   `index.html` (or start the [local server](#local-server-optional)).
2. Until you load an image, the preview area lists these steps and offers an example photo.
3. **Image:** Drag a photo into the window, click to choose one or paste it with Ctrl+V. The
   height follows the format of the photo, so the whole photo is exported. The mouse wheel and
   the “Magnifier” slider only enlarge the preview for a closer look and never change the print.
   There is no crop tool. “Automatic contrast” stretches a dull photo to the full brightness
   range; turn it off if the image should stay as it is. “Lamp” is the light you will put behind
   the print (cool, neutral or warm white).
4. **Size:** Choose width and nozzle. For LED backlight panels made of 48 × 145 mm strips,
   “Format” offers ready-made sizes (2, 3 or 4 panels); for another fixed size such as
   100 × 100 mm, turn off “Keep aspect ratio” and enter width and height. A fixed size that does
   not have the format of the photo shows the part that fits; drag the preview to move it, and
   “Show whole image” sets the height back to the format of the photo (a format chosen in the
   list stays and the photo is centered again).
5. **Filaments:** Pick your set from the list or enter color and TD value yourself. If your
   spools sit in a different order in the printer, choose the slicer slot for each filament under
   “Slot”.
6. **Layers:** Nothing to do. The tool calculates about 100 variants for your image and applies
   the best one. In beginner mode it does so after every new image and again a moment after you
   change the size, the nozzle, the filaments or the lamp; until it is done, a note above the
   download button says that the print is not fitted yet. In pro mode a change does not start
   it: the button “Optimize” above the preview (or “Find best settings” in the panel) does. Under
   “Goal” you choose whether thin, color-accurate or a middle way matters most to you. The
   suggestions for the two other goals are listed below and can be applied with one click. If
   you ticked gray or black, the tool also tells you when the image would be better without one
   of them.
7. **Export:** Click **Download 3MF** and open the file in the slicer. A window then lists
   everything to set in the slicer; you can save it as a text file.
   The same window offers a
   stand as a second 3MF: a foot with a slot that fits the thickness of your print, printed
   without supports.

Also there:

- **Deviation (calculated)** above the preview colors the places where the calculated print
  differs from your photo, yellow for a little and red for clearly. It is a calculation, not a
  measurement.
- Below the preview a line appears when a notable part of the picture has no matching brightness
  step with your filaments, and says whether gray as a further key filament would help.
- **Save project (with photo)** at the bottom of the side panel writes one file with the photo,
  all settings and the result of the optimization; “Load settings or project” brings it back.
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
- **Suggest a better filament** (under “Filaments”) calculates your image again with single
  filaments or whole sets of the list swapped in and says so when one would clearly fit better.
  It is a calculation, not a print.
- **Skin tones as fine lines (experimental)** (under “Layers”) prints faces as fine lines of color next to white.
  It is off (level 0) unless you choose a level; the portrait test card on the “Calibration” tab
  shows all levels side by side.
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

## Hiding colors without light

If the colors of your print show through even without light, turn on “Hide colors without light”
under “Layers”. It adds an extra layer of the carrier filament between the color zone and the
viewer (starting value 0.6 mm, adjustable in pro mode). Backlit, colors and brightness range stay
the same, but the whole image gets darker; the preview shows that for the same lamp, and the
value is listed below it. The view “Without light” estimates how strongly the colors show through.
Only a test print shows how thick the layer has to be for your filament.

## Pro mode

The switch at the top of the side panel shows every setting: brightness, contrast and saturation
of the image, frame, layer heights, relief and the export as separate STL files.

- **Filament slots on the printer** (under “Filaments”) tells the tool how many filaments your
  printer can load. If the ticked filaments need more, it warns you. Left at “not set”, nothing
  is checked.

- **Find best settings** (and “Optimize” above the preview) runs the optimization; in pro mode it
  otherwise only runs after a new image. Values you set in pro mode are kept while you switch to
  beginner mode and come back.
- **Fine color zone** makes color gradients smoother: it prints only the color layers at half the
  layer height, the relief stays normal. Every color step is half as large, and the filament
  changes in the color zone double in return. The slicer needs a height range with half the layer
  height for this. The 3MF carries it for OrcaSlicer and Bambu Studio; whether the slicer picks it
  up has not been checked on a print yet. The values are shown below the preview so you can add
  the range by hand if needed. Many profiles for 0.4 nozzles allow no less than 0.08 mm layer
  height.

## Measuring the TD value yourself

If there is no TD value for your filament anywhere, print the TD stairs. You find them on the
“Calibration” tab under “Extra · Measure a TD value”. It is a stepped plate on which every step is as
thick as the number printed on it. From 0.2 to 10 mm in 0.1 mm steps that is 99 steps and about
38 g of PLA. You can narrow the range and the step size if you already know roughly where the
value lies.

Print it in the filament you want to measure, with 0.1 mm layer height, 0.2 mm first layer and
100% infill. Then hold it in front of a lamp: the thinnest step that lets no more light through is
the TD value.

## The Calibration tab

The test prints on this tab all use the filaments chosen at its top (the same as on the first
tab). The usual order is 1, then 2; the two extras are for when you need them.

**1 · Measure the colors (color card).** When preview and print do not match, or for a new
filament set. “Calibrate colors with a test print” leads through three steps:

1. Print the card: 72 × 72 mm with 30 fields (each color in one, two and three layers, the colors
   stacked, white in six thicknesses, fine rows of color) in white, cyan, magenta and yellow, made
   for the nozzle chosen on the first tab. The card has no numbers. Below the fields is a grip
   with three ridges.
2. Photograph it on the screen in a dark room: hold the card by the grip against the frame the
   page shows, grip down, the three ridges toward you, and take the photo straight from the front.
   A camera gives better values than a phone; a Sony raw file (.arw) can be loaded as it is.
3. The tool reads from the photo how much red, green and blue light each filament lets through,
   shows every field as photographed next to what it calculates, and says how well the fields fit
   together. A reflection on the card is noticed and named. “Apply” stores the values for exactly
   these four filaments (role, color and TD value); from then on the preview and the calculation
   use them. “Save this reading as a file” keeps the reading without applying it.

The same box offers “Copy as entries for the filament list” (for a pull request, see
[CONTRIBUTING.md](CONTRIBUTING.md)) and “Remove calibration” (with “Undo”). The earlier card with 10
fields is no longer printed; if you still have one, “I still have the old card with 10 fields”
reads a photo of it.

**2 · Check the filament set (test plate).** Four or nine small test photos (skin, green, sky,
strong colors, dark scenes) in one print, each optimized on its own, as one 3MF. It shows what a
set is good for before you print a large picture. Your own photos can go onto the plate as well.

**Extra · Measure a TD value (TD stairs).** See [above](#measuring-the-td-value-yourself).

**Extra · Skin tones by eye (portrait test card).** Six numbered columns show the same skin, lip
and hair tones with more and more colored lines. Print the card, light it from behind and enter
the number of the column you like best; that is the level of “Skin tones as fine lines”. The
level is never set by itself.

## The “Which filament?” tab

One section per set of the filament list: what the set suits, its values (color, TD and, if
measured, how much red, green and blue light the filament lets through) and photos of test prints lit from
behind, next to the photo they were made from. The photos are files in `img/results/<set>/`;
[img/results/README.md](img/results/README.md) explains the file names. After adding photos run

```
node tools/make-results.js
```

which rewrites the list `data/results.js`; the tests report when that step is missing.

## Filaments

The list in the tool comes from `data/filaments.js`. So far it holds CMYK sets from eSUN, SUNLU,
Snapmaker, Bavaria Filaments, Bambu Lab and Extrudr. What was measured for each, which rules of
the calculation follow from it and whether a print has confirmed it is written up under
[docs/filaments](docs/filaments/README.md). You can find TD values for other filaments in HueForge,
for example. The tool cannot add to the list; further filaments come in by pull request, and
[CONTRIBUTING.md](CONTRIBUTING.md) explains how.

## Local server (optional)

The page works when opened as a file. If you have Node.js, you can also start it with

```
node tools/serve.js
```

and open http://localhost:8137. The server then keeps the values of your color cards in the file
`data/calibration.json` in the project folder, so they survive clearing the browser data and are
the same in every browser on this computer. It listens on this computer only, answers only as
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

runs everything without a browser and without dependencies and ends with “All tests passed” (about
40 seconds): the color model and the solver, also with the tuning of every filament set, the
meshes and files, the card readings, the local server, and the page itself (`tests/app.js` runs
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
