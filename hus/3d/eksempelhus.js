/* Et OPPDIKTET eksempelhus, bare til å prøve 3D-visningen med. Ingenting her er hentet fra et virkelig hus. */
/* Origo er det ytre hjørnet av huset. Rommene er innvendige mål, så de flyttes inn med tykkelsen på ytterveggen. */
const V = 0.25, inn = v => Math.round((v + V) * 100) / 100;
const p = (x, y, b, d, malt = true, mer = {}) => ({ x: inn(x), y: inn(y), b, d, malt, ...mer, ...(mer.hjorner ? { hjorner: mer.hjorner.map(q => q.map(inn)) } : {}) });
const S = 'Kjeller / sokkel', A = '2. etasje';

export const eksempelhus = {
  meta: {
    hus: { navn: 'Eksempelhuset' },
    sol: { lat: 60.4, lon: 5.3, forside: 205, hinder: [0, 0, 4, 6, 3, 2, 4, 0] },
    bygg: {
      etasjer: [{ navn: S, gulv: 0, hoyde: 2.3 }, { navn: A, gulv: 2.6, hoyde: 2.4 }],
      yttervegg: 0.25, innervegg: 0.1, tak: { form: 'sal', mone: 'x', vinkel: 24, utstikk: 0.5, farge: '#6b4a3c' }, malt: true,
      omriss: { [S]: [[0, 0], [11.7, 0], [11.7, 7.9], [0, 7.9]], [A]: [[0, 0], [11.7, 0], [11.7, 7.3], [7.3, 7.3], [7.3, 7.9], [0, 7.9]] },
      fasade: { [S]: { type: 'mur', farge: '#e6e4de' }, [A]: { type: 'panel', farge: '#4f6f7a', gavl: { type: 'kledning', farge: '#e6e4de' } } },
      pipe: { x: 11.7, y: 5.6, b: 0.6, d: 0.7, topp: 7.6, farge: '#dedbd4' }, terreng: { farge: '#86a06c', hoyder: [1.3, 0.35, -0.1, -0.1] }
    }
  },
  rom: {
    gang: { navn: 'Gang', etasje: S, del: 'Hoveddel', plan: p(4.2, 0, 2.6, 7.4) },
    vaskerom: { navn: 'Vaskerom', etasje: S, del: 'Hoveddel', plan: p(0, 0, 2.8, 2.8, true, { hoyde: 2.2 }) },
    wc: { navn: 'WC', etasje: S, del: 'Hoveddel', plan: p(2.8, 0, 1.4, 2.8) },
    kjellerstue: { navn: 'Kjellerstue', etasje: S, del: 'Hoveddel', plan: p(0, 2.8, 4.2, 4.6) },
    hybel: { navn: 'Hybel', etasje: S, del: 'Utleiedel', plan: p(6.8, 2.6, 4.4, 4.8) },
    hybelbad: { navn: 'Hybelbad', etasje: S, del: 'Utleiedel', plan: p(6.8, 0, 4.4, 2.6, false) },
    stue: { navn: 'Stue', etasje: A, del: 'Hoveddel', plan: p(0, 2.6, 6.8, 4.8, true, { hjorner: [[0, 2.6], [3.4, 2.6], [3.4, 3.6], [6.8, 3.6], [6.8, 7.4], [0, 7.4]] }) },
    kjokken: { navn: 'Kjøkken', etasje: A, del: 'Hoveddel', plan: p(0, 0, 3.4, 2.6) },
    trapp: { navn: 'Trappegang', etasje: A, del: 'Hoveddel', plan: p(3.4, 0, 3.4, 3.6) },
    soverom: { navn: 'Soverom', etasje: A, del: 'Hoveddel', plan: p(6.8, 3.4, 4.4, 3.4) },
    bad: { navn: 'Bad', etasje: A, del: 'Hoveddel', plan: p(6.8, 0, 2.3, 3.4) },
    kontor: { navn: 'Kontor', etasje: A, del: 'Hoveddel', plan: p(9.1, 0, 2.1, 2.1, false) },
    klesrom: { navn: 'Walk-in', etasje: A, del: 'Hoveddel', plan: p(9.1, 2.1, 2.1, 1.3) },
    terrasse: { navn: 'Terrasse', etasje: 'Ute', del: 'Hoveddel', plan: p(-0.6, 7.9, 6.6, 2.2, false) },
    bod: { navn: 'Bod', etasje: S, del: 'Hoveddel' },
    loftsbod: { navn: 'Loftsbod', etasje: 'Loft', del: 'Hoveddel' },
    ute: { navn: 'Ute', etasje: 'Ute', del: 'Hoveddel' },
    ukjent: { navn: 'Teknisk rom', etasje: 'Ikke plassert', del: 'Hoveddel' }
  },
  kurser: {
    k1: { nr: '1', navn: 'Komfyr', ampere: 25, status: 'bekreftet' },
    k2: { nr: '2', navn: 'Stue og gang', ampere: 15, status: 'bekreftet' },
    k3: { nr: '3', navn: 'Kjøkken', ampere: 16, status: 'antatt' },
    k4: { nr: '4', navn: 'Bad og vaskerom', ampere: 16, status: 'bekreftet' },
    k5: { nr: '5', navn: 'Hybel', ampere: 16, status: 'antatt' },
    k6: { nr: '6', navn: 'Elbillader', ampere: 32, status: 'planlagt' }
  },
  punkter: {
    p1: { navn: 'Komfyr', romId: 'kjokken', type: 'Apparat', kursId: 'k1', bekreftet: true, pos: { x: 0.03, y: 0.35, z: 0.8 } },
    p2: { navn: 'Stikk ved vask', romId: 'kjokken', type: 'Stikkontakt', kursId: 'k3', pos: { x: 0.3, y: 0.02, z: 1.1 } },
    p3: { navn: 'Taklys kjøkken', romId: 'kjokken', type: 'Lys', kursId: 'k3', pos: { x: 0.5, y: 0.5 } },
    p4: { navn: 'Vannkran', romId: 'kjokken', type: 'Vann', kursId: '', pos: { x: 0.45, y: 0.05 } },
    p5: { navn: 'Stikk ved vindu', romId: 'stue', type: 'Stikkontakt', kursId: 'k2', pos: { x: 0.2, y: 0.98 } },
    p6: { navn: 'Stikk ved TV', romId: 'stue', type: 'Stikkontakt', kursId: 'k2', pos: { x: 0.01, y: 0.6 } },
    p7: { navn: 'Taklys stue', romId: 'stue', type: 'Lys', kursId: 'k2', pos: { x: 0.35, y: 0.55 } },
    p8: { navn: 'Varmepumpe', romId: 'stue', type: 'Varme', kursId: '', pos: { x: 0.7, y: 0.98, z: 2 } },
    p9: { navn: 'Bryter i stua', romId: 'stue', type: 'Bryter', kursId: 'k2', pos: { x: 0.98, y: 0.4 } },
    p10: { navn: 'Dobbel stikk', romId: 'soverom', type: 'Stikkontakt', kursId: '', pos: { x: 0.97, y: 0.8 } },
    p11: { navn: 'Taklys soverom', romId: 'soverom', type: 'Lys', kursId: 'k2', pos: { x: 0.5, y: 0.5 } },
    p12: { navn: 'Panelovn', romId: 'soverom', type: 'Varme', kursId: 'k2' },
    p13: { navn: 'Stikk bak seng', romId: 'soverom', type: 'Stikkontakt', kursId: '' },
    p14: { navn: 'Varmekabel bad', romId: 'bad', type: 'Varme', kursId: 'k4', pos: { x: 0.5, y: 0.75, z: 0.02 } },
    p15: { navn: 'Avtrekk', romId: 'bad', type: 'Ventilasjon', kursId: 'k4', pos: { x: 0.8, y: 0.1, z: 2.2 } },
    p16: { navn: 'Vaskemaskin', romId: 'vaskerom', type: 'Apparat', kursId: 'k4', pos: { x: 0.1, y: 0.1 } },
    p17: { navn: 'Sluk', romId: 'vaskerom', type: 'Avløp', kursId: '', pos: { x: 0.5, y: 0.6, z: 0 } },
    p18: { navn: 'Bryter i gangen', romId: 'gang', type: 'Bryter', kursId: 'k2', pos: { x: 0.02, y: 0.85 } },
    p19: { navn: 'Taklys gang', romId: 'gang', type: 'Lys', kursId: 'k2', pos: { x: 0.5, y: 0.5 } },
    p20: { navn: 'Stikk i hybel', romId: 'hybel', type: 'Stikkontakt', kursId: 'k5', pos: { x: 0.98, y: 0.4 } },
    p21: { navn: 'Kokeplate', romId: 'hybel', type: 'Apparat', kursId: 'k5', pos: { x: 0.3, y: 0.03 } },
    p22: { navn: 'Taklys hybel', romId: 'hybel', type: 'Lys', kursId: 'k5' },
    p27: { navn: 'Stikk uten plass', romId: 'soverom', type: 'Stikkontakt', kursId: 'k2' },
    p28: { navn: 'Lys i walk-in', romId: 'klesrom', type: 'Lys', kursId: 'k2' },
    p23: { navn: 'Røykvarsler', romId: 'trapp', type: 'Smarthus', kursId: '', pos: { x: 0.5, y: 0.5, z: 2.35 } },
    p24: { navn: 'Lys i boden', romId: 'bod', type: 'Lys', kursId: 'k2' },
    p25: { navn: 'Utelys', romId: 'terrasse', type: 'Lys', kursId: 'k2', pos: { x: 0.1, y: 0.05, z: 2 } },
    p29: { navn: 'Lys i carporten', type: 'Lys', kursId: 'k2', uteplassId: 'u2', pos: { x: 0.5, y: 0.5, z: 2.2 } },
    p30: { navn: 'Stikk på terrassen', romId: 'ute', type: 'Stikkontakt', kursId: 'k2', uteplassId: 'u1', pos: { x: 0.23, y: 0.63, z: 0.4 } },
    p31: { navn: 'Lys i hagen', romId: 'ute', type: 'Lys', kursId: 'k2' },
    p26: { navn: 'Stikk uten rom', romId: '', type: 'Stikkontakt', kursId: '' }
  },
  uteplasser: {
    u1: { navn: 'Terrasse', type: 'terrasse', hoyde: 2.55, hjorner: [[-2.6, 3], [0, 3], [0, 7.9], [7.3, 7.9], [7.3, 7.3], [9.2, 7.3], [9.2, 9], [7.8, 10.6], [-1.2, 10.6], [-2.6, 9.2]], farge: '#a3a29c', rekkverkFarge: '#f4f3ee', stolpeFarge: '#f4f3ee',
      rekkverk: [{ fra: [-2.6, 9.2], til: [-2.6, 5.4], hoyde: 1 }, { fra: [-2.6, 5.4], til: [-2.6, 3], hoyde: 1.8, tett: true, farge: '#4a4440' }, { fra: [-2.6, 3], til: [0, 3], hoyde: 1.8, tett: true, farge: '#4a4440' }, { fra: [-1.2, 10.6], til: [-2.6, 9.2], hoyde: 1 }, { fra: [7.8, 10.6], til: [-1.2, 10.6], hoyde: 1 }, { fra: [9.2, 9], til: [7.8, 10.6], hoyde: 1 }, { fra: [9.2, 7.3], til: [9.2, 9], hoyde: 1 }],
      stolper: [[-2.4, 3.2], [-2.4, 6], [-2.4, 9.1], [-1.1, 10.4], [1.8, 10.4], [4.7, 10.4], [7.7, 10.4], [9, 8.9]] },
    u2: { navn: 'Carport', type: 'carport', hoyde: -0.05, stolpeFarge: '#f4f3ee', hjorner: [[-1.2, 8.1], [4.7, 8.1], [4.7, 10.5], [-1.2, 10.5]], stolper: [[-1, 8.3], [4.6, 8.3]] },
    u3: { navn: 'Platting', type: 'platting', hoyde: 0.12, hjorner: [[11.7, 2.6], [13.8, 2.6], [13.8, 5.4], [11.7, 5.4]] },
    u4: { navn: 'Trapp til terrassen', type: 'trapp', fra: [12.4, 8.2, -0.05], til: [9.2, 8.2, 2.55], bredde: 1.1, farge: '#a3a29c', rekkverkFarge: '#f4f3ee' },
    u5: { navn: 'Innetrapp', type: 'trapp', rom: 'gang', fra: [6.45, 3.7, 0], til: [6.45, 0.7, 2.6], bredde: 0.9 }
  },
  apninger: {
    a1: { etasje: S, type: 'dør', x1: 5, y1: 7.4, x2: 6, y2: 7.4, bunn: 0, topp: 2.1, farge: '#9c4a34' },
    a2: { etasje: S, type: 'dør', x1: 4.2, y1: 1, x2: 4.2, y2: 1.9 },
    a3: { etasje: S, type: 'dør', x1: 4.2, y1: 5.4, x2: 4.2, y2: 6.3 },
    a4: { etasje: S, type: 'vindu', x1: 0.9, y1: 7.4, x2: 2.9, y2: 7.4, bunn: 0.8, topp: 2 },
    a5: { etasje: S, type: 'dør', x1: 11.2, y1: 3.2, x2: 11.2, y2: 4.2 },
    a6: { etasje: S, type: 'vindu', x1: 8, y1: 7.4, x2: 10, y2: 7.4, bunn: 0.8, topp: 2 },
    a7: { etasje: S, type: 'dør', x1: 7.6, y1: 2.6, x2: 8.4, y2: 2.6 },
    a8: { etasje: S, type: 'vindu', x1: 0, y1: 1, x2: 0, y2: 1.8, bunn: 1.4, topp: 2 },
    b1: { etasje: A, type: 'vindu', x1: 0.6, y1: 7.4, x2: 3, y2: 7.4, bunn: 0.5, topp: 2.1 },
    b2: { etasje: A, type: 'dør', x1: 3.9, y1: 7.4, x2: 5.7, y2: 7.4, bunn: 0, topp: 2.1, notat: 'Balkongdør' },
    b3: { etasje: A, type: 'vindu', x1: 0, y1: 4, x2: 0, y2: 6, bunn: 0.8, topp: 2.1 },
    b4: { etasje: A, type: 'vindu', x1: 0.8, y1: 0, x2: 2.4, y2: 0, bunn: 1.1, topp: 2.1 },
    b5: { etasje: A, type: 'åpning', x1: 1, y1: 2.6, x2: 2.8, y2: 2.6, bunn: 0, topp: 2.2 },
    b6: { etasje: A, type: 'dør', x1: 4.4, y1: 3.6, x2: 5.3, y2: 3.6 },
    b7: { etasje: A, type: 'dør', x1: 6.8, y1: 1.2, x2: 6.8, y2: 2 },
    b8: { etasje: A, type: 'dør', x1: 6.8, y1: 4, x2: 6.8, y2: 4.9 },
    b9: { etasje: A, type: 'vindu', x1: 7.7, y1: 6.8, x2: 10.8, y2: 6.8 },
    b10: { etasje: A, type: 'vindu', x1: 11.2, y1: 4.6, x2: 11.2, y2: 6 },
    b11: { etasje: A, type: 'vindu', x1: 7.6, y1: 0, x2: 8.2, y2: 0, bunn: 1.5, topp: 2.1 },
    b12: { etasje: A, type: 'vindu', x1: 9.6, y1: 0, x2: 10.7, y2: 0 },
    b13: { etasje: A, type: 'dør', x1: 9.4, y1: 3.4, x2: 10.2, y2: 3.4 },
    a9: { etasje: S, type: 'dør', x1: 2.8, y1: 0.9, x2: 2.8, y2: 1.7 },
    b14: { etasje: A, type: 'dør', x1: 9.1, y1: 1.1, x2: 9.1, y2: 1.9 }
  },
  saker: {
    s1: { tittel: 'Fukt i hjørnet', system: 'Bygg', alvor: 'høy', status: 'åpen', romId: 'vaskerom' },
    s2: { tittel: 'Sikringen går', system: 'El', alvor: 'middels', status: 'pågår', romId: 'kjokken' },
    s3: { tittel: 'Trekk fra vindu', system: 'Bygg', alvor: 'lav', status: 'åpen', romId: 'kjokken' },
    s4: { tittel: 'Ferdig sak', system: 'El', alvor: 'lav', status: 'løst', romId: 'stue' }
  },
  nett: {
    n0: { navn: 'Internett', type: 'Internett', forelderId: '', kobling: '' },
    n1: { navn: 'Fiberboks', type: 'Fiberboks', forelderId: 'n0', kobling: 'fiber', romId: 'gang', pos: { x: 0.9, y: 0.08, z: 1.4 } },
    n2: { navn: 'Ruter', type: 'Ruter', forelderId: 'n1', kobling: 'kabel', romId: 'trapp', pos: { x: 0.1, y: 0.1, z: 1.2 } },
    n3: { navn: 'Node i kjellerstua', type: 'Wifi-node', forelderId: 'n2', kobling: 'wifi', romId: 'kjellerstue', pos: { x: 0.1, y: 0.5 } },
    n4: { navn: 'TV', type: 'TV og media', forelderId: 'n2', kobling: 'kabel', romId: 'stue', pos: { x: 0.04, y: 0.75 } },
    n5: { navn: 'PC', type: 'PC', forelderId: 'n2', kobling: 'wifi', romId: 'kontor' }
  },
  nettmal: {
    m1: { dato: '2026-01-10', sted: 'Stue', romId: 'stue', dbm: -52, ping: 3 },
    m2: { dato: '2026-01-10', sted: 'Kontor', romId: 'kontor', dbm: -66, ping: 9 },
    m3: { dato: '2026-01-10', sted: 'Hybel', romId: 'hybel', dbm: -78, ping: 24 },
    m4: { dato: '2026-01-10', sted: 'Kjellerstue', romId: 'kjellerstue', dbm: -58, ping: 4 }
  }
};

