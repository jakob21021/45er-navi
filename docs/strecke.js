// Rechnen mit Strecken: ohne Bildschirm und ohne Internet, dadurch leicht testbar.
// Ein Punkt ist immer [Längengrad, Breitengrad].

import { leseMerkmale, tempolimit, pruefe } from './pruefung.js';

const GRAD = 111320; // Meter pro Breitengrad

export function abstand(a, b) {
  const x = (b[0] - a[0]) * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180) * GRAD;
  const y = (b[1] - a[1]) * GRAD;
  return Math.hypot(x, y);
}

export function kurs(a, b) {
  const x = (b[0] - a[0]) * Math.cos(a[1] * Math.PI / 180);
  return (Math.atan2(x, b[1] - a[1]) * 180 / Math.PI + 360) % 360;
}

// Antwort von BRouter -> unsere Strecke. vmax in km/h. zwischen = Zwischenziele als Punkte
export function baueStrecke(antwort, vmax, zwischen = []) {
  const f = antwort.features[0];
  const punkte = f.geometry.coordinates.map(c => [c[0], c[1]]);
  const hoehen = f.geometry.coordinates.map(c => Number.isFinite(c[2]) ? c[2] : null);
  const roh = f.properties.times || [];
  const meter = [0], zeit = [0];
  for (let i = 1; i < punkte.length; i++) {
    const m = abstand(punkte[i - 1], punkte[i]);
    // Sicherung: nie schneller rechnen, als das Auto fahren kann
    const mindestens = m / (vmax / 3.6);
    meter.push(meter[i - 1] + m);
    zeit.push(zeit[i - 1] + Math.max(mindestens, (roh[i] ?? 0) - (roh[i - 1] ?? 0)));
  }
  const laenge = meter.at(-1), dauer = zeit.at(-1);
  const s = { punkte, hoehen, meter, zeit, laenge, dauer, hinweise: [], energie: Number(f.properties['total-energy']) || null };
  s.abschnitte = leseAbschnitte(f.properties.messages, s);
  s.limits = s.abschnitte.map(a => ({ bis: a.bis, limit: tempolimit(a.merkmale) }));
  let ab = 0;
  s.zwischen = zwischen.map(punkt => { ab = projiziere(s, punkt, ab).meter; return { punkt, meter: ab }; });
  // Kontrolle anhand der Kartendaten jedes Abschnitts
  const { besonderheiten, ...pruefung } = pruefe(s.abschnitte, laenge, [0, ...s.zwischen.map(z => z.meter), laenge]);
  s.pruefung = pruefung;
  s.besonderheiten = besonderheiten;
  s.verboten = pruefung.stellen.filter(x => x.stufe === 'abgelehnt').reduce((n, x) => n + x.bis - x.von, 0);
  return s;
}

// Jede Zeile von BRouter beschreibt das Stück bis zu ihrem Punkt. Dieser Punkt liegt genau auf der Linie.
function leseAbschnitte(zeilen = [], s) {
  const aus = []; let i = 0, von = 0;
  for (const z of zeilen.slice(1)) {
    const lon = Number(z[0]) / 1e6, lat = Number(z[1]) / 1e6;
    let k = i;
    while (k < s.punkte.length && (Math.abs(s.punkte[k][0] - lon) > 2e-6 || Math.abs(s.punkte[k][1] - lat) > 2e-6)) k++;
    if (k < s.punkte.length) i = k;
    const bis = k < s.punkte.length ? s.meter[k] : Math.min(s.laenge, von + Number(z[3])); // Notweg über die Länge
    const merkmale = leseMerkmale(z[9]), alt = aus.at(-1);
    if (alt && JSON.stringify(alt.merkmale) === JSON.stringify(merkmale)) alt.bis = bis;
    else aus.push({ von, bis, merkmale });
    von = bis;
  }
  return aus;
}

