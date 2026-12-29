// Stedene slekta har vært på, ut fra fødested, bosted, dødssted og overskriftene i historiene.
// Vises av sider.js.
import { h } from './hjelp.js';
import { omtrentligAar } from './dato.js';
import { aarKort } from './person.js';
import { brett } from './sok.js';
import { finnHistorier } from './historier.js';
import { adresse } from './sidemeny.js';
import { hvemEr } from './sider.js';
import { stedskart } from './kart.js';

const VIS = 40;
const HVA = { fodt: 'Født', bodde: 'Bodd', dode: 'Død' };
// Fylkene før og etter reformene, så siste ledd i «Bakken, Voss, Hordaland» ikke blir stedet
const FYLKER = new Set(['Agder', 'Akershus', 'Aust-Agder', 'Buskerud', 'Finnmark', 'Hedmark', 'Hordaland', 'Innlandet', 'Møre og Romsdal', 'Nord-Trøndelag', 'Nordland', 'Oppland',
  'Rogaland', 'Sogn og Fjordane', 'Sør-Trøndelag', 'Telemark', 'Troms', 'Troms og Finnmark', 'Trøndelag', 'Vest-Agder', 'Vestfold', 'Vestfold og Telemark', 'Vestland', 'Viken', 'Østfold'].map(brett));
const NORGE = /^(norge|noreg|norway)$/i;

// Sykehus, kirker og lignende er ikke steder for seg selv, men noe i byen eller bygda de ligger i
const BYGG = /(?:sy[ks]e?hus|sjukehus|sjukeheim|sykehjem|lasarett|klinikk|fødehjem|fødeheim|aldershjem|aldersheim|gamlehjem|gamleheim|sanatorium|hospital|kapell|kirke|kyrkje)(?:et|en|a|ne)?$|^(?:kirken|kirka|kyrkja)$/i;
// De store sykehusene som gjerne står uten by
const SYKEHUS = [['Bergen', /^(haukeland|haraldsplass|betanien sy)/i], ['Oslo', /^(rikshospital|radiumhospital|ullevål|aker (sy|uni)|lovisenberg|diakonhjemmet)/i], ['Trondheim', /^(st\.? ?olavs?|regionsykehuset i trondheim)/i]];
const erBygg = (navn) => BYGG.test(navn.replace(/\s(?:i|på)\s+\p{Lu}.*$/u, '')) || SYKEHUS.some(([, r]) => r.test(navn));

/** Stedet et sykehus eller en kirke ligger i, når det går an å si: «Voss sjukehus» → «Voss» */
function byenTil(navn) {
  const kjent = SYKEHUS.find(([, r]) => r.test(navn));
  if (kjent) return kjent[0];
  const m = navn.match(/\s(?:i|på)\s+(\p{Lu}.*)$/u);
  if (m) return m[1];
  const uten = navn.split(' ').filter((o) => !BYGG.test(o) && !/^(gamle|nye|universitets?|fylkes|distrikts)/i.test(o)).join(' ');
  return uten !== navn && /^\p{Lu}/u.test(uten) ? uten : '';
}

/** «Bakken, Voss (Vossestrand), Hordaland» → ['Voss', 'Vossestrand', 'Bakken']: fra det store til det lille */
export function lesSted(tekst) {
  const smaa = [];
  const deler = String(tekst || '').split(/,(?![^(]*\))/).map((d) => d.replace(/\(([^()]*)\)/g, (_, i) => { smaa.push(i.trim()); return ''; }).replace(/\s+/g, ' ').trim().replace(/^(i|på|ved)\s+/i, ''))
    .filter((d) => d && !NORGE.test(d) && !/\d/.test(d));
  if (deler.length > 1 && FYLKER.has(brett(deler[deler.length - 1]))) deler.pop();
  const smaaSteder = smaa.filter((x) => x && !/\d/.test(x));
  const stort = deler.pop();
  if (!stort) return [];
  const resten = [...smaaSteder, ...deler.reverse()];
  if (!erBygg(stort)) return [stort, ...resten];
  // Byen står i teksten, eller i navnet på bygget
  const by = resten.find((x) => !erBygg(x)) || byenTil(stort);
  return by && brett(by) !== brett(stort) ? [by, stort, ...resten.filter((x) => x !== by)] : [stort, ...resten];
}

/** Et felt kan ha flere steder etter hverandre: «Kvam; senere Stord» → ['Kvam', 'Stord'] */
export const delSteder = (tekst) => String(tekst || '').split(';').map((d) => d.trim().replace(/^(?:(?:og|så|deretter|senere|seinere|sidan|siden|tidligere|først)\s+)+/i, '')).filter(Boolean);

