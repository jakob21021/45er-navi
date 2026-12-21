// Alle Anfragen ins Internet. Kostenlose OpenStreetMap-Dienste, kein Schlüssel nötig.
import { baueStrecke, setzeHinweise, eigeneHinweise, projiziere, punktBei, abstand } from './strecke.js';

// Kontakt-Mail des Betreibers, öffentlich sichtbar. Der Dienst für Straßennamen in den Ansagen (FOSSGIS) verlangt sie.
// Bleibt sie leer, wird dieser Dienst nicht benutzt. Regeln: https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/
export const KONTAKT = '';

const BROUTER = 'https://brouter.de/brouter';
const HINWEISE = 'https://valhalla1.openstreetmap.de/trace_route';
const SUCHE = 'https://photon.komoot.io/api/';
export const PROFIL_STAND = '2'; // hochzählen, wenn auto45.brf geändert wird (steht auch dort in der ersten Zeile)

// Zeiten in ms. Nur die Tests verkürzen sie.
export const ZEITEN = { abstand: 1100, limit: 12000, gesamt: 50000, pause: 1500 };
const VERSUCHE = 4;      // je Anfrage bei Zeitüberschreitung oder Überlastung
const NEU_RECHNEN = 3;   // so oft wird um eine verbotene Stelle herum neu gerechnet

// Fehler mit verständlichem Text. art: 'netz' | 'zeit' | 'ueberlastet' | 'profil' | 'keine-strasse' | 'gesperrt' | 'verboten' | 'dienst'
export class RoutenFehler extends Error {
  constructor(art, text) { super(text); this.name = 'RoutenFehler'; this.art = art; }
}

const warte = (ms, signal) => new Promise((ok, nein) => {
  if (signal?.aborted) return nein(signal.reason);
  const stopp = () => { clearTimeout(uhr); nein(signal.reason); };
  const uhr = setTimeout(() => { signal?.removeEventListener('abort', stopp); ok(); }, ms);
  signal?.addEventListener('abort', stopp, { once: true });
});

// Höchstens eine Anfrage pro Sekunde und Dienst: wer zu früh kommt, wartet
const frei = {};
async function hole(url, { signal, limit = ZEITEN.limit, ...wahl } = {}) {
  const dienst = new URL(url).host, jetzt = Date.now(), dran = Math.max(jetzt, frei[dienst] || 0);
  frei[dienst] = dran + ZEITEN.abstand;
  if (dran > jetzt) await warte(dran - jetzt, signal).catch(e => {
    if (frei[dienst] === dran + ZEITEN.abstand) frei[dienst] = dran; // Platz wieder freigeben
    throw e;
  });
  const grenze = AbortSignal.timeout(limit);
  const a = await fetch(url, { ...wahl, signal: signal ? AbortSignal.any([signal, grenze]) : grenze });
  return { ok: a.ok, status: a.status, text: await a.text() };
}

const ABSAGE = /not mapped|not found|no track|island/i; // BRouter: hier gibt es keinen Weg

// Fragt BRouter und wiederholt bei Zeitüberschreitung, Netzfehler oder Überlastung, mit wachsender Pause.
// Kennt der Server das Profil nicht mehr, kommt ein leeres „500“. leerZurueck gibt das an den Aufrufer weiter.
async function frage(url, { leerZurueck, ...wahl }, ende) {
  let fehler;
  for (let versuch = 0; versuch < VERSUCHE; versuch++) {
    const rest = ende - Date.now();
    if (versuch && rest < 2 * ZEITEN.abstand) break;
    if (versuch) await warte(ZEITEN.pause * versuch, wahl.signal);
    try {
      const a = await hole(url, { ...wahl, limit: Math.max(1, Math.min(ZEITEN.limit, ende - Date.now())) });
      // Fertig ist nur eine Antwort mit Daten oder eine bekannte Absage. Alles andere ist eine Störung, also noch einmal.
      if (a.ok && a.text.trimStart().startsWith('{') || ABSAGE.test(a.text) || leerZurueck && (/profile/i.test(a.text) || !a.text.trim())) return a;
      fehler = new RoutenFehler('ueberlastet', 'Der Routendienst ist gerade überlastet. Versuch es gleich noch einmal.');
      fehler.antwort = `${a.status} ${a.text.slice(0, 200)}`; // zum Nachsehen
    } catch (e) {
      if (wahl.signal?.aborted) throw e; // von außen abgebrochen, kein Fehler
      if (globalThis.navigator?.onLine === false) throw new RoutenFehler('netz', 'Du bist offline. Für eine neue Route brauchst du Internet.');
      fehler = e.name === 'TimeoutError' || e.name === 'AbortError'
        ? new RoutenFehler('zeit', 'Der Routendienst antwortet gerade nicht. Versuch es gleich noch einmal.')
        : new RoutenFehler('netz', 'Keine Verbindung zum Routendienst. Prüfe dein Internet.');
    }
  }
  throw fehler;
}

