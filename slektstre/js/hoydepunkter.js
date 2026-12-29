// Høydepunktene i tidslinjen: hendelser det er verdt å stoppe ved. Best først:
// 1. åpningen av en lang historie, når den har et årstall. Den er skrevet for å vekke nysgjerrighet.
// 2. overskrifter med årstall.
// 3. setninger med et ord som forlis eller brann. Bare når det handler om personen selv. Heller et tomt tiår enn et svakt høydepunkt.
import { omtrentligAar, sorteringsverdi, visDato } from './dato.js';
import { delArtikkel, renTekst } from './wiki.js';
import { utdrag } from './historier.js';

// Hva slags hendelse det er, og hvor mye den teller. Den første som passer, gjelder.
const SLAG = [
  ['krig', 5, /\b((?<!(?:før|etter|siden|til) )krig(en|ens|s\p{L}*)?|felttog\p{L}*|okkupasjon\p{L}*|motstands\p{L}*|krigsfang\p{L}*|konsentrasjonsleir\p{L}*|slaget ved|torpeder\p{L}*|bomb(et|ing|ene)\p{L}*|9\. april(?= 1940)|frigjøring\p{L}*|verdenskrig\p{L}*)/iu],
  ['forlis', 5, /\b(forlis\p{L}*|skipbrudd\p{L}*|havari\p{L}*|druknet?|drukna|omkom|kantret)\b/iu],
  ['brann', 4.5, /\b(brann(en)?|storbrann\p{L}*|bybrann\p{L}*|brant (ned|opp)|brann ned|nedbrent)\b/iu],
  ['ras', 4.5, /\b(ras(et)?|skred(et)?|snøskred\p{L}*|steinras\p{L}*|flom(men)?|ulykke[nr]?|uvær(et)?|orkan(en)?)\b/iu],
  ['utvandring', 4.5, /\b(ut-?vandr\p{L}*|emigrer\p{L}*)|\b(reis(te|t|e)|dro|drog|for|flyttet|flytta|seilte|kom til)\b[^.]*\b(amerika|usa|canada|australia|new york|minnesota|dakota)\b/iu],
  ['sykdom', 3.5, /\b(spanskesyken?|spanska|kolera\p{L}*|svartedauden?|tuberkulose\p{L}*|spedalsk\p{L}*|epidemi\p{L}*|uår(et|ene)?|hungersnød\p{L}*)\b/iu],
  ['gard', 3.5, /\b(kjøpte (gården|garden|gardsbruket|bruket|huset|tomt\p{L}*)|kjøpet av (gården|garden|bruket|huset)|skjøte[tr]?|odel\p{L}*|bygslet|bygsla|festebrev\p{L}*|bygselbrev\p{L}*|ryddet|overtok (gården|garden|bruket)|gårdskjøp\p{L}*|bygde (huset|gården|garden))\b/iu],
  ['verv', 3.5, /\b(ordfører\p{L}*|stortings\p{L}*|(ble|blei|vart|var|som) lensmann(en)?|kongens fortjenst\p{L}*|medalje\p{L}*|eidsvoll\p{L}*|grunnla\p{L}*)\b/iu],
  ['bryllup', 2, /\b(bryllup\p{L}*|giftet seg|gifta seg|vigsel\p{L}*|brudepar\p{L}*)\b/iu]
];
const AAR = /(?<![\d.,–-])(1[3-9]\d\d|20\d\d)(?![\d]|\s?(kr|kroner|daler|mål|meter)\b)/;
const PER_TIAAR = 3;
const LANG = 1500; // tegn. Kortere enn dette er åpningen som regel bare en opplysning
const KORT = 90; // er åpningen kortere, får den følge av setningen etter
const STERK = 4.5; // så tungt må et ord være for å telle uten åpning eller overskrift

