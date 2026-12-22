// Datenbau ohne Internet und ohne die großen Auszüge: ein winziges, selbst erzeugtes PBF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { blockliste, kopfdaten, liesBlock, leseBlock } from '../werkzeug/pbf.mjs';
import { baue, baueFlaechen, kachelVon, kachelnVon, mitte, naechsteStrassen, ringe } from '../werkzeug/baue-daten.mjs';

// ---------- PBF schreiben ----------
const varint = v => { const a = []; while (v >= 128) { a.push(v % 128 + 128); v = Math.floor(v / 128); } a.push(v); return Buffer.from(a); };
const zz = v => v < 0 ? -v * 2 - 1 : v * 2;
const zahlFeld = (nr, v) => Buffer.concat([varint(nr * 8), varint(v)]);
const feld = (nr, b) => Buffer.concat([varint(nr * 8 + 2), varint(b.length), Buffer.from(b)]);
const gepackt = (nr, liste) => feld(nr, Buffer.concat(liste.map(varint)));
const delta = (nr, liste) => gepackt(nr, liste.map((v, i) => zz(v - (i ? liste[i - 1] : 0))));

function block(art, daten) {
  const blob = Buffer.concat([zahlFeld(2, daten.length), feld(3, deflateSync(daten))]);
  const kopf = Buffer.concat([feld(1, Buffer.from(art)), zahlFeld(3, blob.length)]);
  const n = Buffer.alloc(4);
  n.writeUInt32BE(kopf.length);
  return Buffer.concat([n, kopf, blob]);
}

function pbf({ stand, knoten = [], wege = [], relationen = [] }) {
  const texte = [''];
  const s = t => { let i = texte.indexOf(t); if (i < 0) i = texte.push(t) - 1; return i; };
  const tags = t => [gepackt(2, Object.keys(t).map(s)), gepackt(3, Object.values(t).map(s))];
  const e7 = v => Math.round(v * 1e7);
  const gruppen = [];
  if (knoten.length) gruppen.push(feld(2, Buffer.concat([
    delta(1, knoten.map(k => k.id)), delta(8, knoten.map(k => e7(k.p[1]))), delta(9, knoten.map(k => e7(k.p[0]))),
    gepackt(10, knoten.flatMap(k => [...Object.entries(k.tags ?? {}).flatMap(([a, b]) => [s(a), s(b)]), 0])),
  ])));
  for (const w of wege) gruppen.push(feld(3, Buffer.concat([zahlFeld(1, w.id), ...tags(w.tags ?? {}), delta(8, w.refs)])));
  for (const r of relationen) gruppen.push(feld(4, Buffer.concat([zahlFeld(1, r.id), ...tags(r.tags),
    gepackt(8, r.mitglieder.map(m => s(m.rolle))), delta(9, r.mitglieder.map(m => m.id)), gepackt(10, r.mitglieder.map(m => 'nwr'.indexOf(m.typ)))])));
  const inhalt = Buffer.concat([feld(1, Buffer.concat(texte.map(t => feld(1, Buffer.from(t))))), ...gruppen.map(g => feld(2, g))]);
  return Buffer.concat([block('OSMHeader', Buffer.concat([feld(4, Buffer.from('DenseNodes')), zahlFeld(32, stand)])), block('OSMData', inhalt)]);
}

