/* CrydLitho – Filament-Datenbank
 *
 * Neue Filamente kommen per Pull Request in diese Datei (siehe CONTRIBUTING.md).
 * Im Tool selbst lässt sich nichts speichern.
 *
 * Felder je Eintrag:
 *   id      eindeutig, nur Kleinbuchstaben, Ziffern und Bindestriche (z. B. "bambu-pla-basic-cyan")
 *   brand   Hersteller
 *   name    Produktname und Farbe, wie auf der Spule
 *   role    wofür das Filament im Tool auswählbar ist:
 *           "white", "grey", "black", "cyan", "magenta" oder "yellow"
 *   hex     Farbe als #rrggbb
 *   td      Transmission Distance in mm
 *   tested  true nur, wenn mit diesen Werten ein Lithophan gedruckt und mit der Vorschau verglichen wurde
 *   note    optional: Material, Messmethode, Drucker, Besonderheiten
 *   kit     optional: Schlüssel eines Sets aus CL.FILAMENT_KITS. Filamente mit demselben Schlüssel
 *           lassen sich im Tool mit einem Klick für alle Farben übernehmen.
 */
(function (root) {
  'use strict';
  const CL = (root.CL = root.CL || {});
  // Sets: Schlüssel -> Anzeigename
  CL.FILAMENT_KITS = {
    'generic': 'Generisch (Startwerte)',
    'esun-pla-plus-cmyk': 'eSUN PLA+ CMYK',
  };

  CL.FILAMENTS = [
    // Startwerte des Tools. Nicht gemessen und nicht gedruckt – nur damit das Tool ohne Eingabe läuft.
    { id: 'generic-white', brand: 'Generisch', name: 'Weiß', role: 'white', hex: '#ffffff', td: 4.0, tested: false, note: 'Startwert', kit: 'generic' },
    { id: 'generic-grey', brand: 'Generisch', name: 'Grau', role: 'grey', hex: '#8c8c8c', td: 2.0, tested: false, note: 'Startwert', kit: 'generic' },
    { id: 'generic-black', brand: 'Generisch', name: 'Schwarz', role: 'black', hex: '#000000', td: 0.6, tested: false, note: 'Startwert', kit: 'generic' },
    { id: 'generic-cyan', brand: 'Generisch', name: 'Cyan', role: 'cyan', hex: '#0086d6', td: 7.2, tested: false, note: 'Startwert', kit: 'generic' },
    { id: 'generic-magenta', brand: 'Generisch', name: 'Magenta', role: 'magenta', hex: '#ec008c', td: 3.9, tested: false, note: 'Startwert', kit: 'generic' },
    { id: 'generic-yellow', brand: 'Generisch', name: 'Gelb', role: 'yellow', hex: '#f4ee2a', td: 6.2, tested: false, note: 'Startwert', kit: 'generic' },

    // eSUN PLA+ CMYK. TD-Werte vom Projektinhaber angegeben. Die Farben sind die Slicer-Farben
    // aus seinem Druckprofil, nicht gemessen.
    { id: 'esun-pla-plus-cmyk-white', brand: 'eSUN', name: 'PLA+ CMYK White', role: 'white', hex: '#ffffff', td: 4.9, tested: false, note: 'PLA+', kit: 'esun-pla-plus-cmyk' },
    { id: 'esun-pla-plus-cmyk-cyan', brand: 'eSUN', name: 'PLA+ CMYK Cyan', role: 'cyan', hex: '#00a3ff', td: 1.4, tested: false, note: 'PLA+', kit: 'esun-pla-plus-cmyk' },
    { id: 'esun-pla-plus-cmyk-magenta', brand: 'eSUN', name: 'PLA+ CMYK Magenta', role: 'magenta', hex: '#ff37af', td: 2.5, tested: false, note: 'PLA+', kit: 'esun-pla-plus-cmyk' },
    { id: 'esun-pla-plus-cmyk-yellow', brand: 'eSUN', name: 'PLA+ CMYK Yellow', role: 'yellow', hex: '#fff014', td: 4.3, tested: false, note: 'PLA+', kit: 'esun-pla-plus-cmyk' },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
