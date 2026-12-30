// Hvordan endringer vises for folk: navn på feltene, hva som er endret, og spørsmålet du får når
// to har endret det samme.
import { like } from './flett.js';
const SV = window.SV;
const { S, h, btn } = SV;

const SAMLING = { meta: 'Innstilling', skap: 'Sikringsskap', kurser: 'Kurs', rom: 'Rom', punkter: 'Punkt', apninger: 'Dør eller vindu', uteplasser: 'Uteplass', saker: 'Sak', vedlikehold: 'Vedlikehold', plan: 'Bilde å tegne etter', nett: 'Nettutstyr', nettmal: 'Nettmåling', dokumenter: 'Dokument' };
const META = { hus: 'Husfakta', nod: 'Hvis noe skjer', sol: 'Sol', bygg: 'Bygget', veiledning: 'Veiledning', smart: 'Smarthuset', gjore: 'Å gjøre' };
const FELT = {
  navn: 'Navn', tittel: 'Tittel', notat: 'Notat', etasje: 'Etasje', del: 'Del av huset', plan: 'Plassering og mål', pos: 'Plassering', kursId: 'Kurs', romId: 'Rom', skapId: 'Sikringsskap', forelderId: 'Koblet til', sakId: 'Sak',
  montert: 'Montert år', prosjektId: 'Prosjekt', fase: 'Når bildet er tatt', flate: 'Flate', romIder: 'Rom', liste: 'Liste', bekreftet: 'Testet', testet: 'Testet dato', homey: 'Enhet i Homey', iRunden: 'Med i sikringsrunden', ikkeKurs: 'Gjelder ikke kursen', watt: 'Effekt', ampere: 'Sikring', kar: 'Type sikring', tverrsnitt: 'Kabel', jord: 'Jord', nr: 'Kursnummer', nett: 'Nettsystem', hovedsikring: 'Hovedsikring', jfb: 'Jordfeilbryter', plassering: 'Plassering', sort: 'Rekkefølge',
  status: 'Status', type: 'Type', system: 'System', alvor: 'Alvor', symptom: 'Symptom', nesteSteg: 'Neste steg', hypoteser: 'Hypoteser', logg: 'Logg', historikk: 'Utført', kategori: 'Kategori', antall: 'Gjentas etter', enhet: 'Enhet', maaned: 'Fast måned', forslag: 'Forslag', engang: 'Engangsjobb',
  dato: 'Dato', tid: 'Klokkeslett', sted: 'Sted', dbm: 'Signal', ping: 'Ping', ned: 'Ned', opp: 'Opp', node: 'Node', kanal: 'Kanal', tap: 'Tap', merke: 'Modell', kobling: 'Kobling', lenke: 'Lenke', fil: 'Fil', bilde: 'Bilde', farge: 'Farge', fakta: 'Fakta',
  forside: 'Retning', lat: 'Breddegrad', lon: 'Lengdegrad', hinder: 'Hindringer', horisont: 'Fjellene rundt', etasjer: 'Høyder', yttervegg: 'Yttervegg', innervegg: 'Innervegg', tak: 'Tak', malt: 'Målt', bunn: 'Bunn', topp: 'Topp',
  veggtyper: 'Veggmaterialer', veggtype: 'Vegger inne', ytterveggtype: 'Yttervegger', dekketype: 'Dekker', pingTil: 'Ping målt mot', bak: 'Står bak', styrer: 'Styrer', slag: 'Slag', punkter: 'Vei', ligger: 'Ligger', sikkerhet: 'Sett eller antatt', kilde: 'Hvordan vi vet det', bilder: 'Bilder', fra: 'Fra', til: 'Til', start: 'Første ende går', slutt: 'Siste ende går', mobler: 'Møbler', omriss: 'Omriss', kartlagt: 'Ferdig kartlagt', punktId: 'Punkt', nettId: 'Nettutstyr', uteplassId: 'Uteplass', fasade: 'Fasade', pipe: 'Pipe', terreng: 'Terreng', hoyde: 'Høyde', hjorner: 'Hjørner', rekkverk: 'Rekkverk', stolper: 'Stolper', fra: 'Fra', til: 'Til', bredde: 'Bredde',
  hovedkran: 'Hovedkran', hovedbryter: 'Hovedbryter', slukkere: 'Slukkere', nettselskap: 'Nettselskap', rorlegger: 'Rørlegger', elektriker: 'Elektriker', forsikring: 'Forsikring'
};
const PEKER = { romId: 'rom', kursId: 'kurser', skapId: 'skap', forelderId: 'nett', sakId: 'saker', prosjektId: 'meta', punktId: 'punkter', nettId: 'nett', uteplassId: 'uteplasser' };
const SKJULT = new Set(['oppdatert', 'opprettet', 'filtype', 'storrelse', 'id']);

