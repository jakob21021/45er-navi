// Ohne Internet: node --test "tests/*.test.mjs"
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pruefeMerkmale, pruefe, leseMerkmale, tempolimit } from '../docs/pruefung.js';
import * as S from '../docs/strecke.js';
import * as D from '../docs/dienste.js';

const echt = JSON.parse(fs.readFileSync(new URL('../testdaten.json', import.meta.url)));
const profil = fs.readFileSync(new URL('../docs/auto45.brf', import.meta.url), 'utf8');
const stufe = text => pruefe([{ von: 0, bis: 1000, merkmale: leseMerkmale(text) }], 1000).stufe;

// ---------- Merkmale ----------
const VERBOTEN = ['highway=motorway', 'highway=motorway_link', 'highway=primary motorroad=yes', 'highway=trunk motorroad=yes maxspeed=50',
  'highway=residential motor_vehicle=no', 'highway=residential vehicle=no', 'highway=service access=no', 'highway=primary motorcar=no',
  'highway=track motor_vehicle=agricultural', 'highway=track motor_vehicle=forestry', 'highway=service access=psv', 'highway=service motor_vehicle=unknown',
  'highway=pedestrian', 'highway=pedestrian motor_vehicle=yes', 'highway=footway', 'highway=cycleway', 'highway=path motorcar=yes', 'highway=steps', 'highway=construction', 'highway=busway',
  'highway=residential oneway=yes reversedirection=yes', 'highway=residential oneway=-1', 'highway=tertiary junction=roundabout reversedirection=yes',
  'highway=trunk minspeed=60', 'highway=primary minspeed=50', 'highway=residential bicycle_road=yes', 'highway=residential cyclestreet=yes', 'highway=erfunden', 'surface=asphalt', 'highway=service service=bus'];
const UNSICHER = ['highway=trunk', 'highway=trunk maxspeed=100', 'highway=trunk_link maxspeed=70', 'highway=trunk motorroad=unknown maxspeed=100', 'highway=primary maxspeed=120', 'highway=primary maxspeed=100 oneway=yes lanes=2',
  'highway=service access=private', 'highway=track', 'highway=unclassified surface=gravel', 'highway=unclassified tracktype=grade3', 'highway=residential motor_vehicle:conditional=no_@_(22:00-06:00)',
  'highway=tertiary oneway=reversible', 'route=ferry', 'highway=residential ford=yes'];
const ERLAUBT = ['highway=primary maxspeed=100', 'highway=primary maxspeed=70 ref=B_54', 'highway=trunk maxspeed=50', 'highway=trunk maxspeed=100 motorroad=no', 'highway=residential oneway=yes', 'highway=residential oneway=-1 reversedirection=yes',
  'highway=residential access=no motor_vehicle=yes', 'highway=residential bicycle_road=yes motor_vehicle=yes', 'highway=primary moped=no', 'highway=primary mofa=no', 'highway=primary minspeed=30', 'highway=service'];
for (const t of VERBOTEN) test('verboten: ' + t, () => assert.equal(stufe(t), 'abgelehnt'));
for (const t of UNSICHER) test('unsicher: ' + t, () => assert.equal(stufe(t), 'unsicher'));
for (const t of ERLAUBT) test('erlaubt: ' + t, () => assert.equal(stufe(t), 'geprueft'));

test('Anlieger: am Ziel ein Hinweis, mittendrin unsicher', () => {
  const st = (von, bis, t) => ({ von, bis, merkmale: leseMerkmale(t) });
  const ziel = pruefe([st(0, 900, 'highway=primary'), st(900, 1000, 'highway=residential motor_vehicle=destination')], 1000);
  assert.equal(ziel.stufe, 'geprueft'); assert.equal(ziel.besonderheiten.length, 1);
  const mitte = [st(0, 400, 'highway=primary'), st(400, 500, 'highway=residential vehicle=destination'), st(500, 1000, 'highway=primary')];
  assert.equal(pruefe(mitte, 1000).stufe, 'unsicher');
  assert.equal(pruefe(mitte, 1000, [0, 450, 1000]).stufe, 'geprueft', 'mit Zwischenziel dort');
});
test('Lücken in den Kartendaten gelten nie als geprüft', () => {
  assert.equal(pruefe([], 1000).stufe, 'abgelehnt');
  assert.equal(pruefe([{ von: 0, bis: 500, merkmale: { highway: 'primary' } }], 1000).stufe, 'abgelehnt');
  const ohne = structuredClone(echt); delete ohne.features[0].properties.messages;
  assert.equal(S.baueStrecke(ohne, 45).pruefung.stufe, 'abgelehnt');
});
test('Tempolimit je Richtung', () => {
  assert.equal(tempolimit(leseMerkmale('maxspeed:forward=70 maxspeed:backward=50')), 70);
  assert.equal(tempolimit(leseMerkmale('reversedirection=yes maxspeed:forward=70 maxspeed:backward=50')), 50);
  assert.equal(tempolimit({}), null); assert.equal(tempolimit({ maxspeed: 'urban' }), 50);
});

