// Zeitregeln aus OpenStreetMap: opening_hours und die Bedingungen aus maxspeed:conditional.
// Gelesen wird nur der übliche Teil der Schreibweise. Alles andere ergibt „unbekannt“ (null), nie eine Vermutung.
// Ortszeit ist immer Europe/Berlin, Feiertage und Schulferien gelten für Nordrhein-Westfalen.

const TAG = 86400000, STUNDE = 3600000;

// ---------- Kalender ----------
// EU-Sommerzeit: letzter Sonntag im März bis letzter Sonntag im Oktober, jeweils 01:00 UTC
const letzterSonntag = (jahr, monat) => {
  const t = Date.UTC(jahr, monat + 1, 0, 1);
  return t - new Date(t).getUTCDay() * TAG;
};
const versatz = t => {
  const j = new Date(t).getUTCFullYear();
  return (t >= letzterSonntag(j, 2) && t < letzterSonntag(j, 9) ? 2 : 1) * STUNDE;
};

// Zeitstempel -> Tag (Zahl der Tage seit 1970, Berliner Kalender) und Minute des Tages
function ortszeit(zeit) {
  const t = zeit + versatz(zeit);
  return { tag: Math.floor(t / TAG), minute: (((t % TAG) + TAG) % TAG) / 60000 };
}
function zeitstempel(tag, minute) {
  const t = tag * TAG + minute * 60000, a = t - versatz(t);
  return t - versatz(a);
}

const alsTag = (j, m, d) => Date.UTC(j, m - 1, d) / TAG;