export const feltnavn = (k) => FELT[k] || SV.stor(k);
export function radnavn(samling, id, data) {
  const d = data || {};
  if (samling === 'meta' && id.startsWith('prosjekt-')) return d.navn || 'Prosjekt';
  if (samling === 'meta' && id.startsWith('foring-')) return ((SV.foring.SLAG[d.slag] || ['Ledning eller rør'])[0]) + (d.etasje ? ', ' + d.etasje : '');
  if (samling === 'meta') return META[id] || SV.stor(id);
  if (samling === 'plan') return SAMLING.plan;
  if (samling === 'apninger') return SV.stor(d.type || 'åpning') + (d.etasje ? ' i ' + d.etasje : '');
  return d.navn || d.tittel || d.sted || 'uten navn';
}
export function verdi(k, v) {
  if (v == null || v === '') return 'tomt';
  if (typeof v === 'boolean') return v ? 'ja' : 'nei';
  if (typeof v === 'number') return SV.nb2 ? SV.nb2(v) : String(v).replace('.', ',');
  if (PEKER[k]) { const r = S[PEKER[k]][v]; return r ? (k === 'kursId' ? SV.kursTittel(r) : r.navn || r.tittel) : 'slettet'; }
  if (k === 'bak' || k === 'fra' || k === 'til') return (S.punkter[v] || S.nett[v] || { navn: 'slettet' }).navn;
  if (k === 'plan' && v.b) return `${SV.nb(v.b)} × ${SV.nb(v.d)} m, ved x ${SV.nb(v.x)}, y ${SV.nb(v.y)}`;
  if (k === 'pos') return [v.x != null ? `${Math.round(v.x * 100)} % / ${Math.round(v.y * 100)} %` : '', v.z != null ? SV.nb(v.z) + ' m over gulvet' : ''].filter(Boolean).join(', ') || 'ikke satt';
  if (Array.isArray(v)) return v.length + (v.length === 1 ? ' punkt' : ' punkter');
  if (typeof v === 'object') return 'endret';
  const t = String(v).replace(/\s+/g, ' ');
  return t.length > 140 ? t.slice(0, 139) + '…' : t;
}
export function forskjeller(gammel, ny) {
  const g = gammel || {}, n = ny || {};
  return [...new Set([...Object.keys(g), ...Object.keys(n)])].filter((k) => !SKJULT.has(k) && !like(g[k] === '' ? null : g[k], n[k] === '' ? null : n[k]));
}

let navnFor = () => '';
export function settNavn(fn) { navnFor = fn; }
export const hvem = (id) => navnFor(id) || 'En annen';

/** Spør når begge har endret det samme. Gir 'min' eller 'deres'. Dialogen kan ikke lukkes uten å velge. */
export function sporOm({ type, samling, id, min, deres, felt, av }) {
  const navn = radnavn(samling, id, min || deres), dlg = document.getElementById('spor');
  return new Promise((ok) => {
    const velg = (v) => () => { dlg.close(); dlg.replaceChildren(); ok(v); };
    const hva = type === 'slettet' ? `${hvem(av)} har slettet «${navn}» mens du endret den.`
      : type === 'sletter' ? `${hvem(av)} har endret «${navn}» siden du så den sist. Vil du slette den likevel?`
        : `${hvem(av)} har lagret «${navn}» mens du endret den. Alt annet er slått sammen, men dette har dere endret begge to:`;
    const [a, b] = type === 'slettet' ? ['Lagre min utgave', 'La den være slettet'] : type === 'sletter' ? ['Slett likevel', 'Behold den'] : ['Bruk min', 'Behold den andre'];
    dlg.replaceChildren(h('div', { class: 'form' },
      h('header', { class: 'form-head' }, h('h2', { text: type === 'felt' ? 'Dere har endret det samme' : 'Endret av en annen' })),
      h('div', { class: 'spor-tekst' }, h('p', { text: hva }),
        type === 'felt' ? felt.map((k) => h('div', { class: 'spor-felt' }, h('h3', { text: feltnavn(k) }),
          h('p', null, h('span', { class: 'meta', text: 'Din' }), h('span', { text: verdi(k, min[k]) })),
          h('p', null, h('span', { class: 'meta', text: 'Den andre' }), h('span', { text: verdi(k, deres[k]) })))) : null),
      h('footer', { class: 'form-foot' }, h('span', { class: 'spacer' }), btn(b, velg('deres')), btn(a, velg('min'), 'primary'))));
    dlg.oncancel = (e) => e.preventDefault();
    dlg.onclose = () => { if (dlg.childNodes.length) dlg.showModal(); };
    dlg.showModal();
  });
}

const HANDLING = { ny: 'Lagt til', endret: 'Endret', slettet: 'Slettet' };
/** Én gruppe i endringsloggen som linjer: hva som skjedde med hver rad */
export function gruppelinjer(g) {
  return g.rader.map((x) => {
    const f = x.handling === 'endret' ? forskjeller(x.gammel, x.ny) : [];
    return {
      tekst: `${HANDLING[x.handling]}: ${SAMLING[x.samling] || x.samling} «${radnavn(x.samling, x.id, x.ny || x.gammel)}»`,
      detaljer: f.slice(0, 5).map((k) => `${feltnavn(k)}: ${verdi(k, (x.gammel || {})[k])} → ${verdi(k, (x.ny || {})[k])}`).concat(f.length > 5 ? [`og ${f.length - 5} felt til`] : [])
    };
  });
}
