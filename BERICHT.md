# Bericht: 45er Navi, Version 3.0

Stand: 22.12.2026, Branch `entwicklung-3`. **Version 3.0 ist nicht veröffentlicht.** Online ist weiter Version 2.0.

## Kurz gesagt

- 281 automatische Tests sind grün.
- Ausprobiert wurde **nur am PC im Browser mit nachgestelltem GPS**. Karte, Routen und Dienste waren echt, alle Fahrten simuliert.
- **Nichts wurde am iPhone, im Auto oder im Verkehr getestet.**
- Einschätzung: 3.0 ist reif für einen **vorsichtigen ersten Test am iPhone**. Um sich darauf zu verlassen, ist es zu früh.
- Vor dem Veröffentlichen sind vier Dinge zu tun (Abschnitt 11).

## 1. Verbesserungen gegenüber 2.0

- **Suche:** eigenes Ortsverzeichnis fürs Ruhrgebiet (rund 178 000 Einträge). Kategorien, Marken und Spitznamen („Mecces“), Tippfehler, „offene Apotheke“, ausdrückliche Orte („REWE Essen“). Fällt die Online-Suche aus, geht die Suche in der Region trotzdem.
- **Suchergebnisse:** Karte und Liste, echte 45er-Fahrzeit für die ersten Treffer, „In diesem Bereich suchen“, Öffnungszeiten, ob das Ladekabel passt.
- **Tempo:** Zeitlimits („werktags 7–18 Uhr 30“), Zonen, verkehrsberuhigte Bereiche, Vorankündigung, Warnton. Unbekannt bleibt „?“.
- **Verkehr und Wetter:** Wetter- und Hochwasserwarnungen, Baustellen in drei Städten, gemeldete Vollsperrungen werden umfahren.
- **Oberfläche:** neue Suchansicht, neue Einstellungen mit Schaltern.

## 2. Neue Funktionen

- **Entlang der Route suchen** während der Fahrt, mit Umweg in Minuten und Zwischenstopp. Tippen geht nur im Stand.
- **Fahrtvorbereitung:** bekannte Messstellen ansehen, **nur vor der Fahrt**. Beim Losfahren schließt sie sich und bleibt bis 5 Minuten Stillstand plus Bestätigung zu. Während der Fahrt gibt es dazu keine Anzeige, Marke oder Ansage.

**Zum Recht (keine Rechtsberatung):** § 23 Abs. 1c StVO verbietet, während der Fahrt eine Funktion zu nutzen, die Verkehrsüberwachung anzeigt (75 €). Ob das Ansehen vor der Fahrt und eine App mit gesperrter Funktion sicher erlaubt sind, ist **nicht geklärt** (Quellen: [bericht/messstellen.md](bericht/messstellen.md)). Wer beim Fahren ohne GPS „Ich fahre nicht“ tippt, umgeht die Sperre.

## 3. Suchdienste

| Dienst | Aufgabe | Aktualität |
|---|---|---|
| Eigenes Ortsverzeichnis (OpenStreetMap) | Hauptquelle in der Region | Stand des letzten Datenbaus (21.12.2026) |
| Photon (photon.komoot.io) | Ergänzung: Adressen, Ziele außerhalb | laufend, ohne Garantie |
| Nominatim | nur wenn Photon ausfällt und man „Suchen“ tippt | laufend |

## 4. Verkehrsdatenquellen

| Quelle | Inhalt | Wie oft geholt |
|---|---|---|
| Deutscher Wetterdienst | Wetterwarnungen | höchstens alle 5 Minuten |
| Länderübergreifendes Hochwasserportal | Hochwasserwarnungen | höchstens alle 10 Minuten |
| Stadt Bochum, Stadt Herne | Baustellen mit Linie | höchstens alle 60 Minuten |
| Stadt Dortmund | Baustellen als Punkt (nur Anzeige) | höchstens alle 60 Minuten |

