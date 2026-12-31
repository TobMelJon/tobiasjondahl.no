// Hjemme: det smarte huset på tavla. Enhetene kommer fra hus/js/smart.js. Strøm over tid, pris og scener finnes ikke der ennå, så de er oppdiktet her og vises bare sammen med eksempelet.
import { S, hus, sted, nb, h } from '../felles.js';
import { koble, kilde, enheter, lytt, sett, hvem } from '../../js/smart.js';
import { fyllRom, lampe, skala } from './tavle.js';

export const eksempel = () => kilde() === 'eksempel';
const klem = (x, a, b) => Math.max(a, Math.min(b, x)), grad = t => nb(Math.round(t * 10) / 10) + '°', kW = w => nb(Math.round(w / 100) / 10) + ' kW', to = n => String(n).padStart(2, '0');
const erLys = e => e.type === 'lys' || e.type === 'dimmer', har = (e, k) => k in e.evner, sty = e => (har(e, 'onoff') && !(e.type === 'termostat')) || (har(e, 'locked') && eksempel());
let alt = [];
/* Kalles når husdataene er hentet, så enhetene havner i riktige rom */
export const start = () => { hvem(hus.demo ? null : hus.bruker, hus.styr); koble({ rom: S.rom, punkter: S.punkter }); alt = enheter(); };
const iRom = id => alt.filter(e => e.rom === id);
export const temp = id => { const l = iRom(id).filter(e => har(e, 'measure_temperature')), f = l.find(e => e.type === 'føler') || l[0]; return f ? f.evner.measure_temperature : null; };
export const naa = () => { const m = alt.find(e => e.type === 'strømmåler'); return m ? kW(m.evner.measure_power) : ''; };

/* ---------- på tavla ---------- */
/* Kaldt er blått og varmt er oransje, med grått rundt 20 grader. Lampene legger seg oppå i varmt hvitt. */
export const SKALA = [skala(['#2f7fc4', '#254a66', '#30383a', '#7a4622', '#e07a2c']), skala(['#4a4030', '#b99a62', '#ffe3ae', '#fffaf0'])];
export function fyll(q, f) {
    q.e.rom.forEach((r, i) => {
        const t = temp(r.id); if (t != null) fyllRom(q.r, f, i + 1, klem((t - 15) / 10, .04, 1), 0);
        for (const e of iRom(r.id)) if (erLys(e) && e.evner.onoff) { const p = S.punkter[e.punkt], s = p && sted(p), d = har(e, 'dim') ? e.evner.dim : 1; lampe(q.r, f, i + 1, ...(s || q.r.midt[i]), .5 + .5 * d, .45 + .45 * d); }
    });
}
export const lysI = id => iRom(id).filter(erLys);
export const veksle = id => { const e = alt.find(x => x.id === id); if (e) still(e, 'onoff', !e.evner.onoff); };

/* ---------- styring ---------- */
let sagt = '', foer = null, drar = false, si = () => {};
const still = (e, k, v) => sett(e.id, k, v).catch(x => { sagt = x.message; foer = null; si(); });
const SCENER = [
    ['God natt', e => (erLys(e) ? ['onoff', false] : har(e, 'locked') ? ['locked', true] : har(e, 'windowcoverings_set') ? ['windowcoverings_set', 0] : e.type === 'termostat' ? ['target_temperature', 17] : null), 'Lysene er av, døra er låst og varmen er satt ned.'],
    ['Vi drar', e => (erLys(e) || e.type === 'stikk' ? ['onoff', false] : har(e, 'locked') ? ['locked', true] : e.type === 'termostat' ? ['target_temperature', 16] : null), 'Lys og stikk er av, døra er låst og varmen er satt ned.'],
    ['Hjem', e => (e.type === 'dimmer' ? ['dim', .8] : e.type === 'lys' ? ['onoff', true] : har(e, 'windowcoverings_set') ? ['windowcoverings_set', 1] : e.type === 'termostat' ? ['target_temperature', 22] : null), 'Lysene er på og varmen er tilbake på 22°.'],
    ['Film', e => (e.type === 'dimmer' ? ['dim', .15] : e.type === 'lys' ? ['onoff', false] : har(e, 'windowcoverings_set') ? ['windowcoverings_set', 0] : null), 'Lyset i stua er dempet, og persiennen er nede.']
];
function kjor([, velg, tekst]) { foer = []; for (const e of alt) { const s = velg(e); if (!s || !har(e, s[0])) continue; foer.push(e); still(e, ...s); } sagt = tekst; si(); }
function angre() { const l = foer || []; foer = null; sagt = 'Satt tilbake.'; for (const e of l) for (const k of ['dim', 'onoff', 'locked', 'windowcoverings_set', 'target_temperature']) if (har(e, k)) still(e, k, e.evner[k]); si(); }

