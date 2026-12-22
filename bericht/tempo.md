# Paket T: Tempoassistent (Stand 2026-12-22)

Alles hier ist am PC mit **simulierten** Fahrten geprüft. Es gab keine echte Testfahrt und keinen Test am iPhone. Alle Schwellen sind Schätzungen.

## Dateien
- `docs/zeiten.js`: Zeitregeln (`gilt`), Feiertage und Schulferien NRW
- `docs/tempo.js`: Straßendaten zuordnen, Limit, Assistent, Warnton
- `werkzeug/auswahl-strassen.mjs`: was der Datenbau zusätzlich liefern muss
- `tests/zeiten.test.mjs`, `tests/tempo.test.mjs`

## Regeln
**Limit**
- Grundlage ist BRouter (`highway`, `maxspeed`, mit Fahrtrichtung). Aus den Kacheln kommen zeitliche Limits, Zonen, wechselnde Anzeigen, Baustellen, Schulen, Kitas, Bahnübergänge.
- Zuordnung: höchstens 6 m neben der Strecke, Richtung höchstens 30° verschieden, gleiche Straßenklasse.
- Unbekannt bleibt unbekannt: kein Eintrag, Wechselanzeige, Baustelle oder nicht lesbares Zusatzschild (zum Beispiel „bei Nässe“) ergeben kein Limit und keine Warnung. Lkw-Gewichtsregeln werden übergangen.
- Verkehrsberuhigter Bereich: „Schrittgeschwindigkeit“, ohne Zahl als Schild. Gewarnt wird erst über 15 km/h (Schätzung).
- Ohne geladene Straßendaten gilt das BRouter-Limit, aber mit `sicher: false`.

**Zeitregeln**
- Gelesen: Wochentage, Bereiche, mehrere Zeiten, über Mitternacht, `PH`, `SH`, `24/7`, `off`, Monate und Daten, Sommerzeit.
- Alles andere (`sunrise`, `17:00+`, `Mo[1]`, Kalenderwochen, Jahre, Kommentare) ergibt `offen: null`.
- Feiertage NRW werden berechnet.
- Schulferien: [Ferienordnung des Schulministeriums NRW](https://www.schulministerium.nrw/ferienordnung-fuer-nordrhein-westfalen-fuer-die-schuljahre-bis-202930), abgerufen 2026-12-22, gültig 20.07.2026 bis 06.08.2030. Außerhalb: unbekannt.

**Hinweise und Warnungen**

| Was | Wert |
|---|---|
| Hinweis vor niedrigerem Limit | 12 s Fahrt, mindestens 80 m, höchstens 200 m; nur unter 45 km/h |
| Zu kurz zum Ansagen / überbrückte Lücke | unter 80 m / bis 30 m |
| Stufe „nah“ | ab 3 km/h unter dem Limit, endet 5 km/h darunter |
| Stufe „drüber“ | ab 4 km/h darüber, endet erst bei 1 km/h darüber |
| Warnung | nach 4 s Überschreitung, Wiederholung nach 30 s, höchstens 3 je Überschreitung, nie öfter als alle 20 s |
| Keine Warnung | Genauigkeit schlechter als 30 m, Lücke über 3 s, Tempo- oder Ortssprung, unbekanntes Limit |

Die Warnungen beruhen nur auf Limit und gemessenem Tempo. Es gibt keinen Bezug zu Messstellen.

## Tests (simulierte Fahrten)
50→30, 30→20, Zeitlimit innerhalb und außerhalb (auch Umschalten um 17:00 während der Fahrt), Richtungslimit, unbekannt, GPS-Schwankung, GPS-Sprung, ungenaue und veraltete Messung, Parallel- und Querstraße, kurzer Abschnitt, Wiederholung, Abbiegevorrang, Spielstraße, Bahnübergang und Schule. `node --test tests/*.test.mjs`: 195 von 195 grün (am 2026-12-22, mit dem damaligen Stand der anderen Pakete).

## Grenzen
- Was nicht oder falsch in OpenStreetMap steht, kennt die App nicht. Die Schilder gelten.
- Die Kachel-Daten aus Paket D lagen beim Testen noch nicht vor: Zuordnung nur mit nachgebauten Daten geprüft.
- Bewegliche Ferientage der einzelnen Schulen fehlen.
- Schulen sind nur ein Punkt (höchstens 80 m von der Strecke); ob der Eingang an dieser Straße liegt, ist unbekannt.
- Verkehrsberuhigt über `maxspeed=walk` oder Zonen-Angaben wird nur mit Straßendaten erkannt.
- Nur am iPhone prüfbar: Freischalten des Warntons, Stummschalter, Zusammenspiel mit Sprachausgabe, Musik und Bluetooth.

## Einbau (Paket U)
1. Daten: `kachelnFuer(strecke)` → `docs/daten/strassen/<x>_<y>.json` laden, alle Listen zusammenhängen, `ergaenze(strecke, liste)`. Ohne Daten `ergaenze(strecke, null)`. Nach jeder neuen Route wiederholen.
2. `const assistent = new Tempoassistent({ warnton, sprachwarnung, vorwarnung, gefahren, lautstaerke })`; die Eigenschaften lassen sich später direkt ändern.
3. Je Messung: erst `Ansager.pruefe`, dann `assistent.neu({ meter, kmh, genau, zeit, strecke, belegt })`. `kmh` aus `Tempofilter.stand()`, `zeit` = Zeit der Messung. `belegt: true`, solange eine Abbiegeansage läuft oder gerade kommt; die Sätze warten dann.
4. `ansage` = `{ text, art: 'voraus'|'warnung'|'gefahr', vorrang (2 vor 1), dauerS (geschätzt), lautstaerke }`. Abbiegeansagen haben immer Vorrang vor beiden.
5. Ton: im Fingertipp „Start“ `ctx = new AudioContext(); entsperreTon(ctx)`; bei `warnton === true` `spieleWarnton(ctx, lautstaerke)`.
6. Anzeige: `limit.art === 'spielstrasse'` → Zeichen „verkehrsberuhigt“, keine Zahl. `limit.kmh === null` sonst → „unbekannt“ bzw. `limit.grund`. Nicht bei „daneben“ (abseits der Route) aufrufen.
7. Das ersetzt `fahrt.limit` und die Schwelle `limit + 3` in `app.js`. `zeiten.js` und `tempo.js` in `sw.js` mit aufnehmen.
