// Suche ohne Internet. ALLE Orte, Namen und Antworten hier sind ERFUNDEN (Testdaten), auch wenn die Koordinaten im Ruhrgebiet liegen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { baueSuche, hatAdresse } from '../docs/suche.js';
import { verstehe } from '../docs/begriffe.js';
import { kategorieVon, kategorienVon, gehoertZu, bewerteLaden, steckdosen, KATEGORIEN } from '../docs/kategorien.js';
import { passt, wandle, name, kacheln } from '../werkzeug/auswahl-orte.mjs';
import { abstand } from '../docs/strecke.js';

const MITTE = [7.30, 51.50];
const ost = km => [7.30 + km / 69.3, 51.50]; // km östlich der Mitte
const kachelVon = p => `${Math.floor(p[0] / .3)}_${Math.floor(p[1] / .2)}`;

const ORTE_DATEN = [
  { i: 'n1', p: ost(1), n: 'Testhalle Muster', k: 'padel', o: 'Teststadt' },
  { i: 'n2', p: ost(1.02), k: 'padel' },                                            // Platz an derselben Halle
  { i: 'n3', p: ost(30), n: 'Ferne Padelbude', k: 'padel' },
  { i: 'n4', p: ost(2), n: "McDonald's", k: 'fastfood', h: 'Mo-Su 00:00-24:00' },
  { i: 'w4', p: ost(2.03), n: "McDonald's", k: 'fastfood' },                        // derselbe als Fläche
  { i: 'n5', p: ost(3), n: 'REWE Erfunden', m: 'REWE', k: 'supermarkt', h: 'Mo-Su 03:00-04:00' },
  { i: 'n6', p: ost(4), n: 'Testarena', k: 'sport', a: ['Musterpark Arena'] },
  { i: 'n7', p: ost(4.2), k: 'parkplatz' },
  { i: 'n8', p: ost(.3), k: 'parkplatz' },
  { i: 'n9', p: ost(2), k: 'laden', st: { type2: 2 } },
  { i: 'n10', p: ost(5), k: 'laden', st: { schuko: 1 } },
  { i: 'n11', p: ost(.5), k: 'laden', st: { type2_cable: 1 } },
  { i: 'n12', p: ost(1.5), n: 'Meckelhof Erfunden', k: 'restaurant' },
];
const dateien = () => {
  const kacheln_ = {};
  for (const e of ORTE_DATEN) (kacheln_[kachelVon(e.p)] ??= []).push(e);
  const stand = { region: [51.0, 6.4, 51.95, 8.1], kacheln: { orte: Object.keys(kacheln_) } };
  return async pfad => pfad.endsWith('stand.json') ? stand : kacheln_[pfad.match(/([\d_]+)\.json$/)[1]] ?? null;
};
const feature = (name_, punkt, mehr = {}) => ({ geometry: { coordinates: punkt }, properties: { osm_type: 'N', osm_id: name_.length, osm_key: 'amenity', osm_value: 'x', name: name_, ...mehr } });
function netz(antwort = () => []) {
  const urls = [];
  const hole = async (url, { signal } = {}) => { signal?.throwIfAborted(); urls.push(url); return { ok: true, status: 200, text: JSON.stringify({ features: antwort(new URL(url)) }) }; };
  return { urls, hole };
}
const JETZT = new Date(2026, 11, 15, 12).getTime();
const suche = (n = netz(), mehr = {}) => baueSuche({ hole: n.hole, lade: dateien(), jetzt: () => JETZT, ...mehr });
const hier = { mitte: MITTE, mitteArt: 'gps' };

test('Kategorien: 12 Schnellzugriffe, feinere gehören dazu', () => {
  assert.deepEqual(KATEGORIEN.filter(k => k.schnell).map(k => k.id),
    ['restaurant', 'fastfood', 'supermarkt', 'parkplatz', 'laden', 'sport', 'freizeit', 'cafe', 'apotheke', 'tankstelle', 'geldautomat', 'toilette']);
  assert.equal(new Set(KATEGORIEN.map(k => k.id)).size, KATEGORIEN.length);
  assert.ok(KATEGORIEN.every(k => k.name && k.icon && k.merkmale.length));
  assert.deepEqual(kategorienVon({ leisure: 'sports_centre', sport: 'tennis;padel' }), ['padel', 'tennis']);
  assert.equal(kategorieVon({ amenity: 'fast_food', cuisine: 'kebab' }), 'doener');
  assert.equal(kategorieVon({ highway: 'primary' }), null);
  assert.ok(gehoertZu('padel', 'sport') && gehoertZu(['doener'], 'fastfood') && !gehoertZu('kino', 'sport'));
});

