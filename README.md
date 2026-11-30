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
2. Key-Filamente anhaken (Weiß, Grau, Schwarz – eins oder mehrere) und Farbe und TD aller
   verwendeten Filamente eintragen.
3. Größe und Schichten einstellen – die Vorschau zeigt das durchleuchtete Ergebnis.
4. 3MF herunterladen und in den Slicer laden. Die Datei enthält ein benanntes Objekt pro Filament.
   Fragt der Slicer, ob sie als **ein Objekt mit mehreren Teilen** geladen werden soll: Ja – dann
   jedem Teil sein Filament zuweisen. Schichthöhe und erste Schicht im Slicer genau wie im Tool
   einstellen. Alternativ gibt es die Teile als einzelne STL-Dateien im ZIP.

## Aufbau des Drucks

Von unten nach oben: Basis → Cyan-Band → Magenta-Band → Gelb-Band → ggf. Key-Bänder → Relief.

Das lichtdurchlässigste gewählte Key-Filament (größter TD) ist der Träger: Es bildet Basis,
Relief und die Füllung der Bänder. Jedes weitere Key-Filament (z. B. Schwarz) bekommt ein eigenes
Band und dunkelt ab, ohne dass das Relief dicker werden muss.

Jedes Band ist N Schichten hoch; pro Farbzelle sind 0…N Schichten aus dem Band-Filament, der Rest
Träger. Die Helligkeit regelt das Relief pro Pixel, die Bänder werden gröber aufgelöst
(Farbzelle ≈ 2–3× Linienbreite).

## Farbmodell

Pro Farbkanal gilt Lambert-Beer: `T(d) = (tau · c^k)^(d / TD)`

- `d` Dicke, `TD` Transmission Distance des Filaments
- `c` Filamentfarbe (linear, hellster Kanal = 1)
- `tau` Resttransmission bei `d = TD` (Standard 5 %)
- `k` Farbkraft (Standard 3)

Für jede Farbzelle werden alle Kombinationen der Band-Schichtzahlen durchgerechnet und
die mit dem kleinsten Farbabstand (Oklab) zum Zielbild gewählt.

`tau` und `k` sind Annahmen und nicht an echten Drucken kalibriert. Die voreingestellten TD-Werte
sind nur Startwerte. Für farbtreue Ergebnisse: eigene TD-Werte eintragen, einen kleinen Probedruck
machen und `tau`/Farbkraft unter „Erweitert“ anpassen, bis die Vorschau zum Druck passt.

## Tests

```
node tests/run.js
```

Prüft die Farbzuordnung und dass alle erzeugten Netze geschlossen sind.
