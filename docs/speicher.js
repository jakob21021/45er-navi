// Alles, was sich die App merkt. Bleibt nur auf dem Gerät (localStorage), nichts geht ins Internet.
// Punkt = [Längengrad, Breitengrad], Zeitstempel in ms, Strecken in Metern, Dauer in Sekunden.

const VOR = 'navi.';                       // trennt von anderen Seiten unter derselben Adresse
const ALTE = ['vmax', 'ton', 'faktor'];    // Schlüssel der ersten Version
const MAX_LETZTE = 10, MAX_HAEUFIG = 50, MAX_FAHRTEN = 2000, MAX_HISTORIE = 200;
const MAX_SUCHEN = 20, MAX_ZEITEN = 30;
// Wiederkehrend: mindestens 3 Fahrten am selben Wochentag zu ähnlicher Zeit, in den letzten 10 Wochen
const MUSTER_MIN = 3, MUSTER_ALTER = 70 * 864e5, MUSTER_SPANNE = 60, VORSCHLAG_FENSTER = 90; // Minuten
export const VERFALL_FAHRT = 3 * 3600e3;   // eine unterbrochene Fahrt wird 3 Stunden lang angeboten
const MAX_IMPORT = 2e6;                    // Zeichen

// ---------- Prüfen: gibt den bereinigten Wert zurück, bei Unsinn undefined ----------
const istZahl = (x, min = -Infinity, max = Infinity) => Number.isFinite(x) && x >= min && x <= max;
const istObjekt = x => !!x && typeof x === 'object' && !Array.isArray(x);
const istPunkt = p => Array.isArray(p) && p.length === 2 && istZahl(p[0], -180, 180) && istZahl(p[1], -90, 90);
const text = (x, max = 200) => typeof x === 'string' ? x.slice(0, max) : '';
const liste = (pruefe, max) => x => Array.isArray(x) ? x.map(pruefe).filter(e => e !== undefined).slice(0, max) : undefined;
const zahl = (min, max) => x => istZahl(x, min, max) ? x : undefined;
const jaNein = x => typeof x === 'boolean' ? x : undefined;

const ziel = x => istObjekt(x) && istPunkt(x.punkt) ? { name: text(x.name) || 'Ziel', ...(x.ort ? { ort: text(x.ort) } : {}), punkt: [...x.punkt] } : undefined;
const zielOderNichts = x => x === null ? null : ziel(x);
const oft = x => {
  const z = ziel(x), zeiten = Array.isArray(x?.zeiten) ? x.zeiten.filter(t => istZahl(t, 0)).slice(-MAX_ZEITEN) : [];
  return z && { ...z, anzahl: istZahl(x.anzahl, 1) ? x.anzahl : 1, zeit: istZahl(x.zeit) ? x.zeit : 0, ...(zeiten.length ? { zeiten } : {}) };
};
const anfrage = x => istObjekt(x) && text(x.text).trim() ? { text: text(x.text).trim(), zeit: istZahl(x.zeit) ? x.zeit : 0 } : undefined;
const sperre = x => istObjekt(x) && istPunkt(x.punkt) ? { id: text(x.id, 40), punkt: [...x.punkt], radius: istZahl(x.radius, 5, 2000) ? x.radius : 30, notiz: text(x.notiz), zeit: istZahl(x.zeit) ? x.zeit : 0 } : undefined;

// Fahrtenbuch: nur diese Zahlen. Alles andere (vor allem GPS-Punkte) wird verworfen.
function fahrtEintrag(x) {
  if (!istObjekt(x) || !istZahl(x.zeit, 0) || !istZahl(x.meter, 0, 1e6) || !istZahl(x.dauer, 0, 86400)) return undefined;
  const e = { zeit: x.zeit, meter: Math.round(x.meter), dauer: Math.round(x.dauer) };
  if (istZahl(x.prognoseDauer, 0, 86400)) e.prognoseDauer = Math.round(x.prognoseDauer);
  for (const k of ['prognoseProzent', 'echtProzent']) if (istZahl(x[k], 0, 100)) e[k] = x[k]; // verbrauchte Akku-Prozentpunkte
  return e;
}

