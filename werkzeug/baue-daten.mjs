// Datenbau: aus OSM-Auszügen (PBF) die Dateien unter docs/daten/ bauen.
//   node werkzeug/baue-daten.mjs                    alle *.osm.pbf aus werkzeug/ablage/osm
//   node werkzeug/baue-daten.mjs a.osm.pbf --ziel <ordner>
// Drei Durchgänge: Relationen, Wege, Knoten. Was gebraucht wird, sagen die Module auswahl-*.mjs.
// Gleiche Eingabe ergibt gleiche Ausgabe.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { openSync, closeSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { blockliste, kopfdaten, liesBlock, leseBlock } from './pbf.mjs';
import * as orte from './auswahl-orte.mjs';
import * as messstellen from './auswahl-messstellen.mjs';
import * as strassen from './auswahl-strassen.mjs';

export const REGION = [51.0, 6.4, 51.95, 8.1]; // [süd, west, nord, ost]
export const QUELLE = 'OpenStreetMap-Mitwirkende, Auszüge von Geofabrik (download.geofabrik.de)';
export const LIZENZ = 'Open Database License (ODbL) 1.0, © OpenStreetMap-Mitwirkende, https://www.openstreetmap.org/copyright';
const MODULE = [orte, messstellen, strassen];
const FEHLT = 0x7fffffff;
// Kfz-Straßen, deren Name (ersatzweise Nummer) eine Messstelle ohne eigene Angabe bekommen kann
const KFZ = /^((motorway|trunk|primary|secondary|tertiary)(_link)?|unclassified|residential|living_street|service|road)$/;
const strassenName = t => KFZ.test(t.highway ?? '') ? (t.name || t.ref?.replaceAll(';', ', ') || null) : null;

const auswahl = (typ, tags) => MODULE.reduce((m, x, i) => x.passt(typ, tags) ? m | 1 << i : m, 0);
const istGrenze = t => t.boundary === 'administrative' && ['6', '8', '9', '10'].includes(t.admin_level) && !!(t['name:de'] || t.name);
const istPlz = t => t.boundary === 'postal_code' && /^\d{5}$/.test(t.postal_code ?? '');

function suche(ids, id) { // Stelle in sortierter Liste oder -1
  let a = 0, b = ids.length - 1;
  while (a <= b) {
    const m = (a + b) >> 1;
    if (ids[m] < id) a = m + 1; else if (ids[m] > id) b = m - 1; else return m;
  }
  return -1;
}

// ---------- Arbeiter ----------
if (!isMainThread && workerData?.rolle === 'datenbau') {
  const { durchgang, gebraucht } = workerData;
  const ids = gebraucht ? new Float64Array(gebraucht) : null;
  const offen = new Map();
  parentPort.on('message', ({ nr, datei, block }) => {
    let fd = offen.get(datei);
    if (fd === undefined) offen.set(datei, fd = openSync(datei, 'r'));
    const aus = [], stellen = [], lons = [], lats = [];
    const wer = durchgang === 'r' ? {
      relation(id, tags, mitglieder) {
        const wahl = auswahl('r', tags), grenze = istGrenze(tags) || istPlz(tags);
        if (wahl || grenze) aus.push({ id, tags, mitglieder, wahl, grenze });
      },
    } : durchgang === 'w' ? {
      weg(id, tags, refs) {
        const wahl = auswahl('w', tags), grenze = refs[0] === refs.at(-1) && (istGrenze(tags) || istPlz(tags));
        const strasse = strassenName(tags);
        if (wahl || grenze || strasse || suche(ids, id) >= 0) aus.push({ id, tags: wahl || grenze ? tags : null, refs: Float64Array.from(refs), wahl, grenze, strasse });
      },
    } : {
      knoten(id, tags, lon, lat) {
        const i = suche(ids, id);
        if (i >= 0) { stellen.push(i); lons.push(lon); lats.push(lat); }
        const wahl = tags ? auswahl('n', tags) : 0;
        if (wahl) aus.push({ id, tags, lon, lat, wahl });
      },
    };
    const arten = leseBlock(liesBlock(fd, block), wer);
    const koordinaten = [Uint32Array.from(stellen), Int32Array.from(lons), Int32Array.from(lats)];
    parentPort.postMessage({ nr, arten, aus, koordinaten }, koordinaten.map(a => a.buffer));
  });
  parentPort.on('close', () => offen.forEach(closeSync));
}

