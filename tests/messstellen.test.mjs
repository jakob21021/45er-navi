// Messstellen und Fahrtsperre, ohne Internet. Alle Daten sind erfunden, alle Fahrten simuliert.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Fahrtsperre, SPERRE } from '../docs/fahrtsperre.js';
import { ladeMessstellen, ausOsm, ausBottrop, ausEssen, fuehreZusammen, bereinige, HINWEIS } from '../docs/messstellen.js';
import { passt, wandle, leseEssen, isoWoche, essenUrl, holeTermine } from '../werkzeug/auswahl-messstellen.mjs';

const JETZT = Date.parse('2026-12-22T09:00:00Z'), TAG = 86400000;
const merkzettel = (start = {}) => {
  const d = { ...start };
  return { d, getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = String(v); } };
};
// Sperre mit stellbarer Uhr; fahre() liefert eine Messung je Sekunde
function aufbau(speicher = merkzettel()) {
  const uhr = { t: JETZT }, sperre = new Fahrtsperre({ jetzt: () => uhr.t, speicher });
  let meter = 0;
  const messe = (tempo, extra = {}) => {
    uhr.t += 1000; meter += tempo || 0;
    sperre.neu({ punkt: [7, 51.5 + meter / 111320], genau: 8, tempo, zeit: uhr.t, ...extra });
  };
  const fahre = (tempo, sekunden) => { for (let i = 0; i < sekunden; i++) messe(tempo); };
  return { uhr, sperre, speicher, messe, fahre, warte: ms => { uhr.t += ms; } };
}

// ---------- Fahrtsperre ----------
test('Sperre: erst nach Bestätigung offen, sie verfällt nach 10 Minuten', () => {
  const { sperre, warte } = aufbau();
  assert.equal(sperre.offen, false);
  assert.equal(sperre.grund, 'unbestaetigt');
  assert.equal(sperre.bestaetige(), true);
  assert.equal(sperre.offen, true);
  warte(SPERRE.offen);
  assert.equal(sperre.offen, false);
});

test('Sperre: Navigationsstart sperrt sofort, Bestätigen hilft nicht', () => {
  const { sperre, warte } = aufbau();
  sperre.bestaetige();
  let gemeldet = 0;
  sperre.beiSperre(() => gemeldet++);
  sperre.navigationStart();
  assert.deepEqual([sperre.offen, sperre.grund, gemeldet], [false, 'navigation', 1]);
  warte(60 * 60000);
  assert.equal(sperre.bestaetige(), false);
  sperre.navigationEnde();
  assert.equal(sperre.bestaetige(), false, 'nach Navigationsende noch 5 Minuten zu');
  warte(SPERRE.ruhe);
  assert.equal(sperre.offen, false, 'Zeit allein öffnet nicht');
  assert.equal(sperre.bestaetige(), true);
  assert.equal(sperre.offen, true);
});

test('Sperre: erkannte Fahrt sperrt nach wenigen Sekunden, Gehen nicht', () => {
  const geht = aufbau();
  geht.sperre.bestaetige();
  geht.fahre(1.4, 120);
  assert.equal(geht.sperre.offen, true);

  const faehrt = aufbau();
  faehrt.sperre.bestaetige();
  faehrt.fahre(8, 10);
  assert.deepEqual([faehrt.sperre.offen, faehrt.sperre.grund], [false, 'fahrt']);
});

test('Sperre: ohne Tempo vom Gerät zählt die Ortsänderung', () => {
  const { sperre, uhr } = aufbau();
  for (let i = 0; i < 20; i++) { uhr.t += 1000; sperre.neu({ punkt: [7, 51.5 + i * 10 / 111320], genau: 8, tempo: null, zeit: uhr.t }); }
  assert.equal(sperre.grund, 'fahrt');
});

