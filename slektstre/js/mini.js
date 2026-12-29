// Kort info om en person (miniprofil), som dukker opp ved kortet: et sammendrag med
// knapp videre til personsiden.
import { $, h, initialer } from './hjelp.js';
import { FARGER, partnerOrd, relasjon, blodsband, aneavfallTekst, foranTil } from './relasjoner.js';
import { forMeg } from './tre.js';
import { livTekst, erDod, livUkjent, utenLivSetning } from './person.js';
import { renTekst } from './wiki.js';

export function visMini(app, id) {
  const p = app.slekt.byId.get(id);
  if (!p) return lukkMini(app);
  const boks = $('#mini');
  const r = app.relasjonTilMeg(id);
  const erMeg = id === app.meg.personId;

  const s = app.slekt;
  // Står en annen enn meg i midten, er slektskapet sett fra den (som på kortet), og så hva det er for meg
  let relTekst = erMeg ? 'Meg' : r.tekst;
  let farge = erMeg ? 'rot' : r.type;
  const midt = app.tre && app.tre.rotId;
  if (midt && s.byId.has(midt) && app.tre.megId && midt !== app.tre.megId) {
    if (id === midt) {
      relTekst = forMeg(r);
      farge = 'rot';
    } else {
      const fraMidten = relasjon(s, midt, id);
      const m = s.byId.get(midt);
      const navn = (m.fornavn || m.kortnavn).trim();
      relTekst = (fraMidten.fjern ? `I slekt med ${navn} gjennom ${fraMidten.fjern.ord}` : `${foranTil(fraMidten.tekst)} til ${navn}`) +
        (erMeg ? ' · deg' : r.type !== 'ukjent' ? ` · ${forMeg(r).toLowerCase()}` : '');
      farge = fraMidten.type;
    }
  }
  const fodt = livTekst(p);
  // Partner(e) nå (og om de var i slekt fra før), og hvor mange barn
  const partnere = s.partnere(id).filter((q) => !(s.partnerKant(id, q) || {}).avsluttet).map((q) => {
    const band = blodsband(s, id, q);
    return `${s.byId.get(q).navn} (${partnerOrd(s.partnerKant(id, q), s.byId.get(q))}${band ? `, ${band.entall}` : ''})`;
  });
  const barn = s.barn(id);
  const barneTekst = barn.length
    ? (barn.length <= 3 ? barn.map((b) => s.byId.get(b).kortnavn).join(', ') : `${barn.length} barn`) : '';
  const fakta = [
    [erDod(p) || livUkjent(p) ? 'Bodde' : 'Bosted', p.bosted],
    ['Yrke', p.yrke],
    [partnere.length > 1 ? 'Partnere' : 'Partner', partnere.join(', ')],
    ['Barn', barneTekst]
  ].filter(([, v]) => v);
  // Utdrag: begynnelsen av teksten om personen
  const historie = utenLivSetning(renTekst(p.historie).find((x) => x.trim()) || '');
  // Felles ane: med i flere linjer til den i midten
  const felles = midt && s.byId.has(midt) && id !== midt ? aneavfallTekst(s, midt, id) : '';
  const utdrag = historie.length > 180 ? historie.slice(0, 170).replace(/\s+\S*$/, '') + ' …' : historie;

  const innhold = h('div', { class: 'mini-innhold' }, ...[
    h('button', { type: 'button', class: 'mini-lukk', 'aria-label': 'Lukk', onclick: () => lukkMini(app, true) }, '×'),
    h('div', { class: 'mini-topp' },
      h('span', { class: 'mini-bilde' }, p.bilde ? h('img', { src: p.bilde, alt: '' }) : (p.ukjent ? '?' : initialer(p.navn))),
      h('div', {},
        h('p', { class: 'mini-rel' }, relTekst),
        h('h2', { id: 'miniTittel' }, p.navn),
        fodt ? h('p', { class: 'mini-fodt' }, fodt) : null)),
    felles ? h('p', { class: 'mini-felles' }, h('strong', {}, 'Felles ane. '), felles) : null,
    fakta.length ? h('dl', { class: 'mini-fakta' }, fakta.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])) : null,
    utdrag ? h('p', { class: 'mini-historie' }, utdrag) : null
  ].filter(Boolean));
  // Knappene står utenfor det som ruller, så de alltid er synlige, også på en lav skjerm
  boks.replaceChildren(innhold,
    h('div', { class: 'mini-knapper' },
      h('a', { class: 'knapp primar', href: `#/person/${id}` }, utdrag ? 'Les hele historien →' : 'Åpne personsiden →'),
      id !== app.treRot
        ? h('button', { type: 'button', class: 'knapp liten', onclick: () => app.settIMidten(id) }, 'Sett i midten')
        : null));
  boks.style.setProperty('--farge', FARGER[farge] || FARGER.ukjent);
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