export async function suche(text, nahe, signal) {
  const q = new URLSearchParams({ q: text, lang: 'de', limit: 6 });
  if (nahe) { q.set('lon', nahe[0].toFixed(2)); q.set('lat', nahe[1].toFixed(2)); } // nur grob, für die Reihenfolge
  const a = await hole(`${SUCHE}?${q}`, { signal });
  if (!a.ok) throw new Error('Die Adresssuche antwortet gerade nicht.');
  const gesehen = new Set();
  return JSON.parse(a.text).features.map(f => {
    const p = f.properties, str = [p.street, p.housenumber].filter(Boolean).join(' ');
    const name = p.name || str || p.city;
    const ort = [p.name && str, [p.postcode, p.city || p.county].filter(Boolean).join(' ')].filter(t => t && t !== name).join(', ');
    return { name, ort, stadt: p.city, punkt: f.geometry.coordinates };
  }).filter(t => { const k = t.name + t.ort; return !gesehen.has(k) && gesehen.add(k); });
}

const ablage = {}; // Ersatz, falls der Browser nichts speichern darf
async function profil(neu, signal, ende) {
  const key = 'profil-' + PROFIL_STAND;
  let alt = ablage[key];
  try { alt = localStorage.getItem(key) || alt; } catch { /* gesperrt oder nicht vorhanden */ }
  if (alt && !neu) return alt;
  const datei = await fetch(new URL('./auto45.brf', import.meta.url)).catch(() => null);
  const text = datei?.ok ? await datei.text() : '';
  if (!text.includes('verboten45')) throw new RoutenFehler('profil', 'Das 45er-Profil konnte nicht geladen werden. Lade die App neu.');
  const a = await frage(`${BROUTER}/profile`, { method: 'POST', body: text, signal }, ende);
  let j; try { j = JSON.parse(a.text); } catch { j = {}; }
  if (!j.profileid || j.error) throw new RoutenFehler('profil', 'Das 45er-Profil wurde vom Routendienst nicht angenommen.');
  ablage[key] = j.profileid;
  try { localStorage.setItem(key, j.profileid); } catch { /* dann eben beim nächsten Mal neu */ }
  return j.profileid;
}

const ARTEN = { sparsam: 0, schnell: 1, kurz: 2, entspannt: 3 }; // Nummern wie in auto45.brf
const imKreis = (p, g) => abstand(p, g.punkt) < g.radius;

// Eine Route holen und prüfen. Gibt nur eine Strecke zurück, die nicht abgelehnt ist, sonst einen Fehler.
// wahl: { art, zwischen: [Punkt], gesperrt: [{ punkt, radius }], signal }
export async function berechne(start, ziel, vmax, wahl = {}) {
  const { art = 'schnell', zwischen = [], gesperrt = [], signal } = wahl;
  if (!(art in ARTEN)) throw new RoutenFehler('dienst', 'Diese Routenart gibt es nicht: ' + art);
  // BRouter lässt eine Sperre stillschweigend weg, wenn ein Wegpunkt darin liegt. Deshalb vorher selbst nachsehen.
  if (gesperrt.some(g => imKreis(ziel, g))) throw new RoutenFehler('gesperrt', 'Dein Ziel liegt in einer Stelle, die du gesperrt hast.');
  if (zwischen.some(p => gesperrt.some(g => imKreis(p, g)))) throw new RoutenFehler('gesperrt', 'Ein Zwischenziel liegt in einer Stelle, die du gesperrt hast.');
  const eigene = gesperrt.filter(g => !imKreis(start, g)); // aus einer gesperrten Stelle herausfahren muss gehen
  const gefunden = []; // verbotene Stellen, um die herum neu gerechnet wird

  const ende = Date.now() + ZEITEN.gesamt;
  let id = await profil(false, signal, ende), erneuert = false;
  for (let versuch = 0; versuch <= NEU_RECHNEN; versuch++) {
    const p = q => q.map(z => z.toFixed(6)).join(',');
    const nogos = [...eigene, ...gefunden].map(g => p(g.punkt) + ',' + Math.ceil(g.radius)).join('|');
    // Unter 35 rechnet das Fahrmodell von BRouter falsch. Die Zeit für langsamere Fahrzeuge stellt baueStrecke richtig.
    const url = `${BROUTER}?lonlats=${[start, ...zwischen, ziel].map(p).join('|')}&profile=${id}&alternativeidx=0&format=geojson&timode=2`
      + `&profile:vmax=${Math.max(35, vmax)}&profile:art=${ARTEN[art]}` + (nogos && '&nogos=' + nogos);
    const a = await frage(url, { signal, leerZurueck: !erneuert }, ende);
    if (!a.ok || !a.text.startsWith('{')) {
      if (!erneuert && !ABSAGE.test(a.text)) { id = await profil(true, signal, ende); erneuert = true; versuch--; continue; }
      if (ABSAGE.test(a.text)) throw nogos
        ? new RoutenFehler('gesperrt', 'Um die gesperrten Stellen herum gibt es keine erlaubte Route.')
        : new RoutenFehler('keine-strasse', 'Zu diesem Ort gibt es keine erlaubte Straße. Wähle einen Punkt näher an einer Straße.');
      throw new RoutenFehler('dienst', 'Der Routendienst konnte diese Route nicht berechnen.');
    }
    const antwort = JSON.parse(a.text), s = baueStrecke(antwort, vmax, zwischen);
    const verletzt = eigene.filter(g => projiziere(s, g.punkt).abstand < g.radius * .8);
    if (s.pruefung.stufe !== 'abgelehnt' && !verletzt.length) {
      s.art = art;
      if (eigene.length < gesperrt.length) s.besonderheiten.push('Du startest in einer Stelle, die du gesperrt hast');
      if (gefunden.length) s.besonderheiten.push('Umfährt eine verbotene Stelle');
      for (const [ort, wo, name] of [[start, 0, 'Der Start'], [ziel, s.laenge, 'Das Ziel']]) {
        const weg = abstand(ort, punktBei(s, wo));
        if (weg > 60) s.besonderheiten.push(`${name} liegt etwa ${Math.round(weg / 10) * 10} m neben der Straße`);
      }
      eigeneHinweise(s, antwort.features[0].properties.voicehints);
      if (KONTAKT) await hinweise(s).catch(() => {}); // klappt es nicht, bleiben die eigenen Hinweise
      return s;
    }
    if (verletzt.length) throw new RoutenFehler('gesperrt', 'Ohne eine gesperrte Stelle gibt es hier keine Route.');
    const vorher = gefunden.length;
    for (const x of s.pruefung.stellen.filter(x => x.stufe === 'abgelehnt')) gefunden.push(...sperren(s, x, [start, ...zwischen, ziel]));
    if (gefunden.length === vorher) break; // Start oder Ziel liegt selbst auf der verbotenen Stelle
  }
  throw new RoutenFehler('verboten', 'Hier gibt es keine sicher erlaubte Route für dein Auto. Wähle einen anderen Start oder ein anderes Ziel.');
}

