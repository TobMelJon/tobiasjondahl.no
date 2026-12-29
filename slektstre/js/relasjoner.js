// Slekta som en graf: personene er noder, og koblingene (forelder → barn, partner ↔ partner)
// er kanter med egne opplysninger. Her finner vi også ut hva folk heter for hverandre på norsk.
import { stor } from './hjelp.js';
import { sorterEtterAlder, erDod } from './person.js';
import { sorteringsverdi, erEksakt } from './dato.js';

export const FORELDERTYPER = {
  biologisk: 'Biologisk',
  adoptiv: 'Adoptiv',
  ste: 'Ste',
  foster: 'Foster'
};

export const PARTNERFORMER = {
  gift: 'Gift',
  forlovet: 'Forlovet',
  samboer: 'Samboere',
  kjaerester: 'Kjærester',
  partner: 'Ukjent form'
};

export const AVSLUTNING = {
  skilt: 'Skilt',
  separert: 'Separert',
  brudd: 'Slått opp'
};

const push = (kart, k, v) => {
  if (!kart.has(k)) kart.set(k, []);
  kart.get(k).push(v);
};

const kjonnRang = (p) => (p.kjonn === 'm' ? 0 : p.kjonn === 'k' ? 2 : 1);
const FORELDERREKKE = { biologisk: 0, adoptiv: 1, foster: 2, ste: 3 };

/**
 * Bygger slekta fra personer og koblinger.
 * `foreldre(id)` er de (høyst to) som brukes i treet: adoptivforeldre går foran biologiske,
 * så kommer biologiske, så fosterforeldre og steforeldre. Rekkefølgen er [venstre, høyre].
 */
export function byggSlekt(personer, relasjoner = []) {
  const byId = new Map(personer.map((p) => [p.id, p]));
  const opp = new Map();
  const ned = new Map();
  const par = new Map();
  const gyldige = [];
  for (const r of relasjoner) {
    if (!byId.has(r.fra) || !byId.has(r.til) || r.fra === r.til) continue;
    gyldige.push(r);
    if (r.type === 'forelder') {
      push(opp, r.til, r);
      push(ned, r.fra, r);
    } else if (r.type === 'partner') {
      push(par, r.fra, r);
      push(par, r.til, r);
    }
  }
  const annen = (k, id) => (k.fra === id ? k.til : k.fra);
  const partnerKant = (a, b) => (par.get(a) || []).find((k) => annen(k, a) === b) || null;

  const hoved = new Map();
  for (const p of personer) {
    const kanter = opp.get(p.id) || [];
    const av = (v) => kanter.filter((k) => k.variant === v).map((k) => k.fra);
    const adoptiv = av('adoptiv');
    const bio = av('biologisk');
    let valgt;
    if (adoptiv.length) {
      valgt = adoptiv.slice(0, 2);
      // En biologisk forelder som er partner med adoptivforelderen (mor og stefar som adopterer)
      for (const b of bio) if (valgt.length < 2 && valgt.some((a) => partnerKant(a, b))) valgt.push(b);
    } else if (bio.length) valgt = bio.slice(0, 2);
    else if (av('foster').length) valgt = av('foster').slice(0, 2);
    else valgt = av('ste').slice(0, 2);
    valgt.sort((a, b) => kjonnRang(byId.get(a)) - kjonnRang(byId.get(b)) ||
      sorterEtterAlder(byId.get(a), byId.get(b)) || (a < b ? -1 : 1));
    hoved.set(p.id, valgt);
  }

  const barnAv = new Map();
  for (const [b, fs] of hoved) for (const f of fs) push(barnAv, f, b);

  const sorter = (ider) => ider.map((id) => byId.get(id)).sort(sorterEtterAlder).map((p) => p.id);
  const foreldre = (id) => hoved.get(id) || [];
  const barn = (id) => sorter([...(barnAv.get(id) || [])]);

  // Partnere i rekkefølge: den man var sammen med først, kommer først
  const partnerStart = (id, q) => {
    const k = partnerKant(id, q);
    const start = k ? sorteringsverdi(k.start) : null;
    if (start !== null) return start;
    const felles = (barnAv.get(id) || []).filter((b) => foreldre(b).includes(q))
      .map((b) => sorteringsverdi(byId.get(b).fodt)).filter((v) => v !== null);
    return felles.length ? Math.min(...felles) : 9999;
  };
  const partnere = (id) => (par.get(id) || []).map((k) => annen(k, id))
    .sort((a, b) => partnerStart(id, a) - partnerStart(id, b));

  return {
    byId,
    personer,
    relasjoner: gyldige,
    foreldre,
    barn,
    partnere,
    partnerKant,
    partnerStart,
    /** Alle foreldrekoblinger (også de som ikke vises i treet) */
    foreldreKanter: (id) => opp.get(id) || [],
    /**
     * Foreldrekoblinger i fast rekkefølge, som i treet: de to i treet først (far til venstre),
     * så resten med far før mor. `kanter` kan ha med koblinger som ikke er lagret ennå.
     */
    foreldreSortert: (id, kanter = opp.get(id) || []) => {
      const hovedForeldre = foreldre(id);
      const plass = (k) => { const i = hovedForeldre.indexOf(k.fra); return i < 0 ? 9 : i; };
      const kjonn = (k) => (byId.has(k.fra) ? kjonnRang(byId.get(k.fra)) : 1);
      return [...kanter].sort((a, b) => plass(a) - plass(b) || kjonn(a) - kjonn(b) ||
        (FORELDERREKKE[a.variant] ?? 9) - (FORELDERREKKE[b.variant] ?? 9));
    },
    barneKanter: (id) => ned.get(id) || [],
    partnerKanter: (id) => par.get(id) || [],
    kant: (f, b) => (opp.get(b) || []).find((k) => k.fra === f) || null,
    /** 'v' for den som står til venstre (oftest far), 'h' for høyre (oftest mor) */
    forelderSide: (barnId, f) => {
      const fs = foreldre(barnId);
      if (fs.length === 2) return fs[0] === f ? 'v' : 'h';
      const p = byId.get(f);
      return p && p.kjonn === 'k' ? 'h' : 'v';
    },
    sosken: (id) => {
      const ut = new Set();
      for (const f of foreldre(id)) for (const b of barnAv.get(f) || []) if (b !== id) ut.add(b);
      return sorter([...ut]);
    },
    /** De andre foreldrene til barna til `id` (også de som ikke er registrert som partner) */
    medforeldre: (id) => [...new Set((barnAv.get(id) || []).flatMap((b) => foreldre(b)).filter((f) => f !== id))]
  };
}

