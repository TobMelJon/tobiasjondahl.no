// Regler som gjelder både i demoen og i databasen: hvem kan endre hva, hvilke koblinger som
// er lov, og ting som ser rart ut (mor yngre enn barnet, mulige duplikater …).
import { spenn } from './dato.js';
import { aarKort } from './person.js';

// ---------------- Tilgang ----------------

export const erAdmin = (meg) => !!meg && meg.rolle === 'admin';

/**
 * «Mine»: min egen side, og personer jeg selv har lagt inn, så lenge de ikke har egen bruker.
 * Det som ikke kan angres (slette en person, endre eller slette andres vedlegg), kan et medlem
 * bare gjøre her. Samme regel som er_min i supabase/oppsett.sql.
 */
export function erMin(meg, p) {
  if (!p || !meg || !meg.brukerId || !meg.rolle) return false;
  return p.brukerId ? p.brukerId === meg.brukerId : p.opprettetAv === meg.brukerId;
}

/**
 * Admin kan endre alt. Et medlem kan endre det det ser av sin egen slekt: sin egen side og alle i
 * slekta si, men ikke siden til en som har egen bruker (den endrer bare personen selv og admin).
 * `meg.egenSlekt` er et Set med dem som er i slekta mi, og er bare satt når jeg ser flere enn dem
 * («Ser hele treet»). Ellers er alle jeg ser, i slekta mi.
 * Samme regel som kan_redigere i supabase/oppsett.sql.
 */
export function kanRedigere(meg, p) {
  if (!p || !meg) return false;
  if (erAdmin(meg)) return true;
  if (erMin(meg, p)) return true;
  if (p.brukerId || !meg.rolle || !meg.brukerId) return false;
  return !meg.egenSlekt || meg.egenSlekt.has(p.id);
}

/** Et medlem kan slette personer det selv har lagt inn. Ingen kan slette sin egen karakter. */
export function kanSlette(meg, p) {
  if (!p || !meg || (p.brukerId && p.brukerId === meg.brukerId)) return false;
  return erAdmin(meg) || (!p.brukerId && p.opprettetAv === meg.brukerId);
}

/**
 * Du kan koble sammen personer du kan redigere. I tillegg kan du legge til partneren din
 * som forelder til barna dine. Foreldrene til en som har foreldre utenfor slekta di
 * (`slekt.foreldreUtenfor`, se foreldreUtenfor under), kan bare admin endre.
 * `hent(id)` gir personen (også nye som ikke er lagret ennå).
 */
export function kanEndreRelasjon(meg, slekt, type, fra, til, hent = (id) => slekt.byId.get(id)) {
  if (erAdmin(meg)) return true;
  if (type === 'forelder' && slekt.foreldreUtenfor && slekt.foreldreUtenfor.has(til)) return false;
  if (kanRedigere(meg, hent(fra)) && kanRedigere(meg, hent(til))) return true;
  const megId = meg && meg.personId;
  if (type === 'forelder' && megId && kanRedigere(meg, hent(til)) &&
      slekt.partnerKant(fra, megId) && slekt.foreldreKanter(til).some((k) => k.fra === megId)) return true;
  return false;
}

/**
 * Vedlegg: alle som kan redigere personen, kan legge til. Endre og slette (som ikke kan angres)
 * kan bare admin, den som la vedlegget inn, og den som råder over siden det ligger hos (erMin).
 * `eier` er personen vedlegget ligger hos. Samme regel som kan_styre_vedlegg i supabase/oppsett.sql.
 */
export function kanStyreVedlegg(meg, v, eier) {
  if (!v || !eier || !meg) return false;
  if (erAdmin(meg)) return true;
  if (v.privat) return false;
  return erMin(meg, eier) || (!!v.opprettetAv && v.opprettetAv === meg.brukerId && kanRedigere(meg, eier));
}

/**
 * Hvem i `mine` (et Set med id-er: slekta til et medlem) har foreldre utenfor? Det gjelder særlig
 * inngiftede: foreldrene deres hører til en annen slekt og vises ikke for medlemmet, så det ser ut
 * som om de mangler. Samme regel som foreldre_utenfor i supabase/oppsett.sql.
 */
export function foreldreUtenfor(relasjoner, mine) {
  const ut = new Set();
  for (const r of relasjoner) if (r.type === 'forelder' && mine.has(r.til) && !mine.has(r.fra)) ut.add(r.til);
  return ut;
}

