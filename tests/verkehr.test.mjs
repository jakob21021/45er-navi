// Verkehr ohne Internet. Vorlagen: gekürzte echte Antworten vom 2026-12-22.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ladeVerkehr, alsSperren, ohneZiele, aufStrecke, RADIUS, QUELLEN } from '../docs/verkehr.js';

const JETZT = Date.parse('2026-12-22T14:00:00+01:00');
const TAG = 86400000;
const ms = d => Date.parse(d + 'T00:00:00Z');

// Strecke West -> Ost durch Bochum (Breite 51.47), Länge ca. 2,1 km
const weg = pts => {
  const meter = [0];
  for (let i = 1; i < pts.length; i++) meter.push(meter[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * 69350, (pts[i][1] - pts[i - 1][1]) * 111320));
  return { punkte: pts, meter };
};
const STRECKE = weg([[7.20, 51.47], [7.215, 51.47], [7.23, 51.47]]);

const bochum = (extra = {}, linie = [[7.210, 51.47], [7.212, 51.47]]) => ({
  type: 'Feature', geometry: { type: 'LineString', coordinates: linie },
  properties: { NUMSTR: '1429/2026', STANDORT: 'Universitätsstr.150', DATUMVON: ms('2026-02-19'), DATUMBIS: ms('2027-12-17'), MERKMAL: 'Baustelleneinrichtungsfläche, Sonstiges', BEEINTRAEC: 'Vollsperrung Fahrbahn', ...extra },
});
const fc = (...features) => ({ type: 'FeatureCollection', features });

const dwd = (extra = {}) => ({
  type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: [[[[7.19, 51.46], [7.24, 51.46], [7.24, 51.48], [7.19, 51.48], [7.19, 51.46]]]] },
  properties: { NAME: 'Stadt Bochum', STATUS: 'Actual', MSGTYPE: 'Alert', EVENT: 'GLÄTTE', SEVERITY: 'Minor', SENT: '2026-12-22T11:40:00Z', ONSET: '2026-12-22T11:00:00Z', EXPIRES: '2026-12-23T09:00:00Z', HEADLINE: 'Amtliche WARNUNG vor GLÄTTE', DESCRIPTION: 'Es besteht Glättegefahr.', ...extra },
});

const lhp = (...features) => ({ apiVersion: '1.0 beta', status: 'success', updated: '2026-12-22T14:13:47+01:00', type: 'FeatureCollection', features });
const herne = fc();

// Netz-Attrappe: Antwort je Dienst; Text = Unsinn, Error = Ausfall
function netz(antworten = {}) {
  const abrufe = [];
  const holer = async url => {
    abrufe.push(url);
    const name = ['dwd.de', 'hochwasserzentralen', 'bochum', 'dortmund', 'herne'].find(n => url.includes(n));
    const a = antworten[name] ?? { 'dwd.de': fc(), hochwasserzentralen: lhp(), bochum: fc(), dortmund: [], herne }[name];
    if (a instanceof Error) throw a;
    return { ok: true, status: 200, text: typeof a === 'string' ? a : JSON.stringify(a) };
  };
  return { holer, abrufe };
}
const lade = (antworten, wahl = {}) => ladeVerkehr({ strecke: STRECKE, jetzt: JETZT, speicher: new Map(), auswahl: QUELLEN, holer: netz(antworten).holer, ...wahl });

test('Bochum ist abgeschaltet: wird in der App nie gefragt', async () => {
  const { holer, abrufe } = netz({ bochum: fc(bochum()) });
  const e = await ladeVerkehr({ strecke: STRECKE, jetzt: JETZT, speicher: new Map(), holer });
  assert.ok(abrufe.length > 0);
  assert.ok(!abrufe.some(u => u.includes('bochum')));
  assert.equal(e.meldungen.length, 0);
  assert.ok(!e.quellen.some(q => q.name === 'Stadt Bochum'));
  assert.ok(!e.hinweise.some(h => h.includes('Bochum')));
});