// ---------------- Vei og slektskap ----------------

/** Går steget opp til en forelder? */
export const stegOpp = (steg) => steg === 'f' || steg === 'm' || steg === 'x';

/**
 * Korteste vei i slekta fra `fra` til `til`, langs alle koblinger.
 * Steg: 'f'/'m'/'x' (opp til far/mor/forelder), 'd' (ned til barn), 'p' (til partner).
 */
export function finnVei(slekt, fra, til) {
  if (fra === til) return [];
  if (!slekt.byId.has(fra) || !slekt.byId.has(til)) return null;
  const sok = veierFra(slekt, fra);
  while (!sok.forrige.has(til) && sok.dybde < 14 && sok.ko.length) utvid(slekt, sok);
  if (!sok.forrige.has(til)) return null;
  const vei = [];
  for (let id = til, s; (s = sok.forrige.get(id)); id = s.id) vei.push({ steg: s.steg, id, kant: s.kant });
  return vei.reverse();
}

// Søket utover fra én person huskes, så veien til neste person ikke begynner forfra. Treet spør om
// alle på en gang fra den samme personen. `slekt` endres aldri etter at den er bygd.
const HUSK = 8;
const sokene = new WeakMap();

function veierFra(slekt, fra) {
  if (!sokene.has(slekt)) sokene.set(slekt, new Map());
  const kart = sokene.get(slekt);
  const sok = kart.get(fra) || { forrige: new Map([[fra, null]]), ko: [fra], dybde: 0 };
  // Den sist brukte ligger bakerst, og den eldste glemmes
  kart.delete(fra);
  kart.set(fra, sok);
  if (kart.size > HUSK) kart.delete(kart.keys().next().value);
  return sok;
}

