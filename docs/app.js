// Oberfläche der 45er Navi: verbindet Karte, Routen, GPS, Ansagen, Reichweite und Speicher.
import { suche, berechne, ordne, KONTAKT } from './dienste.js';
import { abstand, nachpruefen, sperreAufRest } from './strecke.js';
import { GRENZEN } from './pruefung.js';
import { sprich, stumm, entsperren } from './ansagen.js';
import { FAHRZEUGE } from './fahrzeuge.js';
import { prognose, bedarfAbschnitt, lerne, persoenlicheReichweite, temperaturAnfrage, leseTemperatur, reichweitenZiele } from './reichweite.js';
import { speicher, bleibeErhalten, speichereDatei } from './speicher.js';
import { Karte } from './karte.js';
import { FARBEN, maleSymbol } from './fahrzeugsymbol.js';
import { Fahrt, Probefahrer, vorschau, stelleVoraus, mussWenden, sperreVoraus, findeStrassenname, hinterManoever, kameraZoom, istNacht, standNachUmweg, alsKm, alsWeg, alsDauer, alsUhr, alsSpanne } from './fahrt.js';
import { $, baue, bild, oeffne, schliesse, richteBlaetterEin, ziehbar, feder, auswahl, zaehler, pfeil } from './oberflaeche.js';

const AUTO = FAHRZEUGE[0];
const GRUND = { haeufigkeit: 'normal', reichweiteVoll: AUTO.reichweiteVoll, reserveKm: 10, heizung: false, temperaturAuto: true, temperatur: null, symbol: 'auto', farbe: 'grau', licht: 'auto', ausrichtung: 'fahrt', tempowarnung: false };
const leseEinstellungen = () => ({ ...GRUND, ...speicher.lies('einstellungen', {}) });
let e = leseEinstellungen();
const merkeE = neu => { Object.assign(e, neu); speicher.setze('einstellungen', e); };

const z = { // Zustand der App
  ort: null, genau: null, ortZeit: 0,           // eigener Standort
  zweck: 'ziel',                                // wofür gerade gesucht wird
  start: null, ziel: null, zwischen: [],        // start null = mein Standort
  routen: [], wahl: 0, auftrag: 0, stopp: null, selbst: false,
  punkt: null, fahrt: null, wetter: null, ende: null,
  vmax: speicher.lies('vmax', AUTO.vmax), ton: speicher.lies('ton', true), faktor: speicher.lies('faktor', 1),
};
const offline = () => navigator.onLine === false;

// ---------- Karte ----------
const mitteAlt = speicher.lies('ausschnitt', null);
const nachtJetzt = () => e.licht === 'nacht' || (e.licht === 'auto' && (matchMedia('(prefers-color-scheme: dark)').matches || istNacht(z.ort ?? mitteAlt?.punkt ?? [7.45, 51.51])));
const karte = new Karte($('karte'), {
  nacht: nachtJetzt(), ausrichtung: e.ausrichtung, ...(mitteAlt?.punkt ? { mitte: mitteAlt.punkt, zoom: 13 } : {}),
  beiTipp: p => { if (!z.fahrt && ['start', 'punkt'].includes(ansicht()) && !tafel.offen) zeigePunkt(p); },
  beiZiehen: () => { document.body.toggleAttribute('data-folgt', karte.folgt); },
  beiRoute: nr => { if (ansicht() === 'route') waehleRoute(nr); },
  beiSperre: s => { if (!z.fahrt) frage('Sperre aufheben?', s.notiz || 'Diese Stelle hast du gesperrt. Routen fahren darum herum.', 'Sperre aufheben', () => { speicher.sperren.entferne(s.id); zeigeSperren(); if (z.ziel) plane(); }); },
  beiParkplatz: () => { if (!z.fahrt) zeigeParken(); },
  beiDrehung: g => $('kompass').style.setProperty('--dreh', `${-g}deg`),
});
karte.symbol({ art: e.symbol, farbe: e.farbe });
if (location.hostname === 'localhost') window.navi = { karte, z }; // nur zum Prüfen am PC

