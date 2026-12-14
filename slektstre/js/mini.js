// Kort info om en person, som dukker opp ved kortet når midtpunktet er festet.
import { $, h, initialer } from './hjelp.js';
import { FARGER } from './relasjoner.js';

export function visMini(app, id) {
  const p = app.slekt.byId.get(id);
  if (!p) return lukkMini(app);
  const boks = $('#mini');
  const r = app.relasjonTilMeg(id);
  const erMeg = id === app.meg.personId;

  const fodt = [
    p.fodt ? `Født ${p.fodt}${p.fodested ? ` i ${p.fodested}` : ''}` : (p.fodested ? `Fra ${p.fodested}` : ''),
    p.dod ? `død ${p.dod}` : ''
  ].filter(Boolean).join(', ');
  const fakta = [['Bosted', p.bosted], ['Yrke', p.yrke]].filter(([, v]) => v);
  const historie = String(p.historie || '').trim().split(/\n\s*\n/)[0];
  const utdrag = historie.length > 180 ? historie.slice(0, 170).replace(/\s+\S*$/, '') + ' …' : historie;

  boks.replaceChildren(...[
    h('button', { type: 'button', class: 'mini-lukk', 'aria-label': 'Lukk', onclick: () => lukkMini(app, true) }, '×'),
    h('div', { class: 'mini-topp' },
      h('span', { class: 'mini-bilde' }, p.bilde ? h('img', { src: p.bilde, alt: '' }) : initialer(p.navn)),
      h('div', {},
        h('p', { class: 'mini-rel' }, erMeg ? 'Meg' : r.tekst),
        h('h2', { id: 'miniTittel' }, p.navn),
        fodt ? h('p', { class: 'mini-fodt' }, fodt) : null)),
    fakta.length ? h('dl', { class: 'mini-fakta' }, fakta.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])) : null,
    utdrag ? h('p', { class: 'mini-historie' }, utdrag) : null,
    h('div', { class: 'mini-knapper' },
      h('a', { class: 'knapp primar liten', href: `#/person/${id}` }, 'Full profil'),
      id !== app.treRot
        ? h('button', { type: 'button', class: 'knapp liten', onclick: () => app.settIMidten(id) }, 'Sett i midten')
        : null)
  ].filter(Boolean));
  boks.style.setProperty('--farge', FARGER[erMeg ? 'rot' : r.type] || FARGER.ukjent);
  boks.dataset.id = id;
  boks.hidden = false;
  app.tre.velg(id);
  plasser(boks, app.tre.kort.get(id));
}

/** Lukker kort info. Med `tilbakeTilKort` får kortet fokus igjen (for tastatur). */
export function lukkMini(app, tilbakeTilKort = false) {
  const boks = $('#mini');
  if (boks.hidden) return;
  const id = boks.dataset.id;
  boks.hidden = true;
  boks.replaceChildren();
  if (app.tre) {
    app.tre.velg(null);
    const kort = app.tre.kort.get(id);
    if (tilbakeTilKort && kort) kort.focus({ preventScroll: true });
  }
}

export const miniApen = () => !$('#mini').hidden;

// Ved siden av kortet på store skjermer, som et ark nederst på mobil
function plasser(boks, kort) {
  boks.classList.remove('ark');
  boks.style.left = '';
  boks.style.top = '';
  if (!kort || window.innerWidth < 640) {
    boks.classList.add('ark');
    return;
  }
  const r = kort.getBoundingClientRect();
  const b = boks.offsetWidth;
  const hoyde = boks.offsetHeight;
  const topp = ($('#topp').offsetHeight || 0) + 10;
  let x = r.right + 14;
  if (x + b > window.innerWidth - 12) x = r.left - 14 - b;
  x = Math.max(12, Math.min(x, window.innerWidth - b - 12));
  const y = Math.max(topp, Math.min(r.top + r.height / 2 - hoyde / 2, window.innerHeight - hoyde - 12));
  boks.style.left = `${x}px`;
  boks.style.top = `${y}px`;
}
