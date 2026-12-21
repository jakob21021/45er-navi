# Teststrecken

Gemessen am 21.12.2026 mit dem freien Server brouter.de (BRouter 1.7.11-beta), Höchsttempo 45 km/h, nur öffentliche Orte.
Alles hier ist **am Computer berechnet, nichts davon wurde gefahren**. Wiederholen: `node tests/online/strecken.mjs`, dann `node tests/online/bericht.mjs`.

## Ergebnis
- 15 Strecken, je bis zu vier Routenarten: **0 m Autobahn und 0 m Kraftfahrstraße laut Karte**, keine Route als „unsicher“ gemeldet.
- Zum Vergleich das normale Auto-Profil mit „Autobahn vermeiden“: Es fährt bei 5 von 15 Strecken über Kraftfahrstraßen, am längsten bei Lünen – Schwerte.
- Bei Ruhr-Universität – Witten benutzt das Auto-Profil 1.100 m Schnellstraße ohne Angabe, ob es eine Kraftfahrstraße ist. Unser Profil weicht ihr aus.

<!-- tabelle -->
| Nr. | Start → Ziel | Große Straßen in der Nähe (zur Orientierung, nicht gemessen) | Art | km | min | Prüfergebnis | Hinweise | Vergleich Auto „ohne Autobahn“ |
|---|---|---|---|---|---|---|---|---|
| 1 | Lünen Hauptbahnhof → Schwerte Bahnhof | neben der B236 | schnell | 24,5 | 44 | geprueft | – | 22,3 km, davon 11.789 m Kraftfahrstraße, 0 m Autobahn; unsicher: 25 m Ausgebaute Schnellstraße, vielleicht Kraftfahrstraße |
|  |  |  | kurz | 23,3 | 49 | geprueft | Zugleich die sparsamste Route |  |
| 2 | Essen Hauptbahnhof → Düsseldorf Hauptbahnhof | A52, B1, B7 | schnell | 37,2 | 69 | geprueft | Anliegerstraße an Start, Halt oder Ziel; Das Ziel liegt etwa 100 m neben der Straße | 37,6 km, davon 0 m Kraftfahrstraße, 0 m Autobahn |
|  |  |  | kurz | 36,7 | 71 | geprueft | Anliegerstraße an Start, Halt oder Ziel; Das Ziel liegt etwa 100 m neben der Straße; Zugleich die sparsamste Route |  |
|  |  |  | entspannt | 39,1 | 83 | geprueft | Anliegerstraße an Start, Halt oder Ziel; Das Ziel liegt etwa 100 m neben der Straße |  |
| 3 | Dortmund Hauptbahnhof → Hagen Hauptbahnhof | B54, A45 | schnell | 19,9 | 36 | geprueft | Zugleich die kürzeste Route; Zugleich die sparsamste Route | 22,1 km, davon 7.532 m Kraftfahrstraße, 0 m Autobahn; unsicher: 54 m Ausgebaute Schnellstraße, vielleicht Kraftfahrstraße |
|  |  |  | entspannt | 20,4 | 42 | geprueft | – |  |
| 4 | Bochum Hauptbahnhof → Dortmund Hauptbahnhof | A40, B1 | schnell | 18,9 | 36 | geprueft | Der Start liegt etwa 70 m neben der Straße; Zugleich die kürzeste Route; Zugleich die sparsamste Route | 20,5 km, davon 5.015 m Kraftfahrstraße, 0 m Autobahn; unsicher: 42 m Ausgebaute Schnellstraße, vielleicht Kraftfahrstraße |
|  |  |  | entspannt | 19,4 | 37 | geprueft | Der Start liegt etwa 70 m neben der Straße |  |
| 5 | Castrop-Rauxel Hauptbahnhof → Recklinghausen Hauptbahnhof | B235, A2 | schnell | 11,8 | 19 | geprueft | – | 11,8 km, davon 0 m Kraftfahrstraße, 0 m Autobahn |
|  |  |  | kurz | 11,4 | 20 | geprueft | Zugleich die sparsamste Route |  |
|  |  |  | entspannt | 11,8 | 22 | geprueft | – |  |
| 6 | Castrop-Rauxel Hauptbahnhof → Ruhr Park Bochum | Ziel neben A40 und A43 | schnell | 11,3 | 23 | geprueft | – | 11,3 km, davon 0 m Kraftfahrstraße, 0 m Autobahn |
|  |  |  | kurz | 10,9 | 25 | geprueft | Zugleich die sparsamste Route |  |
|  |  |  | entspannt | 11,3 | 27 | geprueft | – |  |
| 7 | Herne Bahnhof → Essen Hauptbahnhof | A42, A40 | schnell | 20,6 | 41 | geprueft | Zugleich die kürzeste Route | 20,8 km, davon 0 m Kraftfahrstraße, 0 m Autobahn |
|  |  |  | sparsam | 20,8 | 45 | geprueft | – |  |
| 8 | Witten Hauptbahnhof → Technische Universität Dortmund | A44, A45, B1 | schnell | 9,4 | 18 | geprueft | Zugleich die kürzeste Route; Zugleich die sparsamste Route | 9,4 km, davon 0 m Kraftfahrstraße, 0 m Autobahn |
|  |  |  | entspannt | 10 | 21 | geprueft | – |  |
| 9 | Ruhr-Universität Bochum → Witten Hauptbahnhof | A43, A448 | schnell | 7,3 | 16 | geprueft | – | 7,4 km, davon 0 m Kraftfahrstraße, 0 m Autobahn; unsicher: 1100 m Ausgebaute Schnellstraße, vielleicht Kraftfahrstraße |
| 10 | Recklinghausen Hauptbahnhof → Haltern am See Bahnhof | A43, B51 | schnell | 15,9 | 25 | geprueft | – | 18 km, davon 0 m Kraftfahrstraße, 0 m Autobahn |
|  |  |  | kurz | 15,9 | 26 | geprueft | Zugleich die sparsamste Route |  |
|  |  |  | entspannt | 16,7 | 29 | geprueft | – |  |
| 11 | Essen Hauptbahnhof → Bottrop Hauptbahnhof | B224, A42 | schnell | 9,8 | 19 | geprueft | – | 9,8 km, davon 0 m Kraftfahrstraße, 0 m Autobahn |
|  |  |  | kurz | 9,7 | 20 | geprueft | Zugleich die sparsamste Route |  |
|  |  |  | entspannt | 11,7 | 29 | geprueft | – |  |
| 12 | Westfalenpark Dortmund → Dortmund Airport | B1, B236, B54 | schnell | 13 | 24 | geprueft | Der Start liegt etwa 240 m neben der Straße | 11,3 km, davon 7.293 m Kraftfahrstraße, 0 m Autobahn; unsicher: 31 m Ausgebaute Schnellstraße, vielleicht Kraftfahrstraße |
|  |  |  | kurz | 12,3 | 26 | geprueft | Der Start liegt etwa 240 m neben der Straße; Zugleich die sparsamste Route |  |
|  |  |  | entspannt | 12,6 | 28 | geprueft | Der Start liegt etwa 240 m neben der Straße |  |
| 13 | Dortmund-Hörde Bahnhof → Galopprennbahn Dortmund | B236-Tunnel, B1 | schnell | 6,5 | 18 | geprueft | Das Ziel liegt etwa 260 m neben der Straße | 8,3 km, davon 3.661 m Kraftfahrstraße, 0 m Autobahn |
|  |  |  | kurz | 6,3 | 19 | geprueft | Das Ziel liegt etwa 260 m neben der Straße; Zugleich die sparsamste Route |  |
| 14 | Zeche Zollverein Essen → Messe Essen | A40, B224, A52 | schnell | 8,4 | 18 | geprueft | Der Start liegt etwa 70 m neben der Straße; Das Ziel liegt etwa 140 m neben der Straße | 8,4 km, davon 0 m Kraftfahrstraße, 0 m Autobahn |
|  |  |  | kurz | 8,4 | 18 | geprueft | Der Start liegt etwa 70 m neben der Straße; Das Ziel liegt etwa 140 m neben der Straße; Zugleich die sparsamste Route |  |
|  |  |  | entspannt | 8,6 | 19 | geprueft | Der Start liegt etwa 70 m neben der Straße; Das Ziel liegt etwa 140 m neben der Straße |  |
| 15 | Veltins-Arena Gelsenkirchen → ZOOM Erlebniswelt Gelsenkirchen | A2, A42, B226, B227 | schnell | 4,6 | 9 | geprueft | Anliegerstraße an Start, Halt oder Ziel; Der Start liegt etwa 150 m neben der Straße; Das Ziel liegt etwa 250 m neben der Straße; Zugleich die kürzeste Route; Zugleich die sparsamste Route | 4,6 km, davon 0 m Kraftfahrstraße, 0 m Autobahn |
|  |  |  | entspannt | 5,2 | 10 | geprueft | Anliegerstraße an Start, Halt oder Ziel; Der Start liegt etwa 150 m neben der Straße; Das Ziel liegt etwa 250 m neben der Straße |  |
<!-- ende -->

