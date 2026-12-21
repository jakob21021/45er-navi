// Alle Anfragen ins Internet. Kostenlose OpenStreetMap-Dienste, kein Schlüssel nötig.
import { baueStrecke, setzeHinweise, eigeneHinweise } from './strecke.js';

// Kontakt-Mail des Betreibers, öffentlich sichtbar. Der Dienst für Straßennamen in den Ansagen (FOSSGIS) verlangt sie.
// Bleibt sie leer, wird dieser Dienst nicht benutzt. Regeln: https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/
export const KONTAKT = '';

const BROUTER = 'https://brouter.de/brouter';
const HINWEISE = 'https://valhalla1.openstreetmap.de/trace_route';
const SUCHE = 'https://photon.komoot.io/api/';
const PROFIL_STAND = '1'; // hochzählen, wenn auto45.brf geändert wird
const warte = ms => new Promise(r => setTimeout(r, ms));
const hole = (url, wahl = {}) => fetch(url, { ...wahl, signal: wahl.signal || AbortSignal.timeout(25000) });

export async function suche(text, nahe, signal) {
  const q = new URLSearchParams({ q: text, lang: 'de', limit: 6 });
  if (nahe) { q.set('lon', nahe[0].toFixed(2)); q.set('lat', nahe[1].toFixed(2)); } // nur grob, für die Reihenfolge
  const a = await hole(`${SUCHE}?${q}`, { signal });
  if (!a.ok) throw new Error('Die Adresssuche antwortet gerade nicht.');
  const gesehen = new Set();
  return (await a.json()).features.map(f => {
    const p = f.properties, str = [p.street, p.housenumber].filter(Boolean).join(' ');
    const name = p.name || str || p.city;
    const ort = [p.name && str, [p.postcode, p.city || p.county].filter(Boolean).join(' ')].filter(t => t && t !== name).join(', ');
    return { name, ort, stadt: p.city, punkt: f.geometry.coordinates };
  }).filter(t => { const k = t.name + t.ort; return !gesehen.has(k) && gesehen.add(k); });
}

async function profil(neu) {
  const key = 'profil-' + PROFIL_STAND;
  const alt = localStorage.getItem(key);
  if (alt && !neu) return alt;
  const text = await (await fetch('auto45.brf')).text();
  const a = await (await hole(`${BROUTER}/profile`, { method: 'POST', body: text })).json();
  if (!a.profileid || a.error) throw new Error('Das 45er-Profil wurde vom Routendienst nicht angenommen.');
  localStorage.setItem(key, a.profileid);
  return a.profileid;
}

export async function berechne(start, ziel, vmax) {
  let id = await profil(false), erneuert = false, text = '';
  for (let versuch = 0; versuch < 6; versuch++) {
    const p = q => q.map(z => z.toFixed(6)).join(',');
    const a = await hole(`${BROUTER}?lonlats=${p(start)}|${p(ziel)}&profile=${id}&alternativeidx=0&format=geojson&timode=2&profile:vmax=${vmax}`);
    text = await a.text();
    if (a.ok && text.startsWith('{')) {
      const antwort = JSON.parse(text), s = baueStrecke(antwort, vmax);
      // Letzte Sicherung: enthält die Route doch etwas Verbotenes, wird sie nicht angezeigt.
      if (s.verboten > 0) throw new Error('Diese Route enthielt eine Autobahn oder Kraftfahrstraße und wurde verworfen.');
      eigeneHinweise(s, antwort.features[0].properties.voicehints);
      if (KONTAKT) await hinweise(s).catch(() => {}); // klappt es nicht, bleiben die eigenen Hinweise
      return s;
    }
    if (/profile/i.test(text) && !erneuert) { id = await profil(true); erneuert = true; continue; }
    if (/watchdog|busy|timeout/i.test(text) || a.status >= 500 || a.status === 429) { await warte(1200 + versuch * 800); continue; }
    break;
  }
  if (/not mapped|not found/i.test(text)) throw new Error('Zu diesem Ort gibt es keine erlaubte Straße. Wähle einen Punkt näher an einer Straße.');
  throw new Error('Der Routendienst ist gerade überlastet. Versuch es gleich noch einmal.');
}

async function hinweise(s) {
  const a = await hole(HINWEISE, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ shape: s.punkte.map(p => ({ lon: p[0], lat: p[1] })), costing: 'auto', shape_match: 'map_snap', directions_options: { language: 'de-DE', units: 'kilometers' } }),
  });
  const j = await a.json();
  return !!j.trip && setzeHinweise(s, j.trip);
}
