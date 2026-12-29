// Fortellingene på tvers av slekta: oversikten på #/fortellinger og hver fortelling på #/fortellinger/<id>.
// Hentes først når noen åpner en av dem. Leser bare. Hvor langt man er kommet, huskes i nettleseren.
import { holdStedet } from './hopp.js';
import { h } from './hjelp.js';
import { nokkel } from './lager.js';
import { delArtikkel, blokkNode, inlineNoder, nySamling } from './wiki.js';
import { merkOrd } from './ordliste.js';
import { noteTall, noteListe } from './noter.js';
import { personBrikke } from './profil.js';
import { reserverTekstbilder, visTekstbilder, visLysbilde, erBildefil } from './vedlegg.js';
import { folkI, nesteFortelling, vedleggI, minutter, tidsrom, sokFortellinger, lenkeTilFortelling, bildeplass, lesing, medSted, medFerdig, lesVidere } from './fortellingsdata.js';

const HUSKET = nokkel('slekt.fortelling'); // se lesing() i fortellingsdata.js
const FERDIG = 0.97;
const BEGYNT = 0.03; // å åpne en og titte på begynnelsen flytter ikke bokmerket
const STRIPE = 60; // det som ligger over teksten øverst på siden
const DOGN = 24 * 60 * 60 * 1000;
const SOK_FRA = 4; // færre enn dette trenger ikke søk

let stil = null;
/** Stilarket hentes sammen med den første fortellingen, så ingen andre sider venter på det */
function hentStil() {
  stil ||= new Promise((ok) => {
    const ark = h('link', { rel: 'stylesheet', href: new URL('../fortellinger.css', import.meta.url).href });
    ark.onload = ark.onerror = ok;
    document.head.append(ark);
  });
  return stil;
}

const lesHusket = () => { try { return lesing(JSON.parse(localStorage.getItem(HUSKET))); } catch { return lesing(null); } };
const husk = (x) => { try { if (x) localStorage.setItem(HUSKET, JSON.stringify(x)); else localStorage.removeItem(HUSKET); } catch { /* sperret: da begynner man på toppen neste gang */ } };

const VARER = 60 * 60 * 1000; // adressene til bildene varer i 6 timer
const hentet = new Map();
/** Vedleggene en fortelling bruker. De ligger hos personene som er med, så de letes fram der. */
function hentBilder(app, f, ider = vedleggI(f)) {
  const nokkel = `${f.id}|${ider}`;
  const lagret = hentet.get(nokkel);
  if (lagret && Date.now() - lagret.tid < VARER) return lagret.svar;
  const let_ = async () => {
    const mangler = new Set(ider);
    const ut = [];
    const folk = folkI(f, app.slekt.byId);
    for (let i = 0; i < folk.length && mangler.size; i += 4) {
      for (const liste of await Promise.all(folk.slice(i, i + 4).map((id) => app.api.hentVedlegg(id)))) {
        for (const v of liste) if (mangler.delete(v.id)) ut.push(v);
      }
    }
    return ut;
  };
  const svar = let_().catch((e) => { console.warn('Bilder til fortellingen:', e); hentet.delete(nokkel); return []; });
  hentet.set(nokkel, { tid: Date.now(), svar });
  return svar;
}

/** Forsidebildet i en ramme med fast form. Uten bilde blir rammen borte. */
function forside(app, f, klasse, tag = 'span') {
  if (!f.bilde) return null;
  const ramme = h(tag, { class: `fort-bilde ${klasse}` });
  hentBilder(app, f, [f.bilde]).then(([v]) => {
    if (!v || !erBildefil(v)) return ramme.remove();
    // Avisklipp og dokumenter vises hele, så ingen bokstaver blir klippet over
    if (v.type !== 'bilde') ramme.classList.add('klipp');
    const img = h('img', { src: v.url, alt: '', decoding: 'async', style: { objectPosition: v.type === 'bilde' ? bildeplass(f) : '50% 50%' } });
    if (tag === 'span') ramme.append(img);
    else ramme.append(h('button', { type: 'button', class: 'tekst-bilde-knapp', 'aria-label': `Vis ${v.tekst || 'bildet'} større`, onclick: () => visLysbilde(app, app.slekt.byId.get(v.personId) || { id: v.personId }, v) }, img));
  });
  return ramme;
}

