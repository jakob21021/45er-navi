// Verkehr und Wetter: Baustellen, Sperrungen, Wetter- und Hochwasserwarnungen aus amtlichen offenen Daten.
// Nur Quellen ohne Schlüssel und Kosten, die direkt aus dem Browser gehen (CORS). Geprüft 2026-12-22, siehe bericht/verkehr.md.
// Meldungen über Geschwindigkeitskontrollen werden verworfen. Fremde Texte sind Daten, nie HTML.
import { hole } from './netz.js';
import { projiziere } from './strecke.js';

const MIN = 60000;
const PAUSE_NACH_FEHLER = MIN;
const HOECHSTALTER = 6 * 60 * MIN; // ältere Daten nach Ausfall nicht mehr zeigen

// ---------- Geometrie ----------
const GRAD = 111320; // Meter je Breitengrad
const abstand = (a, b) => Math.hypot((a[0] - b[0]) * GRAD * Math.cos(a[1] * Math.PI / 180), (a[1] - b[1]) * GRAD);
const istPunkt = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[0] > 5 && p[0] < 16 && p[1] > 47 && p[1] < 56;
const laengeVon = linie => linie.reduce((s, p, i) => i ? s + abstand(linie[i - 1], p) : 0, 0);

function proben(linie, schritt = 10) { // Punkte entlang der Linie, mit Meter ab Anfang
  const aus = [{ punkt: linie[0], meter: 0 }];
  let weg = 0;
  for (let i = 1; i < linie.length; i++) {
    const a = linie[i - 1], b = linie[i], l = abstand(a, b), n = Math.ceil(l / schritt);
    for (let k = 1; k <= n; k++) aus.push({ punkt: [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], meter: weg + l * k / n });
    weg += l;
  }
  return aus;
}

function punktIn(p, ringe) { // gerade/ungerade über alle Ringe, Löcher zählen damit richtig
  let drin = false;
  for (const r of ringe) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) drin = !drin;
  }
  return drin;
}

// Kasten = [süd, west, nord, ost]
function kasten(punkte, rand = 0.003) {
  let s = 90, w = 180, n = -90, o = -180;
  for (const [x, y] of punkte) { s = Math.min(s, y); n = Math.max(n, y); w = Math.min(w, x); o = Math.max(o, x); }
  return [s - rand, w - rand, n + rand, o + rand];
}
const schneidet = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
const imKasten = (p, k) => p[1] >= k[0] && p[1] <= k[2] && p[0] >= k[1] && p[0] <= k[3];

// Erster Streckenmeter ab abMeter, an dem die Meldung liegt, sonst null
function meterAn(m, strecke, abMeter = 0) {
  if (m.flaechen) {
    for (const p of proben(strecke.punkte, 100)) { // Meter der Proben passt zu strecke.meter
      if (p.meter >= abMeter && m.flaechen.some(f => punktIn(p.punkt, f))) return Math.round(p.meter);
    }
    return null;
  }
  let erster = null;
  for (const linie of m.linien || (m.punkt ? [[m.punkt]] : [])) {
    const laenge = laengeVon(linie);
    const nah = proben(linie).map(q => ({ ...q, auf: projiziere(strecke, q.punkt, abMeter) }))
      .filter(q => q.auf.abstand <= (laenge < 15 ? 30 : 15));
    if (!nah.length) continue;
    // Eine Seitenstraße, die die Strecke nur berührt, zählt nicht: mind. 40 m oder der größte Teil muss aufliegen
    if (laenge >= 15 && nah.length * 10 < Math.min(40, laenge * 0.6)) continue;
    const meter = Math.round(Math.min(...nah.map(q => q.auf.meter)));
    if (erster === null || meter < erster) erster = meter;
  }
  return erster;
}

