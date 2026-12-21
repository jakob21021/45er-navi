import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Ansager, satz, strassenName, baueSprecher, waehleStimme } from '../docs/ansagen.js';
import { baueStrecke, eigeneHinweise } from '../docs/strecke.js';

const route = (...h) => ({ hinweise: [{ meter: 0, art: 1, text: 'Los' }, ...h] });
function fahre(strecke, kmh, opts, bis = strecke.hinweise.at(-1).meter) {
  const a = new Ansager(strecke, opts), aus = [];
  for (let m = 0; m <= bis; m += kmh / 3.6) { const t = a.pruefe(m, kmh); if (t) aus.push([Math.round(m), t]); }
  return aus;
}
const texte = lauf => lauf.map(e => e[1]);

test('Normal: Vorankündigung und Jetzt, jeweils einmal', () => {
  const lauf = fahre(route({ meter: 1000, art: 10 }), 45);
  assert.deepEqual(texte(lauf), ['In 300 Metern rechts abbiegen.', 'Jetzt rechts abbiegen.']);
  assert.ok(1000 - lauf[1][0] > 30 && 1000 - lauf[1][0] <= 50, 'etwa 4 s vorher');
});

test('Häufigkeit und Tempo ändern Anzahl und Zeitpunkt', () => {
  const r = route({ meter: 2000, art: 15 });
  assert.equal(fahre(r, 45, { haeufigkeit: 'wenig' }).length, 1);
  assert.deepEqual(texte(fahre(r, 45, { haeufigkeit: 'viel' })), ['In 800 Metern links abbiegen.', 'In 300 Metern links abbiegen.', 'Jetzt links abbiegen.']);
  assert.ok(fahre(r, 70)[0][0] < fahre(r, 25)[0][0], 'schneller = früher');
});

test('Zittern und Stillstand wiederholen nichts', () => {
  const a = new Ansager(route({ meter: 500, art: 10 }));
  assert.ok(a.pruefe(310, 30));
  for (const m of [305, 315, 290, 310]) assert.equal(a.pruefe(m, 0), null);
});

test('Später Einstieg: nur eine Ansage, keine überholten', () => {
  const a = new Ansager(route({ meter: 500, art: 10 }), { haeufigkeit: 'viel' });
  assert.equal(a.pruefe(480, 45), 'Jetzt rechts abbiegen.');
  assert.equal(a.pruefe(490, 45), null);
  assert.equal(a.pruefe(520, 45), null);
});

test('Dicht aufeinander: wird verbunden', () => {
  const lauf = texte(fahre(route({ meter: 800, art: 10 }, { meter: 830, art: 15 }), 45));
  assert.deepEqual(lauf, ['In 300 Metern rechts abbiegen, und danach gleich links abbiegen.', 'Jetzt rechts abbiegen, und danach gleich links abbiegen.']);
});

test('Die nächste Abbiegung kommt erst, wenn die jetzige hinter uns liegt', () => {
  const lauf = fahre(route({ meter: 400, art: 10 }, { meter: 520, art: 15 }), 30);
  assert.ok(lauf.filter(e => /links/.test(e[1])).every(e => e[0] > 400), JSON.stringify(lauf));
  assert.ok(lauf.some(e => /links/.test(e[1])));
});

test('Zwischenziel heißt nicht Ziel', () => {
  const t = texte(fahre(route({ meter: 500, art: 4 }, { meter: 1500, art: 4 }), 30));
  assert.ok(t[0].includes('Zwischenziel') && !t.at(-1).includes('Zwischen'), t.join(' | '));
});

