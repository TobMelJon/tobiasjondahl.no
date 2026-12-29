// Slektstreet: karakterkort koblet med ryddige vinkellinjer, med flytting og zoom.
import { h, initialer } from './hjelp.js';
import { relasjon, antallLinjer, aneVei, FARGER } from './relasjoner.js';
import { aarKort, erDod, livUkjent } from './person.js';
import { sorteringsverdi } from './dato.js';

export const KORT_B = 164;
export const KORT_H = 204;
const LESBAR_K = 0.75; // minste zoom på telefon når noen settes i midten
const SLOT = 192;
const GEN_H = 292;
const FAMILIE_LUFT = 40;
const MIN_K = 0.12;
const MAKS_K = 2.5;
const MANGE = 300; // så mange kort at linjene og kortene får hvert sitt lag (se .verden.mange)
const NS = 'http://www.w3.org/2000/svg';
const NAAL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';

// Linjefarger for foreldrepar på samme rad (null: den vanlige linjefargen). Dempet, og ikke gull, som brukes til markering.
const LINJEFARGER = [null, '#6d9bb0', '#c2866b', '#86a266', '#a28bbd', '#5fa596', '#c4889e'];

// «Bare aner»: hver av de fire besteforeldrene (eller de fire nærmeste) har sin egen kolonne og farge
const GRENFARGER = ['#2f6690', '#5b8c2a', '#b4533b', '#7b5ea7'];
// Så mange ledd opp får hver gren alltid sin egen plass. Lenger opp får den det når det koster lite bredde.
const EGEN_PLASS = 5;
const GREN_LUFT = [2.5, 1.5, 0.6];

const snitt = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

function plasserKort(kort, n) {
  kort.style.left = `${n.x - KORT_B / 2}px`;
  kort.style.top = `${n.y - KORT_H / 2}px`;
}

// ---------------- Hvem vises ----------------

/**
 * Partnerne som hører med når `id` står i midten: de man har barn med og de man er sammen med nå.
 * Foreldrene deres (barnas andre besteforeldre) vises også.
 */
export function naerePartnere(slekt, id) {
  const naa = slekt.partnere(id).filter((q) => !(slekt.partnerKant(id, q) || {}).avsluttet);
  return [...new Set([...slekt.medforeldre(id), ...naa])];
}

/**
 * Hvem som vises rundt `rotId`: foreldre, besteforeldre, søsken, partner og barn,
 * partnerens foreldre, pluss det som er hentet inn med pluss-knappene (`utvid.opp` og `utvid.ned`).
 * `utvid.skjul` er partnere der foreldrene er skjult med «−».
 * `linje` er rot-personen, forfedrene hennes og partnerens foreldre (de eneste som kan få «+» over seg).
 */
export function synligeIder(slekt, rotId, utvid = {}) {
  const opp = utvid.opp || new Set();
  const ned = utvid.ned || new Set();
  const skjul = utvid.skjul || new Set();
  const synlig = new Set();
  const linje = new Set();
  if (!slekt.byId.has(rotId)) return { synlig, linje };
  const leggTilLinje = (id) => { synlig.add(id); linje.add(id); };

  leggTilLinje(rotId);
  for (const f of slekt.foreldre(rotId)) {
    leggTilLinje(f);
    for (const ff of slekt.foreldre(f)) leggTilLinje(ff);
  }
  for (const q of naerePartnere(slekt, rotId)) if (!skjul.has(q)) for (const f of slekt.foreldre(q)) leggTilLinje(f);
  for (const s of slekt.sosken(rotId)) synlig.add(s);
  for (const b of slekt.barn(rotId)) synlig.add(b);

  // Utvidelser kan bygge på hverandre (+ over mormor, så + under oldemor)
  for (let endret = true; endret;) {
    endret = false;
    for (const id of opp) {
      if (!linje.has(id)) continue;
      for (const f of slekt.foreldre(id)) if (!linje.has(f)) { leggTilLinje(f); endret = true; }
    }
    for (const id of ned) {
      if (!synlig.has(id)) continue;
      for (const b of slekt.barn(id)) if (!synlig.has(b)) { synlig.add(b); endret = true; }
    }
  }

  // Partnere står ved siden av sine, og barn får med seg begge foreldrene
  for (const id of [...synlig]) {
    if (linje.has(id) && id !== rotId) continue;
    for (const q of slekt.partnere(id)) synlig.add(q);
    const foreldre = slekt.foreldre(id);
    if (!linje.has(id) && foreldre.some((f) => synlig.has(f))) foreldre.forEach((f) => synlig.add(f));
  }
  return { synlig, linje };
}

/** Biologisk eller adoptert (ikke ste- eller fosterforelder): regnes som slekt */
function ekteKant(slekt, f, b) {
  const k = slekt.kant(f, b);
  return !k || k.variant === 'biologisk' || k.variant === 'adoptiv';
}

/**
 * Forfedrene til `rotId` med generasjonen deres (rot-personen er 0, foreldrene 1 …).
 * `opp` er hvor mange generasjoner opp (null: alle). `via` er en av foreldrene til `rotId`:
 * da er bare den siden med (farssiden eller morssiden).
 */
export function forfedre(slekt, rotId, { opp = null, via = null } = {}) {
  const gen = new Map();
  if (!slekt.byId.has(rotId)) return gen;
  gen.set(rotId, 0);
  const ko = [rotId];
  for (let i = 0; i < ko.length; i++) {
    const x = ko[i];
    const g = gen.get(x);
    if (opp != null && g >= opp) continue;
    for (const f of slekt.foreldre(x)) {
      if (x === rotId && via && f !== via) continue;
      if (gen.has(f) || !ekteKant(slekt, f, x)) continue;
      gen.set(f, g + 1);
      ko.push(f);
    }
  }
  return gen;
}

/** Hvor mange generasjoner opp treet går fra `rotId` (på én side hvis `via` er gitt) */
export function antallGenerasjonerOpp(slekt, rotId, via = null) {
  return Math.max(0, ...forfedre(slekt, rotId, { via }).values());
}

/**
 * Bare aner: foreldre, besteforeldre og videre opp, uten søsken, partnere og barn.
 * `opp` og `via` som i `forfedre`.
 */
export function aner(slekt, rotId, valg = {}) {
  const linje = new Set(forfedre(slekt, rotId, valg).keys());
  return { synlig: new Set(linje), linje };
}

/**
 * Hele slekta: alle i blodslekt med `rotId`, det vil si forfedrene og alle etterkommerne deres.
 * Inngiftede (partnere, svigerfamilie, steforeldre) er ikke med. Adopterte regnes med.
 * Med `opp` er bare forfedre så langt opp med (3: oldeforeldrene, så tremenninger er de fjerneste),
 * og med `via` bare den ene siden.
 */
export function blodslekt(slekt, rotId, valg = {}) {
  const linje = new Set(forfedre(slekt, rotId, valg).keys());
  const synlig = new Set(linje);
  const ned = [...linje];
  while (ned.length) {
    const x = ned.pop();
    for (const b of slekt.barn(x)) {
      if (ekteKant(slekt, x, b) && !synlig.has(b)) {
        synlig.add(b);
        ned.push(b);
      }
    }
  }
  return { synlig, linje };
}

/** Alle som henger sammen med `id` gjennom foreldre, barn og partnere (alle slags koblinger) */
export function sammenhengende(slekt, id) {
  const sett = new Set();
  if (!slekt.byId.has(id)) return sett;
  const ko = [id];
  sett.add(id);
  while (ko.length) {
    const x = ko.pop();
    const naboer = [
      ...slekt.foreldreKanter(x).map((k) => k.fra),
      ...slekt.barneKanter(x).map((k) => k.til),
      ...slekt.partnerKanter(x).map((k) => (k.fra === x ? k.til : k.fra))
    ];
    for (const n of naboer) {
      if (sett.has(n)) continue;
      sett.add(n);
      ko.push(n);
    }
  }
  return sett;
}

/**
 * Alle i treet: blodslekta, de som har giftet seg inn og familiene deres, og de som ikke er
 * koblet til `rotId` ennå. `koblet` er de som henger sammen med `rotId`.
 */
export function alleITreet(slekt, rotId) {
  return {
    synlig: new Set(slekt.byId.keys()),
    linje: new Set(forfedre(slekt, rotId).keys()),
    koblet: sammenhengende(slekt, rotId)
  };
}

/** Etternavnet en side av slekta går under: fødenavnet, farens etternavn eller eget etternavn */
export function slektsnavn(slekt, id) {
  const p = slekt.byId.get(id);
  if (!p || p.ukjent) return null;
  const rydd = (t) => String(t || '').trim();
  if (rydd(p.fodenavn)) return rydd(p.fodenavn);
  const far = slekt.foreldre(id).map((f) => slekt.byId.get(f)).find((f) => f && !f.ukjent && f.kjonn === 'm' && rydd(f.etternavn));
  if (far) return rydd(far.etternavn);
  return rydd(p.etternavn) || null;
}

/**
 * Sidene av slekta som kan velges for `rotId`: farssiden og morssiden, og de samme for
 * nåværende partnere. [{ rot, via, navn, side }], for eksempel
 * { rot: 'meg', via: 'mor', navn: 'Hansen', side: 'Morssiden' }.
 */
export function slektssider(slekt, rotId) {
  const ut = [];
  const leggTil = (rot, eier) => {
    const foreldre = slekt.foreldre(rot).filter((f) => {
      const p = slekt.byId.get(f);
      return p && !p.ukjent && ekteKant(slekt, f, rot);
    });
    if (foreldre.length < 2) return;
    for (const f of foreldre) {
      const p = slekt.byId.get(f);
      const hva = p.kjonn === 'm' ? 'farsside' : p.kjonn === 'k' ? 'morsside' : `${genitiv(p)} side`;
      const side = eier ? `${genitiv(eier)} ${hva}` : hva === 'farsside' ? 'Farssiden' : hva === 'morsside' ? 'Morssiden' : hva;
      ut.push({ rot, via: f, navn: slektsnavn(slekt, f) || p.kortnavn, side });
    }
  };
  leggTil(rotId, null);
  const naa = slekt.partnere(rotId).filter((q) => !(slekt.partnerKant(rotId, q) || {}).avsluttet);
  for (const q of naa) {
    const p = slekt.byId.get(q);
    if (p && !p.ukjent) leggTil(q, p);
  }
  return ut;
}

