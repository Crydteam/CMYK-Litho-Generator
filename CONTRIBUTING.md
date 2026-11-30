# Filament zur Datenbank hinzufügen

Die Filament-Liste im Tool kommt aus der Datei [`data/filaments.js`](data/filaments.js). Im Tool
selbst lässt sich nichts speichern; neue Filamente kommen per Pull Request dazu.

## Was ein Eintrag braucht

```js
{ id: 'hersteller-produkt-farbe', brand: 'Hersteller', name: 'PLA Basic Cyan', role: 'cyan', hex: '#0086d6', td: 7.2, tested: true, note: 'PLA, TD mit TD-1 gemessen, 100 mm Probedruck auf K3' },
```

| Feld | Bedeutung |
|---|---|
| `id` | Eindeutig. Nur Kleinbuchstaben, Ziffern und Bindestriche. |
| `brand` | Hersteller. |
| `name` | Produktname und Farbe, wie auf der Spule. |
| `role` | Unter welcher Farbe das Filament auswählbar ist: `white`, `grey`, `black`, `cyan`, `magenta` oder `yellow`. |
| `hex` | Farbe als `#rrggbb`. |
| `td` | Transmission Distance in mm. |
| `tested` | `true` nur, wenn du mit genau diesen Werten ein Lithophan gedruckt und mit der Vorschau verglichen hast. Sonst `false`; der Eintrag erscheint dann als „ungeprüft“. |
| `note` | Optional: Material, wie der TD-Wert gemessen wurde, Drucker, Besonderheiten. |
| `kit` | Optional: Schlüssel eines Sets. Gehören mehrere Filamente zusammen (z. B. ein CMYK-Bundle), bekommen sie denselben Schlüssel und lassen sich im Tool gemeinsam auswählen. Neue Sets oben in der Datei unter `CL.FILAMENT_KITS` mit Anzeigenamen eintragen. Pro Set höchstens ein Filament je `role`. |

## So gehst du vor

1. Repository forken und `data/filaments.js` öffnen.
2. Deinen Eintrag als neue Zeile in die Liste setzen, am besten bei den anderen Einträgen
   desselben Herstellers.
3. Prüfen, ob die Datei gültig ist:

   ```
   node tests/run.js
   ```

   Der Test meldet fehlende Felder, ungültige Farben und doppelte IDs.
4. `index.html` öffnen und nachsehen, ob das Filament in der Liste erscheint.
5. Pull Request stellen. Schreib dazu, woher der TD-Wert stammt und, falls `tested: true`, wie
   gut Vorschau und Druck übereinstimmten. Ein Foto des hinterleuchteten Drucks hilft.

Bitte nur Werte eintragen, die du selbst gemessen oder aus einer nachvollziehbaren Quelle hast, und
die Quelle im Pull Request nennen.

## Lizenz

Mit einem Pull Request stellst du deinen Beitrag unter dieselbe Lizenz wie das Projekt
([PolyForm Noncommercial 1.0.0](LICENSE.md)).
