// Bekannte Geschwindigkeitskontrollen als Information VOR der Fahrt.
// Nur die Ansicht darf dieses Modul laden. Tempo, Navigation, Ansagen und Verkehr kennen es nicht.
// Alle Texte aus den Quellen sind fremde Daten: nie als HTML einsetzen.
import { hole } from './netz.js';
import { abstand } from './strecke.js';

export const HINWEIS = 'Keine Meldung heißt nicht, dass keine Kontrolle stattfindet.';
const TAG = 86400000;

export const QUELLEN = {
  osm: { name: 'OpenStreetMap', lizenz: '© OpenStreetMap-Mitwirkende, ODbL', link: 'https://www.openstreetmap.org/copyright' },
  bottrop: { name: 'Stadt Bottrop', lizenz: 'Datenlizenz Deutschland – Zero 2.0', link: 'https://www.govdata.de/suche?q=Blitzerstandorte+Bottrop',
    daten: 'https://gis.bottrop.de/arcgis/services/Themenkarten/Blitzerstandorte/MapServer/WFSServer?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAME=Blitzerstandorte&outputFormat=GeoJSON' },
  essen: { name: 'Stadt Essen', lizenz: 'Datenlizenz Deutschland – Namensnennung 2.0 (govdata.de/dl-de/by-2-0), Daten umgeformt', link: 'https://opendata.essen.de/' },
};
// Für alles, was sich nicht zulässig maschinell lesen lässt
export const LINKS = [
  { titel: 'Offene Daten der Stadt Essen (Wochenlisten)', url: 'https://opendata.essen.de/' },
  { titel: 'Polizei NRW', url: 'https://polizei.nrw/' },
];

const zahl = w => Number.isFinite(w) ? w : null;
const punktOk = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] : null;
const text = w => { const s = String(w ?? '').trim(); return s && s !== 'null' ? s.slice(0, 120) : null; };
const HIMMEL = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
const himmel = g => HIMMEL[Math.round(g / 45) % 8];
const winkel = (a, b) => Math.abs((a - b + 540) % 360 - 180);

function stelle(f) {
  const s = { id: null, art: 'tempo', bestaetigt: false, zeitraum: null, strasse: null, ort: null, stadtteil: null, punkt: null,
    limit: null, richtung: null, quellen: [], stand: null, verlaesslichkeit: 'gemeinschaft', dauer: 'dauerhaft', widersprueche: [], ...f };
  if (s.widersprueche.length) s.verlaesslichkeit = 'widerspruechlich';
  s.unvollstaendig = [!s.punkt && 'Lage', s.limit == null && 'Tempo', !s.richtung && 'Richtung', s.dauer === 'moeglich' && 'Zeitraum'].filter(Boolean);
  return s;
}

// ---------- Quellen lesen ----------
export function ausOsm(daten, stand = null) {
  const liste = Array.isArray(daten) ? daten : daten?.eintraege;
  if (!Array.isArray(liste)) throw new Error('unbekanntes Format');
  const geraete = new Map(), aus = [], fertig = e => stelle({
    id: 'osm-' + e.i, art: e.a, strasse: text(e.s), ort: text(e.o), stadtteil: text(e.t), punkt: punktOk(e.p), limit: zahl(e.l),
    richtung: e.r != null ? 'Fahrtrichtung ' + himmel(e.r) : e.b != null ? 'Kamera blickt nach ' + himmel(e.b) : null,
    fahrtGrad: zahl(e.r), ...(e.e ? { ende: punktOk(e.e) } : {}), quellen: [QUELLEN.osm.name], stand, geraete: new Set([e.i]),
  });
  // Erst die Relationen (mehr Angaben), dann die Punkte, die in keiner stecken
  for (const e of liste.filter(e => e.i?.startsWith('r'))) {
    const ids = (e.g || []).map(g => g[0]);
    const alt = ids.map(i => geraete.get(i)).find(s => s && (e.r == null || s.fahrtGrad == null || winkel(e.r, s.fahrtGrad) <= 90));
    if (alt) { verschmelze(alt, fertig(e)); ids.forEach(i => { alt.geraete.add(i); geraete.set(i, alt); }); continue; }
    const s = fertig(e);
    ids.forEach(i => { s.geraete.add(i); geraete.set(i, s); });
    aus.push(s);
  }
  for (const e of liste.filter(e => e.i?.startsWith('n'))) {
    const s = geraete.get(e.i);
    if (s) verschmelze(s, { ...fertig(e), art: s.art }); else aus.push(fertig(e)); // die Relation bestimmt die Art
  }
  return aus.map(({ geraete: _, ...s }) => s);
}

