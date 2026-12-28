// Instrumentet: hele huset på én prikkskjerm, og én linje der man både søker og legger inn.
import { S, hus, hjorner, hentHuset, LAGRES_IKKE, etasjerMedPlan, liste, kurser, last, nr, kursNavn, sikring, jord, kabelTynn, punkterI, sakerI, oppgaver, fristTekst, visDato, areal, vegg, sted, posI, takhoyde, hoyde, HOYDE, husNavn, nb, nb2, leggInn, endrePunkt, vedEndring, angreSiste, kanAngre, romVed, h } from '../felles.js';
import { Tavle, raster, felt, glod, fyllRom, skala } from './tavle.js';
import * as hjemme from './hjemme.js';

const $ = id => document.getElementById(id), klem = (x, a, b) => Math.max(a, Math.min(b, x)), rolig = matchMedia('(prefers-reduced-motion: reduce)');
await hentHuset(); hjemme.start();
const F = etasjerMedPlan().reverse().sort((a, b) => (a.navn === 'Ute') - (b.navn === 'Ute')), ruter = F.map(e => ({ r: raster(e), e, ox: 0, oy: 0, kilde: [0, 0] })), T = new Tavle($('tavle'));
const etgMed = id => F.find(e => e.rom.some(r => r.id === id)) || null, rute = navn => ruter.find(r => r.e.navn === navn), romNavn = id => (S.rom[id] || {}).navn || 'uten rom';
const kW = w => (w >= 100 ? nb(w / 1000) + ' kW' : w + ' W'), stor = s => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- Det tavla kan vise ---------- */
const siste = id => liste('nettmal').filter(m => m.romId === id).sort((a, b) => String(b.dato + b.tid).localeCompare(String(a.dato + a.tid)))[0] || null;
const wRom = id => punkterI(id).reduce((a, p) => a + (p.watt > 0 ? +p.watt : 0), 0);
const frist = id => oppgaver().filter(o => o.romId === id && o.d != null)[0] || null;
const kortFrist = o => (o.d < 0 ? `${-o.d > 60 ? Math.round(-o.d / 30) + ' md' : -o.d + ' d'} over` : `om ${o.d > 60 ? Math.round(o.d / 30) + ' md' : o.d + ' d'}`);
const RODT = skala(['#3a0f12', '#a52029', '#ff5b4f', '#ffd9cf']);
const LAG = {
    last: { navn: 'Last', farge: '#ffb02e', skala: [skala(['#33210a', '#a65a0d', '#ffb02e', '#fff2cc']), RODT], fyll: (q, f) => { for (const r of q.e.rom) for (const p of punkterI(r.id)) { const s = sted(p); if (s && p.watt > 0) glod(q.r, f, q.e.rom.indexOf(r) + 1, s[0], s[1], .26 + Math.min(1, Math.sqrt(p.watt / 3600)) * .66, .32 + Math.sqrt(p.watt) / 92, p.kursId && last(p.kursId).niva === 'over' ? 1 : 0); } for (const [i, r] of q.e.rom.entries()) { const u = punkterI(r.id).filter(p => p.watt > 0 && !sted(p)), w = u.reduce((a, p) => a + +p.watt, 0); if (w) fyllRom(q.r, f, i + 1, .13 + Math.min(1, w / 7000) * .72, u.some(p => p.kursId && last(p.kursId).niva === 'over') ? 1 : 0); } }, merke: id => (wRom(id) ? kW(wRom(id)) : ''), rod: id => punkterI(id).some(p => p.watt > 0 && p.kursId && last(p.kursId).niva === 'over') },
    saker: { navn: 'Saker', farge: '#ff6fa8', skala: [skala(['#35101f', '#a92362', '#ff6fa8', '#ffe0ec']), RODT], fyll: (q, f) => { for (const [i, r] of q.e.rom.entries()) { const s = sakerI(r.id); if (s.length) fyllRom(q.r, f, i + 1, { kritisk: 1, høy: .85, middels: .66 }[s[0].alvor] || .45, 0); } }, merke: id => { const n = sakerI(id).length; return n ? (n === 1 ? '1 sak' : n + ' saker') : ''; } },
    frister: { navn: 'Frister', farge: '#bfe63a', skala: [skala(['#1e290b', '#5f8517', '#bfe63a', '#f5ffd2']), RODT], fyll: (q, f) => { for (const [i, r] of q.e.rom.entries()) { const o = frist(r.id); if (o) fyllRom(q.r, f, i + 1, o.niva === 'forfalt' ? .9 : o.niva === 'snart' ? .6 : .32, 0); } }, merke: id => { const o = frist(id); return o ? kortFrist(o) : ''; } },
    nett: { navn: 'Nett', farge: '#45d3f0', skala: [skala(['#0a2830', '#127b95', '#45d3f0', '#dcf9ff']), RODT], fyll: (q, f) => { for (const [i, r] of q.e.rom.entries()) { const m = siste(r.id); if (m) fyllRom(q.r, f, i + 1, klem((m.dbm + 88) / 46, .3, .95), m.dbm < -72 ? 1 : 0); } const n = liste('nett').find(x => /node|ruter/i.test(x.type || '') && q.e.rom.some(r => r.id === x.romId) && sted(x)); q.kilde = n ? sted(n) : [q.r.q.x + q.r.q.b / 2, q.r.q.y + q.r.q.d / 2]; }, merke: id => { const m = siste(id); return m ? (m.ned != null ? Math.round(m.ned) + ' Mbit' : m.dbm + ' dBm') : ''; }, rod: id => { const m = siste(id); return m && m.dbm < -72; } },
    hjemme: { navn: 'Hjemme', farge: '#f6ecd8', skala: hjemme.SKALA, fyll: hjemme.fyll, merke: hjemme.merke }
};
const NOKLER = Object.keys(LAG);
let v = {}, W = 0, HT = 0, pc = false, flate = {}, bytte = 1, forLag = 'last', byttT = 0, inn = null, sagt = '', sok = null, peker = 0, prikker = [], muspos = null;
const nyttInn = () => ({ type: 'Stikkontakt', kurs: '', ko: [], antall: 0 });