test('Laden mit dem Rocks-e', () => {
  const stufe = tags => bewerteLaden(steckdosen(tags)).stufe;
  assert.equal(stufe({ 'socket:schuko': '2', 'socket:type2': '2' }), 'passt');
  assert.equal(stufe({ 'socket:type2': '4' }), 'adapter');
  assert.equal(stufe({ 'socket:type2_cable': '1', 'socket:type2_combo': '2' }), 'nicht');
  assert.equal(stufe({ 'socket:type2': 'no', capacity: '2' }), 'unbekannt');
  assert.equal(stufe({ 'socket:type2:output': '22 kW' }), 'unbekannt');
});

test('Auswahl für das Ortsverzeichnis: nichts Privates, Padel ohne passenden Namen', () => {
  assert.equal(name, 'orte'); assert.equal(kacheln, true);
  for (const t of [{ amenity: 'parking', access: 'private' }, { amenity: 'parking', access: 'no' }, { amenity: 'parking', parking: 'lane' },
    { amenity: 'charging_station', bicycle: 'yes' }, { amenity: 'toilets', access: 'customers' }, { leisure: 'swimming_pool' }, { amenity: 'bench', name: 'x' }]) {
    assert.equal(passt('n', t), false, JSON.stringify(t));
  }
  assert.ok(passt('w', { amenity: 'parking', access: 'no', motorcar: 'yes' }));
  const e = wandle({ typ: 'w', id: 7, punkt: [7.123456789, 51.5], ort: { stadt: 'Teststadt', stadtteil: null },
    tags: { leisure: 'sports_centre', sport: 'padel', name: 'Tennishalle Erfunden', alt_name: 'TH;Die Halle', old_name: "McDonald's", 'addr:street': 'Testweg', 'addr:housenumber': '2', operator: 'Verein' } });
  assert.deepEqual(e, { i: 'w7', p: [7.12346, 51.5], n: 'Tennishalle Erfunden', b: 'Verein', a: ['TH', 'Die Halle'], k: 'padel', s: 'Testweg 2', o: 'Teststadt' });
  assert.equal(wandle({ typ: 'n', id: 1, tags: { shop: 'bakery' }, punkt: null }), null);
});

test('Eingaben verstehen', () => {
  const v = q => { const x = verstehe(q); return [x.kategorie, x.text, x.ort]; };
  assert.deepEqual(v('Paddle'), ['padel', '', null]);
  for (const q of ['Macces', 'Mcces', 'Mecces', 'McDonalds']) assert.equal(verstehe(q).text, "McDonald's", q);
  assert.deepEqual(v('Tanke'), ['tankstelle', '', null]);
  assert.deepEqual(v('Schwimmen'), ['schwimmbad', '', null]);
  assert.deepEqual(v('Essen gehen'), ['restaurant', '', null]);
  assert.deepEqual(v('REWE Essen'), [null, 'REWE', 'Essen']);
  assert.deepEqual(v('Parkplatz Signal Iduna Park'), ['parkplatz', '', 'Signal Iduna Park']);
  assert.deepEqual(v('Eishalle Recklinghausen'), ['eishalle', '', 'Recklinghausen']);
  assert.deepEqual(v('nächste Apotheke'), ['apotheke', '', null]);
  assert.deepEqual(v('Apoteke'), ['apotheke', '', null]);
  assert.deepEqual(verstehe('Laden').auswahlKategorien, ['laden', 'supermarkt', 'einkaufszentrum']);
  assert.equal(verstehe('Europaplatz 1, 44575 Castrop-Rauxel').adresse, true);
  // echte Namen bleiben, wie sie sind
  for (const q of ['Meckel', 'Kinostraße', 'Lange Straße', 'Bochumer Straße', 'Castrop-Rauxel', 'Apotheke Kraus']) {
    assert.equal(verstehe(q).text.toLowerCase().replace('-', ' '), q.toLowerCase().replace('-', ' '), q);
    assert.equal(verstehe(q).korrigiert, null, q);
  }
});

