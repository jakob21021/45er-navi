# Mitgelieferte Kartendaten (Paket D)

## Quelle, Lizenz, Stand
- OpenStreetMap-Auszüge von Geofabrik: Regierungsbezirke Arnsberg, Düsseldorf, Münster.
- Lizenz: **ODbL 1.0**. Pflichtangabe in der App: „© OpenStreetMap-Mitwirkende“ mit Link auf https://www.openstreetmap.org/copyright.
- OSM-Stand: **2026-12-21 21:22 UTC** (aus dem Dateikopf). Prüfsummen der drei Auszüge stimmten.

## Größen (docs/daten/)
| Teil | Dateien | roh | gzip |
|---|---|---|---|
| orte | 30 Kacheln, 178 025 Einträge | ca. 25 MB | ca. 5,9 MB |
| strassen | 32 Kacheln, 54 577 Objekte | ca. 4 MB | ca. 1 MB |
| messstellen.json | 739 Stellen | 103 KB | 24 KB |
| **gesamt** | | **29,9 MB** (Ziel unter 60) | **6,9 MB** |

Über dem Richtwert von 300 KB gzip je Kachel liegen fünf Orts-Kacheln: 24_257 (804 KB, Bochum/Dortmund West), 23_257 (685), 22_256 (618), 22_257 (425), 23_256 (375). Alle Straßen-Kacheln liegen unter 110 KB.

Ursache (gemessen an 24_257, 23 136 Einträge): 34 % sind benannte Orte ohne Kategorie, 21 % Parkplätze (davon 93 % ohne Namen). Ohne die Einträge ohne Kategorie wären es 502 statt 803 KB. Vorschlag (Paket S): diese in eine zweite Kachelart auslagern, die nur bei Namenssuche geladen wird.

## Abdeckung (Zahlen aus den Daten)
| Stadt | Restaurant | Imbiss | Supermarkt | Parkplatz | Ladepunkt | Padel | Eishalle | Messstellen |
|---|---|---|---|---|---|---|---|---|
| Bochum | 276 | 206 | 129 | 1761 | 175 | 2 | 0 | 19 |
| Dortmund | 415 | 280 | 203 | 3308 | 250 | 1 | 3 | 17 |
| Essen | 437 | 276 | 204 | 1602 | 394 | 3 | 1 | 22 |
| Herne | 58 | 73 | 56 | 372 | 60 | 0 | 1 | 4 |
| Recklinghausen | 85 | 56 | 43 | 480 | 45 | 1 | 0 | 2 |
| Castrop-Rauxel | 35 | 24 | 26 | 225 | 17 | 0 | 0 | 6 |

- Gesamte Region: 47 Padel-Einträge (einzelne Plätze zählen mit), 27 Eishallen/Eisbahnen (teils doppelt kartiert).
- Messstellen: 687 Tempo, 47 Rotlicht, 5 beides.
- Straßen: 1972 mit zeitabhängigem Limit, 37 563 Zonen-Wege, 9 Wechselanzeigen, 716 Baustellen, 5798 Bahnübergänge, 3753 Schulen, 4625 Kitas, 218 Gefahrstellen/-hinweise.
- PLZ: 73 888 Einträge hatten eine eigene (bei 99,9 % der vergleichbaren stimmt das Postleitzahlgebiet damit überein), 104 057 wurden aus vollständigen Gebieten ergänzt, 80 bleiben ohne.
- Stichprobe von 10 Einträgen: Stadt, Stadtteil, PLZ und Adresse passen zueinander. Nicht auf der Karte oder vor Ort geprüft.

## Straßennamen der Messstellen
OSM-Blitzer haben selten eine eigene Straßenangabe. Der Datenbau **leitet sie aus der Lage ab**: nächste Kfz-Straße mit Namen (ersatzweise Nummer) höchstens 25 m vom Messpunkt; mit bekannter Richtung nur Straßen in dieser Achse (±35°). Liegen zwei Namen innerhalb von 8 m gleichauf, stehen beide da („A / B“). Bei Kreuzungen und Brücken kann das falsch sein.

Treffer: 738 von 739 (99,9 %), davon 61 mit zwei Namen. Die Quote sagt nicht, wie oft der Name stimmt; das ist nicht vor Ort geprüft.

| Messstelle | Lage (lat, lon) | abgeleitet | Ort |
|---|---|---|---|
| n298871885 | 51.81696, 6.81402 | Weseler Straße | Borken |
| n2487594206 | 51.05179, 7.85849 | Rhoder Hauptstraße | Olpe |
| n8124552611 | 51.23343, 7.08436 | Haeselerstraße | Wuppertal |
| r3234782 | 51.09392, 8.06861 | Hundemstraße | Lennestadt |
| r9209264 | 51.36003, 7.47762 | Märkischer Ring | Hagen |

## Tempo-Zuordnung
Geprüft mit der Strecke aus `testdaten.json` (23,6 km, 5856 Objekte, 41 ms am PC): 30er-Zone und Spielstraße am Ende passen zu den BRouter-Merkmalen, 9 Schulen/Kitas an der Strecke. Zweimal „unbekannt“ (150 m und 10 m, Secondary ohne Limit). Nur eine Strecke, kein zeitabhängiges Limit darauf; Uhrzeit angenommen.

## Aktualisieren
1. Die drei Dateien `*-regbez-latest.osm.pbf` samt `.md5` von `https://download.geofabrik.de/europe/germany/nordrhein-westfalen/` nach `werkzeug/ablage/osm/` laden (ca. 555 MB, nicht in Git).
2. `node werkzeug/baue-daten.mjs` (ca. 1 Minute, bis 2,2 GB Arbeitsspeicher, höchstens halbe Kernzahl). Prüfsummen werden vorher geprüft.
3. `node --test tests/*.test.mjs`
4. Essener Ankündigungen: siehe `bericht/messstellen.md` (eigener Aufruf, Datei bleibt beim Bau erhalten).

## Grenzen
- Region 51,0/6,4 bis 51,95/8,1. **Lücken darin:** die Anteile des Regierungsbezirks Köln im Süden (z. B. Leverkusen, Norden des Rhein-Erft-Kreises) und der Niederlande im Westen fehlen bis auf Randstücke. `stand.json` nennt trotzdem den ganzen Kasten.
- 264 Verwaltungs- und 72 PLZ-Grenzen sind in den Auszügen unvollständig und werden nicht benutzt (Stichprobe der Einträge ohne Stadt: außerhalb der drei Bezirke).
- `ort`: Stadt aus Ebene 8, sonst 6; Stadtteil aus Ebene 10, sonst 9 (in Dortmund sind das die Stadtbezirke).
- Mitte ist der Flächenschwerpunkt, nicht der Eingang.
- Linien stehen in jeder Kachel, deren Rechteck ein Teilstück berührt (leicht großzügig).
- Stand ist eine Momentaufnahme; Fehler und Lücken in OSM werden übernommen.
- Jeder neu eingecheckte Stand vergrößert die Git-Historie um einige MB.