test('Sperre: Ampelhalt und Stau öffnen nicht', () => {
  const { sperre, fahre, warte } = aufbau();
  fahre(10, 10);
  fahre(0, 90); // Ampel
  assert.equal(sperre.offen, false);
  assert.equal(sperre.bestaetige(), false);
  fahre(10, 10);
  fahre(0, 240); // Stau
  assert.equal(sperre.bestaetige(), false);
  warte(2 * 60000);
  assert.equal(sperre.offen, false, 'auch langer Stillstand öffnet nicht von selbst');
  assert.equal(sperre.bestaetige(), true);
});

test('Sperre: ein GPS-Sprung sperrt nicht', () => {
  const { sperre, fahre, messe } = aufbau();
  sperre.bestaetige();
  fahre(0, 10);
  messe(0, { punkt: [7.05, 51.55] });  // ein Ausreißer, weit weg
  fahre(0, 10);
  messe(12);                           // eine einzelne Tempo-Spitze
  fahre(0, 10);
  messe(null, { punkt: [7, 51.5004] }); // kleiner Sprung ohne Tempo
  fahre(0, 10);
  assert.equal(sperre.offen, true);
});

test('Sperre: Tempo ohne Ortsänderung (Zappeln im Haus) sperrt nicht', () => {
  const { sperre, uhr } = aufbau();
  sperre.bestaetige();
  for (let i = 0; i < 30; i++) { uhr.t += 1000; sperre.neu({ punkt: [7, 51.5], genau: 20, tempo: 3, zeit: uhr.t }); }
  assert.equal(sperre.offen, true);
});

test('Sperre: übersteht das Neuladen', () => {
  const a = aufbau();
  a.fahre(10, 10);
  const b = new Fahrtsperre({ jetzt: () => a.uhr.t, speicher: a.speicher });
  assert.deepEqual([b.offen, b.grund, b.bestaetige()], [false, 'fahrt', false]);
});

test('Sperre: Neuladen während der Navigation beginnt die Wartezeit neu', () => {
  const a = aufbau();
  a.sperre.navigationStart();
  a.warte(60 * 60000);
  const b = new Fahrtsperre({ jetzt: () => a.uhr.t, speicher: a.speicher });
  assert.equal(b.bestaetige(), false);
  a.warte(SPERRE.ruhe);
  assert.equal(b.bestaetige(), true);
});

test('Sperre: kaputter Speicherinhalt sperrt, kaputter Speicher stört nicht', () => {
  const kaputt = new Fahrtsperre({ jetzt: () => JETZT, speicher: merkzettel({ '45er.fahrtsperre': '{nix' }) });
  assert.equal(kaputt.bestaetige(), false);
  const wirft = () => { throw new Error('voll'); };
  const ohne = new Fahrtsperre({ jetzt: () => JETZT, speicher: { getItem: wirft, setItem: wirft } });
  ohne.navigationStart();
  assert.equal(ohne.grund, 'navigation');
});

test('Sperre: ungenaues GPS oder keines öffnet nicht von allein', () => {
  const { sperre, uhr } = aufbau();
  uhr.t += 1000;
  sperre.neu({ punkt: [7, 51.5], genau: 500, tempo: 0, zeit: uhr.t });
  assert.equal(sperre.offen, false);
});

// ---------- OSM ----------
const P = (m, o = 0) => [7 + o / 69500, 51.5 + m / 111320];

test('Auswahl: nur Blitzer und passende Überwachungsrelationen', () => {
  assert.equal(passt('n', { highway: 'speed_camera' }), true);
  assert.equal(passt('r', { type: 'enforcement', enforcement: 'average_speed' }), true);
  assert.equal(passt('r', { type: 'enforcement', enforcement: 'maxweight' }), false);
  assert.equal(passt('n', { highway: 'speed_display' }), false);
  assert.equal(wandle({ typ: 'w', id: 1, tags: { highway: 'residential' } }), null);
});