// Alle Aufträge auf die Arbeiter verteilen; Ergebnisse in Auftragsreihenfolge an nimm() geben
function durchgang(art, auftraege, anzahl, gebraucht, nimm) {
  return new Promise((fertig, fehler) => {
    const arbeiter = [], warten = new Map();
    let naechster = 0, dran = 0;
    const ende = e => { arbeiter.forEach(a => a.terminate()); e ? fehler(e) : fertig(); };
    if (!auftraege.length) return fertig();
    for (let k = 0; k < Math.min(anzahl, auftraege.length); k++) {
      const a = new Worker(new URL(import.meta.url), { workerData: { rolle: 'datenbau', durchgang: art, gebraucht } });
      arbeiter.push(a);
      const gib = () => { if (naechster < auftraege.length) { const nr = naechster++; a.postMessage({ nr, datei: auftraege[nr].datei, block: auftraege[nr].block }); } };
      a.on('error', ende);
      a.on('message', m => {
        warten.set(m.nr, m);
        try {
          while (warten.has(dran)) { nimm(warten.get(dran), auftraege[dran]); warten.delete(dran); dran++; }
        } catch (e) { return ende(e); }
        if (dran === auftraege.length) ende(); else gib();
      });
      gib();
    }
  });
}

// sortierte Liste ohne Doppelte in geteiltem Speicher
function sortiert(listen) {
  let n = 0;
  for (const l of listen) n += l.length;
  const alle = new Float64Array(n);
  let i = 0;
  for (const l of listen) { alle.set(l, i); i += l.length; }
  alle.sort();
  let m = 0;
  for (let k = 0; k < n; k++) if (!m || alle[k] !== alle[m - 1]) alle[m++] = alle[k];
  const geteilt = new Float64Array(new SharedArrayBuffer(m * 8));
  geteilt.set(alle.subarray(0, m));
  return geteilt;
}

// ---------- Geometrie ----------
// Wege (Knotenlisten) zu geschlossenen Ringen verbinden; offene Reste fallen weg
export function ringe(stuecke) {
  const rest = stuecke.filter(s => s.length > 1).map(s => [...s]), aus = [];
  const enden = new Map();
  const merke = (k, s) => { let l = enden.get(k); if (!l) enden.set(k, l = []); l.push(s); };
  for (const s of rest) { merke(s[0], s); merke(s.at(-1), s); }
  const benutzt = new Set();
  for (const s of rest) {
    if (benutzt.has(s)) continue;
    benutzt.add(s);
    const ring = [...s];
    while (ring[0] !== ring.at(-1)) {
      const t = enden.get(ring.at(-1))?.find(x => !benutzt.has(x));
      if (!t) break;
      benutzt.add(t);
      const dazu = t[0] === ring.at(-1) ? t : [...t].reverse();
      for (let i = 1; i < dazu.length; i++) ring.push(dazu[i]);
    }
    if (ring[0] === ring.at(-1) && ring.length > 3) aus.push(ring);
  }
  return aus;
}

function flaeche(linie) { // [Flächenmaß, Schwerpunkt]
  const [x0, y0] = linie[0];
  let a = 0, x = 0, y = 0;
  for (let i = 1; i < linie.length; i++) {
    const px = linie[i - 1][0] - x0, py = linie[i - 1][1] - y0, qx = linie[i][0] - x0, qy = linie[i][1] - y0, k = px * qy - qx * py;
    a += k; x += (px + qx) * k; y += (py + qy) * k;
  }
  return [Math.abs(a), a ? [x0 + x / (3 * a), y0 + y / (3 * a)] : linie[0]];
}