Unterwegs schaut die App alle 5 Minuten nach. Wegen des Zwischenspeichers kann eine **neue Sperrung erst nach bis zu rund einer Stunde** auffallen. Die Städte melden nur ganze Tage.

## 5. Messstellendaten

| Quelle | Inhalt | Aktualität |
|---|---|---|
| OpenStreetMap | feste Blitzer (739 in der Region: 687 Tempo, 47 Rotlicht, 5 beides) | Stand des Datenbaus, von Freiwilligen |
| Stadt Bottrop | Verzeichnis fester und möglicher Stellen | bei jedem Öffnen; feste Anlagen dort als „nicht aktuell“ markiert |
| Stadt Essen | angekündigte mobile Kontrollen je Tag (141 Einträge) | **Datei, muss wöchentlich von Hand neu geholt werden**; zuletzt 22.12.2026, Wochen 52 und 53 |

Für Bochum, Dortmund, Herne, Gelsenkirchen und den Kreis Recklinghausen gibt es keine nutzbare Liste mobiler Kontrollen. **Kein Eintrag heißt nicht, dass nicht kontrolliert wird.** Straßennamen bei OSM-Blitzern sind aus der Lage abgeleitet und können falsch sein.

## 6. Abdeckung im Ruhrgebiet

Region der eigenen Daten: 51,0 bis 51,95 Nord und 6,4 bis 8,1 Ost. Außerhalb gibt es nur die Online-Suche. Im Süden (Regierungsbezirk Köln) und Westen (Niederlande) fehlen Teile.

| Stadt | Restaurants | Supermärkte | Parkplätze | Ladepunkte | Messstellen | Baustellen |
|---|---|---|---|---|---|---|
| Bochum | 276 | 129 | 1761 | 175 | 19 | ja |
| Dortmund | 415 | 203 | 3308 | 250 | 17 | ja (nur Punkte) |
| Herne | 58 | 56 | 372 | 60 | 4 | ja |
| Essen | 437 | 204 | 1602 | 394 | 22 | **nein** |
| Recklinghausen | 85 | 43 | 480 | 45 | 2 | **nein** |
| Castrop-Rauxel | 35 | 26 | 225 | 17 | 6 | **nein** |

Zahlen aus den Kartendaten, nicht vor Ort geprüft. **Staus, Unfälle und kurzfristige Polizeisperrungen kennt die App nirgends.**

**Laden:** Von rund 4 500 Ladestationen der Region haben laut OpenStreetMap nur 147 eine Haushaltssteckdose, rund 1 900 nur Typ 2 (Adapter nötig). „Passt“ heißt nur: der Stecker passt. Am eigenen Auto nachsehen, welches Kabel es hat.

## 7. Untersuchte Datenanbieter