// ---------------- Lovlige koblinger ----------------

/** Alle etterkommere av `id` (langs alle foreldrekoblinger) */
function etterkommere(slekt, id) {
  const sett = new Set();
  const ko = [id];
  while (ko.length) {
    const x = ko.pop();
    for (const k of slekt.barneKanter(x)) {
      if (!sett.has(k.til)) {
        sett.add(k.til);
        ko.push(k.til);
      }
    }
  }
  return sett;
}

/**
 * Sjekker en ny eller endret kobling. Gir en feilmelding, eller null hvis den er i orden.
 * `r` er { id?, type, fra, til, variant }.
 */
export function sjekkRelasjon(slekt, r) {
  const navn = (id) => (slekt.byId.get(id) || { navn: 'Ukjent' }).navn;
  if (!slekt.byId.has(r.fra) || !slekt.byId.has(r.til)) return 'Fant ikke personen.';
  if (r.fra === r.til) return 'En person kan ikke kobles til seg selv.';
  const andre = slekt.relasjoner.filter((k) => k.id !== r.id);
  const mellom = andre.filter((k) => (k.fra === r.fra && k.til === r.til) || (k.fra === r.til && k.til === r.fra));
  if (r.type === 'forelder') {
    if (mellom.some((k) => k.type === 'forelder')) {
      return mellom.some((k) => k.type === 'forelder' && k.fra === r.fra)
        ? `${navn(r.fra)} er allerede forelder til ${navn(r.til)}.`
        : `${navn(r.til)} er allerede forelder til ${navn(r.fra)}.`;
    }
    if (mellom.some((k) => k.type === 'partner')) return `${navn(r.fra)} og ${navn(r.til)} er partnere og kan ikke også være forelder og barn.`;
    if (r.variant === 'biologisk' &&
        andre.filter((k) => k.type === 'forelder' && k.til === r.til && k.variant === 'biologisk').length >= 2) {
      return `${navn(r.til)} har allerede to biologiske foreldre. Velg en annen type (adoptiv, ste eller foster), eller fjern en av de andre først.`;
    }
    if (r.fra === r.til || etterkommere(slekt, r.til).has(r.fra)) {
      return `${navn(r.fra)} er etterkommer av ${navn(r.til)}, og kan ikke også være forelderen. Da ville noen blitt sin egen forfar.`;
    }
  } else if (r.type === 'partner') {
    if (mellom.some((k) => k.type === 'partner')) return `${navn(r.fra)} og ${navn(r.til)} er allerede registrert som partnere.`;
    if (mellom.some((k) => k.type === 'forelder')) return `${navn(r.fra)} og ${navn(r.til)} er forelder og barn, og kan ikke også være partnere.`;
  } else {
    return 'Ukjent type kobling.';
  }
  return null;
}

// ---------------- Ting å sjekke ----------------

const s = (kode) => (kode ? spenn(kode) : null);

/**
 * Ting som ser rare ut for én person: født etter at mor døde, forelder under 12 år, død før født …
 * Gir en liste med { tekst, ider }.
 */
export function finnAvvik(slekt, id) {
  const p = slekt.byId.get(id);
  if (!p) return [];
  const ut = [];
  const fodt = s(p.fodt);
  const dod = s(p.dod);
  if (fodt && dod && dod.max < fodt.min) ut.push({ tekst: `Dødsdatoen til ${p.navn} er før fødselsdatoen.`, ider: [id] });

  for (const k of slekt.foreldreKanter(id)) {
    if (k.variant !== 'biologisk') continue;
    const f = slekt.byId.get(k.fra);
    const ff = s(f.fodt);
    const fd = s(f.dod);
    const rolle = f.kjonn === 'k' ? 'mor' : f.kjonn === 'm' ? 'far' : 'forelder';
    if (fodt && ff) {
      if (fodt.max < ff.min + 12) {
        ut.push({ tekst: `${f.navn} (${aarKort(f)}) var under 12 år da ${p.navn} (${aarKort(p)}) ble født. Stemmer årstallene, eller er det feil ${rolle}?`, ider: [f.id, id] });
      } else if (fodt.min > ff.max + (f.kjonn === 'k' ? 55 : 80)) {
        ut.push({ tekst: `${f.navn} var over ${f.kjonn === 'k' ? 55 : 80} år da ${p.navn} ble født. Stemmer årstallene?`, ider: [f.id, id] });
      }
    }
    if (fodt && fd && fodt.min > fd.max + (f.kjonn === 'k' ? 0 : 1)) {
      ut.push({ tekst: `${p.navn} er født etter at ${rolle}en ${f.navn} døde.`, ider: [f.id, id] });
    }
  }
  return ut;
}