test('Vollsperrung auf der Strecke wird gemeldet und zum Kreis', async () => {
  const e = await lade({ bochum: fc(bochum()) });
  assert.equal(e.meldungen.length, 1);
  const [m] = e.meldungen;
  assert.equal(m.art, 'sperrung');
  assert.equal(m.sperrt, true);
  assert.ok(Math.abs(aufStrecke(e.meldungen, STRECKE)[0].meter - 690) < 40);
  assert.equal(aufStrecke(e.meldungen, STRECKE, 1500).length, 0);
  const s = alsSperren(e.meldungen, JETZT);
  assert.equal(s.length, 1);
  assert.equal(s[0].radius, RADIUS);
  assert.ok(Math.abs(s[0].punkt[0] - 7.211) < 0.0002);
});

test('neben der Strecke: nichts, auch nicht die berührende Seitenstraße', async () => {
  const daneben = bochum({}, [[7.210, 51.472], [7.212, 51.472]]);
  const seite = bochum({ NUMSTR: '2' }, [[7.22, 51.47], [7.22, 51.473]]);
  assert.equal((await lade({ bochum: fc(daneben, seite) })).meldungen.length, 0);
});

test('Ausschnitt statt Strecke', async () => {
  const e = await lade({ bochum: fc(bochum({}, [[7.210, 51.472], [7.212, 51.472]])) }, { strecke: undefined, ausschnitt: [51.46, 7.2, 51.48, 7.23] });
  assert.equal(e.meldungen.length, 1);
});

test('abgelaufen und noch nicht gültig werden aussortiert', async () => {
  const e = await lade({
    bochum: fc(bochum({ DATUMBIS: ms('2026-12-21') }), bochum({ NUMSTR: '2', DATUMVON: ms('2026-12-23') })),
    'dwd.de': fc(dwd({ EXPIRES: '2026-12-22T12:00:00Z' }), dwd({ EVENT: 'STURMBÖEN', ONSET: '2026-12-22T18:00:00Z', HEADLINE: 'Amtliche WARNUNG vor STURMBÖEN' })),
  });
  assert.equal(e.meldungen.length, 0);
  assert.ok(e.hinweise.some(h => h.includes('STURMBÖEN ab')));
});

test('der letzte Tag zählt noch ganz, danach ist Schluss', async () => {
  const antwort = { bochum: fc(bochum({ DATUMBIS: ms('2026-12-22') })) };
  const e = await lade(antwort);
  assert.equal(e.meldungen.length, 1);
  assert.equal(alsSperren(e.meldungen, JETZT + TAG).length, 0);
});

test('Doppelte werden zusammengefasst', async () => {
  const e = await lade({
    bochum: fc(bochum(), bochum({ BEEINTRAEC: ' ' })),
    'dwd.de': fc(dwd(), dwd({ NAME: 'Stadt Herne' })),
  });
  assert.equal(e.meldungen.filter(m => m.quelle === 'Stadt Bochum').length, 1);
  const w = e.meldungen.filter(m => m.art === 'glaette');
  assert.equal(w.length, 1);
  assert.match(w[0].text, /Bochum, Stadt Herne/);
  assert.equal(w[0].sperrt, false);
  assert.equal(alsSperren(e.meldungen, JETZT).length, 1);
});

test('unsichere Meldungen werden nur angezeigt', async () => {
  const faelle = ['Halbseitige Sperrung Fahrbahn', 'Teil/Vollsperrung Fahrbahn', 'Vollsperrung Fahrbahn, Nur bestimmte Uhrzeit', 'Vollsperrung Richtungsfahrbahn', 'Teilsperrung Fahrbahn, Vollsperrung Gehweg'];
  for (const BEEINTRAEC of faelle) {
    const e = await lade({ bochum: fc(bochum({ BEEINTRAEC })) });
    assert.equal(e.meldungen.length, 1, BEEINTRAEC);
    assert.equal(alsSperren(e.meldungen, JETZT).length, 0, BEEINTRAEC);
  }
  assert.equal((await lade({ bochum: fc(bochum({ BEEINTRAEC: 'Vollsperrung Gehweg, Vollsperrung Radweg' })) })).meldungen.length, 0);
});

