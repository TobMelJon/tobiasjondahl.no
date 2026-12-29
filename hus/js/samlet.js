/* Flere ting på samme sted, som mikro, stekeovn og stikket bak. Høyden er pos.z, og skiller dem fra hverandre.
   Samlingen er bare visning: ingenting flyttes før noen trykker på Over, Under eller Høyde. */
(() => {
'use strict';
const SV = window.SV, { S, h, btn, liste, write, clone, ui, nb2 } = SV;
const VANLIG = { Stikkontakt: 0.3, Bryter: 1.1 }, NAER = 0.35, TRINN = 0.4, STORST = 6; // vanlig høyde er den samme som i 3D
const cm = x => Math.round(x * 100) / 100, hent = t => S[t.c][t.id] && { ...S[t.c][t.id], id: t.id };
const ute = x => (S.rom[x.romId] || {}).etasje === 'Ute';
function tak(x) { const r = S.rom[x.romId] || {}; return ute(x) ? STORST : (r.plan && r.plan.hoyde) || (((S.meta.bygg || {}).etasjer || []).find(e => e.navn === r.etasje) || {}).hoyde || 2.4; }
const egen = x => (x.pos && typeof x.pos.z === 'number' ? x.pos.z : null);
const hoyde = x => (egen(x) != null ? egen(x) : x.type === 'Lys' ? (ute(x) ? 2.35 : cm(tak(x) - 0.05)) : VANLIG[x.type] || 0.8);
const tekst = x => (egen(x) != null ? nb2(egen(x)) + ' m' : x.type === 'Lys' && !ute(x) ? 'i taket' : nb2(hoyde(x)) + ' m, vanlig');
const settHoyde = (t, z) => { const x = S[t.c][t.id]; if (!x || !x.pos) return; const pos = { ...x.pos }; if (z == null) delete pos.z; else pos.z = cm(Math.max(0, Math.min(STORST, z))); SV.steg.samlet('hoyde/' + t.id, () => write(t.c, t.id, { ...clone(x), pos })); SV.render(); };
/* bak: id-en til det tingen står bak. Gjelder bare så lenge begge står på samme sted. */
const bakRef = t => { const x = hent(t); return (x && x.bak && naboer0(t).find(n => n.id === x.bak)) || null; };
const settBak = (t, id) => { const ny = clone(S[t.c][t.id]); if (id) ny.bak = id; else delete ny.bak; write(t.c, t.id, ny); SV.render(); };
/* Øverst først. Det som står bak noe, kommer rett etter det. */
function ordne(l) {
  const ut = etterHoyde(l), bak = ut.map(t => ({ t, r: bakRef(t) })).filter(o => o.r && ut.some(u => u.id === o.r.id) && !bakRef(o.r)); if (!bak.length) return ut;
  const vanlige = ut.filter(t => !bak.some(o => o.t === t)); return vanlige.flatMap(t => [t, ...bak.filter(o => o.r.id === t.id).map(o => o.t)]);
}
const etterHoyde = l => l.map(t => ({ c: t.c, id: t.id })).filter(hent).sort((a, b) => hoyde(hent(b)) - hoyde(hent(a)) || String(hent(a).navn).localeCompare(String(hent(b).navn), 'nb'));
/* Det som står på samme sted, målt i huset og ikke på skjermen */
const naboer = t => ordne(naboer0(t));
function naboer0(t) {
  const x = hent(t), p = x && SV.sted(x); if (!p) return [];
  return etterHoyde(['punkter', 'nett'].flatMap(c => liste(c).filter(y => y.id !== t.id && y.romId === x.romId && (y.uteplassId || '') === (x.uteplassId || '')).filter(y => { const q = SV.sted(y); return q && Math.hypot(q.x - p.x, q.y - p.y) < NAER; }).map(y => ({ c, id: y.id }))));
}
/* Høyden like over eller under en annen ting. Står det noe tett på, blir det midt imellom. */
function ved(t, n, side) {
  const ref = hoyde(hent(n)), andre = naboer(t).filter(o => o.id !== n.id).map(o => hoyde(hent(o))), topp = tak(hent(t));
  if (side === 'over') { const o = Math.min(...andre.filter(z => z > ref + 0.02), topp); return Math.min(cm(ref + TRINN), cm((ref + o) / 2)) > ref + 0.01 ? Math.min(cm(ref + TRINN), Math.max(cm((ref + o) / 2), 0)) : null; }
  const u = Math.max(...andre.filter(z => z < ref - 0.02), 0), z = Math.max(cm(ref - TRINN), cm((ref + u) / 2)); return z < ref - 0.01 ? z : null;
}
/* «Over» og «Under» det som står der fra før. Knappen som er inne, sier hvordan det er nå. */
function valg(t) {
  const x = hent(t), l = naboer(t); if (!x || !l.length) return null;
  return h('div', { class: 'samlet-ved' }, h('p', { class: 'small', text: `Hvor er ${x.navn || 'den'} i forhold til det som er der?` }), l.map(n => { const y = hent(n), d = cm(hoyde(x) - hoyde(y)), bak = x.bak === n.id, omvendt = y.bak === t.id;
    const knapp = (side, navn, paa) => { const z = ved(t, n, side); return h('button', { type: 'button', class: 'btn mini lagknapp', id: `ved_${side}_${n.id}`, 'aria-pressed': String(paa), 'aria-label': `${navn} ${y.navn}`, disabled: ui.readOnly || (!paa && z == null && !(bak && (side === 'over' ? d > 0.01 : d < -0.01))), onclick: () => { if (paa) return; if (bak) { if (side === 'over' ? d > 0.01 : d < -0.01) { settBak(t, ''); return; } SV.steg.samlet('hoyde/' + t.id, () => settBak(t, '')); } settHoyde(t, z); } }, navn); };
    return h('div', { class: 'samlet-valg', role: 'group', 'aria-label': 'I forhold til ' + y.navn }, knapp('over', 'Over', !bak && d > 0.01), knapp('under', 'Under', !bak && d < -0.01),
      h('button', { type: 'button', class: 'btn mini lagknapp', id: 'ved_bak_' + n.id, 'aria-pressed': String(bak), 'aria-label': 'Bak ' + y.navn, disabled: ui.readOnly || omvendt, onclick: () => settBak(t, bak ? '' : n.id) }, 'Bak'), h('span', null, h('b', { text: y.navn || 'Uten navn' }), ' ', h('span', { class: 'dim', text: tekst(y) }))); }));
}
/* Listen for ett merke. ting: [{ c, id }]. st er det siden husker: { hoyde: id } mens en høyde endres. Rekkefølgen står stille så lenge. */
function kort({ ting, st, apne, flytt, lukk, mer }) {
  const l = st.hoyde && st.rekke ? st.rekke.filter(hent) : ordne(ting), iRom = new Set(l.map(t => hent(t).romId)).size > 1;
  return h('div', { class: 'blk samlet', role: 'group', 'aria-label': 'Ting på samme sted' }, h('div', { class: 'samlet-hode' }, h('h3', { id: 'samlet_tittel', tabindex: '-1', text: `${l.length} ting på samme sted` }), h('span', { class: 'dim small', text: 'øverst først' }), btn('Lukk', lukk, 'mini ghost')),
    h('ol', null, l.map(t => { const x = hent(t), aapen = st.hoyde === t.id, endre = d => settHoyde(t, hoyde(hent(t)) + d);
      return h('li', { 'data-samlet': t.id }, h('button', { type: 'button', class: 'samlet-navn', id: 'samlet_' + t.id, 'aria-label': `Åpne ${x.navn}`, onclick: () => apne(t) }, SV.ikon(x), h('span', null, h('b', { text: x.navn || 'Uten navn' }), h('span', { class: 'dim', text: [bakRef(t) ? 'bak ' + hent(bakRef(t)).navn : '', tekst(x), iRom ? (S.rom[x.romId] || {}).navn : ''].filter(Boolean).join(', ') }))),
        ui.readOnly || !SV.sted(x) ? null : h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn mini', id: 'samlet_h_' + t.id, 'aria-expanded': String(aapen), onclick: () => { st.rekke = aapen ? null : l; st.hoyde = aapen ? '' : t.id; SV.render(); } }, aapen ? 'Ferdig' : 'Høyde'), flytt && SV.hvor.kanSettes(x.romId) ? btn('Flytt', () => flytt(t), 'mini') : null),
        aapen ? h('div', { class: 'kl-hoyde', role: 'group', 'aria-label': 'Høyde over gulvet for ' + x.navn }, h('button', { type: 'button', class: 'btn', id: 'samlet_ned', 'aria-label': '10 cm lavere', onclick: () => endre(-0.1) }, '−'), h('b', { role: 'status', text: tekst(x) }), h('button', { type: 'button', class: 'btn', id: 'samlet_opp', 'aria-label': '10 cm høyere', onclick: () => endre(0.1) }, '+'), egen(x) != null ? btn('Vanlig', () => settHoyde(t, null), 'ghost mini') : null) : null); })), mer || null);
}
const fokus = () => requestAnimationFrame(() => { const el = document.getElementById('samlet_tittel'); if (el) el.focus({ preventScroll: true }); });
SV.samlet = { hoyde, tekst, ordne, naboer, ved, valg, kort, fokus };
})();
