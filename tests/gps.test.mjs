import test from 'node:test';
import assert from 'node:assert/strict';
import { Tempofilter, Positionsfinder } from '../docs/gps.js';
import { strecke, fahre, halte, punkt } from './gps-hilfe.mjs';

const filtere = (messungen, f = new Tempofilter()) => messungen.map(m => f.neu(m));
const finde = (s, messungen, f = new Positionsfinder(s)) => messungen.map(m => ({ m, ...f.neu(m) }));
const nahe = (ist, soll, tol, text) => assert.ok(Math.abs(ist - soll) <= tol, `${text}: ${ist} statt ${soll} ± ${tol}`);
const nieDaneben = (lauf, text) => assert.ok(lauf.every(e => !e.daneben), text + ': fälschlich „daneben“');

test('Tempo: Gerätetempo wird bevorzugt, auch über 45', () => {
  const lauf = filtere(fahre([[0, 0], [2000, 0]], { v: 19.4, rausch: 5 }));
  nahe(lauf.at(-1).kmh, 69.8, 0.5, 'kmh');
  assert.equal(lauf.at(-1).zustand, 'ok');
});

test('Tempo: ohne Gerätetempo aus Position und Zeit, trotz Rauschen', () => {
  const lauf = filtere(fahre([[0, 0], [1000, 0]], { v: 12.5, rausch: 3, mitTempo: false }));
  for (const e of lauf.slice(6)) nahe(e.kmh, 45, 9, 'kmh');
  assert.equal(lauf[0].kmh, null, 'aus einer Messung gibt es kein Tempo');
});

test('Tempo: Stillstand an der Ampel', () => {
  for (const mitTempo of [true, false]) {
    const lauf = filtere(halte([0, 0], 40, { rausch: 3, mitTempo }));
    for (const e of lauf.slice(8)) assert.deepEqual(e, { kmh: 0, zustand: 'steht' }, 'mitTempo ' + mitTempo);
  }
});

test('Tempo: Anfahren folgt ohne große Verzögerung', () => {
  const f = new Tempofilter();
  filtere(halte([0, 0], 10), f);
  const lauf = filtere([3, 6, 9].map((v, i) => ({ punkt: punkt([i * 6, 0]), genau: 5, tempo: v, zeit: 10000 + i * 1000 })), f);
  nahe(lauf.at(-1).kmh, 32.4, 2, 'kmh nach 3 s');
});

test('Tempo: Ortssprung und Tempozacke werden verworfen', () => {
  const messungen = fahre([[0, 0], [500, 0]], { v: 10 });
  messungen[10] = { ...messungen[10], punkt: punkt([100, 800]) };
  messungen[20] = { ...messungen[20], tempo: 60 };
  for (const e of filtere(messungen).slice(1)) nahe(e.kmh, 36, 1, 'kmh');
});

test('Tempo: schlechtes, altes und fehlendes Signal ergeben null', () => {
  let jetzt = 0;
  const f = new Tempofilter({ uhr: () => jetzt });
  assert.deepEqual(f.stand(), { kmh: null, zustand: 'kein-signal' });
  filtere(fahre([[0, 0], [100, 0]], { v: 10 }), f); // letzte Messung bei 10 s
  jetzt = 12000; nahe(f.stand().kmh, 36, 0.1, 'kmh');
  jetzt = 14000; assert.deepEqual(f.stand(), { kmh: null, zustand: 'veraltet' });
  jetzt = 21000; assert.deepEqual(f.stand(), { kmh: null, zustand: 'kein-signal' });
  assert.deepEqual(f.neu({ punkt: punkt([300, 0]), genau: 120, tempo: 10, zeit: 22000 }), { kmh: null, zustand: 'ungenau' });
});

// Stadt: mehrere Abbiegungen
const STADT = [[0, 0], [200, 0], [200, 150], [400, 150], [400, 0], [600, 0]];