/** Ett ledd til utover i søket */
function utvid(slekt, sok) {
  const { forrige } = sok;
  const neste = [];
  const besok = (ny, id, steg, kant) => {
    if (forrige.has(ny)) return;
    forrige.set(ny, { id, steg, kant });
    neste.push(ny);
  };
  for (const id of sok.ko) {
    const hoved = slekt.foreldre(id);
    for (const k of [...slekt.foreldreKanter(id)].sort((a, b) => rang(a, hoved) - rang(b, hoved))) {
      const f = slekt.byId.get(k.fra);
      besok(k.fra, id, f.kjonn === 'm' ? 'f' : f.kjonn === 'k' ? 'm' : 'x', k);
    }
    for (const k of slekt.barneKanter(id)) besok(k.til, id, 'd', k);
    for (const k of slekt.partnerKanter(id)) besok(k.fra === id ? k.til : k.fra, id, 'p', k);
  }
  sok.ko = neste;
  sok.dybde++;
}

// Foretrekk hovedforeldre, så biologiske, når det finnes flere like lange veier
function rang(k, hoved) {
  return (hoved.includes(k.fra) ? 0 : 2) + (k.variant === 'biologisk' ? 0 : 1);
}

/** Gir { tekst, type, vei } for hvordan `til` er i slekt med `fra` */
export function relasjon(slekt, fra, til) {
  const vei = finnVei(slekt, fra, til);
  if (vei === null) return { tekst: 'Ikke koblet', type: 'ukjent', vei: null };
  const navn = navngi(slekt, fra, til, vei);
  const merknader = [...(navn.merknader || [])];
  if (vei.some((s) => s.kant && s.kant.sikkerhet === 'usikker')) merknader.push('antatt');
  const med = (tekst) => (merknader.length ? `${tekst} (${merknader.join(', ')})` : tekst);
  const fjern = fjernt(vei, navn.ledd);
  if (fjern) return { tekst: med(`I slekt gjennom ${fjern.ord}`), type: navn.type, vei, fjern };
  return { tekst: med(navn.tekst), type: navn.type, vei };
}

/**
 * «Ektemanns brors sønns sønns svigersønns far» kan ingen lese. Går veien gjennom en partner (eller et felles
 * barn) og er på mer enn fire ledd, eller gjennom flere partnere og på mer enn tre, gir dette
 * { ord: 'ekteskap', id }: `id` er den nærmeste som binder slektene sammen, eller null når det er flere bånd.
 * Slekt uten partnere imellom er alltid som før.
 */
function fjernt(vei, ledd = 0) {
  const band = vei.flatMap((s, i) => (s.steg === 'p' || (s.steg === 'd' && vei[i + 1] && stegOpp(vei[i + 1].steg)) ? [i] : []));
  if (!band.length || ledd <= (band.length > 1 ? 3 : 4)) return null;
  const gift = band.every((i) => vei[i].kant && vei[i].kant.variant === 'gift');
  return { ord: gift ? 'ekteskap' : 'flere ledd', id: band.length > 1 ? null : vei[Math.max(0, band[0] - 1)].id };
}

const kjonnOrd = (p, mann, kvinne, noytral) => (p && p.kjonn === 'm' ? mann : p && p.kjonn === 'k' ? kvinne : noytral);

export function partnerOrd(kant, p) {
  const slutt = kant && kant.avsluttet;
  switch (kant && kant.variant) {
    case 'gift':
      if (slutt === 'separert') return kjonnOrd(p, 'ektemann (separert)', 'kone (separert)', 'ektefelle (separert)');
      return slutt ? kjonnOrd(p, 'eksmann', 'ekskone', 'tidligere ektefelle') : kjonnOrd(p, 'ektemann', 'kone', 'ektefelle');
    case 'forlovet': return slutt ? 'tidligere forlovede' : 'forlovede';
    case 'samboer': return slutt ? 'tidligere samboer' : 'samboer';
    case 'kjaerester': return slutt ? 'tidligere kjæreste' : 'kjæreste';
    default: return slutt ? 'tidligere partner' : 'partner';
  }
}

/** «Forlovede» blir «forloveden» foran «til»: «Kari er forloveden til Ola» */
export const foranTil = (tekst) => tekst
  .replace(/^(t)idligere forlovede\b/i, (_, t) => `${t === 'T' ? 'Den' : 'den'} tidligere forloveden`)
  .replace(/^(f)orlovede\b/i, '$1orloveden');