test('Dortmund: nur ein Punkt, also Anzeige ohne Sperre', async () => {
  const strecke = weg([[7.47, 51.48], [7.49, 51.48]]);
  const e = await lade({ dortmund: [{ geografische_koordinate: { lon: 7.48, lat: 51.48 }, art_der_baumassnahme: 'Hammer Straße / Stromleitungen // Vollsperrung', einschrankung: null, von: '2026-12-01', bis: '2026-12-31' }] }, { strecke });
  assert.equal(e.meldungen[0].sperrt, true);
  assert.equal(alsSperren(e.meldungen, JETZT).length, 0);
});

test('Hochwasser als Fläche, Entwarnung nicht', async () => {
  const gebiet = lhpClass => ({ type: 'Feature', id: 'NW_' + lhpClass, geometry: { type: 'Polygon', coordinates: [[[7.19, 51.46], [7.24, 51.46], [7.24, 51.48], [7.19, 51.48], [7.19, 51.46]]] }, areaDesc: 'Testgebiet', lhpClass: String(lhpClass), lhpClassName: 'Hochwasser' });
  const e = await lade({ hochwasserzentralen: lhp(gebiet(4), gebiet(1)) });
  assert.equal(e.meldungen.length, 1);
  assert.equal(e.meldungen[0].art, 'hochwasser');
});

test('Meldungen über Kontrollen werden verworfen', async () => {
  const e = await lade({
    bochum: fc(bochum({ MERKMAL: 'Geschwindigkeitskontrolle' }), bochum({ NUMSTR: '2', STANDORT: 'Blitzer Wittener Str.' })),
    'dwd.de': fc(dwd({ DESCRIPTION: 'Radarkontrolle' })),
  });
  assert.equal(e.meldungen.length, 0);
});

test('Ausfall und Unsinn einer Quelle reißen die anderen nicht mit', async () => {
  for (const kaputt of [new Error('weg'), '<html>Wartung</html>', { error: { code: 400 } }, 'null', fc({ geometry: 7 })]) {
    const e = await lade({ bochum: kaputt, 'dwd.de': fc(dwd()) });
    assert.equal(e.quellen.find(q => q.name === 'Stadt Bochum').zustand, 'ausfall');
    assert.equal(e.meldungen.length, 1);
    assert.ok(e.hinweise.some(h => h.startsWith('Stadt Bochum')));
  }
});

test('Zwischenspeicher: selten abrufen, nach Ausfall alten Stand zeigen', async () => {
  const speicher = new Map(), gut = netz({ bochum: fc(bochum()) }), tot = netz({ bochum: new Error('weg') });
  const bei = (jetzt, n) => ladeVerkehr({ strecke: STRECKE, jetzt, speicher, auswahl: QUELLEN, holer: n.holer, arten: ['sperrung'] });
  await bei(JETZT, gut);
  await bei(JETZT + 60000, gut);
  assert.equal(gut.abrufe.length, 1);
  const e = await bei(JETZT + 2 * 3600000, tot);
  assert.equal(e.quellen[0].zustand, 'veraltet');
  assert.equal(e.quellen[0].abruf, JETZT);
  assert.equal(e.meldungen.length, 1);
  await bei(JETZT + 2 * 3600000 + 1000, tot);
  assert.equal(tot.abrufe.length, 1);
  assert.equal((await bei(JETZT + 8 * 3600000, tot)).meldungen.length, 0);
});

test('Städte abseits der Strecke werden nicht abgefragt', async () => {
  const n = netz();
  const e = await lade({}, { holer: n.holer, strecke: weg([[6.75, 51.43], [6.77, 51.43]]) });
  assert.equal(n.abrufe.length, 2);
  assert.equal(e.quellen.filter(q => q.zustand === 'nicht-noetig').length, 3);
});

test('Sperren am Ziel werden für berechne herausgenommen', async () => {
  const s = alsSperren((await lade({ bochum: fc(bochum()) })).meldungen, JETZT);
  const r = ohneZiele(s, [s[0].punkt]);
  assert.equal(r.sperren.length, 0);
  assert.equal(r.amZiel.length, 1);
  assert.equal(ohneZiele(s, [[7.3, 51.5]]).sperren.length, 1);
});
