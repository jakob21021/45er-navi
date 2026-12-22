// Ansagen: wann welcher Satz kommt (Ansager) und wie er aus dem iPhone klingt (sprich).

// ---------- Sätze ----------
// Art-Nummern wie in strecke.js (Valhalla). Was fehlt, wird nicht angesagt.
const TUN = {
  9: 'leicht rechts abbiegen', 10: 'rechts abbiegen', 11: 'scharf rechts abbiegen', 12: 'wenden', 13: 'wenden',
  14: 'scharf links abbiegen', 15: 'links abbiegen', 16: 'leicht links abbiegen', 17: 'geradeaus auffahren',
  18: 'rechts auffahren', 19: 'links auffahren', 20: 'rechts abfahren', 21: 'links abfahren',
  22: 'geradeaus weiterfahren', 23: 'rechts halten', 24: 'links halten', 25: 'einfädeln',
  28: 'auf die Fähre fahren', 37: 'rechts einfädeln', 38: 'links einfädeln',
};
const ZIEL = { 4: '', 5: ' Es liegt rechts.', 6: ' Es liegt links.' };
const MIT_NAME = new Set([9, 10, 11, 14, 15, 16]);
const ZAHL = ['', 'erste', 'zweite', 'dritte', 'vierte', 'fünfte', 'sechste', 'siebte', 'achte'];

// Aus „A 2 / Kurt-Schumacher-Str. / B54“ wird ein gut sprechbarer Name. Autobahnnummern fallen weg.
export function strassenName(roh = '') {
  const teile = roh.split(/[/;]/)
    .map(t => t.trim().replace(/Str\.(?=$|\s)/g, 'Straße').replace(/str\.(?=$|\s)/g, 'straße').replace(/^([BLK])\s*(\d+)$/, '$1 $2'))
    .filter(t => t && !/\b[AE]\s*\d+\b/.test(t));
  return teile.find(t => !/^[BLK] \d+$/.test(t)) ?? teile[0] ?? '';
}

function mitName(tun, name) {
  if (!name) return tun;
  const wohin = /^[BLK] \d+$/.test(name) ? `auf die ${name}`
    : /(straße|strasse|allee|gasse|chaussee)$/i.test(name) && !/^(Am|An|Auf|Im|In|Zur|Zum) /.test(name) ? `in die ${name}`
    : /(weg|ring|damm|wall)$/i.test(name) && !/^(Am|An|Auf|Im|In|Zur|Zum) /.test(name) ? `in den ${name}` : null;
  if (!wohin) return `${tun}, ${name}`;
  return tun.replace(/ (abbiegen|nehmen)$/, ` ${wohin} $1`);
}

const ausfahrtText = h => h.ausfahrt ? `die ${ZAHL[h.ausfahrt] ?? h.ausfahrt + '.'} Ausfahrt nehmen` : 'die Ausfahrt nehmen';

// Kurzform für „und danach gleich …“
function danach(h) {
  if (h.art in ZIEL) return h.zwischen ? 'bist du am Zwischenziel' : 'bist du am Ziel';
  if (h.art === 26) return `im Kreisverkehr ${ausfahrtText(h)}`;
  return TUN[h.art];
}

export function entfernungText(m) {
  if (m < 100) return `${Math.max(10, Math.round(m / 10) * 10)} Metern`;
  if (m < 975) return `${Math.round(m / 50) * 50} Metern`;
  const km = Math.round(m / 500) / 2;
  if (km === 1) return 'einem Kilometer';
  if (km === 1.5) return 'anderthalb Kilometern';
  return `${String(km).replace('.', ',')} Kilometern`;
}

