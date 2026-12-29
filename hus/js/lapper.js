// «Lapper»: små lapper med QR-kode til å klippe ut og henge opp. #lapper er arket, #lapp/<slag>/<id> er adressen i koden.
// Adressen på lappen er fast, så en lapp som henger på veggen virker selv om sidene i appen flyttes på.
import { qr } from './qr.js';

const SV = window.SV, { S, s, h, liste, btn } = SV;
const NOKKEL = 'hus.lapper'; let av = new Set();
try { const g = JSON.parse(localStorage.getItem(NOKKEL)); if (Array.isArray(g)) av = new Set(g); } catch { /* da er alle med */ }
const husk = () => { try { localStorage.setItem(NOKKEL, JSON.stringify([...av])); } catch { /* huskes ikke */ } };
const nod = () => S.meta.nod || {}, rot = () => location.origin + location.pathname + (SV.ui.demo ? '?demo' : '');
const punkt = (re) => liste('punkter').filter((p) => re.test(p.navn || '') && S.rom[p.romId]).sort(SV.navnSort);

/* Lappene som kan lages av det som er lagt inn: { id, slag, navn, under, viktig } */
function lapper() {
  const l = [], sted = (p) => [S.rom[p.romId].navn, S.rom[p.romId].etasje].filter(Boolean).join(', ');
  for (const k of SV.skapSortert()) l.push({ id: 'skap/' + k.id, navn: k.navn || 'Sikringsskap', under: 'Hva hver sikring går til', viktig: true });
  const kran = punkt(/hovedkran|hovedstoppekran|stoppekran/i);
  if (nod().hovedkran) l.push({ id: 'vann', navn: 'Hovedkranen', under: nod().hovedkran, viktig: true }); else for (const p of kran) l.push({ id: 'punkt/' + p.id, navn: p.navn, under: sted(p), viktig: true });
  for (const p of punkt(/bereder/i)) l.push({ id: 'punkt/' + p.id, navn: p.navn, under: sted(p), viktig: true });
  for (const r of SV.romSortert()) l.push({ id: 'rom/' + r.id, navn: r.navn || 'Rom', under: r.etasje || '', viktig: false });
  return l;
}
/* Fire hvite ruter rundt koden hører med, ellers finner ikke kameraet den. Alltid svart på hvitt. */
const koder = new Map();
function kode(adr) {
  if (!koder.has(adr)) { const m = qr(adr); let d = ''; m.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x]) { let b = 1; while (r[x + b]) b++; d += `M${x + 4} ${y + 4}h${b}v1h-${b}z`; x += b; } }); koder.set(adr, [m.length + 8, d]); }
  const [n, d] = koder.get(adr); return s('svg', { viewBox: `0 0 ${n} ${n}`, class: 'lapp-kode', 'aria-hidden': 'true', 'shape-rendering': 'crispEdges' }, s('rect', { width: n, height: n, fill: '#fff' }), s('path', { d, fill: '#000' }));
}
SV.views.lapper = () => {
  const l = lapper(), med = l.filter((x) => !av.has(x.id)), bytt = (nye) => { av = new Set(nye); husk(); SV.render(); };
  const topp = h('div', { class: 'vhead' }, h('div', null, h('h1', { text: 'Lapper med QR-kode' }), h('p', { class: 'lede', text: 'Klipp ut og heng opp. Mobilkameraet åpner riktig side i appen. Du må være logget inn på mobilen.' })), med.length ? h('div', { class: 'acts' }, btn('Skriv ut eller lagre PDF', () => SV.skrivUt(), 'primary')) : null);
  if (!l.length) return [topp, h('div', { class: 'empty' }, h('h2', { text: 'Ingen lapper å lage ennå' }), h('p', { text: 'Legg inn rom og sikringsskap, så får de hver sin lapp.' }), h('a', { class: 'btn primary', href: '#rom' }, 'Til rommene'))];
  const viktige = l.filter((x) => x.viktig), bareViktige = l.filter((x) => !x.viktig).map((x) => x.id), mangler = [l.some((x) => x.id === 'vann' || /kran/i.test(x.navn)) ? '' : 'hovedkranen under «Hvis noe skjer» på Hjem', l.some((x) => /bereder/i.test(x.navn)) ? '' : 'varmtvannsberederen som et punkt i rommet den står i'].filter(Boolean);
  const valg = (id, t, paa, nye) => h('button', { type: 'button', class: 'btn mini' + (paa ? ' paa' : ''), id, 'aria-pressed': String(paa), onclick: () => bytt(nye) }, t), like = (a) => a.length === l.filter((x) => av.has(x.id)).length && a.every((x) => av.has(x));
  return [topp, h('div', { class: 'chips bok-valg', role: 'group', 'aria-label': 'Lapper på arket' }, valg('lapp_alle', 'Alle', like([]), []), viktige.length && bareViktige.length ? valg('lapp_viktig', 'Bare skap og vann', like(bareViktige), bareViktige) : null),
    h('p', { class: 'small dim', text: `${med.length} av ${l.length} lapper blir med. Trykk på en lapp for å ta den bort eller med igjen.${mangler.length ? ' Vil du ha flere, legg inn ' + mangler.join(' og ') + '.' : ''}` }),
    h('article', { class: 'hark lapp-ark' }, l.map((x) => { const paa = !av.has(x.id); return h('button', { type: 'button', class: 'lapp' + (paa ? '' : ' av'), id: 'lapp_' + x.id, 'aria-pressed': String(paa), 'aria-label': `${x.navn}${x.under ? ', ' + x.under : ''}`, onclick: () => bytt(paa ? [...av, x.id] : [...av].filter((y) => y !== x.id)) }, kode(rot() + '#lapp/' + x.id.split('/').map(encodeURIComponent).join('/')), h('span', { class: 'lapp-t' }, h('b', { text: x.navn }), x.under ? h('small', { text: x.under }) : null)); }))];
};
/* Koden er skannet: vis det den gjelder. Hjem legges bak i historikken, så «tilbake» ikke havner her igjen. */
const rulleTil = (id) => setTimeout(() => { const e = document.getElementById(id); if (e) e.scrollIntoView({ block: 'start' }); }, 80);
const rom = (id) => { if (SV.geo.harPlan(S.rom[id])) return SV.apneRom(id); SV.go('rom', () => { SV.ui.apneRom = { ...SV.ui.apneRom, [id]: true }; }); rulleTil('rom_' + id); };
function maal(slag, id) {
  if (slag === 'vann') return () => { SV.go('oversikt'); setTimeout(() => SV.tilNod('hovedkran'), 80); };
  if (slag === 'rom' && S.rom[id]) return () => rom(id);
  if (slag === 'punkt' && S.punkter[id] && S.rom[S.punkter[id].romId]) { const q = S.punkter[id].romId; return () => (SV.geo.harPlan(S.rom[q]) ? SV.visITegning('punkter', id) : rom(q)); }
  if (slag === 'skap' && S.skap[id]) return () => { SV.go('kurser'); rulleTil('skap_' + id); };
  return null;
}
SV.views.lapp = () => {
  const her = location.hash, [slag, ...r] = String(SV.ui.sub || '').split('/'), g = maal(slag, r.join('/'));
  if (!g) return h('div', { class: 'empty' }, h('h1', { text: 'Lappen passer ikke lenger' }), h('p', { text: 'Det den gjelder, er slettet i appen eller hører til et annet hus.' }), h('a', { class: 'btn primary', href: '#oversikt' }, 'Til Hjem'));
  setTimeout(() => { if (location.hash !== her) return; history.replaceState(null, '', location.pathname + location.search + '#oversikt'); g(); }, 0);
  return h('div', { class: 'empty' }, h('p', { text: 'Åpner …' }));
};
