// Skjema for å redigere en karakter eller legge til en ny person, med koblinger til familien.
import { h, initialer, skalerBilde, feilmelding, melding, stor } from './hjelp.js';
import { lukkKnapp, personBrikke } from './profil.js';
import { FORELDERTYPER, PARTNERFORMER, AVSLUTNING, byggSlekt } from './relasjoner.js';
import { tolkDato, visDato } from './dato.js';
import { navnMedAar, fulltNavn, fyllUt } from './person.js';
import { sjekkRelasjon, lignende, frakobletVed } from './regler.js';
import { lagVedleggRedigering } from './vedlegg.js';

const REL_TITTEL = {
  barn: 'Legg til barn',
  partner: 'Legg til partner',
  forelder: 'Legg til forelder',
  sosken: 'Legg til søsken'
};

// ---------------- Små byggeklosser ----------------

/** Tekstfelt for dato som forstår «ca. 1850», «1880-årene», «før 1900» … og viser hvordan det tolkes */
export function datofelt(id, etikett, kode, plassholder = 'f.eks. 1952, 14.03.1952 eller ca. 1850') {
  const input = h('input', { type: 'text', id, value: kode ? visDato(kode) : '', placeholder: plassholder, autocomplete: 'off' });
  const tolkning = h('p', { class: 'hint dato-tolkning', 'aria-live': 'polite' });
  const oppdater = () => {
    const r = tolkDato(input.value);
    input.setCustomValidity(r.feil || '');
    input.classList.toggle('ugyldig', !!r.feil);
    tolkning.classList.toggle('feil', !!r.feil);
    tolkning.textContent = r.feil || (r.kode && visDato(r.kode) !== input.value.trim() ? `Tolkes som: ${visDato(r.kode)}` : '');
  };
  input.addEventListener('input', oppdater);
  // Ved blur skrives datoen om til slik den tolkes. «Tolkes som» blir stående til neste endring,
  // ellers hopper alt under feltet opp, og et klikk på neste felt kan bomme.
  input.addEventListener('blur', () => {
    const r = tolkDato(input.value);
    if (r.kode) input.value = visDato(r.kode);
  });
  return {
    felt: h('div', { class: 'felt' }, h('label', { for: id }, etikett), input, tolkning),
    input,
    kode: () => tolkDato(input.value).kode || null,
    onEndring: (fn) => input.addEventListener('input', fn)
  };
}

export function valg(id, alternativer, verdi, attrs = {}) {
  return h('select', { id, ...attrs },
    Object.entries(alternativer).map(([v, tekst]) => h('option', { value: v, selected: v === (verdi ?? '') }, tekst)));
}

function personVelger(app, id, utelat, tom = '— Velg person —') {
  const personer = app.personer.filter((x) => !utelat.has(x.id))
    .sort((a, b) => (a.ukjent - b.ukjent) || a.navn.localeCompare(b.navn, 'no'));
  return h('select', { id, 'aria-label': tom.replace(/^— | —$/g, '') },
    h('option', { value: '' }, tom),
    personer.map((x) => h('option', { value: x.id }, navnMedAar(x))));
}

/**
 * Forhold, når de ble sammen, status og når det tok slutt.
 * «Til» vises bare når forholdet er avsluttet (skilt, separert, slått opp).
 */
function partnerFelter(prefiks, { variant = 'gift', start = null, slutt = null, avsluttet = null } = {}) {
  const form = valg(`${prefiks}-form`, PARTNERFORMER, variant);
  const status = valg(`${prefiks}-avsluttet`, { '': 'Fortsatt sammen', ...AVSLUTNING }, avsluttet || '');
  const fra = datofelt(`${prefiks}-start`, 'Sammen fra', start, 'f.eks. 1992 eller ca. 1950');
  const til = datofelt(`${prefiks}-slutt`, 'Til', slutt, 'f.eks. 2024');
  const lyttere = [];
  const oppdater = () => {
    til.felt.hidden = !status.value;
    lyttere.forEach((fn) => fn());
  };
  status.addEventListener('change', oppdater);
  oppdater();
  return {
    rad: h('div', { class: 'felt-rad' },
      h('div', { class: 'felt' }, h('label', { for: `${prefiks}-form` }, 'Forhold'), form),
      fra.felt,
      h('div', { class: 'felt' }, h('label', { for: `${prefiks}-avsluttet` }, 'Status'), status),
      til.felt),
    avsluttet: () => !!status.value,
    vedStatus: (fn) => lyttere.push(fn),
    verdier: () => ({
      variant: form.value,
      start: fra.kode(),
      slutt: status.value ? til.kode() : null,
      avsluttet: status.value || null
    })
  };
}

// ---------------- Slekta slik den blir, og «Ukjent» ----------------

const rolleOrd = (kjonn) => (kjonn === 'm' ? 'far' : kjonn === 'k' ? 'mor' : 'forelder');
const liste = (ord) => (ord.length <= 1 ? ord.join('') : `${ord.slice(0, -1).join(', ')} og ${ord[ord.length - 1]}`);
const ukjentNavn = (u) => (u.kjonn === 'm' ? '«Ukjent» far' : u.kjonn === 'k' ? '«Ukjent» mor' : '«Ukjent»');
const kantNokkel = (type, a, b) => (type === 'partner' ? `p|${[a, b].sort().join('|')}` : `f|${a}|${b}`);

let tenkteUkjente = 0;
let tenkteKanter = 0;
/** En «Ukjent» forelder som ikke er lagret ennå (lages når skjemaet lagres) */
function tenktUkjent(kjonn) {
  return fyllUt({ id: `__ukjent-${++tenkteUkjente}__`, kjonn: kjonn || null });
}
const erTenkt = (id) => typeof id === 'string' && id.startsWith('__');

/**
 * Slekta slik den blir når endringene er lagret: koblinger fjernet eller endret,
 * «Ukjent» byttet ut med en ekte person (`erstatt`: ukjent → person), nye koblinger og personer.
 * Koblinger som blir dobbelt eller går til seg selv etter utbyttingen, faller bort (som ved sammenslåing).
 */
function tenktSlekt(s, { fjernet = new Set(), endret = new Map(), erstatt = new Map(), nye = [], personer = [] } = {}) {
  const flytt = (id) => erstatt.get(id) || id;
  const sett = new Set();
  const rel = [];
  const legg = (k) => {
    const fra = flytt(k.fra);
    const til = flytt(k.til);
    const nokkel = kantNokkel(k.type, fra, til);
    if (fra === til || sett.has(nokkel)) return;
    sett.add(nokkel);
    // Nye koblinger får en midlertidig id, så reglene kan skille dem fra hverandre
    rel.push({ ...k, id: k.id || `__kant-${++tenkteKanter}__`, fra, til });
  };
  for (const k of s.relasjoner) if (!fjernet.has(k.id)) legg({ ...k, ...(endret.get(k.id) || {}) });
  nye.forEach(legg);
  return byggSlekt([...s.personer.filter((x) => !erstatt.has(x.id)), ...personer], rel);
}

/** Sjekker nye koblinger én for én, mot slekta slik den blir. Gir en feilmelding eller null. */
function sjekkKanter(g, kanter) {
  for (const k of kanter) {
    const feil = sjekkRelasjon(g, { ...k, id: k.id || '__ny-kant__' });
    if (feil) return feil;
    g = tenktSlekt(g, { nye: [k] });
  }
  return null;
}

/** Koblingene en «Ukjent» har fått fra en annen, må også være lovlige (ingen blir sin egen forfar …) */
function sjekkFlyttede(g, x) {
  for (const k of [...g.foreldreKanter(x), ...g.barneKanter(x), ...g.partnerKanter(x)]) {
    const feil = sjekkRelasjon(g, k);
    if (feil) return feil;
  }
  return null;
}

