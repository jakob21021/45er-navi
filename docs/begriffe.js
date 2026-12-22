// Was meint die Eingabe? Kategorie, Marke, ausdrücklich genannter Ort, Tippfehler. Ohne Netz.
import { gehoertZu } from './kategorien.js';

// Vergleichsform: klein, Umlaute ausgeschrieben, ohne Apostrophe und Satzzeichen
export const normal = s => String(s ?? '').toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[\u0300-\u036f'’`´]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Kategorie -> Wörter und Umgangssprache
const SYNONYME = {
  restaurant: 'restaurant|restaurants|essen gehen|essen gehn|lokal|gaststaette|speiselokal',
  fastfood: 'fast food|fastfood|imbiss|schnellimbiss|pommesbude|pommes|burger',
  supermarkt: 'supermarkt|supermaerkte|lebensmittel|lebensmittelladen|discounter',
  parkplatz: 'parkplatz|parkplaetze|parken|parkhaus|parkmoeglichkeit|tiefgarage|parkdeck',
  laden: 'ladestation|ladestationen|ladesaeule|ladesaeulen|stromtankstelle|aufladen|strom laden|auto laden|akku laden|e ladestation',
  sport: 'sport|sportzentrum|sporthalle|sportpark',
  freizeit: 'freizeit|unternehmen|ausflug|spass',
  cafe: 'cafe|cafes|kaffee|kaffee trinken',
  apotheke: 'apotheke|apotheken',
  tankstelle: 'tankstelle|tankstellen|tanke|tanken',
  geldautomat: 'geldautomat|geldautomaten|bankautomat|geld abheben|bargeld|atm',
  toilette: 'toilette|toiletten|klo|wc|oeffentliche toilette|oeffentliche toiletten',
  padel: 'padel|paddle|paddel|padle|padell|padel tennis|paddle tennis|padeltennis|paddletennis|padelhalle|padel halle|padelplatz|padel spielen|paddle spielen',
  tennis: 'tennis|tennisplatz|tennishalle',
  eishalle: 'eishalle|eislaufhalle|eissporthalle|eisbahn|eislaufen|schlittschuh|schlittschuhlaufen|eislaufbahn',
  schwimmbad: 'schwimmbad|schwimmen|schwimmen gehen|hallenbad|freibad|baden|badeanstalt|spassbad|schwimmhalle',
  fitness: 'fitness|fitnessstudio|fitness studio|gym|muckibude|trainieren',
  bowling: 'bowling|kegeln|bowlingbahn|kegelbahn',
  klettern: 'klettern|bouldern|kletterhalle|boulderhalle',
  kino: 'kino|kinos|film gucken|film schauen',
  theater: 'theater', museum: 'museum|museen', zoo: 'zoo|tierpark', minigolf: 'minigolf', trampolin: 'trampolin|trampolinhalle|sprunghalle|jumphouse halle',
  park: 'park|stadtpark', spielplatz: 'spielplatz|spielplaetze',
  doener: 'doener|doner|doenner|kebab|kebap|doenerbude|doener laden|doenerladen|doener essen',
  pizza: 'pizza|pizzeria', eis: 'eis|eisdiele|eiscafe|eis essen', bar: 'bar|kneipe|kneipen|biergarten|pub',
  baeckerei: 'baecker|baeckerei', kiosk: 'kiosk|buedchen|trinkhalle', getraenke: 'getraenke|getraenkemarkt', drogerie: 'drogerie|drogeriemarkt',
  einkaufszentrum: 'einkaufszentrum|shoppingcenter|shopping center|einkaufscenter|mall|shoppen|shopping',
  baumarkt: 'baumarkt', elektronik: 'elektromarkt|elektronikmarkt', kleidung: 'kleidung|klamotten|schuhe', friseur: 'friseur|frisoer',
  autowerkstatt: 'werkstatt|autowerkstatt|autohaus', arzt: 'arzt|aerzte|doktor|hausarzt', zahnarzt: 'zahnarzt', krankenhaus: 'krankenhaus|klinik|notaufnahme',
  bank: 'bank|sparkasse filiale', post: 'post|postfiliale', rathaus: 'rathaus|buergeramt|buergerbuero|stadtverwaltung', polizei: 'polizei|polizeiwache',
  bibliothek: 'bibliothek|buecherei', schule: 'schule|schulen', hochschule: 'uni|universitaet|hochschule|fachhochschule', kita: 'kita|kindergarten',
  bahnhof: 'bahnhof|bahnhoefe|zug', hotel: 'hotel|hotels|uebernachten',
};

// Mehrdeutig: die App fragt nach. Erste Liste wird angeboten, das zweite Feld sucht schon mal danach (oder nicht).
const MEHRDEUTIG = {
  laden: [['laden', 'supermarkt', 'einkaufszentrum'], null],
  einkaufen: [['supermarkt', 'einkaufszentrum', 'drogerie'], 'supermarkt'],
  'was essen': [['restaurant', 'fastfood', 'doener'], 'restaurant'],
  essen: [['restaurant', 'fastfood'], null], // auch die Stadt
  bad: [['schwimmbad', 'toilette'], 'schwimmbad'],
};

// Marken: Schreibweisen -> richtiger Name
const MARKEN = {
  "McDonald's": 'mcdonalds|mc donalds|macdonalds|mac donalds|mc donald|mcdonald|mecces|mcces|macces|maecces|maccas|meckes|mekkes|maeckes|mc doof|mcdoof|goldene moewe',
  'Burger King': 'burger king|burgerking|bk', KFC: 'kfc', Subway: 'subway', REWE: 'rewe', ALDI: 'aldi', Lidl: 'lidl', EDEKA: 'edeka',
  Netto: 'netto', PENNY: 'penny', Kaufland: 'kaufland', Decathlon: 'decathlon', MediaMarkt: 'mediamarkt|media markt', IKEA: 'ikea',
  Rossmann: 'rossmann', 'dm-drogerie markt': 'dm|dm drogerie', Trinkgut: 'trinkgut', Starbucks: 'starbucks',
};

// Städte und große Ortsteile der Umgebung, die ohne "in" als Ort gelten
export const ORTE = ['Castrop-Rauxel', 'Castrop', 'Rauxel', 'Bochum', 'Dortmund', 'Herne', 'Recklinghausen', 'Essen', 'Gelsenkirchen', 'Witten', 'Hattingen',
  'Datteln', 'Waltrop', 'Herten', 'Marl', 'Oer-Erkenschwick', 'Lünen', 'Unna', 'Hagen', 'Duisburg', 'Oberhausen', 'Mülheim', 'Bottrop', 'Gladbeck', 'Dorsten',
  'Haltern', 'Schwerte', 'Kamen', 'Bergkamen', 'Selm', 'Werne', 'Holzwickede', 'Velbert', 'Sprockhövel', 'Wetter', 'Herdecke', 'Wuppertal', 'Düsseldorf',
  'Münster', 'Hamm', 'Köln', 'Wanne-Eickel', 'Wanne', 'Eickel', 'Wattenscheid', 'Buer', 'Henrichenburg', 'Ickern', 'Habinghorst', 'Mengede'];

const tabelle = (obj, baue) => Object.entries(obj).flatMap(([ziel, w]) => w.split('|').map(wort => [normal(wort), baue(ziel)]));
const BEGRIFFE = new Map([
  ...tabelle(SYNONYME, id => ({ kategorie: id })),
  ...tabelle(MARKEN, marke => ({ marke })),
  ...Object.entries(MEHRDEUTIG).map(([w, [auswahl, kategorie]]) => [normal(w), { auswahl, kategorie }]),
]);
// Wer "Bäckerei" ohne Umlaut tippt ("Backerei"), meint dasselbe
for (const [wort, b] of [...BEGRIFFE]) {
  const ohne = wort.replace(/([aou])e/g, '$1');
  if (!b.marke && ohne.length >= 5 && !BEGRIFFE.has(ohne)) BEGRIFFE.set(ohne, b);
}
const STADT = new Map(ORTE.map(o => [normal(o), o]));
const VOR_ORT = new Set(['in', 'bei', 'beim', 'am', 'an', 'im', 'nahe', 'neben', 'vor', 'zum', 'zur', 'der', 'die', 'dem', 'den', 'das']);
const UMGEBUNG = /\b(?:hier )?(?:in (?:der|meiner) naehe|in der umgebung|um die ecke|bei mir)\b|\b(?:der |die |das )?naechste[rsn]?\b|\bhier\b/g;
const FUELL = /^(?:ich (?:will|moechte|muss|suche|brauche) (?:(?:eine[nm]?|ein) )?|wo (?:ist|kann ich|gibt es|gibts) |wo |suche (?:mir )?|finde (?:mir )?|zeige? (?:mir )?|gibt es (?:hier )?|navigiere (?:mich )?(?:zu|nach) |nach |zu |zum |zur )+/;
// "die jetzt offen haben", "geöffnete", "offene": Wunsch nach Offenem. "jetzt", "gerade" sind nur Füllwörter.
const OFFEN = /\b(?:(?:die|der|das|welche[rsn]?) )?(?:(?:jetzt|gerade|noch|aktuell) )*(?:(?:offen|geoeffnet|auf) (?:hat|haben|ist|sind)|offen(?:e[nrsm]?)?|geoeffnet(?:e[nrsm]?)?)\b/g;
const JETZT = /\b(?:jetzt|gerade|aktuell)\b/g;
// Kategorien, die man "bei" etwas sucht: alles Weitere ist der Ort
const AN_EINER_STELLE = new Set(['parkplatz', 'laden', 'toilette', 'geldautomat', 'tankstelle']);
const STRASSE = /(strasse|str|weg|platz|allee|ring|damm|gasse|hof|ufer|wall|chaussee|stiege|kamp|feld|heide)$/;

export const istAdresse = text => /\b\d{5}\b/.test(text) ||
  /[a-zäöüß](?:straße|strasse|str\.|weg|platz|allee|ring|damm|gasse|ufer|wall|kamp|markt|hof)\s+\d+\s?[a-z]?\b|\b(?:straße|str\.|weg|platz|allee)\s+\d+\s?[a-z]?\b/i.test(text);

// Vertippt um höchstens n Zeichen (Vertauschen zählt als eins)
export function fehler(a, b, grenze = 2) {
  if (Math.abs(a.length - b.length) > grenze) return grenze + 1;
  let vv, v = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const z = [i];
    for (let j = 1; j <= b.length; j++) {
      z[j] = Math.min(v[j] + 1, z[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) z[j] = Math.min(z[j], vv[j - 2] + 1);
    }
    vv = v; v = z;
  }
  return v[b.length];
}

// Nächster bekannter Begriff zu einem vertippten Wort; nur wenn eindeutig, mit gleichem Anfangsbuchstaben
function korrektur(wort) {
  if (wort.length < 5 || /\d/.test(wort) || STRASSE.test(wort) || STADT.has(wort)) return null;
  const grenze = wort.length >= 9 ? 2 : 1;
  let beste = null, wie = grenze + 1, mehrere = false;
  for (const [begriff, b] of BEGRIFFE) {
    if (begriff[0] !== wort[0] || begriff.length < 4 || (b.marke && normal(b.marke) !== begriff)) continue; // Spitznamen nicht: "Meckel" ist ein Ort
    const f = fehler(wort, begriff, grenze);
    if (f < wie) { wie = f; beste = begriff; mehrere = false; } else if (f === wie && beste && JSON.stringify(b) !== JSON.stringify(BEGRIFFE.get(beste))) mehrere = true;
  }
  return mehrere ? null : beste;
}

// Längster bekannter Begriff in der Wortliste: { von, bis, ...Bedeutung }
function findeBegriff(worte) {
  for (let laenge = Math.min(3, worte.length); laenge > 0; laenge--) {
    for (let von = 0; von + laenge <= worte.length; von++) {
      const b = BEGRIFFE.get(worte.slice(von, von + laenge).join(' '));
      if (b) return { ...b, von, bis: von + laenge };
    }
  }
  return null;
}

/* -> { text,          wonach gesucht wird (bei reiner Kategorie leer)
        kategorie,     id oder null
        nurKategorie,  true: alles dieser Kategorie zählt
        marke,         richtig geschriebener Markenname oder null
        ort,           ausdrücklich genannter Ort oder null
        korrigiert,    verbesserte Eingabe zum Anzeigen oder null
        unscharf,      true: Korrektur geraten (ein echter Name hätte Vorrang)
        auswahlKategorien, adresse } */
export function verstehe(anfrage, { korrigiere = true } = {}) {
  const roh = String(anfrage ?? '').trim().slice(0, 200);
  const leer = { text: roh, kategorie: null, nurKategorie: false, marke: null, ort: null, korrigiert: null, unscharf: false, auswahlKategorien: [], adresse: false, nurOffen: false };
  if (istAdresse(roh)) return { ...leer, adresse: true };
  const glatt = t => t.replace(/\s+/g, ' ').trim().replace(FUELL, '').trim();
  const n = glatt(normal(roh).replace(/\bin (?:der|meiner) (?:naehe|umgebung) (?:von|vom)\b/g, 'in').replace(UMGEBUNG, ' '));
  // Die Wunschwörter fallen nur weg, wenn danach eine Kategorie oder Marke übrig bleibt (sonst gehören sie zum Namen)
  const kurz = glatt(n.replace(OFFEN, ' ').replace(JETZT, ' '));
  if (kurz !== n) {
    const v = deute(roh, kurz, leer, korrigiere);
    if (v.nurKategorie || v.marke || v.auswahlKategorien.length || BEGRIFFE.has(normal(v.text))) return { ...v, nurOffen: new RegExp(OFFEN.source).test(n) };
  }
  return deute(roh, n, leer, korrigiere);
}

function deute(roh, n, leer, korrigiere) {
  if (!n) return { ...leer, text: '' };

  // Originalschreibweise zu den Vergleichswörtern (für Namen und Orte)
  const original = roh.split(/[\s,]+/).flatMap(w => normal(w).split(' ').filter(Boolean).map((teil, i, alle) => [teil, alle.length === 1 ? w : teil]));
  let k = 0;
  const worte = n.split(' ');
  const schrift = worte.map(w => { while (k < original.length && original[k][0] !== w) k++; return original[k++]?.[1] ?? w; });
  const wie = (von, bis) => [...new Set(schrift.slice(von, bis))].join(' '); // "Castrop-Rauxel" nur einmal

  // genannte Stadt am Ende oder Anfang abtrennen
  let ort = null, a = 0, b = worte.length;
  const stadtBei = (von, bis) => STADT.get(worte.slice(von, bis).join(' '));
  const ganz = BEGRIFFE.has(n) || STADT.has(n); // "Castrop-Rauxel" nicht zerlegen
  for (const l of [2, 1]) if (!ganz && !ort && b - a > l && stadtBei(b - l, b)) { ort = stadtBei(b - l, b); b -= l; }
  for (const l of [2, 1]) if (!ganz && !ort && b - a > l && stadtBei(a, a + l) && findeBegriff(worte.slice(a + l, b))) { ort = stadtBei(a, a + l); a += l; }
  while (ort && b - a > 1 && VOR_ORT.has(worte[b - 1])) b--;

  let rest = worte.slice(a, b), treffer = findeBegriff(rest), korrigiert = null, unscharf = false;
  if (!treffer && korrigiere) {
    const verbessert = rest.map(w => korrektur(w) ?? w);
    const neu = findeBegriff(verbessert);
    // nur verbessern, wenn außer dem Begriff nichts übrig bleibt: sonst ist es wohl ein Name
    if (neu && neu.von === 0 && neu.bis === verbessert.length) { treffer = neu; rest = verbessert; unscharf = true; }
  }

  const ergebnis = { ...leer, ort };
  const fertig = e => {
    const gezeigt = e.marke ?? (korrigiert || null);
    if (gezeigt) e.korrigiert = [gezeigt, e.ort].filter(Boolean).join(' ');
    return e;
  };
  if (!treffer) return { ...ergebnis, text: wie(a, b) };
  const { von, bis, kategorie = null, marke = null, auswahl } = treffer;
  const begriff = rest.slice(von, bis).join(' ');
  if (unscharf) korrigiert = marke ?? begriff[0].toUpperCase() + begriff.slice(1);
  else if (/^(paddle|paddel|padle|padell)\b/.test(begriff)) korrigiert = 'Padel';

  const vorher = rest.slice(0, von), nachher = rest.slice(bis);
  const allein = !vorher.length && !nachher.length;
  if (marke) {
    const richtig = normal(marke) === begriff;
    if (allein) return fertig({ ...ergebnis, text: marke, marke: richtig ? null : marke, unscharf });
    // "REWE am Bahnhof": Rest ist der Ort, sonst Teil des Namens
    if (!vorher.length && VOR_ORT.has(nachher[0])) return fertig({ ...ergebnis, text: marke, ort: wie(a + bis, b).replace(/^(?:\S+ )/, '') });
    return { ...ergebnis, text: wie(a, b) };
  }
  if (auswahl) {
    if (allein && begriff === 'essen' && ort) return { ...ergebnis, text: wie(a, b) };
    if (allein) return fertig({ ...ergebnis, text: begriff === 'essen' ? 'Essen' : '', kategorie, nurKategorie: !!kategorie, auswahlKategorien: auswahl, unscharf });
    return { ...ergebnis, text: wie(a, b) };
  }
  if (allein) return fertig({ ...ergebnis, text: '', kategorie, nurKategorie: true, unscharf });
  const vorOrt = !vorher.length && VOR_ORT.has(nachher[0]);
  const stelle = !vorher.length && (vorOrt || AN_EINER_STELLE.has(kategorie) || (ort === null && STADT.has(nachher.join(' '))));
  if (stelle) {
    let i = bis; while (i < rest.length - 1 && VOR_ORT.has(rest[i])) i++;
    return fertig({ ...ergebnis, text: '', kategorie, nurKategorie: true, ort: [wie(a + i, b), ort].filter(Boolean).join(' '), unscharf });
  }
  // z. B. "Kino Schauburg": nach dem Namen suchen, die Kategorie hilft mit
  return { ...ergebnis, text: wie(a, b), kategorie };
}

// Ist das ein bekannter Begriff (Kategorie, Marke, Umgangssprache)?
export const bekannterBegriff = text => BEGRIFFE.has(normal(text));

// Passt ein Suchwort zur Kategorie eines Ortes? ("Kino" passt zu jedem Kino, auch ohne das Wort im Namen)
export function wortFuer(wort, kategorien) {
  const b = BEGRIFFE.get(wort);
  return !!b?.kategorie && !!kategorien && gehoertZu(kategorien, b.kategorie);
}
