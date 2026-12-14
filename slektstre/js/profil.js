// Profilsiden til en karakter: bilde, fakta, historie, bilder og familie.
import { h, initialer, avsnitt, feilmelding, melding } from './hjelp.js';
import { FARGER } from './relasjoner.js';

export function invitasjonsLenke(kode) {
  return `${location.origin}${location.pathname}?invitasjon=${encodeURIComponent(kode)}`;
}

export function lukkKnapp(app) {
  return h('a', { class: 'lukk', href: app.treRute(), 'aria-label': 'Lukk og gå tilbake til treet' }, '×');
}

export function personBrikke(app, id) {
  const q = app.slekt.byId.get(id);
  if (!q) return null;
  const r = app.relasjonTilMeg(id);
  const lenke = h('a', { class: 'brikke', href: `#/person/${id}` },
    h('span', { class: 'brikke-bilde' }, q.bilde ? h('img', { src: q.bilde, alt: '' }) : initialer(q.navn)),
    h('span', {}, h('span', { class: 'brikke-navn' }, q.navn), r.tekst ? h('span', { class: 'brikke-rel' }, r.tekst.replace(/\s*\(.*\)$/, '')) : null));
  lenke.style.setProperty('--farge', FARGER[r.type] || FARGER.ukjent);
  return lenke;
}

