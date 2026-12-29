// Slekta tiår for tiår, ut fra fødsler, dødsfall, bryllup og årstall i overskriftene i historiene.
// Del av forslagene i sider.js.
import { h } from './hjelp.js';
import { sorteringsverdi, omtrentligAar, visDato } from './dato.js';
import { finnHistorier } from './historier.js';
import { hvemEr } from './sider.js';

const VIS = 6;
const SIDER = [['alle', 'Hele slekta', () => true], ['far', 'Farsiden', (t) => t === 'far'], ['mor', 'Morsiden', (t) => t === 'mor']];
const ORD = { fodt: ['ble født', 'ble født'], dode: ['døde', 'døde'], gift: ['bryllup', 'bryllup'] };

let husket = null;
/** Alt som har skjedd: { hva, tid, aar, naar, ider, tittel, anker, vekt } */
function samle(app) {
  if (husket && husket.slekt === app.slekt && husket.meg === app.meg.personId) return husket.alt;
  const { byId } = app.slekt;
  const alt = [];
  const leggTil = (hva, kode, ider) => {
    if (!kode || sorteringsverdi(kode) === null) return;
    alt.push({ hva, tid: sorteringsverdi(kode), aar: omtrentligAar(kode), naar: visDato(kode, { kort: true }), ider });
  };
  for (const p of app.personer) {
    if (p.ukjent) continue;
    leggTil('fodt', p.fodt, [p.id]);
    leggTil('dode', p.dod, [p.id]);
  }
  for (const k of app.slekt.relasjoner) {
    const par = [k.fra, k.til].map((id) => byId.get(id));
    if (k.type === 'partner' && k.variant === 'gift' && par.every((p) => p && !p.ukjent)) leggTil('gift', k.start, [k.fra, k.til]);
  }
  const iAar = new Date().getFullYear();
  for (const x of finnHistorier(app.personer)) {
    for (const k of x.kapitler) {
      const m = String(k.tittel).match(/(?<![\d.])(1[3-9]\d\d|20\d\d)(?!\d)/);
      if (m && +m[1] <= iAar) alt.push({ hva: 'historie', tid: +m[1], aar: +m[1], naar: m[1], ider: [x.id], tittel: k.tittel, anker: k.anker });
    }
  }
  for (const e of alt) {
    const r = e.ider.map((id) => hvemEr(app, id)).sort((a, b) => a.avstand - b.avstand)[0];
    e.type = r.type;
    // Først det nærmeste, så forfedrene i rett linje, så historiene, så resten
    e.vekt = (r.avstand <= 3 ? 4 : 0) + (r.ane ? 3 : 0) + (e.hva === 'historie' ? 3 : e.hva === 'gift' ? 0.5 : e.hva === 'fodt' ? 0.4 : 0) - Math.min(r.avstand, 20) / 20;
  }
  alt.sort((a, b) => a.tid - b.tid);
  husket = { slekt: app.slekt, meg: app.meg.personId, alt };
  return alt;
}

