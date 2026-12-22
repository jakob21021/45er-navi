// Alles, was auf der Karte passiert: Farben, Linien, Marken, Fahrzeug und Kamera.
// MapLibre kommt über das <script> in index.html als globales maplibregl.
import { punktBei, kurs as kursVon, abstand } from './strecke.js';
import { maleSymbol } from './fahrzeugsymbol.js';

const STIL = 'https://tiles.openfreemap.org/styles/liberty';
const GELB = '#ffcc00', SCHWARZ = '#1d1f21';

// ---------- Eigene Kartenfarben ----------
// Grau und ruhig, damit nur unsere Route gelb ist. Autobahnen sind blass und gestrichelt: dort dürfen wir nicht hin.
const TAG = { grund: '#eceeef', ort: '#e4e7e8', wald: '#cfdfcf', gras: '#d9e6d5', wasser: '#a9cbdf', haus: '#dadddf', rand: '#c3c8cc', klein: '#ffffff', mittel: '#ffffff', gross: '#ffffff', grossRand: '#a4abb1', weg: '#f6f7f7', bahn: '#c4c9cd', autobahn: '#cdd3d9', schrift: '#2b3034', schriftWasser: '#3f6d87', hof: '#ffffff', neben: '#5d656b' };
const NACHT = { grund: '#14171a', ort: '#181c1f', wald: '#15211b', gras: '#17241c', wasser: '#10283a', haus: '#1e2327', rand: '#0d0f11', klein: '#343b41', mittel: '#444c53', gross: '#525c64', grossRand: '#0d0f11', weg: '#262c30', bahn: '#2b3136', autobahn: '#2a3035', schrift: '#d3d9dd', schriftWasser: '#6f9db8', hof: '#14171a', neben: '#98a2a9' };

export function faerbe(stil, nacht) {
  const f = nacht ? NACHT : TAG, aus = structuredClone(stil);
  const weg = /^(natural_earth|building-3d|road_area_pattern|highway-shield-us|road_shield_us|park_outline|boundary_disputed|poi_r7|poi_r20)/;
  aus.layers = aus.layers.filter(l => !weg.test(l.id));
  delete aus.sources.ne2_shaded;
  for (const l of aus.layers) {
    const p = l.paint ??= {}, id = l.id, rand = id.endsWith('_casing');
    if (l.type === 'background') p['background-color'] = f.grund;
    else if (l.type === 'fill') {
      delete p['fill-pattern']; delete p['fill-outline-color'];
      p['fill-color'] = /^water/.test(id) ? f.wasser : /wood/.test(id) ? f.wald : /park|grass|pitch|track|cemetery|wetland/.test(id) ? f.gras : /building/.test(id) ? f.haus : f.ort;
      if (/wood|grass|wetland/.test(id)) p['fill-opacity'] = .8;
    } else if (l.type === 'line') {
      const c = /^waterway/.test(id) ? f.wasser : /rail/.test(id) ? f.bahn : /boundary/.test(id) ? f.neben
        : /motorway/.test(id) ? (rand ? f.grund : f.autobahn) : /trunk|primary/.test(id) ? (rand ? f.grossRand : f.gross)
        : /secondary|link/.test(id) ? (rand ? f.grossRand : f.mittel) : /path/.test(id) ? f.weg : rand ? f.rand : f.klein;
      p['line-color'] = c;
      if (/motorway/.test(id) && !rand) p['line-dasharray'] = [2.4, .8];
    } else if (l.type === 'symbol' && l.layout?.['text-field']) {
      p['text-color'] = /water/.test(id) ? f.schriftWasser : /poi|airport|path|minor|state|other/.test(id) ? f.neben : f.schrift;
      if (!/shield/.test(id)) { p['text-halo-color'] = f.hof; p['text-halo-width'] = 1.4; p['text-halo-blur'] = 0; }
      else { p['text-color'] = '#1d1f21'; if (nacht) p['icon-opacity'] = .75; }
      if (nacht && /poi/.test(id)) p['icon-opacity'] = .5;
    } else if (l.type === 'symbol' && nacht) p['icon-opacity'] = .4;
  }
  return aus;
}