test('Sätze: Kreisverkehr, Ziel, Namen, keine Autobahnnummern', () => {
  assert.equal(satz({ art: 26, ausfahrt: 2 }, 'vor', 80), 'Im Kreisverkehr die zweite Ausfahrt nehmen.');
  assert.equal(satz({ art: 26, ausfahrt: 3 }, 'vor', 200), 'In 200 Metern im Kreisverkehr die dritte Ausfahrt nehmen.');
  assert.equal(satz({ art: 4 }, 'vor', 150), 'In 150 Metern erreichst du dein Ziel.');
  assert.equal(satz({ art: 10, strasse: 'B54' }, 'vor', 300), 'In 300 Metern rechts auf die B 54 abbiegen.');
  assert.equal(satz({ art: 15, strasse: 'Lindenstr. / B 54' }, 'vor', 300), 'In 300 Metern links in die Lindenstraße abbiegen.');
  assert.equal(satz({ art: 15, strasse: 'Hellweg' }, 'vor', 1500), 'In anderthalb Kilometern links in den Hellweg abbiegen.');
  assert.equal(satz({ art: 15, strasse: 'Am Stadtgarten' }, 'vor', 300), 'In 300 Metern links abbiegen, Am Stadtgarten.');
  assert.equal(strassenName('A 2 / E 34'), '');
  assert.equal(satz({ art: 10, strasse: 'A 45/B 1' }, 'vor', 300), 'In 300 Metern rechts auf die B 1 abbiegen.');
});

test('Echte BRouter-Route: jede Abbiegung wird angesagt', () => {
  const j = JSON.parse(fs.readFileSync(new URL('../testdaten.json', import.meta.url)));
  const s = baueStrecke(j, 45);
  eigeneHinweise(s, j.features[0].properties.voicehints);
  const a = new Ansager(s), angesagt = [], gesagt = [];
  for (let m = 0; m <= s.laenge; m += 12.5) {
    const t = a.pruefe(m, 45);
    if (t) gesagt.push(t);
  }
  for (let i = 0; i < a.hinweise.length; i++) angesagt.push(a.gesagt.has(i + 'vor'));
  assert.ok(angesagt.length > 10 && angesagt.every(Boolean));
  assert.ok(gesagt.every(t => !/undefined|null|NaN|\bA \d/.test(t)), gesagt.join('\n'));
  assert.ok(gesagt.at(-1).includes('Ziel'));
});

function attrappe(stimmen = []) {
  const log = [];
  const synth = {
    stimmen, speaking: false, pending: false,
    getVoices() { return this.stimmen; }, speak(a) { log.push(a); }, cancel() { log.push('cancel'); }, resume() { log.push('resume'); },
  };
  const dokument = { visibilityState: 'visible', addEventListener(_, f) { this.wechsel = f; } };
  class Aeusserung { constructor(text) { this.text = text; } }
  return { log, synth, dokument, sprecher: baueSprecher({ synth, Aeusserung, dokument }), saetze: () => log.filter(e => typeof e !== 'string') };
}

test('Sprechen: entsperren lautlos, spät geladene deutsche Stimme, stumm', () => {
  const x = attrappe();
  x.sprecher.entsperren();
  assert.equal(x.saetze()[0].volume, 0);
  x.sprecher.sprich('Erstens');
  assert.equal(x.saetze()[1].lang, 'de-DE');
  assert.equal(x.saetze()[1].voice, undefined);
  x.synth.stimmen = [{ name: 'Samantha', lang: 'en-US' }, { name: 'Anna', lang: 'de-DE' }];
  x.sprecher.sprich('B 54 / Hellweg');
  assert.equal(x.saetze()[2].voice.name, 'Anna');
  assert.equal(x.saetze()[2].text, 'B 54, Hellweg');
  x.sprecher.stumm(true);
  assert.equal(x.sprecher.sprich('nein'), false);
  assert.equal(x.saetze().length, 3);
});

test('Sprechen: nach App-Wechsel aufräumen; ohne Sprachausgabe kein Fehler', () => {
  const x = attrappe();
  x.log.length = 0;
  x.dokument.wechsel();
  assert.deepEqual(x.log, ['cancel', 'resume']);
  assert.equal(baueSprecher({ synth: undefined, dokument: undefined }).sprich('a'), false);
});

test('Stimmwahl: keine Spaßstimme, de-DE vor de-AT', () => {
  const s = [{ name: 'Grandma', lang: 'de-DE', localService: true }, { name: 'Petra', lang: 'de-AT' }, { name: 'Markus', lang: 'de-DE' }];
  assert.equal(waehleStimme(s).name, 'Markus');
  assert.equal(waehleStimme([{ name: 'Alex', lang: 'en-US' }]), null);
});
