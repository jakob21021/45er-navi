// Kleine Helfer für die Oberfläche: Elemente, Blätter von unten, Zähler, Auswahl, Pfeile auf dem Schild.
export const $ = id => document.getElementById(id);

// baue('button.eintrag', { onclick }, 'Text', kind, ...)
export function baue(art, eigenschaften = {}, ...kinder) {
  const [name, ...klassen] = art.split('.'), e = document.createElement(name);
  if (klassen.length) e.className = klassen.join(' ');
  if (name === 'button') e.type = 'button';
  for (const [k, w] of Object.entries(eigenschaften)) if (k in e) e[k] = w; else e.setAttribute(k, w);
  e.append(...kinder.filter(k => k != null && k !== false));
  return e;
}
export function bild(name, klasse = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  if (klasse) s.setAttribute('class', klasse);
  s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + name); s.append(u);
  return s;
}

const ruhig = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Blätter ----------
export function oeffne(id) { const b = $(id); b.classList.remove('geht'); b.style.transform = ''; if (!b.open) b.showModal(); b.scrollTop = 0; return b; }
export function schliesse(id) {
  const b = $(id); if (!b.open || b.classList.contains('geht')) return;
  if (ruhig.matches) return b.close();
  b.style.transform = ''; b.classList.add('geht');
  const fertig = () => { clearTimeout(uhr); if (b.classList.contains('geht')) { b.classList.remove('geht'); b.close(); } };
  const uhr = setTimeout(fertig, 340);
}
export function richteBlaetterEin() {
  for (const b of document.querySelectorAll('dialog.blatt')) {
    b.addEventListener('cancel', e => { e.preventDefault(); schliesse(b.id); });
    b.addEventListener('click', e => { // Tipp neben das Blatt
      if (e.target !== b) return;
      const r = b.getBoundingClientRect();
      if (e.clientY < r.top || e.clientX > r.right || e.clientX < r.left) schliesse(b.id);
    });
    b.querySelector('[data-blattzu]')?.addEventListener('click', () => schliesse(b.id));
    const kopf = b.querySelector('header'); if (!kopf) continue;
    ziehbar(kopf, { start: () => { b.style.transition = 'none'; return 0; }, zieh: y => { b.style.transform = `translateY(${Math.max(0, y)}px)`; },
      ende: (y, v) => { b.style.transition = ''; if (y > 130 || (v > 500 && y > 10)) { b.getBoundingClientRect(); schliesse(b.id); } else b.style.transform = ''; } });
  }
}

// Senkrecht ziehen, 1:1 am Finger. ende bekommt Weg und Tempo in px/s
export function ziehbar(el, { start, zieh, ende }) {
  let von = null, basis = 0, spur = [], aktiv = false;
  el.addEventListener('pointerdown', e => { if (e.target.closest('button[data-blattzu]') || e.button) return; von = e.clientY; aktiv = false; spur = [[e.timeStamp, e.clientY]]; });
  el.addEventListener('pointermove', e => {
    if (von == null) return;
    if (!aktiv) { if (Math.abs(e.clientY - von) < 8) return; aktiv = true; von = e.clientY; el.setPointerCapture(e.pointerId); basis = start(); }
    spur.push([e.timeStamp, e.clientY]); if (spur.length > 6) spur.shift();
    zieh(basis + e.clientY - von);
  });
  const los = e => {
    if (von == null) return;
    const y = basis + e.clientY - von, [t0, y0] = spur[0], v = (e.clientY - y0) / Math.max(1, e.timeStamp - t0) * 1000;
    von = null; if (!aktiv) return;
    el.addEventListener('click', k => { k.stopPropagation(); k.preventDefault(); }, { capture: true, once: true }); setTimeout(() => el.dispatchEvent(new Event('click')), 0);
    ende(y, v);
  };
  el.addEventListener('pointerup', los); el.addEventListener('pointercancel', los);
}

