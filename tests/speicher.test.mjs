// Speicher und Offline-Dienst, ohne Internet und ohne Browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { baueSpeicher, woche, monat, VERFALL_FAHRT } from '../docs/speicher.js';

// Nachbau von localStorage; grenze = höchstens so viele Zeichen, sonst Fehler wie bei vollem Speicher
function lager(start = {}, grenze = Infinity) {
  const m = new Map(Object.entries(start));
  return {
    m, get length() { return m.size; }, key: i => [...m.keys()][i] ?? null,
    getItem: k => m.get(k) ?? null, removeItem: k => void m.delete(k),
    setItem(k, w) {
      const summe = [...m].reduce((n, [a, b]) => n + (a === k ? 0 : b.length), 0) + String(w).length;
      if (summe > grenze) throw new Error('QuotaExceededError');
      m.set(k, String(w));
    },
  };
}
const gesperrt = () => { const nein = () => { throw new Error('SecurityError'); }; return { get length() { return nein(); }, key: nein, getItem: nein, setItem: nein, removeItem: nein }; };

const A = { name: 'Marktplatz', punkt: [7.01, 51.01] }, B = { name: 'Bahnhof', punkt: [7.02, 51.02] };
const MONTAG = new Date(2026, 11, 14, 12).getTime();

test('speichern und lesen', () => {
  const l = lager(), s = baueSpeicher(l);
  assert.equal(s.lies('ton', true), true);
  assert.equal(s.setze('ton', false), true);
  assert.equal(baueSpeicher(l).lies('ton', true), false);
  assert.equal(s.ziele.setzeZuhause(A), true);
  assert.deepEqual(baueSpeicher(l).ziele.zuhause(), A);
  s.ziele.setzeZuhause(null);
  assert.equal(s.ziele.zuhause(), null);
});

test('alte Werte werden übernommen', () => {
  const l = lager({ vmax: '42', ton: 'false', faktor: '1.12' }), s = baueSpeicher(l);
  assert.equal(s.lies('vmax', 45), 42);
  assert.equal(s.lies('ton', true), false);
  assert.equal(s.lies('faktor', 1), 1.12);
  assert.equal(l.m.get('navi.vmax'), '42');
  s.setze('vmax', 40);
  assert.equal(s.lies('vmax', 45), 40); // der neue Wert gewinnt gegen den alten
});

test('kaputte Daten führen zum Standardwert', () => {
  const s = baueSpeicher(lager({
    'navi.vmax': '{kaputt', 'navi.ton': '"ja"', 'navi.faktor': '99', 'navi.favoriten': '{"a":1}',
    'navi.letzte': JSON.stringify([A, { name: 'ohne Punkt' }, null, { punkt: [999, 1] }]),
    'navi.zuhause': '[1,2]', 'navi.aktiv': '{"zeit":"x"}', 'navi.eigenes': '"Text"',
  }));
  assert.equal(s.lies('vmax', 45), 45);
  assert.equal(s.lies('ton', true), true);
  assert.equal(s.lies('faktor', 1), 1);
  assert.deepEqual(s.ziele.favoriten(), []);
  assert.deepEqual(s.ziele.letzte(), [A]);
  assert.equal(s.ziele.zuhause(), null);
  assert.equal(s.fahrt.lade(), null);
  assert.deepEqual(s.lies('eigenes', []), []);
  assert.equal(s.setze('vmax', 'schnell'), false);
});

test('gesperrter Speicher: App läuft weiter und meldet es', () => {
  for (const l of [gesperrt(), null]) {
    const s = baueSpeicher(l);
    assert.equal(s.lies('vmax', 45), 45);
    assert.equal(s.setze('vmax', 40), false);
    assert.equal(s.lies('vmax', 45), 40); // bis zum Schließen gemerkt
    assert.equal(s.zustand().dauerhaft, false);
    assert.equal(s.loescheAlles(), false);
    assert.equal(s.lies('vmax', 45), 45);
  }
});

