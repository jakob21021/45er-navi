// Fahrzeugdaten. Quellen und Widersprüche: FAHRZEUG.md. Unbekanntes ist null.
// Ein weiterer 45er ist ein weiterer Eintrag mit denselben Feldern (vmax, reichweiteVoll,
// akkuNettoKWh und leergewichtKg braucht die Reichweitenrechnung).

export const FAHRZEUGE = [
  {
    id: 'opel-rocks-e',
    name: 'Opel Rocks-e',
    klasse: 'L6e',
    vmax: 45,                    // km/h
    reichweiteVoll: 75,          // km, Herstellerangabe
    messverfahren: 'WLTP',
    akkuNettoKWh: 5.4,           // ADAC; andere Quellen nennen 5,5
    akkuBruttoKWh: 7.0,
    leergewichtKg: 471,
    gesamtgewichtKg: 700,
    ladeanschluss: 'festes Ladekabel für die Haushaltssteckdose; Ladesäule nur mit Adapter',
    ladeleistungKW: 2.3,
    ladezeitMin: 210,            // 0 bis 100 %
    ladenAbGradC: -5,            // Batterietemperatur, darunter lädt er nicht
    masseMm: { laenge: 2410, breite: 1390, hoehe: 1520 },
    quellen: [
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/opel/rocks-electric/1generation/322469/',
      'https://store.opel.de/files/static/1cc3679a/DE_OpelRocks_MY26_Manual-1.pdf',
      'https://www.media.stellantis.com/em-en/opel/press/opel-rocks-e-press-kit',
    ],
  },
];

export const findeFahrzeug = id => FAHRZEUGE.find(f => f.id === id) || FAHRZEUGE[0];