// Feder ohne Nachschwingen, jederzeit abbrechbar und mit übernommenem Tempo
export function feder(setze) {
  let x = 0, v = 0, ziel = 0, bild = null, zeit = 0;
  const takt = t => {
    const dt = Math.min(.032, (t - zeit) / 1000 || .016); zeit = t;
    const w = 2 * Math.PI / .36; // Ansprechzeit 0,36 s
    for (let i = 0; i < 4; i++) { const a = w * w * (ziel - x) - 2 * w * v; v += a * dt / 4; x += v * dt / 4; }
    if (Math.abs(ziel - x) < .4 && Math.abs(v) < 6) { x = ziel; v = 0; bild = null; } else bild = requestAnimationFrame(takt);
    setze(x);
  };
  return {
    get wert() { return x; },
    halt() { cancelAnimationFrame(bild); bild = null; v = 0; },
    springe(n) { this.halt(); x = ziel = n; setze(x); },
    zu(n, tempo = 0) { if (ruhig.matches) return this.springe(n); ziel = n; v = tempo || v; if (bild == null) { zeit = performance.now(); bild = requestAnimationFrame(takt); } },
  };
}

// ---------- Auswahl und Zähler ----------
export function auswahl(id, wert, beiWahl) {
  const e = $(id);
  const zeige = w => { for (const b of e.children) b.setAttribute('aria-pressed', String(b.dataset.wert === w)); };
  zeige(wert);
  e.onclick = k => { const b = k.target.closest('button'); if (b) { zeige(b.dataset.wert); beiWahl(b.dataset.wert); } };
}
export function zaehler(id, { wert, min, max, schritt = 1, text, name, beiWahl, gesperrt = false }) {
  let w = wert; const aus = baue('output');
  const knopf = (d, was) => baue('button', { onclick: () => { w = Math.min(max, Math.max(min, (w ?? 10) + d)); zeige(); beiWahl(w); }, 'aria-label': `${name}: ${was}` }, bild(d < 0 ? 'minus' : 'plus'));
  const weniger = knopf(-schritt, 'weniger'), mehr = knopf(schritt, 'mehr');
  const zeige = () => { aus.textContent = text(w); weniger.disabled = gesperrt || w <= min; mehr.disabled = gesperrt || w >= max; };
  zeige(); $(id).replaceChildren(weniger, aus, mehr);
}

// ---------- Pfeile auf dem Schild ----------
const BOGEN = { 9: 45, 10: 90, 11: 135, 12: 180, 13: -180, 14: -135, 15: -90, 16: -45, 18: 45, 19: -45, 20: 45, 21: -45, 23: 30, 24: -30, 37: 30, 38: -30 };
export function pfeil(h) {
  const art = h?.art ?? 8;
  if (art >= 4 && art <= 6) return h.zwischen != null
    ? '<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="4" fill="currentColor"/>'
    : '<path d="M12 46V4" /><path d="M12 7h27v20H12" stroke-width="3"/><path d="M12 7h9v10h9V7h9v10h-9v10h-9V17h-9z" fill="currentColor" stroke="none"/>';
  if (art === 26) return `<circle cx="24" cy="19" r="14"/><path d="M24 33v14"/><text x="24" y="27" text-anchor="middle" font-size="22" font-weight="700" font-family="DIN Alternate,Bahnschrift,sans-serif" fill="currentColor" stroke="none">${Number(h.ausfahrt) || ''}</text>`;
  const w = BOGEN[art] || 0;
  if (Math.abs(w) === 180) return `<g ${w > 0 ? '' : 'transform="matrix(-1 0 0 1 48 0)"'}><path d="M12 46V19a10 10 0 0 1 20 0v10"/><path d="M21 28h22L32 42z" fill="currentColor" stroke="none"/></g>`;
  if (!w) return '<path d="M24 46V18"/><path d="M10 21 24 3l14 18z" fill="currentColor" stroke="none"/>';
  // Schaft hoch, dann in Fahrtrichtung knicken; bei scharfen Kurven knickt er weiter oben, damit die Spitze Platz hat
  const r = w * Math.PI / 180, dx = Math.sin(r), dy = -Math.cos(r), scharf = Math.abs(w) > 100, x = 24 - Math.sign(w) * (scharf ? 13 : Math.min(9, Math.abs(dx) * 10)), y = scharf ? 10 : Math.abs(w) > 60 ? 22 : 27, n = v => v.toFixed(1);
  const ex = x + dx * (scharf ? 18 : 13), ey = y + dy * (scharf ? 18 : Math.abs(w) > 60 ? 13 : 9), halb = scharf ? 10 : 12;
  return `<path d="M${n(x)} 46V${y}L${n(ex)} ${n(ey)}" stroke-linejoin="round"/><g transform="translate(${n(ex)} ${n(ey)}) rotate(${w})"><path d="M-${halb} 1 0-15 ${halb} 1z" fill="currentColor" stroke="none"/></g>`;
}
