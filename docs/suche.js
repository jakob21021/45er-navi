// Ortssuche: mitgeliefertes Ortsverzeichnis (daten/orte, Kacheln nach Bedarf), dazu Photon für Adressen,
// Sehenswürdigkeiten und alles außerhalb. Rechnet ohne Bildschirm; Netz, Dateien und Uhr sind austauschbar.
import { hole as netzHole } from './netz.js';
import { abstand, projiziere, punktBei } from './strecke.js';
import { verstehe, normal, fehler as tippfehler, wortFuer, bekannterBegriff, ORTE } from './begriffe.js';
import { kategorie as kat, kategorienVon, gehoertZu, bewerteLaden } from './kategorien.js';
import { gilt as zeitenGilt } from './zeiten.js';

export const EINGABEPAUSE = 600;                  // ms nach dem letzten Tastendruck, bevor finde() läuft
export const RADIEN = [5000, 10000, 25000, 50000]; // m, wächst, bis genug Passendes da ist
export const GENUG = 5;
const MAX_TREFFER = 30, KURZ = 5 * 60e3, PHOTON = 'https://photon.komoot.io';
// So lange wird auf Photon gewartet (ms): kurz, wenn schon eigene Treffer da sind. Nach einem Ausfall eine Minute Ruhe.
export const GEDULD = { ergaenzend: 2500, allein: 6000, pause: 60000 };
const RADIEN_TIPPEN = RADIEN.filter(r => r <= 25000); // Namen beim Tippen: nie das ganze Verzeichnis laden
const NOMINATIM = 'https://nominatim.openstreetmap.org/search'; // nur Ersatz und nur bei abgeschickter Suche (Regeln verbieten Vorschläge beim Tippen)
const UMWEG = 1.3;                                // Straße statt Luftlinie, Schätzung (nur für "erreichbar")
const ALLES = [-180, -90, 180, 90];               // Kasten = [west, süd, ost, nord]
const EINZAHL = {
  restaurant: 'Restaurant', fastfood: 'Imbiss', supermarkt: 'Supermarkt', parkplatz: 'Parkplatz', laden: 'Ladestation', sport: 'Sportanlage',
  cafe: 'Café', apotheke: 'Apotheke', tankstelle: 'Tankstelle', geldautomat: 'Geldautomat', toilette: 'Öffentliche Toilette',
  padel: 'Padelplatz', eishalle: 'Eishalle', schwimmbad: 'Schwimmbad', doener: 'Döner-Imbiss',
};
const STOPP = new Set(['in', 'bei', 'am', 'an', 'der', 'die', 'das', 'den', 'dem', 'im', 'von', 'und']);

// Eigene Dateien, keine fremden Dienste: deshalb ohne die Warteschlange aus netz.js
const ladeEigene = async pfad => {
  try { const a = await fetch(new URL(pfad, import.meta.url)); return a.ok ? await a.json() : null; } catch { return null; }
};

// ---------- Vergleichen ----------
const felderVon = new WeakMap();
function felder(e) {
  let f = felderVon.get(e);
  if (!f) {
    const haupt = [e.n, e.m, ...(e.a || [])].filter(Boolean).map(normal);
    felderVon.set(e, f = { haupt, worte: haupt.join(' ').split(' '), neben: normal([e.b, e.o, e.t, e.s].filter(Boolean).join(' ')).split(' ') });
  }
  return f;
}
// Wie gut passt der Eintrag zur Suche? 1 = Name genau, 0 = gar nicht
export function guete(e, gesucht) {
  const q = normal(gesucht);
  if (!q) return 0;
  const f = felder(e), alle = q.split(' '), worte = alle.filter(w => !STOPP.has(w)).length ? alle.filter(w => !STOPP.has(w)) : alle;
  if (f.haupt.includes(q)) return 1;
  if (f.haupt.some(h => h.startsWith(q + ' '))) return .92;
  const imNamen = w => f.worte.some(h => h.startsWith(w));
  if (worte.every(imNamen)) return .85;
  const dicht = q.replaceAll(' ', '');
  if (dicht.length >= 5 && f.haupt.some(h => h.replaceAll(' ', '').includes(dicht))) return .75;
  if (worte.some(imNamen) && worte.every(w => imNamen(w) || f.neben.some(h => h.startsWith(w)) || wortFuer(w, e.k))) return .65;
  return 0;
}
// Vertippt: nur wenn sonst nichts passt
const aehnlich = (e, gesucht) => {
  const worte = normal(gesucht).split(' ').filter(w => !STOPP.has(w));
  return worte.some(w => w.length >= 5) && worte.every(w => felder(e).worte.some(h => h.startsWith(w) || (w.length >= 5 && tippfehler(w, h, 1) <= 1))) ? .4 : 0;
};

