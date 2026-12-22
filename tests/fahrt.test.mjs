// Ablauf einer Fahrt mit simulierten Messungen, ohne Internet
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from '../docs/strecke.js';
import * as F from '../docs/fahrt.js';
import { Karte } from '../docs/karte.js';

const j = JSON.parse(fs.readFileSync(new URL('../testdaten.json', import.meta.url)));
const echte = () => { const s = S.baueStrecke(structuredClone(j), 45); S.eigeneHinweise(s, j.features[0].properties.voicehints); return s; };
const T0 = Date.UTC(2026, 11, 21, 11, 0);

function probe(s, { meter = 0, faktor = 1, start = null } = {}) {
  const p = new F.Probefahrer(s, { meter, zeit: T0 }), f = new F.Fahrt(s, { uhr: () => p.zeit, start }), lagen = [];
  for (let i = 0; i < 9000; i++) { const l = f.neu(p.schritt(faktor)); lagen.push(l); if (l.angekommen) break; }
  return { f, p, lagen };
}

test('Probefahrt: kommt an, bleibt auf der Strecke, hält das Tempo und sagt an', () => {
  const s = echte(), { f, lagen } = probe(s);
  assert.ok(lagen.at(-1).angekommen);
  assert.ok(lagen.every(l => !l.daneben), 'nie daneben');
  assert.ok(lagen.every(l => l.kmh == null || l.kmh <= 46), 'nie schneller als das Auto');
  assert.ok(lagen.filter(l => l.kmh == null).length < 3, 'Tempo ist fast immer bekannt');
  assert.ok(lagen.filter(l => l.ansage).length > 10);
  const b = f.bilanz();
  assert.ok(Math.abs(b.meterGesamt - s.laenge) < 80, `gefahren ${b.meterGesamt} von ${s.laenge}`);
  assert.ok(b.bedarfKm >= b.meterGesamt / 1000 * .99, 'Berge kommen dazu');
  assert.ok(b.dauer > s.dauer * .8 && b.dauer < s.dauer * 1.6, `Dauer ${b.dauer} statt ${s.dauer}`);
});

test('Fortsetzen: Bilanz läuft weiter, der übersprungene Teil zählt nicht doppelt', () => {
  const s = echte(), p = new F.Probefahrer(s, { meter: 5000, zeit: T0 });
  const f = new F.Fahrt(s, { start: 5000, uhr: () => p.zeit, vorher: { beginn: T0 - 600e3, meterGesamt: 5000, bedarfKm: 5.2 } });
  for (let i = 0; i < 60; i++) f.neu(p.schritt());
  assert.ok(Math.abs(f.bilanz().meterGesamt - p.m) < 40);
  assert.ok(f.bilanz().dauer > 600);
});

test('Einstieg mitten auf der Strecke zählt nicht als gefahren', () => {
  const s = echte(), p = new F.Probefahrer(s, { meter: 5000, zeit: T0 }), f = new F.Fahrt(s, { uhr: () => p.zeit });
  for (let i = 0; i < 20; i++) f.neu(p.schritt());
  assert.ok(f.pos.meter > 5000 && f.bilanz().meterGesamt < 400, `${f.bilanz().meterGesamt}`);
});

test('Falsch abgebogen: neu rechnen, Umweg zählt, nach Fehlschlägen länger warten', () => {
  const s = echte(), p = new F.Probefahrer(s, { zeit: T0 }), f = new F.Fahrt(s, { uhr: () => p.zeit });
  let m; for (let i = 0; i < 60; i++) m = p.schritt(), f.neu(m);
  const quer = (m.kurs + 90) % 360, rad = quer * Math.PI / 180;
  let ort = m.punkt;
  for (let i = 1; i <= 15; i++) {
    ort = [ort[0] + Math.sin(rad) * 11 / (111320 * Math.cos(ort[1] * Math.PI / 180)), ort[1] + Math.cos(rad) * 11 / 111320];
    f.neu({ punkt: ort, genau: 5, tempo: 11, kurs: quer, zeit: m.zeit + i * 1000 });
  }
  const jetzt = m.zeit + 15000;
  assert.ok(f.pos.daneben && f.sollNeu(jetzt));
  assert.ok(f.umweg > 60 && f.umweg < 170, `Umweg ${f.umweg}`);
  assert.equal(f.limit, null, 'neben der Strecke kein falsches Tempolimit');
  f.neuBegonnen(jetzt); assert.ok(!f.sollNeu(jetzt + 5000));
  f.neuGescheitert(jetzt); assert.ok(!f.sollNeu(jetzt + 20000)); assert.ok(f.sollNeu(jetzt + 24000));
  for (let i = 0; i < 9; i++) f.neuGescheitert(jetzt);
  assert.ok(f.sollNeu(jetzt + 60000), 'höchstens eine Minute Pause');
  const stand = F.standNachUmweg({ jetztProzent: 50, reichweiteVoll: 75 }, 1500);
  assert.equal(stand.prozent, 48);
});