const STAND = Date.parse('2026-12-21T21:00:00Z') / 1000;
// Stadt (nur Ebene 6), Stadtteil (Ebene 10) und Postleitzahlgebiet als Quadrate
const quadrat = (start, w, s, o, n) => [[w, s], [o, s], [o, n], [w, n]].map((p, i) => ({ id: start + i, p }));
const ecken = [...quadrat(100, 7.1, 51.4, 7.4, 51.6), ...quadrat(110, 7.15, 51.45, 7.3, 51.55)];
const rand = [{ id: 500, refs: [100, 101, 102] }, { id: 501, refs: [102, 103, 100] }, { id: 502, refs: [110, 111, 112, 113, 110] }];
const grenze = (id, tags, wege) => ({ id, tags, mitglieder: wege.map(w => ({ typ: 'w', id: w, rolle: 'outer' })) });
const relationen = [
  grenze(900, { type: 'boundary', boundary: 'administrative', admin_level: '6', name: 'Teststadt' }, [500, 501]),
  grenze(901, { type: 'boundary', boundary: 'administrative', admin_level: '10', name: 'Testviertel' }, [502]),
  grenze(902, { type: 'boundary', boundary: 'postal_code', postal_code: '44999' }, [502]),
  grenze(903, { type: 'boundary', boundary: 'administrative', admin_level: '8', name: 'Offen' }, [500]), // Rand fehlt zur Hälfte
  { id: 950, tags: { type: 'enforcement', enforcement: 'maxspeed', maxspeed: '50' }, mitglieder: [{ typ: 'n', id: 20, rolle: 'device' }, { typ: 'n', id: 21, rolle: 'from' }] },
];
const knoten = [
  ...ecken,
  { id: 1, p: [7.2001, 51.5], tags: { amenity: 'restaurant', name: 'Zur Probe' } },
  { id: 2, p: [7.35, 51.42], tags: { amenity: 'cafe', name: 'Am Rand', 'addr:postcode': '44111' } },
  { id: 3, p: [9.5, 51.5], tags: { amenity: 'restaurant', name: 'Weit weg' } },
  { id: 20, p: [7.25, 51.48] }, { id: 21, p: [7.249, 51.48] },
  { id: 30, p: [7.19, 51.5] }, { id: 31, p: [7.21, 51.5] },
  { id: 40, p: [7.22, 51.47], tags: { railway: 'level_crossing' } },
  { id: 50, p: [7.248, 51.48005] }, { id: 51, p: [7.252, 51.48005] }, // Straße 6 m neben der Messstelle n20
].sort((a, b) => a.id - b.id);
const wege = [...rand, { id: 600, tags: { highway: 'residential', 'zone:maxspeed': 'DE:30' }, refs: [30, 31] }, { id: 601, tags: { highway: 'primary', name: 'Probestraße' }, refs: [50, 51] }];

async function ordner(t) {
  const d = await mkdtemp(join(tmpdir(), 'daten-'));
  t.after(() => rm(d, { recursive: true, force: true }));
  return d;
}
const json = async (...p) => JSON.parse(await readFile(join(...p), 'utf8'));

test('Leser: Dateikopf, dichte Knoten, Wege und Relationen', async t => {
  const d = await ordner(t), datei = join(d, 'a.osm.pbf');
  await writeFile(datei, pbf({ stand: STAND, knoten, wege, relationen }));
  assert.equal(kopfdaten(datei).stand, STAND * 1000);
  const { openSync, closeSync } = await import('node:fs');
  const fd = openSync(datei, 'r'), aus = { n: [], w: [], r: [] };
  const arten = leseBlock(liesBlock(fd, blockliste(datei)[1]), {
    knoten: (id, tags, lon, lat) => aus.n.push({ id, tags, lon, lat }),
    weg: (id, tags, refs) => aus.w.push({ id, tags, refs }),
    relation: (id, tags, mitglieder) => aus.r.push({ id, tags, mitglieder }),
  });
  closeSync(fd);
  assert.equal(arten, 7);
  assert.deepEqual(aus.n.find(k => k.id === 1), { id: 1, tags: { amenity: 'restaurant', name: 'Zur Probe' }, lon: 72001000, lat: 515000000 });
  assert.equal(aus.n.find(k => k.id === 100).tags, null);
  assert.deepEqual(aus.w.find(w => w.id === 501).refs, [102, 103, 100]);
  assert.deepEqual(aus.r.find(r => r.id === 950).mitglieder[1], { typ: 'n', id: 21, rolle: 'from' });
});