test('Auswahl: Relation mit Gerät, Strecke, Limit und Richtung; Punkt wird zusammengeführt', () => {
  const rel = wandle({ typ: 'r', id: 5, tags: { type: 'enforcement', enforcement: 'maxspeed', maxspeed: '50' },
    mitglieder: [{ typ: 'n', id: 1, rolle: 'from', punkt: P(0) }, { typ: 'n', id: 2, rolle: 'device', punkt: P(100) }] });
  assert.deepEqual([rel.a, rel.l, rel.r, rel.p], ['tempo', 50, 0, P(100)]);
  const knoten = wandle({ typ: 'n', id: 2, tags: { highway: 'speed_camera', maxspeed: '50', direction: 'S' }, punkt: P(100) });
  const aus = ausOsm([knoten, rel]);
  assert.equal(aus.length, 1);
  assert.deepEqual([aus[0].limit, aus[0].richtung, aus[0].widersprueche], [50, 'Fahrtrichtung Nord', []]);

  const abschnitt = wandle({ typ: 'r', id: 6, tags: { type: 'enforcement', enforcement: 'average_speed', maxspeed: '70' },
    mitglieder: [{ typ: 'n', id: 7, rolle: 'from', punkt: P(0) }, { typ: 'n', id: 8, rolle: 'to', punkt: P(2000) }] });
  assert.deepEqual([abschnitt.a, abschnitt.p, abschnitt.e], ['abschnitt', P(0), P(2000)]);

  const ampel = wandle({ typ: 'r', id: 9, tags: { type: 'enforcement', enforcement: 'traffic_signals' },
    mitglieder: [{ typ: 'n', id: 10, rolle: 'device', punkt: P(500) }] });
  const kamera = wandle({ typ: 'n', id: 10, tags: { highway: 'speed_camera' }, punkt: P(500) });
  assert.deepEqual(ausOsm([ampel, kamera]).map(s => s.art), ['rotlicht']);
});

// ---------- Städte ----------
const bottrop = (eintraege) => ({ features: eintraege.map(([punkt, e], i) => ({ geometry: { coordinates: punkt },
  properties: { OBJECTID: i, 'Straße': 'Musterweg', Lage: 'null', Art: 'Stationär', 'zulässige_Geschwindigkeit': '50 km/h',
    Fahrtrichtung: 'Nord', Aktuelle_Standorte: 'aktuelle Standorte', ...e } })) });

test('Bottrop: frühere mobile Stellen und leere Einträge fallen weg', () => {
  const { stellen, weggelassen } = ausBottrop(bottrop([
    [P(0), {}], [P(900), { Art: 'Mobil', Aktuelle_Standorte: 'nicht aktuelle Standorte' }],
    [P(1800), { Art: 'null', 'Straße': 'null' }], [P(2700), { Art: 'Mobil', 'zulässige_Geschwindigkeit': '10 km/h (Richtwert: 20 km/h)' }],
  ]));
  assert.equal(weggelassen, 1);
  assert.deepEqual(stellen.map(s => [s.art, s.dauer, s.limit, s.bestaetigt]), [['tempo', 'dauerhaft', 50, true], ['mobil', 'moeglich', null, false]]);
});

test('Doppelte aus zwei Quellen werden eine, Gegenrichtungen bleiben zwei', () => {
  const stadt = ausBottrop(bottrop([[P(0), {}], [P(0, 12), { Fahrtrichtung: 'Süd' }]])).stellen;
  const osm = ausOsm([{ i: 'n1', a: 'tempo', p: P(20), l: 50 }]);
  const aus = fuehreZusammen([...stadt, ...osm]);
  assert.equal(aus.length, 2);
  assert.deepEqual(aus.map(s => s.quellen.length).sort(), [1, 2]);
});

test('Widersprüche werden benannt, das Tempo bleibt dann unbekannt', () => {
  const [s] = fuehreZusammen([...ausBottrop(bottrop([[P(0), {}]])).stellen, ...ausOsm([{ i: 'n1', a: 'tempo', p: P(10), l: 70 }])]);
  assert.equal(s.limit, null);
  assert.equal(s.verlaesslichkeit, 'widerspruechlich');
  assert.match(s.widersprueche[0], /50.*70/);
});

// ---------- Essen ----------
const essenText = 'Montag 21.12.2026;Dienstag 22.12.2026;Donnerstag24.12.2026\nAltweg;Neuweg;Neuweg\n;Zweitweg;\n';

