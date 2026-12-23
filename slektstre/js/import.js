// Import av funn fra slektsgransking: en blokk i fast format (se IMPORT.md) blir til en plan
// som kan vises og krysses av før noe lagres. Ingen DOM her, så det kan testes for seg.
import { byggSlekt } from './relasjoner.js';
import { fyllUt, fulltNavn, navnMedAar, alleNavn, iSted } from './person.js';
import { tolkDato, spenn, visDato, visDatoISetning } from './dato.js';
import { sjekkRelasjon, kanVaereSamme, ulikeFarsnavn, ER_FARSNAVN, fodselsrom, fodselsromITreet, romOverlapper, ulikeForeldre } from './regler.js';

export const FORMAT = 'slektsimport';

const NAVNEFELT = ['fornavn', 'mellomnavn', 'etternavn', 'fodenavn', 'andreNavn'];
const TEKSTFELT = [...NAVNEFELT, 'fodested', 'dodssted', 'bosted', 'yrke', 'hobbyer'];
const DATOFELT = ['fodt', 'dod'];
/** Felt som «rett» kan bytte ut tekst i */
export const RETTBARE = [...TEKSTFELT, 'historie', 'kilder'];
/** Feltene i den rekkefølgen de vises */
export const IMPORTFELT = ['fornavn', 'mellomnavn', 'etternavn', 'fodenavn', 'andreNavn', 'kjonn', 'fodt', 'fodested',
  'dod', 'dodssted', 'erDod', 'bosted', 'yrke', 'hobbyer'];
export const FELTNAVN = {
  fornavn: 'Fornavn', mellomnavn: 'Mellomnavn', etternavn: 'Etternavn', fodenavn: 'Født som', andreNavn: 'Andre navn',
  kjonn: 'Kjønn', fodt: 'Født', dod: 'Død', erDod: 'Død', fodested: 'Fødested', dodssted: 'Dødssted', bosted: 'Bosted',
  yrke: 'Yrke', hobbyer: 'Interesser', historie: 'Historie', kilder: 'Kilder'
};
const KJONN = { m: 'm', mann: 'm', gutt: 'm', k: 'k', kvinne: 'k', jente: 'k', a: 'a', annet: 'a' };
const KJONN_TEKST = { m: 'mann', k: 'kvinne', a: 'annet' };
const VARIANTER = {
  forelder: { biologisk: 'biologisk', bio: 'biologisk', adoptiv: 'adoptiv', adoptert: 'adoptiv', ste: 'ste', steforelder: 'ste', foster: 'foster' },
  partner: { gift: 'gift', samboer: 'samboer', samboere: 'samboer', kjaerester: 'kjaerester', kjærester: 'kjaerester', partner: 'partner', forlovet: 'forlovet', forlovede: 'forlovet' }
};
const AVSLUTTET = { skilt: 'skilt', skilsmisse: 'skilt', separert: 'separert', brudd: 'brudd', 'slo opp': 'brudd' };
/** Vedlegg: bilde, avisutklipp eller dokument */
const VEDLEGGTYPER = {
  bilde: 'bilde', foto: 'bilde', fotografi: 'bilde', portrett: 'bilde',
  avis: 'avis', avisutklipp: 'avis', utklipp: 'avis', annonse: 'avis', artikkel: 'avis',
  dokument: 'dokument', brev: 'dokument', attest: 'dokument', kirkebok: 'dokument', protokoll: 'dokument'
};
export const VEDLEGGNAVN = { bilde: 'Bilde', avis: 'Avisutklipp', dokument: 'Dokument' };
const erUrl = (s) => /^https?:\/\/\S+$/i.test(s);

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();
const tekst = (v) => (v == null ? '' : String(v).trim());
const kantNokkel = (type, a, b) => (type === 'partner' ? `p|${[a, b].sort().join('|')}` : `f|${a}|${b}`);

// ---------------- Lese blokken ----------------

/** Finner JSON-objektet i teksten, også om det står i en kodeblokk med tekst rundt */
function finnJson(t) {
  const s = String(t || '');
  const start = s.indexOf('{');
  const slutt = s.lastIndexOf('}');
  if (start < 0 || slutt < start) return { feil: 'Fant ingen importblokk. Lim inn teksten som begynner med { og slutter med }.' };
  try {
    return { data: JSON.parse(s.slice(start, slutt + 1)) };
  } catch (e) {
    return { feil: `Blokken er ikke gyldig JSON: ${e.message}` };
  }
}

function lesDato(verdi, hva, advarsler) {
  if (verdi == null || verdi === '') return null;
  const r = tolkDato(String(verdi));
  if (r.feil) {
    advarsler.push(`${hva}: ${r.feil}`);
    return undefined;
  }
  return r.kode;
}

function lesKilder(v) {
  const linjer = Array.isArray(v) ? v : String(v ?? '').split('\n');
  return linjer.map((l) => tekst(l)).filter(Boolean);
}

/**
 * «rett»: [{ felt, fra, til }] bytter ut teksten `fra` med `til` (tom = fjern) i et felt hos en person
 * som finnes. `fra` brukes nøyaktig som den står, også mellomrom.
 */
function lesRett(v, navn, advarsler) {
  if (v == null) return [];
  const ut = [];
  for (const r of Array.isArray(v) ? v : [v]) {
    const felt = r && typeof r === 'object' ? String(r.felt ?? '').trim() : '';
    if (!RETTBARE.includes(felt)) {
      advarsler.push(`${navn}: kan ikke rette feltet «${felt || '(mangler)'}». Bruk ett av ${RETTBARE.join(', ')}.`);
      continue;
    }
    if (typeof r.fra !== 'string' || !r.fra.trim()) {
      advarsler.push(`${navn}: «rett» i ${FELTNAVN[felt].toLowerCase()} mangler teksten som skal byttes ut («fra»).`);
      continue;
    }
    ut.push({ felt, fra: r.fra, til: typeof r.til === 'string' ? r.til : '' });
  }
  return ut;
}

