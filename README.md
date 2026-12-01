# CrydLitho

CrydLitho macht aus einem Foto ein farbiges Lithophan für Mehrfarbdrucker. Es läuft als einzelne
HTML-Seite im Browser, ohne Installation und ohne Server; dein Bild verlässt den Rechner nicht.

## So benutzt du es

Du brauchst einen aktuellen Browser (geprüft mit Chrome) und einen Mehrfarbdrucker mit Slicer.

1. Auf der GitHub-Seite oben auf **Code → Download ZIP** klicken und die ZIP-Datei entpacken.
2. Im entpackten Ordner `index.html` doppelklicken. Das Tool öffnet sich im Browser.
3. Ein Foto ins Fenster ziehen oder mit Strg+V einfügen.
4. Den Ausschnitt festlegen: Vorschau mit der Maus ziehen, mit dem Mausrad zoomen. Für ein festes
   Format wie 100 × 100 mm „Seitenverhältnis halten“ abschalten und Breite und Höhe eintragen.
5. Breite und Düse wählen. Für LED-Hintergrundplatten aus 48 × 145 mm großen Streifen gibt es
   unter „Format“ fertige Maße (2, 3 oder 4 Platten).
6. Deine Filamente aus der Liste wählen oder Farbe und TD-Wert selbst eintragen. TD-Werte stehen
   zum Beispiel in HueForge. Wer mag, klickt danach unter „Schichten“ auf „Beste Einstellungen
   finden“: Das Tool rechnet 30 Varianten für dein Bild durch und übernimmt die beste. Ob dir
   dünn, farbtreu oder ein Mittelweg wichtiger ist, stellst du darüber ein.
7. Auf **3MF herunterladen** klicken und die Datei im Slicer öffnen.

Im Slicer lädt die 3MF als ein Objekt mit einem Teil pro Filament. Die Teile sind schon den
Filament-Slots 1, 2, 3 … zugeordnet. Welche Farbe in welchen Slot gehört, zeigt das Tool nach dem
Export an. Stell 0,1 mm Schichthöhe, 0,2 mm erste Schicht und 100 % Füllung ein und druck das
Teil flach auf dem Bett.

Geprüft ist das Laden in OrcaSlicer. Creality Print hat die Datei ebenfalls mit allen vier Farben
geslict. Andere Slicer habe ich nicht ausprobiert. Für die gibt es im Profi-Modus (Schalter oben
in der Seitenleiste) einzelne STL-Dateien.

Die Vorschau zeigt, was das Rechenmodell erwartet. An einem echten Druck abgeglichen ist sie noch
nicht, also mach zuerst einen kleinen Probedruck.

## TD-Wert selbst messen

Steht für dein Filament nirgends ein TD-Wert, druckst du die TD-Treppe. Du findest sie im
Abschnitt „Filamente“ unter „TD-Wert nicht bekannt?“. Das ist eine Stufenplatte, auf der jede Stufe
so dick ist wie die Zahl, die auf ihr steht. Von 0,2 bis 10 mm in 0,1-mm-Schritten sind das 99
Stufen und etwa 38 g PLA. Bereich und Schrittweite kannst du verkleinern, wenn du schon ungefähr
weißt, wo der Wert liegt.

Druck sie in dem Filament, das du messen willst, mit 0,1 mm Schichthöhe, 0,2 mm erster Schicht und
100 % Füllung. Dann vor eine Lampe halten: Die dünnste Stufe, durch die kein Licht mehr kommt, ist
der TD-Wert.

## Filamente

Die Liste im Tool kommt aus `data/filaments.js`. Bisher stehen dort die CMYK-Sets von eSUN, SUNLU,
Snapmaker, Bavaria Filaments und Bambu Lab. Im Tool selbst lässt sich nichts speichern. Ein weiteres Filament kommt per Pull
Request dazu; wie das geht, steht in [CONTRIBUTING.md](CONTRIBUTING.md).

## Lizenz

CrydLitho steht unter der [PolyForm Noncommercial License 1.0.0](LICENSE.md). Du darfst es privat
und für andere nicht kommerzielle Zwecke nutzen, verändern und weitergeben. Kommerzielle Nutzung
ist nicht erlaubt.

Required Notice: Copyright 2026 Fragmon (https://github.com/Fragmon/CMYK-Litho-Generator)
