// Historiesiden: merkedager i dag, dagens historie og alle som har en tekst det er verdt å lese.
import { h, initialer, stor } from './hjelp.js';
import { FARGER } from './relasjoner.js';
import { erDod, livUkjent, aarKort, aarstall } from './person.js';
import { visDato, erEksakt, lesKode } from './dato.js';
import { delArtikkel, renTekst } from './wiki.js';
import { brett, sokPersoner } from './sok.js';
import { inngang } from './fortellingsdata.js';
import { sidemeny } from './sidemeny.js';

/** Så mange tegn må en tekst uten egne overskrifter ha for å regnes som en historie */
export const MIN_TEGN = 400;
/** «Dagens historie» velges helst blant tekster på minst så mange tegn */
const DAGENS_TEGN = 300;
const VIS_OM_GANGEN = 12;
const VIS_KAPITLER = 4;
// «Dagens historie» velges i egen slekt og partnerens, høyst så mange ledd unna
const NAER = 7;
const DOGN = 24 * 60 * 60 * 1000;

// ---------------- Hva som finnes ----------------

// Bildetekster hører til bildene, og ville ellers havnet midt i utdragene
const blokkTekst = (blokker) => blokker
  .filter((b) => b.type !== 'bilde')
  .flatMap((b) => (b.type === 'ul' || b.type === 'ol' ? b.punkter : [b.tekst]))
  .flatMap((t) => renTekst(t)).map((t) => t.trim()).filter(Boolean).join(' ');

/** Begynnelsen av en tekst, kuttet mellom to ord */
export function utdrag(tekst, maks = 190) {
  if (tekst.length <= maks) return tekst;
  return `${tekst.slice(0, maks).replace(/\s+\S*$/, '').replace(/[,;:–-]+$/, '')}\u00a0…`;
}

/**
 * Alle med en historie: { id, tekst, tegn, kapitler: [{ tittel, anker, tekst }] }.
 * Har teksten egne overskrifter, er hver av dem et kapittel.
 */
export function finnHistorier(personer) {
  const ut = [];
  for (const p of personer) {
    if (p.ukjent || !p.historie) continue;
    const { innledning, seksjoner } = delArtikkel(p.historie);
    const kapitler = seksjoner.map((s) => ({ tittel: s.ren, anker: s.anker, tekst: blokkTekst(s.blokker) })).filter((k) => k.tekst);
    const start = blokkTekst(innledning);
    const tegn = start.length + kapitler.reduce((sum, k) => sum + k.tekst.length, 0);
    if (!kapitler.length && tegn < MIN_TEGN) continue;
    ut.push({ id: p.id, tekst: start || kapitler[0].tekst, tegn, kapitler });
  }
  return ut;
}

const harOrd = (tekst, ord) => ord.every((o) => ` ${tekst}`.includes(` ${o}`));
const sokeord = (sporring) => brett(sporring).split(' ').filter(Boolean);

/**
 * Historiene som passer til søket: først de som heter det, så de med ordene i en tittel,
 * til slutt de som bare har dem i teksten. Ellers er rekkefølgen den samme som før søket.
 */
export function sokHistorier(historier, byId, sporring) {
  const ord = sokeord(sporring);
  if (!ord.length) return historier;
  const navn = new Set(sokPersoner(historier.map((x) => byId.get(x.id)), sporring).map((t) => t.person.id));
  const plass = (x) => {
    if (navn.has(x.id)) return 0;
    if (harOrd(brett(x.kapitler.map((k) => k.tittel).join(' ')), ord)) return 1;
    // Teksten brettes bare første gang noen søker
    x.sokbar ??= brett([x.tekst, ...x.kapitler.flatMap((k) => [k.tittel, k.tekst])].join(' '));
    return harOrd(x.sokbar, ord) ? 2 : 3;
  };
  return historier.map((x) => [x, plass(x)]).filter(([, n]) => n < 3).sort((a, b) => a[1] - b[1]).map(([x]) => x);
}

/** Den første setningen i historien med et av ordene i søket, så man ser hvorfor den er med */
export function setningMed(x, sporring) {
  const ord = sokeord(sporring);
  const setninger = [x.tekst, ...x.kapitler.map((k) => k.tekst)].flatMap((t) => t.split(/(?<=[.!?]»?)\s+(?=[«A-ZÆØÅ])/));
  return setninger.find((s) => harOrd(brett(s), ord)) || setninger.find((s) => ord.some((o) => harOrd(brett(s), [o]))) || '';
}

