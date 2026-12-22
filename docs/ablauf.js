// Ablauflogik der Oberfläche ohne Bildschirm und ohne eigenes Netz, dadurch testbar:
// Einstellungen, Suchmitte, Texte für Treffer, Sprechreihenfolge, Umfahren gemeldeter Vollsperrungen, Restreichweite.
import { abstand } from './strecke.js';
import { gilt } from './zeiten.js';
import { alsSperren, aufStrecke, ohneZiele } from './verkehr.js';
import { alsKm, alsDauer, alsUhr } from './fahrt.js';

// ---------- Einstellungen ----------
export const GRUND = {
  haeufigkeit: 'normal', reserveKm: 10, heizung: false, temperaturAuto: true, temperatur: null, symbol: 'auto', farbe: 'grau', licht: 'auto', ausrichtung: 'fahrt',
  // Navigation
  sucheStandort: true, sortierung: 'schnell', neuAuto: true, verkehr: true,
  // Geschwindigkeit
  tempoAnzeige: true, limitAnzeige: true, tempowarnung: true, warnton: true, tempoSprache: true, lautstaerke: 80,
  // Fahrtvorbereitung
  messFest: true, messAmtlich: true,
  // Verkehr
  vBaustellen: true, vSperrungen: true, vGefahren: true, vWetter: true, vBehinderungen: true,
};
const WAHL = { haeufigkeit: ['wenig', 'normal', 'viel'], symbol: ['auto', 'pfeil'], licht: ['auto', 'tag', 'nacht'], ausrichtung: ['fahrt', 'norden'], sortierung: ['schnell', 'kurz', 'sparsam', 'entspannt'] };
// Alte Einstellungen gelten weiter; was fehlt oder unbrauchbar ist, bekommt den Grundwert
export function leseEinstellungen(alt, grund = GRUND) {
  const aus = { ...grund };
  for (const [k, w] of Object.entries(alt && typeof alt === 'object' && !Array.isArray(alt) ? alt : {})) {
    if (!(k in grund)) { aus[k] = w; continue; }
    if (WAHL[k] ? !WAHL[k].includes(w) : grund[k] !== null && typeof w !== typeof grund[k]) continue;
    if (typeof grund[k] === 'number' && !Number.isFinite(w)) continue;
    aus[k] = w;
  }
  aus.lautstaerke = Math.min(100, Math.max(0, aus.lautstaerke));
  return aus;
}

const BAU = { vBaustellen: ['baustelle'], vSperrungen: ['sperrung'], vBehinderungen: ['behinderung'] };
const WETTER = { vGefahren: ['hochwasser'], vWetter: ['glaette', 'schnee', 'starkregen', 'gewitter', 'sturm', 'nebel'] };
// Welche Meldungen geladen werden. Leere Liste = nichts abrufen.
export function verkehrsArten(e, { nurBau = false } = {}) {
  if (!e.verkehr) return [];
  return Object.entries(nurBau ? BAU : { ...BAU, ...WETTER }).flatMap(([k, arten]) => (e[k] ? arten : []));
}
export const assistentWahl = e => ({ warnton: e.tempowarnung && e.warnton && e.lautstaerke > 0, sprachwarnung: e.tempowarnung && e.lautstaerke > 0, vorwarnung: e.tempoSprache, gefahren: e.vGefahren, lautstaerke: e.lautstaerke / 100 });

// ---------- Suchmitte ----------
export const FRISCH = 10 * 60e3; // ms: so lange gilt ein Standort als aktuell
// Nie einen Standort erfinden: die Art sagt immer, worum gesucht wird und was die Oberfläche dazuschreibt.
export function suchmitte({ manuell = null, ort = null, ortZeit = 0, zuletzt = null, kartenmitte = null, karteBewegt = false, standortErlaubt = true, jetzt = Date.now() }) {
  if (manuell) return { mitte: manuell.punkt, mitteArt: 'manuell', name: manuell.name };
  if (standortErlaubt) {
    if (ort && jetzt - ortZeit < FRISCH) return { mitte: ort, mitteArt: 'gps' };
    const alt = ort ? { punkt: ort, zeit: ortZeit } : zuletzt;
    if (alt?.punkt && !karteBewegt) return { mitte: alt.punkt, mitteArt: 'zuletzt', zeit: alt.zeit ?? null };
  }
  return kartenmitte ? { mitte: kartenmitte, mitteArt: 'karte' } : { mitte: null, mitteArt: null };
}
export const abText = (art, name) => ({ gps: '', manuell: ` ab ${name || 'gewähltem Ort'}`, zuletzt: ' ab letztem Standort', karte: ' ab Kartenmitte' })[art] ?? '';

