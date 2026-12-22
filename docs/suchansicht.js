// Suche auf dem Bildschirm: Vorschläge beim Tippen, Kategorien, Trefferliste und Marken auf der Karte.
// Gerechnet wird in suche.js. Fremde Texte kommen nur über textContent (baue) auf den Schirm.
import { finde, fahrzeiten, ordneTreffer, EINGABEPAUSE } from './suche.js';
import { KATEGORIEN, kategorie } from './kategorien.js';
import { berechne } from './dienste.js';
import { abText, adresse, alsZiel, oeffnungText, reichweiteText, wegText } from './ablauf.js';
import { $, baue, bild } from './oberflaeche.js';

export const symbolFuer = id => { const k = [id].flat().map(kategorie).find(Boolean); return [k?.icon, ...(k?.ober ?? []).map(o => kategorie(o)?.icon)].find(n => n && $('i-' + n)) ?? 'ort'; };
const ZWECK = { ziel: 'Wohin?', start: 'Von wo?', zwischen: 'Wo anhalten?', zuhause: 'Wo ist Zuhause?', schule: 'Wo ist die Schule?', training: 'Wo ist das Training?', bezug: 'Um welchen Ort suchen?' };
const KNOPF = { ziel: 'Route hierher', start: 'Hier starten', zwischen: 'Als Zwischenziel', zuhause: 'Als Zuhause merken', schule: 'Als Schule merken', training: 'Als Training merken', bezug: 'Hier suchen' };
const LADE = { passt: ['gruen', 'ja'], adapter: ['gelb', 'knapp'], nicht: ['rot', 'nein'], unbekannt: ['grau', 'frage'] };
const TAG = ['sonntags', 'montags', 'dienstags', 'mittwochs', 'donnerstags', 'freitags', 'samstags'];

