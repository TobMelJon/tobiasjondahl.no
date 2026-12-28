/* Angre og gjør om, likt på alle sidene. Hvert trykk på Lagre, hvert drag og hver sletting er ett steg.
   Angringen er en vanlig endring gjennom laget, så den virker uten nett og kommer med i loggen som alt annet.
   Bare feltene du selv endret, settes tilbake, og bare når ingen har endret dem etterpå. Lista varer til siden lukkes. */
(() => {
'use strict';
const SV = window.SV;
const { S, ui, $, clone, nb } = SV;
const NAVN = { rom: 'rommet', punkter: 'punktet', kurser: 'kursen', skap: 'skapet', saker: 'saken', vedlikehold: 'oppgaven', nett: 'enheten', nettmal: 'målingen', dokumenter: 'dokumentet', plan: 'plantegningen', apninger: 'åpningen', uteplasser: 'uteplassen', meta: 'opplysningene' };
let bak = [], fram = [], retning = null, samle = '';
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
  if (ui.readOnly) return false; const l = vei === 'bak' ? bak : fram, i = gruppe ? l.findIndex(x => x.gruppe === gruppe) : l.length - 1; if (i < 0) return false;
  const [x] = l.splice(i, 1), t = tekst(x), r = ta(x, vei);
  const svar = !r.gjort ? `Kan ikke ${vei === 'bak' ? 'angres' : 'gjøres om'}: ${t}. Noe er endret etterpå.` : `${vei === 'bak' ? 'Angret' : 'Gjort om'}: ${t}.${r.hoppet ? ' Noe var endret etterpå og er ikke rørt.' : ''}`;
  if (stille) return svar;
  SV.render(); SV.toast(svar, null, r.gjort && vei === 'bak' && fram.length ? ['Gjør om', () => gaa('fram')] : null);
  return true;
}
function vis() {
  for (const [id, l, navn] of [['angre', bak, 'Angre'], ['gjorom', fram, 'Gjør om']]) { const b = $(id); if (!b) continue; b.disabled = !l.length; b.closest('.steg').hidden = ui.readOnly || !SV.klar() || !(bak.length || fram.length); const t = l.length ? `${navn}: ${tekst(l[l.length - 1])}` : navn; b.title = t; b.setAttribute('aria-label', t); }
}
$('angre').addEventListener('click', () => gaa('bak')); $('gjorom').addEventListener('click', () => gaa('fram'));
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') && !['checkbox', 'range'].includes(document.activeElement.type)) return;
  const k = e.key.toLowerCase(), vei = k === 'y' || (k === 'z' && e.shiftKey) ? 'fram' : k === 'z' ? 'bak' : null; if (vei && gaa(vei)) e.preventDefault();
});
SV.steg = { noter, samlet: (nokkel, fn) => { samle = nokkel; try { return fn(); } finally { samle = ''; } }, vis, bak: (g, stille) => gaa('bak', g, stille), fram: (g, stille) => gaa('fram', g, stille),
  sist: vei => { const x = (vei === 'bak' ? bak : fram).slice(-1)[0]; if (!x) return null; const p = x.poster[0]; return { tekst: tekst(x), romId: p.c === 'rom' ? p.id : (p.til || p.fra || {}).romId || '' }; }, harBak: () => bak.length > 0, harFram: () => fram.length > 0, har: g => bak.some(x => x.gruppe === g), nullstill: () => { bak = []; fram = []; } };
})();
