/* Målerunden, #nett/runde: gå rundt med telefonen, trykk på kartet der du står, og skriv tallet. Stedet lagres i nettmal.pos, som andel (0–1) av rommet.
   Forslagene er der regnestykket er mest usikkert: langt fra det som er målt, og bak vegger som demper mye. */
(() => {
'use strict';
const SV = window.SV, { S, ui, h, btn, rw, liste, nyId, nb, write, toast, today } = SV, { inni } = SV.geo;
const st = ui.malerunde = { etasje: '', sted: null, feil: '', v: { dbm: '', node: '', ping: '', ned: '', opp: '' } };
/* Usikkerheten et sted: veien til nærmeste måling eller wifi-punkt i etasjen, der 4 dB demping teller som en meter til */
function forslag(e, antall = 3) {
  const a = SV.nettkart.modell(), os = a.tegnet[e] || [], kjent = [...a.malt.filter(m => m.e === e), ...a.noder.filter(n => n.e === e && !n.omtrent)].map(o => ({ x: o.x, y: o.y })), steder = [], ut = [];
  for (const q of os) { const m = SV.nettkart.midt(q); steder.push({ q, x: m.x, y: m.y }); for (let x = q.x + 0.6; x < q.x + q.b - 0.5; x += 0.8) for (let y = q.y + 0.6; y < q.y + q.d - 0.5; y += 0.8) if ([[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([u, v]) => inni(q, x + u, y + v))) steder.push({ q, x, y }); }
  const vei = (o, k) => Math.hypot(o.x - k.x, o.y - k.y) + a.demping(k, o, e) / 4; for (const o of steder) o.u = kjent.length ? Math.min(...kjent.map(k => vei(o, k))) : SV.geo.areal(o.q) / 10 - Math.hypot(o.x - o.q.x - o.q.b / 2, o.y - o.q.y - o.q.d / 2);
  while (ut.length < antall && steder.length) { const b = steder.reduce((x, y) => (y.u > x.u + 1e-6 ? y : x)); if ((kjent.length || ut.length) && b.u < 2.5) break; ut.push(b); for (const o of steder) o.u = kjent.length || ut.length > 1 ? Math.min(o.u, vei(o, b)) : vei(o, b); }
  return ut;
}
/* Det som lagres som node: tegnene fra MAC-adressen når de står på enheten, ellers navnet */
const nodeKode = n => String(n.merke || '').split(/[\s,;()]+/).find(d => /^([0-9a-f]{2}[:-])+[0-9a-f]{2}$/i.test(d)) || n.navn || '';
/* Slutten av adressen, så den kan kjennes igjen som BSSID i wifi-appen */
const nodeNavn = n => { const k = nodeKode(n); return n.navn + (/^([0-9a-f]{2}[:-])+[0-9a-f]{2}$/i.test(k) ? ` (${k.split(/[:-]/).slice(-2).join(':').toLowerCase()})` : ''); };
function velg(q, x, y) {
  const f = v => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000; st.sted = { romId: q.r.id, x, y, pos: { x: f((x - q.x) / q.b), y: f((y - q.y) / q.d) } }; st.feil = ''; SV.render();
  const el = document.getElementById('mr_dbm'); if (el) { el.focus({ preventScroll: true }); el.closest('.mr-skjema').scrollIntoView({ block: 'nearest' }); }
}
const tallet = v => { const n = Number(String(v).trim().replace(/^[−–]/, '-').replace(',', '.')); return String(v).trim() === '' ? null : Number.isFinite(n) ? n : NaN; };
function lagre() {
  const v = st.v, dbm = tallet(v.dbm), andre = Object.fromEntries(['ping', 'ned', 'opp'].map(k => [k, tallet(v[k])]));
  st.feil = dbm == null && (andre.ping == null || andre.ned == null) ? 'Skriv signalet, for eksempel 54. Får du ikke lest det, fyller du ut både ping og ned.' : dbm != null && ( Number.isNaN(dbm) || Math.abs(dbm) < 15 || Math.abs(dbm) > 110) ? 'Signalet er et tall mellom −15 og −110.' : Object.values(andre).some(x => Number.isNaN(x) || x < 0) ? 'Ping og hastighet må være tall.' : '';
  if (st.feil) { SV.render(); const el = document.getElementById('mr_dbm'); if (el) el.focus({ preventScroll: true }); return; }
  const naa = new Date(), rom = S.rom[st.sted.romId] || {}, angre = write('nettmal', nyId(), { sted: rom.navn || 'Rom', romId: st.sted.romId, dato: today(), tid: `${String(naa.getHours()).padStart(2, '0')}:${String(naa.getMinutes()).padStart(2, '0')}`, dbm: dbm == null ? null : -Math.abs(dbm), node: v.node, kanal: null, tap: null, ...andre, notat: '', pos: st.sted.pos });
  st.sted = null; Object.assign(v, { dbm: '', ping: '', ned: '', opp: '' }); SV.render(); toast(`${dbm == null ? 'Ping og hastighet' : nb(-Math.abs(dbm)) + ' dBm'} i ${rom.navn || 'rommet'} er lagret.`, angre); const el = document.getElementById('mr_kart'); if (el) el.scrollIntoView({ block: 'nearest' });
}
const felt = (k, navn, a = {}) => h('label', null, navn, h('input', { id: 'mr_' + k, type: 'text', inputmode: 'decimal', autocomplete: 'off', value: st.v[k], oninput: e => { st.v[k] = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); lagre(); } }, ...a }));
function skjema() {
  if (!st.sted || !S.rom[st.sted.romId]) return h('p', { class: 'mr-hjelp', text: 'Trykk på kartet der du står. De stiplede tallene er der en måling hjelper mest.' });
  const noder = liste('nett').filter(n => n.type === 'Ruter' || n.type === 'Wifi-node').sort(SV.navnSort);
  return h('div', { class: 'nk-panel mr-skjema' }, h('h3', { text: 'Her i ' + (S.rom[st.sted.romId].navn || 'rommet') }), felt('dbm', 'Signal (dBm)', { placeholder: '−54', 'aria-describedby': st.feil ? 'mr_feil' : null, 'aria-invalid': st.feil ? 'true' : null }), st.feil ? h('p', { class: 'feil small', id: 'mr_feil', role: 'alert', text: st.feil }) : null,
    h('label', null, 'Koblet til', h('select', { id: 'mr_node', onchange: e => { st.v.node = e.target.value; } }, [['', 'Vet ikke'], ...noder.map(n => [nodeKode(n), nodeNavn(n)])].map(([v, n]) => h('option', { value: v, selected: v === st.v.node }, n)))),
    h('div', { class: 'rad3' }, felt('ping', 'Ping (ms)'), felt('ned', 'Ned (Mbps)'), felt('opp', 'Opp (Mbps)')), h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn primary', id: 'mr_lagre', onclick: lagre }, 'Lagre og neste'), btn('Avbryt', () => { st.sted = null; st.feil = ''; SV.render(); }, 'ghost')));
}
const hjelp = () => h('details', { class: 'nk-mangler', id: 'mr_hvor' }, h('summary', { text: 'Hvor finner jeg tallet?' }), h('ul', { class: 'mr-hvor' },
  h('li', null, h('span', null, h('b', { text: 'Android: ' }), 'Appen WiFiman viser signalstyrken og BSSID, adressen til noden du er koblet til.')),
  h('li', null, h('span', null, h('b', { text: 'iPhone: ' }), 'Hent appen AirPort Utility fra Apple. Åpne Innstillinger på telefonen, finn AirPort Utility og slå på Wi-Fi Scanner. Start så et søk i appen, og les RSSI på linjen til noden din.')),
  h('li', null, h('span', { text: 'Stå stille noen sekunder før du leser av. RSSI er det samme som dBm. Får du ikke lest signalet, kan feltet stå tomt når du fyller ut ping og ned.' }))));
SV.malerunde = () => {
  const et = SV.nettkart.etasjer().filter(e => e !== 'Ute'); if (!et.length) return h('section', null, h('h1', { text: 'Målerunde' }), h('p', { class: 'lede', text: 'Tegn rommene først, så kan du måle på kartet.' }), rw(btn('Til tegningen', () => SV.go('plan'))));
  if (!et.includes(st.etasje)) { st.etasje = et.includes(ui.nettkart.etasje) ? ui.nettkart.etasje : et[0]; st.sted = null; }
  const f = forslag(st.etasje), n = SV.nettkart.modell().malt.filter(m => m.e === st.etasje).length;
  return h('section', { class: 'nk farget', id: 'malerunde' }, h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Målerunde' }), h('p', { class: 'lede small', text: n ? `${n} ${n === 1 ? 'måling' : 'målinger'} i denne etasjen. Kartet retter seg etter hver nye.` : 'Ingen målinger i denne etasjen ennå.' })), rw(btn('Ferdig', () => SV.go('nett')))),
    et.length > 1 ? h('div', { class: 'segment', role: 'group', 'aria-label': 'Etasje' }, et.map(e => h('button', { type: 'button', id: 'mr_et_' + e.replace(/\W/g, ''), 'aria-pressed': String(e === st.etasje), onclick: () => { st.etasje = ui.nettkart.etasje = e; st.sted = null; SV.render(); } }, SV.nettkart.kort(e)))) : null,
    h('div', { class: 'nk-ark', id: 'mr_kart' }, SV.nettkart.tegning(st.etasje, { forslag: st.sted ? [] : f, sted: st.sted, velg })), skjema(), hjelp());
};
SV.malerunde.forslag = forslag;
})();