function setzeLicht() {
  const nacht = nachtJetzt(); document.documentElement.dataset.licht = nacht ? 'nacht' : 'tag';
  document.querySelector('meta[name="theme-color"]').content = nacht ? '#14171a' : '#eceeef';
  karte.setzeLicht(nacht);
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', setzeLicht);
setInterval(setzeLicht, 60000);

// ---------- Ansichten und Platz auf der Karte ----------
const ansicht = () => document.body.dataset.ansicht;
function wechsle(a) { document.body.dataset.ansicht = a; if (a !== 'start') tafel.klein(true); miss(); }
const quer = matchMedia('(orientation: landscape) and (max-height: 560px), (min-width: 760px)');

function miss() { // wie viel Karte die Tafeln frei lassen
  const H = innerHeight, w = document.documentElement.style, r = id => $(id).getBoundingClientRect(), a = ansicht();
  let oben = a === 'fahrt' && !quer.matches ? r('schild').bottom : r('akku').bottom, unten = 0, links = 0;
  if (a === 'fahrt') { oben = quer.matches ? 0 : oben; if (quer.matches) links = r('schild').right; else unten = H - r('fahrleiste').top; }
  else if (quer.matches) links = r('tafel').right;
  else unten = a === 'start' ? tafel.hoehe() : r('tafel').height;
  w.setProperty('--unten', unten + 'px'); w.setProperty('--links', (a === 'fahrt' ? 0 : links) + 'px'); w.setProperty('--oben', oben + 'px');
  karte.setzeRand({ oben, unten, links, rechts: 0 });
}
const waechter = new ResizeObserver(() => miss()); for (const id of ['tafel', 'schild', 'fahrleiste', 'startkopf']) waechter.observe($(id));
addEventListener('resize', () => { tafel.klein(true); miss(); });

// Tafel im Start: zwei Höhen, am Griff ziehbar
const tafel = (() => {
  const voll = () => $('tafel').offsetHeight, kopf = () => $('startkopf').offsetHeight + 22;
  const f = feder(y => document.documentElement.style.setProperty('--y', y + 'px'));
  const t = {
    offen: false,
    hoehe: () => kopf(),
    klein(sofort) { t.offen = false; delete document.body.dataset.offen; const y = voll() - kopf(); sofort ? f.springe(y) : f.zu(y); $('liste').scrollTop = 0; miss(); },
    gross(v) { t.offen = true; document.body.dataset.offen = ''; f.zu(0, v); },
    anpassen() { if (ansicht() === 'start' && !t.offen) f.springe(voll() - kopf()); },
  };
  ziehbar($('griff'), { start: () => { f.halt(); return f.wert; }, zieh: y => f.springe(y < 0 ? y * .3 : y),
    ende: (y, v) => (y + v * .18 < (voll() - kopf()) / 2 ? t.gross(v) : (schliesseSuche(), t.klein(), f.zu(voll() - kopf(), v))) });
  $('griff').firstElementChild.onclick = () => { if (t.offen) { schliesseSuche(); t.klein(); } else t.gross(); };
  new ResizeObserver(() => t.anpassen()).observe($('startkopf'));
  return t;
})();

let meldeUhr;
function melde(text, knopf, tun) {
  clearTimeout(meldeUhr); $('meldung').hidden = !text; $('meldung').replaceChildren(text || '');
  if (knopf) $('meldung').append(' ', baue('button', { onclick: () => { melde(''); tun(); }, style: 'text-decoration:underline;font-weight:700;min-height:32px;padding:0 6px' }, knopf));
  if (text) meldeUhr = setTimeout(() => { $('meldung').hidden = true; }, 6000);
}
function frage(titel, text, ja, tun, nein = 'Abbrechen') {
  $('h-frage').textContent = titel; $('fragetext').textContent = text; $('frageja').textContent = ja; $('fragenein').textContent = nein;
  $('frageja').onclick = () => { schliesse('b-frage'); tun(); }; $('fragenein').onclick = () => schliesse('b-frage');
  oeffne('b-frage');
}

// ---------- Standort ----------
// iPhone und Desktop liefern den Zeitstempel in ms; liegt er weit daneben, gilt unsere Uhr
const messung = p => ({ punkt: [p.coords.longitude, p.coords.latitude], genau: p.coords.accuracy, tempo: p.coords.speed, kurs: p.coords.heading, zeit: Math.abs(p.timestamp - Date.now()) < 60000 ? p.timestamp : Date.now() });
const ortung = {
  nr: null, fehler: null, warten: [],
  an() {
    if (this.nr != null) return;
    if (!navigator.geolocation) { this.fehler = 'fehlt'; return; }
    this.nr = navigator.geolocation.watchPosition(p => this.neu(messung(p)), f => this.nein(f), { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 });
  },
  aus() { if (this.nr != null) navigator.geolocation.clearWatch(this.nr); this.nr = null; },
  neu(m) {
    this.fehler = null; z.ort = m.punkt; z.genau = m.genau; z.ortZeit = Date.now();
    for (const w of this.warten.splice(0)) w.ok(m.punkt);
    if (z.fahrt) { if (!z.fahrt.probe) neueMessung(m); return; }
    karte.zeigeOrt(m.punkt, m.genau, m.tempo > 2 && m.kurs >= 0 ? m.kurs : null);
    if (!this.gezeigt) { this.gezeigt = true; speicher.setze('ausschnitt', { punkt: m.punkt }); setzeLicht(); if (ansicht() === 'start') karte.fliege({ center: m.punkt, zoom: 14.5 }); }
    if (m.genau < 30) this.aus(); // Im Stand reicht eine gute Messung, das schont den Akku
  },
  nein(f) {
    this.fehler = f.code === 1 ? 'verboten' : 'kein-signal';
    if (f.code === 1) this.aus();
    for (const w of this.warten.splice(0)) w.nein(new Error(this.text()));
    if (z.fahrt) zeigeFahrt();
  },
  text() { return this.fehler === 'verboten' ? 'Dein Standort ist gesperrt. Erlaube ihn in den iPhone-Einstellungen unter Datenschutz, Ortungsdienste. Oder wähle einen Start.' : 'Dein Standort ist gerade nicht zu finden. Versuch es draußen oder wähle einen Start.'; },
  hole() { // aktueller Ort, höchstens 30 s alt
    if (z.ort && Date.now() - z.ortZeit < 30000) return Promise.resolve(z.ort);
    return new Promise((ok, nein) => {
      if (!navigator.geolocation) return nein(new Error(this.text()));
      const w = { ok, nein }; this.warten.push(w); this.aus(); this.an();
      setTimeout(() => { const i = this.warten.indexOf(w); if (i >= 0) { this.warten.splice(i, 1); nein(new Error(this.text())); } }, 15500);
    });
  },
};
$('mitte').onclick = async () => { try { karte.fliege({ center: await ortung.hole(), zoom: 15.5 }); } catch (f) { melde(f.message); } };
$('kompass').onclick = () => {
  if (!z.fahrt) return karte.nordenOben();
  const neu = karte.ausrichtung === 'fahrt' ? 'norden' : 'fahrt'; merkeE({ ausrichtung: neu }); karte.ausrichtung = neu; karte.folge();
};

// ---------- Start: Suche, Schnellziele, Liste ----------
const ZWECK = { ziel: 'Wohin?', start: 'Von wo?', zwischen: 'Wo anhalten?', zuhause: 'Wo ist Zuhause?', schule: 'Wo ist die Schule?' };
let suchUhr, suchStopp;
function beginneSuche(zweck) {
  z.zweck = zweck; $('suche').placeholder = ZWECK[zweck]; $('suche').value = '';
  wechsle('start'); $('suchezu').hidden = false; tafel.gross(); $('suche').focus({ preventScroll: true }); zeigeListe();
}
function schliesseSuche() {
  clearTimeout(suchUhr); suchStopp?.abort(); $('suche').value = ''; $('suche').blur(); $('suchezu').hidden = true;
  const vorher = z.zweck; z.zweck = 'ziel'; $('suche').placeholder = ZWECK.ziel; zeigeStart();
  if ((vorher === 'start' || vorher === 'zwischen') && z.ziel) wechsle('route');
}
$('suche').addEventListener('focus', () => { $('suchezu').hidden = false; tafel.gross(); zeigeListe(); });
$('suchezu').onclick = () => { schliesseSuche(); if (ansicht() === 'start') tafel.klein(); };
$('suche').addEventListener('input', () => {
  clearTimeout(suchUhr); suchStopp?.abort(); const t = $('suche').value.trim();
  zeigeListe(t); if (t.length >= 3 && !offline()) suchUhr = setTimeout(() => sucheOrte(t), 350);
});
$('suchform').addEventListener('submit', k => { k.preventDefault(); $('liste').querySelector('.eintrag')?.click(); });
async function sucheOrte(text) {
  const stopp = suchStopp = new AbortController();
  try { const liste = await suche(text, z.start?.punkt ?? z.ort, stopp.signal); if (!stopp.signal.aborted) zeigeListe(text, liste); }
  catch { if (!stopp.signal.aborted) zeigeListe(text, [], 'Die Adresssuche antwortet gerade nicht. Versuch es gleich noch einmal.'); }
}
const alsZiel = t => ({ name: t.stadt && !t.name.includes(t.stadt) ? `${t.name}, ${t.stadt}` : t.name, ort: t.ort, punkt: t.punkt });
const eintrag = (symbol, ziel, tun = () => nimm(ziel)) => baue('button.eintrag', { onclick: tun }, bild(symbol), baue('span', {}, baue('b', {}, ziel.name), ziel.ort && baue('small', {}, ziel.ort)));

function zeigeListe(text = $('suche').value.trim(), treffer = null, hinweis = '') {
  const { ziele } = speicher, l = [], klein = text.toLowerCase();
  const passt = x => !klein || `${x.name} ${x.ort ?? ''}`.toLowerCase().includes(klein);
  const gruppe = (titel, symbol, liste, weg) => {
    const da = liste.filter(passt); if (!da.length) return;
    l.push(baue('h3', {}, titel), ...da.map(x => weg ? baue('div.zeilepaar', {}, eintrag(symbol, x), baue('button.knopf.zu', { onclick: () => { weg(x); zeigeListe(); }, 'aria-label': `${x.name} entfernen` }, bild('zu'))) : eintrag(symbol, x)));
  };
  if (z.zweck === 'start') l.push(eintrag('mitte', { name: 'Mein Standort' }, () => nimm(null)));
  if (treffer) l.push(baue('h3', {}, treffer.length ? 'Gefunden' : hinweis || 'Nichts gefunden. Versuch es mit Straße und Ort.'), ...treffer.map(t => eintrag('ort', { name: t.name, ort: t.ort }, () => nimm(alsZiel(t)))));
  else if (klein.length >= 3) l.push(baue('h3', {}, offline() ? 'Offline: nur gemerkte Ziele' : 'Wird gesucht …'));
  if (klein) gruppe('Zuhause und Schule', 'haus', [ziele.zuhause(), ziele.schule()].filter(Boolean));
  gruppe('Favoriten', 'stern', ziele.favoriten(), x => ziele.entferneFavorit(x.punkt));
  gruppe('Letzte Ziele', 'uhr', ziele.letzte(), x => ziele.vergiss(x.punkt));
  if (!l.length) l.push(baue('p.klein', { style: 'padding:18px 0' }, 'Hier stehen später deine letzten Ziele. Du kannst auch auf die Karte tippen, um ein Ziel zu wählen.'));
  $('liste').replaceChildren(...l);
}
function nimm(ziel) {
  const zweck = z.zweck;
  if (zweck === 'zuhause') { speicher.ziele.setzeZuhause({ ...ziel, name: 'Zuhause', ort: ziel.name }); schliesseSuche(); tafel.klein(); return melde('Zuhause ist gemerkt.'); }
  if (zweck === 'schule') { speicher.ziele.setzeSchule({ ...ziel, name: 'Schule', ort: ziel.name }); schliesseSuche(); tafel.klein(); return melde('Die Schule ist gemerkt.'); }
  if (zweck === 'start') z.start = ziel; else if (zweck === 'zwischen') z.zwischen.push(ziel); else { z.ziel = ziel; z.zwischen = []; z.start = null; }
  schliesseSuche(); plane();
}
function zeigeStart() {
  const { ziele } = speicher, zu = ziele.zuhause(), sch = ziele.schule(), park = speicher.parkplatz.lies(), rueck = speicher.lies('rueckziel', null);
  const k = (symbol, text, tun, leer) => baue('button' + (leer ? '.leer' : ''), { onclick: tun }, bild(symbol), baue('span', {}, text));
  const l = [k('haus', zu ? 'Zuhause' : 'Zuhause …', () => (zu ? nimm(zu) : beginneSuche('zuhause')), !zu), k('schule', sch ? 'Schule' : 'Schule …', () => (sch ? nimm(sch) : beginneSuche('schule')), !sch)];
  if (rueck && Date.now() - rueck.zeit < 24 * 3600e3) l.push(k('zurueck', 'Rückfahrt', () => nimm(rueck)));
  l.push(k('ort', park ? 'Mein Auto' : 'Parkplatz', () => (park ? zeigeParken() : parkeHier()), !park));
  for (const f of ziele.favoriten().slice(-(5 - l.length)).reverse()) l.push(k('stern', f.name, () => nimm(f)));
  $('schnell').replaceChildren(...l); zeigeListe();
  $('offline').hidden = !offline(); zeigeAkkuknopf(); karte.zeigeParkplatz(park?.punkt);
}

// ---------- Punkt auf der Karte ----------
function zeigePunkt(p) {
  z.punkt = { name: 'Punkt auf der Karte', punkt: p };
  const strasse = [0, 45, 90, 135].map(w => findeStrassenname(karte.strassenObjekte(), p, w)).find(Boolean);
  if (strasse) z.punkt.name = strasse;
  $('punktname').textContent = z.punkt.name; $('punktort').textContent = z.ort ? `${alsWeg(abstand(z.ort, p))} Luftlinie von dir` : 'Ausgewählter Punkt';
  $('punkt-fehler').href = `https://www.openstreetmap.org/note/new#map=18/${p[1].toFixed(5)}/${p[0].toFixed(5)}`;
  karte.marke('ziel', p, 'fahne', '', 'Ausgewählter Punkt'); wechsle('punkt');
}
$('punkt-hin').onclick = () => { z.zweck = 'ziel'; nimm(z.punkt); };
$('punkt-sperre').onclick = () => { speicher.sperren.neu({ punkt: z.punkt.punkt, radius: 30, notiz: z.punkt.name }); zeigeSperren(); zurueckZumStart(); melde('Gesperrt. Routen fahren jetzt darum herum.'); };
$('punkt-stern').onclick = () => { $('merkname').value = z.punkt.name === 'Punkt auf der Karte' ? '' : z.punkt.name; $('merkname').placeholder = 'Name, zum Beispiel Sporthalle'; oeffne('b-merken'); };
const merkePunkt = tun => () => { tun($('merkname').value.trim() || z.punkt.name); schliesse('b-merken'); zurueckZumStart(); melde('Ort gemerkt.'); };
$('merkfavorit').onclick = merkePunkt(name => speicher.ziele.neuerFavorit({ ...z.punkt, name }));
$('merkzuhause').onclick = merkePunkt(name => speicher.ziele.setzeZuhause({ ...z.punkt, name: 'Zuhause', ort: name }));
$('merkschule').onclick = merkePunkt(name => speicher.ziele.setzeSchule({ ...z.punkt, name: 'Schule', ort: name }));
function zeigeSperren() { karte.zeigeSperren(speicher.sperren.liste()); }

function zurueckZumStart() {
  z.stopp?.abort(); z.weite?.abort(); z.auftrag++; Object.assign(z, { ziel: null, start: null, zwischen: [], routen: [], wahl: 0, punkt: null });
  karte.zeigeRouten([]); karte.zeigeHalte(null); karte.zeigeReichweite([]); karte.zeigeLuftlinie(null); wechsle('start'); zeigeStart(); tafel.klein(true);
}
for (const b of document.querySelectorAll('[data-zu]')) b.onclick = zurueckZumStart;

// ---------- Akku ----------
const lagewerte = () => ({ fahrzeug: AUTO, reichweiteVoll: e.reichweiteVoll, reserveKm: Math.min(e.reserveKm, e.reichweiteVoll), temperatur: temperatur(), heizung: e.heizung, historie: speicher.akku.historie() });
const temperatur = () => (e.temperaturAuto ? z.wetter?.grad ?? null : e.temperatur);
const leereStrecke = { laenge: 0, punkte: [], meter: [], hinweise: [] };
function jetztReichweite(stand) { // Kilometer, die man beim aktuellen Wetter noch fahren kann
  try { return prognose({ strecke: leereStrecke, stand, ...lagewerte() }).heute.jetztKm; } catch { return null; }
}
const standText = s => s.prozent != null ? `${Math.round(s.prozent)} %` : `${Math.round(s.km)} km`;
function zeigeAkkuknopf() {
  const s = speicher.akku.stand(), t = $('akku-text'), w = $('akku').style;
  if (!s) { t.replaceChildren('Akkustand eingeben'); w.setProperty('--voll', '0%'); return; }
  const km = jetztReichweite(s), h = (Date.now() - s.zeit) / 3600e3;
  w.setProperty('--voll', Math.min(100, s.prozent ?? s.km / e.reichweiteVoll * 100) + '%');
  w.setProperty('--farbe', km <= e.reserveKm ? 'var(--schlecht)' : 'currentColor');
  t.replaceChildren(`${standText(s)}${s.prozent != null ? `, etwa ${Math.round(km)} km` : ' laut Auto'}`, baue('small', {}, h > 12 ? 'Stand ist alt, bitte prüfen' : s.geschaetzt ? 'nach der Fahrt geschätzt' : `Stand ${alsUhr(s.zeit)} Uhr`));
}
async function holeWetter(punkt) {
  if (!e.temperaturAuto || offline() || !punkt || (z.wetter && Date.now() - z.wetter.zeit < 30 * 60e3)) return;
  try {
    const a = await fetch(temperaturAnfrage(punkt), { signal: AbortSignal.timeout(6000) }), grad = leseTemperatur(await a.json());
    if (grad != null) z.wetter = { grad, zeit: Date.now() };
  } catch { /* ohne Temperatur wird mit mehr Spielraum gerechnet */ }
}
const eingabe = { art: 'prozent', wert: 80 };
function zeigeAkku() {
  const s = speicher.akku.stand(); eingabe.art = s?.km != null ? 'km' : 'prozent'; eingabe.wert = Math.round(s?.prozent ?? s?.km ?? 80);
  $('heizung').checked = e.heizung; $('tempauto').checked = e.temperaturAuto; zeigeAkkuwerte(); oeffne('b-akku');
  holeWetter(z.ort).then(zeigeAkkuwerte);
}
function zeigeAkkuwerte() {
  const { art } = eingabe, max = art === 'prozent' ? 100 : 100; eingabe.wert = Math.min(max, eingabe.wert);
  auswahl('akkuart', art, w => { const km = eingabe.wert; eingabe.wert = w === 'km' ? Math.round(km / 100 * e.reichweiteVoll) : Math.min(100, Math.round(km / e.reichweiteVoll * 100)); eingabe.art = w; zeigeAkkuwerte(); });
  $('akkuregler').max = max; $('akkuregler').value = eingabe.wert; $('akkuwert').replaceChildren(String(eingabe.wert), baue('small', {}, art === 'prozent' ? ' %' : ' km'));
  const km = jetztReichweite({ [art]: eingabe.wert });
  $('akkufolge').textContent = km == null ? '' : `Damit kommst du geschätzt noch ${Math.round(km)} km weit. ${km > e.reserveKm ? `Davon bleiben ${e.reserveKm} km als Reserve.` : 'Das ist schon die Reserve. Lade bald.'}${art === 'km' ? ' Prozent sind genauer.' : ''}`;
  const g = persoenlicheReichweite(speicher.akku.historie(), e.reichweiteVoll);
  $('gelerntReichweite').textContent = g.fahrten ? `Aus ${g.fahrten} Fahrt${g.fahrten > 1 ? 'en' : ''} gelernt: ${Math.round(g.km)} km` : 'Opel gibt 75 km an';
  zaehler('s-voll', { wert: e.reichweiteVoll, min: 30, max: 120, name: 'Volle Reichweite', text: w => `${w} km`, beiWahl: w => { merkeE({ reichweiteVoll: w }); zeigeAkkuwerte(); } });
  zaehler('s-reserve', { wert: e.reserveKm, min: 0, max: 30, name: 'Reserve', text: w => `${w} km`, beiWahl: w => { merkeE({ reserveKm: w }); zeigeAkkuwerte(); } });
  $('tempquelle').replaceChildren('Außentemperatur', baue('small', {}, e.temperaturAuto ? (z.wetter ? 'Von Open-Meteo' : 'Noch nicht abgerufen') : 'Selbst eingestellt'));
  zaehler('s-temperatur', { wert: temperatur(), min: -20, max: 40, name: 'Temperatur', gesperrt: e.temperaturAuto, text: w => (w == null ? '–' : `${Math.round(w)} °C`), beiWahl: w => { merkeE({ temperatur: w }); zeigeAkkuwerte(); } });
}
const drehe = (feld, d) => { feld.value = Number(feld.value) + d; feld.dispatchEvent(new Event('input')); };
for (const b of $('b-akku').querySelectorAll('[data-schritt]')) b.onclick = () => drehe($('akkuregler'), Number(b.dataset.schritt));
$('akkuregler').oninput = () => { eingabe.wert = Number($('akkuregler').value); zeigeAkkuwerte(); };
$('heizung').onchange = () => { merkeE({ heizung: $('heizung').checked }); zeigeAkkuwerte(); };
$('tempauto').onchange = () => { merkeE({ temperaturAuto: $('tempauto').checked }); zeigeAkkuwerte(); holeWetter(z.ort).then(zeigeAkkuwerte); };
const merkeAkku = () => { speicher.akku.setzeStand({ [eingabe.art]: eingabe.wert }); zeigeAkkuknopf(); };
$('akkufertig').onclick = () => { merkeAkku(); schliesse('b-akku'); };
$('b-akku').addEventListener('close', () => { zeigeAkkuknopf(); if (ansicht() === 'route') zeigeRouten(); });
$('akku').onclick = zeigeAkku;

// Reichweite auf der Karte: nur auf Knopfdruck, eine Anfrage nach der anderen
async function zeigeWeite(mitRueckfahrt) {
  merkeAkku(); schliesse('b-akku'); z.stopp?.abort(); z.weite?.abort(); z.auftrag++; z.ziel = null; karte.zeigeRouten([]); karte.zeigeHalte(null); wechsle('weite');
  const stopp = z.weite = new AbortController(), text = $('weitetext'), lauf = $('weitelauf'); let nr = 0;
  lauf.hidden = false; lauf.max = mitRueckfahrt ? 20 : 8; lauf.value = 0; text.textContent = 'Standort wird gesucht …';
  try {
    const start = await ortung.hole(); if (stopp.signal.aborted) return; await holeWetter(start);
    const a = await reichweitenZiele({ start, mitRueckfahrt, signal: stopp.signal, stand: speicher.akku.stand(), ...lagewerte(),
      route: (von, nach) => { lauf.value = nr++; text.textContent = `Weg ${nr} wird gerechnet …`; return berechne(von, nach, z.vmax, { signal: stopp.signal, gesperrt: speicher.sperren.liste() }); } });
    if (stopp.signal.aborted) return;
    lauf.hidden = true; text.textContent = a.ziele.length ? `${mitRueckfahrt ? 'Hin und zurück ohne Laden' : 'Einfache Fahrt'}: ${a.ziele.length} Wege. ${a.hinweis}` : `Keine Wege gefunden. ${a.hinweis}`;
    karte.zeigeReichweite(a.ziele); miss(); if (a.ziele.length) karte.uebersicht([start, ...a.ziele.flatMap(w => w.punkte)]);
  } catch (f) { if (!stopp.signal.aborted) { lauf.hidden = true; text.textContent = f.message; } }
}
$('weit-einfach').onclick = () => zeigeWeite(false); $('weit-zurueck').onclick = () => zeigeWeite(true);

// ---------- Routen planen ----------
const ARTNAME = { schnell: 'Schnellste', kurz: 'Kürzeste', sparsam: 'Sparsamste', entspannt: 'Ruhigste' };
async function plane() {
  if (!z.ziel) return;
  z.stopp?.abort(); z.weite?.abort(); const nr = ++z.auftrag, stopp = z.stopp = new AbortController(), aktuell = () => nr === z.auftrag;
  Object.assign(z, { routen: [], wahl: 0, selbst: false }); wechsle('route'); zeigeRouten(); karte.zeigeRouten([]); karte.zeigeLuftlinie(null);
  karte.zeigeHalte(z.ziel.punkt, z.zwischen.map(p => p.punkt)); routenMeldung('Route wird berechnet …');
  try {
    if (offline()) throw new Error('Du bist offline. Für eine neue Route brauchst du Internet.');
    const von = z.start?.punkt ?? await ortung.hole(); if (!aktuell()) return;
    z.von = von; const wetter = holeWetter(von);
    const wahl = { zwischen: z.zwischen.map(p => p.punkt), gesperrt: speicher.sperren.liste(), signal: stopp.signal };
    const erste = await berechne(von, z.ziel.punkt, z.vmax, wahl); if (!aktuell()) return;
    const roh = [erste], frisch = () => roh.map(s => Object.assign(Object.create(Object.getPrototypeOf(s)), s, { besonderheiten: [...s.besonderheiten] }));
    z.routen = [erste]; await Promise.race([wetter, new Promise(r => setTimeout(r, 1200))]); if (!aktuell()) return;
    routenMeldung('Weitere Wege werden gesucht …'); zeigeRouten(); karte.zeigeRouten(z.routen); miss(); karte.uebersicht(erste.punkte);
    for (const art of ['kurz', 'sparsam', 'entspannt']) {
      try { roh.push(await berechne(von, z.ziel.punkt, z.vmax, { ...wahl, art })); }
      catch (f) { if (!aktuell() || stopp.signal.aborted) return; if (f.art !== 'verboten') break; continue; }
      if (!aktuell() || z.fahrt) return;
      const linie = z.routen[z.wahl].punkte; z.routen = ordne(frisch());
      z.wahl = z.selbst ? Math.max(0, z.routen.findIndex(s => s.punkte === linie)) : 0; // eigene Wahl bleibt, sonst gilt die schnellste
      zeigeRouten(); karte.zeigeRouten(z.routen, z.wahl);
    }
    routenMeldung(z.routen.length === 1 ? 'Es gibt hier keinen sinnvollen anderen Weg.' : ''); miss();
  } catch (f) {
    if (!aktuell() || stopp.signal.aborted) return;
    z.routen = []; zeigeRouten(); routenMeldung(f.message || 'Die Route konnte nicht berechnet werden.', true);
  }
}
function routenMeldung(text, fehler) {
  $('routenmeldung').classList.toggle('fehler', !!fehler); $('routenmeldung').replaceChildren(text || '');
  if (fehler) $('routenmeldung').append(baue('button', { onclick: plane }, 'Nochmal versuchen'), !z.start && ortung.fehler ? baue('button', { onclick: () => beginneSuche('start') }, 'Start eingeben') : '');
}
function waehleRoute(i) { if (!z.routen[i]) return; z.selbst = true; z.wahl = i; zeigeRouten(); karte.zeigeRouten(z.routen, i); }

const AMPEL = { gruen: ['ja', 'Akku reicht, die Reserve bleibt'], gelb: ['knapp', 'Akku reicht knapp, die Reserve wird gebraucht'], rot: ['nein', 'Akku reicht nicht sicher'] };
const RUECK = { gruen: ['ja', 'Rückfahrt ohne Laden möglich'], gelb: ['knapp', 'Rückfahrt ohne Laden nur knapp möglich'], rot: ['nein', 'Rückfahrt nur mit Laden'] };
function akkuFuer(s, mehr = {}) { const stand = speicher.akku.stand(); if (!stand) return null; try { return prognose({ strecke: s, stand, ...lagewerte(), ...mehr }); } catch (f) { return { fehler: f.message }; } }
function akkuband(p) {
  const voll = Math.max(p.reichweiteVoll, p.jetztKm), pr = km => Math.min(100, Math.max(0, km / voll * 100)), von = pr(p.restVon), bis = pr(p.restBis), jetzt = pr(p.jetztKm);
  const stueck = (k, a, b) => baue('i.' + k, { style: `left:${a}%;width:${Math.max(0, b - a)}%` });
  const h = p.heute, marke = jetzt > 50 ? `right:${100 - jetzt}%` : `left:max(${jetzt}%, 4.5rem)`; // nie über „Reserve“ schreiben
  return baue('div.band', { role: 'img', 'aria-label': `Jetzt etwa ${Math.round(h.jetztKm)} km, am Ziel noch ${alsSpanne(h.restVon, h.restBis)}` },
    stueck('braucht', bis, jetzt), stueck('vielleicht', von, bis), stueck('bleibt', 0, von), stueck('reserve', 0, pr(e.reserveKm)), baue('span', { style: 'left:0' }, 'Reserve'), baue('span', { style: marke }, `jetzt ${Math.round(h.jetztKm)} km`));
}
function zeigeRouten() {
  if (!z.ziel) return;
  $('zielname').textContent = z.ziel.name; $('startwahl').replaceChildren('von ', baue('u', {}, z.start?.name ?? 'Mein Standort'));
  $('halte').replaceChildren(...z.zwischen.map((h, i) => baue('li', {}, `${i + 1}. über ${h.name}`, baue('button.knopf.zu', { onclick: () => { z.zwischen.splice(i, 1); plane(); }, 'aria-label': `${h.name} entfernen` }, bild('zu')))));
  $('routenknoepfe').hidden = !z.routen.length; $('haltplus').hidden = z.zwischen.length >= 5;
  $('routen').replaceChildren(...z.routen.map((s, i) => {
    const an = i === z.wahl, p = akkuFuer(s), dauer = s.dauer * z.faktor, gut = p && !p.fehler;
    const zeile = (klasse, symbol, text, klein) => baue('li.ampel.' + klasse, {}, bild(symbol), baue('span', {}, text, klein && baue('small', {}, klein)));
    const kopf = baue('button', { onclick: () => waehleRoute(i), 'aria-pressed': String(an) }, baue('span.dauer', {}, alsDauer(dauer)), baue('span.art', {}, ARTNAME[s.art] ?? 'Route'),
      baue('span.mass', {}, `${alsKm(s.laenge)} km, Ankunft ${alsUhr(Date.now() + dauer * 1000)}`), !an && gut && baue('span.kurzampel', { title: AMPEL[p.ampel][1] }, bild(AMPEL[p.ampel][0], p.ampel), ` ${alsSpanne(p.heute.restVon, p.heute.restBis)}`));
    const r = baue('div.route' + (an ? '.an' : ''), {}, kopf); if (!an) return r;
    const l = [];
    if (!p) l.push(baue('li.ampel.grau', {}, bild('frage'), baue('button', { onclick: zeigeAkku }, 'Akkustand eingeben, dann siehst du, ob es reicht')));
    else if (p.fehler) l.push(zeile('grau', 'frage', p.fehler));
    else {
      const [sy, text] = AMPEL[p.ampel], [rs, rt] = RUECK[p.rueckfahrt.ampel];
      l.push(zeile(p.ampel, sy, text, `Am Ziel bleiben geschätzt ${alsSpanne(p.heute.restVon, p.heute.restBis)}.`), akkuband(p));
      l.push(zeile(p.rueckfahrt.ampel, rs, rt, p.rueckfahrt.ampel === 'gruen' ? 'Gleicher Weg angenommen.' : p.laden.amZielProzent == null ? 'Auch voll geladen am Ziel nicht sicher.' : `Am Ziel auf ${p.laden.amZielProzent} % laden, etwa ${alsDauer((p.laden.amZielMinuten || 1) * 60)}.`));
    }
    const { stufe, stellen } = s.pruefung;
    if (stufe === 'geprueft') l.push(zeile('gruen', 'ja', 'Laut Karte überall für dich erlaubt', 'Das Schild an der Straße gilt immer.'));
    else {
      const weit = {}; for (const x of stellen) weit[x.grund] = (weit[x.grund] || 0) + x.bis - x.von;
      l.push(zeile('gelb', 'knapp', stellen.length === 1 ? 'Eine Stelle ist unsicher' : `${stellen.length} Stellen sind unsicher`, `${Object.entries(weit).map(([g, m]) => `${g} (${alsWeg(m)})`).join(', ')}. Auf der Karte rot-weiß. Achte dort auf Schilder.`));
    }
    if (s.besonderheiten.length) l.push(baue('li', {}, ...s.besonderheiten.flatMap(b => [baue('span.zusatz', { style: 'margin:0 6px 6px 0' }, b)])));
    r.append(baue('ul', {}, ...l));
    if (gut) r.append(baue('details', {}, baue('summary', {}, 'So ist der Akku gerechnet'), baue('ul', {}, ...p.gruende.map(g => baue('li', {}, g)))));
    return r;
  }));
  const p = z.routen[z.wahl] && akkuFuer(z.routen[z.wahl]); $('los').textContent = p?.ampel === 'rot' ? 'Trotzdem losfahren' : 'Losfahren';
}
$('startwahl').onclick = () => beginneSuche('start'); $('haltplus').onclick = () => beginneSuche('zwischen');

// ---------- Fahrt ----------
let wach = null;
async function bleibWach() { try { if (!wach || wach.released) wach = await navigator.wakeLock?.request('screen'); } catch { /* geht hier nicht */ } }

$('los').onclick = () => losfahren({ strecke: z.routen[z.wahl] });
$('probe').onclick = () => losfahren({ strecke: z.routen[z.wahl], probe: true });
function losfahren({ strecke, probe = false, alt = null }) {
  if (!strecke) return;
  entsperren(); stumm(!z.ton); bleibWach(); if (!probe) bleibeErhalten(); // direkt im Fingertipp, sonst bleibt iOS stumm
  z.stopp?.abort(); z.auftrag++;
  const stand = alt?.stand ?? speicher.akku.stand(), f = z.fahrt = { probe, strecke, ziel: z.ziel, start: alt?.start ?? z.start?.punkt ?? z.von ?? z.ort, stand, erster: alt?.erster ?? stand, prognose0: alt?.prognose0 ?? null, raffung: probe ? 2 : 1, letzte: null, rechnet: null, fehler: '', sperren: [], sichern: 0, namen: 0 };
  if (probe) f.fahrer = new Probefahrer(strecke); else holeWetter(z.ort ?? strecke.punkte[0]); // nach „Weiterfahren“ fehlt die Temperatur sonst
  const uhr = probe ? () => f.fahrer.zeit : Date.now;
  f.ablauf = new Fahrt(strecke, { haeufigkeit: e.haeufigkeit, uhr, start: alt ? alt.meter : null, vorher: alt?.bilanz ? { ...alt.bilanz, beginn: Date.now() - alt.bilanz.dauer * 1000 } : null });
  if (!f.prognose0 && stand) { const p = akkuFuer(strecke); f.prognose0 = { dauer: strecke.dauer * z.faktor, prozent: p && !p.fehler ? Math.max(0, p.jetztProzent - p.prozentAmZiel) : null }; } else f.prognose0 ??= { dauer: strecke.dauer * z.faktor, prozent: null };
  if (!probe) { speicher.ziele.merke(z.ziel); speicher.parkplatz.loesche(); karte.zeigeParkplatz(null); }
  karte.zeigeRouten([strecke]); karte.zeigeHalte(z.ziel.punkt, (strecke.zwischen || []).map(x => x.punkt)); karte.zeigeLuftlinie(null);
  document.body.toggleAttribute('data-folgt', true); wechsle('fahrt'); document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); // Quellen bleiben am (i) erreichbar
  sprich(probe ? 'Probefahrt. Das ist eine Simulation.' : alt ? 'Die Fahrt geht weiter.' : 'Los geht es. Folge der Linie.');
  f.uhr = setInterval(sekunde, 1000);
  if (probe) probeTakt(); else { ortung.aus(); ortung.an(); }
  zeigeFahrt(); sichere();
}
function probeTakt() { // jeder Schritt ist eine Sekunde Fahrt; schneller heißt: Schritte kommen dichter
  const f = z.fahrt; if (!f?.probe) return;
  f.takt = setTimeout(probeTakt, 1000 / f.raffung);
  if (!f.rechnet && !document.hidden) neueMessung(f.fahrer.schritt(1));
}
$('simulation').onclick = () => { const f = z.fahrt; f.raffung = { 1: 2, 2: 4, 4: 1 }[f.raffung]; zeigeFahrt(); };

