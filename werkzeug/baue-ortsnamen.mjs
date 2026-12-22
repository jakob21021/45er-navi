// Kleine Tabelle "Stadt / Stadtteil / PLZ -> Mittelpunkt" aus dem Ortsverzeichnis, damit die Suche sie ohne
// Internet und ohne alle Kacheln findet. Nach jedem Datenbau neu:  node werkzeug/baue-ortsnamen.mjs
// docs/daten/ortsnamen.json = { osmStand, orte: [[Name, lon, lat, Stadt | null bei Städten, Einträge]], plz: { '44787': [lon, lat, Stadt] } }
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const DATEN = new URL('../docs/daten/', import.meta.url);
const RAND = .005; // Grad: wer so nah an die Regionsgrenze reicht, ist abgeschnitten
const rund = x => Math.round(x * 1e4) / 1e4;

// Wo Läden und Gaststätten am dichtesten stehen, ist die Mitte. Der Schwerpunkt aller Einträge läge schief.
function zentrum(punkte) {
  const zelle = new Map(), schluessel = (x, y) => x + '_' + y;
  for (const p of punkte) {
    const k = schluessel(Math.floor(p[0] / .004), Math.floor(p[1] / .0025)); // rund 280 m
    (zelle.get(k) || zelle.set(k, []).get(k)).push(p);
  }
  let beste = [], wert = -1;
  for (const k of zelle.keys()) {
    const [x, y] = k.split('_').map(Number), um = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) um.push(...zelle.get(schluessel(x + dx, y + dy)) ?? []);
    if (um.length > wert) { wert = um.length; beste = um; }
  }
  const mittel = i => beste.reduce((s, p) => s + p[i], 0) / beste.length;
  return [mittel(0), mittel(1), wert];
}

const nahe = (a, b, m) => Math.hypot((a[0] - b[0]) * 69300, (a[1] - b[1]) * 111000) <= m;
// Städte mit zwei Zentren (Gelsenkirchen: Buer und Altstadt): gemeint ist das am Hauptbahnhof, wenn dort wirklich eins ist
function stadtmitte(stadt, liste, punkte) {
  const ganz = zentrum(punkte);
  const hbf = liste.find(e => [e.k].flat().includes('bahnhof') && /hauptbahnhof|\bhbf\b/i.test(e.n ?? '') &&
    (e.n.includes(stadt) || /^(hauptbahnhof|hbf)$/i.test(e.n)));
  if (!hbf) return ganz;
  const dort = punkte.filter(p => nahe(p, hbf.p, 1200));
  if (!dort.length) return ganz;
  const am = zentrum(dort);
  return am[2] >= ganz[2] / 2 ? am : ganz;
}
const median = (punkte, i) => punkte.map(p => p[i]).sort((a, b) => a - b)[punkte.length >> 1];
const haeufigste = werte => [...werte.reduce((m, w) => m.set(w, (m.get(w) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

// Läden, Essen, Banken: daran erkennt man ein Zentrum (Parkplätze, Schulen, Säulen nicht)
const LEBEN = ['restaurant', 'cafe', 'fastfood', 'doener', 'pizza', 'bar', 'bank', 'geldautomat', 'apotheke', 'baeckerei', 'kleidung', 'friseur', 'eis', 'kiosk', 'drogerie'];
const belebt = e => !e.k || [e.k].flat().some(k => LEBEN.includes(k));

export function ortsnamen(eintraege, region = [51.0, 6.4, 51.95, 8.1]) {
  const [sued, west, nord, ost] = region;
  const gruppen = new Map(), plz = new Map();
  const dazu = (m, k, e) => (m.get(k) || m.set(k, []).get(k)).push(e);
  for (const e of eintraege) {
    if (e.o) dazu(gruppen, e.o + '\n', e);
    if (e.o && e.t && e.t !== e.o) dazu(gruppen, e.o + '\n' + e.t, e);
    if (/^\d{5}$/.test(e.z ?? '')) dazu(plz, e.z, e);
  }
  const orte = [];
  for (const [k, liste] of gruppen) {
    const [stadt, teil] = k.split('\n');
    if (liste.length < (teil ? 5 : 20)) continue;
    // abgeschnittene Städte (z. B. Köln am Südrand) hätten ihre Mitte an der Grenze: lieber weglassen
    if (!teil && liste.some(({ p: [x, y] }) => x < west + RAND || x > ost - RAND || y < sued + RAND || y > nord - RAND)) continue;
    const leben = liste.filter(belebt);
    const punkte = (leben.length >= 5 ? leben : liste).map(e => e.p);
    const [x, y] = teil ? zentrum(punkte) : stadtmitte(stadt, liste, punkte);
    orte.push([teil || stadt, rund(x), rund(y), teil ? stadt : null, liste.length]);
  }
  orte.sort((a, b) => b[4] - a[4]);
  const gebiete = {};
  for (const [z, liste] of [...plz].sort()) {
    if (liste.length < 3) continue; // meist ein Tippfehler in den Daten
    const punkte = liste.map(e => e.p);
    gebiete[z] = [rund(median(punkte, 0)), rund(median(punkte, 1)), haeufigste(liste.map(e => e.o).filter(Boolean))];
  }
  return { orte, plz: gebiete };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const stand = JSON.parse(await readFile(new URL('stand.json', DATEN), 'utf8'));
  const alle = [];
  for (const f of await readdir(new URL('orte/', DATEN))) {
    const j = JSON.parse(await readFile(new URL('orte/' + f, DATEN), 'utf8'));
    alle.push(...(Array.isArray(j) ? j : j.orte));
  }
  const t = ortsnamen(alle, stand.region);
  const text = JSON.stringify({ osmStand: stand.osmStand, ...t });
  await writeFile(new URL('ortsnamen.json', DATEN), text + '\n');
  console.log(`${t.orte.filter(o => !o[3]).length} Städte, ${t.orte.filter(o => o[3]).length} Stadtteile, ${Object.keys(t.plz).length} PLZ, ${Math.round(text.length / 1024)} KB`);
}