const linje = (...deler) => deler.filter(Boolean).join(' · ');
const stripe = (href, tekst) => h('div', { class: 'wiki-stripe' }, h('a', { class: 'wiki-tilbake', href }, `← ${tekst}`));

// Etter et besøk hos en person går man tilbake til stedet man leste, ikke til toppen
let tilbakeTil = null;

export async function visFortellinger(app, side, id = null) {
  const her = location.hash;
  side.replaceChildren();
  const [liste] = await Promise.all([app.hentFortellinger(), hentStil()]);
  if (location.hash !== her) return; // noen har gått videre i mellomtiden
  const f = id && liste.find((x) => x.id === id);
  if (f) visEn(app, side, liste, f, new URLSearchParams(her.split('?')[1] || '').has('fortsett'));
  else visOversikt(app, side, liste, id);
}

// ---------------- Oversikten ----------------

function visOversikt(app, side, liste, ukjent) {
  const { byId } = app.slekt;
  const artikkel = h('article', { class: 'side-innhold wiki fort fort-oversikt' }, stripe(app.treRute(), 'Tilbake til treet'));
  side.replaceChildren(artikkel);
  artikkel.append(h('header', { class: 'fort-hode' }, h('h1', {}, 'Fortellinger'),
    ukjent ? h('p', { class: 'dempet' }, 'Fant ikke den fortellingen.') : null,
    liste.length ? null : h('p', { class: 'dempet' }, 'Det er ingen fortellinger her ennå.')));
  if (!liste.length) return;

  const husket = lesHusket();
  const til = (f) => `${lenkeTilFortelling(f)}${husket.steder[f.id] ? '?fortsett' : ''}`;
  const prosent = (andel) => Math.max(1, Math.round(andel * 100));
  const { f: paabegynt, andel } = lesVidere(liste, husket) || {};
  if (paabegynt) {
    artikkel.append(h('a', { class: 'fort-fortsett', href: til(paabegynt) },
      h('span', {}, andel ? 'Fortsett der du slapp' : 'Neste for deg'), h('strong', {}, paabegynt.tittel), h('span', {}, andel ? `${prosent(andel)} % lest` : `${minutter(paabegynt)} min`),
      andel ? h('i', { 'aria-hidden': 'true', style: { width: `${prosent(andel)}%` } }) : null));
  }

  // Åpningen skifter fra dag til dag blant dem som har bilde. De neste i rekka er utvalget.
  const naa = new Date();
  const dag = Math.floor(Date.UTC(naa.getFullYear(), naa.getMonth(), naa.getDate()) / DOGN);
  const uleste = liste.filter((f) => f !== paabegynt && !husket.lest.includes(f.id)); // det man har lest, foreslås først når alt er lest
  const medBilde = (uleste.some((f) => f.bilde) ? uleste : liste).filter((f) => f.bilde && f !== paabegynt);
  const apning = medBilde.length ? medBilde[dag % medBilde.length] : liste[0];
  const fra = liste.indexOf(apning);
  const utvalg = liste.length < 5 ? [] : [...liste.slice(fra + 1), ...liste.slice(0, fra)].filter((f) => f !== paabegynt).slice(0, 3)
    .sort((a, b) => !!b.bilde - !!a.bilde); // den med bilde først
  const om = (f) => h('span', { class: 'fort-om' }, linje(tidsrom(f), `${minutter(f)} min`));
  artikkel.append(h('a', { class: 'fort-apning', href: til(apning) }, forside(app, apning, 'stort'),
    h('span', { class: 'fort-apning-tekst' }, h('strong', {}, apning.tittel), h('span', { class: 'fort-ingress' }, apning.ingress), om(apning))));
  if (utvalg.length) {
    artikkel.append(h('div', { class: 'fort-utvalg' }, utvalg.map((f, i) => h('a', { class: i ? 'uten-bilde' : null, href: til(f) },
      i ? null : forside(app, f, 'bredt'), h('strong', {}, f.tittel), h('span', { class: 'fort-ingress' }, f.ingress), om(f)))));
  }

  const alle = h('ol', { class: 'fort-alle' });
  const status = h('p', { class: 'dempet', role: 'status' });
  const sok = liste.length >= SOK_FRA ? h('input', { type: 'search', class: 'historie-sok', placeholder: 'Søk etter navn, sted eller ord …', 'aria-label': 'Søk i fortellingene', autocomplete: 'off',
    value: app.fortellingSok || '', oninput: () => { app.fortellingSok = sok.value; tegn(); } }) : null;
  const tegn = () => {
    const treff = sokFortellinger(liste, byId, sok ? sok.value : '');
    alle.replaceChildren(...treff.map((f) => h('li', {}, h('a', { href: til(f) },
      h('span', { class: 'fort-nr' }, String(f.nr ?? '')), h('span', { class: 'fort-rad' }, h('strong', {}, f.tittel), h('span', {}, f.ingress)), h('span', { class: 'fort-tid' }, linje(tidsrom(f), husket.steder[f.id] ? `${prosent(husket.steder[f.id].andel)} % lest` : husket.lest.includes(f.id) ? 'Lest' : null))))));
    status.textContent = !sok || !sok.value.trim() ? '' : treff.length ? `${treff.length} treff` : 'Ingen fortellinger passer til søket.';
  };
  tegn();
  artikkel.append(h('section', { class: 'fort-del', 'aria-labelledby': 'fortAlle' }, h('h2', { id: 'fortAlle' }, 'Alle fortellingene'), sok, status, alle));
}

