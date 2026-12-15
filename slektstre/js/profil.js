// Profilsiden til en karakter: bilde, fakta, historie, bilder og familie.
import { h, initialer, avsnitt, feilmelding, melding } from './hjelp.js';
import { FARGER, PARTNERFORMER, AVSLUTNING } from './relasjoner.js';
import { livTekst, erDod } from './person.js';
import { visDato } from './dato.js';
import { finnAvvik } from './regler.js';

export function invitasjonsLenke(kode) {
  return `${location.origin}${location.pathname}?invitasjon=${encodeURIComponent(kode)}`;
}

export function lukkKnapp(app) {
  return h('a', { class: 'lukk', href: app.treRute(), 'aria-label': 'Lukk og gå tilbake til treet' }, '×');
}

/** Liten lenke til en person, med slektskap og eventuelt en ekstra linje */
export function personBrikke(app, id, detalj = '') {
  const q = app.slekt.byId.get(id);
  if (!q) return null;
  const r = app.relasjonTilMeg(id);
  const lenke = h('a', { class: `brikke${q.ukjent ? ' ukjent-person' : ''}`, href: `#/person/${id}` },
    h('span', { class: 'brikke-bilde' }, q.bilde ? h('img', { src: q.bilde, alt: '' }) : (q.ukjent ? '?' : initialer(q.navn))),
    h('span', {},
      h('span', { class: 'brikke-navn' }, q.navn),
      r.tekst ? h('span', { class: 'brikke-rel' }, r.tekst) : null,
      detalj ? h('span', { class: 'brikke-detalj' }, detalj) : null));
  lenke.style.setProperty('--farge', FARGER[r.type] || FARGER.ukjent);
  return lenke;
}

/** «Gift 1992», «Samboere 1983–1987, slått opp» */
export function partnerDetalj(k) {
  if (!k) return '';
  const form = k.variant === 'partner' ? '' : PARTNERFORMER[k.variant];
  let tid = '';
  if (k.start && k.slutt) tid = `${visDato(k.start, { kort: true })}–${visDato(k.slutt, { kort: true })}`;
  else if (k.start) tid = k.variant === 'gift' ? visDato(k.start) : `fra ${visDato(k.start)}`;
  else if (k.slutt) tid = `til ${visDato(k.slutt)}`;
  const deler = [[form, tid].filter(Boolean).join(' '), k.avsluttet ? AVSLUTNING[k.avsluttet].toLowerCase() : ''];
  if (k.sikkerhet === 'usikker') deler.push('usikkert');
  return deler.filter(Boolean).join(', ');
}

function kantDetalj(k) {
  if (!k) return '';
  return [k.sikkerhet === 'usikker' ? 'Usikker kobling' : '', k.kilde ? `Kilde: ${k.kilde}` : ''].filter(Boolean).join(' · ');
}