// Mitte eines Wegs: Schwerpunkt der Fläche, sonst die halbe Länge
export function mitte(linie) {
  if (!linie.length) return null;
  if (linie.length > 3 && linie[0][0] === linie.at(-1)[0] && linie[0][1] === linie.at(-1)[1]) return flaeche(linie)[1];
  const lang = linie.slice(1).map((p, i) => Math.hypot((p[0] - linie[i][0]) * .63, p[1] - linie[i][1]));
  let rest = lang.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < lang.length; i++) {
    if (rest <= lang[i] && lang[i]) {
      const t = rest / lang[i];
      return [linie[i][0] + t * (linie[i + 1][0] - linie[i][0]), linie[i][1] + t * (linie[i + 1][1] - linie[i][1])];
    }
    rest -= lang[i];
  }
  return linie[0];
}

// Flächen nach Punkt abfragen. Fläche = { wert, rang, linien: [[Punkt]] } mit geschlossenem Rand (Löcher inklusive)
export function baueFlaechen(flaechen) {
  const ZEILE = .002, ZELLE = .05, gitter = new Map();
  for (const f of flaechen) {
    let w = Infinity, s = Infinity, o = -Infinity, n = -Infinity;
    f.zeilen = new Map();
    for (const l of f.linien) for (let i = 1; i < l.length; i++) {
      const [ax, ay] = l[i - 1], [bx, by] = l[i];
      w = Math.min(w, ax, bx); o = Math.max(o, ax, bx); s = Math.min(s, ay, by); n = Math.max(n, ay, by);
      for (let z = Math.floor(Math.min(ay, by) / ZEILE); z <= Math.floor(Math.max(ay, by) / ZEILE); z++) {
        let kanten = f.zeilen.get(z);
        if (!kanten) f.zeilen.set(z, kanten = []);
        kanten.push(ax, ay, bx, by);
      }
    }
    f.kasten = [w, s, o, n];
    f.groesse = (o - w) * (n - s);
    for (let x = Math.floor(w / ZELLE); x <= Math.floor(o / ZELLE); x++) for (let y = Math.floor(s / ZELLE); y <= Math.floor(n / ZELLE); y++) {
      let l = gitter.get(x + ':' + y);
      if (!l) gitter.set(x + ':' + y, l = []);
      l.push(f);
    }
  }
  return ([x, y]) => {
    const aus = [];
    for (const f of gitter.get(Math.floor(x / ZELLE) + ':' + Math.floor(y / ZELLE)) ?? []) {
      const [w, s, o, n] = f.kasten;
      if (x < w || x > o || y < s || y > n) continue;
      const k = f.zeilen.get(Math.floor(y / ZEILE)) ?? [];
      let innen = false;
      for (let i = 0; i < k.length; i += 4) {
        const ax = k[i], ay = k[i + 1], bx = k[i + 2], by = k[i + 3];
        if ((ay > y) !== (by > y) && x < ax + (y - ay) / (by - ay) * (bx - ax)) innen = !innen;
      }
      if (innen) aus.push(f);
    }
    return aus.sort((a, b) => a.groesse - b.groesse);
  };
}

// ---------- Straßenname zu einem Punkt ----------
const NAH = 25, GLEICH = 8, ACHSE = 35; // m, m, Grad

