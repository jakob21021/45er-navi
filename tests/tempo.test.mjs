// Alle Fahrten sind simuliert.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ergaenze, limitJetzt, leseBedingt, kachelnFuer, Tempoassistent, spieleWarnton, entsperreTon } from '../docs/tempo.js';
import { passt, wandle } from '../werkzeug/auswahl-strassen.mjs';

const MO = Date.parse('2027-01-11T10:00+01:00'); // Montag, Schulzeit
const GRAD = 111320, LAT = 51.5, KX = Math.cos(LAT * Math.PI / 180) * GRAD;
// Ort in Metern: x nach Osten, y nach Norden
const P = (x, y = 0) => [7 + x / KX, LAT + y / GRAD];

// Gerade Strecke nach Osten aus Stücken [Länge, Merkmale]
function strecke(...teile) {
  const punkte = [P(0)], meter = [0], abschnitte = [];
  for (const [l, m] of teile) {
    const von = meter.at(-1);
    for (let x = von + 25; x < von + l; x += 25) { punkte.push(P(x)); meter.push(x); }
    punkte.push(P(von + l)); meter.push(von + l);
    abschnitte.push({ von, bis: von + l, merkmale: { highway: 'residential', ...m } });
  }
  return { punkte, meter, abschnitte, laenge: meter.at(-1), hinweise: [] };
}

// Weg so, wie der Datenbau ihn liefert
const weg = (id, linie, tags) => wandle({ typ: 'w', id, tags: { highway: 'residential', ...tags }, linie });
const punkt = (id, p, tags) => wandle({ typ: 'n', id, tags, punkt: p });

// Fahrt mit einer Messung je Sekunde. tempo: km/h oder Funktion (Sekunde, Meter)
function fahre(s, a, tempo, { start = MO, meter = 0, sekunden = 1000, messung = () => ({}) } = {}) {
  const lauf = [];
  for (let i = 0; i < sekunden && meter < s.laenge; i++) {
    const kmh = typeof tempo === 'function' ? tempo(i, meter) : tempo;
    const m = { meter, kmh, genau: 8, zeit: start + i * 1000, strecke: s, ...messung(i, meter) };
    lauf.push({ i, ...m, ...a.neu(m) });
    meter += (kmh ?? 30) / 3.6;
  }
  return lauf;
}
const saetze = (lauf, art) => lauf.filter(x => x.ansage && (!art || x.ansage.art === art)).map(x => x.ansage.text);

test('Auswahl: nur fehlende Merkmale, gepackte Linie', () => {
  assert.equal(passt('w', { highway: 'residential', maxspeed: '30' }), false);
  assert.equal(passt('w', { highway: 'living_street' }), false); // liefert BRouter
  assert.equal(passt('w', { highway: 'residential', 'maxspeed:type': 'DE:zone30' }), true);
  assert.equal(passt('w', { highway: 'construction', construction: 'cycleway' }), false);
  assert.equal(passt('n', { railway: 'level_crossing' }), true);
  assert.equal(passt('r', { amenity: 'school' }), true);
  const w = weg(5, [P(0), P(50), P(100), P(100, 80)], { 'source:maxspeed': 'DE:zone:30' });
  assert.equal(w.z, '30');
  assert.equal(w.l.length, 6); // gerader Zwischenpunkt entfällt
  assert.equal(weg(6, [P(0), P(10)], { maxspeed: 'walk' }).z, 'walk');
  assert.equal(punkt(7, P(3), { amenity: 'school' }).t, 's');
});

test('Zuordnung: Parallelstraße und Querstraße zählen nicht', () => {
  const s = strecke([600, { maxspeed: '50' }]);
  ergaenze(s, [
    weg(1, [P(0, 12), P(600, 12)], { 'maxspeed:conditional': '10 @ (00:00-24:00)' }), // 12 m daneben
    weg(2, [P(300, -100), P(300, 100)], { 'maxspeed:conditional': '20 @ (00:00-24:00)' }), // quer
    weg(3, [P(0, 1), P(600, 1)], { highway: 'primary', 'maxspeed:variable': 'yes' }), // andere Straßenklasse
  ]);
  assert.deepEqual(s.tempoDaten.stuecke, []);
  assert.equal(limitJetzt(s, 300, MO).kmh, 50);
});

