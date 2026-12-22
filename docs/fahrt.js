// Ablauf einer Fahrt ohne Bildschirm und ohne Internet, dadurch testbar.
// Hält Tempo, Position, Ansagen und die Bilanz zusammen und sagt, wann neu gerechnet werden soll.
import { abstand, kurs, limitBei, lerneFaktor, projiziere, punktBei, sperreAufRest, zeitBei } from './strecke.js';
import { Positionsfinder, Tempofilter } from './gps.js';
import { Ansager } from './ansagen.js';
import { bedarfAbschnitt } from './reichweite.js';

export const ANKUNFT = 25;          // m vor dem Ende gilt das Ziel als erreicht
const NEU_ABSTAND = 12000;          // ms zwischen zwei Neuberechnungen, nach Fehlschlägen länger
const NEU_HOECHSTENS = 60000;
const NEU_WEG = 50;            // m, die man sich nach einer neuen Route bewegen muss, bevor wieder gerechnet wird
const winkel = (a, b) => Math.abs((a - b + 540) % 360 - 180);

// ---------- Fahrt ----------
export class Fahrt {
  // start = Meter beim Fortsetzen; vorher = gesicherte Bilanz einer unterbrochenen Fahrt
  constructor(strecke, { start = null, haeufigkeit = 'normal', uhr = Date.now, vorher = null } = {}) {
    this.uhr = uhr; this.haeufigkeit = haeufigkeit;
    this.filter = new Tempofilter({ uhr });
    this.beginn = vorher?.beginn ?? uhr();
    this.meterGesamt = vorher?.meterGesamt ?? 0; // wirklich gefahren, mit Umwegen
    this.bedarfKm = vorher?.bedarfKm ?? 0;       // dasselbe mit Bergen, fürs Lernen der Reichweite
    this.echt = 0; this.berechnet = 0;           // fürs Lernen der Fahrzeit
    this.letzteNeu = -Infinity; this.fehlschlaege = 0;
    this.anfrageOrt = null; this.neuOrt = null; // wo die letzte gelungene neue Route angefragt wurde
    this.sperren = null;                        // gesperrte Stellen, solange die Linie noch hindurchführt
    this.setze(strecke, start);
  }

  setze(strecke, start = null) {
    this.strecke = strecke; this.anfang = start ?? 0;
    this.finder = new Positionsfinder(strecke, { start });
    this.ansager = new Ansager(strecke, { haeufigkeit: this.haeufigkeit });
    this.umweg = 0; this.vorher = null; this.steht = 0;
    this.pos = this.finder.letzt;
  }

  neueStrecke(strecke) { // nach einer Neuberechnung
    this.setze(strecke); this.neuOrt = this.anfrageOrt;
    // Wer in einer gesperrten Stelle steht, darf herausfahren: die Route führt dann noch hindurch
    if (this.sperren && sperreAufRest(strecke, 0, this.sperren)) this.fehlschlaege = Math.min(4, this.fehlschlaege + 1);
    else { this.sperren = null; this.fehlschlaege = 0; }
  }

  // „Straße voraus gesperrt“: offen, bis die Linie nicht mehr hindurchführt. Eine laufende Anfrage kennt die Sperre nicht.
  sperre(liste, laufend) {
    laufend?.abort();
    this.sperren = liste; this.letzteNeu = -Infinity; this.fehlschlaege = 0;
  }
  get sperreOffen() { return !!this.sperren; }

  // Eine GPS-Messung verarbeiten. Gibt zurück, was die Anzeige braucht.
  neu(m) {
    const kannte = this.finder.gefunden, alt = this.finder.meter;
    const tempo = this.filter.neu(m), p = this.finder.neu(m);
    const dt = this.vorher ? (m.zeit - this.vorher.zeit) / 1000 : 0;
    if (p.sicher && kannte) {
      const weit = Math.max(0, this.finder.meter - alt);
      this.meterGesamt += weit;
      if (weit) this.bedarfKm += bedarfAbschnitt(this.strecke, alt, this.finder.meter).km;
      // Zeit nur lernen, wo wirklich gefahren wurde: die Ampel zählt mit, lange Pausen nicht
      if (this.vorher?.sicher && dt > 0) {
        const db = zeitBei(this.strecke, p.meter) - zeitBei(this.strecke, this.vorher.meter);
        this.steht = db > .3 ? 0 : this.steht + dt;
        if (dt < 30 && db >= 0 && db < 60 && this.steht < 180) { this.echt += dt; this.berechnet += db; }
      }
    } else if (p.daneben && this.vorher && tempo.kmh > 5) { // Umweg abseits der Linie kostet auch Strom
      const weit = abstand(this.vorher.punkt, m.punkt);
      if (weit < 60 * Math.max(1, dt)) { this.umweg += weit; this.meterGesamt += weit; this.bedarfKm += weit / 1000; }
    }
    if (!p.sicher && !p.daneben) this.vorher = null;
    else this.vorher = { punkt: m.punkt, zeit: m.zeit, meter: p.meter, sicher: p.sicher };
    this.pos = p;
    if (p.sicher && this.sperren && !sperreAufRest(this.strecke, p.meter, this.sperren)) this.sperren = null; // daran vorbei
    const angekommen = p.sicher && this.strecke.laenge - p.meter < ANKUNFT;
    return { ...p, ...tempo, angekommen, ansage: p.daneben ? null : this.ansager.pruefe(p.meter, tempo.kmh) };
  }

