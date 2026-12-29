// Navn, liv og årstall for én person.
import { visDato, visDatoISetning, sorteringsverdi, antattDod, alderTekst } from './dato.js';

export const KJONN = { m: 'Mann', k: 'Kvinne', a: 'Annet' };

/** Fullt navn: fornavn, mellomnavn og etternavn. Tomt navn betyr at vi ikke vet hvem det er. */
export function fulltNavn(p) {
  return [p.fornavn, p.mellomnavn, p.etternavn].map((x) => (x || '').trim()).filter(Boolean).join(' ');
}

/** Legger til avledede felt på en person som kommer fra databasen eller demoen */
export function fyllUt(p) {
  const navn = fulltNavn(p);
  p.ukjent = !navn;
  p.navn = navn || 'Ukjent';
  p.kortnavn = (p.fornavn || '').trim().split(/\s+/)[0] || (navn ? navn.split(' ')[0] : 'Ukjent');
  return p;
}

/** Død hvis det er oppgitt, eller hvis personen er født for over 110 år siden */
export const erDod = (p) => !!(p.dod || p.erDod || antattDod(p.fodt));

const LIV_SETNING = /(?:^|\s)(?:Vi|Me) (?:vet|veit) ikk(?:e|je) om [^.\n]{1,80} lever(?: i dag)?\./i;
/**
 * Vi vet ikke om personen lever. Det står i teksten: «Vi vet ikke om Randi lever i dag.»
 * Fylles dødsdatoen ut, eller tas setningen bort, vises personen som alle andre.
 */
export const livUkjent = (p) => !erDod(p) && !p.brukerId && LIV_SETNING.test(p.historie || '');
/** Teksten uten den setningen, til utdrag der det alt er sagt */
export const utenLivSetning = (tekst) => String(tekst || '').replace(LIV_SETNING, '').trim();

/** Årstall på kortet: «1940–2015», «f. 1998», «1850–?», «d. 1900» eller «» */
export function aarKort(p) {
  const f = p.fodt ? visDato(p.fodt, { kort: true }) : '';
  const d = p.dod ? visDato(p.dod, { kort: true }) : '';
  if (f && d) return `${f} – ${d}`.replace(/^(\d{4}) – (\d{4})$/, '$1–$2');
  if (f) return erDod(p) ? `${f} – ?`.replace(/^(\d{4}) – \?$/, '$1–?') : `f. ${f}`;
  if (d) return `d. ${d}`;
  return '';
}

// Sykehus og steder vi sier «på» om: «født på Haukeland», «bor på Voss»
const PA_INSTITUSJON = ['sykehus', 'sjukehus', 'klinikk', 'hospital', 'fødestue', 'fødehjem', 'fødeavdeling',
  'haukeland', 'haraldsplass', 'ullevål', 'rikshospitalet', 'radiumhospitalet', 'ahus', 'st. olav'];
const PA_STED = new Set(['voss', 'stord', 'bømlo', 'askøy', 'sotra', 'osterøy', 'radøy', 'fedje', 'tysnes', 'austevoll',
  'hamar', 'lillehammer', 'gjøvik', 'raufoss', 'ål', 'gol', 'geilo', 'fagernes', 'otta', 'dombås', 'røros', 'rjukan',
  'notodden', 'lillestrøm', 'nesodden', 'jæren', 'bryne', 'karmøy', 'tjøme', 'nøtterøy', 'hvaler', 'hadeland', 'toten',
  'romerike', 'hedmarken', 'helgeland', 'sunnmøre', 'nordmøre', 'frøya', 'hitra', 'smøla', 'senja', 'finnsnes',
  'sortland', 'stokmarknes', 'leknes', 'lista', 'island', 'grønland', 'svalbard', 'færøyene', 'kypros', 'cuba',
  'sri lanka', 'filippinene', 'mallorca', 'kreta', 'kanariøyene', 'gran canaria', 'tenerife', 'madeira', 'bali']);

/** Stedet uten «i»/«på» foran, slik det står i faktaboksen */
export const stedUten = (sted) => String(sted || '').trim().replace(/^(i|på)\s+/i, '');

/** «i Arna», «på Haukeland», «på Voss». Skriver man selv «på …» eller «i …», brukes det. */
export function iSted(sted) {
  const s = String(sted || '').trim();
  const egen = s.match(/^(i|på)\s+(.+)$/i);
  if (egen) return `${egen[1].toLowerCase()} ${egen[2]}`;
  const lav = s.toLowerCase();
  const forste = lav.split(',')[0].trim();
  if (PA_INSTITUSJON.some((x) => lav.includes(x)) || PA_STED.has(forste)) return `på ${s}`;
  return `i ${s}`;
}

/** «Født 14. mars 1952 i Arna, død ca. 2010 (58 år)» */
export function livTekst(p) {
  const lever = !erDod(p);
  const uvisst = livUkjent(p);
  const alder = uvisst ? null : alderTekst(p.fodt, p.dod, lever);
  const fodt = p.fodt
    ? `Født ${visDatoISetning(p.fodt)}${p.fodested ? ` ${iSted(p.fodested)}` : ''}`
    : (p.fodested ? `Født ${iSted(p.fodested)}` : '');
  let dod = '';
  if (p.dod) dod = `død ${visDatoISetning(p.dod)}${p.dodssted ? ` ${iSted(p.dodssted)}` : ''}`;
  else if (p.dodssted) dod = `død ${iSted(p.dodssted)}`;
  else if (p.erDod) dod = 'død (ukjent når)';
  else if (uvisst) dod = 'ukjent om personen lever';
  const deler = [fodt, dod].filter(Boolean);
  let tekst = deler.join(', ');
  if (tekst) tekst = tekst[0].toUpperCase() + tekst.slice(1);
  if (alder) tekst += lever ? ` (${alder})` : ` (ble ${alder})`;
  return tekst;
}

export const aarstall = (p) => {
  const v = p ? sorteringsverdi(p.fodt) : null;
  return v === null ? null : v;
};

/** Eldst først, ukjent fødsel sist */
export const sorterEtterAlder = (a, b) => (aarstall(a) ?? 9999) - (aarstall(b) ?? 9999);

/** Navn med årstall, til lister: «Ola Hansen (f. 1950)» */
export function navnMedAar(p) {
  const aar = aarKort(p);
  return aar ? `${p.navn} (${aar})` : p.navn;
}

/** Alle navn personen har hatt, til søk */
export function alleNavn(p) {
  return [p.navn, p.fodenavn, p.andreNavn].filter(Boolean).join(' ').toLowerCase();
}