/**
 * Leser og rydder blokken. Gir { feil } hvis den ikke kan brukes, ellers
 * { personer, koblinger, vedlegg, merknad, advarsler }.
 */
export function lesImport(t) {
  const { data, feil } = finnJson(t);
  if (feil) return { feil };
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { feil: 'Blokken må være et objekt med «personer» og «koblinger».' };
  if (!(FORMAT in data)) return { feil: `Dette ser ikke ut som en importblokk: «"${FORMAT}": 1» mangler øverst.` };
  if (Number(data[FORMAT]) !== 1) return { feil: `Kjenner ikke versjon ${data[FORMAT]} av formatet. Denne siden leser versjon 1.` };
  const advarsler = [];
  const personer = [];
  const refs = new Set();
  (Array.isArray(data.personer) ? data.personer : []).forEach((rå, i) => {
    if (!rå || typeof rå !== 'object') return;
    let ref = tekst(rå.ref) || `person-${i + 1}`;
    if (refs.has(ref)) {
      advarsler.push(`To personer har ref «${ref}». Den andre heter nå «${ref}-${i + 1}».`);
      ref = `${ref}-${i + 1}`;
    }
    refs.add(ref);
    const navn = [rå.fornavn, rå.etternavn].map(tekst).filter(Boolean).join(' ') || ref;
    const felt = {};
    for (const f of TEKSTFELT) if (tekst(rå[f])) felt[f] = tekst(rå[f]);
    if (tekst(rå.kjonn)) {
      const k = KJONN[norm(rå.kjonn)];
      if (k) felt.kjonn = k;
      else advarsler.push(`${navn}: forstår ikke kjønn «${rå.kjonn}» (bruk m, k eller a).`);
    }
    for (const f of DATOFELT) {
      const kode = lesDato(rå[f], `${navn}, ${FELTNAVN[f].toLowerCase()}`, advarsler);
      if (kode) felt[f] = kode;
    }
    if (rå.erDod === true || rå.dod === true) felt.erDod = true;
    const rett = lesRett(rå.rett, navn, advarsler);
    if (rett.length && !tekst(rå.finn) && !tekst(rå.id)) advarsler.push(`${navn}: «rett» virker bare på personer som finnes i treet (bruk finn eller id).`);
    const kjente = new Set(['ref', 'id', 'finn', 'historie', 'kilder', 'erDod', 'kjonn', 'rett', ...TEKSTFELT, ...DATOFELT]);
    const ukjente = Object.keys(rå).filter((k) => !kjente.has(k));
    if (ukjente.length) advarsler.push(`${navn}: ukjente felt blir ikke lagt inn: ${ukjente.join(', ')}.`);
    personer.push({
      ref, id: tekst(rå.id) || null, finn: tekst(rå.finn) || null, felt,
      historie: tekst(rå.historie) || null, kilder: lesKilder(rå.kilder), rett
    });
  });
  if (!personer.length) return { feil: 'Blokken har ingen personer.' };

  const koblinger = [];
  (Array.isArray(data.koblinger) ? data.koblinger : []).forEach((rå, i) => {
    if (!rå || typeof rå !== 'object') return;
    const type = norm(rå.type);
    const nr = `Kobling ${i + 1}`;
    let fra;
    let til;
    if (type === 'forelder') {
      fra = tekst(rå.forelder ?? rå.fra);
      til = tekst(rå.barn ?? rå.til);
    } else if (type === 'partner') {
      fra = tekst(rå.a ?? rå.fra);
      til = tekst(rå.b ?? rå.til);
    } else {
      advarsler.push(`${nr}: ukjent type «${rå.type}» (bruk forelder eller partner).`);
      return;
    }
    const mangler = [fra, til].filter((r) => !refs.has(r));
    if (mangler.length) {
      advarsler.push(`${nr}: finner ingen person med ref ${mangler.map((r) => `«${r}»`).join(' og ')}.`);
      return;
    }
    const k = { nr: i + 1, type, fra, til };
    if (tekst(rå.variant)) {
      const v = VARIANTER[type][norm(rå.variant)];
      if (v) k.variant = v;
      else advarsler.push(`${nr}: ukjent variant «${rå.variant}».`);
    }
    if (tekst(rå.sikkerhet)) k.sikkerhet = norm(rå.sikkerhet) === 'usikker' ? 'usikker' : 'sikker';
    if (type === 'partner') {
      for (const f of ['start', 'slutt']) {
        const kode = lesDato(rå[f], `${nr}, ${f === 'start' ? 'fra' : 'til'}`, advarsler);
        if (kode) k[f] = kode;
      }
      if (tekst(rå.avsluttet)) {
        const a = AVSLUTTET[norm(rå.avsluttet)];
        if (a) k.avsluttet = a;
        else advarsler.push(`${nr}: forstår ikke «${rå.avsluttet}» (bruk skilt, separert eller brudd).`);
      }
    }
    if (tekst(rå.kilde)) k.kilde = tekst(rå.kilde);
    if (tekst(rå.merknad)) k.merknad = tekst(rå.merknad);
    koblinger.push(k);
  });

  const vedlegg = [];
  (Array.isArray(data.vedlegg) ? data.vedlegg : []).forEach((rå, i) => {
    if (!rå || typeof rå !== 'object') return;
    const nr = `Vedlegg ${i + 1}`;
    const person = tekst(rå.person);
    if (!refs.has(person)) {
      advarsler.push(`${nr}: finner ingen person med ref «${person || '(mangler)'}».`);
      return;
    }
    const ogsa = [];
    for (const r of (Array.isArray(rå.ogsa) ? rå.ogsa : rå.ogsa ? [rå.ogsa] : []).map(tekst).filter(Boolean)) {
      if (!refs.has(r)) advarsler.push(`${nr}: finner ingen person med ref «${r}» (i «ogsa»).`);
      else if (r !== person && !ogsa.includes(r)) ogsa.push(r);
    }
    let type = 'dokument';
    if (tekst(rå.type)) {
      type = VEDLEGGTYPER[norm(rå.type)];
      if (!type) {
        advarsler.push(`${nr}: ukjent type «${rå.type}» (bruk bilde, avis eller dokument). Det blir et dokument.`);
        type = 'dokument';
      }
    }
    const url = (felt) => {
      const v = tekst(rå[felt]);
      if (v && !erUrl(v)) {
        advarsler.push(`${nr}: «${felt}» må være en adresse som begynner med https://.`);
        return null;
      }
      return v || null;
    };
    const lenke = url('lenke');
    const fil = url('fil');
    if (!lenke && !fil) {
      advarsler.push(`${nr}: trenger «lenke» eller «fil».`);
      return;
    }
    const dato = lesDato(rå.dato, `${nr}, dato`, advarsler) || null;
    const kjente = new Set(['person', 'ogsa', 'type', 'tekst', 'tittel', 'dato', 'kilde', 'lenke', 'fil']);
    const ukjente = Object.keys(rå).filter((k) => !kjente.has(k));
    if (ukjente.length) advarsler.push(`${nr}: ukjente felt blir ikke lagt inn: ${ukjente.join(', ')}.`);
    vedlegg.push({ nr: i + 1, person, ogsa, type, tekst: tekst(rå.tekst ?? rå.tittel) || null, dato, kilde: tekst(rå.kilde) || null, lenke, fil });
  });
  return { personer, koblinger, vedlegg, merknad: tekst(data.merknad) || null, advarsler };
}

