// Reichweite schätzen: ohne Bildschirm und ohne Internet. Keine Verbindung zum Fahrzeug,
// der Akkustand wird eingetippt. Alles hier ist eine Schätzung; Begründung in FAHRZEUG.md.
import { FAHRZEUGE } from './fahrzeuge.js';
import { punktBei } from './strecke.js';

export const ANNAHMEN = {
  reserveKm: 10,
  fahrerKg: 75,              // Annahme, kommt zum Leergewicht dazu
  wirkungsgradBerg: 0.75,    // Annahme Akku -> Rad, nicht belegt
  hoehenSchwelleM: 5,        // kleinere Wellen in den Höhendaten sind Messrauschen
  bergabGuenstig: 0.5,       // nur im günstigen Fall wird bergab so viel gutgeschrieben
  // AAA 2019, andere E-Autos, ohne Heizung: bei -7 °C etwa 12 % weniger als bei warmem Wetter.
  // Dazwischen gerade Linie (Annahme), darunter wird nicht weitergerechnet.
  kaelte: { warm: 20, kalt: -7, faktor: 0.88 },
  // Unsicherheit als Anteil am Bedarf. Freie Schätzwerte, keine Messwerte.
  u: { grund: 0.15, gelernt: 0.10, ohneHoehen: 0.05, ohneTemperatur: 0.05, unter10: 0.05, frost: 0.10, heizung: 0.10, kmAngabe: 0.05, stadt: 0.05, max: 0.45 },
  // Lernen
  minProzent: 10, minKm: 5, grenzen: [0.5, 1.4], // Anteil der Herstellerreichweite
};

const zahl = x => typeof x === 'number' && Number.isFinite(x);
const rund = x => Math.round(x * 10) / 10;
const de = x => String(rund(x)).replace('.', ',');
const fehler = t => { throw new RangeError(t); };

export function temperaturFaktor(t) {
  const { warm, kalt, faktor } = ANNAHMEN.kaelte;
  if (!zahl(t)) return 1;
  return 1 - (1 - faktor) * Math.min(1, Math.max(0, (warm - t) / (warm - kalt)));
}

// Außentemperatur von Open-Meteo: E holt die Adresse ab. Position nur auf etwa 10 km genau.
export const temperaturAnfrage = p => `https://api.open-meteo.com/v1/forecast?latitude=${p[1].toFixed(1)}&longitude=${p[0].toFixed(1)}&current=temperature_2m`;
export const leseTemperatur = antwort => zahl(antwort?.current?.temperature_2m) ? antwort.current.temperature_2m : null;

// ---------- Höhenprofil ----------

const profile = new WeakMap(); // Strecke -> aufsummierte Höhenmeter je Punkt

function hoehenprofil(s) {
  if (profile.has(s)) return profile.get(s);
  let p = null;
  const h = s.hoehen;
  if (h && s.meter && h.filter(zahl).length >= Math.max(2, s.meter.length / 2)) {
    const auf = [], ab = [];
    let ref = h.find(zahl), a = 0, r = 0;
    for (let i = 0; i < s.meter.length; i++) {
      if (zahl(h[i]) && Math.abs(h[i] - ref) >= ANNAHMEN.hoehenSchwelleM) {
        if (h[i] > ref) a += h[i] - ref; else r += ref - h[i];
        ref = h[i];
      }
      auf.push(a); ab.push(r);
    }
    p = { auf, ab };
  }
  profile.set(s, p);
  return p;
}

function beiMeter(meter, werte, m) { // Wert bei Meter m, linear zwischen den Punkten
  let u = 0, o = meter.length - 1;
  if (m >= meter[o]) return werte[o];
  while (o - u > 1) { const h = (u + o) >> 1; if (meter[h] <= m) u = h; else o = h; }
  const l = meter[o] - meter[u];
  return werte[u] + (l ? Math.max(0, (m - meter[u]) / l) : 0) * (werte[o] - werte[u]);
}

