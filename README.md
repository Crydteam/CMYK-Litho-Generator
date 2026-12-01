# CrydLitho

CrydLitho macht aus einem Foto ein farbiges Lithophan für Mehrfarbdrucker: eine flache Platte aus
weißem, cyanfarbenem, magentafarbenem und gelbem Filament, die ihr Bild zeigt, sobald Licht von
hinten durchscheint. Das Tool läuft als einzelne HTML-Seite im Browser, ohne Installation und ohne
Server; dein Bild verlässt den Rechner nicht.

![CrydLitho mit dem eingebauten Testbild: links die Einstellungen, rechts die durchleuchtete Vorschau, darunter Maße, Schichtzahl und der Querschnitt durch den Druck](docs/crydlitho.jpg)

Die Vorschau zeigt, was das Rechenmodell erwartet. An einem echten Druck abgeglichen ist sie noch
nicht, also mach zuerst einen kleinen Probedruck.

## Was du brauchst

- Einen aktuellen Browser (geprüft mit Chrome).
- Einen Mehrfarbdrucker mit vier Filamenten: Weiß, Cyan, Magenta und Gelb. Grau oder Schwarz
  kannst du zusätzlich nehmen, wenn das Bild dunkler werden soll.
- Einen Slicer. Geprüft ist das Laden in OrcaSlicer. Creality Print hat die Datei ebenfalls mit
  allen vier Farben geslict. Andere Slicer habe ich nicht ausprobiert; für die gibt es im
  Profi-Modus einzelne STL-Dateien.
- Den TD-Wert deiner Filamente. Für einige CMYK-Sets ist er schon hinterlegt (siehe
  [Filamente](#filamente)), sonst misst du ihn mit der [TD-Treppe](#td-wert-selbst-messen).

## So benutzt du es

1. Auf der GitHub-Seite oben auf **Code → Download ZIP** klicken und die ZIP-Datei entpacken.
2. Im entpackten Ordner `index.html` doppelklicken. Das Tool öffnet sich im Browser.
3. **Bild:** Ein Foto ins Fenster ziehen oder mit Strg+V einfügen. Den Ausschnitt legst du in der
   Vorschau fest: mit der Maus ziehen, mit dem Mausrad zoomen.
4. **Größe:** Breite und Düse wählen. Für ein festes Format wie 100 × 100 mm „Seitenverhältnis
   halten“ abschalten und Breite und Höhe eintragen. Für LED-Hintergrundplatten aus 48 × 145 mm
   großen Streifen gibt es unter „Format“ fertige Maße (2, 3 oder 4 Platten).
5. **Filamente:** Dein Set aus der Liste wählen oder Farbe und TD-Wert selbst eintragen.
6. **Schichten:** Wer mag, klickt auf „Beste Einstellungen finden“. Das Tool rechnet rund 100
   Varianten für dein Bild durch und übernimmt die beste. Unter „Suche“ gibt es dafür auch eine
   schnelle Fassung mit rund 30 Varianten in gröberen Schritten. Ob dir
   dünn, farbtreu oder ein Mittelweg wichtiger ist, stellst du darüber ein. Die Vorschläge für die
   beiden anderen Ziele stehen danach unter dem Knopf und lassen sich mit einem Klick übernehmen.
7. **Export:** Auf **3MF herunterladen** klicken und die Datei im Slicer öffnen.

Mit den Startwerten ist das 100 mm breite Testbild 2,6 mm dick und hat 25 Schichten.

## Im Slicer

Die 3MF lädt als ein Objekt mit einem Teil pro Filament. Die Teile sind schon den Filament-Slots
1, 2, 3 … zugeordnet. Welche Farbe in welchen Slot gehört, zeigt das Tool nach dem Export an.

Stell die Werte ein, die unter der Vorschau bei „Im Slicer einstellen“ stehen. Mit den Startwerten
sind das 0,1 mm Schichthöhe, 0,2 mm erste Schicht und 100 % Füllung. Druck das Teil flach auf dem
Bett.

## Farben ohne Licht verdecken

Scheinen bei deinem Druck die Farben auch ohne Licht durch, schalte unter „Schichten“ die Option
„Farben ohne Licht verdecken“ ein. Sie legt eine zusätzliche Schicht aus dem Träger-Filament
zwischen Farbzone und Betrachter (Startwert 0,6 mm, im Profi-Modus einstellbar). Durchleuchtet
bleiben Farben und Helligkeitsumfang gleich, das ganze Bild wird aber dunkler; wie viel, steht
unter der Vorschau. Wie dick die Schicht für dein Filament sein muss, zeigt nur ein Probedruck.

## Profi-Modus

Der Schalter oben in der Seitenleiste blendet alle Einstellungen ein: Helligkeit, Kontrast und
Sättigung des Bilds, Rahmen, Schichthöhen, Relief und den Export als einzelne STL-Dateien. Zwei
Optionen machen Farbverläufe weicher:

- **Feine Farbzone** druckt nur die Farbschichten mit halber Schichthöhe, das Relief bleibt normal.
  Jede Farbstufe wird halb so groß, dafür verdoppeln sich die Filamentwechsel in der Farbzone. Der
  Slicer braucht dafür einen Höhenbereich mit der halben Schichthöhe. Die 3MF gibt ihn für
  OrcaSlicer und Bambu Studio mit; ob der Slicer ihn übernimmt, ist noch nicht an einem Druck
  geprüft. Die Werte stehen unter der Vorschau, damit du ihn notfalls von Hand anlegen kannst.
  Viele Profile für 0,4er Düsen erlauben nicht weniger als 0,08 mm Schichthöhe.
- **Farb-Dithering** mischt Zwischentöne, indem benachbarte Farbzellen abwechseln. Das kostet
  keine zusätzlichen Schichten, die Oberfläche wird aber etwas unruhiger.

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
Snapmaker, Bavaria Filaments und Bambu Lab. TD-Werte für andere Filamente findest du zum Beispiel
in HueForge. Im Tool selbst lässt sich nichts speichern. Ein weiteres Filament kommt per Pull
Request dazu; wie das geht, steht in [CONTRIBUTING.md](CONTRIBUTING.md).

## Lizenz

CrydLitho steht unter der [PolyForm Noncommercial License 1.0.0](LICENSE.md). Du darfst es privat
und für andere nicht kommerzielle Zwecke nutzen, verändern und weitergeben. Kommerzielle Nutzung
ist nicht erlaubt.

Required Notice: Copyright 2026 Fragmon (https://github.com/Fragmon/CMYK-Litho-Generator)
