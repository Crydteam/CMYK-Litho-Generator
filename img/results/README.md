# Fotos der Testdrucke / photos of test prints

Ein Ordner je Filament-Set. Der Reiter „Filament-Sets" der Seite zeigt, was hier liegt.
One folder per filament set. The "Filament sets" tab of the page shows what is in here.

## Dateinamen / file names

Format: `.jpg`, `.png` oder `.webp`. Längste Seite höchstens etwa 2000 Pixel, damit die Seite schnell lädt.

| Name beginnt mit | Bedeutung |
| --- | --- |
| `portrait-light`, `portrait-dark`, `family`, `lake`, `sunset`, `kingfisher`, `city-night`, `macaws`, `pets` | Foto des Drucks dieses Testbilds (durchleuchtet) |
| `reference` oder `referenz` | Druck des Referenzfotos (`img/reference/kingfisher-scene.jpg`); steht bei jedem Set oben neben dem Original |
| `plate` | die ganze Testplatte |
| `calibration` oder `kalibrierung` | Farbkarte auf dem Bildschirm, Screenshots der Auswertung |
| alles andere | erscheint unter „Weitere Fotos" |

Mehrere Fotos derselben Art bekommen eine Endung: `plate-1.jpg`, `plate-2.jpg`, `calibration-1.png`.

## Nach dem Ablegen / after adding photos

```
node tools/make-results.js
```

Das schreibt `data/results.js` neu. Die Tests melden, wenn dieser Schritt fehlt.
