// Kurzer Test mit Internet: node tests/online/verkehr.mjs. Je Quelle ein Abruf, hole() hält den Abstand ein.
import { ladeVerkehr, alsSperren } from '../../docs/verkehr.js';

const e = await ladeVerkehr({ ausschnitt: [51.40, 7.05, 51.62, 7.65], signal: AbortSignal.timeout(55000) });
for (const q of e.quellen) console.log(q.zustand.padEnd(8), q.name, q.stand ? new Date(q.stand).toISOString() : '');
const zahl = {};
for (const m of e.meldungen) zahl[`${m.quelle} / ${m.art}`] = (zahl[`${m.quelle} / ${m.art}`] || 0) + 1;
console.log(zahl);
console.log('Sperrkreise:', alsSperren(e.meldungen).length);
console.log(e.hinweise.join('\n'));
for (const m of e.meldungen.filter(m => m.sperrt).slice(0, 5)) console.log(' -', m.titel, '|', m.text.slice(0, 100));
if (e.quellen.some(q => q.zustand !== 'ok')) process.exitCode = 1;