/**
 * P skal bli biologisk forelder til C, og C har en «Ukjent» biologisk forelder. Hvem er «Ukjent»?
 * Gir { sporsmal, valg }, med tomme valg når det ikke er noe å spørre om:
 *  - er-ny: «Ukjent» er P (P blir også forelder til de andre barna til «Ukjent»)
 *  - er:    «Ukjent» er en annen forelder K som C har, og P kommer i tillegg
 *  - annen: P er en annen forelder (har C to biologiske fra før, tas «Ukjent» bort fra C)
 */
export function ukjentValg(g, P, cId) {
  const c = g.byId.get(cId);
  const bio = g.foreldreKanter(cId).filter((k) => k.variant === 'biologisk' && k.fra !== P.id);
  const ukjente = bio.map((k) => g.byId.get(k.fra)).filter((u) => u.ukjent);
  if (!c || P.ukjent || !ukjente.length) return { sporsmal: '', valg: [] };
  const passer = (u, kjonn) => !u.kjonn || !kjonn || u.kjonn === kjonn;
  const fulle = bio.length >= 2;
  const ut = [];
  for (const u of ukjente) {
    const andreBarn = g.barneKanter(u.id).map((k) => k.til).filter((b) => b !== cId);
    const blirOgsa = (hvem, kjonn) => {
      const nye = andreBarn.filter((b) => b !== hvem && !g.kant(hvem, b)).map((b) => g.byId.get(b).kortnavn);
      return nye.length ? `, som da også blir ${rolleOrd(kjonn || u.kjonn)} til ${liste(nye)}` : '';
    };
    if (passer(u, P.kjonn)) {
      ut.push({ type: 'er-ny', u: u.id, med: P.id, tekst: `${ukjentNavn(u)} er ${P.navn}${blirOgsa(P.id, P.kjonn)}` });
    }
    // At «Ukjent» er en annen forelder C allerede har, betyr bare noe når «Ukjent» har flere barn
    if (!andreBarn.length) continue;
    for (const k of bio) {
      const K = g.byId.get(k.fra);
      if (K.ukjent || !passer(u, K.kjonn)) continue;
      const hva = blirOgsa(K.id, K.kjonn);
      ut.push({ type: 'er', u: u.id, med: K.id, tekst: `${ukjentNavn(u)} er ${K.navn}${hva ? ` (${hva.slice(2)})` : ''}, og ${P.navn} er en annen forelder` });
    }
  }
  if (!ut.length && !fulle) return { sporsmal: '', valg: [] };
  const bort = fulle ? (ukjente.find((u) => !passer(u, P.kjonn)) || ukjente[0]) : null;
  ut.push({
    type: 'annen', fjern: bort ? bort.id : null,
    tekst: `${P.navn} er en annen forelder – ${bort ? `${ukjentNavn(bort)} tas bort fra ${c.kortnavn}` : `${ukjentNavn(ukjente[0])} blir stående`}`
  });
  const felles = [...new Set(ukjente.flatMap((u) => g.barneKanter(u.id).map((k) => k.til)))].filter((b) => b !== cId);
  return {
    sporsmal: `${c.kortnavn} har ${ukjente.length > 1 ? 'to foreldre' : 'en forelder'} som ikke er fylt inn («Ukjent»)` +
      `${felles.length ? `, felles med ${liste(felles.map((b) => g.byId.get(b).kortnavn))}` : ''}. Hvem er det?`,
    valg: ut.map((v) => ({ ...v, verdi: `${v.type}:${v.u || v.fjern || ''}:${v.med || ''}`, tekst: stor(v.tekst) }))
  };
}

/** Kan jeg bytte ut «Ukjent» med X? Da flyttes alle koblingene til «Ukjent» over til X. */
function kanErstatte(app, uId, xId, ny = null) {
  if (app.erAdmin() || erTenkt(uId)) return true;
  const s = app.slekt;
  // «Ukjent» skal forsvinne etterpå. Kan jeg ikke slette den (den er lagt inn av en annen), er dette en sammenslåing, og det gjør admin.
  if (!app.kanSlette(s.byId.get(uId))) return false;
  const flytt = (id) => (id === uId ? xId : id);
  return [...s.foreldreKanter(uId), ...s.barneKanter(uId), ...s.partnerKanter(uId)].every((k) =>
    app.kanEndreRelasjon(k.type, k.fra, k.til) && app.kanEndreRelasjon(k.type, flytt(k.fra), flytt(k.til), ny));
}

/**
 * Bytter ut «Ukjent» med X: koblingene til «Ukjent» flyttes til X, og «Ukjent» forsvinner.
 * Admin slår dem sammen (samme som «Slå sammen» i admin). Andre flytter koblingene én for én.
 */
export async function erstattUkjent(app, uId, xId) {
  if (app.erAdmin()) return app.api.slaaSammen(xId, uId);
  const alle = await app.api.hentRelasjoner();
  const hans = alle.filter((k) => k.fra === uId || k.til === uId);
  const flytt = (id) => (id === uId ? xId : id);
  const finnes = new Set(alle.filter((k) => k.fra !== uId && k.til !== uId).flatMap((k) => [`${k.fra}|${k.til}`, `${k.til}|${k.fra}`]));
  const nye = [];
  for (const k of hans) {
    const fra = flytt(k.fra);
    const til = flytt(k.til);
    if (fra === til || finnes.has(`${fra}|${til}`)) continue;
    finnes.add(`${fra}|${til}`).add(`${til}|${fra}`);
    nye.push({ ...k, id: undefined, fra, til });
  }
  for (const k of hans) await app.api.slettRelasjon(k.id);
  for (const k of nye) await app.api.lagreRelasjon(k);
  const u = app.slekt.byId.get(uId);
  if (u && app.kanSlette(u)) await app.api.slettPerson(uId);
}

/**
 * En plan for hva som skal lagres:
 *  { fjern: [koblings-id], endret: [[id, endring]], erstatt: Map(ukjent → person),
 *    ukjente: [tenkte «Ukjent» som skal lages], kanter: [nye koblinger] }
 */
function sjekkPlan(app, plan, ny = null) {
  const s = app.slekt;
  for (const [u, x] of plan.erstatt) {
    if (!kanErstatte(app, u, x, ny)) {
      return 'Du har ikke lov til å bytte ut «Ukjent» her, fordi den er lagt inn av en annen, eller også er koblet til personer du ikke kan redigere. Be en admin om å slå sammen «Ukjent» med den riktige personen.';
    }
  }
  const ekstra = [...plan.ukjente];
  if (ny && !s.byId.has(ny.id)) ekstra.push(fyllUt({ id: ny.id, fornavn: 'Den nye personen' }));
  const g = tenktSlekt(s, { fjernet: new Set(plan.fjern), endret: new Map(plan.endret || []), erstatt: plan.erstatt, personer: ekstra });
  for (const x of new Set(plan.erstatt.values())) {
    const feil = sjekkFlyttede(g, x);
    if (feil) return feil;
  }
  return sjekkKanter(g, plan.kanter);
}

async function utfor(app, plan) {
  const s = app.slekt;
  const flytt = (id) => plan.erstatt.get(id) || id;
  const fjern = new Set(plan.fjern);
  const finnes = new Set(s.relasjoner.filter((k) => !fjern.has(k.id)).map((k) => kantNokkel(k.type, flytt(k.fra), flytt(k.til))));
  for (const id of fjern) await app.api.slettRelasjon(id);
  for (const [id, endring] of plan.endret || []) await app.api.lagreRelasjon({ id, ...endring });
  for (const [u, x] of plan.erstatt) await erstattUkjent(app, u, x);
  const ider = new Map();
  for (const u of plan.ukjente) ider.set(u.id, (await app.api.lagrePerson({ erDod: false, kjonn: u.kjonn || null })).id);
  for (const { id: _id, ny: _ny, ...k } of plan.kanter) {
    const fra = ider.get(k.fra) || flytt(k.fra);
    const til = ider.get(k.til) || flytt(k.til);
    const nokkel = kantNokkel(k.type, fra, til);
    if (fra === til || finnes.has(nokkel)) continue;
    finnes.add(nokkel);
    await app.api.lagreRelasjon({ ...k, fra, til });
  }
}