test('finde: Kategorie im wachsenden Radius, Doppelte zusammen', async () => {
  const n = netz(), r = await suche(n).finde('Paddle', hier);
  assert.equal(r.verstanden.kategorie, 'padel');
  assert.equal(r.verstanden.korrigiert, 'Padel');
  assert.deepEqual(r.treffer.map(t => t.name), ['Testhalle Muster', 'Ferne Padelbude']);
  assert.equal(r.radius, 50000);
  assert.equal(n.urls.length, 0); // das Verzeichnis reicht, nichts geht ins Netz
  const t = r.treffer[0];
  assert.ok(Math.abs(t.luftlinie - 1000) < 30);
  assert.deepEqual([t.fahrstrecke, t.fahrzeit, t.offen, t.quelle], [null, null, null, 'osm']);
});

test('finde: Marke mit Tippfehler, Öffnungsstatus', async () => {
  const r = await suche().finde('Mecces', hier);
  assert.deepEqual(r.treffer.map(t => [t.name, t.offen]), [["McDonald's", true]]);
  assert.equal((await suche().finde('REWE', hier)).treffer[0].offen, false);
  assert.equal((await suche(netz(), { gilt: () => ({ offen: null }) }).finde('REWE', hier)).treffer[0].offen, null);
});

test('finde: genannter Ort geht vor dem Standort', async () => {
  const r = await suche().finde('Parkplatz Testarena', hier);
  assert.equal(r.verstanden.ort, 'Testarena');
  assert.deepEqual(r.treffer.map(t => t.id), ['n7', 'n8']);
  assert.ok(r.treffer[0].abstandOrt < 300 && r.treffer[0].luftlinie > 4000);
});

test('finde: Ladestationen nach Eignung, Reichweite zählt', async () => {
  const r = await suche().finde('Ladestation', { ...hier, reichweiteM: 4000 });
  assert.deepEqual(r.treffer.map(t => t.lade.stufe), ['adapter', 'passt', 'nicht']);
  assert.deepEqual(r.treffer.map(t => t.erreichbar), [true, false, true]);
  assert.equal((await suche().finde('Ladestation', hier)).treffer[0].id, 'n10');
});

test('finde: mehrdeutig fragt nach, Auswahl liefert Treffer', async () => {
  const r = await suche().finde('Laden', hier);
  assert.deepEqual([r.treffer.length, r.auswahlKategorien.length], [0, 3]);
  assert.ok((await suche().finde('Laden', { ...hier, kategorie: 'supermarkt' })).treffer.length);
});

test('finde: ohne Standort wird keiner erfunden', async () => {
  const k = await suche().finde('Apotheke', {});
  assert.deepEqual([k.treffer.length, k.mitteArt], [0, null]);
  assert.match(k.hinweise.join(), /Ort/);
  assert.equal((await suche().finde('REWE', {})).treffer.length, 0); // beim Tippen ohne Ort nicht alles laden
  const r = await suche().finde('REWE', { abgeschickt: true });
  assert.equal(r.treffer[0].luftlinie, null);
  assert.equal((await suche().finde('REWE', { mitte: MITTE, mitteArt: 'zuletzt' })).mitteArt, 'zuletzt');
});

test('finde: ohne Ortsverzeichnis nur Photon, mit Hinweis', async () => {
  const n = netz(u => u.pathname === '/reverse' ? [feature('', ost(1), { name: undefined, osm_value: 'parking' })] : []);
  const s = baueSuche({ hole: n.hole, lade: async () => null });
  const r = await s.finde('Parkplatz', hier);
  assert.deepEqual(r.treffer.map(t => [t.name, t.quelle]), [['Parkplatz', 'photon']]);
  assert.match(r.hinweise.join(), /Ortsverzeichnis nicht verfügbar/);
  assert.match(n.urls[0], /\/reverse\?lon=7\.300&lat=51\.500.*osm_tag=amenity%3Aparking/);
  await s.finde('Parkplatz', hier);
  assert.equal(n.urls.length, 1); // kurz zwischengespeichert
});

test('finde: Adresse geht an Photon, fehlende Hausnummer wird gesagt', async () => {
  const n = netz(() => [feature('Testplatz', ost(2), { osm_key: 'highway', osm_value: 'residential', postcode: '44575' })]);
  const r = await suche(n).finde('Testplatz 99, 44575 Teststadt', hier);
  assert.equal(r.treffer[0].strasse, 'Testplatz');
  assert.match(r.hinweise.join(), /Hausnummer/);
});