// Adresse im Verzeichnis: Straße und Hausnummer genau, PLZ und Ort müssen (falls genannt) dazu passen
const anschrift = text => normal(text).replace(/str\b/g, 'strasse');
export function hatAdresse(e, gesucht) {
  const [, strasse, nummern] = /^(.*?)\s+(\d+\s?[a-z]?(?:\s*[-–/,;+]\s*\d+\s?[a-z]?)*)$/i.exec(e.s ?? '') ?? [];
  const [, wo, nr, rest = ''] = /^(\D+?) (\d{1,4}[a-z]?)(?: (.*))?$/.exec(anschrift(gesucht)) ?? [];
  if (!strasse || !wo || anschrift(strasse) !== wo) return false;
  // "3/4" und "3, 5" sind einzelne Nummern, "2-6" ist ein Bereich
  const passt = nummern.split(/[/,;+]/).some(teil => {
    const [a, b] = teil.split(/[-–]/).map(x => x.replace(/\s/g, '').toLowerCase());
    return b ? parseInt(nr) >= parseInt(a) && parseInt(nr) <= parseInt(b) : a === nr;
  });
  const dazu = normal([e.z, e.o, e.t].filter(Boolean).join(' ')).split(' ');
  return passt && rest.split(' ').filter(w => w && !/^\d{1,3}[a-z]?$/.test(w)).every(w => dazu.includes(w));
}

// ---------- Treffer bauen ----------
const leer = { strasse: null, plz: null, stadt: null, stadtteil: null, luftlinie: null, fahrstrecke: null, fahrzeit: null, offen: null, oeffnung: null, lade: null, erreichbar: null };

// Bei Säulen, Parkplätzen usw. ist der Betreiber nicht der Name: "Ladestation (Stadtwerke)"
function ohneName(k, betreiber) {
  const art = EINZAHL[k] || kat(k)?.name;
  if (!betreiber) return art || 'Ort';
  return art && ['laden', 'parkplatz', 'toilette', 'geldautomat'].includes(k) ? `${art} (${betreiber})` : betreiber;
}

function ausEintrag(e, g) {
  const k = [e.k].flat().filter(Boolean);
  return {
    ...leer, id: e.i, name: e.n || e.m || ohneName(k[0], e.b), kategorie: k[0] ?? null, kategorien: k, punkt: e.p,
    strasse: e.s ?? null, plz: e.z ?? null, stadt: e.o ?? null, stadtteil: e.t ?? null, oeffnung: e.h ?? null, quelle: 'osm', guete: g,
    lade: k.includes('laden') ? bewerteLaden(e.st) : null, unbenannt: !e.n && !e.m,
    ...(e.kunden ? { kunden: true } : {}), ...(e.gebuehr ? { gebuehr: e.gebuehr } : {}),
  };
}
function ausPhoton(f) {
  const p = f.properties, str = [p.street, p.housenumber].filter(Boolean).join(' ') || null;
  const k = kategorienVon({ [p.osm_key]: p.osm_value, name: p.name });
  return {
    ...leer, id: String(p.osm_type ?? '').toLowerCase() + p.osm_id, kategorie: k[0] ?? null, kategorien: k, punkt: f.geometry.coordinates,
    name: p.name || EINZAHL[k[0]] || str || [p.postcode, p.city].filter(Boolean).join(' ') || 'Ort',
    strasse: str ?? (p.osm_key === 'highway' ? p.name ?? null : null), plz: p.postcode ?? null, stadt: p.city ?? p.county ?? null,
    stadtteil: p.district ?? p.locality ?? null, quelle: 'photon', unbenannt: !p.name,
    hausnummer: p.housenumber ?? null, strassenTreffer: p.osm_key === 'highway',
    lade: k.includes('laden') ? bewerteLaden(null) : null,
  };
}
function ausNominatim(r) {
  const a = r.address ?? {};
  const t = ausPhoton({ geometry: { coordinates: [Number(r.lon), Number(r.lat)] }, properties: {
    osm_type: r.osm_type?.[0], osm_id: r.osm_id, osm_key: r.category, osm_value: r.type, name: r.name || undefined, street: a.road, housenumber: a.house_number,
    postcode: a.postcode, city: a.city ?? a.town ?? a.village, district: a.suburb } });
  return { ...t, quelle: 'nominatim' };
}
const alsEintrag = t => ({ n: t.name, s: t.strasse, o: t.stadt, t: t.stadtteil, z: t.plz, k: t.kategorien });

// Doppelte zusammenfassen (Punkt und Fläche desselben Ladens, mehrere Plätze einer Halle, beide Quellen)
function ohneDoppelte(liste) {
  const aus = [], gitter = new Map();
  const zelle = (p, dx = 0, dy = 0) => `${Math.floor(p[0] / .006) + dx}_${Math.floor(p[1] / .004) + dy}`; // rund 400 m
  for (const t of liste) {
    const name = t.unbenannt ? '' : normal(t.name);
    let gleich = null;
    for (let dx = -1; dx <= 1 && !gleich; dx++) for (let dy = -1; dy <= 1 && !gleich; dy++) {
      gleich = gitter.get(zelle(t.punkt, dx, dy))?.find(a => {
        if (a.id === t.id) return true;
        // Zwei Säulen nebeneinander mit verschiedenen Steckern bleiben zwei: sonst fährt man umsonst hin
        if (a.lade && t.lade && a.quelle === t.quelle && a.lade.stecker.join() !== t.lade.stecker.join()) return false;
        const m = abstand(a.punkt, t.punkt), aName = a.unbenannt ? '' : normal(a.name);
        const art = a.kategorie === t.kategorie || a.kategorien.some(k => t.kategorien.includes(k));
        if (name && aName) return (name === aName && m < (t.strassenTreffer ? 400 : 150)) || (art && m < 100 && (name.startsWith(aName + ' ') || aName.startsWith(name + ' ')));
        return art && m < (name || aName ? 80 : 60);
      });
    }
    if (gleich) { // der erste Treffer bleibt, Lücken werden gefüllt
      if (gleich.unbenannt && !t.unbenannt) Object.assign(gleich, { name: t.name, unbenannt: false });
      for (const k of ['strasse', 'plz', 'stadt', 'stadtteil', 'oeffnung']) gleich[k] ??= t[k];
      if (gleich.lade?.stufe === 'unbekannt' && t.lade) gleich.lade = t.lade;
      continue;
    }
    aus.push(t);
    const z = zelle(t.punkt);
    (gitter.get(z) || gitter.set(z, []).get(z)).push(t);
  }
  return aus;
}

