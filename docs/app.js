import { suche, berechne, KONTAKT } from './dienste.js';
import * as S from './strecke.js';

const $ = id => document.getElementById(id);
const merke = { lies: (k, s) => { try { return JSON.parse(localStorage.getItem(k)) ?? s; } catch { return s; } }, setze: (k, w) => localStorage.setItem(k, JSON.stringify(w)) };
const z = { start: null, ziel: null, ort: null, strecke: null, fahrt: null, auftrag: 0,
  vmax: merke.lies('vmax', 45), ton: merke.lies('ton', true), faktor: merke.lies('faktor', 1) };

// ---------- Karte ----------
const dunkel = matchMedia('(prefers-color-scheme: dark)').matches;
const karte = new maplibregl.Map({ container: 'karte', center: [7.45, 51.51], zoom: 9, attributionControl: { compact: true },
  style: `https://tiles.openfreemap.org/styles/${dunkel ? 'fiord' : 'liberty'}` });
const punktEl = Object.assign(document.createElement('div'), { className: 'ich' });
const ich = new maplibregl.Marker({ element: punktEl });
const zielMarke = new maplibregl.Marker({ color: '#c1121c' });
karte.on('style.load', () => { if (karte.getLayer('building-3d')) karte.removeLayer('building-3d'); }); // Häuser verdecken sonst Straßen
karte.once('load', () => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
new ResizeObserver(() => karte.resize()).observe($('karte'));

function zeichne() {
  const daten = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: z.strecke?.punkte || [] } };
  if (karte.getSource('route')) return karte.getSource('route').setData(daten);
  karte.addSource('route', { type: 'geojson', data: daten });
  const form = { 'line-cap': 'round', 'line-join': 'round' };
  karte.addLayer({ id: 'route-rand', type: 'line', source: 'route', layout: form, paint: { 'line-color': '#1d1f21', 'line-width': 11 } });
  karte.addLayer({ id: 'route', type: 'line', source: 'route', layout: form, paint: { 'line-color': '#ffcc00', 'line-width': 7 } });
}
const wennKarteBereit = f => karte.isStyleLoaded() || karte.getSource('route') ? f() : karte.once('load', f);

