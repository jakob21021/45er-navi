// Offline-Dienst (Service Worker). Registrieren mit: navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
// Grundsatz: App-Dateien immer zuerst aus dem Internet (nie dauerhaft alt), die Kopie nur ohne Netz.
// Route und Suche (andere Server) fasst dieser Dienst nicht an.

const APP = '45navi-app-v1';          // Nummern nur erhöhen, wenn sich der Aufbau der Ablage ändert
const STIL = '45navi-stil-v1';
const KACHELN = '45navi-kacheln-v1';
const DATEN = '45navi-daten-v1';      // Orte und Straßen: nur was benutzt wurde
const MAX_DATEN = 64;                 // zuletzt benutzte Dateien (alle zusammen rund 30 MB, meist unter 10)
const MAX_KACHELN = 600;              // nur was angesehen wurde, älteste fliegen zuerst
const GEDULD = 4000;                  // ms, dann nimmt er bei lahmem Netz die Kopie

// Ohne diese Dateien startet die App offline nicht.
const PFLICHT = ['./', 'index.html', 'style.css', 'app.js', 'oberflaeche.js', 'karte.js', 'fahrzeugsymbol.js', 'fahrt.js', 'dienste.js', 'netz.js', 'strecke.js', 'pruefung.js',
  'gps.js', 'ansagen.js', 'fahrzeuge.js', 'reichweite.js', 'speicher.js', 'ablauf.js', 'suche.js', 'begriffe.js', 'kategorien.js', 'zeiten.js', 'tempo.js', 'verkehr.js', 'fahrtsperre.js', 'messstellen.js',
  'suchansicht.js', 'tempoansicht.js', 'verkehrsansicht.js', 'unterwegs.js', 'vorbereitung.js', 'daten/ortsnamen.json', 'daten/stand.json', 'auto45.brf', 'manifest.webmanifest', 'icon.svg', 'icon.png'];
const FREMD = ['https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.js', 'https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.css'];
const KARTE = 'https://tiles.openfreemap.org';

const basis = new URL('./', self.location).href;
const ohneNetz = new Set();           // Fenster, die mit der Kopie gestartet sind: bleiben bei einem Stand
let neueKacheln = 0;

async function lade(url, ablage) {
  // 'reload' umgeht den 10-Minuten-Zwischenspeicher von GitHub Pages
  const a = await fetch(url, { cache: 'reload' });
  if (!a.ok) throw new Error(url + ' ' + a.status);
  await ablage.put(url, a);
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const ablage = await caches.open(APP);
  await Promise.all([...PFLICHT.map(d => new URL(d, basis).href), ...FREMD].map(u => lade(u, ablage)));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('45navi-') && ![APP, STIL, KACHELN, DATEN].includes(n)) await caches.delete(n);
  await self.clients.claim();
})()));

async function netzZuerst(e, name, url) {
  const ablage = await caches.open(name), seite = e.request.mode === 'navigate';
  const kopie = async () => await ablage.match(url) || (seite ? ablage.match(new URL('index.html', basis).href) : undefined);
  if (!seite && ohneNetz.has(e.clientId)) { const k = await kopie(); if (k) return k; }
  const netz = fetch(e.request, { cache: 'no-cache' }).then(async a => {
    if (a.ok) await ablage.put(url, a.clone()).catch(() => {}); // voller Speicher darf nicht stören
    return a;
  });
  e.waitUntil(netz.catch(() => {}));
  let uhr;
  const zuLahm = new Promise(r => { uhr = setTimeout(r, GEDULD); });
  const a = await Promise.race([netz.catch(() => undefined), zuLahm]).finally(() => clearTimeout(uhr));
  if (a?.ok) { if (seite) ohneNetz.delete(e.resultingClientId); return a; }
  const k = await kopie();
  if (k) { if (seite) ohneNetz.add(e.resultingClientId); return k; }
  return a || netz; // keine Kopie: aufs Netz warten oder dessen Fehler weitergeben
}

async function kopieZuerst(e, name, url) {
  const ablage = await caches.open(name);
  const k = await ablage.match(url);
  if (k) return k;
  // MapLibre von unpkg lädt das <script> ohne CORS; mit CORS bleibt die Kopie prüfbar und klein
  const a = await fetch(url.startsWith('https://unpkg.com/') ? url : e.request);
  if (a.ok) e.waitUntil((async () => {
    await ablage.put(url, a.clone());
    if (name === KACHELN && ++neueKacheln % 25 === 0) {
      const alle = await ablage.keys();
      for (const alt of alle.slice(0, Math.max(0, alle.length - MAX_KACHELN))) await ablage.delete(alt);
    }
  })().catch(() => {}));
  return a;
}

// Daten-Dateien: beim ersten Benutzen behalten, die am längsten unbenutzten fliegen zuerst
async function datei(e, url) {
  const ablage = await caches.open(DATEN), k = await ablage.match(url);
  if (k) { e.waitUntil(ablage.delete(url).then(() => ablage.put(url, k.clone())).catch(() => {})); return k.clone(); }
  const a = await fetch(e.request, { cache: 'no-cache' });
  if (a.ok) { const b = a.clone(); e.waitUntil((async () => {
    await ablage.put(url, b);
    const alle = (await ablage.keys()).filter(r => r.url !== MARKE);
    for (const alt of alle.slice(0, Math.max(0, alle.length - MAX_DATEN))) await ablage.delete(alt);
  })().catch(() => {})); }
  return a;
}
// Neuer Datenbau (andere Prüfsumme): alte Dateien wegwerfen, bevor die Seite den neuen Stand sieht
const MARKE = basis + 'daten/pruefsumme';
async function stand(e, url) {
  const a = await netzZuerst(e, APP, url);
  try {
    const { pruefsumme } = await a.clone().json(), ablage = await caches.open(DATEN), alt = await (await ablage.match(MARKE))?.text();
    if (pruefsumme && pruefsumme !== alt) { if (alt) await caches.delete(DATEN); await (await caches.open(DATEN)).put(MARKE, new Response(pruefsumme)); }
  } catch { /* unlesbar: nichts wegwerfen */ }
  return a;
}

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const u = new URL(request.url);
  if (/\/daten\/messstellen[^/]*\.json$/.test(u.pathname)) return; // Messstellen: nie auf dem Gerät aufheben
  if (request.url.startsWith(basis + 'daten/orte/') || request.url.startsWith(basis + 'daten/strassen/')) e.respondWith(datei(e, u.origin + u.pathname));
  else if (u.origin + u.pathname === basis + 'daten/stand.json') e.respondWith(stand(e, u.origin + u.pathname));
  else if (request.url.startsWith(basis)) e.respondWith(netzZuerst(e, APP, u.origin + u.pathname));
  else if (FREMD.includes(u.href)) e.respondWith(kopieZuerst(e, APP, u.href));
  else if (u.origin === KARTE) {
    // Stil und Inhaltsverzeichnis ändern sich wöchentlich, alles andere trägt die Version im Pfad
    if (u.pathname.startsWith('/styles/') || u.pathname === '/planet') e.respondWith(netzZuerst(e, STIL, u.href));
    else if (u.pathname.startsWith('/fonts/') || u.pathname.startsWith('/sprites/')) e.respondWith(kopieZuerst(e, STIL, u.href));
    else e.respondWith(kopieZuerst(e, KACHELN, u.href));
  }
});