// stellen = [{ p, grad? }] (grad = Richtung der Messung), wege = [{ name, linie }]
// -> je Stelle der Name, "A / B" an Kreuzungen ohne brauchbare Richtung, sonst null
export function naechsteStrassen(stellen, wege) {
  const ZELLE = .005, gitter = new Map(), funde = stellen.map(() => []);
  stellen.forEach((s, i) => {
    const k = Math.floor(s.p[0] / ZELLE) + ':' + Math.floor(s.p[1] / ZELLE);
    (gitter.get(k) ?? gitter.set(k, []).get(k)).push(i);
  });
  const RX = .0005, RY = .0003; // gut 25 m
  for (const { name, linie } of wege) for (let i = 1; i < linie.length; i++) {
    const a = linie[i - 1], b = linie[i];
    for (let x = Math.floor((Math.min(a[0], b[0]) - RX) / ZELLE); x <= Math.floor((Math.max(a[0], b[0]) + RX) / ZELLE); x++)
      for (let y = Math.floor((Math.min(a[1], b[1]) - RY) / ZELLE); y <= Math.floor((Math.max(a[1], b[1]) + RY) / ZELLE); y++)
        for (const nr of gitter.get(x + ':' + y) ?? []) {
          const p = stellen[nr].p, kx = Math.cos(p[1] * Math.PI / 180) * 111320;
          const ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * 111320, dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * 111320;
          const l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
          const d = Math.hypot(ax + t * dx, ay + t * dy);
          if (d <= NAH) funde[nr].push({ name, d, achse: Math.atan2(dx, dy) * 180 / Math.PI });
        }
  }
  return funde.map((liste, nr) => {
    const grad = stellen[nr].grad;
    if (grad != null) { // Straßen quer zur Messrichtung scheiden aus, egal in welchem Sinn sie gezeichnet sind
      const passend = liste.filter(f => { const w = ((f.achse - grad) % 180 + 180) % 180; return Math.min(w, 180 - w) <= ACHSE; });
      if (passend.length) liste = passend;
    }
    const je = new Map();
    for (const f of liste) if (!(je.get(f.name) <= f.d)) je.set(f.name, f.d);
    const namen = [...je].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
    return namen.length ? namen.filter(n => n[1] <= namen[0][1] + GLEICH).slice(0, 2).map(n => n[0]).join(' / ') : null;
  });
}

// ---------- Kacheln ----------
export const kachelVon = ([lon, lat]) => `${Math.floor(lon / .3)}_${Math.floor(lat / .2)}`;
const inRegion = ([x, y], [s, w, n, o]) => x >= w && x <= o && y >= s && y <= n;

// Kacheln, die eine Linie innerhalb der Region berührt
export function kachelnVon(linie, region = REGION) {
  const [s, w, n, o] = region, aus = new Set();
  for (let i = linie.length > 1 ? 1 : 0; i < linie.length; i++) {
    const a = linie[i ? i - 1 : 0], b = linie[i];
    const x0 = Math.max(w, Math.min(a[0], b[0])), x1 = Math.min(o, Math.max(a[0], b[0]));
    const y0 = Math.max(s, Math.min(a[1], b[1])), y1 = Math.min(n, Math.max(a[1], b[1]));
    if (x0 > x1 || y0 > y1) continue;
    for (let x = Math.floor(x0 / .3); x <= Math.floor(x1 / .3); x++) for (let y = Math.floor(y0 / .2); y <= Math.floor(y1 / .2); y++) aus.add(`${x}_${y}`);
  }
  return [...aus];
}

const reihenfolge = (a, b) => a.typ < b.typ ? -1 : a.typ > b.typ ? 1 : a.id - b.id;

