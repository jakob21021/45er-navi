// Tempoassistent: welches Limit gilt gerade, was kommt, und wann wird gewarnt.
// Ohne Bildschirm und ohne Internet. Alles beruht nur auf dem Limit und dem gemessenen Tempo.
// Alle Schwellen sind Schätzungen aus simulierten Fahrten und müssen im Auto geprüft werden.
import { abstand, kurs } from './strecke.js';
import { tempolimit } from './pruefung.js';
import { gilt, istFeiertag, istSchulferien } from './zeiten.js';
import { entfernungText } from './ansagen.js';

const GRAD = 111320;

// ---------- Straßendaten ----------
// Kacheln, deren Daten die Strecke braucht (Raster wie im Bauplan)
export function kachelnFuer(strecke) {
  const aus = new Set();
  for (const p of proben(strecke, 100)) {
    for (const dx of [-.002, .002]) for (const dy of [-.001, .001]) aus.add(`${Math.floor((p.punkt[0] + dx) / 0.3)}_${Math.floor((p.punkt[1] + dy) / 0.2)}`);
  }
  return [...aus];
}

export function entpackeLinie(l) {
  const aus = [];
  for (let i = 0, x = 0, y = 0; i + 1 < l.length; i += 2) { x += l[i]; y += l[i + 1]; aus.push([x / 1e5, y / 1e5]); }
  return aus;
}

// Punkte entlang der Strecke, höchstens alle `schritt` Meter, jeweils in der Mitte ihres Stücks
function proben(s, schritt) {
  const aus = [];
  for (let i = 0; i < s.punkte.length - 1; i++) {
    const a = s.punkte[i], b = s.punkte[i + 1], l = s.meter[i + 1] - s.meter[i];
    if (!(l > 0)) continue;
    const n = Math.ceil(l / schritt), k = kurs(a, b);
    for (let j = 0; j < n; j++) {
      const t = (j + .5) / n;
      aus.push({ punkt: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], kurs: k, meter: s.meter[i] + t * l, von: s.meter[i] + j / n * l, bis: s.meter[i] + (j + 1) / n * l });
    }
  }
  return aus;
}

