// GPS ohne Bildschirm: Tempo filtern und die Position auf die Strecke setzen.
// Messung = { punkt: [lon, lat], genau (m), tempo (m/s oder null), kurs (Grad oder null), zeit (ms) }
// Alle Schwellen sind Schätzungen aus simulierten Fahrten und müssen im Auto geprüft werden.
import { abstand, kurs, punktBei } from './strecke.js';

const GRAD = 111320;
const SPRUNG = 55; // m/s (200 km/h): schneller ist kein Auto, sondern ein GPS-Fehler
const gueltig = m => !!m && Array.isArray(m.punkt) && m.punkt.every(Number.isFinite) && Number.isFinite(m.zeit);
const winkel = (a, b) => Math.abs((a - b + 540) % 360 - 180);
const hatTempo = m => Number.isFinite(m.tempo) && m.tempo >= 0;

// ---------- Tempo ----------
const UNGENAU = 50;    // m: darüber zeigen wir keine Zahl
const ALT = 3000;      // ms ohne neue Messung: veraltet
const ALT_STEHT = 5000;// im Stand meldet das Handy seltener
const WEG = 10000;     // ms: kein Signal

export class Tempofilter {
  constructor({ uhr = () => Date.now() } = {}) { this.uhr = uhr; this.leeren(); }

  leeren() {
    this.verlauf = [];   // gute Messungen der letzten Sekunden
    this.kmh = null; this.steht = false; this.ungenau = false;
    this.zeit = null;    // Zeit der letzten angenommenen Messung
    this.spruenge = 0; this.ausreisser = null;
  }

  neu(m) {
    if (!gueltig(m)) return this.stand();
    if (this.zeit != null && m.zeit <= this.zeit) return this.stand(m.zeit); // doppelt oder verspätet
    const genau = Number.isFinite(m.genau) ? m.genau : Infinity;
    if (genau > UNGENAU) { this.ungenau = true; this.zeit = m.zeit; this.kmh = null; this.verlauf = []; return this.stand(m.zeit); }
    if (this.zeit != null && m.zeit - this.zeit > ALT_STEHT) { this.verlauf = []; this.kmh = null; this.steht = false; }

    const davor = this.verlauf.at(-1);
    if (davor) {
      const dt = (m.zeit - davor.zeit) / 1000;
      const sprungOrt = (abstand(davor.punkt, m.punkt) - genau - davor.genau) / dt > SPRUNG;
      const sprungTempo = hatTempo(m) && hatTempo(davor) && Math.abs(m.tempo - davor.tempo) / dt > 10; // mehr als 1 g
      if (sprungOrt || sprungTempo) {
        if (++this.spruenge < 3) return this.stand(m.zeit);
        this.verlauf = []; this.kmh = null; // dreimal hintereinander: dann stimmt wohl das Neue
      }
    }
    this.spruenge = 0; this.ungenau = false;
    const dt = this.zeit == null ? 1 : (m.zeit - this.zeit) / 1000;
    this.zeit = m.zeit;
    this.verlauf.push({ punkt: m.punkt, zeit: m.zeit, genau, tempo: m.tempo });
    while (m.zeit - this.verlauf[0].zeit > 8000) this.verlauf.shift();

    const roh = hatTempo(m) ? m.tempo : this.ausOrt();
    if (roh == null) { this.kmh = null; return this.stand(m.zeit); }
    // Stillstand mit zwei Schwellen, damit die Anzeige an der Ampel nicht flackert
    this.steht = this.steht ? roh < 1 : roh < 0.6;
    const neu = this.steht ? 0 : roh * 3.6;
    // Kleine Schwankungen glätten, echte Änderungen sofort zeigen
    const tau = hatTempo(m) ? 0.7 : 1.2;
    const sofort = this.kmh == null || this.steht || Math.abs(neu - this.kmh) > 6;
    this.kmh = sofort ? neu : this.kmh + (1 - Math.exp(-dt / tau)) * (neu - this.kmh);
    return this.stand(m.zeit);
  }

  // Ersatz, wenn das Gerät kein Tempo liefert: Ausgleichsgerade durch die letzten Orte.
  // Ein Tempo zählt erst, wenn es klar größer ist als das Rauschen.
  ausOrt() {
    const kurz = gerade(this.verlauf.filter(q => this.zeit - q.zeit <= 4000)), lang = gerade(this.verlauf);
    if (kurz && kurz.tempo > kurz.rauschen) return kurz.tempo;
    if (!lang) return null;
    if (lang.tempo > lang.rauschen) return lang.tempo;
    return lang.dauer >= 5 && lang.rauschen < 2.5 ? 0 : null; // zu ungenau für „steht“: unbekannt
  }

  stand(jetzt = this.uhr()) {
    if (this.zeit == null) return { kmh: null, zustand: 'kein-signal' };
    const alter = jetzt - this.zeit;
    if (alter > WEG) return { kmh: null, zustand: 'kein-signal' };
    if (alter > (this.steht ? ALT_STEHT : ALT)) return { kmh: null, zustand: 'veraltet' };
    if (this.ungenau) return { kmh: null, zustand: 'ungenau' };
    if (this.kmh == null) return { kmh: null, zustand: 'ungenau' };
    return { kmh: this.kmh, zustand: this.steht ? 'steht' : 'ok' };
  }
}