// ---------- Anzeige ----------
const minuten = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const uhr = s => new Date(Date.now() + s * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const km = m => (m / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const melde = (t, fehler = false) => { $('meldung').textContent = t; $('meldung').classList.toggle('fehler', fehler); };

function zeigeEinstellungen() {
  $('vmax').value = z.vmax; $('vmaxwert').textContent = z.vmax + ' km/h'; $('ton').checked = z.ton;
  const p = Math.round((z.faktor - 1) * 100);
  $('gelernt').textContent = p === 0 ? 'Fahrzeit: Nach deinen ersten Fahrten passt die App sie an dich an.'
    : `Fahrzeit: Du brauchst im Schnitt ${Math.abs(p)} % ${p > 0 ? 'länger' : 'weniger'} als berechnet. Das ist eingerechnet.`;
  $('vergessen').hidden = p === 0;
}
function zeigeErgebnis() {
  const s = z.strecke; $('ergebnis').hidden = !s; if (!s) return;
  $('dauer').textContent = minuten(s.dauer * z.faktor);
  $('strecke').textContent = `${km(s.laenge)} km, Ankunft ${uhr(s.dauer * z.faktor)} bei höchstens ${z.vmax} km/h`;
  $('geprueft').textContent = 'Keine Autobahn, keine Kraftfahrstraße.';
}

// ---------- Suche ----------
let suchUhr, suchStopp;
for (const feld of ['start', 'ziel']) {
  $(feld).addEventListener('input', () => {
    z[feld] = null; clearTimeout(suchUhr); suchStopp?.abort();
    const t = $(feld).value.trim();
    if (t.length < 3) return $('treffer').replaceChildren();
    suchUhr = setTimeout(() => sucheFuer(feld, t), 350);
  });
  $(feld).addEventListener('focus', () => $(feld).select());
}
async function sucheFuer(feld, text) {
  suchStopp = new AbortController();
  try {
    const liste = await suche(text, z.ort, suchStopp.signal);
    $('treffer').replaceChildren(...liste.map(t => {
      const li = document.createElement('li'), b = document.createElement('button'), o = document.createElement('span');
      b.type = 'button'; b.textContent = t.name; o.textContent = t.ort; b.append(o); li.append(b);
      b.onclick = () => waehle(feld, t.stadt && !t.name.includes(t.stadt) ? `${t.name}, ${t.stadt}` : t.name, t.punkt);
      return li;
    }));
    melde(liste.length ? '' : 'Nichts gefunden. Versuch es mit Straße und Ort.');
  } catch (e) { if (e.name !== 'AbortError') melde('Die Adresssuche antwortet gerade nicht.', true); }
}
$('suchform').addEventListener('submit', e => { e.preventDefault(); $('treffer').querySelector('button')?.click(); });
function waehle(feld, name, punkt) {
  z[feld] = punkt; $(feld).value = name; $(feld).blur(); $('treffer').replaceChildren(); plane();
}
let druck;
karte.on('contextmenu', e => waehle('ziel', 'Punkt auf der Karte', e.lngLat.toArray()));
karte.on('touchstart', e => { clearTimeout(druck); if (e.points.length === 1 && !z.fahrt) druck = setTimeout(() => waehle('ziel', 'Punkt auf der Karte', e.lngLat.toArray()), 600); });
for (const n of ['touchend', 'touchmove', 'touchcancel']) karte.on(n, () => clearTimeout(druck));

// ---------- Standort ----------
const standort = () => new Promise((ok, nein) => navigator.geolocation
  ? navigator.geolocation.getCurrentPosition(p => ok([p.coords.longitude, p.coords.latitude]), nein, { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }) : nein());
async function findeMich() {
  z.ort = await standort().catch(() => { throw new Error('Dein Standort ist nicht verfügbar. Erlaube ihn in den Einstellungen oder gib einen Start ein.'); });
  ich.setLngLat(z.ort).addTo(karte); return z.ort;
}
$('mitte').onclick = async () => {
  if (z.fahrt) { z.fahrt.folgen = true; return; }
  try { karte.easeTo({ center: await findeMich(), zoom: 15 }); } catch (e) { melde(e.message, true); }
};

// ---------- Route planen ----------
async function plane() {
  if (!z.ziel) return;
  const nr = ++z.auftrag;
  z.strecke = null; zeigeErgebnis(); wennKarteBereit(zeichne);
  zielMarke.setLngLat(z.ziel).addTo(karte);
  if ($('start').value.trim() && !z.start) return melde('Wähle den Start aus der Liste aus.');
  melde('Route wird berechnet …');
  try {
    const von = z.start || await findeMich();
    const s = await berechne(von, z.ziel, z.vmax);
    if (nr !== z.auftrag) return; // inzwischen wurde etwas anderes gewählt
    z.strecke = s; melde(''); zeigeErgebnis(); wennKarteBereit(zeichne);
    const g = s.punkte.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(s.punkte[0], s.punkte[0]));
    requestAnimationFrame(() => karte.fitBounds(g, { padding: { top: 60, bottom: 50, left: 45, right: 45 }, duration: 600 }));
  } catch (e) { if (nr === z.auftrag) melde(e.name === 'TimeoutError' || e instanceof TypeError ? 'Keine Verbindung zum Routendienst. Prüfe dein Internet.' : e.message, true); }
}

// ---------- Ansagen ----------
function sprich(t) {
  if (!z.ton || !('speechSynthesis' in window)) return;
  const a = new SpeechSynthesisUtterance(t.replaceAll(' / ', ', ')); a.lang = 'de-DE';
  const v = speechSynthesis.getVoices().find(v => v.lang.startsWith('de')); if (v) a.voice = v;
  speechSynthesis.cancel(); speechSynthesis.speak(a);
}
const BOGEN = { 9: 45, 10: 90, 11: 135, 12: 180, 13: -180, 14: -135, 15: -90, 16: -45, 18: 45, 19: -45, 20: 45, 21: -45, 23: 30, 24: -30, 37: 30, 38: -30 };
function malePfeil(art, ausfahrt) {
  if (art >= 4 && art <= 6) return $('pfeil').innerHTML = '<path d="M14 44V6h22l-6 8 6 8H14"/>';
  if (art === 26 || art === 27) return $('pfeil').innerHTML = `<circle cx="24" cy="20" r="15" stroke-width="5"/><path d="M24 36v10"/><text x="24" y="27" text-anchor="middle" font-size="20" font-weight="700" fill="currentColor" stroke="none">${ausfahrt || ''}</text>`;
  const w = BOGEN[art] || 0;
  if (Math.abs(w) === 180) return $('pfeil').innerHTML = `<path ${w > 0 ? '' : 'transform="matrix(-1 0 0 1 48 0)"'} d="M13 44V18a10 10 0 0 1 20 0v14M24 24l9 9 9-9"/>`;
  $('pfeil').innerHTML = `<path d="M24 44V26"/><g transform="rotate(${w} 24 26)"><path d="M24 26V6M15 15l9-9 9 9"/></g>`;
}

// ---------- Fahren ----------
let wach = null;
async function bleibWach() { try { wach = await navigator.wakeLock?.request('screen'); } catch { /* geht auf diesem Gerät nicht */ } }
document.addEventListener('visibilitychange', () => { if (z.fahrt && !document.hidden) bleibWach(); });

function losfahren(probe) {
  if (!z.strecke) return;
  z.fahrt = { probe, meter: 0, folgen: true, weg: 0, gesagt: new Set(), letzteNeu: 0, echt: 0, berechnet: 0, vorher: null };
  document.body.dataset.ansicht = 'fahren'; zielMarke.setLngLat(z.ziel);
  bleibWach(); sprich(z.strecke.hinweise[0]?.text || 'Los geht es. Folge der Linie.');
  if (probe) {
    let m = 0, zeit = 0;
    z.fahrt.uhr = setInterval(() => { // Probefahrt: vierfache Geschwindigkeit
      zeit += 2; while (m < z.strecke.laenge && S.zeitBei(z.strecke, m) < zeit) m += 2;
      const vorn = Math.min(m + 5, z.strecke.laenge);
      const v = (vorn - m) / Math.max(.1, S.zeitBei(z.strecke, vorn) - S.zeitBei(z.strecke, m));
      neuePosition(S.punktBei(z.strecke, m), 5, v, null);
    }, 500);
  } else {
    z.fahrt.wache = navigator.geolocation?.watchPosition(p => neuePosition([p.coords.longitude, p.coords.latitude], p.coords.accuracy, p.coords.speed, p.timestamp),
      () => { $('entfernung').textContent = 'Kein GPS'; $('anweisung').textContent = 'Warte auf dein Signal …'; }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 });
  }
  zeigeFahrt(null);
}