test('Zuordnung: Richtung', () => {
  const tags = { 'maxspeed:forward:conditional': '20 @ (00:00-24:00)' };
  const mit = ergaenze(strecke([300, { maxspeed: '50' }]), [weg(1, [P(0), P(300)], tags)]);
  const gegen = ergaenze(strecke([300, { maxspeed: '50', reversedirection: 'yes' }]), [weg(1, [P(300), P(0)], tags)]);
  assert.equal(limitJetzt(mit, 100, MO).kmh, 20);
  assert.equal(limitJetzt(gegen, 100, MO).kmh, 50);
  const fest = strecke([300, { maxspeed: '50', 'maxspeed:backward': '30', reversedirection: 'yes' }]);
  assert.equal(limitJetzt(fest, 100, MO).kmh, 30);
});

test('Limit: Zone, Spielstraße, wechselnd, Baustelle, unbekannt', () => {
  const s = strecke([200, { maxspeed: '30' }], [200, { highway: 'living_street', maxspeed: '10' }], [200, {}], [200, { maxspeed: '50' }], [200, { maxspeed: '50' }]);
  ergaenze(s, [
    weg(1, [P(0), P(200)], { 'zone:traffic': 'DE:urban', 'maxspeed:type': 'DE:zone30' }),
    weg(2, [P(600), P(800)], { 'maxspeed:variable': 'peak_traffic' }),
    weg(3, [P(800), P(1000)], { highway: 'construction', construction: 'residential' }),
  ]);
  assert.deepEqual([100, 300, 500, 700, 900].map(m => [limitJetzt(s, m, MO).kmh, limitJetzt(s, m, MO).art]),
    [[30, 'zone30'], [null, 'spielstrasse'], [null, 'unbekannt'], [null, 'wechsel'], [null, 'baustelle']]);
  const ohne = strecke([100, { maxspeed: '50' }]);
  assert.deepEqual([limitJetzt(ohne, 50, MO).kmh, limitJetzt(ohne, 50, MO).sicher], [50, false]);
});

test('Bedingungen lesen', () => {
  assert.deepEqual(leseBedingt('30 @ (Mo-Fr 07:00-17:00; SH off); 10 @ 22:00-06:00'),
    [{ wert: 30, bedingung: 'Mo-Fr 07:00-17:00; SH off' }, { wert: 10, bedingung: '22:00-06:00' }]);
  assert.equal(leseBedingt('none @ wet'), null);
  const s = ergaenze(strecke([300, { maxspeed: '50' }]), [weg(1, [P(0), P(300)], { 'maxspeed:conditional': '30 @ wet' })]);
  assert.equal(limitJetzt(s, 100, MO).kmh, null); // Wetter kennen wir hier nicht
  const lkw = ergaenze(strecke([300, { maxspeed: '50' }]), [weg(1, [P(0), P(300)], { 'maxspeed:conditional': '30 @ (weight>7.5)' })]);
  assert.equal(limitJetzt(lkw, 100, MO).kmh, 50);
});

const schule = () => ergaenze(strecke([800, { maxspeed: '50' }]), [weg(1, [P(400), P(800)], { 'maxspeed:conditional': '30 @ (Mo-Fr 07:00-17:00; PH off)' })]);

test('simuliert: Zeitlimit innerhalb, außerhalb und Umschalten während der Fahrt', () => {
  assert.equal(limitJetzt(schule(), 500, MO).kmh, 30);
  assert.equal(limitJetzt(schule(), 500, Date.parse('2027-01-11T18:00+01:00')).kmh, 50);
  assert.equal(limitJetzt(schule(), 500, Date.parse('2027-01-16T10:00+01:00')).kmh, 50);
  const abends = fahre(schule(), new Tempoassistent(), 45, { start: Date.parse('2027-01-11T18:00+01:00') });
  assert.deepEqual(saetze(abends), []);
  // Um 17:00:00 endet das Zeitlimit, während das Auto im Abschnitt steht
  const lauf = fahre(schule(), new Tempoassistent(), 45, { start: Date.parse('2027-01-11T16:59:20+01:00') });
  const bei = i => lauf[i].limit.kmh;
  assert.equal(bei(39), 30);
  assert.equal(bei(40), 50);
  assert.equal(lauf[45].stufe, 'normal');
});

