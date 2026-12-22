# 45er Navi

Navigation für 45-km/h-Autos (hier: Opel Rocks-e): meidet Autobahnen **und** Kraftfahrstraßen und rechnet die Fahrzeit mit dem echten Tempo.

**Stand:** Online unter https://jakob21021.github.io/45er-navi/ läuft Version 2.0. Version 3.0 liegt auf dem Branch `entwicklung-3` und ist **noch nicht veröffentlicht**. Am echten iPhone und im Verkehr ist 3.0 nicht getestet. Ausführlich: [BERICHT.md](BERICHT.md).

## Was die App kann
- Routen über erlaubte Straßen, jede wird danach noch einmal geprüft; Alternativen, Zwischenziele, eigene Sperren
- Suche mit eigenem Ortsverzeichnis fürs Ruhrgebiet, Kategorien, Öffnungszeiten, Ladestecker; Suche entlang der Route
- Tempo vom GPS, Tempolimit auch mit Uhrzeiten und Zonen, Warnung, Ansagen, Neuberechnung beim Verfahren
- Wetter- und Hochwasserwarnungen, Baustellen in Bochum, Dortmund und Herne, Umfahren gemeldeter Vollsperrungen
- Fahrtvorbereitung mit bekannten Messstellen, nur vor der Fahrt
- Reichweite schätzen (mit Höhen und Temperatur), Lernen aus dem Akkustand
- Ziele, Zuhause, Schule, Parkplatz, Rückfahrt, Fahrtenbuch (erst nach Einschalten)
- Unterbrochene Fahrt fortsetzen, als Web-App auf dem Home-Bildschirm

Offline geht: die App starten, eine laufende Fahrt weiterfahren, in schon geladenen Gegenden suchen. Neue Routen brauchen Internet.

## Am PC
- Starten: `node server.mjs`, dann http://localhost:8045
- Prüfen ohne Internet: `node --test tests/*.test.mjs`
- Echte Teststrecken (braucht Internet): `node tests/online/strecken.mjs`, Ergebnis in [TESTSTRECKEN.md](TESTSTRECKEN.md)

- Kartendaten neu bauen: [bericht/daten.md](bericht/daten.md), danach `node werkzeug/baue-ortsnamen.mjs`
- Essener Ankündigungen holen (wöchentlich): `node werkzeug/auswahl-messstellen.mjs --termine docs/daten/messstellen-termine.json`
- Suche mit Internet prüfen: `node tests/online/suche.mjs`, `node tests/online/suche-zusatz.mjs`

## Veröffentlichen
`main` wird von GitHub Pages sofort ins Internet gestellt (Ordner `docs/`). Erst veröffentlichen, wenn das gewollt ist. Nach dem Veröffentlichen zeigt die Seite bis zu 10 Minuten lang noch die alte Version.

## Grenzen
Fehlt eine Kraftfahrstraße in OpenStreetMap, kennt die App sie nicht. Mindestgeschwindigkeiten kennt sie nicht. Baustellen nur in Bochum, Dortmund und Herne, Staus gar nicht. **Es gilt immer das Schild an der Straße.**

## Quellen
Daten © [OpenStreetMap](https://www.openstreetmap.org/copyright)-Mitwirkende (ODbL). Route: [BRouter](https://brouter.de) (`docs/auto45.brf` beruht auf dessen Profil `car-vario`, [MIT-Lizenz](docs/LIZENZ-BRouter.txt)). Suche und Straßendaten: Auszüge von [Geofabrik](https://download.geofabrik.de), [Photon](https://photon.komoot.io), [Nominatim](https://nominatim.openstreetmap.org). Warnungen: [Deutscher Wetterdienst](https://www.dwd.de) und [Länderübergreifendes Hochwasserportal](https://www.hochwasserzentralen.de) (CC BY 4.0). Baustellen: Städte Bochum, Dortmund, Herne. Messstellen: Stadt Bottrop (dl-de/zero-2.0), Stadt Essen (dl-de/by-2.0, Daten umgeformt). Karte: [OpenFreeMap](https://openfreemap.org) © [OpenMapTiles](https://www.openmaptiles.org/), [MapLibre](https://maplibre.org) (BSD-3). Wetter: [Open-Meteo](https://open-meteo.com) (CC BY 4.0).
