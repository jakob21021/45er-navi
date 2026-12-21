// Simulierte Fahrten. Koordinaten in Metern (x = Ost, y = Nord) um einen Punkt in Deutschland.
import { abstand } from '../docs/strecke.js';

const LON = 7.45, LAT = 51.51, KY = 111320, KX = KY * Math.cos(LAT * Math.PI / 180);
export const punkt = ([x, y]) => [LON + x / KX, LAT + y / KY];

export function strecke(ecken, hinweise = []) {
  const punkte = ecken.map(punkt), meter = [0];
  for (let i = 1; i < punkte.length; i++) meter.push(meter[i - 1] + abstand(punkte[i - 1], punkte[i]));
  return { punkte, meter, laenge: meter.at(-1), hinweise };
}

export function zufall(saat = 1) { // wiederholbar; liefert Normalverteilung
  let z = saat;
  const gleich = () => (z = (z * 48271) % 2147483647) / 2147483647;
  return () => Math.sqrt(-2 * Math.log(gleich())) * Math.cos(2 * Math.PI * gleich());
}

// Fährt den Weg (Meter-Ecken) mit v m/s und liefert eine Messung pro Sekunde.
export function fahre(weg, { v = 10, rausch = 0, genau = 5, start = 0, saat = 1, mitTempo = true, mitKurs = true } = {}) {
  const n = zufall(saat), aus = [];
  let rest = 0, t = start;
  for (let i = 1; i < weg.length; i++) {
    const [ax, ay] = weg[i - 1], [bx, by] = weg[i];
    const l = Math.hypot(bx - ax, by - ay), grad = (Math.atan2(bx - ax, by - ay) * 180 / Math.PI + 360) % 360;
    for (; rest <= l; rest += v, t += 1000) {
      const x = ax + (bx - ax) * rest / l, y = ay + (by - ay) * rest / l;
      aus.push({ wahr: [x, y], punkt: punkt([x + n() * rausch, y + n() * rausch]), genau, tempo: mitTempo ? v : null, kurs: mitKurs ? grad : null, zeit: t });
    }
    rest -= l;
  }
  return aus;
}

export function halte(ort, sekunden, { rausch = 0, genau = 5, start = 0, saat = 2, mitTempo = true } = {}) {
  const n = zufall(saat);
  return Array.from({ length: sekunden }, (_, i) => ({ punkt: punkt([ort[0] + n() * rausch, ort[1] + n() * rausch]), genau, tempo: mitTempo ? Math.abs(n()) * 0.2 : null, kurs: null, zeit: start + i * 1000 }));
}
