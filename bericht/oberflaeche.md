# Paket U: Oberfläche und Zusammenbau (Stand 2026-12-22)

Geprüft am PC im eingebauten Browser (402 × 874 und 874 × 402, hell und dunkel) mit **nachgestelltem** GPS. Kein Test am iPhone, keine echte Fahrt.

## Dateien
- `docs/ablauf.js`: Ablauflogik ohne Bildschirm (Einstellungen, Suchmitte, Texte, Sprechvorrang, Umfahren)
- `docs/suchansicht.js`, `docs/tempoansicht.js`, `docs/verkehrsansicht.js`, `docs/unterwegs.js`: Ansichten
- `docs/vorbereitung.js`: Fahrtvorbereitung, wird erst beim Öffnen geladen
- Geändert: `app.js`, `karte.js`, `ansagen.js`, `dienste.js` (nur Texte in `berechne`), `index.html`, `style.css`, `sw.js`
- `tests/oberflaeche.test.mjs`: 21 Tests. Alle Tests im Ordner: 274 grün.

## Im Browser durchgespielt
| Ablauf | Ergebnis |
|---|---|
| Suche in Bochum, Vorschläge, Trefferkarten, Fahrzeit statt Luftlinie | geht |
| Kategorie, Marke auf der Karte wählt den Eintrag, Karte nach Dortmund, „In diesem Bereich suchen“ | geht |
| Standort verboten: letzter Standort gekennzeichnet, Ort von Hand gewählt | geht |
| Route mit Alternativen, Akku, Meldungen auf der Strecke | geht |
| Echte Vollsperrung Eppendorfer Straße (Bochum) | wurde umfahren |
| Vollsperrung Alleestraße (Bochum) | nicht umfahren, mit Hinweis: Die Stadt meldet den gesperrten Teil nur als sehr kurze Stücke |
| Probefahrt: Zeichen, Zone, „?“, orange, rot, Warnsatz | geht. Das Limit 30 für die Vorankündigung war von Hand eingesetzt |
| Zwischenstopp in der Probefahrt | Ziel blieb, neue Route, Ansage kam |
| Fahrtvorbereitung offen, dann Start der Probefahrt | sofort zu; Liste, Marken und Kartendaten leer |
| Fahrtvorbereitung offen, dann Losfahren ohne Navigation | nach etwa 7 s zu |
| Ampelhalt (13 s) und Neuladen während der Fahrt | bleibt gesperrt; „Weiterfahren“ geht |
| Kurze Bewegung nach der Fahrt | die 5 Minuten beginnen neu |
| Photon aus | eigene Treffer mit Hinweis; sonst Nominatim |
| BRouter aus | Meldung und „Nochmal versuchen“, keine Ersatzroute |
| Server gestoppt | App startet, Suche in Bochum geht; Messstellen aus Essen und OSM fehlen (nichts gespeichert) |

## Dabei gefunden und behoben
- Start der Fahrt bei offener Fahrtvorbereitung brach ab, weil das Zugehen das Ziel löschte.
- Nach echten Fahrzeiten rutschten die drei gerechneten Treffer falsch in die übrige Liste.
- 141 Ankündigungen aus Essen verdeckten nahe Stellen: jetzt nach Städten eingeklappt, Tage als Zeiträume.
- Fällt eine Messstellen-Quelle aus, steht das jetzt oben.
- Weit herausgezoomte Karte ohne geladene Meldungen: „näher heranzoomen“ statt „Keine Meldung bekannt“.
- Offline-Speicher warf nach einer weiten Suche die Kacheln um Bochum weg: Grenze von 24 auf 64 Dateien (alle zusammen rund 30 MB).

## Offen, Paket S (Suche)
- „offene Apotheke in der Nähe“, „geöffnete Apotheke …“, „jetzt offene Restaurants“, „Supermarkt offen“: keine Kategorie erkannt, Treffer teils über 180 km weg oder keine. „Apotheke in der Nähe“ geht.
- „Bakcerei“ wird nicht zur Kategorie Bäckerei; der erste Treffer lag 8,7 km weg.
- „Rathaus Castrop-Rauxel“: Das Gesundheitsamt steht vor dem Rathaus. In Dortmund steht das Rathaus nicht unter den ersten fünf.
- `speicher.loescheAlles` kennt den Cache `45navi-daten` nicht. `app.js` löscht ihn selbst.

## Gut zu wissen
- Wer früher `tempowarnung` ausgeschaltet gespeichert hatte (alter Grundwert), behält das. Die Warnung dann einmal einschalten.
- Dortmund meldet Sperrungen nur als Punkt: angezeigt, nicht umfahren.
- Der Fehler 400 in der Konsole kommt von brouter.de, wenn ein Treffer nicht an einer erlaubten Straße liegt.

## Nicht geprüft
- Am iPhone: Stimme, Warnton, Lautstärke, Stummschalter, Ränder um die Kamera, Tastatur, Bildschirm bleibt an, echtes GPS.
- Umfahren einer Sperrung, die erst während der Fahrt gemeldet wird (nur im Test, nicht im Browser).
- Von den Einstellungen im Browser nur „Verkehrsinformationen“ geschaltet; die übrigen Schalter nur teilweise durch Tests abgedeckt.
- Ladeeignung nur in der Liste angesehen, nicht am Ort.