// ---------- Rangfolge ----------
const STRAFE = { passt: -3, adapter: 1, unbekannt: 1.5, nicht: 8 }; // Rocks-e: die Haushaltssteckdose zählt mehr als die Nähe
const NAH = 10000, FERN = 50000; // m
function rang(t) {
  const m = t.fahrzeit != null ? t.fahrzeit * 9 : t.abstand; // Fahrzeit (s) bei rund 9 m/s als Weg
  // "offen" gewünscht: nah und sicher offen, dann nah und unbekannt, dann weiter weg; Fernes immer ganz hinten
  const stufe = !t.nurOffen || t.offen === false ? 0 : (t.abstand ?? 0) <= NAH ? (t.offen ? 300 : 200) : t.offen ? 100 : 50;
  return stufe - (t.fern ? 1000 : 0) + 10 * (t.guete ?? 1) - (m == null ? 0 : Math.log2(1 + m / 1000)) - (t.erreichbar === false ? 5 : 0)
    - (t.offen === false ? 1.5 : 0) - (STRAFE[t.lade?.stufe] ?? 0);
}
const erreichbar = (t, reichweiteM) => {
  const m = t.fahrstrecke ?? (t.luftlinie != null ? t.luftlinie * UMWEG : null);
  return reichweiteM != null && m != null ? m <= reichweiteM : null;
};
// Neu ordnen, z. B. wenn echte Fahrzeiten da sind
export const ordneTreffer = liste => [...liste].sort((a, b) => rang(b) - rang(a));

const kasten = ([lon, lat], r) => {
  const dy = r / 110540, dx = r / (111320 * Math.cos(lat * Math.PI / 180));
  return [lon - dx, lat - dy, lon + dx, lat + dy];
};
const imKasten = ([x, y], [w, s, o, n]) => x >= w && x <= o && y >= s && y <= n;

