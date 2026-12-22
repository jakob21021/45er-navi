// Speicher für die Suche: Suchanfragen, Training, wiederkehrende Ziele. Alle Orte sind erfunden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { baueSpeicher } from '../docs/speicher.js';

function lager(start = {}) {
  const m = new Map(Object.entries(start));
  return { m, get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => m.get(k) ?? null, removeItem: k => void m.delete(k), setItem: (k, w) => void m.set(k, String(w)) };
}
const HALLE = { name: 'Erfundene Halle', punkt: [7.3, 51.5] };
const tag = (t, h, min = 0) => new Date(2026, 11, t, h, min).getTime(); // 1., 8., 15. und 22.12.2026 sind Dienstage

test('Suchanfragen: neueste zuerst, ohne Doppelte, einzeln löschbar', () => {
  const s = baueSpeicher(lager());
  s.suchen.merke('Padel'); s.suchen.merke('Kino'); s.suchen.merke('padel'); s.suchen.merke('   ');
  assert.deepEqual(s.suchen.liste().map(x => x.text), ['padel', 'Kino']);
  s.suchen.entferne('Kino');
  assert.deepEqual(s.suchen.liste().map(x => x.text), ['padel']);
  for (let i = 0; i < 30; i++) s.suchen.merke('q' + i);
  assert.equal(s.suchen.liste().length, 20);
  s.loescheFahrten();
  assert.deepEqual(s.suchen.liste(), []);
});

test('Training als Schnellziel, mit Sicherung', () => {
  const s = baueSpeicher(lager());
  assert.equal(s.ziele.training(), null);
  s.ziele.setzeTraining(HALLE);
  s.suchen.merke('Padel');
  const t = baueSpeicher(lager());
  assert.equal(t.importiere(s.exportiere().text).ok, true);
  assert.deepEqual(t.ziele.training(), HALLE);
  assert.equal(t.suchen.liste()[0].text, 'Padel');
  t.loescheFahrten();
  assert.deepEqual(t.ziele.training(), HALLE); // bleibt wie Zuhause
  t.ziele.setzeTraining(null);
  assert.equal(t.ziele.training(), null);
});

test('wiederkehrende Ziele: erst ab dreimal, am richtigen Tag, löschbar', () => {
  let jetzt = 0;
  const s = baueSpeicher(lager(), () => jetzt);
  for (const t of [tag(1, 17), tag(8, 17, 20)]) { jetzt = t; s.ziele.merke(HALLE); }
  assert.deepEqual(s.ziele.wiederkehrende(), []);
  jetzt = tag(15, 16, 50); s.ziele.merke(HALLE);
  assert.deepEqual(s.ziele.wiederkehrende(), [{ ziel: HALLE, wochentag: 2, minute: 17 * 60, anzahl: 3 }]);
  assert.equal(s.ziele.vorschlaege(tag(22, 16, 30)).length, 1);
  assert.equal(s.ziele.vorschlaege(tag(22, 9)).length, 0);   // falsche Uhrzeit
  assert.equal(s.ziele.vorschlaege(tag(23, 17)).length, 0);  // falscher Tag
  s.ziele.vergissMuster(HALLE.punkt);
  assert.deepEqual(s.ziele.wiederkehrende(), []);
  assert.equal(s.ziele.haeufige()[0].anzahl, 3); // das Ziel bleibt
});

test('alte Daten ohne Fahrzeiten bleiben lesbar', () => {
  const s = baueSpeicher(lager({ 'navi.haeufig': JSON.stringify([{ ...HALLE, anzahl: 4, zeit: 5 }]), 'navi.suchen': '{kaputt', 'navi.training': '"x"' }));
  assert.deepEqual(s.ziele.haeufige(), [{ ...HALLE, anzahl: 4, zeit: 5 }]);
  assert.deepEqual(s.ziele.wiederkehrende(), []);
  assert.deepEqual(s.suchen.liste(), []);
  assert.equal(s.ziele.training(), null);
});
