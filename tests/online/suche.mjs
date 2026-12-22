// Suchmatrix mit Internet: node tests/online/suche.mjs [1..6]  (ein Ort je Teil, ohne Zahl alle nacheinander)
// Höchstens eine Anfrage pro Sekunde (netz.js). Standorte = Stadtmitten, das GPS ist SIMULIERT.
// Liegt docs/daten/ vor, wird das Ortsverzeichnis mitbenutzt, sonst läuft alles nur über Photon.
import { readFile, writeFile } from 'node:fs/promises';
import { baueSuche } from '../../docs/suche.js';
import { hole } from '../../docs/netz.js';

const ORTE = [
  ['Castrop-Rauxel', [7.3107, 51.5566], 'Europaplatz 1, 44575 Castrop-Rauxel'],
  ['Bochum', [7.2162, 51.4818], 'Willy-Brandt-Platz 2, 44787 Bochum'],
  ['Dortmund', [7.4660, 51.5136], 'Friedensplatz 1, 44135 Dortmund'],
  ['Herne', [7.2257, 51.5380], 'Friedrich-Ebert-Platz 2, 44623 Herne'],
  ['Recklinghausen', [7.1979, 51.6141], 'Rathausplatz 3, 45657 Recklinghausen'],
  ['Essen', [7.0116, 51.4556], 'Porscheplatz 1, 45127 Essen'],
];
const kategorie = id => t => t.kategorien.includes(id);
const heisst = muster => t => muster.test(t.name);
const FRAGEN = [
  ['Padel', kategorie('padel')], ['Paddle', kategorie('padel')], ["McDonald's", heisst(/mcdonald/i)], ['Mecces', heisst(/mcdonald/i)],
  ['REWE', heisst(/rewe/i)], ['Döner', kategorie('doener')], ['Eishalle', kategorie('eishalle')], ['Kino', kategorie('kino')],
  ['Parkplatz', kategorie('parkplatz')], ['Apotheke', kategorie('apotheke')], ['Ladestation', kategorie('laden')],
];

let anfragen = 0;
const zaehlend = (url, wahl) => { anfragen++; return hole(url, wahl); };
const lade = async pfad => { try { return JSON.parse(await readFile(new URL('../../docs/' + pfad, import.meta.url), 'utf8')); } catch { return null; } };
const suche = baueSuche({ hole: zaehlend, lade });
const datei = new URL('./suche-ergebnis.json', import.meta.url);

const teil = Number(process.argv[2]) || 0;
const ergebnis = await readFile(datei, 'utf8').then(JSON.parse).catch(() => ({}));
ergebnis.hinweis = 'Simulierte Standorte (Stadtmitte). Stand je Ort unter "lauf".';
ergebnis.orte ??= {};

for (const [i, [ort, mitte, adresse]] of ORTE.entries()) {
  if (teil && teil !== i + 1) continue;
  const zeilen = [], start = Date.now(), vorher = anfragen;
  const anschrift = adresse.split(',')[0].replace(/\s+\d+$/, '').toLowerCase();
  for (const [frage, passt] of [...FRAGEN, [adresse, t => /\d/.test(t.strasse ?? '') && t.strasse.toLowerCase().startsWith(anschrift)]]) {
    const r = await suche.finde(frage, { mitte, mitteArt: 'gps' });
    const gut = r.treffer.slice(0, 3).filter(passt);
    const erster = gut[0] ?? r.treffer[0];
    const z = { frage, ok: gut.length > 0, treffer: r.treffer.length, erster: erster?.name ?? null,
      km: erster?.luftlinie != null ? Math.round(erster.luftlinie / 100) / 10 : null, quelle: erster?.quelle ?? null, ...(erster?.lade ? { lade: erster.lade.stufe } : {}) };
    zeilen.push(z);
    console.log(ort, '|', frage, '|', z.ok ? 'ok' : 'NICHT', '|', z.treffer, '|', z.erster ?? '-', '|', z.km ?? '-', 'km |', z.quelle ?? '-', z.lade ?? '', r.hinweise.some(h => /Verbindung|erreichbar/.test(h)) ? '| Online-Suche ausgefallen' : '');
    // Fällt der Dienst aus und gibt es kein Verzeichnis, nicht weiter anfragen und nichts Halbes speichern
    z.onlineFehler = r.hinweise.some(h => /nicht erreichbar|Keine Verbindung|überlastet|antwortet/.test(h)) || undefined;
    if (z.onlineFehler && !await lade('daten/stand.json')) {
      console.log('ABBRUCH: Die Online-Suche antwortet nicht. Diesen Teil später wiederholen.');
      process.exit(1);
    }
  }
  ergebnis.orte[ort] = { lauf: new Date().toISOString().slice(0, 16), verzeichnis: !!await lade('daten/stand.json'), anfragen: anfragen - vorher, sekunden: Math.round((Date.now() - start) / 1000), zeilen };
  console.log(ort, `: ${zeilen.filter(z => z.ok).length}/${zeilen.length} ok, ${anfragen - vorher} Anfragen, ${ergebnis.orte[ort].sekunden} s`);
  await writeFile(datei, JSON.stringify(ergebnis, null, 1));
}
