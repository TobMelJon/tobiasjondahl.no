// Forslag: historiene, stedene og tidslinjen som tre sider ved siden av hverandre. Tar plassen til
// visHistorier når adressen har ?side=steder, ?side=tidslinje, ?historier=magasin eller en av de nye stilene
// (se importkartet i index.html). Alt regnes ut fra treet som er lastet. Leser bare, lagrer ingenting.
import { h, stor } from './hjelp.js';
import { FARGER } from './relasjoner.js';
import { visHistorier as visMagasin, kortSlektskap } from './magasin.js';
import { stederInnhold } from './steder.js';
import { tidslinjeInnhold } from './tidslinje.js';
import { inngang } from './fortellingsdata.js';

const SIDER = [['historier', 'Historier'], ['steder', 'Steder'], ['tidslinje', 'Tidslinje']];
const valgtSide = () => {
  const s = new URLSearchParams(location.search).get('side');
  return SIDER.some(([n]) => n === s) ? s : 'historier';
};

/** Adressen til en av sidene. Stilen man har valgt, blir med videre. */
export function adresse(side, sted = '') {
  const q = new URLSearchParams(location.search);
  if (side === 'historier') q.delete('side'); else q.set('side', side);
  if (side === 'historier' && !q.get('stil')) q.set('historier', 'magasin');
  if (sted) q.set('sted', sted); else q.delete('sted');
  return `?${q}#/historier`;
}

let relasjoner = null;
/** Slektskapet til alle, regnet ut én gang for hver utgave av slekta */
export function hvemEr(app, id) {
  if (!relasjoner || relasjoner.slekt !== app.slekt || relasjoner.meg !== app.meg.personId) relasjoner = { slekt: app.slekt, meg: app.meg.personId, alle: new Map() };
  let ut = relasjoner.alle.get(id);
  if (!ut) {
    const r = app.relasjonTilMeg(id);
    const meg = id === app.meg.personId;
    ut = {
      type: r.type, farge: FARGER[meg ? 'rot' : r.type] || FARGER.ukjent, tekst: meg ? 'Deg' : r.type === 'ukjent' || r.fjern ? '' : stor(kortSlektskap(r.tekst)),
      avstand: meg ? 0 : r.vei ? r.vei.length : 9999, ane: !!r.vei && r.vei.length > 0 && r.type !== 'inngiftet' && r.type !== 'partner' && r.vei.every((s) => s.steg !== 'd' && s.steg !== 'p')
    };
    relasjoner.alle.set(id, ut);
  }
  return ut;
}

const rull = new Map(); // hvor langt ned man var på hver side, til man kommer tilbake fra en person
let sist = null;
let vist = null; // adressen siden sist ble tegnet for

export function visHistorier(app, side) {
  sist = [app, side];
  vist = location.search;
  const valgt = valgtSide();
  if (valgt === 'historier') visMagasin(app, side);
  else {
    side.replaceChildren(h('article', { class: 'side-innhold wiki historier magasin' },
      h('div', { class: 'wiki-stripe' }, h('a', { class: 'wiki-tilbake', href: app.treRute() }, '← Tilbake til treet')),
      h('header', { class: 'wiki-topp' }, h('h1', {}, SIDER.find(([n]) => n === valgt)[1])),
      valgt === 'steder' ? stederInnhold(app, new URLSearchParams(location.search).get('sted') || '') : tidslinjeInnhold(app, side)));
  }
  const artikkel = side.firstElementChild;
  artikkel.querySelector('.wiki-topp').append(h('nav', { class: 'mag-meny', 'aria-label': 'Historier, steder og tidslinje' },
    SIDER.filter(([n]) => n !== valgt).map(([n, navn]) => h('a', { href: adresse(n) }, navn))));
  inngang(app, side);
  artikkel.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = a.getAttribute('href') || '';
    if (valgt !== 'historier') rull.set(location.search, side.scrollTop);
    if (!href.startsWith('?')) return;
    // Bytt side uten å laste hele treet på nytt
    e.preventDefault();
    history.pushState(null, '', href);
    side.scrollTop = 0;
    rull.delete(location.search);
    visHistorier(app, side);
    side.querySelector('h1').tabIndex = -1;
    side.querySelector('h1').focus({ preventScroll: true });
  });
  if (valgt !== 'historier' && rull.has(location.search)) side.scrollTop = rull.get(location.search);
}

addEventListener('popstate', () => {
  // Bare når siden er byttet, ikke når appen selv bytter person
  if (sist && location.search !== vist && location.hash === '#/historier') visHistorier(...sist);
});