test('simuliert: 50 → 30, ein Hinweis, eine Warnung mit Verzögerung', () => {
  const s = ergaenze(strecke([500, { maxspeed: '50' }], [500, { maxspeed: '30' }]), [weg(1, [P(500), P(1000)], { 'maxspeed:type': 'DE:zone30' })]);
  const lauf = fahre(s, new Tempoassistent(), 45);
  assert.deepEqual(saetze(lauf, 'voraus'), ['In 150 Metern beginnt eine 30er-Zone.']);
  const hinweis = lauf.find(x => x.ansage);
  assert.ok(500 - hinweis.meter <= 150 && 500 - hinweis.meter > 130);
  const toene = lauf.filter(x => x.warnton);
  assert.equal(toene.length, 2); // 40 s in der Zone: Warnung und eine Wiederholung
  assert.ok(toene[0].meter >= 500 + 4 * 12.5 - 1);
  assert.ok(toene[1].zeit - toene[0].zeit >= 30000);
  assert.equal(saetze(lauf, 'warnung')[0], 'Du fährst zu schnell. Hier gilt Tempo 30.');
});

test('simuliert: 30 → 20', () => {
  const s = strecke([400, { maxspeed: '30' }], [400, { maxspeed: '20' }]);
  const lauf = fahre(s, new Tempoassistent(), 30);
  const zuSchnell = 'Du fährst zu schnell. Hier gilt Tempo 20.';
  assert.deepEqual(saetze(lauf), ['Voraus gilt Tempo 20.', zuSchnell, zuSchnell]); // 48 s im Abschnitt: Warnung und eine Wiederholung
  assert.equal(lauf[0].stufe, 'nah');
});

test('simuliert: Warnung wiederholt sich nicht ständig', () => {
  const lauf = fahre(strecke([5000, { maxspeed: '30' }]), new Tempoassistent(), 45);
  const zeiten = lauf.filter(x => x.warnton).map(x => x.i);
  assert.deepEqual(zeiten, [4, 34, 64]);
});

test('simuliert: GPS-Schwankung flattert nicht und warnt nicht', () => {
  const lauf = fahre(strecke([1500, { maxspeed: '30' }]), new Tempoassistent(), i => [29, 33, 31, 35, 30, 34, 28][i % 7]);
  assert.equal(lauf.filter(x => x.warnton).length, 0);
  // Um die Schwelle herum wechselt die Stufe nicht bei jeder Messung
  const knapp = fahre(strecke([1500, { maxspeed: '30' }]), new Tempoassistent(), i => i < 5 ? 35 : i % 2 ? 31.5 : 34.5);
  assert.ok(knapp.slice(5).every(x => x.stufe === 'drueber'));
});

test('simuliert: GPS-Sprung, ungenaue und veraltete Messung', () => {
  const s = () => strecke([3000, { maxspeed: '50' }]);
  const sprung = fahre(s(), new Tempoassistent(), 45, { messung: (i, m) => i >= 20 && i < 22 ? { kmh: 90, meter: m + 300 } : {} });
  assert.equal(sprung.filter(x => x.warnton).length, 0);
  const ungenau = fahre(s(), new Tempoassistent(), 70, { messung: () => ({ genau: 45 }) });
  assert.equal(ungenau.filter(x => x.warnton).length, 0);
  assert.equal(ungenau[10].stufe, 'unbekannt');
  // Nur alle 5 s eine Messung: keine zusammenhängende Überschreitung
  const a = new Tempoassistent(), r = s();
  for (let i = 0; i < 20; i++) assert.equal(a.neu({ meter: i * 80, kmh: 60, genau: 8, zeit: MO + i * 5000, strecke: r }).warnton, false);
  // Dieselbe Messung mehrmals (nichts Neues vom GPS) zählt nicht als Dauer
  for (let i = 0; i < 10; i++) assert.equal(a.neu({ meter: 1600, kmh: 60, genau: 8, zeit: MO + 100000, strecke: r }).warnton, false);
  assert.equal(a.neu({ meter: 1700, kmh: null, genau: 8, zeit: MO + 110000, strecke: r }).stufe, 'unbekannt');
});

test('simuliert: unbekannt bleibt unbekannt', () => {
  const lauf = fahre(strecke([300, { maxspeed: '30' }], [500, {}]), new Tempoassistent(), 25);
  const hinten = lauf.filter(x => x.meter > 310);
  assert.ok(hinten.every(x => x.limit.kmh === null && x.stufe === 'unbekannt' && !x.ansage && !x.warnton));
});

test('simuliert: kurzer Abschnitt und kurze Lücke', () => {
  const kurz = fahre(strecke([400, { maxspeed: '50' }], [40, { maxspeed: '30' }], [400, { maxspeed: '50' }]), new Tempoassistent(), 45);
  assert.deepEqual(saetze(kurz), []);
  // 30, 20 m ohne Eintrag, wieder 30: kein zweiter Hinweis
  const luecke = fahre(strecke([400, { maxspeed: '50' }], [200, { maxspeed: '30' }], [20, {}], [200, { maxspeed: '30' }]), new Tempoassistent(), 29);
  assert.deepEqual(saetze(luecke), ['Voraus gilt Tempo 30.']);
});