| Anbieter | Wofür | Entscheidung | Grund |
|---|---|---|---|
| OpenStreetMap (Auszüge von Geofabrik) | Orte, Straßen, Tempo, Blitzer | **genutzt** | frei (ODbL), ohne Abfragegrenze |
| Photon | Suche | **genutzt** (Ergänzung) | kostenlos, ohne Schlüssel; keine Garantie |
| Nominatim | Suche | **nur Ersatz** | keine Vorschläge beim Tippen erlaubt, 1 Anfrage/s |
| Overpass | Kartenabfragen | nicht in der App | öffentliche Server überlastet |
| Geoapify | Suche | nein | Schlüssel nötig |
| Open-Meteo Geocoding | Ortssuche | nein | nur Orte und PLZ |
| Open-Meteo Wetter | Temperatur | **genutzt** (abschaltbar) | frei für private Nutzung |
| BRouter | Route | **genutzt** | frei, eigenes 45er-Profil |
| OpenFreeMap | Karte | **genutzt** | frei |
| Deutscher Wetterdienst | Warnungen | **genutzt** | CC BY 4.0, direkt abrufbar |
| Hochwasserportal (LHP) | Hochwasser | **genutzt** | CC BY 4.0 |
| Bochum Baustellen | Verkehr | **genutzt** | direkt abrufbar; **Lizenz widersprüchlich** |
| Dortmund Baustellen | Verkehr | **genutzt** (nur Anzeige) | DL Zero 2.0, nur Punkte |
| Herne Baustellen | Verkehr | **genutzt** | DL Zero 2.0 |
| Gelsenkirchen Baustellen | Verkehr | nein | Download-Link lieferte Fehler 404 |
| Essen, Kreis Recklinghausen Baustellen | Verkehr | keine | keinen offenen Datensatz gefunden (kurz gesucht) |
| Mobilithek, NRW-Arbeitsstellen | Verkehr | nein | Konto und Freigabe nötig; wäre die beste Ergänzung |
| Verkehr.NRW | Verkehr | nein | keine offene Schnittstelle, kein Auslesen |
| Autobahn-API | Verkehr | nein | nur Autobahnen |
| NINA / warnung.bund.de | Warnungen | nein | vom Browser aus nicht abrufbar |
| Pegelonline | Wasserstände | nein | sagt nichts über Straßen |
| Stadt Essen Open Data | mobile Kontrollen | **genutzt** (Wochendatei) | dl-de/by-2.0; vom Browser nicht abrufbar |
| Stadt Bottrop | Blitzerstandorte | **genutzt** | dl-de/zero-2.0 |
| Kreis Wesel, Stadt Wesel, Kreis Kleve | Verzeichnisse | nein | Randlage, Lizenz unklar oder Abruf gesperrt |
| Stadt Bochum Pressetexte | mobile Kontrollen | nein | veraltet (2023), keine offene Lizenz |
| Polizei NRW | mobile Kontrollen | nur Link | Abruf gesperrt |
| SCDB.info, Blitzer.de, POIbase | Blitzerdaten | nein | Nutzungsbedingungen verbieten das |

Einzelheiten und Links: Ordner `bericht/`.

## 8. Lizenzen, Kosten, Datenschutz

**Kosten: 0 €**, keine Schlüssel. Namensnennung steht in der App unter Einstellungen, „Datenschutz und Quellen“: OpenStreetMap (ODbL), OpenFreeMap/OpenMapTiles, MapLibre, BRouter (MIT), Photon, Nominatim, Open-Meteo, DWD und Hochwasserportal (CC BY 4.0), die Städte Bochum, Dortmund, Herne, Bottrop und Essen.

Gespeichert wird nur auf dem Gerät. Die Dienste bekommen die IP-Adresse; dazu brouter.de die Punkte der Route (Protokoll 2 Wochen), die Suche den gerundeten Standort, der Wetterdienst den Kartenkasten um die Strecke. Die Export-Datei enthält Adressen: nicht weitergeben.

Zwei Regeln bleiben: Wer OpenFreeMap einbaut, muss mindestens 18 sein. Die freien Server sind für wenig Nutzung gedacht, den Link also nicht breit verteilen.

## 9. Testergebnisse

### Im Browser am PC geprüft (GPS nachgestellt)

