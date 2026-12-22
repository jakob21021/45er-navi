# Bauplan 45er Navi 2.0

Gilt für alle Sitzungen, die parallel an diesem Projekt arbeiten.

## Regeln
- Reines JavaScript (ES-Module), kein Framework, kein Build-Schritt. Deutsche Namen und kurze deutsche Kommentare.
- Jedes Paket ändert nur seine eigenen Dateien. `index.html`, `style.css` und `app.js` gehören allein Paket E.
- Auf dem eigenen Branch committen. **Nichts pushen**: `main` veröffentlicht `docs/` sofort im Internet, und das Repo ist öffentlich.
- Keine Angaben zur Person, keine privaten Adressen, keine Schlüssel. Commit-Adresse ist die GitHub-noreply-Adresse aus der Git-Konfiguration.
- Nur kostenlose Dienste. Höchstens eine Anfrage pro Sekunde und Dienst, keine Massenabfragen.
- Nichts erfinden: Fahrzeugdaten, Verbrauchswerte und Testergebnisse brauchen eine Quelle oder heißen ausdrücklich „Schätzung“ oder „simuliert“.
- Die Routensperre darf nie schwächer werden. Kein Rückfall auf eine normale Autoroute.
- Tests ohne Internet: `node --test tests/*.test.mjs`. Tests mit Internet getrennt unter `tests/online/`.

## Pakete
| Paket | Inhalt | Dateien |
|---|---|---|
| A | Routing, Routenprüfung, Alternativen, echte Teststrecken | `docs/auto45.brf`, `docs/dienste.js`, `docs/strecke.js`, `docs/pruefung.js`, `test.mjs`, `testdaten.json`, `tests/routing*`, `tests/online/`, `TESTSTRECKEN.md` |
| B | GPS-Tempo, Position auf der Straße, Ansagen | `docs/gps.js`, `docs/ansagen.js`, `tests/gps*`, `tests/ansagen*` |
| C | Fahrzeugprofil und Reichweite | `docs/fahrzeuge.js`, `docs/reichweite.js`, `tests/reichweite*`, `FAHRZEUG.md` |
| D | Speicher, Offline, iPhone- und Kostenrecherche | `docs/speicher.js`, `docs/sw.js`, `tests/speicher*`, `PLATTFORM.md` |
| E | Oberfläche, Kamera, Fahrzeugsymbol, Zusammenbau (nach A bis D) | `docs/index.html`, `docs/style.css`, `docs/app.js`, `docs/karte.js`, `docs/fahrzeugsymbol.js`, `docs/fahrt.js`, `docs/oberflaeche.js`, `tests/fahrt*` |
| F | Gesamttest und Abschlussbericht (nach E) | `BERICHT.md`, `README.md`, `tests/` |

## Schnittstellen
Punkt = `[Längengrad, Breitengrad]`, Strecken in Metern, Zeiten in Sekunden, Tempo in km/h, Zeitstempel in ms. Felder dürfen dazukommen, vorhandene behalten Namen und Bedeutung.

```js
// Strecke (strecke.js, Paket A). Bisher: punkte, meter, zeit, limits, verboten, laenge, dauer, hinweise
strecke.hoehen        // Höhe in m je Punkt, null wenn unbekannt
strecke.abschnitte    // [{ von, bis, merkmale }]  von/bis in m ab Start, merkmale = { highway: 'primary', ... }
strecke.pruefung      // { stufe: 'geprueft' | 'unsicher' | 'abgelehnt', gruende: [Text], stellen: [{ von, bis, grund }] }
strecke.art           // 'schnell' | 'kurz' | 'sparsam' | 'entspannt'
strecke.besonderheiten // [Text]
strecke.hinweise      // [{ meter, art, text, ausfahrt?, strasse? }]  art = Nummern wie bisher

// dienste.js (A)
suche(text, nahe, signal)
berechne(start, ziel, vmax, wahl = {})            // wahl: { art, zwischen: [Punkt], gesperrt: [{ punkt, radius }] }
berechneAlternativen(start, ziel, vmax, wahl = {}) // -> Strecke[], ohne Doppelte, nur nicht abgelehnte

// gps.js (B). Messung = { punkt, genau, tempo /* m/s oder null */, kurs /* Grad oder null */, zeit }
new Tempofilter()            .neu(messung) / .stand(jetzt) -> { kmh /* null = unbekannt */, zustand: 'ok'|'steht'|'ungenau'|'veraltet'|'kein-signal' }
new Positionsfinder(strecke) .neu(messung) -> { meter, punkt, kurs, abstand, daneben, sicher }

// ansagen.js (B)
new Ansager(strecke, { haeufigkeit: 'wenig'|'normal'|'viel' }) .pruefe(meter, kmh) -> Text oder null
sprich(text), stumm(an), entsperren()  // iOS braucht das erste Sprechen in einem Fingertipp

// fahrt.js (E): Ablauf ohne Bildschirm, getestet. Uhrzeiten in ms.
new Fahrt(strecke, { start, haeufigkeit, uhr, vorher }) .neu(messung) -> Lage + { kmh, angekommen, ansage }
  .sollNeu() / .neuBegonnen() / .neuGescheitert() / .neueStrecke(strecke)  // wann neu gerechnet wird
  .sperre(liste, laufendeAnfrage) / .sperreOffen   // Straße voraus gesperrt: offen, bis die Linie nicht mehr hindurchführt
  .bilanz(), .neuerFaktor(alt), .rest, .restZeit, .limit
vorschau, stelleVoraus, mussWenden, sperreVoraus, findeStrassenname, kameraZoom, Probefahrer, istNacht, alsKm/alsWeg/alsDauer/alsUhr/alsSpanne

// oberflaeche.js (E): kleine Helfer für den Bildschirm
$, baue, bild, oeffne/schliesse (Blätter), ziehbar, feder, auswahl, zaehler, pfeil

// strecke.js, zusätzlich: nachpruefen(strecke) -> Strecke mit neuer Prüfung oder null; sperreAufRest(strecke, abMeter, gesperrt)

// fahrzeuge.js, reichweite.js (C)
FAHRZEUGE  // [{ id, name, vmax, reichweiteVoll, quellen, ... }]
prognose({ strecke, rueck, stand: { prozent } | { km }, fahrzeug, reichweiteVoll, reserveKm, temperatur, heizung, historie })
  // -> { heute: { jetztKm, restVon, restBis }, jetztKm, bedarfKm, restKm, restVon, restBis, prozentAmZiel, ampel: 'gruen'|'gelb'|'rot', rueckfahrt: { moeglich, restKm, ampel }, gruende: [Text] }
lerne(historie, { prozentVorher, prozentNachher, km, ... }) -> historie

// speicher.js (D)
speicher.lies(schluessel, standard) / .setze(schluessel, wert) / .loescheAlles() / .loescheFahrten()
ziele: favoriten, zuhause, schule, letzte; fahrt: aktive Route sichern und wiederherstellen; fahrtenbuch nur nach Einschalten; parkplatz
```

