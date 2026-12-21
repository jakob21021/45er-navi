// Prüft jeden Abschnitt einer Route für ein zweispuriges 45-km/h-Fahrzeug (Klasse L6e). Ohne Internet, ohne Bildschirm.
//
// Rechtslage (Stand 21.12.2026, gesetze-im-internet.de, StVO)      -> Merkmal in OpenStreetMap
// § 18 Abs. 1, Zeichen 330.1 Autobahn: nur Kfz, die bauartbedingt
//   mehr als 60 km/h schaffen                                       -> highway=motorway, motorway_link
// § 18 Abs. 1, Zeichen 331.1 Kraftfahrstraße: gleiche Regel         -> motorroad=yes
// Zeichen 250 Verbot für Fahrzeuge aller Art                        -> vehicle=no / access=no
// Zeichen 251 Kraftwagen und sonstige mehrspurige Kfz               -> motorcar=no (gilt für uns, weil zweispurig)
// Zeichen 260 Krafträder, Kraftwagen, sonstige mehrspurige Kfz      -> motor_vehicle=no
// Zeichen 275 Mindestgeschwindigkeit: verboten für Fahrzeuge, die
//   nicht so schnell fahren können                                  -> minspeed
// Zeichen 237 bis 242.1 Radweg, Gehweg, Fußgängerzone               -> highway=cycleway, footway, path, pedestrian
// Zeichen 244.1 Fahrradstraße: Kfz nur mit Zusatzzeichen            -> bicycle_road, cyclestreet
// Klasse L6e: Verordnung (EU) Nr. 168/2013, vier Räder, höchstens 45 km/h.
// moped=* und mofa=* gelten für Zweiräder und zählen hier bewusst nicht.

// Was die Kartendaten des Routendienstes nicht hergeben (lookups.dat von BRouter, geprüft am 21.12.2026).
export const GRENZEN = [
  'Mindestgeschwindigkeit (Zeichen 275) kennt der Routendienst nicht.',
  'Sperren zu bestimmten Zeiten und Baustellen kennt der Routendienst nicht.',
  'Fehlt eine Kraftfahrstraße in der Karte, kann die App sie höchstens vermuten.',
  'Es gilt immer das Schild an der Straße.',
];

const STRASSEN = new Set(['trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link',
  'unclassified', 'residential', 'living_street', 'service', 'track', 'road']);
const SONDERWEG = { pedestrian: 'Fußgängerzone', footway: 'Gehweg', cycleway: 'Radweg', path: 'Fuß- oder Radweg', steps: 'Treppe', bridleway: 'Reitweg', construction: 'Baustelle', busway: 'Busspur' };
const BEFESTIGT = new Set(['asphalt', 'paved', 'concrete', 'paving_stones', 'cobblestone', 'sett', 'metal', 'wood']);
const FREI = new Set(['yes', 'permissive', 'designated', 'official']);
const ANLIEGER = new Set(['destination', 'customers', 'delivery']);

export function leseMerkmale(text = '') {
  const m = {};
  for (const teil of text.split(' ')) { const i = teil.indexOf('='); if (i > 0 && !teil.startsWith('estimated_')) m[teil.slice(0, i)] = teil.slice(i + 1); }
  return m;
}

// Tempolimit in Fahrtrichtung, null wenn nicht eingetragen
export function tempolimit(m) {
  const w = m[m.reversedirection === 'yes' ? 'maxspeed:backward' : 'maxspeed:forward'] ?? m.maxspeed;
  if (w === 'urban') return 50;
  if (w === 'rural') return 100;
  return /^\d+/.test(w || '') ? parseInt(w, 10) : null;
}

// Das genaueste Merkmal gewinnt: Pkw vor Kfz vor Fahrzeug vor allgemein
const zugang = m => m.motorcar ?? m.motor_vehicle ?? m.vehicle ?? m.access ?? null;