/** Foreldrene som ikke er lagt inn: ['k', 'm'] uten foreldre, ['m'] med bare mor, [null] med én uten kjønn */
function manglendeRoller(s, id) {
  const fs = s.foreldre(id).map((f) => s.byId.get(f));
  if (fs.length >= 2) return [];
  if (!fs.length) return ['k', 'm'];
  return [fs[0].kjonn === 'k' ? 'm' : fs[0].kjonn === 'm' ? 'k' : null];
}
const mangler = (kjonn) => (kjonn ? rolleOrd(kjonn) : 'andre forelder');

// ---------------- Siden ----------------

export function visRedigering(app, side, { id, ny, del }) {
  const p = id ? app.slekt.byId.get(id) : null;
  if (ny && (ny.rel === 'far' || ny.rel === 'mor')) ny = { ...ny, kjonn: ny.rel === 'far' ? 'm' : 'k', rel: 'forelder' };
  const til = ny ? app.slekt.byId.get(ny.til) : null;

  const feilside = (tittel, ...innhold) => side.replaceChildren(h('article', { class: 'side-innhold' }, lukkKnapp(app), h('h1', {}, tittel), ...innhold));
  if (id && !p) return feilside('Fant ikke personen');
  if (p && !app.kanRedigere(p)) {
    return feilside('Ingen tilgang',
      h('p', {}, 'Du kan redigere din egen side og sidene til alle i din egen slekt. Siden til en som har egen bruker, kan bare personen selv og admin redigere.'),
      h('a', { class: 'knapp', href: `#/person/${id}` }, 'Tilbake til profilen'));
  }
  if (ny && (!til || !REL_TITTEL[ny.rel])) return feilside('Ugyldig lenke');

  const s = app.slekt;
  const utkastNy = app.nyPersonUtkast();
  const start = p ? { ...p } : { kjonn: ny.kjonn || '' };
  if (ny && ny.rel === 'partner' && !start.kjonn) start.kjonn = til.kjonn === 'm' ? 'k' : til.kjonn === 'k' ? 'm' : '';
  if (ny && ny.rel === 'sosken' && til.etternavn) start.etternavn = til.etternavn;
  if (ny && ny.rel === 'barn' && til.etternavn) start.etternavn = til.etternavn;

  // ----- Personfelter -----
  const felt = {};
  const tekstfelt = (navn, etikett, attrs = {}) => {
    felt[navn] = h('input', { type: 'text', id: `f-${navn}`, value: start[navn] || '', autocomplete: 'off', ...attrs });
    return h('div', { class: 'felt' }, h('label', { for: `f-${navn}` }, etikett), felt[navn]);
  };
  felt.kjonn = valg('f-kjonn', { '': 'Ikke oppgitt', m: 'Mann', k: 'Kvinne', a: 'Annet' }, start.kjonn || '');
  felt.historie = h('textarea', { id: 'f-historie', rows: 8, placeholder: 'Hvem er (eller var) denne personen? Minner, anekdoter, hva de drev med …' }, start.historie || '');
  felt.kilder = h('textarea', { id: 'f-kilder', rows: 3, placeholder: 'Hvor kommer opplysningene fra? F.eks. «Folketellingen 1910 (Digitalarkivet)», «kirkebok for Voss», «bestemor fortalte»' }, start.kilder || '');
  const fodt = datofelt('f-fodt', 'Født', start.fodt);
  // Død: først om personen er død, så når og hvor (det vises bare når krysset er satt)
  const dod = datofelt('f-dod', 'Dødsdato', start.dod, 'f.eks. 2001, 14.03.2001 eller ca. 1950');
  dod.felt.querySelector('label').append(h('span', { class: 'valgfritt' }, ' (hvis kjent)'));
  felt.erDod = h('input', { type: 'checkbox', id: 'f-erdod', checked: !!(start.erDod || start.dod) });
  const erDodBoks = h('div', { class: 'felt avkryssing' }, felt.erDod, h('label', { for: 'f-erdod' }, 'Personen er død'));
  const dodRad = h('div', { class: 'felt-rad dod-rad' }, dod.felt, tekstfelt('dodssted', 'Dødssted'));
  const visDod = () => { dodRad.hidden = !felt.erDod.checked; };
  felt.erDod.addEventListener('change', visDod);
  visDod();

  // Profilbilde
  let nyttBilde = null;
  const forhandsvisning = h('div', { class: 'profil-bilde liten' }, start.bilde ? h('img', { src: start.bilde, alt: '' }) : (p && p.ukjent ? '?' : initialer(p ? p.navn : '?')));
  const bildeInput = h('input', { type: 'file', accept: 'image/*', id: 'f-bilde', class: 'skjult' });
  bildeInput.addEventListener('change', async () => {
    const fil = bildeInput.files[0];
    if (!fil) return;
    try {
      nyttBilde = await skalerBilde(fil, 800, 0.88);
      forhandsvisning.replaceChildren(h('img', { src: URL.createObjectURL(nyttBilde), alt: '' }));
    } catch (e) {
      feilmelding(e);
    }
  });

  const personFelter = [
    h('div', { class: 'rediger-bilde' },
      forhandsvisning,
      h('label', { for: 'f-bilde', class: 'knapp liten' }, start.bilde ? 'Bytt profilbilde' : 'Velg profilbilde'),
      bildeInput),
    h('fieldset', { class: 'gruppe' },
      h('legend', {}, 'Navn'),
      h('div', { class: 'felt-rad' },
        tekstfelt('fornavn', 'Fornavn', { maxlength: 100 }),
        tekstfelt('mellomnavn', 'Mellomnavn', { maxlength: 100 }),
        tekstfelt('etternavn', 'Etternavn', { maxlength: 100 })),
      h('div', { class: 'felt-rad' },
        tekstfelt('fodenavn', 'Født som (etternavn ved fødsel)', { maxlength: 100, placeholder: 'f.eks. pikenavn' }),
        tekstfelt('andreNavn', 'Andre navn', { maxlength: 200, placeholder: 'kallenavn, andre stavemåter' })),
      h('p', { class: 'hint' }, 'La navnet stå tomt hvis dere ikke vet hvem det er. Da vises personen som «Ukjent», og kan fylles inn senere.')),
    h('fieldset', { class: 'gruppe' },
      h('legend', {}, 'Liv'),
      h('div', { class: 'felt-rad' },
        h('div', { class: 'felt' }, h('label', { for: 'f-kjonn' }, 'Kjønn'), felt.kjonn),
        fodt.felt,
        tekstfelt('fodested', 'Fødested')),
      h('div', { class: 'felt-rad' },
        tekstfelt('bosted', 'Bosted')),
      erDodBoks,
      dodRad,
      h('p', { class: 'hint' }, 'Datoer kan være så nøyaktige dere vet: «14.03.1952», «mars 1952», «1952», «ca. 1850», «1880-årene», «1800-tallet», «før 1900», «etter 1850» eller «mellom 1850 og 1860».')),
    tekstfelt('yrke', 'Yrke'),
    tekstfelt('hobbyer', 'Hobbyer og interesser', { placeholder: 'Skill med komma, f.eks. fiske, strikking, fotball' }),
    h('div', { class: 'felt' },
      h('label', { for: 'f-historie' }, 'Historie'), felt.historie,
      h('p', { class: 'hint' }, 'En tom linje gir nytt avsnitt.')),
    h('div', { class: 'felt' }, h('label', { for: 'f-kilder' }, 'Kilder'), felt.kilder)
  ];

  const lesPerson = () => {
    const data = {};
    for (const navn of ['fornavn', 'mellomnavn', 'etternavn', 'fodenavn', 'andreNavn', 'fodested', 'dodssted', 'bosted', 'yrke', 'hobbyer']) data[navn] = felt[navn].value.trim();
    data.kjonn = felt.kjonn.value || null;
    data.historie = felt.historie.value.trim();
    data.kilder = felt.kilder.value.trim();
    data.fodt = fodt.kode();
    // Uten kryss er personen i live: da lagres verken dødsdato eller dødssted
    data.erDod = felt.erDod.checked;
    data.dod = data.erDod ? dod.kode() : null;
    if (!data.erDod) data.dodssted = '';
    return data;
  };

  // ----- Kobling for en ny person -----
  const nyKobling = ny ? lagNyKobling(app, ny, til, utkastNy, felt.kjonn) : null;

  // ----- Mulige duplikater (bare for nye personer) -----
  const duplikatBoks = h('div', { class: 'duplikat-boks', hidden: true, 'aria-live': 'polite' });
  if (ny) {
    const sjekk = () => {
      const funnet = lignende(app.personer, { ...lesPerson(), id: null }).filter((x) => x.id !== til.id);
      duplikatBoks.hidden = !funnet.length;
      duplikatBoks.replaceChildren(
        h('p', {}, h('strong', {}, 'Finnes personen allerede i treet?'), ' Da er det bedre å koble til den som finnes enn å lage en ny.'),
        h('ul', {}, funnet.map((x) => h('li', {},
          personBrikke(app, x.id),
          h('button', {
            type: 'button', class: 'knapp liten',
            onclick: () => brukEksisterende(x)
          }, 'Bruk denne')))));
    };
    for (const navn of ['fornavn', 'etternavn', 'fodenavn']) felt[navn].addEventListener('input', sjekk);
    fodt.onEndring(sjekk);
    felt.kjonn.addEventListener('change', sjekk);
  }

  async function brukEksisterende(x) {
    try {
      const feil = nyKobling.sjekk(x);
      if (feil) throw new Error(feil);
      await nyKobling.lagre(x.id);
      slippVakt();
      melding(`${x.navn} er koblet til ${til.navn}.`, 'ok');
      await app.lastPersoner();
      app.ga(`#/person/${x.id}`);
    } catch (e) {
      feilmelding(e);
      await app.lastPersoner().catch(() => {});
    }
  }

  // ----- Koblinger for en som finnes -----
  const familie = p ? lagFamilieRedigering(app, p) : null;

  // Bildegalleri (bare for personer som finnes)
  const galleri = p ? lagGalleriRedigering(app, p) : null;

  const lagreKnapp = h('button', { type: 'submit', class: 'knapp primar' }, ny ? 'Legg til' : 'Lagre');
  const skjema = h('form', { class: 'skjema rediger-skjema', novalidate: false },
    ...personFelter,
    nyKobling ? nyKobling.felt : null,
    duplikatBoks,
    familie ? familie.felt : null,
    h('div', { class: 'handlinger' },
      lagreKnapp,
      h('a', { class: 'knapp', href: p ? `#/person/${p.id}` : `#/person/${til.id}` }, 'Avbryt'),
      p && app.kanSlette(p) ? h('button', { type: 'button', class: 'knapp fare', onclick: () => slett() }, 'Slett person') : null));

  // Ulagrede endringer: appen spør før de forkastes (lukk, klikk utenfor, tilbake, lukke fanen)
  const verdier = () => [...skjema.elements]
    .map((el) => (el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.type === 'file' ? el.files.length : el.value))
    .join('\u0001');
  let utgangspunkt = null;
  let ferdig = false;
  app.ulagret = () => !ferdig && skjema.isConnected &&
    (nyttBilde !== null || (familie && familie.harEndringer()) || (utgangspunkt !== null && verdier() !== utgangspunkt));
  // Når appen selv går videre etter lagring eller sletting, skal den ikke spørre
  const slippVakt = () => { ferdig = true; };

  skjema.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!skjema.reportValidity()) return;
    lagreKnapp.disabled = true;
    lagreKnapp.textContent = 'Lagrer …';
    let lagret = null;
    try {
      const data = lesPerson();
      if (p) data.id = p.id;
      if (ny) {
        const feil = nyKobling.sjekk();
        if (feil) throw new Error(feil);
      }
      lagret = await app.api.lagrePerson(data);
      if (nyttBilde) await app.api.lastOppProfilbilde(lagret, nyttBilde);
      if (ny) await nyKobling.lagre(lagret.id);
      if (familie) await familie.lagre();
      slippVakt();
      melding(ny ? `${fulltNavn(lagret) || 'Ukjent person'} er lagt til i treet.` : 'Endringene er lagret.', 'ok');
      await app.lastPersoner();
      app.ga(`#/person/${lagret.id}`);
    } catch (err) {
      feilmelding(err);
      lagreKnapp.disabled = false;
      lagreKnapp.textContent = ny ? 'Legg til' : 'Lagre';
      if (lagret) {
        // Personen ble lagret, men ikke alle koblingene: vis det som faktisk ligger lagret
        slippVakt();
        await app.lastPersoner().catch(() => {});
        app.ga(`#/person/${lagret.id}`);
      }
    }
  });

  async function slett() {
    const fra = app.meg.personId && app.meg.personId !== p.id ? app.meg.personId : null;
    const borte = fra ? frakobletVed(s, p.id, fra).map((x) => s.byId.get(x).navn) : [];
    let tekst = `Slette ${p.navn} fra treet?`;
    if (borte.length) {
      tekst += `\n\n${borte.length === 1 ? 'Denne personen' : `Disse ${borte.length} personene`} henger bare sammen med deg gjennom ${p.kortnavn}, og forsvinner fra treet ditt så lenge ${p.kortnavn} er slettet:\n${borte.slice(0, 12).join(', ')}${borte.length > 12 ? ' …' : ''}`;
    }
    tekst += '\n\nDu kan angre etterpå.';
    if (!confirm(tekst)) return;
    try {
      await app.api.slettPerson(p.id);
      slippVakt();
      await app.lastPersoner();
      app.ga(app.treRute());
      melding(`${p.navn} er slettet.`, 'ok', {
        knapp: {
          tekst: 'Angre',
          onclick: async () => {
            try {
              await app.api.gjenopprettPerson(p.id);
              await app.lastPersoner();
              app.ga(`#/person/${p.id}`);
              melding(`${p.navn} er tilbake.`, 'ok');
            } catch (err) {
              feilmelding(err);
            }
          }
        }
      });
    } catch (err) {
      feilmelding(err);
    }
  }

  const tittel = ny
    ? `${REL_TITTEL[ny.rel]} til ${til.navn}`
    : (p.id === app.meg.personId ? 'Rediger min profil' : (p.ukjent ? 'Fyll inn ukjent person' : `Rediger ${p.navn}`));
  side.replaceChildren(h('article', { class: 'side-innhold rediger' },
    lukkKnapp(app),
    h('h1', {}, tittel),
    skjema,
    galleri));
  utgangspunkt = verdier();
  if (del === 'familie' && familie) familie.felt.scrollIntoView({ block: 'start' });
  else felt.fornavn.focus();
}

