// Forslag: historiesiden som et lite magasin. Tar plassen til visHistorier når adressen har
// ?historier=magasin, ?stil=ny eller ?stil=bok (se importkartet i index.html). Leser bare, lagrer ingenting.
import { h, stor } from './hjelp.js';
import { FARGER } from './relasjoner.js';
import { erDod, aarKort, aarstall } from './person.js';
import { visDato } from './dato.js';
import { brett } from './sok.js';
import { finnHistorier, sokHistorier, setningMed, dagensHistorie, merkedager, merkedagTekst, utdrag } from './historier.js';

const UTVALGTE = 6;
const RADER = 60; // så mange rader legges til om gangen mens man ruller
const NAER = 7;
const DOGN = 24 * 60 * 60 * 1000;

const SIDER = [['alle', 'Hele slekta', () => true], ['far', 'Farsiden', (t) => t === 'far'], ['mor', 'Morsiden', (t) => t === 'mor'],
  ['gift', 'Giftet inn', (t) => t === 'inngiftet' || t === 'partner']];
const REKKER = [['naer', 'Nærmest deg'], ['eldst', 'Eldst først'], ['yngst', 'Yngst først'], ['navn', 'Etter navn'], ['lengst', 'Lengst tekst']];

/** Slektskapet i korte trekk. Lange rekker («ektemanns brors sønns …») sier lite, så de blir borte. */
export function kortSlektskap(tekst, maks = 5) {
  const ledd = (t) => t.split(/\s+/).filter((o) => o && !/^tidligere$/i.test(o)).length;
  const [, hode, parentes = ''] = String(tekst || '').match(/^([^(]*)(\(.*)?$/s) || [];
  if (!hode || ledd(hode) > maks) return '';
  // «Tipp-tipp-tipp-tipp-tippoldefar» blir «5 × tippoldefar»
  const tipp = (hode.match(/tipp/gi) || []).length;
  const kort = tipp > 3 ? hode.replace(/(?:tipp-?)+/i, `${tipp} × tipp`) : hode;
  return (kort + (ledd(parentes) > maks ? '' : parentes)).trim();
}

const lenkeTil = (id, anker = '') => `#/person/${id}${anker ? `?til=${encodeURIComponent(anker)}` : ''}`;

/** De første setningene, til det er nok å lese */
function begynnelse(tekst, minst = 45, maks = 230) {
  const setninger = tekst.split(/(?<=[.!?]»?)\s+(?=[«A-ZÆØÅ])/);
  let ut = setninger.shift() || '';
  while (setninger.length && ut.length < minst) ut += ` ${setninger.shift()}`;
  return utdrag(ut, maks);
}

/** «Bakken, Voss (Vossestrand), Hordaland» gir Bakken, Voss og Hordaland, så man kan lete etter både gård og fylke */
function steder(p) {
  const ut = new Map();
  for (const s of [p.fodested, p.bosted, p.dodssted]) {
    for (const del of String(s || '').replace(/\([^()]*\)/g, '').split(',')) {
      const navn = del.trim().replace(/^(i|på|ved)\s+/i, '');
      if (navn && !/^(norge|noreg|norway)$/i.test(navn) && !/\d/.test(navn)) ut.set(brett(navn), navn);
    }
  }
  return ut;
}

/** Tidene deles i hele eller halve hundreår, etter hvor mange som har en historie fra dem */
function epoker(aar) {
  const kjente = aar.filter((a) => a !== null).sort((a, b) => a - b);
  if (!kjente.length) return [];
  const siste = kjente[kjente.length - 1];
  const ut = [];
  const antall = (fra, til) => kjente.filter((a) => a >= fra && a < til).length;
  // Alt det eldste samles, så det ikke blir en lang rekke med nesten tomme hundreår
  let fra = Math.floor(kjente[Math.floor(kjente.length * 0.02)] / 100) * 100;
  if (kjente[0] < fra) ut.push({ id: 'eldst', navn: `Før ${fra}`, fra: -Infinity, til: fra });
  for (; fra <= siste; fra += 100) {
    if (antall(fra, fra + 100) > kjente.length * 0.12) {
      ut.push({ id: String(fra), navn: `${fra}–${String(fra + 49).slice(2)}`, fra, til: fra + 50 }, { id: String(fra + 50), navn: `${fra + 50}–${String(fra + 99).slice(2)}`, fra: fra + 50, til: fra + 100 });
    } else ut.push({ id: String(fra), navn: `${fra}-tallet`, fra, til: fra + 100 });
  }
  return ut.map((e) => ({ ...e, antall: antall(e.fra, e.til) })).filter((e) => e.antall);
}

// Å lese gjennom alle tekstene tar litt tid når det er mange. Det gjøres én gang for hver utgave av slekta.
let husket = null;
function samle(app) {
  if (husket && husket.slekt === app.slekt && husket.meg === app.meg.personId) return husket;
  const { byId } = app.slekt;
  const historier = finnHistorier(app.personer);
  for (const x of historier) {
    const p = byId.get(x.id);
    const r = app.relasjonTilMeg(x.id);
    const meg = x.id === app.meg.personId;
    Object.assign(x, {
      person: p, type: r.type, farge: FARGER[meg ? 'rot' : r.type] || FARGER.ukjent, hvem: meg ? 'Deg' : r.type === 'ukjent' || r.fjern ? '' : stor(kortSlektskap(r.tekst)),
      avstand: meg ? 9998 : r.vei ? r.vei.length : 9999, naer: !!r.vei && r.vei.length <= NAER && r.vei.slice(1).every((s) => s.steg !== 'p'),
      aar: aarstall(p), aarTekst: aarKort(p), steder: steder(p)
    });
  }
  const telling = new Map();
  for (const x of historier) for (const [n, navn] of x.steder) telling.set(n, { navn, antall: (telling.get(n)?.antall || 0) + 1 });
  husket = {
    slekt: app.slekt, meg: app.meg.personId, historier, epoker: epoker(historier.map((x) => x.aar)),
    steder: [...telling].filter(([, s]) => s.antall > 1).sort((a, b) => b[1].antall - a[1].antall).slice(0, 60)
      .sort((a, b) => a[1].navn.localeCompare(b[1].navn, 'nb'))
  };
  return husket;
}

const harBilde = (x) => !!x.person.bilde || /\{\{\s*bilde:/.test(x.person.historie);

/** Kjennetegn på et bilde, så det kjennes igjen også når det er lastet opp hos flere */
const kjennetegn = (v) => [v.id, v.sti, v.lenke, v.tekst && `${v.tekst}|${v.dato || ''}|${v.kilde || ''}`].filter(Boolean);

/**
 * Et bilde fra historien, eller portrettet. Plassen er satt av med en gang, så teksten ikke hopper.
 * `side.brukt` er bildene som alt er valgt på siden, og `side.tur` gjør at de velges i rekkefølge ovenfra.
 */
function bilde(app, x, klasse, side, uten) {
  const p = x.person;
  const ider = [...String(p.historie).matchAll(/\{\{\s*bilde:\s*([^|}\s]+)/g)].map((m) => m[1]);
  if (!ider.length && !p.bilde) return null;
  const el = h('span', { class: `${klasse}${ider.length ? '' : ' portrett'}`, 'aria-hidden': 'true' });
  const vis = (url) => (url ? el.replaceChildren(h('img', { src: url, alt: '', loading: klasse === 'mag-stort' ? 'eager' : 'lazy', decoding: 'async' })) : (el.remove(), uten()));
  const portrett = () => {
    const ny = p.bilde && !side.brukt.has(p.bildeSti || p.bilde);
    if (ny) side.brukt.add(p.bildeSti || p.bilde);
    el.classList.add('portrett');
    vis(ny ? p.bilde : null);
  };
  const henter = ider.length ? app.api.hentVedlegg(p.id).catch(() => []) : [];
  side.tur = side.tur.then(() => henter).then((liste) => {
    // Private bilder skal ikke løftes fram, heller ikke for den som kan se dem
    const v = ider.map((id) => liste.find((y) => y.id === id))
      .find((y) => y && y.url && y.type === 'bilde' && !y.privat && !kjennetegn(y).some((k) => side.brukt.has(k)));
    if (!v) return portrett();
    for (const k of kjennetegn(v)) side.brukt.add(k);
    vis(v.url);
  });
  return el;
}

/** Et nytt utvalg hver dag, blant de døde. Helst med bilde, og helst nær deg. */
function velgUtvalgte(historier, uten, naa) {
  const dag = Math.floor(Date.UTC(naa.getFullYear(), naa.getMonth(), naa.getDate()) / DOGN);
  const tilfeldig = (id) => {
    let n = dag * 2654435761 >>> 0;
    for (const c of id) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0;
    return n / 4294967296;
  };
  const poeng = (x) => (/\{\{\s*bilde:/.test(x.person.historie) ? 1.1 : x.person.bilde ? 0.8 : 0) + (x.naer ? 0.5 : 0) + Math.min(x.tegn, 1500) / 3000 + tilfeldig(x.id);
  return historier.filter((x) => x.id !== uten && erDod(x.person)).map((x) => [x, poeng(x)]).sort((a, b) => b[1] - a[1]).slice(0, UTVALGTE).map(([x]) => x)
    // De uten bilde samles til slutt, så radene blir jevne
    .sort((a, b) => harBilde(b) - harBilde(a));
}

export function visHistorier(app, side, naa = new Date()) {
  const s = app.slekt;
  const { historier, epoker: tider, steder: stedliste } = samle(app);
  const valg = app.magasinValg || (app.magasinValg = { side: 'alle', rekke: 'naer', sok: '', tid: '', sted: '', antall: RADER, rull: 0 });
  const hvem = (x, medNavn) => h('span', { class: 'mag-hvem' }, [medNavn ? x.person.navn : '', x.hvem, x.aarTekst].filter(Boolean).join(', '));

  // ----- Dagens historie -----
  // Helst en med bilde, så lenge det er nok av dem til at det ikke blir den samme igjen hver uke
  const naere = historier.filter((x) => x.naer);
  const medBilde = naere.filter((x) => harBilde(x) && erDod(x.person));
  const dagens = (medBilde.length >= 14 && dagensHistorie(medBilde, s.byId, naa)) || dagensHistorie(naere, s.byId, naa) || dagensHistorie(historier, s.byId, naa);
  let forst = null;
  const bilder = { brukt: new Set(), tur: Promise.resolve() };
  if (dagens) {
    const x = historier.find((y) => y.id === dagens.id);
    const b = bilde(app, x, 'mag-stort', bilder, () => forst.classList.add('uten-bilde'));
    forst = h('a', { class: `mag-dagens${b ? '' : ' uten-bilde'}`, href: lenkeTil(x.id, dagens.anker && `tekst-${dagens.anker}`) }, b,
      h('span', { class: 'mag-dagens-tekst' },
        h('span', { class: 'mag-merke' }, 'Dagens historie'),
        h('strong', { class: 'mag-tittel' }, dagens.tittel || x.person.navn),
        hvem(x, !!dagens.tittel),
        h('span', { class: 'mag-utdrag' }, utdrag(dagens.tekst, b ? 360 : 560))));
  }

  // ----- Noen flere -----
  const utvalg = historier.length > UTVALGTE ? velgUtvalgte(historier, dagens && dagens.id, naa) : [];
  const flere = utvalg.length ? h('section', { class: 'mag-utvalg', 'aria-label': 'Flere i dag' }, utvalg.map((x) => {
    // Uten bilde får teksten mer plass, så kortet fyller det samme som naboen
    const linje = h('span', { class: 'mag-linje' });
    const mer = () => { linje.textContent = begynnelse(x.tekst, 240, 420); };
    const b = bilde(app, x, 'mag-bilde', bilder, mer);
    if (b) linje.textContent = begynnelse(x.tekst); else mer();
    return h('a', { class: 'mag-kort', href: lenkeTil(x.id) }, b, h('strong', {}, x.person.navn), hvem(x), linje);
  })) : null;

  // ----- Merkedager -----
  const avstand = (m) => Math.min(...m.ider.map((id) => (id === app.meg.personId ? 0 : app.relasjonTilMeg(id).vei?.length ?? 9999)));
  const dager = merkedager(s, naa).map((m) => [m, m.dager === 0 ? 0 : 1, avstand(m)]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).slice(0, 6).map(([m]) => m).sort((a, b) => a.dager - b.dager);
  const merke = dager.length ? h('section', { class: 'mag-dager', 'aria-labelledby': 'magDager' }, h('h2', { id: 'magDager' }, 'Merkedager denne uka'),
    h('ul', {}, dager.map((m) => h('li', {}, h('span', { class: 'mag-dato' }, m.dager === 0 ? 'I dag' : visDato(m.kode).replace(/ \d{4}$/, '')),
      h('span', {}, m.ider.flatMap((id, i) => [i ? ' og ' : '', h('a', { class: 'wiki-lenke', href: lenkeTil(id) }, s.byId.get(id).navn)]), ` ${merkedagTekst(m, s.byId)}`))))) : null;

  // ----- Alle: søk, tid, sted og side av slekta -----
  const status = h('p', { class: 'mag-status', role: 'status' });
  const liste = h('ol', { class: 'mag-liste' });
  const slutt = h('div', { class: 'mag-slutt' });
  let treff = [];
  const rad = (x) => {
    const li = h('li', {}, h('a', { href: lenkeTil(x.id) }, h('strong', {}, x.person.navn), h('span', { class: 'mag-hvem' }, x.hvem), h('span', { class: 'mag-aar' }, x.aarTekst),
      h('span', { class: 'mag-linje' }, valg.sok.trim() ? utdrag(setningMed(x, valg.sok) || begynnelse(x.tekst), 170) : (x.start ??= begynnelse(x.tekst, 30, 150)))));
    li.style.setProperty('--farge', x.farge);
    return li;
  };
  const fyll = (til) => {
    const fra = liste.children.length;
    if (fra < til) liste.append(...treff.slice(fra, til).map(rad));
    valg.antall = Math.max(RADER, liste.children.length);
    slutt.hidden = liste.children.length >= treff.length;
  };
  const vokt = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting) && !slutt.hidden) fyll(liste.children.length + RADER); }, { root: side, rootMargin: '900px' });
  vokt.observe(slutt);

  const passer = { side: (x) => SIDER.find(([n]) => n === valg.side)[2](x.type), tid: (x) => { const t = tider.find((e) => e.id === valg.tid); return !t || (x.aar !== null && x.aar >= t.fra && x.aar < t.til); }, sted: (x) => !valg.sted || x.steder.has(valg.sted) };
  const alder = (x) => x.aar ?? 9999;
  const sorter = {
    naer: (a, b) => a.avstand - b.avstand || alder(a) - alder(b), eldst: (a, b) => alder(a) - alder(b), yngst: (a, b) => (b.aar ?? -9999) - (a.aar ?? -9999),
    navn: (a, b) => a.person.navn.localeCompare(b.person.navn, 'nb'), lengst: (a, b) => b.tegn - a.tegn
  };
  const knapper = (klasse, felt, rader) => rader.map(([id, ...innhold]) => h('button', { type: 'button', class: klasse, dataset: { id }, onclick: () => { valg[felt] = valg[felt] === id ? (felt === 'side' ? 'alle' : '') : id; tegn(); } }, innhold));
  const sideKnapper = knapper('mag-valg', 'side', SIDER.filter(([n, , f]) => n === 'alle' || historier.some((x) => f(x.type))).map(([n, t]) => [n, t]));
  const mest = Math.max(1, ...tider.map((t) => t.antall));
  const tidKnapper = knapper('mag-tid', 'tid', tider.map((t) => [t.id, h('span', { class: 'mag-stolpe', 'aria-hidden': 'true' }), h('span', {}, t.navn), h('span', { class: 'mag-antall' })]));
  const velger = (navn, felt, rader) => h('select', { 'aria-label': navn, onchange: (e) => { valg[felt] = e.target.value; tegn(); } }, rader.map(([v, t]) => h('option', { value: v, selected: v === valg[felt] }, t)));
  const stedvalg = stedliste.length ? velger('Sted', 'sted', [['', 'Alle steder'], ...stedliste.map(([n, x]) => [n, `${x.navn} (${x.antall})`])]) : null;
  const rekkevalg = velger('Rekkefølge', 'rekke', REKKER);
  let venter = 0;
  const sok = h('input', { type: 'search', class: 'historie-sok', placeholder: 'Søk etter navn eller ord …', 'aria-label': 'Søk i historiene etter navn eller ord', autocomplete: 'off', value: valg.sok,
    oninput: () => { valg.sok = sok.value; clearTimeout(venter); venter = setTimeout(tegn, 120); } });
  const nullstill = h('button', { type: 'button', class: 'lenkeknapp', onclick: () => {
    Object.assign(valg, { side: 'alle', tid: '', sted: '', sok: '' });
    sok.value = '';
    if (stedvalg) stedvalg.value = '';
    tegn();
    sok.focus({ preventScroll: true });
  } }, 'Vis alle igjen');

  function tegn(forste = false) {
    if (!forste) valg.antall = RADER;
    const uten = (felt) => historier.filter((x) => Object.keys(passer).every((f) => f === felt || passer[f](x)));
    treff = sokHistorier(uten('').sort(sorter[valg.rekke]), s.byId, valg.sok);
    for (const k of sideKnapper) k.setAttribute('aria-pressed', String(k.dataset.id === valg.side));
    // Stolpene viser hvor mange det er i hver tid med det andre man har valgt
    const iTid = valg.sok.trim() ? sokHistorier(uten('tid'), s.byId, valg.sok) : uten('tid');
    tidKnapper.forEach((k, i) => {
      const t = tider[i];
      const n = iTid.filter((x) => x.aar !== null && x.aar >= t.fra && x.aar < t.til).length;
      k.setAttribute('aria-pressed', String(t.id === valg.tid));
      k.style.setProperty('--n', String(n / mest));
      k.lastChild.textContent = String(n);
    });
    liste.replaceChildren();
    fyll(valg.antall);
    const filtrert = valg.side !== 'alle' || valg.tid || valg.sted || valg.sok.trim();
    status.replaceChildren(...(!treff.length ? ['Ingen historier passer. '] : [`${treff.length} ${treff.length === 1 ? 'historie' : 'historier'}${filtrert ? '. ' : ''}`]), ...(filtrert ? [nullstill] : []));
  }

  const artikkel = h('article', { class: 'side-innhold wiki historier magasin' },
    h('div', { class: 'wiki-stripe' }, h('a', { class: 'wiki-tilbake', href: app.treRute() }, '← Tilbake til treet')),
    h('header', { class: 'wiki-topp' }, h('h1', {}, 'Historier'),
      historier.length ? null : h('p', { class: 'dempet' }, 'Ingen har en lengre tekst ennå. Skriv en på en personside, så dukker den opp her.')),
    forst, flere, merke,
    historier.length ? h('section', { class: 'mag-alle', 'aria-labelledby': 'magAlle' }, h('h2', { id: 'magAlle' }, 'Alle historiene'),
      h('div', { class: 'mag-let' }, sok, h('div', { class: 'mag-sider', role: 'group', 'aria-label': 'Side av slekta' }, sideKnapper), stedvalg, rekkevalg),
      tidKnapper.length > 1 ? h('div', { class: 'mag-tider', role: 'group', 'aria-label': 'Når de ble født' }, tidKnapper) : null,
      status, liste, slutt) : null);
  // Tilbake fra en person man åpnet her: samme sted i lista
  artikkel.addEventListener('click', (e) => { if (e.target.closest('a[href^="#/person/"]')) valg.rull = side.scrollTop; });
  if (historier.length) tegn(true);
  side.replaceChildren(artikkel);
  if (valg.rull) {
    const dit = valg.rull;
    let selv = false; // har man rullet selv, skal siden ligge i ro
    for (const n of ['wheel', 'touchstart', 'keydown', 'pointerdown']) side.addEventListener(n, () => { selv = true; }, { once: true, passive: true });
    side.scrollTop = dit;
    bilder.tur.then(() => { if (!selv && artikkel.isConnected) side.scrollTop = dit; });
  }
  valg.rull = 0;
}