function neueMessung(m) {
  const f = z.fahrt; if (!f) return;
  f.messung = m; f.lage = f.ablauf.neu(m); const l = f.lage;
  if (l.ansage) sprich(l.ansage);
  if (f.rechnet && !l.daneben && !f.erzwungen) { f.rechnet.abort(); f.rechnet = null; } // wieder auf der Strecke
  if (!l.daneben && !f.ablauf.sperreOffen) f.fehler = '';
  bewege(l, m);
  if (l.angekommen) return beende(true);
  if (f.ablauf.sollNeu()) neuRechnen();
  zeigeFahrt();
}
function bewege(l, m) {
  const f = z.fahrt, s = f.ablauf.strecke, v = vorschau(s, l.meter, l.kmh);
  const aufLinie = !l.daneben && f.ablauf.finder.gefunden;
  karte.fahre({ strecke: aufLinie ? s : null, meter: l.meter, punkt: l.punkt, kurs: l.kurs, tempo: (l.kmh ?? 0) / 3.6 * f.raffung, zoom: kameraZoom(l.kmh, aufLinie ? v.in : 400) + (quer.matches ? -.3 : 0) });
  karte.zeigeManoever(s, aufLinie && v.h && v.in < 400 && v.in > 4 && !(v.h.art >= 4 && v.h.art <= 6) ? v.h.meter : null);
}
function sekunde() { // auch ohne neue Messung: altes Tempo ausblenden, sichern, Namen holen
  const f = z.fahrt; if (!f) return;
  if (!f.probe && f.ablauf.sollNeu()) neuRechnen();
  if (++f.sichern % 12 === 0) sichere();
  if (f.namen++ % 2 === 0) holeStrassennamen();
  zeigeFahrt();
}
function holeStrassennamen() { // aus den Kartenkacheln, die ohnehin geladen sind
  const f = z.fahrt, s = f.ablauf.strecke, m = f.ablauf.pos.meter;
  const offen = s.hinweise.filter(h => !h.strasse && h.art >= 9 && h.art !== 27 && h.meter > m && h.meter < m + 900).slice(0, 2); if (!offen.length) return;
  const objekte = karte.strassenObjekte(); if (!objekte.length) return;
  for (const h of offen) { const p = hinterManoever(s, h), n = p && findeStrassenname(objekte, p.punkt, p.richtung); if (n) h.strasse = n; }
}
function sichere() {
  const f = z.fahrt; if (!f || f.probe) return; const a = f.ablauf;
  speicher.fahrt.sichere({ ziel: f.ziel, start: f.start, zwischen: a.offeneZwischenziele(), art: a.strecke.art, vmax: z.vmax, meter: a.pos.meter, strecke: a.strecke, stand: f.stand, erster: f.erster, prognose0: f.prognose0, bilanz: a.bilanz() });
}
async function neuRechnen() {
  const f = z.fahrt, a = f.ablauf; if (f.rechnet || !f.messung) return;
  const sperre = a.sperreOffen;
  const scheitert = text => { a.neuGescheitert(); f.fehler = text; if (sperre && a.fehlschlaege === 1) sprich('Keine neue Route gefunden. Die gesperrte Stelle liegt noch vor dir.'); };
  a.neuBegonnen();
  if (offline()) { scheitert('Offline: keine neue Route möglich. Die alte Linie bleibt.'); return zeigeFahrt(); }
  const stopp = f.rechnet = new AbortController(); f.erzwungen = sperre; if (!sperre) sprich('Neue Route wird berechnet.'); zeigeFahrt();
  const { punkt, kurs } = f.messung, umweg = a.umweg;
  try {
    const s = await berechne(punkt, f.ziel.punkt, z.vmax, { art: a.strecke.art ?? 'schnell', zwischen: a.offeneZwischenziele(), gesperrt: [...speicher.sperren.liste(), ...f.sperren], signal: stopp.signal });
    if (z.fahrt !== f || stopp.signal.aborted) return;
    const p = fahrtAkku(); if (p) f.stand = standNachUmweg(p, umweg);
    a.neueStrecke(s); f.strecke = s; f.fehler = '';
    if (f.probe) { const v = f.fahrer.v; f.fahrer = Object.assign(new Probefahrer(s, { zeit: f.fahrer.zeit }), { v }); }
    karte.zeigeRouten([s]); if (!a.sperreOffen) sprich(mussWenden(s, f.lage?.kmh > 5 ? kurs : null) ? 'Bitte wenden, sobald es erlaubt ist.' : 'Die neue Route ist da.'); sichere();
  } catch (g) {
    if (z.fahrt !== f || stopp.signal.aborted) return;
    scheitert(`${g.message || 'Keine neue Route.'} Die alte Linie bleibt.`);
  } finally { if (f.rechnet === stopp) f.rechnet = null; if (z.fahrt === f) zeigeFahrt(); }
}
function fahrtAkku() {
  const f = z.fahrt; if (!f.stand) return null;
  const p = akkuFuer(f.ablauf.strecke, { stand: f.stand, gefahrenMeter: f.ablauf.pos.meter }); return p && !p.fehler ? p : null;
}
const satz = t => t.replace(/\.$/, '');
function zeigeFahrt() {
  const f = z.fahrt; if (!f) return;
  const a = f.ablauf, s = a.strecke, l = a.pos, tempo = a.filter.stand(), v = vorschau(s, l.meter, tempo.kmh), aufLinie = !l.daneben;
  // Schild
  const ohneGps = !f.probe && (!f.messung || tempo.zustand === 'kein-signal');
  // Weitere Versuche um eine Sperre laufen im Hintergrund, das Abbiegeschild bleibt stehen
  const rechnet = f.rechnet && !(a.sperreOffen && a.fehlschlaege && aufLinie);
  const [gross, text, name] = rechnet ? ['Neue Route', 'wird berechnet …'] : l.daneben ? ['Neben der Route', f.fehler ? 'Alte Linie auf der Karte' : 'Weiterfahren, Route folgt']
    : [alsWeg(v.in), v.h?.art === 4 && v.h.zwischen == null ? 'bis zum Ziel' : v.h?.art === 4 ? 'bis zum Zwischenziel' : satz(v.h?.text ?? 'Folge der Linie'), v.h?.strasse];
  setze('entfernung', gross); setze('anweisung', text); $('strassenname').hidden = !name; setze('strassenname', name || '');
  $('entfernung').style.fontSize = rechnet || l.daneben ? '1.75rem' : ''; setzeBild('pfeil', rechnet || l.daneben ? { art: 12 } : v.h);
  $('danach').hidden = !aufLinie || !v.dann || !!rechnet; if (v.dann) { setzeBild('danachpfeil', v.dann); setze('danachtext', v.dann.art === 4 ? (v.dann.zwischen == null ? 'Ziel' : 'Zwischenziel') : v.dann.strasse || satz(v.dann.text)); }
  // Tempo und Limit
  const limit = a.limit, schnell = e.tempowarnung && limit && tempo.kmh > limit + 3;
  setze('tempo', tempo.kmh == null ? '–' : String(Math.round(tempo.kmh))); setze('tempoeinheit', schnell ? 'zu schnell' : 'km/h'); $('tacho').classList.toggle('schnell', !!schnell);
  $('limit').hidden = !limit; setze('limit', String(limit ?? '')); $('limit').classList.toggle('drei', limit >= 100); $('limit').setAttribute('aria-label', `Tempolimit ${limit}`);
  // Leiste
  const rest = a.restZeit * z.faktor, p = fahrtAkku();
  setze('f-ankunft', alsUhr(Date.now() + rest * 1000)); setze('f-zeit', alsDauer(rest)); setze('f-km', alsKm(a.rest));
  const r = $('f-reichweite').querySelector('dd'); r.className = p?.ampel ?? 'grau'; r.querySelector('use').setAttribute('href', '#i-' + (p ? AMPEL[p.ampel][0] : 'frage'));
  const rt = p ? `${Math.round(Math.max(0, p.heute.jetztKm - a.umweg / 1000))} km` : '–'; if (r.lastElementChild.textContent !== rt) r.lastElementChild.textContent = rt;
  r.title = p ? AMPEL[p.ampel][1] : 'Kein Akkustand eingegeben';
  // Eine Meldung zur Zeit, die wichtigste zuerst
  const stelle = aufLinie && stelleVoraus(s, l.meter);
  const lage = ortung.fehler === 'verboten' && !f.probe ? 'Kein Standort: Er ist in den iPhone-Einstellungen gesperrt.' : ohneGps ? 'Kein GPS-Signal. Tempo und Ort sind unbekannt.' : !f.probe && tempo.zustand === 'ungenau' && !a.sperreOffen ? 'GPS ist ungenau.'
    : a.sperreOffen ? `Die Linie führt noch durch die gesperrte Stelle. ${f.fehler || 'Ein Umweg wird gesucht.'}` : f.fehler || (stelle ? `${stelle.in > 20 ? `In ${alsWeg(stelle.in)}` : 'Hier'}: ${stelle.grund}. Achte auf Schilder.` : p?.ampel === 'rot' ? 'Der Akku reicht nicht sicher bis zum Ziel.' : offline() ? 'Offline. Die Route läuft weiter, neu rechnen geht nicht.' : '');
  $('lage').hidden = !lage; setze('lage', lage);
  $('simulation').hidden = !f.probe; setze('simulation', `Simulation, läuft ${f.raffung}×`); $('simulation').setAttribute('aria-label', `Simulation, läuft ${f.raffung}-fach. Tippen ändert das`);
  $('ton').setAttribute('aria-pressed', String(z.ton)); $('ton').querySelector('use').setAttribute('href', z.ton ? '#i-ton' : '#i-stumm');
}
function setze(id, text) { const k = $(id); if (k.textContent !== text) k.textContent = text; }
const bilder = {}; function setzeBild(id, h) { const neu = pfeil(h); if (bilder[id] !== neu) $(id).innerHTML = bilder[id] = neu; }