// Gespeicherte Strecke vor dem Weiterfahren noch einmal prüfen: die Regeln können seit dem Speichern strenger
// geworden sein. null = nicht benutzen, neu rechnen.
export function nachpruefen(s) {
  if (!(s?.punkte?.length > 1) || s.meter?.length !== s.punkte.length || !Array.isArray(s.abschnitte) || !Array.isArray(s.zwischen) || !(s.laenge > 0)) return null;
  let p;
  try { p = pruefe(s.abschnitte, s.laenge, [0, ...s.zwischen.map(z => z.meter), s.laenge]); } catch { return null; }
  const { besonderheiten, ...pruefung } = p;
  if (pruefung.stufe === 'abgelehnt') return null;
  return Object.assign(s, { pruefung });
}

// Liegt eine gesperrte Stelle auf dem Rest der Strecke?
export const sperreAufRest = (s, ab, gesperrt) => gesperrt.some(g => projiziere(s, g.punkt, ab).abstand < g.radius * .8);

// Position auf die Linie setzen. Sucht nur zwischen vonM und bisM (Meter ab Start).
export function projiziere(s, pos, vonM = 0, bisM = Infinity) {
  const kx = Math.cos(pos[1] * Math.PI / 180) * GRAD;
  let best = { abstand: Infinity, meter: 0, index: 0 };
  for (let i = 0; i < s.punkte.length - 1; i++) {
    if (s.meter[i + 1] < vonM) continue;
    if (s.meter[i] > bisM) break;
    const a = s.punkte[i], b = s.punkte[i + 1];
    const ax = (a[0] - pos[0]) * kx, ay = (a[1] - pos[1]) * GRAD;
    const dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * GRAD;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best.abstand) best = {
      abstand: d, index: i, kurs: l2 ? kurs(a, b) : 0,
      meter: s.meter[i] + t * (s.meter[i + 1] - s.meter[i]),
      punkt: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])],
    };
  }
  return best;
}

function stelle(s, m) { // Index des Abschnitts, in dem Meter m liegt
  let u = 0, o = s.meter.length - 1;
  while (o - u > 1) { const h = (u + o) >> 1; if (s.meter[h] <= m) u = h; else o = h; }
  return u;
}
export function zeitBei(s, m) {
  const i = stelle(s, m), l = s.meter[i + 1] - s.meter[i];
  return s.zeit[i] + (l ? Math.min(1, Math.max(0, (m - s.meter[i]) / l)) : 0) * (s.zeit[i + 1] - s.zeit[i]);
}
export function punktBei(s, m) {
  const i = stelle(s, m), l = s.meter[i + 1] - s.meter[i], t = l ? Math.min(1, Math.max(0, (m - s.meter[i]) / l)) : 0;
  const a = s.punkte[i], b = s.punkte[i + 1];
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}
export function limitBei(s, m) {
  return s.limits.find(l => m < l.bis)?.limit ?? null;
}

