# 45er Navi

Navigation für 45-km/h-Autos (hier: Opel Rocks-e): meidet Autobahnen **und** Kraftfahrstraßen und rechnet die Fahrzeit mit dem echten Tempo.

**Stand:** Version 2.0 liegt auf dem Branch `entwicklung` und ist **noch nicht veröffentlicht**. Unter https://jakob21021.github.io/45er-navi/ liegt noch der erste Prototyp. Am echten iPhone und im Verkehr ist nichts davon getestet. Ausführlich: [BERICHT.md](BERICHT.md).

## Was die App kann
- Routen über erlaubte Straßen, jede wird danach noch einmal geprüft; Alternativen, Zwischenziele, eigene Sperren
- Tempo vom GPS, Tempolimit, Ansagen, Neuberechnung beim Verfahren
- Reichweite schätzen (mit Höhen und Temperatur), Lernen aus dem Akkustand
- Ziele, Zuhause, Schule, Parkplatz, Rückfahrt, Fahrtenbuch (erst nach Einschalten)
- Unterbrochene Fahrt fortsetzen, als Web-App auf dem Home-Bildschirm

Offline geht: die App starten, eine laufende Fahrt weiterfahren, gemerkte Ziele ansehen. Neue Routen und die Suche brauchen Internet.

## Am PC
- Starten: `node server.mjs`, dann http://localhost:8045
- Prüfen ohne Internet: `node --test tests/*.test.mjs`
- Echte Teststrecken (braucht Internet): `node tests/online/strecken.mjs`, Ergebnis in [TESTSTRECKEN.md](TESTSTRECKEN.md)

## Veröffentlichen
`main` wird von GitHub Pages sofort ins Internet gestellt (Ordner `docs/`). Erst veröffentlichen, wenn das gewollt ist. Nach dem Veröffentlichen zeigt die Seite bis zu 10 Minuten lang noch die alte Version.

## Grenzen
Fehlt eine Kraftfahrstraße in OpenStreetMap, kennt die App sie nicht. Mindestgeschwindigkeiten, zeitweise Sperren und Baustellen kennt sie nicht. **Es gilt immer das Schild an der Straße.**

## Quellen
Daten © [OpenStreetMap](https://www.openstreetmap.org/copyright)-Mitwirkende (ODbL). Route: [BRouter](https://brouter.de) (`docs/auto45.brf` beruht auf dessen Profil `car-vario`, [MIT-Lizenz](docs/LIZENZ-BRouter.txt)). Suche: [Photon](https://photon.komoot.io). Karte: [OpenFreeMap](https://openfreemap.org) © [OpenMapTiles](https://www.openmaptiles.org/), [MapLibre](https://maplibre.org) (BSD-3). Wetter: [Open-Meteo](https://open-meteo.com) (CC BY 4.0).
