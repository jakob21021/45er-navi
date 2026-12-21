// node test.mjs  – prüft das Rechnen mit Strecken
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as S from './docs/strecke.js';
const j = JSON.parse(fs.readFileSync('testdaten.json'));
const s = S.baueStrecke(j, 45);
assert.equal(s.verboten, 0);
assert.ok(Math.abs(s.laenge - j.features[0].properties['track-length']) < s.laenge * .01, 'Länge');
assert.ok(s.dauer >= s.laenge / 12.5, 'nie schneller als 45');
assert.ok(S.baueStrecke(j, 35).dauer > s.dauer, '35 km/h dauert länger');
for (const m of [0, 500, s.laenge / 2, s.laenge]) { const p = S.projiziere(s, S.punktBei(s, m), m - 30, m + 30); assert.ok(p.abstand < 1 && Math.abs(p.meter - m) < 1, 'Projektion ' + m); }
assert.ok(S.projiziere(s, [S.punktBei(s, 5000)[0], S.punktBei(s, 5000)[1] + .005]).abstand > 45, 'abseits erkannt');
const k = structuredClone(j); k.features[0].properties.messages[3][9] += ' motorroad=yes'; assert.ok(S.baueStrecke(k, 45).verboten > 0, 'Kraftfahrstraße erkannt');
const b = structuredClone(j); b.features[0].properties.messages[3][9] = 'highway=motorway_link'; assert.ok(S.baueStrecke(b, 45).verboten > 0, 'Autobahnauffahrt erkannt');
assert.equal(S.lerneFaktor(1, 60, 60), 1); assert.equal(S.lerneFaktor(1, 1200, 1000), 1.06); assert.ok(S.lerneFaktor(1, 99999, 1000) <= 1.18);
S.eigeneHinweise(s, j.features[0].properties.voicehints);
assert.ok(s.hinweise.length > 10 && s.hinweise.every((h, i, a) => h.meter >= 0 && (!i || h.meter >= a[i - 1].meter)), 'Reihenfolge der Hinweise');
assert.equal(s.hinweise.find(h => h.art === 26).text, 'Im Kreisverkehr die 2. Ausfahrt nehmen.');
// Stimmt die Richtung? Die Linie muss dort wirklich so abknicken.
for (const h of s.hinweise.filter(h => h.art === 10 || h.art === 15)) {
  const w = (S.kurs(S.punktBei(s, h.meter + 3), S.punktBei(s, h.meter + 25)) - S.kurs(S.punktBei(s, h.meter - 25), S.punktBei(s, h.meter - 3)) + 540) % 360 - 180;
  assert.ok(h.art === 10 ? w > 15 : w < -15, `Richtung bei ${Math.round(h.meter)} m: ${h.text} Winkel ${Math.round(w)}`);
}
assert.equal(S.hinweisText('In Richtung A 2/Dortmund-Lanstrop abbiegen.', 10), 'Rechts abbiegen, Richtung Dortmund-Lanstrop.');
assert.equal(S.hinweisText('Links auf Kurt-Schumacher-Straße/B 54/ B 236 abbiegen. Dann weiter auf Kurt-Schumacher-Straße.', 15), 'Links auf Kurt-Schumacher-Straße / B 54 abbiegen.');
console.log('Alle Prüfungen bestanden.', (s.laenge / 1000).toFixed(1) + ' km', Math.round(s.dauer / 60) + ' min', s.hinweise.length + ' Hinweise'); for (const h of s.hinweise.slice(0, 4)) console.log(' ', Math.round(h.meter), h.text);