/* ---------- Adressen ---------- */
const les = () => { const a = new URLSearchParams(location.hash.slice(1)), g = n => a.get(n) || null; v = { e: g('e'), r: S.rom[g('r')] ? g('r') : null, k: S.kurser[g('k')] ? g('k') : null, p: S.punkter[g('p')] ? g('p') : null, l: LAG[g('l')] ? g('l') : 'last' }; if (v.p && !v.r) v.r = S.punkter[v.p].romId; if (v.r && etgMed(v.r)) v.e = etgMed(v.r).navn; if (!rute(v.e)) v.e = null; };
const skriv = erstatt => { const a = new URLSearchParams(); for (const n in v) if (v[n] && !(n === 'l' && v.l === 'last')) a.set(n, v[n]); const til = '#' + a; if (til !== (location.hash || '#')) history[erstatt ? 'replaceState' : 'pushState'](null, '', til); };
function velg(nytt, { erstatt = false } = {}) { sagt = nytt.sagt || ''; delete nytt.sagt; const l = v.l; v = { ...v, ...nytt }; if (v.l !== l || 'r' in nytt || 'e' in nytt) hjemme.glemBeskjed(); if (v.l !== l) { forLag = l; byttT = performance.now(); bytte = rolig.matches ? 1 : 0; for (const q of ruter) q.for = q.naa; regn(); } skriv(erstatt); vis(); reis(); $('panel').scrollTop = 0; }
addEventListener('popstate', () => { const l = v.l; sagt = ''; inn = null; les(); if (v.l !== l) regn(); vis(); reis(); });
const regn = () => { for (const q of ruter) { q.naa = felt(q.r); LAG[v.l].fyll(q, q.naa); } };
vedEndring(() => { regn(); });

/* ---------- Oppsettet på tavla ---------- */
function plass() {
    W = innerWidth; HT = innerHeight; pc = W >= 900; const css = getComputedStyle(document.documentElement), topp = pc ? 60 : 44, b = pc ? W - 400 : W, d = pc ? HT - 120 : Math.round(HT * .44) - topp; document.documentElement.style.setProperty('--tavle', topp + d + 'px'); flate = { b, d, topp }; const P = pc ? 6 : 5;
    T.storrelse(b, d, P); for (const id of ['tavle', 'navn']) { $(id).style.top = topp + 'px'; } $('navn').style.width = b + 'px'; $('navn').style.height = d + 'px';
    // Etasjene pakkes i rader eller spalter, det som gir størst tegning
    const luft = 26, n = ruter.length, mal = ruter.map(q => [q.r.q.b, q.r.q.d]); let best = null;
    for (let m = 0; m < 1 << (n - 1); m++) for (const spalter of [0, 1]) {
        const g = [[0]]; for (let i = 1; i < n; i++) m >> (i - 1) & 1 ? g.push([i]) : g[g.length - 1].push(i); const sum = (l, a) => l.reduce((t, i) => t + mal[i][a], 0), over = l => Math.max(...l.map(i => mal[i][spalter ? 0 : 1])), kant = g.reduce((t, l) => t + over(l), 0), N = g.length;
        const s = spalter ? Math.min((b - 32 - (N - 1) * luft) / kant, Math.min(...g.map(l => (d - 12 - l.length * luft) / sum(l, 1)))) : Math.min(Math.min(...g.map(l => (b - 32 - (l.length - 1) * luft) / sum(l, 0))), (d - 12 - N * luft) / kant); if (!best || s > best.s * 1.02) best = { s, g, spalter, over };
    }
    const L = luft / best.s; let bx = 0, by = 0, u = 0; for (const l of best.g) { let t = best.spalter ? L : 0; for (const i of l) { const q = ruter[i].r.q, x = best.spalter ? u : t, y = best.spalter ? t : u + L; ruter[i].ox = x - q.x; ruter[i].oy = y - q.y; t += mal[i][best.spalter ? 1 : 0] + L; bx = Math.max(bx, x + q.b); by = Math.max(by, y + q.d); } u += best.over(l) + L; } return { x: bx / 2, y: (by + L * .3) / 2, s: best.s };
}
function maal() {
    const alt = plass(), q = v.e && rute(v.e); if (!q) return alt; const pass = (f, ro, rs) => { const s = Math.min((flate.b - 2 * rs) / f.b, (flate.d - 2 * ro) / f.d, 130); return { x: f.x + f.b / 2 + q.ox, y: f.y + f.d / 2 + q.oy, s }; };
    if (v.r) { const r = q.e.rom.find(x => x.id === v.r); if (r) { const f = r.plan.hjorner ? (p => ({ x: Math.min(...p.map(a => a[0])), y: Math.min(...p.map(a => a[1])), b: Math.max(...p.map(a => a[0])) - Math.min(...p.map(a => a[0])), d: Math.max(...p.map(a => a[1])) - Math.min(...p.map(a => a[1])) }))(r.plan.hjorner) : r.plan; return pass(f, pc ? 60 : 34, pc ? 70 : 34); } }
    return pass(q.r.q, pc ? 34 : 14, pc ? 40 : 14);
}
let tur = null; const mildt = t => 1 - (1 - t) ** 3;
function reis(straks) { const til = maal(); if (straks || rolig.matches) { T.kam = til; tur = null; } else tur = { a: { ...T.kam }, b: til, t0: performance.now() }; be(); }