function ostern(j) { // Gaußsche Osterformel
  const a = j % 19, b = Math.floor(j / 100), c = j % 100, h = (19 * a + b - (b >> 2) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return alsTag(j, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
}

// Gesetzliche Feiertage NRW (Feiertagsgesetz NW)
export function istFeiertag(tag) {
  const d = new Date(tag * TAG), j = d.getUTCFullYear();
  const fest = [[1, 1], [5, 1], [10, 3], [11, 1], [12, 25], [12, 26]];
  if (fest.some(([m, t]) => d.getUTCMonth() + 1 === m && d.getUTCDate() === t)) return true;
  // Karfreitag, Ostermontag, Christi Himmelfahrt, Pfingstmontag, Fronleichnam
  return [-2, 1, 39, 50, 60].includes(tag - ostern(j));
}

// Schulferien NRW. Quelle: Schulministerium NRW, „Ferienordnung für Nordrhein-Westfalen für die Schuljahre bis 2029/30“
// https://www.schulministerium.nrw/ferienordnung-fuer-nordrhein-westfalen-fuer-die-schuljahre-bis-202930 (abgerufen 2026-12-22)
// Bewegliche Ferientage legt jede Schule selbst fest, sie fehlen hier.
const FERIEN = [
  ['2026-07-20', '2026-09-01'], ['2026-10-17', '2026-10-31'], ['2026-12-23', '2027-01-06'], ['2027-03-22', '2027-04-03'], ['2027-05-18', '2027-05-18'],
  ['2027-07-19', '2027-08-31'], ['2027-10-23', '2027-11-06'], ['2027-12-24', '2028-01-08'], ['2028-04-10', '2028-04-22'],
  ['2028-07-10', '2028-08-22'], ['2028-10-23', '2028-11-04'], ['2028-12-21', '2029-01-05'], ['2029-03-26', '2029-04-07'], ['2029-05-22', '2029-05-22'],
  ['2029-07-02', '2029-08-14'], ['2029-10-15', '2029-10-27'], ['2029-12-20', '2030-01-04'], ['2030-04-15', '2030-04-27'],
  ['2030-06-24', '2030-08-06'],
].map(p => p.map(s => Date.parse(s) / TAG));

// true/false, null = für diesen Tag haben wir keine amtlichen Termine
export function istSchulferien(tag) {
  if (tag < FERIEN[0][0] || tag > FERIEN.at(-1)[1]) return null;
  return FERIEN.some(([a, b]) => tag >= a && tag <= b);
}

// ---------- Lesen ----------
const WT = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONAT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ZEICHEN = new RegExp(`\\s*(24/7|\\d{1,2}:\\d{2}|\\d+|${WT.join('|')}|PH|SH|${MONAT.join('|')}|off|closed|open|[-,;:])\\s*`, 'y');

function zerlege(text) {
  const t = text.replace(/[–—]/g, '-').trim(), aus = [];
  ZEICHEN.lastIndex = 0;
  while (ZEICHEN.lastIndex < t.length) {
    const m = ZEICHEN.exec(t);
    if (!m) return null;
    aus.push(m[1]);
  }
  return aus;
}

const istTag = x => WT.includes(x) || x === 'PH' || x === 'SH';
const istMonat = x => MONAT.includes(x);
const istUhr = x => /^\d{1,2}:\d{2}$/.test(x ?? '');
const istZahl = x => /^\d{1,2}$/.test(x ?? '');
const inMinuten = x => { const [h, m] = x.split(':').map(Number); return m < 60 ? h * 60 + m : NaN; };

// Text -> Liste von Regeln, null = nicht sicher lesbar
function lese(text) {
  const z = zerlege(text);
  if (!z?.length) return null;
  const regeln = [];
  let i = 0, dazu = false;
  while (i < z.length) {
    const r = { dazu, monate: [], tage: [], zeiten: [], aus: false };
    const anfang = i;
    if (z[i] === '24/7') i++;
    else {
      while (istMonat(z[i])) {
        const m1 = MONAT.indexOf(z[i++]) + 1;
        let von = m1 * 100 + 1, bis = m1 * 100 + 31, mitTag = false;
        if (istZahl(z[i])) { von = bis = m1 * 100 + Number(z[i++]); mitTag = true; }
        if (z[i] === '-') {
          i++;
          if (istMonat(z[i])) {
            const m2 = MONAT.indexOf(z[i++]) + 1;
            if (istZahl(z[i])) bis = m2 * 100 + Number(z[i++]);
            else if (mitTag) return null;
            else bis = m2 * 100 + 31;
          } else if (mitTag && istZahl(z[i])) bis = m1 * 100 + Number(z[i++]);
          else return null;
        }
        r.monate.push([von, bis]);
        if (z[i] === ',' && istMonat(z[i + 1])) i++;
      }
      if (r.monate.length && z[i] === ':') i++;
      while (istTag(z[i])) {
        const gruppe = []; // innerhalb „oder“, mehrere Gruppen nacheinander „und“
        for (;;) {
          const a = z[i++];
          if (z[i] === '-') {
            const von = WT.indexOf(a), bis = WT.indexOf(z[i + 1]);
            if (von < 0 || bis < 0) return null;
            for (let k = von; ; k = (k + 1) % 7) { gruppe.push(k); if (k === bis) break; }
            i += 2;
          } else gruppe.push(WT.includes(a) ? WT.indexOf(a) : a);
          if (z[i] === ',' && istTag(z[i + 1])) i++; else break;
        }
        r.tage.push(gruppe);
      }
      while (istUhr(z[i])) {
        if (z[i + 1] !== '-' || !istUhr(z[i + 2])) return null;
        const a = inMinuten(z[i]); let b = inMinuten(z[i + 2]);
        if (b <= a) b += 1440; // über Mitternacht
        if (!(a < 1440 && b <= 2880)) return null;
        r.zeiten.push([a, b]);
        i += 3;
        if (z[i] === ',' && istUhr(z[i + 1])) i++;
      }
    }
    if (z[i] === 'off' || z[i] === 'closed') { r.aus = true; i++; } else if (z[i] === 'open') i++;
    if (i === anfang) return null;
    regeln.push(r);
    if (i === z.length) break;
    if (z[i] !== ';' && z[i] !== ',') return null;
    dazu = z[i++] === ',';
  }
  return regeln;
}

// ---------- Auswerten ----------
const inBereich = (md, [a, b]) => a <= b ? md >= a && md <= b : md >= a || md <= b;

// Gilt die Regel an diesem Tag? annahme = Ferien ja/nein, wenn wir es nicht wissen
function passtTag(r, tag, annahme) {
  const d = new Date(tag * TAG), wt = (d.getUTCDay() + 6) % 7;
  if (r.monate.length && !r.monate.some(b => inBereich((d.getUTCMonth() + 1) * 100 + d.getUTCDate(), b))) return false;
  return r.tage.every(g => g.some(x => x === 'PH' ? istFeiertag(tag) : x === 'SH' ? istSchulferien(tag) ?? annahme : x === wt));
}

function ohne(liste, [a, b]) {
  return liste.flatMap(([x, y]) => y <= a || x >= b ? [[x, y]] : [[x, a], [b, y]].filter(([p, q]) => q > p));
}

// Offene Zeiten eines Tages in Minuten (über 1440 = bis in den nächsten Tag)
function zeitenAm(regeln, tag, annahme) {
  let offen = [];
  for (const r of regeln) {
    if (!passtTag(r, tag, annahme)) continue;
    const z = r.zeiten.length ? r.zeiten : [[0, 1440]];
    if (r.aus) offen = r.zeiten.length ? z.reduce(ohne, offen) : [];
    else offen = r.dazu ? [...offen, ...z] : z;
  }
  return offen;
}

function wertBei(regeln, tag, minute) {
  const bei = annahme => zeitenAm(regeln, tag, annahme).some(([a, b]) => minute >= a && minute < b)
    || zeitenAm(regeln, tag - 1, annahme).some(([a, b]) => minute + 1440 >= a && minute + 1440 < b);
  const a = bei(false);
  return a === bei(true) ? a : null;
}

const gelesen = new Map();
const SICHT = 14; // Tage, in denen nach dem nächsten Wechsel gesucht wird

// -> { offen: true | false | null, wechsel: ms | null }
export function gilt(regel, zeit) {
  const unbekannt = { offen: null, wechsel: null };
  if (typeof regel !== 'string' || !Number.isFinite(zeit)) return unbekannt;
  if (!gelesen.has(regel)) {
    if (gelesen.size > 500) gelesen.clear();
    gelesen.set(regel, lese(regel));
  }
  const regeln = gelesen.get(regel);
  if (!regeln) return unbekannt;
  const jetzt = ortszeit(zeit), offen = wertBei(regeln, jetzt.tag, jetzt.minute);
  if (offen === null) return unbekannt;

  const grenzen = [...new Set([0, ...regeln.flatMap(r => r.zeiten.flat().map(m => m % 1440))])].sort((a, b) => a - b);
  for (let d = 0; d <= SICHT; d++) {
    for (const g of grenzen) {
      const t = zeitstempel(jetzt.tag + d, g);
      if (t > zeit && wertBei(regeln, jetzt.tag + d, g) !== offen) return { offen, wechsel: t };
    }
  }
  return { offen, wechsel: null };
}
