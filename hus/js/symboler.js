/* Symboler og kursfarger, delt av etasjekartet, listene og kartleggingen. Tegnet på en flate som er 24 × 24. */
(() => {
'use strict';
const SV = window.SV, { s } = SV;
const TEGN = {
  Stikkontakt: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M9 12h.01M15 12h.01', Bryter: 'M7 3h10v18H7zM7 12h10M12 15v3',
  Lys: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z', Varme: 'M7 4c-3 4 3 5 0 9s3 4 0 7M12 4c-3 4 3 5 0 9s3 4 0 7M17 4c-3 4 3 5 0 9s3 4 0 7',
  Apparat: 'M5 3h14v18H5zM5 8h14M9 5.5h.01M12 11a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7', Vann: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  Avløp: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M8 10h8M8 14h8', Ventilasjon: 'M4 4h16v16H4zM4 9h16M4 14h16', Smarthus: 'M4 11l8-7 8 7v9H4zM12 12v4', Annet: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 8v5M12 16h.01',
  'Wifi-node': 'M3 9a13 13 0 0 1 18 0M6 13a8.5 8.5 0 0 1 12 0M9 16.5a4 4 0 0 1 6 0M12 20h.01', Ruter: 'M3 13h18v7H3zM7 16.5h.01M11 16.5h.01M17 13V5M7 13V5', 'TV og media': 'M3 5h18v11H3zM8 20h8', PC: 'M4 5h16v10H4zM2 19h20',
  Switch: 'M3 9h18v7H3zM7 12v1M11 12v1M15 12v1', Fiberboks: 'M5 5h14v10H5zM12 15v6M9 9h6', Kamera: 'M3 8h12v9H3zM15 11l6-3v9l-6-3',
  /* mer nøyaktig når navnet sier hva det er */
  kran: 'M4 9h9a5 5 0 0 1 5 5v2h-4v-2a1 1 0 0 0-1-1H4zM9 9V5M6 5h6M16 20v.5', bereder: 'M7 3h10v18H7zM12 8c2 2.500 3 4 3 5.500a3 3 0 0 1-6 0c0-1.500 1-3 3-5.500z', varmepumpe: 'M2 6h20v8H2zM5 11h14M7 17v3M12 17v3M17 17v3',
  komfyr: 'M4 3h16v18H4zM4 9h16M8 6h.01M12 6h.01M16 6h.01M7.500 12.500h9v5h-9z', kulde: 'M6 2h12v20H6zM6 9h12M9 5v1.500M9 12v3', lader: 'M5 3h9v18H5zM14 9h3v7a2 2 0 0 0 4 0V8l-3-3M10 7l-2.500 4h4L9 15', ovn: 'M3 7h18v10H3zM8 7v10M12 7v10M16 7v10M5 17v3M19 17v3',
  gulvvarme: 'M4 5h16v4H4v4h16v4H4v3', skap: 'M5 3h14v18H5zM13 7l-3 5h4l-3 5', toalett: 'M6 3h5v8M5 11h14a7 7 0 0 1-6 7v3H8v-4.500A7 7 0 0 1 5 11z', sak: 'M12 4l9 16H3zM12 10v4M12 17v.5'
};
const NAVN = [[/varmepumpe/i, 'varmepumpe'], [/gulvvarme|varmekabl/i, 'gulvvarme'], [/panelovn|\bovn\b|konvektor|radiator/i, 'ovn'], [/bereder|varmtvannstank/i, 'bereder'], [/kran|stoppekran|stengeventil/i, 'kran'],
  [/komfyr|kokeplate|koketopp|platetopp|stekeovn/i, 'komfyr'], [/kjøleskap|fryse/i, 'kulde'], [/elbil|billader/i, 'lader'], [/sikringsskap/i, 'skap'], [/toalett|\bwc\b/i, 'toalett']];
/* «Stikk til bereder» er en stikkontakt, så bare apparater, varme, vann og annet leses av navnet */
const FRA_NAVN = ['Apparat', 'Varme', 'Vann', 'Annet'];
const tegnFor = x => { const t = typeof x === 'string' ? x : x.type; if (typeof x !== 'string' && FRA_NAVN.includes(t)) { const n = NAVN.find(([r]) => r.test(x.navn || '')); if (n) return TEGN[n[1]]; } return TEGN[t] || TEGN.Annet; };
const ikon = (x, cls) => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: cls }, s('path', { d: tegnFor(x) }));

/* Hvitt på alle disse har minst 4,5 i kontrast. Rekkefølgen gir naboer i skapet tydelig ulik farge. */
const PALETT = ['#1f5fae', '#b4400d', '#14743a', '#8a2fd0', '#99580a', '#0b6a85', '#b81642', '#476f0f', '#5b3fc4', '#0c6d64', '#a01fa8', '#7c4316', '#2f4a8f', '#566018', '#93264a', '#4a5a6e'];
let nr = -1, kart = null;
function kursFarge(id) {
  if (nr !== SV.dataNr || !kart) { nr = SV.dataNr; kart = new Map(SV.skapSortert().flatMap(k => SV.kurserI(k.id)).map((k, i) => [k.id, PALETT[i % PALETT.length]])); }
  return kart.get(id) || null;
}
Object.assign(SV, { TEGN, tegnFor, ikon, kursFarge });
})();
