# Messstellen vor Fahrtbeginn (Paket M)

Stand und Prüfdatum aller Links: **2026-12-22**. Keine Rechtsberatung.

## Rechtslage

[§ 23 Abs. 1c StVO](https://www.gesetze-im-internet.de/stvo_2013/__23.html): Wer ein Fahrzeug führt, darf kein Gerät betreiben oder betriebsbereit mitführen, das dafür bestimmt ist, Verkehrsüberwachung anzuzeigen. Bei Geräten mit anderen Zwecken (Handy) dürfen „die entsprechenden Gerätefunktionen nicht verwendet werden“. Verstoß: 75 € ([BKatV Nr. 247](https://www.gesetze-im-internet.de/bkatv_2013/anlage.html)), dazu nach allgemeiner Darstellung 1 Punkt (nicht amtlich geprüft).

Das OLG Karlsruhe (2 ORbs 35 Ss 9/23, [Bericht von beck-aktuell](https://www.beck-aktuell.de/heute-im-recht/rechtsprechung/olg-karlsruhe-fahrer-muss-bei-nutzung-einer-blitzer-app-durch-beifahrerin-zahlen-2023-02-17)) hat entschieden: Es genügt, wenn der Fahrer die App eines Beifahrers für sich nutzt. Gerichte legen das Verbot also weit aus.

**Folgen für die App (vorsichtige Auslegung):**
- Die Liste ist nur vor der Fahrt da. Während der Fahrt gibt es keine Anzeige, Warnung, Stimme, Kartenmarke oder Benachrichtigung.
- Gilt auch für Beifahrer am selben Gerät.
- Auch an der Ampel und im Stau bleibt sie zu. (§ 23 Abs. 1b zeigt für das Handyverbot: das Ruhen des E-Antriebs ist kein Ausschalten. Ob das für Abs. 1c genauso gilt, steht dort nicht.)
- Gespeicherte Daten: Das Gesetz verbietet das *Verwenden* der Funktion, zum bloßen Speichern sagt es nichts. Trotzdem legt die App keine Messstellen auf dem Gerät ab (nur Zeitpunkte des letzten Abrufs) und leert sie beim Sperren aus Arbeitsspeicher und Anzeige.

**Offene Fragen** (nicht geklärt):
- Ist das Ansehen *vor* der Fahrt sicher erlaubt? Das Verbot richtet sich an den, der ein Fahrzeug führt. Eine ausdrückliche Regelung oder Entscheidung dazu habe ich nicht gefunden.
- Reicht eine App, die die Funktion zwar enthält, aber sperrt? Oder gilt sie schon als „betriebsbereit mitgeführt“? Für Handys greift nach dem Wortlaut Satz 3 (Funktion nicht verwenden), sicher entschieden ist es nicht.
- Die amtliche Begründung der Verordnung konnte ich nicht lesen (Abruf schlug fehl).

## Quellen

| Quelle | Inhalt | Aktualität, Genauigkeit | Lizenz / Bedingungen | Direkt im Browser | Entscheidung |
|---|---|---|---|---|---|
| [OpenStreetMap](https://www.openstreetmap.org/copyright/de) ([Kamera](https://wiki.openstreetmap.org/wiki/Tag:highway%3Dspeed_camera), [Relation](https://wiki.openstreetmap.org/wiki/Relation:enforcement)) | feste Blitzer, Rotlicht, Abschnitt; `maxspeed`, `direction`; ganz Deutschland | von Freiwilligen, Lücken möglich, Koordinaten meist genau | ODbL, kostenlos, Namensnennung | über gebaute Datei (Paket D) | **genutzt** |
| [Stadt Essen, Open Data](https://opendata.essen.de/dataset/geschwindigkeits%C3%BCberwachungen-2026) | angekündigte mobile Kontrollen je Tag, nur Straßennamen | wöchentlich; Liste KW 52/2026 hat falsche Datumsangaben | [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0), Jahrgänge 2019 und 2020 „geschlossen“ | **nein (kein CORS)** | **genutzt** über Wochen-Datei |
| Stadt Bottrop, Blitzerstandorte (WFS, [GovData](https://www.govdata.de/suche?q=Blitzerstandorte+Bottrop)) | Verzeichnis mit Koordinaten, Tempo, Richtung; feste und mögliche mobile Stellen | Datensatz zuletzt 11/2026 geändert; alle festen Anlagen dort als „nicht aktuell“ markiert, 12 leere Einträge | [dl-de/zero-2-0](https://www.govdata.de/dl-de/zero-2-0) | ja | **genutzt**, mobile Stellen nur als „möglich“ |
| Kreis Wesel ([Open.NRW](https://open.nrw/)) | Verzeichnis ohne Koordinaten | Dateien von 11/2024 | „other-closed“, unklar | nein | nicht genutzt |
| Stadt Wesel, Kreis Kleve | Verzeichnisse, Rand der Region | gemischt | Wesel „other-closed“; Kleve Zero, Abruf teils HTTP 403 | Wesel nein | nicht genutzt |
| [Stadt Bochum](https://www.bochum.de/Aktuelle-Pressemeldungen/Stadt-Bochum-kontrolliert-Geschwindigkeit) | Pressetext mit Straßen je Tag | die Seite zeigte eine Meldung von **Juni 2023** | keine offene Lizenz gefunden | ja, aber Fließtext | nicht genutzt (kein Auslesen) |
| Dortmund, Gelsenkirchen, Herne, Duisburg, Kreis Recklinghausen, Ennepe-Ruhr | – | in GovData, Open.NRW und Websuche keine maschinenlesbare Liste gefunden (nicht jede Stadtseite geprüft) | – | – | keine |
| [Polizei NRW](https://polizei.nrw/) | mobile Kontrollen | nicht prüfbar: Abruf HTTP 403 | nicht gelesen | – | nur Link |
| [Mobilithek](https://mobilithek.info/) | Mobilitätsdaten; offene Sätze erscheinen auch in GovData | für das Ruhrgebiet nichts Zusätzliches gefunden | Bedingungen nicht lesbar; Abonnements brauchen ein Konto | – | nicht genutzt |
| [SCDB.info](https://www.scdb.info/de/terms_of_use/) | weltweite Datenbank, fest und teils mobil | gepflegt | bezahltes Konto, nur privat, Weitergabe ohne Zustimmung untersagt | nein | nicht zulässig |
| [Blitzer.de](https://www.blitzer.de/agb/) | Meldungen in Echtzeit | sehr aktuell | AGB verbieten Weitergabe und Verarbeitung der Daten ohne Lizenz | – | nicht zulässig |
| [POIbase](https://pilot.poibase.com/pb/home/shop/termsOfUse) (Stand 2018) | Blitzerdaten | unbekannt | Nutzung an Registrierung und die eigene Software gebunden | – | nicht zulässig |

**Abrufhäufigkeit:** Für Essen und Bottrop ist keine Grenze genannt gefunden. Die App fragt nur beim Öffnen der Ansicht, höchstens einmal pro Sekunde und Dienst. Essen: die Datei höchstens wöchentlich bauen.

## Entscheidung

- **Mobile Kontrollen:** Eine zulässige, direkt abrufbare Quelle mit aktuellen Ankündigungen für das Ruhrgebiet gibt es nach dieser Suche **nicht**. Essen geht nur über den Umweg `node werkzeug/auswahl-messstellen.mjs --termine docs/daten/messstellen-termine.json` (wöchentlich, dann veröffentlichen). Polizei: nur Link.
- **Fahrtsperre:** Zu ist der Normalfall. Offen nur nach bewusster Bestätigung, höchstens 10 Minuten. Navigation, Probefahrt oder erkannte Fahrt (ab 9 km/h, 5 s, mit echter Ortsänderung) sperren, auch über ein Neuladen. Wieder auf nach 5 Minuten ohne Bewegung **und** Bestätigung. 5 Minuten, weil Ampeln kürzer sind; lange Staus deckt die Bestätigung ab.
- **Ohne GPS:** dieselbe Regel, nur die Bestätigung sichert dann. So kann man zu Hause nachsehen, ohne den Standort freizugeben.
- **Alter:** Ankündigungen verschwinden nach ihrem Tag; befristete Meldungen ohne Enddatum gelten höchstens 14 Tage.

## Grenzen

- Keine Meldung heißt nicht, dass keine Kontrolle stattfindet.
- Die Sperre erkennt Fahrt nur, solange die App läuft und GPS bekommt (genauer als 50 m). Wer beim Fahren ohne GPS „Ich fahre nicht“ tippt, hebelt sie aus.
- Schrittverkehr unter 9 km/h wird nicht als Fahrt erkannt.
- Alle Schwellen sind Schätzungen. Getestet nur simuliert (`tests/messstellen.test.mjs`), dazu am 2026-12-22 ein echter Abruf am PC: 141 Straßen Essen, 26 Einträge Bottrop. Keine Testfahrt, nicht im Browser oder auf dem iPhone geprüft.
- OSM-Daten sind erst da, wenn Paket D `docs/daten/messstellen.json` gebaut hat.
- Koordinaten aus OSM und Stadtverzeichnis können dieselbe Anlage doppelt zeigen (Zusammenführung nur bis 60 m).
