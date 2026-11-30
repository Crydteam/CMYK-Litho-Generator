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
3. Ausschnitt wählen: Vorschau mit der Maus ziehen, Mausrad zoomt, Drehen per Gradzahl. Für ein
   festes Format „Seitenverhältnis halten“ abschalten und Breite und Höhe frei eintragen.
4. Breite, Höhe und Düse wählen – die Vorschau zeigt das durchleuchtete Ergebnis. Schichthöhe,
   Farbzelle und Reliefdicke werden automatisch aus Düse und TD-Werten bestimmt (Relief nur so
   dick, wie für einen Helligkeitsumfang von etwa 1 : 8 nötig). Der **Profi-Modus** oben rechts
   blendet alle Einstellungen zum Selbsteinstellen ein, ausgehend von den Automatik-Werten.
5. 3MF herunterladen und in OrcaSlicer laden. Sie lädt als **ein Objekt mit einem Teil pro
   Filament**; die Teile sind bereits den Filament-Slots 1, 2, 3 … zugeordnet (Reihenfolge:
   Träger, Cyan, Magenta, Gelb, weitere Keys – steht nach dem Export im Tool). Im Slicer nur noch
   die passenden Filamente in diese Slots legen und Schichthöhe und erste Schicht genau wie im
   Tool einstellen. Alternativ gibt es die Teile als einzelne STL-Dateien im ZIP.

`node tests/make3mf.js ziel.3mf` erzeugt eine kleine Test-3MF ohne Browser.

## Aufbau des Drucks

Von unten nach oben: Basis → Farbzone → Relief.

Das lichtdurchlässigste gewählte Key-Filament (größter TD) ist der Träger: Es bildet Basis,
Relief und die Füllung der Farbzone. Die Helligkeit regelt das Relief pro Pixel, die Farbzone wird
gröber aufgelöst (Farbzelle = 2× Düse).

Für die Farbzone gibt es zwei Aufbauten (Auswahl „Farbaufbau“):

- **Gemeinsame Farbzone (Toolchanger, Standard):** Cyan, Magenta, Gelb und weitere Keys teilen
  sich 5 Schichten. Pro Farbzelle liegen sie direkt übereinander, zusammen höchstens 5 Schichten,
  darüber Träger. Ergibt mit den Startwerten 24 Schichten und 0,9–2,5 mm Dicke, dafür bis zu
  4–5 Filamente pro Schicht.
- **Getrennte Farbbänder (AMS-artige Drucker):** Jedes Filament hat ein eigenes Band mit 5
  Schichten. Höchstens zwei Filamente pro Schicht, dafür dicker (32 Schichten mit den Startwerten).

Unter der Vorschau stehen die Schichtzahl und die geschätzten Filamentwechsel: pro Schicht der
Farbzone (Anzahl Filamente − 1). Das ist eine Untergrenze; der Slicer kann je nach Reihenfolge
einzelne Wechsel mehr brauchen.

## Farbmodell

Pro Farbkanal gilt Lambert-Beer: `T(d) = (tau · c^k)^(d / TD)`

- `d` Dicke, `TD` Transmission Distance des Filaments
- `c` Filamentfarbe (linear, hellster Kanal = 1)
- `tau` Resttransmission bei `d = TD` (Standard 1 %)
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
