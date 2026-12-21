# 45er Navi

Navigation für 45-km/h-Autos: meidet Autobahnen **und** Kraftfahrstraßen und rechnet die Fahrzeit mit dem echten Tempo.

- App: https://jakob21021.github.io/45er-navi/
- Am PC starten: `node server.mjs`, dann http://localhost:8045
- Prüfen: `node test.mjs`

Prototyp. Fehlt eine Kraftfahrstraße in OpenStreetMap, kennt die App sie nicht. Es gilt immer das Schild an der Straße.

Daten © [OpenStreetMap](https://www.openstreetmap.org/copyright)-Mitwirkende. Route: [BRouter](https://brouter.de) (`docs/auto45.brf` beruht auf dessen Profil `car-vario`, MIT-Lizenz). Suche: [Photon](https://photon.komoot.io). Karte: [OpenFreeMap](https://openfreemap.org), [MapLibre](https://maplibre.org).
