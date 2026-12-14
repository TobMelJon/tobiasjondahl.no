// Slektskap: hvem er hvem sin far, mor, partner, barn, og hva kaller vi dem på norsk.
import { stor, sorterEtterAlder } from './hjelp.js';

export function byggSlekt(personer) {
  const byId = new Map(personer.map((p) => [p.id, p]));
  const barnAv = new Map();
  const partnere = new Map();
  const leggTil = (kart, k, v) => {
    if (!kart.has(k)) kart.set(k, new Set());
    kart.get(k).add(v);
  };
  for (const p of personer) {
    for (const f of [p.far, p.mor]) if (f && byId.has(f)) leggTil(barnAv, f, p.id);
    if (p.partner && byId.has(p.partner) && p.partner !== p.id) {
      leggTil(partnere, p.id, p.partner);
      leggTil(partnere, p.partner, p.id);
    }
  }
  const sorter = (ider) => ider.map((id) => byId.get(id)).sort(sorterEtterAlder).map((p) => p.id);

  return {
    byId,
    personer,
    foreldre: (id) => {
      const p = byId.get(id);
      return p ? [p.far, p.mor].filter((f) => f && byId.has(f)) : [];
    },
    barn: (id) => sorter([...(barnAv.get(id) || [])]),
    partnere: (id) => [...(partnere.get(id) || [])],
    sosken: (id) => {
      const p = byId.get(id);
      if (!p) return [];
      return sorter(personer
        .filter((q) => q.id !== id && ((p.far && q.far === p.far) || (p.mor && q.mor === p.mor)))
        .map((q) => q.id));
    }
  };
}

/**
 * Korteste vei i slekta fra `fra` til `til`.
 * Steg: 'f' (opp til far), 'm' (opp til mor), 'd' (ned til barn), 'p' (til partner).
 */
export function finnVei(slekt, fra, til) {
  if (fra === til) return [];
  const forrige = new Map([[fra, null]]);
  let kø = [fra];
  for (let dybde = 0; dybde < 12 && kø.length; dybde++) {
    const neste = [];
    for (const id of kø) {
      const p = slekt.byId.get(id);
      const kanter = [];
      if (p.far && slekt.byId.has(p.far)) kanter.push(['f', p.far]);
      if (p.mor && slekt.byId.has(p.mor)) kanter.push(['m', p.mor]);
      for (const b of slekt.barn(id)) kanter.push(['d', b]);
      for (const q of slekt.partnere(id)) kanter.push(['p', q]);
      for (const [steg, ny] of kanter) {
        if (forrige.has(ny)) continue;
        forrige.set(ny, { id, steg });
        if (ny === til) {
          const vei = [];
          let cur = til;
          while (forrige.get(cur)) {
            const { id: fraId, steg: s } = forrige.get(cur);
            vei.unshift({ steg: s, id: cur });
            cur = fraId;
          }
          return vei;
        }
        neste.push(ny);
      }
    }
    kø = neste;
  }
  return null;
}

/** Gir { tekst, type, vei } for hvordan `til` er i slekt med `fra` */
export function relasjon(slekt, fra, til) {
  const vei = finnVei(slekt, fra, til);
  if (vei === null) return { tekst: 'Ikke koblet', type: 'ukjent', vei: null };
  return { ...navngi(slekt, fra, til, vei), vei };
}