/* ---------- Tegning. Tavla lever bare når noe rører seg på den. ---------- */
let bedt = 0, sistT = -1e3; const be = () => { if (!bedt) bedt = requestAnimationFrame(tegn); };
const lever = () => !rolig.matches && !document.hidden;
function tegn(naa) {
    bedt = 0; const fort = tur || bytte < 1; if (!fort && naa - sistT < 48) return be(); sistT = naa;
    if (tur) { const t = Math.min(1, Math.max(0, naa - tur.t0) / 460), u = mildt(t), { a, b } = tur; T.kam = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, s: Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * u) }; if (t >= 1) tur = null; }
    if (bytte < 1) bytte = Math.min(1, (naa - byttT) / 520);
    const L = LAG[v.l]; T.tegn({ etasjer: ruter, skala: L.skala, skalaFor: LAG[forLag].skala, bytte, art: v.l, artFor: forLag, tid: rolig.matches ? 0 : naa / 1000, valgt: v.r || (sok && treff[peker] && treff[peker].rom) || null, demp: v.k ? .32 : 1, prikker }); settNavn(); if (lever()) be();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) be(); });
function settPrikker() {
    prikker = []; const lys = skala([LAG[v.l].farge, LAG[v.l].farge])[0]; for (const q of ruter) for (const r of q.e.rom) for (const p of punkterI(r.id)) { const s = sted(p); if (!s) continue; const k = v.k && p.kursId === v.k, her = v.r === r.id; if (v.k ? !k : !(her || v.e === q.e.navn || inn)) continue; prikker.push({ id: p.id, x: s[0] + q.ox, y: s[1] + q.oy, lys: v.k || her || inn ? 1 : .8, stor: k || her || p.ny, puls: p.id === v.p || k, farge: p.ny && !k ? lys : undefined }); }
    if (v.l === 'nett' && !v.k) for (const x of liste('nett')) { const s = sted(x), e = s && etgMed(x.romId); if (e) { const q = rute(e.navn); prikker.push({ x: s[0] + q.ox, y: s[1] + q.oy, lys: 1, stor: /node|ruter/i.test(x.type || ''), puls: /node|ruter/i.test(x.type || ''), farge: lys }); } }
}

/* ---------- Navnene på tavla ---------- */
let navn = [];
function lagNavn() {
    navn = []; const legg = (el, f, prio, ankr = .5) => { navn.push({ el, f, prio, ankr }); }, L = LAG[v.l];
    for (const q of ruter) { if (!v.e) legg(h('span', { class: 'etg', text: q.e.kort }), () => T.pr(q.r.q.x + q.ox, q.r.q.y + q.oy - 13 / T.kam.s), 0, 0); for (const [i, r] of q.e.rom.entries()) { const m = L.merke(r.id), her = v.r === r.id; if (v.r && (her || v.e !== q.e.navn)) continue; if (!v.e && !m) continue; legg(h('span', { class: L.rod && L.rod(r.id) ? 'rod' : null }, v.e || pc ? h('i', { text: r.navn + (m ? ' ' : '') }) : '', m ? h('b', { text: m }) : ''), () => T.pr(q.r.midt[i][0] + q.ox, q.r.midt[i][1] + q.oy), m ? 1 : 2); if (m) navn[navn.length - 1].plan = r.plan; } }
    if (v.r) for (const p of punkterI(v.r)) { const s = sted(p), q = rute(v.e); if (s) legg(h('span', { class: p.id === v.p ? 'punkt' : null, text: p.navn || p.type }), () => { const a = T.pr(s[0] + q.ox, s[1] + q.oy); return [a[0], a[1] + (s[1] > q.r.midt[q.e.rom.findIndex(r => r.id === v.r)][1] ? -21 : 21)]; }, p.id === v.p ? 0 : 3); }
    navn.sort((a, b) => a.prio - b.prio); $('navn').replaceChildren(...navn.map(n => n.el)); for (const n of navn) { n.b = n.el.offsetWidth; n.h = n.el.offsetHeight; if (n.plan) { n.el.className += ' bare'; n.bk = n.el.offsetWidth; n.el.classList.remove('bare'); n.fb = n.b; const x = hjorner(n.plan).map(a => a[0]); n.m = Math.max(...x) - Math.min(...x); } }
}
function settNavn() {
    const lagt = [];
    for (const n of navn) { if (n.plan) { const bare = !v.e && n.fb > n.m * T.kam.s * 1.3; n.b = bare ? n.bk : n.fb; n.el.classList.toggle('bare', bare); } let [x, y] = n.f(); x = x - n.b * n.ankr; if (x > -n.b * .6 && x + n.b < flate.b + n.b * .6) x = klem(x, 4, Math.max(4, flate.b - n.b - 4)); y -= n.h / 2; if (y > -n.h && y < 0) y = 0; let ok = false; for (const dy of [0, 20, -20, 40, -40]) { if (!lagt.some(o => x < o[0] + o[2] + 3 && x + n.b + 3 > o[0] && Math.abs(y + dy - o[1]) < 19)) { y += dy; ok = true; break; } } n.el.style.visibility = ok ? '' : 'hidden'; if (!ok) continue; lagt.push([x, y, n.b]); n.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; }
}

