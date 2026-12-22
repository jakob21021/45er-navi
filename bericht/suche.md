# Suche (Paket S)

Stand: 2026-12-22. Nichts wurde im Auto oder auf dem iPhone ausprobiert, alle Standorte in Tests sind simuliert.

## Entscheidung
1. **Eigenes Ortsverzeichnis** (rund 178 000 Einträge, Paket D, aus Geofabrik-Auszügen) für alles in der Region 51,0–51,95 / 6,4–8,1. Nur damit gibt es Kategorien vollständig, Orte ohne Namen, Öffnungszeiten und Steckdosen.
2. **Photon** dazu: Adressen, PLZ, Stadtteile, Sehenswürdigkeiten, alles außerhalb.
3. **Nominatim** nur als Ersatz, wenn Photon ausfällt, und nur nach abgeschickter Suche (nie beim Tippen, nie für Kategorien).

## Eigene Daten zuerst
- Städte, Stadtteile und PLZ stehen in `docs/daten/ortsnamen.json` (54 KB; Mittelpunkt = dichteste Stelle mit Läden und Gaststätten, in Städten am Hauptbahnhof). Erzeugt mit `node werkzeug/baue-ortsnamen.mjs`, **nach jedem Datenbau neu ausführen**.
- Reicht das Verzeichnis, wird Photon nicht gefragt. Sonst wartet die Suche kurz (2,5 s mit eigenen Treffern, 6 s ohne) und lässt Photon nach einem Ausfall eine Minute in Ruhe.
- Beim Tippen: Namen höchstens 25 km um Standort oder genannten Ort, Kategorien höchstens 50 km. Das ganze Verzeichnis lädt nur eine abgeschickte Suche.
- Stichprobe mit echten Daten und ausgefallenem Photon: Städte, Stadtteile, PLZ und Rathaus-Anschriften ohne Anfrage in unter 0,5 s (am PC). Nur eine Suche ohne jeden Treffer wartet einmal 6 s.

## Eingaben
- „offene Apotheke“, „die jetzt offen haben“: zuerst sicher offene in der Nähe (10 km), dann unbekannte (`offen === null`), geschlossene fallen weg. `verstanden.nurOffen` sagt der Oberfläche, dass gefiltert wurde.
- Frühere Namen aus OpenStreetMap (`old_name`) werden nicht übernommen, sonst zeigt „Mecces“ den heutigen Nachmieter.
- Vertauschte Buchstaben und fehlende Umlautpunkte werden bei bekannten Begriffen erkannt („Bakcerei“), Orts- und Straßennamen bleiben.
- „Rathaus Castrop-Rauxel“: Wer genau so heißt, steht vorn.
- Bei Kategorie und Marke erscheint nichts über 50 km, solange es Näheres gibt.