// ---------------- Én fortelling ----------------

function visEn(app, side, liste, f, fortsett) {
  const { byId } = app.slekt;
  const finnes = (id) => byId.has(id);
  const samling = nySamling({ noteNode: noteTall });
  const { innledning, seksjoner } = delArtikkel(f.tekst);
  // Står forsidebildet også i teksten, vises det bare øverst, med bildeteksten derfra
  const bildetekst = [innledning, ...seksjoner.map((s) => s.blokker)].flatMap((blokker) => {
    const i = blokker.findIndex((b) => b.type === 'bilde' && b.id === f.bilde);
    return i < 0 ? [] : blokker.splice(i, 1);
  })[0]?.tekst;
  const node = (b) => {
    const el = blokkNode(b, finnes, samling);
    for (const note of el.querySelectorAll('.note')) note.closest('p, li')?.classList.add('har-ord');
    return el;
  };
  const tekst = h('div', { class: 'fort-tekst wiki-tekst' }, innledning.map(node),
    seksjoner.flatMap((s) => [h('h2', {}, inlineNoder(s.tittel, finnes)), ...s.blokker.map(node)]));
  // Noen leseren ikke kan se i treet, står som vanlig tekst
  for (const a of tekst.querySelectorAll('a.rod')) a.replaceWith(...a.childNodes);
  merkOrd([tekst]);

  const folk = folkI(f, byId);
  const neste = nesteFortelling(liste, f.id);
  const artikkel = h('article', { class: 'side-innhold wiki fort' }, stripe('#/fortellinger', 'Alle fortellingene'),
    h('header', { class: 'fort-hode' },
      h('h1', {}, f.tittel),
      f.ingress ? h('p', { class: 'fort-ingress' }, f.ingress) : null,
      h('p', { class: 'fort-om' }, linje(tidsrom(f), (f.steder || []).join(', '), `${minutter(f)} min å lese`))),
    forside(app, f, 'forside', 'figure'),
    f.bilde && bildetekst ? h('p', { class: 'fort-bildetekst' }, inlineNoder(bildetekst, finnes)) : null,
    tekst);
  // Rett etter siste setning, før notene og folkene: veien videre
  const nr = liste.indexOf(f);
  if (neste) {
    artikkel.append(h('nav', { class: 'fort-bla', 'aria-label': 'Mellom fortellingene' }, h('span', { class: 'fort-om' }, `${nr + 1} av ${liste.length}`),
      nr + 1 < liste.length ? h('a', { href: lenkeTilFortelling(neste) }, h('span', {}, 'Neste: '), h('strong', {}, neste.tittel), h('span', { 'aria-hidden': 'true' }, ' →')) : h('a', { href: '#/fortellinger' }, 'Det var den siste. Se alle fortellingene')));
  }
  if (samling.noter.length) artikkel.append(h('section', { class: 'fort-del fort-noter', 'aria-labelledby': 'fortNoter' }, h('h2', { id: 'fortNoter' }, 'Noter'), noteListe(samling.noter, tekst, finnes)));
  if (folk.length) {
    artikkel.append(h('section', { class: 'fort-del fort-folk familie-gruppe', 'aria-labelledby': 'fortFolk' }, h('h2', { id: 'fortFolk' }, 'Folk i denne fortellingen'),
      h('div', { class: 'brikker' }, folk.map((id) => personBrikke(app, id)))));
  }
  if (neste) {
    artikkel.append(h('a', { class: 'fort-neste', href: lenkeTilFortelling(neste) }, h('span', { class: 'fort-om' }, 'Neste fortelling'),
      h('strong', {}, neste.tittel), h('span', { class: 'fort-ingress' }, neste.ingress), forside(app, neste, 'bredt')));
  }
  side.replaceChildren(artikkel);
  reserverTekstbilder(samling.bilder);
  if (samling.bilder.length) hentBilder(app, f).then((v) => visTekstbilder(app, { id: '' }, samling.bilder, v, finnes));

  // ----- Hvor langt man er kommet -----
  const blokker = [...tekst.children];
  const husket = fortsett ? lesHusket().steder[f.id] : null;
  if (tilbakeTil?.id === f.id) side.scrollTop = tilbakeTil.y;
  else if (husket && blokker[husket.blokk]) {
    holdStedet(side, () => {
      const boks = blokker[husket.blokk].getBoundingClientRect();
      side.scrollTop += boks.top + boks.height * (husket.del || 0) - side.getBoundingClientRect().top - STRIPE;
    });
  }
  tilbakeTil = null;
  let venter = 0;
  let ferdig = false; // den som ruller litt opp igjen fra slutten, er fortsatt ferdig
  const maal = () => {
    venter = 0;
    if (!artikkel.isConnected) return;
    const topp = side.getBoundingClientRect().top + STRIPE;
    const boks = tekst.getBoundingClientRect();
    const andel = Math.min(1, (topp - boks.top) / Math.max(1, boks.height - side.clientHeight));
    const blokk = blokker.findIndex((el) => el.getBoundingClientRect().bottom > topp);
    const her = blokk >= 0 && blokker[blokk].getBoundingClientRect();
    const sted = andel > BEGYNT && her ? { blokk, del: Math.max(0, (topp - her.top) / her.height), andel } : null;
    if (ferdig) return;
    if (andel >= FERDIG || blokk < 0) { ferdig = true; husk(medFerdig(lesHusket(), f.id)); } else if (sted) husk(medSted(lesHusket(), f.id, sted));
  };
  const rull = () => {
    if (!artikkel.isConnected) side.removeEventListener('scroll', rull);
    else if (!venter) venter = setTimeout(maal, 250);
  };
  side.addEventListener('scroll', rull, { passive: true });
  artikkel.addEventListener('click', (e) => { if (e.target.closest('a[href^="#/person/"]')) tilbakeTil = { id: f.id, y: side.scrollTop }; });
}

/** Når noen logger ut, skal ikke den neste se hva som ble lest */
export const glemFortellinger = () => { husk(null); hentet.clear(); tilbakeTil = null; };
