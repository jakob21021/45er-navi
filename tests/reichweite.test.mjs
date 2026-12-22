// node --test tests/reichweite.test.mjs  (ohne Internet, Routen sind simuliert)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FAHRZEUGE, findeFahrzeug } from '../docs/fahrzeuge.js';
import { prognose, lerne, persoenlicheReichweite, ampelFuer, bedarfAbschnitt, temperaturFaktor, reichweitenZiele, temperaturAnfrage, leseTemperatur } from '../docs/reichweite.js';
import { baueStrecke, abstand } from '../docs/strecke.js';

// Simulierte Strecke: alle 100 m ein Punkt, hoehe(Anteil 0..1) in Metern
function strecke(km, hoehe) {
  const n = Math.max(1, Math.round(km * 10)), meter = [], punkte = [], h = [];
  for (let i = 0; i <= n; i++) { meter.push(i / n * km * 1000); punkte.push([7.5 + meter[i] / 70000, 51.6]); h.push(hoehe?.(i / n)); }
  return { laenge: km * 1000, meter, punkte, hoehen: hoehe ? h : null };
}
const flach = km => strecke(km, () => 50);
const voll = { prozent: 100 }, sommer = Date.UTC(2026, 6, 1), winter = Date.UTC(2026, 0, 15);
const fahre = (eingabe) => prognose({ stand: voll, temperatur: 20, datum: sommer, ...eingabe });

test('Grundfall: 75 km, 23 hin -> 52, zurück -> 29', () => {
  const p = prognose({ strecke: { laenge: 23000 }, stand: voll });
  assert.equal(p.jetztKm, 75);
  assert.equal(p.bedarfKm, 23);
  assert.equal(p.restKm, 52);
  assert.equal(p.rueckfahrt.restKm, 29);
  assert.equal(p.prozentAmZiel, 69);
  assert.equal(p.ampel, 'gruen');
  assert.equal(p.rueckfahrt.ampel, 'gruen');
  assert.equal(p.laden.noetig, false);
  assert.ok(p.restVon < p.restKm && p.restKm < p.restBis);
});

test('Eingabe in Kilometern', () => {
  const p = fahre({ strecke: flach(20), stand: { km: 60 } });
  assert.equal(p.restKm, 40);
  // eigene Reichweite kleiner als Herstellerwert: Anzeige wird gekürzt, nie verlängert
  assert.equal(fahre({ strecke: flach(20), stand: { km: 60 }, reichweiteVoll: 60 }).jetztKm, 48);
  assert.equal(fahre({ strecke: flach(20), stand: { km: 60 }, reichweiteVoll: 90 }).jetztKm, 60);
});

test('Grenzen der Ampel', () => {
  assert.equal(ampelFuer(10, 10), 'gruen');
  assert.equal(ampelFuer(9.9, 10), 'gelb');
  assert.equal(ampelFuer(0, 10), 'gelb');
  assert.equal(ampelFuer(-0.1, 10), 'rot');
  const grenze = 65 / 1.15; // Spielraum 15 %: 75 - km * 1,15 = 10
  assert.equal(fahre({ strecke: flach(grenze - 0.2) }).ampel, 'gruen');
  assert.equal(fahre({ strecke: flach(grenze + 0.2) }).ampel, 'gelb');
  assert.equal(fahre({ strecke: flach(75 / 1.15 + 0.2) }).ampel, 'rot');
  // rechnerisch käme man an, mit Spielraum nicht sicher
  const knapp = fahre({ strecke: flach(70) });
  assert.ok(knapp.restKm > 0);
  assert.equal(knapp.ampel, 'rot');
});