// ---------------- Farsnavn som mellomnavn ----------------

const sisteOrd = (t) => tekst(t).split(/\s+/).pop() || '';

/** Personer der farsnavnet står som mellomnavn og etternavnet er tomt («Ola» «Hansen» «») */
export function farsnavnSomMellomnavn(imp) {
  return imp.personer.filter((ip) => !tekst(ip.felt.etternavn) && ER_FARSNAVN.test(sisteOrd(ip.felt.mellomnavn)));
}

/**
 * Samme import, men med farsnavnet flyttet fra mellomnavn til etternavn for de personene
 * `farsnavnSomMellomnavn` finner. Resten av mellomnavnet blir stående («Marie Olsdotter» → «Marie» + «Olsdotter»).
 */
export function flyttFarsnavn(imp) {
  const refs = new Set(farsnavnSomMellomnavn(imp).map((ip) => ip.ref));
  return {
    ...imp,
    personer: imp.personer.map((ip) => {
      if (!refs.has(ip.ref)) return ip;
      const ord = tekst(ip.felt.mellomnavn).split(/\s+/);
      const felt = { ...ip.felt, etternavn: ord.pop() };
      if (ord.length) felt.mellomnavn = ord.join(' ');
      else delete felt.mellomnavn;
      return { ...ip, felt, flyttet: true };
    })
  };
}

// ---------------- Finne personen i treet ----------------

/** Navn fra importen, til visning: «Kari Nordmann (f. 1945)» */
export function importNavn(imp) {
  const p = fyllUt({ ...imp.felt });
  return p.ukjent ? (imp.finn || imp.ref) : navnMedAar(p);
}

const ogListe = (navn) => (navn.length > 1 ? `${navn.slice(0, -1).join(', ')} og ${navn[navn.length - 1]}` : navn[0] || '');

