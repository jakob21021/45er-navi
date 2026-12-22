// Kleiner Leser für OSM-PBF, nur mit Node-Bordmitteln. Liest blockweise; die Blöcke sind unabhängig
// und können deshalb in worker_threads verarbeitet werden. Die Dateien sind fremde Daten: nur lesen.
import { openSync, readSync, closeSync, fstatSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const GROESSTER_BLOCK = 64 * 1024 * 1024;

// ---------- Protobuf ----------
function zahl(z) { // vorzeichenlose Varint, exakt bis 2^53
  const b = z.b;
  let x = 0, f = 1;
  for (;;) {
    const c = b[z.i++];
    x += (c & 127) * f;
    if (c < 128) return x;
    if (z.i >= z.n) throw new Error('PBF abgeschnitten');
    f *= 128;
  }
}
const zickzack = v => v % 2 ? -(v + 1) / 2 : v / 2;

// ruft f(nummer, wert) für jedes Feld; wert = Zahl (Varint) oder Buffer (Länge)
export function felder(b, f) {
  const z = { b, i: 0, n: b.length };
  while (z.i < z.n) {
    const k = zahl(z), nummer = Math.floor(k / 8), art = k % 8;
    if (art === 0) f(nummer, zahl(z));
    else if (art === 2) { const l = zahl(z); if (z.i + l > z.n) throw new Error('PBF abgeschnitten'); f(nummer, b.subarray(z.i, z.i + l)); z.i += l; }
    else if (art === 1) z.i += 8;
    else if (art === 5) z.i += 4;
    else throw new Error('PBF: unbekannte Feldart ' + art);
  }
}

// gepackte Zahlenfolge; delta = sint64 mit Differenzen (aufsummiert), sonst wie gelesen
function folge(b, delta) {
  const z = { b, i: 0, n: b.length }, aus = [];
  let s = 0;
  while (z.i < z.n) {
    const v = zahl(z);
    aus.push(delta ? (s += zickzack(v)) : v);
  }
  return aus;
}

// ---------- Datei ----------
// -> [{ art: 'OSMHeader'|'OSMData', ab, laenge }] ohne die Inhalte zu lesen
export function blockliste(pfad) {
  const fd = openSync(pfad, 'r');
  try {
    const ende = fstatSync(fd).size, aus = [], kopf = Buffer.alloc(4);
    const lies = (puffer, ab) => { if (readSync(fd, puffer, 0, puffer.length, ab) !== puffer.length) throw new Error('PBF abgeschnitten: ' + pfad); return puffer; };
    let ab = 0;
    while (ab < ende) {
      const n = lies(kopf, ab).readUInt32BE(0);
      if (n > 65536) throw new Error('PBF: Blockkopf zu groß');
      let art = '', laenge = 0;
      felder(lies(Buffer.alloc(n), ab + 4), (nr, w) => { if (nr === 1) art = w.toString(); else if (nr === 3) laenge = w; });
      ab += 4 + n;
      if (!laenge || laenge > GROESSTER_BLOCK || ab + laenge > ende) throw new Error('PBF: Blocklänge unplausibel');
      aus.push({ art, ab, laenge });
      ab += laenge;
    }
    return aus;
  } finally { closeSync(fd); }
}

export function liesBlock(fd, { ab, laenge }) {
  const roh = Buffer.allocUnsafe(laenge);
  if (readSync(fd, roh, 0, laenge, ab) !== laenge) throw new Error('PBF abgeschnitten');
  let aus = null;
  felder(roh, (nr, w) => {
    if (nr === 1) aus = w;
    else if (nr === 3) aus = inflateSync(w, { maxOutputLength: GROESSTER_BLOCK });
    else if (nr !== 2) throw new Error('PBF: Kompression nicht unterstützt');
  });
  return aus;
}

// Dateikopf -> { stand: ms | null }
export function kopfdaten(pfad) {
  const block = blockliste(pfad).find(b => b.art === 'OSMHeader');
  if (!block) throw new Error('PBF ohne Dateikopf: ' + pfad);
  const fd = openSync(pfad, 'r');
  try {
    let stand = null;
    felder(liesBlock(fd, block), (nr, w) => {
      if (nr === 4 && !['OsmSchema-V0.6', 'DenseNodes', 'Sort.Type_then_ID'].includes(w.toString())) throw new Error('PBF verlangt unbekannte Funktion ' + w);
      if (nr === 32) stand = w * 1000;
    });
    return { stand };
  } finally { closeSync(fd); }
}

// ---------- Datenblock ----------
const TYPEN = ['n', 'w', 'r'];

// wer = { knoten?(id, tags|null, lon, lat), weg?(id, tags, refs), relation?(id, tags, mitglieder) }
// Koordinaten in 1e-7 Grad. -> Bitmaske der im Block vorhandenen Arten (1 n, 2 w, 4 r)
export function leseBlock(daten, wer) {
  const gruppen = [];
  let texte = null, koernung = 100, latAb = 0, lonAb = 0, arten = 0;
  felder(daten, (nr, w) => {
    if (nr === 1) { texte = []; felder(w, (n, s) => { if (n === 1) texte.push(s); }); }
    else if (nr === 2) gruppen.push(w);
    else if (nr === 17) koernung = w;
    else if (nr === 19) latAb = w;
    else if (nr === 20) lonAb = w;
  });
  const gelesen = [];
  const text = i => gelesen[i] ??= texte[i].toString();
  const grad = (ab, v) => Math.round((ab + koernung * v) / 100);
  const merkmale = (k, v) => { const t = {}; for (let i = 0; i < k.length; i++) t[text(k[i])] = text(v[i]); return t; };
  const einzeln = w => { // Way und Relation
    const e = { id: 0, k: [], v: [], f8: null, f9: null, f10: null };
    felder(w, (nr, x) => {
      if (nr === 1) e.id = x;
      else if (nr === 2) e.k = folge(x);
      else if (nr === 3) e.v = folge(x);
      else if (nr === 8) e.f8 = x;
      else if (nr === 9) e.f9 = x;
      else if (nr === 10) e.f10 = x;
    });
    return e;
  };

  for (const gruppe of gruppen) felder(gruppe, (art, w) => {
    if (art === 1) {
      arten |= 1;
      if (!wer.knoten) return;
      let id = 0, lat = 0, lon = 0, k = [], v = [];
      felder(w, (nr, x) => {
        if (nr === 1) id = zickzack(x);
        else if (nr === 2) k = folge(x);
        else if (nr === 3) v = folge(x);
        else if (nr === 8) lat = zickzack(x);
        else if (nr === 9) lon = zickzack(x);
      });
      wer.knoten(id, k.length ? merkmale(k, v) : null, grad(lonAb, lon), grad(latAb, lat));
    } else if (art === 2) {
      arten |= 1;
      if (!wer.knoten) return;
      let ids = [], lats = [], lons = [], kv = [];
      felder(w, (nr, x) => {
        if (nr === 1) ids = folge(x, true);
        else if (nr === 8) lats = folge(x, true);
        else if (nr === 9) lons = folge(x, true);
        else if (nr === 10) kv = folge(x);
      });
      let j = 0;
      for (let i = 0; i < ids.length; i++) {
        let tags = null;
        while (j < kv.length && kv[j] !== 0) { (tags ??= {})[text(kv[j])] = text(kv[j + 1]); j += 2; }
        j++;
        wer.knoten(ids[i], tags, grad(lonAb, lons[i]), grad(latAb, lats[i]));
      }
    } else if (art === 3) {
      arten |= 2;
      if (!wer.weg) return;
      const e = einzeln(w);
      wer.weg(e.id, merkmale(e.k, e.v), e.f8 ? folge(e.f8, true) : []);
    } else if (art === 4) {
      arten |= 4;
      if (!wer.relation) return;
      const e = einzeln(w);
      const rollen = e.f8 ? folge(e.f8) : [], ids = e.f9 ? folge(e.f9, true) : [], typen = e.f10 ? folge(e.f10) : [];
      wer.relation(e.id, merkmale(e.k, e.v), ids.map((id, i) => ({ typ: TYPEN[typen[i]], id, rolle: text(rollen[i]) })));
    }
  });
  return arten;
}