function neuePosition(pos, genau, v, stempel) {
  const f = z.fahrt, s = z.strecke; if (!f) return;
  z.ort = pos;
  let t = S.projiziere(s, pos, f.meter - 60, f.meter + 400);
  if (t.abstand > 40) { const g = S.projiziere(s, pos, f.meter - 60); if (g.abstand < 25) t = g; } // Abkürzung gefahren
  const daneben = t.abstand > Math.max(45, Math.min(genau, 100) * 1.5);
  f.weg = daneben ? f.weg + 1 : 0;
  if (!daneben) {
    // Zeit nur lernen, wenn die Strecke wirklich gefahren wurde (Ampel zählt mit, lange Pausen nicht)
    if (stempel && f.vorher) {
      const dt = (stempel - f.vorher.stempel) / 1000, db = S.zeitBei(s, t.meter) - S.zeitBei(s, f.vorher.meter);
      f.steht = db > .3 ? 0 : (f.steht || 0) + dt;
      if (dt < 30 && db >= 0 && db < 60 && f.steht < 180) { f.echt += dt; f.berechnet += db; }
    }
    f.vorher = stempel ? { stempel, meter: t.meter } : null;
    f.meter = Math.max(f.meter, t.meter);
  } else f.vorher = null;
  ich.setLngLat(daneben ? pos : t.punkt).addTo(karte);
  if (f.folgen) karte.easeTo({ center: daneben ? pos : t.punkt, bearing: daneben ? karte.getBearing() : t.kurs, pitch: 50, zoom: v > 9 ? 15.8 : 16.6, padding: { top: Math.round($('karte').clientHeight * .4), bottom: 0, left: 0, right: 0 }, duration: 900, easing: x => x, essential: true });
  zeigeFahrt(v);
  if (s.laenge - f.meter < 25 && !daneben) return angekommen();
  if (f.weg >= 4 && Date.now() - f.letzteNeu > 12000 && !f.rechnet) neuBerechnen(pos);
}

