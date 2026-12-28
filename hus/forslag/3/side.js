// Rom for rom: man går gjennom huset med tommelen. Fasaden er inngangen, dørene er lenkene, og nye punkter dras inn på veggen.
import { S, hus, hentHuset, LAGRES_IKKE, etasjerMedPlan, liste, kurser, last, nr, kursNavn, sikring, jord, kabelTynn, punkterI, sakerI, oppgaver, fristTekst, hjorner, areal, inni, midten, vegg, sted, posI, ramme, romVed, takhoyde, hoyde, husNavn, kortEtasje, nb, nb2, leggInn, vedEndring, angreSiste, h } from '../felles.js';
import { Scene, etasje, tomLager, ikon } from './scene.js';
import * as hjem from './hjem.js';

const $ = id => document.getElementById(id), klem = (x, a, b) => Math.max(a, Math.min(b, x)), rolig = matchMedia('(prefers-reduced-motion: reduce)');
await hentHuset();
const lerret = $('scene'), sc = new Scene(lerret), F = etasjerMedPlan().sort((a, b) => (a.navn === 'Ute') - (b.navn === 'Ute')), inne = F.filter(e => e.navn !== 'Ute');
const etg = navn => F.find(e => e.navn === navn) || null, etgMed = id => F.find(e => e.rom.some(r => r.id === id)) || null;
let v = {}, W = 0, HT = 0, pc = false, felt = [], treff = [], utkast = null, type = null, legger = false, sagt = '', kvelden = (t => t < 8 || t >= 16)(new Date().getHours()), alle = false, apen = null;
hjem.settKveld(kvelden); sc.styrke = hjem.styrke;

/* ---------- Hvor man er ---------- */
const les = () => { const a = new URLSearchParams(location.hash.slice(1)), g = n => a.get(n) || null; v = { e: g('e'), r: S.rom[g('r')] ? g('r') : null, k: S.kurser[g('k')] ? g('k') : null, p: S.punkter[g('p')] ? g('p') : null, s: g('s') }; if (v.p && !v.r) v.r = S.punkter[v.p].romId; if (v.r) { const e = etgMed(v.r); v.e = e ? e.navn : null; if (!e) v.r = v.p = null; } if (!etg(v.e)) v.e = null; if (v.k && !v.e) v.e = etgForKurs(v.k); };
const skriv = erstatt => { const a = new URLSearchParams(); for (const n in v) if (v[n]) a.set(n, v[n]); const til = '#' + a; if (til !== (location.hash || '#')) history[erstatt ? 'replaceState' : 'pushState'](null, '', til); };
const etgForKurs = k => { const n = {}; for (const p of last(k).punkter) if (sted(p) && etgMed(p.romId)) { const e = etgMed(p.romId).navn; n[e] = (n[e] || 0) + 1; } return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || (inne[0] || F[0] || {}).navn || null; };
function velg(nytt, { erstatt = false, dor = null } = {}) {
    const for_ = v; apen = null; sagt = nytt.sagt || ''; delete nytt.sagt; v = { ...v, ...nytt }; if (utkast && v.r !== for_.r) utkast = null; if (legger && !v.e) legger = false; skriv(erstatt); vis(); gaa(for_, dor);
}
addEventListener('popstate', () => { const for_ = v; apen = null; sagt = ''; legger = false; utkast = null; les(); vis(); gaa(for_); });

