// Verkehr und Wetter auf dem Bildschirm: Zeichen auf der Karte, Liste mit Quellen und Stand.
import { ladeVerkehr } from './verkehr.js';
import { verkehrsArten } from './ablauf.js';
import { alsUhr, alsWeg } from './fahrt.js';
import { $, baue, bild, oeffne } from './oberflaeche.js';

const ZUSTAND = { ok: 'aktuell', veraltet: 'nicht erreichbar, alter Stand', ausfall: 'nicht erreichbar', 'nicht-noetig': 'hier nicht zuständig' };
const NAME = { 'Deutscher Wetterdienst': 'Deutscher Wetterdienst (CC BY 4.0)', 'Hochwasserportal (LHP)': 'Länderübergreifendes Hochwasserportal (CC BY 4.0)' };
const wann = t => { const d = new Date(t); return `${d.toDateString() === new Date().toDateString() ? '' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }) + ' '}${alsUhr(t)} Uhr`; };
const LEER = { meldungen: [], quellen: [], hinweise: [] };
const symbol = m => (m.sperrt ? 'sperre' : m.flaechen ? 'warnung' : 'warnung');

// app: { karte, einstellungen(), offline(), ansicht() }
export function baueVerkehrsansicht(app) {
  let feld = LEER, kasten = null, stopp = null, uhr = null, geladen = 0, auf = null; // auf = Lage der gewählten Route

  async function lade(wahl) { // eine Route oder ein Kasten; aus oder offline: nichts abrufen
    const { nurBau, ...rest } = wahl, arten = verkehrsArten(app.einstellungen(), { nurBau });
    if (!arten.length) return { ...LEER, hinweise: ['Verkehrsinformationen sind ausgeschaltet.'], aus: true };
    if (app.offline()) return { ...LEER, hinweise: ['Offline: Verkehr und Wetter sind unbekannt.'] };
    return ladeVerkehr({ ...rest, arten });
  }

  // Meldungen für die angesehene Gegend, gröber gerundet als das Bild: kleine Schwenks fragen nicht neu
  function feldNeu(sofort) {
    clearTimeout(uhr);
    if (app.ansicht() !== 'start' && app.ansicht() !== 'punkt') return;
    uhr = setTimeout(async () => {
      const { ausschnitt: [s, w, n, o], zoom } = app.karte.feld(); if (zoom < 10) return;
      const r = (x, f) => f(x * 10) / 10, k = [r(s, Math.floor), r(w, Math.floor), r(n, Math.ceil), r(o, Math.ceil)];
      if (kasten?.join() === k.join() && Date.now() - geladen < 5 * 60e3) return;
      stopp?.abort(); const st = stopp = new AbortController();
      try { const l = await lade({ ausschnitt: k, signal: st.signal }); if (st.signal.aborted) return; feld = l; kasten = k; geladen = Date.now(); zeigeKnopf(); if (!auf && ['start', 'punkt'].includes(app.ansicht())) app.karte.zeigeVerkehr(l.meldungen); } catch { /* neuer Ausschnitt oder abgebrochen */ }
    }, sofort ? 300 : 1500);
  }
  function zeigeKnopf() {
    const l = auf ?? feld, n = auf ? l.meldungen.length : l.meldungen.filter(m => m.sperrt || m.flaechen).length;
    $('verkehrsknopf').hidden = !app.einstellungen().verkehr; $('verkehrszahl').hidden = !n; $('verkehrszahl').textContent = n > 99 ? '99+' : String(n);
    $('verkehrsknopf').setAttribute('aria-label', `Verkehr und Wetter${n ? `, ${n} ${auf ? 'Meldungen auf der Route' : 'Sperrungen und Warnungen'}` : ''}`);
  }

  const eintrag = m => baue('li.meldung', {}, bild(symbol(m), m.sperrt ? 'rot' : 'gelb'), baue('div', {}, baue('b', {}, m.titel), m.meter != null && baue('small', {}, `nach ${alsWeg(m.meter)} auf der Route`), baue('p', {}, m.text), baue('small', {}, `Quelle: ${(m.quellen ?? [m.quelle]).join(', ')}${m.stand ? `, Stand ${wann(m.stand)}` : ''}`)));
  function zeigeListe(nur = null) {
    const l = auf ?? feld, ungefragt = !nur && !auf && app.einstellungen().verkehr && !app.offline() && (!kasten ? (app.karte.feld().zoom < 10 ? 'weit' : 'laedt') : app.karte.feld().zoom < 10 ? 'weit' : ''), liste = nur ? [nur] : [...l.meldungen].sort((a, b) => (auf ? a.meter - b.meter : (b.sperrt || !!b.flaechen) - (a.sperrt || !!a.flaechen)));
    $('h-verkehr').textContent = nur ? 'Meldung' : auf ? 'Meldungen auf der Route' : 'Verkehr und Wetter hier';
    const texte = nur ? [] : [...(l.texte ?? []).map(t => baue('p.zusatz', {}, t.text)), ...l.hinweise.map(h => baue('p.klein', {}, h))];
    $('verkehrsliste').replaceChildren(...texte, liste.length ? baue('ul.meldungen', {}, ...liste.slice(0, 60).map(eintrag)) : baue('p', { style: 'margin:12px 0' }, l.aus ? '' : ungefragt === 'weit' ? 'Die Karte zeigt eine zu große Gegend. Zoome näher heran, dann werden die Meldungen geladen.' : ungefragt ? 'Die Meldungen für diese Gegend werden noch geladen.' : 'Keine Meldung bekannt. Das heißt nicht, dass frei ist: Staus kennt die App nicht.'),
      ...(nur || !l.quellen.length ? [] : [baue('h3', {}, 'Quellen und Stand'), baue('ul.quellen', {}, ...l.quellen.map(q => baue('li', {}, baue('b', {}, NAME[q.name] ?? q.name), baue('small', {}, `${ZUSTAND[q.zustand] ?? q.zustand}${q.stand ? `, Stand ${wann(q.stand)}` : ''}${q.abruf ? `, abgerufen ${wann(q.abruf)}` : ''}`))))]));
    oeffne('b-verkehr');
  }
  $('verkehrsknopf').onclick = () => zeigeListe();

  return {
    lade, feldNeu, zeigeListe,
    // Lage der gewählten Route: ihre Meldungen auf die Karte, null = wieder die Gegend
    route(lage) { auf = lage; app.karte.zeigeVerkehr((lage ?? feld).meldungen); zeigeKnopf(); if (!lage) feldNeu(true); },
    neu() { kasten = null; feld = LEER; app.karte.zeigeVerkehr([]); zeigeKnopf(); feldNeu(true); },
  };
}