// Abstand in m von p zum Stück a–b
function zumStueck(p, a, b) {
  const kx = Math.cos(p[1] * Math.PI / 180) * GRAD;
  const ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * GRAD, dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * GRAD;
  const l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

const abschnittBei = (s, meter) => s.abschnitte?.find(a => meter < a.bis) ?? s.abschnitte?.at(-1);

// Die Strecke von BRouter liegt genau auf den OSM-Punkten, deshalb enge Toleranz und Richtungsvergleich:
// Parallelstraßen liegen weiter weg, querende Straßen laufen in eine andere Richtung.
const NAH = 6, WINKEL = 30, MINDEST = 15;

function ordneWege(s, wege, liste) {
  // Raster von etwa 100 m, damit nicht jeder Punkt gegen jeden Weg geprüft wird
  const raster = new Map(), feld = (x, y) => `${x}|${y}`, fx = lon => Math.floor(lon / .0015), fy = lat => Math.floor(lat / .001);
  for (const p of liste) raster.set(feld(fx(p.punkt[0]), fy(p.punkt[1])), []);
  for (const w of wege) {
    const linie = entpackeLinie(w.l);
    for (let i = 0; i < linie.length - 1; i++) {
      const a = linie[i], b = linie[i + 1], stueck = { w, a, b, kurs: kurs(a, b) };
      for (let x = fx(Math.min(a[0], b[0]) - .0001); x <= fx(Math.max(a[0], b[0]) + .0001); x++)
        for (let y = fy(Math.min(a[1], b[1]) - .0001); y <= fy(Math.max(a[1], b[1]) + .0001); y++) {
          raster.get(feld(x, y))?.push(stueck);
        }
    }
  }
  const offen = new Map(), fertig = [];
  for (const p of liste) {
    const art = abschnittBei(s, p.meter)?.merkmale.highway;
    const beste = {}; // 'weg' und 'bau' getrennt
    for (const st of raster.get(feld(fx(p.punkt[0]), fy(p.punkt[1]))) ?? []) {
      const d = zumStueck(p.punkt, st.a, st.b);
      if (d > NAH) continue;
      const w = Math.abs((p.kurs - st.kurs + 540) % 360 - 180);
      if (Math.min(w, 180 - w) > WINKEL) continue;
      // Eine andere Straßenklasse ist eine andere Straße
      if (!st.w.b && st.w.h && art && st.w.h !== art) continue;
      const gruppe = st.w.b ? 'bau' : 'weg';
      if (!beste[gruppe] || d < beste[gruppe].d) beste[gruppe] = { d, weg: st.w, rueck: w > 90 };
    }
    for (const t of Object.values(beste)) {
      const schluessel = `${t.weg.i}|${t.rueck}`, alt = offen.get(schluessel);
      if (alt && p.von - alt.bis < 1) alt.bis = p.bis;
      else { const neu = { von: p.von, bis: p.bis, weg: t.weg, rueck: t.rueck }; offen.set(schluessel, neu); fertig.push(neu); }
    }
  }
  // Ein einzelner kurzer Treffer ohne Nachbarn ist meist eine Kreuzung
  const echt = fertig.filter(a => a.bis - a.von >= MINDEST || fertig.some(b => b !== a && b.von <= a.bis + 10 && b.bis >= a.von - 10 && b.bis - b.von >= MINDEST));
  return echt.sort((a, b) => a.von - b.von).map(({ von, bis, weg, rueck }) => {
    const aus = { von, bis };
    const bedingt = (rueck ? weg.cr : weg.cv) ?? weg.c;
    if (bedingt) aus.bedingt = bedingt;
    if (weg.v) aus.wechsel = true;
    if (weg.z) aus.zone = weg.z;
    if (weg.g) aus.gefahr = weg.g;
    if (weg.b) aus.baustelle = true;
    return aus;
  });
}

const PUNKTART = { s: ['schule', 80], k: ['kita', 60], b: ['bahnuebergang', 8], g: ['gefahr', 15] };

function ordnePunkte(punkte, liste) {
  const aus = [];
  for (const q of punkte) {
    const [art, weite] = PUNKTART[q.t] ?? [];
    if (!art) continue;
    const p = [q.p[0] / 1e5, q.p[1] / 1e5];
    let best = null, zuletzt = -Infinity;
    for (const x of liste) {
      if (Math.abs(x.punkt[1] - p[1]) > .002 || Math.abs(x.punkt[0] - p[0]) > .003) continue;
      const d = abstand(x.punkt, p);
      if (d > weite) continue;
      // Führt die Strecke zweimal vorbei, zählt jede Vorbeifahrt
      if (best && x.meter - zuletzt > 200) { aus.push({ meter: best.meter, art }); best = null; }
      if (!best || d < best.d) best = { d, meter: x.meter };
      zuletzt = x.meter;
    }
    if (best) aus.push({ meter: best.meter, art });
  }
  return aus.sort((a, b) => a.meter - b.meter);
}

// strassen = Objekte aus den Kacheln (doppelte sind erlaubt), null = keine Daten geladen.
// Hängt strecke.tempoDaten an (lässt sich mit speichern) und gibt die Strecke zurück.
export function ergaenze(strecke, strassen) {
  if (!Array.isArray(strassen)) { delete strecke.tempoDaten; return strecke; }
  const einmal = [...new Map(strassen.filter(x => x?.i).map(x => [x.i, x])).values()];
  const liste = proben(strecke, 10);
  strecke.tempoDaten = {
    stuecke: ordneWege(strecke, einmal.filter(x => x.l), liste),
    punkte: ordnePunkte(einmal.filter(x => x.p), liste),
  };
  return strecke;
}

// ---------- Limit ----------
// „30 @ (Mo-Fr 07:00-17:00; SH off); 10 @ (…)“ -> [{ wert, bedingung }], null = nicht lesbar
export function leseBedingt(text) {
  const teile = [];
  let tief = 0, teil = '';
  for (const z of String(text)) {
    if (z === '(') tief++;
    if (z === ')') tief--;
    if (z === ';' && !tief) { teile.push(teil); teil = ''; } else teil += z;
  }
  teile.push(teil);
  const aus = [];
  for (const t of teile.filter(x => x.trim())) {
    const m = /^\s*(\d+|walk)(?:\s*km\/h)?\s*@\s*(?:\(([^()]*)\)|([^()@]+?))\s*$/.exec(t);
    if (!m) return null;
    aus.push({ wert: m[1] === 'walk' ? 'walk' : Number(m[1]), bedingung: (m[2] ?? m[3]).trim() });
  }
  return aus.length ? aus : null;
}

// Spätere Einträge haben Vorrang. -> { wert } (undefined = keine Bedingung greift) oder null = unklar
function bedingterWert(text, zeit) {
  const regeln = leseBedingt(text);
  if (!regeln) return null;
  for (const r of regeln.reverse()) {
    // Grenzen ab einer Tonne aufwärts treffen den Rocks-e nie
    if (/^weight(rating)?\s*>=?\s*([1-9]\d*)(\.\d+)?\s*t?$/.test(r.bedingung)) continue;
    const { offen } = gilt(r.bedingung, zeit);
    if (offen) return { wert: r.wert };
    if (offen === null) return null;
  }
  return {};
}

const unklar = (art, grund) => ({ kmh: null, art, sicher: false, grund });
const SCHRITT = { kmh: null, art: 'spielstrasse', sicher: true, grund: 'Verkehrsberuhigter Bereich: Schrittgeschwindigkeit' };

// -> { kmh | null, art: 'schild'|'zone30'|'zone20'|'spielstrasse'|'wechsel'|'baustelle'|'unbekannt', sicher, grund }
export function limitJetzt(strecke, meter, zeit) {
  const m = abschnittBei(strecke, meter)?.merkmale ?? {};
  const daten = strecke.tempoDaten;
  const hier = daten?.stuecke.filter(x => meter >= x.von && meter < x.bis) ?? [];
  const eins = feld => hier.find(x => x[feld] !== undefined)?.[feld];

  if (eins('baustelle')) return unklar('baustelle', 'Baustelle: Auf die Schilder achten');
  if (eins('wechsel') || m.maxspeed === 'signals') return unklar('wechsel', 'Wechselnde Anzeige: Auf das Schild achten');

  const richtung = m.reversedirection === 'yes' ? 'backward' : 'forward';
  const bedingt = eins('bedingt') ?? m[`maxspeed:${richtung}:conditional`] ?? m['maxspeed:conditional'];
  let wert, zeitlich = false;
  if (bedingt) {
    const b = bedingterWert(bedingt, zeit);
    if (!b) return unklar('unbekannt', 'Zusatzschild nicht sicher lesbar: Auf die Beschilderung achten');
    if (b.wert !== undefined) { wert = b.wert; zeitlich = true; }
  }
  const zone = eins('zone');
  if (wert === 'walk' || (!zeitlich && (m.highway === 'living_street' || zone === 'walk' || m.maxspeed === 'walk'))) return SCHRITT;

  wert ??= tempolimit(m) ?? (Number(zone) || null);
  if (wert == null) return unklar('unbekannt', 'Kein Limit in den Kartendaten');
  const art = !zeitlich && Number(zone) === wert ? `zone${zone}` : 'schild';
  // Ohne Straßendaten kennen wir Zeitzusätze nicht
  return { kmh: wert, art, sicher: !!daten, grund: zeitlich ? 'Zeitlich begrenztes Limit' : daten ? '' : 'Zeitzusätze nicht geprüft' };
}

// ---------- Warnton ----------
let tonAus = null;
// Muss direkt in einem Fingertipp laufen, sonst bleibt Web Audio auf dem iPhone stumm
export function entsperreTon(ctx) {
  if (!ctx) return false;
  ctx.resume?.();
  const q = ctx.createBufferSource();
  q.buffer = ctx.createBuffer(1, 1, 22050);
  q.connect(ctx.destination);
  q.start(0);
  return true;
}

// Zwei kurze Töne. lautstaerke 0 bis 1
export function spieleWarnton(ctx, lautstaerke = 1) {
  const laut = Math.min(1, Math.max(0, Number(lautstaerke) || 0)) * .5;
  if (!ctx || !laut) return false;
  if (ctx.state && ctx.state !== 'running') ctx.resume?.();
  tonAus?.disconnect?.();
  const regler = tonAus = ctx.createGain();
  regler.gain.value = 0;
  regler.connect(ctx.destination);
  const o = ctx.createOscillator();
  o.frequency.value = 880;
  o.connect(regler);
  const t = ctx.currentTime;
  for (const start of [0, .25]) {
    regler.gain.setValueAtTime(0, t + start);
    regler.gain.linearRampToValueAtTime(laut, t + start + .02);
    regler.gain.setValueAtTime(laut, t + start + .13);
    regler.gain.linearRampToValueAtTime(0, t + start + .16);
  }
  o.start(t);
  o.stop(t + .45);
  return true;
}

// ---------- Assistent ----------
const VORLAUF_S = 12, VORLAUF_MIN = 80, VORLAUF_MAX = 200; // m vor dem niedrigeren Limit
const KURZ = 80;        // m: kürzere Abschnitte werden nicht angekündigt
const LUECKE = 30;      // m: so kurze Unterbrechungen zählen nicht
const DRUEBER = 4;      // km/h über dem Limit beginnt „drüber“ ...
const ZURUECK = 1;      // ... und endet erst hier
const NAHE = -3, WEIT = -5;
const SCHRITT_AB = 15, SCHRITT_ZURUECK = 12; // km/h im verkehrsberuhigten Bereich
const HALT = 4000;      // ms, die die Überschreitung anhalten muss
const WIEDER = 30000;   // ms bis zur Wiederholung
const PAUSE = 20000;    // ms mindestens zwischen zwei Warnungen
const OFT = 3;          // Warnungen je Überschreitung
const GENAU = 30;       // m: ungenauer wird nicht gewarnt
const FRISCH = 3000;    // ms Lücke: Zählung beginnt neu

// Zahl nur zum Vergleichen: Schrittgeschwindigkeit liegt unter jedem Schild
const rang = l => l.art === 'spielstrasse' ? 7 : l.kmh;
const dauer = text => Math.round((.8 + text.length / 14) * 10) / 10; // geschätzte Sprechzeit in s

export class Tempoassistent {
  constructor({ warnton = true, sprachwarnung = true, vorwarnung = true, gefahren = true, lautstaerke = 1, hoechst = 45 } = {}) {
    Object.assign(this, { warnton, sprachwarnung, vorwarnung, gefahren, lautstaerke, hoechst });
    this.angesagt = new Map(); // Text -> Zeit, gegen doppelte Hinweise (auch nach Neuberechnung)
    this.strecke = null;
    this.letzte = null;        // letzte brauchbare Messung
    this.stufe = 'normal';
    this.seit = null;          // Überschreitung seit
    this.unten = null;         // wieder eingehalten seit
    this.gewarnt = null;       // Zeit der letzten Warnung
    this.anzahl = 0;
    this.satzOffen = false;
    this.limitAlt = null;
  }

  wechsleStrecke(s) {
    this.strecke = s;
    this.daten = s.tempoDaten;
    this.letzte = null;
    this.seit = null;
    this.merker = [];          // Stellen, die schon angekündigt sind
    const g = [0, s.laenge, ...(s.abschnitte ?? []).map(a => a.bis), ...(s.tempoDaten?.stuecke ?? []).flatMap(x => [x.von, x.bis])];
    this.grenzen = [...new Set(g)].filter(m => m >= 0 && m <= s.laenge).sort((a, b) => a - b);
  }

  // Zusammenhängende Stücke gleichen Limits zwischen ab und bis
  verlauf(ab, bis, zeit) {
    const aus = [];
    const g = this.grenzen;
    for (let i = 0; i < g.length - 1 && g[i] < bis; i++) {
      if (g[i + 1] <= ab) continue;
      const l = limitJetzt(this.strecke, (g[i] + g[i + 1]) / 2, zeit), r = rang(l), alt = aus.at(-1);
      if (alt && alt.r === r && alt.art === l.art) alt.bis = g[i + 1];
      else aus.push({ von: g[i], bis: g[i + 1], r, kmh: l.kmh, art: l.art });
    }
    return aus;
  }

  // Das nächste niedrigere Limit, das lang genug ist
  suche(meter, jetzt, zeit) {
    const teile = this.verlauf(Math.max(0, meter - 200), meter + VORLAUF_MAX + 500, zeit);
    const davor = teile.filter(t => t.von <= meter && t.r != null && (t.bis > meter || t.bis - t.von >= LUECKE)).at(-1);
    const bezug = rang(jetzt) ?? davor?.r ?? null;
    for (let i = 0; i < teile.length; i++) {
      const t = teile[i];
      if (t.von <= meter || t.von - meter > VORLAUF_MAX || t.r == null) continue;
      // Ohne bekanntes Limit davor nur Zonen und verkehrsberuhigte Bereiche nennen
      if (bezug == null ? t.art === 'schild' : t.r >= bezug) continue;
      if (t.art !== 'spielstrasse' && t.kmh >= this.hoechst) continue;
      // War das hier bis eben schon so? Dann ist es keine Neuigkeit
      if (teile.some(x => x.von < t.von && x.r != null && x.r <= t.r && t.von - x.bis <= LUECKE)) continue;
      let ende = t.bis;
      for (const x of teile.slice(i + 1)) if (x.r != null && x.r <= t.r && x.von - ende <= LUECKE) ende = x.bis;
      if (ende - t.von < KURZ) continue;
      return { meter: t.von - meter, bei: t.von, kmh: t.kmh, art: t.art };
    }
    return null;
  }

  hinweisText(v) {
    const abbiegen = this.strecke.hinweise?.some(h => h.meter > this.meter + 5 && Math.abs(h.meter - v.bei) <= 25 && h.art !== 4 && h.art !== 1);
    const vorn = abbiegen ? 'Nach dem Abbiegen' : v.meter >= 40 ? `In ${entfernungText(v.meter)}` : 'Voraus';
    if (v.art === 'spielstrasse') return `${vorn} beginnt ein verkehrsberuhigter Bereich.`;
    if (v.art.startsWith('zone')) return `${vorn} beginnt eine ${v.kmh}er-Zone.`;
    return `${abbiegen ? vorn : 'Voraus'} gilt Tempo ${v.kmh}.`;
  }

  satz(text, art, vorrang) {
    return { text, art, vorrang, dauerS: dauer(text), lautstaerke: this.lautstaerke };
  }

  // kmh = Tempofilter.stand().kmh, zeit = Zeit der Messung in ms, genau = GPS-Genauigkeit in m,
  // belegt = gerade läuft oder folgt gleich eine Abbiegeansage (dann warten die Sätze)
  neu({ meter, kmh, genau = 0, zeit, strecke = this.strecke, belegt = false }) {
    if (!strecke || !Number.isFinite(meter) || !Number.isFinite(zeit)) return { limit: unklar('unbekannt', 'Keine Position'), stufe: 'unbekannt', voraus: null, ansage: null, warnton: false };
    if (strecke !== this.strecke || strecke.tempoDaten !== this.daten) this.wechsleStrecke(strecke);
    this.meter = meter;
    const limit = limitJetzt(strecke, meter, zeit);
    const grenze = limit.art === 'spielstrasse' ? SCHRITT_AB : limit.kmh;

    // Ist die Messung brauchbar? Sprünge im Tempo oder Ort zählen nicht.
    let gut = Number.isFinite(kmh) && kmh >= 0 && Number.isFinite(genau) && genau <= GENAU;
    if (gut && this.letzte) {
      const dt = (zeit - this.letzte.zeit) / 1000;
      if (dt > FRISCH / 1000 || dt < 0) this.seit = null;
      else if (dt > 0 && (Math.abs(kmh - this.letzte.kmh) > 5 + 12 * dt || Math.abs(meter - this.letzte.meter) > 40 + 30 * dt)) {
        gut = false;
        this.letzte = { zeit, kmh, meter }; // bleibt es dabei, gilt ab der nächsten Messung das Neue
        this.seit = null;
      }
    }
    if (gut) this.letzte = { zeit, kmh, meter };

    // Neues Limit: neue Zählung
    if (grenze !== this.limitAlt) {
      this.limitAlt = grenze;
      this.seit = null; this.anzahl = 0; this.satzOffen = false;
      if (this.stufe === 'drueber') this.stufe = 'normal';
    }

    let ton = false, ansage = null;
    if (grenze == null) { this.stufe = 'unbekannt'; this.seit = null; this.satzOffen = false; }
    else if (!gut) {
      this.seit = null;
      // Ein einzelner Sprung ändert die Anzeige nicht, ohne Tempo oder ungenau ist die Stufe unbekannt
      if (!Number.isFinite(kmh) || !(genau <= GENAU)) this.stufe = 'unbekannt';
    }
    else {
      const ueber = kmh - grenze, schritt = limit.art === 'spielstrasse';
      const drueber = this.stufe === 'drueber' ? ueber > (schritt ? SCHRITT_ZURUECK - SCHRITT_AB : ZURUECK) : schritt ? ueber > 0 : ueber >= DRUEBER;
      this.stufe = drueber ? 'drueber' : ueber >= (this.stufe === 'nah' || this.stufe === 'drueber' ? WEIT : NAHE) ? 'nah' : 'normal';
      if (drueber) {
        this.unten = null;
        this.seit ??= zeit;
        const faellig = this.gewarnt == null || zeit - this.gewarnt >= (this.anzahl ? WIEDER : PAUSE);
        if (zeit - this.seit >= HALT && faellig && this.anzahl < OFT) {
          this.gewarnt = zeit; this.anzahl++;
          ton = !!this.warnton;
          this.satzOffen = this.sprachwarnung;
        }
      } else {
        this.seit = null; this.satzOffen = false;
        this.unten ??= zeit;
        if (zeit - this.unten >= 10000) this.anzahl = 0;
      }
    }
    if (this.satzOffen && !belegt && gut && this.stufe === 'drueber') {
      this.satzOffen = false;
      ansage = this.satz(limit.art === 'spielstrasse' ? 'Verkehrsberuhigter Bereich. Bitte Schrittgeschwindigkeit.' : `Du fährst zu schnell. Hier gilt Tempo ${limit.kmh}.`, 'warnung', 2);
    }

    // Vorschau, nach Ankunftszeit an der Stelle berechnet
    const v = Math.max(3, (Number.isFinite(kmh) ? kmh : 30) / 3.6);
    const weit = Math.min(VORLAUF_MAX, Math.max(VORLAUF_MIN, v * VORLAUF_S));
    const voraus = this.suche(meter, limit, zeit + VORLAUF_S * 1000);
    if (voraus && voraus.meter <= weit && this.vorwarnung && !ansage && !belegt
      && !this.merker.some(m => m.r === voraus.kmh && m.art === voraus.art && Math.abs(m.bei - voraus.bei) < 150)) {
      const text = this.hinweisText(voraus), schluessel = `${voraus.art} ${voraus.kmh}`;
      this.merker.push({ r: voraus.kmh, art: voraus.art, bei: voraus.bei });
      if (!(zeit - this.angesagt.get(schluessel) < PAUSE)) { this.angesagt.set(schluessel, zeit); ansage = this.satz(text, 'voraus', 1); }
    }
    if (!ansage && !belegt && this.gefahren) ansage = this.gefahr(meter, weit, zeit);

    return { limit, stufe: this.stufe, voraus, ansage, warnton: ton };
  }

  gefahr(meter, weit, zeit) {
    for (const p of this.strecke.tempoDaten?.punkte ?? []) {
      const vor = p.meter - meter;
      if (vor < 20 || vor > weit || this.merker.some(m => m.art === p.art && m.bei === p.meter)) continue;
      let text = null;
      if (p.art === 'bahnuebergang') text = 'Voraus ein Bahnübergang.';
      else if (p.art === 'schule' || p.art === 'kita') {
        // Nur an Tagen und zu Zeiten mit Betrieb; sind die Ferien unbekannt, lieber hinweisen
        const tag = Math.floor((zeit + 3600000) / 86400000);
        if (gilt('Mo-Fr 07:00-17:00', zeit).offen && !istFeiertag(tag) && !(p.art === 'schule' && istSchulferien(tag))) text = `Achtung, ${p.art === 'schule' ? 'Schule' : 'Kita'} an der Strecke.`;
      } else text = 'Achtung, Gefahrstelle voraus.';
      if (!text || zeit - this.angesagt.get(text) < 60000) continue;
      this.angesagt.set(text, zeit);
      this.merker.push({ art: p.art, bei: p.meter });
      return this.satz(text, 'gefahr', p.art === 'bahnuebergang' ? 2 : 1);
    }
    return null;
  }
}
