// Kategorien der Ortssuche: welche OSM-Merkmale dazugehören und was der Rocks-e wo laden kann.
// merkmale = mehrere Möglichkeiten (ODER), innerhalb einer müssen alle passen (UND).
// Wert: true = vorhanden, Text/Liste = einer dieser Werte (auch in "a;b"), RegExp = passt auf den Text.
// ober = Oberkategorien, photon = osm_tag-Filter für die Suche ohne Ortsverzeichnis.

const k = (id, name, icon, merkmale, mehr = {}) => ({ id, name, icon, merkmale, ober: [], schnell: false, photon: [], ...mehr });
const amenity = v => ({ amenity: v }), shop = v => ({ shop: v }), leisure = v => ({ leisure: v }), tourism = v => ({ tourism: v });
const ESSEN = ['restaurant', 'fast_food'];
const SPORTORT = ['sports_centre', 'sports_hall', 'pitch', 'stadium', 'fitness_centre', 'club'];

export const KATEGORIEN = [
  // ---------- die 12 Schnellzugriffe, in dieser Reihenfolge ----------
  k('restaurant', 'Restaurants', 'besteck', [amenity('restaurant')], { schnell: true, photon: ['amenity:restaurant'] }),
  k('fastfood', 'Fast Food', 'burger', [amenity('fast_food')], { schnell: true, photon: ['amenity:fast_food'] }),
  k('supermarkt', 'Supermärkte', 'korb', [shop('supermarket')], { schnell: true, photon: ['shop:supermarket'] }),
  k('parkplatz', 'Parkplätze', 'parken', [amenity('parking')], { schnell: true, photon: ['amenity:parking'] }),
  k('laden', 'Ladestationen', 'stecker', [amenity('charging_station')], { schnell: true, photon: ['amenity:charging_station'] }),
  k('sport', 'Sport', 'ball', [leisure(['sports_centre', 'sports_hall', 'fitness_centre', 'stadium', 'golf_course', 'ice_rink'])],
    { schnell: true, photon: ['leisure:sports_centre', 'leisure:fitness_centre', 'leisure:stadium'] }),
  k('freizeit', 'Freizeit', 'stern', [leisure(['amusement_arcade', 'adult_gaming_centre', 'escape_game', 'water_park', 'bowling_alley', 'miniature_golf', 'trampoline_park']),
    tourism(['theme_park', 'zoo', 'aquarium', 'museum', 'attraction']), amenity(['cinema', 'theatre', 'arts_centre', 'community_centre'])],
    { schnell: true, photon: ['amenity:cinema', 'amenity:theatre', 'tourism:museum', 'tourism:zoo', 'tourism:theme_park', 'leisure:water_park', 'leisure:bowling_alley'] }),
  k('cafe', 'Cafés', 'tasse', [amenity('cafe')], { schnell: true, photon: ['amenity:cafe'] }),
  k('apotheke', 'Apotheken', 'apotheke', [amenity('pharmacy')], { schnell: true, photon: ['amenity:pharmacy'] }),
  k('tankstelle', 'Tankstellen', 'zapfsaeule', [amenity('fuel')], { schnell: true, photon: ['amenity:fuel'] }),
  k('geldautomat', 'Geldautomaten', 'geld', [amenity('atm'), { amenity: 'bank', atm: 'yes' }], { schnell: true, photon: ['amenity:atm'] }),
  k('toilette', 'Öffentliche Toiletten', 'wc', [amenity('toilets')], { schnell: true, photon: ['amenity:toilets'] }),

  // ---------- feinere ----------
  k('padel', 'Padel', 'schlaeger', [{ sport: 'padel' }, { leisure: true, name: /\bpadel/i }], { ober: ['sport'], suchwort: 'Padel' }),
  k('tennis', 'Tennis', 'schlaeger', [{ leisure: SPORTORT, sport: 'tennis' }], { ober: ['sport'], suchwort: 'Tennis' }),
  k('eishalle', 'Eishallen', 'eislauf', [leisure('ice_rink'), { leisure: SPORTORT, sport: ['ice_skating', 'ice_hockey'] }],
    { ober: ['sport', 'freizeit'], photon: ['leisure:ice_rink'], suchwort: 'Eishalle' }),
  k('schwimmbad', 'Schwimmbäder', 'schwimmen', [leisure(['water_park', 'swimming_area', 'swimming_pool']), amenity('public_bath'),
    { leisure: 'sports_centre', sport: 'swimming' }], { ober: ['sport', 'freizeit'], photon: ['leisure:water_park', 'amenity:public_bath'], suchwort: 'Bad' }),
  k('fitness', 'Fitnessstudios', 'hantel', [leisure('fitness_centre')], { ober: ['sport'], photon: ['leisure:fitness_centre'] }),
  k('bowling', 'Bowling und Kegeln', 'kugel', [leisure('bowling_alley'), { leisure: SPORTORT, sport: ['10pin', '9pin'] }], { ober: ['freizeit', 'sport'], photon: ['leisure:bowling_alley'] }),
  k('klettern', 'Klettern und Bouldern', 'berg', [{ leisure: SPORTORT, sport: ['climbing', 'bouldering'] }], { ober: ['sport'], suchwort: 'Kletterhalle' }),
  k('kino', 'Kinos', 'film', [amenity('cinema')], { ober: ['freizeit'], photon: ['amenity:cinema'] }),
  k('theater', 'Theater', 'maske', [amenity('theatre')], { ober: ['freizeit'], photon: ['amenity:theatre'] }),
  k('museum', 'Museen', 'saeulen', [tourism('museum')], { ober: ['freizeit'], photon: ['tourism:museum'] }),
  k('zoo', 'Zoo und Tierpark', 'pfote', [tourism(['zoo', 'aquarium'])], { ober: ['freizeit'], photon: ['tourism:zoo'] }),
  k('minigolf', 'Minigolf', 'fahne', [leisure('miniature_golf')], { ober: ['freizeit'], photon: ['leisure:miniature_golf'] }),
  k('trampolin', 'Trampolinhallen', 'sprung', [leisure('trampoline_park')], { ober: ['freizeit', 'sport'], photon: ['leisure:trampoline_park'] }),
  k('park', 'Parks', 'baum', [leisure('park')], { ober: ['freizeit'], photon: ['leisure:park'] }),
  k('spielplatz', 'Spielplätze', 'schaukel', [leisure('playground')], { ober: ['freizeit'], photon: ['leisure:playground'] }),
  k('doener', 'Döner', 'doener', [{ amenity: ESSEN, cuisine: ['kebab', 'doner', 'döner', 'doner_kebab'] }, { amenity: ESSEN, name: /d(ö|oe?)ner|keb[ab]+[ap]/i }],
    { ober: ['fastfood'], suchwort: 'Döner' }),
  k('pizza', 'Pizza', 'pizza', [{ amenity: ESSEN, cuisine: 'pizza' }, { amenity: ESSEN, name: /pizz/i }], { ober: ['restaurant'], suchwort: 'Pizza' }),
  k('eis', 'Eisdielen', 'eis', [amenity('ice_cream'), shop('ice_cream'), { amenity: 'cafe', cuisine: 'ice_cream' }], { photon: ['amenity:ice_cream'] }),
  k('bar', 'Bars und Kneipen', 'glas', [amenity(['bar', 'pub', 'biergarten'])], { photon: ['amenity:pub', 'amenity:bar', 'amenity:biergarten'] }),
  k('baeckerei', 'Bäckereien', 'brot', [shop('bakery')], { photon: ['shop:bakery'] }),
  k('kiosk', 'Kioske', 'kiosk', [shop('kiosk')], { photon: ['shop:kiosk'] }),
  k('getraenke', 'Getränkemärkte', 'kasten', [shop('beverages')], { photon: ['shop:beverages'] }),
  k('drogerie', 'Drogerien', 'drogerie', [shop('chemist')], { photon: ['shop:chemist'] }),
  k('einkaufszentrum', 'Einkaufszentren', 'tasche', [shop(['mall', 'department_store'])], { photon: ['shop:mall', 'shop:department_store'] }),
  k('baumarkt', 'Baumärkte', 'hammer', [shop(['doityourself', 'hardware'])], { photon: ['shop:doityourself'] }),
  k('elektronik', 'Elektromärkte', 'geraet', [shop('electronics')], { photon: ['shop:electronics'] }),
  k('kleidung', 'Kleidung', 'kleid', [shop(['clothes', 'shoes'])], { photon: ['shop:clothes'] }),
  k('friseur', 'Friseure', 'schere', [shop('hairdresser')], { photon: ['shop:hairdresser'] }),
  k('autowerkstatt', 'Autohäuser und Werkstätten', 'schluessel', [shop(['car', 'car_repair'])], { photon: ['shop:car', 'shop:car_repair'] }),
  k('arzt', 'Ärzte', 'arzt', [amenity(['doctors', 'clinic'])], { photon: ['amenity:doctors', 'amenity:clinic'] }),
  k('zahnarzt', 'Zahnärzte', 'zahn', [amenity('dentist')], { photon: ['amenity:dentist'] }),
  k('krankenhaus', 'Krankenhäuser', 'klinik', [amenity('hospital')], { photon: ['amenity:hospital'] }),
  k('bank', 'Banken', 'bank', [amenity('bank')], { photon: ['amenity:bank'] }),
  k('post', 'Post', 'brief', [amenity('post_office')], { photon: ['amenity:post_office'] }),
  k('rathaus', 'Rathaus und Ämter', 'amt', [amenity('townhall'), { office: 'government' }], { photon: ['amenity:townhall', 'office:government'] }),
  k('polizei', 'Polizei', 'schild', [amenity('police')], { photon: ['amenity:police'] }),
  k('bibliothek', 'Büchereien', 'buch', [amenity('library')], { photon: ['amenity:library'] }),
  k('schule', 'Schulen', 'schule', [amenity('school')], { photon: ['amenity:school'] }),
  k('hochschule', 'Hochschulen', 'hut', [amenity(['university', 'college'])], { photon: ['amenity:university', 'amenity:college'] }),
  k('kita', 'Kindergärten', 'kind', [amenity('kindergarten')], { photon: ['amenity:kindergarten'] }),
  k('bahnhof', 'Bahnhöfe', 'zug', [{ railway: ['station', 'halt'] }, { public_transport: 'station', train: 'yes' }],
    { photon: ['railway:station', 'railway:halt'] }),
  k('hotel', 'Hotels', 'bett', [tourism(['hotel', 'guest_house', 'hostel', 'motel'])], { photon: ['tourism:hotel', 'tourism:guest_house'] }),
];