// ---------------- Plassering ----------------

/** En bit av treet: personer med x-plass og generasjon, og ytterkantene per rad */
class Bit {
  constructor() {
    this.noder = new Map();
    this.kontur = new Map();
  }

  sett(id, x, gen) {
    this.noder.set(id, { id, x, gen });
    const k = this.kontur.get(gen);
    if (!k) this.kontur.set(gen, [x, x]);
    else {
      k[0] = Math.min(k[0], x);
      k[1] = Math.max(k[1], x);
    }
    return this;
  }

  flytt(dx) {
    if (!dx || !Number.isFinite(dx)) return this;
    for (const n of this.noder.values()) n.x += dx;
    for (const k of this.kontur.values()) {
      k[0] += dx;
      k[1] += dx;
    }
    return this;
  }

  slaSammen(annen) {
    for (const n of annen.noder.values()) this.sett(n.id, n.x, n.gen);
    return this;
  }

  x(id) {
    return this.noder.get(id).x;
  }
}

/** Hvor langt `hoyre` må flyttes for å ligge til høyre for `venstre` uten å kollidere */
function avstand(venstre, hoyre, tettRad = null) {
  let dx = -Infinity;
  for (const [gen, [, maks]] of venstre.kontur) {
    const k = hoyre.kontur.get(gen);
    if (k) dx = Math.max(dx, maks + (gen === tettRad ? SLOT : SLOT + FAMILIE_LUFT) - k[0]);
  }
  return dx;
}

/** Hele bredden til en bit, i alle radene: [lengst til venstre, lengst til høyre] */
function ytterkanter(bit) {
  const k = [...bit.kontur.values()];
  return [Math.min(...k.map((r) => r[0])), Math.max(...k.map((r) => r[1]))];
}

/** Legger bitene tett inntil hverandre fra venstre mot høyre */
function pakk(biter, tettRad) {
  const sum = new Bit();
  for (const b of biter) {
    if (sum.noder.size) {
      let dx = avstand(sum, b, tettRad);
      if (dx === -Infinity) {
        const maks = Math.max(...[...sum.kontur.values()].map((k) => k[1]));
        const min = Math.min(...[...b.kontur.values()].map((k) => k[0]));
        dx = maks + SLOT + FAMILIE_LUFT - min;
      }
      b.flytt(dx);
    }
    sum.slaSammen(b);
  }
  return sum;
}

/**
 * Plasserer de synlige personene. Personen i midten står med søsknene sine i
 * fødselsrekkefølge (eldst til venstre), foreldrene over og etterkommerne under.
 * Farssiden legges til venstre og morssiden til høyre, med søsknene til hver forfar på yttersiden.
 * I et par står mannen alltid til venstre og kvinnen til høyre, uansett hvem som er i midten.
 * Vises foreldrene til partneren til den i midten, står søsknene på motsatt side av paret.
 * Med `egenPlass` («Bare aner») får farens og morens slekt hver sin kolonne hele veien opp, og barnet
 * står under skillet mellom dem. Ellers pakkes de tett, og da kan en gren ligge inn over den andre.
 * `forrige` er plassene fra forrige tegning: søsken med lik eller ukjent alder beholder
 * rekkefølgen de hadde, så ingen bytter plass bare fordi noen andre settes i midten.
 */