/* ---------- Panelet ---------- */
const led = del => h('div', { class: 'led' }, h('i', { style: `width:${klem(del, 0, 1) * 100}%` }));
const rad = (a, b, u, tall, felt = {}, ...mer) => h(felt.onclick ? 'button' : 'div', { ...felt, type: felt.onclick ? 'button' : null, class: 'rad ' + (felt.class || '') }, h('span', { text: a }), h('div', {}, h('b', { text: b }), u ? h('span', { text: u }) : ''), h('span', { class: 'tall', text: tall || '' }), ...mer);
const radKurs = (k, felt = {}) => { const l = last(k.id); return rad(nr(k), kursNavn(k), '', l.w && k.ampere ? `${nb(l.a)}/${k.ampere} A` : sikring(k), { onclick: () => velg({ k: k.id, l: 'last', r: null, p: null, e: null }), class: l.niva === 'over' ? 'over' : l.w ? '' : 'svak', ...felt }, l.w && k.ampere ? led(l.del) : ''); };
const TEGN = { Stikkontakt: '::', Lys: '*', Bryter: '/', Apparat: '[]', Varme: '~', Vann: 'o', Avløp: 'u' };
const radPunkt = (p, medRom) => rad(TEGN[p.type] || '-', p.navn || p.type, [medRom ? romNavn(p.romId) : '', p.navn && p.navn !== p.type ? p.type : '', medRom ? '' : S.kurser[p.kursId] ? `kurs ${nr(S.kurser[p.kursId])}${p.bekreftet === false ? '?' : ''}` : 'kurs ukjent', sted(p) ? '' : 'ikke plassert'].filter(Boolean).join(', '), p.watt > 0 ? kW(+p.watt) : '', { 'aria-current': p.id === v.p ? 'true' : null, onclick: () => velg({ p: p.id === v.p ? null : p.id, r: p.romId, e: (etgMed(p.romId) || {}).navn || null }, { erstatt: v.r === p.romId }) });
let apen = null;
const radSak = s => { const a = apen === s.id; return rad('!', s.tittel, [v.r ? '' : s.romId ? romNavn(s.romId) : s.system, s.nesteSteg, a && s.symptom].filter(Boolean).join(a ? '\n' : '. '), s.alvor, { class: a ? 'aapen' : '', 'aria-expanded': a ? 'true' : 'false', onclick: () => { if (!v.r && s.romId && etgMed(s.romId)) gaaRom(s.romId); apen = a ? null : s.id; vis(); } }); };
const radOppg = o => rad(o.d < 0 ? '!' : '-', o.tittel, [o.romId ? romNavn(o.romId) : '', fristTekst(o)].filter(Boolean).join(', '), '', { class: o.d < 0 ? 'over' : '', onclick: () => o.romId && gaaRom(o.romId) });
const gaaRom = (id, mer = {}) => velg({ r: id, e: (etgMed(id) || {}).navn || null, p: null, k: null, ...mer });
const fakta = l => h('div', { class: 'fakta' }, l.filter(Boolean).map(([a, b]) => h('div', {}, h('span', { text: a }), h('b', { text: b }))));
/* Når noe endrer seg i huset, tegnes panelet på nytt uten å miste plass eller fokus */
const friskOpp = () => { if (v.l !== 'hjemme') return; regn(); if (sok != null || inn) return be(); const P = $('panel'), n = document.activeElement?.dataset?.n, y = P.scrollTop; vis(); P.scrollTop = y; if (n) P.querySelector(`[data-n="${CSS.escape(n)}"]`)?.focus({ preventScroll: true }); };
function vis() {
    hjemme.folg(v.l === 'hjemme', friskOpp);
    pc = innerWidth >= 900; const L = LAG[v.l], r = v.r && S.rom[v.r], k = v.k && S.kurser[v.k], e = v.e && rute(v.e).e; document.documentElement.style.setProperty('--l', L.farge);
    $('tilbake').hidden = !(r || k || e || inn); $('tittel').textContent = inn ? 'Nye punkter' : r ? r.navn : k ? `${nr(k)} ${kursNavn(k)}` : e ? e.kort : husNavn();
    const w = liste('punkter').filter(p => !e || e.rom.some(x => x.id === p.romId) && (!r || p.romId === v.r)).reduce((a, p) => a + (p.watt > 0 ? +p.watt : 0), 0), lok = x => (r ? x.romId === v.r : e ? e.rom.some(q => q.id === x.romId) : true), ns = sakerI().filter(lok).length, nf = oppgaver().filter(o => o.d != null && o.d < 0 && lok(o)).length;
    $('sum').textContent = inn ? (inn.antall ? inn.antall + ' lagt inn' : '') : k ? (last(v.k).w ? kW(last(v.k).w) : '') : { last: w ? kW(w) : '', saker: ns ? ns + (ns === 1 ? ' sak' : ' saker') : 'Ingen', frister: nf ? nf + ' over' : 'Ingen over', hjemme: r ? hjemme.merke(v.r) : e ? '' : hjemme.naa(), nett: r && siste(v.r) ? siste(v.r).dbm + ' dBm' : liste('nett').length + ' enheter' }[v.l];
    $('lag').replaceChildren(...NOKLER.map((n, i) => h('button', { type: 'button', 'aria-pressed': v.l === n ? 'true' : 'false', onclick: () => velg({ l: n }, { erstatt: true }) }, h('kbd', { text: i + 1 }), LAG[n].navn)));
    $('nytt').replaceChildren(...(inn ? ['Ferdig', h('kbd', { text: 'Esc' })] : ['Nytt', h('kbd', { text: 'N' })])); $('felt').placeholder = inn ? 'Trykk på tavla, eller skriv neste' : pc ? 'Søk, eller skriv «stue stikk 3 x4»' : 'Søk eller «stue stikk 3»';
    const P = $('panel'); P.classList.toggle('sok', sok != null); plass(); settPrikker(); lagNavn();
    P.replaceChildren(...(sok != null ? sokRader() : inn ? innPanel() : r ? romPanel(r) : k ? kursPanel(k) : lagPanel(e)).filter(Boolean)); be();
}
function lagPanel(e) {
    const ut = [], her = id => !e || e.rom.some(r => r.id === id); if (sagt || hus.melding) ut.push(h('p', { class: 'beskjed', text: sagt || hus.melding }));
    if (v.l === 'hjemme') ut.push(...hjemme.panel(e, fakta).filter(Boolean));
    else if (v.l === 'last') { const l = kurser().map(k => ({ k, l: last(k.id) })).filter(x => !e || x.l.punkter.some(p => her(p.romId))).sort((a, b) => b.l.del - a.l.del); ut.push(...l.map(x => radKurs(x.k))); }
    else if (v.l === 'saker') ut.push(...sakerI().filter(s => !e || her(s.romId)).map(radSak));
    else if (v.l === 'frister') { const l = oppgaver().filter(o => o.d != null && (!e || her(o.romId))), m0 = new Date(), mnd = Array.from({ length: 12 }, (_, i) => new Date(m0.getFullYear(), m0.getMonth() + i, 1)); if (l.length) ut.push(h('div', { class: 'aar', 'aria-hidden': 'true' }, mnd.map((m, i) => { const n = l.filter(o => { const d = new Date(); d.setDate(d.getDate() + o.d); return i ? d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth() : d < mnd[1]; }).length; return h('div', {}, Array.from({ length: Math.min(4, n) }, () => h('i')), n ? '' : h('i', { class: 'tom' }), 'JFMAMJJASOND'[m.getMonth()]); }))); ut.push(...l.map(radOppg)); }
    else { const r = F.flatMap(x => x.rom).filter(r => her(r.id)).map(r => ({ r, m: siste(r.id) })); ut.push(...r.filter(x => x.m).sort((a, b) => b.m.dbm - a.m.dbm).map(({ r, m }) => rad('', r.navn, [m.dbm + ' dBm', m.ping != null ? nb(m.ping) + ' ms' : '', visDato(m.dato).replace(/ \d{4}$/, '')].filter(Boolean).join(', '), m.ned != null ? Math.round(m.ned) + ' Mbit/s' : '', { class: m.dbm < -72 ? 'over' : '', onclick: () => gaaRom(r.id) }, led((m.dbm + 88) / 46)))); const u = r.filter(x => !x.m).map(x => x.r.navn); if (u.length) ut.push(h('p', { class: 'beskjed', text: 'Ikke målt: ' + u.join(', ') })); }
    if (!ut.length) ut.push(h('p', { class: 'beskjed', text: { last: 'Ingen kurser er lagt inn her.', saker: 'Ingen åpne saker her.', frister: 'Ingen frister her.', nett: 'Ingen målinger her.' }[v.l] }));
    if (e && e.uten.length) ut.push(h('p', { class: 'beskjed', text: 'Ikke på tavla, for de mangler tegning: ' + e.uten.map(r => r.navn).join(', ') }));
    if (!e) ut.push(h('p', { class: 'beskjed' }, hus.demo ? 'Oppdiktet hus. ' : '', h('a', { href: '../', text: 'Alle forslagene' }))); return ut;
}
function romPanel(r) {
    if (v.l === 'hjemme') return [sagt ? beskjed() : null, ...hjemme.romPanel(v.r, fakta)];
    const w = wRom(v.r), m = siste(v.r), ps = punkterI(v.r), ks = [...new Set(ps.map(p => p.kursId).filter(id => S.kurser[id]))], x = [...sakerI(v.r).map(radSak), ...oppgaver().filter(o => o.romId === v.r && o.d != null).map(radOppg)];
    return [sagt ? beskjed() : null, fakta([r.plan && ['Areal', nb(areal(r.plan)) + ' m²'], r.plan && ['Takhøyde', nb2(takhoyde(r)) + ' m'], ['Punkter', ps.length], ['Kurser', ks.length > 4 ? ks.length : ks.length ? ks.map(id => nr(S.kurser[id])).join(' ') : 'ingen'], w && ['Alt på', kW(w)], m && ['Nett', m.dbm + ' dBm']]), ...x, ...ps.map(p => radPunkt(p)), ...(v.p && S.punkter[v.p] && S.kurser[S.punkter[v.p].kursId] ? [] : []), h('div', {}, ks.map(id => radKurs({ id, ...S.kurser[id] }))), ps.length ? null : h('p', { class: 'beskjed', text: 'Ingen punkter er lagt inn her.' })];
}
function kursPanel(k) { const l = last(v.k); return [fakta([['Sikring', sikring(k)], ['Kabel', k.tverrsnitt ? nb(k.tverrsnitt) + ' mm²' : 'ukjent'], ['Jord', k.jord === 'ja' ? 'ja' : k.jord === 'nei' ? 'nei' : 'ukjent'], ['Status', k.status || 'ukjent'], l.w && ['Alt på', nb(l.a) + ' A'], ['Skap', (S.skap[k.skapId] || {}).navn || 'ukjent']]), l.niva === 'over' ? h('p', { class: 'beskjed' }, h('b', { text: `Alt på samtidig gir ${nb(l.a)} A. Sikringen tåler ${k.ampere} A.` })) : null, kabelTynn(k) ? h('p', { class: 'beskjed' }, h('b', { text: 'Kabelen er for tynn for sikringen.' })) : null, k.notat ? h('p', { class: 'beskjed', text: k.notat }) : null, ...l.punkter.map(p => radPunkt(p, true)), l.n ? null : h('p', { class: 'beskjed', text: 'Ingen punkter er knyttet til kursen.' })]; }
const beskjed = () => h('p', { class: 'beskjed' }, h('b', { text: sagt + ' ' }), kanAngre() ? h('button', { type: 'button', class: 'lenke', text: 'Angre', onclick: angre }) : '');
function angre() { if (!kanAngre()) return; angreSiste(); if (inn && inn.antall) inn.antall--; sagt = 'Tatt bort.'; if (v.p && !S.punkter[v.p]) v.p = null; skriv(true); vis(); }

