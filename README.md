# LithoChroma

Turns a photo into a color lithophane for multi-color 3D printers. It runs in the browser, is free, and
your photo never leaves your computer.

**Open it in the browser: https://crydteam.github.io/CMYK-Litho-Generator/**

[![YouTube: CrydTeam Printing (English)](https://img.shields.io/badge/YouTube-CrydTeam%20Printing%20(English)-red?logo=youtube&logoColor=white)](https://www.youtube.com/@crydteamprinting)
[![YouTube: CrydTeam 3D-Druck (Deutsch)](https://img.shields.io/badge/YouTube-CrydTeam%203D--Druck%20(Deutsch)-red?logo=youtube&logoColor=white)](https://www.youtube.com/@Crydteam3D-Druck)
[![Support on Patreon](https://img.shields.io/badge/Patreon-Support%20the%20project-f96854?logo=patreon&logoColor=white)](https://www.patreon.com/cw/crydteamprint)

<table>
<tr>
<td width="33%" valign="top"><a href="docs/lithochroma.jpg"><img src="docs/lithochroma.jpg" alt="Lithophane tab with the backlit preview"></a><br><sub>Photo to print</sub></td>
<td width="33%" valign="top"><a href="docs/lithochroma-sets.jpg"><img src="docs/lithochroma-sets.jpg" alt="Which filament? tab with the filament sets"></a><br><sub>Which filament?</sub></td>
<td width="33%" valign="top"><a href="docs/lithochroma-calibration.jpg"><img src="docs/lithochroma-calibration.jpg" alt="Calibration tab with the test prints"></a><br><sub>Calibration</sub></td>
</tr>
</table>

## How it works

1. Choose a photo.
2. Set the size.
3. Download the 3MF and open it in the slicer. A window shows the slicer settings.

You need a printer with four filaments (white, cyan, magenta, yellow) and a slicer. Loading the 3MF is
tested in OrcaSlicer and Creality Print.

## Filament sets

| Set | |
| --- | --- |
| Bambu Lab PLA Basic CMYK | ready |
| Snapmaker SnapSpeed PLA CMYK | ready |
| Bavaria Filaments PLA CMYK Lithophane | ready |
| Bavaria Filaments PLA CMYK Lithophane V2 | ready |
| eSUN PLA+ CMYK | ready |
| SUNLU PLA+ CMYK Lithophane | ready |
| Bambu Lab PLA Palette, Extrudr PLA Litho | coming soon |

Every set gets its colors from its own printed measuring cards. You can help:
[print the cards, photograph them and send the photos as a pull request](CONTRIBUTING.md).

## More

- [All functions in detail](docs/guide.md)
- [What is known about each filament set](docs/filaments/README.md)
- Offline: **Code → Download ZIP**, unpack, open `index.html`
- Tests: `node tests/run.js`

## License

[PolyForm Noncommercial 1.0.0](LICENSE.md): free for private and other noncommercial use, no commercial use.
Filament links in the tool are affiliate links.

Required Notice: Copyright 2026 Fragmon (https://github.com/Crydteam/CMYK-Litho-Generator)

[Legal notice](https://crydteam.github.io/CMYK-Litho-Generator/impressum.html?lang=en) ·
[Privacy policy](https://crydteam.github.io/CMYK-Litho-Generator/datenschutz.html?lang=en)
