// Fahrtsperre für die Messstellen-Ansicht (§ 23 Abs. 1c StVO): nur vor der Fahrt, nie während der Fahrt.
// Messung = { punkt: [lon, lat], genau (m), tempo (m/s oder null), zeit (ms) } wie in gps.js.
//
// Regeln:
//  - Zu ist der Normalfall. Offen nur nach bewusster Bestätigung bestaetige(), höchstens 10 Minuten.
//  - navigationStart() (auch Probefahrt) und erkannte Fahrt sperren und merken sich das über ein Neuladen.
//  - Wieder auf geht es erst, wenn keine Navigation läuft, 5 Minuten keine Bewegung war UND bestätigt wird.
//    Ampel und Stau öffnen also nichts von selbst.
//  - Ohne GPS gilt dieselbe Regel; dann ist die Bestätigung die einzige Sicherung.
// Alle Schwellen sind Schätzungen und wurden nicht im Auto geprüft.
import { Tempofilter } from './gps.js';
import { abstand } from './strecke.js';

export const SPERRE = {
  kmh: 9,              // darüber gilt als Fahrt (Gehen liegt darunter)
  dauer: 5000,         // so lange muss die Bewegung anhalten
  weg: 12,             // m: so weit muss man dabei mindestens gekommen sein
  ruhe: 5 * 60000,     // Stillstand vor dem Wiederöffnen
  offen: 10 * 60000,   // so lange gilt eine Bestätigung
};
const SCHLUESSEL = '45er.fahrtsperre';

export class Fahrtsperre {
  constructor({ jetzt = () => Date.now(), speicher = globalThis.localStorage } = {}) {
    this.jetzt = jetzt; this.speicher = speicher;
    this.filter = new Tempofilter({ uhr: jetzt });
    this.navigation = false;
    this.gesperrt = false; this.ursache = null; this.bewegung = 0;
    this.bestaetigt = null;   // Zeit der letzten Bestätigung, nur im Arbeitsspeicher
    this.serie = null;        // laufende Bewegung: { punkt, zeit, anzahl }
    this.hoerer = new Set(); this.gespeichert = 0;
    this.laden();
  }

  laden() {
    let roh = null;
    try { roh = this.speicher?.getItem(SCHLUESSEL); } catch { return; }
    if (!roh) return;
    try {
      const s = JSON.parse(roh);
      if (!s.gesperrt) return;
      this.gesperrt = true;
      this.ursache = s.ursache === 'fahrt' ? 'fahrt' : 'navigation';
      this.bewegung = Number.isFinite(s.bewegung) ? Math.min(s.bewegung, this.jetzt()) : this.jetzt();
      // Neu geladen während einer Navigation: die 5 Minuten beginnen jetzt
      if (s.navigation) { this.bewegung = this.jetzt(); this.sichern(); }
    } catch { // unlesbar: vorsichtshalber gesperrt
      this.gesperrt = true; this.ursache = 'fahrt'; this.bewegung = this.jetzt();
    }
  }

  sichern() {
    this.gespeichert = this.jetzt();
    try {
      this.speicher?.setItem(SCHLUESSEL, JSON.stringify({ gesperrt: this.gesperrt, ursache: this.ursache, bewegung: this.bewegung, navigation: this.navigation }));
    } catch { /* Speicher voll oder gesperrt: die Sperre gilt dann nur bis zum Neuladen */ }
  }

  // Wird gerufen, sobald die Ansicht durch ein Ereignis zugeht. Dann Daten und Anzeige entfernen.
  beiSperre(fn) { this.hoerer.add(fn); return () => this.hoerer.delete(fn); }
  raeumen() { for (const fn of [...this.hoerer]) try { fn(this.grund); } catch { /* ein Hörer darf die anderen nicht aufhalten */ } }

  sperren(ursache) {
    const neu = !this.gesperrt;
    this.gesperrt = true; this.bestaetigt = null;
    if (neu || ursache === 'navigation') this.ursache = ursache;
    this.bewegung = this.jetzt();
    this.sichern();
    if (neu) this.raeumen();
  }

  navigationStart() { this.navigation = true; this.sperren('navigation'); }
  navigationEnde() {
    if (!this.navigation && !this.gesperrt) return;
    this.navigation = false; this.bewegung = this.jetzt(); // ab hier zählen die 5 Minuten
    this.sichern();
  }

  neu(m) {
    this.filter.neu(m);
    const f = this.filter;
    // nur Messungen, die der Tempofilter angenommen hat (keine Sprünge, nicht zu ungenau)
    if (!m || f.zeit !== m.zeit || f.spruenge || f.ungenau || f.kmh == null) return this.offen;
    if (f.kmh < SPERRE.kmh) { this.serie = null; return this.offen; }
    if (!this.serie || m.zeit - this.serie.zuletzt > 30000) this.serie = { punkt: m.punkt, zeit: m.zeit, anzahl: 0 };
    this.serie.anzahl++; this.serie.zuletzt = m.zeit;
    const faehrt = this.serie.anzahl >= 3 && m.zeit - this.serie.zeit >= SPERRE.dauer
      && abstand(this.serie.punkt, m.punkt) > Math.max(SPERRE.weg, m.genau || 0);
    if (!this.gesperrt) { if (faehrt) this.sperren('fahrt'); }
    else {
      this.bewegung = this.jetzt();
      if (this.jetzt() - this.gespeichert > 10000) this.sichern();
    }
    return this.offen;
  }

  get offen() {
    return !this.gesperrt && this.bestaetigt != null && this.jetzt() - this.bestaetigt < SPERRE.offen;
  }

  // 'navigation' | 'fahrt' | 'unbestaetigt' | null (offen)
  get grund() { return this.gesperrt ? this.ursache : this.offen ? null : 'unbestaetigt'; }

  // Frühester Zeitpunkt für das Wiederöffnen, null wenn keine Sperre oder die Navigation noch läuft
  get wartetBis() { return this.gesperrt && !this.navigation ? this.bewegung + SPERRE.ruhe : null; }

  get kannBestaetigen() {
    const bewegt = this.serie && this.filter.stand().kmh >= SPERRE.kmh;
    if (bewegt) return false;
    return !this.gesperrt || (!this.navigation && this.jetzt() >= this.wartetBis);
  }

  // Nur auf ausdrücklichen Tipp: „Ich fahre nicht, die Fahrt ist zu Ende.“
  bestaetige() {
    if (!this.kannBestaetigen) return false;
    this.gesperrt = false; this.ursache = null; this.bestaetigt = this.jetzt();
    this.sichern();
    return true;
  }

  // App in den Hintergrund oder Ansicht zu: Bestätigung verfällt, Daten weg. Eine Sperre bleibt.
  vergessen() { this.bestaetigt = null; this.raeumen(); }
}