function navngi(slekt, fra, til, vei) {
  const mal = slekt.byId.get(til);
  const g = (mann, kvinne, noytral) => (mal.kjonn === 'm' ? mann : mal.kjonn === 'k' ? kvinne : noytral);
  const sig = vei.map((s) => (s.steg === 'f' || s.steg === 'm' ? 'u' : s.steg)).join('');

  if (sig === '') return { tekst: 'Meg', type: 'rot' };

  if (/^u+$/.test(sig)) {
    const s = vei.map((x) => (x.steg === 'f' ? 'far' : 'mor'));
    const n = s.length;
    const side = s[0];
    if (n === 1) return { tekst: stor(s[0]), type: side };
    if (n === 2) return { tekst: stor(s[0] + s[1]), type: side };
    const prefiks = n === 3 ? 'olde' : 'tipp-'.repeat(n - 4) + 'tippolde';
    const detalj = s[0] + s[1] + 's ' + s.slice(2, -1).map((x) => x + 's ').join('') + s[n - 1];
    return { tekst: `${stor(prefiks + s[n - 1])} (${detalj})`, type: side };
  }

  if (/^d+$/.test(sig)) {
    const n = sig.length;
    const tekst = n === 1 ? g('Sønn', 'Datter', 'Barn')
      : ['', '', 'Barnebarn', 'Oldebarn', 'Tippoldebarn'][n] || 'Etterkommer';
    return { tekst, type: 'etterkommer' };
  }

  const kjonnOrd = (id, mann, kvinne, noytral) => {
    const p = slekt.byId.get(id);
    return p && p.kjonn === 'm' ? mann : p && p.kjonn === 'k' ? kvinne : noytral;
  };
  const side = vei[0].steg === 'f' ? 'far' : vei[0].steg === 'm' ? 'mor' : null;
  // Farbror/faster og morbror/moster
  const forelderSosken = (id) => kjonnOrd(id, side + 'bror', side === 'far' ? 'faster' : 'moster', side + 's søsken');

  switch (sig) {
    case 'ud': {
      const a = slekt.byId.get(fra);
      const helsosken = (a.far || null) === (mal.far || null) && (a.mor || null) === (mal.mor || null);
      const ord = g('bror', 'søster', 'søsken');
      return { tekst: stor(helsosken ? ord : 'halv' + ord), type: 'sosken' };
    }
    case 'uud':
      return { tekst: stor(forelderSosken(til)), type: side };
    case 'udd':
      return { tekst: stor(kjonnOrd(vei[1].id, 'bror', 'søster', 'søsken') + g('sønn', 'datter', 'barn')), type: 'sosken' };
    case 'uudd':
      return { tekst: g('Fetter', 'Kusine', 'Søskenbarn'), type: side };
    case 'uudp':
      return {
        tekst: `${g('Onkel', 'Tante', 'Tante/onkel')} (${forelderSosken(vei[2].id)} sin partner)`,
        type: 'inngiftet'
      };
    case 'uuud':
      return { tekst: g('Grandonkel', 'Grandtante', 'Grandonkel/-tante'), type: side };
    case 'uddd':
      return { tekst: g('Grandnevø', 'Grandniese', 'Grandnevø/-niese'), type: 'sosken' };
    case 'uuuddd':
      return { tekst: 'Tremenning', type: side };
    case 'p':
      return { tekst: 'Partner', type: 'partner' };
    case 'pu':
      return { tekst: g('Svigerfar', 'Svigermor', 'Svigerforelder'), type: 'inngiftet' };
    case 'dp':
      return { tekst: g('Svigersønn', 'Svigerdatter', 'Svigerbarn'), type: 'inngiftet' };
    case 'udp':
    case 'pud':
      return { tekst: g('Svoger', 'Svigerinne', 'Svoger/svigerinne'), type: 'inngiftet' };
    case 'up':
      return { tekst: g('Stefar', 'Stemor', 'Steforelder'), type: 'inngiftet' };
    case 'pd':
      return { tekst: g('Stesønn', 'Stedatter', 'Stebarn'), type: 'inngiftet' };
    case 'du':
      return { tekst: g('Far til barnet ditt', 'Mor til barnet ditt', 'Forelder til barnet ditt'), type: 'partner' };
    default:
      return { tekst: sig.includes('p') ? 'Inngiftet' : 'Slektning', type: sig.includes('p') ? 'inngiftet' : (side || 'slektning') };
  }
}

/** Farger for hver type slektskap */
export const FARGER = {
  rot: '#c8961c',
  far: '#2f6690',
  mor: '#b4533b',
  sosken: '#4f8a3c',
  partner: '#c0577a',
  etterkommer: '#7b5ea7',
  inngiftet: '#8a7f6c',
  slektning: '#8a7f6c',
  ukjent: '#a39d92'
};

export const TYPENAVN = {
  rot: 'Meg', far: 'Farsiden', mor: 'Morsiden', sosken: 'Søsken',
  partner: 'Partner', etterkommer: 'Etterkommere', inngiftet: 'Inngiftet'
};
