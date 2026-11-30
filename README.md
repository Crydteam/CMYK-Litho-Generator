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
5. Deine Filamente aus der Liste wählen oder Farbe und TD-Wert selbst eintragen. TD-Werte stehen
   zum Beispiel in HueForge.
6. Breite und Düse wählen. Ein Klick auf „Beste Einstellungen für dieses Bild finden“ probiert
   30 Varianten durch und übernimmt die beste für das gewählte Ziel (ausgewogen, dünn oder
   farbtreu).
7. Auf **3MF herunterladen** klicken und die Datei im Slicer öffnen.

Im Slicer lädt die 3MF als ein Objekt mit einem Teil pro Filament. Die Teile sind schon den
Filament-Slots 1, 2, 3 … zugeordnet. Welche Farbe in welchen Slot gehört, zeigt das Tool nach dem
Export an. Stell 0,1 mm Schichthöhe und 100 % Füllung ein und druck das Teil flach auf dem Bett.

Geprüft ist das Laden in OrcaSlicer. Creality Print hat die Datei ebenfalls mit allen vier Farben
geslict. Andere Slicer sind nicht ausprobiert; für die gibt es im Profi-Modus (Schalter oben in der Seitenleiste) zusätzlich einzelne
STL-Dateien.

Die Farbvorhersage ist noch an keinem echten Druck kalibriert. Mach zuerst einen kleinen
Probedruck.

## TD-Wert selbst messen

Kennst du den TD-Wert eines Filaments nicht, kannst du ihn mit der TD-Treppe messen. Du findest
sie im Abschnitt „Filamente“ unter „TD-Wert nicht bekannt?“. Das ist eine Stufenplatte, bei der
jede Stufe so dick ist wie die Zahl, die auf ihr steht. Bereich und Schrittweite trägst du selbst
ein, zwischen 0,2 und 10 mm; der Standard ist der ganze Bereich in 0,1-mm-Schritten.

Druck sie in dem Filament, das du messen willst, mit 0,1 mm Schichthöhe, 0,2 mm erster Schicht und
100 % Füllung. Dann vor eine Lampe halten: Die dünnste Stufe, durch die kein Licht mehr kommt, ist
der TD-Wert.

## Filamente

Die Filament-Liste im Tool kommt aus `data/filaments.js`. Im Tool selbst lässt sich nichts
speichern. Wenn du ein Filament getestet hast, kannst du es per Pull Request ergänzen; wie das
geht, steht in [CONTRIBUTING.md](CONTRIBUTING.md).

## Lizenz

CrydLitho steht unter der [PolyForm Noncommercial License 1.0.0](LICENSE.md). Du darfst es privat
und für andere nicht kommerzielle Zwecke nutzen, verändern und weitergeben. Kommerzielle Nutzung
ist nicht erlaubt.

Required Notice: Copyright 2026 Fragmon (https://github.com/Fragmon/CMYK-Litho-Generator)