// ---------- Strecke ----------
test('echte Strecke: Abschnitte lückenlos, Höhen, geprüft', () => {
  const s = S.baueStrecke(echt, 45);
  assert.equal(s.hoehen.length, s.punkte.length); assert.ok(s.hoehen.every(h => h === null || h > -20 && h < 900));
  assert.equal(s.abschnitte[0].von, 0); assert.ok(Math.abs(s.abschnitte.at(-1).bis - s.laenge) < 1);
  s.abschnitte.forEach((a, i) => { assert.ok(a.bis >= a.von); if (i) assert.equal(a.von, s.abschnitte[i - 1].bis); });
  assert.notEqual(s.pruefung.stufe, 'abgelehnt');
});
test('verbotener Abschnitt wird an der richtigen Stelle gemeldet', () => {
  const k = structuredClone(echt), z = k.features[0].properties.messages; z[20][9] += ' motorroad=yes';
  const s = S.baueStrecke(k, 45), ort = s.pruefung.stellen.find(x => x.grund === 'Kraftfahrstraße');
  assert.equal(s.pruefung.stufe, 'abgelehnt'); assert.ok(s.verboten > 0);
  assert.ok(S.abstand(S.punktBei(s, ort.bis), [z[20][0] / 1e6, z[20][1] / 1e6]) < 1);
});

// ---------- Profil ----------
test('Profil: Sperren vorhanden, Stand passt zu dienste.js', () => {
  assert.match(profil, new RegExp(`Stand ${D.PROFIL_STAND} `));
  assert.match(profil, /autobahn45 = or highway=motorway\|motorway_link motorroad=yes/);
  assert.match(profil, /accessspeedlimit = if verboten45 then 0/);
  assert.match(profil, /if \( equal maxspeed 0 \) then 10000/);
  for (const w of ['footway', 'cycleway', 'path', 'pedestrian', 'steps']) assert.match(profil, new RegExp(`sonderweg45 = .*\\b${w}\\b`));
});

// ---------- Anfragen mit nachgebautem Routendienst ----------
const START = [7, 51.5], ZIEL = [7.1, 51.5];
const schein = (tags, nord = 0) => { // gerade Strecke mit einem Abschnitt je Eintrag
  const n = tags.length, c = Array.from({ length: n + 1 }, (_, i) => [7 + .1 * i / n, 51.5 + (i % n ? nord : 0), 60]);
  return JSON.stringify({ features: [{ geometry: { coordinates: c }, properties: { 'total-energy': '1000', voicehints: [], times: c.map((_, i) => i * 100),
    messages: [['kopf'], ...tags.map((t, i) => [Math.round(c[i + 1][0] * 1e6) + '', Math.round(c[i + 1][1] * 1e6) + '', '60', '1', '', '', '', '', '', t, '', '', ''])] } }] });
};
const GUT = ['highway=primary', 'highway=primary', 'highway=primary'], SCHLECHT = ['highway=primary', 'highway=primary motorroad=yes', 'highway=primary'];
let rufe, antworten, zeiten;
const text = (t, status = 200) => async () => new Response(t, { status });
const haengt = (_, w) => new Promise((ok, nein) => w.signal.addEventListener('abort', () => nein(w.signal.reason)));
beforeEach(() => {
  rufe = []; zeiten = []; antworten = [];
  Object.assign(D.ZEITEN, { abstand: 5, limit: 40, gesamt: 3000, pause: 2 });
  globalThis.fetch = async (url, w) => {
    url = String(url);
    if (url.endsWith('.brf')) return new Response(profil);
    zeiten.push(Date.now()); rufe.push(url);
    if (url.endsWith('/profile')) return (rufe.hochladen?.shift() || text('{"profileid":"custom_1"}'))(url, w);
    return (antworten.length > 1 ? antworten.shift() : antworten[0])(url, w);
  };
});
const routen = () => rufe.filter(u => u.includes('lonlats'));
const art = a => e => { assert.equal(e.art, a, e.message); return true; };