export function tidslinjeInnhold(app, side) {
  const { byId } = app.slekt;
  const alt = samle(app);
  if (!alt.length) return h('p', { class: 'dempet' }, 'Ingen datoer ennå. Skriv inn når noen ble født, så dukker de opp her.');
  const valg = app.tidValg || (app.tidValg = { side: 'alle', apne: new Set() });
  const kart = h('div', { class: 'tid-kart' });
  const hopp = h('nav', { class: 'mag-sider tid-hopp', 'aria-label': 'Hopp til århundre' });
  const rot = h('div', { class: 'tid-tiaar' });

  const rad = (e) => {
    const navn = e.ider.map((id) => byId.get(id).navn);
    const lenke = (id, i) => h('a', { href: `#/person/${id}` }, navn[i]);
    const innhold = e.hva === 'historie'
      ? [h('a', { class: 'tid-tittel', href: `#/person/${e.ider[0]}?til=${encodeURIComponent(`tekst-${e.anker}`)}` }, e.tittel), ` ${navn[0]}`]
      : e.hva === 'gift' ? [lenke(e.ider[0], 0), ' og ', lenke(e.ider[1], 1), ' giftet seg'] : [lenke(e.ider[0], 0), e.hva === 'fodt' ? ' ble født' : ' døde'];
    const hvem = e.hva === 'gift' ? '' : hvemEr(app, e.ider[0]).tekst;
    return h('li', {}, h('span', { class: 'tid-naar' }, e.naar), h('span', {}, innhold, hvem ? h('span', { class: 'mag-hvem' }, `, ${hvem.charAt(0).toLowerCase()}${hvem.slice(1)}`) : null));
  };

  function tiaar(start, hendelser) {
    const tell = (hva) => hendelser.filter((e) => e.hva === hva).length;
    const setning = ['fodt', 'dode', 'gift'].map((k) => [tell(k), ORD[k]]).filter(([n]) => n).map(([n, o]) => `${n} ${o[n === 1 ? 0 : 1]}`).join(', ');
    const viktige = hendelser.length <= VIS + 2 ? hendelser : [...hendelser].sort((a, b) => b.vekt - a.vekt).slice(0, VIS).sort((a, b) => a.tid - b.tid);
    const liste = h('ol', {});
    const knapp = h('button', { type: 'button', class: 'lenkeknapp', 'aria-expanded': 'false', onclick: () => { valg.apne[valg.apne.has(start) ? 'delete' : 'add'](start); tegnListe(); } });
    const tegnListe = () => {
      const apen = valg.apne.has(start);
      liste.replaceChildren(...(apen ? hendelser : viktige).map(rad));
      knapp.textContent = apen ? 'Vis færre' : `Vis alle ${hendelser.length}`;
      knapp.setAttribute('aria-expanded', String(apen));
    };
    tegnListe();
    return h('section', { id: `tid-${start}`, 'aria-label': `${start}-årene` },
      h('div', { class: 'tid-hode' }, h('h2', {}, String(start)), setning ? h('p', {}, setning) : null),
      h('div', {}, liste, viktige.length < hendelser.length ? knapp : null));
  }

  function hoppTil(start) {
    const el = rot.querySelector(`#tid-${start}`);
    if (!el) return;
    const stripe = side.querySelector('.wiki-stripe');
    // To ganger: seksjonene får sin riktige høyde først når de er i nærheten
    for (let i = 0; i < 2; i++) side.scrollTop += el.getBoundingClientRect().top - side.getBoundingClientRect().top - (stripe ? stripe.offsetHeight : 0) - 12;
  }

  const knapper = SIDER.filter(([n, , f]) => n === 'alle' || alt.some((e) => f(e.type))).map(([n, navn]) => h('button', { type: 'button', class: 'mag-valg', dataset: { id: n }, onclick: () => { valg.side = n; tegn(); } }, navn));
  function tegn() {
    const passer = SIDER.find(([n]) => n === valg.side)[2];
    const grupper = new Map();
    for (const e of alt) {
      if (!passer(e.type)) continue;
      const t = Math.floor(e.aar / 10) * 10;
      (grupper.get(t) || grupper.set(t, []).get(t)).push(e);
    }
    const starter = [...grupper.keys()].sort((a, b) => a - b);
    for (const k of knapper) k.setAttribute('aria-pressed', String(k.dataset.id === valg.side));
    const mest = Math.max(...[...grupper.values()].map((g) => g.length));
    const rekke = [];
    for (let t = starter[0]; t <= starter[starter.length - 1]; t += 10) rekke.push(t);
    kart.replaceChildren(h('div', { class: 'tid-stolper', 'aria-hidden': 'true' }, rekke.map((t) => {
      const n = (grupper.get(t) || []).length;
      const el = h('span', { title: n ? `${t}-årene: ${n}` : null, onclick: () => hoppTil(starter.find((s) => s >= t)) }, h('span', {}));
      el.firstChild.style.height = n ? `calc(2px + ${((n / mest) * 100).toFixed(1)}%)` : '0';
      return el;
    })));
    const hundre = [...new Set(starter.map((t) => Math.floor(t / 100) * 100))];
    hopp.replaceChildren(...hundre.map((a) => h('button', { type: 'button', class: 'mag-valg', onclick: () => {
      const start = starter.find((t) => t >= a);
      hoppTil(start);
      const o = rot.querySelector(`#tid-${start} h2`);
      o.tabIndex = -1;
      o.focus({ preventScroll: true });
    } }, `${a}-tallet`)));
    rot.replaceChildren(...starter.map((t) => tiaar(t, grupper.get(t))));
  }
  tegn();
  return h('div', {}, h('div', { class: 'mag-sider', role: 'group', 'aria-label': 'Side av slekta' }, knapper), kart, hopp, rot);
}
