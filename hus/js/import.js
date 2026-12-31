// Sikkerhetskopi: eksport og import av samme JSON som den gamle appen lager:
// { eksportert, meta: { id: rad }, rom: { id: rad }, … }. Importen beholder id-ene og sletter aldri noe.
import { like } from './flett.js';
import { radnavn, forskjeller, feltnavn } from './endringer.js';

const arr = (o) => o && typeof o === 'object' && !Array.isArray(o);
/* Navn alle objekter i JavaScript har fra før (__proto__, constructor, toString …). En rad som heter det, ville truffet språket og ikke huset. */
const sperret = (id) => id in Object.prototype;

/** Ren funksjon: hva skjer hvis denne kopien hentes inn? */
export function vurder(tekst, S, samlinger) {
  let k;
  try { k = JSON.parse(String(tekst).replace(/^\uFEFF/, '')); } catch { return { feil: 'Dette er ikke en gyldig JSON-fil.' }; }
  if (!arr(k) || !samlinger.some((c) => arr(k[c]))) return { feil: 'Fant ingen data om huset i filen. Velg sikkerhetskopien som heter noe med .json.' };
  const ut = { dato: typeof k.eksportert === 'string' ? k.eksportert : '', nye: [], ulike: [], like: 0, ugyldige: [], ukjente: [], utenFil: 0 };
  for (const [c, rader] of Object.entries(k)) {
    if (c === 'eksportert') continue;
    if (!samlinger.includes(c) || !arr(rader)) { ut.ukjente.push(c); continue; }
    for (const [id, data] of Object.entries(rader)) {
      if (!arr(data) || !id || id.length > 200 || id.includes('/') || sperret(id) || JSON.stringify(data).length > 400000) { ut.ugyldige.push(c + '/' + id); continue; }
      const her = Object.prototype.hasOwnProperty.call(S[c], id) ? S[c][id] : undefined;
      if (!her) ut.nye.push({ samling: c, id, data });
      else if (like(her, data)) { ut.like++; continue; }
      else ut.ulike.push({ samling: c, id, data, her });
      if ((c === 'dokumenter' && data.fil) || (c === 'plan' && data.bilde)) ut.utenFil++;
    }
  }
  return ut;
}

