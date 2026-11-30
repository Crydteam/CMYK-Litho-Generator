# CrydLitho

CrydLitho macht aus einem Foto ein farbiges Lithophan für Mehrfarbdrucker. Es läuft als einzelne
HTML-Seite im Browser, ohne Installation und ohne Server; dein Bild verlässt den Rechner nicht.

Anders als die meisten CMYK-Lithophan-Generatoren arbeitet es nicht mit festen Filament-Paletten.
Du trägst Farbe und TD-Wert (Transmission Distance) deiner eigenen Filamente ein, und daraus wird
berechnet, wie viele Schichten jeder Farbe an welcher Stelle liegen.

## So benutzt du es

Du brauchst einen aktuellen Browser (geprüft mit Chrome) und einen Mehrfarbdrucker mit Slicer.

1. Auf der GitHub-Seite oben auf **Code → Download ZIP** klicken und die ZIP-Datei entpacken.
2. Im entpackten Ordner `index.html` doppelklicken. Das Tool öffnet sich im Browser.
3. Ein Foto ins Fenster ziehen oder mit Strg+V einfügen.
4. Den Ausschnitt festlegen: Vorschau mit der Maus ziehen, mit dem Mausrad zoomen. Für ein festes
   Format wie 100 × 100 mm „Seitenverhältnis halten“ abschalten und Breite und Höhe eintragen.
5. Farbe und TD-Wert deiner Filamente eintragen. TD-Werte stehen zum Beispiel in HueForge.
6. Breite, Düse und Farbaufbau wählen.
7. Auf **3MF herunterladen** klicken und die Datei im Slicer öffnen.

Im Slicer lädt die 3MF als ein Objekt mit einem Teil pro Filament. Die Teile sind schon den
Filament-Slots 1, 2, 3 … zugeordnet. Welche Farbe in welchen Slot gehört, zeigt das Tool nach dem
Export an. Stell 0,1 mm Schichthöhe und 100 % Füllung ein und druck das Teil flach auf dem Bett.

Geprüft ist das Laden in OrcaSlicer. Creality Print hat die Datei ebenfalls mit allen vier Farben
geslict. Andere Slicer sind nicht ausprobiert; für die gibt es im Profi-Modus zusätzlich einzelne
STL-Dateien.

Mach zuerst einen kleinen Probedruck. Die Farbvorhersage ist noch an keinem echten Druck
kalibriert (mehr dazu unter „Farbmodell“).

## Was das Tool selbst entscheidet

Im normalen Modus siehst du nur Bild, Filamente, Größe und Export. Schichthöhe (0,1 mm), Größe der
Farbzellen (doppelter Düsendurchmesser) und Reliefdicke legt das Tool fest. Das Relief wird nur so
dick, wie es für einen Helligkeitsumfang von etwa 1 : 8 nötig ist, mindestens aber 1,4 mm, weil
jede Schicht eine Helligkeitsstufe ist und das Bild darunter stufig wird.

Unter der Vorschau steht, was dabei herauskommt: Maße, Dicke, Schichtzahl und die geschätzte Zahl
der Filamentwechsel. Der Schalter „Profi-Modus“ oben rechts blendet alle Einstellungen ein. Die
Felder starten mit den automatisch gewählten Werten.

## Wie der Druck aufgebaut ist

Von unten nach oben liegen eine dünne Basis, die Farbzone und das Relief.

Basis und Relief bestehen aus dem Träger. Das ist das lichtdurchlässigste Key-Filament, das du
angehakt hast, normalerweise Weiß. Das Relief macht die Helligkeit, wie bei einem klassischen
Lithophan: dick ist dunkel. Es wird fein aufgelöst (0,25 mm). Die Farbe sitzt darunter in gröberen
Zellen.

Für die Farbzone gibt es zwei Varianten, wählbar unter „Farbaufbau“.

Bei der gemeinsamen Farbzone teilen sich alle Farben fünf Schichten. In jeder Zelle liegen sie
direkt übereinander, zusammen höchstens fünf Schichten hoch, der Rest ist Träger. Das ergibt mit
den Startwerten 24 Schichten und 0,9 bis 2,5 mm Dicke. Dafür stecken in einer Schicht bis zu vier
oder fünf Filamente, was vor allem zu Toolchangern passt.

Bei getrennten Farbbändern bekommt jedes Filament eigene fünf Schichten. Dann sind es höchstens
zwei Filamente pro Schicht, aber 32 Schichten. Weniger Filamentwechsel sind das nicht: Mit den
Startwerten kommen beide Varianten auf rund 15.

Die angezeigte Wechselzahl ist eine Untergrenze (pro Schicht der Farbzone: Zahl der Filamente
minus eins). Je nach Reihenfolge braucht der Slicer ein paar mehr.

Grau und Schwarz kannst du als zusätzliche Key-Filamente anhaken. Sie landen mit in der Farbzone
und dunkeln ab, ohne dass das Relief dicker werden muss.

## Farbmodell

Pro Farbkanal rechnet das Tool nach Lambert-Beer:

`T(d) = (tau · c^k)^(d / TD)`

`d` ist die Dicke, `TD` die Transmission Distance des Filaments, `c` seine Farbe (linear, hellster
Kanal = 1). `tau` ist der Anteil Licht, der bei einer Dicke von genau TD noch durchkommt (Standard
1 %), `k` die Farbkraft (Standard 3).

Für jede Farbzelle werden alle erlaubten Schichtkombinationen durchgerechnet. Gewählt wird die mit
dem kleinsten Farbabstand zum Bild, gemessen in Oklab. Gedithert wird im Standard nicht, die Farben
bilden ruhige Flächen. Das Relief gleicht aus, wie stark die Farbzone darunter abdunkelt, aber nur
großflächig über etwa 2 mm gemittelt. Würde es jede Zelle einzeln ausgleichen, sähe man das
Zellraster als Stufen in der Oberfläche.

`tau` und `k` habe ich geschätzt, nicht gemessen, und die voreingestellten TD-Werte sind nur
Startwerte. Wenn die Farben stimmen sollen: eigene TD-Werte eintragen, klein probedrucken und im
Profi-Modus unter „Erweitert“ an `tau` und Farbkraft drehen, bis die Vorschau zum Druck passt. Wie
gut das am Ende trifft, weiß ich noch nicht.

## Für Entwickler

Kein Build, keine Abhängigkeiten. Der Code liegt in `js/`: Farbmodell, Solver, Netz-Erzeugung,
3MF- und ZIP-Schreiber und die Oberfläche.

```
node tests/run.js
```

prüft die Farbzuordnung und dass alle erzeugten Netze geschlossen sind.
`node tests/make3mf.js ziel.3mf` schreibt eine kleine Test-3MF ohne Browser, und
`node tools/serve.js` startet einen lokalen Server auf http://localhost:8137, falls du die Seite
nicht direkt aus der Datei öffnen willst.