/* ---------- Legge inn mange på rad ---------- */
const TYPE = [['Stikkontakt', 'Stikk'], ['Lys', 'Lys'], ['Bryter', 'Bryter'], ['Apparat', 'App.'], ['Varme', 'Ovn']];
function innPanel() {
    const n = {}; const e = v.e && rute(v.e).e; if (e) for (const r of e.rom) for (const p of punkterI(r.id)) if (S.kurser[p.kursId]) n[p.kursId] = (n[p.kursId] || 0) + (r.id === v.r ? 50 : 1); const ks = kurser().sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0)), ny = liste('punkter').filter(p => p.ny).reverse();
    return [h('div', { class: 'taster', role: 'group', 'aria-label': 'Type' }, TYPE.map(([t, k]) => h('button', { type: 'button', 'aria-pressed': inn.type === t ? 'true' : 'false', onclick: () => { inn.type = t; vis(); } }, k, h('kbd', { text: { Stikkontakt: 'S', Lys: 'L', Bryter: 'B', Apparat: 'A', Varme: 'O' }[t] })))), h('div', { class: 'kursrad', role: 'group', 'aria-label': 'Kurs' }, h('button', { type: 'button', 'aria-pressed': inn.kurs ? 'false' : 'true', onclick: () => { inn.kurs = ''; vis(); } }, 'Vet ikke'), ks.map(k => h('button', { type: 'button', title: kursNavn(k), 'aria-label': `Kurs ${nr(k)} ${kursNavn(k)}`, 'aria-pressed': inn.kurs === k.id ? 'true' : 'false', onclick: () => { inn.kurs = k.id; vis(); } }, nr(k) || '-'))),
        h('p', { class: 'beskjed' }, inn.ko.length ? h('b', { text: `Trykk i ${romNavn(S.punkter[inn.ko[0]].romId).toLowerCase()} der den sitter. ${inn.ko.length} igjen.` }) : !v.e ? h('b', { text: 'Trykk på etasjen du er i.' }) : [h('b', { text: 'Hvert trykk på tavla legger inn ett punkt' }), inn.kurs ? ` på ${nr(S.kurser[inn.kurs])} ${kursNavn(S.kurser[inn.kurs])}.` : '.'], ' ' + LAGRES_IKKE),
        ny.length ? h('button', { type: 'button', class: 'lenke', text: 'Angre siste', onclick: angre }) : null, h('div', { class: 'logg' }, ny.map(p => rad(TEGN[p.type] || '-', p.navn || p.type, `${romNavn(p.romId)}, ${S.kurser[p.kursId] ? 'kurs ' + nr(S.kurser[p.kursId]) : 'kurs ukjent'}`, sted(p) ? nb2(vegg(S.rom[p.romId].plan, ...sted(p)).hjorne) + ' m' : 'uten plass')))];
}
function sett(q, x, y) {
    if (inn.ko.length) { const id = inn.ko[0], p = S.punkter[id], r = S.rom[p.romId], s = snap(r, x, y, p.type); if (romVed(q.e, x, y)?.id !== p.romId) return; inn.ko.shift(); endrePunkt(id, { pos: posI(r.plan, ...s, HOYDE[p.type]) }); vis(); return; }
    const r = romVed(q.e, x, y); if (!r) return; const s = snap(r, x, y, inn.type); leggInn({ romId: r.id, type: inn.type, kursId: inn.kurs, pos: posI(r.plan, ...s, inn.type === 'Lys' ? null : HOYDE[inn.type] ?? .8) }); inn.antall++; vis();
}
const snap = (r, x, y, type) => { const w = vegg(r.plan, x, y); return type !== 'Lys' && w.d < .6 ? [w.x, w.y] : [x, y]; };
const startInn = () => { inn = nyttInn(); if (v.k) inn.kurs = v.k; sok = null; $('felt').value = ''; $('felt').blur(); velg({ k: null, p: null, e: v.e || (F.length === 1 ? F[0].navn : null) }, { erstatt: true }); };
const sluttInn = () => { inn = null; velg({}, { erstatt: true }); };