test('Essen: Liste lesen, falscher Wochentag gilt als Widerspruch', () => {
  assert.deepEqual(leseEssen(essenText).map(e => e.strasse), ['Altweg', 'Neuweg', 'Neuweg', 'Zweitweg']);
  assert.equal(leseEssen(essenText).some(e => e.widerspruch), false);
  assert.equal(leseEssen('Montag 22.12.2026\nXweg')[0].widerspruch, true);
  assert.equal(leseEssen('Sonnstag 03.01.2027\nXweg')[0].widerspruch, false);
  assert.throws(() => leseEssen('<html>Fehler</html>'));
});

test('Essen: Vergangenes verschwindet, ohne Koordinaten ist der Punkt null', () => {
  const aus = ausEssen({ abgerufen: JETZT, eintraege: leseEssen(essenText) }, JETZT);
  assert.deepEqual(aus.map(s => s.strasse).sort(), ['Neuweg', 'Zweitweg']);
  const neu = aus.find(s => s.strasse === 'Neuweg');
  assert.deepEqual([neu.punkt, neu.tage, neu.dauer], [null, ['2026-12-22', '2026-12-24'], 'begrenzt']);
  assert.ok(neu.unvollstaendig.includes('Lage'));
  assert.equal(neu.zeitraum.von, Date.parse('2026-12-21T23:00:00Z'), 'Berliner Mitternacht');
});

test('Wochen alte mobile Meldungen wirken nie aktuell', () => {
  const alt = { abgerufen: JETZT - 30 * TAG, eintraege: [{ strasse: 'Altweg', tag: '2026-11-23' }, { strasse: 'Ohneweg', tag: null }] };
  assert.deepEqual(ausEssen(alt, JETZT), []);
  const ohneEnde = { art: 'mobil', dauer: 'begrenzt', zeitraum: null };
  assert.deepEqual(bereinige([{ ...ohneEnde, stand: JETZT - 21 * TAG }, { ...ohneEnde, stand: null }], JETZT), []);
  assert.equal(bereinige([{ ...ohneEnde, stand: JETZT - TAG }], JETZT).length, 1);
});

test('Essen: Wochennummern und Abruf beider Wochen', async () => {
  assert.deepEqual(isoWoche(JETZT), { jahr: 2026, woche: 52 });
  assert.deepEqual(isoWoche(Date.parse('2027-01-01T12:00:00Z')), { jahr: 2026, woche: 53 });
  assert.match(essenUrl({ jahr: 2027, woche: 1 }), /GSU%202027%20KW01\.csv$/);
  const { daten, fehlt } = await holeTermine({ jetzt: JETZT, holen: async u => u.includes('KW52') ? { ok: true, text: essenText } : { ok: false, status: 404 } });
  assert.deepEqual([daten.eintraege.length, fehlt.length], [4, 1]);
  await assert.rejects(holeTermine({ jetzt: JETZT, holen: async () => ({ ok: false, status: 404 }) }));
});

// ---------- Laden ----------
const netz = (ausfall = []) => {
  const gerufen = [];
  const antwort = {
    'WFSServer': bottrop([[P(0), {}]]),
    'messstellen-termine.json': { abgerufen: JETZT - TAG, eintraege: leseEssen(essenText) },
    'messstellen.json': [{ i: 'n1', a: 'tempo', p: P(5000), l: 50 }],
    'stand.json': { osmStand: '2026-12-20' },
  };
  const holen = async url => {
    gerufen.push(url);
    const name = Object.keys(antwort).find(k => url.includes(k));
    if (ausfall.includes(name)) throw new Error('Netz weg');
    return { ok: true, status: 200, text: JSON.stringify(antwort[name]) };
  };
  return { holen, gerufen };
};
const offen = () => { const a = aufbau(); a.sperre.bestaetige(); return a; };
const lade = (sperre, holen, speicher = merkzettel(), jetzt = JETZT) =>
  ladeMessstellen({ sperre, jetzt, hole: holen, speicher, basis: 'https://app.test/daten/' });

