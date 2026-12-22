// Ortsverzeichnis: welche OSM-Objekte der Datenbau (Paket D) übernimmt, und in welcher Form.
// Eintrag, leere Felder fehlen:
//   { i: 'n123', p: [lon, lat], n: Name, m: Marke, b: Betreiber, a: [Alternativnamen], k: Kategorie | [Kategorien],
//     s: 'Straße 1', z: PLZ, o: Stadt, t: Stadtteil, h: opening_hours, st: { schuko: 2 }, kunden: true, gebuehr: 'ja'|'nein' }
import { kategorienVon, steckdosen } from '../docs/kategorien.js';

export const name = 'orte';
export const kacheln = true;

const GESPERRT = ['private', 'no'];
const PARKEN_GESPERRT = [...GESPERRT, 'permit', 'residents', 'employees', 'delivery', 'military', 'agricultural', 'forestry', 'emergency'];
// benannte Objekte ohne Kategorie, die niemand sucht
const UNWICHTIG = {
  amenity: ['bench', 'waste_basket', 'vending_machine', 'bicycle_parking', 'parking_space', 'parking_entrance', 'motorcycle_parking', 'post_box', 'telephone', 'recycling', 'waste_disposal', 'grit_bin', 'clock', 'drinking_water', 'fountain', 'shelter', 'hunting_stand', 'bicycle_repair_station'],
  leisure: ['pitch', 'swimming_pool', 'garden', 'picnic_table', 'slipway', 'track', 'firepit', 'outdoor_seating', 'bleachers', 'common'],
  tourism: ['information', 'artwork', 'picnic_site', 'viewpoint'],
};
// Kategorien, die ohne Namen nichts taugen
const NUR_MIT_NAMEN = ['park', 'spielplatz', 'tennis', 'klettern', 'bowling'];

const zufahrt = t => t.motorcar ?? t.motor_vehicle ?? t.vehicle ?? t.access;
const bezeichnung = t => t['name:de'] || t.name || null;

function kategorien(t) {
  const hat = bezeichnung(t) || t.brand;
  return kategorienVon(t).filter(k => {
    if (k === 'parkplatz') return !PARKEN_GESPERRT.includes(zufahrt(t)) && !(!hat && ['street_side', 'lane', 'layby'].includes(t.parking));
    if (k === 'laden') { // reine Fahrrad-Ladepunkte zählen nicht
      const auto = t.motorcar === 'yes' || t['socket:type2'] || t['socket:type2_cable'] || t['socket:type2_combo'];
      return !PARKEN_GESPERRT.includes(zufahrt(t)) && t.motorcar !== 'no' && !(t.bicycle === 'yes' && !auto);
    }
    if (GESPERRT.includes(t.access)) return false;
    if (k === 'toilette') return t.access !== 'customers';
    if (k === 'schwimmbad' && t.leisure === 'swimming_pool') return !!hat; // sonst Gartenpool
    return hat || !NUR_MIT_NAMEN.includes(k);
  });
}

function benannterOrt(t) {
  if (!bezeichnung(t) || GESPERRT.includes(t.access)) return false;
  if (t.shop) return t.shop !== 'vacant';
  for (const schluessel of ['amenity', 'leisure', 'tourism']) if (t[schluessel]) return !UNWICHTIG[schluessel].includes(t[schluessel]);
  return !!(t.office || t.healthcare || t.craft) || ['station', 'halt'].includes(t.railway) || t.public_transport === 'station';
}

export function passt(typ, tags) {
  return !!tags && (kategorien(tags).length > 0 || (!kategorienVon(tags).length && benannterOrt(tags)));
}

export function wandle({ typ, id, tags, punkt, ort }) {
  if (!punkt || !passt(typ, tags)) return null;
  const k = kategorien(tags), n = bezeichnung(tags), rund = x => Math.round(x * 1e5) / 1e5;
  const e = { i: typ + id, p: [rund(punkt[0]), rund(punkt[1])] };
  if (n) e.n = n;
  if (tags.brand && tags.brand !== n) e.m = tags.brand;
  if (tags.operator && tags.operator !== n && tags.operator !== tags.brand) e.b = tags.operator;
  // kein old_name: sonst findet "McDonald's" den Laden, der heute in den Räumen ist
  const andere = [...new Set(['name', 'alt_name', 'short_name', 'official_name', 'loc_name']
    .flatMap(s => tags[s]?.split(';') ?? []).map(s => s.trim()).filter(s => s && s !== n && s !== e.m))];
  if (andere.length) e.a = andere;
  if (k.length) e.k = k.length > 1 ? k : k[0];
  const strasse = [tags['addr:street'] || tags['addr:place'], tags['addr:housenumber']].filter(Boolean).join(' ');
  if (strasse) e.s = strasse;
  if (tags['addr:postcode']) e.z = tags['addr:postcode'];
  const stadt = ort?.stadt || tags['addr:city'], stadtteil = ort?.stadtteil || tags['addr:suburb'];
  if (stadt) e.o = stadt;
  if (stadtteil) e.t = stadtteil;
  if (tags.opening_hours) e.h = tags.opening_hours;
  if (k.includes('laden')) { const st = steckdosen(tags); if (st) e.st = st; }
  if (k.includes('parkplatz') || k.includes('laden')) {
    if (zufahrt(tags) === 'customers') e.kunden = true;
    if (tags.fee) e.gebuehr = tags.fee === 'no' ? 'nein' : 'ja';
  }
  return e;
}
