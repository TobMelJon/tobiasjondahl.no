// Kobler en enhet i Homey til et punkt eller et rom i huset. Bare id-en til enheten skrives, i feltet homey. Adressen og nøkkelen til Homey er aldri innom her.
import * as smart from './smart.js';
const SV = window.SV, { S, ui, h, btn, rw, liste, clone, write, nyId, toast } = SV;
const NOKKEL = 'hus.enheter.ligger', st = { alle: false };
let ligger; try { ligger = new Set(JSON.parse(localStorage.getItem(NOKKEL)) || []); } catch { ligger = new Set(); }
const legg = (id, paa) => { if (paa) ligger.add(id); else ligger.delete(id); try { localStorage.setItem(NOKKEL, JSON.stringify([...ligger])); } catch { /* da varer det til siden lukkes */ } SV.render(); };
/* De oppdiktede enhetene skal aldri inn i dataene til et ekte hus */
const kan = () => !ui.readOnly && (ui.demo || smart.kilde() === 'homey');
const iRom = (r, id) => [].concat(r.homey || []).includes(id), romnavn = (id) => (S.rom[id] || {}).navn || 'Rom uten navn';
const kobling = (id) => { const p = liste('punkter').find((x) => x.homey === id); if (p) return { p }; const r = liste('rom').find((x) => iRom(x, id)); return r ? { r } : null; };
const stedet = (k) => (k.p ? `${k.p.navn || k.p.type}${S.rom[k.p.romId] ? ', ' + romnavn(k.p.romId) : ''}` : romnavn(k.r.id));

/* En enhet har ett sted. Et nytt sted tar den bort fra det gamle, og alt er ett steg i Angre. */
function losne(id, unntatt) {
  let g = null;
  for (const p of liste('punkter')) if (p.homey === id && p.id !== unntatt) { const d = clone(S.punkter[p.id]); delete d.homey; g = write('punkter', p.id, d) || g; }
  for (const r of liste('rom')) if (iRom(r, id) && r.id !== unntatt) { const d = clone(S.rom[r.id]), l = [].concat(d.homey).filter((x) => x !== id); if (l.length) d.homey = l; else delete d.homey; g = write('rom', r.id, d) || g; }
  return g;
}
function koble(e, romId, punktId) {
  if (!kan() || (punktId ? !S.punkter[punktId] : !S.rom[romId])) return; if (punktId && S.punkter[punktId].homey && S.punkter[punktId].homey !== e.id) { toast('Punktet er koblet til en annen enhet.'); return; }
  losne(e.id, punktId || romId);
  const g = punktId ? write('punkter', punktId, { ...clone(S.punkter[punktId]), homey: e.id }) : write('rom', romId, { ...clone(S.rom[romId]), homey: [...new Set([...[].concat(S.rom[romId].homey || []), e.id])] });
  SV.render(); if (g) toast(`${e.navn} er koblet til ${punktId ? S.punkter[punktId].navn || S.punkter[punktId].type : romnavn(romId)}.`, g);
}
const TIL = { lys: 'Lys', dimmer: 'Lys', stikk: 'Stikkontakt', termostat: 'Varme', elbillader: 'Apparat' }, OGSA = { lys: ['Bryter'], dimmer: ['Bryter'], stikk: ['Apparat', 'Lys', 'Varme'], termostat: ['Apparat'], elbillader: ['Stikkontakt'] };
const typen = (e) => TIL[e.type] || 'Smarthus', passer = (e, p) => p.type === typen(e) || (OGSA[e.type] || []).includes(p.type) || p.type === 'Smarthus';
const ord = (t) => String(t || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1 && !/^(på|ved|og|til|under|over|smart|homey)$/.test(x));

/* Forslag ut fra navnet på enheten og sonen i Homey. Er det tvil om punktet, foreslås bare rommet. */
export function forslag(e, brukt = new Set()) {
  const ledige = liste('punkter').filter((p) => !p.homey && !brukt.has(p.id) && passer(e, p)), likt = ledige.filter((p) => ord(p.navn).join(' ') === ord(e.navn).join(' ') && ord(p.navn).length);
  const romId = SV.hvor.romI(e.navn) || SV.hvor.romI(e.sone) || (S.rom[e.rom] ? e.rom : ''); if (!romId) return likt.length === 1 && S.rom[likt[0].romId] ? { romId: likt[0].romId, punktId: likt[0].id } : null;
  const uten = ord(romnavn(romId)), mine = ord(e.navn).filter((o) => !uten.some((r) => o.startsWith(r.replace(/e$/, '')))), p = ledige.filter((x) => x.romId === romId).map((x) => ({ x, n: ord(x.navn).filter((o) => mine.includes(o)).length })).sort((a, b) => b.n - a.n);
  const samme = p.filter(({ x }) => x.type === typen(e) && typen(e) !== 'Smarthus'), best = p.length && p[0].n && !(p[1] && p[1].n === p[0].n) ? p[0].x : !p.some(({ n }) => n) && samme.length === 1 && !mine.some((o) => ord(samme[0].x.navn).length && !/^(lyset?|lampen?|taklys|stikk(ontakt)?|varmen?|ovn|termostat|plugg|smartplugg)$/.test(o)) ? samme[0].x : null;
  return { romId, punktId: best ? best.id : '' };
}