// Bedarf eines Streckenstücks in "Reichweiten-Kilometern" (ebene Strecke plus Berge), ohne Temperatur.
// rueckwaerts = dasselbe Stück in Gegenrichtung (Gefälle wird Steigung).
export function bedarfAbschnitt(strecke, von = 0, bis = strecke.laenge, { fahrzeug = FAHRZEUGE[0], reichweiteVoll = fahrzeug.reichweiteVoll, rueckwaerts = false } = {}) {
  von = Math.min(strecke.laenge, Math.max(0, von));
  bis = Math.min(strecke.laenge, Math.max(von, bis));
  const km = (bis - von) / 1000, p = hoehenprofil(strecke);
  if (!p) return { km, guenstigKm: km, bergKm: 0, anstiegM: 0, hatHoehen: false };
  const stueck = w => beiMeter(strecke.meter, w, bis) - beiMeter(strecke.meter, w, von);
  const anstiegM = stueck(rueckwaerts ? p.ab : p.auf), gefaelleM = stueck(rueckwaerts ? p.auf : p.ab);
  // Wh je Höhenmeter (m·g·h) geteilt durch Wh je km
  const kmJeMeter = (fahrzeug.leergewichtKg + ANNAHMEN.fahrerKg) * 9.81 / 3600 / (fahrzeug.akkuNettoKWh * 1000 / reichweiteVoll);
  const bergKm = anstiegM * kmJeMeter / ANNAHMEN.wirkungsgradBerg;
  const zurueck = gefaelleM * kmJeMeter * ANNAHMEN.bergabGuenstig;
  return { km: km + bergKm, guenstigKm: Math.max(km * 0.8, km + bergKm - zurueck), bergKm, anstiegM, hatHoehen: true };
}

// ---------- Lernen ----------

export const jahreszeit = datum => { const m = new Date(datum).getMonth(); return m >= 9 || m <= 2 ? 'kalt' : 'warm'; };

const glaubhaft = (r, fahrzeug) => zahl(r) && r >= ANNAHMEN.grenzen[0] * fahrzeug.reichweiteVoll && r <= ANNAHMEN.grenzen[1] * fahrzeug.reichweiteVoll;

// Neue Historie nach einer Fahrt; die alte bleibt unverändert. historie.letzte sagt, ob und warum nicht gelernt wurde.
// fahrt = { prozentVorher, prozentNachher, km, bedarfKm? (aus bedarfAbschnitt), temperatur?, datum?, geladen? }
export function lerne(historie, fahrt, fahrzeug = FAHRZEUGE[0]) {
  const fahrten = historie?.fahrten || [];
  const nein = grund => ({ fahrten, letzte: { angenommen: false, grund } });
  const { prozentVorher: v, prozentNachher: n, km, bedarfKm, temperatur, datum = Date.now(), geladen } = fahrt || {};
  if (![v, n, km].every(zahl) || v < 0 || v > 100 || n < 0 || n > 100 || km <= 0) return nein('Die Angaben sind unvollständig oder unmöglich.');
  if (geladen || n > v) return nein('Zwischendurch wurde geladen oder die Werte sind vertauscht.');
  if (v - n < ANNAHMEN.minProzent || km < ANNAHMEN.minKm) return nein(`Zu kurz zum Lernen (mindestens ${ANNAHMEN.minKm} km und ${ANNAHMEN.minProzent} % Verbrauch).`);
  const bedarf = zahl(bedarfKm) && bedarfKm >= km * 0.7 && bedarfKm <= km * 2 ? bedarfKm : km;
  // Auf warmes Wetter umgerechnet, damit die Kälte später nicht doppelt zählt
  const reichweite = bedarf / ((v - n) / 100) / temperaturFaktor(temperatur);
  if (!glaubhaft(reichweite, fahrzeug)) return nein(`Das ergäbe ${Math.round(reichweite)} km Reichweite. Bitte Akkustand und Strecke prüfen.`);
  const neu = { prozentVorher: v, prozentNachher: n, km, bedarfKm: bedarf, temperatur: zahl(temperatur) ? temperatur : null, datum, reichweite };
  return { fahrten: [...fahrten, neu].slice(-30), letzte: { angenommen: true, grund: 'Fahrt übernommen.' } };
}