/* ---------- strøm og pris, oppdiktet ---------- */
const stoy = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }, dagNr = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5), vinter = d => .5 + .5 * Math.cos((d.getMonth() + d.getDate() / 30) / 12 * 2 * Math.PI - .25);
const bruk = (d, t) => { const n = dagNr(d); return .28 + vinter(d) * 1.7 * (.85 + .3 * stoy(n)) + (n % 3 && t < 5 ? 6.9 : 0) + (t >= 16 && t < 19 ? 1.5 : 0) + (t >= 19 && t < 23 ? .4 : 0) + (t === 7 ? 1 : 0) + .3 * stoy(n * 24 + t); };
const pris = (d, t) => .48 + .35 * vinter(d) + .42 * Math.exp(-(((t - 8) / 2) ** 2)) + .6 * Math.exp(-(((t - 17.5) / 2.4) ** 2)) + .14 * stoy(dagNr(d) * 31 + t);
const UKE = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'], MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'], timer = t => `${to(t)}–${to(t + 1)}`;
const dagSum = (d, til = 24) => { let k = 0, kr = 0; for (let t = 0; t < til; t++) { const x = bruk(d, t) * Math.min(1, til - t); k += x; kr += x * pris(d, t); } return [k, kr]; };
function strom(p) {
    const n = new Date(), y = n.getFullYear(), m = n.getMonth(), t = n.getHours() + n.getMinutes() / 60, dag = d => dagSum(d, dagNr(d) === dagNr(n) ? t : 24);
    if (p === 'Dag') return Array.from({ length: 24 }, (_, i) => { const del = klem(t - i, 0, 1), k = bruk(n, i) * del; return { t: i % 6 ? '' : to(i), lang: 'kl. ' + timer(i), k, kr: k * pris(n, i), tom: !del }; });
    if (p === 'Uke') return Array.from({ length: 7 }, (_, i) => { const d = new Date(y, m, n.getDate() - 6 + i), [k, kr] = dag(d); return { t: UKE[d.getDay()].slice(0, 2), lang: i === 6 ? 'i dag' : UKE[d.getDay()], k, kr }; });
    if (p === 'Måned') return Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => { const d = new Date(y, m, i + 1), [k, kr] = d > n ? [0, 0] : dag(d); return { t: i % 7 ? '' : i + 1 + '.', lang: `${i + 1}. ${MND[m]}`, k, kr, tom: d > n }; });
    return MND.map((navn, i) => { let k = 0, kr = 0; for (let j = 1; j <= new Date(y, i + 1, 0).getDate(); j++) { const d = new Date(y, i, j); if (d > n) break; const [a, b] = dag(d); k += a; kr += b; } return { t: navn[0].toUpperCase(), lang: navn, k, kr, tom: i > m }; });
}
let periode = 'Dag'; const pekt = {};
/* Søyler av lysdioder. Pek eller dra for å lese av én, og bruk piltastene når diagrammet har fokus. */
function soyler(id, navn, l, verdi, samlet, les, mork) {
    const maks = Math.max(...l.map(verdi)), ut = h('b', { 'aria-live': 'polite' }), boks = h('div', { class: 'soyler', tabindex: '0', role: 'group', 'data-n': id, 'aria-label': `${navn}. Bruk piltastene for å lese av.` }, l.map((x, i) => h('div', {}, h('i', { style: `height:${x.tom ? 0 : Math.max(5, verdi(x) / maks * 88)}px`, class: mork && mork(i) ? 'dempet' : '' }), h('span', { text: x.t }))));
    const vis = () => { const i = pekt[id]; ut.textContent = i == null ? samlet : les(l[i], i); [...boks.children].forEach((e, j) => e.classList.toggle('her', j === i)); };
    const velg = i => { pekt[id] = i == null ? null : klem(i, 0, l.length - 1); vis(); }, fra = ev => { const r = boks.getBoundingClientRect(); velg(Math.floor((ev.clientX - r.left) / r.width * l.length)); };
    boks.addEventListener('pointermove', fra); boks.addEventListener('pointerdown', fra); boks.addEventListener('pointerleave', () => velg(null)); boks.addEventListener('blur', () => velg(null));
    boks.addEventListener('keydown', ev => { const s = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (!s) return; ev.preventDefault(); ev.stopPropagation(); velg(pekt[id] == null ? (s > 0 ? 0 : l.length - 1) : pekt[id] + s); });
    vis(); return h('section', { class: 'diagram' }, h('h2', {}, navn, ut), boks);
}
function stromDel() {
    const l = strom(periode), sum = f => l.reduce((a, x) => a + f(x), 0), kwh = k => nb(k < 10 ? Math.round(k * 10) / 10 : Math.round(k)) + ' kWh', kr = x => nb(x < 10 ? Math.round(x * 10) / 10 : Math.round(x)) + ' kr';
    const n = new Date(), t0 = n.getHours(), p = Array.from({ length: 24 }, (_, i) => ({ t: i % 6 ? '' : to(i), v: pris(n, i) })), krt = x => x.toFixed(2).replace('.', ',') + ' kr';
    let b = null; for (let i = t0; i + 2 < 24; i++) { const s = p[i].v + p[i + 1].v + p[i + 2].v; if (!b || s < b.s) b = { i, s }; }
    return [h('div', { class: 'taster fire', role: 'group', 'aria-label': 'Tidsrom' }, ['Dag', 'Uke', 'Måned', 'År'].map(x => h('button', { type: 'button', 'data-n': 'per-' + x, 'aria-pressed': x === periode ? 'true' : 'false', text: x, onclick: () => { periode = x; pekt.strom = null; si(); } }))),
        soyler('strom', 'Strøm brukt', l, x => x.k, `${kwh(sum(x => x.k))}, ${kr(sum(x => x.kr))}`, x => (x.tom ? `${x.lang}: ikke ennå` : `${x.lang}: ${kwh(x.k)}, ${kr(x.kr)}`)),
        soyler('pris', 'Pris per kWh', p, x => x.v, `nå ${krt(p[t0].v)}`, (x, i) => `${timer(i)}: ${krt(x.v)}`, i => i !== t0),
        b ? h('p', { class: 'beskjed', text: `Billigst resten av dagen: kl. ${to(b.i)}–${to(b.i + 3)}.` }) : null];
}

