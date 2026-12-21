// Das Auto auf der Karte: selbst gezeichneter, vereinfachter Rocks-e, ohne Logo.
// Es besteht aus waagerechten Scheiben, die übereinander schweben. Kippt die Karte, sieht man dadurch echte Seiten.
// Die Front zeigt nach oben (Norden). Maße in cm: 139 breit, 241 lang, 152 hoch.

export const FARBEN = [
  { id: 'gelb', name: 'Gelb', hell: '#ffd21f', dunkel: '#c99a00' },
  { id: 'grau', name: 'Grau', hell: '#9aa3ab', dunkel: '#666f77' },
  { id: 'weiss', name: 'Weiß', hell: '#f4f6f7', dunkel: '#b9c0c5' },
  { id: 'blau', name: 'Blau', hell: '#4aa3df', dunkel: '#22709f' },
  { id: 'rot', name: 'Rot', hell: '#e0483e', dunkel: '#9c2820' },
  { id: 'gruen', name: 'Grün', hell: '#6fbf73', dunkel: '#3d8542' },
];
export const findeFarbe = id => FARBEN.find(f => f.id === id) || FARBEN[0];

const scheibe = (hoehe, inhalt) => `<svg viewBox="-85 -135 170 270" style="transform:translateZ(calc(var(--cm) * ${hoehe}))" aria-hidden="true">${inhalt}</svg>`;
const kasten = (b, l, r, farbe, dy = 0, mehr = '') => `<rect x="${-b / 2}" y="${-l / 2 + dy}" width="${b}" height="${l}" rx="${r}" fill="${farbe}" ${mehr}/>`;

export function autoInnen(farbe) {
  const { hell, dunkel } = findeFarbe(farbe), s = [];
  // Weicher Schatten am Boden
  s.push(scheibe(0, `<defs><radialGradient id="s"><stop offset=".55" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><ellipse rx="84" ry="133" fill="url(#s)"/>`));
  // Räder und schwarze Schürze
  const rad = (x, y) => `<rect x="${x - 9}" y="${y - 26}" width="18" height="52" rx="6" fill="#111"/>`;
  for (const h of [8, 18]) s.push(scheibe(h, rad(-61, -78) + rad(61, -78) + rad(-61, 78) + rad(61, 78) + kasten(122, 232, 26, '#24272a')));
  for (const h of [28, 36]) s.push(scheibe(h, kasten(138, 240, 28, '#2e3235')));
  // Farbige Karosserie, vorn und hinten gleich geformt wie beim Vorbild
  for (const h of [44, 52, 60, 68]) s.push(scheibe(h, kasten(138, 236, 30, dunkel)));
  const licht = `<rect x="-58" y="-117" width="26" height="9" rx="4" fill="#fffbe6"/><rect x="32" y="-117" width="26" height="9" rx="4" fill="#fffbe6"/><rect x="-58" y="108" width="24" height="8" rx="4" fill="#e5261f"/><rect x="34" y="108" width="24" height="8" rx="4" fill="#e5261f"/>`;
  s.push(scheibe(76, kasten(137, 234, 30, hell) + licht));
  // Scheiben rundum, nach oben etwas schmaler
  for (const [h, b, l] of [[86, 130, 196], [97, 127, 188], [108, 124, 180], [119, 121, 172], [130, 118, 166]]) s.push(scheibe(h, kasten(b, l, 26, '#1b2a33', 4)));
  // Dachrahmen in Wagenfarbe mit Glasdach
  s.push(scheibe(140, kasten(118, 162, 24, dunkel, 4)));
  s.push(scheibe(147, kasten(116, 160, 24, hell, 4) + kasten(88, 122, 14, '#22343f', 4)
    + `<path d="M-36 -44 L4 -44 L-36 26 Z" fill="#9fc3d6" opacity=".45"/><path d="M14 -44 L24 -44 L-36 54 L-36 44 Z" fill="#9fc3d6" opacity=".3"/>`));
  return s.join('');
}

const pfeilInnen = '<svg viewBox="-85 -135 170 270" aria-hidden="true"><path d="M0 -92 L68 84 L0 46 L-68 84 Z" fill="#1d1f21" stroke="#fff" stroke-width="26" stroke-linejoin="round"/><path d="M0 -92 L68 84 L0 46 L-68 84 Z" fill="#1d1f21"/><path d="M0 -70 L0 34 L-50 68 Z" fill="#ffcc00"/><path d="M0 -70 L0 34 L50 68 Z" fill="#d9a800"/></svg>';

// art: 'auto' | 'pfeil'. Das Element selbst dreht MapLibre, seine Scheiben stehen räumlich darin.
export function maleSymbol(el, { art = 'auto', farbe = 'gelb' } = {}) {
  el.className = el.className.replace(/\bsymbol\b|\bauto\b|\bpfeil\b/g, '').trim();
  el.classList.add('symbol', art === 'pfeil' ? 'pfeil' : 'auto');
  el.innerHTML = art === 'pfeil' ? pfeilInnen : autoInnen(farbe);
  return el;
}