  get rest() { return Math.max(0, this.strecke.laenge - this.pos.meter); }
  get restZeit() { return Math.max(0, this.strecke.dauer - zeitBei(this.strecke, this.pos.meter)); }
  get limit() { return this.pos.daneben ? null : limitBei(this.strecke, this.pos.meter); }

  // Neu rechnen? Nach jedem Fehlschlag wird länger gewartet, damit der freie Dienst nicht überrannt wird.
  sollNeu(jetzt = Date.now()) {
    const pause = Math.min(NEU_HOECHSTENS, NEU_ABSTAND * 2 ** this.fehlschlaege);
    if (jetzt - this.letzteNeu < pause) return false;
    if (this.sperren) return true; // auch auf der Linie und im Stand
    // Steht man abseits jeder Straße (Parkplatz, Hof), käme dieselbe Route wieder: erst nach Ortswechsel
    if (this.neuOrt && abstand(this.neuOrt, this.pos.punkt) < NEU_WEG) return false;
    return this.pos.daneben;
  }
  neuBegonnen(jetzt = Date.now()) { this.letzteNeu = jetzt; this.anfrageOrt = this.pos.punkt; }
  neuGescheitert(jetzt = Date.now()) { this.letzteNeu = jetzt; this.neuOrt = null; this.fehlschlaege = Math.min(4, this.fehlschlaege + 1); }

  // Zwischenziele, die noch vor uns liegen
  offeneZwischenziele() { return (this.strecke.zwischen || []).filter(z => z.meter > this.pos.meter + 5).map(z => z.punkt); }

  bilanz() {
    return { beginn: this.beginn, dauer: Math.max(0, (this.uhr() - this.beginn) / 1000), meterGesamt: this.meterGesamt, bedarfKm: this.bedarfKm };
  }
  neuerFaktor(alt) { return lerneFaktor(alt, this.echt, this.berechnet); }
}

// Akkustand für die neu berechnete Strecke: was jetzt noch da ist, abzüglich des Umwegs
export function standNachUmweg(p, umwegMeter) {
  return { prozent: Math.max(0, p.jetztProzent - umwegMeter / 1000 / p.reichweiteVoll * 100) };
}

// ---------- Hinweise für die Anzeige ----------
// Nächstes Manöver und, wenn es dicht folgt, das übernächste. Art 27 (Kreisverkehr verlassen) steckt schon in der 26.
export function vorschau(strecke, meter, kmh = 30) {
  const liste = strecke.hinweise.filter((h, i) => i > 0 && h.art !== 27 && h.meter >= meter - 5);
  const h = liste[0] ?? null, n = liste[1] ?? null;
  const dicht = Math.max(120, (kmh || 30) / 3.6 * 12);
  return { h, in: Math.max(0, (h ? h.meter : strecke.laenge) - meter), dann: h && n && n.meter - h.meter <= dicht ? n : null };
}

// Die nächste unsichere Stelle voraus oder die, in der wir gerade sind
export function stelleVoraus(strecke, meter, weite = 350) {
  const s = (strecke.pruefung?.stellen || []).filter(x => x.bis > meter && x.von < meter + weite).sort((a, b) => a.von - b.von)[0];
  return s ? { ...s, in: Math.max(0, s.von - meter) } : null;
}

// Zeigt die neue Route nach hinten? Dann muss man das vorher wissen.
export function mussWenden(strecke, fahrtrichtung) {
  if (!Number.isFinite(fahrtrichtung) || strecke.laenge < 30) return false;
  return winkel(kurs(strecke.punkte[0], punktBei(strecke, Math.min(30, strecke.laenge))), fahrtrichtung) > 130;
}

// Punkt für „Straße voraus gesperrt“: weit genug weg, damit wir nicht selbst darin stehen
export function sperreVoraus(strecke, meter) {
  const m = Math.min(strecke.laenge, meter + 70);
  return strecke.laenge - meter < 130 ? null : { punkt: punktBei(strecke, m), radius: 25 };
}

// ---------- Straßennamen aus den Kartenkacheln ----------
// BRouter liefert keine Namen. Die Karte kennt sie: gleiche Richtung und höchstens 12 m daneben, sonst lieber keiner.
export function findeStrassenname(objekte, punkt, richtung) {
  let best = null;
  for (const o of objekte) {
    const { name, ref } = o.properties || {};
    if (!name && !ref) continue;
    const g = o.geometry, linien = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    for (const punkte of linien) {
      if (punkte.length < 2) continue;
      const t = projiziere({ punkte, meter: punkte.map((_, i) => i) }, punkt);
      const schief = Math.min(winkel(t.kurs ?? 0, richtung), winkel((t.kurs ?? 0) + 180, richtung));
      if (t.abstand <= 12 && schief <= 25 && (!best || t.abstand < best.d - .5)) best = { d: t.abstand, name: name || ref.split(';')[0].replace(/^([ABLK])\s*(\d)/, '$1 $2') };
    }
  }
  return best?.name ?? null;
}

