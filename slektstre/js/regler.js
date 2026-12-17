// Regler som gjelder både i demoen og i databasen: hvem kan endre hva, hvilke koblinger som
// er lov, og ting som ser rart ut (mor yngre enn barnet, mulige duplikater …).
import { spenn } from './dato.js';
import { aarKort } from './person.js';

// ---------------- Tilgang ----------------

export const erAdmin = (meg) => !!meg && meg.rolle === 'admin';

/** Admin kan endre alt. Andre kan endre sin egen karakter og personer de selv har lagt til (uten egen bruker). */
export function kanRedigere(meg, p) {
  if (!p || !meg) return false;
  return erAdmin(meg) || (!!p.brukerId && p.brukerId === meg.brukerId) ||
    (!p.brukerId && p.opprettetAv === meg.brukerId);
}

/** Som over, men ingen kan slette sin egen karakter */
export function kanSlette(meg, p) {
  if (!p || !meg || (p.brukerId && p.brukerId === meg.brukerId)) return false;
  return erAdmin(meg) || (!p.brukerId && p.opprettetAv === meg.brukerId);
}

/**
 * Du kan koble sammen personer du kan redigere. I tillegg kan du legge til partneren din
 * som forelder til barna dine. `hent(id)` gir personen (også nye som ikke er lagret ennå).
 */
export function kanEndreRelasjon(meg, slekt, type, fra, til, hent = (id) => slekt.byId.get(id)) {
  if (erAdmin(meg)) return true;
  if (kanRedigere(meg, hent(fra)) && kanRedigere(meg, hent(til))) return true;
  const megId = meg && meg.personId;
  if (type === 'forelder' && megId && kanRedigere(meg, hent(til)) &&
      slekt.partnerKant(fra, megId) && slekt.foreldreKanter(til).some((k) => k.fra === megId)) return true;
  return false;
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

/**
 * Par av personer som kanskje er samme person. To som er direkte koblet
 * (forelder/barn eller partnere) er ikke samme person.
 */
export function finnDuplikater(personer, slekt = null) {
  const koblet = new Set();
  if (slekt) for (const r of slekt.relasjoner) koblet.add(`${r.fra}|${r.til}`).add(`${r.til}|${r.fra}`);
  const ut = [];
  const kjente = personer.filter((p) => !p.ukjent);
  for (let i = 0; i < kjente.length; i++) {
    for (let j = i + 1; j < kjente.length; j++) {
      const [a, b] = [kjente[i], kjente[j]];
      if (koblet.has(`${a.id}|${b.id}`)) continue;
      if (!kanVaereSamme(a, b) || ulikeFarsnavn(a, b)) continue;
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