export function ausBottrop(geo) {
  if (!Array.isArray(geo?.features)) throw new Error('unbekanntes Format');
  const stellen = []; let weggelassen = 0;
  for (const f of geo.features) {
    const e = f.properties || {}, fest = /station/i.test(e.Art), aktuell = e.Aktuelle_Standorte === 'aktuelle Standorte';
    if (!fest && !aktuell) continue; // frühere mobile Stellen
    if (!text(e['Straße'])) { weggelassen++; continue; }
    const tempi = String(e['zulässige_Geschwindigkeit']).match(/\d+/g);
    const richtung = text(e.Fahrtrichtung);
    stellen.push(stelle({
      id: 'bottrop-' + (e.OBJECTID ?? stellen.length), art: fest ? 'tempo' : 'mobil', bestaetigt: fest,
      strasse: [text(e['Straße']), text(e.Lage)].filter(Boolean).join(', '), ort: 'Bottrop', stadtteil: text(e.Ortsteil),
      punkt: punktOk(f.geometry?.coordinates), limit: tempi?.length === 1 ? +tempi[0] : null,
      richtung: richtung && 'Richtung ' + richtung, quellen: [QUELLEN.bottrop.name], verlaesslichkeit: 'amtlich',
      dauer: fest ? 'dauerhaft' : 'moeglich',
      widersprueche: fest && !aktuell ? ['Die Stadt führt diese feste Anlage als „nicht aktueller Standort“.'] : [],
    }));
  }
  return { stellen, weggelassen };
}

// Berliner Mitternacht eines Tages 'JJJJ-MM-TT' in ms
function mitternacht(tag, plus = 0) {
  const utc = Date.parse(tag + 'T00:00:00Z') + plus * TAG;
  const stunde = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' }).format(utc);
  return utc - stunde * 3600000;
}

export function ausEssen(daten, jetzt) {
  if (!Array.isArray(daten?.eintraege)) throw new Error('unbekanntes Format');
  const strassen = new Map();
  for (const e of daten.eintraege) {
    const name = text(e.strasse);
    if (!name || !/^\d{4}-\d\d-\d\d$/.test(e.tag)) continue; // ohne Datum keine Ankündigung
    const von = mitternacht(e.tag), bis = mitternacht(e.tag, 1);
    if (!(bis > jetzt) || von > jetzt + 14 * TAG) continue;
    const s = strassen.get(name) || { tage: new Set(), widerspruch: false };
    s.tage.add(e.tag); s.widerspruch ||= !!e.widerspruch;
    strassen.set(name, s);
  }
  return [...strassen].map(([name, s]) => {
    const tage = [...s.tage].sort();
    return stelle({
      id: 'essen-' + name + '-' + tage[0], art: 'mobil', bestaetigt: true, strasse: name, ort: 'Essen', tage,
      zeitraum: { von: mitternacht(tage[0]), bis: mitternacht(tage.at(-1), 1) }, dauer: 'begrenzt',
      quellen: [QUELLEN.essen.name], stand: zahl(daten.abgerufen), verlaesslichkeit: 'amtlich',
      widersprueche: s.widerspruch ? ['Wochentag und Datum passen in der Liste der Stadt nicht zusammen.'] : [],
    });
  });
}