const PRUEFER = {
  vmax: zahl(6, 45), ton: jaNein, faktor: zahl(0.5, 2),
  einstellungen: x => istObjekt(x) ? x : undefined,
  zuhause: zielOderNichts, schule: zielOderNichts, training: zielOderNichts,
  suchen: liste(anfrage, MAX_SUCHEN),
  favoriten: liste(ziel, 100), letzte: liste(ziel, MAX_LETZTE), haeufig: liste(oft, MAX_HAEUFIG),
  sperren: liste(sperre, 200),
  parkplatz: x => istObjekt(x) && istPunkt(x.punkt) ? { punkt: [...x.punkt], zeit: istZahl(x.zeit) ? x.zeit : 0 } : undefined,
  aktiv: x => istObjekt(x) && istZahl(x.zeit) && ziel(x.ziel) ? x : undefined,
  akkustand: x => istObjekt(x) && (istZahl(x.prozent, 0, 100) || istZahl(x.km, 0, 500)) ? x : undefined,
  historie: x => Array.isArray(x) ? x.slice(-MAX_HISTORIE) : istObjekt(x) ? x : undefined, // Aufbau bestimmt reichweite.js
  fahrtenbuchAn: jaNein,
  fahrten: x => Array.isArray(x) ? x.map(fahrtEintrag).filter(Boolean).slice(-MAX_FAHRTEN) : undefined,
};

const nah = (a, b) => Math.abs(a[0] - b[0]) < 3e-4 && Math.abs(a[1] - b[1]) < 2e-4; // rund 20 m

// Wiederkehrende Fahrten zu einem Ziel: { wochentag 0 = Sonntag, minute ab Mitternacht, anzahl }
function muster(zeiten, jetzt) {
  const tage = new Map(); // Wochentag -> Uhrzeiten, je Datum nur eine
  for (const t of zeiten) {
    if (jetzt - t > MUSTER_ALTER) continue;
    const d = new Date(t), tag = tage.get(d.getDay()) || tage.set(d.getDay(), new Map()).get(d.getDay());
    tag.set(d.toDateString(), d.getHours() * 60 + d.getMinutes());
  }
  const aus = [];
  for (const [wochentag, je] of tage) {
    const m = [...je.values()].sort((a, b) => a - b);
    let beste = [];
    for (let i = 0; i < m.length; i++) { const g = m.filter(x => x >= m[i] && x - m[i] <= MUSTER_SPANNE); if (g.length > beste.length) beste = g; }
    if (beste.length >= MUSTER_MIN) aus.push({ wochentag, minute: beste[beste.length >> 1], anzahl: beste.length });
  }
  return aus;
}

