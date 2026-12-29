/* Hva veggene og dekkene er laget av, og hvor mye de demper wifi. Alt er valgfritt, og ingenting antas: uten valg gjelder tallene for en vanlig vegg.
   Tallene står bare her. De er omtrentlige, for 5 GHz, og kildene står i NETT.md. Er det målt mange nok steder, rettes de i nettkart.js.
   meta/bygg.veggtype og ytterveggtype: { '<etasje>': type }. meta/bygg.dekketype: { '<etasje>': type }, for dekket under den etasjen.
   rom.veggtyper: { '<nabo-id>': type }, unntaket for veggen mellom to rom. Den ligger alltid på rommet med den første id-en, så veggen har ett svar. */
(() => {
'use strict';
const SV = window.SV, { S, h, btn, clone, write, openForm, liste } = SV, { harPlan, naboer, vegger, hjorner } = SV.geo;
const TYPER = [['gips', 'Gips', 3], ['trepanel', 'Trepanel', 4], ['flis', 'Flis', 6], ['mur', 'Mur', 8], ['betong', 'Betong', 20]], DEKKER = [['tre', 'Tre', 10], ['betong', 'Betong', 25]];
/* dempingen i dB. «vegg» og «dekke» er når ingenting er valgt. */
const DB = { apning: 0, dor: 2, vegg: 4, dekke: 13, ...Object.fromEntries(TYPER.map(([k, , d]) => [k, d])), ...Object.fromEntries(DEKKER.map(([k, , d]) => ['dekke-' + k, d])) };
const NAVN = { vegg: 'Vegg uten valgt materiale', dekke: 'Dekke uten valgt materiale', ...Object.fromEntries(TYPER.map(([k, n]) => [k, n])), ...Object.fromEntries(DEKKER.map(([k, n]) => ['dekke-' + k, 'Dekke av ' + n.toLowerCase()])) };
const bygg = () => (S.meta || {}).bygg || {}, gyldig = (t, l = TYPER) => (l.some(x => x[0] === t) ? t : ''), eier = (a, b) => (a < b ? [a, b] : [b, a]);
const iEtasjen = e => gyldig((bygg().veggtype || {})[e]), egen = (a, b) => { const [x, y] = eier(a, b); return gyldig(((S.rom[x] || {}).veggtyper || {})[y]); };
function sett(a, b, type) {
  const [x, y] = eier(a, b); if (!S.rom[x]) return null; const r = clone(S.rom[x]), t = { ...(r.veggtyper || {}) }; if (type) t[y] = type; else delete t[y];
  if (Object.keys(t).length) r.veggtyper = t; else delete r.veggtyper; return write('rom', x, r);
}
/* Alle vegger mellom to rom i etasjen: { a, b, linjer: [[x1, y1, x2, y2]] } midt i veggen, og halv = halve tykkelsen */
let minne = { nr: -1 };
function mellom(etasje) {
  if (minne.nr !== SV.dataNr) minne = { nr: SV.dataNr, e: {} }; if (minne.e[etasje]) return minne.e[etasje];
  const rom = etasje === 'Ute' ? [] : liste('rom').filter(r => r.etasje === etasje && harPlan(r)), ut = new Map();
  for (const n of naboer(rom)) {
    const v = vegger(rom[n.i].plan)[n.vi], w = vegger(rom[n.j].plan)[n.wi], tykk = (w.mx - v.mx) * v.nx + (w.my - v.my) * v.ny, t = q => [[q.x1, q.y1], [q.x2, q.y2]].map(([x, y]) => x * -v.ny + y * v.nx).sort((a, b) => a - b), p = t(v), q = t(w), fra = Math.max(p[0], q[0]), til = Math.min(p[1], q[1]), k = v.x1 * v.nx + v.y1 * v.ny + tykk / 2;
    const [a, b] = eier(rom[n.i].id, rom[n.j].id), id = a + '/' + b; if (!ut.has(id)) ut.set(id, { a, b, linjer: [], halv: 0.05 }); const o = ut.get(id); o.halv = Math.max(o.halv, tykk / 2);
    o.linjer.push([-v.ny * fra + v.nx * k, v.nx * fra + v.ny * k, -v.ny * til + v.nx * k, v.nx * til + v.ny * k]);
  }
  return (minne.e[etasje] = [...ut.values()]);
}
/** Veggen nærmest et sted på arket. luft er hvor langt utenfor selve veggen trykket kan være, i meter. */
function ved(etasje, x, y, luft) {
  let best = null; for (const o of mellom(etasje)) for (const [x1, y1, x2, y2] of o.linjer) { const l = Math.hypot(x2 - x1, y2 - y1) || 1, t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / l / l)), d = Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1)) - o.halv; if (d <= luft && (!best || d < best.d)) best = { d, o }; }
  return best && best.o;
}
const navn = o => `Veggen mellom ${(S.rom[o.a] || {}).navn || 'rommet'} og ${(S.rom[o.b] || {}).navn || 'rommet'}`, typeNavn = t => (TYPER.find(x => x[0] === t) || [, ''])[1];
const etasjene = () => SV.ETASJER.filter(e => !['Ute', 'Ikke plassert'].includes(e) && liste('rom').some(r => r.etasje === e && harPlan(r)));
/** Det vanlige i hver etasje */
function rediger() {
  const et = etasjene(), old = bygg(), v = {}, valg = (l, tom) => [['', tom], ...l.map(([k, n]) => [k, n])], kort = e => (e === 'Kjeller / sokkel' ? 'sokkelen' : e === 'Loft' ? 'loftet' : e);
  et.forEach((e, i) => { v['v' + i] = iEtasjen(e); v['y' + i] = gyldig((old.ytterveggtype || {})[e]); v['d' + i] = gyldig((old.dekketype || {})[e], DEKKER); });
  openForm({ title: 'Vegger og dekker', values: v,
    fields: et.flatMap((e, i) => [{ key: 'v' + i, label: `Vegger inne i ${kort(e)}`, type: 'select', half: true, options: valg(TYPER, 'Vet ikke'), hint: i ? undefined : 'Det vanligste. Er én vegg annerledes, åpner du rommet i kartet og velger veggen der.' }, { key: 'y' + i, label: `Yttervegger i ${kort(e)}`, type: 'select', half: true, options: valg(TYPER, 'Vet ikke') }, ...(i ? [{ key: 'd' + i, label: `Dekket mellom ${kort(et[i - 1])} og ${kort(e)}`, type: 'select', options: valg(DEKKER, 'Vet ikke') }] : [])]),
    onSave: n => {
      const ny = clone(old); for (const [k, f] of [['v', 'veggtype'], ['y', 'ytterveggtype'], ['d', 'dekketype']]) { const o = { ...(old[f] || {}) }; et.forEach((e, i) => { if (n[k + i]) o[e] = n[k + i]; else if (k !== 'd' || i) delete o[e]; }); if (Object.keys(o).length) ny[f] = o; else delete ny[f]; }
      write('meta', 'bygg', ny);
    } });
}
/** Knappene for én vegg, til arket i Plan */
function valg(o) {
  const t = egen(o.a, o.b), std = iEtasjen(S.rom[o.a].etasje), sett_ = k => { sett(o.a, o.b, k); SV.render(); };
  return h('div', { class: 'chips vegg-valg', role: 'group', 'aria-label': 'Hva er veggen laget av?' }, [...TYPER.map(([k, n]) => [k, n]), ['', std ? `Som ellers (${typeNavn(std).toLowerCase()})` : 'Vet ikke']].map(([k, n]) => h('button', { type: 'button', class: 'btn lagknapp', id: 'vegg_' + (k || 'ingen'), 'aria-pressed': String(t === k), onclick: () => sett_(k) }, n)));
}
SV.vegg = { TYPER, DEKKER, DB, NAVN, iEtasjen, egen, type: (a, b) => egen(a, b) || iEtasjen((S.rom[a] || {}).etasje), ytter: e => gyldig((bygg().ytterveggtype || {})[e]), dekke: e => gyldig((bygg().dekketype || {})[e], DEKKER), sett, mellom, ved, navn, typeNavn, rediger, valg, noe: () => !!(bygg().veggtype || bygg().dekketype || Object.values(S.rom).some(r => r.veggtyper)) };
})();