$('ton').onclick = () => { z.ton = !z.ton; speicher.setze('ton', z.ton); stumm(!z.ton); if (z.ton) sprich('Ansagen sind an.'); zeigeFahrt(); };
$('zentrieren').onclick = () => karte.folge();
$('ende').onclick = () => frage(z.fahrt.probe ? 'Probefahrt beenden?' : 'Fahrt beenden?', z.fahrt.probe ? '' : `Bis ${z.fahrt.ziel.name} sind es noch ${alsKm(z.fahrt.ablauf.rest)} km.`, 'Beenden', () => beende(false), 'Weiterfahren');
$('sperren').onclick = () => {
  const f = z.fahrt, s = sperreVoraus(f.ablauf.strecke, f.ablauf.pos.meter);
  if (!s || f.ablauf.pos.daneben) return melde(f.ablauf.pos.daneben ? 'Das geht nur auf der Route.' : 'So kurz vor dem Ziel geht das nicht.');
  frage('Straße voraus gesperrt?', f.probe ? 'Die App sucht einen Weg darum herum. In der Simulation wird nichts gemerkt.' : 'Die App merkt sich die Stelle und sucht einen Weg darum herum.', 'Ja, umfahren', () => {
    if (z.fahrt !== f) return;
    if (f.probe) f.sperren.push(s); else speicher.sperren.neu({ ...s, notiz: `Während der Fahrt gesperrt, ${new Date().toLocaleDateString('de-DE')}` });
    karte.zeigeSperren([...speicher.sperren.liste(), ...f.sperren.map((x, i) => ({ ...x, id: 'probe' + i }))]);
    f.ablauf.sperre([...speicher.sperren.liste(), ...f.sperren], f.rechnet); f.rechnet = null; neuRechnen();
  }, 'Nein');
};

