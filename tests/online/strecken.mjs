// Echte Teststrecken. Braucht Internet, fragt höchstens einmal pro Sekunde: node tests/online/strecken.mjs [Nummer ...]
// Schreibt tests/online/ergebnis.json (nur Messwerte, keine Kartendaten). Nur öffentliche Orte.
import fs from 'node:fs';
import * as D from '../../docs/dienste.js';
import { baueStrecke } from '../../docs/strecke.js';

const hier = n => new URL(n, import.meta.url);
const netz = fetch; // fetch kann in Node keine Dateien lesen, im Browser schon
globalThis.fetch = (u, w) => String(u).startsWith('file:') ? Promise.resolve(new Response(fs.readFileSync(new URL(u)))) : netz(u, w);
const warte = ms => new Promise(r => setTimeout(r, ms));

const STRECKEN = [
  ['Lünen Hauptbahnhof', 'Schwerte Bahnhof', 'neben der B236'],
  ['Essen Hauptbahnhof', 'Düsseldorf Hauptbahnhof', 'A52, B1, B7'],
  ['Dortmund Hauptbahnhof', 'Hagen Hauptbahnhof', 'B54, A45'],
  ['Bochum Hauptbahnhof', 'Dortmund Hauptbahnhof', 'A40, B1'],
  ['Castrop-Rauxel Hauptbahnhof', 'Recklinghausen Hauptbahnhof', 'B235, A2'],
  ['Castrop-Rauxel Hauptbahnhof', 'Ruhr Park Bochum', 'Ziel neben A40 und A43'],
  ['Herne Bahnhof', 'Essen Hauptbahnhof', 'A42, A40'],
  ['Witten Hauptbahnhof', 'Technische Universität Dortmund', 'A44, A45, B1'],
  ['Ruhr-Universität Bochum', 'Witten Hauptbahnhof', 'A43, A448'],
  ['Recklinghausen Hauptbahnhof', 'Haltern am See Bahnhof', 'A43, B51'],
  ['Essen Hauptbahnhof', 'Bottrop Hauptbahnhof', 'B224, A42'],
  ['Westfalenpark Dortmund', 'Dortmund Airport', 'B1, B236, B54'],
  ['Dortmund-Hörde Bahnhof', 'Galopprennbahn Dortmund', 'B236-Tunnel, B1'],
  ['Zeche Zollverein Essen', 'Messe Essen', 'A40, B224, A52'],
  ['Veltins-Arena Gelsenkirchen', 'ZOOM Erlebniswelt Gelsenkirchen', 'A2, A42, B226, B227'],
];

const orteDatei = hier('orte.json');
const orte = fs.existsSync(orteDatei) ? JSON.parse(fs.readFileSync(orteDatei)) : {};
async function ort(name) {
  if (!orte[name]) {
    const t = (await D.suche(name, [7.3, 51.5]))[0];
    orte[name] = { punkt: t.punkt, gefunden: [t.name, t.ort].join(', ') };
    fs.writeFileSync(orteDatei, JSON.stringify(orte, null, 1));
  }
  return orte[name].punkt;
}

// Vergleich: normales Auto-Profil mit „Autobahn vermeiden“
async function vergleich(a, b) {
  for (let i = 0; i < 4; i++) {
    await warte(1500 * (i + 1));
    try {
      const t = await (await netz(`https://brouter.de/brouter?lonlats=${a}|${b}&profile=car-vario&alternativeidx=0&format=geojson&timode=2&profile:avoid_motorways=1&profile:processUnusedTags=1`, { signal: AbortSignal.timeout(20000) })).text();
      if (t.startsWith('{')) return baueStrecke(JSON.parse(t), 130);
    } catch { /* noch einmal */ }
  }
  return null;
}
const meter = (s, grund) => Math.round(s.pruefung.stellen.filter(x => x.grund === grund).reduce((n, x) => n + x.bis - x.von, 0));
const kurz = s => ({ art: s.art, km: +(s.laenge / 1000).toFixed(1), min: Math.round(s.dauer / 60), stufe: s.pruefung.stufe,
  stellen: s.pruefung.stellen.map(x => ({ von: Math.round(x.von), bis: Math.round(x.bis), grund: x.grund, merkmale: s.abschnitte.filter(a => a.bis > x.von && a.von < x.bis).map(a => ['highway', 'ref', 'maxspeed', 'motorroad', 'oneway', 'lanes', 'surface', 'motor_vehicle', 'access'].filter(k => a.merkmale[k]).map(k => k + '=' + a.merkmale[k]).join(' ')).slice(0, 2) })),
  besonderheiten: s.besonderheiten, trunk: Math.round(s.abschnitte.filter(a => /^trunk/.test(a.merkmale.highway)).reduce((n, a) => n + a.bis - a.von, 0)) });