„geprueft“ heißt: Jeder Abschnitt wurde nach den Kartendaten kontrolliert. Es heißt nicht, dass die Schilder vor Ort geprüft wurden.
Die Minuten sind reine Fahrzeit ohne Stau und nicht mit einer echten Fahrt verglichen.

## Zusatzversuche am echten Server
| Versuch | Ergebnis |
|---|---|
| Persönliche Sperre (60 m) mitten auf Castrop-Rauxel – Recklinghausen | ohne 11,8 km, mit 12 km; neue Route bleibt 718 m von der Sperre weg |
| Zwischenziel Herne Bahnhof auf derselben Strecke | 17,7 km, Halt bei 9.007 m, 2 m neben dem Punkt, Hinweis vorhanden |
| Kleine Sperren (12 m) auf verbotene Stellen, absichtlich mit dem Auto-Profil, Hörde – Galopprennbahn | vorher 3.661 m Kraftfahrstraße, nach einer Neuberechnung 0 m |
| Profil auf dem Server abgelaufen (im Browser nachgestellt) | App lädt es selbst neu hoch, Route kommt |

## Auffälligkeiten
- Der freie Server bricht manchmal ab (`thread-priority-watchdog`). Die App wiederholt dann. Eine Alternative kann trotzdem fehlen, die übrigen bleiben.
- Die Art „kurz“ wurde bei Essen – Düsseldorf anfangs immer abgebrochen (5 von 5). Mit angepassten Suchwerten im Profil klappte sie in 4 von 6 Einzelversuchen; die drei anderen Arten lieferten vorher und nachher dieselbe Route.
- Ein unbekanntes Profil beantwortet der Server mit einem leeren „500“ statt einer Meldung.
- Bei großen Zielen (Park, Zoo, Rennbahn) liegt der Suchpunkt bis zu 260 m neben der nächsten erlaubten Straße. Die App meldet das ab 60 m.
- Essen – Düsseldorf: Eine frühere Messung nannte 10.765 m Kraftfahrstraße für das Auto-Profil, diese hier 0 m. Die Ursache ist nicht geklärt, vermutlich andere Start- und Zielpunkte.

## Unsicherheiten
- **Mindestgeschwindigkeit** (Zeichen 275): fehlt in den Daten von BRouter. Unsere Prüfung kann sie auswerten, bekommt sie aber nie geliefert.
- **Sperren zu bestimmten Zeiten** und tagesaktuelle Baustellen: fehlen in den Daten von BRouter.
- **Kraftfahrstraße, die in OpenStreetMap nicht als solche eingetragen ist**: Die App kann sie nur vermuten (Schnellstraße ohne Angabe über 50 km/h, Limit über 100, getrennte Fahrbahnen mit Limit 100). Mehrspurige Bundesstraßen unter 100 meldet sie nicht.
- Prüfung und Route nutzen dieselbe Quelle. Ein Fehler in OpenStreetMap trifft beide.
- Tempolimits rundet BRouter teilweise ab, zum Beispiel 5, 7 oder 15 auf 10 und 25 auf 20.
- Welche Route am wenigsten Strom braucht, ist eine Schätzung aus dem Fahrmodell von BRouter, nicht am Fahrzeug gemessen.
- Es gilt immer das Schild an der Straße.