const SV = typeof window !== 'undefined' ? window.SV : null;
if (SV) {
  const { S, ui, h, btn, toast } = SV;
  const NAVN = { meta: 'Innstillinger', skap: 'Sikringsskap', kurser: 'Kurser', rom: 'Rom', punkter: 'Punkter', apninger: 'Dører og vinduer', uteplasser: 'Terrasser og carport', saker: 'Saker', vedlikehold: 'Vedlikehold', plan: 'Bilder å tegne etter', nett: 'Nettutstyr', nettmal: 'Nettmålinger', dokumenter: 'Dokumenter' };
  const st = { tekst: '', fil: '', v: null, bytt: false };
  const les = (tekst, fil) => { Object.assign(st, { tekst, fil, v: vurder(tekst, S, SV.COLLS), bytt: false }); SV.render(); };
  const antall = (n, en, flere) => `${n} ${n === 1 ? en : flere}`;

  const hentInn = () => {
    // Regnes ut på nytt: noe kan ha endret seg siden forhåndsvisningen
    const v = vurder(st.tekst, S, SV.COLLS), rader = [...v.nye, ...(st.bytt ? v.ulike : [])];
    let g = null;
    for (const r of rader) g = SV.write(r.samling, r.id, r.data);
    Object.assign(st, { tekst: '', fil: '', v: null });
    SV.render(); toast(`${antall(rader.length, 'rad', 'rader')} hentet inn.`, g);
  };
  function forhand(v) {
    if (v.feil) return h('div', { class: 'blk' }, h('p', { class: 'flag warn', text: v.feil }), h('div', { class: 'acts' }, btn('Lukk', () => { st.v = null; SV.render(); })));
    const n = v.nye.length + (st.bytt ? v.ulike.length : 0);
    return [
      h('div', { class: 'blk' }, h('h3', { text: 'Forhåndsvisning' }), h('p', { text: `${st.fil}${v.dato ? ', laget ' + SV.fmtDato(v.dato) : ''}. Ingenting er lagret ennå.` })),
      h('div', { class: 'imp-tabell' }, h('b', { text: 'Samling' }), h('b', { text: 'Nye' }), h('b', { text: 'Ulike' }),
        SV.COLLS.map((c) => [c, v.nye.filter((x) => x.samling === c).length, v.ulike.filter((x) => x.samling === c).length]).filter((x) => x[1] || x[2]).map(([c, a, b]) => [h('span', { text: NAVN[c] || c }), h('span', { text: String(a) }), h('span', { text: String(b) })])),
      h('div', { class: 'blk' },
        v.like ? h('p', { class: 'small', text: `${antall(v.like, 'rad ligger', 'rader ligger')} her allerede og er helt like. De hoppes over.` }) : null,
        v.ulike.length ? [
          h('label', { class: 'inline' }, h('input', { type: 'checkbox', id: 'imp_bytt', checked: st.bytt, onchange: (e) => { st.bytt = e.target.checked; SV.render(); } }), `Bytt ut ${antall(v.ulike.length, 'raden som er ulik', 'radene som er ulike')} med kopien`),
          h('p', { class: 'small dim', text: st.bytt ? 'Det som ligger her nå, erstattes for disse:' : 'Uten hake beholdes det som ligger her. Dette er ulikt:' }),
          h('ul', { class: 'small imp-liste' }, v.ulike.slice(0, 15).map((x) => h('li', { text: `${NAVN[x.samling]}: ${radnavn(x.samling, x.id, x.her)} (${forskjeller(x.her, x.data).map(feltnavn).join(', ').toLowerCase() || 'dato'})` })), v.ulike.length > 15 ? h('li', { text: `og ${v.ulike.length - 15} til` }) : null)] : null,
        v.utenFil ? h('p', { class: 'flag warn', text: `${antall(v.utenFil, 'dokument eller bilde har', 'dokumenter eller bilder har')} en fil som ikke følger med i kopien. Radene kommer inn, men filene må lastes opp på nytt.` }) : null,
        v.ugyldige.length ? h('p', { class: 'flag warn', text: `Kan ikke leses, hoppes over: ${v.ugyldige.slice(0, 8).join(', ')}${v.ugyldige.length > 8 ? ' …' : ''}` }) : null,
        v.ukjente.length ? h('p', { class: 'small dim', text: `Ukjent innhold som hoppes over: ${v.ukjente.join(', ')}` }) : null,
        h('p', { class: 'small', text: 'Ingenting slettes, og hele importen kan angres under Siste endringer.' }),
        h('div', { class: 'acts' }, n ? btn(`Hent inn ${antall(n, 'rad', 'rader')}`, hentInn, 'primary') : h('span', { class: 'small', text: 'Ingenting nytt å hente inn.' }), btn('Avbryt', () => { Object.assign(st, { tekst: '', v: null }); SV.render(); })))
    ];
  }
  SV.innstillingDeler = [() => SV.valg.del(), () => SV.vHomey(), () => {
    const inp = h('input', { type: 'file', id: 'imp_fil', accept: '.json,application/json', hidden: true, onchange: async () => { const f = inp.files[0]; if (f) les(await f.text(), f.name); } });
    return h('section', null, h('h2', { text: 'Sikkerhetskopi' }), h('p', { class: 'lede small', text: 'Hele journalen i én fil. Du kan hente inn en kopi herfra eller fra den gamle appen. Bildene og filene følger ikke med.' }),
      h('div', { class: 'sheet' }, h('div', { class: 'blk' }, h('div', { class: 'acts' }, inp,
        btn('Last ned kopi', () => SV.lastNed(`huset-${SV.today()}.json`, SV.jsonKopi(), 'application/json')), ui.readOnly ? null : btn('Hent inn en kopi', () => inp.click()))),
      st.v ? forhand(st.v) : null));
  }];
}