test('Hinweg geht, Rückfahrt nicht', () => {
  const p = fahre({ strecke: flach(40) });
  assert.equal(p.ampel, 'gruen');
  assert.equal(p.rueckfahrt.ampel, 'rot');
  assert.equal(p.rueckfahrt.moeglich, false);
  assert.equal(p.laden.noetig, true);
  assert.equal(p.laden.startProzentHinUndZurueck, null);
  assert.equal(p.laden.amZielProzent, 75); // (40 * 1,15 + 10) / 75
  assert.ok(p.laden.amZielMinuten > 0 && p.laden.amZielMinuten <= 210);
  assert.ok(p.gruende.some(g => g.includes('laden')));
});

test('Unterschiedliche Hin- und Rückwege', () => {
  const p = fahre({ strecke: flach(20), rueck: flach(35) });
  assert.equal(p.restKm, 55);
  assert.equal(p.rueckfahrt.restKm, 20);
  assert.ok(!p.gruende.some(g => g.includes('gleicher Weg')));
});

test('Berg: bergauf kostet, Rückweg bergab weniger', () => {
  const berg = strecke(10, a => 50 + 200 * a);
  const p = fahre({ strecke: berg });
  // 546 kg * 9,81 * 200 m / 0,75 = 396,7 Wh; bei 72 Wh/km gut 5,5 km
  const b = bedarfAbschnitt(berg);
  assert.ok(b.bergKm > 5 && b.bergKm < 6, String(b.bergKm));
  assert.ok(p.bedarfKm > 15 && p.bedarfKm < 16);
  assert.equal(bedarfAbschnitt(berg, 0, 10000, { rueckwaerts: true }).bergKm, 0);
  assert.equal(p.rueckfahrt.restKm, Math.round((75 - p.bedarfKm - 10) * 10) / 10);
  // Stücke ergeben zusammen das Ganze
  assert.ok(Math.abs(bedarfAbschnitt(berg, 0, 4321).km + bedarfAbschnitt(berg, 4321, 10000).km - b.km) < 1e-9);
  // Messrauschen zählt nicht
  assert.equal(bedarfAbschnitt(strecke(10, a => 50 + (Math.round(a * 100) % 2 ? 2 : -2))).bergKm, 0);
});

test('Echte Höhendaten aus testdaten.json bleiben im Rahmen', () => {
  const antwort = JSON.parse(readFileSync(new URL('../testdaten.json', import.meta.url)));
  const s = baueStrecke(antwort, 45);
  s.hoehen = antwort.features[0].geometry.coordinates.map(c => c[2] ?? null);
  const b = bedarfAbschnitt(s);
  assert.ok(b.hatHoehen);
  assert.ok(b.bergKm > 0 && b.bergKm < s.laenge / 1000 * 0.4, `${b.anstiegM} m, ${b.bergKm} km`);
});

test('Kälte, Heizung und fehlende Daten', () => {
  assert.equal(temperaturFaktor(25), 1);
  assert.equal(temperaturFaktor(-7), 0.88);
  assert.equal(temperaturFaktor(-20), 0.88);
  const warm = fahre({ strecke: flach(20) }), kalt = fahre({ strecke: flach(20), temperatur: -7 });
  assert.ok(kalt.restKm < warm.restKm);
  assert.ok(kalt.unsicherheit > warm.unsicherheit);
  assert.ok(kalt.gruende.some(g => g.includes('drosselt')));
  const heiz = fahre({ strecke: flach(20), heizung: true });
  assert.equal(heiz.restKm, warm.restKm); // kein erfundener Verbrauch
  assert.ok(heiz.restVon < warm.restVon);
  assert.ok(prognose({ strecke: flach(20), stand: voll }).unsicherheit > warm.unsicherheit);
});

test('Fortschreiben während der Fahrt', () => {
  const s = strecke(23, a => 50 + 100 * a);
  const start = fahre({ strecke: s }), mitte = fahre({ strecke: s, gefahrenMeter: 10000 });
  assert.equal(mitte.restKm, start.restKm);
  assert.ok(Math.abs(mitte.jetztKm - mitte.bedarfKm - mitte.restKm) < 0.2);
  assert.ok(mitte.jetztKm < 65);
  assert.equal(fahre({ strecke: s, gefahrenMeter: 99999 }).bedarfKm, 0);
  // nach Neuberechnung mit jetztProzent weiterrechnen
  assert.ok(Math.abs(fahre({ strecke: flach(5), stand: { prozent: mitte.jetztProzent } }).jetztKm - mitte.jetztKm) < 0.2);
});