/** Ett steg som ord: «far», «stemor», «datter», «samboer» … */
export function stegOrd(slekt, s) {
  const p = slekt.byId.get(s.id);
  const v = s.kant && s.kant.variant;
  const forstavelse = v === 'ste' ? 'ste' : v === 'foster' ? 'foster' : '';
  if (stegOpp(s.steg)) return forstavelse + kjonnOrd(p, 'far', 'mor', 'forelder');
  if (s.steg === 'd') return forstavelse + kjonnOrd(p, 'sønn', 'datter', 'barn');
  return partnerOrd(s.kant, p);
}

/** Fars kjæreste eller forlovede kalles det, ikke «Stemor» */
const loseBand = (k) => k.variant === 'kjaerester' || k.variant === 'forlovet';

const eieform = (ord) => (/s$/.test(ord) ? ord : ord + 's');
const vanligKant = (s) => !s.kant || s.kant.variant === 'biologisk' || s.kant.variant === 'adoptiv';

/** Hvor mange ledd det går rett opp fra `i`, uten det siste når det er en del av «bror» eller «stefar» */
function rettOpp(vei, i, naa) {
  let n = i;
  while (n < vei.length && stegOpp(vei[n].steg) && vanligKant(vei[n])) n++;
  const etter = vei[n];
  const delt = etter && ((etter.steg === 'd' && vanligKant(etter)) || (etter.steg === 'p' && naa(etter.kant)));
  return n - i - (delt ? 1 : 0);
}

/** «Stefars mor», «Stemors bror», «Fars samboers datter»: når ingen vanlig betegnelse passer */
function kjede(slekt, vei) {
  const ord = [];
  const naa = (k) => k && !k.avsluttet && !loseBand(k);
  const partner = vei.some((s) => s.steg === 'p');
  for (let i = 0; i < vei.length; i++) {
    const s = vei[i];
    const n = vei[i + 1];
    const etter = vei[i + 2];
    const p = n ? slekt.byId.get(n.id) : null;
    const opp = partner ? rettOpp(vei, i, naa) : 0;
    if (opp > 2) {
      // «Oldefars brors kone», ikke «fars fars fars brors kone»
      ord.push(forfarNavn(vei.slice(i, i + opp).map((x) => x.steg)).ord);
      i += opp - 1;
    } else if (stegOpp(s.steg) && n && n.steg === 'd' && vanligKant(s) && vanligKant(n)) {
      // Opp og rett ned igjen er et søsken
      ord.push(kjonnOrd(p, 'bror', 'søster', 'søsken'));
      i++;
    } else if (stegOpp(s.steg) && n && n.steg === 'p' && naa(n.kant) && vanligKant(s)) {
      ord.push(kjonnOrd(p, 'stefar', 'stemor', 'steforelder'));
      i++;
    } else if (s.steg === 'p' && naa(s.kant) && n && stegOpp(n.steg) && vanligKant(n) && !(etter && etter.steg === 'd')) {
      ord.push(kjonnOrd(p, 'svigerfar', 'svigermor', 'svigerforelder'));
      i++;
    } else if (s.steg === 'p' && naa(s.kant) && n && n.steg === 'd' && vanligKant(n)) {
      ord.push(kjonnOrd(p, 'stesønn', 'stedatter', 'stebarn'));
      i++;
    } else if (s.steg === 'd' && vanligKant(s) && n && n.steg === 'p' && naa(n.kant)) {
      ord.push(kjonnOrd(p, 'svigersønn', 'svigerdatter', 'svigerbarn'));
      i++;
    } else ord.push(stegOrd(slekt, s));
  }
  return { tekst: stor(ord.map((o, i) => (i < ord.length - 1 ? eieform(o.replace(/ \(.*\)$/, '')) : o)).join(' ')), ledd: ord.length };
}

