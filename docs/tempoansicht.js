// Tempoanzeige unten rechts: Zahl, Zustand (Farbe, Wort und Balken), Limit als deutsches Verkehrszeichen, nächstes Limit.
// Dazu das Laden der Straßen-Kacheln für den Tempoassistenten.
import { ergaenze, kachelnFuer } from './tempo.js';
import { $, baue, bild } from './oberflaeche.js';

// ---------- Straßendaten ----------
const kacheln = new Map(); let stand = null;
const datei = async pfad => { try { const a = await fetch(new URL(`./daten/${pfad}`, import.meta.url)); return a.ok ? await a.json() : null; } catch { return null; } };
// Hängt Zeitlimits, Zonen und Gefahrstellen an. Ohne Daten bleibt es beim Limit aus der Route, ausdrücklich als unsicher.
export async function ergaenzeStrassen(strecke) {
  if (!strecke || strecke.tempoDaten) return strecke;
  stand ??= datei('stand.json'); const s = await stand; if (!s) { stand = null; return ergaenze(strecke, null); }
  const namen = kachelnFuer(strecke), da = namen.filter(n => s.kacheln?.strassen?.includes(n));
  const teile = await Promise.all(da.map(n => {
    if (!kacheln.has(n)) { kacheln.set(n, datei(`strassen/${n}.json`).then(j => { if (!j) kacheln.delete(n); return j; })); if (kacheln.size > 6) kacheln.delete(kacheln.keys().next().value); }
    return kacheln.get(n);
  }));
  // Fehlt ein Stück (außerhalb der Region, kein Netz), wäre „keine Zeitregel“ geraten: dann lieber ohne
  if (da.length < namen.length || teile.includes(null)) return ergaenze(strecke, null);
  return ergaenze(strecke, teile.flat());
}

// ---------- Zeichen ----------
const TEXT = { spielstrasse: 'Verkehrsberuhigter Bereich, Schrittgeschwindigkeit', zone30: 'Tempo-30-Zone', zone20: 'Tempo-20-Zone' };
export function zeichenFuer({ kmh, art }) { // -> { klasse, zahl, text }
  if (art === 'spielstrasse') return { klasse: 'spielstrasse', zahl: '', text: TEXT.spielstrasse };
  if (kmh == null) return { klasse: 'unbekannt', zahl: '?', text: 'Tempolimit unbekannt' };
  if (art?.startsWith('zone')) return { klasse: 'zone', zahl: String(kmh), text: TEXT[art] ?? `Tempo-${kmh}-Zone` };
  return { klasse: 'schild' + (kmh >= 100 ? ' drei' : ''), zahl: String(kmh), text: `Tempolimit ${kmh}` };
}
const gemalt = new WeakMap();
function male(el, l) {
  const z = zeichenFuer(l), k = z.klasse + z.zahl; if (gemalt.get(el) === k) return z; gemalt.set(el, k);
  el.className = 'zeichen ' + z.klasse;
  el.replaceChildren(...(z.klasse === 'spielstrasse' ? [bild('spielstrasse')] : z.klasse === 'zone' ? [baue('b', {}, z.zahl), baue('small', {}, 'ZONE')] : [baue('b', {}, z.zahl)]));
  return z;
}

const WORT = { normal: 'km/h', nah: 'am Limit', drueber: 'zu schnell', unbekannt: 'km/h' };
const setze = (el, text) => { if (el.textContent !== text) el.textContent = text; };
// a = Ergebnis des Tempoassistenten oder null (abseits der Route), kmh = angezeigtes Tempo
export function zeigeTempo({ kmh, a, e }) {
  const stufe = e.tempowarnung && kmh != null ? a?.stufe ?? 'unbekannt' : 'normal';
  $('tacho').hidden = !e.tempoAnzeige; if ($('tacho').dataset.stufe !== stufe) $('tacho').dataset.stufe = stufe;
  setze($('tempo'), kmh == null ? '–' : String(Math.round(kmh))); setze($('tempoeinheit'), WORT[stufe]);
  const l = $('limit'), v = $('voraus'), limit = a?.limit ?? { kmh: null, art: 'unbekannt', grund: 'Abseits der Route' };
  l.hidden = !e.limitAnzeige; const z = male(l.firstElementChild, limit);
  const text = z.text + (limit.grund && limit.grund !== z.text ? `. ${limit.grund}` : ''); if (l.title !== text) { l.title = text; l.setAttribute('aria-label', text); }
  const naechstes = e.limitAnzeige && a?.voraus; v.hidden = !naechstes;
  if (naechstes) { const n = male(v.firstElementChild, naechstes), weit = `${Math.max(10, Math.round(naechstes.meter / 10) * 10)} m`; setze(v.lastElementChild, weit); v.setAttribute('aria-label', `In ${weit}: ${n.text}`); }
}