// ---------- Wochen und Monate (Ortszeit) ----------
export function monat(zeit) { const d = new Date(zeit); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
export function woche(zeit) { // ISO-Kalenderwoche, Montag zuerst
  const d = new Date(zeit), t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const jahr = t.getUTCFullYear(), nr = Math.ceil(((t - Date.UTC(jahr, 0, 1)) / 864e5 + 1) / 7);
  return `${jahr}-W${String(nr).padStart(2, '0')}`;
}

function summe(fahrten) {
  let meter = 0, dauer = 0, pd = 0, ed = 0, pa = 0, ea = 0, na = 0;
  for (const f of fahrten) {
    meter += f.meter; dauer += f.dauer;
    if (f.prognoseDauer > 0) { pd += f.prognoseDauer; ed += f.dauer; }
    if (f.prognoseProzent != null && f.echtProzent != null) { pa += f.prognoseProzent; ea += f.echtProzent; na++; }
  }
  return {
    fahrten: fahrten.length, km: Math.round(meter / 100) / 10, dauer,
    schnitt: dauer ? Math.round(meter / dauer * 36) / 10 : null, // km/h
    zeitAbweichung: pd ? Math.round((ed / pd - 1) * 100) : null, // % länger (+) als vorhergesagt
    akku: na ? { fahrten: na, prognose: Math.round(pa * 10) / 10, echt: Math.round(ea * 10) / 10 } : null,
  };
}

function gruppiert(fahrten, schluessel) {
  const g = new Map();
  for (const f of fahrten) { const k = schluessel(f.zeit); (g.get(k) || g.set(k, []).get(k)).push(f); }
  return [...g].sort((a, b) => b[0].localeCompare(a[0])).map(([zeitraum, l]) => ({ zeitraum, ...summe(l) })); // neueste zuerst
}

// ---------- Der Speicher ----------
// lager: etwas wie localStorage (darf fehlen oder bei jedem Zugriff scheitern), jetzt: Uhr für Tests
export function baueSpeicher(lager, jetzt = Date.now) {
  const ersatz = new Map(); // was nicht auf die Platte ging, lebt bis zum Schließen der App hier
  let fehler = lager ? null : 'Der Speicher ist gesperrt. Nichts bleibt nach dem Schließen erhalten.';

  const roh = k => { if (ersatz.has(k)) return ersatz.get(k); try { return lager?.getItem(k) ?? null; } catch { fehler = 'Der Speicher lässt sich nicht lesen.'; return null; } };
  const alleSchluessel = () => {
    const s = new Set(ersatz.keys());
    try { for (let i = 0; i < lager.length; i++) s.add(lager.key(i)); } catch { /* gesperrt */ }
    return [...s];
  };
  function entferne(k) {
    ersatz.delete(k);
    try { lager?.removeItem(k); return !!lager; } catch { ersatz.set(k, null); return false; }
  }
  function platzSchaffen() { // nur wegwerfen, was sich neu holen lässt
    let frei = false;
    for (const k of alleSchluessel()) if (k.startsWith('profil-')) frei = entferne(k) || frei;
    const a = lies('aktiv', null);
    if (a?.strecke) { delete a.strecke; try { lager.setItem(VOR + 'aktiv', JSON.stringify(a)); frei = true; } catch { /* bleibt voll */ } }
    return frei;
  }
  function schreibe(k, wert, nochmal = true) {
    try {
      if (!lager) throw new Error('gesperrt');
      lager.setItem(k, wert); ersatz.delete(k); fehler = null; return true;
    } catch {
      if (nochmal && lager && platzSchaffen()) return schreibe(k, wert, false);
      ersatz.set(k, wert); fehler = 'Speichern klappt nicht (voll oder gesperrt). Änderungen gehen beim Schließen verloren.';
      return false;
    }
  }

  function lies(schluessel, standard) {
    let text = roh(VOR + schluessel), alt = false;
    if (text === null && ALTE.includes(schluessel)) { text = roh(schluessel); alt = text !== null; }
    if (text === null) return standard;
    let wert;
    try { wert = JSON.parse(text); } catch { return standard; }
    const pruefe = PRUEFER[schluessel];
    if (pruefe) wert = pruefe(wert);
    else if (standard != null && (typeof wert !== typeof standard || Array.isArray(wert) !== Array.isArray(standard))) return standard;
    if (wert === undefined || (wert === null && !pruefe)) return standard;
    if (alt) schreibe(VOR + schluessel, JSON.stringify(wert)); // alten Wert übernehmen
    return wert;
  }
  // true = dauerhaft gespeichert
  function setze(schluessel, wert) {
    if (wert === undefined) return loesche(schluessel);
    const pruefe = PRUEFER[schluessel], sauber = pruefe ? pruefe(wert) : wert;
    if (sauber === undefined) return false; // ungültige Werte überschreiben nichts
    return schreibe(VOR + schluessel, JSON.stringify(sauber));
  }
  function loesche(schluessel) {
    if (ALTE.includes(schluessel)) entferne(schluessel);
    return entferne(VOR + schluessel);
  }

  // ---------- Ziele ----------
  const ziele = {
    zuhause: () => lies('zuhause', null), setzeZuhause: z => z ? setze('zuhause', z) : loesche('zuhause'),
    schule: () => lies('schule', null), setzeSchule: z => z ? setze('schule', z) : loesche('schule'),
    training: () => lies('training', null), setzeTraining: z => z ? setze('training', z) : loesche('training'),
    favoriten: () => lies('favoriten', []),
    neuerFavorit: z => !!ziel(z) && setze('favoriten', [...ziele.favoriten().filter(f => !nah(f.punkt, z.punkt)), z]),
    entferneFavorit: punkt => setze('favoriten', ziele.favoriten().filter(f => !nah(f.punkt, punkt))),
    letzte: () => lies('letzte', []),
    // beim Losfahren aufrufen: pflegt "letzte" und "häufige"
    merke(z) {
      if (!ziel(z)) return false;
      setze('letzte', [z, ...ziele.letzte().filter(f => !nah(f.punkt, z.punkt))]);
      const alle = lies('haeufig', []), alt = alle.find(f => nah(f.punkt, z.punkt));
      const neu = { ...z, anzahl: (alt?.anzahl || 0) + 1, zeit: jetzt(), zeiten: [...(alt?.zeiten || []), jetzt()].slice(-MAX_ZEITEN) };
      const rest = alle.filter(f => f !== alt).sort((a, b) => b.anzahl - a.anzahl || b.zeit - a.zeit);
      return setze('haeufig', [neu, ...rest.slice(0, MAX_HAEUFIG - 1)]); // das neue Ziel fällt nie heraus
    },
    haeufige: (n = 5) => lies('haeufig', []).filter(z => z.anzahl > 1).sort((a, b) => b.anzahl - a.anzahl || b.zeit - a.zeit).slice(0, n),
    vergiss(punkt) { for (const k of ['letzte', 'haeufig']) setze(k, lies(k, []).filter(f => !nah(f.punkt, punkt))); },
    // Alle erkannten Muster, nur aus gemerkten Zielen: [{ ziel, wochentag, minute, anzahl }]
    wiederkehrende: () => lies('haeufig', []).flatMap(z => muster(z.zeiten || [], jetzt())
      .map(m => ({ ziel: { name: z.name, ...(z.ort ? { ort: z.ort } : {}), punkt: z.punkt }, ...m }))),
    // Was passt gerade? Gleicher Wochentag, höchstens 90 Minuten daneben
    vorschlaege(zeit = jetzt()) {
      const d = new Date(zeit), minute = d.getHours() * 60 + d.getMinutes();
      return ziele.wiederkehrende().filter(m => m.wochentag === d.getDay() && Math.abs(m.minute - minute) <= VORSCHLAG_FENSTER)
        .sort((a, b) => b.anzahl - a.anzahl || Math.abs(a.minute - minute) - Math.abs(b.minute - minute));
    },
    // Nur die Fahrzeiten vergessen, das Ziel bleibt
    vergissMuster: punkt => setze('haeufig', lies('haeufig', []).map(f => nah(f.punkt, punkt) ? { ...f, zeiten: [] } : f)),
  };

  // Letzte Suchanfragen, neueste zuerst
  const suchen = {
    liste: () => lies('suchen', []),
    merke(eingabe) {
      const a = anfrage({ text: eingabe, zeit: jetzt() });
      return !!a && setze('suchen', [a, ...suchen.liste().filter(x => x.text.toLowerCase() !== a.text.toLowerCase())]);
    },
    entferne: eingabe => setze('suchen', suchen.liste().filter(x => x.text !== eingabe)),
    loesche: () => loesche('suchen'),
  };

  const parkplatz = {
    merke: punkt => setze('parkplatz', { punkt, zeit: jetzt() }),
    lies: () => lies('parkplatz', null),
    loesche: () => loesche('parkplatz'),
  };

  // Persönlich gesperrte Stellen. liste() passt direkt in berechne(..., { gesperrt })
  const sperren = {
    liste: () => lies('sperren', []),
    neu({ punkt, radius, notiz }) {
      const s = sperre({ id: jetzt().toString(36) + Math.random().toString(36).slice(2, 6), punkt, radius, notiz, zeit: jetzt() });
      if (!s) return null;
      setze('sperren', [...sperren.liste(), s]); return s;
    },
    entferne: id => setze('sperren', sperren.liste().filter(s => s.id !== id)),
  };

  // Aktive Route: beim Fahren ab und zu sichern, nach Neustart anbieten
  const fahrt = {
    // daten: { ziel, start?, zwischen?, art?, vmax?, meter?, strecke? }
    sichere: daten => setze('aktiv', { ...daten, zeit: jetzt() }),
    lade(verfall = VERFALL_FAHRT) {
      const a = lies('aktiv', null);
      if (!a) return null;
      const alter = jetzt() - a.zeit;
      if (alter > verfall || alter < -300e3) { loesche('aktiv'); return null; }
      return a;
    },
    verwerfe: () => loesche('aktiv'),
  };

  const akku = {
    stand: () => lies('akkustand', null), // { prozent } oder { km }, dazu zeit
    setzeStand: s => setze('akkustand', { ...s, zeit: jetzt() }),
    historie: standard => lies('historie', standard),
    setzeHistorie: h => setze('historie', h),
  };

  // Fahrtenbuch: aus, bis der Nutzer es einschaltet. Ausschalten behält die Einträge.
  const fahrtenbuch = {
    an: () => lies('fahrtenbuchAn', false),
    schalte: ein => setze('fahrtenbuchAn', !!ein),
    eintraege: () => lies('fahrten', []),
    // { meter, dauer, zeit?, prognoseDauer?, prognoseProzent?, echtProzent? }
    trage(daten) {
      if (!fahrtenbuch.an()) return false;
      const e = fahrtEintrag({ zeit: jetzt(), ...daten });
      return !!e && setze('fahrten', [...fahrtenbuch.eintraege(), e]);
    },
    statistik() {
      const f = fahrtenbuch.eintraege();
      return { gesamt: summe(f), wochen: gruppiert(f, woche), monate: gruppiert(f, monat) };
    },
  };

  // Alles, was verrät, wohin gefahren wurde. Zuhause, Schule, Training, Favoriten, Parkplatz und Einstellungen bleiben.
  const loescheFahrten = () => ['fahrten', 'aktiv', 'letzte', 'haeufig', 'suchen'].map(loesche).every(Boolean);

  function loescheAlles() {
    const eigene = alleSchluessel().filter(k => k.startsWith(VOR) || k.startsWith('profil-') || ALTE.includes(k));
    const ok = eigene.map(entferne).every(Boolean);
    // auch die Kartenkacheln verraten, welche Gegend angesehen wurde
    globalThis.caches?.keys().then(n => n.filter(k => k.startsWith('45navi-kacheln')).forEach(k => caches.delete(k))).catch(() => {});
    return ok && !!lager;
  }

  // ---------- Sicherung als Datei ----------
  function exportiere() {
    const daten = {};
    for (const k of new Set([...Object.keys(PRUEFER), ...ALTE])) {
      if (k === 'aktiv') continue;
      const w = lies(k, undefined);
      if (w !== undefined) daten[k] = w;
    }
    return { name: `45er-navi-sicherung-${new Date(jetzt()).toISOString().slice(0, 10)}.json`,
      text: JSON.stringify({ app: '45er-navi', version: 1, daten }, null, 1) };
  }
  // Ersetzt die in der Datei enthaltenen Bereiche. Erst alles prüfen, dann schreiben.
  function importiere(inhalt) {
    const nein = f => ({ ok: false, fehler: f, uebernommen: [] });
    if (typeof inhalt !== 'string' || inhalt.length > MAX_IMPORT) return nein('Die Datei ist zu groß.');
    let j;
    try { j = JSON.parse(inhalt); } catch { return nein('Die Datei ist beschädigt.'); }
    if (j?.app !== '45er-navi' || j.version !== 1 || !istObjekt(j.daten)) return nein('Das ist keine Sicherung dieser App.');
    const gut = Object.entries(j.daten).filter(([k]) => k !== 'aktiv' && Object.hasOwn(PRUEFER, k))
      .map(([k, w]) => [k, PRUEFER[k](w)]).filter(([, w]) => w !== undefined);
    if (!gut.length) return nein('In der Datei steht nichts Brauchbares.');
    const ok = gut.map(([k, w]) => setze(k, w)).every(Boolean);
    return { ok, fehler: ok ? null : fehler, uebernommen: gut.map(([k]) => k) };
  }

  return { lies, setze, loesche, loescheFahrten, loescheAlles, exportiere, importiere,
    zustand: () => ({ dauerhaft: !fehler, fehler }),
    ziele, suchen, parkplatz, sperren, fahrt, akku, fahrtenbuch };
}

// ---------- Für die App ----------
let geraet = null;
try { geraet = globalThis.localStorage ?? null; } catch { /* Safari kann den Zugriff ganz verweigern */ }
export const speicher = baueSpeicher(geraet);

// Bittet den Browser, die Daten nicht von selbst zu löschen. Keine Garantie.
export const bleibeErhalten = async () => { try { return !!await navigator.storage?.persist?.(); } catch { return false; } };

// Sicherung weitergeben: Teilen-Menü (iPhone: "In Dateien sichern"), sonst Download. In einem Fingertipp aufrufen.
export async function speichereDatei(s = speicher) {
  const { name, text } = s.exportiere();
  const datei = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [datei] })) return navigator.share({ files: [datei] }).then(() => true, () => false);
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(datei), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