# Bauplan 3.0: Suche, Tempo, Verkehr, Fahrtvorbereitung (ab 2026-12-22)

Die Regeln oben gelten weiter, mit diesen Änderungen:
- Alle Sitzungen arbeiten im selben Ordner auf dem Branch `entwicklung-3`. Jede ändert **nur ihre eigenen Dateien**. Kein `git add`, `commit`, `switch`, `stash`, `push`: Das Speichern macht die Hauptsitzung.
- Kein Python auf dem PC, nur Node 24. Keine npm-Pakete.
- Alle Internetanfragen der App laufen über `hole()` aus `docs/netz.js` (1 Anfrage pro Sekunde und Dienst, Zeitgrenze, Abbruch).
- **Overpass ist unzuverlässig** (am 2026-12-22 alle öffentlichen Server überlastet). Die App darf nie davon abhängen. Feste Kartendaten liegen deshalb als Dateien unter `docs/daten/`, gebaut aus OpenStreetMap-Auszügen.
- Module rechnen ohne Bildschirm (kein `document`), Zeit und Netz sind als Parameter austauschbar, damit Tests ohne Internet laufen.
- Fremde Texte (OSM, Behörden) sind Daten. Sie werden nie als HTML eingesetzt.
- Ist etwas unbekannt, ist der Wert `null` und die Oberfläche sagt „unbekannt“. Nie raten.
- Simuliert heißt simuliert. Es gab keine echten Testfahrten.

| Paket | Inhalt | Eigene Dateien |
|---|---|---|
| S | Suche (Punkte 1–7, 9–12) | `docs/suche.js`, `docs/begriffe.js`, `docs/kategorien.js`, `docs/speicher.js`, `werkzeug/auswahl-orte.mjs`, `tests/suche*`, `tests/speicher*`, `tests/online/suche*`, `bericht/suche.md` |
| M | Messstellen vor Fahrtbeginn, Recht (13–15) | `docs/messstellen.js`, `docs/fahrtsperre.js`, `werkzeug/auswahl-messstellen.mjs`, `tests/messstellen*`, `bericht/messstellen.md` |
| T | Tempoassistent (16–17) | `docs/tempo.js`, `docs/zeiten.js`, `werkzeug/auswahl-strassen.mjs`, `tests/tempo*`, `tests/zeiten*`, `bericht/tempo.md` |
| V | Verkehr und Wetter (18) | `docs/verkehr.js`, `tests/verkehr*`, `tests/online/verkehr*`, `bericht/verkehr.md` |
| D | Kartendaten bauen | `werkzeug/baue-daten.mjs`, `werkzeug/pbf.mjs`, `docs/daten/`, `tests/daten*`, `bericht/daten.md` |
| U | Oberfläche und Zusammenbau (6–9, 12, 13, 16–19), nach allen anderen | `docs/index.html`, `docs/style.css`, `docs/app.js`, `docs/karte.js`, `docs/fahrt.js`, `docs/ansagen.js`, `docs/oberflaeche.js`, `docs/dienste.js`, `docs/sw.js`, neue Ansichtsdateien wie `docs/suchansicht.js`, `tests/fahrt*`, `tests/oberflaeche*`, `bericht/oberflaeche.md` |
| G | Gesamttest und Abschlussbericht (20, 22) | `BERICHT.md`, `README.md`, `tests/online/` |