// Livsdata står i tallene under tiåret og er ikke et høydepunkt i seg selv
const LIVSDATA = /(?<!\p{L})(født|fødd|fødde|døpt|døypt|dåp(en)?|konfirmert\p{L}*|konfirmasjon\p{L}*|gravlagt|gravlagd|begravet|folketelling\p{L}*|manntall\p{L}*|kirkebok\p{L}*|kyrkjebok\p{L}*)(?!\p{L})/iu;
const ANDRE = /(?<!\p{L})(bror\p{L}*|brødre\p{L}*|brør|søster\p{L}*|søstre\p{L}*|søsken\p{L}*|far(en|a)?|fars|mor(en|a)?|foreldre\p{L}*|sønn\p{L}*|son(en)?|datter\p{L}*|dotter\p{L}*|barn(et|a)?|onkel\p{L}*|tante\p{L}*|nabo\p{L}*|mann(en)?|kon[ae]|svoger\p{L}*|husmenn\p{L}*|bestefar\p{L}*|bestemor\p{L}*)(?!\p{L})/iu;
const HANHUN = /(?<!\p{L})(han|hun|ho)(?!\p{L})/iu;

export const slagAv = (tekst) => SLAG.find(([, , r]) => r.test(tekst)) || null;

const setninger = (tekst) => tekst.split(/(?<=[.!?]»?)\s+(?=[«A-ZÆØÅ])/);
const tekstAv = (blokker) => blokker.filter((b) => b.type !== 'bilde').flatMap((b) => (b.type === 'ul' || b.type === 'ol' ? b.punkter : [b.tekst])).flatMap((t) => renTekst(t)).map((t) => t.trim()).filter(Boolean).join(' ');
const navnene = (p) => [p.fornavn, p.etternavn].flatMap((n) => String(n || '').split(/\s+/)).filter((n) => n.length > 1);
const finnNavn = (p, t) => Math.min(...navnene(p).map((n) => { const i = t.indexOf(n); return i < 0 ? Infinity : i; }), Infinity);