test('simuliert: Abbiegeansage hat Vorrang, danach gilt die neue Straße', () => {
  const s = strecke([400, { maxspeed: '50' }], [400, { maxspeed: '30' }]);
  s.hinweise = [{ meter: 0, art: 1 }, { meter: 400, art: 10 }];
  const lauf = fahre(s, new Tempoassistent(), 45, { messung: i => ({ belegt: i >= 18 && i < 24 }) });
  assert.ok(lauf.slice(18, 24).every(x => !x.ansage));
  assert.equal(lauf[24].ansage.text, 'Nach dem Abbiegen gilt Tempo 30.');
  assert.ok(lauf[24].ansage.dauerS > 1 && lauf[24].ansage.vorrang === 1);
  assert.equal(lauf.find(x => x.meter >= 400).limit.kmh, 30);
});

test('simuliert: Spielstraße ohne erfundene Zahl', () => {
  const lauf = fahre(strecke([300, { maxspeed: '30' }], [300, { highway: 'living_street' }]), new Tempoassistent(), (i, m) => m < 300 ? 28 : 25);
  assert.deepEqual(saetze(lauf, 'voraus'), ['In 90 Metern beginnt ein verkehrsberuhigter Bereich.']);
  assert.equal(saetze(lauf, 'warnung')[0], 'Verkehrsberuhigter Bereich. Bitte Schrittgeschwindigkeit.');
  assert.ok(saetze(lauf, 'warnung').length <= 3);
  assert.ok(lauf.filter(x => x.meter > 301).every(x => x.limit.kmh === null && x.stufe === 'drueber'));
  assert.ok(lauf.some(x => x.warnton));
});

test('Warnton und Sprachwarnung getrennt schaltbar', () => {
  const s = () => strecke([500, { maxspeed: '30' }]);
  const nurTon = fahre(s(), new Tempoassistent({ sprachwarnung: false }), 45);
  assert.ok(nurTon.some(x => x.warnton) && !saetze(nurTon).length);
  const nurSatz = fahre(s(), new Tempoassistent({ warnton: false, lautstaerke: .4 }), 45);
  assert.ok(!nurSatz.some(x => x.warnton));
  assert.equal(nurSatz.find(x => x.ansage).ansage.lautstaerke, .4);
});

test('Bahnübergang und Schule', () => {
  const daten = [punkt(1, P(300), { railway: 'level_crossing' }), punkt(2, P(700, 50), { amenity: 'school' }), punkt(3, P(1100, 200), { amenity: 'school' })];
  const s = () => ergaenze(strecke([1400, { maxspeed: '30' }]), daten);
  assert.deepEqual(s().tempoDaten.punkte.map(p => p.art), ['bahnuebergang', 'schule']);
  assert.deepEqual(saetze(fahre(s(), new Tempoassistent(), 30)), ['Voraus ein Bahnübergang.', 'Achtung, Schule an der Strecke.']);
  // Lange an der Schranke: kein zweiter Hinweis
  const steht = fahre(s(), new Tempoassistent(), 0, { meter: 230, sekunden: 200 });
  assert.deepEqual(saetze(steht), ['Voraus ein Bahnübergang.']);
  const ferien = fahre(s(), new Tempoassistent(), 30, { start: Date.parse('2027-01-04T10:00+01:00') });
  assert.deepEqual(saetze(ferien), ['Voraus ein Bahnübergang.']);
});

test('Kacheln und Warnton', () => {
  assert.deepEqual(kachelnFuer(strecke([100, {}])), ['23_257']);
  const rufe = [], tu = name => (...a) => rufe.push([name, ...a]);
  const knoten = () => ({ connect: tu('connect'), start: tu('start'), stop: tu('stop'), frequency: {}, gain: { setValueAtTime: tu('set'), linearRampToValueAtTime: tu('rampe') } });
  const ctx = { currentTime: 2, state: 'suspended', resume: tu('resume'), createGain: knoten, createOscillator: knoten, createBufferSource: knoten, createBuffer: () => ({}) };
  assert.equal(spieleWarnton(ctx, .6), true);
  assert.ok(rufe.some(r => r[0] === 'rampe' && r[1] === .3));
  assert.equal(spieleWarnton(ctx, 0), false);
  assert.equal(spieleWarnton(null), false);
  assert.equal(entsperreTon(ctx), true);
});