export function beregnOppsett(slekt, rotId, synlig, forrige = null, { innGiftet = false, egenPlass = false } = {}) {
  const pos = new Map();
  if (!slekt.byId.has(rotId) || !synlig.has(rotId)) return pos;
  const vis = (id) => synlig.has(id);
  const brukt = new Set();
  const alder = (a, b) => sammenlignAlder(slekt, a, b);
  // -1: a står til venstre for b (mann til venstre, kvinne til høyre), 1: til høyre, 0: ingen regel
  const kjonn = (id) => slekt.byId.get(id).kjonn;
  const sideAv = (a, b) => {
    const [ka, kb] = [kjonn(a), kjonn(b)];
    if (ka === kb) return 0;
    if (ka === 'm' || kb === 'k') return -1;
    if (kb === 'm' || ka === 'k') return 1;
    return 0;
  };
  // Eldst først. Er alderen lik eller ukjent, står de som sist (når begge var med i forrige tegning).
  const somSist = (a, b) => (forrige && forrige.has(a) && forrige.has(b) ? forrige.get(a).x - forrige.get(b).x : 0);
  const etterAlder = (a, b) => alder(a, b) || somSist(a, b);
  const synligeForeldre = (id) => slekt.foreldre(id).filter(vis);
  const synligeBarn = (id) => slekt.barn(id).filter(vis);
  // Partnere og andre som har barn med personen, den man var sammen med først, først
  const partnereAv = (id) => {
    const ut = new Set(slekt.partnere(id).filter(vis));
    for (const b of synligeBarn(id)) for (const f of synligeForeldre(b)) if (f !== id) ut.add(f);
    return [...ut].sort((a, b) => slekt.partnerStart(id, a) - slekt.partnerStart(id, b));
  };
  // Forfedrene til den i midten (og til partnerne). Er foreldre i slekt med hverandre (aneavfall),
  // er en forfar også søsken av en annen forfar. Hen skal likevel stå i sin egen linje, over
  // sine egne etterkommere, og ikke dras inn i søskenflokken til den andre.
  // Går en forfar igjen i ulike ledd, gjelder det eldste leddet (`ledd`), så hen alltid står over barna sine.
  const aneSett = new Set();
  const ledd = new Map();
  const samleAner = (id, gen = 0, vei = new Set([id])) => {
    for (const f of synligeForeldre(id)) {
      if (vei.has(f) || (ledd.has(f) && ledd.get(f) > gen)) continue;
      aneSett.add(f);
      ledd.set(f, gen + 1);
      samleAner(f, gen + 1, new Set(vei).add(f));
    }
  };
  samleAner(rotId);
  for (const q of partnereAv(rotId)) samleAner(q);

  // En person med partner(e) og alle synlige etterkommere.
  // Med flere partnere står den første til venstre og de neste til høyre,
  // og barna står under foreldreparet sitt.
  function ned(id, partnerVenstre, gen) {
    brukt.add(id);
    const partnere = partnereAv(id).filter((q) => !brukt.has(q) && !aneSett.has(q));
    partnere.forEach((q) => brukt.add(q));
    let enhet;
    if (partnere.length >= 2) enhet = [partnere[0], id, ...partnere.slice(1)];
    else if (partnere.length === 1) {
      // Mann til venstre og kvinne til høyre. Ellers samme rekkefølge som sist, og ellers partneren på yttersiden.
      const q = partnere[0];
      let side = sideAv(id, q);
      if (!side && forrige && forrige.has(id) && forrige.has(q)) side = forrige.get(id).x < forrige.get(q).x ? -1 : 1;
      if (!side) side = partnerVenstre ? 1 : -1;
      enhet = side < 0 ? [id, partnere[0]] : [partnere[0], id];
    } else enhet = [id];
    // Partnerens andre partnere (med barn som vises) står ytterst på samme side
    const ytre = (q) => partnereAv(q).filter((x) => !brukt.has(x) && !enhet.includes(x));
    if (enhet[0] !== id) {
      const v = ytre(enhet[0]);
      v.forEach((x) => brukt.add(x));
      enhet = [...v.reverse(), ...enhet];
    }
    if (enhet[enhet.length - 1] !== id) {
      const hy = ytre(enhet[enhet.length - 1]);
      hy.forEach((x) => brukt.add(x));
      enhet = [...enhet, ...hy];
    }
    const plass = (b) => {
      const ix = synligeForeldre(b).map((f) => enhet.indexOf(f)).filter((i) => i >= 0);
      return ix.length ? snitt(ix) : enhet.indexOf(id);
    };
    const barn = [...new Set(enhet.flatMap(synligeBarn))].filter((b) => !brukt.has(b))
      .sort((a, b) => plass(a) - plass(b) || etterAlder(a, b));
    const bit = new Bit();
    let midt = 0;
    const barneBiter = [];
    barn.forEach((b, i) => {
      if (!brukt.has(b)) barneBiter.push([b, ned(b, i === 0 && barn.length > 1, gen - 1)]);
    });
    if (barneBiter.length) {
      bit.slaSammen(pakk(barneBiter.map(([, b]) => b), gen - 1));
      const xs = barneBiter.map(([b]) => bit.x(b));
      midt = (Math.min(...xs) + Math.max(...xs)) / 2;
    }
    const i0 = enhet.indexOf(id);
    const forskyv = (enhet.length - 1) / 2;
    // Hold personen selv over midten av barna når hen har partnere på begge sider
    const sentrum = partnere.length >= 2 ? i0 : forskyv;
    enhet.forEach((q, i) => bit.sett(q, midt + (i - sentrum) * SLOT, gen));
    return bit;
  }

  // Søskenflokken til `id`: venstre forelders barn med andre ytterst til venstre,
  // felles barn i midten og høyre forelders barn med andre ytterst til høyre.
  function soskenRekke(id, modus, gen = 0) {
    // Forfedre som også står i et eldre ledd, venter til turen kommer dit
    const foreldre = synligeForeldre(id).filter((f) => !brukt.has(f) && !(ledd.get(f) > gen + 1));
    let L = null;
    let R = null;
    if (foreldre.length === 2) [L, R] = foreldre;
    else if (foreldre.length === 1) {
      if (slekt.forelderSide(id, foreldre[0]) === 'h') R = foreldre[0];
      else L = foreldre[0];
    }
    const flokk = [...new Set([...foreldre.flatMap(synligeBarn), id])].filter((s) => s === id || (!brukt.has(s) && !aneSett.has(s)));
    const har = (s, f) => !!f && synligeForeldre(s).includes(f);
    const gruppe = (s) => (har(s, L) && har(s, R) ? 'b' : har(s, L) ? 'l' : har(s, R) ? 'r' : 'b');
    const del = (g) => flokk.filter((s) => gruppe(s) === g).sort(etterAlder);
    const [gl, gb, gr] = [del('l'), del('b'), del('r')];
    const alle = [...gl, ...gb, ...gr];
    let rekke;
    if (modus === 'v') rekke = [...alle.filter((s) => s !== id), id];
    else if (modus === 'h') rekke = [id, ...alle.filter((s) => s !== id)];
    else rekke = alle;
    return { foreldre, L, R, rekke, gl, gb, gr };
  }

  // Legger søsken og foreldre (med deres slekt igjen) rundt `id`, som allerede står i `indre`.
  // modus: 'midt' (søsken i aldersrekkefølge), 'v' (søsken til venstre) eller 'h' (til høyre).
  function opp(id, indre, modus, gen) {
    const { foreldre, L, R, rekke, gl, gb, gr } = soskenRekke(id, modus, gen);
    foreldre.forEach((f) => brukt.add(f));
    // Andre som har barn med en av foreldrene (fars tidligere samboer o.l.)
    const andre = (P, liste) => [...new Set(liste.flatMap((s) => synligeForeldre(s))
      .filter((q) => q !== P && q !== L && q !== R && !brukt.has(q) && !(ledd.get(q) > gen + 1)))];
    const exL = L ? andre(L, gl) : [];
    exL.forEach((q) => brukt.add(q));
    const exR = R ? andre(R, gr) : [];
    exR.forEach((q) => brukt.add(q));

    const i0 = rekke.indexOf(id);
    const biter = rekke.map((s, i) => (s === id ? indre : ned(s, i < i0, gen)));
    const gruppe = pakk(biter, gen);
    if (!foreldre.length) return gruppe;

    const kjerne = gb.length && L && R ? gb : rekke;
    const xs = kjerne.map((s) => gruppe.x(s));
    const midt = (Math.min(...xs) + Math.max(...xs)) / 2;
    const forelderBit = (P, ex, side) => {
      const bit = new Bit();
      const enhet = side === 'v' ? [...ex, P] : [P, ...ex];
      enhet.forEach((q, i) => {
        brukt.add(q);
        bit.sett(q, i * SLOT, gen + 1);
      });
      return bit;
    };

    if (L && R) {
      const venstre = opp(L, forelderBit(L, exL, 'v'), 'v', gen + 1);
      const hoyre = opp(R, forelderBit(R, exR, 'h'), 'h', gen + 1);
      const tett = avstand(venstre, hoyre, gen + 1);
      let m = null;
      if (egenPlass) {
        const [, kantV] = ytterkanter(venstre);
        const [kantH] = ytterkanter(hoyre);
        const luft = venstre.noder.size + hoyre.noder.size > 2 ? FAMILIE_LUFT + (GREN_LUFT[gen] || 0) * SLOT : 0;
        const dx = kantV + SLOT + luft - kantH;
        if (gen < EGEN_PLASS || dx - tett <= 4 * SLOT) {
          hoyre.flytt(dx);
          m = (kantV + kantH + dx) / 2;
        }
      }
      if (m === null) {
        hoyre.flytt(tett);
        m = (venstre.x(L) + hoyre.x(R)) / 2;
      }
      venstre.flytt(midt - m);
      hoyre.flytt(midt - m);
      // Gi plass til søskenflokken ved å spre foreldrene likt til hver side
      const spre = Math.max(0, avstand(venstre, gruppe), avstand(gruppe, hoyre));
      venstre.flytt(-spre);
      hoyre.flytt(spre);
      return gruppe.slaSammen(venstre).slaSammen(hoyre);
    }

    const f = L || R;
    const side = modus === 'midt' ? (L ? 'v' : 'h') : modus;
    const over = opp(f, forelderBit(f, L ? exL : exR, L ? 'v' : 'h'), side, gen + 1);
    over.flytt(midt - over.x(f));
    if (side === 'v') over.flytt(-Math.max(0, avstand(over, gruppe)));
    else over.flytt(Math.max(0, avstand(gruppe, over)));
    return gruppe.slaSammen(over);
  }

  // Personen i midten står der hen hører hjemme i søskenflokken (eldst til venstre),
  // og partneren ved siden av: mannen til venstre, kvinnen til høyre.
  // Har partneren foreldre i treet, står søsknene i stedet på motsatt side av paret.
  // Da får begge foreldreparene hver sin side, og linjene ned til paret krysser ikke hverandre.
  const { rekke } = soskenRekke(rotId, 'midt');
  const rotPartnere = partnereAv(rotId);
  const partnerVenstre = rekke.length > 1 && rekke[0] === rotId;
  const indre = ned(rotId, partnerVenstre, 0);
  const egneForeldre = synligeForeldre(rotId);
  const harSvigerforeldre = (q) => indre.noder.has(q)
    && synligeForeldre(q).some((f) => !brukt.has(f) && !egneForeldre.includes(f));
  const medForeldre = rotPartnere.filter(harSvigerforeldre);
  const tilVenstre = medForeldre.some((q) => indre.x(q) < indre.x(rotId));
  const tilHoyre = medForeldre.some((q) => indre.x(q) > indre.x(rotId));
  const soskenSide = tilHoyre && !tilVenstre ? 'v' : tilVenstre && !tilHoyre ? 'h' : 'midt';
  const alt = opp(rotId, indre, soskenSide, 0);

  // Partnerens foreldre (barnas andre besteforeldre) over partneren, på partnerens side
  for (const q of rotPartnere) {
    if (!alt.noder.has(q) || !synligeForeldre(q).some((f) => !brukt.has(f))) continue;
    const side = alt.x(q) < alt.x(rotId) ? 'v' : 'h';
    const over = opp(q, new Bit().sett(q, 0, 0), side, 0);
    over.flytt(alt.x(q) - over.x(q));
    const uten = new Bit();
    for (const n of over.noder.values()) if (n.id !== q) uten.sett(n.id, n.x, n.gen);
    if (side === 'v') uten.flytt(-Math.max(0, avstand(uten, alt, 0)));
    else uten.flytt(Math.max(0, avstand(alt, uten, 0)));
    alt.slaSammen(uten);
  }

  // «Alle»: familien til andre som har giftet seg inn (en fetters kone med foreldre og søsken)
  // settes inn som en egen bit på samme side som den inngiftede står, utenfor det som er plassert.
  // De nærmeste midten tas først, så familiene ligger i samme rekkefølge som de inngiftede.
  const provd = new Set();
  const leggInnFamilier = () => {
    let endret = false;
    const harFamilie = (n) => !provd.has(n.id) && synligeForeldre(n.id).some((f) => !brukt.has(f) && !alt.noder.has(f));
    for (;;) {
      const x0 = alt.x(rotId);
      const q = [...alt.noder.values()].filter(harFamilie).sort((a, b) => Math.abs(a.x - x0) - Math.abs(b.x - x0))[0];
      if (!q) return endret;
      provd.add(q.id);
      const side = q.x < x0 ? 'v' : 'h';
      const over = opp(q.id, new Bit().sett(q.id, 0, q.gen), side, q.gen);
      over.flytt(q.x - over.x(q.id));
      const uten = new Bit();
      for (const n of over.noder.values()) if (n.id !== q.id) uten.sett(n.id, n.x, n.gen);
      if (!uten.noder.size) continue;
      if (side === 'v') uten.flytt(-Math.max(0, avstand(uten, alt)));
      else uten.flytt(Math.max(0, avstand(alt, uten)));
      alt.slaSammen(uten);
      endret = true;
    }
  };

  // Reserve: synlige personer som ikke fant plass, ytterst i raden til en forelder, et barn eller en partner
  const reserve = () => {
    let endret = false;
    for (const id of synlig) {
      if (alt.noder.has(id)) continue;
      let gen = null;
      for (const f of slekt.foreldre(id)) if (alt.noder.has(f)) gen = alt.noder.get(f).gen - 1;
      for (const b of slekt.barn(id)) if (gen === null && alt.noder.has(b)) gen = alt.noder.get(b).gen + 1;
      for (const q of slekt.partnere(id)) if (gen === null && alt.noder.has(q)) gen = alt.noder.get(q).gen;
      if (gen === null) continue;
      const k = alt.kontur.get(gen);
      alt.sett(id, k ? k[1] + SLOT + FAMILIE_LUFT : 0, gen);
      brukt.add(id);
      endret = true;
    }
    return endret;
  };
  if (innGiftet) for (let runde = 0; runde < synlig.size && (leggInnFamilier() | reserve()); runde++);
  else for (let runde = 0; runde < 4 && reserve(); runde++);

  // Aneavfall: et forfarpar med barn i to (eller flere) linjer flyttes mot midten mellom barna,
  // så langt det er plass i radene, sammen med alle forfedrene sine. Bare når alle barna deres
  // som vises, er forfedre, så søsken som står under paret ikke blir hengende igjen.
  // Med `egenPlass` blir de stående i den ene grenen, og linja til den andre viser at de går igjen.
  const ferdig = new Set();
  for (const id of egenPlass ? [] : aneSett) {
    if (ferdig.has(id) || !alt.noder.has(id)) continue;
    const barn = synligeBarn(id).filter((b) => alt.noder.has(b));
    if (barn.length < 2 || !barn.every((b) => aneSett.has(b))) continue;
    const par = [...new Set(barn.flatMap(synligeForeldre))].filter((f) => alt.noder.has(f));
    par.forEach((f) => ferdig.add(f));
    const blokk = new Set();
    const leggTil = (x) => {
      if (blokk.has(x) || !alt.noder.has(x)) return;
      blokk.add(x);
      synligeForeldre(x).forEach(leggTil);
    };
    par.forEach(leggTil);
    const xs = barn.map((b) => alt.x(b));
    const onsket = (Math.min(...xs) + Math.max(...xs)) / 2 - snitt(par.map((f) => alt.x(f)));
    let dx = onsket;
    // Ikke forbi eller helt inntil andre kort i de samme radene
    for (const n of alt.noder.values()) {
      if (!blokk.has(n.id)) continue;
      for (const m of alt.noder.values()) {
        if (blokk.has(m.id) || m.gen !== n.gen) continue;
        if (dx > 0 && m.x > n.x) dx = Math.min(dx, m.x - n.x - SLOT - FAMILIE_LUFT);
        if (dx < 0 && m.x < n.x) dx = Math.max(dx, m.x - n.x + SLOT + FAMILIE_LUFT);
      }
    }
    if (Math.sign(dx) === Math.sign(onsket) && Math.abs(dx) >= 1) for (const x of blokk) alt.noder.get(x).x += dx;
  }

  const x0 = alt.x(rotId);
  for (const n of alt.noder.values()) pos.set(n.id, { id: n.id, gen: n.gen, x: n.x - x0, y: -n.gen * GEN_H });
  return pos;
}

