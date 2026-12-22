// Messstellen: welche OSM-Objekte der Datenbau (Paket D) übernimmt, und in welcher Form.
// Ergebnis docs/daten/messstellen.json = Liste von Einträgen, leere Felder fehlen:
//   { i: 'r123', a: 'tempo'|'rotlicht'|'rotlicht-tempo'|'abschnitt', p: [lon, lat], e: Ende der Strecke,
//     g: [[GeräteId, Punkt]], l: km/h, r: Fahrtrichtung in Grad, b: Blickrichtung der Kamera in Grad, s: Straße, o: Stadt, t: Stadtteil }
//
// Zusätzlich von Hand (am besten wöchentlich): die Ankündigungen der Stadt Essen holen, die der Browser
// selbst nicht lesen darf (kein CORS):
//   node werkzeug/auswahl-messstellen.mjs --termine docs/daten/messstellen-termine.json
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { hole } from '../docs/netz.js';
import { abstand, kurs } from '../docs/strecke.js';

export const name = 'messstellen';
export const kacheln = false;

const ARTEN = { maxspeed: 'tempo', traffic_signals: 'rotlicht', average_speed: 'abschnitt' };
const HIMMEL = { N: 0, NNE: 22, NE: 45, ENE: 67, E: 90, ESE: 112, SE: 135, SSE: 157, S: 180, SSW: 202, SW: 225, WSW: 247, W: 270, WNW: 292, NW: 315, NNW: 337 };

const artVon = werte => {
  const a = new Set(String(werte || '').split(';').map(w => ARTEN[w.trim()]).filter(Boolean));
  if (a.has('abschnitt')) return 'abschnitt';
  if (a.has('rotlicht') && a.has('tempo')) return 'rotlicht-tempo';
  return [...a][0] || null;
};
const tempo = w => /^\s*\d{1,3}\s*$/.test(w ?? '') && +w > 0 ? +w : null;
const grad = w => /^\s*\d{1,3}(\.\d+)?\s*$/.test(w ?? '') ? Math.round(+w) % 360 : HIMMEL[String(w).trim()] ?? null;
const ohneLeere = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== ''));

export function passt(typ, tags) {
  if (typ === 'n') return tags.highway === 'speed_camera';
  return typ === 'r' && tags.type === 'enforcement' && artVon(tags.enforcement) != null;
}

export function wandle({ typ, id, tags, punkt, mitglieder = [], ort }) {
  if (!passt(typ, tags)) return null;
  const gemeinsam = { i: typ + id, s: tags['addr:street'] || ort?.strasse || null, o: ort?.stadt, t: ort?.stadtteil };
  if (typ === 'n') {
    if (!punkt) return null;
    const rot = String(tags.enforcement || '').includes('traffic_signals');
    return ohneLeere({ ...gemeinsam, a: rot ? (tempo(tags.maxspeed) ? 'rotlicht-tempo' : 'rotlicht') : 'tempo', p: punkt,
      l: tempo(tags.maxspeed), b: grad(tags.direction ?? tags['camera:direction']) });
  }
  const art = artVon(tags.enforcement);
  const rolle = r => mitglieder.filter(m => m.typ === 'n' && m.rolle === r && m.punkt);
  const geraete = rolle('device'), von = rolle('from')[0]?.punkt, bis = rolle('to')[0]?.punkt;
  const messpunkt = geraete[0]?.punkt;
  const strecke = art === 'abschnitt';
  const p = (strecke ? von || messpunkt : messpunkt || von) || null;
  // Fahrtrichtung: Anfang → Gerät, ersatzweise Gerät → Ende
  const paar = [[von, messpunkt], [messpunkt, bis], [von, bis]].find(([a, b]) => a && b && abstand(a, b) >= 5);
  return ohneLeere({ ...gemeinsam, a: art, p, e: strecke ? bis : null,
    g: geraete.length ? geraete.map(m => ['n' + m.id, m.punkt]) : null,
    l: tempo(tags.maxspeed), r: paar ? Math.round(kurs(paar[0], paar[1])) % 360 : null });
}

// ---------- Ankündigungen der Stadt Essen ----------
export const ESSEN = { name: 'Stadt Essen', lizenz: 'Datenlizenz Deutschland – Namensnennung 2.0 (dl-de/by-2-0), Daten umgeformt' };

export function isoWoche(ms) {
  const d = new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(ms) + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 3 - (d.getUTCDay() + 6) % 7); // Donnerstag derselben Woche
  const jahr = d.getUTCFullYear();
  return { jahr, woche: 1 + Math.floor((d - Date.UTC(jahr, 0, 1)) / 7 / 86400000) };
}

export const essenUrl = ({ jahr, woche }) =>
  `https://opendata.essen.de/sites/default/files/Messbereiche%20GSU%20${jahr}%20KW${String(woche).padStart(2, '0')}.csv`;

// Kopfzeile: „Montag 28.12.2026;…“, darunter je Spalte die Straßen des Tages
export function leseEssen(text) {
  const zeilen = String(text).replace(/^\uFEFF/, '').split(/\r?\n/).map(z => z.split(';').map(s => s.trim()));
  const tage = (zeilen.shift() || []).map(kopf => {
    const m = /^(\p{L}+)\s*(\d{2})\.(\d{2})\.(\d{4})$/u.exec(kopf);
    if (!m) return null;
    const tag = `${m[4]}-${m[3]}-${m[2]}`, d = new Date(tag + 'T00:00:00Z');
    if (Number.isNaN(+d) || d.toISOString().slice(0, 10) !== tag) return null;
    return { tag, widerspruch: !m[1].startsWith(['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d.getUTCDay()]) };
  });
  if (!tage.some(Boolean)) throw new Error('Kopfzeile ohne lesbares Datum');
  const eintraege = [];
  for (const z of zeilen) z.forEach((strasse, i) => { if (strasse && tage[i]) eintraege.push({ strasse: strasse.slice(0, 80), ...tage[i] }); });
  return eintraege;
}

export async function holeTermine({ jetzt = Date.now(), holen = hole } = {}) {
  const eintraege = [], dateien = [], fehlt = [];
  for (const ms of [jetzt, jetzt + 7 * 86400000]) {
    const url = essenUrl(isoWoche(ms));
    try {
      const a = await holen(url);
      if (!a.ok) throw new Error('HTTP ' + a.status);
      eintraege.push(...leseEssen(a.text)); dateien.push(url);
    } catch (e) { fehlt.push(`${url}: ${e.message}`); }
  }
  if (!dateien.length) throw new Error('Keine Wochenliste geladen\n' + fehlt.join('\n'));
  return { daten: { quelle: ESSEN.name, lizenz: ESSEN.lizenz, abgerufen: jetzt, dateien, eintraege }, fehlt };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [wahl, ziel] = process.argv.slice(2);
  if (wahl !== '--termine' || !ziel) { console.error('Aufruf: node werkzeug/auswahl-messstellen.mjs --termine <datei.json>'); process.exit(2); }
  const { daten, fehlt } = await holeTermine();
  await writeFile(ziel, JSON.stringify(daten));
  console.log(`${daten.eintraege.length} Einträge aus ${daten.dateien.length} Wochenlisten nach ${ziel}`);
  for (const f of fehlt) console.log('Fehlt: ' + f);
}