for (const a of Object.values(eksempelhus.apninger)) for (const k of ['x1', 'y1', 'x2', 'y2']) a[k] = inn(a[k]);

/* Samme hus før noen har målt noe: rommene finnes, men ingen har plan. */
export const utenMal = { ...eksempelhus, meta: { hus: { navn: 'Eksempelhuset' } }, apninger: {}, uteplasser: {}, rom: Object.fromEntries(Object.entries(eksempelhus.rom).map(([id, { plan, ...r }]) => [id, r])) };
/* Målt med tommestokk: rommene er innvendige mål med luft for veggene, noen er litt feil, og høyder, tak og retning mangler. */
export const medHull = {
  meta: { bygg: { etasjer: [{ navn: '1. etasje' }], tak: {} } },
  rom: {
    a: { navn: 'Stue', etasje: '1. etasje', plan: p(0, 0, 5.02, 4.1) },
    b: { navn: 'Kjøkken', etasje: '1. etasje', plan: p(5.14, 0.03, 3, 4.05) },
    c: { navn: 'Gang', etasje: '1. etasje', plan: p(0.02, 4.21, 2.2, 3) },
    d: { navn: 'Soverom', etasje: '1. etasje', plan: p(5.12, 4.2, 3.05, 3.04) },
    e: { navn: 'Karnapp', etasje: '1. etasje', plan: p(-1.3, 0.8, 1.2, 2.4, false, { hjorner: [[-0.1, 0.8], [-0.1, 3.2], [-0.8, 3.2], [-1.3, 2.6], [-1.3, 1.4], [-0.8, 0.8]] }) },
    f: { navn: 'Soverom oppe', etasje: 'Loft', plan: p(1.2, 1.5, 4, 3.6, false) },
    g: { navn: 'Ødelagte mål', etasje: '1. etasje', plan: { x: 1, y: null, b: 3, d: -2 } },
    h: null, i: {}
  },
  punkter: { x1: { navn: 'Uten type', romId: 'a', pos: { x: 0.5 } }, x2: { romId: 'b', type: 'Stikkontakt', kursId: 'finnes-ikke', pos: { x: 1.4, y: -1 } }, x3: null, x4: { navn: 'Borte', romId: 'zz' } },
  kurser: { k: {} }, nett: { n: { navn: 'Løs', forelderId: 'mangler' } }, nettmal: { m: { romId: 'a' } }, saker: { s: { romId: 'a' }, t: {} },
  apninger: { o1: { etasje: '1. etasje', type: 'vindu', x1: 1, y1: 0, x2: 2.6, y2: 0 }, o2: { etasje: '1. etasje', type: 'dør', x1: 40, y1: 40, x2: 41, y2: 40 }, o3: { type: 'vindu' }, o4: { etasje: '1. etasje', type: 'dør', x1: 5.08, y1: 2, x2: 5.08, y2: 2.9 } }
};
/* Bare omrisset av huset er kjent, og ett rom er målt. Omrisset er en L, så taket må følge det. */
export const bareOmriss = {
  meta: { bygg: { etasjer: [{ navn: '1. etasje', gulv: 0, hoyde: 2.4 }], omriss: { '1. etasje': [[0, 0], [11, 0], [11, 6], [5, 6], [5, 11], [0, 11]] }, fasade: { '1. etasje': { type: 'kledning', farge: '#d9b45a' } }, tak: { form: 'sal', mone: 'x', vinkel: 25 }, terreng: { hoyder: [0.2, -0.6, -1.4, -0.5] } } },
  rom: { a: { navn: 'Stue', etasje: '1. etasje', plan: { x: 0.2, y: 0.2, b: 4.6, d: 5, malt: true } }, b: { navn: 'Kjøkken', etasje: '1. etasje' } }
};