function forfarNavn(steg) {
  const s = steg.map((x) => (x === 'f' ? 'far' : x === 'm' ? 'mor' : null));
  const n = s.length;
  if (s.includes(null)) {
    const ord = ['', 'forelder', 'besteforelder', 'oldeforelder'][n] || 'tipp-'.repeat(Math.max(0, n - 4)) + 'tippoldeforelder';
    const ordene = steg.map((x) => (x === 'f' ? 'far' : x === 'm' ? 'mor' : 'forelder'));
    if (n >= 3 && s[0] && s[1]) ordene.splice(0, 2, s[0] + s[1]);
    const detalj = n >= 2 ? ordene.map((o, i) => (i < ordene.length - 1 ? eieform(o) : o)).join(' ') : '';
    return { ord, detalj };
  }
  if (n <= 2) return { ord: s.join(''), detalj: '' };
  const prefiks = n === 3 ? 'olde' : 'tipp-'.repeat(n - 4) + 'tippolde';
  const detalj = s[0] + s[1] + 's ' + s.slice(2, -1).map((x) => x + 's ').join('') + s[n - 1];
  return { ord: prefiks + s[n - 1], detalj };
}

function navngi(slekt, fra, til, vei) {
  const mal = slekt.byId.get(til);
  const g = (mann, kvinne, noytral) => kjonnOrd(mal, mann, kvinne, noytral);
  const sig = vei.map((s) => (stegOpp(s.steg) ? 'u' : s.steg)).join('');
  const steEllerFoster = vei.some((s) => s.steg !== 'p' && !vanligKant(s));
  const tidligere = vei.some((s) => s.steg === 'p' && s.kant && s.kant.avsluttet);
  if (sig === '') return { tekst: 'Meg', type: 'rot' };

  // Side i treet (farge): hvilken av foreldrene veien går gjennom først
  let side = null;
  if (stegOpp(vei[0].steg)) {
    side = slekt.foreldre(fra).includes(vei[0].id)
      ? (slekt.forelderSide(fra, vei[0].id) === 'v' ? 'far' : 'mor')
      : (vei[0].steg === 'm' ? 'mor' : 'far');
  }

  // Egne foreldre og barn
  if (sig === 'u' || sig === 'd') {
    const k = vei[0].kant;
    const merknader = [];
    if (k.variant === 'adoptiv') merknader.push(sig === 'u' ? 'adoptiv' : 'adoptert');
    if (sig === 'u' && k.variant === 'biologisk' && !slekt.foreldre(fra).includes(til)) merknader.push('biologisk');
    if (sig === 'd' && k.variant === 'biologisk' && !slekt.foreldre(til).includes(fra)) merknader.push('biologisk');
    return { tekst: stor(stegOrd(slekt, vei[0])), type: sig === 'u' ? side : 'etterkommer', merknader };
  }

  if (steEllerFoster) {
    return { ...kjede(slekt, vei), type: sig.includes('p') ? 'inngiftet' : (side || 'slektning') };
  }

  if (/^u+$/.test(sig)) {
    const { ord, detalj } = forfarNavn(vei.map((s) => s.steg));
    return { tekst: stor(ord) + (detalj ? ` (${detalj})` : ''), type: side };
  }

  if (/^d+$/.test(sig)) {
    const tekst = ['', '', 'Barnebarn', 'Oldebarn', 'Tippoldebarn'][sig.length] || 'Etterkommer';
    return { tekst, type: 'etterkommer' };
  }

  // Farbror/faster og morbror/moster
  const forelderSosken = (id) => {
    const p = slekt.byId.get(id);
    if (!side) return kjonnOrd(p, 'onkel', 'tante', 'forelders søsken');
    return kjonnOrd(p, side + 'bror', side === 'far' ? 'faster' : 'moster', side + 's søsken');
  };
  const soskenOrd = (id) => kjonnOrd(slekt.byId.get(id), 'bror', 'søster', 'søsken');

  let svar;
  switch (sig) {
    case 'ud': {
      const a = slekt.foreldre(fra);
      const b = slekt.foreldre(til);
      // Halvsøsken når den ene har en kjent forelder som den andre ikke har.
      // Har begge bare én (samme) forelder i treet, vet vi ikke, og sier bare søsken.
      const halv = (a.length === 2 || b.length === 2) && (a.some((x) => !b.includes(x)) || b.some((x) => !a.includes(x)));
      const fa = slekt.byId.get(fra);
      const tvilling = !halv && erEksakt(fa.fodt) && fa.fodt === mal.fodt;
      const ord = g('bror', 'søster', 'søsken');
      svar = { tekst: stor(tvilling ? 'tvilling' + ord : halv ? 'halv' + ord : ord), type: 'sosken' };
      break;
    }
    case 'uud':
      svar = { tekst: stor(forelderSosken(til)), type: side };
      break;
    case 'udd':
      svar = { tekst: stor(soskenOrd(vei[1].id) + g('sønn', 'datter', 'barn')), type: 'sosken' };
      break;
    case 'uudd':
      svar = { tekst: g('Fetter', 'Kusine', 'Søskenbarn'), type: side };
      break;
    case 'uudp':
      svar = { tekst: `${g('Onkel', 'Tante', 'Tante/onkel')} (${forelderSosken(vei[2].id)} sin partner)`, type: 'inngiftet' };
      break;
    case 'uuud':
      svar = { tekst: g('Grandonkel', 'Grandtante', 'Grandonkel/-tante'), type: side };
      break;
    case 'uddd':
      svar = { tekst: g('Grandnevø', 'Grandniese', 'Grandnevø/-niese'), type: 'sosken' };
      break;
    case 'uuuddd':
      svar = { tekst: 'Tremenning', type: side };
      break;
    case 'p':
      svar = { tekst: stor(partnerOrd(vei[0].kant, mal)), type: 'partner' };
      break;
    case 'pu':
      svar = { tekst: g('Svigerfar', 'Svigermor', 'Svigerforelder'), type: 'inngiftet' };
      break;
    case 'dp':
      svar = { tekst: g('Svigersønn', 'Svigerdatter', 'Svigerbarn'), type: 'inngiftet' };
      break;
    case 'udp':
    case 'pud':
      svar = { tekst: g('Svoger', 'Svigerinne', 'Svoger/svigerinne'), type: 'inngiftet' };
      break;
    case 'up': {
      const k = vei[1].kant;
      const forelder = eieform(kjonnOrd(slekt.byId.get(vei[0].id), 'far', 'mor', 'forelder'));
      if (k && (k.avsluttet || loseBand(k))) return { tekst: stor(`${forelder} ${partnerOrd(k, mal)}`), type: 'inngiftet' };
      svar = { tekst: g('Stefar', 'Stemor', 'Steforelder'), type: 'inngiftet' };
      break;
    }
    case 'upd':
      svar = { tekst: g('Stebror', 'Stesøster', 'Stesøsken'), type: 'inngiftet' };
      break;
    case 'pup':
    case 'pupd': {
      // Partnerens mor/far sin partner (som ikke er partnerens forelder), og deres barn:
      // «Svigerfar (kones stefar)», «Kones stesøster». Er noe slutt, sier vi det som en kjede.
      const naa = (k) => k && !k.avsluttet && !loseBand(k);
      if (!naa(vei[0].kant) || !naa(vei[2].kant) || !vanligKant(vei[1]) || (vei[3] && !vanligKant(vei[3]))) {
        return { ...kjede(slekt, vei), type: 'inngiftet' };
      }
      const partner = eieform(partnerOrd(vei[0].kant, slekt.byId.get(vei[0].id)));
      svar = sig === 'pup'
        ? { tekst: g('Svigerfar', 'Svigermor', 'Svigerforelder'), type: 'inngiftet', merknader: [`${partner} ${g('stefar', 'stemor', 'steforelder')}`] }
        : { tekst: stor(`${partner} ${g('stebror', 'stesøster', 'stesøsken')}`), type: 'inngiftet' };
      break;
    }
    case 'pd':
      if (vei[0].kant && vei[0].kant.avsluttet) return { ...kjede(slekt, vei), type: 'inngiftet' };
      svar = { tekst: g('Stesønn', 'Stedatter', 'Stebarn'), type: 'inngiftet' };
      break;
    case 'du':
      svar = { tekst: g('Far til barnet ditt', 'Mor til barnet ditt', 'Forelder til barnet ditt'), type: 'partner' };
      break;
    default: {
      // Søsken av forfedre lenger bak: «Oldefars bror», «Oldefars brors sønn»
      const m = sig.match(/^(u+)(d+)$/);
      if (m && m[1].length >= 4) {
        const { ord } = forfarNavn(vei.slice(0, m[1].length - 1).map((s) => s.steg));
        const sosken = soskenOrd(vei[m[1].length].id);
        const resten = vei.slice(m[1].length + 1).map((s) => stegOrd(slekt, s));
        const ledd = [eieform(ord), ...[sosken, ...resten].map((o, i, a) => (i < a.length - 1 ? eieform(o) : o))];
        return { tekst: stor(ledd.join(' ')), type: side };
      }
      return { ...kjede(slekt, vei), type: sig.includes('p') ? 'inngiftet' : (side || 'slektning') };
    }
  }
  if (tidligere && svar.type === 'inngiftet' && !/^(Tidligere|Eks)/.test(svar.tekst)) {
    svar.tekst = 'Tidligere ' + svar.tekst[0].toLowerCase() + svar.tekst.slice(1);
  }
  return svar;
}