let husket = null;
function samle(app) {
  if (husket && husket.slekt === app.slekt) return husket.steder;
  const rader = [];
  for (const p of app.personer) {
    if (p.ukjent) continue;
    for (const [hva, tekst, aar] of [['fodt', p.fodested, omtrentligAar(p.fodt)], ['bodde', p.bosted, null], ['dode', p.dodssted, omtrentligAar(p.dod)]]) {
      for (const del of delSteder(tekst)) { const ledd = lesSted(del); if (ledd.length) rader.push({ p, hva, aar, ledd }); }
    }
  }
  // Står et sted alene ett sted og under en større plass et annet, hører det til den større
  const over = new Map();
  const store = new Map();
  for (const { ledd } of rader) {
    if (ledd.length < 2) continue;
    store.set(brett(ledd[0]), (store.get(brett(ledd[0])) || 0) + 1);
    for (const l of ledd.slice(1)) {
      const m = over.get(brett(l)) || over.set(brett(l), new Map()).get(brett(l));
      m.set(ledd[0], (m.get(ledd[0]) || 0) + 1);
    }
  }
  const steder = new Map();
  for (const r of rader) {
    const m = r.ledd.length === 1 && over.get(brett(r.ledd[0]));
    if (m && (store.get(brett(r.ledd[0])) || 0) < [...m.values()].reduce((a, b) => a + b, 0)) {
      const best = [...m].sort((a, b) => b[1] - a[1])[0][0];
      if (brett(best) !== brett(r.ledd[0])) r.ledd.unshift(best);
    }
    const id = brett(r.ledd[0]);
    const s = steder.get(id) || steder.set(id, { id, navn: r.ledd[0], personer: new Map(), aar: [], under: new Map(), kapitler: [] }).get(id);
    const x = s.personer.get(r.p.id) || s.personer.set(r.p.id, { p: r.p, hva: [], under: new Set(), aar: omtrentligAar(r.p.fodt) ?? omtrentligAar(r.p.dod) }).get(r.p.id);
    if (!x.hva.includes(r.hva)) x.hva.push(r.hva);
    if (r.aar !== null) s.aar.push(r.aar);
    for (const l of r.ledd.slice(1)) {
      x.under.add(brett(l));
      const u = s.under.get(brett(l)) || s.under.set(brett(l), { navn: l, ider: new Set() }).get(brett(l));
      u.ider.add(r.p.id);
    }
  }
  // Overskrifter som sier at noe skjedde der: «Skulen på Voss», «Fra Bergen til Voss»
  for (const x of finnHistorier(app.personer)) {
    for (const k of x.kapitler) {
      const funnet = new Set();
      for (const m of String(k.tittel).matchAll(/(?:^|\s)(?:i|på|til|fra|ved)\s+(?=(\p{Lu}[\p{L}-]*(?:\s+\p{Lu}[\p{L}-]*)?))/giu)) {
        const ord = m[1].split(/\s+/);
        const s = steder.get(brett(ord.join(' '))) || steder.get(brett(ord[0]));
        if (s) funnet.add(s);
      }
      for (const s of funnet) s.kapitler.push({ id: x.id, tittel: k.tittel, anker: k.anker });
    }
  }
  const liste = [...steder.values()].sort((a, b) => b.personer.size - a.personer.size || a.navn.localeCompare(b.navn, 'nb'));
  husket = { slekt: app.slekt, steder: liste };
  return liste;
}

const antall = (n, en, flere) => `${n} ${n === 1 ? en : flere}`;
const fraTil = (aar) => {
  if (!aar.length) return '';
  const [a, b] = [Math.min(...aar), Math.max(...aar)];
  return a === b ? String(a) : `${a}–${b}`;
};

/** Når slekta var der: ett punkt for hvert år noen ble født eller døde, på samme akse for alle stedene */
function spor(aar, [fra, til]) {
  const x = (a) => ((a - fra) / (til - fra)) * 1000;
  const el = h('span', { class: 'sted-spor', 'aria-hidden': 'true' });
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1000 20');
  svg.setAttribute('preserveAspectRatio', 'none');
  const strek = (d, klasse) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', klasse); svg.append(p); };
  if (aar.length) {
    strek(`M${x(Math.min(...aar)).toFixed(1)} 10H${(x(Math.max(...aar)) + 0.1).toFixed(1)}`, 'linje');
    strek([...new Set(aar)].map((a) => `M${x(a).toFixed(1)} 3V17`).join(''), 'punkt');
  }
  el.append(svg);
  return el;
}