const ausDatei = hier('ergebnis.json');
const erg = fs.existsSync(ausDatei) ? JSON.parse(fs.readFileSync(ausDatei)) : {};
const nur = process.argv.slice(2).map(Number);
for (const [i, [von, nach, neben]] of STRECKEN.entries()) {
  if (nur.length && !nur.includes(i + 1)) continue;
  const a = await ort(von), b = await ort(nach), e = { von, nach, neben, gemessen: new Date().toISOString().slice(0, 16) + ' UTC' };
  const t0 = Date.now();
  try { e.routen = (await D.berechneAlternativen(a, b, 45)).map(kurz); } catch (f) { e.fehler = `${f.art}: ${f.message} ${f.antwort || ''}`; }
  e.sekunden = Math.round((Date.now() - t0) / 1000);
  const v = await vergleich(a, b);
  if (v) e.vergleich = { km: +(v.laenge / 1000).toFixed(1), min: Math.round(v.dauer / 60), kraftfahrstrasse: meter(v, 'Kraftfahrstraße'), autobahn: meter(v, 'Autobahn'),
    unsicher: v.pruefung.stellen.filter(x => x.stufe === 'unsicher').map(x => `${Math.round(x.bis - x.von)} m ${x.grund}`), sonst: v.pruefung.gruende.filter(g => !/^(Kraftfahrstraße|Autobahn)$/.test(g)) };
  erg[i + 1] = e; fs.writeFileSync(ausDatei, JSON.stringify(erg, null, 1));
  console.log(i + 1, von, '→', nach, JSON.stringify(e.vergleich), e.fehler || '', e.sekunden + 's');
  for (const r of e.routen || []) console.log('  ', r.art, r.km, 'km', r.min, 'min', r.stufe, 'trunk', r.trunk, r.besonderheiten.join('; '), r.stellen.map(x => `\n      ${x.von}-${x.bis} ${x.grund} [${x.merkmale.join(' | ')}]`).join(''));
}

// Zusatz: Zwischenziel und persönliche Sperre an einer echten Route (nur beim vollen Lauf)
if (!nur.length) {
  const { projiziere, punktBei } = await import('../../docs/strecke.js');
  const a = await ort('Castrop-Rauxel Hauptbahnhof'), b = await ort('Recklinghausen Hauptbahnhof'), c = await ort('Herne Bahnhof');
  const ohne = await D.berechne(a, b, 45), punkt = punktBei(ohne, ohne.laenge / 2), gesperrt = [{ punkt, radius: 60 }];
  const mit = await D.berechne(a, b, 45, { gesperrt }), ueber = await D.berechne(a, b, 45, { zwischen: [c] });
  erg.zusatz = { gemessen: new Date().toISOString().slice(0, 16) + ' UTC', ohne: kurz(ohne), mitSperre: { ...kurz(mit), abstandZurSperre: Math.round(projiziere(mit, punkt).abstand) },
    zwischenziel: { ...kurz(ueber), beiMeter: Math.round(ueber.zwischen[0].meter), daneben: Math.round(projiziere(ueber, c).abstand), hinweis: ueber.hinweise.some(h => h.zwischen === 0) } };
  fs.writeFileSync(ausDatei, JSON.stringify(erg, null, 1));
  console.log(JSON.stringify(erg.zusatz));
}