// ---------- Bau ----------
export async function baue({ dateien, ziel, region = REGION, arbeiter = Math.max(1, Math.min(8, availableParallelism() >> 1)), melde = () => {} }) {
  dateien = [...dateien].sort();
  const staende = dateien.map(d => kopfdaten(d).stand);
  if (staende.includes(null)) throw new Error('Dateikopf ohne OSM-Stand');
  const auftraege = dateien.flatMap(datei => blockliste(datei).filter(b => b.art === 'OSMData').map(block => ({ datei, block, arten: 7 })));

  // 1. Relationen
  const relationen = new Map();
  await durchgang('r', auftraege, arbeiter, null, (m, a) => {
    a.arten = m.arten;
    for (const r of m.aus) if (!relationen.has(r.id)) relationen.set(r.id, r);
  });
  melde(`Relationen: ${relationen.size}`);

  // 2. Wege
  const wegIds = sortiert([...relationen.values()].map(r => r.mitglieder.filter(m => m.typ === 'w').map(m => m.id)));
  const wege = new Map();
  await durchgang('w', auftraege.filter(a => a.arten & 2), arbeiter, wegIds.buffer, m => {
    for (const w of m.aus) if (!wege.has(w.id)) wege.set(w.id, w);
  });
  melde(`Wege: ${wege.size}`);

  // 3. Knoten
  const listen = [...wege.values()].map(w => w.refs);
  for (const r of relationen.values()) listen.push(r.mitglieder.filter(m => m.typ === 'n').map(m => m.id));
  const knotenIds = sortiert(listen);
  const lons = new Int32Array(knotenIds.length).fill(FEHLT), lats = new Int32Array(knotenIds.length).fill(FEHLT);
  const knoten = new Map();
  await durchgang('n', auftraege.filter(a => a.arten & 1), arbeiter, knotenIds.buffer, m => {
    const [stellen, x, y] = m.koordinaten;
    for (let i = 0; i < stellen.length; i++) { lons[stellen[i]] = x[i]; lats[stellen[i]] = y[i]; }
    for (const k of m.aus) if (!knoten.has(k.id)) knoten.set(k.id, k);
  });
  melde(`Knoten: ${knotenIds.length} gebraucht, ${knoten.size} ausgewählt`);

  // Geometrie
  const punktVon = id => { const i = suche(knotenIds, id); return i < 0 || lons[i] === FEHLT ? null : [lons[i] / 1e7, lats[i] / 1e7]; };
  const linieVon = refs => { const l = []; for (const id of refs) { const p = punktVon(id); if (p) l.push(p); } return l; };

  // Verwaltungs- und Postleitzahlgrenzen. Unvollständige Ränder werden nicht benutzt.
  const grenzen = [], plz = [];
  let grenzenOffen = 0, plzOffen = 0;
  const nimmGrenze = (tags, stuecke) => {
    const enden = new Map();
    let ganz = stuecke.length > 0 && stuecke.every(Boolean);
    if (ganz) for (const s of stuecke) for (const k of [s[0], s.at(-1)]) enden.set(k, (enden.get(k) || 0) + 1);
    ganz &&= [...enden.values()].every(n => n % 2 === 0);
    const linien = ganz ? stuecke.map(linieVon) : null;
    ganz &&= linien.every((l, i) => l.length === stuecke[i].length);
    if (!ganz) { istPlz(tags) ? plzOffen++ : grenzenOffen++; return; }
    if (istPlz(tags)) plz.push({ wert: tags.postal_code, linien });
    else grenzen.push({ wert: tags['name:de'] || tags.name, rang: +tags.admin_level, linien });
  };
  for (const r of [...relationen.values()].sort((a, b) => a.id - b.id)) {
    if (r.grenze) nimmGrenze(r.tags, r.mitglieder.filter(m => m.typ === 'w' && !['subarea', 'label', 'admin_centre'].includes(m.rolle)).map(m => wege.get(m.id)?.refs));
  }
  for (const w of [...wege.values()].sort((a, b) => a.id - b.id)) if (w.grenze) nimmGrenze(w.tags, [w.refs]);
  const inGrenzen = baueFlaechen(grenzen), inPlz = baueFlaechen(plz);
  const ortVon = p => {
    const g = inGrenzen(p), ebene = n => g.find(f => f.rang === n)?.wert ?? null;
    return { stadt: ebene(8) ?? ebene(6), stadtteil: ebene(10) ?? ebene(9) };
  };
  melde(`Grenzen: ${grenzen.length} Verwaltung (${grenzenOffen} unvollständig), ${plz.length} PLZ (${plzOffen} unvollständig)`);

  // Auswählen und wandeln
  const elemente = [];
  for (const k of knoten.values()) elemente.push({ typ: 'n', id: k.id, tags: k.tags, wahl: k.wahl });
  for (const w of wege.values()) if (w.wahl) elemente.push({ typ: 'w', id: w.id, tags: w.tags, wahl: w.wahl, refs: w.refs });
  for (const r of relationen.values()) if (r.wahl) elemente.push({ typ: 'r', id: r.id, tags: r.tags, wahl: r.wahl, mitglieder: r.mitglieder });
  elemente.sort(reihenfolge);

  const ergebnisse = MODULE.map(x => x.kacheln ? new Map() : []);
  const statistik = { plzAusGrenze: 0, plzVorhanden: 0, plzGleich: 0, plzVergleich: 0, ohnePlz: 0, grenzen: grenzen.length, grenzenOffen, plz: plz.length, plzOffen };
  const [s, w, n, o] = region;
  const ohneStrasse = [];
  for (const e of elemente) {
    let punkt = null, linie, mitglieder;
    if (e.typ === 'n') { const k = knoten.get(e.id); punkt = [k.lon / 1e7, k.lat / 1e7]; }
    else if (e.typ === 'w') { linie = linieVon(e.refs); punkt = mitte(linie); }
    else {
      mitglieder = e.mitglieder.map(m => {
        if (m.typ === 'n') return { ...m, punkt: punktVon(m.id) };
        const refs = m.typ === 'w' ? wege.get(m.id)?.refs : null, l = refs ? linieVon(refs) : null;
        return { ...m, punkt: l ? mitte(l) : null, linie: l };
      });
      const aussen = ringe(e.mitglieder.filter(m => m.typ === 'w' && m.rolle !== 'inner').map(m => [...wege.get(m.id)?.refs ?? []]))
        .map(r => linieVon(r)).filter(l => l.length > 3).map(flaeche).sort((a, b) => b[0] - a[0]);
      if (['multipolygon', 'boundary'].includes(e.tags.type) && aussen.length) punkt = aussen[0][1];
      else {
        const alle = mitglieder.flatMap(m => m.linie ?? (m.punkt ? [m.punkt] : []));
        if (alle.length) {
          let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
          for (const [x, y] of alle) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
          punkt = [(a + c) / 2, (b + d) / 2];
        }
      }
    }
    if (!punkt) continue;
    // Linien zählen, wenn sie die Region berühren, alles andere nach der Mitte
    const punktDa = inRegion(punkt, region);
    const beruehrt = linie ? kachelnVon(linie, region) : [];
    if (!punktDa && !beruehrt.length) continue;
    let ort = null;
    for (let i = 0; i < MODULE.length; i++) {
      if (!(e.wahl & 1 << i)) continue;
      const modul = MODULE[i];
      if (!punktDa && modul !== strassen) continue;
      ort ??= ortVon(punkt);
      const aus = modul.wandle({ typ: e.typ, id: e.id, tags: e.tags, punkt, linie, mitglieder, ort });
      if (!aus) continue;
      if (modul === orte) {
        const gebiet = inPlz(punkt)[0]?.wert;
        if (aus.z) { statistik.plzVorhanden++; if (gebiet) { statistik.plzVergleich++; if (gebiet === aus.z) statistik.plzGleich++; } }
        else if (gebiet) { aus.z = gebiet; statistik.plzAusGrenze++; }
        else statistik.ohnePlz++;
      }
      if (modul === messstellen && !aus.s && aus.p) {
        ohneStrasse.push({ i, nr: ergebnisse[i].length, p: aus.p, grad: aus.r ?? aus.b, args: { typ: e.typ, id: e.id, tags: e.tags, punkt, linie, mitglieder, ort } });
      }
      if (!modul.kacheln) { ergebnisse[i].push(aus); continue; }
      // Punkt-Einträge (p) stehen in genau einer Kachel, Linien (l) in jeder berührten
      for (const name of aus.l ? beruehrt : [kachelVon(punkt)]) {
        let l = ergebnisse[i].get(name);
        if (!l) ergebnisse[i].set(name, l = []);
        l.push(aus);
      }
    }
  }

  // Messstellen ohne eigene Straßenangabe: aus der Lage ableiten
  const benannt = [...wege.values()].filter(x => x.strasse).sort((a, b) => a.id - b.id);
  const namen = naechsteStrassen(ohneStrasse, (function* () { for (const x of benannt) yield { name: x.strasse, linie: linieVon(x.refs) }; })());
  ohneStrasse.forEach((x, k) => {
    if (namen[k]) ergebnisse[x.i][x.nr] = messstellen.wandle({ ...x.args, ort: { ...x.args.ort, strasse: namen[k] } });
  });
  statistik.strasseAbgeleitet = namen.filter(Boolean).length;
  statistik.strasseUnbekannt = namen.length - statistik.strasseAbgeleitet;

  // Schreiben
  const inhalt = liste => '[\n' + liste.map(x => JSON.stringify(x)).join(',\n') + '\n]\n';
  const dateienAus = new Map(), kacheln = {};
  MODULE.forEach((modul, i) => {
    if (!modul.kacheln) return dateienAus.set(`${modul.name}.json`, inhalt(ergebnisse[i]));
    kacheln[modul.name] = [...ergebnisse[i].keys()].sort();
    for (const name of kacheln[modul.name]) dateienAus.set(`${modul.name}/${name}.json`, inhalt(ergebnisse[i].get(name)));
  });
  const summe = createHash('sha256');
  for (const [name, text] of dateienAus) summe.update(name).update(text);
  const pruefsumme = summe.digest('hex').slice(0, 16);
  const alt = await readFile(join(ziel, 'stand.json'), 'utf8').then(JSON.parse, () => null);
  const stand = {
    osmStand: new Date(Math.min(...staende)).toISOString(),
    gebaut: alt?.pruefsumme === pruefsumme ? alt.gebaut : new Date().toISOString().slice(0, 10),
    region: [s, w, n, o], quelle: QUELLE, lizenz: LIZENZ, pruefsumme, kacheln,
  };

  await mkdir(ziel, { recursive: true });
  for (const modul of MODULE.filter(x => x.kacheln)) {
    const ordner = join(ziel, modul.name);
    await mkdir(ordner, { recursive: true });
    for (const f of await readdir(ordner)) { // veraltete Kacheln entfernen
      if (/^-?\d+_-?\d+\.json$/.test(f) && !dateienAus.has(`${modul.name}/${f}`)) await rm(join(ordner, f));
    }
  }
  const groessen = [];
  for (const [name, text] of dateienAus) {
    await writeFile(join(ziel, name), text);
    groessen.push({ name, roh: Buffer.byteLength(text), gzip: gzipSync(text).length });
  }
  await writeFile(join(ziel, 'stand.json'), JSON.stringify(stand, null, 1) + '\n');
  return { stand, groessen, statistik };
}