// Ein Abschnitt -> [{ stufe: 'abgelehnt' | 'unsicher' | 'anlieger', grund }]
export function pruefeMerkmale(m) {
  const aus = [], nein = g => aus.push({ stufe: 'abgelehnt', grund: g }), frag = g => aus.push({ stufe: 'unsicher', grund: g });
  const art = m.highway, limit = tempolimit(m), frei = zugang(m);

  if (art === 'motorway' || art === 'motorway_link') nein('Autobahn');
  else if (SONDERWEG[art]) nein(SONDERWEG[art]);
  else if (art ? !STRASSEN.has(art) : m.route !== 'ferry') nein('Keine bekannte Straße');
  if (m.motorroad === 'yes') nein('Kraftfahrstraße');
  if (m.construction === 'yes') nein('Baustelle');
  else if (m.construction && m.construction !== 'no' && !SONDERWEG[art]) frag('Vielleicht Baustelle');
  if (m.service === 'emergency_access' || m.service === 'bus') nein('Nur für Bus oder Rettungsdienst');
  const mindest = parseInt(m[m.reversedirection === 'yes' ? 'minspeed:backward' : 'minspeed:forward'] ?? m.minspeed, 10);
  if (mindest > 45) nein(`Mindestgeschwindigkeit ${mindest} km/h`);

  if (ANLIEGER.has(frei)) aus.push({ stufe: 'anlieger', grund: 'Nur für Anlieger' });
  else if (frei === 'private') frag('Privatweg');
  else if (frei && !FREI.has(frei)) nein('Für Autos gesperrt');
  else if ([m.bicycle_road, m.cyclestreet].some(w => w === 'yes' || w === 'designated') && !(FREI.has(m.motorcar) || FREI.has(m.motor_vehicle) || FREI.has(m.vehicle))) nein('Fahrradstraße ohne Freigabe für Autos');

  const einbahn = m.oneway ?? (m.junction === 'roundabout' ? 'yes' : undefined);
  if (m.reversedirection === 'yes' ? ['yes', 'true', '1'].includes(einbahn) : einbahn === '-1') nein('Einbahnstraße in falscher Richtung');
  if (einbahn === 'reversible') frag('Fahrtrichtung wechselt je nach Zeit');

  // „Bundesstraße“ allein sagt nichts. Autobahnähnlich ausgebaut und schnell ohne Angabe ist aber verdächtig.
  // BRouter schreibt „unknown“, wenn ein Merkmal zwar da ist, der Wert aber nicht in seiner Liste steht.
  if (m.motorroad !== 'yes' && m.motorroad !== 'no') {
    if ((art === 'trunk' || art === 'trunk_link') && (limit === null || limit > 50)) frag('Ausgebaute Schnellstraße, vielleicht Kraftfahrstraße');
    else if (limit > 100) frag('Sehr hohes Tempolimit, vielleicht Kraftfahrstraße');
    else if (limit === 100 && m.oneway === 'yes' && parseInt(m.lanes, 10) >= 2) frag('Getrennte Fahrbahnen mit Tempo 100, vielleicht Kraftfahrstraße');
  }
  if (Object.keys(m).some(k => k.endsWith(':conditional'))) frag('Regel gilt nur zu bestimmten Zeiten');
  if (art === 'track') frag('Feld- oder Waldweg');
  else if ((m.surface && !BEFESTIGT.has(m.surface.split(':')[0])) || /^grade[2-5]/.test(m.tracktype || '')) frag('Unbefestigter Weg');
  if (m.ford && m.ford !== 'no') frag('Furt durch Wasser');
  if (m.route === 'ferry' && !art) frag('Fähre');
  return aus;
}

const RAND = 30; // Meter: so nah an Start, Ziel oder Zwischenziel gilt eine Anliegerstraße als „dort will ich hin“

// Alle Abschnitte -> { stufe, gruende, stellen: [{ von, bis, grund, stufe }], besonderheiten }
// halte = Meter, an denen gehalten wird (Start, Zwischenziele, Ziel)
export function pruefe(abschnitte, laenge, halte = [0, laenge]) {
  const stellen = [];
  const dazu = (von, bis, stufe, grund) => {
    const alt = stellen.findLast(s => s.grund === grund && s.stufe === stufe);
    if (alt && von - alt.bis < 1) alt.bis = bis; else stellen.push({ von, bis, grund, stufe });
  };
  let ende = 0;
  for (const a of abschnitte) {
    if (a.von - ende > 20) dazu(ende, a.von, 'abgelehnt', 'Keine Kartendaten zum Prüfen');
    for (const f of pruefeMerkmale(a.merkmale)) dazu(a.von, a.bis, f.stufe, f.grund);
    ende = Math.max(ende, a.bis);
  }
  if (laenge - ende > 20 || !abschnitte.length) dazu(ende, laenge, 'abgelehnt', 'Keine Kartendaten zum Prüfen');

  const besonderheiten = [];
  const echte = stellen.filter(s => {
    if (s.stufe !== 'anlieger') return true;
    if (halte.some(h => h > s.von - RAND && h < s.bis + RAND)) { besonderheiten.push('Anliegerstraße an Start, Halt oder Ziel'); return false; }
    s.stufe = 'unsicher'; s.grund = 'Durchfahrt nur für Anlieger'; return true;
  });
  const wo = echte.filter(s => s.stufe === 'abgelehnt');
  const stufe = wo.length ? 'abgelehnt' : echte.length ? 'unsicher' : 'geprueft';
  return { stufe, gruende: [...new Set([...wo, ...echte].map(s => s.grund))], stellen: echte, besonderheiten: [...new Set(besonderheiten)] };
}