/** «Født 1938 på Voss, død 3. november 2015» (uten alder, så det er lett å sammenligne) */
function livKort(p) {
  const del = (ord, dato, sted) => (dato || sted
    ? [ord, dato ? visDatoISetning(dato) : null, sted ? iSted(sted) : null].filter(Boolean).join(' ') : '');
  const t = [del('født', p.fodt, p.fodested), del('død', p.dod, p.dodssted) || (p.erDod ? 'død' : '')].filter(Boolean).join(', ');
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

function omPerson(p, foreldre, partnere) {
  const deler = [livKort(p)];
  if (foreldre.length) deler.push(`${foreldre.length > 1 ? 'Foreldre' : 'Forelder'}: ${ogListe(foreldre)}`);
  if (partnere.length) deler.push(`${partnere.length > 1 ? 'Partnere' : 'Partner'}: ${ogListe(partnere)}`);
  return deler.filter(Boolean);
}

/**
 * Det blokken sier om en person, til å sammenligne med treet:
 * ['Født ca. 1850 på Voss', 'Foreldre: Ola Nordmann og Kari Hansen']
 */
export function omImportert(imp, ip) {
  const navnPaa = (ref) => {
    const q = imp.personer.find((x) => x.ref === ref);
    if (!q) return null;
    const p = fyllUt({ ...q.felt });
    return p.ukjent ? (q.finn || null) : p.navn;
  };
  const foreldre = imp.koblinger.filter((k) => k.type === 'forelder' && k.til === ip.ref).map((k) => navnPaa(k.fra));
  const partnere = imp.koblinger.filter((k) => k.type === 'partner' && (k.fra === ip.ref || k.til === ip.ref))
    .map((k) => navnPaa(k.fra === ip.ref ? k.til : k.fra));
  return omPerson(fyllUt({ ...ip.felt }), foreldre.filter(Boolean), partnere.filter(Boolean));
}

/** Det samme for en person i treet */
export function omITreet(slekt, p) {
  const navn = (id) => {
    const q = slekt.byId.get(id);
    return q && !q.ukjent ? q.navn : null;
  };
  return omPerson(p, slekt.foreldre(p.id).map(navn).filter(Boolean), slekt.partnere(p.id).map(navn).filter(Boolean));
}

/** Ordene i «finn» uten årstall og småord: «Kari Hansen f. 1945» → [kari, hansen] */
const finnOrd = (finn) => norm(String(finn).replace(/\d{4}/g, ' ').replace(/[(),.]/g, ' '))
  .split(' ').filter((o) => o.length > 1 && !['f', 'd', 'født', 'død', 'ca'].includes(o));

function finnTreff(finn, p) {
  if (!finn) return false;
  const aar = finn.match(/(1[5-9]\d\d|20\d\d)/);
  const ord = finnOrd(finn);
  if (!ord.length) return false;
  const navn = new Set(norm(alleNavn(p)).split(' '));
  if (!ord.every((o) => navn.has(o))) return false;
  if (aar && p.fodt) {
    const s = spenn(p.fodt);
    const a = Number(aar[1]);
    if (s && (a + 2 < s.min || a - 2 > s.max)) return false;
  }
  return true;
}

/** Foreldre og barn til `ref` i blokken (feltene deres) */
function familieIBlokken(blokk, ref) {
  const felt = (r) => (blokk.personer.find((x) => x.ref === r) || {}).felt;
  const forelder = blokk.koblinger.filter((k) => k.type === 'forelder' && (!k.variant || k.variant === 'biologisk' || k.variant === 'adoptiv'));
  return {
    foreldre: forelder.filter((k) => k.til === ref).map((k) => felt(k.fra)).filter(Boolean),
    barn: forelder.filter((k) => k.fra === ref).map((k) => felt(k.til)).filter(Boolean)
  };
}

/**
 * Personer i treet som kan være den samme, best først: [{ person, poeng, sikker, svak }].
 * `sikker`: «finn» peker på personen, fullt navn og fødselsår er like, eller fødselsdatoen er
 * lik helt ned på dagen. Bare et sikkert treff kan velges av seg selv.
 * `svak`: ulike farsnavn og ingen felles etternavn, så det er trolig en annen person.
 * Med hele blokken (`blokk`) regnes også familien med: er personen født på en helt annen tid
 * (ut fra datoer, foreldre og barn), eller har tydelig en annen far eller mor, er det ikke et treff.
 */
export function kandidater(slekt, imp, blokk = null) {
  if (imp.id) return slekt.byId.has(imp.id) ? [{ person: slekt.byId.get(imp.id), poeng: 100, sikker: true, svak: false }] : [];
  const utkast = imp.felt;
  const familie = blokk ? familieIBlokken(blokk, imp.ref) : { foreldre: [], barn: [] };
  const rom = fodselsrom({ ...utkast, foreldre: familie.foreldre.map((f) => f.fodt), barn: familie.barn.map((b) => b.fodt) });
  const ut = [];
  for (const p of slekt.personer) {
    if (p.ukjent) continue;
    const navnLikt = !!norm(fulltNavn(utkast)) && norm(fulltNavn(utkast)) === norm(fulltNavn(p));
    const sammeDato = !!(utkast.fodt && p.fodt && utkast.fodt === p.fodt);
    // Familien: født på en helt annen tid, eller tydelig en annen far eller mor? Ikke ved lik fødselsdag.
    const familieOk = () => romOverlapper(rom, fodselsromITreet(slekt, p.id)) &&
      ((sammeDato && /^\d{4}-\d{2}-\d{2}$/.test(utkast.fodt)) ||
        !ulikeForeldre(familie.foreldre, slekt.foreldre(p.id).map((f) => slekt.byId.get(f))));
    const ligner = utkast.fornavn && kanVaereSamme(utkast, p) && familieOk();
    const finn = finnTreff(imp.finn, p);
    if (!ligner && !finn) continue;
    const sammeAar = !sammeDato && !!(utkast.fodt && p.fodt && String(utkast.fodt).slice(0, 4) === String(p.fodt).slice(0, 4));
    let poeng = finn ? 3 : 1;
    if (finn && finnOrd(imp.finn).join(' ') === norm(p.navn)) poeng += 3;
    if (navnLikt) poeng += 3;
    if (sammeDato) poeng += 3;
    else if (sammeAar) poeng += 2;
    if (utkast.fodenavn && norm(utkast.fodenavn) === norm(p.fodenavn)) poeng += 1;
    const svak = !finn && ulikeFarsnavn(utkast, p);
    const sammeDag = sammeDato && /^\d{4}-\d{2}-\d{2}$/.test(utkast.fodt);
    const sikker = !svak && (finn || (navnLikt && (sammeDato || sammeAar)) || sammeDag);
    ut.push({ person: p, poeng, sikker, svak });
  }
  return ut.sort((a, b) => b.sikker - a.sikker || a.svak - b.svak || b.poeng - a.poeng ||
    a.person.navn.localeCompare(b.person.navn, 'no'));
}

/**
 * Hva personen i importen bør bli: en id i treet, 'ny', eller 'velg' når admin må bestemme.
 * Importen velger aldri selv når den er i tvil: bare et sikkert treff som ingen andre ligner
 * like mye på, kobles av seg selv. Ligner noen uten at det er sikkert, må admin velge
 * «samme person» eller «ny person», også når det trolig er en annen person.
 */
export function standardMaal(liste, imp) {
  if (imp.id) return liste.length ? liste[0].person.id : 'ny';
  if (!liste.length) return 'ny';
  const [beste] = liste;
  if (!beste.sikker) return 'velg';
  const andre = liste.slice(1).filter((k) => !k.svak);
  if (!andre.length) return beste.person.id;
  if (beste.poeng >= 5 && andre.every((k) => k.poeng < beste.poeng)) return beste.person.id;
  return 'velg';
}

// ---------------- Planen ----------------

/** Sammenligner en dato i treet med en fra importen */
function sammenlignDato(naa, ny) {
  if (!naa) return 'tom';
  if (naa === ny) return 'lik';
  const a = spenn(naa);
  const b = spenn(ny);
  if (!a || !b) return 'konflikt';
  const overlapp = a.min <= b.max && b.min <= a.max;
  if (!overlapp) return 'konflikt';
  const bredde = (s) => s.max - s.min;
  if (bredde(b) < bredde(a) && b.min >= a.min - 0.001 && b.max <= a.max + 0.001) return 'presis';
  if (bredde(b) < bredde(a)) return 'konflikt';
  return 'lik';
}

const visVerdi = (felt, v) => {
  if (v == null || v === '') return '';
  if (felt === 'fodt' || felt === 'dod') return visDato(v);
  if (felt === 'kjonn') return KJONN_TEKST[v] || v;
  if (felt === 'erDod') return v ? 'ja' : 'nei';
  return String(v);
};

/** Tom verdi: ingenting å lagre */
const tomVerdi = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);