/**
 * Grenene i «Bare aner»: de fire besteforeldrene, eller de nærmeste forfedrene så lenge de er høyst fire.
 * [{ id, ider, farge, fra, til, topp, bunn }] fra venstre mot høyre. Den som går igjen i flere grener,
 * hører til den hen er plassert i.
 */
export function grenerAv(slekt, rotId, pos) {
  if (!pos.has(rotId)) return [];
  const over = (id) => slekt.foreldre(id).filter((f) => pos.has(f) && pos.get(f).gen === pos.get(id).gen + 1);
  let start = [rotId];
  for (;;) {
    const neste = [...new Set(start.flatMap((id) => (over(id).length ? over(id) : [id])))];
    if (neste.length > GRENFARGER.length || neste.every((id) => start.includes(id))) break;
    start = neste;
  }
  if (start.length < 2) return [];
  const med = new Map();
  start.forEach((s, i) => {
    const ko = [s];
    for (const x of ko) {
      if (!med.has(x)) med.set(x, new Set());
      if (med.get(x).has(i)) continue;
      med.get(x).add(i);
      ko.push(...slekt.foreldre(x).filter((f) => pos.has(f)));
    }
  });
  const grener = start.map((id) => ({ id, ider: new Set() }));
  const felles = [];
  for (const [id, i] of med) {
    if (i.size === 1) grener[[...i][0]].ider.add(id);
    else felles.push(id);
  }
  const strekk = (g) => {
    const xs = [...g.ider].map((id) => pos.get(id).x);
    g.fra = Math.min(...xs);
    g.til = Math.max(...xs);
  };
  const fulle = grener.filter((g) => g.ider.size);
  fulle.forEach(strekk);
  const unna = (g, x) => Math.max(0, g.fra - x, x - g.til);
  const plassert = felles.map((id) => [id, [...med.get(id)].map((i) => grener[i]).filter((g) => g.ider.size)
    .sort((a, b) => unna(a, pos.get(id).x) - unna(b, pos.get(id).x))[0]]);
  for (const [id, g] of plassert) if (g) g.ider.add(id);
  return fulle.sort((a, b) => a.fra - b.fra).map((g, i) => {
    strekk(g);
    const ys = [...g.ider].map((id) => pos.get(id).y);
    return { ...g, farge: GRENFARGER[i], topp: Math.min(...ys), bunn: Math.max(...ys) };
  });
}

/**
 * «Alle»: treet rundt `rotId` med de inngiftede og familiene deres. De som ikke er koblet til
 * `rotId`, står gruppe for gruppe til høyre for hele treet, med en tom plass imellom. Hver gruppe
 * står rundt den som har flest forfedre i gruppa, omtrent i riktig generasjon etter fødselsåret
 * (30 år per generasjon).
 */
export function alleOppsett(slekt, rotId, synlig, forrige = null) {
  const pos = beregnOppsett(slekt, rotId, synlig, forrige, { innGiftet: true });
  if (!pos.size) return pos;
  const aar = (id) => sorteringsverdi(slekt.byId.get(id).fodt);
  const grense = Math.max(...[...pos.values()].map((n) => n.x)) + 2 * SLOT;
  const utenfor = new Bit();
  const rest = new Set([...synlig].filter((id) => !pos.has(id)));
  while (rest.size) {
    // Én gruppe: de som henger sammen med den første som er igjen
    const forste = rest.values().next().value;
    const gruppe = new Set([forste]);
    const ko = [forste];
    while (ko.length) {
      const x = ko.pop();
      for (const y of [...slekt.foreldre(x), ...slekt.barn(x), ...slekt.partnere(x)]) {
        if (rest.has(y) && !gruppe.has(y)) {
          gruppe.add(y);
          ko.push(y);
        }
      }
    }
    const verdi = (id) => [forfedre(slekt, id).size, aar(id) ?? -Infinity];
    const midt = [...gruppe].sort((a, b) => {
      const [va, vb] = [verdi(a), verdi(b)];
      return vb[0] - va[0] || vb[1] - va[1] || (a < b ? -1 : 1);
    })[0];
    const del = beregnOppsett(slekt, midt, gruppe, forrige, { innGiftet: true });
    const [a0, a1] = [aar(rotId), aar(midt)];
    const dg = a0 != null && a1 != null ? Math.round((a0 - a1) / 30) : 0;
    const bit = new Bit();
    for (const n of del.values()) bit.sett(n.id, n.x, n.gen + dg);
    // Til høyre for hele treet, og for de andre gruppene i de samme radene, med en ledig plass imellom
    bit.flytt(grense - Math.min(...[...bit.noder.values()].map((n) => n.x)));
    const dx = avstand(utenfor, bit);
    if (dx > -Infinity) bit.flytt(Math.max(0, dx + SLOT));
    utenfor.slaSammen(bit);
    for (const n of bit.noder.values()) {
      pos.set(n.id, { id: n.id, gen: n.gen, x: n.x, y: -n.gen * GEN_H });
      rest.delete(n.id);
    }
    rest.delete(midt);
  }
  return pos;
}

function sammenlignAlder(slekt, a, b) {
  const aar = (id) => sorteringsverdi(slekt.byId.get(id).fodt) ?? 9999;
  return aar(a) - aar(b);
}

/** «Nils Olavs», «Tobias'» */
function genitiv(p) {
  const navn = ((p && (p.fornavn || p.kortnavn)) || 'Ukjent').trim();
  return /[sxz]$/i.test(navn) ? `${navn}'` : `${navn}s`;
}

/** Hva den i midten er for meg: «Din far», «Ditt barnebarn», «Din kones stebror» */
export function forMeg(r) {
  if (!r || r.type === 'ukjent') return 'I midten';
  const tekst = r.tekst.replace(/\s*\(.*\)$/, '');
  if (r.fjern) return `I slekt med deg gjennom ${r.fjern.ord}`;
  if (/ ditt$/.test(tekst)) return tekst; // «Far til barnet ditt»
  const hode = tekst.split(/\s+/).pop().toLowerCase();
  return `${/(barn|søsken)$/.test(hode) ? 'Ditt' : 'Din'} ${tekst.charAt(0).toLowerCase()}${tekst.slice(1)}`;
}

/** Generasjonen sett fra den i midten. `midten` er «Min» når det er meg, ellers f.eks. «Nils Olavs». */
function generasjonsnavn(gen, midten = 'Min') {
  if (gen > 0) {
    return ['', 'Foreldre', 'Besteforeldre', 'Oldeforeldre', 'Tippoldeforeldre'][gen] ||
      'Tipp-'.repeat(gen - 4) + 'tippoldeforeldre';
  }
  if (gen === 0) return `${midten} generasjon`;
  return ['', 'Barnas generasjon', 'Barnebarnas generasjon', 'Oldebarnas generasjon'][-gen] || `${-gen} generasjoner ned`;
}

/** Vinkellinje gjennom punktene, med avrundede hjørner */
function vinkelsti(punkter, radius = 14) {
  const p = punkter.filter((pt, i) => i === 0 || pt[0] !== punkter[i - 1][0] || pt[1] !== punkter[i - 1][1]);
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [x0, y0] = p[i - 1];
    const [x1, y1] = p[i];
    const [x2, y2] = p[i + 1];
    const l1 = Math.hypot(x1 - x0, y1 - y0);
    const l2 = Math.hypot(x2 - x1, y2 - y1);
    const r = Math.min(radius, l1 / 2, l2 / 2);
    const ax = x1 - ((x1 - x0) / l1) * r;
    const ay = y1 - ((y1 - y0) / l1) * r;
    const bx = x1 + ((x2 - x1) / l2) * r;
    const by = y1 + ((y2 - y1) / l2) * r;
    d += ` L${ax},${ay} Q${x1},${y1} ${bx},${by}`;
  }
  const siste = p[p.length - 1];
  return d + ` L${siste[0]},${siste[1]}`;
}

// ---------------- Visning ----------------

export class Tre {
  constructor(flate, { onVelg, onLes, onUtvid, onFlytt, onFest, synligOmrade }) {
    this.flate = flate;
    this.onVelg = onVelg;
    this.onLes = onLes;
    this.onFest = onFest;
    this.onUtvid = onUtvid;
    this.onFlytt = onFlytt;
    this.synligOmrade = synligOmrade;
    this.valgt = null;
    this.grener = [];
    this.verden = h('div', { class: 'verden' });
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('class', 'linjer');
    this.svg.setAttribute('aria-hidden', 'true');
    this.verden.appendChild(this.svg);
    this.kortlag = h('div', { class: 'kortlag' });
    this.verden.appendChild(this.kortlag);
    flate.appendChild(this.verden);
    this.vis = { x: 0, y: 0, k: 1 };
    this.animId = null;
    this.redusert = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.koblePekere();
  }

