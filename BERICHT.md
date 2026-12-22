# Bericht: 45er Navi, Version 2.0

Stand: 22.12.2026, Branch `entwicklung`. **Nichts davon ist veröffentlicht.** (Nachtrag: Fehler 8 bis 11 kamen nach dem ersten Bericht dazu.)

## Kurz gesagt

- Die App läuft im Browser am PC. 155 automatische Tests sind grün.
- Alles Ausprobieren war **am PC mit nachgestelltem GPS**. Routen, Suche, Karte und Wetter kamen von den echten Diensten.
- **Nichts wurde am iPhone, im Auto oder im Verkehr getestet.**
- Meine Einschätzung: Für einen vorsichtigen ersten Test am iPhone kann man sie veröffentlichen. Für „ich verlasse mich darauf“ ist es zu früh.

## 1. Ursprünglicher Stand

Der erste Prototyp (auf `main`, noch online) konnte: Start und Ziel suchen, eine Route ohne Autobahn und Kraftfahrstraße rechnen, losfahren oder eine Probefahrt machen, Ansagen vorlesen, Tempo und Tempolimit zeigen, neu rechnen beim Verfahren und die Fahrzeit etwas dazulernen. Er bestand aus wenigen Dateien und hatte keinen Offline-Betrieb, keine Reichweite und keine gespeicherten Orte.

## 2. Gefundene und behobene Fehler

Diese Fehler kamen beim Gesamttest heraus:

| Nr. | Was passierte | Behoben | Eigener Test |
|---|---|---|---|
| 1 | Beim Weiterfahren nach einem Neustart wurde die gespeicherte Route ungeprüft übernommen. Eine neue Sperre auf dem Weg blieb unbeachtet. | Die Route wird neu geprüft. Liegt eine Sperre auf dem Rest, sucht die App einen Umweg. | ja |
| 2 | Wer mehr als etwa 100 m neben jeder Straße stand (Parkplatz, Park), löste alle 12 Sekunden eine neue Anfrage und Ansage aus. | Neu gerechnet wird erst nach 50 m Bewegung. | ja |
| 3 | Bei wenig Akku lagen zwei Beschriftungen übereinander, und zwei Anzeigen nannten verschiedene Kilometer (14 und 13 km). | Beschriftung verschoben, überall derselbe Wert beim heutigen Wetter. | ja, für die Zahlen |
| 4 | Nach „Weiterfahren“ fehlte die Außentemperatur. Die Reichweite war dadurch etwas zu hoch. | Temperatur wird auch dann geholt. | nein |
| 5 | Die gestrichelte Linie zum Parkplatz blieb in der Routenansicht stehen. | Wird beim Planen entfernt. | nein |
| 6 | Eine zweite Reichweitenberechnung brach die erste nicht ab, beide liefen weiter. | Die alte wird abgebrochen. | nein |
| 7 | Datenschutztext und Quellenangaben waren unvollständig, die Lizenz zum BRouter-Profil fehlte. | Ergänzt. | – |
| 8 | „Straße voraus gesperrt“ ohne Erfolg (offline, Dienst weg): Die Meldung verschwand bei der nächsten GPS-Messung, es wurde nicht neu versucht. Die Linie führte ohne Hinweis durch die Sperre. Dasselbe beim Weiterfahren. | Meldung bleibt, neue Versuche mit wachsender Pause, bis man vorbei ist. | ja |
| 9 | Wurde gesperrt, während schon neu gerechnet wurde, kannte die laufende Anfrage die Sperre nicht. | Die laufende Anfrage wird abgebrochen und neu gestellt. | ja, für den Abbruch |
| 10 | Ein neuer Versuch aus der gesperrten Stelle heraus hätte eine Route hindurch ohne Hinweis gebracht. | Der Hinweis bleibt, solange die Linie hindurchführt. | ja |
| 11 | „Weiterfahren“ vor dem ersten GPS-Signal: Fehler in der Karte, weil das Autosymbol noch keinen Ort hatte. | Ort wird zuerst gesetzt. | ja |