/**
 * Linjene for én person: hva som legges inn, og om det er krysset av fra før.
 * `endret` (Map nøkkel → verdi) er det brukeren har rettet i forhåndsvisningen; status regnes
 * fortsatt ut fra det som kom i blokken, så linjene ikke hopper rundt mens man skriver.
 */
function personLinjer(imp, p, endret = new Map()) {
  const linjer = [];
  const ny = !p;
  const verdiFor = (nokkel, original) => {
    const har = endret.has(nokkel);
    const verdi = har ? endret.get(nokkel) : original;
    return { verdi, original, endret: har && JSON.stringify(verdi) !== JSON.stringify(original) };
  };
  const statusFor = (felt, naa, verdi) => {
    if (ny) return 'ny';
    if (felt === 'erDod') return p.erDod || p.dod ? 'lik' : 'tom';
    if (DATOFELT.includes(felt)) return sammenlignDato(naa, verdi);
    if (!tekst(naa)) return 'tom';
    return norm(naa) === norm(verdi) ? 'lik' : 'konflikt';
  };
  for (const felt of IMPORTFELT) {
    const nokkel = `${imp.ref}|${felt}`;
    const naa = p ? p[felt] : null;
    if (!(felt in imp.felt)) {
      // Felt som ikke er med i blokken, kan fylles ut under «Rediger» (som i det vanlige skjemaet)
      if (felt === 'erDod' && (imp.felt.dod || (p && (p.erDod || p.dod)))) continue;
      const v = verdiFor(nokkel, felt === 'erDod' ? null : '');
      const verdi = felt === 'erDod' ? true : v.verdi;
      const status = tomVerdi(v.verdi) && felt !== 'erDod' ? (ny ? 'ny' : tekst(naa) ? 'konflikt' : 'tom') : statusFor(felt, naa, verdi);
      linjer.push({
        nokkel, felt, etikett: FELTNAVN[felt], status, ekstra: true,
        naa: visVerdi(felt, naa), ...v, verdi, ny: visVerdi(felt, verdi), naaVerdi: naa ?? null,
        standard: felt !== 'erDod' && !tomVerdi(verdi) && status !== 'konflikt' && status !== 'lik'
      });
      continue;
    }
    const original = imp.felt[felt];
    const status = statusFor(felt, naa, original);
    if (status === 'lik') continue;
    const v = verdiFor(nokkel, original);
    linjer.push({
      nokkel, felt, etikett: FELTNAVN[felt], status,
      naa: visVerdi(felt, naa), ny: visVerdi(felt, v.verdi), ...v, naaVerdi: naa ?? null,
      endret: v.endret || (!!imp.flyttet && felt === 'etternavn' && !endret.has(nokkel)),
      standard: status !== 'konflikt'
    });
  }
  const historieFinnes = imp.historie && p && norm(p.historie).includes(norm(imp.historie));
  if (!historieFinnes) {
    const nokkel = `${imp.ref}|historie`;
    const v = verdiFor(nokkel, imp.historie || '');
    linjer.push({
      nokkel, felt: 'historie', etikett: 'Historie', status: ny || !tekst(p.historie) ? 'ny' : 'tillegg',
      ny: v.verdi, ...v, ekstra: !imp.historie, standard: !tomVerdi(v.verdi)
    });
  }
  const har = new Set(String((p && p.kilder) || '').split('\n').map(norm).filter(Boolean));
  const nye = imp.kilder.filter((k) => !har.has(norm(k)));
  if (nye.length || !imp.kilder.length) {
    const nokkel = `${imp.ref}|kilder`;
    const v = verdiFor(nokkel, nye);
    linjer.push({
      nokkel, felt: 'kilder', etikett: 'Kilder', status: har.size ? 'tillegg' : 'ny',
      ny: v.verdi.join('\n'), ...v, ekstra: !imp.kilder.length, standard: !tomVerdi(v.verdi)
    });
  }
  // «rett»: bytt ut tekst som står i treet nå. Står den ikke der (lenger), er det ingenting å rette.
  if (p) {
    (imp.rett || []).forEach((r, i) => {
      const naa = String(p[r.felt] ?? '');
      const pos = naa.indexOf(r.fra);
      const finnes = pos >= 0;
      linjer.push({
        nokkel: `${imp.ref}|rett|${i}`, felt: r.felt, rett: r, etikett: FELTNAVN[r.felt], verdi: r,
        status: finnes ? 'rett' : 'borte', laast: !finnes, standard: finnes,
        foran: finnes ? utdrag(naa.slice(0, pos), -40) : '', bak: finnes ? utdrag(naa.slice(pos + r.fra.length), 40) : ''
      });
    });
  }
  return linjer;
}

/** Litt av teksten rundt det som rettes: de siste (n < 0) eller første n tegnene, på én linje */
function utdrag(t, n) {
  const en = t.replace(/\s+/g, ' ');
  if (n < 0) return en.length > -n ? `…${en.slice(n).replace(/^\S*\s/, '')}` : en;
  return en.length > n ? `${en.slice(0, n).replace(/\s\S*$/, '')}…` : en;
}

/** Rydder etter at noe er fjernet: doble mellomrom, mellomrom før tegn og tomme linjer */
function ryddTekst(t, felt) {
  if (felt === 'kilder') return t.split('\n').map((x) => x.trim()).filter(Boolean).join('\n');
  return t.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n').replace(/ +([.,;:!?])/g, '$1').replace(/\(\s*\)/g, '').trim();
}