// stufe: 'fern' | 'vor' | 'nah', m = Meter bis zum Abbiegen
export function satz(h, stufe, m) {
  if (h.art in ZIEL) {
    const was = h.zwischen ? 'dein Zwischenziel' : 'dein Ziel';
    return stufe === 'nah' ? `Du erreichst ${was}.${ZIEL[h.art]}` : `In ${entfernungText(m)} erreichst du ${was}.`;
  }
  const name = stufe !== 'nah' ? strassenName(h.strasse) : '';
  if (h.art === 26) {
    const tun = mitName(ausfahrtText(h), name);
    return stufe === 'nah' ? `Jetzt ${tun}.` : stufe === 'vor' && m < 120 ? `Im Kreisverkehr ${tun}.` : `In ${entfernungText(m)} im Kreisverkehr ${tun}.`;
  }
  const tun = mitName(TUN[h.art], MIT_NAME.has(h.art) ? name : '');
  return stufe === 'nah' ? `Jetzt ${tun}.` : `In ${entfernungText(m)} ${tun}.`;
}

// ---------- Zeitpunkt ----------
// Abstand in Metern je Stufe: mindestens so viele Meter oder so viele Sekunden Fahrt
const STUFEN = {
  wenig: { vor: [100, 12], nah: [30, 4], nurEine: true },
  normal: { vor: [200, 22], nah: [30, 4] },
  viel: { fern: [800, 60], vor: [200, 22], nah: [30, 4] },
};

export class Ansager {
  constructor(strecke, { haeufigkeit = 'normal' } = {}) {
    this.plan = STUFEN[haeufigkeit] ?? STUFEN.normal;
    this.hinweise = strecke.hinweise.filter((h, i) => i > 0 && (h.art in TUN || h.art in ZIEL || h.art === 26))
      .map((h, i, a) => (h.art in ZIEL && i < a.length - 1 ? { ...h, zwischen: true } : h));
    this.gesagt = new Set();
  }

  // Welche Stufe ist an dieser Stelle dran? { i, stufe, ... } oder null
  stufeBei(meter, kmh) {
    const v = Math.max(3, (Number.isFinite(kmh) ? kmh : 30) / 3.6); // ohne Tempo: Annahme 30 km/h
    // Erst wenn eine Abbiegung hinter uns liegt, kommt die nächste dran
    const i = this.hinweise.findIndex(h => h.meter >= meter - 5);
    if (i < 0) return null;
    const h = this.hinweise[i], m = Math.max(0, h.meter - meter);
    // fern und vor auf 50 m gerundet, damit die gesprochene Zahl glatt ist
    const weit = s => this.plan[s] ? Math.max(this.plan[s][0], s === 'nah' ? v * this.plan[s][1] : Math.round(v * this.plan[s][1] / 50) * 50) : 0;
    const nah = weit('nah'), vor = weit('vor'), fern = weit('fern');

    // Nicht zwei Sätze kurz nacheinander: eine Stufe entfällt, wenn die nächste gleich folgt
    const stufe = m <= nah ? 'nah'
      : m <= vor && m > nah + v * 3 ? 'vor'
      : m <= fern && m > vor + v * 10 ? 'fern' : null;
    return { i, stufe, m, v, nah };
  }

  // Kommt in den nächsten Sekunden eine Abbiegeansage, oder sind wir gerade vor der Abbiegung? Dann warten andere Sätze.
  bald(meter, kmh, sekunden = 4) {
    for (let s = 0; s <= sekunden; s++) {
      const x = this.stufeBei(meter + Math.max(0, Number.isFinite(kmh) ? kmh : 30) / 3.6 * s, kmh);
      if (!x) return false;
      if (x.m <= x.nah || (x.stufe && !this.gesagt.has(x.i + x.stufe))) return true;
    }
    return false;
  }

  pruefe(meter, kmh) {
    const x = this.stufeBei(meter, kmh);
    if (!x?.stufe || this.gesagt.has(x.i + x.stufe)) return null;
    const { i, stufe, m, v } = x, h = this.hinweise[i];
    this.merke(i, stufe);
    if (this.plan.nurEine) this.merke(i, 'nah');

    let text = satz(h, stufe, m);
    const n = this.hinweise[i + 1];
    const abstand = n ? n.meter - h.meter : Infinity;
    if (stufe !== 'fern' && abstand <= Math.max(60, v * 7)) {
      text = `${text.replace(/\.( Es liegt \w+\.)?$/, '')}, und danach gleich ${danach(n)}.`;
      this.merke(i + 1, 'vor');
      // Sehr dicht oder „wenig“: die zweite Abbiegung ist damit angesagt
      if (this.plan.nurEine || (stufe === 'nah' && abstand < 40)) this.merke(i + 1, 'nah');
    }
    return text;
  }

