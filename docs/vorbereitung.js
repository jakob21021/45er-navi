// Fahrtvorbereitung: bekannte Messstellen VOR der Fahrt ansehen (§ 23 Abs. 1c StVO verbietet das während der Fahrt).
// app.js lädt diese Datei erst beim Öffnen. Die Fahrtsperre entscheidet allein, ob etwas zu sehen ist.
// Geht sie zu, verschwinden Liste, Marken und Daten sofort und ohne Meldung.
import { ladeMessstellen, HINWEIS } from './messstellen.js';
import { abstand } from './strecke.js';
import { alsUhr, alsWeg } from './fahrt.js';
import { $, baue, bild } from './oberflaeche.js';
import { tageText } from './ablauf.js';

const ART = { tempo: 'Geschwindigkeit', rotlicht: 'Rotlicht', 'rotlicht-tempo': 'Rotlicht und Geschwindigkeit', abschnitt: 'Abschnittskontrolle', mobil: 'Mobile Kontrolle' };
const GRUPPEN = { bestaetigt: ['Bestätigt', 'Feste Anlage, von der Stadt gemeldet.'], begrenzt: ['Zeitlich begrenzt angekündigt', 'Von der Stadt für diese Tage angekündigt, meist ohne genaue Stelle.'], moeglich: ['Möglich oder unvollständig', 'Aus OpenStreetMap oder aus Verzeichnissen. Das ist keine Ankündigung, und es kann veraltet sein.'] };
const VERLASS = { amtlich: 'Angabe der Stadt', gemeinschaft: 'Von Freiwilligen eingetragen, nicht amtlich geprüft', widerspruechlich: 'Quellen widersprechen sich' };
const ZUSTAND = { ok: '', fehler: 'Abruf fehlgeschlagen', veraltet: 'veraltet', 'nicht eingerichtet': 'noch nicht eingerichtet' };

export const stufeVon = s => (s.dauer === 'begrenzt' ? 'begrenzt' : s.bestaetigt && s.dauer === 'dauerhaft' && s.verlaesslichkeit !== 'widerspruechlich' ? 'bestaetigt' : 'moeglich');
// Schalter: feste Anlagen und Angaben der Städte
export const gewaehlt = (stellen, e) => stellen.filter(s => (s.dauer === 'dauerhaft' ? e.messFest : e.messAmtlich));
const tag = t => new Date(t).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });

// app: { sperre, karte, einstellungen(), wechsle, ansicht, start(), ortung, ort() }
export function baueVorbereitung(app) {
  const { sperre, karte } = app; let daten = null, stopp = null, uhr = null, wahl = null, offen = false, war = null; const auf = new Set();

  function raeume() { // Daten, Marken und DOM weg
    stopp?.abort(); stopp = null; daten = null; wahl = null; auf.clear(); karte.raeumeVorbereitung(); $('v-inhalt').replaceChildren();
  }
  function zu() { // Ansicht zu
    if (!offen) return; offen = false; clearInterval(uhr); app.ortung.dauer(false); raeume(); if (app.ansicht() === 'vorbereitung' && sperre.grund !== 'navigation') app.start(); // beim Losfahren wechselt app.js selbst zur Fahrt, Ziel und Start bleiben
  }
  sperre.beiSperre(zu);
  $('v-zu').onclick = () => { zu(); sperre.vergessen(); };

  function oeffne() {
    offen = true; app.wechsle('vorbereitung'); app.ortung.dauer(true); // GPS läuft mit, sonst merkt niemand die Abfahrt
    clearInterval(uhr); uhr = setInterval(pruefe, 1000); war = null; pruefe();
  }
  function pruefe() {
    const zustand = sperre.offen ? 'offen' : `${sperre.grund}|${sperre.kannBestaetigen}|${sperre.wartetBis ?? ''}`;
    if (zustand === war) return; const vorher = war; war = zustand;
    if (sperre.offen) return zeigeDaten();
    raeume(); if (vorher === 'offen') return zu(); // abgelaufen
    zeigeTor();
  }
  function zeigeTor() {
    const wartet = sperre.wartetBis, darf = sperre.kannBestaetigen;
    $('v-inhalt').replaceChildren(baue('p', {}, 'Hier siehst du bekannte Messstellen, um dich vor der Fahrt vorzubereiten. Während der Fahrt ist das verboten (§ 23 Abs. 1c StVO). Sobald du losfährst, schließt sich die Ansicht und bleibt zu.'),
      darf ? baue('button.haupt', { onclick: () => { if (sperre.bestaetige()) { war = null; pruefe(); } } }, wartet ? 'Die Fahrt ist zu Ende' : 'Ich fahre gerade nicht')
        : baue('p.zusatz', {}, sperre.grund === 'navigation' && !wartet ? 'Geschlossen, solange die Navigation läuft.' : wartet > Date.now() ? `Geschlossen. Nach der Fahrt ab ${alsUhr(wartet)} Uhr wieder möglich, wenn das Auto so lange steht.` : 'Geschlossen, weil du dich gerade bewegst.'),
      baue('p.klein', {}, darf ? 'Die Bestätigung gilt 10 Minuten.' : 'Ein Halt an der Ampel öffnet die Ansicht nicht.'));
  }
  async function zeigeDaten() {
    const e = app.einstellungen();
    if (!e.messFest && !e.messAmtlich) return $('v-inhalt').replaceChildren(baue('p', {}, 'Beide Schalter für Messstellen sind aus. Du findest sie in den Einstellungen unter Fahrtvorbereitung.'));
    $('v-inhalt').replaceChildren(baue('p.hinweis', {}, HINWEIS), baue('p', { role: 'status' }, 'Wird geladen …'));
    const s = stopp = new AbortController(); let a;
    try { a = await ladeMessstellen({ sperre, signal: s.signal }); } catch { if (!s.signal.aborted) $('v-inhalt').replaceChildren(baue('p.hinweis', {}, HINWEIS), baue('p', {}, 'Das Laden hat nicht geklappt. Schließe die Ansicht und öffne sie noch einmal.')); return; }
    if (s.signal.aborted || a.gesperrt || !sperre.offen || !offen) return;
    daten = a; const stellen = gewaehlt(a.stellen, e);
    karte.zeigeVorbereitung(stellen.filter(x => x.punkt).map(x => ({ id: x.id, punkt: x.punkt, stufe: stufeVon(x) })), waehle);
    if (app.ort() && !wahl) karte.fliege({ center: app.ort(), zoom: 11.5 });
    zeigeListe();
  }
  function zeigeListe() {
    if (!daten || !sperre.offen) return;
    const mitte = app.ort() ?? karte.feld().mitte, weit = x => (x.punkt ? abstand(mitte, x.punkt) : 0), stellen = gewaehlt(daten.stellen, app.einstellungen());
    const teile = Object.entries(GRUPPEN).map(([id, [name, text]]) => {
      const alle = stellen.filter(x => stufeVon(x) === id), mit = alle.filter(x => x.punkt).sort((a, b) => weit(a) - weit(b)), nah = mit.filter(x => weit(x) < 25000).slice(0, 40);
      const staedte = new Map(); for (const x of alle) if (!x.punkt) { const o = x.ort || 'Ort unbekannt'; staedte.set(o, [...(staedte.get(o) ?? []), x]); } // ohne genaue Lage: nach Städten, eingeklappt
      return baue('section.v-gruppe', {}, baue('h3', {}, baue('i.punkt.' + id), `${name} (${alle.length})`), baue('p.klein', {}, text), ...nah.map(x => eintrag(x, weit(x))), mit.length > nah.length && baue('p.klein', {}, `${nah.length ? 'Weitere' : 'Diese'} ${mit.length - nah.length} liegen weiter weg. Auf der Karte sind alle mit bekannter Lage.`),
        ...[...staedte].sort((a, b) => a[0].localeCompare(b[0], 'de')).map(([o, l]) => { const schluessel = `${id}|${o}`; const d = baue('details.v-stadt', { ontoggle: ev => (ev.target.open ? auf.add(schluessel) : auf.delete(schluessel)) }, baue('summary', {}, `${o} (${l.length})`), ...l.map(x => eintrag(x, 0))); d.open = auf.has(schluessel); return d; }));
    });
    const kaputt = daten.quellen.filter(q => q.zustand === 'fehler').map(q => q.name);
    $('v-inhalt').replaceChildren(baue('p.hinweis', {}, HINWEIS), ...(kaputt.length ? [baue('p.zusatz', {}, `Nicht vollständig: ${kaputt.join(', ')} gerade nicht erreichbar. Die Zahlen unten sind deshalb zu klein.`)] : []), ...teile, baue('h3', {}, 'Hinweise'), ...daten.hinweise.slice(1).map(h => baue('p.klein', {}, h)), baue('h3', {}, 'Quellen und Stand'),
      baue('ul.quellen', {}, ...daten.quellen.map(q => baue('li', {}, baue('a', { href: q.link, target: '_blank', rel: 'noopener' }, q.name), baue('small', {}, [q.lizenz, q.stand ? `Stand ${tag(q.stand)}` : 'Stand unbekannt', q.abruf && `abgerufen ${tag(q.abruf)}`, ZUSTAND[q.zustand]].filter(Boolean).join(', '))))),
      baue('div.reihe', {}, ...daten.links.map(l => baue('a', { href: l.url, target: '_blank', rel: 'noopener' }, l.titel)), baue('button', { onclick: () => { karte.raeumeVorbereitung(); zeigeDaten(); } }, bild('neu'), 'Neu laden')));
  }
  function eintrag(x, weit) {
    const ort = [x.ort, x.stadtteil && x.stadtteil !== x.ort && x.stadtteil].filter(Boolean).join(', '), an = x.id === wahl;
    return baue('div.fund' + (an ? '.an' : ''), { 'data-id': x.id }, baue('button.eintrag', { onclick: () => waehle(an ? null : x.id), 'aria-expanded': String(an) }, baue('i.punkt.' + stufeVon(x)), baue('span', {}, baue('b', {}, x.strasse || 'Straße unbekannt'), baue('small', {}, [ort || 'Ort unbekannt', x.punkt && `${alsWeg(weit)} Luftlinie`].filter(Boolean).join(', ')),
      baue('small', {}, [ART[x.art] ?? 'Art unbekannt', x.limit != null ? `Tempo ${x.limit}` : 'Tempo unbekannt', x.tage && tageText(x.tage)].filter(Boolean).join(', ')))),
    an && baue('ul', {}, ...[VERLASS[x.verlaesslichkeit], x.dauer === 'moeglich' && 'Stelle aus dem Verzeichnis der Stadt, keine Ankündigung', x.richtung ?? 'Richtung unbekannt', !x.punkt && 'Genaue Lage nicht veröffentlicht', ...x.widersprueche, `Quelle: ${x.quellen.join(', ')}${x.stand ? `, Stand ${tag(x.stand)}` : ', Stand unbekannt'}`, x.unvollstaendig.length && `Es fehlt: ${x.unvollstaendig.join(', ')}`].filter(Boolean).map(t => baue('li', {}, t))));
  }
  function waehle(id) {
    if (!daten || !sperre.offen) return;
    wahl = id; karte.waehleVorbereitung(id); zeigeListe(); const x = daten.stellen.find(s => s.id === id); if (!x) return;
    $('v-inhalt').querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }); if (x.punkt) karte.holeInsBild(x.punkt);
  }
  return { oeffne, zu, get offen() { return offen; } };
}