test('finde: Fehler verständlich, Abbruch bricht ab', async () => {
  const kaputt = baueSuche({ hole: async () => { throw new TypeError('fetch failed'); }, lade: async () => null });
  const r = await kaputt.finde('Testhaus', hier);
  assert.deepEqual(r.treffer, []);
  assert.match(r.hinweise.join(), /Keine Verbindung/);
  const c = new AbortController(); c.abort();
  await assert.rejects(suche().finde('Padel', { ...hier, signal: c.signal }), { name: 'AbortError' });
});

test('finde: Ersatz-Suche nur bei abgeschickter Anfrage', async () => {
  const urls = [];
  const hole = async url => {
    urls.push(new URL(url).host);
    if (url.includes('photon')) throw new TypeError('fetch failed');
    return { ok: true, status: 200, text: JSON.stringify([{ osm_type: 'way', osm_id: 5, lon: '7.31', lat: '51.5', category: 'amenity', type: 'townhall', name: 'Testamt', address: { road: 'Testplatz', house_number: '1', city: 'Teststadt' } }]) };
  };
  const s = baueSuche({ hole, lade: async () => null });
  assert.deepEqual((await s.finde('Testamt', hier)).treffer, []);
  assert.deepEqual(urls, ['photon.komoot.io']);
  const r = await s.finde('Testamt', { ...hier, abgeschickt: true });
  assert.deepEqual(r.treffer.map(t => [t.name, t.strasse, t.quelle]), [['Testamt', 'Testplatz 1', 'nominatim']]);
  assert.deepEqual(r.quellen, ['Nominatim']);
  assert.equal((await s.finde('Apotheke', { ...hier, abgeschickt: true })).treffer.length, 0); // nie für Kategorien
  assert.equal(urls.filter(h => h.startsWith('nominatim')).length, 1);
});

test('finde: Adresse aus dem Verzeichnis, wenn die Online-Suche ausfällt', async () => {
  const eintrag = { i: 'w9', p: ost(2), n: 'Erfundenes Amt', k: 'rathaus', s: 'Teststraße 1', z: '44575', o: 'Teststadt' };
  const lade = async pfad => pfad.endsWith('stand.json') ? { region: [51, 6.4, 51.95, 8.1], kacheln: { orte: [kachelVon(eintrag.p)] } } : [eintrag];
  const s = baueSuche({ hole: async () => { throw new TypeError('fetch failed'); }, lade });
  for (const q of ['Teststraße 1, 44575 Teststadt', 'Teststr. 1']) assert.deepEqual((await s.finde(q, hier)).treffer.map(t => t.name), ['Erfundenes Amt'], q);
  for (const q of ['Teststraße 12, 44575 Teststadt', 'Teststraße 1, 44801 Anderswo']) assert.deepEqual((await s.finde(q, hier)).treffer, [], q);
});

test('Adressvergleich: Bereiche und doppelte Nummern', () => {
  const ja = (s, q) => hatAdresse({ s, z: '44787', o: 'Teststadt' }, q);
  assert.ok(ja('Testplatz 2-6', 'Testplatz 2, 44787 Teststadt'));
  assert.ok(ja('Testplatz 3/4', 'Testplatz 3'));
  assert.ok(!ja('Testplatz 2-6', 'Testplatz 8'));
  assert.ok(!ja('Testplatz 12', 'Testplatz 1'));
  assert.ok(!ja('Testplatz', 'Testplatz 1'));
});