/* ---------- Kameraet ---------- */
function plass() {
    W = innerWidth; HT = innerHeight; pc = W >= 900; const topp = pc ? (v.e ? 120 : 130) : v.e ? (v.k && !v.r ? $('topp').offsetTop + $('topp').offsetHeight + 10 : 134) : 96, bunn = pc ? 84 : Math.min(HT * .52, $('panel').offsetHeight) + $('bunn').offsetHeight, ven = pc ? 96 : 0, ho = pc ? 400 : 0;
    const hh = Math.max(150, HT - topp - bunn); return { cx: ven + (W - ven - ho) / 2, cy: topp + hh / 2, b: W - ven - ho, d: hh };
}
let flate = { cx: 0, cy: 0, b: 1, d: 1 };
function maal() {
    const E = v.e && etasje(etg(v.e)); if (!E) return { x: 0, y: 0, s: 30, h: 30 };
    if (v.r) {
        const r = etg(v.e).rom.find(x => x.id === v.r), q = ramme([r]), H = E.H, hk = E.ute ? 30 : 7.2, f = hk / (hk - H), g = pc ? 1.1 : .5, fit = Math.min(flate.b / (q.b * f + g), flate.d / (q.d * f + g)), s = Math.min(pc ? 120 : 92, Math.max(fit, Math.min(pc ? 60 : 40, flate.d / (q.d * f + g))));
        const p = v.p && sted(S.punkter[v.p]) || (utkast ? [utkast.x, utkast.y] : midten(r.plan)), hx = flate.b / 2 / s / f - g / 2 / f, hy = flate.d / 2 / s / f - g / 2 / f, k = (a, lo, hi, m) => (hi < lo ? (lo + hi) / 2 : klem(a, lo, hi));
        return { x: k(p[0], q.x + hx, q.x + q.b - hx), y: k(p[1], q.y + hy, q.y + q.d - hy), s, h: hk };
    }
    const ute = E.ute ? ramme([...etg(v.e).rom, ...Object.values(S.uteplasser).filter(u => Array.isArray(u.hjorner) && u.hjorner.length > 2).map(u => ({ plan: { hjorner: u.hjorner } })), ...inne.slice(-1).flatMap(e => e.rom)]) : E.ramme, h = 34, f = h / (h - E.H), g = pc ? 1.6 : 1, s = Math.min(flate.b / (ute.b * f + g), flate.d / (ute.d * f + g));
    return { x: ute.x + ute.b / 2, y: ute.y + ute.d / 2, s, h };
}
let tur = null, bilde = null, natt = 0;
const mildt = t => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
function gaa(for_ = v, dor = null) {
    const ny = plass(), fraE = for_ && for_.e, sammeE = fraE === v.e; flate = ny; sc.storrelse(W, HT, sc.cx ?? ny.cx, sc.cy ?? ny.cy);
    if (rolig.matches || for_ === null) { sc.cx = ny.cx; sc.cy = ny.cy; sc.kam = maal(); natt = maalNatt(); tur = bilde = null; sc.cyh = ny.d / 2; be(); return; }
    if (!sammeE) { const l = document.createElement('canvas'); l.width = lerret.width; l.height = lerret.height; l.getContext('2d').drawImage(lerret, 0, 0); const f = felt.find(x => x.e === v.e), i = n => inne.findIndex(e => e.navn === n); bilde = { l, t0: performance.now(), inn: !fraE && f ? { x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2, k: W / (f.x1 - f.x0) } : !v.e ? 'ut' : i(v.e) > i(fraE) ? 1 : -1 }; sc.cx = ny.cx; sc.cy = ny.cy; const m = maal(); sc.kam = { ...m, s: m.s * (v.e && fraE ? 1 : .8) }; }
    sc.cyh = ny.d / 2; const til = maal(), fra = { ...sc.kam }, langt = Math.hypot(til.x - fra.x, til.y - fra.y);
    if (!dor && v.r && for_.r && v.r !== for_.r && sammeE) { const d = etasje(etg(v.e)).dorer.find(d => d.fra === for_.r && d.til === v.r); if (d) dor = d.m; }
    tur = { fra, til, cx: sc.cx, cy: sc.cy, n0: natt, t0: performance.now(), tid: dor ? 1000 : !sammeE ? 620 : klem(300 + langt * 90, 320, 800), dor }; be();
}
const maalNatt = () => (v.k && av() ? 1 : kvelden ? 1 : 0), av = () => (v.k && v.s !== 'pa' ? v.k : null);
const kjentLys = new Set(liste('punkter').filter(p => p.type === 'Lys').map(p => p.romId));
let bedt = 0; const be = () => { if (!bedt) bedt = requestAnimationFrame(tegn); };
function tegn(naa) {
    bedt = 0; let mer = false;
    if (tur) {
        const r = Math.min(1, Math.max(0, naa - tur.t0) / tur.tid), t = mildt(r), a = tur.fra, b = tur.til, d = tur.dor; let x, y;
        if (d) { const u = 1 - t, q = [2 * d[0] - (a.x + b.x) / 2, 2 * d[1] - (a.y + b.y) / 2]; x = u * u * a.x + 2 * u * t * q[0] + t * t * b.x; y = u * u * a.y + 2 * u * t * q[1] + t * t * b.y; } else { x = a.x + (b.x - a.x) * t; y = a.y + (b.y - a.y) * t; }
        sc.kam = { x, y, s: Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * t), h: Math.exp(Math.log(a.h) + (Math.log(b.h) - Math.log(a.h)) * t) }; sc.cx = tur.cx + (flate.cx - tur.cx) * t; sc.cy = tur.cy + (flate.cy - tur.cy) * t; natt = tur.n0 + (maalNatt() - tur.n0) * t; sc.demp = v.r ? t : 1;
        $('skilt').classList.toggle('borte', r < .8); if (r < 1) mer = true; else { tur = null; sc.demp = 1; $('skilt').classList.remove('borte'); }
    }
    sc.natt = natt; if (hjem.steg(naa, rolig.matches)) mer = true;
    if (v.e) { const E = etasje(etg(v.e)); treff = sc.tegn(E, { rom: v.r, valgt: v.p, av: av(), utkast }); felt = []; }
    else { felt = sc.fasade(F, rom => hjem.lyser(rom) && (kjentLys.has(rom) ? '#ffd27a' : '#f3b765')); treff = []; }
    if (bilde) { const t = Math.min(1, (naa - bilde.t0) / 420), c = sc.c, i = bilde.inn; if (t < 1) { mer = true; c.setTransform(sc.D, 0, 0, sc.D, 0, 0); c.globalAlpha = (1 - t) ** 1.4; if (typeof i === 'object') { const k = 1 + (i.k - 1) * t * t; c.translate(i.x * (1 - k), i.y * (1 - k)); c.scale(k, k); } else if (i === 'ut') { c.translate(W / 2 * t * .4, HT / 2 * t * .4); c.scale(1 - t * .4, 1 - t * .4); } else c.translate(0, i * t * 180); c.drawImage(bilde.l, 0, 0, W, HT); c.globalAlpha = 1; } else bilde = null; }
    settSkilt(); if (mer) be();
}

