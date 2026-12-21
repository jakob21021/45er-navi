// Baut die Tabelle in TESTSTRECKEN.md aus ergebnis.json: node tests/online/bericht.mjs
import fs from 'node:fs';
const erg = JSON.parse(fs.readFileSync(new URL('ergebnis.json', import.meta.url)));
const z = n => n.toLocaleString('de-DE');
const zeilen = ['| Nr. | Start → Ziel | Große Straßen in der Nähe (zur Orientierung, nicht gemessen) | Art | km | min | Prüfergebnis | Hinweise | Vergleich Auto „ohne Autobahn“ |', '|---|---|---|---|---|---|---|---|---|'];
for (const [nr, e] of Object.entries(erg)) {
  if (nr === 'zusatz') continue;
  const v = e.vergleich, vt = v ? `${z(v.km)} km, davon ${z(v.kraftfahrstrasse)} m Kraftfahrstraße, ${z(v.autobahn)} m Autobahn${v.unsicher.length ? '; unsicher: ' + v.unsicher.join(', ') : ''}` : 'keine Antwort';
  (e.routen || []).forEach((r, i) => zeilen.push(`| ${i ? '' : nr} | ${i ? '' : e.von + ' → ' + e.nach} | ${i ? '' : e.neben} | ${r.art} | ${z(r.km)} | ${r.min} | ${r.stufe} | ${[...r.stellen.map(s => s.grund), ...r.besonderheiten].join('; ') || '–'} | ${i ? '' : vt} |`));
  if (e.fehler) zeilen.push(`| ${nr} | ${e.von} → ${e.nach} | ${e.neben} | – | – | – | ${e.fehler} | | ${vt} |`);
}
const datei = new URL('../../TESTSTRECKEN.md', import.meta.url), t = fs.readFileSync(datei, 'utf8');
fs.writeFileSync(datei, t.replace(/<!-- tabelle -->[\s\S]*<!-- ende -->/, () => `<!-- tabelle -->\n${zeilen.join('\n')}\n<!-- ende -->`));