function oversikt(app, steder) {
  const alleAar = steder.flatMap((s) => s.aar).sort((a, b) => a - b);
  // Noen få svært gamle årstall skal ikke presse alt det andre sammen
  const forst = alleAar.length ? alleAar[Math.floor(alleAar.length * 0.01)] : 1900;
  const akse = [Math.floor(forst / 50) * 50, Math.max(new Date().getFullYear(), forst + 50)];
  const valg = app.stedValg || (app.stedValg = { sok: '', alle: false });
  const liste = h('ol', { class: 'sted-liste' });
  const status = h('p', { class: 'mag-status', role: 'status' });
  const rad = (s, treff) => {
    // Ett enkelt år er ikke noe tidsrom, så da står bare tallet
    const flereAar = new Set(s.aar).size > 1;
    return h('li', { class: flereAar ? null : 'uten-spor', dataset: { sted: s.id } }, h('a', { href: adresse('steder', s.id) },
      h('strong', {}, s.navn), h('span', { class: 'mag-antall' }, String(s.personer.size), h('span', { class: 'sted-enhet' }, s.personer.size === 1 ? ' person' : ' personer')),
      treff ? h('span', { class: 'sted-treff' }, treff) : flereAar ? spor(s.aar.filter((a) => a >= akse[0]), akse) : null, flereAar ? h('span', { class: 'mag-aar' }, fraTil(s.aar)) : null));
  };
  const tegn = () => {
    const ord = brett(valg.sok).trim();
    const passer = (t) => ` ${t}`.includes(` ${ord}`);
    const treff = !ord ? steder.map((s) => [s, '']) : steder.flatMap((s) => {
      if (passer(s.id)) return [[s, '']];
      const under = [...s.under].filter(([n]) => passer(n)).map(([, u]) => u.navn);
      return under.length ? [[s, under.slice(0, 4).join(', ') + (under.length > 4 ? ` og ${under.length - 4} til` : '')]] : [];
    });
    const vis = valg.alle || ord ? treff : treff.slice(0, VIS);
    liste.replaceChildren(...vis.map(([s, t]) => rad(s, t)));
    status.textContent = ord ? (treff.length ? antall(treff.length, 'sted passer', 'steder passer') : 'Ingen steder passer.') : '';
    flere.hidden = vis.length === treff.length;
  };
  const sok = h('input', { type: 'search', class: 'historie-sok', placeholder: 'Søk etter sted eller gård …', 'aria-label': 'Søk etter sted eller gård', autocomplete: 'off', value: valg.sok, oninput: () => { valg.sok = sok.value; tegn(); } });
  const flere = h('button', { type: 'button', class: 'lenkeknapp sted-flere', onclick: () => { valg.alle = true; tegn(); liste.children[VIS]?.firstElementChild.focus({ preventScroll: true }); } }, `Vis alle ${steder.length} stedene`);
  const aarhundrer = [];
  for (let a = Math.ceil(akse[0] / 100) * 100; a < akse[1]; a += 100) aarhundrer.push(a);
  const skala = h('div', { class: 'sted-skala', 'aria-hidden': 'true' }, h('span', { class: 'sted-kol' }, 'Personer'), h('span', { class: 'sted-aar' }, aarhundrer.map((a) => {
    const m = h('span', {}, String(a));
    m.style.left = `${((a - akse[0]) / (akse[1] - akse[0])) * 100}%`;
    return m;
  })));
  tegn();
  // Fra kartet til stedet i lista
  const tilLista = (s) => {
    const finn = () => [...liste.children].find((li) => li.dataset.sted === s.id);
    if (!finn()) { valg.sok = sok.value = ''; valg.alle = steder.indexOf(s) >= VIS || valg.alle; tegn(); }
    const a = finn().firstElementChild;
    a.focus({ preventScroll: true });
    a.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    a.classList.add('fra-kartet'); a.addEventListener('blur', () => a.classList.remove('fra-kartet'), { once: true });
  };
  const kart = stedskart(app, steder, { hvem: (id) => hvemEr(app, id), tilLista, valg: valg.kart || (valg.kart = {}) });
  return h('div', {}, kart, h('p', { class: 'sted-om' }, 'Hvor slekta ble født, bodde og døde. Tallet er hvor mange, og hver strek er et år noen ble født eller døde der.'), h('div', { class: 'mag-let' }, sok), status, skala, liste, flere);
}

