// Suche entlang der Route während der Fahrt: große Knöpfe, höchstens drei Vorschläge, ein Tipp übernimmt.
// Eine Neuberechnung der Fahrt geht immer vor: stoppe() bricht alles hier sofort ab.
import { entlang } from './suche.js';
import { kategorie } from './kategorien.js';
import { berechne } from './dienste.js';
import { adresse, oeffnungText, restMitUmweg, umwegText } from './ablauf.js';
import { alsSpanne, alsUhr } from './fahrt.js';
import { symbolFuer } from './suchansicht.js';
import { $, baue, bild, oeffne, schliesse } from './oberflaeche.js';

const KNOEPFE = ['laden', 'toilette', 'supermarkt', 'fastfood', 'restaurant', 'cafe', 'apotheke', 'parkplatz'];
export const TIPPEN_BIS = 6; // km/h: schneller gibt es keine Tastatur

// app: { lage() -> { strecke, abMeter, zwischen, gesperrt, kmh, rechnet, heute }, vmax(), faktor(), offline(), nimmHalt(treffer) }
export function baueUnterwegs(app) {
  let stopp = null, letzte = null, da = false;
  const text = t => { $('u-lage').textContent = t; };

  function oeffneAnsicht() {
    da = true; letzte = null; text('Was brauchst du?'); $('u-treffer').replaceChildren(); $('u-text').value = '';
    $('u-kategorien').replaceChildren(...KNOEPFE.map(id => { const k = kategorie(id); return baue('button', { onclick: () => suche('', id, k.name) }, bild(symbolFuer(id)), id === 'toilette' ? 'WC' : id === 'laden' ? 'Laden' : k.name); }));
    tempo(); oeffne('b-unterwegs');
  }
  $('b-unterwegs').addEventListener('close', () => { da = false; stopp?.abort(); });
  $('u-form').addEventListener('submit', k => { k.preventDefault(); const t = $('u-text').value.trim(); $('u-text').blur(); if (t.length > 1) suche(t, null, t); });

  function tempo() { // Tippen nur im Stand
    if (!da) return; const zu = !((app.lage()?.kmh ?? 0) < TIPPEN_BIS), f = $('u-text');
    if (f.disabled !== zu) { f.disabled = zu; $('u-form').querySelector('button').disabled = zu; f.placeholder = zu ? 'Tippen geht nur im Stand' : 'Name oder Art'; }
  }

  async function suche(anfrage, id, name) {
    const l = app.lage(); if (!l) return;
    stopp?.abort(); letzte = [anfrage, id, name]; $('u-treffer').replaceChildren();
    if (l.rechnet) return text('Gerade wird die Route neu berechnet. Danach noch einmal antippen.');
    if (app.offline()) return text('Offline: Umwege lassen sich gerade nicht berechnen.');
    const s = stopp = new AbortController(); text(`${name}: wird gesucht …`);
    try {
      const a = await entlang(anfrage, { strecke: l.strecke, abMeter: l.abMeter, zwischen: l.zwischen, gesperrt: l.gesperrt, berechne, vmax: app.vmax(), faktor: app.faktor(), kategorie: id, signal: s.signal, beiTreffer: t => { if (!s.signal.aborted) $('u-treffer').append(eintrag(t)); } });
      if (s.signal.aborted) return;
      if (a.auswahlKategorien) { text('Was meinst du?'); return $('u-treffer').replaceChildren(baue('div.reihe', {}, ...a.auswahlKategorien.map(k => baue('button', { onclick: () => suche('', k, kategorie(k).name) }, bild(symbolFuer(k)), kategorie(k).name)))); }
      $('u-treffer').replaceChildren(...a.map(eintrag)); text([a.length ? `${name}, kleinster Umweg zuerst` : '', ...a.hinweise].filter(Boolean).join('. '));
    } catch (f) { if (!s.signal.aborted) text('Die Suche antwortet gerade nicht. Versuch es gleich noch einmal.'); }
  }
  function eintrag(t) {
    const o = oeffnungText(t.oeffnung), r = restMitUmweg(app.lage()?.heute, t.umwegM);
    return baue('div.stopp', {}, baue('div', {}, baue('b', {}, t.name), baue('small', {}, adresse(t)), baue('strong', {}, umwegText(t)),
      baue('p', {}, `Ankunft am Ziel ${alsUhr(t.ankunft)}, Akku dort ${r ? (r.bis <= 0 ? 'leer' : `noch ${alsSpanne(r.von, r.bis)}`) : 'unbekannt'}`),
      baue('small', {}, [o.text, t.lade?.text].filter(Boolean).join('. '))),
    baue('button.haupt', { onclick: () => { stopp?.abort(); schliesse('b-unterwegs'); app.nimmHalt(t); }, 'aria-label': `${t.name} als Zwischenstopp` }, 'Anhalten'));
  }

  return {
    oeffne: oeffneAnsicht, tempo,
    stoppe(grund) { // Neuberechnung oder Fahrtende
      const lief = da && stopp && !stopp.signal.aborted; stopp?.abort();
      if (!grund) return schliesse('b-unterwegs');
      if (lief && letzte) { $('u-treffer').replaceChildren(baue('button.haupt', { onclick: () => suche(...letzte) }, 'Nochmal suchen')); text(grund); }
    },
  };
}