// Tempo der Ausgleichsgeraden und die Schwelle, unter der es auch Rauschen sein kann (m/s)
function gerade(v) {
  const n = v.length;
  if (n < 3) return null;
  const dauer = (v[n - 1].zeit - v[0].zeit) / 1000;
  if (dauer < 2) return null;
  const kx = Math.cos(v[0].punkt[1] * Math.PI / 180) * GRAD;
  const p = v.map(q => [(q.zeit - v[0].zeit) / 1000, (q.punkt[0] - v[0].punkt[0]) * kx, (q.punkt[1] - v[0].punkt[1]) * GRAD]);
  const mittel = i => p.reduce((s, q) => s + q[i], 0) / n;
  const t = mittel(0), x = mittel(1), y = mittel(2);
  let oben = 0, rechts = 0, unten = 0;
  for (const q of p) { oben += (q[0] - t) * (q[1] - x); rechts += (q[0] - t) * (q[2] - y); unten += (q[0] - t) ** 2; }
  const genau = v.reduce((s, q) => s + q.genau, 0) / n;
  return { dauer, tempo: Math.hypot(oben, rechts) / unten, rauschen: 3 * genau / 1.5 / Math.sqrt(unten) };
}

// ---------- Position auf der Strecke ----------
const UNBRAUCHBAR = 100; // m Genauigkeit: Messung ignorieren
const SICHER = 40;       // m: nur solche Messungen zählen für „daneben“
const AUSFALL = 6;       // s ohne Messung: Suchfenster weit öffnen

// Alle Abschnitte zwischen vonM und bisM mit ihrem nächsten Punkt zu pos
function kandidaten(s, pos, vonM, bisM) {
  const kx = Math.cos(pos[1] * Math.PI / 180) * GRAD, aus = [];
  for (let i = 0; i < s.punkte.length - 1; i++) {
    if (s.meter[i + 1] < vonM) continue;
    if (s.meter[i] > bisM) break;
    const a = s.punkte[i], b = s.punkte[i + 1];
    const ax = (a[0] - pos[0]) * kx, ay = (a[1] - pos[1]) * GRAD;
    const dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * GRAD;
    const l2 = dx * dx + dy * dy;
    if (!l2) continue;
    const roh = -(ax * dx + ay * dy) / l2;
    const l = s.meter[i + 1] - s.meter[i];
    const t = Math.max(Math.max(0, (vonM - s.meter[i]) / l), Math.min(1, Math.min((bisM - s.meter[i]) / l, roh)));
    aus.push({ d: Math.hypot(ax + t * dx, ay + t * dy), meter: s.meter[i] + t * l, kurs: kurs(a, b) });
  }
  return aus;
}

// Der erste zusammenhängende Durchgang an dieser Stelle, darin der beste Punkt.
// So gewinnt an Kreuzungen und Parallelstücken der frühere Teil der Strecke.
function ersterDurchgang(liste) {
  if (!liste.length) return null;
  let best = liste[0];
  for (const k of liste) {
    if (k.meter - best.meter > 100) break;
    if (k.d < best.d) best = k;
  }
  return best;
}

export class Positionsfinder {
  constructor(strecke, { start = null } = {}) {
    this.s = strecke;
    this.meter = start ?? 0;
    this.gefunden = start != null;
    this.meterZeit = null;       // wann this.meter zuletzt bestätigt wurde
    this.vorher = null;          // letzte angenommene Messung
    this.anker = null; this.richtung = null; // Fahrtrichtung aus den Orten
    this.wegZahl = 0; this.wegSeit = 0; this.daneben = false; this.gut = 0;
    this.zurueck = null; this.spruenge = 0;
    this.letzt = { meter: this.meter, punkt: punktBei(strecke, this.meter), kurs: 0, abstand: 0, daneben: false, sicher: false };
  }