function beende(angekommen) {
  const f = z.fahrt; if (!f) return;
  const b = f.ablauf.bilanz(), p = fahrtAkku(), ort = f.ablauf.pos.punkt;
  clearInterval(f.uhr); clearTimeout(f.takt); f.rechnet?.abort(); z.fahrt = null; wach?.release?.().catch(() => {}); wach = null;
  schliesse('b-frage'); karte.halt(); if (!angekommen) stumm(true);
  if (f.probe) { zeigeSperren(); if (angekommen) melde('Probefahrt beendet. Es wurde nichts gespeichert.'); wechsle('route'); zeigeRouten(); karte.zeigeRouten(z.routen, z.wahl); miss(); if (z.routen.length) karte.uebersicht(z.routen[z.wahl].punkte); if (z.ort) karte.zeigeOrt(z.ort, z.genau); return; }
  ortung.aus(); speicher.fahrt.verwerfe();
  z.faktor = f.ablauf.neuerFaktor(z.faktor); speicher.setze('faktor', z.faktor);
  const geschaetzt = p ? standNachUmweg(p, f.ablauf.umweg).prozent : null;
  if (geschaetzt != null && b.meterGesamt > 200) speicher.akku.setzeStand({ prozent: Math.round(geschaetzt), geschaetzt: true });
  if (b.meterGesamt > 500) {
    speicher.fahrtenbuch.trage({ meter: b.meterGesamt, dauer: b.dauer, ...(angekommen ? { prognoseDauer: f.prognose0.dauer, ...(f.prognose0.prozent != null ? { prognoseProzent: f.prognose0.prozent } : {}) } : {}) });
    if (f.start && abstand(f.start, ort) > 300) speicher.setze('rueckziel', { name: 'Zurück zum Start', punkt: f.start, zeit: Date.now() });
  }
  z.ende = { ...b, ort, erster: f.erster, geschaetzt };
  zurueckZumStart(); if (angekommen || b.meterGesamt > 1000) zeigeAnkunft(angekommen, f.ziel.name);
}

