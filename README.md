# LithoChroma

LithoChroma turns a photo into a color lithophane for multi-color 3D printers: a flat plate of white,
cyan, magenta and yellow filament that shows its image as soon as light shines through from
behind. The tool runs as a single HTML page in the browser, with no installation and no server;
your image never leaves your computer.

![LithoChroma right after opening: settings on the left, and on the right the start screen with the “Choose a photo” button, the five steps and a guide to the filament sets](docs/lithochroma.jpg)

The preview shows what the calculation model expects. For eSUN PLA+ CMYK it has been matched against
a real print; [docs/filaments](docs/filaments/README.md) has the measurements. The other sets have
not been printed yet, so start with a small test print there.

The interface is in English and can be switched to German with the EN / DE buttons at the top.

## What you need

- A current browser (tested with Chrome).
- A multi-color printer with four filaments: white, cyan, magenta and yellow. You can add gray or
  black as further key filaments; they darken where the relief alone is not enough, so the print
  can stay thinner.
- A slicer. Loading has been tested in OrcaSlicer. Creality Print also sliced the file with all
  four colors. I have not tried other slicers; for those, pro mode offers separate STL files.
- The TD value of your filaments. It is already stored for some CMYK sets (see
  [Filaments](#filaments)); otherwise you measure it with the [TD stairs](#measuring-the-td-value-yourself).

## How to use it

1. Open **https://fragmon.github.io/CMYK-Litho-Generator/** in the browser. To run it offline
   instead, click **Code → Download ZIP** on the GitHub page, unpack the ZIP file and double-click
   `index.html`.
2. Until you load an image, the preview area lists these steps.
3. **Image:** Drag a photo into the window or paste it with Ctrl+V. The whole photo is always
   exported. The mouse wheel only magnifies the preview for a closer look; with a fixed format you
   drag the crop. “Automatic contrast” stretches a dull photo to the full brightness range; turn it
   off if the image should stay as it is.
4. **Size:** Choose width and nozzle. For a fixed format such as 100 × 100 mm, turn off “Keep
   aspect ratio” and enter width and height. For LED backlight panels made of 48 × 145 mm strips,
   “Format” offers ready-made sizes (2, 3 or 4 panels).
5. **Filaments:** Pick your set from the list or enter color and TD value yourself. If your
   spools sit in a different order in the printer, choose the slicer slot for each filament under
   “Slot”.
6. **Layers:** Nothing to do. The tool calculates about 100 variants for your image and applies
   the best one, again whenever you change the image, the size or the filaments. Under “Goal” you
   choose whether thin, color-accurate or a middle way matters most to you. The suggestions for
   the two other goals are listed below and can be applied with one click. If you ticked gray
   or black, the tool also tells you when the image would be better without one of them.
7. **Export:** Click **Download 3MF** and open the file in the slicer. A window then lists
   everything to set in the slicer; you can save it as a text file.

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

- **Find best settings** runs the optimization again by hand; in pro mode it otherwise only runs
  after a new image.
- **Fine color zone** makes color gradients smoother: it prints only the color layers at half the
  layer height, the relief stays normal. Every color step is half as large, and the filament
  changes in the color zone double in return. The slicer needs a height range with half the layer
  height for this. The 3MF carries it for OrcaSlicer and Bambu Studio; whether the slicer picks it
  up has not been checked on a print yet. The values are shown below the preview so you can add
  the range by hand if needed. Many profiles for 0.4 nozzles allow no less than 0.08 mm layer
  height.

## Measuring the TD value yourself

If there is no TD value for your filament anywhere, print the TD stairs. You find them in the
“Filaments” section under “TD value unknown?”. It is a stepped plate on which every step is as
thick as the number printed on it. From 0.2 to 10 mm in 0.1 mm steps that is 99 steps and about
38 g of PLA. You can narrow the range and the step size if you already know roughly where the
value lies.

Print it in the filament you want to measure, with 0.1 mm layer height, 0.2 mm first layer and
100% infill. Then hold it in front of a lamp: the thinnest step that lets no more light through is
the TD value.

## Calibrating colors with a test print

If the colors of a print come out differently from the preview, open “Colors come out wrong?” in
the “Filaments” section. You print a small card with ten fields in white, cyan, magenta and
yellow, lay it on the screen in a dark room and take a photo of it. The tool reads from the photo
how much red, green and blue light each filament lets through, and the preview then calculates
with those values. A camera gives better values than a phone.

## Filaments

The list in the tool comes from `data/filaments.js`. So far it holds the CMYK sets from eSUN,
SUNLU, Snapmaker, Bavaria Filaments, Bambu Lab and Extrudr. Only the eSUN set has been confirmed by
a print; what was measured and which rules follow from it is written up under
[docs/filaments](docs/filaments/README.md). You can find TD values for other filaments in HueForge,
for example. The tool cannot add to the list; further filaments come in by pull request, and
[CONTRIBUTING.md](CONTRIBUTING.md) explains how.

## License

LithoChroma is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You may use,
modify and share it privately and for other noncommercial purposes. Commercial use is not
permitted.

Required Notice: Copyright 2026 Fragmon (https://github.com/Fragmon/CMYK-Litho-Generator)

## Legal notice and privacy

- [Legal notice (Impressum)](https://fragmon.github.io/CMYK-Litho-Generator/impressum.html?lang=en)
- [Privacy policy (Datenschutzerklärung)](https://fragmon.github.io/CMYK-Litho-Generator/datenschutz.html?lang=en)

The filament links in the tool and in the release notes are affiliate links: if you buy through them,
the project receives a small commission at no extra cost to you.