test('Stadtfahrt mit Rauschen: Fortschritt stimmt, nie daneben', () => {
  const s = strecke(STADT);
  for (let saat = 1; saat <= 20; saat++) {
    const lauf = finde(s, fahre(STADT, { v: 8, rausch: 5, genau: 8, saat }));
    nieDaneben(lauf, 'Saat ' + saat);
    nahe(lauf.at(-1).meter, s.laenge, 35, 'Ende');
    lauf.forEach((e, i) => nahe(e.meter, Math.min(i * 8, s.laenge), 45, `Saat ${saat}, Sekunde ${i}`));
  }
});

test('Landstraße mit 70 km/h ohne Gerätekurs', () => {
  const weg = [[0, 0], [800, 200], [1500, 200], [2500, -100]], s = strecke(weg);
  const lauf = finde(s, fahre(weg, { v: 19.4, rausch: 4, genau: 6, mitKurs: false, mitTempo: false }));
  nieDaneben(lauf, 'Landstraße');
  nahe(lauf.at(-1).meter, s.laenge, 40, 'Ende');
});

test('Stillstand mit Rauschen: kein Wandern, nie daneben', () => {
  const s = strecke(STADT), f = new Positionsfinder(s);
  finde(s, fahre([[0, 0], [100, 0]], { v: 10 }), f);
  const lauf = finde(s, halte([100, 0], 90, { rausch: 7, genau: 10, start: 11000 }), f);
  nieDaneben(lauf, 'Ampel');
  nahe(lauf.at(-1).meter, 100, 30, 'Meter');
});

test('Einzelner Ausreißer ändert nichts', () => {
  const s = strecke(STADT), messungen = fahre(STADT, { v: 8 });
  messungen[10] = { ...messungen[10], punkt: punkt([80, 900]) };
  messungen[30] = { ...messungen[30], punkt: punkt([230, 90]) }; // 30 m daneben, kein Sprung
  const lauf = finde(s, messungen);
  nieDaneben(lauf, 'Ausreißer');
  nahe(lauf[11].meter, 88, 5, 'danach weiter');
});

test('GPS-Ausfall im Tunnel: danach sauber wieder einsteigen', () => {
  const weg = [[0, 0], [1500, 0], [1500, 500]], s = strecke(weg);
  const messungen = fahre(weg, { v: 12.5, rausch: 3 }).filter((m, i) => i < 20 || i > 80); // 60 s ohne Signal
  const lauf = finde(s, messungen);
  nieDaneben(lauf, 'Tunnel');
  nahe(lauf[20].meter, 81 * 12.5, 30, 'erste Messung nach dem Tunnel');
});

test('Parallelstrecke in 15 und 30 m: kein Sprung auf den Rückweg', () => {
  for (const d of [15, 30]) {
    const weg = [[0, 0], [600, 0], [600, d], [0, d]], s = strecke(weg);
    for (let saat = 1; saat <= 10; saat++) {
      const lauf = finde(s, fahre(weg, { v: 10, rausch: 6, genau: 12, saat }));
      nieDaneben(lauf, `${d} m, Saat ${saat}`);
      lauf.slice(0, 55).forEach((e, i) => nahe(e.meter, i * 10, 60, `${d} m, Saat ${saat}, Sekunde ${i}`));
      nahe(lauf.at(-1).meter, s.laenge, 40, 'Ende');
    }
  }
});

test('Parallelstraße 35 m neben der Route: wird als daneben erkannt, nicht angeklebt', () => {
  const s = strecke([[0, 0], [1000, 0]]);
  const lauf = finde(s, fahre([[0, 0], [100, 0], [130, 35], [600, 35]], { v: 10, rausch: 2 }));
  assert.ok(lauf.at(-1).daneben);
  assert.deepEqual(lauf.at(-1).punkt, lauf.at(-1).m.punkt, 'echte Position zeigen');
});