// ---------- Nach der Fahrt ----------
function zeigeAnkunft(angekommen, name) {
  const d = z.ende; $('h-ankunft').textContent = angekommen ? `Angekommen: ${name}` : 'Fahrt beendet';
  $('ankunfttext').textContent = `${alsKm(d.meterGesamt)} km in ${alsDauer(d.dauer)}.`;
  $('nachherregler').value = Math.round(d.geschaetzt ?? 50); $('geladen').checked = false; $('lernergebnis').textContent = ''; $('nachherfertig').hidden = false; zeigeNachher();
  $('ankunftzurueck').hidden = !speicher.lies('rueckziel', null); $('ankunftparken').disabled = false; $('ankunftparken').textContent = 'Parkplatz merken'; oeffne('b-ankunft');
}
const zeigeNachher = () => $('nachherwert').replaceChildren($('nachherregler').value, baue('small', {}, ' %'));
$('nachherregler').oninput = zeigeNachher;
for (const b of $('b-ankunft').querySelectorAll('[data-schritt]')) b.onclick = () => drehe($('nachherregler'), Number(b.dataset.schritt));
$('nachherfertig').onclick = () => {
  const d = z.ende, nachher = Number($('nachherregler').value), vorher = d.erster; let text;
  speicher.akku.setzeStand({ prozent: nachher });
  // Lernen nur mit einem echten Prozentwert vor der Fahrt, nicht mit einer Schätzung
  if (vorher?.prozent == null || vorher.geschaetzt) text = 'Eingetragen. Zum Lernen braucht die App auch vor der Fahrt einen Prozentwert von dir.';
  else {
    const h = lerne(speicher.akku.historie(), { prozentVorher: vorher.prozent, prozentNachher: nachher, km: d.meterGesamt / 1000, bedarfKm: d.bedarfKm, temperatur: temperatur(), geladen: $('geladen').checked }, AUTO);
    if (h.letzte.angenommen) { speicher.akku.setzeHistorie(h); text = `Eingetragen und gelernt. Voll geladen rechnet die App jetzt mit ${Math.round(persoenlicheReichweite(h, e.reichweiteVoll).km)} km.`; } else text = `Eingetragen, aber nicht zum Lernen benutzt. ${h.letzte.grund}`;
    const buch = speicher.lies('fahrten', []), letzte = buch.at(-1); // echten Verbrauch beim letzten Eintrag ergänzen
    if (speicher.fahrtenbuch.an() && letzte && Math.abs(letzte.meter - d.meterGesamt) < 1 && !$('geladen').checked && nachher <= vorher.prozent) speicher.setze('fahrten', [...buch.slice(0, -1), { ...letzte, echtProzent: vorher.prozent - nachher }]);
  }
  $('lernergebnis').textContent = text; $('nachherfertig').hidden = true; zeigeAkkuknopf();
};
$('ankunftparken').onclick = () => { speicher.parkplatz.merke(z.ende.ort); $('ankunftparken').textContent = 'Parkplatz ist gemerkt'; $('ankunftparken').disabled = true; zeigeStart(); };
$('ankunftzurueck').onclick = () => { const r = speicher.lies('rueckziel', null); schliesse('b-ankunft'); if (r) { z.zweck = 'ziel'; nimm(r); } };

