/* Angre og gjør om, likt på alle sidene. Hvert trykk på Lagre, hvert drag og hver sletting er ett steg.
   Angringen er en vanlig endring gjennom laget, så den virker uten nett og kommer med i loggen som alt annet.
   Bare feltene du selv endret, settes tilbake, og bare når ingen har endret dem etterpå. Pilene gjelder det siste som ble gjort,
   og bare i ti minutter, så ingen angrer noe gammelt med et uhell. Ble det gjort på en annen side, spør de først. Eldre endringer ligger under Innstillinger, Siste endringer. */
(() => {
'use strict';
const SV = window.SV;
const { S, ui, $, clone, nb, h, btn } = SV;
const VARER = 10 * 60000;
const NAVN = { rom: 'rommet', punkter: 'punktet', kurser: 'kursen', skap: 'skapet', saker: 'saken', vedlikehold: 'oppgaven', nett: 'enheten', nettmal: 'målingen', dokumenter: 'dokumentet', plan: 'plantegningen', apninger: 'åpningen', uteplasser: 'uteplassen', meta: 'opplysningene' };
let bak = [], fram = [], retning = null, samle = '', vekker = 0;
/* Det siste som fortsatt kan tas med pilene */
const naer = vei => { const x = (vei === 'bak' ? bak : fram).slice(-1)[0]; return x && Date.now() - x.tid < VARER ? x : null; };
const lik = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const felt = p => [...new Set([...Object.keys(p.fra || {}), ...Object.keys(p.til || {})])].filter(k => !lik((p.fra || {})[k], (p.til || {})[k]));

/* Kalles av lagre() i kjerne.js for hver rad */
function noter(c, id, fra, til, gruppe) {
  const liste = retning === 'bak' ? fram : bak; if (!retning) fram = [];
  let sist = liste[liste.length - 1];
  /* flere trykk på − og + for det samme blir ett steg */
  if (samle && !retning) { if (sist && sist.samle === samle) sist.gruppe = gruppe; }
  if (!sist || sist.gruppe !== gruppe) { sist = { gruppe, poster: [] }; liste.push(sist); if (liste.length > 60) liste.shift(); }
  const gml = sist.poster.find(p => p.c === c && p.id === id);
  if (gml) gml.til = til ? clone(til) : null; else sist.poster.push({ c, id, fra: fra ? clone(fra) : null, til: til ? clone(til) : null });
  if (!retning) sist.samle = samle;
  sist.tid = Date.now(); sist.view = ui.view;
}
/* «Stua», «Kurs 04» eller «punktet». Er det flere rader, nevnes den viktigste og hvor mange til. */
function tekst(x) {
  const p = x.poster.find(q => q.c === 'rom') || x.poster[0], r = p.til || p.fra, n = x.poster.length - 1;
  const navn = p.c === 'kurser' ? SV.kursKort(r) : p.c === 'apninger' ? { dør: 'døra', vindu: 'vinduet' }[r.type] || 'åpningen' : r.navn || r.tittel || NAVN[p.c] || 'endringen';
  return `${navn} ${!p.fra ? 'lagt inn' : !p.til ? 'slettet' : 'endret'}${n ? ` og ${nb(n)} til` : ''}`;
}
function ta(x, vei) {
  let hoppet = 0, gjort = 0; retning = vei;
  try {
    for (const p of [...x.poster].reverse()) {
      const naa = S[p.c][p.id], maal = p.fra, var_ = p.til;
      if (!maal) { if (naa) { SV.remove(p.c, p.id); gjort++; } continue; }
      if (!naa) { if (!var_) { SV.write(p.c, p.id, clone(maal)); gjort++; } else hoppet++; continue; }
      if (!var_) { hoppet++; continue; }
      const ny = clone(naa), alle = felt(p), mine = alle.filter(k => lik(naa[k], var_[k])); hoppet += alle.length - mine.length;
      for (const k of mine) { if (maal[k] === undefined) delete ny[k]; else ny[k] = clone(maal[k]); }
      if (mine.length) { SV.write(p.c, p.id, ny); gjort++; }
    }
  } finally { retning = null; }
  return { hoppet, gjort };
}
/* stille: gir teksten tilbake i stedet for å vise den */
function gaa(vei, gruppe, stille) {
  if (ui.readOnly) return false; const l = vei === 'bak' ? bak : fram, i = gruppe ? l.findIndex(x => x.gruppe === gruppe) : naer(vei) ? l.length - 1 : -1; if (i < 0) return false;
  if (!gruppe && l[i].view !== ui.view) { spor(vei, l[i]); return stille ? null : true; }
  const [x] = l.splice(i, 1), t = tekst(x), r = ta(x, vei);
  const svar = !r.gjort ? `Kan ikke ${vei === 'bak' ? 'angres' : 'gjøres om'}: ${t}. Noe er endret etterpå.` : `${vei === 'bak' ? 'Angret' : 'Gjort om'}: ${t}.${r.hoppet ? ' Noe var endret etterpå og er ikke rørt.' : ''}`;
  if (stille) return svar;
  SV.render(); SV.toast(svar, null, r.gjort && vei === 'bak' && fram.length ? ['Gjør om', () => gaa('fram')] : null);
  return true;
}
/* Gjort på en annen side: da ser man ikke hva som skjer, så det sies først. */
function spor(vei, x) {
  const d = $('dlg'), t = tekst(x), bakover = vei === 'bak', a = document.querySelector(`#tabs a[href="#${x.view}"]`), sted = a ? [...a.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim() : '';
  d.replaceChildren(h('div', { class: 'form' }, h('header', { class: 'form-head' }, h('h2', { text: bakover ? 'Angre dette?' : 'Gjøre om dette?' })),
    h('p', { text: `${t[0].toUpperCase() + t.slice(1)}${sted ? `, på siden ${sted}` : ', på en annen side'} kl. ${new Date(x.tid).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })}.` }),
    h('div', { class: 'acts' }, btn(bakover ? 'Angre' : 'Gjør om', () => { d.close(); gaa(vei, x.gruppe); }), btn('Avbryt', () => d.close(), 'ghost'))));
  d.showModal();
}
function vis() {
  clearTimeout(vekker); const neste = [naer('bak'), naer('fram')].filter(Boolean).map(x => x.tid + VARER - Date.now()); if (neste.length) vekker = setTimeout(() => { vis(); for (const id of ['kart_angre', 'kl_angre']) if ($(id)) $(id).disabled = !naer('bak'); for (const id of ['kart_gjorom', 'kl_gjorom']) if ($(id)) $(id).disabled = !naer('fram'); }, Math.min(...neste) + 50);
  for (const [id, x, navn] of [['angre', naer('bak'), 'Angre'], ['gjorom', naer('fram'), 'Gjør om']]) { const b = $(id); if (!b) continue; b.disabled = !x; b.closest('.steg').hidden = ui.readOnly || !SV.klar() || !neste.length; const t = x ? `${navn}: ${tekst(x)}` : navn; b.title = t; b.setAttribute('aria-label', t); }
}
$('angre').addEventListener('click', () => gaa('bak')); $('gjorom').addEventListener('click', () => gaa('fram'));
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') && !['checkbox', 'range'].includes(document.activeElement.type)) return;
  const k = e.key.toLowerCase(), vei = k === 'y' || (k === 'z' && e.shiftKey) ? 'fram' : k === 'z' ? 'bak' : null; if (vei && gaa(vei)) e.preventDefault();
});
SV.steg = { noter, samlet: (nokkel, fn) => { samle = nokkel; try { return fn(); } finally { samle = ''; } }, vis, bak: (g, stille) => gaa('bak', g, stille), fram: (g, stille) => gaa('fram', g, stille),
  sist: vei => { const x = naer(vei); if (!x) return null; const p = x.poster[0]; return { tekst: tekst(x), her: x.view === ui.view, romId: p.c === 'rom' ? p.id : (p.til || p.fra || {}).romId || '' }; }, harBak: () => !!naer('bak'), harFram: () => !!naer('fram'), har: g => bak.some(x => x.gruppe === g), nullstill: () => { bak = []; fram = []; } };
})();