test('Vorschau: nächstes Manöver, übernächstes nur bei dichter Folge', () => {
  const s = { laenge: 2000, hinweise: [{ meter: 0, art: 1 }, { meter: 500, art: 10 }, { meter: 560, art: 15 }, { meter: 1500, art: 10 }, { meter: 2000, art: 4 }] };
  assert.equal(F.vorschau(s, 100).in, 400);
  assert.equal(F.vorschau(s, 100).dann.art, 15);
  assert.equal(F.vorschau(s, 503).h.art, 10, 'bleibt kurz stehen, wenn man gerade abbiegt');
  assert.equal(F.vorschau(s, 520).dann, null);
  assert.equal(F.vorschau(s, 1990).h.art, 4);
});

test('Unsichere Stelle voraus und Sperre voraus', () => {
  const s = { laenge: 1000, meter: [0, 1000], punkte: [[7, 51], [7, 51.009]], pruefung: { stellen: [{ von: 400, bis: 500, grund: 'Feldweg' }] } };
  assert.equal(F.stelleVoraus(s, 0), null);
  assert.equal(F.stelleVoraus(s, 100).in, 300);
  assert.equal(F.stelleVoraus(s, 450).in, 0);
  assert.equal(F.stelleVoraus(s, 501), null);
  const g = F.sperreVoraus(s, 100);
  assert.ok(S.abstand(g.punkt, S.punktBei(s, 100)) > g.radius + 20, 'wir stehen nicht selbst in der Sperre');
  assert.equal(F.sperreVoraus(s, 900), null, 'kurz vor dem Ziel würde die Sperre das Ziel treffen');
});

test('Wenden nur, wenn die Route wirklich nach hinten führt', () => {
  const s = { laenge: 1000, meter: [0, 1000], punkte: [[7, 51], [7, 51.009]] };
  assert.ok(F.mussWenden(s, 180)); assert.ok(!F.mussWenden(s, 0)); assert.ok(!F.mussWenden(s, 100)); assert.ok(!F.mussWenden(s, null));
});

test('Straßenname: passende Richtung und Nähe, sonst keiner', () => {
  const nord = { properties: { name: 'Nordstraße' }, geometry: { type: 'LineString', coordinates: [[7, 51], [7, 51.01]] } };
  const quer = { properties: { name: 'Querweg' }, geometry: { type: 'MultiLineString', coordinates: [[[6.99, 51.005], [7.01, 51.005]]] } };
  const nur = { properties: { ref: 'B54;B236' }, geometry: { type: 'LineString', coordinates: [[7.01, 51], [7.01, 51.01]] } };
  assert.equal(F.findeStrassenname([nord, quer], [7.00005, 51.005], 2), 'Nordstraße');
  assert.equal(F.findeStrassenname([nord, quer], [7, 51.005], 270), 'Querweg');
  assert.equal(F.findeStrassenname([nord, quer], [7.001, 51.003], 0), null);
  assert.equal(F.findeStrassenname([nur], [7.01, 51.005], 180), 'B 54');
  const s = echte(), h = s.hinweise.find(h => h.art === 10), p = F.hinterManoever(s, h);
  assert.ok(S.projiziere(s, p.punkt).abstand < 1);
});

test('Kamera: näher vor Kreuzungen, weiter auf Geraden, nie sprunghaft', () => {
  assert.ok(F.kameraZoom(40, 40) > F.kameraZoom(40, 500));
  assert.ok(F.kameraZoom(45, 2000) < F.kameraZoom(20, 500));
  for (let m = 0; m < 890; m += 10) assert.ok(Math.abs(F.kameraZoom(40, m) - F.kameraZoom(40, m + 10)) < .12, `Sprung bei ${m}`);
});

test('Nacht: Dortmund im Dezember und im Juni', () => {
  const ort = [7.46, 51.51];
  assert.ok(!F.istNacht(ort, Date.UTC(2026, 11, 21, 11))); assert.ok(F.istNacht(ort, Date.UTC(2026, 11, 21, 16, 30)));
  assert.ok(!F.istNacht(ort, Date.UTC(2026, 11, 21, 15, 0))); assert.ok(F.istNacht(ort, Date.UTC(2026, 11, 21, 6, 0)));
  assert.ok(!F.istNacht(ort, Date.UTC(2026, 5, 21, 19, 30))); assert.ok(F.istNacht(ort, Date.UTC(2026, 5, 21, 23)));
});

