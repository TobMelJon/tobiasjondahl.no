// Felles for «Saker» i de fire forslagene: eksempelsakene, hvilken som er åpen, og det man prøver å endre.
// Bruker alltid eksempelhuset, også når noen er logget inn. Ingenting lagres noe sted.
import { demoData } from '../js/demo-data.js';
import { S, h, visDato, kortEtasje } from './felles.js';
export { S, h, visDato };

const d = demoData();
for (const c of Object.keys(S)) S[c] = d[c] || {};
const siden = n => { const t = new Date(); t.setDate(t.getDate() - n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
S.saker = {
    ...S.saker,
    s4: {
        tittel: 'Det trekker fra vinduet på kontoret', system: 'Bygg', alvor: 'middels', status: 'pågår', romId: 'kontor', opprettet: siden(62), oppdatert: siden(3),
        symptom: 'Kaldt ved skrivebordet når det blåser fra nord.', nesteSteg: 'Bytt pakningen nederst, og kjenn etter på nytt neste gang det blåser.',
        hypoteser: [{ id: 'y1', tekst: 'Pakningen er tørr og flat', status: 'bekreftet' }, { id: 'y2', tekst: 'Vinduet henger skjevt', status: 'avkreftet' }, { id: 'y3', tekst: 'Det mangler isolasjon rundt karmen', status: 'åpen' }],
        logg: [{ id: 'm1', dato: siden(62), type: 'Observasjon', tekst: 'Lyset på bordet flakket i trekken.' }, { id: 'm2', dato: siden(30), type: 'Måling', tekst: 'Vinduet er i vater.' }, { id: 'm3', dato: siden(3), type: 'Måling', tekst: 'Et ark sitter løst i klem nederst, fast ellers.' }]
    },
    s5: {
        tittel: 'Avtrekket på badet bråker', system: 'Ventilasjon', alvor: 'lav', status: 'åpen', romId: 'bad', opprettet: siden(9), oppdatert: siden(9),
        symptom: 'En durelyd som kommer og går.', nesteSteg: 'Ta av risten og støvsug.',
        hypoteser: [{ id: 'z1', tekst: 'Støv i viften', status: 'åpen' }, { id: 'z2', tekst: 'Lageret er slitt', status: 'åpen' }], logg: [{ id: 'o1', dato: siden(9), type: 'Observasjon', tekst: 'Verst om morgenen.' }]
    }
};

const ALVOR = ['kritisk', 'høy', 'middels', 'lav'], NESTE = { åpen: 'bekreftet', bekreftet: 'avkreftet', avkreftet: 'åpen' };
export const LAGRES = 'Eksempel. Sakene er oppdiktet, og det du endrer, lagres ikke.';
export const tilstand = { id: null, endret: null };
/** Åpne saker først, den som haster mest øverst */
export const saker = () => Object.entries(S.saker).map(([id, s]) => ({ id, ...s })).sort((a, b) => (a.status === 'løst') - (b.status === 'løst') || ALVOR.indexOf(a.alvor) - ALVOR.indexOf(b.alvor) || a.opprettet.localeCompare(b.opprettet));
export const valgt = () => saker().find(s => s.id === tilstand.id) || null;
export const romNavn = s => (S.rom[s.romId] ? S.rom[s.romId].navn : 'Hele huset');
export const etasje = s => (S.rom[s.romId] ? kortEtasje(S.rom[s.romId].etasje) : '');
export const dager = dato => Math.max(0, Math.round((new Date(siden(0) + 'T12:00') - new Date(dato + 'T12:00')) / 864e5));
export const forSiden = dato => { const n = dager(dato); return n === 0 ? 'i dag' : n === 1 ? 'i går' : n < 14 ? `for ${n} dager siden` : n < 60 ? `for ${Math.round(n / 7)} uker siden` : `for ${Math.round(n / 30.44)} måneder siden`; };
export const nyeste = s => [...s.logg].sort((a, b) => b.dato.localeCompare(a.dato));
export const STOR = matchMedia('(min-width: 900px)');

/** Fyller et felt. Det som mangler på saken, hoppes over. */
export const fyll = (e, ...barn) => e.replaceChildren(...barn.flat(3).filter(x => x != null && x !== false));

let tegn = () => {};
const endre = (id, felt) => { S.saker = { ...S.saker, [id]: { ...S.saker[id], ...felt, oppdatert: siden(0) } }; tegn(); };
/** Trykk på en mulig årsak: åpen, bekreftet, avkreftet, åpen */
export const bytt = (s, id) => { tilstand.endret = id; endre(s.id, { hypoteser: s.hypoteser.map(x => (x.id === id ? { ...x, status: NESTE[x.status] || 'åpen' } : x)) }); };
/** Neste steg er gjort: det går over i loggen */
export const gjort = s => { tilstand.endret = 'logg'; endre(s.id, { nesteSteg: '', logg: [...s.logg, { id: 'ny' + s.logg.length, dato: siden(0), type: 'Tiltak', tekst: s.nesteSteg }] }); };
export const losne = s => endre(s.id, { status: s.status === 'løst' ? 'åpen' : 'løst' });
export const apne = id => { if (id) location.hash = id; else if (location.hash) history.pushState(null, '', location.pathname + location.search); lesHash(); };

/** På PC er det alltid én sak åpen ved siden av listen. På telefon er listen og saken hver sin side. */
function lesHash() {
    const id = location.hash.slice(1), forrige = tilstand.id;
    tilstand.id = S.saker[id] ? id : STOR.matches ? saker()[0].id : null;
    document.body.classList.toggle('inne', !!S.saker[id]);
    if (forrige !== tilstand.id) { tilstand.endret = null; scrollTo(0, 0); }
    tegn(forrige !== tilstand.id);
}
export function start(f) {
    // Etter en endring står man på den samme knappen som før
    tegn = ny => { const n = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.n : ''; f(ny); const e = n && document.querySelector(`[data-n="${n}"]`); if (e) e.focus({ preventScroll: true }); };
    addEventListener('hashchange', lesHash); addEventListener('popstate', lesHash); STOR.addEventListener('change', lesHash);
    lesHash();
    if (document.fonts) document.fonts.ready.then(() => tegn());
    let b = innerWidth; addEventListener('resize', () => { if (b !== innerWidth) { b = innerWidth; tegn(); } });
}