test('Unsinnige Eingaben', () => {
  const s = flach(10);
  for (const stand of [undefined, {}, { prozent: -1 }, { prozent: 101 }, { prozent: NaN }, { prozent: '50' }, { km: -5 }, { km: 900 }])
    assert.throws(() => prognose({ strecke: s, stand }), RangeError, JSON.stringify(stand));
  for (const mehr of [{ reichweiteVoll: 0 }, { reichweiteVoll: 9999 }, { reserveKm: -1 }, { strecke: null }, { strecke: { laenge: NaN } }, { rueck: {} }, { gefahrenMeter: -5 }])
    assert.throws(() => prognose({ strecke: s, stand: voll, ...mehr }), RangeError, JSON.stringify(mehr));
  // unmögliche Temperatur gilt als unbekannt
  assert.equal(prognose({ strecke: s, stand: voll, temperatur: 999 }).restKm, 65);
  const leer = prognose({ strecke: s, stand: { prozent: 0 } });
  assert.equal(leer.ampel, 'rot');
  assert.equal(leer.prozentAmZiel, 0);
});

test('Lernen', () => {
  const fahrt = { prozentVorher: 90, prozentNachher: 50, km: 24, datum: sommer, temperatur: 20 }; // 60 km
  let h;
  for (let i = 0; i < 3; i++) h = lerne(h, fahrt);
  assert.equal(h.letzte.angenommen, true);
  assert.equal(persoenlicheReichweite(h, 75, sommer).km, 67.5); // halb Startwert, halb gelernt
  assert.equal(fahre({ strecke: flach(20), historie: h }).reichweiteVoll, 67.5);
  const vorher = h.fahrten.length;
  for (const [name, aenderung] of Object.entries({
    geladen: { geladen: true }, gestiegen: { prozentNachher: 95 }, kurz: { prozentNachher: 85 }, wenigKm: { km: 3 },
    tippfehler: { km: 240 }, winzig: { km: 6 }, text: { prozentVorher: 'x' }, ueber100: { prozentVorher: 190 }, gleich: { prozentNachher: 90 },
  })) {
    const neu = lerne(h, { ...fahrt, ...aenderung });
    assert.equal(neu.letzte.angenommen, false, name);
    assert.equal(neu.fahrten.length, vorher, name);
    assert.ok(neu.letzte.grund.length > 10);
  }
  // ein Ausreißer im erlaubten Bereich kippt den mittleren Wert nicht
  assert.equal(persoenlicheReichweite(lerne(h, { ...fahrt, km: 40 }), 75, sommer).km, 75 * 3 / 7 + 60 * 4 / 7);
  // Kälte wird herausgerechnet
  assert.ok(Math.abs(lerne(null, { ...fahrt, km: 24 * 0.88, temperatur: -7 }).fahrten[0].reichweite - 60) < 1e-9);
  // nach Jahreszeit getrennt, sobald genug Fahrten da sind
  for (let i = 0; i < 3; i++) h = lerne(h, { ...fahrt, km: 20, datum: winter });
  assert.deepEqual([persoenlicheReichweite(h, 75, winter).saison, persoenlicheReichweite(h, 75, winter).km], ['kalt', 62.5]);
  assert.equal(persoenlicheReichweite(h, 75, sommer).km, 67.5);
  // kaputter Speicher stört nicht
  assert.equal(persoenlicheReichweite({ fahrten: [null, { reichweite: 9999 }] }, 75).km, 75);
});

