# Verkehr und Wetter (Paket V)

**Nachtrag 22.12.2026:** Die Bochumer Baustellen sind seit der Veröffentlichung von 3.0 abgeschaltet, weil sich die Angaben zur Lizenz widersprechen. Unten steht der Stand der Entwicklung.

## Kurz
Die App kann ohne Konto, Schlüssel und Kosten abrufen: **Wetterwarnungen** (DWD), **Hochwasserwarnungen** (LHP) und **Baustellen in Bochum, Dortmund und Herne**.
**Nicht abgedeckt:** Baustellen in Essen, Gelsenkirchen, Kreis Recklinghausen und allen anderen Orten. Staus, Unfälle und kurzfristige Polizeisperrungen auf Stadtstraßen liefert keine dieser Quellen.

## Quellen (alle geprüft am 2026-12-22)
CORS = direkt aus dem Browser abrufbar.

| Quelle | Lizenz | Schlüssel | CORS | Aktualität | Nutzen im Ruhrgebiet | Entscheidung |
|---|---|---|---|---|---|---|
| [DWD Warnungen (GeoServer WFS)](https://maps.dwd.de/geoserver/dwd/ows) · [Rechtliches](https://www.dwd.de/DE/service/rechtliche_hinweise/rechtliche_hinweise_node.html) | CC BY 4.0, Quelle nennen | nein | ja | laufend | Glätte, Schnee, Starkregen, Gewitter, Sturm, Nebel je Gemeinde | **eingebaut** |
| [Länderübergreifendes Hochwasserportal](https://www.hochwasserzentralen.de/developers/) | CC BY 4.0, Quelle und Stand nennen | nein | ja | laufend (Schnittstelle heißt „1.0 beta“) | Warngebiete, keine einzelnen Straßen | **eingebaut** |
| [Bochum Baustellen](https://geoservicekkm.bochum.de/arcgis/rest/services/maponline/Baustellen/MapServer) | widersprüchlich: open.nrw „CC Zero“, Ruhr-Portal „other-closed“ | nein | ja | Stand nicht angegeben; 138 Teilstücke | Linien mit „Vollsperrung Fahrbahn“ | **eingebaut** |
| [Dortmund Baustellen tagesaktuell](https://open-data.dortmund.de/explore/dataset/fb66-baustellen-tagesaktuell/) | DL Zero 2.0 | nein | ja | täglich; 98 Einträge | nur ein Punkt je Baustelle, Freitext | **eingebaut** (nur Anzeige) |
| [Herne Baustellen (WFS)](https://geodaten.herne.de/geoserver/verkehr/baustellen) | DL Zero 2.0 | nein | ja | Stand nicht angegeben; 10 Einträge | Linien mit Einschränkung | **eingebaut** |
| [NRW Arbeitsstellen außerhalb der Autobahnen (Mobilithek)](https://mobilithek.info/offers/648508602333433856) | DL Zero 2.0 | **Konto und Freigabe durch den Anbieter** (laut Angebotsdaten) | nicht geprüft | minütlich | wäre die beste Ergänzung, auch für Essen und Recklinghausen | nicht eingebaut |
| [Verkehr.NRW](https://www.verkehr.nrw/) | Nutzungsbedingungen der Seite | – | – | laufend | Kartenportal, keine dokumentierte offene Schnittstelle gefunden | nicht eingebaut (kein Scraping) |
| [Autobahn-API](https://autobahn.api.bund.dev/) | keine Angabe gefunden | nein | ja | laufend | **nur Autobahnen, für dieses Auto kaum nützlich** | nicht eingebaut |
| [NINA / warnung.bund.de](https://warnung.bund.de/) | – | nein | **nein** | laufend | Inhalte kommen über DWD und LHP | nicht möglich |
| [Pegelonline](https://www.pegelonline.wsv.de/) · [Bedingungen](https://www.pegelonline.wsv.de/gast/nutzungsbedingungen) | DL Zero 2.0 | nein | ja | alle paar Minuten | nur Wasserstände der Bundeswasserstraßen, sagt nichts über Straßen | nicht eingebaut |
| [Open-Meteo](https://open-meteo.com/en/terms) | frei für nicht-kommerzielle Nutzung, bis 10 000 Abrufe/Tag, CC BY 4.0 | nein | ja | stündlich | Messwerte, keine Warnungen | bleibt nur für die Temperatur |
| [Gelsenkirchen Baustellen](https://geodata.gelsenkirchen.de/medien/SB_Infrastruktur_DB/opendata/Baustelle_EPSG4326_json.zip) | DL Zero 2.0 (laut Portal) | nein | – | Datensatzname „2024“ | ZIP-Link gab beim Abruf 404 | nicht eingebaut |
| Essen, Kreis Recklinghausen | – | – | – | – | keinen offenen Baustellendatensatz gefunden | offen |

Die Suche nach Essen und Recklinghausen war kurz (Open.NRW, opendata.ruhr, Websuche). Duisburg hat einen Datensatz, den ich nicht fertig geprüft habe.

## Was angezeigt wird
- Nur Meldungen an der Strecke (Linie höchstens 15 m, Punkt höchstens 30 m daneben) oder im Kartenausschnitt.
- Abgelaufenes und noch nicht Gültiges fällt weg. Warnungen, die in den nächsten 6 Stunden beginnen, stehen als Hinweis da.
- Doppelte (gleiche Warnung für viele Gemeinden, mehrere Teilstücke einer Baustelle) werden zusammengefasst.
- Gehweg-, Radweg- und Bussperrungen ohne Wirkung auf die Fahrbahn fallen weg.
- Meldungen über Geschwindigkeitskontrollen werden verworfen.

## Wann die Route umfahren wird
Nur wenn alles zutrifft: amtliche Stadtmeldung, heute gültig, ausdrücklich Vollsperrung, keine Einschränkung auf „teil“, „halbseitig“, eine Richtung oder bestimmte Uhrzeiten, und eine gemeldete Linie von mindestens 15 m. Dann entstehen Kreise mit 12 m Radius auf der Linie. Das kommt nur zu den 45er-Regeln hinzu.
Dortmund, DWD und Hochwasser sperren nie, sie werden nur angezeigt.

## Aktualisierung
Abruf nur, wenn die App danach fragt. Zwischenspeicher im Arbeitsspeicher: DWD 5 Minuten, Hochwasser 10 Minuten, Baustellen 60 Minuten. Nach einem Fehler 1 Minute Pause. Fällt eine Quelle aus, werden bis zu 6 Stunden alte Daten als „veraltet“ gezeigt. Städte abseits der Strecke werden nicht abgefragt.

## Grenzen
- Die Städte melden nur ganze Tage. Eine Sperrung gilt ab 0 Uhr des ersten Tages, auch wenn sie erst später aufgestellt wird.
- Ob eine gemeldete Baustelle wirklich noch steht, ist nicht nachprüfbar. Einträge laufen teils über Jahre.
- Bochum und Herne nennen keinen Datenstand; die App kennt dort nur den Zeitpunkt des Abrufs.
- Die Bochumer Lizenz sollte vor einer breiten Veröffentlichung geklärt werden.
- Geprüft mit nachgebildeten Strecken und einzelnen Probeabrufen, nicht auf der Straße. Im Ruhrgebiet gab es beim Abruf keine Wetter- oder Hochwasserwarnung; deren Verarbeitung ist mit einer echten DWD-Antwort aus Süddeutschland und dem dokumentierten LHP-Format nachgestellt.

## Tests
`node --test tests/*.test.mjs` (ohne Internet) · `node tests/online/verkehr.mjs` (fünf Abrufe)