/* ---------- velg selv ---------- */
function velg(e, romId) {
  const d = SV.$('dlg'), rom = SV.romSortert(), lukk = (fn) => () => { d.close(); fn(); };
  const tegn = () => {
    const pkt = liste('punkter').filter((p) => p.romId === romId).sort((a, b) => passer(e, b) - passer(e, a) || SV.navnSort(a, b));
    const nytt = () => { const id = nyId(); if (write('punkter', id, { navn: e.navn, romId, type: typen(e), notat: '', kursId: '', bekreftet: false, watt: null })) koble(e, romId, id); };
    d.replaceChildren(h('div', { class: 'form' }, h('header', { class: 'form-head' }, h('div', { class: 'grow' }, h('h2', { text: `Hvor er ${e.navn}?` })), btn('Lukk', () => d.close(), 'ghost')),
      h('div', { class: 'form-body' }, h('label', { class: 'pk-kurs' }, h('span', { text: 'Rom' }), h('select', { id: 'en_rom', onchange: (x) => { romId = x.target.value; tegn(); SV.$('en_rom').focus(); } }, h('option', { value: '', selected: !romId }, 'Velg rom'), rom.map((r) => h('option', { value: r.id, selected: r.id === romId }, r.navn || 'Rom uten navn')))),
        romId ? h('div', { class: 'en-valg' }, pkt.map((p) => { const opptatt = p.homey && p.homey !== e.id; return h('button', { type: 'button', class: 'ark-rad', disabled: !!opptatt, onclick: lukk(() => koble(e, romId, p.id)) }, h('i', { class: 'merke' }, SV.ikon(p)), h('span', { class: 'ark-navn' }, h('b', { text: p.navn || p.type }), h('span', { class: 'meta', text: opptatt ? 'Koblet til en annen enhet' : p.type }))); }),
          h('div', { class: 'acts' }, btn('Nytt punkt her', lukk(nytt)), btn('Bare rommet', lukk(() => koble(e, romId, ''))))) : h('p', { class: 'small dim', text: rom.length ? 'Velg rommet, så kommer punktene i det.' : 'Legg inn rommene først.' }))));
  };
  tegn(); d.showModal();
}

/* ---------- på Smart ---------- */
export function vEnheter(l) {
  if (!kan()) return null; const brukt = new Set(), koblet = [], uten = [], gjemt = [];
  for (const e of l) { if (e.type === 'strømmåler') continue; const k = kobling(e.id); if (k) { koblet.push([e, k]); continue; } if (e.punkt) continue; const f = forslag(e, brukt); if (S.rom[e.rom] && !(f && f.punktId)) continue; if (f && f.punktId) brukt.add(f.punktId); (ligger.has(e.id) ? gjemt : uten).push([e, f]); }
  if (!uten.length && !koblet.length && !gjemt.length) return null; const vis = st.alle ? uten : uten.slice(0, 6), rad = (e, under, ...k) => h('div', { class: 'en-rad', 'data-kobling': e.id }, h('span', { class: 'rad-main' }, h('b', { text: e.navn }), h('span', { class: 'meta', text: under })), h('span', { class: 'acts' }, k));
  return h('section', { class: 'sheet en' }, h('header', { class: 'sheet-head' }, h('div', { class: 'grow' }, h('h2', { text: uten.length ? 'Enheter uten plass i huset' : 'Enheter koblet til huset' }), uten.length ? h('p', { class: 'meta', text: 'Koble dem, så vises de på riktig sted i kartet.' }) : null)),
    vis.map(([e, f]) => rad(e, [e.sone, e.type].filter(Boolean).join(' · '), f ? btn(f.punktId ? `Koble til ${S.punkter[f.punktId].navn || S.punkter[f.punktId].type}, ${romnavn(f.romId)}` : `Sett i ${romnavn(f.romId)}`, () => koble(e, f.romId, f.punktId), 'mini primary') : null, btn(f ? 'Velg selv' : 'Velg sted', () => velg(e, f ? f.romId : ''), 'mini'), btn('La ligge', () => legg(e.id, true), 'mini ghost'))),
    uten.length > vis.length ? h('div', { class: 'fot' }, btn(`Vis alle ${uten.length}`, () => { st.alle = true; SV.render(); }, 'ghost')) : null,
    koblet.length ? h('details', { class: 'en-mer', open: st.koblet || !uten.length, ontoggle: (x) => { st.koblet = x.target.open; } }, h('summary', { text: `Koblet (${koblet.length})` }), koblet.map(([e, k]) => rad(e, stedet(k), btn('Flytt', () => velg(e, k.p ? k.p.romId : k.r.id), 'mini'), btn('Fjern kobling', () => fjern(e.id, e.navn), 'mini ghost')))) : null,
    gjemt.length ? h('details', { class: 'en-mer', open: st.gjemt, ontoggle: (x) => { st.gjemt = x.target.open; } }, h('summary', { text: `Ligger (${gjemt.length})` }), gjemt.map(([e]) => rad(e, e.type, btn('Hent fram', () => legg(e.id, false), 'mini')))) : null);
}
function fjern(id, navn) { if (ui.readOnly) return; const g = losne(id); SV.render(); if (g) toast(`${navn || 'Enheten'} er ikke koblet lenger.`, g); }
/* På punktet i etasjekartet */
SV.enhetPaa = (x) => {
  if (!x.homey) return null; const e = smart.enheter().find((y) => y.id === x.homey), navn = e ? e.navn : smart.kilde() === 'homey' ? 'Finnes ikke i Homey nå' : 'Homey er ikke koblet til på denne enheten';
  return h('div', { class: 'en-punkt' }, h('p', { class: 'ark-fakta' }, h('span', { text: 'Enhet i Homey' }), h('b', { text: navn })), rw(btn('Fjern kobling', () => fjern(x.homey, e && e.navn), 'mini ghost')));
};