/** Ting å sjekke i hele treet, pluss personer som ikke er koblet til noen */
export function avvikIHeleTreet(slekt) {
  const ut = [];
  for (const p of slekt.personer) ut.push(...finnAvvik(slekt, p.id));
  if (slekt.personer.length > 1) {
    for (const p of slekt.personer) {
      if (!slekt.foreldreKanter(p.id).length && !slekt.barneKanter(p.id).length && !slekt.partnerKanter(p.id).length) {
        ut.push({ tekst: `${p.navn} er ikke koblet til noen, og vises derfor ikke i treet.`, ider: [p.id] });
      }
    }
  }
  return ut;
}

// ---------------- Duplikater ----------------

function normaliser(tekst) {
  return String(tekst || '').toLowerCase()
    .replace(/aa/g, 'å').replace(/ö/g, 'ø').replace(/ä/g, 'æ')
    .normalize('NFD').replace(/[̀-̂̄-̇̉-ͯ]/g, '').normalize('NFC')
    .replace(/[^a-zæøå ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function avstand(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[a.length][b.length];
}

const likeOrd = (a, b) => a && b && (a === b || (a.length >= 4 && avstand(a, b) <= 1));

/** Har to navn minst ett ord som ligner («Olsdatter» og «Olsdotter»)? */
function navnLigner(a, b) {
  const oa = normaliser(a).split(' ').filter(Boolean);
  const ob = normaliser(b).split(' ').filter(Boolean);
  return oa.some((x) => ob.some((y) => likeOrd(x, y)));
}

/** Ser ut som et farsnavn: «Olsen», «Hansen», «Larsson», «Olsdotter», «Hansdatter» */
export const ER_FARSNAVN = /(s[oø]n|sen|datter|dotter|dtr)$/i;

/** Farsnavnet, enten det står som mellomnavn eller etternavn («Marie Olsdotter» → «olsdotter») */
function farsnavn(p) {
  const ord = [p.mellomnavn, p.etternavn].map(normaliser).join(' ').split(' ');
  return ord.filter((o) => ER_FARSNAVN.test(o)).shift() || '';
}

/**
 * Ulike farsnavn og ingen felles etternavn: trolig to personer, selv om fornavn og år ligner
 * (Kari Olsdotter og Karin Hansdotter, begge f. 1850). Farsnavnet kan stå som mellomnavn
 * eller som etternavn.
 */
export function ulikeFarsnavn(a, b) {
  const fa = farsnavn(a);
  const fb = farsnavn(b);
  if (!fa || !fb || navnLigner(fa, fb)) return false;
  const etter = (p, f) => [p.etternavn, p.fodenavn].map(normaliser).filter((x) => x && x !== f).join(' ');
  const ea = etter(a, fa);
  const eb = etter(b, fb);
  return !(ea && eb && navnLigner(ea, eb));
}

/** Kan `a` og `b` være samme person? Ser på navn, kjønn og fødselsår. */
export function kanVaereSamme(a, b) {
  if (a.id && a.id === b.id) return false;
  if (a.kjonn && b.kjonn && a.kjonn !== b.kjonn) return false;
  const fa = normaliser(a.fornavn).split(' ')[0];
  const fb = normaliser(b.fornavn).split(' ')[0];
  if (!likeOrd(fa, fb)) return false;
  const etter = (p) => [normaliser(p.etternavn), normaliser(p.fodenavn)].join(' ').split(' ').filter(Boolean);
  const ea = etter(a);
  const eb = etter(b);
  if (ea.length && eb.length && !ea.some((x) => eb.some((y) => likeOrd(x, y)))) return false;
  const sa = s(a.fodt);
  const sb = s(b.fodt);
  if (sa && sb && (sa.max + 2 < sb.min || sb.max + 2 < sa.min)) return false;
  return true;
}

/** Personer som ligner på et utkast (når man legger til noen nye) */
export function lignende(personer, utkast) {
  if (!normaliser(utkast.fornavn)) return [];
  return personer.filter((p) => !p.ukjent && kanVaereSamme(utkast, p)).slice(0, 5);
}

// Hvor gamle foreldre kan være når de får barn (romslig, så omtrentlige datoer ikke slår feil)
const YNGST_FORELDER = 12;
const ELDST_FORELDER = 70;
const ELDST = 110;

/**
 * Når personen kan være født, ut fra egne datoer og familien: { min, max } i år, eller null.
 * Dødsåret, foreldrenes og barnas fødselsår gir grenser selv når fødselsåret mangler.
 * `fodt`, `dod`, `foreldre` og `barn` kan gis direkte (en person i en importblokk).
 */
export function fodselsrom({ fodt, dod, foreldre = [], barn = [] }) {
  let min = -Infinity;
  let max = Infinity;
  const begrens = (lo, hi) => {
    min = Math.max(min, lo);
    max = Math.min(max, hi);
  };
  const f = s(fodt);
  if (f) begrens(f.min, f.max);
  const d = s(dod);
  if (d) begrens(d.min - ELDST, d.max);
  for (const kode of foreldre) {
    const x = s(kode);
    if (x) begrens(x.min + YNGST_FORELDER, x.max + ELDST_FORELDER);
  }
  for (const kode of barn) {
    const x = s(kode);
    if (x) begrens(x.min - ELDST_FORELDER, x.max - YNGST_FORELDER);
  }
  // Datoer som ikke går i hop (feil et sted), sier ingenting sikkert
  if (min > max) return null;
  return Number.isFinite(min) || Number.isFinite(max) ? { min, max } : null;
}

/** Biologiske og adopterte foreldre og barn (ikke ste- og fosterforeldre) */
const ekte = (slekt, f, b) => {
  const k = slekt.kant(f, b);
  return !k || k.variant === 'biologisk' || k.variant === 'adoptiv';
};

/** Fødselsrommet til en person i treet */
export function fodselsromITreet(slekt, id) {
  const p = slekt.byId.get(id);
  if (!p) return null;
  const fodt = (q) => (slekt.byId.get(q) || {}).fodt;
  return fodselsrom({
    fodt: p.fodt,
    dod: p.dod,
    foreldre: slekt.foreldre(id).filter((f) => ekte(slekt, f, id)).map(fodt),
    barn: slekt.barn(id).filter((b) => ekte(slekt, id, b)).map(fodt)
  });
}

/** Kan to fødselsrom gjelde samme person? (2 års slingring) */
export const romOverlapper = (a, b) => !a || !b || (a.max + 2 >= b.min && b.max + 2 >= a.min);

/**
 * Har de to hver sin far (eller mor) som tydelig er en annen person? Da er de ikke samme person.
 * `fa` og `fb` er lister med foreldre (personer eller felt fra en importblokk).
 */
export function ulikeForeldre(fa, fb) {
  for (const kjonn of ['m', 'k']) {
    const a = fa.filter((p) => p && p.kjonn === kjonn && normaliser(p.fornavn));
    const b = fb.filter((p) => p && p.kjonn === kjonn && normaliser(p.fornavn));
    if (a.length !== 1 || b.length !== 1) continue;
    if (a[0].id && a[0].id === b[0].id) continue;
    if (!kanVaereSamme({ ...a[0], id: null }, { ...b[0], id: null })) return true;
  }
  return false;
}

/** Likt fullt navn og lik fødselsdato helt ned på dagen: så like at familien ikke skal skille dem */
export function heltLike(a, b) {
  const navn = (p) => normaliser([p.fornavn, p.mellomnavn, p.etternavn].filter(Boolean).join(' '));
  return !!navn(a) && navn(a) === navn(b) && /^\d{4}-\d{2}-\d{2}$/.test(a.fodt || '') && a.fodt === b.fodt;
}

/** Er `forfar` en forfar (forelder, besteforelder …) til `id`? */
export function erForfar(slekt, forfar, id) {
  const sett = new Set([id]);
  const ko = [id];
  while (ko.length) {
    for (const f of slekt.foreldre(ko.pop())) {
      if (f === forfar) return true;
      if (!sett.has(f)) {
        sett.add(f);
        ko.push(f);
      }
    }
  }
  return false;
}

/** Begynnelsen av et navn, med gamle skrivemåter gjort like: «Christen» og «Kristen», «Wilhelm» og «Vilhelm» */
const navnestamme = (ord) => ord.replace(/^ch/, 'k').replace(/^c/, 'k').replace(/^w/, 'v');

/**
 * Har `p` et farsnavn som tydelig ikke passer med faren til `q`? Ole Larsen er ikke sønn av Mons.
 * Romslig med vilje: like to første bokstaver er nok til at navnene kan være det samme (Jon og Johannes).
 */
function annenFar(slekt, p, q) {
  const navn = farsnavn(p);
  const far = slekt.foreldre(q.id).filter((f) => ekte(slekt, f, q.id)).map((f) => slekt.byId.get(f)).find((f) => f.kjonn === 'm' && !f.ukjent);
  if (!navn || !far) return false;
  const stamme = navnestamme(navn.replace(ER_FARSNAVN, ''));
  const navnene = normaliser(`${far.fornavn || ''} ${far.andreNavn || ''}`).split(' ').filter((o) => o.length > 1).map(navnestamme);
  if (stamme.length < 2 || !navnene.length) return false;
  return !navnene.some((o) => o.slice(0, 2) === stamme.slice(0, 2) || avstand(o, stamme) <= 1);
}

/** Døde `p` som barn? Da er det ikke den samme som en med ektefelle eller egne barn. */
function dodeSomBarn(p) {
  const fodt = s(p.fodt);
  const dod = s(p.dod);
  return !!fodt && !!dod && dod.max - fodt.min < YNGST_FORELDER;
}
const harEgenFamilie = (slekt, id) => slekt.barneKanter(id).length > 0 || slekt.partnerKanter(id).length > 0;

/**
 * Kan `a` og `b` i treet være samme person? Navn, kjønn og fødselsår (kanVaereSamme), og i tillegg
 * det familien forteller: levetid ut fra foreldre, barn og dødsår (ikke 100 år fra hverandre),
 * at farene eller mødrene ikke er tydelig forskjellige (også når bare den ene har en far i treet og
 * den andre har et farsnavn), at den ene ikke er forfar til den andre, og at ingen døde som barn
 * mens den andre stiftet familie.
 */
export function kanVaereSammeITreet(slekt, a, b, rom = (id) => fodselsromITreet(slekt, id)) {
  if (!kanVaereSamme(a, b) || ulikeFarsnavn(a, b)) return false;
  if (!romOverlapper(rom(a.id), rom(b.id))) return false;
  const foreldre = (p) => slekt.foreldre(p.id).filter((f) => ekte(slekt, f, p.id)).map((f) => slekt.byId.get(f));
  if (!heltLike(a, b) && ulikeForeldre(foreldre(a), foreldre(b))) return false;
  if (erForfar(slekt, a.id, b.id) || erForfar(slekt, b.id, a.id)) return false;
  if ((dodeSomBarn(a) && harEgenFamilie(slekt, b.id)) || (dodeSomBarn(b) && harEgenFamilie(slekt, a.id))) return false;
  if (!heltLike(a, b) && (annenFar(slekt, a, b) || annenFar(slekt, b, a))) return false;
  return true;
}

// ---------------- Hvem ser hvem ----------------

/**
 * Hvem et medlem ser (samme regel som synlige_ider i supabase/oppsett.sql): forfedrene til `megId`
 * gjennom biologiske og adopterte foreldre, alle som stammer fra dem, partnerne til alle disse, og
 * personer `brukerId` selv har lagt inn. Partnernes familie er ikke med. `ekstra` er personer admin
 * har gitt medlemmet slekta til; de regnes med på samme måte som `megId`. Gir et Set med id-er.
 */
export function synligeIder(personer, relasjoner, megId, brukerId = null, ekstra = []) {
  const blod = (r) => r.type === 'forelder' && (r.variant === 'biologisk' || r.variant === 'adoptiv');
  const opp = new Map();
  const ned = new Map();
  const legg = (kart, a, b) => (kart.get(a) || kart.set(a, []).get(a)).push(b);
  for (const r of relasjoner) {
    if (!blod(r)) continue;
    legg(opp, r.til, r.fra);
    legg(ned, r.fra, r.til);
  }
  const gaa = (start, kart) => {
    const sett = new Set(start);
    const ko = [...start];
    while (ko.length) {
      for (const y of kart.get(ko.pop()) || []) {
        if (!sett.has(y)) {
          sett.add(y);
          ko.push(y);
        }
      }
    }
    return sett;
  };
  const finnes = new Set(personer.filter((p) => !p.slettet).map((p) => p.id));
  const start = [megId, ...ekstra].filter((id) => id && finnes.has(id));
  const slekt = gaa(gaa(start, opp), ned);
  const ut = new Set(slekt);
  for (const r of relasjoner) {
    if (r.type !== 'partner') continue;
    if (slekt.has(r.fra)) ut.add(r.til);
    if (slekt.has(r.til)) ut.add(r.fra);
  }
  if (brukerId) for (const p of personer) if (p.opprettetAv === brukerId) ut.add(p.id);
  return ut;
}

/** Nøkkel for et par av personer, lik uansett rekkefølge */
export const parNokkel = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * Par av personer som kanskje er samme person. To som er direkte koblet
 * (forelder/barn eller partnere) er ikke samme person, og heller ikke to som er født
 * langt fra hverandre (også regnet ut fra familien) eller har tydelig ulike foreldre.
 * `avvist` er par (parNokkel) som allerede er sjekket og ikke er samme person.
 */
export function finnDuplikater(personer, slekt = null, avvist = null) {
  const koblet = new Set();
  if (slekt) for (const r of slekt.relasjoner) koblet.add(`${r.fra}|${r.til}`).add(`${r.til}|${r.fra}`);
  const romKart = new Map();
  const rom = (id) => {
    if (!romKart.has(id)) romKart.set(id, fodselsromITreet(slekt, id));
    return romKart.get(id);
  };
  const ut = [];
  const kjente = personer.filter((p) => !p.ukjent);
  // Bare par med like (eller nesten like) fornavn kan være samme person, så vi grupperer på fornavnet
  // først i stedet for å sammenligne alle med alle. Gir samme par, i samme rekkefølge, mye raskere.
  const grupper = new Map();
  kjente.forEach((p, i) => {
    const fornavn = normaliser(p.fornavn).split(' ')[0];
    if (!fornavn) return;
    if (!grupper.has(fornavn)) grupper.set(fornavn, []);
    grupper.get(fornavn).push(i);
  });
  const navn = [...grupper.keys()];
  const kandidater = [];
  for (let x = 0; x < navn.length; x++) {
    for (let y = x; y < navn.length; y++) {
      if (x !== y && !likeOrd(navn[x], navn[y])) continue;
      const gx = grupper.get(navn[x]);
      const gy = grupper.get(navn[y]);
      for (const i of gx) for (const j of gy) if (x !== y ? i !== j : i < j) kandidater.push(i < j ? [i, j] : [j, i]);
    }
  }
  kandidater.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  for (const [i, j] of kandidater) {
    {
      const [a, b] = [kjente[i], kjente[j]];
      if (koblet.has(`${a.id}|${b.id}`)) continue;
      if (avvist && avvist.has(parNokkel(a.id, b.id))) continue;
      if (!kanVaereSamme(a, b) || ulikeFarsnavn(a, b)) continue;
      if (slekt && !kanVaereSammeITreet(slekt, a, b, rom)) continue;
      // Søsken har ofte navn som ligner (Anne og Anna): da må fornavnet være helt likt
      const fellesForelder = slekt && slekt.foreldre(a.id).some((f) => slekt.foreldre(b.id).includes(f));
      if (fellesForelder && normaliser(a.fornavn) !== normaliser(b.fornavn)) continue;
      ut.push([a, b]);
    }
  }
  return ut;
}

// ---------------- Hvem henger sammen ----------------

function naabolag(slekt, id) {
  return [
    ...slekt.foreldreKanter(id).map((k) => k.fra),
    ...slekt.barneKanter(id).map((k) => k.til),
    ...slekt.partnerKanter(id).map((k) => (k.fra === id ? k.til : k.fra))
  ];
}

function naar(slekt, fra, utenom) {
  const sett = new Set([fra]);
  const ko = [fra];
  while (ko.length) {
    const x = ko.pop();
    for (const y of naabolag(slekt, x)) {
      if (y === utenom || sett.has(y)) continue;
      sett.add(y);
      ko.push(y);
    }
  }
  return sett;
}

/** Hvem mister kontakten med `fraId` hvis `fjernId` slettes? */
export function frakobletVed(slekt, fjernId, fraId) {
  if (!fraId || fraId === fjernId || !slekt.byId.has(fraId)) return [];
  const for_ = naar(slekt, fraId, null);
  const etter = naar(slekt, fraId, fjernId);
  return [...for_].filter((id) => id !== fjernId && !etter.has(id));
}
