import test from 'node:test';
import assert from 'node:assert/strict';
import { gilt, istFeiertag, istSchulferien } from '../docs/zeiten.js';

// Berliner Ortszeit mit festem Versatz angeben: Winter +01:00, Sommer +02:00
const w = s => Date.parse(s + '+01:00');
const so = s => Date.parse(s + '+02:00');
const offen = (regel, zeit) => gilt(regel, zeit).offen;
// 2027-01-11 = Montag (Schulzeit), 2027-01-16 = Samstag, 2027-01-17 = Sonntag

test('Wochentage, Bereiche, mehrere Zeiten', () => {
  assert.equal(offen('Mo-Fr 09:00-18:00', w('2027-01-11T09:00')), true);
  assert.equal(offen('Mo-Fr 09:00-18:00', w('2027-01-11T18:00')), false);
  assert.equal(offen('Mo-Fr 09:00-18:00', w('2027-01-16T10:00')), false);
  const r = 'Mo-Fr 09:00-12:00,14:00-18:00; Sa 09:00-14:00';
  assert.equal(offen(r, w('2027-01-11T13:00')), false);
  assert.equal(offen(r, w('2027-01-11T14:30')), true);
  assert.equal(offen(r, w('2027-01-16T13:59')), true);
  assert.equal(offen(r, w('2027-01-17T12:00')), false);
  assert.equal(offen('Mo,We 10:00-12:00, Sa 10:00-11:00', w('2027-01-13T11:00')), true);
  assert.equal(offen('Fr-Mo 10:00-12:00', w('2027-01-17T11:00')), true);
  assert.equal(offen('Mo-Fr 10:00-20:00; We 12:00-13:00 off', w('2027-01-13T12:30')), false);
  assert.equal(offen('Mo-Fr 10:00-20:00; We 12:00-13:00 off', w('2027-01-13T13:30')), true);
});

test('über Mitternacht', () => {
  const r = 'Fr,Sa 18:00-02:00';
  assert.equal(offen(r, w('2027-01-16T01:00')), true);  // Freitagabend läuft noch
  assert.equal(offen(r, w('2027-01-15T01:00')), false); // Donnerstag war zu
  assert.equal(offen('22:00-06:00', w('2027-01-11T23:00')), true);
  assert.equal(offen('22:00-06:00', w('2027-01-11T05:59')), true);
  assert.equal(offen('22:00-06:00', w('2027-01-11T06:00')), false);
});

test('24/7, off, Monate und Daten', () => {
  assert.equal(offen('24/7', w('2027-01-17T03:00')), true);
  assert.equal(gilt('24/7', w('2027-01-17T03:00')).wechsel, null);
  assert.equal(offen('off', w('2027-01-11T12:00')), false);
  assert.equal(offen('Apr-Oct 10:00-18:00', w('2027-01-11T12:00')), false);
  assert.equal(offen('Apr-Oct 10:00-18:00', so('2027-05-11T12:00')), true);
  assert.equal(offen('Nov-Mar 10:00-18:00', w('2027-01-11T12:00')), true);
  assert.equal(offen('24/7; Dec 24-Jan 06 off', w('2027-01-05T12:00')), false);
  assert.equal(offen('24/7; Dec 24-26 off', w('2027-12-25T12:00')), false);
  assert.equal(offen('24/7; Jan 11 off', w('2027-01-11T12:00')), false);
});

test('Feiertage NRW', () => {
  const tag = s => Date.parse(s) / 86400000;
  for (const d of ['2027-01-01', '2027-03-26', '2027-03-29', '2027-05-06', '2027-05-17', '2027-05-27', '2027-11-01'])
    assert.equal(istFeiertag(tag(d)), true, d);
  for (const d of ['2027-01-06', '2027-03-28', '2027-10-31']) assert.equal(istFeiertag(tag(d)), false, d);
  assert.equal(offen('Mo-Fr 09:00-18:00; PH off', so('2027-05-06T12:00')), false);
  assert.equal(offen('Mo-Sa 09:00-18:00; Su,PH off', so('2027-05-06T12:00')), false);
  assert.equal(offen('Su,PH 10:00-16:00', so('2027-05-06T12:00')), true);
});

test('Schulferien NRW: amtlich bekannt oder unbekannt', () => {
  const tag = s => Date.parse(s) / 86400000;
  assert.equal(istSchulferien(tag('2026-12-23')), true);
  assert.equal(istSchulferien(tag('2027-01-07')), false);
  assert.equal(istSchulferien(tag('2031-01-07')), null);
  const r = 'Mo-Fr 07:00-17:00; SH off';
  assert.equal(offen(r, w('2027-01-04T08:00')), false); // Weihnachtsferien
  assert.equal(offen(r, w('2027-01-11T08:00')), true);
  assert.equal(offen(r, w('2031-01-13T08:00')), null);  // keine Termine mehr
  assert.equal(offen(r, w('2031-01-13T18:00')), false); // außerhalb der Zeit egal
  assert.equal(offen('Mo-Fr 07:00-17:00', w('2031-01-13T08:00')), true);
});

test('Sommerzeit', () => {
  // 2027-03-28 Umstellung: am Montag danach ist 07:00 Ortszeit = 05:00 UTC
  assert.equal(offen('07:00-17:00', Date.parse('2027-03-29T05:00Z')), true);
  assert.equal(offen('07:00-17:00', Date.parse('2027-03-29T04:59Z')), false);
  assert.equal(offen('07:00-17:00', Date.parse('2027-03-26T05:30Z')), false);
  assert.equal(offen('07:00-17:00', Date.parse('2027-11-01T06:00Z')), true);
  assert.equal(gilt('07:00-17:00', w('2027-03-27T18:00')).wechsel, so('2027-03-28T07:00'));
});

test('nächster Wechsel', () => {
  assert.equal(gilt('Mo-Fr 09:00-18:00', w('2027-01-11T10:00')).wechsel, w('2027-01-11T18:00'));
  assert.equal(gilt('Mo-Fr 09:00-18:00', w('2027-01-15T19:00')).wechsel, w('2027-01-18T09:00'));
  assert.equal(gilt('22:00-06:00', w('2027-01-11T23:00')).wechsel, w('2027-01-12T06:00'));
});

test('nicht sicher lesbar ergibt unbekannt', () => {
  for (const r of ['', 'wet', 'Mo-Fr 08:00+', 'sunrise-sunset', 'Mo[1] 10:00-12:00', 'Mo-Fr 09:00-18:00 || "nach Vereinbarung"',
    'Mo-Fr 9-18', 'week 1-10 10:00-12:00', 'easter off', '2027 Mo 10:00-12:00', 'Mo 10:00-12:00 "nur mit Termin"', undefined]) {
    assert.deepEqual(gilt(r, w('2027-01-11T10:00')), { offen: null, wechsel: null }, String(r));
  }
});
