// Ablauflogik der Oberfläche, ohne Bildschirm und ohne Internet. Alles simuliert.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as A from '../docs/ablauf.js';
import { stellenZeile } from '../docs/ablauf.js';
import { Ansager } from '../docs/ansagen.js';
import { berechne } from '../docs/dienste.js';
import { strecke, punkt } from './gps-hilfe.mjs';

const T = Date.parse('2026-12-22T14:00:00+01:00'); // Dienstag

test('Einstellungen: alte Werte gelten weiter, Unsinn nicht, Neues bekommt den Grundwert', () => {
  const e = A.leseEinstellungen({ tempowarnung: false, farbe: 'blau', reserveKm: 15, lautstaerke: 'laut', sortierung: 'quer', licht: 'nacht', temperatur: 4 });
  assert.equal(e.tempowarnung, false); assert.equal(e.farbe, 'blau'); assert.equal(e.reserveKm, 15); assert.equal(e.licht, 'nacht'); assert.equal(e.temperatur, 4);
  assert.equal(e.lautstaerke, 80); assert.equal(e.sortierung, 'schnell'); assert.equal(e.neuAuto, true);
  assert.deepEqual(A.leseEinstellungen(null), { ...A.GRUND });
  assert.equal(A.leseEinstellungen({ lautstaerke: 900 }).lautstaerke, 100);
});

test('Verkehrsschalter bestimmen, was abgerufen wird', () => {
  const e = { ...A.GRUND };
  assert.ok(A.verkehrsArten(e).includes('sperrung') && A.verkehrsArten(e).includes('nebel') && A.verkehrsArten(e).includes('hochwasser'));
  assert.deepEqual(A.verkehrsArten(e, { nurBau: true }), ['baustelle', 'sperrung', 'behinderung']);
  assert.deepEqual(A.verkehrsArten({ ...e, vSperrungen: false }, { nurBau: true }), ['baustelle', 'behinderung']);
  assert.ok(!A.verkehrsArten({ ...e, vWetter: false }).includes('glaette'));
  assert.deepEqual(A.verkehrsArten({ ...e, verkehr: false }), []);
});

test('Tempo-Schalter wirken auf den Assistenten', () => {
  const w = x => A.assistentWahl({ ...A.GRUND, ...x });
  assert.deepEqual(w({}), { warnton: true, sprachwarnung: true, vorwarnung: true, gefahren: true, lautstaerke: .8 });
  assert.equal(w({ warnton: false }).warnton, false);
  assert.ok(!w({ tempowarnung: false }).warnton && !w({ tempowarnung: false }).sprachwarnung && w({ tempowarnung: false }).vorwarnung);
  assert.equal(w({ tempoSprache: false }).vorwarnung, false);
  assert.ok(!w({ lautstaerke: 0 }).warnton && !w({ lautstaerke: 0 }).sprachwarnung);
});

test('Suchmitte: Art stimmt immer, nie ein erfundener Standort', () => {
  const m = x => A.suchmitte({ jetzt: T, ...x });
  assert.equal(m({ ort: [7.2, 51.5], ortZeit: T - 1000 }).mitteArt, 'gps');
  assert.equal(m({ ort: [7.2, 51.5], ortZeit: T - 3600e3 }).mitteArt, 'zuletzt');
  assert.equal(m({ zuletzt: { punkt: [7.2, 51.5] }, kartenmitte: [7.4, 51.5] }).mitteArt, 'zuletzt');
  assert.equal(m({ zuletzt: { punkt: [7.2, 51.5] }, kartenmitte: [7.4, 51.5], karteBewegt: true }).mitteArt, 'karte');
  assert.deepEqual(m({ kartenmitte: [7.4, 51.5] }), { mitte: [7.4, 51.5], mitteArt: 'karte' });
  assert.deepEqual(m({}), { mitte: null, mitteArt: null });
  assert.equal(m({ manuell: { name: 'Herne', punkt: [7.2, 51.5] }, ort: [1, 2], ortZeit: T }).mitteArt, 'manuell');
  assert.equal(m({ ort: [7.2, 51.5], ortZeit: T, standortErlaubt: false, kartenmitte: [7.4, 51.5] }).mitteArt, 'karte', 'Schalter „standortbasierte Suche“ aus');
});