function zeigeFahrt(v) {
  const f = z.fahrt, s = z.strecke, rest = (s.dauer - S.zeitBei(s, f.meter)) * z.faktor;
  $('tempo').textContent = v == null || v < 0 ? '–' : Math.round(v * 3.6);
  $('ankunft').textContent = uhr(rest); $('restzeit').textContent = minuten(rest); $('restweg').textContent = km(s.laenge - f.meter);
  const l = S.limitBei(s, f.meter); $('limit').hidden = !l; $('limit').textContent = l || '';
  if (f.rechnet || f.weg >= 4) { malePfeil(8); $('entfernung').textContent = 'Neue Route'; $('anweisung').textContent = f.rechnet ? 'Wird berechnet …' : 'Du bist neben der Strecke.'; return; }
  const h = s.hinweise.find((h, i) => i > 0 && h.meter > f.meter + 8 && h.art !== 27);
  const m = (h ? h.meter : s.laenge) - f.meter;
  malePfeil(h ? h.art : 8, h?.ausfahrt);
  $('entfernung').textContent = m >= 1000 ? km(m) + ' km' : `${Math.max(10, Math.round(m / 10) * 10)} m`;
  $('anweisung').textContent = h ? h.text : 'Folge der Linie';
  if (!h) return;
  const nr = s.hinweise.indexOf(h), sag = (stufe, t) => { const k = nr + stufe; if (!f.gesagt.has(k)) { f.gesagt.add(k); sprich(t); } };
  if (m <= 75) { f.gesagt.add(nr + 'fern'); sag('nah', h.text); }
  else if (m <= 420 && m > 150) sag('fern', `In ${Math.round(m / 50) * 50} Metern: ${h.text}`);
}

async function neuBerechnen(pos) {
  const f = z.fahrt; f.rechnet = true; f.letzteNeu = Date.now(); sprich('Neue Route wird berechnet.');
  try {
    const s = await berechne(pos, z.ziel, z.vmax);
    if (z.fahrt !== f) return;
    z.strecke = s; zeichne(); Object.assign(f, { meter: 0, weg: 0, vorher: null, gesagt: new Set() });
  } catch { if (z.fahrt === f) f.letzteNeu = Date.now(); }
  finally { f.rechnet = false; if (z.fahrt === f) zeigeFahrt(null); }
}
function angekommen() { sprich('Du bist da.'); beenden(); z.strecke = null; zeigeErgebnis(); zeichne(); melde('Du bist da.'); }
function beenden() {
  const f = z.fahrt; if (!f) return;
  clearInterval(f.uhr); if (f.wache != null) navigator.geolocation.clearWatch(f.wache);
  wach?.release().catch(() => {}); wach = null;
  if (!f.probe) { z.faktor = S.lerneFaktor(z.faktor, f.echt, f.berechnet); merke.setze('faktor', z.faktor); }
  z.fahrt = null; document.body.dataset.ansicht = 'planen'; zeigeEinstellungen(); zeigeErgebnis();
  karte.easeTo({ pitch: 0, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
}
karte.on('dragstart', () => { if (z.fahrt) z.fahrt.folgen = false; });
$('los').onclick = () => losfahren(false);
$('probe').onclick = () => losfahren(true);
$('ende').onclick = () => { speechSynthesis?.cancel(); beenden(); };

// ---------- Einstellungen ----------
if (KONTAKT) {
  $('dienste').textContent += ' und valhalla1.openstreetmap.de';
  const a = Object.assign(document.createElement('a'), { href: 'mailto:' + KONTAKT, textContent: KONTAKT });
  $('quellen').append(' Kontakt: ', a);
}
$('vmax').oninput = () => { z.vmax = Number($('vmax').value); zeigeEinstellungen(); };
$('vmax').onchange = () => { merke.setze('vmax', z.vmax); plane(); };
$('ton').onchange = () => { z.ton = $('ton').checked; merke.setze('ton', z.ton); };
$('vergessen').onclick = () => { z.faktor = 1; merke.setze('faktor', 1); zeigeEinstellungen(); zeigeErgebnis(); };
zeigeEinstellungen();