/** Hva som faktisk lagres på personen, ut fra linjene som er krysset av */
export function endringFor(p, linjer, valgt) {
  const data = {};
  // Rettingene først, fra teksten som står i treet nå; tillegg kommer etter den rettede teksten
  for (const l of linjer) {
    if (!l.rett || !valgt(l)) continue;
    const foer = l.felt in data ? data[l.felt] : String((p && p[l.felt]) ?? '');
    data[l.felt] = ryddTekst(foer.split(l.rett.fra).join(l.rett.til), l.felt);
  }
  const naa = (felt) => (felt in data ? data[felt] : p && p[felt]);
  for (const l of linjer) {
    if (l.rett || !valgt(l) || tomVerdi(l.verdi)) continue;
    if (l.felt === 'historie') data.historie = tekst(naa('historie')) ? `${naa('historie').trim()}\n\n${l.verdi}` : l.verdi;
    else if (l.felt === 'kilder') data.kilder = [tekst(naa('kilder')), ...l.verdi].filter(Boolean).join('\n');
    else data[l.felt] = l.verdi;
  }
  for (const f of Object.keys(data)) if (data[f] === '') data[f] = null;
  return data;
}

const rolle = (kjonn) => (kjonn === 'm' ? 'far' : kjonn === 'k' ? 'mor' : 'forelder');
const PARTNERORD = { gift: 'gift', forlovet: 'forlovet', samboer: 'samboere', kjaerester: 'kjærester', partner: 'partnere' };

function koblingTekst(k, navn, kjonn) {
  if (k.type === 'forelder') {
    const v = k.variant && k.variant !== 'biologisk' ? ` (${k.variant === 'ste' ? 'steforelder' : k.variant})` : '';
    return `${navn(k.fra)} er ${rolle(kjonn(k.fra))} til ${navn(k.til)}${v}`;
  }
  const deler = [PARTNERORD[k.variant || 'gift']];
  if (k.start) deler.push(`fra ${visDato(k.start)}`);
  if (k.slutt) deler.push(`til ${visDato(k.slutt)}`);
  if (k.avsluttet) deler.push(k.avsluttet);
  return `${navn(k.fra)} og ${navn(k.til)}: ${deler.join(', ')}`;
}

/** «Avisutklipp «Bryllupsannonse» (20. september 1960) hos Kari Nordmann, også Ola Nordmann» */
function vedleggLinje(v, navnPaa) {
  const hva = `${VEDLEGGNAVN[v.type]}${v.tekst ? ` «${v.tekst}»` : ''}${v.dato ? ` (${visDato(v.dato)})` : ''}`;
  const hvem = `hos ${navnPaa(v.person)}${v.ogsa.length ? `, også ${v.ogsa.map(navnPaa).join(' og ')}` : ''}`;
  return `${hva} ${hvem}`;
}

const KOBLINGSFELT = { forelder: ['variant', 'sikkerhet', 'kilde', 'merknad'], partner: ['variant', 'sikkerhet', 'start', 'slutt', 'avsluttet', 'kilde', 'merknad'] };

/**
 * Lager planen. `valg.maal` (Map ref → id | 'ny' | 'hopp' | 'velg'), `valg.av` (Map nøkkel → bool)
 * og `valg.endret` (Map nøkkel → rettet verdi) er det brukeren har valgt.
 * `valg.vedlegg` er vedleggene som finnes i treet (så det som er lagt inn før, ikke kommer igjen).
 * Gir { personer, koblinger, vedlegg, antall, uklare, valgt }.
 */