test('finde: Stadt ohne Online-Suche aus dem Verzeichnis, Markt vor seinem Parkplatz', async () => {
  const dort = Array.from({ length: 6 }, (_, i) => ({ i: 'n' + i, p: ost(20 + i / 10), n: i ? 'Laden ' + i : 'REWE', k: i ? 'kiosk' : 'supermarkt', o: 'Herne' }));
  const alle = [...dort, { i: 'p1', p: ost(1), n: 'REWE', k: 'parkplatz' }];
  const je = {};
  for (const e of alle) (je[kachelVon(e.p)] ??= []).push(e);
  const namen = { orte: [['Herne', ...ost(20), null, 6]], plz: {} };
  const lade = async pfad => pfad.endsWith('stand.json') ? { region: [51, 6.4, 51.95, 8.1], kacheln: { orte: Object.keys(je) } } : pfad.endsWith('ortsnamen.json') ? namen : je[pfad.match(/([\d_]+)\.json$/)[1]];
  const s = baueSuche({ hole: async () => { throw new TypeError('fetch failed'); }, lade });
  const r = await s.finde('REWE Herne', hier);
  assert.equal(r.verstanden.ort, 'Herne');
  assert.ok(r.treffer[0].abstandOrt < 500);
  assert.equal((await s.finde('REWE', hier)).treffer[0].kategorie, 'supermarkt');
});

test('finde: Säulen mit verschiedenen Steckern bleiben getrennt', async () => {
  const daten = [{ i: 'n1', p: ost(1), n: 'Schnellsäule', k: 'laden', st: { type2_combo: 4 } }, { i: 'n2', p: ost(1.03), k: 'laden', st: { schuko: 1 } }];
  const lade = async pfad => pfad.endsWith('stand.json') ? { region: [51, 6.4, 51.95, 8.1], kacheln: { orte: [kachelVon(ost(1))] } } : daten;
  const r = await baueSuche({ hole: netz().hole, lade }).finde('Ladestation', hier);
  assert.deepEqual(r.treffer.map(x => [x.name, x.lade.stufe]), [['Ladestation', 'passt'], ['Schnellsäule', 'nicht']]);
});

// ---------- Ohne Warten: Photon ist tot ----------
const TABELLE = { orte: [['Teststadt', ...ost(20), null, 50], ['Testviertel', ...ost(30), 'Teststadt', 9]], plz: { '44999': [...ost(20), 'Teststadt'] } };
function totesNetz() {
  const rufe = [], geladen = [];
  const eintraege = [
    { i: 'n1', p: ost(20.2), n: 'REWE', k: 'supermarkt', o: 'Teststadt', s: 'Teststraße 1', z: '44999' },
    { i: 'n2', p: ost(30.1), n: 'Halle', k: 'padel', o: 'Teststadt', t: 'Testviertel' },
    { i: 'n3', p: ost(1), n: 'REWE', k: 'supermarkt' },
  ];
  const je = {};
  for (const e of eintraege) (je[kachelVon(e.p)] ??= []).push(e);
  const fern = ['21_255', '26_259']; // weit weg: beim Tippen nie laden
  const lade = async pfad => {
    geladen.push(pfad);
    if (pfad.endsWith('stand.json')) return { region: [51, 6.4, 51.95, 8.1], kacheln: { orte: [...Object.keys(je), ...fern] } };
    if (pfad.endsWith('ortsnamen.json')) return TABELLE;
    return je[pfad.match(/([\d_]+)\.json$/)[1]] ?? [];
  };
  let uhr = JETZT;
  const hole = async (url, { limit }) => { rufe.push({ url, limit }); throw new TypeError('fetch failed'); };
  return { rufe, geladen, warte: ms => { uhr += ms; }, ...baueSuche({ hole, lade, jetzt: () => uhr }) };
}

test('Photon tot: genannter Ort und PLZ kommen aus den eigenen Daten, ohne zu fragen', async () => {
  const n = totesNetz();
  for (const [q, ort, erster] of [['REWE Teststadt', 'Teststadt', 'n1'], ['44999', '44999 Teststadt', 'ort:44999 Teststadt'], ['Supermarkt 44999', '44999 Teststadt', 'n1'],
    ['44999 Teststadt', '44999 Teststadt', 'ort:44999 Teststadt'], ['Padel Testviertel', 'Testviertel', 'n2'], ['Padel Teststadt', 'Teststadt', 'n2']]) {
    const r = await n.finde(q, hier);
    assert.equal(r.verstanden.ort, ort, q);
    assert.equal(r.treffer[0]?.id, erster, q);
  }
  assert.equal((await n.finde('Testviertel', hier)).treffer[0].id, 'ort:Testviertel');
  assert.equal((await n.finde('Teststraße 1, 44999 Teststadt', hier)).treffer[0].id, 'n1');
  assert.equal(n.rufe.length, 0);
});