test('Texte: Entfernung, Dauer, Spanne', () => {
  assert.equal(F.alsWeg(8), '10 m'); assert.equal(F.alsWeg(333), '350 m'); assert.equal(F.alsWeg(1240), '1,2 km'); assert.equal(F.alsWeg(980), '1,0 km');
  assert.equal(F.alsDauer(20), '1 min'); assert.equal(F.alsDauer(3900), '1 h 05 min'); assert.equal(F.alsKm(12340), '12,3');
  assert.equal(F.alsSpanne(31.8, 43.2), '31 bis 43 km'); assert.equal(F.alsSpanne(-4, 3), '0 bis 3 km'); assert.equal(F.alsSpanne(-9, -1), '0 km');
});

test('Straße voraus gesperrt: bleibt offen und wird weiter versucht, bis man vorbei ist', () => {
  const s = echte(), p = new F.Probefahrer(s, { zeit: T0 }), f = new F.Fahrt(s, { uhr: () => p.zeit });
  const fahre = () => f.neu(p.schritt());
  for (let i = 0; i < 20; i++) fahre();
  const g = F.sperreVoraus(s, f.pos.meter), bis = f.pos.meter + 70 + 40, laufend = new AbortController();
  f.sperre([g], laufend);
  assert.ok(laufend.signal.aborted, 'eine laufende Anfrage kennt die Sperre nicht');
  assert.ok(!f.pos.daneben && f.sollNeu(p.zeit), 'sofort rechnen, auch auf der Linie');
  f.neuBegonnen(p.zeit); f.neuGescheitert(p.zeit); fahre();
  assert.ok(f.sperreOffen && !f.pos.daneben, 'die nächste Messung vergisst die Sperre nicht');
  assert.ok(!f.sollNeu(p.zeit + 5000)); assert.ok(f.sollNeu(p.zeit + 30000), 'neuer Versuch nach der Wartezeit');
  while (f.pos.meter < bis) fahre();
  assert.ok(!f.sperreOffen && !f.sollNeu(p.zeit + 600000), 'vorbei: nichts mehr zu umfahren');
});

test('Neue Route führt noch durch die Sperre: Warnung bleibt. Führt sie vorbei, ist es erledigt', () => {
  const s = echte(), f = new F.Fahrt(s, { uhr: () => T0 });
  f.sperre([{ punkt: S.punktBei(s, 10), radius: 25 }]); // wir stehen darin
  f.neuBegonnen(T0); f.neueStrecke(echte());
  assert.ok(f.sperreOffen);
  assert.ok(!f.sollNeu(T0 + 13000) && f.sollNeu(T0 + 30000), 'mit wachsender Pause');
  f.sperre([{ punkt: [s.punkte[0][0] - 1, s.punkte[0][1]], radius: 25 }]);
  f.neueStrecke(echte());
  assert.ok(!f.sperreOffen);
});

test('Erste Fahrlage ohne vorherigen Standort: das Auto hat einen Ort, bevor es auf die Karte kommt', () => {
  let ort = null, drauf = false;
  const auto = { setLngLat(p) { ort = p; return this; }, addTo() { assert.ok(ort, 'ohne Ort wirft MapLibre'); drauf = true; return this; } };
  const karte = { lage: null, zeigt: null, auto, daten: {}, quelle() {}, starte() {} };
  Karte.prototype.fahre.call(karte, { strecke: null, meter: 0, punkt: [7, 51], kurs: 0 });
  assert.ok(drauf);
});

test('Abseits jeder Straße stehen: nicht immer wieder dieselbe neue Route anfragen', () => {
  const s = echte(), f = new F.Fahrt(s, { uhr: () => T0 }), a = s.punkte[0];
  const ort = [a[0], a[1] + 300 / 111320]; // 300 m neben der Strecke
  let zeit = T0;
  const stehe = p => { for (let i = 0; i < 6; i++) f.neu({ punkt: p, genau: 5, tempo: 0, kurs: null, zeit: zeit += 1000 }); };
  stehe(ort); assert.ok(f.sollNeu(zeit));
  f.neuBegonnen(zeit); f.neueStrecke(echte()); stehe(ort);
  assert.ok(f.pos.daneben, 'auch die neue Route liegt weit weg');
  assert.ok(!f.sollNeu(zeit + 600000), 'ohne Ortswechsel keine neue Anfrage');
  stehe([ort[0], ort[1] + 80 / 111320]);
  assert.ok(f.sollNeu(zeit + 600000), 'nach 80 m darf wieder gerechnet werden');
  f.neuBegonnen(zeit); f.neuGescheitert(zeit);
  assert.ok(f.sollNeu(zeit + 30000), 'nach einem Fehlschlag wird auch im Stand wieder versucht');
});
