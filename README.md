# CrydLitho

Browserbasierter, komplett lokaler CMYK-Lithophan-Generator. Die Farbmischung wird aus den
TD-Werten (Transmission Distance) der Filamente berechnet. Es werden keine Daten hochgeladen.

## Starten

`index.html` per Doppelklick im Browser öffnen. Alternativ mit lokalem Server:

```
node tools/serve.js
```

Dann http://localhost:8137 öffnen.

## Ablauf

1. Bild hineinziehen (oder einfügen mit Strg+V).
2. Farbe und TD der vier Filamente eintragen (Weiß, Cyan, Magenta, Gelb).
3. Größe und Schichten einstellen – die Vorschau zeigt das durchleuchtete Ergebnis.
4. STL-Paket herunterladen. Alle STL-Dateien gemeinsam in den Slicer laden, als **ein Objekt mit
   mehreren Teilen** importieren und jedem Teil sein Filament zuweisen. Schichthöhe und erste
   Schicht im Slicer genau wie im Tool einstellen (steht auch in `DRUCKINFO.txt` im Paket).

## Aufbau des Drucks

Von unten nach oben: weiße Basis → Cyan-Band → Magenta-Band → Gelb-Band → weißes Relief.
Jedes Farbband ist N Schichten hoch; pro Farbzelle sind 0…N Schichten farbig, der Rest wird mit
Weiß aufgefüllt. Die Helligkeit regelt das weiße Relief pro Pixel, die Farbe wird gröber
aufgelöst (Farbzelle ≈ 2–3× Linienbreite).

## Farbmodell

Pro Farbkanal gilt Lambert-Beer: `T(d) = (tau · c^k)^(d / TD)`

- `d` Dicke, `TD` Transmission Distance des Filaments
- `c` Filamentfarbe (linear, hellster Kanal = 1)
- `tau` Resttransmission bei `d = TD` (Standard 5 %)
- `k` Farbkraft (Standard 3)

Für jede Farbzelle werden alle Kombinationen aus Cyan/Magenta/Gelb-Schichten durchgerechnet und
die mit dem kleinsten Farbabstand (Oklab) zum Zielbild gewählt.

`tau` und `k` sind Annahmen und nicht an echten Drucken kalibriert. Die voreingestellten TD-Werte
sind nur Startwerte. Für farbtreue Ergebnisse: eigene TD-Werte eintragen, einen kleinen Probedruck
machen und `tau`/Farbkraft unter „Erweitert“ anpassen, bis die Vorschau zum Druck passt.

## Tests

```
node tests/run.js
```

Prüft die Farbzuordnung und dass alle erzeugten Netze geschlossen sind.