export function byggPlan(slekt, imp, valg = {}) {
  const maalValg = valg.maal || new Map();
  const av = valg.av || new Map();
  const endret = valg.endret || new Map();
  const valgt = (l) => !l.laast && !(l.felt && tomVerdi(l.verdi)) && l.status !== 'lik' &&
    (av.has(l.nokkel) ? av.get(l.nokkel) : l.standard);

  const personer = imp.personer.map((ip) => {
    const liste = kandidater(slekt, ip, imp);
    // En oppføring med bare «rett» kan ikke bli en ny person: finnes hun ikke, hoppes hun over
    const bareRett = (ip.rett || []).length > 0 && !Object.keys(ip.felt).length && !ip.historie && !ip.kilder.length;
    let maal = maalValg.get(ip.ref) || standardMaal(liste, ip);
    if (bareRett && maal === 'ny' && !maalValg.has(ip.ref)) maal = 'hopp';
    const p = maal !== 'ny' && maal !== 'hopp' && maal !== 'velg' ? slekt.byId.get(maal) : null;
    const linjer = maal === 'hopp' || maal === 'velg' ? [] : personLinjer(ip, p, endret);
    return { ref: ip.ref, imp: ip, navn: importNavn(ip), kandidater: liste, maal, person: p, linjer, bareRett };
  });
  // To i importen som peker på samme person i treet
  const brukt = new Map();
  for (const pp of personer) {
    if (!pp.person) continue;
    if (brukt.has(pp.person.id)) pp.dobbel = brukt.get(pp.person.id);
    else brukt.set(pp.person.id, pp.navn);
  }

  // Tenkt tre: nye personer får midlertidige id-er, valgte felt er fylt inn
  // (en ny person uten noe avkrysset blir ikke laget)
  const idFor = new Map();
  const tenkte = [];
  for (const pp of personer) {
    if (pp.maal === 'ny' && pp.linjer.some(valgt)) {
      const id = `__imp-${pp.ref}__`;
      idFor.set(pp.ref, id);
      tenkte.push(fyllUt({ id, ...endringFor(null, pp.linjer, valgt) }));
    } else if (pp.person) idFor.set(pp.ref, pp.person.id);
  }
  // Feltene fra blokken med det brukeren har rettet
  const feltFor = (pp) => ({ ...pp.imp.felt, ...Object.fromEntries(pp.linjer.filter((l) => !l.rett && IMPORTFELT.includes(l.felt) && (!l.ekstra || valgt(l))).map((l) => [l.felt, l.verdi])) });
  const navnPaa = (ref) => {
    const pp = personer.find((x) => x.ref === ref);
    return pp.person ? pp.person.navn : (fulltNavn(feltFor(pp)) || pp.ref);
  };
  const kjonnPaa = (ref) => {
    const pp = personer.find((x) => x.ref === ref);
    const kjonn = feltFor(pp).kjonn;
    return pp.person ? (kjonn && !pp.person.kjonn ? kjonn : pp.person.kjonn) : kjonn;
  };

  let personerITre = [...slekt.personer, ...tenkte];
  let kanter = [...slekt.relasjoner];
  let g = byggSlekt(personerITre, kanter);
  const erstattet = new Map(); // «Ukjent» → person
  const flytt = (id) => erstattet.get(id) || id;
  let nr = 0;

  const koblinger = imp.koblinger.map((k) => {
    const linje = { nokkel: `k${k.nr}|${k.type}|${k.fra}|${k.til}`, k, tekst: koblingTekst(k, navnPaa, kjonnPaa) };
    const fra = idFor.get(k.fra);
    const til = idFor.get(k.til);
    if (!fra || !til) {
      const mangler = [k.fra, k.til].filter((r) => !idFor.has(r)).map((r) => personer.find((x) => x.ref === r));
      const uvalgt = mangler.filter((pp) => pp.maal === 'velg').map((pp) => pp.navn);
      if (uvalgt.length) return { ...linje, status: 'hopp', laast: true, grunn: `Venter på at du velger hvem ${uvalgt.join(' og ')} er.` };
      return { ...linje, status: 'hopp', laast: true, grunn: `${mangler.map((pp) => pp.navn).join(' og ')} legges ikke inn.` };
    }
    const [a, b] = [flytt(fra), flytt(til)];
    if (a === b) return { ...linje, status: 'feil', laast: true, grunn: 'Begge ender er samme person.' };
    const finnes = g.relasjoner.find((r) => kantNokkel(r.type, r.fra, r.til) === kantNokkel(k.type, a, b) &&
      (k.type === 'partner' || r.fra === a));
    if (finnes) {
      const fyll = {};
      const ulik = {};
      for (const f of KOBLINGSFELT[k.type]) {
        if (!(f in k)) continue;
        if (f === 'start' || f === 'slutt') {
          const st = sammenlignDato(finnes[f], k[f]);
          if (st === 'tom' || st === 'presis') fyll[f] = k[f];
          else if (st === 'konflikt') ulik[f] = k[f];
        } else if (finnes[f] == null || finnes[f] === '') fyll[f] = k[f];
        else if (norm(finnes[f]) !== norm(k[f])) ulik[f] = k[f];
      }
      const ut = { ...linje, kantId: finnes.id };
      if (Object.keys(fyll).length || Object.keys(ulik).length) {
        const deler = [];
        if (Object.keys(fyll).length) deler.push({ status: 'fyll', endring: fyll, standard: true });
        if (Object.keys(ulik).length) deler.push({ status: 'konflikt', endring: ulik, standard: false, naa: Object.fromEntries(Object.keys(ulik).map((f) => [f, finnes[f]])) });
        return { ...ut, status: 'finnes', deler: deler.map((d) => ({ ...d, nokkel: `${linje.nokkel}|${d.status}` })), standard: false, laast: true };
      }
      return { ...ut, status: 'finnes', laast: true, standard: false };
    }
    const ny = { id: `__ny-kant-${++nr}__`, type: k.type, fra: a, til: b, variant: k.variant || (k.type === 'forelder' ? 'biologisk' : 'gift') };
    let feil = sjekkRelasjon(g, ny);
    let erstatt = null;
    if (feil && k.type === 'forelder' && ny.variant === 'biologisk') {
      // Barnet har allerede to biologiske foreldre, og en av dem er «Ukjent»: bytt den ut
      const ukjente = g.foreldreKanter(b).filter((r) => r.variant === 'biologisk' && g.byId.get(r.fra).ukjent).map((r) => g.byId.get(r.fra));
      const kj = kjonnPaa(k.fra);
      const u = ukjente.find((x) => x.kjonn && x.kjonn === kj) || (ukjente.length === 1 && !ukjente[0].kjonn ? ukjente[0] : null);
      if (u && !erstattet.has(u.id)) {
        erstatt = u.id;
        feil = null;
      }
    }
    if (feil) return { ...linje, status: 'feil', laast: true, grunn: feil };
    const ut = { ...linje, status: erstatt ? 'erstatt' : 'ny', standard: true, erstatt, fra: a, til: b };
    if (valgt(ut)) {
      if (erstatt) {
        erstattet.set(erstatt, a);
        kanter = kanter.map((r) => ({ ...r, fra: flytt(r.fra), til: flytt(r.til) })).filter((r) => r.fra !== r.til);
        personerITre = personerITre.filter((p) => p.id !== erstatt);
        const sett = new Set();
        kanter = kanter.filter((r) => { const n = kantNokkel(r.type, r.fra, r.til); if (sett.has(n)) return false; sett.add(n); return true; });
        if (!kanter.some((r) => kantNokkel(r.type, r.fra, r.til) === kantNokkel('forelder', a, b))) kanter.push(ny);
      } else kanter.push({ ...ny, ...Object.fromEntries(KOBLINGSFELT[k.type].filter((f) => f in k).map((f) => [f, k[f]])) });
      g = byggSlekt(personerITre, kanter);
    }
    return ut;
  });

  // Vedlegg. Samme adresse hos samme person er allerede lagt inn (valg.vedlegg er det som finnes).
  const finnesVedlegg = valg.vedlegg || [];
  const vedlegg = (imp.vedlegg || []).map((v) => {
    const adresse = v.lenke || v.fil;
    const linje = { nokkel: `v${v.nr}|${v.person}|${adresse}`, v, tekst: vedleggLinje(v, navnPaa) };
    const id = idFor.get(v.person);
    if (!id) {
      const pp = personer.find((x) => x.ref === v.person);
      if (pp.maal === 'velg') return { ...linje, status: 'hopp', laast: true, grunn: `Venter på at du velger hvem ${pp.navn} er.` };
      return { ...linje, status: 'hopp', laast: true, grunn: `${pp.navn} legges ikke inn.` };
    }
    const borte = v.ogsa.filter((r) => !idFor.has(r)).map((r) => personer.find((x) => x.ref === r).navn);
    const finnes = !id.startsWith('__imp-') && finnesVedlegg.some((e) => e.lenke === adresse && (e.personId === id || (e.ogsa || []).includes(id)));
    if (finnes) return { ...linje, status: 'finnes', laast: true, standard: false };
    return { ...linje, status: 'ny', standard: true, grunn: borte.length ? `Gjelder ikke ${borte.join(' og ')}, som ikke legges inn.` : null };
  });

  // Tallene til knappen
  let antall = 0;
  for (const pp of personer) {
    const n = pp.linjer.filter(valgt).length;
    if (pp.maal === 'ny' && n) antall++;
    else antall += n;
  }
  for (const k of koblinger) {
    if (k.deler) antall += k.deler.filter(valgt).length;
    else if (valgt(k)) antall++;
  }
  for (const l of vedlegg) if (valgt(l)) antall++;
  const uklare = personer.filter((pp) => pp.maal === 'velg');
  return { personer, koblinger, vedlegg, antall, uklare, valgt };
}