// ---------------- Ny person: hvordan hen kobles til ----------------

/**
 * Noen kan ikke kobles til den nye personen her: de har egen bruker (da er det bare personen selv og admin som
 * endrer koblingene deres), eller de er utenfor slekta mi. Sier fra, så det ikke ser ut som om de er glemt.
 */
function kanIkkeKobles(s, ider, somHva) {
  if (!ider.length) return null;
  const flere = ider.length > 1;
  const grunn = ider.every((q) => s.byId.get(q).brukerId)
    ? (flere ? 'de har egen bruker' : 'personen har egen bruker')
    : `du ikke kan redigere ${flere ? 'dem' : 'personen'}`;
  return h('p', { class: 'hint kan-ikke-kobles' },
    `${liste(ider.map((q) => s.byId.get(q).navn))} kan ikke velges som ${somHva} her, fordi ${grunn}. Det kan ${flere ? 'de' : 'personen'} selv eller admin legge til etterpå.`);
}

function lagNyKobling(app, ny, til, utkastNy, kjonnFelt) {
  const s = app.slekt;
  const kan = (type, fra, tilId) => app.kanEndreRelasjon(type, fra, tilId, utkastNy);
  const forelderValg = valg('k-variant', FORELDERTYPER, 'biologisk');
  const usikker = h('input', { type: 'checkbox', id: 'k-usikker' });
  const usikkerBoks = h('div', { class: 'felt avkryssing' }, usikker, h('label', { for: 'k-usikker' }, 'Vi er ikke sikre på denne koblingen'));
  const kant = (type, fra, tilId, ekstra = {}) => ({ type, fra, til: tilId, sikkerhet: usikker.checked ? 'usikker' : 'sikker', ...ekstra });
  let innhold = [];
  let kanter = () => [];
  // Det som skal skje i tillegg: «Ukjent» som byttes ut eller tas bort, nye «Ukjent» foreldre
  let ekstra = () => ({});
  let sjekkEkstra = () => null;

  if (ny.rel === 'barn') {
    // Den andre forelderen: nåværende partner først, så andre man har barn med
    const aktuelle = [...new Set([
      ...s.partnere(til.id).filter((q) => !(s.partnerKant(til.id, q) || {}).avsluttet),
      ...s.medforeldre(til.id),
      ...s.partnere(til.id)
    ])];
    const kandidater = aktuelle.filter((q) => kan('forelder', q, utkastNy.id) ||
      (til.id === app.meg.personId && s.partnerKant(q, til.id)));
    const annen = h('select', { id: 'k-annen' },
      kandidater.map((q) => h('option', { value: q }, s.byId.get(q).navn)),
      h('option', { value: '' }, '— Ingen / ukjent —'));
    innhold = [
      h('div', { class: 'felt-rad' },
        h('div', { class: 'felt' }, h('label', { for: 'k-annen' }, 'Den andre forelderen'), annen),
        h('div', { class: 'felt' }, h('label', { for: 'k-variant' }, 'Type'), forelderValg)),
      aktuelle.length ? null : h('p', { class: 'hint' }, `${til.kortnavn} har ingen partner i treet. Legg til partneren først hvis barnet har en kjent andre forelder.`),
      kanIkkeKobles(s, aktuelle.filter((q) => !kandidater.includes(q)), 'den andre forelderen')
    ];
    kanter = (nyId) => [
      kant('forelder', til.id, nyId, { variant: forelderValg.value }),
      annen.value ? kant('forelder', annen.value, nyId, { variant: forelderValg.value }) : null
    ].filter(Boolean);
  } else if (ny.rel === 'partner') {
    const forhold = partnerFelter('k');
    innhold = [forhold.rad];
    kanter = (nyId) => [kant('partner', til.id, nyId, forhold.verdier())];
  } else if (ny.rel === 'forelder') {
    // Er det allerede én forelder, er de to kanskje partnere (men neppe med en «Ukjent»)
    const andre = s.foreldre(til.id);
    const partnerMed = andre.length === 1 && kan('partner', utkastNy.id, andre[0])
      ? h('input', { type: 'checkbox', id: 'k-partner', checked: !s.byId.get(andre[0]).ukjent }) : null;
    let forhold = null;
    const partnerBoks = h('div', {});
    if (partnerMed) {
      // «Er partner med …» så lenge de er sammen, «Var partner med …» når status sier at det er slutt
      const annenNavn = s.byId.get(andre[0]).navn;
      const etikett = h('label', { for: 'k-partner' });
      forhold = partnerFelter('k', { variant: 'partner' });
      const detaljer = h('div', { class: 'partner-detaljer' }, forhold.rad);
      const oppdater = () => {
        etikett.textContent = `${forhold.avsluttet() ? 'Var' : 'Er'} partner med ${annenNavn}`;
        detaljer.hidden = !partnerMed.checked;
      };
      forhold.vedStatus(oppdater);
      partnerMed.addEventListener('change', oppdater);
      oppdater();
      partnerBoks.append(h('div', { class: 'felt avkryssing' }, partnerMed, etikett), detaljer);
    }

    // Har barnet en «Ukjent» forelder (f.eks. laget for å binde søsken sammen), kan den nye være den
    const ukjentBoks = h('fieldset', { class: 'ukjent-valg', hidden: true });
    let ukjent = { valg: [] };
    const svar = () => ukjent.valg.find((v) => ukjentBoks.querySelector(`input[value="${v.verdi}"]`)?.checked) || null;
    const oppdaterUkjent = () => {
      const forrige = svar();
      const kjonn = kjonnFelt.value || null;
      const navn = `den nye ${kjonn === 'm' ? 'faren' : kjonn === 'k' ? 'moren' : 'forelderen'}`;
      ukjent = forelderValg.value === 'biologisk'
        ? ukjentValg(s, { id: utkastNy.id, navn, kjonn }, til.id) : { valg: [] };
      ukjentBoks.hidden = !ukjent.valg.length;
      ukjentBoks.replaceChildren(
        h('legend', {}, ukjent.sporsmal),
        ...ukjent.valg.map((v) => h('label', { class: 'valg-linje' },
          h('input', { type: 'radio', name: 'k-ukjent', value: v.verdi, checked: !!forrige && forrige.verdi === v.verdi }),
          h('span', {}, v.tekst))));
      oppdaterPartner();
    };
    // Er den nye «Ukjent», er det ikke noe nytt partnerforhold å spørre om
    const oppdaterPartner = () => { partnerBoks.hidden = (svar() || {}).type === 'er-ny'; };
    ukjentBoks.addEventListener('change', oppdaterPartner);
    kjonnFelt.addEventListener('change', oppdaterUkjent);
    forelderValg.addEventListener('change', oppdaterUkjent);
    oppdaterUkjent();

    innhold = [
      h('div', { class: 'felt-rad' }, h('div', { class: 'felt' }, h('label', { for: 'k-variant' }, 'Type forelder'), forelderValg)),
      ukjentBoks,
      partnerBoks
    ];
    kanter = (nyId) => {
      const v = svar();
      if (v && v.type === 'er-ny') return [];
      return [
        kant('forelder', nyId, til.id, { variant: forelderValg.value }),
        partnerMed && partnerMed.checked
          ? { type: 'partner', fra: andre[0], til: nyId, sikkerhet: 'sikker', ...forhold.verdier() } : null
      ].filter(Boolean);
    };
    ekstra = (nyId) => {
      const v = svar();
      if (!v) return {};
      if (v.type === 'er-ny') return { erstatt: new Map([[v.u, nyId]]) };
      if (v.type === 'er') return { erstatt: new Map([[v.u, v.med]]) };
      return v.fjern ? { fjern: [s.kant(v.fjern, til.id).id] } : {};
    };
    sjekkEkstra = () => (ukjent.valg.length && !svar() ? `Svar på hvem «Ukjent» er (under «Kobling til ${til.navn}»).` : null);
  } else if (ny.rel === 'sosken') {
    const foreldre = s.foreldre(til.id);
    const bokser = foreldre.filter((f) => kan('forelder', f, utkastNy.id)).map((f) => {
      const boks = h('input', { type: 'checkbox', id: `k-f-${f}`, checked: true, value: f });
      return [boks, h('div', { class: 'felt avkryssing' }, boks, h('label', { for: `k-f-${f}` }, `Samme ${rolleOrd(s.byId.get(f).kjonn)}: ${s.byId.get(f).navn}`))];
    });
    // Foreldre som ikke er lagt inn, lages som «Ukjent» så søsknene henger sammen (og kan fylles inn senere)
    const ukjentBokser = (kan('forelder', utkastNy.id, til.id) ? manglendeRoller(s, til.id) : []).map((kjonn, i) => {
      const boks = h('input', { type: 'checkbox', id: `k-u-${i}`, checked: !foreldre.length, value: kjonn || '' });
      return [boks, h('div', { class: 'felt avkryssing' }, boks,
        h('label', { for: `k-u-${i}` }, `Samme ${mangler(kjonn)}`, h('span', { class: 'valgfritt' }, ' (ikke lagt inn ennå – lages som «Ukjent»)')))];
    });
    innhold = [
      h('p', { class: 'hint' }, foreldre.length
        ? 'Fjern et kryss for halvsøsken.'
        : `Foreldrene til ${til.navn} er ikke lagt inn. De lages som «Ukjent» og binder søsknene sammen, og kan fylles inn senere. Fjern et kryss for halvsøsken.`),
      ...bokser.map(([, e]) => e),
      ...ukjentBokser.map(([, e]) => e),
      kanIkkeKobles(s, foreldre.filter((f) => !kan('forelder', f, utkastNy.id)), 'felles forelder'),
      foreldre.length ? h('div', { class: 'felt-rad' }, h('div', { class: 'felt' }, h('label', { for: 'k-variant' }, 'Type'), forelderValg)) : null
    ];
    kanter = (nyId) => bokser.filter(([b]) => b.checked).map(([b]) => kant('forelder', b.value, nyId, { variant: forelderValg.value }));
    ekstra = (nyId) => {
      const ukjente = ukjentBokser.filter(([b]) => b.checked).map(([b]) => tenktUkjent(b.value));
      return {
        ukjente,
        kanter: ukjente.flatMap((u) => [til.id, nyId].map((b) => kant('forelder', u.id, b, { variant: 'biologisk' })))
      };
    };
    sjekkEkstra = () => (!bokser.some(([b]) => b.checked) && !ukjentBokser.some(([b]) => b.checked) ? 'Velg minst én felles forelder.' : null);
  }

  const plan = (nyId) => {
    const e = ekstra(nyId);
    return {
      fjern: e.fjern || [],
      erstatt: e.erstatt || new Map(),
      ukjente: e.ukjente || [],
      kanter: [...kanter(nyId), ...(e.kanter || [])]
    };
  };

  return {
    felt: h('fieldset', { class: 'gruppe kobling' },
      h('legend', {}, `Kobling til ${til.navn}`),
      ...innhold.filter(Boolean),
      ny.rel === 'partner' ? null : usikkerBoks),
    /** Feilmelding før noe lagres: for en ny person, eller `x` når en som finnes brukes i stedet */
    sjekk(x = null) {
      return sjekkEkstra() || sjekkPlan(app, plan(x ? x.id : utkastNy.id), x ? null : utkastNy);
    },
    async lagre(nyId) {
      await utfor(app, plan(nyId));
    }
  };
}

