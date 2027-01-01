// Personsiden: hver person har sin egen side, bygd opp som en artikkel i et oppslagsverk,
// med fanene Les, Rediger og (for admin) Historikk.
import { h, initialer, feilmelding, melding } from './hjelp.js';
import { FARGER, PARTNERFORMER, AVSLUTNING, FORELDERTYPER, blodsband, aneavfallTekst, foranTil, stegOrd } from './relasjoner.js';
import { erDod, livUkjent, aarKort, iSted, stedUten } from './person.js';
import { visDato, visDatoISetning, alderTekst } from './dato.js';
import { finnAvvik } from './regler.js';
import { delArtikkel, blokkNode, inlineNoder, tolkBlokker, escMd, nySamling } from './wiki.js';
import { merkOrd } from './ordliste.js';
import { delingsadresse } from './lager.js';
import { hoppTilDel } from './hopp.js';
import { noteTall, noteListe } from './noter.js';
import { fortellingerOm, lenkeTilFortelling } from './fortellingsdata.js';
import { visVedlegg, vedleggTittel, visTekstbilder, reserverTekstbilder } from './vedlegg.js';

export function invitasjonsLenke(kode) {
  const adresse = delingsadresse();
  return `${adresse}${adresse.includes('?') ? '&' : '?'}invitasjon=${encodeURIComponent(kode)}`;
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

/** «Gift 1992», «Forlovet 1950», «Samboere 1983–1987, slått opp» */
export function partnerDetalj(k) {
  if (!k) return '';
  const form = k.variant === 'partner' ? '' : PARTNERFORMER[k.variant];
  let tid = '';
  if (k.start && k.slutt) tid = `${visDato(k.start, { kort: true })}–${visDato(k.slutt, { kort: true })}`;
  else if (k.start) tid = k.variant === 'gift' || k.variant === 'forlovet' ? visDato(k.start) : `fra ${visDato(k.start)}`;
  else if (k.slutt) tid = `til ${visDato(k.slutt)}`;
  const deler = [[form, tid].filter(Boolean).join(' '), k.avsluttet ? AVSLUTNING[k.avsluttet].toLowerCase() : ''];
  if (k.sikkerhet === 'usikker') deler.push('usikkert');
  return deler.filter(Boolean).join(', ');
}

/** Partnerdetaljen, og om de var i slekt fra før: «Gift 1890, tremenning» */
function partnerMedBand(s, id, q) {
  const band = blodsband(s, id, q);
  return [partnerDetalj(s.partnerKant(id, q)), band ? band.entall : ''].filter(Boolean).join(', ');
}

function kantDetalj(k) {
  if (!k) return '';
  return [k.sikkerhet === 'usikker' ? 'Usikker kobling' : '', k.kilde ? `Kilde: ${k.kilde}` : ''].filter(Boolean).join(' · ');
}

const TALLORD = ['null', 'ett', 'to', 'tre', 'fire', 'fem', 'seks', 'sju', 'åtte', 'ni', 'ti', 'elleve', 'tolv'];
const PARFORM = { gift: 'gift med', forlovet: 'forlovet med', samboer: 'samboer med', kjaerester: 'kjæreste med', partner: 'sammen med' };

/** «A», «A og B», «A, B og C» med lenker */
function oppramsing(deler) {
  const ut = [];
  deler.forEach((d, i) => {
    if (i > 0) ut.push(i === deler.length - 1 ? ' og ' : ', ');
    ut.push(d);
  });
  return ut;
}

function personLenke(app, id) {
  const q = app.slekt.byId.get(id);
  return h('a', { class: 'wiki-lenke', href: `#/person/${id}` }, q.navn);
}

/** [Navn](#/person/id) */
function lenkeMd(app, id) {
  return `[${escMd(app.slekt.byId.get(id).navn)}](#/person/${id})`;
}

/**
 * Innledningen øverst, slik et oppslagsverk begynner en artikkel:
 * «Ola Nordmann (født 1950 i Bergen) er far til Nils. Han er gift med Kari. De har to barn.»
 * Lages som tekst i samme format som resten av artikkelen, så den kan tas med inn i redigeringen
 * og skrives om for hånd. Slektskapet («er mor til …») regnes fra den som er logget inn.
 */
/** «Voss (Vossestrand), Hordaland» → «Voss, Hordaland» */
const utenParentes = (sted) => String(sted || '').replace(/\s*\([^()]*\)/g, '').replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ').trim();

export function ingressMd(app, p, r) {
  const s = app.slekt;
  const dod = erDod(p);
  const pron = p.kjonn === 'm' ? 'Han' : p.kjonn === 'k' ? 'Hun' : 'Hen';
  if (p.ukjent) return 'Vi vet ikke hvem dette er ennå. Fyll inn navnet når dere finner ut av det.';
  const parentes = [];
  // Innledningen står selv i parentes, så forklaringer i stedsnavnet («Voss (Vossestrand)») tas bort her.
  // Faktaboksen viser hele stedsnavnet.
  const fodested = utenParentes(p.fodested);
  const dodssted = utenParentes(p.dodssted);
  if (p.fodt) parentes.push(`født ${visDatoISetning(p.fodt)}${fodested ? ` ${iSted(fodested)}` : ''}`);
  else if (fodested) parentes.push(`født ${iSted(fodested)}`);
  if (p.dod) parentes.push(`død ${visDatoISetning(p.dod)}${dodssted ? ` ${iSted(dodssted)}` : ''}`);
  else if (dodssted) parentes.push(`død ${iSted(dodssted)}`);
  else if (p.erDod) parentes.push('død');

  let forste = `**${escMd(p.navn)}**`;
  if (parentes.length) forste += ` (${escMd(parentes.join(', '))})`;
  const fraId = app.meg.personId && s.byId.has(app.meg.personId) ? app.meg.personId : app.treRot;
  const rel = ((r && r.tekst) || '').replace(/\s*\(.*\)$/, '').toLowerCase();
  if (r && r.fjern && fraId) {
    forste += ` ${dod ? 'var' : 'er'} ${r.fjern.id ? 'fjernt i slekt' : 'i slekt'} med ${lenkeMd(app, fraId)} gjennom ${r.fjern.id ? lenkeMd(app, r.fjern.id) : r.fjern.ord}.`;
  } else if (rel && r.type !== 'ukjent' && fraId && fraId !== p.id) forste += ` ${dod ? 'var' : 'er'} ${escMd(foranTil(rel))} til ${lenkeMd(app, fraId)}.`;
  else forste += '.';

  const setninger = [forste];
  // Partnere: «Han er gift med A.» / «Hun var samboer med B (slått opp 2010).»
  const ledd = s.partnere(p.id).map((q) => {
    const k = s.partnerKant(p.id, q) || {};
    const verb = dod || k.avsluttet ? 'var' : 'er';
    const slutt = k.avsluttet
      ? ` (${AVSLUTNING[k.avsluttet].toLowerCase()}${k.slutt ? ` ${visDato(k.slutt, { kort: true })}` : ''})` : '';
    return `${verb} ${PARFORM[k.variant] || 'sammen med'} ${lenkeMd(app, q)}${escMd(slutt)}`;
  });
  if (ledd.length) setninger.push(`${pron} ${ledd.map((l, i) => (i === 0 ? '' : i === ledd.length - 1 ? ', og ' : ', ') + l).join('')}.`);
  const barn = s.barn(p.id);
  if (barn.length) {
    const antall = TALLORD[barn.length] || String(barn.length);
    setninger.push(`${pron} ${dod ? 'hadde' : 'har'} ${antall} barn: ${oppramsing(barn.map((b) => lenkeMd(app, b))).join('')}.`);
  }
  return setninger.join(' ');
}

/** Slektskapet i overskrift og faktaboks. Fjern slekt får med hvem det går gjennom. */
const slektskapTekst = (app, r) => (r.fjern && r.fjern.id ? `Fjern slekt gjennom ${app.slekt.byId.get(r.fjern.id).kortnavn}` : r.tekst);

/** «Vis veien»: alle leddene fram til den som er fjernt i slekt, som navn man kan trykke på */
function veien(app, r) {
  const fraId = app.meg.personId && app.slekt.byId.has(app.meg.personId) ? app.meg.personId : app.treRot;
  const punkt = (id, ord, siste) => h('li', {}, siste ? h('strong', {}, app.slekt.byId.get(id).navn) : personLenke(app, id), h('span', { class: 'veien-ord' }, ord));
  return h('details', { class: 'veien' }, h('summary', {}, 'Vis veien'),
    h('ol', {}, punkt(fraId, fraId === app.meg.personId ? 'deg' : ''), r.vei.map((s, i) => punkt(s.id, stegOrd(app.slekt, s), i === r.vei.length - 1))));
}

/** Innledningen som avsnitt på siden */
export function ingress(app, p, r) {
  const b = tolkBlokker(ingressMd(app, p, r))[0] || { type: 'p', tekst: '' };
  const el = blokkNode(b, finnesFor(app));
  el.classList.add('ingress');
  return el;
}

/** Faktaboksen til høyre: bilde, liv, navn, foreldre, partnere, barn og søsken */
export function infoboks(app, p, r, erMeg) {
  const s = app.slekt;
  const lever = !erDod(p);
  const uvisst = livUkjent(p);
  const alder = uvisst ? null : alderTekst(p.fodt, p.dod, lever);
  const rader = [];
  const rad = (tittel, ...innhold) => {
    const verdi = innhold.flat().filter((x) => x !== null && x !== undefined && x !== '');
    if (verdi.length) rader.push(h('tr', {}, h('th', { scope: 'row' }, tittel), h('td', {}, ...verdi)));
  };
  const linjer = (ider, detalj = () => '') => ider.map((id) => {
    const d = detalj(id);
    return h('div', { class: 'infoboks-person' }, personLenke(app, id), d ? h('span', { class: 'infoboks-detalj' }, ` (${d})`) : null);
  });

  if (p.fodt || p.fodested) {
    rad('Født', p.fodt ? visDato(p.fodt) : null, p.fodt && lever && alder ? ` (${alder})` : null,
      p.fodested ? h('div', {}, stedUten(p.fodested)) : null);
  }
  if (p.dod || p.dodssted || p.erDod) {
    rad('Død', p.dod ? visDato(p.dod) : (p.dodssted ? null : 'Ja, ukjent når'), p.dod && alder ? ` (${alder})` : null,
      p.dodssted ? h('div', {}, stedUten(p.dodssted)) : null);
  } else if (uvisst) rad('Død', 'Ukjent');
  rad('Født som', p.fodenavn);
  rad('Også kjent som', p.andreNavn);
  rad(lever && !uvisst ? 'Bosted' : 'Bodde', p.bosted);
  rad('Yrke', p.yrke);
  const foreldre = s.foreldreSortert(p.id).map((k) => k.fra);
  rad(foreldre.length === 1 ? 'Forelder' : 'Foreldre', linjer(foreldre, (f) => {
    const k = s.kant(f, p.id);
    return [k && k.variant !== 'biologisk' ? FORELDERTYPER[k.variant].toLowerCase() : '', k && k.sikkerhet === 'usikker' ? 'usikker' : '']
      .filter(Boolean).join(', ');
  }));
  const partnere = s.partnere(p.id);
  rad(partnere.length === 1 ? 'Partner' : 'Partnere', linjer(partnere, (q) => partnerMedBand(s, p.id, q)));
  rad('Barn', linjer(s.barn(p.id)));
  const sosken = s.sosken(p.id);
  rad('Søsken', sosken.length > 8 ? `${sosken.length} søsken` : linjer(sosken));
  if (!erMeg && r.tekst && r.type !== 'ukjent') rad('Slektskap', slektskapTekst(app, r));
  const fra = app.meg.personId && s.byId.has(app.meg.personId) ? app.meg.personId : app.treRot;
  if (fra && s.byId.has(fra) && fra !== p.id) rad('Felles ane', aneavfallTekst(s, fra, p.id) || null);
  if (!p.ukjent) rad('Bruker', p.brukerId ? h('span', { class: 'wiki-bruker aktiv' }, 'Har egen bruker') : h('span', { class: 'wiki-bruker' }, 'Ingen bruker ennå'));

  const navn = p.ukjent ? 'Ukjent person' : p.navn;
  const aar = aarKort(p);
  return h('aside', { class: 'infoboks', 'aria-label': `Fakta om ${navn}` },
    h('div', { class: 'infoboks-tittel' }, navn),
    h('figure', { class: 'infoboks-bilde' },
      h('div', { class: 'profil-bilde' }, p.bilde ? h('img', { src: p.bilde, alt: `Bilde av ${p.navn}` }) : (p.ukjent ? '?' : initialer(p.navn))),
      h('figcaption', {}, aar ? `${navn} (${aar})` : navn)),
    rader.length ? h('table', {}, h('tbody', {}, rader)) : null);
}

/** Finnes personen i treet? Lenker til noen som er slettet, vises røde. */
export const finnesFor = (app) => (id) => app.slekt.byId.has(id);

/** Tekst i markdown som avsnitt, lister og overskrifter */
export function mdNoder(app, md) {
  return tolkBlokker(md).map((b) => blokkNode(b, finnesFor(app)));
}

/** Side for en person som ikke finnes (lenger) */
export function ikkeFunnet(app, side, id) {
  const slettet = app.slettede.find((x) => x.id === id);
  side.replaceChildren(h('article', { class: 'side-innhold profil wiki' },
    h('div', { class: 'wiki-stripe' }, h('a', { class: 'wiki-tilbake', href: app.treRute() }, '← Tilbake til treet')),
    h('header', { class: 'wiki-topp' }, h('h1', {}, slettet ? `${slettet.navn} er slettet` : 'Fant ikke personen')),
    slettet && app.erAdmin() ? h('p', {}, 'Personen ligger i papirkurven. ', h('a', { href: '#/admin' }, 'Gjenopprett fra admin-siden'), '.') : null,
    h('p', {}, h('a', { href: app.treRute() }, 'Tilbake til treet'))));
}

/**
 * Rammen rundt personsiden: stripen med «Tilbake til treet», tittelen, fanene
 * (Les, Rediger, Historikk) og handlingene. `modus` er fanen som er valgt.
 */
export function sideSkall(app, p, modus) {
  const id = p.id;
  const r = app.relasjonTilMeg(id);
  const erMeg = id === app.meg.personId;
  const farge = FARGER[erMeg ? 'rot' : r.type] || FARGER.ukjent;

  const fane = (navn, tekst, href) => h('a', {
    class: `wiki-fane${modus === navn ? ' valgt' : ''}`, href, 'aria-current': modus === navn ? 'page' : null
  }, tekst);
  const faner = h('nav', { class: 'wiki-faner', 'aria-label': 'Visning' },
    fane('les', 'Les', `#/person/${id}`),
    app.kanRedigere(p) ? fane('rediger', erMeg ? 'Rediger min side' : (p.ukjent ? 'Fyll inn' : 'Rediger'), `#/person/${id}/rediger`) : null,
    app.erAdmin() ? fane('historikk', 'Historikk', `#/person/${id}/historikk`) : null);

  const invitasjonBoks = h('div', { class: 'invitasjon-boks', hidden: true });
  const inviter = async () => {
    try {
      const inv = await app.api.lagInvitasjon(id);
      visInvitasjon(invitasjonBoks, p.navn, inv.kode);
    } catch (e) {
      feilmelding(e);
    }
  };
  const handlinger = h('div', { class: 'wiki-handlinger' },
    h('a', { class: 'knapp liten', href: `#/tre/${id}` }, id === app.treRot ? 'Vis i treet' : `Sett ${p.kortnavn} i midten av treet`),
    modus === 'les' && app.erAdmin() && !p.brukerId && !p.ukjent && !erDod(p)
      ? h('button', { type: 'button', class: 'knapp liten', onclick: inviter }, 'Inviter til å ta over') : null,
    modus === 'les' && app.erAdmin() ? h('a', { class: 'knapp liten', href: `#/admin?slaa=${id}` }, 'Slå sammen med …') : null);

  const navn = p.ukjent ? 'Ukjent person' : p.navn;
  const navnEkstra = [p.fodenavn ? `født ${p.fodenavn}` : '', p.andreNavn ? `også kjent som ${p.andreNavn}` : ''].filter(Boolean).join(', ');
  const kropp = h('div', { class: 'wiki-kropp' });
  const artikkel = h('article', { class: `side-innhold profil wiki modus-${modus}` },
    h('div', { class: 'wiki-stripe' },
      h('a', { class: 'wiki-tilbake', href: app.treRute() }, '← Tilbake til treet')),
    h('header', { class: 'wiki-topp' },
      h('p', { class: 'wiki-kilde' }, 'Fra Slekta vår', erMeg ? ' · din egen side' : (r.tekst && r.type !== 'ukjent' ? ` · ${r.fjern ? slektskapTekst(app, r).replace(/^./, (b) => b.toLowerCase()) : r.tekst.toLowerCase()}` : '')),
      h('h1', {}, navn),
      navnEkstra ? h('p', { class: 'profil-navn-ekstra' }, navnEkstra) : null,
      h('div', { class: 'wiki-fanerad' }, faner, handlinger)),
    invitasjonBoks,
    kropp);
  artikkel.style.setProperty('--farge', farge);
  return { artikkel, kropp, r, erMeg };
}

/** Lenken «rediger» ved en overskrift, slik som i et oppslagsverk */
function redigerLenke(app, p, del) {
  if (!app.kanRedigere(p)) return null;
  return h('span', { class: 'rediger-lenke' },
    h('a', { href: `#/person/${p.id}/rediger?del=${encodeURIComponent(del)}`, 'aria-label': `Rediger ${del === 'innledning' ? 'innledningen' : 'denne delen'}` }, 'rediger'));
}

const LANG_LISTE = 6; // så mange deler må siden ha før innholdslista foldes sammen

/** `til`: ankeret til seksjonen siden skal åpne på, f.eks. «tekst-oppvekst» */
export function visProfil(app, side, id, til = null) {
  const p = app.slekt.byId.get(id);
  if (!p) return ikkeFunnet(app, side, id);
  const { artikkel, kropp, r, erMeg } = sideSkall(app, p, 'les');
  const s = app.slekt;
  const kan = app.kanRedigere(p);

  // ----- Ting å sjekke (som vedlikeholdsmerkene i et oppslagsverk) -----
  const avvik = kan || app.erAdmin() ? finnAvvik(s, id) : [];
  const sjekkBoks = avvik.length ? h('section', { class: 'sjekk-boks' },
    h('h2', {}, 'Verdt å sjekke'),
    h('ul', {}, avvik.map((a) => h('li', {}, a.tekst)))) : null;

  // ----- Teksten: innledning og egne seksjoner -----
  const finnes = finnesFor(app);
  const { innledning, seksjoner: tekstSeksjoner, egenInnledning } = delArtikkel(p.historie);
  const samling = nySamling({
    noteNode: noteTall
  });
  const tekstNode = (b) => {
    const el = blokkNode(b, finnes, samling);
    for (const note of el.querySelectorAll('.note')) note.closest('p, li').classList.add('har-ord');
    return el;
  };
  const innledningNoder = innledning.map(tekstNode);
  if (!innledningNoder.length && !tekstSeksjoner.length && kan) {
    innledningNoder.push(h('p', { class: 'dempet tom-tekst' }, 'Ingen tekst ennå. ',
      h('a', { href: `#/person/${id}/rediger?del=tekst` }, `Skriv om ${p.kortnavn}`),
      ': hvem hen er eller var, minner og anekdoter. Du kan lage egne deler med overskrifter, som Oppvekst, Arbeid eller Minner.'));
  }

  const seksjoner = [];
  const seksjon = (anker, tittel, ...innhold) => {
    const el = h('section', { class: `wiki-seksjon ${anker}`, id: `seksjon-${anker}` },
      h('h2', {}, h('span', { class: 'overskrift-tekst' }, tittel), redigerLenke(app, p, anker)), ...innhold);
    seksjoner.push({ anker, tittel: typeof tittel === 'string' ? tittel : el.querySelector('h2 .overskrift-tekst').textContent, el });
    return el;
  };
  for (const t of tekstSeksjoner) {
    seksjon(`tekst-${t.anker}`, inlineNoder(t.tittel, finnes), t.blokker.map(tekstNode));
  }
  merkOrd([...innledningNoder, ...seksjoner.map((x) => x.el)]);

  // Familie, med barn gruppert etter hvem den andre forelderen er
  const brikker = (liste) => h('div', { class: 'brikker' }, liste.map(([x, detalj]) => personBrikke(app, x, detalj)));
  const gruppe = (tittel, liste) => (liste.length ? h('div', { class: 'familie-gruppe' }, h('h3', {}, tittel), brikker(liste)) : null);
  const foreldre = s.foreldreSortert(id).map((k) => [k.fra, kantDetalj(k)]);
  const partnere = s.partnere(id).map((q) => [q, partnerMedBand(s, id, q)]);
  const sosken = s.sosken(id).map((x) => [x, '']);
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
  const kanKoble = (type, fra, til) => app.kanEndreRelasjon(type, fra, til, ny);
  const leggTil = [];
  if (kanKoble('forelder', id, ny.id)) leggTil.push(['barn', 'Barn']);
  if (kanKoble('partner', id, ny.id)) leggTil.push(['partner', 'Partner']);
  const hovedforeldre = s.foreldre(id);
  if (hovedforeldre.length < 2 && kanKoble('forelder', ny.id, id)) {
    const harFar = hovedforeldre.some((f) => s.byId.get(f).kjonn === 'm');
    const harMor = hovedforeldre.some((f) => s.byId.get(f).kjonn === 'k');
    if (!harFar) leggTil.push(['forelder&kjonn=m', 'Far']);
    if (!harMor) leggTil.push(['forelder&kjonn=k', 'Mor']);
    if (harFar || harMor) leggTil.push(['forelder', 'Forelder']);
  }
  const kanSosken = hovedforeldre.length
    ? hovedforeldre.some((f) => kanKoble('forelder', f, ny.id))
    : kanKoble('forelder', ny.id, id);
  if (kanSosken) leggTil.push(['sosken', 'Søsken']);

  seksjon('familie', 'Familie',
    familieGrupper.length ? familieGrupper : h('p', { class: 'dempet' }, 'Ingen familie lagt inn ennå.'),
    leggTil.length ? h('div', { class: 'legg-til' },
      h('h3', {}, 'Legg til i familien'),
      h('div', { class: 'legg-til-knapper' }, leggTil.map(([rel, tekst]) =>
        h('a', { class: 'knapp liten', href: `#/ny?rel=${rel}&til=${id}` }, `+ ${tekst}`))),
      kan ? h('p', { class: 'hint' }, 'Finnes personen allerede i treet? ',
        h('a', { href: `#/person/${id}/rediger?del=familie` }, 'Koble til en som finnes'), ' (også søsken).') : null,
      // Inngiftede har foreldrene sine i en annen slekt. De vises ikke for medlemmet, og skal ikke legges inn en gang til.
      kan && app.harForeldreUtenfor(id) ? h('p', { class: 'hint foreldre-utenfor' }, hovedforeldre.length
        ? `${p.kortnavn} har også en forelder i en annen slekt, som ikke vises her. Bare admin kan endre foreldrene.`
        : `Foreldrene til ${p.kortnavn} hører til en annen slekt og vises ikke her. Bare admin kan endre dem.`) : null) : null);

  // Fortellingene personen er med i. Seksjonen kommer bare når det finnes noen.
  const fortellingBoks = h('ul', { class: 'fort-med' });
  const fortellinger = seksjon('fortellinger', 'Er med i fortellingen', fortellingBoks);
  fortellinger.querySelector('.rediger-lenke')?.remove();
  fortellinger.hidden = true;

  // Bilder og dokumenter: seksjonen og lenken i innholdslista dukker opp når vedleggene er hentet
  const vedleggBoks = h('div', { class: 'vedlegg-visning' });
  const galleri = seksjon('bilder', 'Bilder', vedleggBoks);
  galleri.classList.add('galleri');
  galleri.hidden = true;

  const hobbyer = String(p.hobbyer || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
  if (hobbyer.length) seksjon('interesser', 'Hobbyer og interesser', h('ul', { class: 'merkelapper' }, hobbyer.map((x) => h('li', {}, x))));
  if (samling.noter.length) {
    const noter = seksjon('noter', 'Noter', noteListe(samling.noter, kropp, finnes));
    noter.querySelector('.rediger-lenke')?.remove();
  }
  if (p.kilder) seksjon('kilder', 'Kilder', h('div', { class: 'kilder' }, mdNoder(app, p.kilder)));

  // Privat: notater bare admin ser. Seksjonen dukker opp når notatet er hentet og ikke er tomt.
  const privatBoks = h('div', { class: 'privat-innhold' });
  const privat = app.erAdmin() && app.api.hentPrivat
    ? seksjon('privat', 'Privat', h('p', { class: 'hint privat-hint' }, h('span', { class: 'merke privat-merke' }, 'Privat'), ' Bare synlig for deg som admin.'), privatBoks)
    : null;
  if (privat) {
    privat.classList.add('privat');
    privat.hidden = true;
  }

  // ----- Innholdsliste -----
  const innholdLenker = new Map();
  const innhold = h('nav', { class: 'wiki-innhold', 'aria-label': 'Innhold' },
    h('p', { class: 'wiki-innhold-tittel' }, 'Innhold'),
    h('ol', {}, seksjoner.map(({ anker, tittel, el }) => {
      const li = h('li', {}, h('button', {
        type: 'button', class: 'lenke-knapp',
        onclick: () => {
          visInnhold(false);
          hoppTilDel(side, el.querySelector('h2'));
        }
      }, tittel));
      if (el.hidden) li.hidden = true;
      innholdLenker.set(anker, li);
      return li;
    })));

  // På telefon er en lang innholdsliste foldet sammen, og kan hentes fram fra stripa øverst hvor som helst i teksten
  const apne = h('button', { type: 'button', class: 'innhold-apne', 'aria-expanded': 'false', 'aria-controls': 'innholdListe', onclick: () => visInnhold(!innhold.classList.contains('apen')) }, 'Innhold');
  const visInnhold = (paa) => {
    innhold.classList.toggle('apen', paa);
    apne.setAttribute('aria-expanded', String(paa));
  };
  if (seksjoner.length > LANG_LISTE) {
    innhold.classList.add('foldet');
    innhold.querySelector('ol').id = 'innholdListe';
    innhold.prepend(apne);
    artikkel.querySelector('.wiki-stripe').append(h('button', { type: 'button', class: 'innhold-hent', onclick: () => {
      visInnhold(true);
      hoppTilDel(side, apne);
    } }, 'Innhold'));
  }

  // Seksjoner som hentes etterpå: vis seksjonen og lenken i innholdslista
  const visSeksjon = (el, anker) => {
    el.hidden = false;
    innholdLenker.get(anker).hidden = false;
    // Innholdslista vises når det er mer enn én seksjon, også når denne kom til etterpå
    const forste = seksjoner.find((x) => !x.el.hidden);
    if (!innhold.isConnected && forste && forste.el.isConnected && seksjoner.filter((x) => !x.el.hidden).length > 1) forste.el.before(innhold);
  };

  app.api.hentVedlegg(id).then((liste) => {
    visTekstbilder(app, p, samling.bilder, liste, finnes);
    if (!liste.length) return;
    const tittel = vedleggTittel(liste);
    galleri.querySelector('h2 .overskrift-tekst').textContent = tittel;
    innholdLenker.get('bilder').querySelector('button').textContent = tittel;
    visVedlegg(app, p, vedleggBoks, liste);
    visSeksjon(galleri, 'bilder');
  }).catch(feilmelding);

  app.hentFortellinger?.().then((alle) => {
    const med = fortellingerOm(alle, id);
    if (!med.length) return;
    const tittel = med.length === 1 ? 'Er med i fortellingen' : 'Er med i fortellingene';
    fortellinger.querySelector('h2 .overskrift-tekst').textContent = tittel;
    innholdLenker.get('fortellinger').querySelector('button').textContent = tittel;
    fortellingBoks.replaceChildren(...med.map((f) => h('li', {}, h('a', { href: lenkeTilFortelling(f) }, f.tittel), h('span', {}, f.ingress))));
    visSeksjon(fortellinger, 'fortellinger');
  });

  if (privat) {
    app.api.hentPrivat(id).then((x) => {
      if (!x || (!x.tekst && !x.kilder)) return;
      privatBoks.replaceChildren(...[
        ...(x.tekst ? mdNoder(app, x.tekst) : []),
        x.kilder ? h('div', { class: 'kilder' }, h('h3', {}, 'Kilder'), mdNoder(app, x.kilder)) : null
      ].filter(Boolean));
      visSeksjon(privat, 'privat');
    // Uten tabellen for private notater (eldre database) vises bare ingenting
    }).catch((e) => console.warn('Private notater:', e));
  }

  kropp.append(...[
    sjekkBoks,
    infoboks(app, p, r, erMeg),
    // Innledningen lages av opplysningene, til noen skriver den om for hånd
    egenInnledning ? null : ingress(app, p, r),
    r.fjern ? veien(app, r) : null,
    innledningNoder.length ? h('div', { class: `wiki-tekst innledning${egenInnledning ? ' egen' : ''}` }, innledningNoder) : null,
    seksjoner.filter((x) => !x.el.hidden).length > 1 || tekstSeksjoner.length ? innhold : null,
    ...seksjoner.map((x) => x.el)
  ].filter(Boolean));
  side.replaceChildren(artikkel);
  reserverTekstbilder(samling.bilder);
  const mal = til && seksjoner.find((x) => x.anker === til);
  if (mal) hoppTilDel(side, mal.el.querySelector('h2'));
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