// app: { z, karte, tafel, speicher, nimm, merke(ziel), melde, offline, suchmitte(), reichweiteM(), sperren(), ortung, wechsle, ansicht, zeigeStart }
export function baueSuchansicht(app) {
  const { z, karte, tafel, speicher } = app;
  let modus = 'leer', antwort = null, treffer = [], wahl = null, anfrage = {}, uhr, stopp, wege, laufUhr, bezug = {};

  // ---------- Kategorien unter der Suchleiste ----------
  $('kategorien').replaceChildren(...KATEGORIEN.filter(k => k.schnell).map(k => baue('button', { onclick: () => { if (!anfrage.bereich) anfrage = {}; suche({ text: '', kategorie: k.id, name: k.name, abgeschickt: true, bereich: !!anfrage.bereich }); }, 'data-id': k.id }, bild(k.icon), k.name)));

  function lauf(an) { // ruhig: erst nach 0,3 s zeigen
    clearTimeout(laufUhr); if (an) laufUhr = setTimeout(() => { $('suchlauf').hidden = false; }, 300); else $('suchlauf').hidden = true;
  }
  function stoppe() { clearTimeout(uhr); stopp?.abort(); wege?.abort(); lauf(false); }

  function beginne(zweck) {
    raeume(); z.zweck = zweck; $('suche').placeholder = ZWECK[zweck]; $('suche').value = '';
    app.wechsle('start'); $('suchezu').hidden = false; tafel.gross(); $('suche').focus({ preventScroll: true }); zeige();
  }
  function raeume() { // Treffer und Marken weg
    stoppe(); modus = 'leer'; antwort = null; treffer = []; wahl = null; anfrage = {};
    karte.zeigeTreffer([]); delete document.body.dataset.ergebnis; $('trefferkopf').hidden = true; $('hiersuchen').hidden = $('zumstandort').hidden = true;
    for (const b of $('kategorien').children) b.setAttribute('aria-pressed', 'false');
  }
  function schliesse() {
    raeume(); $('suche').value = ''; $('suche').blur(); $('suchezu').hidden = true;
    const vorher = z.zweck; z.zweck = 'ziel'; $('suche').placeholder = ZWECK.ziel; app.zeigeStart();
    if ((vorher === 'start' || vorher === 'zwischen') && z.ziel) app.wechsle('route');
  }

  $('suche').addEventListener('focus', () => { $('suchezu').hidden = false; tafel.gross(); if (modus === 'ergebnis') $('suche').select(); else zeige(); });
  $('suchezu').onclick = () => { schliesse(); if (app.ansicht() === 'start') tafel.klein(); };
  $('suche').addEventListener('input', () => {
    stoppe(); const t = $('suche').value.trim();
    if (modus === 'ergebnis') raeume();
    if (t.length < 3) { modus = 'leer'; antwort = null; treffer = []; return zeige(); }
    modus = 'tippen'; lauf(true); uhr = setTimeout(() => suche({ text: t }), EINGABEPAUSE); zeige();
  });
  $('suchform').addEventListener('submit', k => { k.preventDefault(); const t = $('suche').value.trim(); if (t.length > 1) suche({ text: t, abgeschickt: true }); });
  $('hiersuchen').onclick = () => {
    const v = antwort?.verstanden;
    suche(v?.kategorie ? { ...anfrage, text: '', kategorie: v.kategorie, abgeschickt: true, bereich: true } : { ...anfrage, text: v?.text || anfrage.text, abgeschickt: true, bereich: true });
  };
  $('zumstandort').onclick = async () => {
    try {
      const p = await app.ortung.hole(); $('zumstandort').hidden = true; karte.fliege({ center: p, zoom: 14.5 });
      if (modus === 'ergebnis' && (anfrage.text || anfrage.kategorie)) suche({ ...anfrage, bereich: false });
    } catch (f) { app.melde(f.message); }
  };

  // ---------- Suchen ----------
  async function suche({ text = '', kategorie: k = null, name = '', abgeschickt = false, bereich = false }) {
    stoppe(); const s = stopp = new AbortController(); anfrage = { text, kategorie: k, name, abgeschickt, bereich }; bezug = app.suchmitte(); lauf(true);
    if (abgeschickt) {
      $('suche').blur(); $('suchezu').hidden = false; if (k && name) $('suche').value = name; if (text) speicher.suchen.merke(text);
      modus = 'ergebnis'; antwort = null; treffer = []; wahl = null; karte.zeigeTreffer([]); document.body.dataset.ergebnis = ''; $('hiersuchen').hidden = true;
      for (const b of $('kategorien').children) b.setAttribute('aria-pressed', String(b.dataset.id === k));
      tafel.halb(); zeige();
    }
    const feld = karte.feld();
    try {
      const a = await finde(text, { ...bezug, kategorie: k, abgeschickt, signal: s.signal, reichweiteM: app.reichweiteM(), ...(bereich ? { ausschnitt: feld.ausschnitt } : {}) });
      if (s.signal.aborted) return;
      antwort = a; treffer = a.treffer;
    } catch (f) {
      if (s.signal.aborted) return;
      antwort = { hinweise: [app.offline() ? 'Offline: Diese Gegend ist noch nicht auf dem Gerät.' : 'Die Suche antwortet gerade nicht. Versuch es gleich noch einmal.'], auswahlKategorien: [], verstanden: {}, treffer: [] }; treffer = [];
    }
    lauf(false); zeige();
    if (modus !== 'ergebnis') return;
    marken();
    if (treffer.length && !bereich) karte.uebersicht([...treffer.slice(0, 8).map(t => t.punkt), ...(bezug.mitteArt === 'gps' && !antwort.verstanden.ort ? [bezug.mitte] : [])]);
    $('zumstandort').hidden = !bereich;
    rechneWege(treffer.slice(0, 3));
  }
  const marken = () => { karte.zeigeTreffer(treffer.map(t => ({ id: t.id, punkt: t.punkt, name: t.name, bild: bild(symbolFuer(t.kategorien?.length ? t.kategorien : t.kategorie)) })), waehle); karte.waehleTreffer(wahl); };

  // Echte 45er-Fahrzeiten nur ab einem wirklich bekannten Ort und nur für die besten
  async function rechneWege(liste) {
    wege?.abort();
    if (!liste.length || app.offline() || z.zweck !== 'ziel' || !['gps', 'manuell'].includes(bezug.mitteArt)) return;
    const s = wege = new AbortController(), offen = liste.filter(t => t.fahrzeit == null && !t.routeFehler); if (!offen.length) return;
    try {
      await fahrzeiten(offen, bezug.mitte, { berechne, vmax: z.vmax, faktor: z.faktor, anzahl: offen.length, gesperrt: app.sperren(), reichweiteM: app.reichweiteM(), signal: s.signal,
        beiTreffer: t => { if (s.signal.aborted) return; treffer = treffer.map(x => (x.id === t.id ? t : x)); const alt = $('liste').querySelector(`[data-id="${CSS.escape(String(t.id))}"]`); alt?.replaceWith(eintragVon(t)); } });
      if (!s.signal.aborted && !wahl && roller().scrollTop < 5 && liste.length > 1) { // nur die gerechneten untereinander: Fahrzeit und Luftlinie sind nicht vergleichbar
        const ids = new Set(liste.map(t => t.id)); treffer = [...ordneTreffer(treffer.filter(t => ids.has(t.id))), ...treffer.filter(t => !ids.has(t.id))]; zeige();
      }
    } catch { /* abgebrochen: Luftlinie bleibt stehen */ }
  }

  // ---------- Auswahl, in beide Richtungen ----------
  const roller = () => (getComputedStyle($('liste')).overflowY === 'visible' ? $('tafel') : $('liste'));
  function waehle(id) {
    const vorher = wahl; wahl = id; karte.waehleTreffer(id);
    for (const x of [vorher, id]) { const t = treffer.find(t => t.id === x), alt = t && $('liste').querySelector(`[data-id="${CSS.escape(String(x))}"]`); alt?.replaceWith(eintragVon(t)); }
    const t = treffer.find(t => t.id === id); if (!t) return;
    if (tafel.stufe !== 'halb') tafel.halb();
    const el = $('liste').querySelector(`[data-id="${CSS.escape(String(id))}"]`), r = roller();
    r.scrollTo({ top: r.scrollTop + el.getBoundingClientRect().top - r.getBoundingClientRect().top - (r === $('tafel') ? $('startkopf').offsetHeight + 20 : 0), behavior: 'smooth' });
    karte.holeInsBild(t.punkt); rechneWege([t]);
  }

  // ---------- Karten für Treffer ----------
  function eintragVon(t) {
    const an = modus === 'ergebnis' && t.id === wahl, o = oeffnungText(t.oeffnung), symbol = symbolFuer(t.kategorien?.length ? t.kategorien : t.kategorie), reich = reichweiteText(t, app.reichweiteM());
    const mitZeiten = t.kategorie && !['parkplatz', 'laden', 'geldautomat', 'toilette', 'spielplatz', 'park', 'bahnhof'].includes(t.kategorie);
    const lade = t.lade && LADE[t.lade.stufe];
    const kopf = baue('button.eintrag', { onclick: () => tippe(t), 'aria-expanded': String(an) }, baue('i.kachel', {}, bild(symbol)), baue('span', {}, baue('b', {}, t.name), baue('small', {}, adresse(t) || 'Adresse unbekannt'),
      baue('small.werte', {}, baue('span' + (t.fahrzeit != null ? '.echt' : ''), {}, wegText(t, bezug.mitteArt, bezug.name)), (o.offen != null || (mitZeiten && !an)) && baue('span.' + (o.offen == null ? 'grau' : o.offen ? (o.bald ? 'gelb' : 'gruen') : 'rot'), {}, o.text),
        lade && !an && baue('span.' + lade[0], {}, { passt: 'Kabel passt', adapter: 'nur mit Adapter', nicht: 'passt nicht', unbekannt: 'Steckdosen unbekannt' }[t.lade.stufe]), !an && t.erreichbar === false && baue('span.rot', {}, 'Akku reicht wohl nicht'))));
    const e = baue('div.fund' + (an ? '.an' : ''), { 'data-id': t.id }, kopf); if (!an) return e;
    const zeile = (klasse, sy, text, klein) => baue('li.ampel.' + klasse, {}, bild(sy), baue('span', {}, text, klein && baue('small', {}, klein)));
    e.append(baue('ul', {}, (mitZeiten || o.zeiten) && zeile(o.offen == null ? 'grau' : o.offen ? 'gruen' : 'rot', 'uhr', o.text, o.zeiten && `${o.zeiten} (laut OpenStreetMap)`),
      t.lade && zeile(lade[0], lade[1], t.lade.text, t.lade.stecker.length ? `Dort gibt es: ${t.lade.stecker.join(', ')}` : ''),
      zeile(reich.stufe, { gruen: 'ja', rot: 'nein', grau: 'frage' }[reich.stufe], reich.text), t.kunden && zeile('grau', 'frage', 'Nur für Kunden'), t.routeFehler && zeile('gelb', 'knapp', t.routeFehler)),
    baue('div.knopfpaar', {}, baue('button.haupt', { onclick: () => app.nimm(alsZiel(t)) }, KNOPF[z.zweck]), z.zweck === 'ziel' && baue('button.knopf.zu', { onclick: () => app.merke(alsZiel(t)), 'aria-label': 'Ort merken' }, bild('stern'))));
    return e;
  }
  function tippe(t) {
    if (modus === 'ergebnis') return waehle(t.id === wahl ? null : t.id);
    if (z.zweck !== 'ziel') return app.nimm(alsZiel(t));
    // Vorschlag angetippt: Karte und Auswahl zeigen
    const text = $('suche').value.trim(); if (text) speicher.suchen.merke(text);
    stoppe(); modus = 'ergebnis'; document.body.dataset.ergebnis = ''; anfrage = { text, abgeschickt: true, bereich: false }; $('suche').blur(); $('suche').value = t.name;
    treffer = [t, ...treffer.filter(x => x !== t)]; wahl = t.id; tafel.halb(); marken(); zeige(); karte.uebersicht([t.punkt]); rechneWege([t]);
  }

  // ---------- Liste ----------
  const eintrag = (symbol, ziel, tun = () => app.nimm(ziel)) => baue('button.eintrag', { onclick: tun }, bild(symbol), baue('span', {}, baue('b', {}, ziel.name), ziel.ort && baue('small', {}, ziel.ort)));
  const mitWeg = (e, name, weg) => baue('div.zeilepaar', {}, e, baue('button.knopf.zu', { onclick: () => { weg(); zeige(); }, 'aria-label': `${name} entfernen` }, bild('zu')));

  // Hinweis, wenn der Standort fehlt: worum gesucht wird und was man tun kann
  function standortHinweis() {
    const { mitteArt, name, zeit } = app.suchmitte(); if (mitteArt === 'gps' || !app.standortErlaubt()) return null;
    const verboten = app.ortung.fehler === 'verboten';
    const text = mitteArt === 'manuell' ? `Gesucht wird um ${name}.` : (verboten ? 'Der Standort ist nicht erlaubt (iPhone-Einstellungen, Datenschutz, Ortungsdienste). ' : 'Dein Standort ist gerade unbekannt. ')
      + (mitteArt === 'zuletzt' ? `Gesucht wird um deinen letzten bekannten Standort${zeit ? ` (${new Date(zeit).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })} Uhr)` : ''}.` : 'Gesucht wird um die Kartenmitte.');
    return baue('div.hinweis', {}, baue('p', {}, text), baue('div.reihe', {}, mitteArt === 'manuell'
      ? baue('button', { onclick: () => { z.bezug = null; neu(); } }, 'Aufheben')
      : baue('button', { onclick: async () => { try { await app.ortung.hole(); neu(); } catch (f) { app.melde(f.message); } } }, bild('mitte'), 'Standort suchen'),
    baue('button', { onclick: () => beginne('bezug') }, bild('ort'), 'Ort wählen')));
  }
  function neu() { if (modus === 'ergebnis') suche(anfrage); else zeige(); }

  function zeige() {
    if (z.fahrt) return;
    const { ziele } = speicher, l = [], roh = $('suche').value.trim(), klein = roh.toLowerCase(), passt = x => !klein || `${x.name} ${x.ort ?? ''}`.toLowerCase().includes(klein);
    const auswahl = antwort?.auswahlKategorien?.length ? baue('div.auswahl', { role: 'group', 'aria-label': 'Was meinst du?' }, baue('h3', {}, 'Was meinst du?'),
      baue('div.reihe', {}, ...antwort.auswahlKategorien.map(k => { const id = k.id ?? k, ka = kategorie(id); return ka && baue('button', { onclick: () => suche({ text: antwort.verstanden.ort ? `${ka.name} ${antwort.verstanden.ort}` : '', kategorie: id, name: ka.name, abgeschickt: true, bereich: !!anfrage.bereich }) }, bild(symbolFuer(id)), ka.name); }))) : null;
    const kopf = $('trefferkopf'); kopf.hidden = modus !== 'ergebnis';
    if (modus === 'ergebnis') {
      const wo = anfrage.bereich ? 'im Kartenausschnitt' : antwort?.verstanden?.ort ? `in ${antwort.verstanden.ort} und Umgebung` : antwort?.radius ? `im Umkreis von ${antwort.radius / 1000} km` : '';
      kopf.replaceChildren(!antwort ? 'Wird gesucht …' : treffer.length ? baue('b', {}, treffer.length === 1 ? '1 Treffer' : `${treffer.length} Treffer`) : antwort.auswahlKategorien?.length ? '' : baue('b', {}, 'Nichts gefunden'), antwort && (treffer.length || !antwort.auswahlKategorien?.length) ? ` ${wo}${!anfrage.bereich && !antwort.verstanden?.ort ? abText(bezug.mitteArt, bezug.name) : ''}` : '');
    }
    if (z.zweck === 'start' && modus !== 'ergebnis') l.push(eintrag('mitte', { name: 'Mein Standort' }, () => app.nimm(null)));
    if (antwort?.verstanden?.korrigiert) l.push(baue('p.korrektur', {}, 'Gesucht nach ', baue('b', {}, antwort.verstanden.korrigiert), roh && modus === 'tippen' ? ` statt „${roh}“` : ''));
    if (auswahl) l.push(auswahl);
    if (modus === 'ergebnis') {
      l.push(...treffer.map(eintragVon));
      if (antwort) l.push(...antwort.hinweise.filter(h => h !== 'Nichts gefunden.').map(h => baue('p.klein.fuss', {}, h)));
      if (antwort && antwort.verstanden?.ort == null) l.push(standortHinweis());
      if (antwort && treffer.length) l.push(baue('p.klein.fuss', {}, 'Orte © OpenStreetMap-Mitwirkende (ODbL)', antwort.quellen?.some(q => q !== 'Ortsverzeichnis') ? `, Suche: ${antwort.quellen.filter(q => q !== 'Ortsverzeichnis').join(', ')}` : ''));
    } else {
      // Eigene Orte zuerst, dann die gefundenen
      const gruppe = (titel, symbol, liste, weg) => { const da = liste.filter(passt); if (da.length) l.push(baue('h3', {}, titel), ...da.map(x => (weg ? mitWeg(eintrag(symbol, x), x.name, () => weg(x)) : eintrag(symbol, x)))); };
      if (klein) gruppe('Meine Orte', 'haus', [ziele.zuhause(), ziele.schule(), ziele.training()].filter(Boolean));
      else {
        const v = ziele.vorschlaege(); // was um diese Zeit üblich ist
        if (v.length) l.push(baue('h3', {}, 'Wie sonst um diese Zeit'), ...v.slice(0, 2).map(m => mitWeg(eintrag('uhr', { ...m.ziel, ort: `Meist ${TAG[m.wochentag]} gegen ${String(Math.floor(m.minute / 60)).padStart(2, '0')}:${String(m.minute % 60).padStart(2, '0')}` }, () => app.nimm(m.ziel)), m.ziel.name, () => ziele.vergissMuster(m.ziel.punkt))));
      }
      if (klein) gruppe('Favoriten', 'stern', ziele.favoriten(), x => ziele.entferneFavorit(x.punkt));
      if (modus === 'tippen') {
        if (antwort) { if (treffer.length) l.push(baue('h3', {}, 'Gefunden'), ...treffer.slice(0, 12).map(eintragVon)); l.push(...antwort.hinweise.map(h => baue('p.klein.fuss', {}, h))); }
        else l.push(baue('p.klein.fuss', {}, 'Wird gesucht …'));
      }
      if (!klein) {
        const hin = standortHinweis(); if (hin && ($('suchezu').hidden === false || app.ortung.fehler)) l.push(hin);
        gruppe('Favoriten', 'stern', ziele.favoriten(), x => ziele.entferneFavorit(x.punkt));
        const su = speicher.suchen.liste().slice(0, 6);
        if (su.length && z.zweck !== 'bezug') l.push(baue('h3', {}, 'Letzte Suchen'), ...su.map(x => mitWeg(eintrag('suche', { name: x.text }, () => { $('suche').value = x.text; suche({ text: x.text, abgeschickt: true }); }), x.text, () => speicher.suchen.entferne(x.text))));
      }
      if (modus !== 'tippen' || !treffer.length) gruppe('Letzte Ziele', 'uhr', ziele.letzte(), x => ziele.vergiss(x.punkt));
      if (!l.length) l.push(baue('p.klein', { style: 'padding:18px 0' }, 'Hier stehen später deine letzten Ziele. Du kannst auch auf die Karte tippen, um ein Ziel zu wählen.'));
    }
    $('liste').replaceChildren(...l.filter(Boolean));
  }

  return {
    beginne, schliesse, raeume, zeige, stoppe,
    get modus() { return modus; },
    karteVerschoben() { // nur nach dem Finger, nie nach unserer eigenen Kamera
      if (app.ansicht() !== 'start' || z.fahrt || tafel.stufe === 'gross') return;
      if (modus === 'ergebnis') $('hiersuchen').hidden = !antwort || !(antwort.verstanden?.kategorie || antwort.verstanden?.text || anfrage.text);
      $('zumstandort').hidden = !z.ort && app.ortung.fehler === 'verboten';
    },
  };
}