// Mittlerer Wert (Median) der letzten Fahrten, anfangs nur teilweise gewichtet.
export function persoenlicheReichweite(historie, startwert = FAHRZEUGE[0].reichweiteVoll, datum = Date.now(), fahrzeug = FAHRZEUGE[0]) {
  let liste = (historie?.fahrten || []).filter(f => glaubhaft(f?.reichweite, fahrzeug));
  const jetzt = jahreszeit(datum), passend = liste.filter(f => jahreszeit(f.datum) === jetzt);
  const saison = passend.length >= 3 ? jetzt : null;
  if (saison) liste = passend;
  const werte = liste.slice(-10).map(f => f.reichweite).sort((a, b) => a - b), n = werte.length;
  if (!n) return { km: startwert, fahrten: 0, saison: null };
  const median = (werte[(n - 1) >> 1] + werte[n >> 1]) / 2, gewicht = n / (n + 3);
  return { km: startwert * (1 - gewicht) + median * gewicht, fahrten: n, saison };
}

// ---------- Prognose ----------

function ausgangslage({ stand, fahrzeug = FAHRZEUGE[0], reichweiteVoll = fahrzeug.reichweiteVoll, reserveKm = ANNAHMEN.reserveKm, historie, datum = Date.now() }) {
  if (!zahl(reichweiteVoll) || reichweiteVoll < 20 || reichweiteVoll > 150) fehler('Die Reichweite bei vollem Akku muss zwischen 20 und 150 km liegen.');
  if (!zahl(reserveKm) || reserveKm < 0 || reserveKm > reichweiteVoll) fehler('Die Reserve muss zwischen 0 km und der vollen Reichweite liegen.');
  const eigen = persoenlicheReichweite(historie, reichweiteVoll, datum, fahrzeug);
  let startKm, perKm = false;
  if (zahl(stand?.prozent)) {
    if (stand.prozent < 0 || stand.prozent > 100) fehler('Der Akkustand muss zwischen 0 und 100 % liegen.');
    startKm = stand.prozent / 100 * eigen.km;
  } else if (zahl(stand?.km)) {
    if (stand.km < 0 || stand.km > 1.5 * fahrzeug.reichweiteVoll) fehler('Diese Restreichweite ist nicht glaubhaft.');
    perKm = true;
    // Vorsichtig: ist die eigene Reichweite kleiner als die Herstellerangabe, wird die Anzeige gekürzt, nie verlängert
    startKm = stand.km * Math.min(1, eigen.km / fahrzeug.reichweiteVoll);
  } else fehler('Bitte Akkustand in Prozent oder die angezeigte Restreichweite eingeben.');
  return { startKm, perKm, eigen, fahrzeug, reserveKm };
}

function stadtAnteil(s) {
  const stadt = (s.abschnitte || []).filter(a => /^(residential|living_street)$/.test(a.merkmale?.highway));
  return stadt.reduce((n, a) => n + a.bis - a.von, 0) / (s.laenge || 1);
}

function unsicherheit({ eigen, perKm }, strecken, temperatur, heizung) {
  const u = ANNAHMEN.u, gruende = [];
  let summe = eigen.fahrten >= 5 ? u.gelernt : u.grund;
  const mehr = (wert, grund) => { summe += wert; gruende.push(grund); };
  if (strecken.some(s => !hoehenprofil(s))) mehr(u.ohneHoehen, 'Höhendaten fehlen: Steigungen sind nicht eingerechnet.');
  if (!zahl(temperatur)) mehr(u.ohneTemperatur, 'Außentemperatur unbekannt.');
  else {
    if (temperatur < 10) mehr(temperatur < 0 ? u.frost : u.unter10, `Kälte (${de(temperatur)} °C): weniger Reichweite, wie stark beim Rocks-e ist nicht belegt.`);
    if (temperatur <= 0) gruende.push('Bei sehr kaltem Akku drosselt der Rocks-e das Tempo (Schildkrötenmodus).');
  }
  if (heizung) mehr(u.heizung, 'Heizung oder Lüftung an: kein belegter Verbrauchswert, deshalb mehr Spielraum.');
  if (perKm) mehr(u.kmAngabe, 'Wie das Auto seine Restreichweite berechnet, ist nicht bekannt. Prozent sind genauer.');
  if (strecken.some(s => stadtAnteil(s) > 0.5)) mehr(u.stadt, 'Viel Wohngebiet: häufiges Anfahren kann mehr Strom kosten.');
  return { u: Math.min(u.max, summe), gruende };
}

