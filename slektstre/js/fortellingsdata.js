// Fortellingene på tvers av slekta, uten noe som tegner: hvem som er med, hva som er neste, og søk.
// En fortelling: { id, nr, tittel, ingress, bilde: <vedlegg-id>, bildefokus, tekst, personer: [id], steder: [..], fra, til }.
// Teksten skrives som historiene på personsidene (se wiki.js).
import { h } from './hjelp.js';
import { renTekst } from './wiki.js';
import { brett } from './sok.js';

const ORD_I_MINUTTET = 200;

/** I rekkefølge etter nummer. Tåler at noe mangler. */
export const iRekkefolge = (liste) => (liste || []).filter((f) => f && f.id && f.tittel && f.tekst).sort((a, b) => (a.nr ?? 1e9) - (b.nr ?? 1e9));

/** Alle som er med: de som er satt opp, og de teksten lenker til. Med `byId` bare dem leseren kan se. */
export function folkI(f, byId = null) {
  const ider = new Set([...(f.personer || []), ...[...f.tekst.matchAll(/\]\(#\/person\/([\w-]+)\)/g)].map((m) => m[1])]);
  return [...ider].filter((id) => !byId || (byId.has(id) && !byId.get(id).ukjent));
}

export const fortellingerOm = (liste, id) => liste.filter((f) => folkI(f).includes(id));

/** Den neste i rekkefølgen, og den første etter den siste */
export function nesteFortelling(liste, id) {
  const i = liste.findIndex((f) => f.id === id);
  return i < 0 || liste.length < 2 ? null : liste[(i + 1) % liste.length];
}

const bildeIder = (f) => [...f.tekst.matchAll(/^\s*\{\{\s*bilde:\s*([\w-]+)/gim)].map((m) => m[1]);
/** Vedleggene fortellingen bruker, forsidebildet først */
export const vedleggI = (f) => [...new Set([f.bilde, ...bildeIder(f)].filter(Boolean))];

/** Hvilken del av forsidebildet som vises når det beskjæres: «topp», «midt» eller «bunn». Alt annet blir midten. */
export function bildeplass(f) {
  const fokus = String(f.bildefokus ?? '').trim().toLowerCase();
  return `50% ${fokus === 'topp' ? 0 : fokus === 'bunn' ? 100 : 50}%`;
}

export const minutter = (f) => Math.max(1, Math.round(renTekst(f.tekst).join(' ').split(/\s+/).length / ORD_I_MINUTTET));

const aar = (v) => (String(v ?? '').match(/\d{4}/) || [''])[0];
/** «1958–1969», eller bare ett år */
export function tidsrom(f) {
  const [a, b] = [aar(f.fra), aar(f.til)];
  return a && b && a !== b ? `${a}–${b}` : a || b;
}

/** Fortellingene med alle ordene i søket: treff i tittelen først, så i ingress, steder og navn, til slutt i teksten */
export function sokFortellinger(liste, byId, sporring) {
  const ord = brett(sporring).split(' ').filter(Boolean);
  if (!ord.length) return liste;
  const har = (tekst) => ord.every((o) => ` ${brett(tekst)}`.includes(` ${o}`));
  const plass = (f) => {
    if (har(f.tittel)) return 0;
    const om = [f.tittel, f.ingress, tidsrom(f), ...(f.steder || []), ...folkI(f, byId).map((id) => byId.get(id).navn)].join(' ');
    return har(om) ? 1 : har(`${om} ${renTekst(f.tekst).join(' ')}`) ? 2 : 3;
  };
  return liste.map((f) => [f, plass(f)]).filter(([, n]) => n < 3).sort((a, b) => a[1] - b[1]).map(([f]) => f);
}

/**
 * Det nettleseren husker om lesingen: { sist, steder: { id: { blokk, del, andel } }, lest: [id] }.
 * Stedet er avsnittet, hvor langt inn i det, og hvor mye av teksten som er lest. Tåler rot, og den eldre formen med bare ett sted.
 */
export function lesing(raa) {
  const x = raa && typeof raa === 'object' && !Array.isArray(raa) ? raa : {};
  if (x.id && x.andel) return { sist: x.id, steder: { [x.id]: { blokk: x.blokk, del: x.del, andel: x.andel } }, lest: [] };
  return { sist: x.sist || null, steder: { ...x.steder }, lest: Array.isArray(x.lest) ? x.lest : [] };
}
export const medSted = (l, id, sted) => ({ ...l, sist: id, steder: { ...l.steder, [id]: sted } });
export function medFerdig(l, id) {
  const { [id]: _, ...steder } = l.steder;
  return { sist: id, steder, lest: [...new Set([...l.lest, id])] };
}

/**
 * Det leseren bør få øverst: { f, andel } for den siste som er påbegynt, eller { f } for den neste uleste
 * etter den siste som ble ferdig. null når ingenting er lest, eller alt.
 */
export function lesVidere(liste, l) {
  const paabegynt = [l.sist, ...Object.keys(l.steder)].map((id) => liste.find((f) => f.id === id)).find((f) => f && l.steder[f.id]);
  const i = liste.findIndex((f) => f.id === l.sist);
  // Er den siste ferdig, går den neste i rekka foran noe man tittet i før
  if (i >= 0 && !l.steder[l.sist] && l.lest.includes(l.sist)) {
    const neste = [...liste.slice(i + 1), ...liste.slice(0, i)].find((f) => !l.lest.includes(f.id));
    if (neste) return l.steder[neste.id] ? { f: neste, andel: l.steder[neste.id].andel } : { f: neste };
  }
  return paabegynt ? { f: paabegynt, andel: l.steder[paabegynt.id].andel } : null;
}

export const lenkeTilFortelling = (f) => `#/fortellinger/${encodeURIComponent(f.id)}`;

/** Lenken på historiesidene. Kommer bare når det finnes fortellinger. */
export function inngang(app, side) {
  const topp = side.querySelector('.wiki-topp');
  app.hentFortellinger?.().then((liste) => {
    if (liste.length && topp?.isConnected) topp.append(h('p', { class: 'fort-inngang' }, h('a', { href: '#/fortellinger' }, 'Fortellinger på tvers av slekta')));
  });
}