// Zeichen für Meldungen, selbst gemalt: rund-rot = Vollsperrung, Dreieck = Baustelle und Behinderung
function zeichen(art) {
  const c = document.createElement('canvas'); c.width = c.height = 60; const g = c.getContext('2d');
  if (art === 'sperrung') { g.fillStyle = '#fff'; g.beginPath(); g.arc(30, 30, 28, 0, 7); g.fill(); g.strokeStyle = '#c1121c'; g.lineWidth = 9; g.beginPath(); g.arc(30, 30, 21, 0, 7); g.stroke(); }
  else {
    g.lineJoin = 'round'; g.beginPath(); g.moveTo(30, 9); g.lineTo(52, 48); g.lineTo(8, 48); g.closePath();
    g.lineWidth = 15; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 9; g.strokeStyle = '#c1121c'; g.stroke(); g.fillStyle = '#fff'; g.fill();
    g.fillStyle = '#1d1f21'; if (art === 'baustelle') { g.fillRect(21, 40, 18, 5); g.fillRect(28, 24, 4, 16); g.fillRect(22, 27, 16, 4); } else { g.fillRect(27.5, 22, 5, 15); g.fillRect(27.5, 40, 5, 5); }
  }
  return g.getImageData(0, 0, 60, 60);
}

const linie = punkte => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: punkte || [] } });
const sammlung = features => ({ type: 'FeatureCollection', features });
const kreis = ({ punkt, radius }) => { // Kreis in Metern als Vieleck
  const ring = [];
  for (let i = 0; i <= 40; i++) { const w = i / 40 * 2 * Math.PI; ring.push([punkt[0] + Math.sin(w) * radius / (111320 * Math.cos(punkt[1] * Math.PI / 180)), punkt[1] + Math.cos(w) * radius / 111320]); }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
};
export function teilstueck(s, von, bis) {
  return [punktBei(s, von), ...s.punkte.filter((_, i) => s.meter[i] > von && s.meter[i] < bis), punktBei(s, bis)];
}

export class Karte {
  // beiTipp(punkt), beiZiehen(), beiRoute(index), beiSperre(sperre)
  constructor(el, { nacht = false, mitte = [7.45, 51.51], zoom = 9.5, ausrichtung = 'fahrt', beiTipp, beiZiehen, beiRoute, beiSperre, beiDrehung, beiParkplatz, beiVerschoben, beiMeldung } = {}) {
    this.ruf = { beiTipp, beiZiehen, beiRoute, beiSperre, beiDrehung, beiParkplatz, beiVerschoben, beiMeldung };
    this.nacht = nacht; this.ausrichtung = ausrichtung;
    this.daten = { route: null, andere: [], fahrt: null, sperren: [], ziele: [], stellen: [], pfeil: null, genau: null, luft: null, verkehr: [], vorb: null };
    this.marken = {}; this.rand = { oben: 0, unten: 0, links: 0, rechts: 0 };
    this.ruhig = matchMedia('(prefers-reduced-motion: reduce)');
    this.m = new maplibregl.Map({ container: el, center: mitte, zoom, attributionControl: false, maxPitch: 60, fadeDuration: 150, dragRotate: true, pitchWithRotate: false,
      style: { version: 8, sources: {}, layers: [{ id: 'leer', type: 'background', paint: { 'background-color': nacht ? NACHT.grund : TAG.grund } }] } });
    this.m.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-left');
    this.m.on('style.load', () => this.aufbau());
    this.m.on('error', () => {}); // fehlende Kacheln ohne Netz sind kein Absturz
    this.m.on('rotate', () => this.ruf.beiDrehung?.(this.m.getBearing()));
    // Nur echte Finger lösen das Folgen, nicht unsere eigene Kamera
    for (const n of ['dragstart', 'zoomstart', 'rotatestart']) this.m.on(n, e => { if (e.originalEvent) this.gezogen(); });
    this.m.on('moveend', e => { if (e.originalEvent) this.ruf.beiVerschoben?.(); });
    this.m.on('click', e => this.tipp(e));
    this.autoEl = document.createElement('div');
    this.auto = new maplibregl.Marker({ element: this.autoEl, rotationAlignment: 'map', pitchAlignment: 'map' });
    this.lage = null; this.bild = null; this.uhr = 0; this.folgt = false;
    new ResizeObserver(() => this.m.resize()).observe(el);
    this.setzeLicht(nacht, true);
  }