/**
 * Legger inn det som er krysset av. `erstattUkjent(app, ukjentId, personId)` kommer fra redigeringen,
 * `hentFil(adresse, type)` (valgfri) henter en fil til et vedlegg og gir { fil, filtype }.
 * Fortsetter selv om noe feiler, og gir { gjort: [tekst], feil: [tekst], ider: Map(ref → id), berort: Set(id) }.
 */
export async function utforImport(app, plan, { erstattUkjent, hentFil = null }) {
  const { valgt } = plan;
  const gjort = [];
  const feil = [];
  const ider = new Map();
  const berort = new Set();
  const forsok = async (beskrivelse, fn, ...hvem) => {
    try {
      const svar = await fn();
      gjort.push(beskrivelse);
      hvem.forEach((id) => berort.add(id));
      return svar ?? true;
    } catch (e) {
      feil.push(`${beskrivelse}: ${e.message || e}`);
      return null;
    }
  };

  for (const pp of plan.personer) {
    if (pp.person) ider.set(pp.ref, pp.person.id);
    const linjer = pp.linjer.filter(valgt);
    if (pp.maal === 'ny') {
      if (!linjer.length) continue;
      const data = { erDod: false, ...endringFor(null, pp.linjer, valgt) };
      const lagret = await forsok(`La til ${pp.navn}`, () => app.api.lagrePerson(data));
      if (lagret) {
        ider.set(pp.ref, lagret.id);
        berort.add(lagret.id);
      }
    } else if (pp.person && linjer.length) {
      const data = endringFor(pp.person, pp.linjer, valgt);
      await forsok(`Oppdaterte ${pp.person.navn}: ${[...new Set(linjer.map((l) => l.etikett.toLowerCase()))].join(', ')}`,
        () => app.api.lagrePerson({ id: pp.person.id, ...data }), pp.person.id);
    }
  }

  const erstattet = new Map();
  const flytt = (id) => erstattet.get(id) || id;
  const laget = new Set(app.slekt.relasjoner.map((r) => kantNokkel(r.type, r.fra, r.til)));
  for (const k of plan.koblinger) {
    if (k.deler) {
      for (const d of k.deler) {
        if (!valgt(d)) continue;
        await forsok(`Oppdaterte koblingen ${k.tekst}`, () => app.api.lagreRelasjon({ id: k.kantId, ...d.endring }), ider.get(k.k.fra), ider.get(k.k.til));
      }
      continue;
    }
    if (!valgt(k)) continue;
    const fra = ider.get(k.k.fra);
    const til = ider.get(k.k.til);
    if (!fra || !til) {
      feil.push(`${k.tekst}: personen ble ikke lagt inn.`);
      continue;
    }
    if (k.status === 'erstatt') {
      const ok = await forsok(`${k.tekst} (erstattet «Ukjent»)`, () => erstattUkjent(app, k.erstatt, fra), fra, til);
      if (ok) erstattet.set(k.erstatt, fra);
      // Etter sammenslåingen kan koblingen allerede finnes; den lages under hvis ikke
      const alle = ok ? await app.api.hentRelasjoner() : [];
      for (const r of alle) laget.add(kantNokkel(r.type, r.fra, r.til));
      if (!ok || laget.has(kantNokkel('forelder', fra, til))) continue;
    }
    const [a, b] = [flytt(fra), flytt(til)];
    const n = kantNokkel(k.k.type, a, b);
    if (laget.has(n)) continue;
    // Databasen krever type; som i redigeringen er biologisk og gift standard
    const data = { type: k.k.type, fra: a, til: b, variant: k.k.type === 'forelder' ? 'biologisk' : 'gift' };
    for (const f of KOBLINGSFELT[k.k.type]) if (f in k.k) data[f] = k.k[f];
    const ok = await forsok(k.tekst, () => app.api.lagreRelasjon(data), a, b);
    if (ok) laget.add(n);
  }

  // Vedlegg: med «fil» hentes fila (hentFil). Går ikke det, lagres adressen som lenke.
  for (const l of plan.vedlegg || []) {
    if (!valgt(l)) continue;
    const v = l.v;
    const pid = ider.get(v.person);
    if (!pid) {
      feil.push(`${l.tekst}: personen ble ikke lagt inn.`);
      continue;
    }
    const ogsa = [...new Set(v.ogsa.map((r) => ider.get(r)).filter((x) => x && x !== pid))];
    let fil = {};
    let merk = '';
    if (v.fil && hentFil) {
      try {
        fil = await hentFil(v.fil, v.type);
      } catch (e) {
        merk = ' – fila kunne ikke hentes automatisk, så adressen er lagret som lenke';
      }
    } else if (v.fil) merk = ' – adressen er lagret som lenke';
    const felt = { type: v.type, tekst: v.tekst, dato: v.dato, kilde: v.kilde, lenke: v.lenke || v.fil, ogsa };
    await forsok(`${l.tekst}${merk}`, () => app.api.leggTilVedlegg(pid, { ...felt, ...fil }), pid, ...ogsa);
  }
  return { gjort, feil, ider, berort };
}