test('Treffertexte: Luftlinie heißt Luftlinie, Unbekanntes heißt unbekannt', () => {
  assert.equal(A.wegText({ luftlinie: 1234, fahrzeit: null }, 'gps'), '1,2 km Luftlinie');
  assert.equal(A.wegText({ luftlinie: 800, fahrzeit: null }, 'karte'), '800 m Luftlinie ab Kartenmitte');
  assert.match(A.wegText({ luftlinie: 800, fahrzeit: null }, 'zuletzt'), /ab letztem Standort/);
  assert.equal(A.wegText({ luftlinie: 1234, fahrstrecke: 2100, fahrzeit: 300 }, 'gps'), '2,1 km Fahrt, 5 min');
  assert.equal(A.wegText({ luftlinie: 1234, fahrstrecke: 2100, fahrzeit: 300 }, 'manuell', 'Herne Mitte'), '2,1 km Fahrt, 5 min ab Herne Mitte');
  assert.equal(A.wegText({ luftlinie: null }, null), 'Entfernung unbekannt');
  assert.match(A.oeffnungText(null, T).text, /unbekannt/);
  assert.equal(A.oeffnungText('Mo-Fr 08:00-20:00', T).offen, true);
  assert.match(A.oeffnungText('Mo-Fr 08:00-20:00', T).text, /^Geöffnet bis 20:00/);
  assert.match(A.oeffnungText('Mo-Fr 08:00-12:00', T).text, /^Geschlossen, öffnet Mi 08:00/);
  assert.equal(A.oeffnungText('sunrise-sunset', T).offen, null);
  assert.match(A.reichweiteText({ erreichbar: null }, null).text, /unbekannt/);
  assert.match(A.reichweiteText({ erreichbar: false, fahrstrecke: null }, 20000).text, /wohl nicht.*Luftlinie/);
  assert.equal(A.adresse({ name: 'REWE', strasse: 'Hauptstr. 1', plz: '44787', stadt: 'Bochum', stadtteil: 'Mitte' }), 'Hauptstr. 1, 44787 Bochum, Mitte');
});

test('Routen: die bevorzugte Art steht oben', () => {
  const r = [{ art: 'schnell', dauer: 10, laenge: 9, energie: 5 }, { art: 'kurz', dauer: 12, laenge: 7, energie: 6 }, { art: 'entspannt', dauer: 15, laenge: 10, energie: 4 }];
  assert.deepEqual(['schnell', 'kurz', 'sparsam', 'entspannt'].map(a => A.sortiere(r, a)[0].art), ['schnell', 'kurz', 'entspannt', 'entspannt']);
  assert.equal(A.sortiere([{ dauer: 1 }], 'sparsam').length, 1);
});

test('Sprechen: Abbiegeansage hat Vorrang vor dem Tempo-Satz', () => {
  let zeit = 0; const gesagt = [], p = new A.Sprechplan({ sprich: (t, l) => gesagt.push([t, l]), uhr: () => zeit });
  p.wichtig('In 200 Metern rechts abbiegen.');
  assert.equal(p.tempo({ text: 'Du fährst zu schnell.', lautstaerke: .5 }), false);
  zeit = 10000;
  assert.equal(p.tempo({ text: 'Du fährst zu schnell.', lautstaerke: .5 }), true);
  p.wichtig('Jetzt rechts abbiegen.');
  assert.deepEqual(gesagt.map(g => g[0]), ['In 200 Metern rechts abbiegen.', 'Du fährst zu schnell.', 'Jetzt rechts abbiegen.']);
  assert.equal(gesagt[1][1], .5);
});

test('Ansager.bald: kurz vor einer Ansage und bis zur Abbiegung warten andere Sätze', () => {
  const a = new Ansager({ laenge: 2000, hinweise: [{ meter: 0, art: 1 }, { meter: 1000, art: 10 }, { meter: 2000, art: 4 }] });
  const kmh = 36; // 10 m/s: Ansage bei 200 m und 40 m
  assert.ok(!a.bald(500, kmh)); assert.ok(a.bald(770, kmh));
  assert.ok(a.pruefe(801, kmh)); assert.ok(!a.bald(850, kmh)); assert.ok(a.bald(925, kmh));
  assert.ok(a.pruefe(962, kmh)); assert.ok(a.bald(980, kmh)); assert.ok(!a.bald(1010, kmh));
});

// ---------- Vollsperrungen ----------
const gerade = () => Object.assign(strecke([[0, 0], [2000, 0]]), { zwischen: [] });
const bogen = () => Object.assign(strecke([[0, 0], [500, 300], [1500, 300], [2000, 0]]), { zwischen: [] });
const sperre = (von = 800, bis = 950, mehr = {}) => ({ id: 's', art: 'sperrung', sperrt: true, titel: 'Vollsperrung: Teststraße', text: '', quelle: 'Stadt Bochum', von: null, bis: null,
  punkt: punkt([von, 0]), linie: null, linien: [[punkt([von, 0]), punkt([bis, 0])]], sperrLinien: [[punkt([von, 0]), punkt([bis, 0])]], ...mehr });