export function visProfil(app, side, id) {
  const p = app.slekt.byId.get(id);
  if (!p) {
    const slettet = app.slettede.find((x) => x.id === id);
    side.replaceChildren(h('article', { class: 'side-innhold' }, lukkKnapp(app),
      h('h1', {}, slettet ? `${slettet.navn} er slettet` : 'Fant ikke personen'),
      slettet && app.erAdmin() ? h('p', {}, 'Personen ligger i papirkurven. ', h('a', { href: '#/admin' }, 'Gjenopprett fra admin-siden'), '.') : null,
      h('p', {}, h('a', { href: app.treRute() }, 'Tilbake til treet'))));
    return;
  }

  const r = app.relasjonTilMeg(id);
  const erMeg = id === app.meg.personId;
  const farge = FARGER[erMeg ? 'rot' : r.type] || FARGER.ukjent;
  const s = app.slekt;

  // ----- Topp -----
  const navnLinje = [
    p.fodenavn ? `født ${p.fodenavn}` : '',
    p.andreNavn ? `også kjent som ${p.andreNavn}` : ''
  ].filter(Boolean).join(', ');
  const liv = livTekst(p);

  const topp = h('header', { class: 'profil-topp' },
    h('div', { class: 'profil-bilde' }, p.bilde ? h('img', { src: p.bilde, alt: `Bilde av ${p.navn}` }) : (p.ukjent ? '?' : initialer(p.navn))),
    h('p', { class: 'profil-relasjon' }, erMeg ? 'Meg' : r.tekst),
    h('h1', {}, p.ukjent ? 'Ukjent person' : p.navn),
    navnLinje ? h('p', { class: 'profil-navn-ekstra' }, navnLinje) : null,
    liv ? h('p', { class: 'profil-fodt' }, liv) : null,
    p.ukjent
      ? h('p', { class: 'profil-status' }, 'Vi vet ikke hvem dette er ennå. Fyll inn navnet når dere finner ut av det.')
      : h('p', { class: `profil-status${p.brukerId ? ' aktiv' : ''}` }, p.brukerId ? 'Har egen bruker' : 'Ingen bruker ennå'));

  // ----- Handlinger -----
  const handlinger = h('div', { class: 'handlinger' },
    app.kanRedigere(p) ? h('a', { class: 'knapp primar', href: `#/person/${id}/rediger` }, erMeg ? 'Rediger min profil' : (p.ukjent ? 'Fyll inn' : 'Rediger')) : null,
    id !== app.treRot ? h('a', { class: 'knapp', href: `#/tre/${id}` }, `Sett ${p.kortnavn} i midten av treet`) : null,
    app.erAdmin() && !p.brukerId && !p.ukjent && !erDod(p) ? h('button', { type: 'button', class: 'knapp', onclick: () => inviter() }, 'Inviter til å ta over') : null,
    app.erAdmin() ? h('a', { class: 'knapp', href: `#/admin?slaa=${id}` }, 'Slå sammen med …') : null);
  const invitasjonBoks = h('div', { class: 'invitasjon-boks', hidden: true });

  async function inviter() {
    try {
      const inv = await app.api.lagInvitasjon(id);
      visInvitasjon(invitasjonBoks, p.navn, inv.kode);
    } catch (e) {
      feilmelding(e);
    }
  }

  // ----- Ting å sjekke -----
  const avvik = app.kanRedigere(p) || app.erAdmin() ? finnAvvik(s, id) : [];
  const sjekkBoks = avvik.length ? h('section', { class: 'sjekk-boks' },
    h('h2', {}, 'Verdt å sjekke'),
    h('ul', {}, avvik.map((a) => h('li', {}, a.tekst)))) : null;

  // ----- Fakta -----
  const dod = erDod(p);
  const fakta = [
    ['Født', p.fodt ? visDato(p.fodt) : ''],
    ['Fødested', p.fodested],
    ['Død', p.dod ? visDato(p.dod) : (p.erDod ? 'Ja, ukjent når' : '')],
    ['Dødssted', p.dodssted],
    [dod ? 'Bodde' : 'Bosted', p.bosted],
    ['Yrke', p.yrke]
  ].filter(([, v]) => v);
  const hobbyer = String(p.hobbyer || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

  const faktaBoks = fakta.length || hobbyer.length || p.kilder
    ? h('section', { class: 'fakta' },
      h('h2', {}, 'Fakta'),
      fakta.length ? h('dl', {}, fakta.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])) : null,
      hobbyer.length ? h('div', { class: 'hobbyer' }, h('h3', {}, 'Hobbyer og interesser'),
        h('ul', { class: 'merkelapper' }, hobbyer.map((x) => h('li', {}, x)))) : null,
      p.kilder ? h('div', { class: 'kilder' }, h('h3', {}, 'Kilder'), avsnitt(p.kilder)) : null)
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
  const brikker = (liste) => h('div', { class: 'brikker' }, liste.map(([x, detalj]) => personBrikke(app, x, detalj)));
  const gruppe = (tittel, liste) => (liste.length ? h('div', { class: 'familie-gruppe' }, h('h3', {}, tittel), brikker(liste)) : null);

  const foreldre = s.foreldreKanter(id).map((k) => [k.fra, kantDetalj(k)]);
  const partnere = s.partnere(id).map((q) => [q, partnerDetalj(s.partnerKant(id, q))]);
  const sosken = s.sosken(id).map((x) => [x, '']);

  // Barn, gruppert etter hvem den andre forelderen er
  const rekkefolge = s.barn(id);
  const barneGrupper = new Map();
  const kanter = [...s.barneKanter(id)].sort((a, b) => (rekkefolge.indexOf(a.til) + 1 || 999) - (rekkefolge.indexOf(b.til) + 1 || 999));
  for (const k of kanter) {
    const hoved = s.foreldre(k.til);
    const andre = hoved.includes(id) ? hoved.filter((f) => f !== id) : null;
    const nokkel = andre === null ? 'andre' : andre.join('|');
    if (!barneGrupper.has(nokkel)) barneGrupper.set(nokkel, { andre, barn: [] });
    barneGrupper.get(nokkel).barn.push([k.til, kantDetalj(k)]);
  }
  const flereGrupper = barneGrupper.size > 1;
  const barneTittel = ({ andre }) => {
    if (andre === null) return 'Andre barn';
    if (!flereGrupper) return 'Barn';
    if (!andre.length) return 'Barn (den andre forelderen er ikke lagt inn)';
    return `Barn med ${andre.map((f) => s.byId.get(f).navn).join(' og ')}`;
  };

  const familieGrupper = [
    gruppe(foreldre.length === 1 ? 'Forelder' : 'Foreldre', foreldre),
    gruppe(partnere.length === 1 ? 'Partner' : 'Partnere', partnere),
    gruppe('Søsken', sosken),
    ...[...barneGrupper.values()].map((g) => gruppe(barneTittel(g), g.barn))
  ].filter(Boolean);

  // Legg til: bare det jeg har lov til
  const ny = app.nyPersonUtkast();
  const kan = (type, fra, til) => app.kanEndreRelasjon(type, fra, til, ny);
  const leggTil = [];
  if (kan('forelder', id, ny.id)) leggTil.push(['barn', 'Barn']);
  if (kan('partner', id, ny.id)) leggTil.push(['partner', 'Partner']);
  const hovedforeldre = s.foreldre(id);
  if (hovedforeldre.length < 2 && kan('forelder', ny.id, id)) {
    const harFar = hovedforeldre.some((f) => s.byId.get(f).kjonn === 'm');
    const harMor = hovedforeldre.some((f) => s.byId.get(f).kjonn === 'k');
    if (!harFar) leggTil.push(['forelder&kjonn=m', 'Far']);
    if (!harMor) leggTil.push(['forelder&kjonn=k', 'Mor']);
    if (harFar || harMor) leggTil.push(['forelder', 'Forelder']);
  }
  const kanSosken = hovedforeldre.length
    ? hovedforeldre.some((f) => kan('forelder', f, ny.id))
    : kan('forelder', ny.id, id);
  if (kanSosken) leggTil.push(['sosken', 'Søsken']);

  const familie = h('section', { class: 'familie' },
    h('h2', {}, 'Familie'),
    familieGrupper.length ? familieGrupper : h('p', { class: 'dempet' }, 'Ingen familie lagt inn ennå.'),
    leggTil.length ? h('div', { class: 'legg-til' },
      h('h3', {}, 'Legg til i familien'),
      h('div', { class: 'legg-til-knapper' }, leggTil.map(([rel, tekst]) =>
        h('a', { class: 'knapp liten', href: `#/ny?rel=${rel}&til=${id}` }, `+ ${tekst}`))),
      app.kanRedigere(p) ? h('p', { class: 'hint' }, 'Finnes personen allerede i treet? ',
        h('a', { href: `#/person/${id}/rediger?del=familie` }, 'Koble til en som finnes'), '.') : null) : null);

  const innhold = h('article', { class: 'side-innhold profil' },
    lukkKnapp(app), topp, handlinger, invitasjonBoks, sjekkBoks,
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