test('Kachelzuordnung, Mitte, Ringe, Flächen', () => {
  assert.equal(kachelVon([7.2001, 51.5]), '24_257');
  assert.deepEqual(kachelnVon([[7.19, 51.5], [7.21, 51.5]]).sort(), ['23_257', '24_257']);
  assert.deepEqual(kachelnVon([[9, 53], [9.1, 53]]), []);
  assert.deepEqual(mitte([[0, 0], [2, 0]]), [1, 0]);
  assert.deepEqual(mitte([[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]), [1, 1]);
  assert.deepEqual(ringe([[1, 2, 3], [1, 4, 3], [8, 9]]), [[1, 2, 3, 4, 1]]);
  const q = (w, s, o, n) => [[w, s], [o, s], [o, n], [w, n], [w, s]];
  const in_ = baueFlaechen([{ wert: 'mit Loch', linien: [q(0, 0, 1, 1), q(.4, .4, .6, .6)] }]);
  assert.equal(in_([.2, .2]).length, 1);
  assert.equal(in_([.5, .5]).length, 0);
});

test('Straßenname aus der Lage: Abstand, Richtung, Kreuzung', () => {
  const wege = [
    { name: 'Ostweg', linie: [[7.19, 51.5], [7.21, 51.5]] },
    { name: 'Nordweg', linie: [[7.2, 51.49], [7.2, 51.51]] },
  ];
  const ecke = [7.2, 51.5];
  assert.deepEqual(naechsteStrassen([
    { p: ecke }, { p: ecke, grad: 270 }, { p: ecke, grad: 180 },
    { p: [7.205, 51.5001] }, { p: [7.205, 51.5005] },
  ], wege), ['Nordweg / Ostweg', 'Ostweg', 'Nordweg', 'Ostweg', null]);
});

test('Bau: Orte, Grenzen, Doppelte, Kacheln, Stand, gleiche Ausgabe', async t => {
  const d = await ordner(t), a = join(d, 'a.osm.pbf'), b = join(d, 'b.osm.pbf'), ziel = join(d, 'daten');
  await writeFile(a, pbf({ stand: STAND, knoten, wege, relationen }));
  await writeFile(b, pbf({ stand: STAND + 3600, knoten, wege, relationen })); // zweiter Auszug mit denselben Objekten
  const { stand, statistik } = await baue({ dateien: [b, a], ziel, arbeiter: 2 });

  assert.equal(stand.osmStand, '2026-12-21T21:00:00.000Z');
  assert.match(stand.lizenz, /ODbL/);
  assert.deepEqual(stand.region, [51.0, 6.4, 51.95, 8.1]);
  assert.deepEqual(stand.kacheln.orte, ['24_257']);
  assert.deepEqual(stand.kacheln.strassen, ['23_257', '24_257']);
  assert.equal(statistik.grenzenOffen, 1);

  const orte = await json(ziel, 'orte', '24_257.json');
  assert.deepEqual(orte.map(e => e.i), ['n1', 'n2']); // ohne Doppelte, ohne "Weit weg"
  assert.equal(orte[0].o, 'Teststadt');
  assert.equal(orte[0].t, 'Testviertel');
  assert.equal(orte[0].z, '44999'); // aus dem Postleitzahlgebiet ergänzt
  assert.equal(orte[1].z, '44111'); // eigene Angabe bleibt
  assert.equal(orte[1].t, undefined);

  const west = await json(ziel, 'strassen', '23_257.json'), ost = await json(ziel, 'strassen', '24_257.json');
  assert.deepEqual(west.map(x => x.i), ['w600']);
  assert.deepEqual(ost.map(x => x.i), ['n40', 'w600']);
  assert.equal(ost[1].z, '30');

  const mess = await json(ziel, 'messstellen.json');
  assert.equal(mess.length, 1);
  assert.deepEqual([mess[0].i, mess[0].a, mess[0].o, mess[0].l], ['r950', 'tempo', 'Teststadt', 50]);
  assert.equal(mess[0].s, 'Probestraße'); // aus der Lage abgeleitet

  const vorher = await readFile(join(ziel, 'stand.json'), 'utf8');
  await writeFile(join(ziel, 'orte', '1_1.json'), '[]'); // veraltete Kachel
  await writeFile(join(ziel, 'messstellen-termine.json'), '{}'); // fremde Datei bleibt
  await baue({ dateien: [a, b], ziel, arbeiter: 1 });
  assert.equal(await readFile(join(ziel, 'stand.json'), 'utf8'), vorher);
  assert.deepEqual(await readdir(join(ziel, 'orte')), ['24_257.json']);
  assert.ok(existsSync(join(ziel, 'messstellen-termine.json')));
});

const fertig = fileURLToPath(new URL('../docs/daten/', import.meta.url));
test('fertige Dateien unter docs/daten sind stimmig', { skip: !existsSync(fertig + 'stand.json') }, () => {
  const lies = n => JSON.parse(readFileSync(fertig + n, 'utf8'));
  const stand = lies('stand.json');
  assert.ok(Date.parse(stand.osmStand));
  assert.match(stand.lizenz, /ODbL/);
  let roh = 0;
  for (const [art, namen] of Object.entries(stand.kacheln)) for (const name of namen) {
    const text = readFileSync(`${fertig}${art}/${name}.json`, 'utf8');
    roh += text.length;
    const liste = JSON.parse(text);
    assert.equal(new Set(liste.map(e => e.i)).size, liste.length, `Doppelte in ${art}/${name}`);
    if (art === 'orte') assert.ok(liste.every(e => kachelVon(e.p) === name || Math.abs(e.p[0] / .3 - Math.round(e.p[0] / .3)) < 1e-4 || Math.abs(e.p[1] / .2 - Math.round(e.p[1] / .2)) < 1e-4), name);
  }
  assert.ok(roh < 60e6, 'zu groß: ' + roh);
  assert.ok(lies('messstellen.json').length > 0);
});