// ---------------- Koblinger for en som finnes ----------------

export function lagFamilieRedigering(app, p, { medTittel = true } = {}) {
  const s = app.slekt;
  const fjernet = new Set();
  const endret = new Map();
  const nye = [];
  const boks = h('div', {});
  const felt = medTittel
    ? h('fieldset', { class: 'gruppe familie-rediger', id: 'familie' }, h('legend', {}, 'Familie og koblinger'), boks)
    : h('div', { class: 'familie-rediger', id: 'familie' }, boks);
  // Søsken henger sammen gjennom felles foreldre (også «Ukjent» foreldre som lages når skjemaet lagres)
  const nyeSosken = [];
  // «Ukjent» som byttes ut med en ekte person: { u, x, tekst, angre: [fn] }
  const erstatninger = [];

  const kanEndre = (k) => app.kanEndreRelasjon(k.type, k.fra, k.til);
  const naa = (k) => ({ ...k, ...(endret.get(k.id) || {}) });
  const sett = (k, felt, verdi) => {
    if (k.ny) k[felt] = verdi;
    else endret.set(k.id, { ...(endret.get(k.id) || {}), [felt]: verdi });
  };
  const navnPaa = (id) => (s.byId.get(id) || { navn: 'Ukjent' }).navn;

  // Lagrede «Ukjent» som byttes ut (tenkte «Ukjent» skrives om der de står, i søskenlista)
  const erstattKart = () => new Map(erstatninger.filter((e) => !erTenkt(e.u)).map((e) => [e.u, e.x]));
  /** Slekta slik den blir når skjemaet lagres */
  const tenkt = () => tenktSlekt(s, {
    fjernet, endret, erstatt: erstattKart(),
    nye: [...nye, ...nyeSosken.flatMap((n) => n.kanter)],
    personer: nyeSosken.flatMap((n) => n.ukjente)
  });

  function rad(k, annenId) {
    const byttes = erstatninger.find((e) => e.u === annenId);
    if (byttes) {
      return h('li', { class: 'kobling-rad fjernet' },
        h('div', { class: 'kobling-hvem' }, personBrikke(app, annenId)),
        h('p', { class: 'hint' }, `Byttes ut med ${navnPaa(byttes.x)} når du lagrer`));
    }
    const v = naa(k);
    const lov = kanEndre(k);
    const deaktivert = !lov || undefined;
    const kontroller = [];
    if (k.type === 'forelder') {
      const sel = valg(`r-${k.id}-v`, FORELDERTYPER, v.variant, { disabled: deaktivert, 'aria-label': 'Type' });
      sel.addEventListener('change', () => sett(k, 'variant', sel.value));
      kontroller.push(sel);
    } else {
      const form = valg(`r-${k.id}-v`, PARTNERFORMER, v.variant, { disabled: deaktivert, 'aria-label': 'Forhold' });
      form.addEventListener('change', () => sett(k, 'variant', form.value));
      const av = valg(`r-${k.id}-a`, { '': 'Fortsatt sammen', ...AVSLUTNING }, v.avsluttet || '', { disabled: deaktivert, 'aria-label': 'Status' });
      const fra = datofelt(`r-${k.id}-s`, 'Fra', v.start, 'år');
      const tilDato = datofelt(`r-${k.id}-e`, 'Til', v.slutt, 'år');
      for (const [d, navn] of [[fra, 'start'], [tilDato, 'slutt']]) {
        d.input.disabled = !lov;
        d.onEndring(() => sett(k, navn, d.kode()));
        d.input.addEventListener('blur', () => sett(k, navn, d.kode()));
      }
      // «Til» gir bare mening når forholdet er avsluttet
      tilDato.felt.hidden = !v.avsluttet && !v.slutt;
      av.addEventListener('change', () => {
        sett(k, 'avsluttet', av.value || null);
        tilDato.felt.hidden = !av.value;
        sett(k, 'slutt', av.value ? tilDato.kode() : null);
      });
      kontroller.push(form, av, h('div', { class: 'dato-par' }, fra.felt, tilDato.felt));
    }
    const usikker = h('input', { type: 'checkbox', id: `r-${k.id}-u`, checked: v.sikkerhet === 'usikker', disabled: deaktivert });
    usikker.addEventListener('change', () => sett(k, 'sikkerhet', usikker.checked ? 'usikker' : 'sikker'));
    const kilde = h('input', { type: 'text', id: `r-${k.id}-k`, value: v.kilde || '', placeholder: 'Kilde', 'aria-label': 'Kilde', disabled: deaktivert });
    kilde.addEventListener('input', () => sett(k, 'kilde', kilde.value.trim() || null));
    return h('li', { class: `kobling-rad${fjernet.has(k.id) ? ' fjernet' : ''}` },
      h('div', { class: 'kobling-hvem' }, personBrikke(app, annenId)),
      h('div', { class: 'kobling-kontroller' },
        ...kontroller,
        h('label', { class: 'liten-avkryssing' }, usikker, 'Usikker'),
        kilde),
      lov ? h('button', {
        type: 'button', class: 'knapp liten fare',
        onclick: () => {
          if (k.ny) nye.splice(nye.indexOf(k), 1);
          else if (fjernet.has(k.id)) fjernet.delete(k.id);
          else fjernet.add(k.id);
          tegn();
        }
      }, fjernet.has(k.id) ? 'Angre' : 'Fjern') : h('span', { class: 'hint' }, 'Bare admin eller de det gjelder kan endre'));
  }

  const ikkeLov = (k = null) => feilmelding(new Error(k && k.type === 'forelder' && app.harForeldreUtenfor(k.til)
    ? `${navnPaa(k.til)} har foreldre i en annen slekt, som ikke vises her. Bare admin kan endre foreldrene.`
    : 'Du har ikke lov til å lage denne koblingen. Du kan koble sammen personer du selv kan redigere.'));

  function leggTilRad(type, retning, tittel) {
    const utelat = new Set([p.id]);
    const sel = personVelger(app, `ny-${retning}`, utelat, `— ${tittel} —`);
    const variant = type === 'forelder' ? valg(`ny-${retning}-v`, FORELDERTYPER, 'biologisk', { 'aria-label': 'Type' }) : null;
    const radEl = h('div', { class: 'legg-til-finnes' }, sel, variant, h('button', {
      type: 'button', class: 'knapp liten',
      onclick: () => {
        if (!sel.value) return;
        const k = { id: `ny-${Date.now()}-${nye.length}`, ny: true, type, sikkerhet: 'sikker' };
        if (retning === 'forelder') Object.assign(k, { fra: sel.value, til: p.id, variant: variant.value });
        else if (retning === 'barn') Object.assign(k, { fra: p.id, til: sel.value, variant: variant.value });
        else Object.assign(k, { fra: p.id, til: sel.value, variant: 'partner' });
        if (!kanEndre(k)) return ikkeLov(k);
        if (nye.some((x) => x.type === k.type && x.fra === k.fra && x.til === k.til)) return feilmelding(new Error('Den koblingen er allerede lagt til.'));
        const g = tenkt();
        // Har barnet en «Ukjent» forelder, spør vi om det er den samme før noe legges til
        const sporsmal = k.type === 'forelder' && k.variant === 'biologisk' && g.byId.has(k.fra)
          ? ukjentValg(g, g.byId.get(k.fra), k.til) : { valg: [] };
        if (sporsmal.valg.length) return spor(radEl, k, sporsmal);
        const feil = sjekkRelasjon(g, k);
        if (feil) return feilmelding(new Error(feil));
        nye.push(k);
        tegn();
      }
    }, 'Legg til'));
    return radEl;
  }

  /** Spør hvem «Ukjent» er, rett under raden der koblingen ble lagt til */
  function spor(radEl, k, { sporsmal, valg: alternativer }) {
    felt.querySelectorAll('.ukjent-valg').forEach((e) => e.remove());
    const navn = `ukjent-${k.id}`;
    const panel = h('div', { class: 'ukjent-valg', role: 'group', 'aria-label': sporsmal },
      h('p', {}, h('strong', {}, sporsmal)),
      ...alternativer.map((v) => h('label', { class: 'valg-linje' },
        h('input', { type: 'radio', name: navn, value: v.verdi }), h('span', {}, v.tekst))),
      h('div', { class: 'handlinger' },
        h('button', {
          type: 'button', class: 'knapp liten primar',
          onclick: () => {
            const v = alternativer.find((a) => panel.querySelector(`input[name="${navn}"][value="${a.verdi}"]`).checked);
            if (!v) return feilmelding(new Error('Velg et av svarene først.'));
            if (bruk(k, v)) tegn();
          }
        }, 'Legg til'),
        h('button', { type: 'button', class: 'knapp liten', onclick: () => panel.remove() }, 'Avbryt')));
    radEl.after(panel);
    panel.querySelector('input').focus();
  }

  /** Fjerner en foreldrekobling (lagret, ny eller i et nytt søsken). Gir en funksjon som angrer. */
  function fjernKant(fra, til) {
    const lagret = s.relasjoner.find((e) => e.type === 'forelder' && e.fra === fra && e.til === til && !fjernet.has(e.id));
    if (lagret) {
      fjernet.add(lagret.id);
      return () => fjernet.delete(lagret.id);
    }
    for (const n of nyeSosken) {
      const i = n.kanter.findIndex((e) => e.fra === fra && e.til === til);
      if (i >= 0) {
        const [e] = n.kanter.splice(i, 1);
        return () => n.kanter.splice(i, 0, e);
      }
    }
    return () => {};
  }

  /** «Ukjent» byttes ut med x. Gir en funksjon som angrer. */
  function byttUt(u, x) {
    if (!erTenkt(u)) return () => {};
    // En «Ukjent» som ikke er lagret ennå (fra et nytt søsken): skriv om koblingene dit den står
    const forrige = nyeSosken.map((n) => ({ n, kanter: n.kanter, ukjente: n.ukjente }));
    for (const n of nyeSosken) {
      n.kanter = n.kanter.map((e) => ({ ...e, fra: e.fra === u ? x : e.fra, til: e.til === u ? x : e.til })).filter((e) => e.fra !== e.til);
      n.ukjente = n.ukjente.filter((y) => y.id !== u);
    }
    return () => forrige.forEach((f) => Object.assign(f.n, { kanter: f.kanter, ukjente: f.ukjente }));
  }

  /** Bruker svaret på «hvem er Ukjent?». Gir true hvis det gikk. */
  function bruk(k, v) {
    const angre = [];
    let medK = true;
    if (v.type === 'er-ny' || v.type === 'er') {
      if (!kanErstatte(app, v.u, v.med)) {
        feilmelding(new Error('Du har ikke lov til å bytte ut «Ukjent» her, fordi den også er koblet til personer du ikke kan redigere. Be en admin om å slå sammen «Ukjent» med den riktige personen.'));
        return false;
      }
      angre.push(byttUt(v.u, v.med));
      // Er «Ukjent» den nye forelderen, kommer koblingen med utbyttingen
      medK = v.type === 'er';
    } else if (v.fjern) {
      angre.push(fjernKant(v.fjern, k.til));
    }
    const e = v.type === 'annen' ? null : { u: v.u, x: v.med, tekst: v.tekst, angre };
    if (e) erstatninger.push(e);
    const g = tenkt();
    const feil = (e ? sjekkFlyttede(g, v.med) : null) || (medK ? sjekkRelasjon(g, k) : null);
    if (feil) {
      angre.forEach((f) => f());
      if (e) erstatninger.splice(erstatninger.indexOf(e), 1);
      feilmelding(new Error(feil));
      return false;
    }
    if (medK) {
      nye.push(k);
      // Angrer man utbyttingen, angres også koblingen som kom sammen med den
      if (e) angre.push(() => { const i = nye.indexOf(k); if (i >= 0) nye.splice(i, 1); });
    }
    return true;
  }

  function tegn() {
    const foreldre = s.foreldreSortert(p.id, [...s.foreldreKanter(p.id), ...nye.filter((k) => k.type === 'forelder' && k.til === p.id)]);
    const partnere = [...s.partnerKanter(p.id), ...nye.filter((k) => k.type === 'partner')];
    const barn = [...s.barneKanter(p.id), ...nye.filter((k) => k.type === 'forelder' && k.fra === p.id)];
    const annen = (k) => (k.fra === p.id ? k.til : k.fra);
    const liste = (kanter) => (kanter.length ? h('ul', { class: 'kobling-liste' }, kanter.map((k) => rad(k, annen(k)))) : h('p', { class: 'dempet' }, 'Ingen.'));
    boks.replaceChildren(
      h('p', { class: 'hint' }, 'Endringene her lagres når du trykker «Lagre». En person kan ha flere partnere, og barn med flere. Adoptivforeldre vises i treet i stedet for biologiske.'),
      ...(erstatninger.length ? [h('ul', { class: 'kobling-liste erstatninger' }, erstatninger.map((e) => h('li', { class: 'kobling-rad ny' },
        h('p', {}, h('strong', {}, 'Når du lagrer: '), e.tekst),
        h('button', {
          type: 'button', class: 'knapp liten',
          onclick: () => {
            e.angre.forEach((f) => f());
            erstatninger.splice(erstatninger.indexOf(e), 1);
            tegn();
          }
        }, 'Angre'))))] : []),
      h('h3', {}, 'Foreldre'), liste(foreldre),
      // Har personen foreldre i en annen slekt (som ikke vises her), kan bare admin endre foreldrene
      app.harForeldreUtenfor(p.id)
        ? h('p', { class: 'hint foreldre-utenfor' }, `${p.kortnavn} har foreldre i en annen slekt, som ikke vises her. Bare admin kan endre foreldrene.`)
        : leggTilRad('forelder', 'forelder', 'Legg til en forelder som finnes'),
      h('h3', {}, 'Partnere'), liste(partnere), leggTilRad('partner', 'partner', 'Legg til en partner som finnes'),
      h('h3', {}, 'Barn'), liste(barn), leggTilRad('forelder', 'barn', 'Legg til et barn som finnes'),
      h('h3', {}, 'Søsken'), soskenListe(), soskenRad());
  }

  // ----- Søsken -----
  const rolle = (f) => rolleOrd(s.byId.get(f).kjonn);
  const variantFor = (f, barn) => (s.kant(f, barn) || {}).variant || 'biologisk';

  function soskenListe() {
    const naa = s.sosken(p.id);
    const rader = naa.map((x) => {
      const felles = s.foreldre(x).filter((f) => s.foreldre(p.id).includes(f));
      return h('li', { class: 'kobling-rad sosken-rad' },
        h('div', { class: 'kobling-hvem' }, personBrikke(app, x)),
        h('p', { class: 'hint' }, felles.length ? `Gjennom ${felles.map(navnPaa).join(' og ')}` : ''));
    });
    for (const n of nyeSosken) {
      rader.push(h('li', { class: 'kobling-rad sosken-rad ny' },
        h('div', { class: 'kobling-hvem' }, personBrikke(app, n.x)),
        h('p', { class: 'hint' }, `Ny: ${n.tekst}`),
        h('button', {
          type: 'button', class: 'knapp liten fare',
          onclick: () => { nyeSosken.splice(nyeSosken.indexOf(n), 1); tegn(); }
        }, 'Fjern')));
    }
    return h('div', {},
      rader.length ? h('ul', { class: 'kobling-liste' }, rader) : h('p', { class: 'dempet' }, 'Ingen.'),
      naa.length ? h('p', { class: 'hint' }, 'Søsken henger sammen gjennom foreldrene. Et søsken fjernes ved å fjerne forelderkoblingen på siden til søskenet.') : null);
  }

  /**
   * Hvordan et søsken kan kobles: gjennom foreldrene til den som har foreldre i treet
   * (mine først), eller gjennom foreldre som ikke er lagt inn ennå (lages som «Ukjent»).
   * Hvert valg gir koblinger [fra, til, variant] og kjønnet til «Ukjent» foreldre som lages.
   */
  function soskenValg(x) {
    const [base, annen] = s.foreldre(p.id).length || !s.foreldre(x).length ? [p.id, x] : [x, p.id];
    const fs = s.foreldre(base);
    const ikke = 'ikke lagt inn ennå';
    const kjent = (f) => [f, annen, variantFor(f, base)];
    const ut = [];
    if (fs.length === 2) {
      ut.push({ verdi: 'begge', tekst: `Helsøsken: samme ${rolle(fs[0])} og ${rolle(fs[1])}`, kanter: fs.map(kjent), ukjente: [] });
      for (const f of fs) ut.push({ verdi: `f:${f}`, tekst: `Halvsøsken: samme ${rolle(f)} (${navnPaa(f)})`, kanter: [kjent(f)], ukjente: [] });
    } else if (fs.length === 1) {
      const [f] = fs;
      const r = manglendeRoller(s, base)[0];
      ut.push({ verdi: `f:${f}`, tekst: `Samme ${rolle(f)} (${navnPaa(f)})`, kanter: [kjent(f)], ukjente: [] });
      ut.push({ verdi: 'begge-u', tekst: `Helsøsken: samme ${rolle(f)} (${navnPaa(f)}) og ${mangler(r)} (${ikke})`, kanter: [kjent(f)], ukjente: [r] });
      ut.push({ verdi: 'u', tekst: `Halvsøsken: samme ${mangler(r)} (${ikke})`, kanter: [], ukjente: [r] });
    } else {
      ut.push({ verdi: 'u-km', tekst: `Helsøsken: samme mor og far (${ikke})`, kanter: [], ukjente: ['k', 'm'] });
      ut.push({ verdi: 'u-k', tekst: `Halvsøsken: samme mor (${ikke})`, kanter: [], ukjente: ['k'] });
      ut.push({ verdi: 'u-m', tekst: `Halvsøsken: samme far (${ikke})`, kanter: [], ukjente: ['m'] });
    }
    return ut;
  }

  function soskenRad() {
    const utelat = new Set([p.id, ...s.sosken(p.id), ...nyeSosken.map((n) => n.x), ...s.foreldre(p.id), ...s.barn(p.id), ...s.partnere(p.id)]);
    const sel = personVelger(app, 'ny-sosken', utelat, '— Legg til et søsken som finnes —');
    const type = h('select', { id: 'ny-sosken-type', 'aria-label': 'Hvordan de er søsken', hidden: true });
    sel.addEventListener('change', () => {
      type.hidden = !sel.value;
      type.replaceChildren(...(sel.value ? soskenValg(sel.value) : []).map((v) => h('option', { value: v.verdi }, v.tekst)));
    });
    return h('div', { class: 'legg-til-finnes' }, sel, type, h('button', {
      type: 'button', class: 'knapp liten',
      onclick: () => {
        if (!sel.value) return;
        const x = sel.value;
        const v = soskenValg(x).find((a) => a.verdi === type.value);
        if (!v) return;
        const utkast = app.nyPersonUtkast();
        const ukjente = v.ukjente.map((kjonn) => tenktUkjent(kjonn));
        const kanter = [
          ...v.kanter.map(([fra, til, variant]) => ({ type: 'forelder', fra, til, variant, sikkerhet: 'sikker' })),
          ...ukjente.flatMap((u) => [p.id, x].map((b) => ({ type: 'forelder', fra: u.id, til: b, variant: 'biologisk', sikkerhet: 'sikker' })))
        ];
        const lov = v.kanter.every(([fra, til]) => app.kanEndreRelasjon('forelder', fra, til)) &&
          (!ukjente.length || [p.id, x].every((b) => app.kanEndreRelasjon('forelder', utkast.id, b, utkast)));
        if (!lov) {
          const sperret = [...v.kanter.map(([, til]) => til), ...(ukjente.length ? [p.id, x] : [])].find((b) => app.harForeldreUtenfor(b));
          return ikkeLov(sperret ? { type: 'forelder', til: sperret } : null);
        }
        const feil = sjekkKanter(tenktSlekt(tenkt(), { personer: ukjente }), kanter);
        if (feil) return feilmelding(new Error(feil));
        nyeSosken.push({ x, tekst: v.tekst.replace(/^./, (c) => c.toLowerCase()), kanter, ukjente });
        tegn();
      }
    }, 'Legg til'));
  }
  tegn();

  /** Koblinger der noe faktisk er endret (skriver man seg tilbake til det som sto, teller det ikke) */
  function endredeKoblinger() {
    return [...endret].filter(([id, endring]) => {
      if (fjernet.has(id)) return false;
      const gammel = s.relasjoner.find((k) => k.id === id);
      return gammel && Object.entries(endring).some(([f, v]) => (gammel[f] ?? null) !== (v ?? null));
    });
  }

  return {
    felt,
    // Fjernet, lagt til eller endret (status, forhold, år, kilde …) på en kobling som finnes
    harEndringer: () => fjernet.size > 0 || nye.length > 0 || nyeSosken.length > 0 || erstatninger.length > 0 || endredeKoblinger().length > 0,
    async lagre() {
      await utfor(app, {
        fjern: [...fjernet],
        endret: endredeKoblinger(),
        erstatt: erstattKart(),
        ukjente: nyeSosken.flatMap((n) => n.ukjente),
        kanter: [...nye, ...nyeSosken.flatMap((n) => n.kanter)]
      });
    }
  };
}

// ---------------- Bilder og dokumenter ----------------

export function lagGalleriRedigering(app, p, opts = {}) {
  return lagVedleggRedigering(app, p, opts);
}