/* ---------- Linjen: søk og innlegging i ett ---------- */
const ren = s => String(s || '').toLowerCase().trim();
const TYPEORD = [[/^stikk(kontakt(er)?)?$/, 'Stikkontakt'], [/^(tak)?lys$|^lampe/, 'Lys'], [/^bryter/, 'Bryter'], [/^app(arat)?$/, 'Apparat'], [/^(panel)?ovn$|^varme$/, 'Varme'], [/^vann$/, 'Vann'], [/^sluk$|^avløp$/, 'Avløp']];
function tolk(t) {
    let ord = ren(t).split(/\s+/).filter(Boolean), type = null, antall = 1, kursNr = null, rom = []; const alle = liste('rom');
    for (let n = Math.min(3, ord.length); n > 0 && !rom.length; n--) for (let i = 0; i + n <= ord.length; i++) { const s = ord.slice(i, i + n).join(' '); if (s.length < 2 || TYPEORD.some(x => x[0].test(s))) continue; const m = alle.filter(r => ren(r.navn).startsWith(s)).sort((a, b) => ren(a.navn).length - ren(b.navn).length); if (m.length) { rom = m; ord.splice(i, n); break; } }
    ord = ord.filter((o, i) => { const x = /^x(\d{1,2})$|^(\d{1,2})x$/.exec(o); if (x) { antall = klem(+(x[1] || x[2]), 1, 20); return false; } if (!type) { const y = TYPEORD.find(z => z[0].test(o)); if (y) { type = y[1]; return false; } } if (o === 'kurs' && /^\d/.test(ord[i + 1] || '')) return false; if (kursNr == null && /^k?\d{1,2}[a-z]?$/.test(o)) { kursNr = o.replace(/^k/, ''); return false; } return true; });
    return { rom, type, antall, kursNr, rest: ord.join(' ') };
}
let treff = [];
function finn() {
    const t = ren(sok), o = tolk(t); treff = []; const har = s => t.split(/\s+/).every(x => ren(s).includes(x));
    if (o.rom.length && o.type) for (const r of o.rom.slice(0, 3)) { const ks = kurser().filter(k => ren(nr(k)) === o.kursNr).sort((a, b) => punkterI(r.id).filter(p => p.kursId === b.id).length - punkterI(r.id).filter(p => p.kursId === a.id).length), k = ks[0]; treff.push({ a: '+', b: `Legg inn ${o.antall} ${{ Stikkontakt: 'stikk', Lys: 'lys', Bryter: o.antall > 1 ? 'brytere' : 'bryter', Apparat: o.antall > 1 ? 'apparater' : 'apparat', Varme: o.antall > 1 ? 'ovner' : 'ovn', Vann: 'vann', Avløp: 'avløp' }[o.type]} i ${ren(r.navn)}`, u: [k ? `Kurs ${nr(k)} ${kursNavn(k)}` : o.kursNr ? `Fant ikke kurs ${o.kursNr}` : 'Kurs ukjent', o.rest ? `«${o.rest}»` : ''].filter(Boolean).join(', '), f: () => leggMange(r, o, k) }); }
    if (!t) { const n = NOKLER.map(l => ({ a: String(NOKLER.indexOf(l) + 1), b: LAG[l].navn, u: '', f: () => velg({ l }) })); treff = [...F.map(e => ({ a: '#', b: e.kort, u: `${e.rom.length} rom`, f: () => velg({ e: e.navn, r: null, k: null, p: null }) })), ...n]; return; }
    for (const r of liste('rom')) if (har(r.navn) || !o.type && o.rom.some(x => x.id === r.id)) treff.push({ a: '#', b: r.navn, u: [r.etasje, wRom(r.id) ? kW(wRom(r.id)) : ''].filter(Boolean).join(', '), rom: r.id, f: () => gaaRom(r.id) });
    for (const k of kurser()) if (har(`kurs ${nr(k)} ${kursNavn(k)}`) || o.kursNr === ren(nr(k))) treff.push({ a: nr(k), b: kursNavn(k), u: `Kurs, ${sikring(k)}, ${last(k.id).n} ${last(k.id).n === 1 ? 'punkt' : 'punkter'}`, f: () => velg({ k: k.id, l: 'last', r: null, p: null, e: null }) });
    for (const p of liste('punkter')) if (har(`${p.navn} ${p.type} ${romNavn(p.romId)}`)) treff.push({ a: TEGN[p.type] || '-', b: p.navn || p.type, u: `${p.type}, ${romNavn(p.romId)}`, f: () => velg({ p: p.id, r: p.romId, k: null, e: (etgMed(p.romId) || {}).navn || null }) });
    for (const s of sakerI()) if (har(`sak ${s.tittel} ${s.symptom} ${romNavn(s.romId)}`)) treff.push({ a: '!', b: s.tittel, u: `Sak, ${s.alvor}`, f: () => (s.romId ? gaaRom(s.romId, { l: 'saker' }) : velg({ l: 'saker', e: null, r: null, k: null, p: null })) });
    for (const x of oppgaver()) if (har(`frist ${x.tittel}`)) treff.push({ a: '-', b: x.tittel, u: stor(fristTekst(x)), f: () => (x.romId ? gaaRom(x.romId, { l: 'frister' }) : velg({ l: 'frister', e: null, r: null, k: null, p: null })) });
    for (const x of liste('nett')) if (har(`nett ${x.navn} ${x.type}`)) treff.push({ a: '~', b: x.navn, u: `${x.type}, ${romNavn(x.romId)}`, f: () => gaaRom(x.romId, { l: 'nett' }) });
    treff = treff.slice(0, 40);
}
function sokRader() { finn(); peker = klem(peker, 0, Math.max(0, treff.length - 1)); return treff.length ? treff.map((x, i) => rad(x.a, x.b, x.u, '', { class: i === peker ? 'peker' : '', onclick: () => kjor(x) })) : [h('p', { class: 'beskjed', text: 'Ingen treff. Prøv et rom, et kursnummer eller navnet på et apparat.' })]; }
function kjor(x) { const mange = x.a === '+'; sok = null; if (!mange) { $('felt').value = ''; $('felt').blur(); } x.f(); }
function leggMange(r, o, k) {
    const id = []; for (let i = 0; i < o.antall; i++) id.push(leggInn({ navn: o.rest ? stor(o.rest) + (o.antall > 1 ? ' ' + (i + 1) : '') : '', romId: r.id, type: o.type, kursId: k ? k.id : '' })); const e = etgMed(r.id), n = (inn ? inn.antall : 0) + o.antall; inn = { type: o.type, kurs: k ? k.id : '', ko: e ? [...(inn ? inn.ko : []), ...id] : [], antall: n };
    $('felt').value = ''; if (!pc) $('felt').blur(); velg({ r: r.id, e: e ? e.navn : null, k: null, p: null });
}
const inntekst = $('felt'); inntekst.addEventListener('input', () => { sok = inntekst.value; peker = 0; vis(); }); inntekst.addEventListener('focus', () => { if (!inn) { sok = inntekst.value; peker = 0; vis(); } });
inntekst.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inntekst && sok != null && !inntekst.value) { sok = null; vis(); } }, 160));
$('linje').addEventListener('submit', ev => { ev.preventDefault(); if (sok != null && treff[peker]) kjor(treff[peker]); });
$('nytt').addEventListener('click', () => (inn ? sluttInn() : startInn()));
const ut = () => { if (sok != null) { sok = null; inntekst.value = ''; inntekst.blur(); vis(); } else if (inn) sluttInn(); else if (v.p) velg({ p: null }, { erstatt: true }); else if (v.k) velg({ k: null }); else if (v.r) velg({ r: null }); else if (v.e) velg({ e: null }); };
$('tilbake').addEventListener('click', ut);
addEventListener('keydown', ev => {
    const iFelt = document.activeElement === inntekst; if (ev.key === 'Escape') { ev.preventDefault(); return ut(); }
    if ((ev.ctrlKey || ev.metaKey) && ev.key === 'z' && !inntekst.value) { ev.preventDefault(); return angre(); } if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (iFelt) { if (sok != null && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) { ev.preventDefault(); peker = klem(peker + (ev.key === 'ArrowDown' ? 1 : -1), 0, treff.length - 1); vis(); $('panel').querySelector('.peker')?.scrollIntoView({ block: 'nearest' }); } return; }
    if (inn && /^[slbao]$/i.test(ev.key)) { inn.type = { s: 'Stikkontakt', l: 'Lys', b: 'Bryter', a: 'Apparat', o: 'Varme' }[ev.key.toLowerCase()]; return vis(); }
    if (/^[1-5]$/.test(ev.key)) return velg({ l: NOKLER[ev.key - 1] }, { erstatt: true }); if (ev.key === '/') { ev.preventDefault(); return inntekst.focus(); } if (ev.key === 'n' || ev.key === 'N') return inn ? sluttInn() : startInn();
    if (/^Arrow(Left|Right)$/.test(ev.key) && !v.r) { const i = ruter.findIndex(q => q.e.navn === v.e), n = (i + (ev.key === 'ArrowRight' ? 1 : -1) + ruter.length + (i < 0 && ev.key === 'ArrowLeft' ? 1 : 0)) % ruter.length; return velg({ e: ruter[n].e.navn, k: null, p: null }, { erstatt: !!v.e }); }
    if (/^[a-zæøå]$/i.test(ev.key) && ev.target === document.body) inntekst.focus();
});