function ettSted(app, s) {
  let under = '';
  const personer = [...s.personer.values()].sort((a, b) => (a.aar ?? 9999) - (b.aar ?? 9999) || a.p.navn.localeCompare(b.p.navn, 'nb'));
  const tell = (hva) => personer.filter((x) => x.hva.includes(hva)).length;
  const setning = [['fodt', 'født her'], ['bodde', 'har bodd her'], ['dode', 'døde her']].map(([k, t]) => [tell(k), t]).filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', ');
  const liste = h('ol', { class: 'mag-liste sted-personer' });
  const status = h('p', { class: 'mag-status', role: 'status' });
  let vist = VIS;
  const flere = h('button', { type: 'button', class: 'lenkeknapp sted-flere', onclick: () => { const fra = vist; vist = Infinity; tegn(); liste.children[fra]?.firstElementChild.focus({ preventScroll: true }); } });
  const understeder = [...s.under].sort((a, b) => b[1].ider.size - a[1].ider.size || a[1].navn.localeCompare(b[1].navn, 'nb'));
  const knapper = understeder.map(([id, u]) => h('button', { type: 'button', class: 'mag-valg', dataset: { id }, 'aria-pressed': 'false', onclick: () => { under = under === id ? '' : id; vist = VIS; tegn(); } }, u.navn, ' ', h('span', { class: 'mag-antall' }, String(u.ider.size))));
  const MANGE = 24;
  const flereSteder = understeder.length > MANGE + 3 ? h('button', { type: 'button', class: 'lenkeknapp', onclick: () => { flereSteder.replaceWith(...knapper.slice(MANGE)); knapper[MANGE].focus({ preventScroll: true }); } }, `${understeder.length - MANGE} til`) : null;
  function tegn() {
    const treff = under ? personer.filter((x) => x.under.has(under)) : personer;
    liste.replaceChildren(...treff.slice(0, vist).map((x) => {
      const r = hvemEr(app, x.p.id);
      return h('li', {}, h('a', { href: `#/person/${x.p.id}` }, h('strong', {}, x.p.navn), h('span', { class: 'mag-hvem' }, r.tekst), h('span', { class: 'mag-aar' }, aarKort(x.p)),
        h('span', { class: 'mag-linje' }, x.hva.map((k, i) => (i ? HVA[k].toLowerCase() : HVA[k])).join(', '), ' her', x.under.size ? `, ${[...x.under].map((u) => s.under.get(u).navn).join(', ')}` : '')));
    }));
    for (const k of knapper) k.setAttribute('aria-pressed', String(k.dataset.id === under));
    status.textContent = under ? `${antall(treff.length, 'person', 'personer')} fra ${s.under.get(under).navn}` : '';
    flere.hidden = treff.length <= vist;
    flere.textContent = `Vis alle ${treff.length}`;
  }
  tegn();
  return h('div', { class: 'sted-ett' },
    h('p', {}, h('a', { class: 'sted-tilbake', href: adresse('steder') }, '← Alle steder')),
    h('h2', { class: 'sted-navn' }, s.navn),
    h('p', { class: 'sted-om' }, `${antall(personer.length, 'person', 'personer')}${s.aar.length ? `, ${fraTil(s.aar)}` : ''}. ${setning ? `${setning}.` : ''}`),
    s.kapitler.length ? h('section', {}, h('h3', {}, 'Å lese'), h('ul', { class: 'sted-kapitler' }, s.kapitler.slice(0, 12).map((k) => h('li', {},
      h('a', { href: `#/person/${k.id}?til=${encodeURIComponent(`tekst-${k.anker}`)}` }, h('strong', {}, k.tittel), h('span', { class: 'mag-hvem' }, app.slekt.byId.get(k.id).navn)))))) : null,
    knapper.length ? h('section', {}, h('h3', {}, 'Gårder og steder'), h('div', { class: 'mag-sider', role: 'group', 'aria-label': 'Gårder og steder' }, flereSteder ? [knapper.slice(0, MANGE), flereSteder] : knapper)) : null,
    h('section', {}, h('h3', {}, 'Personer'), status, liste, flere));
}

export function stederInnhold(app, valgt) {
  const steder = samle(app);
  if (!steder.length) return h('p', { class: 'dempet' }, 'Ingen har et sted ennå. Skriv inn fødested eller bosted på en person, så dukker det opp her.');
  const s = valgt && steder.find((x) => x.id === valgt);
  return s ? ettSted(app, s) : oversikt(app, steder);
}