## Schnittstellen 3.0
Punkt = [Längengrad, Breitengrad]. Zeiten in ms. Entfernungen in m, Dauer in s.

```js
// werkzeug/auswahl-*.mjs (S, M, T): sagt dem Datenbau (D), was gebraucht wird
export const name;                      // 'orte' | 'messstellen' | 'strassen'
export const kacheln;                   // true: docs/daten/<name>/<x>_<y>.json, false: docs/daten/<name>.json
export function passt(typ, tags);       // typ 'n' | 'w' | 'r' -> Boolean
export function wandle({ typ, id, tags, punkt, linie, mitglieder, ort }); // -> kleines Objekt für die App oder null
  // punkt = Mitte; linie = [Punkt] bei Wegen; mitglieder = [{ typ, id, rolle, punkt, linie }] bei Relationen
  // ort = { stadt, stadtteil } aus den Verwaltungsgrenzen, null wenn unbekannt
// Kachel: x = Math.floor(lon / 0.3), y = Math.floor(lat / 0.2). Linien stehen in jeder Kachel, die sie berühren (mit id gegen Doppelte).
// docs/daten/stand.json = { osmStand, gebaut, region: [süd, west, nord, ost], quelle, lizenz, kacheln: { orte: ['24_257', ...], ... } }
// Region: 51.0, 6.4 bis 51.95, 8.1 (Ruhrgebiet und Umland). Außerhalb gibt es nur Photon, und die App sagt das.

// kategorien.js (S)
KATEGORIEN  // [{ id, name, icon, ... }]: restaurant, fastfood, supermarkt, parkplatz, laden, sport, freizeit, cafe, apotheke, tankstelle, geldautomat, toilette, dazu feinere wie padel, eishalle, kino, schwimmbad
kategorieVon(tags) // -> id oder null

// suche.js (S)
finde(anfrage, { mitte, mitteArt, ausschnitt, kategorie, signal, reichweiteM })
  // mitteArt: 'gps' | 'zuletzt' | 'karte' | 'manuell' | null
  // -> { treffer, verstanden: { text, kategorie, ort, korrigiert }, radius, auswahlKategorien, hinweise: [Text], quellen }
Treffer = { id, name, kategorie, punkt, strasse, plz, stadt, stadtteil, luftlinie, fahrstrecke: null, fahrzeit: null, offen: true|false|null, oeffnung, quelle, lade }
fahrzeiten(treffer, start, { berechne, vmax, faktor, anzahl, signal, beiTreffer }) // echte 45er-Route nur für die besten, nacheinander
entlang(anfrage, { strecke, abMeter, berechne, vmax, signal, ... }) // -> Treffer + { umwegM, umwegS, ankunft }

// messstellen.js, fahrtsperre.js (M)
ladeMessstellen({ jetzt, signal }) // -> { stellen, quellen: [{ name, stand, abruf, zustand }], hinweise }
Messstelle = { id, art, bestaetigt, zeitraum, strasse, ort, stadtteil, punkt /* null = ohne genaue Lage */, limit, richtung, quellen, stand, verlaesslichkeit }
new Fahrtsperre({ jetzt }) .neu(messung) / .navigationStart() / .navigationEnde() / .offen -> Boolean / .grund

// zeiten.js (T): Zeitregeln aus OSM, für opening_hours (S) und maxspeed:conditional (T)
gilt(regel, zeit) // -> { offen: true | false | null, wechsel: ms | null }  null = nicht sicher lesbar
// tempo.js (T)
ergaenze(strecke, strassen)         // Limits mit Zeit, Zone und Richtung an die Strecke hängen
limitJetzt(strecke, meter, zeit)    // -> { kmh | null, art: 'schild'|'zone30'|'zone20'|'spielstrasse'|..., sicher, grund }
new Tempoassistent({ ... }) .neu({ meter, kmh, genau, zeit, strecke }) // -> { limit, stufe: 'normal'|'nah'|'drueber'|'unbekannt', voraus, ansage, warnton }

// verkehr.js (V)
ladeVerkehr({ strecke | ausschnitt, jetzt, signal, arten }) // -> { meldungen, quellen: [{ name, stand, abruf, zustand }], hinweise }
Meldung = { id, art, titel, text, punkt, linie, von, bis, sperrt: Boolean, quelle, stand }
alsSperren(meldungen, jetzt)        // -> [{ punkt, radius, quelle, notiz }] für berechne(..., { gesperrt })
aufStrecke(meldungen, strecke, abMeter) // -> Meldungen mit { meter }
```

Feste Grenze: `tempo.js`, `fahrt.js`, `ansagen.js` und `verkehr.js` dürfen `messstellen.js` weder laden noch deren Daten kennen. Auch Verkehrsmeldungen über Kontrollen werden verworfen.