// ---------- Zusammenführen ----------
function verschmelze(a, b) {
  if (a.limit != null && b.limit != null && a.limit !== b.limit) {
    a.widersprueche.push(`Tempo: ${a.quellen[0]} nennt ${a.limit}, ${b.quellen[0]} nennt ${b.limit} km/h.`);
  }
  const strittig = a.widersprueche.some(w => w.startsWith('Tempo:'));
  a.limit = strittig ? null : a.limit ?? b.limit;
  if (a.art !== b.art && [a.art, b.art].every(x => x === 'tempo' || x.startsWith('rotlicht'))) a.art = 'rotlicht-tempo';
  for (const k of ['strasse', 'ort', 'stadtteil', 'punkt', 'richtung', 'fahrtGrad', 'stand', 'ende']) if (a[k] == null && b[k] != null) a[k] = b[k];
  a.quellen = [...new Set([...a.quellen, ...b.quellen])];
  a.bestaetigt ||= b.bestaetigt;
  a.widersprueche = [...new Set([...a.widersprueche, ...b.widersprueche])];
  Object.assign(a, stelle({ ...a, verlaesslichkeit: b.verlaesslichkeit === 'amtlich' ? 'amtlich' : a.verlaesslichkeit }));
}

const fest = s => s.dauer === 'dauerhaft' && s.punkt;
// Zwei Angaben zur selben Anlage: nah beieinander, gleiche Art, Richtung nicht entgegengesetzt
function passend(a, b) {
  if (!fest(a) || !fest(b) || (a.art === 'abschnitt') !== (b.art === 'abschnitt')) return null;
  if (a.fahrtGrad != null && b.fahrtGrad != null && winkel(a.fahrtGrad, b.fahrtGrad) > 90) return null;
  const d = abstand(a.punkt, b.punkt);
  if (a.quellen.some(q => b.quellen.includes(q))) // gleiche Quelle: nur echte Doppeleinträge
    return d < 5 && a.art === b.art && a.limit === b.limit && a.richtung === b.richtung ? d : null;
  return d < 60 ? d : null;
}

// Reihenfolge zählt: die erste Quelle gibt die Angaben vor (amtliche zuerst übergeben)
export function fuehreZusammen(stellen) {
  const aus = [];
  for (const s of stellen) {
    let beste = null, naechste = Infinity;
    for (const a of aus) { const d = passend(a, s); if (d != null && d < naechste) { beste = a; naechste = d; } }
    if (beste) verschmelze(beste, s); else aus.push({ ...s, quellen: [...s.quellen], widersprueche: [...s.widersprueche] });
  }
  return aus.map(({ fahrtGrad: _, ...s }) => s);
}

// Abgelaufenes raus. Eine befristete Meldung ohne Enddatum gilt höchstens 14 Tage ab ihrem Stand.
export function bereinige(stellen, jetzt) {
  return stellen.filter(s => s.zeitraum ? s.zeitraum.bis > jetzt
    : s.dauer !== 'begrenzt' || (s.stand != null && jetzt - s.stand <= 14 * TAG));
}

// ---------- Laden ----------
const ausgegeben = new WeakMap(); // Fahrtsperre → herausgegebene Ergebnisse
function leeren(e) { e.gesperrt = true; e.stellen.length = 0; e.quellen.length = 0; e.links.length = 0; e.hinweise.splice(0, Infinity, HINWEIS); }
function merke(sperre, ergebnis) {
  let liste = ausgegeben.get(sperre);
  if (!liste) {
    ausgegeben.set(sperre, liste = new Set());
    sperre.beiSperre(() => { liste.forEach(leeren); liste.clear(); });
  }
  liste.add(ergebnis);
}
const zu = sperre => ({ gesperrt: true, grund: sperre?.grund ?? 'unbestaetigt', stellen: [], quellen: [], links: [], hinweise: [HINWEIS] });