// ---------- Zeit ----------
const berlin = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const teile = t => Object.fromEntries(berlin.formatToParts(t).map(x => [x.type, x.value]));
function versatz(t) {
  const d = teile(t);
  return Date.UTC(+d.year, d.month - 1, +d.day, +d.hour, +d.minute) - Math.floor(t / MIN) * MIN;
}
// Die Städte melden nur Tage: gültig vom Anfang des ersten bis zum Ende des letzten Tags (Ortszeit)
function tag(wert, ende) {
  let y, m, d;
  if (typeof wert === 'number' && Number.isFinite(wert)) ({ year: y, month: m, day: d } = teile(wert));
  else {
    const t = /^(\d{4})-(\d\d)-(\d\d)/.exec(wert || '');
    if (!t) return null;
    [, y, m, d] = t;
  }
  const utc = Date.UTC(+y, m - 1, +d + (ende ? 1 : 0));
  return utc - versatz(utc) - (ende ? 1 : 0);
}
const zeit = text => { const t = Date.parse(text); return Number.isNaN(t) ? null : t; };
const datum = t => { const d = teile(t); return `${d.day}.${d.month}.${d.year}`; };
const uhr = t => { const d = teile(t); return `${d.day}.${d.month}. ${d.hour}:${d.minute} Uhr`; };

// ---------- Texte ----------
const sauber = (t, max = 300) => String(t ?? '').replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const KONTROLLE = /blitzer|geblitzt|radar(falle|kontrolle|messung)|(geschwindigkeits|tempo)[- ]?\w*(kontroll|mess|überwach)|(verkehrs|polizei)kontrolle|speed ?cam|starenkasten/i;

// Was bedeutet eine Einschränkung für Autos? Gehweg, Radweg und Bus zählen nicht.
function bewerte(liste) {
  const auto = liste.filter(e => !/geh-?weg|rad-?weg|fu(ß|ss)gänger|ÖPNV/i.test(e) || /fahrbahn/i.test(e));
  if (liste.length && !auto.length) return null; // betrifft Autos nicht
  const t = auto.join(', ');
  // Sperrt nur bei ausdrücklicher Vollsperrung ohne Einschränkung auf Teile, Richtungen oder Zeiten
  const voll = auto.some(e => /vollsperrung|\bVSP\b|vollgesperrt|voll gesperrt/i.test(e))
    && !/teil|halbs|richtungsfahrbahn|uhrzeit|zeitweise|wanderbaustelle|anlieger (bis|frei)|tageweise|nachts/i.test(t);
  if (voll) return { art: 'sperrung', sperrt: true };
  if (/sperr|veren|einengung|einbahn|lichtsignal|ampel|\bLSA\b|spurverlegung|restfahrbahn|\bVSP\b/i.test(t)) return { art: 'behinderung', sperrt: false };
  return { art: 'baustelle', sperrt: false };
}
const ARTNAME = { sperrung: 'Vollsperrung', behinderung: 'Behinderung', baustelle: 'Baustelle' };

// Eine Baustellenmeldung aus Teilstücken [{ strasse, massnahme, einschr: [], von, bis, linie, punkt }]
function baustelle(quelle, id, stuecke) {
  const erstes = stuecke[0];
  const einschr = [...new Set(stuecke.flatMap(s => s.einschr).map(e => sauber(e, 120)).filter(Boolean))];
  const urteil = bewerte(einschr);
  if (!urteil) return null;
  const linien = stuecke.map(s => s.linie).filter(Boolean);
  const punkt = erstes.punkt || (linien[0] && linien[0][Math.floor(linien[0].length / 2)]) || null;
  if (!punkt) return null;
  // Nur Teilstücke, die selbst als voll gesperrt gemeldet sind, dürfen später sperren
  const sperrLinien = urteil.sperrt ? stuecke.filter(s => s.linie && bewerte(s.einschr.filter(e => e.trim()))?.sperrt && s.einschr.join('').trim()).map(s => s.linie) : [];
  const strasse = sauber(erstes.strasse, 120) || 'Straße unbekannt';
  return {
    id, art: urteil.art, titel: `${ARTNAME[urteil.art]}: ${strasse}`,
    text: [sauber(erstes.massnahme), einschr.join(', ') || 'Art der Einschränkung nicht angegeben', erstes.bis ? 'bis ' + datum(erstes.bis) : 'Ende unbekannt'].filter(Boolean).join(' · '),
    punkt, linie: linien[0] || null, linien: linien.length ? linien : null, sperrLinien,
    von: erstes.von, bis: erstes.bis, sperrt: urteil.sperrt, quelle, stand: null,
  };
}