/* ---------- Trykk på tavla ---------- */
let ned = null; const l = $('tavle'), hvor = ev => { const [x, y] = T.fot(ev.clientX, ev.clientY - flate.topp); for (const q of ruter) { const X = x - q.ox, Y = y - q.oy, a = q.r.q; if (X > a.x - .5 && Y > a.y - .5 - 20 / T.kam.s && X < a.x + a.b + .5 && Y < a.y + a.d + .5) return { q, x: X, y: Y }; } return null; };
l.addEventListener('pointerdown', ev => { ned = [ev.clientX, ev.clientY]; });
l.addEventListener('pointerup', ev => {
    if (!ned || Math.hypot(ev.clientX - ned[0], ev.clientY - ned[1]) > 12) { const dx = ned ? ev.clientX - ned[0] : 0; ned = null; if (Math.abs(dx) > 50 && v.e && !v.r && !inn) { const i = ruter.findIndex(q => q.e.navn === v.e), n = klem(i + (dx < 0 ? 1 : -1), 0, ruter.length - 1); if (n !== i) velg({ e: ruter[n].e.navn }, { erstatt: true }); } return; }
    ned = null; const t = hvor(ev); if (!t) return ut();
    if (inn) { if (!v.e || v.e !== t.q.e.navn) return velg({ e: t.q.e.navn, r: null }, { erstatt: true }); return sett(t.q, t.x, t.y); }
    if (v.r || v.e || v.k) { const X = ev.clientX, Y = ev.clientY - flate.topp, n = prikker.filter(p => p.id).map(p => ({ p, d: Math.hypot(...T.pr(p.x, p.y).map((c, i) => c - [X, Y][i])) })).sort((a, b) => a.d - b.d)[0]; if (n && n.d < (v.r || v.k ? 26 : 12)) { const p = S.punkter[n.p.id]; const lampe = v.l === 'hjemme' && hjemme.lysI(p.romId).find(x => x.punkt === n.p.id); if (lampe) return hjemme.veksle(lampe.id); return velg({ p: n.p.id, r: p.romId, e: t.q.e.navn, k: null }, { erstatt: !!v.r }); } }
    const r = romVed(t.q.e, t.x, t.y); if (!v.e && !pc) return velg({ e: t.q.e.navn, k: null }); if (r) { if (r.id === v.r) return v.p && velg({ p: null }, { erstatt: true }); return gaaRom(r.id); } velg({ e: t.q.e.navn, r: null, k: null });
});
l.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse') l.style.cursor = inn && v.e ? 'crosshair' : hvor(ev) ? 'pointer' : ''; });
let bred = innerWidth; addEventListener('resize', () => { if (innerWidth === bred && innerWidth < 900 && document.activeElement === inntekst) return; bred = innerWidth; vis(); reis(true); });

les(); regn(); await Promise.race([document.fonts.load('600 14px "Sometype Mono"'), new Promise(r => setTimeout(r, 1500))]); vis(); reis(true); lagNavn(); be();