Die Fehler 8 und 9 hat die Sitzung aus Paket E beim Lesen des Codes gemeldet. Geprüft und behoben wurden sie danach, mit nachgestelltem GPS und abgeschaltetem Routendienst.

Die Fehler 4 bis 6 liegen im Teil, der die Oberfläche verbindet (`app.js`). Dafür gibt es keine automatischen Tests.

**Einmal beobachtet, nicht wiederholbar:** Nach mehrmaligem Neuladen standen die Einstellungen wieder auf den Grundwerten. Ein gezielter Versuch (exportieren, ändern, importieren, neu laden) speicherte alles richtig. Die Ursache ist offen. Am iPhone darauf achten.

**Ungeklärt:** In einem Testlauf meldete die Kartenbibliothek im Testfenster sehr oft denselben internen Fehler. Nach dem Neuladen und beim Wechsel zwischen Tag und Nacht kam er nicht wieder. Bleibt die Karte am iPhone einmal stehen, die App neu öffnen und das notieren.

**Keine Fehler:** Eine schwarze Karte im Testfenster kam vom versteckten Fenster. Eine einzelne Fehlermeldung von brouter.de war Serverüberlastung, die App versucht es dann selbst noch einmal.

## 3. Wie eine Route berechnet wird

1. Die App schickt Start, Ziel und das eigene Fahrzeugprofil `auto45.brf` an den Dienst BRouter. Das Profil verbietet Autobahnen, Kraftfahrstraßen und gesperrte Wege.
2. Die Antwort wird **in der App ein zweites Mal geprüft** (`docs/pruefung.js`), Abschnitt für Abschnitt nach den Kartendaten. Fehlen Daten zu einem Stück, gilt die Route als abgelehnt.
3. Ist etwas verboten, setzt die App dort eine kleine Sperre und rechnet neu (höchstens 3-mal). Klappt es nicht, gibt es **keine** Route, sondern eine Meldung.
4. Ergebnis ist „geprüft“ oder „unsicher“. Unsicher heißt zum Beispiel Privatweg, Feldweg oder vermutete Kraftfahrstraße. Solche Stellen werden auf der Karte markiert und unterwegs angesagt.

Diesen Weg nehmen alle Routen: Start der Fahrt, Neuberechnung, Zwischenziele, Sperren, Rückfahrt und Reichweitenansicht. Eine gespeicherte Route wird vor dem Weiterfahren erneut geprüft. Ich habe im Code nach einem anderen Weg auf die Karte gesucht und keinen gefunden.

## 4. Neue Funktionen

- Bis zu vier Routenarten (schnell, kurz, sparsam, entspannt), Zwischenziele, eigene Sperrstellen
- Neue Oberfläche: großes Tempo unten rechts („–“ bei schlechtem GPS), Abbiegeschild, Ankunft, Restzeit, Restweg, Reichweite
- Straßennamen in den Ansagen (aus den Kartendaten), Ansagehäufigkeit, Tempowarnung
- Reichweite schätzen mit Höhen und Temperatur, Ampel auch für die Rückfahrt, Reichweite auf der Karte in acht Richtungen, Lernen aus dem Akkustand
- Zuhause, Schule, Favoriten, letzte Ziele, Parkplatz merken, Rückfahrt
- Fahrtenbuch mit Statistik (aus, bis man es einschaltet)
- Unterbrochene Fahrt fortsetzen, Start der App ohne Internet
- Tag, Nacht, Querformat, Karte nach Norden oder Fahrtrichtung, Auto- oder Pfeilsymbol
- Export, Import und Löschen aller Daten

## 5. Eigene Ideen

**Schon eingebaut:**
- Die zweite Prüfung nach dem Routing, damit ein Fehler im Profil oder beim Server nicht durchrutscht.
- Neuberechnung um verbotene Stellen herum, statt die Route nur abzulehnen.
- Die Probefahrt schreibt nichts ins Fahrtenbuch und lernt nichts daraus.