test('Hochladen des Profils: Zeitüberschreitung wird wiederholt', async () => {
  rufe.hochladen = [haengt, haengt]; antworten = [text(schein(GUT))];
  const s = await D.berechne(START, ZIEL, 45);
  assert.equal(s.pruefung.stufe, 'geprueft'); assert.equal(rufe.filter(u => u.endsWith('/profile')).length, 3);
});
test('Route: Zeitüberschreitung, Watchdog und unbekannte Antworten werden wiederholt', async () => {
  antworten = [haengt, text('operation killed by thread-priority-watchdog', 400), text('<html>Störung</html>', 404), text(schein(GUT))];
  assert.equal((await D.berechne(START, ZIEL, 45)).art, 'schnell'); assert.equal(routen().length, 4);
});
test('Meldung je Ursache', async () => {
  antworten = [haengt]; await assert.rejects(D.berechne(START, ZIEL, 45), art('zeit')); assert.equal(routen().length, 4);
  antworten = [async () => { throw new TypeError('fetch failed'); }]; await assert.rejects(D.berechne(START, ZIEL, 45), art('netz'));
  antworten = [text('thread-priority-watchdog', 400)]; await assert.rejects(D.berechne(START, ZIEL, 45), art('ueberlastet'));
  antworten = [text('to-position not mapped in existing datafile', 400)]; await assert.rejects(D.berechne(START, ZIEL, 45), art('keine-strasse'));
});
test('abgelaufenes Profil wird einmal neu hochgeladen', async () => {
  antworten = [text('', 500), text('', 500), text(schein(GUT))]; // so antwortet brouter.de wirklich
  await D.berechne(START, ZIEL, 45); assert.equal(rufe.filter(u => u.endsWith('/profile')).length, 1); assert.equal(routen().length, 3);
});
test('Abbruch von außen beendet sofort', async () => {
  const c = new AbortController(); antworten = [haengt]; setTimeout(() => c.abort(), 10);
  await assert.rejects(D.berechne(START, ZIEL, 45, { signal: c.signal }), { name: 'AbortError' }); assert.ok(routen().length <= 1);
});
test('Mindestabstand zwischen Anfragen', async () => {
  D.ZEITEN.abstand = 100; antworten = [text(schein(GUT))];
  await Promise.all([D.berechne(START, ZIEL, 45), D.berechne(START, ZIEL, 45), D.berechne(START, ZIEL, 45)]);
  for (let i = 1; i < zeiten.length; i++) assert.ok(zeiten[i] - zeiten[i - 1] > 80, 'Abstand ' + (zeiten[i] - zeiten[i - 1]));
});

test('verbotene Stelle: neu rechnen mit Sperre genau dort', async () => {
  antworten = [text(schein(SCHLECHT)), text(schein(GUT, .01))];
  const s = await D.berechne(START, ZIEL, 45), [erste, zweite] = routen();
  assert.ok(!erste.includes('nogos')); assert.notEqual(s.pruefung.stufe, 'abgelehnt');
  const kreise = zweite.match(/nogos=(.*)$/)[1].split('|').map(k => k.split(',').map(Number));
  assert.ok(kreise.length >= 1 && kreise.every(([lon, lat, r]) => lon > 7.033 && lon < 7.067 && Math.abs(lat - 51.5) < 1e-6 && r >= 3 && r <= 12));
  assert.ok(s.besonderheiten.includes('Umfährt eine verbotene Stelle'));
});
test('bleibt es verboten: klare Meldung, nie eine Route, nie ein anderes Profil', async () => {
  for (const t of ['highway=motorway', 'highway=primary motorroad=yes', 'highway=pedestrian', 'highway=residential motor_vehicle=no', 'highway=residential oneway=yes reversedirection=yes']) {
    rufe.length = 0; antworten = [text(schein(['highway=primary', t, 'highway=primary']))];
    await assert.rejects(D.berechne(START, ZIEL, 45), art('verboten'));
    assert.equal(routen().length, 4); assert.ok(routen().every(u => u.includes('profile=custom_1')));
  }
});
test('Alternativen: alles verboten heißt keine Route', async () => {
  antworten = [text(schein(SCHLECHT))]; await assert.rejects(D.berechneAlternativen(START, ZIEL, 45), art('verboten'));
});