// Punkt und Richtung kurz hinter einem Manöver: dort liegt die Straße, in die abgebogen wird
export function hinterManoever(strecke, h) {
  const a = Math.min(strecke.laenge, h.meter + 25), b = Math.min(strecke.laenge, h.meter + 40);
  return b - a < 5 ? null : { punkt: punktBei(strecke, a), richtung: kurs(punktBei(strecke, a), punktBei(strecke, b)) };
}

// ---------- Kamera ----------
// Näher heran vor Kreuzungen und bei langsamer Fahrt, weiter weg auf Geraden
export function kameraZoom(kmh, bisManoever) {
  const v = Math.min(45, Math.max(0, kmh ?? 20));
  const ruhig = 16.9 - v / 45 * .8 - (bisManoever > 900 ? .35 : 0);
  if (bisManoever >= 260) return ruhig;
  return ruhig + (17.5 - ruhig) * (1 - Math.max(0, bisManoever - 50) / 210);
}

// ---------- Probefahrt ----------
// Erzeugt Messungen wie ein echtes GPS, aber mit eigener Uhr, damit auch schnellerer Ablauf richtig gerechnet wird.
export class Probefahrer {
  constructor(strecke, { meter = 0, zeit = Date.now() } = {}) { this.s = strecke; this.m = meter; this.v = 0; this.zeit = zeit; }
  wunsch() { // m/s an dieser Stelle: Zeit der Route, vor Abbiegungen und am Ziel langsamer
    const s = this.s, bis = Math.min(s.laenge, this.m + 20), von = Math.min(this.m, bis - 1);
    let v = (bis - von) / Math.max(.1, zeitBei(s, bis) - zeitBei(s, von));
    const bremse = (langsam, d) => { v = Math.min(v, Math.sqrt(langsam ** 2 + 2 * 1.5 * Math.max(0, d))); };
    for (const h of s.hinweise) if (h.meter > this.m - 8 && h.meter < this.m + 90 && ![1, 4, 5, 6, 27].includes(h.art)) bremse([10, 11, 14, 15, 26].includes(h.art) ? 5 : 8, h.meter - this.m);
    bremse(2.5, s.laenge - this.m);
    return Math.max(1.5, v);
  }
  schritt(sekunden = 1) {
    for (let t = 0; t < sekunden - 1e-9; t += .2) {
      const w = this.wunsch();
      this.v = w > this.v ? Math.min(w, this.v + 1.6 * .2) : Math.max(w, this.v - 2.5 * .2);
      this.m = Math.min(this.s.laenge, this.m + this.v * .2);
    }
    this.zeit += sekunden * 1000;
    const vorn = Math.min(this.s.laenge, this.m + 5), hinten = Math.min(this.m, vorn - 1);
    return { punkt: punktBei(this.s, this.m), genau: 5, tempo: this.v, kurs: kurs(punktBei(this.s, hinten), punktBei(this.s, vorn)), zeit: this.zeit };
  }
}

// ---------- Tag und Nacht ----------
// Steht die Sonne unter dem Horizont (bürgerliche Dämmerung zählt halb)? Näherung, auf wenige Minuten genau.
export function istNacht(punkt, zeit = Date.now()) {
  const rad = Math.PI / 180, d = zeit / 864e5 + 2440587.5 - 2451545;
  const g = (357.529 + .98560028 * d) * rad, l = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad;
  const e = 23.439 * rad, ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dekl = Math.asin(Math.sin(e) * Math.sin(l));
  const stunde = (280.46062 + 360.98564737 * d + punkt[0]) * rad - ra;
  return Math.asin(Math.sin(punkt[1] * rad) * Math.sin(dekl) + Math.cos(punkt[1] * rad) * Math.cos(dekl) * Math.cos(stunde)) / rad < -3;
}

// ---------- Zahlen als Text ----------
const zahl = (x, stellen = 0) => x.toLocaleString('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen });
export const alsKm = m => zahl(m / 1000, m < 99950 ? 1 : 0);
export const alsWeg = m => m >= 975 ? `${zahl(m / 1000, m < 9950 ? 1 : 0)} km` : m >= 300 ? `${Math.round(m / 50) * 50} m` : `${Math.max(10, Math.round(m / 10) * 10)} m`;
export const alsDauer = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };
export const alsUhr = zeit => new Date(zeit).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
// „31 bis 43 km“, nie unter null: darunter heißt es „reicht nicht“
export function alsSpanne(von, bis) {
  if (bis <= 0) return '0 km';
  const a = Math.max(0, Math.floor(von)), b = Math.max(a, Math.round(bis));
  return a === b ? `${a} km` : `${a} bis ${b} km`;
}