// ---------------- Aneavfall: samme forfar gjennom flere linjer ----------------

/** «søsken», «søskenbarn», «tremenninger» … etter hvor mange generasjoner opp den felles forfaren er */
export const MENNINGER = ['', 'søsken', 'søskenbarn', 'tremenninger', 'firmenninger', 'femmenninger', 'seksmenninger', 'sjumenninger'];
const MENNING = ['', 'søsken', 'søskenbarn', 'tremenning', 'firmenning', 'femmenning', 'seksmenning', 'sjumenning'];

/** Forfedrene til `id` (og `id` selv) langs foreldrene i treet */
function alleAner(slekt, id) {
  const aner = new Set([id]);
  const ko = [id];
  while (ko.length) {
    for (const f of slekt.foreldre(ko.pop())) {
      if (!aner.has(f)) {
        aner.add(f);
        ko.push(f);
      }
    }
  }
  return aner;
}

/**
 * Hvor mange linjer hver forfar har ned til `fra` i treet. Var foreldre (eller forfedre)
 * i slekt med hverandre, har de felles forfedrene mer enn én linje (aneavfall).
 */
export function antallLinjer(slekt, fra) {
  const aner = alleAner(slekt, fra);
  const inn = new Map([...aner].map((id) => [id, 0]));
  for (const id of aner) for (const f of slekt.foreldre(id)) inn.set(f, inn.get(f) + 1);
  const antall = new Map([[fra, 1]]);
  const klar = [fra];
  while (klar.length) {
    const id = klar.pop();
    for (const f of slekt.foreldre(id)) {
      antall.set(f, (antall.get(f) || 0) + antall.get(id));
      inn.set(f, inn.get(f) - 1);
      if (!inn.get(f)) klar.push(f);
    }
  }
  return antall;
}