export function entpacke(text) { // Linienformat von Valhalla (6 Nachkommastellen)
  const aus = []; let i = 0, lat = 0, lon = 0;
  const zahl = () => { let r = 0, v = 0, b; do { b = text.charCodeAt(i++) - 63; r |= (b & 31) << v; v += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < text.length) { lat += zahl(); lon += zahl(); aus.push([lon / 1e6, lat / 1e6]); }
  return aus;
}

// Beim Fahren zählt der kurze Blick: Zusätze weg, höchstens zwei Straßennamen
const kurz = t => t.replace(/\. (Dann )?[Ww]eiter auf .*$/, '.').replace(/\s*\/\s*/g, ' / ').replace(/^((?:.*?) \/ (?:.*?)) \/ .*?( abbiegen.*)$/, '$1$2');

// Schilder nennen oft eine Autobahn als Richtung, obwohl wir auf der Landstraße bleiben.
// Das verunsichert nur: Autobahnnummer weglassen und stattdessen sagen, wohin man lenkt.
const SEITE = { 9: 'Leicht rechts', 10: 'Rechts', 11: 'Scharf rechts', 14: 'Scharf links', 15: 'Links', 16: 'Leicht links', 18: 'Rechts', 19: 'Links', 20: 'Rechts', 21: 'Links', 23: 'Rechts halten', 24: 'Links halten' };
export function hinweisText(text, art) {
  const t = kurz(text);
  if (!/\bA ?\d+\b/.test(t)) return t;
  const orte = (t.match(/Richtung (.*?)(?: abbiegen| fahren| halten| nehmen|\.|$)/)?.[1] || '').split(' / ').filter(o => o && !/^A ?\d+$/.test(o.trim()));
  const seite = SEITE[art] || 'Weiter';
  const tun = seite === 'Weiter' ? 'Weiter geradeaus' : seite.endsWith('halten') ? seite : seite + ' abbiegen';
  return tun + (orte.length ? ', Richtung ' + orte.join(' / ') : '') + '.';
}

// Abbiegehinweise auf unsere Strecke legen. Passt die Linie nicht zusammen: lieber keine als falsche.
export function setzeHinweise(s, fahrt) {
  const neu = []; let ab = 0;
  for (const teil of fahrt.legs) {
    const linie = entpacke(teil.shape);
    let m = ab;
    for (const p of linie) {
      const t = projiziere(s, p, m - 60, m + 1500);
      if (t.abstand > 45) return false;
      m = Math.max(m, t.meter);
    }
    if (Math.abs(m - ab - teil.summary.length * 1000) > Math.max(150, teil.summary.length * 40)) return false;
    let v = ab;
    for (const h of teil.maneuvers) {
      const t = projiziere(s, linie[h.begin_shape_index], v - 20, v + h.length * 1000 + 50000);
      v = Math.max(v, t.meter);
      neu.push({ meter: v, art: h.type, text: hinweisText(h.instruction, h.type), strasse: (h.street_names || []).join(' / '), ausfahrt: h.roundabout_exit_count });
    }
    ab = m;
  }
  if (neu.length) neu.at(-1).meter = s.laenge;
  s.hinweise = neu;
  return true;
}

// Abbiegepunkte direkt von BRouter: ohne Straßennamen, dafür ohne weiteren Dienst.
// Nummer bei BRouter -> [Pfeil-Art wie oben, Text]. Nummer 1 heißt geradeaus und braucht keine Ansage.
const BEFEHL = { 2: [15, 'Links abbiegen.'], 3: [16, 'Leicht links abbiegen.'], 4: [14, 'Scharf links abbiegen.'], 5: [10, 'Rechts abbiegen.'], 6: [9, 'Leicht rechts abbiegen.'], 7: [11, 'Scharf rechts abbiegen.'],
  8: [24, 'Links halten.'], 9: [23, 'Rechts halten.'], 10: [13, 'Wenden.'], 11: [12, 'Wenden.'], 15: [13, 'Wenden.'], 17: [21, 'Links abfahren.'], 18: [20, 'Rechts abfahren.'] };
export function eigeneHinweise(s, liste = []) {
  const neu = [{ meter: 0, art: 1, text: 'Los geht es. Folge der Linie.' }];
  for (const [index, nr, ausfahrt] of liste) {
    const meter = s.meter[index];
    if (nr === 13 || nr === 14) neu.push({ meter, art: 26, ausfahrt, text: `Im Kreisverkehr die ${ausfahrt}. Ausfahrt nehmen.` });
    else if (BEFEHL[nr]) neu.push({ meter, art: BEFEHL[nr][0], text: BEFEHL[nr][1] });
  }
  (s.zwischen || []).forEach((z, i) => neu.push({ meter: z.meter, art: 4, text: 'Zwischenziel erreicht.', zwischen: i }));
  neu.sort((a, b) => a.meter - b.meter);
  neu.push({ meter: s.laenge, art: 4, text: 'Du erreichst dein Ziel.' });
  s.hinweise = neu;
}

// Lernt aus echten Fahrten: 1.10 heißt, du brauchst 10 % länger als berechnet.
export function lerneFaktor(alt, echt, berechnet) {
  if (berechnet < 180) return alt; // zu kurz, sagt nichts aus
  const f = Math.min(1.6, Math.max(0.8, echt / berechnet));
  return Math.round((alt * 0.7 + f * 0.3) * 1000) / 1000;
}