test('voller Speicher: erst Entbehrliches weg, nie still Daten löschen', () => {
  const l = lager({}, 900), s = baueSpeicher(l);
  s.ziele.neuerFavorit(A);
  assert.equal(s.fahrt.sichere({ ziel: B, strecke: { punkte: 'x'.repeat(600) } }), true);
  assert.equal(s.setze('einstellungen', { text: 'y'.repeat(500) }), true); // Strecke wird geopfert
  assert.equal(s.fahrt.lade().strecke, undefined);
  assert.deepEqual(s.fahrt.lade().ziel, B);
  assert.equal(s.setze('einstellungen', { text: 'z'.repeat(2000) }), false);
  assert.equal(s.lies('einstellungen', {}).text.length, 2000);
  assert.deepEqual(s.ziele.favoriten(), [A]);
  assert.equal(s.zustand().dauerhaft, false);
});

test('letzte und häufige Ziele, Favoriten, Parkplatz, Sperren, Akku', () => {
  const s = baueSpeicher(lager());
  s.ziele.merke(A); s.ziele.merke(B); s.ziele.merke(A);
  assert.deepEqual(s.ziele.letzte(), [A, B]);
  assert.deepEqual(s.ziele.haeufige().map(z => [z.name, z.anzahl]), [['Marktplatz', 2]]);
  for (let i = 0; i < 60; i++) s.ziele.merke({ name: 'n' + i, punkt: [8 + i / 100, 51] });
  assert.equal(s.ziele.letzte().length, 10);
  assert.equal(s.lies('haeufig', []).length, 50);
  assert.equal(s.lies('haeufig', [])[0].name, 'n59');
  s.ziele.vergiss(A.punkt);
  assert.deepEqual(s.ziele.haeufige(), []);

  s.ziele.neuerFavorit(A); s.ziele.neuerFavorit(A);
  assert.equal(s.ziele.favoriten().length, 1);
  s.ziele.entferneFavorit(A.punkt);
  assert.equal(s.ziele.favoriten().length, 0);

  s.parkplatz.merke(B.punkt);
  assert.deepEqual(s.parkplatz.lies().punkt, B.punkt);
  s.parkplatz.loesche();
  assert.equal(s.parkplatz.lies(), null);

  const sp = s.sperren.neu({ punkt: A.punkt, radius: 50, notiz: 'Baustelle' });
  assert.equal(s.sperren.liste()[0].radius, 50);
  s.sperren.entferne(sp.id);
  assert.deepEqual(s.sperren.liste(), []);
  assert.equal(s.sperren.neu({ punkt: 'hier' }), null);

  s.akku.setzeStand({ prozent: 80 });
  assert.equal(s.akku.stand().prozent, 80);
  assert.equal(s.akku.historie(), undefined);
  s.akku.setzeHistorie([{ km: 12 }]);
  assert.deepEqual(s.akku.historie(), [{ km: 12 }]);
});

test('aktive Route verfällt', () => {
  let zeit = 1e12;
  const s = baueSpeicher(lager(), () => zeit);
  s.fahrt.sichere({ ziel: A, meter: 500 });
  zeit += VERFALL_FAHRT - 1000;
  assert.equal(s.fahrt.lade().meter, 500);
  zeit += 2000;
  assert.equal(s.fahrt.lade(), null);
  zeit -= 5000;
  assert.equal(s.fahrt.lade(), null); // verfallen heißt gelöscht
});