export function visProfil(app, side, id) {
  const p = app.slekt.byId.get(id);
  if (!p) {
    side.replaceChildren(h('article', { class: 'side-innhold' }, lukkKnapp(app),
      h('h1', {}, 'Fant ikke personen'), h('p', {}, h('a', { href: app.treRute() }, 'Tilbake til treet'))));
    return;
  }

  const r = app.relasjonTilMeg(id);
  const erMeg = id === app.meg.personId;
  const farge = FARGER[erMeg ? 'rot' : r.type] || FARGER.ukjent;

  // ----- Topp -----
  const fodtLinje = [
    p.fodt ? `Født ${p.fodt}${p.fodested ? ` i ${p.fodested}` : ''}` : (p.fodested ? `Fra ${p.fodested}` : ''),
    p.dod ? `død ${p.dod}` : ''
  ].filter(Boolean).join(', ');

  const topp = h('header', { class: 'profil-topp' },
    h('div', { class: 'profil-bilde' }, p.bilde ? h('img', { src: p.bilde, alt: `Bilde av ${p.navn}` }) : initialer(p.navn)),
    h('p', { class: 'profil-relasjon' }, erMeg ? 'Meg' : r.tekst),
    h('h1', {}, p.navn),
    fodtLinje ? h('p', { class: 'profil-fodt' }, fodtLinje) : null,
    h('p', { class: `profil-status${p.brukerId ? ' aktiv' : ''}` },
      p.brukerId ? 'Har egen bruker' : 'Ingen bruker ennå'));

  // ----- Handlinger -----
  const handlinger = h('div', { class: 'handlinger' },
    app.kanRedigere(p) ? h('a', { class: 'knapp primar', href: `#/person/${id}/rediger` }, erMeg ? 'Rediger min profil' : 'Rediger') : null,
    id !== app.treRot ? h('a', { class: 'knapp', href: `#/tre/${id}` }, `Sett ${p.navn.split(' ')[0]} i midten av treet`) : null,
    app.erAdmin() && !p.brukerId ? h('button', { type: 'button', class: 'knapp', onclick: () => inviter() }, 'Inviter til å ta over') : null);
  const invitasjonBoks = h('div', { class: 'invitasjon-boks', hidden: true });

  async function inviter() {
    try {
      const inv = await app.api.lagInvitasjon(id);
      visInvitasjon(invitasjonBoks, p.navn, inv.kode);
    } catch (e) {
      feilmelding(e);
    }
  }

  // ----- Fakta -----
  const fakta = [
    ['Født', p.fodt],
    ['Fødested', p.fodested],
    ['Død', p.dod],
    ['Bosted', p.bosted],
    ['Yrke', p.yrke]
  ].filter(([, v]) => v);
  const hobbyer = String(p.hobbyer || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

  const faktaBoks = fakta.length || hobbyer.length
    ? h('section', { class: 'fakta' },
      h('h2', {}, 'Fakta'),
      h('dl', {}, fakta.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      hobbyer.length ? h('div', { class: 'hobbyer' }, h('h3', {}, 'Hobbyer og interesser'),
        h('ul', { class: 'merkelapper' }, hobbyer.map((x) => h('li', {}, x)))) : null)
    : null;

  const historie = p.historie
    ? h('section', { class: 'historie' }, h('h2', {}, 'Historie'), avsnitt(p.historie))
    : (app.kanRedigere(p) ? h('section', { class: 'historie tom' }, h('h2', {}, 'Historie'),
      h('p', {}, 'Ingen historie ennå. ', h('a', { href: `#/person/${id}/rediger` }, 'Skriv noen ord'), '.')) : null);

  // ----- Bilder -----
  const galleri = h('section', { class: 'galleri', hidden: true }, h('h2', {}, 'Bilder'), h('div', { class: 'galleri-rutenett' }));
  app.api.hentBilder(id).then((bilder) => {
    if (!bilder.length) return;
    galleri.hidden = false;
    galleri.lastChild.replaceChildren(...bilder.map((b) => h('button', {
      type: 'button', class: 'galleri-bilde', onclick: () => visLysbilde(b)
    }, h('img', { src: b.url, alt: b.tekst || `Bilde av ${p.navn}`, loading: 'lazy' }))));
  }).catch(feilmelding);

  // ----- Familie -----
  const grupper = [
    ['Foreldre', app.slekt.foreldre(id)],
    ['Partner', app.slekt.partnere(id)],
    ['Søsken', app.slekt.sosken(id)],
    ['Barn', app.slekt.barn(id)]
  ].filter(([, ider]) => ider.length);

  const leggTil = [];
  const egen = app.erAdmin() || erMeg;
  if (egen) leggTil.push(['barn', 'Barn']);
  if (egen && !app.slekt.partnere(id).length) leggTil.push(['partner', 'Partner']);
  if (app.erAdmin() && !p.far) leggTil.push(['far', 'Far']);
  if (app.erAdmin() && !p.mor) leggTil.push(['mor', 'Mor']);
  if (app.erAdmin() && (p.far || p.mor)) leggTil.push(['sosken', 'Søsken']);

  const familie = h('section', { class: 'familie' },
    h('h2', {}, 'Familie'),
    grupper.length ? grupper.map(([tittel, ider]) => h('div', { class: 'familie-gruppe' },
      h('h3', {}, tittel), h('div', { class: 'brikker' }, ider.map((x) => personBrikke(app, x)))))
      : h('p', { class: 'dempet' }, 'Ingen familie lagt inn ennå.'),
    leggTil.length ? h('div', { class: 'legg-til' },
      h('h3', {}, 'Legg til i familien'),
      h('div', { class: 'legg-til-knapper' }, leggTil.map(([rel, tekst]) =>
        h('a', { class: 'knapp liten', href: `#/ny?rel=${rel}&til=${id}` }, `+ ${tekst}`)))) : null);

  const innhold = h('article', { class: 'side-innhold profil' },
    lukkKnapp(app), topp, handlinger, invitasjonBoks,
    h('div', { class: 'profil-kolonner' },
      h('div', {}, historie, galleri),
      h('div', {}, faktaBoks, familie)));
  innhold.style.setProperty('--farge', farge);
  side.replaceChildren(innhold);
}

export function visInvitasjon(boks, navn, kode) {
  const lenke = invitasjonsLenke(kode);
  const felt = h('input', { type: 'text', readonly: true, value: lenke, 'aria-label': 'Invitasjonslenke' });
  boks.hidden = false;
  boks.replaceChildren(
    h('p', {}, h('strong', {}, `Invitasjonslenke for ${navn}`), ' (gjelder i 30 dager, kan brukes én gang):'),
    h('div', { class: 'kopier-rad' }, felt, h('button', {
      type: 'button',
      class: 'knapp',
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(lenke);
          melding('Lenken er kopiert. Send den til personen på SMS eller e-post.', 'ok');
        } catch {
          felt.select();
        }
      }
    }, 'Kopier')));
  felt.addEventListener('focus', () => felt.select());
}

function visLysbilde(bilde) {
  const lukk = () => {
    boks.remove();
    document.removeEventListener('keydown', tast);
  };
  const tast = (e) => { if (e.key === 'Escape') lukk(); };
  const boks = h('div', { class: 'lysbilde', role: 'dialog', 'aria-label': 'Bilde', onclick: lukk },
    h('figure', {}, h('img', { src: bilde.url, alt: bilde.tekst || '' }), bilde.tekst ? h('figcaption', {}, bilde.tekst) : null),
    h('button', { type: 'button', class: 'lukk', 'aria-label': 'Lukk' }, '×'));
  document.addEventListener('keydown', tast);
  document.body.appendChild(boks);
}