// ---------- Parkplatz ----------
async function parkeHier() { try { const p = await ortung.hole(); speicher.parkplatz.merke(p); zeigeStart(); melde('Parkplatz gemerkt.'); schliesse('b-parken'); } catch (f) { melde(f.message); } }
function zeigeParken() {
  const p = speicher.parkplatz.lies(); if (!p) return;
  const text = () => { const heute = new Date(p.zeit).toDateString() === new Date().toDateString(); $('parktext').textContent = `Gemerkt ${heute ? 'heute' : 'am ' + new Date(p.zeit).toLocaleDateString('de-DE')} um ${alsUhr(p.zeit)} Uhr.${z.ort ? ` ${alsWeg(abstand(z.ort, p.punkt))} Luftlinie von dir.` : ''}`; };
  text(); $('parkweg').href = `https://maps.apple.com/?daddr=${p.punkt[1].toFixed(6)},${p.punkt[0].toFixed(6)}&dirflg=w`; oeffne('b-parken'); ortung.hole().then(text, () => {});
}
$('parkneu').onclick = parkeHier;
$('parkweg2').onclick = () => { speicher.parkplatz.loesche(); schliesse('b-parken'); karte.zeigeLuftlinie(null); zeigeStart(); };
$('parkzeigen').onclick = () => { const p = speicher.parkplatz.lies().punkt; schliesse('b-parken'); if (ansicht() !== 'start') zurueckZumStart(); tafel.klein(true); karte.zeigeLuftlinie(z.ort, p); karte.uebersicht(z.ort ? [z.ort, p] : [p]); };

