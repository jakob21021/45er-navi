// Sagt dem Datenbau, was der Tempoassistent (docs/tempo.js) zusätzlich zur BRouter-Antwort braucht.
// BRouter liefert je Abschnitt schon highway (also auch living_street), maxspeed und maxspeed:forward/backward.
// Hier kommen nur die fehlenden Merkmale dazu.
//
// Weg:   { i: 'w123', l: [x0, y0, dx1, dy1, ...], h: highway, c?, cv?, cr?, v?, z?, g?, b? }
//        l = Linie in 1e-5 Grad, erst der Anfang, dann die Schritte (Richtung wie in OSM)
//        c / cv / cr = maxspeed:conditional, :forward:conditional, :backward:conditional
//        v = 1 wechselnde Anzeige, z = '30' | '20' | ... | 'walk' (Zone), g = hazard, b = 1 Baustelle
// Punkt: { i: 'n123', p: [x, y], t: 's' Schule | 'k' Kita | 'b' Bahnübergang | 'g' Gefahrstelle }

export const name = 'strassen';
export const kacheln = true;

const STRASSEN = new Set(['trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link',
  'unclassified', 'residential', 'living_street', 'service', 'road']);
const GEFAHR = new Set(['children', 'school_zone']);
const SCHULE = { school: 's', kindergarten: 'k' };

function zone(t) {
  const texte = [t['zone:maxspeed'], t['zone:traffic'], t['source:maxspeed'], t['maxspeed:type'], t['maxspeed:source'], t.maxspeed];
  if (t.maxspeed === 'walk' || texte.some(s => /living_street/.test(s ?? ''))) return t.highway === 'living_street' ? null : 'walk';
  const direkt = /^DE:(\d+)$/.exec(t['zone:maxspeed'] ?? t['zone:traffic'] ?? '');
  if (direkt) return direkt[1];
  for (const s of texte) {
    const m = /zone:?(\d+)?/.exec(s ?? '');
    if (m) return m[1] ?? (/^\d+$/.test(t.maxspeed ?? '') ? t.maxspeed : null);
  }
  return null;
}

function merkmale(t) {
  if (t.highway === 'construction') {
    // Nur Baustellen an Straßen, nicht an Rad- und Fußwegen
    return !t.construction || STRASSEN.has(t.construction) || t.construction === 'minor' ? { h: 'construction', b: 1 } : null;
  }
  if (!STRASSEN.has(t.highway)) return null;
  const aus = {};
  const c = t['maxspeed:conditional'], cv = t['maxspeed:forward:conditional'], cr = t['maxspeed:backward:conditional'], z = zone(t);
  if (c) aus.c = c;
  if (cv) aus.cv = cv;
  if (cr) aus.cr = cr;
  if ((t['maxspeed:variable'] && t['maxspeed:variable'] !== 'no') || t.maxspeed === 'signals') aus.v = 1;
  if (z) aus.z = z;
  if (GEFAHR.has(t.hazard)) aus.g = t.hazard;
  return Object.keys(aus).length ? { h: t.highway, ...aus } : null;
}

export function passt(typ, tags = {}) {
  if (SCHULE[tags.amenity]) return true;
  if (typ === 'n') return tags.railway === 'level_crossing' || GEFAHR.has(tags.hazard);
  return typ === 'w' && !!merkmale(tags);
}

const e5 = w => Math.round(w * 1e5);

// Linie ausdünnen (Douglas-Peucker, 2 m): Kurven bleiben, gerade Stücke brauchen nur die Enden
function duenne(linie, grenze = 2) {
  if (linie.length < 3) return linie;
  const kx = Math.cos(linie[0][1] * Math.PI / 180) * 111320, p = linie.map(q => [q[0] * kx, q[1] * 111320]);
  const bleibt = new Set([0, linie.length - 1]), offen = [[0, linie.length - 1]];
  while (offen.length) {
    const [a, b] = offen.pop(), dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], l2 = dx * dx + dy * dy;
    let weit = grenze, wo = -1;
    for (let i = a + 1; i < b; i++) {
      const t = l2 ? Math.max(0, Math.min(1, ((p[i][0] - p[a][0]) * dx + (p[i][1] - p[a][1]) * dy) / l2)) : 0;
      const d = Math.hypot(p[i][0] - p[a][0] - t * dx, p[i][1] - p[a][1] - t * dy);
      if (d > weit) { weit = d; wo = i; }
    }
    if (wo >= 0) { bleibt.add(wo); offen.push([a, wo], [wo, b]); }
  }
  return linie.filter((q, i) => bleibt.has(i));
}

export function packe(linie) {
  const aus = [];
  let x = 0, y = 0;
  for (const q of duenne(linie)) {
    const nx = e5(q[0]), ny = e5(q[1]);
    aus.push(nx - x, ny - y);
    x = nx; y = ny;
  }
  return aus;
}

export function wandle({ typ, id, tags = {}, punkt, linie }) {
  const i = typ + id;
  const t = SCHULE[tags.amenity] ?? (typ === 'n' && tags.railway === 'level_crossing' ? 'b' : typ === 'n' && GEFAHR.has(tags.hazard) ? 'g' : null);
  if (t) return punkt ? { i, p: [e5(punkt[0]), e5(punkt[1])], t } : null;
  const m = typ === 'w' && merkmale(tags);
  return m && linie?.length > 1 ? { i, l: packe(linie), ...m } : null;
}