// Kleine Kreise auf die verbotene Stelle, damit Straßen daneben frei bleiben
function sperren(s, { von, bis }, wegpunkte) {
  const anzahl = Math.min(8, Math.max(1, Math.ceil((bis - von) / 500))), aus = [];
  for (let i = 0; i < anzahl; i++) {
    const punkt = punktBei(s, von + (bis - von) * (i + .5) / anzahl);
    const radius = Math.min(12, ...wegpunkte.map(w => abstand(w, punkt) - 2));
    if (radius >= 3) aus.push({ punkt, radius: Math.floor(radius) });
  }
  return aus;
}

// Bis zu vier Routen, die schnellste zuerst. Gleiche Routen kommen nur einmal vor.
export async function berechneAlternativen(start, ziel, vmax, wahl = {}) {
  const gut = []; let fehler;
  for (const art of ['schnell', 'kurz', 'sparsam', 'entspannt']) {
    try { gut.push(await berechne(start, ziel, vmax, { ...wahl, art })); }
    catch (e) {
      if (wahl.signal?.aborted) throw e;
      fehler ??= e;
      if (e.art !== 'verboten') break; // Dienst weg oder Ort unerreichbar: das trifft die anderen genauso
    }
  }
  if (!gut.length) throw fehler;
  return ordne(gut);
}

// Namen nach gemessenen Werten vergeben: „schnell“ ist wirklich die schnellste, „kurz“ wirklich die kürzeste.
export function ordne(strecken) {
  const einzeln = [];
  let ruhig; // bleibt auch dann, wenn sie weder die schnellste noch die kürzeste ist
  for (const s of strecken) {
    const schon = einzeln.find(e => gleich(e, s));
    if (!schon) einzeln.push(s);
    if (s.art === 'entspannt') ruhig = schon || s;
  }
  const rest = new Set(einzeln), aus = [];
  const nimm = (art, wert) => {
    if (!rest.size) return;
    const beste = einzeln.reduce((a, b) => wert(b) < wert(a) ? b : a);
    if (rest.delete(beste)) aus.push(Object.assign(beste, { art }));
    else if (einzeln.length > 1) beste.besonderheiten.push(art === 'kurz' ? 'Zugleich die kürzeste Route' : 'Zugleich die sparsamste Route');
  };
  nimm('schnell', s => s.dauer);
  nimm('kurz', s => s.laenge);
  nimm('sparsam', s => s.energie ?? Infinity);
  if (rest.has(ruhig)) aus.push(Object.assign(ruhig, { art: 'entspannt' }));
  return aus;
}

// Gleich heißt: fast gleich lang und überall höchstens 40 m auseinander
export function gleich(a, b) {
  if (Math.abs(a.laenge - b.laenge) > Math.max(100, a.laenge * .01)) return false;
  for (let m = 0; m <= a.laenge; m += 100) if (projiziere(b, punktBei(a, m), m - 400, m + 400).abstand > 40) return false;
  return true;
}

async function hinweise(s) {
  const a = await hole(HINWEISE, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ shape: s.punkte.map(p => ({ lon: p[0], lat: p[1] })), costing: 'auto', shape_match: 'map_snap', directions_options: { language: 'de-DE', units: 'kilometers' } }),
  });
  const j = JSON.parse(a.text);
  return !!j.trip && setzeHinweise(s, j.trip);
}