test('persönliche Sperre: wird mitgeschickt und danach nachgeprüft', async () => {
  const gesperrt = [{ punkt: [7.05, 51.5], radius: 40 }];
  antworten = [text(schein(GUT, .01))]; await D.berechne(START, ZIEL, 45, { gesperrt }); assert.match(routen()[0], /nogos=7\.050000,51\.500000,40$/);
  antworten = [text(schein(GUT))]; await assert.rejects(D.berechne(START, ZIEL, 45, { gesperrt }), art('gesperrt'));
  await assert.rejects(D.berechne(START, ZIEL, 45, { gesperrt: [{ punkt: ZIEL, radius: 40 }] }), art('gesperrt'));
  const s = await D.berechne(START, ZIEL, 45, { gesperrt: [{ punkt: START, radius: 40 }] }); assert.ok(s.besonderheiten.some(b => b.startsWith('Du startest')));
});
test('Zwischenziele in Reihenfolge, mit Hinweis', async () => {
  antworten = [text(schein(GUT))];
  const s = await D.berechne(START, ZIEL, 45, { zwischen: [[7.03, 51.5], [7.06, 51.5]] });
  assert.ok(routen()[0].includes('lonlats=7.000000,51.500000|7.030000,51.500000|7.060000,51.500000|7.100000,51.500000'));
  assert.ok(s.zwischen[0].meter < s.zwischen[1].meter); assert.equal(s.hinweise.filter(h => h.text === 'Zwischenziel erreicht.').length, 2);
});
test('langsamer als 35: BRouter rechnet mit 35, unsere Zeit mit dem echten Tempo', async () => {
  antworten = [text(schein(GUT))]; const s = await D.berechne(START, ZIEL, 25);
  assert.ok(routen()[0].includes('vmax=35')); assert.ok(s.dauer >= s.laenge / (25 / 3.6) - 1);
});
test('Alternativen: Doppelte zusammengefasst, Namen nach Messwerten', async () => {
  antworten = [text(schein(GUT)), text(schein(GUT)), text(schein(GUT, .01)), text(schein(GUT, .01))];
  const r = await D.berechneAlternativen(START, ZIEL, 45);
  assert.equal(r.length, 2); assert.equal(new Set(r.map(s => s.art)).size, 2); assert.equal(r[0].art, 'schnell');
  assert.ok(r[0].dauer <= r[1].dauer); assert.deepEqual(routen().map(u => u.match(/art=(\d)/)[1]), ['1', '2', '0', '3']);
});
test('Alternativen: fällt der Dienst mittendrin aus, bleibt das Fertige', async () => {
  antworten = [text(schein(GUT)), haengt]; assert.equal((await D.berechneAlternativen(START, ZIEL, 45)).length, 1);
});

test('Gespeicherte Strecke wird vor dem Weiterfahren neu geprüft', () => {
  const lade = () => JSON.parse(JSON.stringify(S.baueStrecke(structuredClone(echt), 45)));
  assert.ok(S.nachpruefen(lade()));
  const verboten = lade(); // altes Ergebnis sagt „geprüft“, die Daten sagen Kraftfahrstraße
  verboten.abschnitte[1].merkmale.motorroad = 'yes';
  assert.equal(S.nachpruefen(verboten), null);
  for (const kaputt of [null, {}, { ...lade(), abschnitte: undefined }, { ...lade(), abschnitte: [] }, { ...lade(), meter: [0] }]) assert.equal(S.nachpruefen(kaputt), null);
  const s = lade(), sperre = { punkt: S.punktBei(s, s.laenge / 2), radius: 30 };
  assert.equal(S.nachpruefen(s, 0, [sperre]), null, 'neue Sperre auf dem Rest');
  assert.ok(S.nachpruefen(lade(), s.laenge / 2 + 100, [sperre]), 'schon vorbeigefahren');
});