// ---------- Einstellungen ----------
$('zahnrad').onclick = () => { zeigeEinstellungen(); oeffne('b-einstellungen'); };
function zeigeEinstellungen() {
  $('installieren').hidden = navigator.standalone !== false;
  const muster = () => $('garagenauto').replaceChildren(maleSymbol(document.createElement('div'), { art: e.symbol, farbe: e.farbe })); muster();
  $('autodaten').replaceChildren(baue('b', {}, AUTO.name), baue('br'), `Bis ${AUTO.vmax} km/h, ${AUTO.reichweiteVoll} km Reichweite laut Hersteller`);
  const symbol = neu => { merkeE(neu); karte.symbol({ art: e.symbol, farbe: e.farbe }); muster(); $('farben').hidden = e.symbol === 'pfeil'; };
  auswahl('symbolart', e.symbol, w => symbol({ symbol: w })); $('farben').hidden = e.symbol === 'pfeil';
  $('farben').replaceChildren(...FARBEN.map(f => baue('button', { onclick: k => { symbol({ farbe: f.id }); for (const b of $('farben').children) b.setAttribute('aria-pressed', String(b === k.currentTarget)); }, 'aria-label': f.name, 'aria-pressed': String(f.id === e.farbe) }, baue('i', { style: `background:${f.hell}` }))));
  zaehler('s-vmax', { wert: z.vmax, min: 25, max: 45, name: 'Höchstgeschwindigkeit', text: w => `${w} km/h`, beiWahl: w => { z.vmax = w; speicher.setze('vmax', w); } });
  $('tonwahl').checked = z.ton; $('tempowarnung').checked = e.tempowarnung; $('buchan').checked = speicher.fahrtenbuch.an();
  auswahl('haeufigkeit', e.haeufigkeit, w => merkeE({ haeufigkeit: w })); auswahl('ausrichtung', e.ausrichtung, w => { merkeE({ ausrichtung: w }); karte.ausrichtung = w; }); auswahl('licht', e.licht, w => { merkeE({ licht: w }); setzeLicht(); });
  const ort = (symbol, name, wert, setzen, weg) => baue('div.zeilepaar', { style: 'border-bottom:1px solid var(--linie)' }, baue('button.eintrag', { style: 'border:0', onclick: setzen }, bild(symbol), baue('span', {}, baue('b', {}, name), baue('small', {}, wert ? wert.ort || 'Tippen zum Ändern' : 'Tippen zum Festlegen'))), wert && baue('button.knopf.zu', { onclick: () => { weg(); zeigeEinstellungen(); zeigeStart(); }, 'aria-label': `${name} entfernen` }, bild('zu')));
  const { ziele } = speicher, such = w => () => { schliesse('b-einstellungen'); zurueckZumStart(); beginneSuche(w); };
  $('orte').replaceChildren(ort('haus', 'Zuhause', ziele.zuhause(), such('zuhause'), () => ziele.setzeZuhause(null)), ort('schule', 'Schule', ziele.schule(), such('schule'), () => ziele.setzeSchule(null)));
  const sp = speicher.sperren.liste();
  $('sperrliste').replaceChildren(...(sp.length ? sp.map(s => baue('div.zeile', {}, baue('span', {}, s.notiz || 'Gesperrte Stelle', baue('small', {}, new Date(s.zeit).toLocaleDateString('de-DE'))), baue('button.knopf.zu', { onclick: () => { speicher.sperren.entferne(s.id); zeigeSperren(); zeigeEinstellungen(); }, 'aria-label': 'Sperre aufheben' }, bild('zu')))) : [baue('p.klein', { style: 'padding:12px 0' }, 'Keine. Tippe auf die Karte und dann auf „Hier gesperrt“.')]));
  const pr = Math.round((z.faktor - 1) * 100), g = persoenlicheReichweite(speicher.akku.historie(), e.reichweiteVoll);
  $('gelernt').textContent = `${pr === 0 ? 'Fahrzeit: noch nichts gelernt.' : `Fahrzeit: Du brauchst ${Math.abs(pr)} % ${pr > 0 ? 'länger' : 'weniger'} als berechnet.`} ${g.fahrten ? `Reichweite: ${Math.round(g.km)} km aus ${g.fahrten} Fahrt${g.fahrten > 1 ? 'en' : ''}.` : 'Reichweite: noch nichts gelernt.'}`;
  $('zeitweg').disabled = pr === 0; $('reichweiteweg').disabled = !g.fahrten;
  const st = speicher.zustand(); $('speicherfehler').hidden = st.dauerhaft; $('speicherfehler').textContent = st.fehler || '';
  $('grenzen').replaceChildren(...['Staus kennt die App nicht.', 'Bei gesperrtem Bildschirm oder in einer anderen App pausiert die Navigation.', ...GRENZEN].map(t => baue('li', {}, t)));
}
$('zumakku').onclick = () => { schliesse('b-einstellungen'); zeigeAkku(); };
$('tonwahl').onchange = () => { z.ton = $('tonwahl').checked; speicher.setze('ton', z.ton); };
$('tempowarnung').onchange = () => merkeE({ tempowarnung: $('tempowarnung').checked });
$('buchan').onchange = () => speicher.fahrtenbuch.schalte($('buchan').checked);
$('zeitweg').onclick = () => { z.faktor = 1; speicher.setze('faktor', 1); zeigeEinstellungen(); };
$('reichweiteweg').onclick = () => { speicher.loesche('historie'); zeigeEinstellungen(); };
$('export').onclick = () => speichereDatei();
$('import').onclick = () => $('importdatei').click();
$('importdatei').onchange = async () => { const d = $('importdatei').files[0]; $('importdatei').value = ''; if (!d) return; const a = speicher.importiere(await d.text()); neuLaden(); zeigeEinstellungen(); schliesse('b-einstellungen'); melde(a.ok ? 'Sicherung geladen.' : a.fehler); };
$('fahrtenweg').onclick = () => frage('Fahrten und Ziele löschen?', 'Gelöscht werden Fahrtenbuch, letzte und häufige Ziele und die Rückfahrt. Zuhause, Schule, Favoriten und Einstellungen bleiben. Das lässt sich nicht rückgängig machen.', 'Löschen', () => { speicher.loescheFahrten(); speicher.loesche('rueckziel'); speicher.loesche('ausschnitt'); neuLaden(); zeigeEinstellungen(); });
$('allesweg').onclick = () => frage('Wirklich alles löschen?', 'Alle Orte, Einstellungen, Sperren, das Fahrtenbuch und alles Gelernte werden gelöscht. Das lässt sich nicht rückgängig machen.', 'Alles löschen', () => { speicher.loescheAlles(); neuLaden(); zeigeEinstellungen(); });
function neuLaden() { // Werte im Arbeitsspeicher nach Import oder Löschen auffrischen
  e = leseEinstellungen(); z.vmax = speicher.lies('vmax', AUTO.vmax); z.ton = speicher.lies('ton', true); z.faktor = speicher.lies('faktor', 1);
  karte.symbol({ art: e.symbol, farbe: e.farbe }); karte.ausrichtung = e.ausrichtung; setzeLicht(); zeigeSperren(); zeigeWieder(); zeigeStart();
}
$('zumbuch').onclick = () => {
  const { gesamt: g, wochen, monate } = speicher.fahrtenbuch.statistik();
  const tabelle = (titel, l) => [baue('h3', {}, titel), baue('table', {}, baue('tr', {}, ...['', 'Fahrten', 'km', 'Dauer', 'Ø km/h'].map(t => baue('th', {}, t))), ...l.map(x => baue('tr', {}, ...[x.name, x.fahrten, x.km.toLocaleString('de-DE'), alsDauer(x.dauer), x.schnitt?.toLocaleString('de-DE') ?? '–'].map(t => baue('td', {}, String(t))))))];
  const m = t => new Date(t + '-15').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  $('buch').replaceChildren(...(g.fahrten ? [...tabelle('Insgesamt', [{ ...g, name: 'Alle' }]),
    baue('p', { style: 'margin-top:12px' }, [g.zeitAbweichung != null && `Du warst im Schnitt ${Math.abs(g.zeitAbweichung)} % ${g.zeitAbweichung > 0 ? 'länger' : 'kürzer'} unterwegs als vorhergesagt.`, g.akku && `Akku in ${g.akku.fahrten} Fahrt${g.akku.fahrten > 1 ? 'en' : ''}: ${g.akku.echt.toLocaleString('de-DE')} % verbraucht, vorhergesagt waren ${g.akku.prognose.toLocaleString('de-DE')} %.`].filter(Boolean).join(' ')),
    ...tabelle('Monate', monate.slice(0, 12).map(x => ({ ...x, name: m(x.zeitraum) }))), ...tabelle('Wochen', wochen.slice(0, 8).map(x => ({ ...x, name: `KW ${Number(x.zeitraum.slice(-2))}` })))]
    : [baue('p', {}, speicher.fahrtenbuch.an() ? 'Noch keine Fahrt aufgeschrieben. Probefahrten zählen nicht.' : 'Das Fahrtenbuch ist aus. Schalte es in den Einstellungen ein, dann werden neue Fahrten aufgeschrieben.')]));
  oeffne('b-buch');
};
if (KONTAKT) { $('dienste').textContent += ', valhalla1.openstreetmap.de'; $('quellen').append(' Kontakt: ', baue('a', { href: 'mailto:' + KONTAKT }, KONTAKT)); }

// ---------- Unterbrochene Fahrt ----------
function zeigeWieder() {
  const a = speicher.fahrt.lade(), w = $('wieder'); w.hidden = !a; if (!a) return;
  const rest = a.strecke ? `, noch ${alsKm(Math.max(0, a.strecke.laenge - (a.meter || 0)))} km` : '';
  w.replaceChildren(baue('b', {}, `Weiter nach ${a.ziel.name}?`), `Unterbrochen um ${alsUhr(a.zeit)} Uhr${rest}`, baue('div.reihe', {}, baue('button', { onclick: () => {
    w.hidden = true; z.ziel = a.ziel; z.start = null; z.zwischen = (a.zwischen || []).map((punkt, i) => ({ name: `Zwischenziel ${i + 1}`, punkt }));
    const s = nachpruefen(a.strecke); z.routen = s ? [s] : []; z.wahl = 0;
    if (!s) return plane();
    losfahren({ strecke: s, alt: a });
    // neue Sperre auf dem Rest: die alte Linie zeigen und mit dem ersten Standort einen Umweg suchen
    const gesperrt = speicher.sperren.liste();
    if (sperreAufRest(s, a.meter || 0, gesperrt)) z.fahrt.ablauf.sperre(gesperrt);
  } }, 'Weiterfahren'), baue('button', { onclick: () => { speicher.fahrt.verwerfe(); w.hidden = true; } }, 'Verwerfen')));
}

// ---------- App-Wechsel, Netz, Start ----------
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return sichere();
  setzeLicht();
  if (z.fahrt) { bleibWach(); if (!z.fahrt.probe) { ortung.aus(); ortung.an(); } zeigeFahrt(); } // iOS liefert nach der Pause sonst manchmal nichts mehr
  else { ortung.an(); zeigeAkkuknopf(); }
});
addEventListener('pagehide', sichere);
for (const n of ['online', 'offline']) addEventListener(n, () => {
  $('offline').hidden = !offline(); if (n === 'online') karte.nochmalLaden();
  if (z.fahrt) { if (n === 'online') { z.fahrt.fehler = ''; z.fahrt.ablauf.letzteNeu = -Infinity; } zeigeFahrt(); }
});
richteBlaetterEin(); setzeLicht(); zeigeSperren(); zeigeWieder(); zeigeStart(); tafel.klein(true); ortung.an();
navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
