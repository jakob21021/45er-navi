# Fahrzeug und Reichweite

Stand der Recherche: 2026-12-21. Es gibt keine Verbindung zum Fahrzeug: Der Akkustand wird eingetippt, jede Prognose ist eine **Schätzung**. Noch nichts wurde im echten Fahrzeug nachgemessen.

## Opel Rocks-e

Quellen:
1. [ADAC-Autokatalog, Rocks Electric 03/22–05/25](https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/opel/rocks-electric/1generation/322469/) (Zweitquelle, direkt gelesen)
2. [Opel-Kurzanleitung „Do’s and Don’ts“, Modelljahr 26](https://store.opel.de/files/static/1cc3679a/DE_OpelRocks_MY26_Manual-1.pdf) (Hersteller, direkt gelesen; gilt für den Nachfolger „Rocks“)
3. [Opel-Pressemappe Rocks-e](https://www.media.stellantis.com/em-en/opel/press/opel-rocks-e-press-kit) (Hersteller; die Seite sperrt automatischen Abruf, nur über die Websuche gesehen)

| Merkmal | Wert | Quelle |
|---|---|---|
| Klasse | L6e (leichtes Vierradfahrzeug) | 1 |
| Höchstgeschwindigkeit | 45 km/h | 1, 2 |
| Akku | 5,4 kWh netto, 7,0 kWh brutto. Andernorts oft 5,5 kWh | 1 |
| Reichweite | bis 75 km nach WLTP | 1, 3 |
| Leergewicht | 471 kg mit Akku. Ob ein Fahrer mitgezählt ist, ist unbekannt | 1, 3 |
| Zulässiges Gesamtgewicht | 700 kg | 1 |
| Laden | festes Ladekabel für die Haushaltssteckdose, Ladesäule nur mit Adapter | 2 |
| Anschluss laut ADAC | Typ 2 (passt nicht zu Quelle 2; am eigenen Auto nachsehen) | 1 |
| Ladeleistung, Ladezeit | 2,3 kW, 210 min von 0 auf 100 % | 1 |
| Laden bei Kälte | unter −5 °C Akkutemperatur kein Laden, unter 5 °C langsamer | 2 |
| Fahren bei Kälte | Tempo kann gedrosselt werden („Schildkrötenmodus“), auch bei wenig Akku und großen Höhenunterschieden | 2 |
| Maße | 2410 × 1390 × 1520 mm (L × B × H) | 1 |

**Unbekannt:** Verbrauch bei Kälte speziell beim Rocks-e, Stromverbrauch der Heizung, Rückgewinnung bergab, Wirkungsgrad des Antriebs, Genauigkeit der Restreichweiten-Anzeige.

Weitere 45er kommen als neuer Eintrag in `docs/fahrzeuge.js` dazu.

## Rechenmodell (`docs/reichweite.js`)

Alles steht als `ANNAHMEN` oben im Code.

| Annahme | Wert | Begründung |
|---|---|---|
| Reichweite bei vollem Akku | 75 km, einstellbar, wird gelernt | Herstellerwert |
| Reserve | 10 km, einstellbar | Vorgabe |
| Bergauf | Lageenergie m·g·h mit 471 kg + 75 kg Fahrer | Physik; Fahrergewicht angenommen |
| Wirkungsgrad Akku → Rad | 0,75 | **Annahme**, nicht belegt |
| Höhenwellen unter 5 m | zählen nicht | Messrauschen der Höhendaten (**Annahme**) |
| Bergab | im angezeigten Wert keine Gutschrift, nur im günstigen Fall die Hälfte | Rückgewinnung nicht belegt, lieber vorsichtig |
| Kälte | ab 20 °C nichts, −7 °C und kälter 12 % weniger Reichweite, dazwischen linear | [AAA 2019](https://www.ace.aaa.com/content/ace-www/en/automotive/advocacy/how-weather-temperature-affects-electric-vehicle-range-decrease.html): 12 % bei −7 °C ohne Heizung, gemessen an **anderen, größeren E-Autos**. Linear ist angenommen |
| Heizung | kein Zuschlag, nur 10 % mehr Spielraum | kein Wert für dieses Auto. Die [41 % aus der AAA-Studie](https://newsroom.aaa.com/2019/02/cold-weather-reduces-electric-vehicle-range/) gelten für Innenraumheizungen großer E-Autos und sind nicht übertragbar |
| Häufiges Anfahren | kein Zuschlag; über 50 % Wohngebiet 5 % mehr Spielraum | kein belegter Faktor |
| Laden am Ziel | gleichmäßig, 210 min für 100 % | **Vereinfachung**, das letzte Stück lädt meist langsamer |

**Spielraum** (Anteil am Bedarf, freie Schätzwerte): Grund 15 %, ab 5 gelernten Fahrten 10 %. Dazu je 5 % ohne Höhendaten, ohne Temperatur, unter 10 °C (unter 0 °C 10 %), bei Eingabe in km, viel Wohngebiet; 10 % mit Heizung; höchstens 45 %.

**Ampel:** grün = die Reserve bleibt auch im ungünstigen Fall. Gelb = man kommt an, die Reserve wird angegriffen. Rot = im ungünstigen Fall reicht es nicht. Die Rückfahrt hat eine eigene Ampel für Hin und Zurück ohne Laden.

**Eingabe in km:** Die Anzeige des Autos wird übernommen. Ist die eigene Reichweite kleiner als 75 km, wird sie anteilig gekürzt, nie verlängert. Prozent sind genauer.

## Lernen
- Aus Akkustand vorher, nachher und Kilometern; auf warmes Wetter umgerechnet, Berge über `bedarfKm`.
- Verworfen werden: geladen oder Akkustand gestiegen, weniger als 10 % Verbrauch oder 5 km, Ergebnis außerhalb 37,5–105 km (Tippfehler).
- Gerechnet wird der mittlere Wert (Median) der letzten 10 Fahrten, anfangs gemischt mit dem eingestellten Wert (Gewicht n/(n+3)).
- Ab 3 Fahrten in derselben Jahreszeit (Okt.–März / April–Sept.) zählen nur diese.
- Unbemerktes kurzes Nachladen kann nicht erkannt werden, solange das Ergebnis glaubhaft bleibt.

## Reichweitenkarte
`reichweitenZiele` fragt in 8 Richtungen je eine Route an (mit der 45er-Routenfunktion, also ohne Autobahn und Kraftfahrstraße) und schneidet sie dort ab, wo der Akku abzüglich Reserve und Spielraum endet. Mit Rückfahrt wird der echte Rückweg nachgefragt.

- Ergebnis: bis zu 8 Punkte mit ihrem Weg. **Keine Fläche**; zwischen den Wegen ist nichts geprüft und darf auch nicht so gezeichnet werden.
- Anfragen: 8 ohne, etwa 16–24 mit Rückfahrt, mindestens 1,1 s Abstand, Abbruch nach 3 Fehlschlägen. Nur auf Knopfdruck aufrufen.
- Nur mit simuliertem Routendienst getestet, noch nie gegen BRouter.
- Verworfen: fertige Isochronen über den FOSSGIS-Server (Valhalla) verlangen eine [Kontakt-Mail](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/), und die sichere Sperre der Kraftfahrstraßen dort ist ungeprüft. Das ganze Straßennetz im 40-km-Umkreis herunterzuladen wäre zu viel für freie Server.
- Später besser, aber aufwendiger: eigener kleiner Straßennetz-Auszug für die Region im Projekt und die Suche direkt auf dem Gerät.

## Außentemperatur: Open-Meteo
- Ohne Schlüssel. [Bedingungen](https://open-meteo.com/en/terms): nur nicht-kommerziell (private App ohne Werbung und Abo), unter 10 000 Abrufe am Tag, 5 000 pro Stunde, 600 pro Minute.
- [Lizenz CC BY 4.0](https://open-meteo.com/en/licence): in der App „Wetterdaten: Open-Meteo.com“ mit Link nennen.
- `temperaturAnfrage(punkt)` rundet die Position auf 0,1 Grad (etwa 10 km). Der Dienst sieht trotzdem die IP-Adresse.

## Für den Einbau (Paket E)
- `prognose({ strecke, rueck?, stand, fahrzeug?, reichweiteVoll?, reserveKm?, temperatur?, heizung?, historie?, gefahrenMeter? })`; bei Unsinn gibt es einen `RangeError` mit deutschem Text zum Anzeigen.
- `stand` gilt am Start der Strecke. Unterwegs nur `gefahrenMeter` erhöhen; nach einer Neuberechnung `{ prozent: jetztProzent }` mit der neuen Strecke übergeben.
- Zusätzlich zur Schnittstelle im Ergebnis: `jetztProzent`, `laden`, `unsicherheit`, `reichweiteVoll`.
- `reichweitenZiele({ start, route: berechne, stand, mitRueckfahrt, … , signal })`.
- `historie` über Paket D speichern; `lerne` gibt in `letzte.grund` zurück, warum eine Fahrt nicht zählte.
- `docs/fahrzeuge.js` und `docs/reichweite.js` in die Offline-Liste (`sw.js`) aufnehmen.