  // ---------- Stil ----------
  async setzeLicht(nacht, sofort) {
    if (!sofort && nacht === this.nacht) return;
    this.nacht = nacht;
    try {
      this.stil ??= await fetch(STIL).then(a => { if (!a.ok) throw new Error('Stil'); return a.json(); });
      this.m.setStyle(faerbe(this.stil, this.nacht), { diff: false });
      this.kartenFehler = false;
    } catch { // ohne Netz und ohne Kopie: Route und Auto trotzdem zeigen
      this.kartenFehler = true;
      this.m.setStyle({ version: 8, sources: {}, layers: [{ id: 'leer', type: 'background', paint: { 'background-color': nacht ? NACHT.grund : TAG.grund } }] }, { diff: false });
    }
  }
  nochmalLaden() { if (this.kartenFehler) this.setzeLicht(this.nacht, true); }

  aufbau() { // nach jedem Wechsel des Stils liegen unsere Ebenen neu obenauf
    const m = this.m, rund = { 'line-cap': 'round', 'line-join': 'round' }, d = this.daten;
    const quelle = (id, data, mehr) => m.addSource(id, { type: 'geojson', data, ...mehr });
    const breite = (a, b, c) => ['interpolate', ['linear'], ['zoom'], 9, a, 14, b, 18, c];
    const leer = sammlung([]);
    for (const id of ['genau', 'sperren', 'ziele', 'andere', 'stellen', 'pfeil', 'luft', 'verkehr']) quelle(id, leer);
    quelle('route', linie(null), { lineMetrics: true });
    m.addLayer({ id: 'genau', type: 'fill', source: 'genau', paint: { 'fill-color': '#5b8fb0', 'fill-opacity': .16 } });
    m.addLayer({ id: 'ziele', type: 'line', source: 'ziele', layout: rund, paint: { 'line-color': this.nacht ? '#7fd1a3' : '#0a7d3c', 'line-width': breite(3, 5, 9), 'line-opacity': .8 } });
    m.addLayer({ id: 'andere-rand', type: 'line', source: 'andere', layout: rund, paint: { 'line-color': this.nacht ? '#0d0f11' : '#ffffff', 'line-width': breite(6, 10, 16) } });
    m.addLayer({ id: 'andere', type: 'line', source: 'andere', layout: rund, paint: { 'line-color': this.nacht ? '#8b959c' : '#727b82', 'line-width': breite(3.5, 6, 10) } });
    m.addLayer({ id: 'route-rand', type: 'line', source: 'route', layout: rund, paint: { 'line-color': this.nacht ? '#000' : SCHWARZ, 'line-width': breite(7.5, 12, 24) } });
    m.addLayer({ id: 'route', type: 'line', source: 'route', layout: rund, paint: { 'line-color': GELB, 'line-width': breite(4.5, 7.5, 16) } });
    // Unsichere Stellen: rot-weiß wie eine Baustellenbake
    m.addLayer({ id: 'stellen-grund', type: 'line', source: 'stellen', paint: { 'line-color': '#fff', 'line-width': breite(5, 8, 16) } });
    m.addLayer({ id: 'stellen', type: 'line', source: 'stellen', paint: { 'line-color': '#c1121c', 'line-width': breite(5, 8, 16), 'line-dasharray': [.8, .8] } });
    m.addLayer({ id: 'pfeil', type: 'line', source: 'pfeil', layout: { 'line-join': 'round' }, paint: { 'line-color': SCHWARZ, 'line-width': breite(2, 4, 8) } });
    m.addLayer({ id: 'pfeil-spitze', type: 'fill', source: 'pfeil', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': SCHWARZ } });
    m.addLayer({ id: 'luft', type: 'line', source: 'luft', paint: { 'line-color': this.nacht ? '#d3d9dd' : SCHWARZ, 'line-width': 3, 'line-dasharray': [1.5, 1.5] } });
    m.addLayer({ id: 'sperren', type: 'fill', source: 'sperren', paint: { 'fill-color': '#c1121c', 'fill-opacity': .22 } });
    m.addLayer({ id: 'verkehr-rand', type: 'line', source: 'verkehr', minzoom: 10.5, filter: ['==', ['geometry-type'], 'LineString'], layout: rund, paint: { 'line-color': '#fff', 'line-width': breite(4, 6, 12) } });
    m.addLayer({ id: 'verkehr-linie', type: 'line', source: 'verkehr', minzoom: 10.5, filter: ['==', ['geometry-type'], 'LineString'], layout: rund, paint: { 'line-color': ['match', ['get', 'art'], 'sperrung', '#c1121c', '#e07a00'], 'line-width': breite(2.5, 4, 8) } });
    for (const n of ['sperrung', 'baustelle', 'behinderung']) if (!m.hasImage('v-' + n)) m.addImage('v-' + n, zeichen(n), { pixelRatio: 2 });
    m.addLayer({ id: 'verkehr', type: 'symbol', source: 'verkehr', minzoom: 11, filter: ['==', ['geometry-type'], 'Point'], layout: { 'icon-image': ['concat', 'v-', ['get', 'art']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 11, .6, 15, 1], 'icon-padding': 1, 'symbol-sort-key': ['match', ['get', 'art'], 'sperrung', 0, 'behinderung', 1, 2] } });
    this.bereit = true;
    this.zeichneAlles(d); if (d.vorb) this.zeigeVorbereitung(d.vorb, this.beiVorb);
  }
  zeichneAlles(d) {
    this.quelle('route', linie(d.route?.punkte)); this.quelle('andere', sammlung(d.andere.map((s, i) => ({ ...linie(s.punkte), properties: { nr: s.nr ?? i } }))));
    this.quelle('stellen', sammlung(d.stellen)); this.quelle('ziele', sammlung(d.ziele)); this.quelle('sperren', sammlung(d.sperren.map(kreis)));
    this.quelle('pfeil', d.pfeil || sammlung([])); this.quelle('genau', d.genau ? kreis(d.genau) : sammlung([])); this.quelle('luft', linie(d.luft)); this.quelle('verkehr', sammlung(d.verkehr));
    this.gefahren(this.meterZeigt ?? 0, true);
  }
  quelle(id, daten) { if (this.bereit) this.m.getSource(id)?.setData(daten); }

  // ---------- Linien und Marken ----------
  // strecken = alle Routen, gewaehlt = Nummer der hervorgehobenen
  zeigeRouten(strecken, gewaehlt = 0) {
    const d = this.daten, s = strecken[gewaehlt] || null;
    d.route = s; d.andere = strecken.map((x, nr) => ({ punkte: x.punkte, nr })).filter(x => x.nr !== gewaehlt);
    d.stellen = (s?.pruefung?.stellen || []).map(x => linie(teilstueck(s, x.von, Math.max(x.bis, x.von + 15))));
    d.pfeil = null; this.meterZeigt = 0; this.zeichneAlles(d);
    for (const m of this.marken.stellen || []) m.remove();
    this.marken.stellen = (s?.pruefung?.stellen || []).map(x => {
      const el = Object.assign(document.createElement('div'), { className: 'marke-achtung', title: x.grund });
      el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Unsichere Stelle: ' + x.grund);
      return new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(punktBei(s, (x.von + x.bis) / 2)).addTo(this.m);
    });
  }
  // Gefahrener Teil verblasst
  gefahren(meter, sofort) {
    const s = this.daten.route;
    if (!this.bereit || !s || !this.m.getLayer('route')) return;
    if (!sofort && Math.abs(meter - (this.meterZeigt ?? 0)) < 15) return;
    this.meterZeigt = meter;
    const t = Math.min(.9999, Math.max(0, (meter - 4) / s.laenge));
    const verlauf = farbe => t < .0002 ? null : ['step', ['line-progress'], 'rgba(0,0,0,0)', t, farbe];
    this.m.setPaintProperty('route', 'line-gradient', verlauf(GELB));
    this.m.setPaintProperty('route-rand', 'line-gradient', verlauf(this.nacht ? '#000' : SCHWARZ));
  }
  // Schwarzer Pfeil auf der Route am nächsten Manöver
  zeigeManoever(s, meter) {
    if (meter === this.pfeilBei) return;
    this.pfeilBei = meter;
    if (meter == null) this.daten.pfeil = null;
    else {
      const ende = Math.min(s.laenge, meter + 24), p = punktBei(s, ende), w = kursVon(punktBei(s, Math.max(0, ende - 4)), p) * Math.PI / 180;
      const ab = (vor, seit) => [p[0] + (Math.sin(w) * vor + Math.cos(w) * seit) / (111320 * Math.cos(p[1] * Math.PI / 180)), p[1] + (Math.cos(w) * vor - Math.sin(w) * seit) / 111320];
      this.daten.pfeil = sammlung([linie(teilstueck(s, Math.max(0, meter - 18), ende)), { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[ab(10, 0), ab(-1, -6), ab(-1, 6), ab(10, 0)]] } }]);
    }
    this.quelle('pfeil', this.daten.pfeil || sammlung([]));
  }
  marke(name, punkt, klasse, text = '', titel = '', tipp) {
    this.marken[name]?.remove(); delete this.marken[name];
    if (!punkt) return;
    const el = document.createElement(tipp ? 'button' : 'div');
    el.className = 'marke ' + klasse; el.textContent = text; el.setAttribute('aria-label', titel);
    if (tipp) { el.type = 'button'; el.onclick = e => { e.stopPropagation(); tipp(); }; } else el.setAttribute('role', 'img');
    this.marken[name] = new maplibregl.Marker({ element: el, anchor: klasse.includes('fahne') ? 'bottom' : 'center' }).setLngLat(punkt).addTo(this.m);
  }
  zeigeHalte(ziel, zwischen = []) {
    this.marke('ziel', ziel, 'fahne', '', 'Ziel');
    for (let i = 0; i < 8; i++) this.marke('halt' + i, zwischen[i], 'halt', String(i + 1), 'Zwischenziel ' + (i + 1));
  }
  zeigeSperren(liste) {
    for (const n of Object.keys(this.marken)) if (n.startsWith('sperre')) this.marke(n, null);
    this.daten.sperren = liste; this.quelle('sperren', sammlung(liste.map(kreis)));
    for (const s of liste) this.marke('sperre' + s.id, s.punkt, 'gesperrt', '', 'Von dir gesperrt', () => this.ruf.beiSperre?.(s));
  }
  // ---------- Suchtreffer ----------
  // liste = [{ id, punkt, name, bild }], bild = fertiges SVG-Element
  zeigeTreffer(liste, beiTipp) {
    for (const x of this.marken.treffer || []) x.m.remove();
    this.marken.treffer = liste.map(t => {
      const el = document.createElement('button'); el.type = 'button'; el.className = 'marke treffer'; el.setAttribute('aria-label', t.name); el.append(t.bild);
      el.onclick = e => { e.stopPropagation(); beiTipp(t.id); };
      return { id: t.id, el, punkt: t.punkt, m: new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(t.punkt).addTo(this.m) };
    });
  }
  waehleTreffer(id) { for (const x of this.marken.treffer || []) { x.el.classList.toggle('an', x.id === id); x.el.setAttribute('aria-pressed', String(x.id === id)); } }
  // Schwenkt nur, wenn der Punkt nicht im freien Feld liegt
  holeInsBild(punkt, rand = 46) {
    const p = this.m.project(punkt), c = this.m.getContainer(), { oben, unten, links, rechts } = this.rand;
    if (p.x > links + rand && p.x < c.clientWidth - rechts - rand && p.y > oben + rand + 20 && p.y < c.clientHeight - unten - rand / 2) return;
    this.m.easeTo({ center: punkt, padding: this.polster(.5), duration: this.ruhig.matches ? 0 : 450 });
  }
  // Mitte und Grenzen des sichtbaren, freien Feldes. ausschnitt = [süd, west, nord, ost]
  feld() {
    const c = this.m.getContainer(), { oben, unten, links, rechts } = this.rand, w = c.clientWidth - rechts, h = Math.max(oben + 60, c.clientHeight - unten);
    const p = [[links, oben], [w, oben], [links, h], [w, h]].map(x => this.m.unproject(x)), m = this.m.unproject([(links + w) / 2, (oben + h) / 2]);
    const lon = p.map(x => x.lng), lat = p.map(x => x.lat);
    return { mitte: [m.lng, m.lat], ausschnitt: [Math.min(...lat), Math.min(...lon), Math.max(...lat), Math.max(...lon)], zoom: this.m.getZoom() };
  }