/** Samme historie hele dagen, og en annen i morgen. Bare personer som er døde. */
export function dagensHistorie(historier, byId, dato = new Date()) {
  const alle = historier.filter((x) => erDod(byId.get(x.id)))
    .flatMap((x) => (x.kapitler.length ? x.kapitler.map((k) => ({ id: x.id, ...k })) : [{ id: x.id, tittel: '', anker: '', tekst: x.tekst }]))
    .sort((a, b) => (a.id + a.anker < b.id + b.anker ? -1 : 1));
  // Et par setninger er for lite til å være dagens historie, så lenge det finnes noe lengre
  const lange = alle.filter((x) => x.tekst.length >= DAGENS_TEGN);
  const valg = lange.length ? lange : alle;
  if (!valg.length) return null;
  const dag = Math.floor(Date.UTC(dato.getFullYear(), dato.getMonth(), dato.getDate()) / DOGN);
  // Et primtall som steg, så nabodager ikke gir naboer i lista
  return valg[(dag * 7919) % valg.length];
}

// ---------------- Merkedager ----------------

const skuddaar = (aar) => new Date(aar, 1, 29).getMonth() === 1;

/** Dager til neste gang datoen kommer (0 er i dag), og hvilket år det er */
function nesteGang(kode, dato) {
  const { mnd, dag } = lesKode(kode).a;
  const iDag = Date.UTC(dato.getFullYear(), dato.getMonth(), dato.getDate());
  for (const aar of [dato.getFullYear(), dato.getFullYear() + 1]) {
    // Født på skuddårsdagen: feires 28. februar de andre årene
    const d = mnd === 2 && dag === 29 && !skuddaar(aar) ? 28 : dag;
    const dager = Math.round((Date.UTC(aar, mnd - 1, d) - iDag) / DOGN);
    if (dager >= 0) return { dager, aar };
  }
  return null;
}

/** Fødselsdager, dødsdager og bryllupsdager de neste dagene, de nærmeste først */
export function merkedager(slekt, dato = new Date(), dagerFram = 7) {
  const ut = [];
  const leggTil = (type, kode, ider) => {
    if (!erEksakt(kode)) return;
    const neste = nesteGang(kode, dato);
    const antall = neste ? neste.aar - lesKode(kode).a.aar : 0;
    if (neste && neste.dager <= dagerFram && antall > 0) ut.push({ type, kode, ider, dager: neste.dager, antall });
  };
  for (const p of slekt.personer) {
    if (p.ukjent) continue;
    leggTil('fodt', p.fodt, [p.id]);
    leggTil('dod', p.dod, [p.id]);
  }
  for (const k of slekt.relasjoner) {
    if (k.type === 'partner' && k.variant === 'gift' && !k.avsluttet) leggTil('gift', k.start, [k.fra, k.til]);
  }
  return ut.sort((a, b) => a.dager - b.dager || b.antall - a.antall);
}

/** «fyller 34 år», «ble født for 135 år siden», «giftet seg for 60 år siden» */
export function merkedagTekst(m, byId) {
  const p = byId.get(m.ider[0]);
  if (m.type === 'gift') return `giftet seg for ${m.antall} år siden`;
  if (m.type === 'dod') return `døde for ${m.antall} år siden`;
  return erDod(p) || livUkjent(p) ? `ble født for ${m.antall} år siden` : `fyller ${m.antall} år`;
}

// ---------------- Siden ----------------

const SIDER = [
  ['alle', 'Alle', () => true],
  ['far', 'Farsiden', (t) => t === 'far'],
  ['mor', 'Morsiden', (t) => t === 'mor'],
  ['gift', 'Giftet inn', (t) => t === 'inngiftet' || t === 'partner']
];
const REKKEFOLGER = [['naer', 'Nærmest deg'], ['eldst', 'Eldst først'], ['lengst', 'Lengst tekst']];

const lenkeTil = (id, anker = '') => `#/person/${id}${anker ? `?til=${encodeURIComponent(anker)}` : ''}`;

function bilde(p, klasse) {
  return h('span', { class: klasse, 'aria-hidden': 'true' }, p.bilde ? h('img', { src: p.bilde, alt: '', loading: 'lazy' }) : initialer(p.navn));
}

/** «Tippoldefar · 1857–1936», der årstallene ikke deles over to linjer */
function underlinje(...deler) {
  return deler.filter(Boolean).flatMap((d, i) => [i ? ' · ' : '', h('span', { class: /^[\d–]+$/.test(d) ? 'aarstall' : null }, d)]);
}
const slektskap = (r) => (r.type === 'ukjent' ? '' : stor(r.tekst));