  neu(m) {
    const unsicher = () => (this.letzt = { ...this.letzt, sicher: false });
    if (!gueltig(m)) return unsicher();
    const genau = Number.isFinite(m.genau) ? m.genau : UNGENAU;
    const dt = this.vorher ? (m.zeit - this.vorher.zeit) / 1000 : null;
    if (genau > UNBRAUCHBAR || (dt != null && dt <= 0)) return unsicher();
    const strecke = this.vorher ? abstand(this.vorher.punkt, m.punkt) : 0;
    if (this.vorher && (strecke - genau - this.vorher.genau) / dt > SPRUNG) {
      if (++this.spruenge < 3) return unsicher();
    }
    this.spruenge = 0;
    const v = hatTempo(m) ? m.tempo : dt && dt < AUSFALL ? strecke / dt : 0;
    const ist = this.fahrtrichtung(m, v, genau);
    this.vorher = { punkt: m.punkt, zeit: m.zeit, genau };

    const grenze = Math.min(90, Math.max(22, genau * 1.8));
    const passtNicht = k => !k || k.d > grenze
      || (ist != null && winkel(ist, k.kurs) > 60 && k.d > Math.max(12, genau))  // quer zur Strecke: abgebogen
      || (ist != null && winkel(ist, k.kurs) > 135);                              // Gegenrichtung
    let best, ausfall = false;

    if (!this.gefunden) {
      const nah = kandidaten(this.s, m.punkt, 0, Infinity);
      const passend = ersterDurchgang(nah.filter(k => k.d <= grenze && (ist == null || winkel(ist, k.kurs) < 90)));
      best = passend ?? nah.reduce((a, b) => (b.d < a.d ? b : a), nah[0]);
      if (passend) { // Einstieg irgendwo auf der Strecke: sofort übernehmen
        this.gefunden = true; this.daneben = false; this.wegZahl = 0; this.meter = passend.meter;
      }
    } else {
      const seit = this.meterZeit == null ? 1 : (m.zeit - this.meterZeit) / 1000;
      ausfall = dt != null && dt > AUSFALL;
      let vor = Math.max(v, 3) * seit * 1.5 + genau + 30;
      if (ausfall) vor = Math.max(v, 12.5) * dt * 1.5 + 150;
      else vor = Math.min(vor, 400);
      const erwartet = this.meter + v * Math.min(seit, ausfall ? seit : 10);
      const sigma = Math.max(8, genau), spanne = ausfall ? 300 : 60;
      const punkte = k => (k.d / sigma) ** 2
        + (ist == null ? 0 : Math.min(8, (winkel(ist, k.kurs) / 45) ** 2))
        + ((k.meter - erwartet) / spanne) ** 2;
      for (const k of kandidaten(this.s, m.punkt, this.meter - 30 - genau, this.meter + vor))
        if (!best || punkte(k) < punkte(best)) best = k;
    }

    let weg = passtNicht(best);
    // Abgekürzt oder nach Umweg wieder auf der Strecke: erst nach drei stimmigen Messungen springen
    if (weg && this.gefunden && ist != null) {
      const k = ersterDurchgang(kandidaten(this.s, m.punkt, Math.max(0, this.meter - 100), Infinity)
        .filter(k => k.d <= grenze * 0.8 && winkel(ist, k.kurs) < 45));
      const z = this.zurueck;
      const weiter = k && z && k.meter > z.meter && k.meter - z.meter < v * (m.zeit - z.zeit) / 500 + 40;
      this.zurueck = k ? { meter: k.meter, zeit: m.zeit, zahl: weiter ? z.zahl + 1 : 1 } : null;
      if (this.zurueck?.zahl >= 3) { best = k; weg = false; this.wegZahl = 0; this.daneben = false; }
    }

    if (weg) {
      this.gut = 0;
      if (genau <= SICHER) {
        if (!this.wegZahl) this.wegSeit = m.zeit;
        this.wegZahl++;
        if (this.wegZahl >= 3 && m.zeit - this.wegSeit >= 2000) this.daneben = true;
      }
    } else {
      this.zurueck = null; this.wegZahl = 0;
      if (this.daneben && ++this.gut >= 2) this.daneben = false;
      if (!this.daneben) {
        // Kleines Zurückzittern ignorieren, die Anzeige läuft nicht rückwärts
        if (!(best.meter < this.meter && this.meter - best.meter < 30 + genau)) this.meter = best.meter;
        this.meterZeit = m.zeit;
      }
    }

    const aufLinie = !this.daneben && this.gefunden;
    return (this.letzt = {
      meter: this.meter,
      punkt: aufLinie ? punktBei(this.s, this.meter) : m.punkt,
      kurs: aufLinie ? this.kursBei(this.meter) : ist ?? this.letzt.kurs,
      abstand: best?.d ?? Infinity,
      daneben: this.daneben,
      sicher: aufLinie && !weg && genau <= SICHER,
    });
  }

  // Fahrtrichtung: vom Gerät, sonst aus den letzten Orten. Unter 2,5 m/s unbrauchbar.
  fahrtrichtung(m, v, genau) {
    if (!this.anker) this.anker = { punkt: m.punkt, zeit: m.zeit };
    else if (abstand(this.anker.punkt, m.punkt) > Math.max(12, genau)) {
      this.richtung = { grad: kurs(this.anker.punkt, m.punkt), zeit: m.zeit };
      this.anker = { punkt: m.punkt, zeit: m.zeit };
    }
    if (v <= 2.5) return null;
    if (Number.isFinite(m.kurs) && m.kurs >= 0) return m.kurs;
    return this.richtung && m.zeit - this.richtung.zeit < 3000 ? this.richtung.grad : null;
  }

  kursBei(meter) {
    return kurs(punktBei(this.s, Math.min(meter, this.s.laenge - 1)), punktBei(this.s, Math.min(meter + 5, this.s.laenge)));
  }
}
