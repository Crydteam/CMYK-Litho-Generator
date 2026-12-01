/* CrydLitho – interface languages (English and German).
 *
 * Every text has a key with both wordings: [English, German]. In index.html the elements carry the key:
 *   data-i18n="key"          text of the element
 *   data-i18n-html="key"     content with markup (hint texts)
 *   data-i18n-aria="key"     aria-label; "pattern:key" inserts the translation of key as {x} into pattern
 *   data-i18n-title / -label title or label (optgroup)
 * app.js fetches its messages with CL.t(key, { placeholders }).
 * The start language is English; the choice is remembered in the browser.
 */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});
  const STORE = 'crydlitho.lang';

  const T = {
    'title': ['CrydLitho – CMYK lithophane generator', 'CrydLitho – CMYK-Lithophan-Generator'],
    'lang.aria': ['Language', 'Sprache'],
    'mode.title': ['Pro mode shows every setting', 'Im Profi-Modus sind alle Einstellungen sichtbar'],
    'mode.simple': ['Beginner', 'Anfänger'],
    'mode.pro': ['Pro', 'Profi'],
    'mode.aria': ['Pro mode', 'Profi-Modus'],
    'explain': ['Explanation: {x}', 'Erklärung: {x}'],
    'reset.x': ['Reset {x}', '{x} zurücksetzen'],
    'reset.title': ['Reset', 'Zurücksetzen'],
    'pct': ['%', ' %'],
    'and': ['and', 'und'],

    // 1 Image
    'sec.image': ['Image', 'Bild'],
    'h.image': ['Drag an image in, click, or paste with Ctrl+V. You set the crop in the preview: drag with the mouse, zoom with the mouse wheel.',
      'Bild hineinziehen, anklicken oder mit Strg+V einfügen. Den Ausschnitt legst du in der Vorschau fest: mit der Maus ziehen, mit dem Mausrad zoomen.'],
    'drop.strong': ['Drop an image here', 'Bild hierher ziehen'],
    'drop.rest': [' or click', ' oder klicken'],
    'file.demo': ['Current: test image', 'Aktuell: Testbild'],
    'file.cur': ['Current: {name}', 'Aktuell: {name}'],
    'file.err': ['This image could not be read.', 'Dieses Bild konnte nicht gelesen werden.'],
    'lab.zoom': ['Zoom', 'Zoom'],
    'lab.rot': ['Rotate', 'Drehen'],
    'fit': ['Show whole image', 'Ganzes Bild zeigen'],
    'lab.mirror': ['Mirror', 'Spiegeln'],
    'h.mirror': ['Turn on if the smooth underside will face the viewer.', 'Einschalten, wenn später die glatte Unterseite zum Betrachter zeigt.'],
    'lab.ev': ['Brightness', 'Helligkeit'],
    'lab.contrast': ['Contrast', 'Kontrast'],
    'lab.sat': ['Saturation', 'Sättigung'],

    // 2 Size
    'sec.size': ['Size', 'Größe'],
    'lab.format': ['Format', 'Format'],
    'fmt.free': ['Free', 'Frei'],
    'fmt.group': ['LED panels 48 × 145 mm', 'LED-Platten 48 × 145 mm'],
    'fmt.2l': ['145 × 96 mm (2 landscape)', '145 × 96 mm (2 quer)'],
    'fmt.2p': ['96 × 145 mm (2 portrait)', '96 × 145 mm (2 hoch)'],
    'fmt.3': ['144 × 145 mm (3 panels)', '144 × 145 mm (3 Platten)'],
    'fmt.4l': ['192 × 145 mm (4 landscape)', '192 × 145 mm (4 quer)'],
    'fmt.4p': ['145 × 192 mm (4 portrait)', '145 × 192 mm (4 hoch)'],
    'h.format': ['Fixed sizes for LED backlight panels that plug together from 48 × 145 mm strips: 2 panels give 3:2, 3 panels 1:1, 4 panels 4:3. The sizes are those of the lit area and apply to the whole part including the frame. The image is cropped to the format; you move the crop in the preview. If your frame needs a different outer size, enter width and height by hand.',
      'Feste Maße für LED-Hintergrundplatten, die aus Streifen von 48 × 145 mm zusammengesteckt werden: 2 Platten ergeben 3:2, 3 Platten 1:1, 4 Platten 4:3. Die Maße sind die der leuchtenden Fläche und gelten für das ganze Teil samt Rand. Das Bild wird auf das Format zugeschnitten; den Ausschnitt verschiebst du in der Vorschau. Braucht dein Rahmen ein anderes Außenmaß, trag Breite und Höhe von Hand ein.'],
    'lab.width': ['Width', 'Breite'],
    'lab.height': ['Height', 'Höhe'],
    'lab.lock': ['Keep aspect ratio', 'Seitenverhältnis halten'],
    'lab.lock.short': ['Aspect ratio', 'Seitenverhältnis'],
    'h.lock': ['When off, width and height can be entered freely; the image is then cropped to fit.', 'Ausgeschaltet lassen sich Breite und Höhe frei eintragen; das Bild wird dann passend zugeschnitten.'],
    'lab.nozzle': ['Nozzle', 'Düse'],
    'h.nozzle': ['The nozzle sets the size of the color cells (twice the nozzle diameter). In beginner mode the tool chooses layers, relief and color cells itself; the values are shown below the preview.',
      'Die Düse bestimmt die Größe der Farbzellen (doppelter Düsendurchmesser). Im Anfänger-Modus legt das Tool Schichten, Relief und Farbzellen selbst fest; die Werte stehen unter der Vorschau.'],
    'lab.frame': ['Frame', 'Rahmen'],
    'lab.res': ['Relief resolution', 'Auflösung Relief'],
    'lab.cell': ['Color cell', 'Farbzelle'],
    'h.cell': ['Edge length of a color cell. Two to three times the line width prints well. Brightness is resolved more finely than color.',
      'Kantenlänge einer Farbzelle. Das Zwei- bis Dreifache der Linienbreite druckt sich gut. Die Helligkeit wird feiner aufgelöst als die Farbe.'],

    // 3 Filaments
    'sec.fil': ['Filaments', 'Filamente'],
    'h.fil': ['Pick a filament from the list or enter your own color and TD (transmission distance, in mm). The color mix is calculated from these. The list comes from <code>data/filaments.js</code>; please add new filaments by pull request.',
      'Filament aus der Liste wählen oder eigene Farbe und TD (Transmission Distance, in mm) eintragen. Daraus wird die Farbmischung berechnet. Die Liste kommt aus <code>data/filaments.js</code>; neue Filamente bitte per Pull Request ergänzen.'],
    'lab.kit': ['Filament set', 'Filament-Set'],
    'h.kit': ['A set applies all of its colors at once. You can still swap individual filaments below.', 'Ein Set übernimmt alle seine Farben auf einmal. Einzelne Filamente lassen sich darunter trotzdem austauschen.'],
    'kit.custom': ['Chosen individually', 'Einzeln gewählt'],
    'kit.generic': ['Generic (starting values)', 'Generisch (Startwerte)'],
    'generic': ['Generic', 'Generisch'],
    'custom.values': ['Custom values', 'Eigene Werte'],
    'lab.keys': ['Key filaments', 'Key-Filamente'],
    'h.key': ['Key filaments make the brightness. Tick at least one. The most translucent one (largest TD) becomes the carrier: it forms the base, the filling and the relief. Each further one darkens within the color zone, so the relief can stay thinner.',
      'Key-Filamente machen die Helligkeit. Mindestens eins anhaken. Das lichtdurchlässigste (größter TD) wird der Träger: Es bildet Basis, Füllung und Relief. Jedes weitere dunkelt in der Farbzone ab, sodass das Relief dünner bleiben kann.'],
    'head.fil': ['Filament', 'Filament'],
    'head.td': ['TD mm', 'TD mm'],
    'use.x': ['Use {x}', '{x} verwenden'],
    'color.x': ['Color {x}', 'Farbe {x}'],
    'filament.x': ['Filament {x}', 'Filament {x}'],
    'td.x': ['TD {x}', 'TD {x}'],
    'name3mf.x': ['Name of {x} in the 3MF', 'Name {x} in der 3MF'],
    'fil.white': ['White', 'Weiß'],
    'fil.grey': ['Gray', 'Grau'],
    'fil.black': ['Black', 'Schwarz'],
    'fil.cyan': ['Cyan', 'Cyan'],
    'fil.magenta': ['Magenta', 'Magenta'],
    'fil.yellow': ['Yellow', 'Gelb'],
    'lab.colors': ['Colors', 'Farben'],
    'key.none': ['No key selected, white is used. ', 'Kein Key gewählt, es wird Weiß verwendet. '],
    'key.carrier': ['Carrier: {name}', 'Träger: {name}'],
    'key.more': [' · also darkens: {names}', ' · dunkelt zusätzlich ab: {names}'],
    'td.unknown': ['TD value unknown?', 'TD-Wert nicht bekannt?'],
    'td.print': ['Print TD stairs', 'TD-Treppe drucken'],
    'td.name': ['TD stairs', 'TD-Treppe'],
    'h.td': ['A stepped plate for reading off the TD value: every step is as thick as the number printed on it (in mm). Print it in the filament you want to measure and light it from behind. The thinnest step that lets no more light through is the TD value. Because of the first layer, 0.2 mm is the thinnest step and 10 mm the thickest.',
      'Stufenplatte zum Ablesen des TD-Werts: Jede Stufe ist so dick wie die Zahl, die auf ihr steht (in mm). In dem Filament drucken, das du messen willst, und von hinten beleuchten. Die dünnste Stufe, durch die kein Licht mehr kommt, ist der TD-Wert. Wegen der ersten Schicht ist 0,2 mm die dünnste Stufe, 10 mm die dickste.'],
    'td.from': ['From', 'Von'],
    'td.to': ['To', 'Bis'],
    'td.step': ['Step', 'Schritt'],
    'td.from.aria': ['TD stairs from, mm', 'TD-Treppe von, mm'],
    'td.to.aria': ['TD stairs to, mm', 'TD-Treppe bis, mm'],
    'td.step.aria': ['TD stairs step size, mm', 'TD-Treppe Schrittweite, mm'],
    'td.download': ['Download TD stairs (3MF)', 'TD-Treppe herunterladen (3MF)'],
    'td.printline': ['<strong>Print:</strong> layer height 0.1 mm, first layer 0.2 mm, 100% infill.', '<strong>Druck:</strong> Schichthöhe 0,1 mm, erste Schicht 0,2 mm, 100 % Füllung.'],
    'td.summary': ['{n} steps from {a} to {b} mm, {w} × {h} mm, up to {t} mm high, about {g} g PLA.', '{n} Stufen von {a} bis {b} mm, {w} × {h} mm, bis {t} mm hoch, etwa {g} g PLA.'],
    'td.info': ['{n} steps from {a} to {b} mm, {w} × {h} mm, about {g} g PLA.', '{n} Stufen von {a} bis {b} mm, {w} × {h} mm, etwa {g} g PLA.'],
    'td.limit': [' Limited to {n} steps. Increase the step or narrow the range.', ' Auf {n} Stufen begrenzt. Schritt vergrößern oder Bereich verkleinern.'],
    'td.stem': ['crydlitho_td_stairs', 'crydlitho_td_treppe'],
    'adv': ['Advanced', 'Erweitert'],
    'lab.tau': ['Residual transmission', 'Resttransmission'],
    'h.tau': ['How much brightness still gets through at a thickness of exactly TD. A smaller value makes all filaments act denser.', 'Wie viel Helligkeit bei einer Dicke von genau TD noch durchkommt. Mit einem kleineren Wert wirken alle Filamente dichter.'],
    'lab.power': ['Color strength', 'Farbkraft'],
    'h.power': ['A higher value lets a filament’s own color come through more clearly and saturates it after fewer layers. This can only be matched with a test print next to the preview.',
      'Mit einem höheren Wert kommt die eigene Farbe eines Filaments klarer durch und ist nach weniger Schichten gesättigt. Abgleichen lässt sich das nur mit einem Probedruck neben der Vorschau.'],

    // 4 Layers
    'sec.layers': ['Layers', 'Schichten'],
    'layers.simple': ['In beginner mode the tool chooses layers and relief itself. The optimization fits both to your image.', 'Schichten und Relief legt das Tool im Anfänger-Modus selbst fest. Die Optimierung passt beides an dein Bild an.'],
    'lab.coverOn': ['Hide colors without light', 'Farben ohne Licht verdecken'],
    'h.cover': ['Adds an extra layer of the carrier filament between the color zone and the viewer, so the colors do not show through without light. Backlit, colors and brightness range stay the same. The whole image gets darker, though, because the light has to pass through more material; how much is shown below the preview. You make up for that with a brighter lamp. How thick the layer has to be depends on the filament and has not been checked on a print. It sits on the side facing the viewer: normally the relief side, with “Mirror” the smooth underside.',
      'Legt eine zusätzliche Schicht aus dem Träger-Filament zwischen Farbzone und Betrachter, damit die Farben ohne Licht nicht durchscheinen. Durchleuchtet bleiben Farben und Helligkeitsumfang gleich. Das ganze Bild wird aber dunkler, weil das Licht durch mehr Material muss; wie viel, steht unter der Vorschau. Das gleichst du mit einer helleren Lampe aus. Wie dick die Schicht sein muss, hängt vom Filament ab und ist nicht an einem Druck geprüft. Sie liegt auf der Seite, die zum Betrachter zeigt: normalerweise die Reliefseite, mit „Spiegeln“ die glatte Unterseite.'],
    'lab.cover': ['Cover layer', 'Deckschicht'],
    'lab.layer': ['Layer height', 'Schichthöhe'],
    'lab.first': ['First layer', 'Erste Schicht'],
    'lab.base': ['Base', 'Basis'],
    'unit.layers': ['layers', 'Schichten'],
    'lab.zone': ['Color zone', 'Farbzone'],
    'h.zone': ['All colors share this many layers. More layers allow stronger colors but cost thickness and filament changes.', 'So viele Schichten teilen sich alle Farben. Mehr Schichten erlauben kräftigere Farben, kosten aber Dicke und Filamentwechsel.'],
    'lab.tmin': ['Relief min.', 'Relief min.'],
    'lab.tmax': ['Relief max.', 'Relief max.'],
    'h.tmax': ['Thickest point of the relief above the color zone. Every layer is one brightness step, so more thickness gives a darker black and finer gradation.',
      'Dickste Stelle des Reliefs über der Farbzone. Jede Schicht ist eine Helligkeitsstufe, mehr Dicke gibt also dunkleres Schwarz und feinere Abstufung.'],
    'lab.fine': ['Fine color zone', 'Feine Farbzone'],
    'h.fine': ['Prints the color zone at half the layer height; the relief keeps the normal one. Every color step is half as large, gradients get smoother. The number of color zone layers doubles in return, and so do the filament changes. In the slicer the color zone needs a height range with half the layer height: the 3MF carries it for OrcaSlicer and Bambu Studio, and the values are shown below the preview so you can check. Your printer must be able to print half the layer height; with a 0.4 nozzle many profiles allow no less than 0.08 mm.',
      'Druckt die Farbzone mit halber Schichthöhe, das Relief bleibt bei der normalen. Jede Farbstufe ist halb so groß, Verläufe werden weicher. Die Schichtzahl der Farbzone verdoppelt sich dafür, und mit ihr die Filamentwechsel. Im Slicer braucht die Farbzone einen Höhenbereich mit der halben Schichthöhe: Die 3MF gibt ihn für OrcaSlicer und Bambu Studio mit, die Werte stehen zur Kontrolle unter der Vorschau. Dein Drucker muss die halbe Schichthöhe können; bei einer 0,4er Düse erlauben viele Profile nicht weniger als 0,08 mm.'],
    'lab.dither': ['Color dithering', 'Farb-Dithering'],
    'h.dither': ['Mixes in-between tones by alternating neighboring cells. Colors grade more finely, the surface gets less even in return.', 'Mischt Zwischentöne, indem benachbarte Zellen abwechseln. Die Farben stufen feiner ab, die Oberfläche wird dafür unruhiger.'],
    'opt.head': ['Optimize automatically', 'Automatisch optimieren'],
    'h.opt': ['Calculates many variants for this image (color zone layers and relief thickness) and applies the best one for the chosen goal. “Thorough” checks about 100 variants in fine steps; “Quick” checks about 30 in coarser steps and finishes in a quarter of the time, but can narrowly miss the best setting. A second click on the button cancels. Rated are the color error against the image at a brightness range of 1 : 12, the thickness and the filament changes. Afterwards the suggestions for the two other goals are listed below the button, one click applies them. If several key filaments are ticked, the optimization also checks whether the image would improve with fewer of them and suggests that. A new image or different filaments reset the result.<span class="pro-only"> In pro mode the optimization overwrites the fields “Color zone” and “Relief max.” directly above.</span>',
      'Rechnet für dieses Bild viele Varianten durch (Schichten der Farbzone und Reliefdicke) und übernimmt die beste für das gewählte Ziel. „Gründlich“ prüft rund 100 Varianten in feinen Schritten, „Schnell“ rund 30 in gröberen und ist in einem Viertel der Zeit fertig, kann die beste Einstellung aber knapp verfehlen. Ein zweiter Klick auf den Knopf bricht ab. Bewertet werden die Farbabweichung gegenüber dem Bild bei einem Helligkeitsumfang von 1 : 12, die Dicke und die Filamentwechsel. Danach stehen unter dem Knopf auch die Vorschläge für die beiden anderen Ziele, mit einem Klick zum Übernehmen. Sind mehrere Key-Filamente angehakt, prüft die Optimierung außerdem, ob das Bild mit weniger davon besser würde, und schlägt das dann vor. Bei einem neuen Bild oder anderen Filamenten wird das Ergebnis zurückgesetzt.<span class="pro-only"> Im Profi-Modus überschreibt die Optimierung die Felder „Farbzone“ und „Relief max.“ direkt hierüber.</span>'],
    'lab.goal': ['Goal', 'Ziel'],
    'goal.0': ['Balanced', 'Ausgewogen'],
    'goal.1': ['As thin and fast as possible', 'Möglichst dünn und schnell'],
    'goal.2': ['As color-accurate as possible', 'Möglichst farbtreu'],
    'lab.search': ['Search', 'Suche'],
    'search.1': ['Thorough', 'Gründlich'],
    'search.0': ['Quick', 'Schnell'],
    'opt.run': ['Find best settings', 'Beste Einstellungen finden'],
    'opt.cancel': ['Cancel', 'Abbrechen'],
    'opt.reset': ['Image or filaments changed, the optimization has been reset.', 'Bild oder Filamente wurden geändert, die Optimierung ist zurückgesetzt.'],
    'opt.cancelled': ['Cancelled. The settings are unchanged.', 'Abgebrochen. Die Einstellungen sind unverändert.'],
    'opt.progress': ['Calculating variant {n} of {of}{cores} …', 'Rechne Variante {n} von {of}{cores} …'],
    'opt.cores': [' on {c} processor cores', ' auf {c} Prozessorkernen'],
    'opt.full': ['Checking the best variants at full resolution …', 'Prüfe die besten Varianten in voller Auflösung …'],
    'opt.best': ['The current settings are already the best for this goal: ', 'Die aktuellen Einstellungen sind für dieses Ziel schon die besten: '],
    'opt.took': ['Applied: ', 'Übernommen: '],
    'opt.prev': [' (before {e})', ' (vorher {e})'],
    'opt.tail': [', color error {e}{prev}. {n} variants calculated. The error is a value computed by the color model (smaller = closer to the image), not a measurement.',
      ', Farbabweichung {e}{prev}. {n} Varianten gerechnet. Die Abweichung ist ein Rechenwert des Farbmodells (kleiner = näher am Bild), kein Messwert.'],
    'opt.applied': ['Applied: {line}.', 'Übernommen: {line}.'],
    'opt.fail': ['Optimization failed: {msg}', 'Optimierung fehlgeschlagen: {msg}'],
    'opt.keys.progress': ['Checking key filaments (without {names}): variant {n} of {of} …', 'Prüfe Key-Filamente (ohne {names}): Variante {n} von {of} …'],
    'opt.keys.stopped': [' The key filament check was cancelled.', ' Die Prüfung der Key-Filamente wurde abgebrochen.'],
    'opt.keys.none': [' Key filaments checked: fewer of them do not improve this image.', ' Key-Filamente geprüft: Mit weniger davon wird dieses Bild nicht besser.'],
    'variant': ['{z} color zone layers, relief up to {r} mm · {t} mm thick · about {c} changes · 1 : {k}', '{z} Schichten Farbzone, Relief bis {r} mm · {t} mm dick · ca. {c} Wechsel · 1 : {k}'],
    'alt.twin': [' · same setting as “{goal}”', ' · gleiche Einstellung wie „{goal}“'],
    'alt.on': ['applied', 'übernommen'],
    'alt.apply': ['Apply', 'Übernehmen'],
    'alt.apply.aria': ['Apply {goal}', '{goal} übernehmen'],
    'key.better': ['Better without {names}', 'Besser ohne {names}'],
    'key.nums': ['{line} · color error {a} instead of {b}, {c} instead of {d} changes', '{line} · Farbabweichung {a} statt {b}, {c} statt {d} Wechsel'],
    'key.btn': ['Untick {names}', '{names} abwählen'],
    'key.btn.aria': ['Untick {names} and apply this setting', '{names} abwählen und diese Einstellung übernehmen'],
    'key.applied': ['Applied without {names}: {line}. Run the optimization again for the suggestions for the other goals.', 'Übernommen ohne {names}: {line}. Für die Vorschläge zu den anderen Zielen die Optimierung noch einmal starten.'],

    // 5 Export
    'sec.export': ['Export', 'Export'],
    'h.export': ['The 3MF loads in OrcaSlicer as one object with one part per filament. The parts are already assigned to the filament slots; the order is shown here after the export. In the slicer, set layer height and first layer as stated below the preview, with 100% infill.',
      'Die 3MF lädt in OrcaSlicer als ein Objekt mit einem Teil pro Filament. Die Teile sind schon den Filament-Slots zugeordnet; die Reihenfolge steht nach dem Export hier. Im Slicer Schichthöhe und erste Schicht so einstellen, wie unter der Vorschau angegeben, mit 100 % Füllung.'],
    'exp.3mf': ['Download 3MF', '3MF herunterladen'],
    'exp.zip': ['Separate STL files (.zip)', 'Einzelne STL-Dateien (.zip)'],
    'exp.mesh': ['Computing meshes …', 'Netze werden berechnet …'],
    'exp.pack': ['Packing 3MF …', '3MF wird gepackt …'],
    'exp.done.cal': ['Done. {sum} {tris} triangles.', 'Fertig. {sum} {tris} Dreiecke.'],
    'exp.done': ['Done. Filament slots: {slots}. {tris} triangles.', 'Fertig. Filament-Slots: {slots}. {tris} Dreiecke.'],
    'exp.fine': [' Fine color zone: check in the slicer that there is a height range from {a} to {b} mm with {h} mm layer height; add it by hand if not.',
      ' Feine Farbzone: Im Slicer prüfen, ob von {a} bis {b} mm ein Höhenbereich mit {h} mm Schichthöhe angelegt ist, sonst von Hand anlegen.'],
    'exp.skipped': [' Not needed for this image: {names}.', ' Für dieses Bild nicht benötigt: {names}.'],
    'exp.fail': ['Export failed: {msg}', 'Export fehlgeschlagen: {msg}'],
    'reset.all': ['Reset settings', 'Einstellungen zurücksetzen'],
    'pi.file': ['PRINT_INFO.txt', 'DRUCKINFO.txt'],
    'pi.title': ['CrydLitho – print info', 'CrydLitho – Druckinfo'],
    'pi.size': ['Size: {w} x {h} mm, thickness up to {t} mm', 'Größe: {w} x {h} mm, Dicke bis {t} mm'],
    'pi.layer': ['Layer height: {h} mm, first layer: {f} mm (set exactly this in the slicer)', 'Schichthöhe: {h} mm, erste Schicht: {f} mm (im Slicer genau so einstellen)'],
    'pi.fine': ['Fine color zone: add a height range from {a} to {b} mm with {h} mm layer height', 'Feine Farbzone: von {a} bis {b} mm Höhe einen Höhenbereich mit {h} mm Schichthöhe anlegen'],
    'pi.fill': ['Infill: 100%, print flat on the bed', 'Füllung: 100 %, flach auf dem Druckbett drucken'],
    'pi.changes': ['Filament changes: about {c} in {l} layers, up to {m} filaments per layer', 'Filamentwechsel: ca. {c} in {l} Schichten, bis zu {m} Filamente pro Schicht'],
    'pi.load': ['Load all STL files into the slicer together and import them as ONE object with several parts.', 'Alle STL-Dateien zusammen in den Slicer laden und als EIN Objekt mit mehreren Teilen importieren.'],
    'pi.assign': ['Assign each part its filament:', 'Jedem Teil sein Filament zuweisen:'],
    'pi.plan': ['Layer structure:', 'Schichtaufbau:'],
    'pi.layerline': ['  Layer {a}-{b}: {name} {what}', '  Schicht {a}-{b}: {name} {what}'],

    // Preview and the facts below it
    'views.aria': ['View', 'Ansicht'],
    'view.sim': ['Preview (backlit)', 'Vorschau (durchleuchtet)'],
    'view.orig': ['Original', 'Original'],
    'view.relief': ['Thickness', 'Dicke'],
    'canvas.aria': ['Preview of the lithophane. Drag with the mouse to move the crop, zoom with the mouse wheel.', 'Vorschau des Lithophans. Ausschnitt mit der Maus ziehen, mit dem Mausrad zoomen.'],
    'warn.res': ['Resolution limited to {r} mm/px to keep the files manageable.', 'Auflösung auf {r} mm/px begrenzt, damit die Dateien handhabbar bleiben.'],
    'plan.base': ['Base', 'Basis'],
    'plan.zone': ['+ {name} (color zone)', '+ {name} (Farbzone)'],
    'plan.relief': ['Relief', 'Relief'],
    'cut.aria': ['Cross-section through the middle of the image: base, color zone and relief', 'Querschnitt durch die Bildmitte: Basis, Farbzone und Relief'],
    'cut.label': ['Cross-section through the middle of the image, height exaggerated', 'Querschnitt durch die Bildmitte, Höhe überhöht'],
    'info.size': ['Size', 'Größe'],
    'info.size.v': ['{w} × {h} mm, up to {t} mm thick', '{w} × {h} mm, bis {t} mm dick'],
    'info.print': ['Print', 'Druck'],
    'info.print.v': ['{l} layers, about {c} filament changes', '{l} Schichten, etwa {c} Filamentwechsel'],
    'info.slicer': ['Set in the slicer', 'Im Slicer einstellen'],
    'info.slicer.v': ['Layer height {h} mm · first layer {f} mm · 100% infill', 'Schichthöhe {h} mm · erste Schicht {f} mm · 100 % Füllung'],
    'info.range': [' · height range {a} to {b} mm at {h} mm', ' · Höhenbereich {a} bis {b} mm mit {h} mm'],
    'info.fil': ['Filaments', 'Filamente'],
    'info.cover': ['Cover layer', 'Deckschicht'],
    'info.cover.v': ['{t} mm {name} toward the {side} · backlit, about {p}% of the brightness remains (calculated); colors and brightness range stay the same',
      '{t} mm {name} zur {side} · durchleuchtet noch etwa {p} % der Helligkeit (Rechenwert), Farben und Helligkeitsumfang bleiben gleich'],
    'side.relief': ['relief side', 'Reliefseite'],
    'side.base': ['smooth underside', 'glatten Unterseite'],
    'info.relief': ['Relief', 'Relief'],
    'info.relief.v': ['{a} to {b} mm, {x} × {y} points', '{a} bis {b} mm, {x} × {y} Punkte'],
    'info.cells': ['Color cells', 'Farbzellen'],
    'info.cells.v': ['{x} × {y} at {s} mm', '{x} × {y} à {s} mm'],
    'info.contrast': ['Brightness range', 'Helligkeitsumfang'],
    'info.changes': ['Changes', 'Wechsel'],
    'info.changes.v': ['in {l} layers, up to {m} filaments per layer', 'in {l} Schichten, bis zu {m} Filamente pro Schicht'],
    'info.plan': ['Layer structure', 'Schichtaufbau'],
    'warn.flat': ['The image will look flat: the brightest and the darkest spot differ only by a factor of {c}. Tick black or gray as an additional key filament<span class="pro-only"> or raise “Relief max.”</span>.',
      'Das Bild wird flau: Zwischen der hellsten und der dunkelsten Stelle liegt nur Faktor {c}. Schwarz oder Grau als zusätzliches Key-Filament anhaken<span class="pro-only"> oder „Relief max.“ erhöhen</span>.'],
    'warn.carrier': ['{name} lets very little light through as the carrier (TD {td} mm). Add a lighter key filament, ideally white.',
      '{name} lässt als Träger sehr wenig Licht durch (TD {td} mm). Nimm ein helleres Key-Filament dazu, am besten Weiß.'],
  };

  CL.LANGS = ['en', 'de'];
  CL.LANG = 'en';
  try { const saved = root.localStorage && root.localStorage.getItem(STORE); if (CL.LANGS.indexOf(saved) >= 0) CL.LANG = saved; } catch (e) { /* no storage: English */ }

  /** Text for a key in the current (or the given) language; {name} is replaced from vars. */
  CL.t = function (key, vars, lang) {
    const e = T[key];
    if (!e) return key;
    let s = e[(lang || CL.LANG) === 'de' ? 1 : 0];
    if (vars) s = s.replace(/\{(\w+)\}/g, function (m, k) { return k in vars ? vars[k] : m; });
    return s;
  };
  /** Puts the decimal separator of the language into a number that was formatted with a dot. */
  CL.dec = function (s) { return CL.LANG === 'de' ? String(s).replace('.', ',') : String(s); };
  CL.locale = function () { return CL.LANG === 'de' ? 'de-DE' : 'en-US'; };

  /** Sets every marked element below el (default: the whole page) to the current language. */
  CL.applyI18n = function (el) {
    const doc = root.document, scope = el || doc;
    const tr = function (spec) {
      const i = spec.indexOf(':');
      return i < 0 ? CL.t(spec) : CL.t(spec.slice(0, i), { x: CL.t(spec.slice(i + 1)) });
    };
    scope.querySelectorAll('[data-i18n]').forEach(function (n) { n.textContent = tr(n.getAttribute('data-i18n')); });
    scope.querySelectorAll('[data-i18n-html]').forEach(function (n) { n.innerHTML = tr(n.getAttribute('data-i18n-html')); });
    scope.querySelectorAll('[data-i18n-aria]').forEach(function (n) { n.setAttribute('aria-label', tr(n.getAttribute('data-i18n-aria'))); });
    scope.querySelectorAll('[data-i18n-title]').forEach(function (n) { n.setAttribute('title', tr(n.getAttribute('data-i18n-title'))); });
    scope.querySelectorAll('[data-i18n-label]').forEach(function (n) { n.setAttribute('label', tr(n.getAttribute('data-i18n-label'))); });
    if (!el) { doc.documentElement.lang = CL.LANG; doc.title = CL.t('title'); }
  };
  CL.setLang = function (lang) {
    if (CL.LANGS.indexOf(lang) < 0) return;
    CL.LANG = lang;
    try { root.localStorage.setItem(STORE, lang); } catch (e) { /* does not matter */ }
    CL.applyI18n();
  };
  CL.I18N_KEYS = Object.keys(T);
  CL.I18N_TABLE = T;
})(typeof window !== 'undefined' ? window : globalThis);