test('Photon tot: kurze Geduld, dann eine Minute Ruhe', async () => {
  const n = totesNetz();
  await n.finde('Gibtesnicht', hier);
  assert.equal(n.rufe.length, 1);
  const r = await n.finde('Auchnichtda', hier);
  assert.equal(n.rufe.length, 1);
  assert.match(r.hinweise.join(), /Keine Verbindung/);
  n.warte(61000);
  await n.finde('Gibtesnicht', hier);
  assert.equal(n.rufe.length, 2);
  n.warte(61000);
  await n.finde('REWE Testabc', hier); // eigene Treffer da: kurz warten
  assert.equal(n.rufe.at(-1).limit, 6000);
});

test('beim Tippen wird nie das ganze Verzeichnis geladen', async () => {
  const n = totesNetz();
  for (const q of ['Gibtesnicht', 'Teststraße 99', 'Padel Nirgendwo']) await n.finde(q, hier);
  await n.finde('Gibtesnicht', {});
  assert.ok(!n.geladen.some(p => /21_255|26_259/.test(p)), n.geladen.join());
  await n.finde('Gibtesnicht', { ...hier, abgeschickt: true });
  assert.ok(n.geladen.some(p => p.includes('21_255')));
});

// ---------- Fehler aus dem Browsertest ----------
function kleinesVerzeichnis(eintraege, antworten = []) {
  const je = {};
  for (const e of eintraege) (je[kachelVon(e.p)] ??= []).push(e);
  const lade = async pfad => pfad.endsWith('stand.json') ? { region: [51, 6.4, 51.95, 8.1], kacheln: { orte: Object.keys(je) } }
    : pfad.endsWith('ortsnamen.json') ? { orte: [['Teststadt', ...ost(1), null, 50]], plz: {} } : je[pfad.match(/([\d_]+)\.json$/)[1]];
  return baueSuche({ hole: netz(() => antworten).hole, lade, jetzt: () => JETZT });
}

test('Füllwörter und "offen": Kategorie erkannt, offene zuerst, unbekannte danach, geschlossene weg', async () => {
  for (const q of ['offene Apotheke in der Nähe', 'jetzt offene Apotheken', 'Apotheke die jetzt offen hat', 'nächste geöffnete Apotheke hier', 'suche eine offene Apotheke'.replace('suche eine ', '')]) {
    const v = verstehe(q);
    assert.deepEqual([v.kategorie, v.nurKategorie, v.nurOffen], ['apotheke', true, true], q);
  }
  assert.deepEqual([verstehe('Apotheke in der Nähe').nurOffen, verstehe('Apotheke in der Nähe von Herne').ort], [false, 'Herne']);
  assert.equal(verstehe('Offene Kirche Teststadt').text, 'Offene Kirche Teststadt'); // gehört zum Namen
  const s = kleinesVerzeichnis([
    { i: 'n1', p: ost(.2), n: 'Zu-Apotheke', k: 'apotheke', h: 'Mo-Su 03:00-04:00' },
    { i: 'n2', p: ost(.3), n: 'Frage-Apotheke', k: 'apotheke' },
    { i: 'n3', p: ost(3), n: 'Auf-Apotheke', k: 'apotheke', h: 'Mo-Su 00:00-24:00' },
  ]);
  const r = await s.finde('offene Apotheke in der Nähe', hier);
  assert.deepEqual(r.treffer.map(t => [t.id, t.offen]), [['n3', true], ['n2', null]]);
  assert.equal(r.verstanden.nurOffen, true);
  assert.match(r.hinweise.join(), /nicht sicher offen/);
});

test('Vertauschte Buchstaben, auch ohne Umlaut; echte Namen bleiben', () => {
  for (const q of ['Bakcerei', 'Backerei', 'Bäkcerei', 'Apotehke', 'Tnakstelle']) assert.equal(verstehe(q).nurKategorie, true, q);
  assert.equal(verstehe('Bakcerei').kategorie, 'baeckerei');
  for (const q of ['Bakenweg', 'Meckel', 'Backerstraße', 'Bakcerei Schmitz']) assert.equal(verstehe(q).text, q, q);
});