const laden = m => async () => ({ meldungen: m, quellen: [], hinweise: [] });

test('Vollsperrung auf der Route wird umfahren, nur mit der 45er-Rechnung', async () => {
  let kreise = null;
  const l = await A.umfahre({ strecke: gerade(), lade: laden([sperre()]), rechne: async k => { kreise = k; return bogen(); }, ziele: [punkt([2000, 0])], jetzt: T });
  assert.ok(l.neu && kreise.length && kreise.every(k => k.quelle === 'Stadt Bochum'));
  assert.equal(l.gesperrt.length, 0);
  assert.match(A.sperrTexte(l)[0].text, /Umfährt eine gemeldete Vollsperrung: Teststraße/);
});

test('Kein Umweg möglich: alte geprüfte Route bleibt, mit deutlichem Text', async () => {
  const s = gerade(), l = await A.umfahre({ strecke: s, lade: laden([sperre()]), rechne: async () => { throw Object.assign(new Error('x'), { art: 'gesperrt' }); }, jetzt: T });
  assert.equal(l.strecke, s); assert.deepEqual(l.kreise, []);
  assert.match(A.sperrTexte(l)[0].text, /Keine Route um die gemeldete Sperrung; die Route führt hindurch/);
});

test('Dienst weg beim Umfahren: keine falsche Behauptung', async () => {
  const l = await A.umfahre({ strecke: gerade(), lade: laden([sperre()]), rechne: async () => { throw Object.assign(new Error('x'), { art: 'netz' }); }, jetzt: T });
  assert.match(A.sperrTexte(l)[0].text, /gerade nicht berechnen/);
});

test('Ziel in der Sperrung: Hinweis statt Abbruch, und nur als Punkt gemeldete Sperren werden angezeigt', async () => {
  let n = 0;
  const l = await A.umfahre({ strecke: gerade(), lade: laden([sperre(1950, 2000)]), rechne: async () => { n++; return gerade(); }, ziele: [punkt([1975, 0])], jetzt: T });
  assert.equal(n, 0); assert.match(A.sperrTexte(l)[0].text, /Ziel liegt an einer gemeldeten Vollsperrung/);
  const p = await A.umfahre({ strecke: gerade(), lade: laden([sperre(800, 950, { linien: null, sperrLinien: [] })]), rechne: async () => { n++; return gerade(); }, jetzt: T });
  assert.equal(n, 0); assert.match(A.sperrTexte(p)[0].text, /geht aus der Meldung nicht genau hervor/);
});

test('Höchstens drei Runden, auch wenn immer neue Sperren auftauchen', async () => {
  let n = 0;
  const lade = async () => ({ meldungen: [sperre(200 + n * 200, 300 + n * 200, { titel: 'Vollsperrung: ' + n })], quellen: [], hinweise: [] });
  await A.umfahre({ strecke: gerade(), lade, rechne: async () => { n++; return gerade(); }, jetzt: T });
  assert.equal(n, 3);
});

test('Abbruch während des Umfahrens geht durch', async () => {
  const c = new AbortController();
  await assert.rejects(A.umfahre({ strecke: gerade(), lade: laden([sperre()]), rechne: async () => { c.abort(new Error('neu')); throw new Error('abgebrochen'); }, signal: c.signal, jetzt: T }), /neu/);
});

test('Meldung voraus: Vollsperrungen früher, Vorbeigefahrenes nicht', () => {
  const l = [{ meter: 100, sperrt: true }, { meter: 1800, sperrt: true }, { meter: 1000, sperrt: false }];
  assert.equal(A.meldungVoraus(l, 200), null);
  assert.equal(A.meldungVoraus(l, 400).meter, 1800);
  assert.equal(A.meldungVoraus(l, 600).meter, 1000);
});

test('berechne: eigene Sperre und gemeldete Sperrung haben verschiedene Texte', async () => {
  const z = [7.2, 51.5];
  await assert.rejects(berechne([7.1, 51.5], z, 45, { gesperrt: [{ punkt: z, radius: 12 }] }), /die du gesperrt hast/);
  await assert.rejects(berechne([7.1, 51.5], z, 45, { gesperrt: [{ punkt: z, radius: 12, quelle: 'Stadt Bochum' }] }), /gemeldeten Vollsperrung/);
});