export function visHistorier(app, side, naa = new Date()) {
  const s = app.slekt;
  const rel = new Map();
  const relasjon = (id) => {
    if (!rel.has(id)) rel.set(id, app.relasjonTilMeg(id));
    return rel.get(id);
  };
  const farget = (el, id) => {
    el.style.setProperty('--farge', FARGER[id === app.meg.personId ? 'rot' : relasjon(id).type] || FARGER.ukjent);
    return el;
  };
  const historier = finnHistorier(app.personer);
  const avstand = (id) => {
    if (id === app.meg.personId) return 9998; // deg selv til slutt
    const { vei } = relasjon(id);
    return vei ? vei.length : 9999;
  };

  // ----- Merkedager -----
  const dager = merkedager(s, naa);
  // Din egen dag først, så de nærmeste i slekta
  const naerhet = (m) => Math.min(...m.ider.map((id) => (id === app.meg.personId ? 0 : avstand(id))));
  const naermest = (liste) => liste.map((m) => [m, naerhet(m)]).sort((a, b) => a[1] - b[1]).map(([m]) => m);
  const iDag = naermest(dager.filter((m) => m.dager === 0));
  const snart = naermest(dager.filter((m) => m.dager > 0)).slice(0, iDag.length ? 3 : 5).sort((a, b) => a.dager - b.dager);
  const merkedag = (m) => {
    const navn = m.ider.flatMap((id, i) => [i ? ' og ' : '', h('a', { class: 'wiki-lenke', href: lenkeTil(id) }, s.byId.get(id).navn)]);
    const r = relasjon(m.ider[0]);
    const hvem = m.ider.length === 1 && r.type !== 'ukjent' && m.ider[0] !== app.meg.personId ? r.tekst.toLowerCase() : '';
    return h('li', {},
      h('span', { class: 'merkedag-dato' }, m.dager === 0 ? visDato(m.kode) : visDato(m.kode).replace(/ \d{4}$/, '')),
      h('span', {}, navn, ` ${merkedagTekst(m, s.byId)}`, hvem ? h('span', { class: 'dempet' }, ` · ${hvem}`) : null));
  };
  const dagTekst = visDato(`${naa.getFullYear()}-${String(naa.getMonth() + 1).padStart(2, '0')}-${String(naa.getDate()).padStart(2, '0')}`).replace(/ \d{4}$/, '');
  const dagBoks = iDag.length || snart.length ? h('section', { class: 'historie-dag', 'aria-labelledby': 'historieDag' },
    h('h2', { id: 'historieDag' }, iDag.length ? `I dag, ${dagTekst}` : 'Merkedager framover'),
    iDag.length ? h('ul', { class: 'merkedager' }, iDag.map(merkedag)) : null,
    snart.length && iDag.length ? h('h3', {}, 'De neste dagene') : null,
    snart.length ? h('ul', { class: 'merkedager snart' }, snart.map(merkedag)) : null) : null;

  // ----- Dagens historie -----
  const erNaer = (id) => {
    const { vei } = relasjon(id);
    return !!vei && vei.length <= NAER && vei.slice(1).every((steg) => steg.steg !== 'p');
  };
  const naere = historier.filter((x) => erNaer(x.id));
  const dagens = dagensHistorie(naere, s.byId, naa) || dagensHistorie(historier, s.byId, naa);
  let dagensKort = null;
  if (dagens) {
    const p = s.byId.get(dagens.id);
    dagensKort = farget(h('a', { class: 'dagens-historie', href: lenkeTil(p.id, dagens.anker && `tekst-${dagens.anker}`) },
      bilde(p, 'dagens-bilde'),
      h('span', { class: 'dagens-tekst' },
        h('span', { class: 'dagens-merke' }, 'Dagens historie'),
        h('strong', { class: 'dagens-tittel' }, dagens.tittel || p.navn),
        h('span', { class: 'dagens-hvem' }, underlinje(dagens.tittel ? p.navn : '', slektskap(relasjon(p.id)), aarKort(p))),
        h('span', { class: 'dagens-utdrag' }, utdrag(dagens.tekst, 320)),
        h('span', { class: 'dagens-les' }, 'Les hele →'))), p.id);
  }

  // ----- Alle historiene -----
  const kort = (x) => {
    const p = s.byId.get(x.id);
    const flereKapitler = x.kapitler.length - VIS_KAPITLER;
    return farget(h('li', { class: 'historie-kort' },
      h('a', { class: 'historie-hoved', href: lenkeTil(x.id) },
        bilde(p, 'historie-bilde'),
        h('span', {},
          h('strong', {}, p.navn),
          h('span', { class: 'historie-hvem' }, underlinje(x.id === app.meg.personId ? 'Deg' : slektskap(relasjon(x.id)), aarKort(p))))),
      h('p', {}, utdrag((valg.sok.trim() && setningMed(x, valg.sok)) || x.tekst)),
      x.kapitler.length ? h('ul', { class: 'historie-kapitler', 'aria-label': `Kapitler om ${p.navn}` },
        // Er det bare ett for mye, vises det i stedet for «1 til»
        x.kapitler.slice(0, flereKapitler === 1 ? undefined : VIS_KAPITLER).map((k) => h('li', {}, h('a', { href: lenkeTil(x.id, `tekst-${k.anker}`) }, k.tittel))),
        flereKapitler > 1 ? h('li', { class: 'dempet' }, `og ${flereKapitler} til`) : null) : null), x.id);
  };
  // Valgene huskes mens siden er åpen, så «Tilbake» fra en person gir samme liste
  const valg = app.historieValg || (app.historieValg = { side: 'alle', rekke: 'naer', sok: '', antall: VIS_OM_GANGEN });
  const alder = (id) => aarstall(s.byId.get(id)) ?? 9999;
  const sorter = {
    naer: (a, b) => avstand(a.id) - avstand(b.id) || alder(a.id) - alder(b.id),
    eldst: (a, b) => alder(a.id) - alder(b.id),
    lengst: (a, b) => b.tegn - a.tegn
  };
  const iSide = (navn) => historier.filter((x) => SIDER.find(([n]) => n === navn)[2](relasjon(x.id).type));
  const antallTekst = h('p', { class: 'historie-antall', role: 'status' });
  const liste = h('ul', { class: 'historie-liste' });
  const flere = h('button', { type: 'button', class: 'knapp', onclick: () => {
    const forste = valg.antall;
    valg.antall += VIS_OM_GANGEN;
    tegn();
    const ny = liste.children[forste];
    if (ny) ny.querySelector('a').focus({ preventScroll: true });
  } }, 'Vis flere');
  const sideKnapper = SIDER.filter(([navn]) => navn === 'alle' || iSide(navn).length).map(([navn, tekst]) => h('button', {
    type: 'button', class: 'historie-valg', dataset: { side: navn },
    onclick: () => { valg.side = navn; valg.antall = VIS_OM_GANGEN; tegn(); }
  }, `${tekst} `, h('span', {}, String(iSide(navn).length))));
  const rekke = h('select', { 'aria-label': 'Rekkefølge', onchange: (e) => { valg.rekke = e.target.value; valg.antall = VIS_OM_GANGEN; tegn(); } },
    REKKEFOLGER.map(([verdi, tekst]) => h('option', { value: verdi, selected: verdi === valg.rekke }, tekst)));

  const sok = h('input', { type: 'search', class: 'historie-sok', placeholder: 'Søk i historiene …', 'aria-label': 'Søk i historiene etter navn eller ord',
    autocomplete: 'off', value: valg.sok, oninput: () => { valg.sok = sok.value; valg.antall = VIS_OM_GANGEN; tegn(); } });

  function tegn() {
    // Rekkefølgen er den valgte, og søket flytter navnetreff foran treff i teksten
    const treff = sokHistorier(iSide(valg.side).sort(sorter[valg.rekke]), s.byId, valg.sok);
    for (const k of sideKnapper) k.setAttribute('aria-pressed', String(k.dataset.side === valg.side));
    liste.replaceChildren(...treff.slice(0, valg.antall).map(kort));
    flere.hidden = treff.length <= valg.antall;
    antallTekst.textContent = treff.length > valg.antall ? `Viser ${valg.antall} av ${treff.length}`
      : !valg.sok.trim() ? '' : treff.length ? `${treff.length} treff` : 'Ingen historier passer til søket.';
  }
  if (!sideKnapper.some((k) => k.dataset.side === valg.side)) valg.side = 'alle';
  tegn();

  side.replaceChildren(h('article', { class: 'side-innhold wiki historier' },
    h('div', { class: 'wiki-stripe' }, h('a', { class: 'wiki-tilbake', href: app.treRute() }, '← Tilbake til treet')),
    h('header', { class: 'wiki-topp' },
      h('h1', {}, 'Historier fra slekta'),
      h('p', { class: 'dempet' }, historier.length
        ? `${historier.length} ${historier.length === 1 ? 'person' : 'personer'} har en historie å lese.`
        : 'Ingen har en lengre tekst ennå. Skriv en på en personside, så dukker den opp her.'),
      sidemeny('historier')),
    dagensKort,
    dagBoks,
    historier.length ? h('section', { class: 'historie-alle', 'aria-labelledby': 'historieAlle' },
      h('h2', { id: 'historieAlle' }, 'Alle historiene'),
      sok,
      h('div', { class: 'historie-filter' }, h('div', { class: 'historie-sider', role: 'group', 'aria-label': 'Side av slekta' }, sideKnapper), rekke),
      liste, flere, antallTekst) : null));
  inngang(app, side);
}