const NACH_ID = new Map(KATEGORIEN.map(x => [x.id, x]));
export const kategorie = id => NACH_ID.get(id) ?? null;

function passtWert(ist, soll) {
  if (ist == null) return false;
  if (soll === true) return ist !== 'no';
  if (soll instanceof RegExp) return soll.test(ist);
  return String(ist).split(';').some(t => (Array.isArray(soll) ? soll : [soll]).includes(t.trim()));
}
const passtMerkmal = (tags, m) => Object.entries(m).every(([schluessel, soll]) => passtWert(tags[schluessel], soll));

// Alle passenden Kategorien, die feineren zuerst. Oberkategorien einer Treffer-Kategorie fehlen (stecken darin).
export function kategorienVon(tags) {
  if (!tags) return [];
  const alle = KATEGORIEN.filter(x => x.merkmale.some(m => passtMerkmal(tags, m)));
  const enthalten = new Set(alle.flatMap(x => x.ober));
  return alle.filter(x => !enthalten.has(x.id)).sort((a, b) => a.schnell - b.schnell).map(x => x.id);
}
export const kategorieVon = tags => kategorienVon(tags)[0] ?? null;

// Gehört ein Ort (Kategorie oder Liste) zur gesuchten Kategorie?
export const gehoertZu = (k_, gesucht) => [k_].flat().some(id => id === gesucht || !!NACH_ID.get(id)?.ober.includes(gesucht));