if (isMainThread && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const wurzel = fileURLToPath(new URL('..', import.meta.url));
  const args = process.argv.slice(2);
  const z = args.indexOf('--ziel');
  const ziel = z >= 0 ? args.splice(z, 2)[1] : join(wurzel, 'docs', 'daten');
  const ablage = join(wurzel, 'werkzeug', 'ablage', 'osm');
  const dateien = args.length ? args : (await readdir(ablage)).filter(f => f.endsWith('.osm.pbf')).map(f => join(ablage, f));
  if (!dateien.length) { console.error('Keine .osm.pbf-Dateien gefunden'); process.exit(2); }
  // vorhandene Prüfsummen müssen stimmen
  for (const d of dateien) {
    const soll = await readFile(d + '.md5', 'utf8').then(t => t.trim().split(/\s+/)[0], () => null);
    if (soll == null) { console.log(`Ohne Prüfsumme: ${d}`); continue; }
    const h = createHash('md5');
    const { createReadStream } = await import('node:fs');
    for await (const teil of createReadStream(d)) h.update(teil);
    if (h.digest('hex') !== soll) { console.error(`Prüfsumme stimmt nicht: ${d}`); process.exit(1); }
  }
  const start = Date.now();
  const { stand, groessen, statistik } = await baue({ dateien, ziel, melde: t => console.log(`${((Date.now() - start) / 1000).toFixed(0)} s  ${t}`) });
  const kb = n => (n / 1024).toFixed(0) + ' KB';
  console.log(`OSM-Stand ${stand.osmStand}`);
  for (const g of groessen) console.log(`${g.name.padEnd(28)} ${kb(g.roh).padStart(10)} ${kb(g.gzip).padStart(9)} gzip`);
  console.log(`gesamt ${kb(groessen.reduce((a, g) => a + g.roh, 0))} roh, ${kb(groessen.reduce((a, g) => a + g.gzip, 0))} gzip`);
  console.log(JSON.stringify(statistik));
  console.log(`Spitzenspeicher ${(process.resourceUsage().maxRSS / 1024).toFixed(0)} MB, ${((Date.now() - start) / 1000).toFixed(0)} s`);
}