test('Zwischenstopp: Umweg und Rest am Ziel', () => {
  assert.equal(A.umwegText({ umwegS: 250, umwegM: 1500 }), '+4 min, +1,5 km');
  assert.match(A.umwegText({ umwegS: 10, umwegM: 100 }), /^Kaum Umweg/);
  assert.deepEqual(A.restMitUmweg({ restVon: 20, restBis: 25 }, 2000), { von: 18, bis: 23 });
  assert.equal(A.restMitUmweg(null, 1), null);
});

// ---------- Aufbau ----------
const lies = d => readFileSync(new URL('../docs/' + d, import.meta.url), 'utf8');
function geladen(start) {
  const da = new Set(), offen = [start];
  while (offen.length) { const d = offen.pop(); if (da.has(d)) continue; da.add(d); for (const m of lies(d).matchAll(/(?:from|import)\s*\(?\s*['"]\.\/([^'"]+)['"]/g)) offen.push(m[1]); }
  return da;
}
test('Fahrt, Tempo, Ansagen, Verkehr und die Ablauflogik kennen die Messstellen nicht', () => {
  for (const d of ['fahrt.js', 'tempo.js', 'ansagen.js', 'verkehr.js', 'ablauf.js', 'unterwegs.js', 'tempoansicht.js']) assert.ok(!geladen(d).has('messstellen.js') && !geladen(d).has('vorbereitung.js'), d);
  assert.ok(!/from '\.\/(messstellen|vorbereitung)\.js'/.test(lies('app.js')), 'app.js lädt die Ansicht erst beim Öffnen');
});

test('Offline-Liste enthält jedes Modul, aber nie Messstellen-Daten', () => {
  const sw = lies('sw.js'), pflicht = sw.slice(sw.indexOf('const PFLICHT'), sw.indexOf('];'));
  for (const d of geladen('app.js')) assert.ok(pflicht.includes(`'${d}'`), d + ' fehlt in sw.js');
  for (const [, d] of pflicht.matchAll(/'([^']+\.[a-z]+)'/g)) assert.ok(existsSync(new URL('../docs/' + d, import.meta.url)), d + ' gibt es nicht');
  assert.ok(!/daten\/messstellen/.test(pflicht));
});

test('Jede Kennung aus den Ansichten steht genau einmal in index.html', () => {
  const html = lies('index.html'), ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'doppelte Kennung');
  for (const d of [...geladen('app.js')].filter(d => /ansicht|app|unterwegs|vorbereitung/.test(d)))
    for (const [, id] of lies(d).matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(id), `${d}: ${id}`);
  for (const [, n] of [...html.matchAll(/href="#(i-[a-z]+)"/g)]) assert.ok(ids.includes(n), n);
});

test('Angekündigte Tage: aufeinanderfolgende als Zeitraum', () => {
  const { tageText } = A;
  assert.equal(tageText(['2026-12-30', '2026-12-28', '2026-12-29', '2027-01-02']), 'Mo., 28.12. bis Mi., 30.12., Sa., 2.1.');
  assert.equal(tageText(['2026-12-31', '2027-01-01']), 'Do., 31.12., Fr., 1.1.');
  assert.equal(tageText(['2026-12-22']), 'Di., 22.12.');
});

test('Fahrtvorbereitung: vier klar getrennte Gruppen', () => {
  const { stufeVon } = A;
  const s = f => ({ dauer: 'dauerhaft', punkt: [7, 51], bestaetigt: false, verlaesslichkeit: 'gemeinschaft', ...f });
  assert.equal(stufeVon(s({ bestaetigt: true, verlaesslichkeit: 'amtlich' })), 'bestaetigt');
  assert.equal(stufeVon(s()), 'fest');
  assert.equal(stufeVon(s({ punkt: null })), 'moeglich');
  assert.equal(stufeVon(s({ verlaesslichkeit: 'widerspruechlich' })), 'moeglich');
  assert.equal(stufeVon(s({ dauer: 'begrenzt' })), 'begrenzt');
  assert.equal(stufeVon(s({ dauer: 'moeglich', verlaesslichkeit: 'amtlich' })), 'moeglich');
});

test('Messstellen am selben Ort unterscheiden sich in der Liste durch die Richtung', () => {
  const s = { art: 'tempo', limit: 50 };
  const a = stellenZeile({ ...s, richtung: 'Fahrtrichtung Nordwest' }), b = stellenZeile({ ...s, richtung: 'Fahrtrichtung Südost' });
  assert.notEqual(a, b);
  assert.equal(a, 'Geschwindigkeit, Tempo 50, Fahrtrichtung Nordwest');
  assert.equal(stellenZeile({ art: 'x', limit: null, richtung: null }), 'Art unbekannt, Tempo unbekannt');
});