/** Alle som står i en linje mellom `fra` og forfaren `til` (begge med) */
export function aneVei(slekt, fra, til) {
  const svar = new Map([[til, true]]);
  const naar = (id) => {
    if (!svar.has(id)) {
      svar.set(id, false);
      svar.set(id, slekt.foreldre(id).map(naar).some(Boolean));
    }
    return svar.get(id);
  };
  naar(fra);
  return new Set([...svar].filter(([, ja]) => ja).map(([id]) => id));
}

// Generasjoner opp til hver forfar (den korteste veien), langs biologiske og adoptive foreldre
function aneAvstand(slekt, id) {
  const avstand = new Map([[id, 0]]);
  let ko = [id];
  for (let n = 1; ko.length && n < 40; n++) {
    const neste = [];
    for (const x of ko) {
      for (const k of slekt.foreldreKanter(x)) {
        if (!vanligKant({ kant: k }) || avstand.has(k.fra)) continue;
        avstand.set(k.fra, n);
        neste.push(k.fra);
      }
    }
    ko = neste;
  }
  return avstand;
}

/**
 * Hvordan to personer er i slekt gjennom felles forfedre (ikke gjennom partnere), eller null:
 * { flertall: 'tremenninger', entall: 'tremenning', forfar, opp: [3, 3] }
 */
export function blodsband(slekt, a, b) {
  if (a === b || !slekt.byId.has(a) || !slekt.byId.has(b)) return null;
  const da = aneAvstand(slekt, a);
  const db = aneAvstand(slekt, b);
  if (da.has(b) || db.has(a)) return null;
  let best = null;
  for (const [id, x] of da) {
    const y = db.get(id);
    if (y === undefined || x === 0 || y === 0) continue;
    if (!best || x + y < best.opp[0] + best.opp[1]) best = { forfar: id, opp: [x, y] };
  }
  if (!best) return null;
  const [x, y] = best.opp;
  const lik = x === y && MENNINGER[x];
  const entall = x === 1 && y === 1 ? kjonnOrd(slekt.byId.get(b), 'bror', 'søster', 'søsken') : lik ? MENNING[x] : 'slektning';
  return { ...best, flertall: lik ? MENNINGER[x] : 'i slekt', entall };
}

