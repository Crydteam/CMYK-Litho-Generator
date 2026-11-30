# CrydLitho

Browserbasierter, komplett lokaler CMYK-Lithophan-Generator. Die Farbmischung wird aus den
TD-Werten (Transmission Distance) der Filamente berechnet. Es werden keine Daten hochgeladen.

## Schnellstart

Es muss nichts installiert werden. Du brauchst nur einen aktuellen Browser (Chrome, Edge oder
Firefox) und für den Druck einen Mehrfarbdrucker mit Slicer (getestet mit OrcaSlicer).

1. **Herunterladen:** Oben auf der GitHub-Seite auf **Code → Download ZIP** klicken und die
   ZIP-Datei entpacken. (Oder: `git clone` des Repos.)
2. **Starten:** Im entpackten Ordner die Datei `index.html` doppelklicken. Das Tool öffnet sich im
   Browser und läuft komplett offline.
3. **Bild laden:** Ein Foto in das Fenster ziehen. Den Ausschnitt in der Vorschau mit der Maus
   verschieben, mit dem Mausrad zoomen.
4. **Filamente eintragen:** Farbe und TD-Wert deiner Filamente (Weiß, Cyan, Magenta, Gelb)
   eintragen. Die TD-Werte findest du z. B. in HueForge oder beim Hersteller.
5. **Größe wählen:** Breite, Düse und Farbaufbau einstellen. Alles Weitere bestimmt das Tool
   automatisch.
6. **Exportieren:** Auf **3MF herunterladen** klicken.
7. **Drucken:** Die 3MF in OrcaSlicer öffnen. Die Teile sind schon den Filament-Slots zugeordnet;
   welche Farbe in welchen Slot gehört, zeigt das Tool nach dem Export. Im Slicer Schichthöhe
   0,1 mm, erste Schicht 0,2 mm und 100 % Füllung einstellen und flach auf dem Druckbett drucken.

Die Farbvorhersage ist noch nicht an echten Drucken kalibriert. Mach zuerst einen kleinen
Probedruck (siehe Abschnitt „Farbmodell“).

Wer lieber einen lokalen Server nutzt (optional, braucht Node.js): `node tools/serve.js` und dann
http://localhost:8137 öffnen.

## Ablauf im Detail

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
