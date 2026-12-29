// Høydepunktene i tidslinjen: hendelser det er verdt å stoppe ved, funnet i overskriftene og de første setningene i historiene.
import { omtrentligAar, sorteringsverdi, visDato } from './dato.js';
import { delArtikkel, renTekst } from './wiki.js';
import { utdrag } from './historier.js';

// Hva slags hendelse det er, og hvor mye den teller. Den første som passer, gjelder.
const SLAG = [
  ['krig', 5, /\b(krig(en|ens|s\p{L}*)?|felttog\p{L}*|okkupasjon\p{L}*|motstands\p{L}*|krigsfang\p{L}*|konsentrasjonsleir\p{L}*|slaget ved|torpeder\p{L}*|bomb(et|ing|ene)\p{L}*|9\. april|frigjøring\p{L}*|verdenskrig\p{L}*)/iu],
  ['forlis', 5, /\b(forlis\p{L}*|skipbrudd\p{L}*|havari\p{L}*|druknet?|drukna|omkom|kantret)\b/iu],
  ['brann', 4.5, /\b(brann(en)?|storbrann\p{L}*|bybrann\p{L}*|brant (ned|opp)|brann ned|nedbrent)\b/iu],
  ['ras', 4.5, /\b(ras(et)?|skred(et)?|snøskred\p{L}*|steinras\p{L}*|flom(men)?|ulykke[nr]?|uvær(et)?|orkan(en)?)\b/iu],
  ['utvandring', 4.5, /\b(ut-?vandr\p{L}*|emigrer\p{L}*|amerika\p{L}*|reiste til (usa|canada|australia))/iu],
  ['sykdom', 3.5, /\b(spanskesyken?|spanska|kolera\p{L}*|svartedauden?|tuberkulose\p{L}*|spedalsk\p{L}*|epidemi\p{L}*|uår(et|ene)?|hungersnød\p{L}*)\b/iu],
  ['gard', 3.5, /\b(kjøpte|kjøpet av|skjøte[tr]?|odel\p{L}*|bygslet|bygsla|festebrev\p{L}*|bygselbrev\p{L}*|ryddet|overtok (gården|garden|bruket)|gårdskjøp\p{L}*|bygde (huset|gården|garden))\b/iu],
  ['verv', 3.5, /\b(ordfører\p{L}*|stortings\p{L}*|lensmann\p{L}*|kongens fortjenst\p{L}*|medalje\p{L}*|eidsvoll\p{L}*|grunnla\p{L}*)\b/iu],
  ['bryllup', 2, /\b(bryllup\p{L}*|giftet seg|gifta seg|vigsel\p{L}*|brudepar\p{L}*)\b/iu]
];
const AAR = /(?<![\d.,–-])(1[3-9]\d\d|20\d\d)(?![\d]|\s?(kr|kroner|daler|mål|meter)\b)/;
const PER_TIAAR = 3;

export const slagAv = (tekst) => SLAG.find(([, , r]) => r.test(tekst)) || null;

const setninger = (tekst) => tekst.split(/(?<=[.!?]»?)\s+(?=[«A-ZÆØÅ])/);
const tekstAv = (blokker) => blokker.filter((b) => b.type !== 'bilde').flatMap((b) => (b.type === 'ul' || b.type === 'ol' ? b.punkter : [b.tekst])).flatMap((t) => renTekst(t)).map((t) => t.trim()).filter(Boolean).join(' ');

/** Hendelsene i én historie: { aar, slag, tittel, tekst, anker, bilder, vekt } */
export function hendelserI(p, iAar = new Date().getFullYear()) {
  const { innledning, seksjoner } = delArtikkel(p.historie || '');
  const fodt = omtrentligAar(p.fodt);
  const dod = omtrentligAar(p.dod);
  // Et årstall utenfor livet handler om noen andre (eller om boka det sto i)
  const mulig = (a) => a <= iAar && (fodt === null || a >= fodt) && a <= (dod !== null ? dod + 1 : fodt !== null ? fodt + 100 : iAar);
  const finn = (t) => { const m = String(t).match(AAR); return m && mulig(+m[1]) ? +m[1] : null; };
  const ut = [];
  const del = (tittel, anker, blokker, iTittel) => {
    const tekst = tekstAv(blokker);
    const alle = setninger(tekst);
    const bilder = blokker.filter((b) => b.type === 'bilde').map((b) => b.id);
    const bildetekst = blokker.filter((b) => b.type === 'bilde').map((b) => renTekst(b.tekst || '').join(' ')).join(' ');
    let slag = tittel ? slagAv(tittel) : null;
    let aar = tittel ? finn(tittel) : null;
    let setning = '';
    for (const t of alle.slice(0, tittel ? 4 : 5)) {
      if (aar !== null && slag) break;
      const s = slagAv(t);
      const a = finn(t);
      // Uten noe i overskriften må hendelsen og året stå i samme setning
      if (!slag && aar === null) { if (s && a !== null) { slag = s; aar = a; setning = t; } } else if (!slag && s) { slag = s; setning = t; } else if (aar === null && a !== null) aar = a;
    }
    if (aar === null || (!slag && !iTittel)) return;
    // Bryllup er med når det er et bilde fra dagen
    if (slag && slag[0] === 'bryllup' && !(bilder.length && slagAv(bildetekst)?.[0] === 'bryllup')) return;
    ut.push({
      aar, slag: slag ? slag[0] : 'annet', tittel: tittel || utdrag(setning, 130), tekst: tittel ? utdrag(setning || alle[0] || '', 150) : '', anker, bilder,
      vekt: (slag ? slag[1] : 2) + (tittel ? 1.5 : 0) + (bilder.length ? 1 : p.bilde ? 0.4 : 0)
    });
  };
  del('', '', innledning, false);
  for (const s of seksjoner) del(s.ren, s.anker, s.blokker, true);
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
