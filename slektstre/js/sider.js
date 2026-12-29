// Stedene (#/steder og #/steder/<sted>) og tidslinjen (#/tidslinje), ved siden av historiene.
// Alt regnes ut fra treet som er lastet. Leser bare, lagrer ingenting.
// Med ?historier=magasin eller en av de nye stilene tar visHistorier plassen til den i historier.js (se importkartet i index.html).
import { h, stor, stilark } from './hjelp.js';
import { FARGER } from './relasjoner.js';
import { visHistorier as visMagasin, kortSlektskap } from './magasin.js';
import { stederInnhold } from './steder.js';
import { tidslinjeInnhold } from './tidslinje.js';
import { inngang } from './fortellingsdata.js';
import { SIDER, sidemeny } from './sidemeny.js';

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

export function visHistorier(app, side) {
  visMagasin(app, side);
  side.querySelector('.wiki-topp').append(sidemeny('historier'));
  inngang(app, side);
}

const rull = new Map(); // hvor langt ned man var på hver side, til man kommer tilbake fra en person

/** Viser «steder» eller «tidslinje» */
export async function visSide(app, side, valgt, sted = '') {
  const her = location.hash;
  await Promise.all([stilark('magasin.css'), stilark('sider.css')]);
  if (location.hash !== her) return; // gikk videre mens stilen ble hentet
  const artikkel = h('article', { class: 'side-innhold wiki historier magasin' },
    h('div', { class: 'wiki-stripe' }, h('a', { class: 'wiki-tilbake', href: app.treRute() }, '← Tilbake til treet')),
    h('header', { class: 'wiki-topp' }, h('h1', {}, SIDER.find(([n]) => n === valgt)[1]), sidemeny(valgt)));
  side.replaceChildren(artikkel);
  artikkel.append(valgt === 'steder' ? stederInnhold(app, sted) : tidslinjeInnhold(app, side));
  inngang(app, side);
  artikkel.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    if (a.closest('.mag-meny')) rull.delete(a.getAttribute('href')); // menyen begynner øverst
    rull.set(her, side.scrollTop);
  });
  side.scrollTop = rull.get(her) || 0;
}
