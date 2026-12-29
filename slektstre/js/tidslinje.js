// Slekta tiår for tiår: høydepunktene fra historiene, og hvor mange som ble født, giftet seg og døde.
// Del av forslagene i sider.js.
import { h } from './hjelp.js';
import { hendelserI, velgHoydepunkter, datoer } from './hoydepunkter.js';
import { hvemEr } from './sider.js';

const SIDER = [['alle', 'Hele slekta', () => true], ['far', 'Farsiden', (t) => t === 'far'], ['mor', 'Morsiden', (t) => t === 'mor']];
const ORD = { fodt: ['født', 'født'], gift: ['bryllup', 'bryllup'], dode: ['døde', 'døde'] };
const tiaarTil = (aar) => Math.floor(aar / 10) * 10;

let husket = null;
function samle(app) {
  if (husket && husket.slekt === app.slekt && husket.meg === app.meg.personId) return husket;
  const dager = datoer(app.personer, app.slekt);
  for (const e of dager) e.type = e.ider.map((id) => hvemEr(app, id)).sort((a, b) => a.avstand - b.avstand)[0].type;
  const hendelser = [];
  for (const p of app.personer) {
    if (p.ukjent || !p.historie) continue;
    const r = hvemEr(app, p.id);
    for (const e of hendelserI(p)) hendelser.push({ ...e, id: p.id, type: r.type, vekt: e.vekt + (r.ane ? 1 : 0) + (r.avstand <= 4 ? 0.8 : 0) - Math.min(r.avstand, 20) / 20 });
  }
  husket = { slekt: app.slekt, meg: app.meg.personId, dager, hendelser };
  return husket;
}