/** Handler setningen om personen selv, og ikke om en bror, en far eller fire husmenn? */
function omSegSelv(p, t) {
  const i = Math.min(finnNavn(p, t), t.match(HANHUN)?.index ?? Infinity);
  return i < Infinity && !ANDRE.test(t.slice(0, i));
}
// «Det skjedde i 1831», «I 1801 hadde de fire sønner»: den som ikke har lest setningen før, vet ikke hva det handler om
const PEKER_TILBAKE = /^[«"]?(da det|det|den|de|dei|dette|disse|slik|der|dit|dermed|derfor|deretter|dagen etter|året etter|likevel|også|men|og|så)(?!\p{L})/iu;
function staarAlene(p, t) {
  if (PEKER_TILBAKE.test(t)) return false;
  // «de» og «dei» er greit når noen er nevnt først
  const de = t.match(/(?<!\p{L})(de|dei|dem|begge)(?!\p{L})(?! (?!tre |fire |hadde |fikk |bodde |begge )\p{L}+e(?!\p{L}))/u);
  return !de || finnNavn(p, t) < de.index || HANHUN.test(t.slice(0, de.index)) || / og /.test(t.slice(0, de.index));
}
/** «I 1903 utvandret han» → «I 1903 utvandret Ola», når setningen skal stå alene */
function medNavn(p, t) {
  const navn = String(p.fornavn || '').split(/\s+/)[0];
  return !navn || finnNavn(p, t) < Infinity ? t : t.replace(HANHUN, navn);
}

/** Hendelsene i én historie: { aar, slag, tittel, tekst, anker, bilder, vekt } */
export function hendelserI(p, iAar = new Date().getFullYear()) {
  const { innledning, seksjoner } = delArtikkel(p.historie || '');
  const fodt = omtrentligAar(p.fodt);
  const dod = omtrentligAar(p.dod);
  // Et årstall utenfor livet handler om noen andre (eller om boka det sto i)
  const mulig = (a) => a <= iAar && (fodt === null || a >= fodt) && a <= (dod !== null ? dod + 1 : fodt !== null ? fodt + 100 : iAar);
  const finn = (t) => { const m = String(t).match(AAR); return m && mulig(+m[1]) ? +m[1] : null; };
  const ut = [];
  const leggTil = (e, blokker, vekt) => {
    const bilder = blokker.filter((b) => b.type === 'bilde').map((b) => b.id);
    ut.push({ tekst: '', anker: '', ...e, bilder, vekt: vekt + (bilder.length ? 1 : p.bilde ? 0.4 : 0) });
  };

  const forst = innledning.length ? { anker: '', blokker: innledning } : seksjoner[0];
  const lengde = (p.historie || '').length;
  const forste = forst && lengde > LANG ? setninger(tekstAv(forst.blokker)).slice(0, 4) : [];
  const nr = forste.findIndex((t) => finn(t) !== null && !LIVSDATA.test(t) && slagAv(t)?.[0] !== 'bryllup' && staarAlene(p, t));
  const apning = forste[nr];
  if (apning) {
    const s = slagAv(apning);
    const neste = apning.length < KORT && forste[nr + 1] && !LIVSDATA.test(forste[nr + 1]) ? forste[nr + 1] : '';
    // De lengste historiene med bilde vinner når tiåret har mange
    leggTil({ aar: finn(apning), slag: s ? s[0] : 'annet', tittel: utdrag(medNavn(p, apning), 190), tekst: utdrag(neste, 150), anker: forst.anker }, forst.blokker,
      12 + Math.min(lengde / 4000, 2) + (/\{\{bilde:/.test(p.historie) || p.bilde ? 1.5 : 0));
  }

  for (const [tittel, anker, blokker] of [['', '', innledning], ...seksjoner.map((s) => [s.ren, s.anker, s.blokker])]) {
    const alle = setninger(tekstAv(blokker)).slice(0, 5);
    const iTittel = tittel && !LIVSDATA.test(tittel) ? finn(tittel) : null;
    if (iTittel !== null) {
      const s = slagAv(tittel) || alle.slice(0, 2).map(slagAv).find(Boolean);
      if (s && s[0] === 'bryllup' && !blokker.some((b) => b.type === 'bilde')) continue;
      leggTil({ aar: iTittel, slag: s ? s[0] : 'annet', tittel, tekst: utdrag(alle[0] || '', 150), anker }, blokker, 5 + (s ? s[1] / 3 : 0));
      continue;
    }
    const setning = alle.find((t) => {
      const s = slagAv(t);
      if (!s || finn(t) === null || LIVSDATA.test(t)) return false;
      if (s[0] === 'bryllup') return blokker.some((b) => b.type === 'bilde' && slagAv(renTekst(b.tekst || '').join(' '))?.[0] === 'bryllup'); // med når det er et bilde fra dagen
      return s[1] >= STERK && omSegSelv(p, t) && staarAlene(p, t);
    });
    if (!setning || setning === apning) continue;
    const s = slagAv(setning);
    const egen = tittel && slagAv(tittel)?.[0] === s[0]; // «Reiste til Amerika» sier det bedre enn setningen
    leggTil({ aar: finn(setning), slag: s[0], tittel: egen ? tittel : utdrag(medNavn(p, setning), 150), tekst: egen ? utdrag(setning, 150) : '', anker }, blokker, s[1] / 2);
  }
  return ut;
}

/** De beste i hvert tiår, i den rekkefølgen de skjedde. Samme hendelse fortalt av flere, er med én gang. */
export function velgHoydepunkter(hendelser, maks = PER_TIAAR) {
  const tiaar = new Map();
  for (const e of [...hendelser].sort((a, b) => b.vekt - a.vekt)) {
    const t = Math.floor(e.aar / 10) * 10;
    const valgt = tiaar.get(t) || tiaar.set(t, []).get(t);
    if (valgt.length >= maks || valgt.some((v) => v.id === e.id || (v.aar === e.aar && v.slag === e.slag && e.slag !== 'annet') || v.tittel === e.tittel)) continue;
    valgt.push(e);
  }
  for (const v of tiaar.values()) v.sort((a, b) => a.aar - b.aar);
  return tiaar;
}

/** Datoer: { hva, tid, aar, naar, ider } for alle fødsler, dødsfall og bryllup */
export function datoer(personer, slekt) {
  const ut = [];
  const leggTil = (hva, kode, ider) => {
    if (kode && sorteringsverdi(kode) !== null) ut.push({ hva, tid: sorteringsverdi(kode), aar: omtrentligAar(kode), naar: visDato(kode, { kort: true }), ider });
  };
  for (const p of personer) {
    if (p.ukjent) continue;
    leggTil('fodt', p.fodt, [p.id]);
    leggTil('dode', p.dod, [p.id]);
  }
  for (const k of slekt.relasjoner) {
    const par = [k.fra, k.til].map((id) => slekt.byId.get(id));
    if (k.type === 'partner' && k.variant === 'gift' && par.every((p) => p && !p.ukjent)) leggTil('gift', k.start, [k.fra, k.til]);
  }
  return ut.sort((a, b) => a.tid - b.tid);
}
