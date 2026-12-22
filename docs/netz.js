// Gemeinsamer Weg ins Internet: höchstens eine Anfrage pro Sekunde und Dienst, mit Zeitgrenze und Abbruch.

// Zeiten in ms. Nur die Tests verkürzen sie.
export const ZEITEN = { abstand: 1100, limit: 12000, gesamt: 50000, pause: 1500 };

export const warte = (ms, signal) => new Promise((ok, nein) => {
  if (signal?.aborted) return nein(signal.reason);
  const stopp = () => { clearTimeout(uhr); nein(signal.reason); };
  const uhr = setTimeout(() => { signal?.removeEventListener('abort', stopp); ok(); }, ms);
  signal?.addEventListener('abort', stopp, { once: true });
});

// Wer zu früh kommt, wartet
const frei = {};
export async function hole(url, { signal, limit = ZEITEN.limit, ...wahl } = {}) {
  const dienst = new URL(url).host, jetzt = Date.now(), dran = Math.max(jetzt, frei[dienst] || 0);
  frei[dienst] = dran + ZEITEN.abstand;
  if (dran > jetzt) await warte(dran - jetzt, signal).catch(e => {
    if (frei[dienst] === dran + ZEITEN.abstand) frei[dienst] = dran; // Platz wieder freigeben
    throw e;
  });
  const grenze = AbortSignal.timeout(limit);
  const a = await fetch(url, { ...wahl, signal: signal ? AbortSignal.any([signal, grenze]) : grenze });
  return { ok: a.ok, status: a.status, text: await a.text() };
}