test('genauer Name vor näherem Teiltreffer', async () => {
  const s = kleinesVerzeichnis([
    { i: 'n1', p: ost(1.1), n: 'Gesundheitsamt', k: 'rathaus', o: 'Teststadt' },
    { i: 'n2', p: ost(2.5), n: 'Rathaus Teststadt', k: 'rathaus', o: 'Teststadt' },
  ]);
  assert.deepEqual((await s.finde('Rathaus Teststadt', hier)).treffer.map(t => t.id), ['n2', 'n1']);
  assert.equal((await s.finde('Rathaus', hier)).treffer[0].id, 'n2');
});

test('allgemeine Suche: Fernes nie vor Nahem', async () => {
  const fern = feature('Apotheke Weitweg', [10, 53], { osm_value: 'pharmacy' });
  const nah = feature('Apotheke Nah', ost(2), { osm_value: 'pharmacy' });
  const s = baueSuche({ hole: netz(() => [fern, nah]).hole, lade: async () => null });
  assert.deepEqual((await s.finde('Apotheke', hier)).treffer.map(t => t.name), ['Apotheke Nah']);
  const namen = baueSuche({ hole: netz(() => [feature('Weitweg Testladen', [10, 53]), feature('Testladen Nah Dran', ost(2))]).hole, lade: async () => null });
  assert.equal((await namen.finde('Testladen', hier)).treffer[0].name, 'Testladen Nah Dran');
});

const route = async (von, nach, vmax, wahl = {}) => {
  wahl.signal?.throwIfAborted();
  const punkte = [von, ...(wahl.zwischen ?? []), nach];
  const laenge = punkte.slice(1).reduce((s, p, i) => s + abstand(punkte[i], p) * 1.2, 0);
  return { laenge, dauer: laenge / 11 };
};

test('fahrzeiten: nur die besten, nacheinander, abbrechbar', async () => {
  let gleichzeitig = 0, hoechstens = 0, anfragen = 0;
  const berechne = async (...a) => { anfragen++; hoechstens = Math.max(hoechstens, ++gleichzeitig); await null; gleichzeitig--; return route(...a); };
  const { fahrzeiten } = suche();
  const liste = Array.from({ length: 9 }, (_, i) => ({ id: i, punkt: ost(i + 1), fahrzeit: null }));
  const r = await fahrzeiten(liste, MITTE, { berechne, anzahl: 20, faktor: 2 });
  assert.deepEqual([anfragen, hoechstens, r.length], [5, 1, 9]);
  assert.ok(Math.abs(r[0].fahrzeit - r[0].fahrstrecke / 11 * 2) < 1e-6);
  assert.equal(r[5].fahrzeit, null);
  assert.equal(liste[0].fahrzeit, null); // Vorlage bleibt
  const c = new AbortController(); anfragen = 0;
  await assert.rejects(fahrzeiten(liste, MITTE, { berechne, signal: c.signal, beiTreffer: () => c.abort() }), { name: 'AbortError' });
  assert.equal(anfragen, 1);
  const weg = await fahrzeiten(liste, MITTE, { berechne: async () => { anfragen++; throw Object.assign(new Error('Dienst weg'), { art: 'dienst' }); } });
  assert.deepEqual([anfragen, weg[0].routeFehler, weg[1].routeFehler], [2, 'Dienst weg', undefined]);
});

test('entlang: nah an der Reststrecke, echter Umweg', async () => {
  const punkte = [MITTE, ost(10)], laenge = abstand(...punkte);
  const strecke = { punkte, meter: [0, laenge], zeit: [0, laenge * 1.2 / 11], laenge: laenge * 1, dauer: laenge * 1.2 / 11, art: 'schnell' };
  const gesehen = [];
  const berechne = async (von, nach, vmax, wahl) => { gesehen.push(wahl); return route(von, nach, vmax, wahl); };
  const { entlang } = suche();
  const r = await entlang('Ladestation', { strecke, abMeter: 3000, berechne, gesperrt: [{ punkt: [8, 52], radius: 30 }] });
  assert.deepEqual(r.map(t => t.id), ['n10']); // n9 und n11 liegen schon hinter uns
  assert.ok(r[0].umwegM >= 0 && r[0].umwegS >= 0 && r[0].ankunft > JETZT);
  assert.deepEqual([gesehen[0].zwischen.length, gesehen[0].gesperrt.length, gesehen[0].art], [1, 1, 'schnell']);
  const c = new AbortController(); c.abort();
  await assert.rejects(entlang('Ladestation', { strecke, berechne, signal: c.signal }), { name: 'AbortError' });
});