// ---------- Texte für Treffer ----------
const TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export function oeffnungText(oeffnung, jetzt = Date.now()) {
  if (!oeffnung) return { offen: null, text: 'Öffnungszeiten unbekannt', zeiten: null };
  const { offen, wechsel } = gilt(oeffnung, jetzt), zeiten = oeffnung.replace(/;\s*/g, '; ').replace(/,(?=\S)/g, ', ').replaceAll('PH', 'Feiertag').replaceAll('SH', 'Ferien').replace(/\bTu\b/g, 'Di').replace(/\bWe\b/g, 'Mi').replace(/\bTh\b/g, 'Do').replace(/\bSu\b/g, 'So').replace(/\boff\b/g, 'geschlossen');
  if (offen == null) return { offen: null, text: 'Ob offen ist, ist unbekannt', zeiten };
  const heute = wechsel != null && new Date(wechsel).toDateString() === new Date(jetzt).toDateString();
  const wann = wechsel == null ? '' : heute || wechsel - jetzt < 12 * 3600e3 ? alsUhr(wechsel) : `${TAGE[new Date(wechsel).getDay()]} ${alsUhr(wechsel)}`;
  if (offen) return { offen, text: wechsel == null ? 'Geöffnet' : `Geöffnet bis ${wann}`, zeiten, bald: wechsel != null && wechsel - jetzt < 45 * 60e3 };
  return { offen, text: wechsel == null ? 'Geschlossen' : `Geschlossen, öffnet ${wann}`, zeiten };
}
export const adresse = t => [t.strasse !== t.name && t.strasse, [t.plz, t.stadt].filter(Boolean).join(' '), t.stadtteil && t.stadtteil !== t.stadt && t.stadtteil].filter(x => x && x !== t.name).join(', ');
// Luftlinie heißt Luftlinie, bis die echte 45er-Route da ist
export function wegText(t, art, name) {
  if (t.fahrzeit != null) return `${alsKm(t.fahrstrecke)} km Fahrt, ${alsDauer(t.fahrzeit)}${abText(art, name)}`;
  const m = t.luftlinie ?? t.abstand;
  return m == null ? 'Entfernung unbekannt' : `${m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${alsKm(m)} km`} Luftlinie${abText(art, name)}`;
}
export function reichweiteText(t, reichweiteM) {
  if (reichweiteM == null) return { stufe: 'grau', text: 'Reichweite unbekannt: Akkustand fehlt' };
  if (t.erreichbar == null) return { stufe: 'grau', text: 'Reichweite unbekannt' };
  const etwa = t.fahrstrecke == null ? ' (nach Luftlinie geschätzt)' : '';
  return t.erreichbar ? { stufe: 'gruen', text: `Mit dem Akku erreichbar${etwa}` } : { stufe: 'rot', text: `Reicht mit dem Akku wohl nicht${etwa}` };
}
export const alsZiel = t => ({ name: t.stadt && !t.name.includes(t.stadt) ? `${t.name}, ${t.stadt}` : t.name, ort: adresse(t), punkt: t.punkt });

// ---------- Routen ordnen ----------
export function sortiere(routen, art = 'schnell') {
  const wert = { schnell: s => s.dauer, kurz: s => s.laenge, sparsam: s => s.energie ?? Infinity, entspannt: s => (s.art === 'entspannt' ? 0 : 1) }[art];
  return wert ? [...routen].map((s, i) => [s, i]).sort((a, b) => (wert(a[0]) - wert(b[0]) || 0) || a[1] - b[1]).map(x => x[0]) : routen;
}

// ---------- Sprechen: Abbiegeansagen haben Vorrang ----------
export const sprechdauer = text => (.8 + text.length / 14) * 1000; // ms, geschätzt
export class Sprechplan {
  constructor({ sprich, uhr = Date.now }) { this.sprich = sprich; this.uhr = uhr; this.bis = 0; }
  // Abbiegung oder Route: gilt immer sofort und bricht einen Tempo-Satz ab
  wichtig(text) { if (!text) return; this.bis = this.uhr() + sprechdauer(text); this.sprich(text); }
  get belegt() { return this.uhr() < this.bis; }
  // Tempo-Satz: nur wenn gerade nichts Wichtiges läuft
  tempo(ansage) {
    if (!ansage || this.belegt) return false;
    this.sprich(ansage.text, ansage.lautstaerke); return true;
  }
}

// ---------- Gemeldete Vollsperrungen umfahren ----------
const gleich = (a, b) => abstand(a.punkt, b.punkt) < 5;
// strecke = fertig geprüfte 45er-Route. lade(strecke) -> { meldungen, quellen, hinweise }. rechne(kreise) -> neue 45er-Route oder Fehler.
// Es gibt nur zwei Ergebnisse: eine neue, ebenso geprüfte 45er-Route oder die alte. Nie eine schwächere Suche.
export async function umfahre({ strecke, lade, rechne, ziele = [], kreise = [], ab = 0, runden = 3, jetzt = Date.now(), signal }) {
  let s = strecke, meter = ab, alle = [...kreise], lage = await lade(s), ergebnis = 'frei', amZiel = [];
  const umfahren = new Set();
  for (let i = 0; i < runden; i++) {
    signal?.throwIfAborted();
    const voraus = aufStrecke(lage.meldungen, s, meter), alt = alle, z = ohneZiele(alsSperren(voraus, jetzt), ziele);
    amZiel = [...new Set([...amZiel, ...z.amZiel])];
    const neu = z.sperren.filter(g => !alt.some(k => gleich(k, g))); // schon bekannte sind umfahren
    if (!neu.length) break;
    alle = [...alt, ...neu];
    let versuch;
    try { versuch = await rechne(alle); }
    catch (e) {
      signal?.throwIfAborted();
      alle = alt; ergebnis = ['gesperrt', 'verboten', 'keine-strasse'].includes(e.art) ? 'hindurch' : 'offen'; break;
    }
    for (const g of neu) umfahren.add(g.notiz);
    s = versuch; meter = 0; ergebnis = 'umfahren'; lage = await lade(s);
  }
  signal?.throwIfAborted();
  const auf = aufStrecke(lage.meldungen, s, meter);
  return { strecke: s, neu: s !== strecke, kreise: alle, ergebnis, umfahren: [...umfahren], amZiel, meldungen: auf, quellen: lage.quellen, hinweise: lage.hinweise,
    // Vollsperrungen, die trotzdem auf der Linie liegen, samt ehrlichem Grund
    gesperrt: auf.filter(m => m.sperrt && !amZiel.includes(m.titel)).map(m => ({ ...m, grund: !alsSperren([m], jetzt).length ? 'lage' : ergebnis === 'offen' || ergebnis === 'hindurch' ? ergebnis : 'neben' })) };
}
export function sperrTexte(l) {
  if (!l) return [];
  const wo = m => m.titel.replace(/^Vollsperrung: /, '').replace(/\.$/, ''); // „Holzstr.“ am Satzende ohne doppelten Punkt
  return [
    ...l.umfahren.filter(t => !l.meldungen.some(m => m.titel === t)).map(t => ({ art: 'gut', text: `Umfährt eine gemeldete Vollsperrung: ${t.replace(/^Vollsperrung: /, '')}` })),
    ...l.amZiel.map(t => ({ art: 'warn', text: `Ziel liegt an einer gemeldeten Vollsperrung: ${t.replace(/^Vollsperrung: /, '')}` })),
    ...l.gesperrt.map(m => ({ art: 'warn', text: { hindurch: `Keine Route um die gemeldete Sperrung; die Route führt hindurch: ${wo(m)}`,
      offen: `Vollsperrung gemeldet: ${wo(m)}. Der Umweg ließ sich gerade nicht berechnen.`, neben: `Vollsperrung dicht neben deiner Route gemeldet: ${wo(m)}. Achte auf die Schilder.`, lage: `Vollsperrung gemeldet: ${wo(m)}. Welcher Teil gesperrt ist, geht aus der Meldung nicht genau hervor. Deshalb wird nicht umfahren.` }[m.grund] })),
  ];
}
// Nächste Meldung voraus für die Fahrt, Vollsperrungen früher
export function meldungVoraus(meldungen, meter) {
  return (meldungen || []).filter(m => !m.flaechen && m.meter > meter - 20 && m.meter - meter < (m.sperrt ? 1500 : 500)).sort((a, b) => a.meter - b.meter)[0] ?? null;
}

// ---------- Zwischenstopp ----------
export function umwegText(t) {
  const min = Math.round(t.umwegS / 60);
  return `${min < 1 ? 'Kaum Umweg' : `+${min} min`}, +${alsKm(t.umwegM)} km`;
}
// Rest am Ziel mit Umweg. heute = prognose().heute; null = unbekannt
export function restMitUmweg(heute, umwegM) {
  if (!heute) return null;
  return { von: heute.restVon - umwegM / 1000, bis: heute.restBis - umwegM / 1000 };
}
// Neue Route mit Kreisen aus Verkehrsmeldungen. Geht es nur mit ihnen nicht, dann noch einmal ohne sie:
// die eigenen Sperren und die 45er-Regeln stecken in rechne und gelten in beiden Fällen.
export async function rechneMitKreisen({ rechne, kreise }) {
  try { return { strecke: await rechne(kreise), ohne: false }; }
  catch (e) { if (!kreise.length || !['gesperrt', 'verboten'].includes(e.art)) throw e; }
  return { strecke: await rechne([]), ohne: true };
}
// Vollsperrungen voraus, die noch nicht umfahren sind. bekannt = Kreise, die schon gelten oder aufgegeben wurden
export function neueSperrungen({ meldungen, strecke, ab, ziele, bekannt, jetzt = Date.now() }) {
  const auf = aufStrecke(meldungen, strecke, ab);
  return { auf, neu: ohneZiele(alsSperren(auf, jetzt), ziele).sperren.filter(g => !bekannt.some(k => gleich(k, g))) };
}

// Kurzzeile einer Messstelle. Die Richtung steht dabei, sonst sehen zwei Anlagen am selben Ort wie ein doppelter Eintrag aus.
const ART = { tempo: 'Geschwindigkeit', rotlicht: 'Rotlicht', 'rotlicht-tempo': 'Rotlicht und Geschwindigkeit', abschnitt: 'Abschnittskontrolle', mobil: 'Mobile Kontrolle' };
export const stellenZeile = x => [ART[x.art] ?? 'Art unbekannt', x.limit != null ? `Tempo ${x.limit}` : 'Tempo unbekannt', x.richtung, x.tage && tageText(x.tage)].filter(Boolean).join(', ');

// ---------- Tage ----------
// Lange Tageslisten als Zeiträume: „Di., 22.12. bis Mo., 28.12., Mi., 30.12.“
export function tageText(tage, tag = d => new Date(d).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })) {
  const l = [...new Set(tage)].sort(), aus = [], nr = d => Math.round(Date.parse(d + 'T00:00Z') / 864e5);
  for (let i = 0; i < l.length; i++) { let j = i; while (j + 1 < l.length && nr(l[j + 1]) === nr(l[j]) + 1) j++; const von = tag(l[i] + 'T12:00'), bis = tag(l[j] + 'T12:00'); aus.push(j === i ? von : j === i + 1 ? `${von}, ${bis}` : `${von} bis ${bis}`); i = j; }
  return aus.join(', ');
}

// Fahrtvorbereitung: Gruppe einer Messstelle
export const stufeVon = s => (s.dauer === 'begrenzt' ? 'begrenzt' : s.bestaetigt && s.dauer === 'dauerhaft' && s.verlaesslichkeit !== 'widerspruechlich' ? 'bestaetigt'
  : s.dauer === 'dauerhaft' && s.punkt && s.verlaesslichkeit === 'gemeinschaft' ? 'fest' : 'moeglich');
