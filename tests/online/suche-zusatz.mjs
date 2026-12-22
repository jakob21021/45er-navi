// Ausdrückliche Orte und Alltagswörter mit Internet: node tests/online/suche-zusatz.mjs
// Standort ist SIMULIERT (Castrop-Rauxel Mitte). Höchstens eine Anfrage pro Sekunde (netz.js).
import { readFile } from 'node:fs/promises';
import { baueSuche } from '../../docs/suche.js';
const lade = async p => { try { return JSON.parse(await readFile(new URL('../../docs/' + p, import.meta.url), 'utf8')); } catch { return null; } };
const suche = baueSuche({ lade });
for (const frage of ["McDonald's Dortmund", 'Padel Bochum', 'REWE Essen', 'Eishalle Herne', 'Parkplatz Signal Iduna Park', 'Laden', 'Einkaufen', 'Schwimmen', 'Tanke', 'offene Apotheke', 'Xqzvbn Gibtsnicht']) {
  const start = Date.now();
  const r = await suche.finde(frage, { mitte: [7.3107, 51.5566], mitteArt: 'gps', abgeschickt: true });
  console.log(`\n${frage} | ${r.treffer.length} Treffer | ${JSON.stringify(r.verstanden)} | ${Date.now() - start} ms | ${r.hinweise.join(' / ')}`);
  for (const t of r.treffer.slice(0, 3)) console.log('   ', t.name, '|', t.kategorie, '|', t.stadt, t.stadtteil ?? '', '|', (t.luftlinie / 1000).toFixed(1), 'km |', t.offen, '|', t.quelle);
}
