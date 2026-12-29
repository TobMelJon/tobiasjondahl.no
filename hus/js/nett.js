/* Nett: utstyret fra fiberen og ut, og målinger per rom.
   nett/<id>: { navn, type, forelderId, kobling (kabel|wifi|fiber|ukjent), romId, merke, status (bekreftet|antatt), notat, sort }
   nettmal/<id>: { dato, tid, sted, romId, dbm, node, kanal, ping, tap, ned, opp, notat } */
(() => {
'use strict';
const SV = window.SV;
const { S, ui, h, btn, rw, openForm, write, remove, liste, clone, nyId, nb, toast, slettKnapp, today, stor } = SV;

const TYPER = ['Internett', 'Fiberboks', 'Ruter', 'Wifi-node', 'Switch', 'PC', 'TV og media', 'Smarthus', 'Kamera', 'Annet'];
const KOBLING = [['kabel', 'Kabel'], ['wifi', 'Wifi'], ['fiber', 'Fiber'], ['ukjent', 'Ukjent']];
const st = ui.nett = { csv: '' };

const tall = v => typeof v === 'number' && Number.isFinite(v);
/* Tommelfingerregler for 5 GHz-wifi og spill. */
function signal(dbm) { return !tall(dbm) ? { niva: 'ukjent', tekst: 'ikke målt' } : dbm >= -60 ? { niva: 'ok', tekst: 'godt' } : dbm >= -70 ? { niva: 'warn', tekst: 'brukbart' } : { niva: 'crit', tekst: 'svakt' }; }
function pingNiva(ms) { return !tall(ms) ? '' : ms <= 5 ? 'ok' : ms <= 15 ? 'warn' : 'crit'; }
const naar = m => (m.dato || '') + ' ' + (m.tid || '');
function siste() {
  const ut = {};
  for (const m of liste('nettmal')) { const k = String(m.sted || '').trim().toLowerCase(); if (!ut[k] || naar(m) > naar(ut[k])) ut[k] = m; }
  return Object.values(ut).sort((a, b) => String(a.sted || '').localeCompare(String(b.sted || ''), 'nb'));
}
/* Den nyeste i rommet. Har noen av dem signal, gjelder den nyeste av dem, så en måling med bare hastighet ikke skjuler signalet. */
function sisteFor(romId) { let u = null; for (const m of liste('nettmal')) if (m.romId === romId && (!u || tall(m.dbm) > tall(u.dbm) || (tall(m.dbm) === tall(u.dbm) && naar(m) > naar(u)))) u = m; return u; }
SV.nett = { signal, sisteFor };

const barn = id => liste('nett').filter(n => (n.forelderId || '') === id).sort((a, b) => ((a.sort || 0) - (b.sort || 0)) || SV.navnSort(a, b));
function rotter() { return liste('nett').filter(n => !n.forelderId || !S.nett[n.forelderId]).sort((a, b) => ((a.sort || 0) - (b.sort || 0)) || SV.navnSort(a, b)); }

function vNett() {
  if (ui.sub === 'runde' && !ui.readOnly) return SV.malerunde();
  SV.malerunde.stopp();
  const ms = siste();
  return [
    h('div', { class: 'vhead' },
      h('div', null, h('h1', { text: 'Internett og nett' }),
        h('p', { class: 'lede', text: 'Hva som henger på hva, fra fiberen og ut til hver enhet. Ikke legg inn passord her.' })),
      rotter().length ? rw(btn('Ny enhet', () => redigerEnhet(), 'primary')) : null),
    rotter().length || ms.length ? SV.nettkart() : null,
    h('section', null, h('h2', { text: 'Slik henger det sammen' }),
      rotter().length ? h('div', { class: 'sheet tre' }, h('ul', null, rotter().map(n => gren(n, new Set())))) :
        h('div', { class: 'empty' }, h('h2', { text: 'Ingen enheter ennå' }), h('p', { text: 'Start med fiberboksen, og legg til ruter, noder og enheter under den.' }), rw(btn('Ny enhet', () => redigerEnhet(), 'primary')))),
    h('section', null,
      h('div', { class: 'vhead' }, h('div', null, h('h2', { text: 'Målt per rom' }), h('p', { class: 'lede small', text: 'Siste måling hvert sted. For spill betyr lav og jevn ping mer enn høy hastighet: under 5 ms til ruteren er bra, over 15 merkes.' })),
        rw(h('div', { class: 'acts' }, btn('Lim inn CSV', importer), btn('Ny måling', () => redigerMaling())))),
      ms.length ? h('div', { class: 'sheet' },
        h('div', { class: 'nm nm-h', 'aria-hidden': 'true' }, ['Sted', 'Signal', 'Ping til ruter', 'Ned', 'Opp', 'Node'].map(t => h('span', { text: t }))),
        ms.map(malRad)) : h('p', { class: 'lede small', text: 'Ingen målinger lagt inn.' }))
  ];
}
function gren(n, sett) {
  if (sett.has(n.id)) return null;
  sett = new Set(sett).add(n.id);
  const r = S.rom[n.romId], b = barn(n.id), kob = n.forelderId ? (n.kobling || 'ukjent') : '';
  const inn = [
    h('span', { class: 'tre-navn' }, h('b', { text: n.navn || 'Uten navn' }), n.status === 'antatt' ? h('span', { class: 'chip', text: 'Antatt' }) : null),
    h('span', { class: 'meta', text: [kob === 'ukjent' ? 'kobling ukjent' : kob, n.type, r && r.navn, n.merke].filter(Boolean).join(' · ') }),
    n.notat ? h('span', { class: 'note', text: n.notat }) : null];
  return h('li', { class: kob ? 'k-' + kob : 'rot' },
    ui.readOnly ? h('div', { class: 'tre-kort' }, inn) : h('button', { type: 'button', class: 'tre-kort', onclick: () => redigerEnhet(n.id) }, inn),
    b.length ? h('ul', null, b.map(x => gren(x, sett))) : null);
}
function malRad(m) {
  const sg = signal(m.dbm), bredde = tall(m.dbm) ? Math.max(4, Math.min(100, (m.dbm + 90) / 50 * 100)) : 0;
  const celle = (navn, ...inn) => h('span', { class: 'nm-c', 'data-l': navn }, inn);
  const inn = [
    h('span', { class: 'rad-main' }, h('b', { text: m.sted || 'Ukjent sted' }), h('span', { class: 'meta', text: SV.fmtDato(m.dato) + (m.tid ? ' kl. ' + m.tid : '') })),
    celle('Signal', h('span', { class: 'bar plain' }, h('i', { class: sg.niva, style: `width:${bredde.toFixed(0)}%` })), h('small', { text: tall(m.dbm) ? `${m.dbm} dBm, ${sg.tekst}` : 'ikke målt' })),
    celle(m.pingTil ? 'Ping til nettsiden' : 'Ping til ruter', h('span', { class: 'chip ' + (m.pingTil ? '' : pingNiva(m.ping)), text: tall(m.ping) ? nb(m.ping) + ' ms' : '–' })),
    celle('Ned', h('span', { text: tall(m.ned) ? nb(m.ned) + '\u00a0Mbps' : '–' })),
    celle('Opp', h('span', { text: tall(m.opp) ? nb(m.opp) + '\u00a0Mbps' : '–' })),
    celle('Node', h('span', { class: 'mono', text: m.node || '–' }))];
  return ui.readOnly ? h('div', { class: 'nm' }, inn) : h('button', { type: 'button', class: 'nm', onclick: () => redigerMaling(m.id) }, inn);
}
function etterkommere(id, ut) { ut = ut || new Set([id]); for (const b of barn(id)) if (!ut.has(b.id)) { ut.add(b.id); etterkommere(b.id, ut); } return ut; }
function redigerEnhet(id) {
  const old = id ? S.nett[id] : {}, sperr = id ? etterkommere(id) : new Set();
  openForm({
    title: id ? 'Rediger enhet' : 'Ny enhet', values: id ? { ...old, z: old.pos ? old.pos.z : null } : { type: 'PC', kobling: 'wifi', status: 'bekreftet', forelderId: (liste('nett').find(n => n.type === 'Ruter') || {}).id || '' },
    fields: [
      { key: 'navn', label: 'Navn', required: true, placeholder: 'TV i stua' },
      { key: 'type', label: 'Type', type: 'select', options: TYPER, half: true },
      { key: 'romId', label: 'Rom', type: 'select', half: true, options: [['', 'Ikke satt'], ...SV.romSortert().map(r => [r.id, r.navn])] },
      { key: 'forelderId', label: 'Koblet til', type: 'select', half: true, options: [['', 'Ingenting, dette er starten'], ...liste('nett').filter(n => !sperr.has(n.id)).sort(SV.navnSort).map(n => [n.id, n.navn])] },
      { key: 'kobling', label: 'Med', type: 'select', half: true, options: KOBLING },
      { key: 'merke', label: 'Modell, MAC eller IP', hint: 'Valgfritt. De fire siste tegnene i MAC-adressen holder for å kjenne igjen en node.' },
      { key: 'status', label: 'Status', type: 'select', options: [['bekreftet', 'Bekreftet'], ['antatt', 'Antatt']] },
      SV.hoydefelt(old),
      { key: 'notat', label: 'Notat', type: 'textarea', rows: 3 }].filter(Boolean),
    onSave: v => write('nett', id || nyId(), { sort: 50, ...clone(old), ...SV.medHoyde(v.romId === old.romId ? old : {}, v), ...(v.romId === old.romId ? {} : { pos: undefined, uteplassId: undefined }) }),
    onDelete: id ? () => { for (const b of barn(id)) write('nett', b.id, { ...clone(S.nett[b.id]), forelderId: old.forelderId || '' }); toast('Enheten er slettet.', remove('nett', id)); } : null
  });
}
function redigerMaling(id, forvalg) {
  const old = id ? S.nettmal[id] : {};
  openForm({
    title: id ? 'Rediger måling' : 'Ny måling', values: id ? old : { dato: today(), ...forvalg },
    fields: [
      { key: 'sted', label: 'Hvor målte du?', required: true, placeholder: 'Kontor' },
      { key: 'romId', label: 'Rom på tegningen', type: 'select', options: [['', 'Ikke koblet'], ...SV.romSortert().map(r => [r.id, r.navn])] },
      { key: 'dato', label: 'Dato', type: 'date', required: true, half: true },
      { key: 'node', label: 'Node', half: true, placeholder: 'a1:b2' },
      { key: 'dbm', label: 'Signal (dBm)', type: 'number', half: true, hint: 'Negativt tall, for eksempel −54.' },
      { key: 'ping', label: old.pingTil ? 'Ping til nettsiden (ms)' : 'Ping til ruter (ms)', type: 'number', half: true },
      { key: 'ned', label: 'Ned (Mbps)', type: 'number', half: true },
      { key: 'opp', label: 'Opp (Mbps)', type: 'number', half: true },
      { key: 'notat', label: 'Notat', type: 'textarea', rows: 2 }],
    onSave: v => write('nettmal', id || nyId(), { ...clone(old), ...v, ...(v.romId === (old.romId || '') ? {} : { pos: undefined }), dbm: tall(v.dbm) ? -Math.abs(v.dbm) : v.dbm }),
    onDelete: id ? () => toast('Målingen er slettet.', remove('nettmal', id)) : null
  });
}
/* Leser formatet fra wifi-maalinger.csv: tid;rom;dbm;…;kanal;…;ap;…;ping_ms;tap_pst;ned_mbps;opp_mbps */
function lesCsv(tekst) {
  const linjer = String(tekst).replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (linjer.length < 2) return [];
  const kol = linjer[0].toLowerCase().split(';').map(x => x.trim()), ix = (...n) => kol.findIndex(k => n.includes(k));
  const i = { tid: ix('tid', 'dato'), sted: ix('rom', 'sted'), dbm: ix('dbm'), kanal: ix('kanal'), node: ix('ap', 'node'), ping: ix('ping_ms', 'ping_ruter_ms'), tap: ix('tap_pst'), ned: ix('ned_mbps'), opp: ix('opp_mbps') };
  if (i.sted < 0) return [];
  const num = v => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return String(v || '').trim() === '' || !Number.isFinite(n) ? null : n; };
  return linjer.slice(1).map(l => {
    const c = l.split(';').map(x => x.trim()), f = k => (i[k] < 0 ? '' : c[i[k]] || '');
    const d = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(f('tid')), sted = stor(f('sted'));
    return { sted, dato: d ? d[1] : today(), tid: d && d[2] ? d[2] : '', romId: '', dbm: num(f('dbm')), kanal: num(f('kanal')), node: f('node'), ping: num(f('ping')), tap: num(f('tap')), ned: num(f('ned')), opp: num(f('opp')), notat: '' };
  }).filter(m => m.sted);
}
function importer() {
  openForm({
    title: 'Lim inn målinger', values: { csv: '' },
    fields: [{ key: 'csv', label: 'Innholdet i wifi-maalinger.csv', type: 'textarea', rows: 8, required: true, hint: 'Ta med overskriftslinjen. Målinger som ligger her fra før, hoppes over.' }],
    onSave: v => {
      const nye = lesCsv(v.csv), har = new Set(liste('nettmal').map(m => naar(m) + '|' + String(m.sted).toLowerCase()));
      let n = 0;
      for (const m of nye) {
        if (har.has(naar(m) + '|' + m.sted.toLowerCase())) continue;
        const tidl = liste('nettmal').find(x => x.romId && String(x.sted).toLowerCase() === m.sted.toLowerCase());
        const rom = liste('rom').find(r => String(r.navn).toLowerCase() === m.sted.toLowerCase());
        m.romId = tidl ? tidl.romId : rom ? rom.id : '';
        write('nettmal', nyId(), m); n++;
      }
      toast(n ? `${n} målinger lagt inn.` : nye.length ? 'Alle lå her fra før.' : 'Fant ingen målinger i teksten.');
    }
  });
}
SV.nett.lesCsv = lesCsv;
SV.redigerEnhet = redigerEnhet;
SV.nett.siste = siste;
SV.nett.rediger = redigerEnhet;
SV.nett.nyMaling = v => redigerMaling(null, v);
SV.nett.redigerMaling = redigerMaling;

SV.views.nett = vNett;
SV.eksport.push(D => {
  const n = Object.entries(D.nett || {}).map(([id, x]) => ({ id, ...x }));
  if (!n.length && !Object.keys(D.nettmal || {}).length) return [];
  const L = ['## Internett og nett'], sett = new Set();
  const gaa = (x, nv) => {
    if (sett.has(x.id)) return; sett.add(x.id);
    const r = (D.rom || {})[x.romId];
    L.push('  '.repeat(nv) + `- ${x.navn} [${x.type || 'Annet'}]${x.forelderId ? ', koblet med ' + (x.kobling || 'ukjent') : ''}${r ? ', i ' + r.navn : ''}${x.merke ? ', ' + x.merke : ''}, ${x.status || 'antatt'}.${x.notat ? ' ' + String(x.notat).replace(/\n+/g, ' ') : ''}`);
    n.filter(b => b.forelderId === x.id).sort((a, b) => (a.sort || 0) - (b.sort || 0)).forEach(b => gaa(b, nv + 1));
  };
  n.filter(x => !x.forelderId || !(D.nett || {})[x.forelderId]).sort((a, b) => (a.sort || 0) - (b.sort || 0)).forEach(x => gaa(x, 0));
  const m = Object.values(D.nettmal || {}).sort((a, b) => naar(b).localeCompare(naar(a))).slice(0, 30);
  if (m.length) { L.push('Målinger (nyeste først):'); for (const x of m) L.push(`- ${naar(x).trim()}, ${x.sted}: ${[tall(x.dbm) ? x.dbm + ' dBm' : '', tall(x.ping) ? (x.pingTil ? 'ping til nettsiden ' : 'ping til ruter ') + nb(x.ping) + ' ms' : '', tall(x.ned) ? nb(x.ned) + ' Mbps ned' : '', tall(x.opp) ? nb(x.opp) + ' Mbps opp' : '', x.node ? 'node ' + x.node : ''].filter(Boolean).join(', ')}.${x.notat ? ' ' + x.notat : ''}`); }
  return L;
});
})();