/* ---------- radene ---------- */
const bryter = (e, k, paa, navn) => h('button', { type: 'button', role: 'switch', class: 'vipp', 'data-n': e.id + k, 'aria-checked': paa ? 'true' : 'false', 'aria-label': navn, onclick: () => still(e, k, !e.evner[k]) }, h('i'));
const TILSTAND = { alarm_contact: ['Åpen', 'Lukket'], alarm_motion: ['Bevegelse nå', 'Ingen bevegelse'], alarm_water: ['Vann!', 'Tørt'], alarm_smoke: ['Røyk!', 'Ingen røyk'] };
function radEnhet(e, sted_) {
    const v = e.evner, u = []; let hoyre = '', under = '';
    for (const k in TILSTAND) if (har(e, k)) u.push(TILSTAND[k][v[k] ? 0 : 1]);
    if (har(e, 'locked')) u.push(v.locked ? 'Låst' : 'Ulåst'); if (e.type === 'termostat') u.push(`Er ${grad(v.measure_temperature)} nå`); else if (har(e, 'measure_temperature')) u.push(grad(v.measure_temperature)); if (har(e, 'measure_humidity')) u.push(v.measure_humidity + ' % fukt');
    if (har(e, 'measure_power') && v.measure_power > 1) u.push(v.measure_power >= 1000 ? kW(v.measure_power) : v.measure_power + ' W');
    if (e.type === 'termostat' && har(e, 'target_temperature')) { const m = v.target_temperature, steg = d => still(e, 'target_temperature', m + d); hoyre = h('div', { class: 'trinn' }, h('button', { type: 'button', 'data-n': e.id + '-', 'aria-label': `${e.navn}, senk til ${m - 1} grader`, text: '−', onclick: () => steg(-1) }), h('b', { text: grad(m) }), h('button', { type: 'button', 'data-n': e.id + '+', 'aria-label': `${e.navn}, øk til ${m + 1} grader`, text: '+', onclick: () => steg(1) })); }
    else if (sty(e)) hoyre = har(e, 'locked') ? bryter(e, 'locked', v.locked, e.navn) : bryter(e, 'onoff', v.onoff, e.navn);
    const drag = (k, tekst) => h('label', { class: 'drag' }, h('span', { text: tekst }), h('input', { type: 'range', min: '0', max: '100', value: String(Math.round(v[k] * 100)), style: `--v:${Math.round(v[k] * 100)}%`, 'data-n': e.id + k, 'aria-label': `${e.navn}, ${tekst.toLowerCase()}`, oninput: ev => { drar = true; ev.target.style.setProperty('--v', ev.target.value + '%'); }, onchange: ev => { drar = false; still(e, k, ev.target.value / 100); } }));
    if (har(e, 'dim') && v.onoff) under = drag('dim', 'Styrke'); if (har(e, 'windowcoverings_set')) under = drag('windowcoverings_set', 'Åpen');
    return h('div', { class: 'enhet' + (v.onoff && erLys(e) ? ' paa' : '') + (v.alarm_water || v.alarm_smoke ? ' alarm' : '') }, h('div', {}, h('b', { text: e.navn }), h('span', { text: [sted_, ...u].filter(Boolean).map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(', ') })), hoyre, under);
}
const merket = () => (eksempel() ? h('p', { class: 'merket' }, h('b', { text: 'Eksempel' }), ' Alt her er oppdiktet til Homey er koblet til.') : null);
const beskjed = () => (sagt ? h('p', { class: 'beskjed', role: 'status' }, h('b', { text: sagt + ' ' }), foer ? h('button', { type: 'button', class: 'lenke', 'data-n': 'angre', text: 'Angre', onclick: angre }) : '') : null);
const VIKTIG = e => e.evner.alarm_water || e.evner.alarm_smoke || e.evner.alarm_contact || e.evner.locked === false;
export function panel(e, fakta) {
    const her = x => !e || e.rom.some(r => r.id === x.rom), navn = x => (S.rom[x.rom] || {}).navn || '', l = alt.filter(her), t = [...new Set(l.map(x => x.rom))].map(temp).filter(x => x != null), lys = l.filter(erLys), time = new Date().getHours(), inne = time >= 16 || time < 8 ? 2 : 0;
    const bolk = (tittel, liste) => (liste.length ? h('section', {}, h('h2', { text: tittel }), liste.map(x => radEnhet(x, x.navn.toLowerCase().includes(navn(x).toLowerCase()) ? '' : navn(x)))) : null), varme = l.filter(x => x.type === 'termostat'), viktig = l.filter(VIKTIG);
    return [merket(), fakta([!e && naa() && ['Bruker nå', naa()], t.length && ['Inne', grad(t.reduce((a, b) => a + b) / t.length)], lys.length && ['Lys på', `${lys.filter(x => x.evner.onoff).length} av ${lys.length}`], !e && eksempel() && ['Hjemme', inne ? inne + ' av 3' : 'ingen']]),
        eksempel() && !e ? h('div', { class: 'taster fire', role: 'group', 'aria-label': 'Scener' }, SCENER.map(s => h('button', { type: 'button', 'data-n': s[0], text: s[0], onclick: () => kjor(s) }))) : null, beskjed(), bolk('Verdt å vite', viktig), bolk('Lys', lys), bolk('Varme', varme), ...(eksempel() && !e ? stromDel() : []), l.length ? null : h('p', { class: 'beskjed', text: 'Ingen smarte ting her ennå.' })];
}
export function romPanel(id, fakta) { const l = iRom(id), t = temp(id), f = l.find(e => har(e, 'measure_humidity')); return [l.length ? merket() : null, l.length ? fakta([t != null && ['Inne', grad(t)], f && ['Fukt', f.evner.measure_humidity + ' %'], ['Enheter', l.length]]) : null, beskjed(), ...l.sort((a, b) => sty(b) - sty(a)).map(e => radEnhet(e)), l.length ? null : h('p', { class: 'beskjed', text: 'Ingen smarte ting her ennå.' })]; }
export const merke = id => { const t = temp(id); return t == null ? '' : grad(t); };
export const glemBeskjed = () => { sagt = ''; foer = null; };

/* Tavla følger med mens visningen er oppe. fn kalles samlet når noe har endret seg, men ikke midt i et drag. */
let slutt = null, ko = 0;
export function folg(paa, fn) {
    si = fn; if (paa && !slutt) { alt = enheter(); slutt = lytt(() => { if (ko) return; ko = setTimeout(() => { ko = 0; alt = enheter(); if (!drar) si(); }, 30); }); } else if (!paa && slutt) { slutt(); slutt = null; }
}