test('Fahrtenbuch: aus, an, ohne GPS-Spur, Statistik', () => {
  const l = lager(), s = baueSpeicher(l);
  assert.equal(s.fahrtenbuch.an(), false);
  assert.equal(s.fahrtenbuch.trage({ meter: 5000, dauer: 600 }), false);
  assert.equal(l.m.has('navi.fahrten'), false);

  s.fahrtenbuch.schalte(true);
  s.fahrtenbuch.trage({ zeit: MONTAG, meter: 9000, dauer: 900, prognoseDauer: 750, prognoseProzent: 15, echtProzent: 18, spur: [[7, 51]], ziel: A });
  s.fahrtenbuch.trage({ zeit: MONTAG + 6 * 864e5, meter: 3000, dauer: 300 });
  s.fahrtenbuch.trage({ zeit: MONTAG + 7 * 864e5, meter: 6000, dauer: 900 });
  assert.equal(s.fahrtenbuch.trage({ meter: -1, dauer: 5 }), false);
  assert.doesNotMatch(l.m.get('navi.fahrten'), /spur|punkt|ziel/);

  const { gesamt, wochen, monate } = s.fahrtenbuch.statistik();
  assert.deepEqual(gesamt, { fahrten: 3, km: 18, dauer: 2100, schnitt: 30.9, zeitAbweichung: 20, akku: { fahrten: 1, prognose: 15, echt: 18 } });
  assert.deepEqual(wochen.map(w => [w.zeitraum, w.fahrten, w.km]), [['2026-W52', 1, 6], ['2026-W51', 2, 12]]);
  assert.deepEqual(monate.map(m => [m.zeitraum, m.fahrten]), [['2026-12', 3]]);
  assert.equal(woche(new Date(2027, 0, 1, 12)), '2026-W53');
  assert.equal(monat(new Date(2027, 0, 1, 12)), '2027-01');

  s.fahrtenbuch.schalte(false);
  assert.equal(s.fahrtenbuch.eintraege().length, 3);
});

test('Fahrten löschen und alles löschen', () => {
  const l = lager({ vmax: '45', 'profil-1': 'custom_1', fremd: 'bleibt' }), s = baueSpeicher(l);
  s.lies('vmax', 45);
  s.ziele.setzeZuhause(A); s.ziele.merke(B); s.fahrt.sichere({ ziel: B });
  s.fahrtenbuch.schalte(true); s.fahrtenbuch.trage({ meter: 100, dauer: 20 });

  assert.equal(s.loescheFahrten(), true);
  assert.deepEqual(s.fahrtenbuch.eintraege(), []);
  assert.deepEqual(s.ziele.letzte(), []);
  assert.equal(s.fahrt.lade(), null);
  assert.deepEqual(s.ziele.zuhause(), A);

  assert.equal(s.loescheAlles(), true);
  assert.deepEqual([...l.m.keys()], ['fremd']);
});

test('Export und Import', () => {
  const s = baueSpeicher(lager({ vmax: '41' }));
  s.ziele.setzeZuhause(A); s.ziele.neuerFavorit(B); s.fahrt.sichere({ ziel: B });
  const datei = s.exportiere();
  assert.match(datei.name, /^45er-navi-sicherung-\d{4}-\d\d-\d\d\.json$/);
  assert.doesNotMatch(datei.text, /"aktiv"/);

  const neu = baueSpeicher(lager());
  assert.equal(neu.importiere(datei.text).ok, true);
  assert.deepEqual(neu.ziele.zuhause(), A);
  assert.deepEqual(neu.ziele.favoriten(), [B]);
  assert.equal(neu.lies('vmax', 45), 41);

  for (const schlecht of ['{', '[]', '{"app":"andere","version":1,"daten":{}}', '{"app":"45er-navi","version":1,"daten":{"vmax":999,"__proto__":1}}', 'x'.repeat(3e6)])
    assert.equal(neu.importiere(schlecht).ok, false);
  assert.equal(neu.lies('vmax', 45), 41);
});