test('Laden: alle Quellen, fester Hinweis, Stand und Abruf', async () => {
  const r = await lade(offen().sperre, netz().holen);
  assert.equal(r.gesperrt, false);
  assert.equal(r.stellen.length, 4);
  assert.equal(r.hinweise[0], HINWEIS);
  assert.deepEqual(r.quellen.map(q => [q.zustand, q.abruf]), [['ok', JETZT], ['ok', JETZT - TAG], ['ok', JETZT]]);
  assert.equal(r.quellen[2].stand, Date.parse('2026-12-20'));
});

test('Laden: eine Quelle fällt aus, der letzte erfolgreiche Abruf bleibt stehen', async () => {
  const speicher = merkzettel();
  await lade(offen().sperre, netz().holen, speicher);
  const r = await lade(offen().sperre, netz(['WFSServer']).holen, speicher, JETZT + 3600000);
  assert.equal(r.stellen.length, 3);
  assert.deepEqual([r.quellen[0].zustand, r.quellen[0].abruf], ['fehler', JETZT]);
  assert.ok(r.hinweise.some(h => h.includes('Bottrop: Abruf fehlgeschlagen')));
  assert.deepEqual(Object.keys(JSON.parse(speicher.d['45er.messstellen.abruf'])).sort(), ['bottrop', 'essen', 'osm']);
  assert.ok(!JSON.stringify(speicher.d).includes('Musterweg'), 'keine Messstellen auf dem Gerät gespeichert');
});

test('Laden: alle Quellen weg bleibt brauchbar', async () => {
  const r = await lade(offen().sperre, async () => { throw new Error('offline'); });
  assert.deepEqual([r.stellen.length, r.quellen.every(q => q.zustand === 'fehler'), r.hinweise[0]], [0, true, HINWEIS]);
});

test('Laden: verweigert bei geschlossener Sperre, ohne Netzzugriff', async () => {
  const n = netz(), a = aufbau();
  a.sperre.navigationStart();
  const r = await lade(a.sperre, n.holen);
  assert.deepEqual([r.gesperrt, r.grund, r.stellen.length, n.gerufen.length], [true, 'navigation', 0, 0]);
  assert.equal((await ladeMessstellen({ hole: n.holen })).gesperrt, true, 'ohne Sperre gibt es nichts');
  assert.equal(n.gerufen.length, 0);
});

test('Laden: Sperren leert schon herausgegebene Daten', async () => {
  for (const sperren of [s => s.navigationStart(), s => s.vergessen()]) {
    const { sperre } = offen();
    const r = await lade(sperre, netz().holen), stellen = r.stellen;
    assert.equal(stellen.length, 4);
    sperren(sperre);
    assert.deepEqual([stellen.length, r.quellen.length, r.gesperrt, r.hinweise], [0, 0, true, [HINWEIS]]);
  }
});

test('Laden: Fahrtbeginn mitten im Abruf liefert nichts', async () => {
  const { sperre, fahre } = offen(), n = netz();
  const r = await lade(sperre, async url => { fahre(10, 10); return n.holen(url); });
  assert.deepEqual([r.gesperrt, r.grund, r.stellen.length], [true, 'fahrt', 0]);
});

// ---------- Grenze zum Rest der App ----------
test('Fahrmodule laden messstellen.js nicht', () => {
  for (const name of ['tempo.js', 'fahrt.js', 'ansagen.js', 'verkehr.js']) {
    const gesehen = new Set(), offene = [name];
    while (offene.length) { // auch über Zwischenmodule
      const datei = offene.pop(), url = new URL('../docs/' + datei, import.meta.url);
      if (gesehen.has(datei) || !existsSync(url)) continue;
      gesehen.add(datei);
      for (const m of readFileSync(url, 'utf8').matchAll(/(?:from|import\s*\(?)\s*['"]\.\/([^'"]+)['"]/g)) offene.push(m[1]);
    }
    assert.ok(!gesehen.has('messstellen.js'), name + ' erreicht messstellen.js');
  }
});