// ---------- Laden mit dem Opel Rocks-e ----------
// Fest eingebautes Kabel mit Haushaltsstecker; Ladesäule nur mit Adapter (Opel-Kurzanleitung, siehe FAHRZEUG.md).
const STECKER = {
  schuko: 'Haushaltssteckdose', typee: 'Haushaltssteckdose', type2: 'Typ-2-Steckdose', type2_cable: 'Typ 2 mit festem Kabel',
  type2_combo: 'CCS-Schnellladen', chademo: 'CHAdeMO', cee_blue: 'blaue CEE-Steckdose', cee_red_16a: 'rote CEE-Steckdose',
  cee_red_32a: 'rote CEE-Steckdose', type1: 'Typ 1', type1_combo: 'CCS Typ 1', type3c: 'Typ 3', tesla_supercharger: 'Tesla', tesla_destination: 'Tesla',
};
// { schuko: 2, type2: true } aus den socket:-Angaben, null wenn keine da sind
export function steckdosen(tags) {
  const s = {};
  for (const [schluessel, wert] of Object.entries(tags || {})) {
    const art = /^socket:([a-z0-9_]+)$/.exec(schluessel)?.[1];
    if (art && wert !== 'no' && wert !== '0') s[art] = Number(wert) > 0 ? Number(wert) : true;
  }
  return Object.keys(s).length ? s : null;
}
const LADE_TEXT = {
  passt: 'Haushaltssteckdose: dein Ladekabel passt.',
  adapter: 'Nur mit Adapter (auf Haushaltsstecker), der gehört nicht zum Auto.',
  nicht: 'Passt nicht zum Rocks-e.',
  unbekannt: 'Steckdosen unbekannt.',
};
// s = Ergebnis von steckdosen(). stufe: 'passt' | 'adapter' | 'nicht' | 'unbekannt'
export function bewerteLaden(s) {
  const arten = Object.keys(s || {}).filter(a => STECKER[a]);
  const stufe = arten.some(a => a === 'schuko' || a === 'typee') ? 'passt'
    : arten.some(a => a === 'type2' || a === 'cee_blue') ? 'adapter'
      : arten.length ? 'nicht' : 'unbekannt';
  return { stufe, stecker: [...new Set(arten.map(a => STECKER[a]))], text: LADE_TEXT[stufe] };
}