// ---------- sw.js ----------
function ladeDienst(netz) {
  const hoerer = {}, ablagen = new Map();
  const ablage = name => ablagen.get(name) || ablagen.set(name, new Map()).get(name);
  const schluessel = r => typeof r === 'string' ? new URL(r, 'https://x.test/45er-navi/sw.js').href : r.url;
  const caches = {
    keys: async () => [...ablagen.keys()], delete: async n => ablagen.delete(n),
    open: async n => { const a = ablage(n); return {
      match: async r => a.get(schluessel(r))?.clone(), put: async (r, w) => void a.set(schluessel(r), w),
      keys: async () => [...a.keys()].map(url => ({ url })), delete: async r => a.delete(schluessel(r)) }; },
  };
  const self = { location: new URL('https://x.test/45er-navi/sw.js'), clients: { claim: async () => {} }, skipWaiting: async () => {},
    addEventListener: (n, f) => { hoerer[n] = f; } };
  runInNewContext(readFileSync(new URL('../docs/sw.js', import.meta.url), 'utf8'),
    { self, caches, URL, Response, Set, setTimeout, clearTimeout, fetch: async (r, w) => netz(schluessel(r), w) });
  const warte = async (art, e = {}) => { const l = []; hoerer[art]({ ...e, waitUntil: p => l.push(p) }); await Promise.all(l); };
  async function hole(url, wahl = {}) {
    let antwort; const l = [];
    hoerer.fetch({ request: { url, method: 'GET', mode: 'no-cors', ...wahl }, clientId: 'c', resultingClientId: 'c',
      respondWith: p => { antwort = p; }, waitUntil: p => l.push(p) });
    const a = await antwort; await Promise.all(l); return a;
  }
  return { warte, hole, ablagen };
}
const APP = 'https://x.test/45er-navi/', KARTE = 'https://tiles.openfreemap.org/';

test('sw: online immer die neue Version, offline die letzte', async () => {
  let stand = 'v1', netzAn = true;
  const d = ladeDienst(url => { if (!netzAn) throw new TypeError('offline'); return new Response(stand + ' ' + url); });
  await d.warte('install');
  stand = 'v2';
  assert.match(await (await d.hole(APP + 'app.js')).text(), /^v2/);
  netzAn = false;
  assert.match(await (await d.hole(APP + 'app.js')).text(), /^v2/);
  assert.match(await (await d.hole(APP, { mode: 'navigate' })).text(), /^v1/);
  assert.match(await (await d.hole('https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.js')).text(), /^v1/);
});

test('sw: Route und Suche bleiben unberührt', async () => {
  const d = ladeDienst(() => new Response('x'));
  for (const url of ['https://brouter.de/brouter?lonlats=1,2', 'https://photon.komoot.io/api/?q=a', 'https://valhalla1.openstreetmap.de/trace_route', 'https://x.test/anderes/app.js'])
    assert.equal(await d.hole(url), undefined);
  assert.equal(await d.hole(APP + 'app.js', { method: 'POST' }), undefined);
});

test('sw: Kacheln nur auf Abruf und begrenzt', async () => {
  let abrufe = 0;
  const d = ladeDienst(() => { abrufe++; return new Response('k'); });
  await d.warte('install');
  assert.ok(![...d.ablagen.values()].some(a => [...a.keys()].some(k => k.startsWith(KARTE))), 'beim Installieren keine Kacheln');
  for (let i = 0; i < 700; i++) await d.hole(`${KARTE}planet/v1/14/1/${i}.pbf`);
  assert.ok(d.ablagen.get('45navi-kacheln-v1').size <= 625);
  const vorher = abrufe;
  await d.hole(`${KARTE}planet/v1/14/1/699.pbf`);
  assert.equal(abrufe, vorher);
});

test('sw: jede Datei der Liste gibt es oder sie gehört zu einem anderen Paket', () => {
  const code = readFileSync(new URL('../docs/sw.js', import.meta.url), 'utf8');
  const pflicht = JSON.parse(code.match(/const PFLICHT = (\[[^\]]*\])/)[1].replaceAll("'", '"'));
  for (const d of pflicht) assert.ok(existsSync(new URL('../docs/' + (d === './' ? 'index.html' : d), import.meta.url)), d);
});