## Quellenvergleich
| Quelle | Aktualität | Abdeckung | Kosten / Schlüssel | Lizenz | Regeln | Ergebnis |
|---|---|---|---|---|---|---|
| Ortsverzeichnis (OSM-Auszug) | Stand des letzten Datenbaus | Region, auch Unbenanntes, mit Zeiten und Steckern | keine | ODbL, Quelle nennen | keine Abfragegrenze | Hauptquelle |
| [Photon](https://photon.komoot.io/) | laut Seite minütlich | weltweit, keine Öffnungszeiten/Stecker | keine | OSM-Daten, ODbL | Fair Use, Drosselung möglich, keine Garantie; [Projekt](https://github.com/komoot/photon): Demo-Server nur für gelegentliche Suchen | Ergänzung |
| [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) | OSM | weltweit, v. a. Adressen und Namen | keine | ODbL | höchstens 1/s für die ganze App, **keine Vorschläge beim Tippen**, Kennung und Quellenangabe, Dienst muss abschaltbar sein | nur Ersatz |
| [Overpass](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html) | OSM | alle Merkmale | keine | ODbL | rund 10 000 Abfragen und 1 GB je Tag | nicht in der App: am 2026-12-22 überlastet |
| [Geoapify](https://www.geoapify.com/pricing/) | OSM u. a. | weltweit | 3 000 Punkte/Tag frei, **Schlüssel nötig** | Nennung von Geoapify | 5 Anfragen/s | ausgeschieden (Schlüssel) |
| [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) | GeoNames | nur Orte und PLZ | frei nur nicht-kommerziell | CC BY 4.0 | – | nicht nötig |

## Laden mit dem Rocks-e
Fest eingebautes Kabel mit Haushaltsstecker, Ladesäule nur mit Adapter ([Opel-Kurzanleitung](https://store.opel.de/files/static/1cc3679a/DE_OpelRocks_MY26_Manual-1.pdf), gilt für den Nachfolger „Rocks“; der [ADAC](https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/opel/rocks-electric/1generation/322469/) nennt „Typ 2“ – **am eigenen Auto nachsehen**). Ein Typ-2-auf-Schuko-Adapter wird [im Forum](https://www.goingelectric.de/forum/viewtopic.php?p=1841057) beschrieben, nicht von Opel belegt.

| Stufe | wenn die Station hat |
|---|---|
| passt | Haushaltssteckdose (`socket:schuko`, `socket:typee`) |
| nur mit Adapter | Typ-2-Steckdose oder blaue CEE-Dose |
| passt nicht | nur Typ 2 mit festem Kabel, CCS, CHAdeMO, rote CEE |
| unbekannt | keine Angabe |

„Passt“ heißt: Der Stecker passt. Ob das kurze Kabel bis zur Dose reicht und ob die Säule frei ist, weiß die App nicht.

## Testergebnisse
Matrix (letzter Lauf ohne eine einzige Online-Anfrage): je Ort Padel, Paddle, McDonald's, Mecces, REWE, Döner, Eishalle, Kino, Parkplatz, Apotheke, Ladestation und die Anschrift des Rathauses. „Bestanden“ heißt: unter den ersten drei Treffern steht einer mit passender Kategorie, passendem Namen oder passender Straße. Ob es den Ort noch gibt und er offen hat, wurde nicht nachgeprüft.

| Ort | mit Ortsverzeichnis (Photon war ausgefallen) | nur Photon (vor dem Einbau des Verzeichnisses) |
|---|---|---|
| Castrop-Rauxel | 12/12 | 12/12 |
| Bochum | 12/12 | 6 von 6, dann Ausfall |
| Dortmund | 12/12 | nicht gelaufen |
| Herne | 12/12 | nicht gelaufen |
| Recklinghausen | 12/12 | nicht gelaufen |
| Essen | 12/12 | nicht gelaufen |

Einzelwerte mit Verzeichnis: `tests/online/suche-ergebnis.json`.

**Wichtig fürs Laden:** Von rund 4 500 Ladestationen der Region haben laut OpenStreetMap nur **147 eine Haushaltssteckdose**, rund 1 900 nur Typ 2 (Adapter nötig), rund 640 passen nicht, rund 1 800 haben keine Angabe. Die Suche zieht Haushaltssteckdosen deshalb stark nach vorn.

Beim Prüfen gefunden und behoben: Beim Zusammenfassen doppelter Treffer konnte eine reine Schnellladesäule die Haushaltssteckdose der Nachbarsäule „erben“.

Offline: `node --test tests/*.test.mjs`. Online: `node tests/online/suche.mjs 1` … `6` (je Ort ein Teil).

## Grenzen
- Das Ortsverzeichnis enthält nur, was in OpenStreetMap steht. Öffnungszeiten und Steckdosen fehlen oft.
- **Photon war während der Tests lange nicht erreichbar.** Stadtteile, Sehenswürdigkeiten und Ziele außerhalb der Region sind damit kaum live geprüft.
- Ohne Verzeichnis fehlen: Öffnungszeiten (immer „unbekannt“), Steckdosen (immer „unbekannt“), Orte ohne Namen (nur teilweise über „in der Nähe“), Padel und Döner außer am Namen, „entlang der Strecke“ nur an drei Stellen grob.
- Fällt Photon aus: Adressen aus dem Verzeichnis, Städte über ihr Rathaus, sonst Nominatim bei abgeschickter Suche. Ohne Verzeichnis gibt es dann keine Kategorien.
- Tippfehler werden nur bei bekannten Begriffen und Marken verbessert. Ein vertippter Ortsname wird nicht geraten.
- Öffnungszeiten nur, soweit `zeiten.js` die Schreibweise lesen kann.
- Beim Tippen endet die Namenssuche bei 25 km; weiter weg findet erst „Suchen“. Ohne Standort und ohne Ort sucht beim Tippen nur Photon.
- Eine abgeschickte Suche nach einem seltenen Namen lädt das ganze Verzeichnis (26 MB entpackt, rund 6 MB Mobilfunk); auf dem iPhone nicht gemessen.
- Städte am Rand der Region, die abgeschnitten sind (z. B. Köln), stehen nicht in der Ortstabelle.
- „Erreichbar“ ist vor der echten Route eine Schätzung (Luftlinie × 1,3).

## Für den Einbau (Paket U)
```js
finde(text, { mitte, mitteArt, ausschnitt /* [süd, west, nord, ost] */, kategorie, reichweiteM, signal, abgeschickt })
fahrzeiten(treffer, start, { berechne, vmax, faktor, anzahl, gesperrt, art, reichweiteM, signal, beiTreffer }) // neue Liste
entlang(text, { strecke, abMeter, berechne, vmax, faktor, gesperrt, zwischen, kategorie, signal }) // Array mit .hinweise
```
- Erst nach `EINGABEPAUSE` und ab 3 Zeichen suchen, die vorige Suche abbrechen. `abgeschickt: true` nur bei Enter/Suchen.
- **Beginnt eine Neuberechnung der Fahrt, das Signal von `fahrzeiten`/`entlang` abbrechen** – beide teilen sich brouter.de.
- `fahrzeit === null` sichtbar als „Luftlinie“ zeigen; `offen === null` als „unbekannt“; `mitteArt === 'zuletzt'` sagen.
- `auswahlKategorien` als Knöpfe zeigen und die Wahl als `kategorie` zurückgeben. `lade.stufe`, `lade.text`, `lade.stecker` anzeigen.
- Nach echten Fahrzeiten `ordneTreffer(liste)`. `gesperrt: speicher.sperren.liste()` mitgeben.
- Speicher neu: `suchen.merke/liste/entferne/loesche`, `ziele.training/setzeTraining`, `ziele.vorschlaege()`, `ziele.wiederkehrende()`, `ziele.vergiss(punkt)`, `ziele.vergissMuster(punkt)`.
- `sw.js`: `suche.js`, `begriffe.js`, `kategorien.js`, `netz.js`, `zeiten.js` `daten/ortsnamen.json` und die Kacheln `daten/orte/` offline halten.
- Quellen nennen: © OpenStreetMap-Mitwirkende, Photon, Nominatim. Datenschutztext ergänzen: Die Suche schickt den Standort gerundet an Photon (rund 1 km, bei „in der Nähe“ rund 100 m), im Ersatzfall einen Kartenausschnitt an Nominatim.

## Abweichungen vom Bauplan
- Zusätzliche Optionen (`abgeschickt`, `gesperrt`, `art`, `reichweiteM`) und Felder (`kategorien`, `abstand`, `abstandOrt`, `erreichbar`, `quelle`, `verstanden.ortPunkt`, `mitteArt`), dazu `baueSuche()` und `ordneTreffer()`; neue Datei `daten/ortsnamen.json` mit eigenem Werkzeug.
- Adressen werden zuerst im Verzeichnis gesucht, erst dann bei Photon.
- Die eigenen Datendateien werden mit `fetch` geladen, nicht über `hole()` (sonst 1 Datei pro Sekunde).
