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