  /**
   * Tegner treet med `rotId` i midten. Slektskapet på kortene regnes fra den i midten:
   * står far i midten, er jeg «Sønn» og barna mine «Barnebarn». Kortet i midten sier hva
   * personen er for meg (`megId`, den som er logget inn): «Meg», «Din far» …
   * Med `animer` glir kortene fra gammel til ny plass, og `anker` blir stående i ro.
   * `utvid` er det som er hentet inn med pluss-knappene ({ opp, ned }).
   * `visning`: 'naer' (de nærmeste, med pluss og minus), 'aner' (bare forfedre), 'hele'
   * (hele blodslekta) eller 'alle' (alle i treet). `opp` begrenser hvor mange generasjoner opp,
   * og `via` velger én side (en av foreldrene til den i midten), i 'aner' og 'hele'.
   */
  tegn(slekt, rotId, { megId = null, animer = false, utvid = {}, visning = 'naer', opp = null, via = null, anker = null } = {}) {
    const gammelPos = this.pos || new Map();
    const gamleKort = this.kort || new Map();
    const forrigeRot = this.rotId;
    this.slekt = slekt;
    this.rotId = rotId;
    this.megId = megId && slekt.byId.has(megId) ? megId : null;
    this.visning = visning;
    // Oversikt (aner eller hele slekta): ingen pluss, og trykk på et kort gir kort info
    this.oversikt = visning !== 'naer';
    this.utvid = utvid;
    const valg = { opp, via };
    const { synlig, linje } = visning === 'alle' ? alleITreet(slekt, rotId)
      : visning === 'hele' ? blodslekt(slekt, rotId, valg)
        : visning === 'aner' ? aner(slekt, rotId, valg) : synligeIder(slekt, rotId, utvid);
    this.linje = linje;
    const forrige = gammelPos.size ? gammelPos : null;
    const pos = visning === 'alle' ? alleOppsett(slekt, rotId, synlig, forrige) : beregnOppsett(slekt, rotId, synlig, forrige, { egenPlass: visning === 'aner' });

    // Hold kortene i ro: flest mulig av dem som var med, blir stående der de var,
    // og så flyttes visningen over til den nye i midten
    const fast = this.fastPunkt(gammelPos, pos, [anker, rotId, forrigeRot]);
    let dx = 0;
    let dy = 0;
    if (fast) {
      dx = fast.dx;
      dy = fast.dy;
    } else if (gammelPos.size && pos.has(rotId)) {
      const o = this.synligOmrade();
      const { x, y, k } = this.vis;
      dx = (o.venstre + o.bredde / 2 - x) / k - pos.get(rotId).x;
      dy = (o.topp + o.hoyde / 2 - y) / k - pos.get(rotId).y;
    }
    for (const n of pos.values()) {
      n.x += dx;
      n.y += dy;
    }
    this.pos = pos;
    this.nye = gammelPos.size ? [...pos.keys()].filter((id) => !gammelPos.has(id)) : [];
    if (this.valgt && !pos.has(this.valgt)) this.valgt = null;

    this.rel = new Map();
    for (const id of pos.keys()) this.rel.set(id, relasjon(slekt, rotId, id));
    this.veier = null;
    // Felles aner: forfedre som er med i flere linjer (foreldre eller forfedre som var i slekt)
    this.linjeAntall = antallLinjer(slekt, rotId);

    const glir = animer && !this.redusert && gammelPos.size > 0;
    this.grener = visning === 'aner' ? grenerAv(slekt, rotId, pos) : [];
    this.grenTil = new Map(this.grener.flatMap((g) => [...g.ider].map((id) => [id, g])));
    for (const g of this.grener) g.navn = this.grenNavn(g.id);
    for (const e of [...this.verden.querySelectorAll('.gen-navn, .gren-navn, .pluss, .fest-kort')]) e.remove();
    this.svg.replaceChildren();
    for (const [id, el] of gamleKort) {
      if (glir && !pos.has(id)) {
        el.classList.add('borte');
        el.tabIndex = -1;
        setTimeout(() => el.remove(), 400);
      } else {
        el.remove();
      }
    }
    this.kort = new Map();

    if (!pos.size) {
      this.grenser = null;
      return;
    }
    const alle = [...pos.values()];
    this.grenser = {
      minX: Math.min(...alle.map((n) => n.x)) - KORT_B / 2,
      maxX: Math.max(...alle.map((n) => n.x)) + KORT_B / 2,
      minY: Math.min(...alle.map((n) => n.y)) - KORT_H / 2,
      maxY: Math.max(...alle.map((n) => n.y)) + KORT_H / 2
    };

    this.tegnGrener();

    // Generasjonsnavn med svak linje, sett fra den i midten (som titlene på kortene)
    const midten = rotId === this.megId ? 'Min' : genitiv(slekt.byId.get(rotId));
    const gener = [...new Set(alle.map((n) => n.gen))];
    for (const gen of gener) {
      const y = alle.find((n) => n.gen === gen).y;
      const strek = document.createElementNS(NS, 'line');
      strek.setAttribute('class', 'gen-strek');
      strek.setAttribute('x1', this.grenser.minX - 170);
      strek.setAttribute('x2', this.grenser.maxX + 60);
      strek.setAttribute('y1', y - KORT_H / 2 - 22);
      strek.setAttribute('y2', y - KORT_H / 2 - 22);
      this.svg.appendChild(strek);
      this.kortlag.appendChild(h('div', {
        class: 'gen-navn',
        style: { left: `${this.grenser.minX - 170}px`, top: `${y - KORT_H / 2 - 16}px` }
      }, generasjonsnavn(gen, midten)));
    }

    this.tegnLinjer();
    if (!this.oversikt) this.tegnPluss();

    const flytt = [];
    for (const [id, n] of pos) {
      const kort = this.lagKort(id);
      const fra = glir && gamleKort.has(id) ? gammelPos.get(id) : null;
      if (fra) flytt.push([kort, n]);
      else if (glir) kort.classList.add('ny');
      plasserKort(kort, fra || n);
      this.kort.set(id, kort);
      this.kortlag.appendChild(kort);
    }

    this.lagFestKnapp(pos.get(rotId));

    this.verden.classList.toggle('flytter', glir);
    this.verden.classList.toggle('mange', pos.size > MANGE);
    if (glir) {
      void this.verden.offsetWidth; // start overgangen fra gammel plass
      for (const [kort, n] of flytt) plasserKort(kort, n);
      clearTimeout(this.flytteTid);
      this.flytteTid = setTimeout(() => this.verden.classList.remove('flytter'), 560);
    }
  }

  /**
   * Forskyvningen som holder flest felles kort i ro. Er det likt, vinner kortet det ble
   * trykket på (`foretrukket` i rekkefølge). Gir null når ingen kort er felles.
   */
  fastPunkt(gammel, ny, foretrukket) {
    const telling = new Map();
    for (const [id, n] of ny) {
      const g = gammel.get(id);
      if (!g) continue;
      const dx = g.x - n.x;
      const dy = g.y - n.y;
      const nokkel = `${Math.round(dx)},${Math.round(dy)}`;
      if (!telling.has(nokkel)) telling.set(nokkel, { dx, dy, antall: 0, ider: new Set() });
      const t = telling.get(nokkel);
      t.antall++;
      t.ider.add(id);
    }
    if (!telling.size) return null;
    const best = Math.max(...[...telling.values()].map((t) => t.antall));
    const kandidater = [...telling.values()].filter((t) => t.antall === best);
    for (const id of foretrukket) {
      const t = id && kandidater.find((k) => k.ider.has(id));
      if (t) return t;
    }
    return kandidater[0];
  }

  /** «Farfars slekt», eller «Slekta til Nils Olsen» når slektskapet ikke er ett kort ord */
  grenNavn(id) {
    const ord = relasjon(this.slekt, this.rotId, id).tekst.replace(/\s*\(.*\)$/, '');
    return /^(far|mor|farfar|farmor|morfar|mormor)$/i.test(ord) ? `${ord}s slekt` : `Slekta til ${this.slekt.byId.get(id).navn}`;
  }

  /** «Bare aner»: en svak flate bak hver gren, med navnet stort over, så det kan leses når man har zoomet ut */
  tegnGrener() {
    const kant = (SLOT + FAMILIE_LUFT) / 2;
    for (const g of this.grener) {
      const [x, b, y] = [g.fra - kant, g.til - g.fra + 2 * kant, g.topp - KORT_H / 2 - 46];
      const felt = document.createElementNS(NS, 'rect');
      for (const [k, v] of Object.entries({ class: 'gren-felt', x, y, width: b, height: g.bunn + KORT_H / 2 + 24 - y, rx: 28 })) felt.setAttribute(k, v);
      felt.style.setProperty('--gren', g.farge);
      this.svg.appendChild(felt);
      const slekt = slektsnavn(this.slekt, g.id);
      const tekst = /^Slekta til /.test(g.navn) || !slekt ? g.navn : `${g.navn}, ${slekt}`;
      g.merke = h('div', { class: 'gren-navn', style: { left: `${x + 10}px`, top: `${y - 6}px` } }, tekst);
      g.merke.style.setProperty('--gren', g.farge);
      g.maks = Math.max(22, (b - 20) / (tekst.length * 0.52)); // aldri bredere enn grenen
      this.kortlag.appendChild(g.merke);
      this.grenser.minY = Math.min(this.grenser.minY, y - 40);
    }
    this.navnK = null;
    this.skalerNavn();
  }

  /** Navnene på grenene er like store på skjermen uansett zoom, så langt det er plass over grenen */
  skalerNavn() {
    if (this.navnK === this.vis.k) return;
    this.navnK = this.vis.k;
    for (const g of this.grener) if (g.merke) g.merke.style.fontSize = `${Math.min(g.maks, Math.max(24, 16 / this.vis.k)).toFixed(1)}px`;
  }

  /** Tittelen på kortet: slektskapet til den i midten, og hva den i midten er for meg */
  tittel(id) {
    const r = this.rel.get(id) || relasjon(this.slekt, this.rotId, id);
    if (id === this.rotId) {
      if (!this.megId || id === this.megId) return this.megId ? 'Meg' : 'I midten';
      return forMeg(relasjon(this.slekt, this.megId, id));
    }
    const tekst = r.tekst.replace(/\s*\(.*\)$/, '');
    return id === this.megId ? `${tekst} (deg)` : tekst;
  }