export function tidslinjeInnhold(app, side) {
  const { byId } = app.slekt;
  const { dager, hendelser } = samle(app);
  if (!dager.length && !hendelser.length) return h('p', { class: 'dempet' }, 'Ingen datoer ennå. Skriv inn når noen ble født, så dukker de opp her.');
  const valg = app.tidValg || (app.tidValg = { side: 'alle', apne: new Set() });
  const kart = h('div', { class: 'tid-kart' });
  const rot = h('div', { class: 'tid-tiaar' });

  // Bildene hentes når de nærmer seg skjermen. Plassen er satt av fra før.
  const vokt = new IntersectionObserver((alle) => {
    for (const x of alle) if (x.isIntersecting) { vokt.unobserve(x.target); x.target.hent(); }
  }, { root: side, rootMargin: '600px' });
  function bilde(e) {
    const p = byId.get(e.id);
    if (!e.bilder.length && !p.bilde) return null;
    const el = h('span', { class: 'tid-bilde', 'aria-hidden': 'true' });
    const vis = (url) => (url ? el.replaceChildren(h('img', { src: url, alt: '', decoding: 'async' })) : el.classList.add('tomt'));
    el.hent = async () => {
      // Private bilder skal ikke løftes fram, heller ikke for den som kan se dem
      const liste = e.bilder.length ? await app.api.hentVedlegg(e.id).catch(() => []) : [];
      const v = e.bilder.map((id) => liste.find((y) => y.id === id)).find((y) => y && y.url && y.type === 'bilde' && !y.privat);
      vis(v ? v.url : p.bilde);
    };
    vokt.observe(el);
    return el;
  }
  const hoydepunkt = (e) => {
    const p = byId.get(e.id);
    const hvem = hvemEr(app, e.id).tekst;
    return h('li', {}, h('a', { class: 'tid-punkt', href: `#/person/${e.id}${e.anker ? `?til=${encodeURIComponent(`tekst-${e.anker}`)}` : ''}` },
      h('span', { class: 'tid-naar' }, String(e.aar)),
      h('span', {}, h('strong', {}, e.tittel), e.tekst ? h('span', { class: 'tid-tekst' }, e.tekst) : null,
        h('span', { class: 'mag-hvem' }, p.navn, hvem ? `, ${hvem.charAt(0).toLowerCase()}${hvem.slice(1)}` : '')), bilde(e)));
  };
  const dag = (e) => {
    const lenke = (id) => h('a', { href: `#/person/${id}` }, byId.get(id).navn);
    return h('li', {}, h('span', { class: 'tid-naar' }, e.naar),
      h('span', {}, e.hva === 'gift' ? [lenke(e.ider[0]), ' og ', lenke(e.ider[1]), ' giftet seg'] : [lenke(e.ider[0]), e.hva === 'fodt' ? ' ble født' : ' døde']));
  };

  /** «12 født, 3 bryllup, 8 døde», som åpner lista over dem */
  function tall(nokkel, liste) {
    if (!liste.length) return null;
    const setning = Object.keys(ORD).map((k) => [liste.filter((e) => e.hva === k).length, ORD[k]]).filter(([n]) => n).map(([n, o]) => `${n} ${o[n === 1 ? 0 : 1]}`).join(', ');
    const ut = h('ol', { class: 'tid-dager' });
    const knapp = h('button', { type: 'button', class: 'tid-tall', onclick: () => { valg.apne[valg.apne.has(nokkel) ? 'delete' : 'add'](nokkel); tegnUt(); } }, setning);
    const tegnUt = () => {
      const apen = valg.apne.has(nokkel);
      knapp.setAttribute('aria-expanded', String(apen));
      ut.hidden = !apen;
      ut.replaceChildren(...(apen ? liste.map(dag) : []));
    };
    tegnUt();
    return [knapp, ut];
  }

  function hoppTil(start) {
    const el = [...rot.children].find((x) => +x.dataset.til >= start) || rot.lastElementChild;
    if (!el) return;
    const stripe = side.querySelector('.wiki-stripe');
    for (let i = 0; i < 2; i++) side.scrollTop += el.getBoundingClientRect().top - side.getBoundingClientRect().top - (stripe ? stripe.offsetHeight + parseFloat(getComputedStyle(stripe).top) : 0) - 12;
    const o = el.querySelector('h2');
    o.tabIndex = -1;
    o.focus({ preventScroll: true });
  }

  const alt = [...dager, ...hendelser];
  const knapper = SIDER.filter(([n, , f]) => n === 'alle' || alt.some((e) => f(e.type))).map(([n, navn]) => h('button', { type: 'button', class: 'mag-valg', dataset: { id: n }, onclick: () => { valg.side = n; tegn(); } }, navn));
  function tegn() {
    const passer = SIDER.find(([n]) => n === valg.side)[2];
    const punkter = velgHoydepunkter(hendelser.filter((e) => passer(e.type)));
    const grupper = new Map();
    for (const e of dager) if (passer(e.type)) (grupper.get(tiaarTil(e.aar)) || grupper.set(tiaarTil(e.aar), []).get(tiaarTil(e.aar))).push(e);
    const starter = [...new Set([...grupper.keys(), ...punkter.keys()])].sort((a, b) => a - b);
    for (const k of knapper) k.setAttribute('aria-pressed', String(k.dataset.id === valg.side));

    // Stolpene: ett hundreår er én knapp, så navnet står der det begynner, og det er lett å treffe med fingeren
    const mest = Math.max(1, ...[...grupper.values()].map((g) => g.length));
    const siste = starter[starter.length - 1];
    const hundre = [];
    for (let a = Math.floor(starter[0] / 100) * 100; a <= siste; a += 100) hundre.push(a);
    kart.replaceChildren(...hundre.map((a) => {
      const mine = [];
      for (let t = Math.max(a, starter[0]); t < a + 100 && t <= siste; t += 10) mine.push(t);
      const el = h('button', { type: 'button', class: 'tid-hundre', 'aria-label': `Gå til ${a}-tallet`, onclick: (e) => {
        // Med mus kan man treffe ett enkelt tiår
        const t = matchMedia('(pointer: fine)').matches && e.target.closest('[data-tiaar]');
        hoppTil(t ? +t.dataset.tiaar : a);
      } }, h('span', { class: 'tid-stolper' }, mine.map((t) => {
        const n = (grupper.get(t) || []).length;
        const s = h('span', { dataset: { tiaar: String(t) }, title: n ? `${t}-årene: ${n}` : null }, h('span', {}));
        s.firstChild.style.height = n ? `calc(2px + ${((n / mest) * 100).toFixed(1)}%)` : '0';
        return s;
      })), h('span', { class: 'tid-navn' }, String(a)));
      el.style.setProperty('--n', String(mine.length));
      return el;
    }));

    // Tiår uten høydepunkter samles, så man slipper å bla gjennom dem
    const deler = [];
    for (const t of starter) {
      const forrige = deler[deler.length - 1];
      if (!punkter.has(t) && forrige && !forrige.punkter && (deler.length === 1 || Math.floor(forrige.fra / 100) === Math.floor(t / 100))) {
        forrige.til = t;
        forrige.dager.push(...(grupper.get(t) || []));
      } else deler.push({ fra: t, til: t, punkter: punkter.get(t), dager: [...(grupper.get(t) || [])] });
    }
    kart.style.setProperty('--antall', String(hundre.length));
    vokt.disconnect();
    rot.replaceChildren(...deler.map((d) => {
      const navn = d.fra === d.til ? `${d.fra}` : `${d.fra}–${d.til + 9}`;
      return h('section', { class: d.punkter ? null : 'tid-stille', dataset: { til: String(d.til) }, 'aria-label': d.fra === d.til ? `${d.fra}-årene` : navn },
        h('div', { class: 'tid-hode' }, h('h2', {}, navn)),
        h('div', {}, d.punkter ? h('ol', { class: 'tid-punkter' }, d.punkter.map(hoydepunkt)) : null, tall(d.fra, d.dager)));
    }));
  }
  tegn();
  return h('div', {},
    h('p', { class: 'sted-om' }, 'Høydepunktene fra historiene, tiår for tiår. Trykk på tallene for å se hvem som ble født, giftet seg og døde.'),
    h('div', { class: 'mag-sider', role: 'group', 'aria-label': 'Side av slekta' }, knapper), kart, rot);
}