| Bereich | Ergebnis |
|---|---|
| Suche: Kategorie, Parkplatz am Stadion, „Laden“ (Rückfrage), sehr viele und keine Treffer | in Ordnung |
| Standortwechsel Essen → Dortmund, „In diesem Bereich suchen“ | in Ordnung (ein neuer Standort gilt spätestens nach 30 s) |
| Standort verboten, ohne Internet (nachgestellt) | verständliche Hinweise, Suche in geladenen Gegenden geht |
| Route mit Alternativen, Probefahrt, Suche entlang der Route mit Zwischenstopp | in Ordnung |
| Echtes Zeitlimit (werktags 7–18 Uhr 30, sonst 50) | nachmittags 30 mit Warnung, abends 50 ohne. Die Uhrzeit war verstellt |
| Schlechtes GPS, Ortssprung, ausbleibende Messung | „–“ bzw. „GPS ist ungenau“, keine Warnung |
| Unterbrochene Fahrt fortsetzen | in Ordnung |
| Abgelaufene Meldung (nachgestellt) | wird nicht angezeigt |
| Vollsperrung, erst während der Fahrt gemeldet (nachgestellt) | angesagt und umfahren |
| Ausfall einer Verkehrs- oder Messstellenquelle | Hinweis „nicht erreichbar“ |
| Fahrtvorbereitung: offen → losfahren | sofort zu, Liste leer, keine Ansage |
| Fahrtvorbereitung nach Neuladen während der Fahrt | bleibt zu |
| Doppelte Einträge | keine; zwei Anlagen am selben Ort sind jetzt an der Richtung erkennbar |
| Schalter: Standortsuche, neu berechnen, Verkehr, Ansagen, Tempo, Limit, Warnton, beide Messstellen-Schalter | wirken |
| Helligkeit, Fahrzeugsymbol, Routenart, Fahrtenbuch, „Daten aktualisieren“ | wirken |
| Akku und Reichweite | in Ordnung |
| Hell, dunkel, hochkant, quer, sehr lange Namen | nichts läuft aus dem Bild |

### Nur automatisch oder per Skript getestet

| Bereich | Ergebnis |
|---|---|
| Suchmatrix: 12 Anfragen in 6 Städten mit dem Ortsverzeichnis | 72 von 72 (richtiger Treffer unter den ersten drei; ob der Laden noch existiert, ist nicht geprüft) |
| McDonald's Dortmund, Padel Bochum, REWE Essen, Eishalle Herne, Einkaufen, Schwimmen, Tanke | passende Treffer |
| 45er-Sicherheit: 4 Teststrecken, 2 weitere mit Umfahrung und Zwischenstopp | keine Autobahn, keine Kraftfahrstraße, geprüft |
| Tempo 50→30, 30→20, „Voraus gilt Tempo 30“, Umschalten um 17 Uhr | grün |
| Einzelne Verkehrsschalter, Warnschalter „aus“, Lautstärke, Ansagehäufigkeit | grün, im Browser nicht oder nur teilweise ausprobiert |

### Nicht geprüft

iPhone und Safari, echtes GPS, echte Fahrt, Stimme und Warnton zum Hören, Stummschalter, Bluetooth, Bildschirm an, Tastatur, Kameraränder, Datenmenge im Mobilfunk. Photon war beim Bauen lange nicht erreichbar, Ziele außerhalb der Region sind deshalb kaum geprüft. Wetter- und Hochwasserwarnungen gab es im Ruhrgebiet beim Testen nicht.

### Beim Gesamttest behoben

In der Fahrtvorbereitung sahen zwei Blitzer für entgegengesetzte Richtungen wie ein doppelter Eintrag aus. Die Richtung steht jetzt in der Liste (mit Test).

## 10. Einschränkungen

- **Es gilt immer das Schild an der Straße.** Was in OpenStreetMap fehlt oder falsch ist, kennt die App nicht.
- Auf Strecken mit vielen Abbiegungen haben Abbiegeansagen Vorrang: Von der Tempowarnung kommt dann manchmal nur der Ton. Zwischen zwei Warntönen liegen mindestens 20 Sekunden, auch wenn sich das Limit ändert.
- Gemeldete Sperrungen werden nur umfahren, wenn die Stadt eine ausreichend lange Linie meldet. Die Alleestraße in Bochum war so ein Fall: nur angezeigt.
- Die Reichweite ist eine Schätzung.
- Bei gesperrtem iPhone oder anderer App im Vordergrund gibt es keine Navigation. Kein CarPlay.
- Neue Routen brauchen Internet. Der freie Routendienst ist manchmal langsam.
- Eine Suche nach einem seltenen Namen lädt das ganze Verzeichnis (rund 6 MB).

## 11. Vor dem Veröffentlichen