  lagKort(id) {
    const p = this.slekt.byId.get(id);
    const r = this.rel.get(id);
    const erMidt = id === this.rotId;
    const tekst = this.tittel(id);
    const aar = aarKort(p) && livUkjent(p) ? `${aarKort(p)} · ukjent` : aarKort(p);
    const linjer = this.linjerTil(id);
    const kort = h('button', {
      type: 'button',
      class: `kort${erMidt ? ' er-rot' : ''}${id === this.valgt ? ' valgt' : ''}${p.ukjent ? ' ukjent-person' : ''}${erDod(p) ? ' dod' : ''}`,
      dataset: { id },
      title: this.kortHint(id),
      'aria-label': `${p.navn}, ${tekst}.${linjer > 1 ? ` Felles ane, med i ${linjer} linjer.` : ''} ${this.kortHint(id)}`
    },
    h('span', { class: 'kort-bilde' },
      p.bilde ? h('img', { src: p.bilde, alt: '', loading: 'lazy', draggable: 'false' }) : (p.ukjent ? '?' : initialer(p.navn))),
    h('span', { class: 'kort-relasjon' }, tekst),
    h('span', { class: 'kort-navn' }, p.navn),
    aar ? h('span', { class: 'kort-aar' }, aar) : null,
    p.brukerId ? h('span', { class: 'kort-bruker', title: 'Har egen bruker' }) : null,
    linjer > 1 ? h('span', { class: 'kort-linjer', title: `Felles ane: med i treet gjennom ${linjer} linjer` }, `${linjer} linjer`) : null,
    erMidt ? h('span', { class: 'kort-mer', 'aria-hidden': 'true', title: `Les om ${p.kortnavn}` }, 'Les mer') : null);
    const gren = this.grenTil && this.grenTil.get(id);
    kort.style.setProperty('--farge', (gren && gren.farge) || FARGER[erMidt ? 'rot' : r.type] || FARGER.ukjent);
    kort.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.marker(id); });
    kort.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.marker(null); });
    kort.addEventListener('focus', () => this.marker(id));
    kort.addEventListener('blur', () => this.marker(null));
    return kort;
  }

  /** Nål i hjørnet av kortet i midten: fest personen, så trykk på andre viser kort info */
  lagFestKnapp(n) {
    this.festKnapp = null;
    if (!n) return;
    const knapp = h('button', {
      type: 'button',
      class: 'fest-kort',
      style: { left: `${n.x - KORT_B / 2 + 8}px`, top: `${n.y - KORT_H / 2 + 10}px` }
    });
    knapp.innerHTML = NAAL;
    this.festKnapp = knapp;
    this.oppdaterFestKnapp();
    this.kortlag.appendChild(knapp);
  }

  oppdaterFestKnapp() {
    if (!this.festKnapp || !this.slekt) return;
    const navn = this.slekt.byId.get(this.rotId).kortnavn;
    const tekst = this.festet ? `Løsne ${navn}` : `Fest ${navn} i midten, så du kan trykke rundt uten å bytte midtpunkt`;
    this.festKnapp.setAttribute('aria-pressed', String(!!this.festet));
    this.festKnapp.title = tekst;
    this.festKnapp.setAttribute('aria-label', tekst);
  }

  kortHint(id) {
    const fornavn = this.slekt.byId.get(id).kortnavn;
    return id === this.rotId || this.festet || this.oversikt ? `Kort info om ${fornavn}` : `Sett ${fornavn} i midten`;
  }

  /** Når midtpunktet er festet, åpner et trykk kort info i stedet for å bytte midtpunkt */
  settFestet(festet) {
    this.festet = festet;
    this.flate.classList.toggle('festet', festet);
    this.oppdaterFestKnapp();
    if (!this.kort) return;
    for (const [id, kort] of this.kort) {
      const hint = this.kortHint(id);
      kort.title = hint;
      kort.setAttribute('aria-label', kort.getAttribute('aria-label').replace(/\. [^.]*$/, `. ${hint}`));
    }
  }

  /** Markerer en valgt person (den som har kort info åpen) */
  velg(id) {
    if (this.valgt && this.kort.has(this.valgt)) this.kort.get(this.valgt).classList.remove('valgt');
    this.valgt = id && this.kort.has(id) ? id : null;
    if (this.valgt) this.kort.get(this.valgt).classList.add('valgt');
    this.marker(null);
  }

  /**
   * Pluss-knapper: «+» over forfedre med skjulte foreldre, «+» under foreldre med skjulte barn.
   * Minus-knapper: «−» der et pluss har hentet inn noen, for å skjule dem igjen.
   */
  tegnPluss() {
    const { slekt, pos } = this;
    const lagKnapp = (x, y, type, ider, tekst) => {
      const minus = type.startsWith('skjul-');
      const knapp = h('button', {
        type: 'button',
        class: `pluss pluss-${type}${minus ? ' minus' : ''}`,
        style: { left: `${x}px`, top: `${y}px` },
        dataset: { utvid: type, ider: ider.join(',') },
        title: tekst,
        'aria-label': tekst
      }, minus ? '−' : '+');
      this.kortlag.appendChild(knapp);
    };
    const navn = (ider) => ider.map((id) => slekt.byId.get(id).kortnavn).join(' og ');

    for (const [id, n] of pos) {
      const foreldre = slekt.foreldre(id);
      if (!this.linje.has(id) || !foreldre.length || foreldre.some((f) => pos.has(f))) continue;
      const topp = n.y - KORT_H / 2;
      const sti = document.createElementNS(NS, 'path');
      sti.setAttribute('d', `M${n.x},${topp} L${n.x},${topp - 22}`);
      sti.setAttribute('class', 'linje stubb');
      this.svg.appendChild(sti);
      lagKnapp(n.x, topp - 34, 'opp', [id], `Vis foreldrene til ${navn([id])}`);
    }

    for (const foreldre of this.skjulteBarnGrupper().values()) {
      const fp = foreldre.map((f) => pos.get(f));
      const bunn = Math.max(...fp.map((f) => f.y)) + KORT_H / 2;
      const xm = snitt(fp.map((f) => f.x));
      const y1 = bunn + this.feltY1(foreldre.join('|'));
      const harSynligeBarn = this.linjer.some((l) => l.type === 'forelder' && l.gruppe.nokkel === foreldre.join('|'));
      if (!harSynligeBarn) {
        for (const f of fp) {
          const sti = document.createElementNS(NS, 'path');
          sti.setAttribute('d', vinkelsti([[f.x, bunn], [f.x, y1], [xm, y1]]));
          sti.setAttribute('class', 'linje stubb');
          this.svg.appendChild(sti);
        }
      }
      lagKnapp(xm, y1, 'ned', foreldre, `Vis flere barn til ${navn(foreldre)}`);
    }

    // «−»: bare der det å skjule utvidelsen faktisk fjerner noen fra treet
    const u = this.utvid || {};
    const fjernerNoen = (type, ider) => {
      const uten = { opp: new Set(u.opp || []), ned: new Set(u.ned || []), skjul: new Set(u.skjul || []) };
      if (type === 'skjul') ider.forEach((id) => uten.skjul.add(id));
      else ider.forEach((id) => uten[type].delete(id));
      const igjen = synligeIder(slekt, this.rotId, uten).synlig;
      return [...pos.keys()].some((id) => !igjen.has(id));
    };

    // Partnerens foreldre: «−» over partneren skjuler dem (så linjene ikke krysser fettere og kusiner), «+» henter dem igjen
    for (const q of naerePartnere(slekt, this.rotId)) {
      const n = pos.get(q);
      const foreldre = slekt.foreldre(q);
      if (!n || !foreldre.length) continue;
      const topp = n.y - KORT_H / 2;
      if ((u.skjul || new Set()).has(q)) {
        if (foreldre.some((f) => pos.has(f))) continue;
        const sti = document.createElementNS(NS, 'path');
        sti.setAttribute('d', `M${n.x},${topp} L${n.x},${topp - 22}`);
        sti.setAttribute('class', 'linje stubb');
        this.svg.appendChild(sti);
        lagKnapp(n.x, topp - 34, 'partner', [q], `Vis foreldrene til ${navn([q])}`);
      } else if (foreldre.some((f) => pos.has(f)) && fjernerNoen('skjul', [q])) {
        lagKnapp(n.x, topp - 15, 'skjul-partner', [q], `Skjul foreldrene til ${navn([q])}`);
      }
    }
    for (const id of u.opp || []) {
      const n = pos.get(id);
      if (!n || !this.linje.has(id) || !slekt.foreldre(id).some((f) => pos.has(f)) || !fjernerNoen('opp', [id])) continue;
      lagKnapp(n.x, n.y - KORT_H / 2 - 15, 'skjul-opp', [id], `Skjul foreldrene til ${navn([id])} igjen`);
    }
    const sett = new Set();
    for (const l of this.linjer) {
      if (l.type !== 'forelder' || sett.has(l.gruppe.nokkel)) continue;
      const g = l.gruppe;
      sett.add(g.nokkel);
      const ider = g.foreldre.filter((f) => (u.ned || new Set()).has(f));
      if (!ider.length || !fjernerNoen('ned', ider)) continue;
      const fp = g.foreldre.map((f) => pos.get(f));
      const bunn = Math.max(...fp.map((f) => f.y)) + KORT_H / 2;
      lagKnapp(snitt(fp.map((f) => f.x)), bunn + this.feltY1(g.nokkel), 'skjul-ned', ider, `Skjul barna til ${navn(g.foreldre)} igjen`);
    }
  }

  /** Flytter visningen så nye kort kommer med, uten å flytte mer enn nødvendig */
  visNye(ider = this.nye) {
    const noder = (ider || []).map((id) => this.pos.get(id)).filter(Boolean);
    if (!noder.length) return;
    const o = this.synligOmrade();
    const marg = 30;
    const boks = {
      minX: Math.min(...noder.map((n) => n.x)) - KORT_B / 2 - marg,
      maxX: Math.max(...noder.map((n) => n.x)) + KORT_B / 2 + marg,
      minY: Math.min(...noder.map((n) => n.y)) - KORT_H / 2 - marg - 40,
      maxY: Math.max(...noder.map((n) => n.y)) + KORT_H / 2 + marg
    };
    let { x, y, k } = this.vis;
    const passer = Math.min(o.bredde / (boks.maxX - boks.minX), o.hoyde / (boks.maxY - boks.minY));
    if (passer < k) {
      // Zoom ut rundt midten av skjermen til de nye får plass
      const k2 = Math.max(this.minK(), passer);
      const cx = o.venstre + o.bredde / 2;
      const cy = o.topp + o.hoyde / 2;
      x = cx - (cx - x) * (k2 / k);
      y = cy - (cy - y) * (k2 / k);
      k = k2;
    }
    const sx0 = boks.minX * k + x;
    const sx1 = boks.maxX * k + x;
    const sy0 = boks.minY * k + y;
    const sy1 = boks.maxY * k + y;
    if (sx0 < o.venstre) x += o.venstre - sx0;
    else if (sx1 > o.venstre + o.bredde) x -= sx1 - (o.venstre + o.bredde);
    if (sy0 < o.topp) y += o.topp - sy0;
    else if (sy1 > o.topp + o.hoyde) y -= sy1 - (o.topp + o.hoyde);
    if (x !== this.vis.x || y !== this.vis.y || k !== this.vis.k) this.animerTil({ x, y, k }, 500);
  }

  /** Skjulte barn grupperes etter hvilke synlige foreldre de har */
  skjulteBarnGrupper() {
    const { slekt, pos } = this;
    const grupper = new Map();
    if (this.oversikt) return grupper;
    for (const id of pos.keys()) {
      for (const b of slekt.barn(id)) {
        if (pos.has(b)) continue;
        const foreldre = slekt.foreldre(b).filter((f) => pos.has(f));
        if (foreldre.length) grupper.set(foreldre.join('|'), foreldre);
      }
    }
    return grupper;
  }

  /**
   * Når en person har barn med flere, deler de samme forelder. Da får hver foreldregruppe
   * sitt eget «felt» (høyde på de vannrette strekene), så strekene ikke flyter sammen.
   */
  fordelFelt(grupper) {
    const rader = new Map();
    for (const g of grupper) {
      const xs = [...g.foreldre, ...(g.barn || [])].map((id) => this.pos.get(id).x);
      const bunn = Math.round(Math.max(...g.foreldre.map((f) => this.pos.get(f).y)));
      if (!rader.has(bunn)) rader.set(bunn, []);
      rader.get(bunn).push({ nokkel: g.nokkel, fra: Math.min(...xs), til: Math.max(...xs) });
    }
    this.felt = new Map();
    for (const rad of rader.values()) {
      rad.sort((a, b) => a.fra - b.fra || a.til - b.til);
      const slutt = [];
      for (const g of rad) {
        let i = slutt.findIndex((s) => s < g.fra - 1);
        if (i < 0) { i = slutt.length; slutt.push(g.til); } else slutt[i] = g.til;
        this.felt.set(g.nokkel, Math.min(i, 2));
      }
    }
  }

  feltY1(nokkel) { return 20 + (this.felt.get(nokkel) || 0) * 11; }
  feltY2(nokkel) { return 24 + (this.felt.get(nokkel) || 0) * 7; }

  tegnLinjer() {
    const { slekt, pos } = this;
    const grupper = new Map();
    for (const [id, n] of pos) {
      const foreldre = slekt.foreldre(id).filter((f) => pos.has(f) && Math.abs(pos.get(f).y - (n.y - GEN_H)) < 1);
      if (!foreldre.length) continue;
      const nokkel = foreldre.join('|');
      if (!grupper.has(nokkel)) grupper.set(nokkel, { nokkel, foreldre, barn: [] });
      grupper.get(nokkel).barn.push(id);
    }
    const skjulte = [...this.skjulteBarnGrupper()]
      .filter(([nokkel]) => !grupper.has(nokkel))
      .map(([nokkel, foreldre]) => ({ nokkel, foreldre }));
    this.fordelFelt([...grupper.values(), ...skjulte]);

    // Hvert foreldrepar får sin linjefarge, så det er lett å se hvilke barn som hører til hvem.
    // Parene på samme rad får ulike farger fra venstre mot høyre; det første beholder den vanlige fargen.
    const rader = new Map();
    for (const g of grupper.values()) {
      const fp = g.foreldre.map((f) => pos.get(f));
      const rad = Math.round(Math.max(...fp.map((f) => f.y)));
      if (!rader.has(rad)) rader.set(rad, []);
      rader.get(rad).push({ g, x: snitt(fp.map((f) => f.x)) });
    }
    for (const liste of rader.values()) {
      liste.sort((a, b) => a.x - b.x).forEach(({ g }, i) => { g.farge = LINJEFARGER[i % LINJEFARGER.length]; });
    }
    // I «Bare aner» har alle linjene i en gren fargen til grenen
    if (this.grener.length) for (const g of grupper.values()) g.farge = (this.grenTil.get(g.barn[0]) || {}).farge || null;

    this.linjer = [];
    const lagSti = (d, klasse, data, farge = null) => {
      const sti = document.createElementNS(NS, 'path');
      sti.setAttribute('d', d);
      sti.setAttribute('class', klasse);
      if (farge) sti.style.setProperty('--gf', farge);
      this.svg.appendChild(sti);
      this.linjer.push({ sti, ...data });
    };

    for (const g of grupper.values()) {
      const fp = g.foreldre.map((f) => pos.get(f));
      const bunn = Math.max(...fp.map((f) => f.y)) + KORT_H / 2;
      const xm = snitt(fp.map((f) => f.x));
      const y1 = bunn + this.feltY1(g.nokkel);
      const barnTopp = Math.min(...g.barn.map((b) => pos.get(b).y)) - KORT_H / 2;
      const y2 = barnTopp - this.feltY2(g.nokkel);
      // Stiplet for adoptiv-, ste- og fosterforeldre, prikket for koblinger vi ikke er sikre på
      const stil = (kanter) => {
        const k = kanter.filter(Boolean);
        if (!k.length) return '';
        return (k.every((x) => x.variant !== 'biologisk') ? ' ikke-bio' : '') + (k.every((x) => x.sikkerhet === 'usikker') ? ' usikker' : '');
      };
      for (const f of fp) {
        const klasse = 'linje' + stil(g.barn.map((b) => slekt.kant(f.id, b)));
        lagSti(vinkelsti([[f.x, bunn], [f.x, y1], [xm, y1]]), klasse, { type: 'forelder', forelder: f.id, gruppe: g }, g.farge);
      }
      for (const b of g.barn) {
        const n = pos.get(b);
        const klasse = 'linje' + stil(g.foreldre.map((f) => slekt.kant(f, b)));
        lagSti(vinkelsti([[xm, y1], [xm, y2], [n.x, y2], [n.x, n.y - KORT_H / 2]]), klasse, { type: 'barn', barn: b, gruppe: g }, g.farge);
      }
    }

    // Partnere side om side kobles med en kort strek
    for (const [id, n] of pos) {
      for (const q of slekt.partnere(id)) {
        if (q < id || !pos.has(q)) continue;
        const m = pos.get(q);
        if (Math.abs(m.y - n.y) > 1 || Math.abs(m.x - n.x) > SLOT + 1) continue;
        const [a, b] = n.x < m.x ? [n, m] : [m, n];
        const y = n.y - KORT_H * 0.12;
        const kant = slekt.partnerKant(id, q);
        const klasse = `linje partner-linje${kant && kant.avsluttet ? ' tidligere' : ''}${kant && kant.sikkerhet === 'usikker' ? ' usikker' : ''}`;
        lagSti(`M${a.x + KORT_B / 2},${y} L${b.x - KORT_B / 2},${y}`, klasse, { type: 'partner', a: id, b: q });
      }
    }
  }

  /** Veien fra den i midten (festet eller ikke) til `id` */
  veiTil(id) {
    if (this.rel.has(id)) return this.rel.get(id);
    if (!this.veier || this.veier.rot !== this.rotId || this.veier.slekt !== this.slekt) {
      this.veier = { rot: this.rotId, slekt: this.slekt, kart: new Map() };
    }
    if (!this.veier.kart.has(id)) this.veier.kart.set(id, relasjon(this.slekt, this.rotId, id));
    return this.veier.kart.get(id);
  }

  /** Hvor mange linjer forfaren `id` har ned til den i midten (0 for andre enn forfedre) */
  linjerTil(id) {
    return (this.linjeAntall && this.linjeAntall.get(id)) || 0;
  }

  /**
   * Lyser opp veien fra den i midten til `id`, ellers til den valgte.
   * En felles ane (med i flere linjer) får alle linjene sine lyst opp.
   */
  marker(id) {
    if (!this.linjer) return;
    if (!id) id = this.valgt;
    let sett;
    if (id && id !== this.rotId && this.linjerTil(id) > 1) sett = aneVei(this.slekt, this.rotId, id);
    else {
      const rel = id && id !== this.rotId ? this.veiTil(id) : null;
      sett = new Set(rel && rel.vei ? [this.rotId, ...rel.vei.map((s) => s.id)] : []);
    }
    const lyse = [];
    for (const l of this.linjer) {
      let lys = false;
      if (sett.size > 1) {
        if (l.type === 'forelder') lys = sett.has(l.forelder) && l.gruppe.barn.some((b) => sett.has(b));
        else if (l.type === 'barn') lys = sett.has(l.barn) && l.gruppe.foreldre.some((f) => sett.has(f));
        else if (l.type === 'partner') lys = sett.has(l.a) && sett.has(l.b);
      }
      l.sti.classList.toggle('lys', lys);
      if (lys) lyse.push(l.sti);
    }
    lyse.forEach((s) => this.svg.appendChild(s));
    for (const [kid, kort] of this.kort) kort.classList.toggle('i-vei', sett.size > 1 && sett.has(kid));
    this.flate.classList.toggle('har-markering', sett.size > 1);
  }

  // ---------------- Flytt og zoom ----------------

  oppdater() {
    const { x, y, k } = this.vis;
    this.verden.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k.toFixed(4)})`;
    if (this.grener.length) this.skalerNavn();
  }

  animerTil(mal, ms = 600) {
    cancelAnimationFrame(this.animId);
    if (this.redusert) {
      Object.assign(this.vis, mal);
      this.oppdater();
      return;
    }
    const fra = { ...this.vis };
    const t0 = performance.now();
    const steg = (t) => {
      const u = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - u, 3);
      this.vis.x = fra.x + (mal.x - fra.x) * e;
      this.vis.y = fra.y + (mal.y - fra.y) * e;
      this.vis.k = fra.k + (mal.k - fra.k) * e;
      this.oppdater();
      if (u < 1) this.animId = requestAnimationFrame(steg);
    };
    this.animId = requestAnimationFrame(steg);
  }

  zoomRundt(px, py, faktor) {
    const k2 = Math.min(MAKS_K, Math.max(this.minK(), this.vis.k * faktor));
    const f = k2 / this.vis.k;
    this.vis.x = px - (px - this.vis.x) * f;
    this.vis.y = py - (py - this.vis.y) * f;
    this.vis.k = k2;
    this.oppdater();
  }

  /** Brukeren flytter eller zoomer: lukk det som henger fast på et kort */
  flyttes() {
    if (this.onFlytt) this.onFlytt();
  }

  zoom(faktor) {
    this.flyttes();
    const o = this.synligOmrade();
    const k2 = Math.min(MAKS_K, Math.max(this.minK(), this.vis.k * faktor));
    const px = o.venstre + o.bredde / 2;
    const py = o.topp + o.hoyde / 2;
    const f = k2 / this.vis.k;
    this.animerTil({ k: k2, x: px - (px - this.vis.x) * f, y: py - (py - this.vis.y) * f }, 280);
  }

  /** Minste zoom: 0,12, eller så langt ut at hele treet får plass når det er veldig stort («Alle») */
  minK() {
    if (!this.grenser) return MIN_K;
    const g = this.grenser;
    const o = this.synligOmrade();
    const passer = Math.min(o.bredde / (g.maxX - g.minX + 240), o.hoyde / (g.maxY - g.minY + 104));
    return Math.max(0.02, Math.min(MIN_K, passer));
  }

  tilpass(animer = true) {
    if (!this.grenser) return;
    this.sisteVisning = () => this.tilpass(false);
    this.harFlyttet = false;
    const g = this.grenser;
    const boks = { x: g.minX - 180, y: g.minY - 64, b: g.maxX - g.minX + 240, h: g.maxY - g.minY + 104 };
    const o = this.synligOmrade();
    const k = Math.min(1, Math.max(this.minK(), Math.min(o.bredde / boks.b, o.hoyde / boks.h)));
    const mal = {
      k,
      x: o.venstre + o.bredde / 2 - (boks.x + boks.b / 2) * k,
      y: o.topp + o.hoyde / 2 - (boks.y + boks.h / 2) * k
    };
    if (animer) this.animerTil(mal);
    else {
      Object.assign(this.vis, mal);
      this.oppdater();
    }
  }

  /**
   * På telefon: høyden den i midten skal stå i, så raden øverst er hel og ingen ansikter kuttes. Besteforeldrene
   * er med når det er plass til dem, ellers foreldrene, ellers står personen alene øverst.
   */
  heleRader(n, k, o, maks) {
    const over = Math.round((n.y - Math.min(...[...this.pos.values()].map((m) => m.y))) / GEN_H);
    const ned = (KORT_H / 2 + 30) * k; // resten av kortet og «Les mer» under
    for (let rader = Math.min(maks, over); rader >= 0; rader--) {
      const opp = (GEN_H * rader + KORT_H / 2) * k;
      const ledig = o.hoyde - opp - ned;
      // Raden over den øverste må holde seg utenfor: luften over er aldri større enn mellomrommet mellom radene
      if (ledig >= 4 || !rader) return o.topp + opp + (over > rader ? Math.min(Math.max(ledig, 4) / 2, (GEN_H - KORT_H) * k - 14) : Math.max(ledig, 8) / 2);
    }
    return o.topp + o.hoyde / 2;
  }

  /** Første visning: hele treet, eller rundt rot-personen hvis treet blir for lite (mobil) */
  startvisning() {
    this.tilpass(false);
    this.sisteVisning = () => this.startvisning();
    const n = this.pos && this.pos.get(this.rotId);
    const o = this.synligOmrade();
    // På telefon må navnene kunne leses uten å zoome, så der vises heller færre om gangen
    const smal = o.bredde < 600;
    if (!n || this.vis.k >= (smal ? LESBAR_K : 0.5)) return;
    const k = smal ? LESBAR_K : 0.55;
    const y = smal ? this.heleRader(n, k, o, 2) : o.topp + o.hoyde * 0.62;
    Object.assign(this.vis, { k, x: o.venstre + o.bredde / 2 - n.x * k, y: y - n.y * k });
    this.oppdater();
  }

  /**
   * Zoomer inn på personen i midten, med foreldre og besteforeldre over,
   * søsken og partner ved siden av og barn under.
   */
  fokuser(id = this.rotId, animer = true) {
    const n = this.pos && this.pos.get(id);
    if (!n) return;
    const s = this.slekt;
    const besteforeldre = s.foreldre(id).flatMap((f) => s.foreldre(f));
    const svigerforeldre = naerePartnere(s, id).flatMap((q) => s.foreldre(q));
    const naere = [id, ...s.foreldre(id), ...besteforeldre, ...svigerforeldre, ...s.barn(id), ...s.sosken(id), ...s.partnere(id)]
      .map((q) => this.pos.get(q)).filter(Boolean);
    const halvBredde = Math.max(...naere.map((m) => Math.abs(m.x - n.x))) + KORT_B / 2 + 40;
    const minY = Math.min(...naere.map((m) => m.y)) - KORT_H / 2 - 64;
    const maxY = Math.max(...naere.map((m) => m.y)) + KORT_H / 2 + 40;
    const o = this.synligOmrade();
    const minK = o.bredde < 600 ? LESBAR_K : 0.35;
    const k = Math.min(1, Math.max(minK, Math.min(o.bredde / (2 * halvBredde), o.hoyde / (maxY - minY))));
    const forStor = (maxY - minY) * k > o.hoyde;
    const midt = forStor && o.bredde < 600 ? this.heleRader(n, k, o, s.barn(id).length ? 1 : 2) - n.y * k // barna under skal også synes
      : o.topp + o.hoyde / 2 - (forStor ? n.y : (minY + maxY) / 2) * k;
    const mal = { k, x: o.venstre + o.bredde / 2 - n.x * k, y: midt };
    this.sisteVisning = () => this.fokuser(id, false);
    this.harFlyttet = false;
    if (animer) this.animerTil(mal, 650);
    else {
      cancelAnimationFrame(this.animId);
      Object.assign(this.vis, mal);
      this.oppdater();
    }
  }

  koblePekere() {
    const flate = this.flate;
    const pekere = new Map();
    let start = null;
    let knip = null;
    this.flyttet = false;
    this.harFlyttet = false;

    const knipData = () => {
      const [a, b] = [...pekere.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };

    flate.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      cancelAnimationFrame(this.animId);
      pekere.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pekere.size === 1) {
        this.flyttet = false;
        start = { x: e.clientX, y: e.clientY };
      }
      if (pekere.size === 2) knip = knipData();
    });

    window.addEventListener('pointermove', (e) => {
      if (!pekere.has(e.pointerId)) return;
      const forrige = pekere.get(e.pointerId);
      pekere.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pekere.size === 1) {
        if (!this.flyttet && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) {
          this.flyttet = true;
          this.harFlyttet = true;
          flate.classList.add('drar');
          this.flyttes();
        }
        if (this.flyttet) {
          this.vis.x += e.clientX - forrige.x;
          this.vis.y += e.clientY - forrige.y;
          this.oppdater();
        }
      } else if (pekere.size === 2 && knip) {
        if (!this.flyttet) this.flyttes();
        this.flyttet = true;
        this.harFlyttet = true;
        const naa = knipData();
        const r = flate.getBoundingClientRect();
        this.zoomRundt(naa.mx - r.left, naa.my - r.top, naa.d / knip.d);
        this.vis.x += naa.mx - knip.mx;
        this.vis.y += naa.my - knip.my;
        this.oppdater();
        knip = naa;
      }
    });

    const slipp = (e) => {
      if (!pekere.delete(e.pointerId)) return;
      if (pekere.size < 2) knip = null;
      if (pekere.size === 1) start = { ...[...pekere.values()][0] };
      if (!pekere.size) flate.classList.remove('drar');
    };
    window.addEventListener('pointerup', slipp);
    window.addEventListener('pointercancel', slipp);

    flate.addEventListener('wheel', (e) => {
      e.preventDefault();
      cancelAnimationFrame(this.animId);
      this.harFlyttet = true;
      this.flyttes();
      const r = flate.getBoundingClientRect();
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      this.zoomRundt(e.clientX - r.left, e.clientY - r.top, Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0015)));
    }, { passive: false });

    flate.addEventListener('click', (e) => {
      if (this.flyttet) return;
      if (e.target.closest('.fest-kort')) {
        if (this.onFest) this.onFest();
        return;
      }
      const pluss = e.target.closest('.pluss');
      if (pluss) {
        this.onUtvid(pluss.dataset.utvid, pluss.dataset.ider.split(','));
        return;
      }
      const kort = e.target.closest('.kort');
      // «Les mer» på den i midten går rett til personsiden, resten av kortet gir kort info
      if (e.target.closest('.kort-mer')) this.onLes(kort.dataset.id);
      else this.onVelg(kort ? kort.dataset.id : null);
    });
  }
}