// grün: Reserve bleibt auch im ungünstigen Fall. gelb: kommt an, Reserve angegriffen. rot: reicht dann nicht.
export const ampelFuer = (restVon, reserveKm) => restVon >= reserveKm - 1e-9 ? 'gruen' : restVon >= -1e-9 ? 'gelb' : 'rot';

// stand gilt beim Start der Strecke. Während der Fahrt nur gefahrenMeter erhöhen.
// Nach einer Neuberechnung: stand = { prozent: jetztProzent } mit der neuen Strecke.
export function prognose(eingabe) {
  const { strecke, rueck, temperatur: t, heizung = false, gefahrenMeter = 0 } = eingabe || {};
  const gueltig = s => s && zahl(s.laenge) && s.laenge >= 0;
  if (!gueltig(strecke) || (rueck && !gueltig(rueck))) fehler('Es fehlt eine Strecke.');
  if (!zahl(gefahrenMeter) || gefahrenMeter < 0) fehler('Die gefahrene Strecke ist ungültig.');
  const temperatur = zahl(t) && t >= -50 && t <= 60 ? t : null;
  const lage = ausgangslage(eingabe), { startKm, reserveKm, eigen, fahrzeug } = lage;
  const f = temperaturFaktor(temperatur), wahl = { fahrzeug, reichweiteVoll: eigen.km };

  const hin = bedarfAbschnitt(strecke, 0, strecke.laenge, wahl);
  const gefahren = bedarfAbschnitt(strecke, 0, gefahrenMeter, wahl).km / f;
  const zur = rueck ? bedarfAbschnitt(rueck, 0, rueck.laenge, wahl) : bedarfAbschnitt(strecke, 0, strecke.laenge, { ...wahl, rueckwaerts: true });

  const einfach = unsicherheit(lage, [strecke], temperatur, heizung);
  const beide = unsicherheit(lage, rueck ? [strecke, rueck] : [strecke], temperatur, heizung);
  const rechne = (bedarf, guenstig, u) => {
    const restKm = startKm - bedarf, restVon = startKm - bedarf * (1 + u), restBis = startKm - guenstig * (1 - u);
    return { restKm, restVon, restBis, ampel: ampelFuer(restVon, reserveKm) };
  };
  const ziel = rechne(hin.km / f, hin.guenstigKm / f, einfach.u);
  const gesamt = (hin.km + zur.km) / f;
  const heim = rechne(gesamt, (hin.guenstigKm + zur.guenstigKm) / f, beide.u);

  // Ladebedarf: so viel Prozent braucht es, damit die Ampel grün wird (null = auch voll nicht)
  const prozent = km => Math.max(0, Math.ceil(km / eigen.km * 100 - 1e-9));
  const hoechstens = p => p <= 100 ? p : null;
  const amZielNoetig = prozent(zur.km / f * (1 + beide.u) + reserveKm);
  const laden = {
    noetig: heim.ampel !== 'gruen',
    startProzentNurHin: hoechstens(prozent(hin.km / f * (1 + einfach.u) + reserveKm)),
    startProzentHinUndZurueck: hoechstens(prozent(gesamt * (1 + beide.u) + reserveKm)),
    amZielProzent: hoechstens(amZielNoetig),
    amZielMinuten: null,
  };
  const prozentAmZiel = Math.min(100, Math.max(0, Math.round(ziel.restKm / eigen.km * 100)));
  if (laden.noetig && laden.amZielProzent !== null)
    laden.amZielMinuten = Math.ceil(Math.max(0, amZielNoetig - prozentAmZiel) / 100 * fahrzeug.ladezeitMin); // Schätzung: gleichmäßiges Laden

  const gruende = [eigen.fahrten
    ? `Gerechnet mit ${de(eigen.km)} km bei vollem Akku, gelernt aus ${eigen.fahrten} Fahrt${eigen.fahrten > 1 ? 'en' : ''}.`
    : `Gerechnet mit ${de(eigen.km)} km bei vollem Akku (noch nichts gelernt).`];
  if (hin.bergKm >= 0.1) gruende.push(`Steigungen: ${Math.round(hin.anstiegM)} m bergauf, etwa ${de(hin.bergKm / f)} km zusätzlicher Bedarf.`);
  if (f < 1) gruende.push(`Temperatur: etwa ${de((1 / f - 1) * 100)} % mehr Bedarf eingerechnet (Messung an anderen E-Autos).`);
  gruende.push(...new Set([...einfach.gruende, ...beide.gruende]));
  gruende.push(`Spielraum: ±${Math.round(einfach.u * 100)} % beim Verbrauch (Schätzung).`);
  if (ziel.ampel === 'rot') gruende.push('Das Ziel ist im ungünstigen Fall nicht sicher erreichbar.');
  else if (ziel.ampel === 'gelb') gruende.push(`Am Ziel bleibt womöglich weniger als die Reserve von ${de(reserveKm)} km.`);
  if (!rueck) gruende.push('Rückfahrt: gleicher Weg angenommen.');
  if (heim.ampel !== 'gruen') {
    gruende.push(heim.ampel === 'rot' ? 'Hin und zurück reicht es ohne Laden nicht sicher.' : 'Hin und zurück wird die Reserve angegriffen.');
    if (laden.amZielProzent === null) gruende.push('Auch mit vollem Akku am Ziel reicht die Rückfahrt nicht sicher.');
    else gruende.push(`Am Ziel auf mindestens ${laden.amZielProzent} % laden (etwa ${laden.amZielMinuten} Minuten).`);
    if (temperatur !== null && temperatur <= fahrzeug.ladenAbGradC) gruende.push(`Unter ${fahrzeug.ladenAbGradC} °C Akkutemperatur lädt der Rocks-e nicht.`);
  }

  const jetztKm = Math.max(0, startKm - gefahren);
  return {
    // dasselbe in Kilometern beim heutigen Wetter: diese Zahlen gehören auf den Bildschirm
    heute: { jetztKm: rund(jetztKm * f), restVon: rund(ziel.restVon * f), restBis: rund(ziel.restBis * f) },
    jetztKm: rund(jetztKm),
    jetztProzent: rund(Math.min(100, jetztKm / eigen.km * 100)),
    bedarfKm: rund(Math.max(0, hin.km / f - gefahren)),
    restKm: rund(ziel.restKm), restVon: rund(ziel.restVon), restBis: rund(ziel.restBis),
    prozentAmZiel,
    ampel: ziel.ampel,
    rueckfahrt: { moeglich: heim.ampel !== 'rot', restKm: rund(heim.restKm), restVon: rund(heim.restVon), restBis: rund(heim.restBis), ampel: heim.ampel },
    laden,
    unsicherheit: einfach.u,
    reichweiteVoll: rund(eigen.km),
    gruende,
  };
}