test('Strecke kreuzt sich selbst: an der Kreuzung kein Sprung', () => {
  const weg = [[0, 0], [400, 0], [400, 200], [200, 200], [200, -200]], s = strecke(weg);
  for (let saat = 1; saat <= 10; saat++) {
    const lauf = finde(s, fahre(weg, { v: 10, rausch: 4, genau: 8, saat }));
    nieDaneben(lauf, 'Saat ' + saat);
    lauf.forEach((e, i) => nahe(e.meter, Math.min(i * 10, s.laenge), 50, `Saat ${saat}, Sekunde ${i}`));
  }
});

test('Verpasste Abbiegung: nach wenigen Sekunden daneben, nicht schon nach einer', () => {
  const s = strecke([[0, 0], [200, 0], [200, 300]]);
  const lauf = finde(s, fahre([[0, 0], [500, 0]], { v: 10, rausch: 2 }));
  const erste = lauf.findIndex(e => e.daneben);
  assert.ok(erste >= 23 && erste <= 26, 'daneben ab Sekunde ' + erste); // Abzweig bei Sekunde 20
  nahe(lauf.at(-1).meter, 200, 25, 'Fortschritt bleibt stehen');
});

test('Falsch abgebogen wird quer zur Strecke früh erkannt', () => {
  const s = strecke([[0, 0], [600, 0]]);
  const lauf = finde(s, fahre([[0, 0], [200, 0], [200, -200]], { v: 7 }));
  const erste = lauf.findIndex(e => e.daneben);
  assert.ok(erste > 0 && (erste - 200 / 7) * 7 < 45, 'Meter nach dem Abzweig: ' + (erste - 200 / 7) * 7);
});

test('Gegen die Fahrtrichtung gilt als daneben', () => {
  const s = strecke([[0, 0], [1000, 0]]), f = new Positionsfinder(s);
  finde(s, fahre([[0, 0], [300, 0]], { v: 10 }), f);
  assert.ok(finde(s, fahre([[300, 0], [100, 0]], { v: 10, start: 31000 }), f).at(-1).daneben);
});

test('Abkürzung: steigt weiter vorn wieder ein', () => {
  const s = strecke([[0, 0], [300, 0], [300, 500], [0, 500], [0, 1000]]);
  const lauf = finde(s, fahre([[0, 0], [100, 0], [0, 100], [0, 900]], { v: 10 }));
  assert.ok(!lauf.at(-1).daneben);
  nahe(lauf.at(-1).meter, s.laenge - 100, 20, 'Meter');
});

test('Sehr ungenaue Messungen lösen keine Neuberechnung aus', () => {
  const s = strecke([[0, 0], [1000, 0]]), f = new Positionsfinder(s);
  finde(s, fahre([[0, 0], [200, 0]], { v: 10 }), f);
  const lauf = finde(s, halte([220, 150], 30, { genau: 70, start: 21000 }), f);
  nieDaneben(lauf, 'ungenau');
  assert.equal(lauf.at(-1).sicher, false);
});

test('Einstieg mitten auf der Strecke, auch nach einer Phase abseits', () => {
  const s = strecke([[0, 0], [3000, 0]]), f = new Positionsfinder(s);
  finde(s, halte([1500, 300], 6), f);
  const lauf = finde(s, fahre([[1500, 0], [1800, 0]], { v: 10, start: 60000 }), f);
  assert.ok(!lauf.at(-1).daneben);
  nahe(lauf.at(-1).meter, 1800, 20, 'Meter');
});

test('Falsch abgebogen quer über einen späteren Streckenteil: kein Sprung dorthin', () => {
  const s = strecke([[0, 0], [300, 0], [300, 150], [0, 150]]);
  const lauf = finde(s, fahre([[0, 0], [100, 0], [100, 250]], { v: 10, rausch: 1 }));
  assert.ok(lauf.every(e => e.meter < 200), 'höchster Meter ' + Math.max(...lauf.map(e => e.meter)));
  assert.ok(lauf.at(-1).daneben);
});