export async function ladeMessstellen({ sperre, jetzt = Date.now(), signal, hole: holen = hole,
  speicher = globalThis.localStorage, basis = new URL('./daten/', import.meta.url).href } = {}) {
  if (!sperre?.offen) return zu(sperre);
  const abbruch = new AbortController();
  const abmelden = sperre.beiSperre(() => abbruch.abort(new Error('Fahrtsperre')));
  const beides = signal ? AbortSignal.any([signal, abbruch.signal]) : abbruch.signal;

  let abrufe = {};
  try { abrufe = JSON.parse(speicher?.getItem('45er.messstellen.abruf')) || {}; } catch { /* dann unbekannt */ }

  const json = async url => {
    const a = await holen(url, { signal: beides, cache: 'no-store' }); // nichts auf dem Gerät aufheben
    if (!a.ok) throw Object.assign(new Error('HTTP ' + a.status), { status: a.status });
    return JSON.parse(a.text);
  };
  const hinweise = [HINWEIS];
  const quelle = async (id, lies) => {
    const q = { name: QUELLEN[id].name, lizenz: QUELLEN[id].lizenz, link: QUELLEN[id].link, stand: null, abruf: abrufe[id] ?? null, zustand: 'ok' };
    let stellen = [];
    try {
      stellen = await lies(q);
      abrufe[id] = q.abruf;
    } catch (e) {
      if (beides.aborted) throw beides.reason;
      q.zustand = e.status === 404 && id !== 'bottrop' ? 'nicht eingerichtet' : 'fehler';
      hinweise.push(q.zustand === 'fehler' ? `${q.name}: Abruf fehlgeschlagen. Diese Angaben fehlen.` : `${q.name}: Daten sind in dieser App noch nicht enthalten.`);
    }
    return { q, stellen };
  };

  try {
    const teile = await Promise.all([
      quelle('bottrop', async q => {
        const { stellen, weggelassen } = ausBottrop(await json(QUELLEN.bottrop.daten));
        q.abruf = jetzt;
        if (weggelassen) hinweise.push(`Stadt Bottrop: ${weggelassen} Einträge ohne jede Angabe weggelassen.`);
        return stellen;
      }),
      quelle('essen', async q => {
        const daten = await json(basis + 'messstellen-termine.json');
        const stellen = ausEssen(daten, jetzt);
        q.stand = q.abruf = zahl(daten.abgerufen);
        if (!stellen.length) { q.zustand = 'veraltet'; hinweise.push('Stadt Essen: keine aktuelle Ankündigung geladen.'); }
        return stellen;
      }),
      quelle('osm', async q => {
        const daten = await json(basis + 'messstellen.json');
        const stand = await json(basis + 'stand.json').then(s => Date.parse(s.osmStand) || null, () => null);
        const stellen = ausOsm(daten, stand);
        q.stand = stand; q.abruf = jetzt;
        if (stand != null && jetzt - stand > 90 * TAG) q.zustand = 'veraltet';
        return stellen;
      }),
    ]);
    if (!sperre.offen) return zu(sperre);
    try { speicher?.setItem('45er.messstellen.abruf', JSON.stringify(abrufe)); } catch { /* nur Zeitstempel */ }
    hinweise.push('Angekündigte mobile Kontrollen liegen höchstens für Essen vor, ohne genaue Stelle. Kontrollen der Polizei fehlen.');
    const ergebnis = {
      gesperrt: false,
      stellen: bereinige(fuehreZusammen(teile.flatMap(t => t.stellen)), jetzt),
      quellen: teile.map(t => t.q),
      hinweise,
      links: LINKS.map(l => ({ ...l })),
    };
    merke(sperre, ergebnis);
    return ergebnis;
  } catch (e) {
    if (abbruch.signal.aborted) return zu(sperre);
    throw e;
  } finally { abmelden(); }
}
