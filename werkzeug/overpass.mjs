// Nur für die Werkzeuge am PC, nicht für die App: holt OpenStreetMap-Daten einmalig und mit viel Geduld.
// Eine Anfrage nach der anderen, wachsende Pausen, Ergebnis landet im Zwischenspeicher (werkzeug/ablage, nicht in Git).
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

// Ruhrgebiet mit rund 40 km Umland: Süd, West, Nord, Ost
export const REGION = [51.0, 6.4, 51.95, 8.1];
const DIENSTE = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const ABLAGE = new URL('./ablage/', import.meta.url);
const pause = ms => new Promise(r => setTimeout(r, ms));

// abfrage: Overpass QL mit {{bbox}} an den passenden Stellen. Gibt { elements, stand } zurück. stand = Datenstand von OSM.
export async function frageOsm(abfrage, { region = REGION, neu = false, versuche = 4, geduld = 60000 } = {}) {
  const ql = abfrage.replaceAll('{{bbox}}', region.join(','));
  const datei = new URL(createHash('sha1').update(ql).digest('hex').slice(0, 16) + '.json', ABLAGE);
  if (!neu) try { return JSON.parse(await readFile(datei, 'utf8')); } catch { /* noch nicht geholt */ }
  let fehler;
  for (let i = 0; i < versuche; i++) {
    if (i) await pause(3000 * 2 ** (i - 1));
    const dienst = DIENSTE[i % DIENSTE.length];
    try {
      const a = await fetch(dienst, { method: 'POST', body: new URLSearchParams({ data: ql }), headers: { 'User-Agent': 'navi-datenbau/1.0' }, signal: AbortSignal.timeout(geduld) });
      const text = await a.text();
      if (!a.ok || !text.startsWith('{')) throw new Error(`${a.status} ${text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 160)}`);
      const j = JSON.parse(text);
      if (j.remark) throw new Error(j.remark); // abgebrochen: Daten wären unvollständig
      const aus = { stand: j.osm3s?.timestamp_osm_base ?? null, elements: j.elements };
      await mkdir(ABLAGE, { recursive: true });
      await writeFile(datei, JSON.stringify(aus));
      return aus;
    } catch (e) { fehler = e; console.error(`Versuch ${i + 1} bei ${new URL(dienst).host}: ${e.message}`); }
  }
  throw fehler;
}