const linieAus = g => {
  const teileL = g?.type === 'LineString' ? [g.coordinates] : g?.type === 'MultiLineString' ? g.coordinates : [];
  const l = teileL.flat().filter(istPunkt).map(p => [p[0], p[1]]);
  return l.length ? l : null;
};
const sammle = (liste, schluessel) => {
  const m = new Map();
  for (const x of liste) { const k = schluessel(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return [...m];
};
const flaechenAus = g => {
  const poly = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
  const aus = poly.map(p => p.map(r => r.filter(istPunkt)).filter(r => r.length > 2)).filter(p => p.length);
  return aus.length ? aus : null;
};
const muss = (bedingung) => { if (!bedingung) throw new Error('unerwartete Antwort'); };

// ---------- Quellen ----------
function ausBochum(j) {
  muss(Array.isArray(j?.features));
  const stuecke = j.features.map(f => {
    const p = f?.properties, linie = linieAus(f?.geometry);
    return p && linie && { nr: p.NUMSTR, strasse: p.STANDORT, massnahme: p.MERKMAL, einschr: String(p.BEEINTRAEC ?? '').split(','), von: tag(p.DATUMVON), bis: tag(p.DATUMBIS, true), linie };
  }).filter(Boolean);
  muss(stuecke.length || !j.features.length);
  return { meldungen: sammle(stuecke, s => [s.nr, s.strasse, s.von, s.bis].join('|')).map(([k, l]) => baustelle('Stadt Bochum', 'bo:' + k, l)) };
}

function ausHerne(j) {
  muss(Array.isArray(j?.features));
  const stuecke = j.features.map(f => {
    const p = f?.properties, linie = linieAus(f?.geometry);
    return p && linie && { id: f.id, strasse: p.strasse, massnahme: p.massnahme, einschr: String(p.einschr ?? '').split(','), von: tag(p.beginn), bis: tag(p.ende, true), linie };
  }).filter(Boolean);
  muss(stuecke.length || !j.features.length);
  return { meldungen: stuecke.map(s => baustelle('Stadt Herne', 'her:' + s.id, [s])) };
}

function ausDortmund(j) {
  muss(Array.isArray(j));
  const stuecke = j.map(x => {
    const g = x?.geografische_koordinate, punkt = [g?.lon, g?.lat];
    if (!istPunkt(punkt) || typeof x.art_der_baumassnahme !== 'string') return null;
    const t = x.art_der_baumassnahme;
    const teil = /^(.*?)(?:\s+-\s+|\s*\/\/?\s+|\s+\/\/?\s*)(.*)$/.exec(t);
    const rest = teil ? teil[2] : t;
    return { strasse: teil ? teil[1] : t, massnahme: rest, einschr: rest.split(/\/\/| - /), von: tag(x.von), bis: tag(x.bis, true), punkt };
  }).filter(Boolean);
  muss(stuecke.length || !j.length);
  return { meldungen: stuecke.map(s => baustelle('Stadt Dortmund', `do:${s.punkt[0].toFixed(5)},${s.punkt[1].toFixed(5)},${s.von}`, [s])) };
}

const DWD_ARTEN = [[/GLATTEIS|GLÄTTE/, 'glaette'], [/SCHNEE/, 'schnee'], [/STARKREGEN|DAUERREGEN|ERGIEBIG/, 'starkregen'], [/GEWITTER|HAGEL/, 'gewitter'], [/STURM|ORKAN|WINDB|BÖEN/, 'sturm'], [/NEBEL/, 'nebel']];

function ausDwd(j) {
  muss(Array.isArray(j?.features));
  let stand = null;
  const roh = j.features.map(f => {
    const p = f?.properties, flaechen = flaechenAus(f?.geometry);
    if (!p || !flaechen || p.STATUS !== 'Actual' || p.MSGTYPE === 'Cancel') return null;
    const art = DWD_ARTEN.find(([r]) => r.test(String(p.EVENT).toUpperCase()))?.[1];
    stand = Math.max(stand ?? 0, zeit(p.SENT) ?? 0) || null;
    return art && { art, p, flaechen, von: zeit(p.ONSET), bis: zeit(p.EXPIRES) };
  }).filter(Boolean);
  // Dieselbe Warnung steht einmal je Gemeinde: zusammenfassen
  const meldungen = sammle(roh, x => [x.p.EVENT, x.p.SEVERITY, x.von, x.bis].join('|')).map(([k, l]) => {
    const orte = [...new Set(l.map(x => sauber(x.p.NAME ?? x.p.AREADESC, 60)))];
    return {
      id: 'dwd:' + k, art: l[0].art, titel: sauber(l[0].p.HEADLINE, 120) || 'Wetterwarnung',
      text: [sauber(l[0].p.DESCRIPTION), l[0].bis ? 'bis ' + uhr(l[0].bis) : null, orte.slice(0, 4).join(', ') + (orte.length > 4 ? ' u. a.' : '')].filter(Boolean).join(' · '),
      punkt: null, linie: null, flaechen: l.flatMap(x => x.flaechen),
      von: l[0].von, bis: l[0].bis, sperrt: false, quelle: 'Deutscher Wetterdienst', stand: zeit(l[0].p.SENT),
    };
  });
  return { meldungen, stand };
}

function ausLhp(j) {
  const liste = j?.features ?? j?.data;
  muss(j?.status === 'success' && Array.isArray(liste));
  const stand = zeit(j.updated);
  const meldungen = liste.map(f => {
    const p = f?.properties ?? f, flaechen = flaechenAus(f?.geometry), stufe = Number(p?.lhpClass);
    if (!flaechen || !(stufe >= 2)) return null; // 1 = Entwarnung
    const gebiet = sauber(p.areaDesc, 120);
    return {
      id: 'lhp:' + (f.id ?? gebiet), art: 'hochwasser', titel: `${sauber(p.lhpClassName, 40) || 'Hochwasserwarnung'}: ${gebiet}`,
      text: [sauber(p.alertHeadline), 'Warngebiet, keine Aussage über einzelne Straßen'].filter(Boolean).join(' · '),
      punkt: null, linie: null, flaechen, von: null, bis: null, sperrt: false,
      quelle: 'Länderübergreifendes Hochwasserportal (CC BY 4.0)', stand,
    };
  });
  return { meldungen, stand };
}

const BAU = ['baustelle', 'behinderung', 'sperrung'];
// aus: true = abgeschaltet, wird nie gefragt. Bochum: Lizenz widersprüchlich (bericht/verkehr.md); wieder an: Zeile streichen, Texte anpassen.
export const QUELLEN = [
  { name: 'Deutscher Wetterdienst', arten: DWD_ARTEN.map(a => a[1]), gebiet: null, frist: 5 * MIN, lies: ausDwd,
    url: k => 'https://maps.dwd.de/geoserver/dwd/ows?service=WFS&version=2.0.0&request=GetFeature&typeName=dwd:Warnungen_Gemeinden&outputFormat=application/json&count=600'
      + `&bbox=${[k[1], k[0], k[3], k[2]].map(x => x.toFixed(2)).join(',')},EPSG:4326` },
  { name: 'Hochwasserportal (LHP)', arten: ['hochwasser'], gebiet: null, frist: 10 * MIN, lies: ausLhp,
    url: () => 'https://api.hochwasserzentralen.de/public/v1/data/alerts?states=NW' },
  { name: 'Stadt Bochum', aus: true, arten: BAU, gebiet: [51.41, 7.10, 51.54, 7.35], frist: 60 * MIN, lies: ausBochum,
    url: () => 'https://geoservicekkm.bochum.de/arcgis/rest/services/maponline/Baustellen/MapServer/2/query?where=1%3D1&outFields=*&outSR=4326&f=geojson' },
  { name: 'Stadt Dortmund', arten: BAU, gebiet: [51.41, 7.30, 51.61, 7.65], frist: 60 * MIN, lies: ausDortmund,
    url: () => 'https://open-data.dortmund.de/api/explore/v2.1/catalog/datasets/fb66-baustellen-tagesaktuell/exports/json' },
  { name: 'Stadt Herne', arten: BAU, gebiet: [51.50, 7.13, 51.57, 7.29], frist: 60 * MIN, lies: ausHerne,
    url: () => 'https://geodaten.herne.de/geoserver/verkehr/baustellen?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=baustelle&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326' },
];

// ---------- Abruf mit Zwischenspeicher ----------
const gemerkt = new Map();

async function eine(q, k, { jetzt, signal, holer, speicher }) {
  const url = q.url(k), alt = speicher.get(url) || {};
  const antwort = zustand => (alt.daten && jetzt - alt.abruf > HOECHSTALTER && delete alt.daten, {
    meldungen: alt.daten?.meldungen.filter(Boolean) || [],
    quelle: { name: q.name, stand: alt.daten?.stand ?? null, abruf: alt.abruf ?? null, zustand: alt.daten ? zustand : 'ausfall' },
  });
  if (alt.daten && jetzt - alt.abruf < q.frist && jetzt >= alt.abruf) return antwort('ok');
  if (alt.fehler && jetzt - alt.fehler < PAUSE_NACH_FEHLER && jetzt >= alt.fehler) return antwort('veraltet');
  try {
    const a = await holer(url, { signal });
    muss(a.ok);
    const daten = q.lies(JSON.parse(a.text));
    speicher.set(url, { daten, abruf: jetzt });
    return { meldungen: daten.meldungen.filter(Boolean), quelle: { name: q.name, stand: daten.stand ?? null, abruf: jetzt, zustand: 'ok' } };
  } catch (e) {
    if (signal?.aborted) throw e;
    speicher.set(url, { ...alt, fehler: jetzt });
    return antwort('veraltet');
  }
}

// Gleiche Meldung aus zwei Quellen (Stadtgrenze): eine behalten, die mit Linie zuerst
function ohneDoppelte(liste) {
  const aus = [];
  for (const m of [...liste].sort((a, b) => !!b.linie - !!a.linie)) {
    const gleich = aus.find(n => n.id === m.id || (m.punkt && n.punkt && n.quelle !== m.quelle && n.art === m.art
      && n.von === m.von && n.bis === m.bis && (n.linien || [[n.punkt]]).some(l => proben(l).some(p => abstand(p.punkt, m.punkt) < 60))));
    if (!gleich) aus.push({ ...m, quellen: [m.quelle] });
    else if (!gleich.quellen.includes(m.quelle)) gleich.quellen.push(m.quelle);
  }
  return aus;
}

// strecke (aus berechne) oder ausschnitt = [süd, west, nord, ost]. holer, speicher und auswahl nur für Tests.
export async function ladeVerkehr({ strecke, ausschnitt, jetzt = Date.now(), signal, arten, holer = hole, speicher = gemerkt, auswahl = QUELLEN.filter(q => !q.aus) } = {}) {
  if (!strecke?.punkte?.length && !ausschnitt) throw new TypeError('ladeVerkehr braucht strecke oder ausschnitt');
  const k = strecke?.punkte?.length ? kasten(strecke.punkte) : ausschnitt;
  const teil = await Promise.all(auswahl.filter(q => !arten || q.arten.some(a => arten.includes(a))).map(q =>
    q.gebiet && !schneidet(q.gebiet, k)
      ? { meldungen: [], quelle: { name: q.name, stand: null, abruf: null, zustand: 'nicht-noetig' } }
      : eine(q, k, { jetzt, signal, holer, speicher })));

  const hier = m => strecke ? meterAn(m, strecke) !== null
    : m.flaechen ? m.flaechen.some(f => schneidet(kasten(f[0], 0), k))
      : (m.linien || [[m.punkt]]).some(l => l.some(p => imKasten(p, k)));
  const passend = teil.flatMap(t => t.meldungen)
    .filter(m => (!arten || arten.includes(m.art)) && !KONTROLLE.test(m.titel + ' ' + m.text) && (m.bis === null || m.bis >= jetzt) && hier(m));
  const meldungen = ohneDoppelte(passend.filter(m => m.von === null || m.von <= jetzt));

  const quellen = teil.map(t => t.quelle);
  const hinweise = [];
  // Bald beginnende Warnungen nicht als Meldung führen, aber ankündigen
  for (const t of new Set(passend.filter(m => m.flaechen && m.von > jetzt && m.von - jetzt < 6 * 60 * MIN).map(m => `${m.titel} ab ${uhr(m.von)}`))) hinweise.push(t);
  for (const q of quellen) {
    if (q.zustand === 'ausfall') hinweise.push(`${q.name}: zurzeit nicht erreichbar.`);
    if (q.zustand === 'veraltet') hinweise.push(`${q.name}: nicht erreichbar, Stand von ${uhr(q.abruf)}.`);
  }
  if (!arten || arten.some(a => BAU.includes(a))) hinweise.push('Baustellen nur aus Dortmund und Herne. Für alle anderen Orte sind sie unbekannt.');
  return { meldungen, quellen, hinweise };
}

// ---------- Für die Route ----------
export const RADIUS = 12;

// Nur jetzt gültige Vollsperrungen mit gemeldeter Linie werden zu Kreisen. Alles andere wird nur angezeigt.
export function alsSperren(meldungen, jetzt = Date.now()) {
  const aus = [];
  for (const m of meldungen) {
    if (!m.sperrt || (m.von !== null && m.von > jetzt) || (m.bis !== null && m.bis < jetzt)) continue;
    for (const linie of m.sperrLinien || []) {
      const l = laengeVon(linie);
      if (l < 15) continue; // nur ein Punkt: Lage nicht genau genug
      const n = Math.min(8, Math.max(1, Math.round(l / 150))), alle = proben(linie, 5);
      for (let i = 0; i < n; i++) {
        const ziel = l * (i + 0.5) / n;
        const punkt = alle.find(p => p.meter >= ziel).punkt;
        if (!aus.some(g => abstand(g.punkt, punkt) < RADIUS)) aus.push({ punkt, radius: RADIUS, quelle: m.quelle, notiz: m.titel });
      }
    }
  }
  return aus;
}

// berechne() bricht ab, wenn Ziel oder Zwischenziel in einer Sperre liegen: solche Kreise vorher herausnehmen
export function ohneZiele(sperren, punkte) {
  const trifft = sperren.filter(g => punkte.some(p => abstand(g.punkt, p) <= g.radius + 3));
  return { sperren: sperren.filter(g => !trifft.includes(g)), amZiel: [...new Set(trifft.map(g => g.notiz))] };
}

export function aufStrecke(meldungen, strecke, abMeter = 0) {
  return meldungen.map(m => ({ ...m, meter: meterAn(m, strecke, abMeter) }))
    .filter(m => m.meter !== null).sort((a, b) => a.meter - b.meter);
}