export function baueSuche({ hole = netzHole, lade = ladeEigene, jetzt = Date.now, gilt = zeitenGilt } = {}) {
  let standDatei = null, tabellenDatei = null, photonAus = 0, photonFehler = null;
  const kacheln = new Map(), antworten = new Map();

  // ---------- Ortsverzeichnis ----------
  async function stand() {
    standDatei ??= lade('./daten/stand.json');
    const s = await standDatei;
    if (!s?.kacheln?.orte) { standDatei = null; return null; }
    return s;
  }
  // Städte, Stadtteile und PLZ mit Mittelpunkt (werkzeug/baue-ortsnamen.mjs); null, wenn es die Datei nicht gibt
  async function tabelle() {
    tabellenDatei ??= Promise.resolve(lade('./daten/ortsnamen.json')).catch(() => null);
    const t = await tabellenDatei;
    if (!t?.orte || !t.plz) { tabellenDatei = null; return null; }
    return t;
  }
  function kachel(name) {
    if (!kacheln.has(name)) kacheln.set(name, lade(`./daten/orte/${name}.json`).then(j => {
      if (!j) { kacheln.delete(name); return null; } // beim nächsten Mal neu versuchen
      return Array.isArray(j) ? j : j.orte ?? j.eintraege ?? [];
    }));
    return kacheln.get(name);
  }
  async function eintraege(s, kaesten, hinweise) {
    const namen = s.kacheln.orte.filter(n => {
      const [x, y] = n.split('_').map(Number);
      return kaesten.some(([w, sued, o, nord]) => (x + 1) * .3 > w && x * .3 < o && (y + 1) * .2 > sued && y * .2 < nord);
    });
    const teile = await Promise.all(namen.map(kachel));
    if (teile.includes(null) && !hinweise.some(h => h.startsWith('Ein Teil'))) hinweise.push('Ein Teil des Ortsverzeichnisses ließ sich nicht laden.');
    return teile.flatMap(t => t ?? []);
  }
  const inRegion = (s, p) => { const [sued, west, nord, ost] = s.region ?? [-90, -180, 90, 180]; return imKasten(p, [west, sued, ost, nord]); };

  // Einträge, die zur verstandenen Anfrage passen
  function passende(liste, v, anfrage = '') {
    if (v.nurKategorie) {
      // "Rathaus Castrop-Rauxel": der genaue Name zuerst; unter "Rathaus und Ämter" zählt, was so heißt
      const rathaus = v.kategorie === 'rathaus' && normal(anfrage).includes('rathaus');
      return liste.filter(e => e.k && gehoertZu(e.k, v.kategorie)).map(e => ausEintrag(e,
        v.ort && guete(e, anfrage) >= .92 ? 1.6 : rathaus && !felder(e).worte.some(w => w.includes('rathaus')) ? .7 : 1));
    }
    let aus = [];
    for (const e of liste) {
      let g = guete(e, v.text);
      if (!g) continue;
      // Wer "REWE" sucht, will den Markt, nicht den Parkplatz oder die Toilette gleichen Namens
      if ([e.k].flat().every(k => ['parkplatz', 'toilette', 'geldautomat'].includes(k)) && !normal(v.text).split(' ').some(w => wortFuer(w, e.k))) g *= .6;
      aus.push(ausEintrag(e, g));
    }
    if (!aus.length) for (const e of liste) if (aehnlich(e, v.text)) aus.push(ausEintrag(e, .4));
    return aus;
  }

  // Ort oder PLZ aus der Tabelle -> { name, punkt, plz, stadt, stadtteil } oder null
  function ausTabelle(t, name, bezug) {
    if (!t || !name) return null;
    if (/^\d{5}$/.test(name)) {
      const p = t.plz[name];
      return p ? { name: [name, p[2]].filter(Boolean).join(' '), punkt: [p[0], p[1]], plz: name, stadt: p[2], stadtteil: null } : null;
    }
    const q = normal(name), da = t.orte.filter(o => normal(o[0]) === q);
    // Städte gehen vor; gleichnamige Stadtteile ("Mitte"): der nächste, sonst der größte
    const o = da.find(x => !x[3]) ?? (bezug ? da.sort((a, b) => abstand(bezug, [a[1], a[2]]) - abstand(bezug, [b[1], b[2]])) : da)[0];
    return o ? { name: o[0], punkt: [o[1], o[2]], plz: null, stadt: o[3] ?? o[0], stadtteil: o[3] ? o[0] : null } : null;
  }

  // ---------- Photon ----------
  async function photon(pfad, werte, signal, geduld = GEDULD.allein) {
    const url = `${PHOTON}${pfad}?${new URLSearchParams(werte)}`, alt = antworten.get(url);
    if (alt && jetzt() - alt.zeit < KURZ) return alt.daten;
    if (jetzt() < photonAus) throw photonFehler; // gerade ausgefallen: gar nicht erst warten
    const merke = e => { photonAus = jetzt() + GEDULD.pause; photonFehler = e; return e; };
    let a;
    try { a = await hole(url, { signal, limit: geduld }); }
    catch (e) { signal?.throwIfAborted(); throw merke(e); }
    if (!a.ok) {
      const e = new Error(a.status === 429 ? 'Die Online-Suche ist gerade überlastet.' : 'Die Online-Suche antwortet gerade nicht.');
      throw a.status === 429 || a.status >= 500 ? merke(e) : e;
    }
    const daten = JSON.parse(a.text).features ?? [];
    antworten.set(url, { zeit: jetzt(), daten });
    if (antworten.size > 50) antworten.delete(antworten.keys().next().value);
    return daten;
  }
  // Der Standort geht nur grob hinaus: 2 Stellen (rund 1 km) für die Reihenfolge, 3 (rund 100 m) für "in der Nähe"
  const nahBei = (p, stellen = 2) => p ? [['lon', p[0].toFixed(stellen)], ['lat', p[1].toFixed(stellen)]] : [];
  const sucheText = (q, bezug, signal, mehr = [], geduld) => photon('/api', [['q', q], ['lang', 'de'], ['limit', '15'], ...nahBei(bezug),
    ...(bezug ? [['location_bias_scale', '0.2']] : []), ...mehr], signal, geduld);

  async function photonKategorie(id, bezug, signal, geduld) {
    const k = kat(id);
    if (k.photon.length) {
      const f = await photon('/reverse', [...nahBei(bezug, 3), ['radius', '50'], ['limit', '30'], ['lang', 'de'], ...k.photon.map(t => ['osm_tag', t])], signal, geduld);
      return f.map(ausPhoton).map(t => ({ ...t, kategorie: id, kategorien: [...new Set([id, ...t.kategorien])], guete: 1,
        lade: id === 'laden' ? bewerteLaden(null) : null }));
    }
    const wort = normal(k.suchwort ?? k.name);
    return (await sucheText(k.suchwort ?? k.name, bezug, signal, [], geduld)).map(ausPhoton)
      .filter(t => gehoertZu(t.kategorien, id) || normal(t.name).includes(wort))
      .map(t => ({ ...t, kategorie: id, kategorien: [...new Set([id, ...t.kategorien])], guete: 1 }));
  }

  async function nominatim(q, bezug, signal) {
    const werte = new URLSearchParams({ q, format: 'jsonv2', addressdetails: '1', limit: '10', 'accept-language': 'de' });
    if (bezug) { const [w, s, o, n] = kasten(bezug, 50000); werte.set('viewbox', [w, n, o, s].map(x => x.toFixed(2)).join(',')); } // bevorzugt, nicht begrenzt
    const url = `${NOMINATIM}?${werte}`, alt = antworten.get(url);
    if (alt && jetzt() - alt.zeit < KURZ) return alt.daten;
    const a = await hole(url, { signal, limit: 8000 });
    if (!a.ok) throw new Error('Auch die Ersatz-Suche antwortet gerade nicht.');
    const daten = JSON.parse(a.text);
    antworten.set(url, { zeit: jetzt(), daten });
    return daten;
  }

  // ersatz = true: fällt Photon aus, einmal Nominatim fragen
  async function photonName(v, bezug, signal, hinweise, ersatz = false, geduld) {
    let liste;
    try { liste = (await sucheText(v.text, bezug, signal, [], geduld)).map(ausPhoton); }
    catch (e) {
      signal?.throwIfAborted();
      if (!ersatz) throw e;
      liste = (await nominatim(v.text, bezug, signal)).map(ausNominatim);
      hinweise.push('Die Online-Suche war nicht erreichbar, Treffer von der Ersatz-Suche (Nominatim).');
    }
    liste.forEach((t, i) => { t.guete = v.adresse ? .9 - i / 100 : Math.max(guete(alsEintrag(t), v.text), .3); });
    if (v.adresse && /\d+\s?[a-z]?\b/i.test(v.text.replace(/\b\d{5}\b/, '')) && liste.length && !liste.some(t => t.hausnummer))
      hinweise.push('Diese Hausnummer kennt die Online-Suche nicht – gefunden ist nur die Straße.');
    return liste;
  }

  // Ausdrücklich genannter Ort -> { name, punkt } oder null. Eigene Daten zuerst, ganz lädt nur eine abgeschickte Suche.
  async function findeOrt(ort, bezug, s, t, signal, hinweise, abgeschickt) {
    const bekannt = ausTabelle(t, ort, bezug);
    if (bekannt) return bekannt;
    const stadt = ORTE.find(o => normal(o) === normal(ort));
    const imVerzeichnis = async mindestens => {
      if (stadt || !s) return null;
      const kaesten = [...(bezug ? [kasten(bezug, 25000)] : []), ...(abgeschickt ? [ALLES] : [])];
      for (const k of kaesten) {
        const gut = (await eintraege(s, [k], hinweise)).map(e => [e, guete(e, ort)]).filter(([, g]) => g >= mindestens)
          .sort((a, b) => b[1] - a[1] || (bezug ? abstand(bezug, a[0].p) - abstand(bezug, b[0].p) : 0));
        if (gut.length) return { name: gut[0][0].n ?? ort, punkt: gut[0][0].p };
      }
      return null;
    };
    // erst der genaue Name, dann Photon, zuletzt ungefähr passende Namen
    const genau = await imVerzeichnis(1);
    if (genau) return genau;
    let fehler = null;
    try {
      const f = (await sucheText(stadt ?? ort, bezug, signal, stadt ? [['osm_tag', 'place']] : []))[0];
      if (f) return { name: stadt ?? f.properties.name ?? ort, punkt: f.geometry.coordinates };
    } catch (e) { signal?.throwIfAborted(); fehler = e; }
    const etwa = await imVerzeichnis(.65);
    if (etwa) return etwa;
    if (fehler) throw fehler;
    return null;
  }

  // ---------- Suchen ----------
  // ausschnitt = [süd, west, nord, ost] wie die Region in stand.json ("in diesem Kartenausschnitt suchen")
  async function finde(anfrage, { mitte = null, mitteArt = null, ausschnitt = null, kategorie = null, signal, reichweiteM = null, abgeschickt = false } = {}) {
    signal?.throwIfAborted();
    const hinweise = [], quellen = [];
    const [s, t] = await Promise.all([stand(), tabelle()]);
    signal?.throwIfAborted();
    let v = verstehe(anfrage);
    // PLZ ohne Hausnummer ("44787", "Apotheke 44787"): die PLZ ist der genannte Ort
    const plz = /\b\d{5}\b/.exec(String(anfrage))?.[0];
    if (plz && t?.plz[plz]) {
      const rest = String(anfrage).replace(plz, ' ').replace(/[,\s]+/g, ' ').trim();
      if (!/\d/.test(rest)) {
        v = { ...verstehe(rest), ort: plz };
        if (ausTabelle(t, v.text)) v.text = ''; // "44787 Bochum"
      }
    }
    // Stadtteil am Ende ("Padel Eving"), sofern davor eine Kategorie oder Marke steht
    if (t && !v.ort && !v.nurKategorie && !v.adresse) {
      const worte = v.text.split(/\s+/);
      for (const l of [2, 1]) {
        if (worte.length <= l || !ausTabelle(t, worte.slice(-l).join(' '))) continue;
        const vorn = worte.slice(0, -l).join(' '), davor = verstehe(vorn);
        if (davor.nurKategorie || davor.marke || bekannterBegriff(vorn)) { v = { ...davor, ort: worte.slice(-l).join(' ') }; break; }
      }
    }
    if (kategorie) {
      const ort = v.ort ?? ((ORTE.find(o => normal(o) === normal(v.text)) || ausTabelle(t, v.text)?.name) ?? null);
      v = { ...v, ort, kategorie, nurKategorie: true, auswahlKategorien: [], text: '', marke: null, adresse: false, unscharf: false };
    }
    let ort = null;
    const antwort = (treffer, radius = null) => ({
      treffer, radius, hinweise, quellen, mitteArt: mitte ? mitteArt : null, auswahlKategorien: v.auswahlKategorien,
      verstanden: { text: v.text || kat(v.kategorie)?.name || '', kategorie: v.nurKategorie ? v.kategorie : null, ort: ort?.name ?? null, ortPunkt: ort?.punkt ?? null, korrigiert: v.korrigiert, nurOffen: v.nurOffen },
    });
    if (!v.text && !v.kategorie && !v.ort) return antwort([]);

    const viereck = ausschnitt ? [ausschnitt[1], ausschnitt[0], ausschnitt[3], ausschnitt[2]] : null;
    const ohneOrt = viereck ? [(viereck[0] + viereck[2]) / 2, (viereck[1] + viereck[3]) / 2] : mitte;
    let online = null; // letzter Fehler der Online-Suche
    const versuche = async f => {
      if (online) return null; // nicht zweimal auf die Zeitgrenze warten
      try {
        const x = await f(), name = x?.[0]?.quelle === 'nominatim' ? 'Nominatim' : 'Photon';
        if (!quellen.includes(name)) quellen.push(name);
        return x;
      }
      catch (e) { signal?.throwIfAborted(); online = e; return null; }
    };
    if (v.ort) {
      ort = ausTabelle(t, v.ort, ohneOrt) ?? await versuche(() => findeOrt(v.ort, ohneOrt, s, t, signal, hinweise, abgeschickt));
      if (!ort) {
        hinweise.push(`Den Ort „${v.ort}“ habe ich nicht gefunden.`);
        v = { ...v, ort: null, nurKategorie: !!kategorie, text: kategorie ? '' : String(anfrage).trim() };
      }
    }
    // Mehrdeutig ("Laden"): erst nachfragen
    if (!v.text && !v.kategorie && v.auswahlKategorien.length) return antwort([]);
    const bezug = ort?.punkt ?? ohneOrt;
    const rahmen = ort ? null : viereck;
    if (!bezug) {
      if (v.nurKategorie) { hinweise.push('Ohne Standort brauche ich einen Ort, zum Beispiel „Apotheke Herne“.'); return antwort([]); }
      hinweise.push('Standort unbekannt: Treffer ohne Entfernung.');
    } else if (!ort && !viereck && mitteArt === 'zuletzt') hinweise.push('Entfernungen ab deinem letzten bekannten Standort.');

    let liste = [], radius = null;
    const drin = !!s && (!bezug || inRegion(s, bezug));
    if (!s) hinweise.push('Ortsverzeichnis nicht verfügbar: nur Online-Suche, Kategorien sind lückenhaft, ohne Öffnungszeiten und Steckdosen.');
    else if (!drin) hinweise.push('Außerhalb der Region mit Ortsverzeichnis: Treffer vor allem aus der Online-Suche.');
    // Nur ein Ort genannt ("Herne", "Habinghorst", "44787"): der Ort selbst steht oben
    const platz = v.nurKategorie || v.adresse ? null : v.text ? ausTabelle(t, v.text, bezug) : ort && ausTabelle(t, v.ort, bezug);
    if (s && !v.adresse && (v.text || v.nurKategorie)) {
      // Sieht die Korrektur nach einem echten Namen aus, gewinnt der Name
      if (v.unscharf && bezug) {
        const nah = await eintraege(s, [kasten(bezug, 25000)], hinweise);
        if (nah.some(e => guete(e, anfrage) >= .92)) v = { ...v, text: String(anfrage).trim(), kategorie: null, nurKategorie: false, marke: null, korrigiert: null };
      }
      const radien = rahmen ? [null] : !bezug ? (abgeschickt ? [Infinity] : []) : v.nurKategorie ? RADIEN : abgeschickt ? [...RADIEN, Infinity] : RADIEN_TIPPEN;
      for (const r of radien) {
        const k = r === null ? rahmen : r === Infinity ? ALLES : kasten(bezug, r);
        liste = passende(await eintraege(s, [k], hinweise), v, anfrage);
        if (r !== null && r !== Infinity) liste = liste.filter(t => abstand(bezug, t.punkt) <= r);
        radius = Number.isFinite(r) ? r : null;
        signal?.throwIfAborted();
        if (v.nurOffen) for (const t of liste) if (t.oeffnung) t.offen = gilt(t.oeffnung, jetzt()).offen;
        // beim Laden weitersuchen, bis auch eine Haushaltssteckdose dabei ist (höchstens bis 25 km)
        const ladenFehlt = v.kategorie === 'laden' && r < 25000 && r !== null && !liste.some(t => t.lade.stufe === 'passt');
        if (!ladenFehlt && liste.filter(t => t.guete >= .65 && t.lade?.stufe !== 'nicht' && (!v.nurOffen || t.offen === true)).length >= GENUG) break;
        if (v.nurOffen && r >= 25000) break; // nicht immer weiter, nur um Offenes zu finden
        if (!v.nurKategorie && r >= 25000 && liste.some(t => t.guete >= .85)) break; // der Name ist gefunden, nicht alles laden
      }
      if (liste.length) quellen.push('Ortsverzeichnis');
    }

    if (platz) {
      liste.unshift({ ...leer, id: 'ort:' + platz.name, name: platz.name, kategorie: null, kategorien: [], punkt: platz.punkt, plz: platz.plz, stadt: platz.stadt, stadtteil: platz.stadtteil, quelle: 'osm', guete: 2 });
      if (!quellen.includes('Ortsverzeichnis')) quellen.push('Ortsverzeichnis');
    }
    // Ohne Tabelle: eine eingetippte Stadt erfragen
    const stadt = !platz && !v.nurKategorie && !v.ort && ORTE.find(o => normal(o) === normal(v.text));
    if (stadt) {
      const mehr = await versuche(() => sucheText(stadt, bezug, signal, [['osm_tag', 'place']]));
      if (mehr?.length) liste = [{ ...ausPhoton(mehr[0]), guete: 2 }, ...liste];
    }

    // Adressen stehen oft im Verzeichnis: dann muss niemand warten
    let adresseDa = false;
    if (v.adresse && s) {
      const worte = String(anfrage).split(/[\s,]+/);
      const nahe = (ausTabelle(t, plz) ?? ausTabelle(t, worte.at(-1), bezug))?.punkt ?? bezug;
      for (const k of [...(nahe ? [kasten(nahe, 5000), kasten(nahe, 25000)] : []), ...(abgeschickt ? [ALLES] : [])]) {
        const da = (await eintraege(s, [k], hinweise)).filter(e => hatAdresse(e, v.text)).map(e => ausEintrag(e, 1));
        signal?.throwIfAborted();
        if (!da.length) continue;
        liste = da;
        adresseDa = true;
        quellen.push('Ortsverzeichnis');
        break;
      }
    }

    // Reicht das Eigene, wird nicht gefragt. Abgeschickt darf Photon Namen noch ergänzen.
    const gut = liste.filter(t => t.guete >= .8).length;
    const reicht = v.adresse ? adresseDa : !drin ? false : platz ? true : v.nurKategorie ? liste.length > 0
      : gut > 0 && (!abgeschickt || !!v.marke || gut >= GENUG);
    if (!reicht && (v.text || v.nurKategorie)) {
      const geduld = liste.length ? GEDULD.ergaenzend : GEDULD.allein;
      const ersatz = abgeschickt && !liste.some(t => t.guete >= .65);
      const mehr = await versuche(() => v.nurKategorie ? photonKategorie(v.kategorie, bezug, signal, geduld) : photonName(v, bezug, signal, hinweise, ersatz, geduld));
      if (mehr) liste = [...liste, ...mehr];
    }
    if (!liste.length && !abgeschickt && s && v.text && !online) hinweise.push('Mit „Suchen“ wird auch weiter weg gesucht.');
    signal?.throwIfAborted();
    if (online) hinweise.push(liste.length ? 'Online-Suche gerade nicht erreichbar – Treffer nur aus dem Ortsverzeichnis.'
      : online.name === 'TimeoutError' || online.name === 'TypeError' ? 'Keine Verbindung zur Online-Suche. Prüfe das Internet und versuche es noch einmal.' : online.message);

    if (rahmen) liste = liste.filter(t => imKasten(t.punkt, rahmen));
    if (liste.some(t => t.guete >= .65)) liste = liste.filter(t => t.guete > .3);
    const zeit = jetzt();
    for (const t of liste) {
      t.luftlinie = mitte ? abstand(mitte, t.punkt) : null;
      t.abstand = bezug ? abstand(bezug, t.punkt) : null;
      if (ort) t.abstandOrt = t.abstand;
      if (t.oeffnung) t.offen = gilt(t.oeffnung, zeit).offen;
      t.erreichbar = erreichbar(t, reichweiteM);
      if (v.nurOffen) t.nurOffen = true;
    }
    // Allgemeine Suchen (Kategorie, Marke): nichts Fernes, solange es Nahes gibt. Sonst höchstens nach hinten.
    const allgemein = v.nurKategorie || !!v.marke || bekannterBegriff(v.text);
    if (bezug && !v.adresse) for (const t of liste) if (t.abstand > FERN && (allgemein || t.guete < 1)) t.fern = true;
    if (allgemein && liste.some(t => !t.fern)) liste = liste.filter(t => !t.fern);
    if (v.nurOffen && liste.length) {
      if (liste.some(t => t.offen !== false)) liste = liste.filter(t => t.offen !== false);
      else hinweise.push('Gerade hat hier laut Daten nichts davon offen.');
      if (!liste.some(t => t.offen === true)) hinweise.push('Ob offen ist, weiß die App hier nicht.');
      else if (liste.some(t => t.offen === null)) hinweise.push('Treffer ohne Angabe sind nicht sicher offen.');
    }
    // erst ordnen, dann zusammenfassen: so bleibt von Doppelten der beste
    liste = ohneDoppelte(ordneTreffer(liste)).slice(0, MAX_TREFFER);
    if (!liste.length && !online) hinweise.push('Nichts gefunden.');
    if (v.nurKategorie && v.kategorie === 'laden' && liste.length) hinweise.push('Dein Auto lädt an der Haushaltssteckdose, an Typ-2-Säulen nur mit Adapter.');
    return antwort(liste, radius);
  }

  // ---------- Echte Fahrzeiten, nur für die besten, nacheinander ----------
  async function fahrzeiten(treffer, start, { berechne, vmax = 45, faktor = 1, anzahl = 3, signal, beiTreffer, gesperrt = [], art, reichweiteM = null } = {}) {
    const aus = [...treffer];
    if (!start || !berechne) return aus;
    for (let i = 0; i < Math.min(anzahl, 5, aus.length); i++) {
      signal?.throwIfAborted(); // die Neuberechnung der Fahrt geht vor
      let weiter = true;
      try {
        const s = await berechne(start, aus[i].punkt, vmax, { signal, gesperrt, art });
        aus[i] = { ...aus[i], fahrstrecke: s.laenge, fahrzeit: s.dauer * faktor, routeFehler: null };
        aus[i].erreichbar = erreichbar(aus[i], reichweiteM);
      } catch (e) {
        signal?.throwIfAborted();
        aus[i] = { ...aus[i], routeFehler: e.message };
        weiter = ['gesperrt', 'keine-strasse', 'verboten'].includes(e.art); // sonst ist der Dienst weg
      }
      beiTreffer?.(aus[i], i);
      if (!weiter) break;
    }
    return aus;
  }

  // ---------- Entlang der Strecke ----------
  // -> Treffer + { umwegM, umwegS, ankunft }, kleinster Umweg zuerst; dazu .hinweise am Array
  async function entlang(anfrage, { strecke, abMeter = 0, berechne, vmax = 45, faktor = 1, zwischen = [], gesperrt = [], anzahl = 3, kategorie = null, signal, reichweiteM = null, beiTreffer } = {}) {
    signal?.throwIfAborted();
    const hinweise = [], aus = Object.assign([], { hinweise });
    let v = verstehe(anfrage);
    if (kategorie) v = { ...v, kategorie, nurKategorie: true };
    else if (v.ort) v = { ...v, nurKategorie: false, text: String(anfrage).trim() }; // unterwegs zählt die Strecke
    if (!v.text && !v.nurKategorie) { if (v.auswahlKategorien.length) aus.auswahlKategorien = v.auswahlKategorien; return aus; }

    const punkte = [punktBei(strecke, abMeter)];
    for (let m = abMeter + 1000; m < strecke.laenge; m += 1000) punkte.push(punktBei(strecke, m));
    punkte.push(strecke.punkte.at(-1));
    const s = await stand();
    let alle = [];
    if (s && punkte.every(p => inRegion(s, p))) alle = passende(await eintraege(s, punkte.map(p => kasten(p, 5000)), hinweise), v);
    else {
      hinweise.push('Ohne Ortsverzeichnis: entlang der Strecke nur grob online gesucht.');
      for (const i of new Set([.25, .5, .75].map(a => Math.round((punkte.length - 1) * a)))) {
        try { alle.push(...(v.nurKategorie ? await photonKategorie(v.kategorie, punkte[i], signal) : await photonName(v, punkte[i], signal, hinweise))); }
        catch (e) { signal?.throwIfAborted(); hinweise.push(e.message); break; }
      }
    }
    signal?.throwIfAborted();
    const [w0, s0, o0, n0] = punkte.reduce(([w, su, o, n], [x, y]) => [Math.min(w, x), Math.min(su, y), Math.max(o, x), Math.max(n, y)], [180, 90, -180, -90]);
    const rahmen = [w0 - .08, s0 - .05, o0 + .08, n0 + .05], zeit = jetzt();
    let nah = alle.filter(t => t.guete >= .65 && t.lade?.stufe !== 'nicht' && imKasten(t.punkt, rahmen)).map(t => {
      const p = projiziere(strecke, t.punkt, abMeter);
      return { ...t, seitlich: p.abstand, meter: p.meter, offen: t.oeffnung ? gilt(t.oeffnung, zeit).offen : null };
    });
    nah = nah.filter(t => t.meter >= abMeter - 200); // schon vorbei
    if (v.nurOffen) nah = nah.filter(t => t.offen !== false);
    for (const grenze of [1000, 2500, 5000]) {
      const eng = nah.filter(t => t.seitlich <= grenze);
      if (eng.length >= anzahl || grenze === 5000) { nah = eng; break; }
    }
    // geschlossene und unpassende Ladestationen nach hinten
    const vorab = t => t.seitlich * 2 + (t.offen === false ? 3000 : 0) + Math.max(0, STRAFE[t.lade?.stufe] ?? 0) * 1000;
    const beste = ohneDoppelte(nah.sort((a, b) => vorab(a) - vorab(b))).slice(0, Math.min(anzahl, 5));
    if (!beste.length) { hinweise.push('Entlang der restlichen Strecke nichts Passendes gefunden.'); return aus; }

    const i = Math.max(1, strecke.meter.findIndex(m => m >= abMeter));
    const teil = (abMeter - strecke.meter[i - 1]) / (strecke.meter[i] - strecke.meter[i - 1] || 1);
    const restM = strecke.laenge - abMeter, restS = strecke.dauer - (strecke.zeit[i - 1] + teil * (strecke.zeit[i] - strecke.zeit[i - 1]));
    for (const t of beste) {
      signal?.throwIfAborted();
      try {
        const r = await berechne(punkte[0], punkte.at(-1), vmax, { zwischen: [t.punkt, ...zwischen], gesperrt, art: strecke.art, signal });
        const x = { ...t, luftlinie: abstand(punkte[0], t.punkt), umwegM: Math.max(0, r.laenge - restM), umwegS: Math.max(0, r.dauer - restS) * faktor, ankunft: zeit + r.dauer * faktor * 1000 };
        x.erreichbar = reichweiteM != null ? r.laenge <= reichweiteM : null;
        aus.push(x);
        beiTreffer?.(x, aus.length - 1);
      } catch (e) {
        signal?.throwIfAborted();
        if (!['gesperrt', 'keine-strasse', 'verboten'].includes(e.art)) { hinweise.push(e.message); break; }
      }
    }
    aus.sort((a, b) => a.umwegS - b.umwegS);
    return aus;
  }

  return { finde, fahrzeiten, entlang };
}

export const { finde, fahrzeiten, entlang } = baueSuche();