  // ---------- Verkehrsmeldungen ----------
  zeigeVerkehr(meldungen) {
    this.meldungen = meldungen.filter(m => m.punkt);
    this.daten.verkehr = this.meldungen.flatMap((m, nr) => [...(m.linien || []).map(l => ({ ...linie(l), properties: { nr, art: m.art } })), { type: 'Feature', properties: { nr, art: m.art }, geometry: { type: 'Point', coordinates: m.punkt } }]);
    this.quelle('verkehr', sammlung(this.daten.verkehr));
  }

  // ---------- Fahrtvorbereitung ----------
  // Eigene Quelle und Ebenen, die es nur gibt, solange die Ansicht offen ist. punkte = [{ id, punkt, stufe }]
  zeigeVorbereitung(punkte, beiTipp) {
    this.raeumeVorbereitung(); this.daten.vorb = punkte; this.beiVorb = beiTipp;
    if (!this.bereit) return;
    const farbe = (a, f, b, c) => ['match', ['get', 'stufe'], 'bestaetigt', a, 'fest', f, 'begrenzt', b, c];
    this.m.addSource('vorb', { type: 'geojson', data: sammlung(punkte.map(p => ({ type: 'Feature', properties: { id: p.id, stufe: p.stufe }, geometry: { type: 'Point', coordinates: p.punkt } }))) });
    this.m.addLayer({ id: 'vorb', type: 'circle', source: 'vorb', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 4, 14, 10], 'circle-color': farbe('#1560ac', '#8fc1f0', GELB, '#ffffff'), 'circle-stroke-color': farbe('#ffffff', '#1560ac', SCHWARZ, '#1560ac'), 'circle-stroke-width': 2.5 } });
    this.m.addLayer({ id: 'vorb-an', type: 'circle', source: 'vorb', filter: ['==', ['get', 'id'], ''], paint: { 'circle-radius': 17, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': this.nacht ? '#fff' : SCHWARZ, 'circle-stroke-width': 3 } });
  }
  waehleVorbereitung(id) { if (this.m.getLayer('vorb-an')) this.m.setFilter('vorb-an', ['==', ['get', 'id'], id ?? '']); }
  raeumeVorbereitung() {
    this.daten.vorb = null; this.beiVorb = null;
    for (const l of ['vorb-an', 'vorb']) if (this.m.getLayer(l)) this.m.removeLayer(l);
    if (this.m.getSource('vorb')) this.m.removeSource('vorb');
  }

  zeigeParkplatz(punkt) { this.marke('parkplatz', punkt, 'parken', 'P', 'Dein geparktes Auto', () => this.ruf.beiParkplatz?.()); }
  zeigeLuftlinie(a, b) { this.daten.luft = a && b ? [a, b] : null; this.quelle('luft', linie(this.daten.luft)); }
  zeigeReichweite(ziele) {
    for (const n of Object.keys(this.marken)) if (n.startsWith('weit')) this.marke(n, null);
    this.daten.ziele = ziele.map(z => linie(z.punkte)); this.quelle('ziele', sammlung(this.daten.ziele));
    ziele.forEach((z, i) => this.marke('weit' + i, z.punkt, 'weit', `${Math.round(z.meter / 1000)} km`, `Bis hier reicht es: ${Math.round(z.meter / 1000)} km`));
  }

  // ---------- Fahrzeug ----------
  symbol(wahl) { maleSymbol(this.autoEl, wahl); }
  // Standort außerhalb einer Fahrt
  zeigeOrt(punkt, genau, kurs = null) {
    if (this.lage) return;
    if (kurs != null) this.auto.setRotation(kurs);
    this.auto.setLngLat(punkt).addTo(this.m);
    this.daten.genau = genau > 25 ? { punkt, radius: Math.min(genau, 3000) } : null;
    this.quelle('genau', this.daten.genau ? kreis(this.daten.genau) : sammlung([]));
  }

  // ---------- Kamera ----------
  setzeRand(r) { this.rand = r; }
  polster(tief = .5) { // tief: wo im freien Feld das Auto steht (0 oben, 1 unten)
    const { oben, unten, links, rechts } = this.rand, h = this.m.getContainer().clientHeight;
    const y = oben + (h - oben - unten) * tief, versatz = 2 * y - h;
    return { top: Math.max(0, versatz), bottom: Math.max(0, -versatz), left: links, right: rechts };
  }
  fliege(ziel) { this.m.easeTo({ duration: this.ruhig.matches ? 0 : 650, padding: this.polster(.5), pitch: 0, bearing: 0, ...ziel }); }
  uebersicht(punkte) {
    if (!punkte.length) return;
    const g = punkte.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds(punkte[0], punkte[0])), { oben, unten, links, rechts } = this.rand;
    const c = this.m.getContainer(), eng = (a, b, voll) => Math.min(1, Math.max(0, voll - 90) / Math.max(1, a + b)); // nie mehr Rand als Platz
    const h = eng(oben, unten, c.clientHeight), w = eng(links, rechts, c.clientWidth);
    this.m.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    this.m.fitBounds(g, { padding: { top: oben * h + 34, bottom: unten * h + 44, left: links * w + 30, right: rechts * w + 30 }, bearing: 0, pitch: 0, maxZoom: 16, duration: this.ruhig.matches ? 0 : 700 });
  }
  gezogen() {
    if (this.lage) { this.folgt = false; clearTimeout(this.wieder); this.wieder = setTimeout(() => this.folge(), 9000); }
    this.ruf.beiZiehen?.();
  }
  folge() { clearTimeout(this.wieder); if (!this.lage) return; this.folgt = true; this.kam = null; this.ruf.beiZiehen?.(); this.starte(); }
  nordenOben() { this.m.easeTo({ bearing: 0, pitch: 0, duration: this.ruhig.matches ? 0 : 400 }); }

  // Neue Lage während der Fahrt. Zwischen zwei Messungen läuft das Auto mit seinem Tempo auf der Strecke weiter.
  // lage: { strecke|null, meter, punkt, kurs, tempo (m/s, schon mit Zeitraffer), zoom }
  fahre(lage) {
    const erste = !this.lage, jetzt = performance.now();
    this.lage = { ...lage, seit: jetzt };
    if (erste) { this.folgt = true; this.auto.setLngLat(lage.punkt).addTo(this.m); this.daten.genau = null; this.quelle('genau', sammlung([])); }
    if (!this.zeigt || this.zeigt.strecke !== lage.strecke || Math.abs((this.zeigt.meter ?? 0) - lage.meter) > 120) this.zeigt = { strecke: lage.strecke, meter: lage.meter, punkt: this.zeigt && !lage.strecke ? this.zeigt.punkt : lage.punkt, kurs: this.zeigt?.kurs ?? lage.kurs };
    this.starte();
  }
  halt() { // Fahrt vorbei
    cancelAnimationFrame(this.bild); this.bild = null; clearTimeout(this.wieder);
    const p = this.zeigt; this.lage = this.zeigt = this.kam = null; this.folgt = false; this.zeigeManoever(null, null);
    if (p) this.zeigeOrt(p.punkt, 5, p.kurs);
  }
  starte() { if (this.bild == null && this.lage) { this.uhr = performance.now(); this.bild = requestAnimationFrame(t => this.takt(t)); } }

  takt(t) {
    this.bild = null;
    const l = this.lage, z = this.zeigt; if (!l) return;
    const dt = Math.min(.2, Math.max(.001, (t - this.uhr) / 1000)); this.uhr = t;
    const sanft = this.ruhig.matches ? () => 1 : tau => 1 - Math.exp(-dt / tau);
    const alter = Math.min(1.6, (performance.now() - l.seit) / 1000), voraus = this.ruhig.matches ? 0 : (l.tempo || 0) * alter;
    let kursZiel = l.kurs, unruhig = 0;
    if (l.strecke) {
      const soll = Math.min(l.strecke.laenge, l.meter + voraus), vorher = z.meter;
      z.meter += (l.tempo || 0) * dt * (this.ruhig.matches ? 0 : 1); z.meter += (soll - z.meter) * sanft(.45);
      z.meter = Math.min(l.strecke.laenge, z.meter < vorher && soll > vorher - 15 ? vorher : z.meter); // nicht rückwärts zittern
      z.punkt = punktBei(l.strecke, z.meter);
      if (l.strecke.laenge > 5) kursZiel = kursVon(punktBei(l.strecke, Math.max(0, Math.min(z.meter - 3, l.strecke.laenge - 9))), punktBei(l.strecke, Math.min(l.strecke.laenge, z.meter + 7)));
      unruhig = Math.abs(soll - z.meter);
    } else {
      const rad = (l.kurs ?? 0) * Math.PI / 180, soll = [l.punkt[0] + Math.sin(rad) * voraus / (111320 * Math.cos(l.punkt[1] * Math.PI / 180)), l.punkt[1] + Math.cos(rad) * voraus / 111320];
      const s = sanft(.35); z.punkt = [z.punkt[0] + (soll[0] - z.punkt[0]) * s, z.punkt[1] + (soll[1] - z.punkt[1]) * s];
      unruhig = abstand(z.punkt, soll);
    }
    const dreh = (von, nach, s) => (von + ((nach - von + 540) % 360 - 180) * s + 360) % 360;
    z.kurs = dreh(z.kurs ?? kursZiel ?? 0, kursZiel ?? z.kurs ?? 0, sanft(.22));
    this.auto.setLngLat(z.punkt).setRotation(z.kurs);
    if (l.strecke) this.gefahren(z.meter);

    if (this.folgt) {
      const nord = this.ausrichtung === 'norden';
      const soll = { dreh: nord ? 0 : z.kurs, zoom: l.zoom - (nord ? .5 : 0), kipp: nord ? 0 : 48 };
      const ort = this.m.getCenter();
      const k = this.kam ??= { dreh: this.m.getBearing(), zoom: this.m.getZoom(), kipp: this.m.getPitch(), ort: [ort.lng, ort.lat], weg: 1 };
      k.weg *= 1 - sanft(.3); if (k.weg < .004) k.weg = 0; // vom alten Bildausschnitt zum Auto gleiten
      k.dreh = dreh(k.dreh, soll.dreh, sanft(.55)); k.zoom += (soll.zoom - k.zoom) * sanft(.9); k.kipp += (soll.kipp - k.kipp) * sanft(.6);
      this.m.jumpTo({ center: [z.punkt[0] + (k.ort[0] - z.punkt[0]) * k.weg, z.punkt[1] + (k.ort[1] - z.punkt[1]) * k.weg], bearing: k.dreh, zoom: k.zoom, pitch: k.kipp, padding: this.polster(nord ? .5 : .74) });
      unruhig += k.weg * 100 + Math.abs(soll.zoom - k.zoom) * 20 + Math.abs(soll.kipp - k.kipp) + Math.abs((soll.dreh - k.dreh + 540) % 360 - 180) * .5;
    }
    // Im Stand hört die Schleife auf, erst die nächste Messung weckt sie wieder
    const faehrt = (l.tempo || 0) > .3 && alter < 1.6;
    if ((faehrt || unruhig > .4) && !this.ruhig.matches) this.bild = requestAnimationFrame(x => this.takt(x));
  }

  // ---------- Auskunft ----------
  strassenObjekte() { try { return this.m.querySourceFeatures('openmaptiles', { sourceLayer: 'transportation_name' }); } catch { return []; } }
  tipp(e) {
    if (e.originalEvent?.target?.closest?.('.marke')) return;
    const p = e.point, kasten = [[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]];
    if (this.bereit && this.m.getLayer('andere')) {
      const bei = l => this.m.getLayer(l) && this.m.queryRenderedFeatures(kasten, { layers: [l] })[0]?.properties;
      const v = bei('vorb'); if (v) return this.beiVorb?.(v.id);
      const f = bei('andere'); if (f) return this.ruf.beiRoute?.(f.nr);
      const n = bei('verkehr') ?? bei('verkehr-linie'); if (n) return this.ruf.beiMeldung?.(this.meldungen[n.nr]);
    }
    this.ruf.beiTipp?.(e.lngLat.toArray());
  }
}
