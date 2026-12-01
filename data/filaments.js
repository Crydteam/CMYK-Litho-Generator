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
    'sunlu-pla-plus-cmyk': 'SUNLU PLA+ CMYK Lithophan',
    'snapmaker-snapspeed-pla-cmyk': 'Snapmaker SnapSpeed PLA CMYK',
    'bavaria-pla-cmyk-lithophane': 'Bavaria Filaments PLA CMYK Lithophane',
    'bambu-pla-basic-cmyk': 'Bambu Lab PLA Basic CMYK',
  };

  CL.FILAMENTS = [
    // Startwerte des Tools. Nicht gemessen und nicht gedruckt – nur damit das Tool ohne Eingabe läuft.
    { id: 'generic-white', brand: 'Generisch', name: 'Weiß', role: 'white', hex: '#ffffff', td: 4.0, note: 'Startwert', kit: 'generic' },
    { id: 'generic-grey', brand: 'Generisch', name: 'Grau', role: 'grey', hex: '#8c8c8c', td: 2.0, note: 'Startwert', kit: 'generic' },
    { id: 'generic-black', brand: 'Generisch', name: 'Schwarz', role: 'black', hex: '#000000', td: 0.6, note: 'Startwert', kit: 'generic' },
    { id: 'generic-cyan', brand: 'Generisch', name: 'Cyan', role: 'cyan', hex: '#0086d6', td: 7.2, note: 'Startwert', kit: 'generic' },
    { id: 'generic-magenta', brand: 'Generisch', name: 'Magenta', role: 'magenta', hex: '#ec008c', td: 3.9, note: 'Startwert', kit: 'generic' },
    { id: 'generic-yellow', brand: 'Generisch', name: 'Gelb', role: 'yellow', hex: '#f4ee2a', td: 6.2, note: 'Startwert', kit: 'generic' },

    // eSUN PLA+ CMYK. TD-Werte vom Projektinhaber angegeben. Die Farben sind die Slicer-Farben
    // aus seinem Druckprofil, nicht gemessen.
    { id: 'esun-pla-plus-cmyk-white', brand: 'eSUN', name: 'PLA+ CMYK White', role: 'white', hex: '#ffffff', td: 4.9, note: 'PLA+', kit: 'esun-pla-plus-cmyk' },
    { id: 'esun-pla-plus-cmyk-cyan', brand: 'eSUN', name: 'PLA+ CMYK Cyan', role: 'cyan', hex: '#00a3ff', td: 1.4, note: 'PLA+', kit: 'esun-pla-plus-cmyk' },
    { id: 'esun-pla-plus-cmyk-magenta', brand: 'eSUN', name: 'PLA+ CMYK Magenta', role: 'magenta', hex: '#ff37af', td: 2.5, note: 'PLA+', kit: 'esun-pla-plus-cmyk' },
    { id: 'esun-pla-plus-cmyk-yellow', brand: 'eSUN', name: 'PLA+ CMYK Yellow', role: 'yellow', hex: '#fff014', td: 4.3, note: 'PLA+', kit: 'esun-pla-plus-cmyk' },

    // SUNLU CMYK Lithophan PLA+ (amazon.de/dp/B0F439NBX4). TD-Werte vom Projektinhaber angegeben.
    // Die Farben sind die Standard-CMY-Töne des Tools, nicht gemessen.
    { id: 'sunlu-pla-plus-cmyk-white', brand: 'SUNLU', name: 'PLA+ CMYK White', role: 'white', hex: '#ffffff', td: 2.5, note: 'PLA+', kit: 'sunlu-pla-plus-cmyk' },
    { id: 'sunlu-pla-plus-cmyk-cyan', brand: 'SUNLU', name: 'PLA+ CMYK Cyan', role: 'cyan', hex: '#0086d6', td: 0.1, note: 'PLA+', kit: 'sunlu-pla-plus-cmyk' },
    { id: 'sunlu-pla-plus-cmyk-magenta', brand: 'SUNLU', name: 'PLA+ CMYK Magenta', role: 'magenta', hex: '#ec008c', td: 3.2, note: 'PLA+', kit: 'sunlu-pla-plus-cmyk' },
    { id: 'sunlu-pla-plus-cmyk-yellow', brand: 'SUNLU', name: 'PLA+ CMYK Yellow', role: 'yellow', hex: '#f4ee2a', td: 3.9, note: 'PLA+', kit: 'sunlu-pla-plus-cmyk' },

    // Snapmaker SnapSpeed PLA CMYK Lithophane-Filament-Paket. TD-Werte vom Projektinhaber angegeben.
    // Die Farben stammen aus dem Druckprofil, das Snapmakers eigenes Lithophan-Tool exportiert.
    { id: 'snapmaker-snapspeed-pla-cmyk-white', brand: 'Snapmaker', name: 'SnapSpeed PLA CMYK White', role: 'white', hex: '#ffffff', td: 5.0, note: 'PLA', kit: 'snapmaker-snapspeed-pla-cmyk' },
    { id: 'snapmaker-snapspeed-pla-cmyk-cyan', brand: 'Snapmaker', name: 'SnapSpeed PLA CMYK Cyan', role: 'cyan', hex: '#0086d6', td: 1.5, note: 'PLA', kit: 'snapmaker-snapspeed-pla-cmyk' },
    { id: 'snapmaker-snapspeed-pla-cmyk-magenta', brand: 'Snapmaker', name: 'SnapSpeed PLA CMYK Magenta', role: 'magenta', hex: '#ec008c', td: 2.2, note: 'PLA', kit: 'snapmaker-snapspeed-pla-cmyk' },
    { id: 'snapmaker-snapspeed-pla-cmyk-yellow', brand: 'Snapmaker', name: 'SnapSpeed PLA CMYK Yellow', role: 'yellow', hex: '#fce300', td: 4.6, note: 'PLA', kit: 'snapmaker-snapspeed-pla-cmyk' },

    // Bavaria Filaments PLA CMYK Lithophane (bavaria-filaments.com/en/products/pla-cmyk-lithophane).
    // TD-Werte und Farben vom Projektinhaber angegeben. Die Farben entsprechen den Standard-CMY-Tönen des Tools.
    { id: 'bavaria-pla-cmyk-lithophane-white', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane White', role: 'white', hex: '#ffffff', td: 7.2, note: 'PLA', kit: 'bavaria-pla-cmyk-lithophane' },
    { id: 'bavaria-pla-cmyk-lithophane-cyan', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane Cyan', role: 'cyan', hex: '#0086d6', td: 2.5, note: 'PLA', kit: 'bavaria-pla-cmyk-lithophane' },
    { id: 'bavaria-pla-cmyk-lithophane-magenta', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane Magenta', role: 'magenta', hex: '#ec008c', td: 4.2, note: 'PLA', kit: 'bavaria-pla-cmyk-lithophane' },
    { id: 'bavaria-pla-cmyk-lithophane-yellow', brand: 'Bavaria Filaments', name: 'PLA CMYK Lithophane Yellow', role: 'yellow', hex: '#f4ee2a', td: 6.2, note: 'PLA', kit: 'bavaria-pla-cmyk-lithophane' },

    // Bambu Lab PLA Basic, die vier Filamente des CMYK-Lithophan-Sets. TD-Werte vom Projektinhaber angegeben.
    // Die Farben sind die Hexcodes aus Bambu Labs Angaben zum Set.
    { id: 'bambu-pla-basic-jade-white', brand: 'Bambu Lab', name: 'PLA Basic Jade White', role: 'white', hex: '#ffffff', td: 5.0, note: 'PLA', kit: 'bambu-pla-basic-cmyk' },
    { id: 'bambu-pla-basic-cyan', brand: 'Bambu Lab', name: 'PLA Basic Cyan', role: 'cyan', hex: '#0086d6', td: 8.0, note: 'PLA', kit: 'bambu-pla-basic-cmyk' },
    { id: 'bambu-pla-basic-magenta', brand: 'Bambu Lab', name: 'PLA Basic Magenta', role: 'magenta', hex: '#ec008c', td: 5.48, note: 'PLA', kit: 'bambu-pla-basic-cmyk' },
    { id: 'bambu-pla-basic-yellow', brand: 'Bambu Lab', name: 'PLA Basic Yellow', role: 'yellow', hex: '#f4ee2a', td: 6.0, note: 'PLA', kit: 'bambu-pla-basic-cmyk' },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