// ---------- Reichweitenkarte ----------

// Keine Fläche und kein Kreis: je Himmelsrichtung eine erlaubte Route, abgeschnitten dort, wo der
// Akku (minus Reserve und Spielraum) zu Ende wäre. Höchstens 8 Anfragen, mit Rückweg-Prüfung etwa 16-24.
// route = berechne aus dienste.js; sie muss Autobahnen und Kraftfahrstraßen ausschließen.
export async function reichweitenZiele(eingabe) {
  const { start, route, temperatur, heizung = false, mitRueckfahrt = false, pruefeRueckweg = true, richtungen = 8, signal,
    pauseMs = 1100, warte = ms => new Promise(r => setTimeout(r, ms)) } = eingabe;
  if (!start?.every?.(zahl) || typeof route !== 'function') fehler('Start oder Routenfunktion fehlt.');
  const lage = ausgangslage(eingabe), { startKm, reserveKm, eigen, fahrzeug } = lage;
  const wahl = { fahrzeug, reichweiteVoll: eigen.km }, frei = (startKm - reserveKm) * temperaturFaktor(temperatur);
  const aus = { ziele: [], anfragen: 0, hinweis: 'Beispielziele auf erlaubten Straßen, keine Fläche. Geschätzt.' };
  if (frei < 0.5) return { ...aus, hinweis: 'Der Akku liegt schon bei der Reserve.' };

  let fehlschlaege = 0;
  const frage = async (a, b) => {
    if (aus.anfragen) await warte(pauseMs);
    signal?.throwIfAborted();
    aus.anfragen++;
    try {
      const s = await route(a, b, fahrzeug.vmax);
      fehlschlaege = 0;
      return s && !s.verboten && s.pruefung?.stufe !== 'abgelehnt' ? s : null;
    } catch { fehlschlaege++; return null; }
  };

  const anzahl = Math.min(8, Math.max(1, Math.round(richtungen) || 8));
  for (let i = 0; i < anzahl && fehlschlaege < 3; i++) {
    const richtung = i * 360 / anzahl, rad = richtung * Math.PI / 180;
    const ziel = km => [start[0] + Math.sin(rad) * km * 1000 / (111320 * Math.cos(start[1] * Math.PI / 180)), start[1] + Math.cos(rad) * km * 1000 / 111320];
    const weit = mitRueckfahrt ? frei / 2 : frei; // Luftlinie, die Straße ist immer länger
    const s = await frage(start, ziel(weit)) || (fehlschlaege < 3 ? await frage(start, ziel(weit * 0.6)) : null);
    if (!s) continue;
    const budget = frei / (1 + unsicherheit(lage, [s], temperatur, heizung).u);
    const hinKm = m => bedarfAbschnitt(s, 0, m, wahl).km;
    const bedarf = m => hinKm(m) + (mitRueckfahrt ? bedarfAbschnitt(s, 0, m, { ...wahl, rueckwaerts: true }).km : 0);
    let unten = 0, oben = s.laenge;
    if (bedarf(oben) > budget) for (let k = 0; k < 30; k++) { const h = (unten + oben) / 2; if (bedarf(h) > budget) oben = h; else unten = h; }
    else unten = oben;
    let meter = unten, geprueft = !mitRueckfahrt;
    if (mitRueckfahrt && pruefeRueckweg) { // der echte Rückweg kann länger sein (Einbahnstraßen)
      for (let k = 0; k < 2 && !geprueft; k++) {
        const zurueck = await frage(punktBei(s, meter), start);
        if (!zurueck) break;
        const gesamt = hinKm(meter) + bedarfAbschnitt(zurueck, 0, zurueck.laenge, wahl).km;
        if (gesamt <= budget + 0.2) geprueft = true; // 200 m Rundung
        else meter *= budget / gesamt * 0.95;
      }
      if (!geprueft) continue;
    }
    if (meter < 100) continue;
    const punkt = punktBei(s, meter);
    aus.ziele.push({
      richtung, punkt, meter: Math.round(meter),
      punkte: [...s.punkte.filter((_, j) => s.meter[j] < meter), punkt],
      rueckwegGeprueft: mitRueckfahrt && geprueft,
      streckeZuEnde: meter >= s.laenge - 1, // dann wäre noch weiter möglich
    });
  }
  if (fehlschlaege >= 3) aus.hinweis = 'Der Routendienst antwortet gerade nicht. Die Karte ist unvollständig.';
  return aus;
}