  merke(i, stufe) { // eine Stufe erledigt auch alle früheren
    for (const s of ['fern', 'vor', 'nah']) { this.gesagt.add(i + s); if (s === stufe) break; }
  }
}

// ---------- Sprachausgabe (iOS Safari) ----------
// Bekannte Eigenheiten, Stand 21.12.2026:
// 1. Das erste speak() muss aus einem Fingertipp kommen (bugs.webkit.org/show_bug.cgi?id=159656) -> entsperren().
// 2. getVoices() ist anfangs oft leer (w3.org/Bugs/Public/show_bug.cgi?id=22003) und auf iOS unvollständig
//    (developer.apple.com/forums/thread/764438) -> bei jedem Satz neu fragen, lang immer setzen.
// 3. Nach cancel() kommen onstart/onend nicht zuverlässig (bugs.webkit.org/show_bug.cgi?id=238189)
//    -> wir verlassen uns auf keines der Ereignisse.
// 4. Andere Musik wird leiser gestellt (bugs.webkit.org/show_bug.cgi?id=278598).
// NICHT belegt, Vorsichtsmaßnahme: nach App-Wechsel oder Anruf resume() und Warteschlange leeren.
// NUR AM ECHTEN IPHONE PRÜFBAR: Stimme und Klang, Verhalten nach Anruf und App-Wechsel,
// Stummmodus, Ausgabe über Bluetooth, Zusammenspiel mit Musik.
const GUT = /Anna|Petra|Markus|Viktor|Helena|Yannick|Martin/;
const SPASS = /Eddy|Flo|Grandma|Grandpa|Oma|Opa|Reed|Rocko|Sandy|Shelley/; // künstlich klingende Apple-Stimmen

export function waehleStimme(stimmen) {
  const de = stimmen.filter(s => /^de([-_]|$)/i.test(s.lang));
  const note = s => (/de[-_]DE/i.test(s.lang) ? 8 : 0) + (GUT.test(s.name) ? 4 : 0) + (SPASS.test(s.name) ? -6 : 0)
    + (/premium|enhanced|erweitert/i.test(s.name + (s.voiceURI ?? '')) ? 2 : 0) + (s.localService ? 1 : 0);
  return de.sort((a, b) => note(b) - note(a))[0] ?? null;
}

export function baueSprecher({ synth = globalThis.speechSynthesis, Aeusserung = globalThis.SpeechSynthesisUtterance, dokument = globalThis.document } = {}) {
  let leise = false, offen = null; // offen: Verweis halten, damit der Satz nicht vorzeitig weggeräumt wird
  const geht = () => !!synth && !!Aeusserung;
  const sage = (text, laut) => {
    const a = new Aeusserung(text);
    a.lang = 'de-DE'; a.volume = laut;
    const stimme = waehleStimme(synth.getVoices());
    if (stimme) a.voice = stimme;
    offen = a;
    synth.speak(a);
  };
  synth?.getVoices(); // stößt das Laden der Stimmen an
  dokument?.addEventListener('visibilitychange', () => {
    if (!geht() || dokument.visibilityState !== 'visible') return;
    synth.cancel(); synth.resume(); // alte Sätze sind überholt
  });
  return {
    sprich(text, laut = 1) {
      if (leise || !geht() || !text) return false;
      if (synth.speaking || synth.pending) synth.cancel(); // die neueste Ansage gilt
      synth.resume();
      sage(text.replace(/\s*\/\s*/g, ', '), Math.min(1, Math.max(0, laut)));
      return true;
    },
    stumm(an) { leise = !!an; if (leise) synth?.cancel(); },
    entsperren() { // direkt im Klick-Handler aufrufen, ohne await davor
      if (!geht()) return false;
      synth.resume();
      sage('.', 0);
      return true;
    },
  };
}

let standard;
const sprecher = () => (standard ??= baueSprecher());
export const sprich = (text, laut) => sprecher().sprich(text, laut);
export const stumm = an => sprecher().stumm(an);
export const entsperren = () => sprecher().entsperren();