/* ---------- Skiltene: dører, romnavn og etasjer ---------- */
let skilt = [];
const pil = d => h('svg', { viewBox: '0 0 14 14', style: `transform:rotate(${d}deg)` }, h('path', { d: 'M2 7H12M7.5 2.5L12 7L7.5 11.5' }));
function lagSkilt() {
    skilt = []; const legg = (el, f) => { skilt.push({ el, f }); return el; }, E = v.e && etasje(etg(v.e));
    if (!v.e) for (const e of inne) legg(h('button', { class: 'etg', text: e.kort, onclick: () => velg({ e: e.navn, s: null }) }), () => { const q = felt.find(x => x.e === e.navn); return q && [pc ? Math.min(W - 480, q.x1 + 84) : W - 56, (q.y0 + q.y1) / 2]; });
    else if (!v.r) for (const r of etg(v.e).rom) { const m = E.navn.get(r.id); const el = legg(h('button', { class: 'rom', 'aria-label': r.navn, onclick: () => velg({ r: r.id, p: null }) }, h('span', { text: r.navn.replace(/-/g, '\u2011') })), () => sc.pr(m[0], m[1], 0)), s = skilt[skilt.length - 1]; s.rom = hjorner(r.plan); s.el = el; }
    else if (!legger) for (const d of E.dorer.filter(d => d.fra === v.r)) {
        const til = d.til && S.rom[d.til], ut = !til && etg('Ute'); if (!til && !ut) continue; const vinkel = Math.atan2(-d.n[1], -d.n[0]) * 180 / Math.PI;
        legg(h('button', { class: 'dor', 'aria-label': 'Gå til ' + (til ? til.navn : 'ute'), onclick: () => (til ? velg({ r: d.til, p: null }, { dor: d.m }) : velg({ e: 'Ute', r: null, p: null })) }, h('b', {}, til ? til.navn : 'Ut', pil(vinkel))), () => { const q = sc.pr(d.m[0], d.m[1], E.H * .52); return [klem(q[0], flate.cx - flate.b / 2 + 50, flate.cx + flate.b / 2 - 50), klem(q[1], flate.cy - flate.d / 2 + 16, flate.cy + flate.d / 2 - 16)]; });
    }
    if (v.r && !legger) for (const u of E.trapper.filter(u => u.rom === v.r)) { const i = inne.findIndex(e => e.navn === v.e), z = etasjeGulv(v.e), opp = Math.abs(u.fra[2] - z) < Math.abs(u.til[2] - z) ? Math.max(u.fra[2], u.til[2]) > z + 1 : Math.max(u.fra[2], u.til[2]) > z + 1, m = inne[i + (opp ? 1 : -1)]; if (m) legg(h('button', { class: 'dor', onclick: () => velg({ e: m.navn, r: null, p: null }) }, h('b', {}, m.kort, pil(opp ? -90 : 90))), () => sc.pr((u.fra[0] + u.til[0]) / 2, (u.fra[1] + u.til[1]) / 2, .4)); }
    if (legger && v.r) legg(h('div', { class: 'maal' }), () => { const q = utkast && treff.utkast; return q && [klem(q[0], flate.cx - flate.b / 2 + 100, flate.cx + flate.b / 2 - 100), Math.max(q[1] - 46, 60)]; }).id = 'maal';
    $('skilt').replaceChildren(...skilt.map(x => x.el)); for (const s of skilt) { s.b = s.el.offsetWidth; s.h = s.el.offsetHeight; if (s.rom) { const x = s.el.firstChild; s.b = x.offsetWidth; s.el.className = 'rom to'; s.b2 = x.offsetWidth; s.h2 = x.offsetHeight; s.el.className = 'rom'; } }
    skilt.sort((a, b) => (a.rom ? areal({ hjorner: a.rom }) : 0) - (b.rom ? areal({ hjorner: b.rom }) : 0));
}
const etasjeGulv = navn => (((S.meta.bygg || {}).etasjer || []).find(e => e.navn === navn) || {}).gulv || 0;
function settSkilt() {
    const lagt = [];
    // Får et navn ikke plass, slipper det til først i neste forsøk. Rekkefølgen huskes, så det prøves bare når noe har flyttet seg.
    const navn = skilt.filter(s => s.rom); for (let i = 0; i < 10; i++) { lagt.length = 0; const uten = navn.filter(s => (s.valg = finnPlass(s, lagt))[0] === 'rom prikk'); if (!uten.length || i === 9) break; navn.sort((a, b) => uten.includes(b) - uten.includes(a)); }
    for (const s of navn) { const [kl, x, y] = s.valg; if (s.el.className !== kl) s.el.className = kl; s.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-50%)`; }
    if (navn.length) skilt = [...navn, ...skilt.filter(s => !s.rom)];
    for (const s of skilt) {
        if (s.rom) continue;
        const q = s.f(); s.el.style.visibility = q ? '' : 'hidden'; if (!q) continue; if (s.el.id === 'maal') { s.el.textContent = maalTekst(); s.b = s.el.offsetWidth; }
        if (s.el.className === 'dor') for (let i = 0; i < 8; i++) { const o = lagt.find(o => Math.abs(o[0] - q[0]) < (o[2] + s.b) / 2 && Math.abs(o[1] - q[1]) < 31); if (!o) break; q[1] = o[1] + (q[1] >= o[1] ? 32 : -32); }
        if (s.el.className === 'dor') q[0] = klem(q[0], flate.cx - flate.b / 2 + s.b / 2 + 4, flate.cx + flate.b / 2 - s.b / 2 - 4);
        lagt.push([q[0], q[1], s.b]); s.el.style.transform = `translate(${Math.round(q[0] - s.b / 2)}px,${Math.round(q[1] - s.h / 2)}px)`;
    }
}

const STEDER = [0, 1, -1].flatMap(l => [0, -.2, .2, -.36, .36].map(k => [k, l]));
/** Romnavnet skal stå inne i rommet sitt: på én linje, så på to, ellers bare som en prikk man kan trykke på */
function finnPlass(s, lagt) {
    const m = s.f(), p = s.rom.map(([x, y]) => sc.pr(x, y, 0)), xs = p.map(a => a[0]), ys = p.map(a => a[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), fri = (x, y, b, d) => x - b / 2 > 2 && x + b / 2 < W - 2 && !lagt.some(o => Math.abs(o[0] - x) < (o[2] + b) / 2 + 2 && Math.abs(o[1] - y) < (o[3] + d) / 2 + 2);
    let valg = null; for (const [kl, b, d, slakk] of [['rom', s.b, 26, 4], ['rom to', s.b2, s.h2, 6], ['rom', s.b, 26, 26], ['rom to', s.b2, s.h2, 22]]) { if (b > x1 - x0 + slakk) continue; for (const [k, l] of STEDER) { const u = Math.max(0, b - (x1 - x0)) / 2 + 3, y = klem(m[1] + (y1 - y0) * k, y0 + d / 2 - 4, Math.max(y0 + d / 2 - 4, y1 - d / 2 + 4)), x = klem(m[0] + l * 14, x0 + b / 2 - u, Math.max(x0 + b / 2 - u, x1 - b / 2 + u)); if (fri(x, y, b, d)) { valg = [kl, x, y, b, d]; break; } } if (valg) break; }
    if (!valg) valg = ['rom prikk', m[0], m[1], 14, 14]; lagt.push(valg.slice(1)); return valg;
}

/* ---------- Teksten øverst og panelet nederst ---------- */
const IK = { forslag: 'M4 4h8v8H4zM16 4h6v8h-6zM4 16h8v6H4zM16 16h6v6h-6z', hus: 'M3 13L13 4L23 13M6 11V22H20V11M11 22V15H15V22', sikring: 'M7 3H19V23H7zM10.500 7H15.500V14H10.500zM11 19H15', ny: 'M13 4V22M4 13H22' };
const ik = n => h('svg', { viewBox: '0 0 26 26' }, h('path', { d: IK[n] }));
const kursTekst = p => (S.kurser[p.kursId] ? `Kurs ${nr(S.kurser[p.kursId])} ${kursNavn(S.kurser[p.kursId])}${p.bekreftet === false ? ', ikke bekreftet' : ''}` : 'Kurs ukjent');
const storForst = s => s.charAt(0).toUpperCase() + s.slice(1);
function vis() {
    pc = innerWidth >= 900; const e = v.e && etg(v.e), r = v.r && S.rom[v.r], k = v.k && S.kurser[v.k], sikr = v.s === 'alle' && !v.k;
    const tittel = r ? r.navn : k ? `Kurs ${nr(k)} ${kursNavn(k)}` : sikr ? 'Sikringene' : e ? e.kort : husNavn();
    $('tittel').textContent = tittel; $('topp').classList.toggle('lang', tittel.length > 13); $('topp').classList.toggle('lengst', tittel.length > 30);
    $('under').textContent = sagt || (legger && !v.r ? 'Trykk på rommet det skal inn i.' : r ? (v.k ? `Kurs ${nr(k)} er av i tegningen.` : [nb(areal(r.plan)) + ' m²', e.navn === 'Ute' ? '' : nb2(takhoyde({ ...r })) + ' m under taket'].filter(Boolean).join(', ')) : k ? `${sikring(k)}, ${jord(k)}, ${k.status || 'ukjent status'}` : sikr ? 'Trykk på en, og se hva som blir mørkt.' : e ? `${e.rom.length} rom, ${nb(e.rom.reduce((a, x) => a + areal(x.plan), 0))} m².${e.navn === 'Ute' ? '' : ' Møblene er gjettet.'}` : hus.melding || (hus.demo ? 'Et oppdiktet hus. Trykk på en etasje for å gå inn.' : 'Trykk på en etasje for å gå inn.'));
    if (sagt === 'Lagt inn.') $('under').append(' ', h('button', { style: 'pointer-events:auto;text-decoration:underline;text-underline-offset:3px;font-weight:700', text: 'Angre', onclick: () => { angreSiste(); velg({ p: null, sagt: 'Tatt bort igjen.' }, { erstatt: true }); } }));
    $('etasjer').hidden = !v.e || sikr || !!(k && !r); $('etasjer').replaceChildren(...F.map(x => h('button', { 'aria-current': x.navn === v.e ? 'true' : null, text: x.kort, onclick: () => velg({ e: x.navn, r: null, p: null }) })));
    $('tid').querySelector('span').textContent = kvelden || av() ? 'Kveld' : 'Dag'; $('tid').hidden = !!av() || (!pc && tittel.length > 13);
    const hj = v.e || sikr ? null : 'true';
    $('bunn').replaceChildren(h('button', { 'aria-current': hj, onclick: () => { legger = false; velg({ e: null, r: null, k: null, p: null, s: null }); } }, ik('hus'), 'Huset'), h('button', { 'aria-current': sikr || (k && !r) ? 'true' : null, onclick: () => { legger = false; velg({ s: 'alle', k: null, r: null, p: null, e: v.e || (inne[inne.length > 1 ? 1 : 0] || {}).navn }); } }, ik('sikring'), 'Sikringer'), h('a', { href: '../' }, ik('forslag'), 'Forslag'), h('button', { class: 'ny', onclick: () => { legger = !legger; utkast = null; type = null; velg({ s: null, k: null, p: null, e: v.e || (inne[inne.length > 1 ? 1 : 0] || {}).navn }, { erstatt: true }); } }, ik('ny'), legger ? 'Avbryt' : 'Nytt'));
    $('panel').replaceChildren(...(legger ? (v.r ? (utkast ? [kursArk()] : [skuff()]) : []) : sikr ? [sikringer()] : k && !r ? [bryter(k)] : apen && S.saker[apen] ? [sakArk(S.saker[apen]), pc ? kort(e, r) : ''] : [kort(e, r)]));
    lagSkilt(); const valgt = $('panel').querySelector('.valgt'); if (valgt && !pc) { const l = valgt.parentElement; rullet = performance.now(); l.scrollLeft = valgt.offsetLeft - (l.clientWidth - valgt.offsetWidth) / 2; }
}
let rullet = 0;
/* Når en lampe eller varmen endres, blir man stående der man var */
function oppdater() { const f = document.querySelector('.kort'), x = f ? f.scrollLeft : 0, n = document.activeElement?.dataset?.n; vis(); const k = document.querySelector('.kort'); if (k) { rullet = performance.now(); k.scrollLeft = x; if (n) k.querySelector(`[data-n="${CSS.escape(n)}"]`)?.focus({ preventScroll: true }); } be(); }
function sakArk(s) {
    const del = (n, t) => (t ? [h('h3', { text: n }), h('p', { class: 'lang', text: t })] : '');
    return h('div', { class: 'ark sakark' }, h('div', { class: 'hode' }, h('h2', { text: s.tittel }), h('button', { onclick: () => { apen = null; vis(); gaa(); }, text: 'Lukk' })), h('p', { text: [s.alvor, s.status, (S.rom[s.romId] || {}).navn].filter(Boolean).map((x, i) => (i ? x.toLowerCase() : storForst(x))).join(', ') }), del('Neste steg', s.nesteSteg), del('Hva som er sett', s.symptom));
}
function kort(e, r) {
    const l = [], sak = s => l.push(h('button', { class: 'sak', onclick: () => r || !s.romId || !etgMed(s.romId) ? (apen = s.id, vis(), gaa()) : s.romId && etgMed(s.romId) && velg({ e: etgMed(s.romId).navn, r: s.romId, p: null }) }, h('h2', { text: s.tittel }), h('p', { text: r ? s.nesteSteg || s.symptom || '' : (S.rom[s.romId] || {}).navn || s.system || '' })));
    const opp = o => l.push(h('button', { class: 'gult', onclick: () => o.romId && etgMed(o.romId) && velg({ e: etgMed(o.romId).navn, r: o.romId, p: null }) }, h('h2', { text: o.tittel || o.navn }), h('p', { text: storForst(fristTekst(o)) + (!r && S.rom[o.romId] ? ', ' + S.rom[o.romId].navn.toLowerCase() : '') })));
    const her = x => (r ? x.romId === v.r : e ? e.rom.some(q => q.id === x.romId) : true); sakerI().filter(her).forEach(sak); oppgaver().filter(o => (o.niva === 'forfalt' || o.niva === 'snart') && her(o)).slice(0, 6).forEach(opp);
    if (!r) { const x = hjem.husKort(e && new Set(e.rom.map(q => q.id)), paa => { if (paa && !kvelden) { kvelden = true; hjem.settKveld(true); vis(); gaa(); } else oppdater(); }); if (x) l.unshift(x); }
    if (r) {
        const x = hjem.varmeKort(v.r); if (x) l.push(x);
        for (const p of punkterI(v.r)) l.push(h('div', { class: p.id === v.p ? 'valgt' : null, 'data-p': p.id, role: 'button', tabindex: 0, onclick: () => velg({ p: p.id }, { erstatt: true }) }, h('h2', { text: p.navn || p.type }), h('p', { text: [p.navn && p.navn !== p.type ? p.type : '', sted(p) ? (p.type === 'Lys' ? '' : hoyde(p) != null && p.pos.z != null ? nb2(hoyde(p)) + ' m over gulvet' : '') : 'Plasseringen er ikke satt'].filter(Boolean).join(', ') }), p.type === 'Lys' && !av() && hjem.kanTennes(p.id) ? hjem.lampeKnapp(p.id, () => (v.p === p.id ? oppdater() : velg({ p: p.id }, { erstatt: true }))) : '', S.kurser[p.kursId] ? h('button', { class: 'knapp' + (v.k === p.kursId && av() ? ' av' : ''), onclick: ev => { ev.stopPropagation(); velg(v.k === p.kursId && av() ? { k: null, s: null, p: p.id } : { k: p.kursId, s: null, p: p.id }, { erstatt: true }); } }, h('i'), kursTekst(p)) : h('p', { class: 'knapp', text: 'Kurs ukjent' })));
        if (!l.length) l.push(h('div', {}, h('h2', { text: 'Ingenting er lagt inn her' }), h('button', { class: 'knapp', text: 'Legg inn det første', onclick: () => { legger = true; vis(); gaa(); } })));
    } else if (e) { if (e.uten.length) l.push(h('div', {}, h('h2', { text: 'Uten plass på tegningen' }), h('p', { text: e.uten.map(x => x.navn).join(', ') }))); if (!l.length) l.push(h('div', {}, h('h2', { text: 'Alt er i orden her' }), h('p', { text: e.navn === 'Ute' ? 'Trykk på et sted for å gå nærmere.' : 'Trykk på et rom for å gå inn.' }))); }
    else if (!l.length) l.push(h('div', {}, h('h2', { text: 'Alt er i orden' }), h('p', { text: 'Ingen åpne saker, og ingenting å gjøre nå.' })));
    const el = h('div', { class: 'kort' }, l); let t = 0;
    if (r) el.addEventListener('scroll', () => { clearTimeout(t); if (pc || performance.now() - rullet < 400) return; t = setTimeout(() => { const m = el.scrollLeft + el.clientWidth / 2, n = [...el.children].sort((a, b) => Math.abs(a.offsetLeft + a.offsetWidth / 2 - m) - Math.abs(b.offsetLeft + b.offsetWidth / 2 - m))[0], p = n && n.dataset.p || null; if (p === v.p) return; v.p = p; skriv(true); for (const x of el.children) x.classList.toggle('valgt', !!p && x === n); gaa(); }, 130); }, { passive: true });
    return el;
}
function sikringer() {
    const l = []; let skap = null; for (const k of kurser()) { if (k.skapId !== skap) { skap = k.skapId; l.push(h('h3', { text: (S.skap[skap] || {}).navn || 'Uten skap' })); } l.push(h('button', { class: [last(k.id).niva === 'over' ? 'over' : '', k.status === 'planlagt' ? 'planlagt' : ''].join(' '), 'aria-label': `Kurs ${nr(k)} ${kursNavn(k)}`, title: kursNavn(k), onclick: () => velg({ k: k.id, s: null, r: null, p: null, e: etgForKurs(k.id) }) }, h('i'), nr(k) || '–')); }
    return h('div', { class: 'ark' }, h('div', { class: 'sikringer', style: 'margin-top:0' }, l));
}
function bryter(k) {
    const l = last(v.k), paa = !av(), etter = new Map(); for (const p of l.punkter) { if (!etter.has(p.romId)) etter.set(p.romId, []); etter.get(p.romId).push(p.navn || p.type); }
    return h('div', { class: 'ark lav' }, h('div', { class: 'bryter' + (paa ? '' : ' av') }, h('button', { 'aria-label': paa ? 'Slå av i tegningen' : 'Slå på i tegningen', onclick: () => velg({ s: paa ? null : 'pa' }, { erstatt: true }) }, h('i')),
        h('div', {}, h('h2', { text: paa ? 'På' : 'Av' }), l.w && k.ampere ? h('div', { class: 'maaler' }, h('b', { class: l.niva === 'over' ? 'over' : '', style: `width:${Math.min(100, l.del * 100)}%` })) : '', h('p', { text: l.w && k.ampere ? `Alt på samtidig gir ${nb(l.a)} av ${k.ampere} A` : 'Forbruket er ikke lagt inn' }), kabelTynn(k) ? h('p', { text: 'Kabelen er for tynn for sikringen' }) : '')),
        h('div', { class: 'romliste' }, [...etter].map(([id, n]) => h('button', { onclick: () => etgMed(id) && velg({ e: etgMed(id).navn, r: id, p: null }) }, h('b', { text: ((S.rom[id] || {}).navn || 'Uten rom') + ' ' }), n.join(', ')))), l.n ? '' : h('p', { style: 'margin-top:10px', text: 'Ingen punkter er knyttet til denne kursen.' }));
}

/* ---------- Nytt punkt: dra tingen fra skuffen og sett den på veggen ---------- */
const TING = [['Stikkontakt', 'Stikk'], ['Lys', 'Lys'], ['Bryter', 'Bryter'], ['Apparat', 'Apparat'], ['Varme', 'Ovn']];
function skuff() {
    return h('div', { class: 'skuff' }, h('p', { text: type ? `Trykk der ${type === 'Lys' ? 'lyset' : type === 'Bryter' ? 'bryteren' : type === 'Apparat' ? 'apparatet' : type === 'Varme' ? 'ovnen' : 'stikkontakten'} sitter.` : 'Dra en ting inn i rommet.' }), h('div', { class: 'ting' }, TING.map(([t, n]) => { const l = h('canvas'); ikon(l, t); const b = h('button', { 'aria-pressed': type === t ? 'true' : 'false' }, l, n); b.addEventListener('pointerdown', ev => dra(ev, t, b)); b.addEventListener('click', ev => { if (ev.detail === 0) { type = t; vis(); } }); return b; })));
}
function settUtkast(X, Y, t) {
    const E = etasje(etg(v.e)), r = E.e.rom.find(x => x.id === v.r); let q;
    if (t === 'Lys' && !E.ute) { const f = sc.fot(X, Y, E.H - .5); if (!inni(r.plan, f[0], f[1])) { const w = vegg(r.plan, f[0], f[1]); f[0] = w.x; f[1] = w.y; } q = { x: f[0], y: f[1], tak: true }; }
    else { q = sc.peker(X, Y, r, E.H || 2.4); if (['Stikkontakt', 'Bryter'].includes(t) && q.gulv && !E.ute) { const w = vegg(r.plan, q.x, q.y); if (w.d < .55) q = { x: w.x, y: w.y, z: .05, vegg: true }; } if ((t === 'Apparat' || t === 'Varme') && q.vegg) q.z = t === 'Varme' ? .3 : q.z; }
    utkast = { type: t, romId: v.r, ...q }; be();
}
const maalTekst = () => { if (!utkast) return ''; const w = vegg(S.rom[v.r].plan, utkast.x, utkast.y); return utkast.tak ? 'I taket' : utkast.vegg ? `${nb2(utkast.z)} m over gulvet, ${nb2(w.hjorne)} fra hjørnet` : `På gulvet, ${nb2(w.d)} m fra veggen`; };
function dra(ev, t, knapp) {
    if (ev.button) return; ev.preventDefault(); const loft = ev.pointerType === 'mouse' ? 0 : 56, x0 = ev.clientX, y0 = ev.clientY; let ute = false; knapp.setPointerCapture(ev.pointerId);
    const inn = e => { const X = e.clientX, Y = e.clientY - loft; return pc ? X < W - 400 && X > 96 : Y < $('panel').getBoundingClientRect().top - 4; };
    const flytt = e => { if (!ute && Math.hypot(e.clientX - x0, e.clientY - y0) < 8) return; ute = true; if (inn(e)) settUtkast(e.clientX, e.clientY - loft, t); else { utkast = null; be(); } };
    const slipp = e => { knapp.removeEventListener('pointermove', flytt); knapp.removeEventListener('pointerup', slipp); knapp.removeEventListener('pointercancel', slipp); if (!ute) { type = t; vis(); be(); } else if (utkast) { type = t; vis(); gaa(); } };
    knapp.addEventListener('pointermove', flytt); knapp.addEventListener('pointerup', slipp); knapp.addEventListener('pointercancel', slipp);
}
function kursArk() {
    const n = {}, e = etg(v.e); for (const r of e.rom) for (const p of punkterI(r.id)) if (S.kurser[p.kursId]) n[p.kursId] = (n[p.kursId] || 0) + (r.id === v.r ? 100 : 1) + (p.type === utkast.type ? .5 : 0);
    const forst = Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 3), resten = kurser().map(k => k.id).filter(id => !forst.includes(id)), navn = h('input', { type: 'text', placeholder: 'Navn, hvis det trengs', 'aria-label': 'Navn', autocomplete: 'off', maxlength: 60, enterkeyhint: 'done', onkeydown: ev => ev.key === 'Enter' && ev.target.blur() });
    const ferdig = kursId => { const u = utkast, id = leggInn({ navn: navn.value.trim(), romId: v.r, type: u.type, kursId, pos: posI(S.rom[v.r].plan, u.x, u.y, u.tak ? null : u.z) }); legger = false; utkast = type = null; alle = false; velg({ p: id, sagt: 'Lagt inn.' }, { erstatt: true }); };
    const knapp = id => h('button', { text: `${nr(S.kurser[id])} ${kursNavn(S.kurser[id])}`, onclick: () => ferdig(id) });
    return h('div', { class: 'ark' }, navn, h('p', { style: 'margin-top:12px;font-weight:600', text: 'Hvilken kurs?' }), h('div', { class: 'kursvalg', style: 'margin-top:6px' }, forst.map(knapp), alle ? resten.map(knapp) : ''), h('div', { class: 'rekke' }, alle || !resten.length ? '' : h('button', { text: 'Alle kursene', onclick: () => { alle = true; vis(); gaa(); } }), h('button', { text: 'Vet ikke', onclick: () => ferdig('') }), h('button', { text: 'Avbryt', onclick: () => { utkast = null; vis(); gaa(); } })), h('p', { class: 'liten', style: 'margin-top:8px', text: LAGRES_IKKE }));
}
vedEndring(() => { tomLager(); });

/* ---------- Fingeren i scenen ---------- */
let tak = null;
lerret.addEventListener('pointerdown', ev => {
    if (tak || tur && tur.tid > 700) return; lerret.setPointerCapture(ev.pointerId); const q = utkast && treff.utkast, paa = q && Math.hypot(q[0] - ev.clientX, q[1] - ev.clientY) < 44; tak = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, k: { ...sc.kam }, paa, dx: paa ? q[0] - ev.clientX : 0, dy: paa ? q[1] - ev.clientY : 0 };
});
lerret.addEventListener('pointermove', ev => {
    if (!tak || ev.pointerId !== tak.id) return; const dx = ev.clientX - tak.x, dy = ev.clientY - tak.y; if (!tak.i && Math.hypot(dx, dy) < 7) return; tak.i = true;
    if (tak.paa) return settUtkast(ev.clientX + tak.dx, ev.clientY + tak.dy, utkast.type);
    if (!v.e) return; tur = null; $('skilt').classList.remove('borte'); const f = v.r ? 1 : .35, r = v.r ? ramme([S.rom[v.r]]) : etasje(etg(v.e)).ramme, m = v.r ? 0 : 1; sc.kam.x = klem(tak.k.x - dx / tak.k.s * f, r.x + r.b * .12 + m, r.x + r.b * .88 - m); sc.kam.y = klem(tak.k.y - dy / tak.k.s * f, r.y + r.d * .12 + m, r.y + r.d * .88 - m); be();
});
const slutt = ev => {
    if (!tak || ev.pointerId !== tak.id) return; const t = tak; tak = null; if (t.i || ev.type === 'pointercancel') { if (t.i && t.paa) vis(); else if (t.i && v.e && !v.r) gaa(); return; }
    const X = ev.clientX, Y = ev.clientY; if (!v.e) { const f = felt.find(f => X > f.x0 - 20 && X < f.x1 + 20 && Y > f.y0 && Y < f.y1); if (f) velg({ e: f.e }); return; }
    if (!v.r) { const E = etasje(etg(v.e)), [x, y] = sc.fot(X, Y, E.H * .4), r = romVed(E.e, x, y); if (r) velg({ r: r.id, p: null }); return; }
    if (legger) { if (type) { settUtkast(X, Y, type); vis(); gaa(); } return; }
    const n = treff.map(q => ({ ...q, d: Math.hypot(q.x - X, q.y - Y) })).sort((a, b) => a.d - b.d)[0]; if (n && n.d < 34 && S.punkter[n.id].type === 'Lys' && !av() && hjem.kanTennes(n.id)) hjem.veksle(n.id); if (n && n.d < 34) return velg({ p: n.id }, { erstatt: true });
    const E = etasje(etg(v.e)), d = E.dorer.filter(d => d.fra === v.r && d.til).map(d => ({ d, a: Math.hypot(...sc.pr(d.m[0], d.m[1], 1).map((c, i) => c - [X, Y][i])) })).sort((a, b) => a.a - b.a)[0]; if (d && d.a < 46) return velg({ r: d.d.til, p: null }, { dor: d.d.m });
    if (v.p) velg({ p: null }, { erstatt: true });
};
lerret.addEventListener('pointerup', slutt); lerret.addEventListener('pointercancel', slutt);
lerret.addEventListener('pointermove', ev => { if (tak || ev.pointerType !== 'mouse') return; const n = v.r && treff.some(q => Math.hypot(q.x - ev.clientX, q.y - ev.clientY) < 24); lerret.style.cursor = n || !v.r ? 'pointer' : 'grab'; });
$('tid').addEventListener('click', ev => { ev.preventDefault(); kvelden = !kvelden; hjem.settKveld(kvelden); vis(); tur = null; gaa(); });
addEventListener('keydown', ev => { if (ev.target.tagName === 'INPUT') return; if (ev.key === 'Escape') { if (apen) { apen = null; vis(); gaa(); } else if (legger) { legger = false; utkast = null; vis(); gaa(); } else if (v.p) velg({ p: null }, { erstatt: true }); else if (v.r) velg({ r: null, k: null, s: null }); else if (v.e) velg({ e: null, k: null, s: null }); } });
let bred = innerWidth; addEventListener('resize', () => { if (innerWidth === bred && innerWidth < 900 && document.activeElement?.tagName === 'INPUT') return; bred = innerWidth; vis(); gaa(null); });

hjem.start(oppdater); les(); await Promise.race([document.fonts.load('700 20px Gabarito'), new Promise(r => setTimeout(r, 1500))]); vis(); sc.kam = maal(); flate = plass(); gaa(null);