**Nur Vorschläge, nicht eingebaut:**
- Nach den ersten Fahrten die Reichweitenschätzung mit dem echten Verbrauch vergleichen und die Annahmen in `docs/reichweite.js` anpassen.
- Fehlende Kraftfahrstraßen direkt in OpenStreetMap nachtragen. Davon haben alle etwas.
- Eine Liste „Stellen, die mir unterwegs komisch vorkamen“ zum späteren Nachsehen.

## 6. Aufbau

Reine Web-App ohne Framework und ohne Bauschritt. GitHub Pages liefert den Ordner `docs/` aus.

```
Bildschirm (app.js, oberflaeche.js, karte.js)
   │
Fahrtablauf (fahrt.js) ── GPS (gps.js) ── Ansagen (ansagen.js)
   │
Route holen (dienste.js) → Strecke bauen (strecke.js) → prüfen (pruefung.js)
   │
Reichweite (reichweite.js, fahrzeuge.js)   Speicher (speicher.js)   Offline (sw.js)
```

## 7. Dateien

| Datei | Aufgabe |
|---|---|
| `docs/index.html`, `style.css` | Seite, Aussehen, Datenschutztext |
| `docs/app.js` | verbindet alles |
| `docs/fahrt.js` | Ablauf der Fahrt: neu rechnen, Ankunft |
| `docs/karte.js`, `fahrzeugsymbol.js`, `oberflaeche.js` | Karte, Fahrzeugsymbol, Blätter und Zähler |
| `docs/dienste.js` | alle Anfragen ins Internet |
| `docs/strecke.js`, `pruefung.js` | Strecke aufbauen, Sperre prüfen |
| `docs/auto45.brf` | Fahrzeugprofil für BRouter |
| `docs/gps.js`, `ansagen.js` | Tempo und Position, Sprache |
| `docs/reichweite.js`, `fahrzeuge.js` | Reichweitenschätzung |
| `docs/speicher.js`, `sw.js` | Daten auf dem Gerät, Offline-Betrieb |
| `docs/manifest.webmanifest`, `icon.*` | App auf dem Home-Bildschirm |
| `tests/` | automatische Tests, `tests/online/` mit echten Diensten |
| `server.mjs` | kleiner Testserver für den PC |
| `ARBEIT.md`, `PLATTFORM.md`, `FAHRZEUG.md`, `TESTSTRECKEN.md` | Bauplan, iPhone und Dienste, Fahrzeugdaten, Teststrecken |

## 8. Testergebnisse

„Ausprobiert“ heißt: im Browser am PC, mit nachgestelltem GPS.

### Im Browser ausprobiert

| Was | Ergebnis |
|---|---|
| Suche, Ziel auf der Karte antippen, Routenwahl, Zwischenziel | in Ordnung |
| Losfahren, Probefahrt, Ansagen (als Text mitgelesen), Ankunft | in Ordnung. Die Probefahrt schrieb nichts in den Speicher |
| Tempo bei schlechtem und fehlendem GPS | „–“ mit Hinweis |
| GPS verboten | verständliche Meldung, eigener Start möglich |
| Offline während der Fahrt | alte Linie bleibt, keine Anfragen, danach neue Route |
| Neustart mitten in der Fahrt | Weiterfahren ohne neue Anfrage (nach Fehler 11) |
| Langes falsches Fahren | keine Dauerlast (nach Fehler 2) |
| Niedriger Akku, Ampel gelb und rot, Rückfahrt nur mit Laden | in Ordnung (nach Fehler 3) |
| Sperre setzen, umfahren, löschen | in Ordnung (nach Fehler 8 bis 10) |
| Parkplatz, Rückfahrt, gemerkte Orte | in Ordnung |
| Reichweitenansicht, einfach und hin und zurück | 8 Wege, mindestens 1 Sekunde Abstand |
| Fahrtenbuch ein, Eintrag, Statistik, Lernen aus dem Akku | in Ordnung. Dauer und Schnitt waren unecht, weil die Position gesprungen wurde |
| Alle Einstellungen, Export, Import, Löschen | in Ordnung (Export ohne echten Download) |
| Norden-Modus, Zentrieren, automatisches Zurück | in Ordnung |
| Unsichere Stelle auf der Karte | in Ordnung, Stelle künstlich eingefügt |
| Alle Dienste blockiert | Meldung und „Nochmal versuchen“, keine Linie |
| Hell, dunkel, hochkant (402×874), quer (874×402) | in Ordnung |
| Weniger Bewegung | nur der Teil im Programmcode, nicht die Systemeinstellung |
| Unterordner `/45er-navi/`, Start bei abgeschaltetem Server | in Ordnung |
| Update vom alten Prototyp | alte Einstellungen kommen mit |

