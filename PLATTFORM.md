# Plattform, Dienste, Kosten

Stand: 21.12.2026. Belege als Link. **Schätzung** = nicht gemessen oder belegt. **Am Gerät** = nur am echten iPhone prüfbar.

## 1. iPhone-Grenzen für Web-Apps

| Thema | Was gilt | Am Gerät prüfen |
|---|---|---|
| GPS | Positionen kommen nur, solange die Seite sichtbar ist ([W3C Geolocation](https://www.w3.org/TR/geolocation/)). | Genauigkeit, Takt im Stand |
| Gesperrt / Hintergrund | Bei gesperrtem Bildschirm oder anderer App vorn gibt es keine verlässliche Navigation: keine neuen Positionen, also keine passenden Ansagen. Abhilfe in der Web-App gibt es nicht. | Was genau verstummt, wie schnell es zurück ist |
| Bildschirm wachhalten | Wake Lock geht in installierten Web-Apps ab iOS 18.4 ([WebKit](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/)). Er endet, sobald die Seite unsichtbar wird ([W3C](https://www.w3.org/TR/screen-wake-lock/)) und muss dann neu angefordert werden (macht die App). Er verhindert nicht das Drücken der Sperrtaste. | Stromsparmodus, Hitze, lange Fahrt |
| Sprache | `speechSynthesis` mit Stimmen des Geräts. Dass das erste Sprechen in einem Fingertipp passieren muss, ist Erfahrungswert, nicht von Apple dokumentiert. | Stummschalter, Bluetooth, Musik, Anruf |
| Speicher | Safari löscht Web-Speicher nach 7 Tagen Safari-Nutzung ohne Besuch der Seite. Web-Apps auf dem Home-Bildschirm haben einen eigenen Zähler; WebKit erwartet dort kein Löschen ([WebKit 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). | Daten nach Tagen/Neustart noch da? |
| Speicher unter Druck | Ohne „persistent“-Status darf iOS Daten bei Platzmangel entfernen. Die App kann ihn erbitten; WebKit entscheidet u. a. danach, ob sie vom Home-Bildschirm läuft ([WebKit 2023](https://webkit.org/blog/14403/updates-to-storage-policy/)). Keine Garantie → gelegentlich **Export**. | — |
| Safari ↔ Home-Bildschirm | Beide haben getrennte Daten. Erst installieren, dann einrichten (oder Export/Import). | ja |
| Vollbild | iPhone-Safari hat kein Vollbild für Webseiten, nur das iPad ([caniuse](https://caniuse.com/fullscreen)). Als Web-App vom Home-Bildschirm fehlen die Browserleisten; ab iOS 26 öffnet jede so hinzugefügte Seite standardmäßig als Web-App ([WebKit](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)). | Ränder an Dynamic Island und unten |

## 2. Web-App, Hybrid oder native App

| | Web-App (heute) | Hybrid ([Capacitor](https://capacitorjs.com/docs/getting-started/environment-setup)) | Nativ (Swift) |
|---|---|---|---|
| Navigieren bei gesperrtem Bildschirm | nein | ja, mit [Standort-Plugin](https://github.com/capacitor-community/background-geolocation); Ansagen im Hintergrund brauchen vermutlich zusätzlich nativen Code (Schätzung) | ja ([Apple](https://developer.apple.com/documentation/corelocation/handling-location-updates-in-the-background)) |
| Offline | App und angesehene Karte; Route und Suche nur online | wie Web, plus eigene Dateien fest eingebaut | alles möglich, Offline-Routing ist viel Arbeit |
| CarPlay | nein | nur mit zusätzlichem nativem CarPlay-Teil | ja |
| Kosten | 0 € | 0 € zum Probieren, sonst 99 USD/Jahr | wie Hybrid |
| Bau ohne Mac | nicht nötig | Xcode braucht macOS; Ausweg Cloud-Bau | wie Hybrid |
| Aufwand (Schätzung) | vorhanden | einige Tage plus Einrichtung | Wochen, neu schreiben |

- **CarPlay** braucht Apples Freigabe ([Antrag](https://developer.apple.com/contact/carplay/), Berechtigung [CarPlay-Navigation](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.carplay-maps)). Der Rocks-e hat nach unserem Kenntnisstand kein CarPlay-Display (nicht belegt) – dann bringt das nichts.
- **Kosten bei Apple:** Entwicklerprogramm [99 USD/Jahr](https://developer.apple.com/programs/whats-included/). Gratis mit Apple-Account: App läuft [7 Tage, höchstens 3 Apps je Gerät](https://developer.apple.com/support/compare-memberships/), dann neu installieren.
- **Ohne Mac:** macOS-Läufer von GitHub Actions sind für [öffentliche Repos kostenlos](https://docs.github.com/en/billing/concepts/product-billing/github-actions); [Codemagic](https://codemagic.io/pricing/) hat Freiminuten. Von Windows aufs iPhone ohne bezahltes Konto z. B. über [SideStore](https://github.com/SideStore/SideStore) (Drittanbieter, ebenfalls 7-Tage-Signatur). Diesen Weg hat hier niemand ausprobiert.

**Empfehlung:** Web-App behalten, nicht umbauen. Erst am iPhone in der Halterung fahren (als Beifahrer prüfen). Nur wenn „Bildschirm aus und trotzdem Ansagen“ wirklich fehlt, eine kleine Capacitor-Hülle als eigenen Versuch bauen.

## 3. Dienste: Regeln, Lizenzen, Reserve

| Dienst | Regeln und Limits | Quellenangabe / Lizenz |
|---|---|---|
| [BRouter](https://brouter.de) (Route) | Keine veröffentlichten Nutzungsregeln oder Limits gefunden, keine Zusage. Speichert Anfragen ([Datenschutz](https://brouter.de/privacypolicy.html)). | Software MIT, Daten ODbL |
| [Photon](https://photon.komoot.io) (Suche) | „Fair“ nutzen, viel Verkehr wird gedrosselt, keine Garantie. | Daten ODbL |
| [OpenFreeMap](https://openfreemap.org) (Karte) | Keine Grenze für Aufrufe, ohne Gewähr. Kein automatisches Abgreifen. Offline-Download nur vom Nutzer gestartet: je höchstens 3.000 Kacheln **und** 50 MB, 4 parallel. **Wer den Dienst einbaut, muss mindestens 18 sein** (Zuschauende nicht) ([Bedingungen](https://openfreemap.org/tos/), geändert 19.12.2026). | „OpenFreeMap © OpenMapTiles, Data from OpenStreetMap“ |
| [FOSSGIS-Valhalla](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/) (Straßennamen, nur wenn `KONTAKT` gesetzt) | 1 Anfrage/s, App erkennbar mit Kontakt, keine Massenabrufe, gewerblich nur eingeschränkt, jederzeit widerrufbar. | ODbL mit sichtbarer Angabe |
| [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) | Seite ≤ 1 GB, ca. 100 GB/Monat (weich), nicht für Geschäftsbetrieb. | — |
| [unpkg](https://unpkg.com) (MapLibre) | Kostenlos, keine zugesagte Verfügbarkeit. Offline liegt eine Kopie im Gerät. | MapLibre: BSD-3 |
| Kartendaten | [OpenStreetMap](https://www.openstreetmap.org/copyright) | „© OpenStreetMap-Mitwirkende“, ODbL |

Nach Nutzerzahl (Einschätzung, keine Rechtsberatung):

- **Privat (nur du):** alle Dienste passen. Höchstens eine Anfrage pro Sekunde.
- **Öffentlich (Link geteilt):** noch in Ordnung bei wenigen Nutzern; Quellenangaben sichtbar lassen; 18+-Regel von OpenFreeMap klären; BRouter-Betreiber fragen.
- **Viele Nutzer:** Photon und BRouter reichen dann nicht → eigener Server oder bezahlter Anbieter.

Gemessen am 21.12.2026: brouter.de antwortete zeitweise erst nach über 20 s (Profil) bzw. 13 s (Route), später nach 5 s bzw. 1,4 s.

**Reserve** (nichts davon ist eingebaut; jede Routing-Alternative muss die Sperre neu beweisen):

| Für | Alternative 1 | Alternative 2 |
|---|---|---|
| Route | eigener BRouter (gleiches Profil, Abschnitt 4) | [GraphHopper API](https://www.graphhopper.com/pricing/), Gratisstufe 500 Credits/Tag, Konto nötig; eigene Sperrregeln dort ungeprüft |
| Karte | [Protomaps](https://docs.protomaps.com/basemaps/downloads): eigene Kartendatei | [Stadia Maps](https://docs.stadiamaps.com/limits/), gratis nur nicht-gewerblich, Konto |
| Suche | [Nominatim](https://operations.osmfoundation.org/policies/nominatim/): 1/s, **keine Suche beim Tippen** | eigenes [Photon](https://github.com/komoot/photon) |

## 4. Eigener Routing-Server (16 GB RAM, Docker)

Ausgangsdaten: [Deutschland 4,6 GB](https://download.geofabrik.de/europe/germany.html), [NRW ca. 0,9 GB](https://download.geofabrik.de/europe/germany/nordrhein-westfalen.html), [Welt 96 GB](https://planet.openstreetmap.org/pbf/).

| | Arbeitsspeicher | Platte | Aufwand (Schätzung) |
|---|---|---|---|
| [BRouter](https://github.com/abrensch/brouter) | Startskript nutzt [128 MB](https://github.com/abrensch/brouter/blob/master/misc/scripts/standalone/server.sh) | fertige [Kacheln](https://brouter.de/brouter/segments4/): NRW 0,18 GB (`E5_N50`), Deutschland ca. 0,76 GB (4 Kacheln; Rand im Osten ggf. eine mehr). Höhen sind enthalten. | 1–3 Stunden, kein Rechnen nötig |
| [Valhalla](https://github.com/valhalla/valhalla/blob/master/docker/README.md) | Bauen Deutschland 8–16 GB, Betrieb 2–4 GB (**Schätzung**) | 20–40 GB (**Schätzung**) | halber bis ganzer Tag |
| [GraphHopper](https://github.com/graphhopper/graphhopper/blob/master/docs/core/deploy.md) | Belegt nur für die Welt: ab 64 GB ohne CH. Deutschland 4–8 GB (**Schätzung**) | 10–20 GB (**Schätzung**) | halber bis ganzer Tag |
| Photon (Suche) | Welt: 64 GB empfohlen, 95 GB Platte ([README](https://github.com/komoot/photon)). Deutschland 4–8 GB (**Schätzung**) | [Deutschland-Datenbank](https://download1.graphhopper.com/public/europe/germany/) 7,5 GB gepackt, entpackt mehr | wenige Stunden |

- **Empfehlung:** falls nötig, BRouter. Gleiches Profil `auto45.brf`, gleiche Sperre, passt locker in 16 GB.
- Ein PC zu Hause reicht unterwegs nicht von allein: Die App braucht eine von außen erreichbare **HTTPS**-Adresse (Tunnel oder gemieteter Server) und der PC muss laufen. Ein solcher Server wird nirgends vorausgesetzt.

## 5. Welcher Dienst welche Daten bekommt

| Dienst | Bekommt |
|---|---|
| brouter.de | IP, Start, Ziel, Zwischenpunkte, Sperrstellen, Fahrzeugprofil; laut Datenschutzseite 2 Wochen Protokoll (plus Sicherungszeit) |
| photon.komoot.io | IP, Suchtext, grober Standort (auf ca. 1 km gerundet) |
| tiles.openfreemap.org (über Cloudflare) | IP, angesehener Kartenausschnitt, Seite; laut [Datenschutz](https://openfreemap.org/privacy/) keine IPs im Zugriffsprotokoll, in Fehlerprotokollen möglich |
| valhalla1.openstreetmap.de (nur mit `KONTAKT`) | IP, komplette Routenlinie |
| GitHub Pages | IP ([wird gespeichert](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)) |
| unpkg.com (Cloudflare) | IP, angefragte Datei |
| Apple | Standortdienste und Stimmen des iPhones, nach Apples Regeln |

Auf dem Gerät bleiben: Zuhause, Schule, Favoriten, Ziele, Parkplatz, Sperren, Akku, Fahrtenbuch (ohne GPS-Spur). Die Export-Datei enthält Adressen – nicht weitergeben.

## 6. Auf dem iPhone testen

Die Adresse https://jakob21021.github.io/45er-navi/ zeigt Neues erst, wenn es auf `main` veröffentlicht ist. Testen am PC-Server über WLAN geht nicht (GPS braucht HTTPS). Nicht beim Fahren bedienen.

1. Adresse in Safari öffnen → Teilen → „Zum Home-Bildschirm“ („Als Web-App öffnen“ an).
2. Vom Symbol starten, Standort erlauben („Genauer Standort“ an).
3. Route planen, **Probefahrt**: Ansage hörbar? Auch mit Stummschalter, Bluetooth, Musik.
4. Bildschirm 5 Minuten nicht berühren: bleibt er an?
5. Sperrtaste drücken bzw. App wechseln, nach 1 Minute zurück: Was fehlt, wie schnell geht es weiter?
6. Echte Fahrt mit Beifahrer: Tempo, Position, Ansagezeitpunkt notieren, Akkuverbrauch des iPhones.
7. App schließen, Flugmodus, neu öffnen: startet sie? Ist die angesehene Karte da?
8. Nach ein paar Tagen und nach einem Neustart: Zuhause und Einstellungen noch da?
9. Export: Datei in „Dateien“ sichern und wieder einlesen.