/** Linjene fra `fra` opp til forfaren `til`, som lister med id-er (nederst først), høyst `maks` */
export function aneLinjer(slekt, fra, til, maks = 6) {
  const linjer = [];
  const nede = aneVei(slekt, fra, til);
  const gaa = (id, sti) => {
    if (linjer.length >= maks) return;
    if (id === til) linjer.push(sti);
    else for (const f of slekt.foreldre(id)) if (nede.has(f)) gaa(f, [...sti, f]);
  };
  if (nede.has(fra)) gaa(fra, [fra]);
  return linjer;
}

/** «farfars fars mor» for en linje fra `aneLinjer` */
export function linjeNavn(slekt, linje) {
  const steg = linje.slice(1).map((id) => {
    const p = slekt.byId.get(id);
    return p.kjonn === 'm' ? 'f' : p.kjonn === 'k' ? 'm' : 'x';
  });
  const { ord, detalj } = forfarNavn(steg);
  return detalj || ord;
}

/**
 * Når `til` er en forfar til `fra` gjennom flere linjer: linjene, og paret der linjene møtes
 * (foreldrene som var i slekt med hverandre) med slektskapet deres. Ellers null.
 */
export function aneavfall(slekt, fra, til) {
  const linjer = aneLinjer(slekt, fra, til);
  if (linjer.length < 2) return null;
  const vei = aneVei(slekt, fra, til);
  // Der linjene deler seg: den nærmeste som har begge foreldrene sine i linjene
  let par = null;
  let ko = [fra];
  const sett = new Set(ko);
  while (ko.length && !par) {
    const neste = [];
    for (const id of ko) {
      const fs = slekt.foreldre(id).filter((f) => vei.has(f));
      if (fs.length === 2) {
        par = fs;
        break;
      }
      for (const f of fs) {
        if (sett.has(f)) continue;
        sett.add(f);
        neste.push(f);
      }
    }
    ko = neste;
  }
  return {
    linjer,
    antall: antallLinjer(slekt, fra).get(til) || linjer.length,
    par,
    band: par ? blodsband(slekt, par[0], par[1]) : null
  };
}

const ANTALL = ['', 'én', 'to', 'tre', 'fire', 'fem', 'seks'];

/**
 * Forklaring på en felles ane, sett fra `fra`: «Med i to linjer: farfars fars far og
 * farmors far. Kari Hansen og Ola Hansen var søskenbarn.» Tom tekst når det bare er én linje.
 */
export function aneavfallTekst(slekt, fra, til) {
  const av = aneavfall(slekt, fra, til);
  if (!av) return '';
  const navn = av.linjer.slice(0, 3).map((l) => linjeNavn(slekt, l));
  if (av.antall > navn.length) navn.push('flere');
  const liste = navn.length > 1 ? `${navn.slice(0, -1).join(', ')} og ${navn[navn.length - 1]}` : navn[0];
  let tekst = `Med i ${ANTALL[av.antall] || av.antall} linjer: ${liste}.`;
  if (av.par && av.band) {
    const [a, b] = av.par.map((id) => slekt.byId.get(id));
    const verb = erDod(a) || erDod(b) ? 'var' : 'er';
    const band = av.band.flertall === 'i slekt' ? 'i slekt med hverandre' : av.band.flertall;
    tekst += ` ${a.navn} og ${b.navn} ${verb} ${band}.`;
  }
  return tekst;
}

/** Farger for hver type slektskap */
export const FARGER = {
  rot: '#c8961c',
  far: '#2f6690',
  mor: '#b4533b',
  sosken: '#4f8a3c',
  partner: '#c0577a',
  etterkommer: '#7b5ea7',
  inngiftet: '#8a7f6c',
  slektning: '#8a7f6c',
  ukjent: '#a39d92'
};

export const TYPENAVN = {
  rot: 'Meg', far: 'Farsiden', mor: 'Morsiden', sosken: 'Søsken',
  partner: 'Partner', etterkommer: 'Etterkommere', inngiftet: 'Inngiftet', ukjent: 'Ikke koblet'
};