### Nur durch automatische Tests abgedeckt

| Was |
|---|
| Fahrtenbuch ausgeschaltet schreibt nichts |
| Prüfregeln für verbotene Straßen im Einzelnen (Schilder, Einbahnstraße, Mindestgeschwindigkeit) |
| Sonderfälle beim GPS-Filter und bei den Ansagezeiten |

### Nicht geprüft

| Was |
|---|
| iPhone, Safari, „Zum Home-Bildschirm“ |
| Echte Fahrt, echtes GPS, echter Akkuverbrauch |
| Sprachausgabe zum Hören, Stummschalter, Bluetooth, Anruf |
| Bildschirm wachhalten |
| Karte ganz ohne Internet am iPhone |

## 9. Teststrecken

15 Strecken im Ruhrgebiet mit je bis zu vier Routenarten: **0 m Autobahn und 0 m Kraftfahrstraße laut Kartendaten.** Zum Vergleich fährt ein normales Auto-Profil mit „Autobahn vermeiden“ bei 5 von 15 Strecken über Kraftfahrstraßen. Diese Strecken sind berechnet, nicht gefahren. Alle Zahlen: [TESTSTRECKEN.md](TESTSTRECKEN.md).

In der fertigen App nachgerechnet, mit demselben Ergebnis:

| Strecke | km / min je Route | Prüfung |
|---|---|---|
| Lünen Hbf → Schwerte Bahnhof | 24,5/44 und 23,3/49 | geprüft |
| Essen Hbf → Düsseldorf Hbf | 37,2/69, 36,7/71 und 39,1/83 | geprüft |
| Hörde Bahnhof → Galopprennbahn | 6,5/18 und 6,3/19 | geprüft |

## 10. Kosten

**0 €.** Alle Dienste sind frei und ohne Schlüssel. Kosten entstünden erst bei einer App aus dem App Store (Apple: 99 USD im Jahr) oder einem eigenen Server. Beides ist nicht nötig. Näheres in [PLATTFORM.md](PLATTFORM.md).

## 11. Datenschutz und Dienste

| Dienst | Bekommt |
|---|---|
| brouter.de (Route) | IP, Start, Ziel, Zwischenziele, Sperrstellen, Fahrzeugprofil. Protokoll laut Betreiber 2 Wochen |
| photon.komoot.io (Suche) | IP, Suchtext, groben Standort |
| tiles.openfreemap.org (Karte) | IP, angesehenen Kartenausschnitt |
| api.open-meteo.com (Temperatur, abschaltbar) | IP, Ort auf etwa 10 km genau |
| GitHub Pages, unpkg.com | IP, angefragte Dateien |
| valhalla1.openstreetmap.de | nichts, solange `KONTAKT` in `docs/dienste.js` leer ist |

Orte, Sperren, Akku und Fahrtenbuch bleiben auf dem Gerät. Die Export-Datei enthält Adressen: nicht weitergeben.

Zwei Regeln der Dienste: Wer OpenFreeMap einbaut, muss mindestens 18 sein. Die freien Server sind für wenig Nutzung gedacht. Den Link also nicht breit verteilen.