// Simulierter Routendienst: gerade Linie, aber um "umweg" länger als Luftlinie
function dienst({ umweg = 1.3, heimweg = umweg, fehler = false, extra = {} } = {}) {
  const start = [7.5, 51.6], rufe = [];
  const route = async (a, b) => {
    rufe.push([a, b]);
    if (fehler) throw new Error('überlastet');
    const km = abstand(a, b) / 1000 * (b[0] === start[0] && b[1] === start[1] ? heimweg : umweg);
    const s = strecke(km);
    s.punkte = s.meter.map(m => [a[0] + (b[0] - a[0]) * m / s.laenge, a[1] + (b[1] - a[1]) * m / s.laenge]);
    return { ...s, verboten: 0, ...extra };
  };
  const pausen = [];
  return { start, route, rufe, pausen, stand: voll, temperatur: 20, datum: sommer, warte: async ms => pausen.push(ms) };
}

test('Reichweitenkarte: einfach, 8 gedrosselte Anfragen', async () => {
  const d = dienst(), k = await reichweitenZiele(d);
  assert.equal(k.ziele.length, 8);
  assert.equal(k.anfragen, 8);
  assert.equal(d.pausen.length, 7);
  assert.ok(d.pausen.every(ms => ms >= 1000));
  for (const z of k.ziele) assert.ok(Math.abs(z.meter - 65000 / 1.2) < 10, String(z.meter)); // Spielraum mit "keine Höhendaten"
});

test('Reichweitenkarte: mit Rückfahrt, längerer Rückweg wird geprüft', async () => {
  const gleich = await reichweitenZiele({ ...dienst(), mitRueckfahrt: true });
  assert.equal(gleich.anfragen, 16);
  assert.ok(gleich.ziele.every(z => z.rueckwegGeprueft && z.meter < 65000 / 2));
  const d = dienst({ heimweg: 1.6 }), lang = await reichweitenZiele({ ...d, mitRueckfahrt: true });
  assert.equal(lang.anfragen, 24);
  assert.equal(lang.ziele.length, 8);
  assert.ok(lang.ziele[0].meter < gleich.ziele[0].meter);
});

test('Reichweitenkarte: kein Ergebnis statt falsches', async () => {
  const kaputt = dienst({ fehler: true }), k = await reichweitenZiele(kaputt);
  assert.equal(k.ziele.length, 0);
  assert.equal(k.anfragen, 3);
  for (const extra of [{ verboten: 100 }, { pruefung: { stufe: 'abgelehnt' } }])
    assert.equal((await reichweitenZiele(dienst({ extra }))).ziele.length, 0);
  assert.equal((await reichweitenZiele({ ...dienst(), stand: { prozent: 5 } })).anfragen, 0);
  await assert.rejects(reichweitenZiele({ ...dienst(), signal: AbortSignal.abort() }));
});

test('Fahrzeugdaten und Temperaturquelle', () => {
  assert.equal(findeFahrzeug('opel-rocks-e').vmax, 45);
  assert.equal(findeFahrzeug('gibtsnicht'), FAHRZEUGE[0]);
  assert.match(temperaturAnfrage([7.52345, 51.61678]), /latitude=51\.6&longitude=7\.5&/);
  assert.equal(leseTemperatur({ current: { temperature_2m: -3.2 } }), -3.2);
  assert.equal(leseTemperatur({}), null);
});

test('Anzeige in Kilometern beim heutigen Wetter', () => {
  const kalt = fahre({ strecke: flach(10), temperatur: -7 }), f = temperaturFaktor(-7);
  assert.ok(Math.abs(kalt.heute.jetztKm - kalt.jetztKm * f) < .11); // Akkuknopf und Band zeigen dieselbe Zahl
  assert.ok(kalt.heute.restBis < kalt.restBis && kalt.heute.restVon < kalt.restVon);
  const warm = fahre({ strecke: flach(10) });
  assert.equal(warm.heute.jetztKm, warm.jetztKm);
});