1. Essener Ankündigungen neu holen: `node werkzeug/auswahl-messstellen.mjs --termine docs/daten/messstellen-termine.json`, danach wöchentlich.
2. Kartendaten aktuell halten: [bericht/daten.md](bericht/daten.md), danach `node werkzeug/baue-ortsnamen.mjs`.
3. Lizenz der Bochumer Baustellendaten klären (ein Portal sagt „CC Zero“, ein anderes „closed“) oder die Quelle abschalten.
4. **Deine ausdrückliche Freigabe.** Erst dann `entwicklung-3` in `main` übernehmen und hochladen. Das Hochladen ist bis dahin absichtlich gesperrt.

## 12. Checkliste am iPhone

Erst nach dem Veröffentlichen. Nicht beim Fahren bedienen.

- [ ] 10 Minuten warten, dann die App vom **Startbildschirm** ganz schließen und neu öffnen (sonst: Safari → Teilen → „Zum Home-Bildschirm“).
- [ ] **Standort** erlauben, „Genauer Standort“ an.
- [ ] Sind Zuhause, Schule und Einstellungen noch da? Die Tempowarnung einmal prüfen: War sie früher aus, bleibt sie aus.
- [ ] **Tastatur:** Suchfeld antippen. Sieht man Treffer und Feld? Springt oder zoomt die Seite?
- [ ] **Kameraränder:** hochkant und quer. Verdeckt die Kamera oder der Balken unten etwas?
- [ ] Probefahrt: **Stimme** hörbar? Deutsch?
- [ ] Einstellungen → „Anhören“: **Warnton** hörbar?
- [ ] Beides mit **Stummschalter**, Musik und Bluetooth.
- [ ] 5 Minuten nicht berühren: Bleibt der Bildschirm an? Sperren und entsperren: Geht es weiter?
- [ ] Zu Fuß oder als Beifahrer: Tempo, Position, Ansagezeitpunkt, Tempolimit gegen die Schilder.
- [ ] Fahrtvorbereitung öffnen, dann losgehen oder losfahren (als Beifahrer): Schließt sie sich?
- [ ] Flugmodus, App neu öffnen: Startet sie, findet die Suche etwas in der Nähe?
- [ ] Erste Fahrt nur auf bekannter Strecke. Akkustand vorher und nachher eintragen.

## 13. Empfehlungen

1. Sicherungskopie des Projekts anlegen: 3.0 liegt nur auf diesem PC.
2. Veröffentlichen erst nach Abschnitt 11, dann die Checkliste.
3. Das Holen der Essener Daten automatisieren oder die Quelle abschalten, wenn es niemand wöchentlich tut.
4. Bei der Mobilithek den NRW-Baustellendatensatz beantragen (Essen, Recklinghausen).
5. Fehlende Kraftfahrstraßen, Limits und Öffnungszeiten direkt in OpenStreetMap nachtragen.

## Weiter gültig aus 2.0

- **Route:** BRouter rechnet mit dem eigenen Profil `auto45.brf`, die App prüft jede Route ein zweites Mal Abschnitt für Abschnitt. Verbotenes wird umrechnet oder es gibt keine Route. Das gilt auch für Umfahrungen und Zwischenstopps.
- 15 Teststrecken: [TESTSTRECKEN.md](TESTSTRECKEN.md). Fahrzeugdaten: [FAHRZEUG.md](FAHRZEUG.md). iPhone und Dienste: [PLATTFORM.md](PLATTFORM.md).

## Bilder

Am PC in iPhone-Größe, mit nachgestelltem Standort.

| Suche | Routenwahl | Einstellungen |
|---|---|---|
| ![Suche](bilder/3.0-suche-karte-liste.jpg) | ![Routenwahl](bilder/3.0-routenwahl-hell.jpg) | ![Einstellungen](bilder/3.0-einstellungen.jpg) |

| Fahrtvorbereitung während der Fahrt | Fahrt quer, dunkel, zu schnell |
|---|---|
| ![Gesperrt](bilder/3.0-vorbereitung-gesperrt.jpg) | ![Fahrt](bilder/3.0-fahrt-quer-dunkel.jpg) |