## 12. Grenzen

- Fehlt eine Kraftfahrstraße in OpenStreetMap, kennt die App sie nicht.
- Mindestgeschwindigkeiten, zeitweise Sperren und Baustellen kennt sie nicht.
- Die Reichweite ist eine **Schätzung**. Am Fahrzeug ist nichts nachgemessen.
- Bei gesperrtem iPhone oder anderer App im Vordergrund gibt es keine Navigation.
- Neue Routen und Suche brauchen Internet. Der freie Routendienst ist manchmal langsam oder überlastet.
- Kein CarPlay, keine Staus.
- **Es gilt immer das Schild an der Straße.**

## 13. Test am iPhone (Checkliste)

Erst möglich, wenn die App veröffentlicht ist. Nicht beim Fahren bedienen.

- [ ] Nach dem Veröffentlichen 10 Minuten warten.
- [ ] Adresse in Safari öffnen → Teilen → „Zum Home-Bildschirm“. Danach nur vom Symbol starten. Wenn schon ein altes Symbol da ist: App ganz schließen und neu öffnen.
- [ ] Standort erlauben, „Genauer Standort“ an.
- [ ] Zuhause und Schule **erst in der installierten App** eintragen (Safari hat eigene Daten).
- [ ] Route planen, Probefahrt: Ansage hörbar? Auch mit Stummschalter, Musik, Bluetooth.
- [ ] 5 Minuten nicht berühren: Bleibt der Bildschirm an?
- [ ] Sperrtaste drücken, nach 1 Minute entsperren: Geht es weiter?
- [ ] Zu Fuß oder als Beifahrer: Stimmen Tempo, Position und Zeitpunkt der Ansagen?
- [ ] Erste Fahrt nur auf einer Strecke, die du kennst. Jedes Schild selbst prüfen.
- [ ] Akkustand vor und nach der Fahrt eintragen.
- [ ] Flugmodus, App neu öffnen: Startet sie?
- [ ] Nach einem Neustart: Sind Einstellungen und Orte noch da?
- [ ] Export machen und in „Dateien“ sichern.

## 14. Empfehlung zur Bereitstellung

Bei GitHub Pages bleiben, als Web-App auf dem Home-Bildschirm. Keine native App, solange „Ansagen bei gesperrtem Bildschirm“ nicht wirklich fehlt.

Zum Veröffentlichen muss `entwicklung` in `main` übernommen und hochgeladen werden. Das passiert erst auf deine ausdrückliche Entscheidung. Bis zu 10 Minuten lang zeigt die Seite dann noch die alte Version.

## 15. Nächste Schritte, nach Wichtigkeit

1. **Sicherungskopie** des Projekts anlegen. Der neue Stand liegt nur auf dem PC, nicht auf GitHub.
2. Entscheiden, ob veröffentlicht wird.
3. Checkliste am iPhone durchgehen.
4. Einige Fahrten aufschreiben und die Reichweite vergleichen.
5. Gefundene Kartenfehler in OpenStreetMap melden.
6. Falls der freie Routendienst zu oft ausfällt: eigenen BRouter-Server überlegen ([PLATTFORM.md](PLATTFORM.md), Abschnitt 4).

## Bilder

Aufgenommen am PC in iPhone-Größe, mit nachgestelltem Standort (Dortmund) und erfundenem Akkustand. Die Fahrbilder stammen aus der Probefahrt.

| Start | Routenwahl | Reichweite |
|---|---|---|
| ![Start](bilder/1-start.jpg) | ![Routenwahl](bilder/2-routenwahl.jpg) | ![Reichweite](bilder/6-reichweite.jpg) |

| Fahrt hell | Fahrt dunkel |
|---|---|
| ![Fahrt hell](bilder/3-fahrt-hell.jpg) | ![Fahrt dunkel](bilder/4-fahrt-dunkel.jpg) |

Querformat:

![Fahrt quer](bilder/5-fahrt-quer.jpg)
