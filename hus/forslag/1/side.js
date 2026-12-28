// Trådene er kursene. De går fra sikringene og ut til hvert punkt, og det er med sikringene man finner fram.
import { S, hus, hentHuset, LAGRES_IKKE, TYPER, EL, etasjerMedPlan, etasjer, liste, kurser, last, nr, kursNavn, sikring, jord, kabelTynn, rom, punkterI, sakerI, oppgaver, fristTekst, hjorner, areal, inni, midten, vegg, sted, posI, ramme, apningerI, takhoyde, hoyde, HOYDE, husNavn, kortEtasje, nb, nb2, leggInn, endrePunkt, vedEndring, kanAngre, angreSiste, h } from '../felles.js';

const $ = id => document.getElementById(id), rot = document.documentElement;
const klem = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), bland = (a, b, t) => a + (b - a) * t, jamn = x => x * x * (3 - 2 * x);
const rolig = matchMedia('(prefers-reduced-motion: reduce)');
await hentHuset();
await document.fonts.ready;

const N = 512, M = 44, DRA = 14; // de siste trådene er den man drar i
const lerret = $('felt'), T = Tegner(lerret, N, M);
const scene = $('scene'), svg = h('svg', { 'aria-hidden': 'true' }), skap = $('skap'), om = $('om'), ark = $('ark');
scene.append(svg);

/* ---------- Hva som er valgt. Ligger i adressen, så tilbakeknappen virker. ---------- */
let v = { e: null, r: null, k: null, p: null }, nyModus = false, utkast = null, sagt = '';
const lesAdresse = () => {
    const a = new URLSearchParams(location.hash.slice(1)), g = n => a.get(n) || null;
    v = { e: g('e'), r: S.rom[g('r')] ? g('r') : null, k: S.kurser[g('k')] ? g('k') : null, p: S.punkter[g('p')] ? g('p') : null };
    if (v.r) v.e = S.rom[v.r].etasje;
    if (v.e && !F.some(f => f.navn === v.e)) v.e = v.r = null;
};
const velg = (nytt, erstatt) => {
    sagt = nytt.sagt || ''; delete nytt.sagt;
    const n = { ...v, ...nytt };
    if (Object.keys(n).every(k => n[k] === v[k])) { vis(); return; }
    const a = new URLSearchParams(); for (const k in n) if (n[k]) a.set(k, n[k]);
    history[erstatt ? 'replaceState' : 'pushState'](null, '', '#' + a);
    v = n; vis();
};
addEventListener('popstate', () => { sagt = ''; lesAdresse(); vis(); });
addEventListener('hashchange', () => { lesAdresse(); vis(); });

/* ---------- Etasjene ---------- */
let F = [], K = [], W, H, sc, pc;
const lagEtasjer = () => {
    const l = etasjerMedPlan(); // ute ligger nederst, under huset
    F = [...l.filter(f => f.navn === 'Ute'), ...l.filter(f => f.navn !== 'Ute')].map(f => ({ ...f, m: [1, 0, 0, 1, 0, 0], a: 0 }));
    svg.replaceChildren(); scene.querySelectorAll('.navn').forEach(x => x.remove());
    for (const f of F) {
        f.g = h('g');
        f.flate = f.rom.map(r => { r.midt = midten(r.plan); const p = h('polygon', { points: hjorner(r.plan).map(q => q.join()).join(' '), class: 'rom' + (r.plan.malt ? '' : ' antatt') + (f.navn === 'Ute' ? ' ute' : '') }); return p; });
        if (f.navn === 'Ute' && l.length > 1) f.g.append(...l.find(x => x.navn !== 'Ute').rom.map(r => h('polygon', { points: hjorner(r.plan).map(q => q.join()).join(' '), class: 'skygge' }))); // der huset står
        f.g.append(...f.flate);
        for (const a of apningerI(f.navn)) {
            const l = Math.hypot(a.x2 - a.x1, a.y2 - a.y1) || 1, ux = (a.x2 - a.x1) / l, uy = (a.y2 - a.y1) / l, nx = -uy * .1, ny = ux * .1;
            f.g.append(h('path', { class: 'hull', d: `M${a.x1} ${a.y1}L${a.x2} ${a.y2}` }));
            if (a.type === 'vindu') f.g.append(h('path', { class: 'glass', d: `M${a.x1 + nx} ${a.y1 + ny}L${a.x2 + nx} ${a.y2 + ny}M${a.x1 - nx} ${a.y1 - ny}L${a.x2 - nx} ${a.y2 - ny}` }));
        }
        if (f.navn === 'Ute') for (const u of liste('uteplasser')) if (Array.isArray(u.hjorner) && u.hjorner.length > 2) f.g.append(h('polygon', { points: u.hjorner.map(q => q.join()).join(' '), class: 'rom ute' }));
        svg.append(f.g);
        for (const r of f.rom) scene.append(r.el = h('button', { type: 'button', class: 'navn borte', onclick: () => velg({ e: f.navn, r: v.r === r.id ? null : r.id, p: null }) }, r.navn || 'Rom uten navn'));
        scene.append(f.el = h('button', { type: 'button', class: 'navn etg borte', onclick: () => velg({ e: f.navn, r: null, p: null }) }, f.kort));
    }
    knoper = h('g'); svg.append(knoper);
    $('etasjer').replaceChildren(...[[null, 'Hele huset'], ...[...F].reverse().map(f => [f.navn, f.kort])].map(([e, t]) => h('button', { type: 'button', 'data-t': t, onclick: () => velg({ e, r: null, p: null }) }, t)));
};
let knoper;
const paa = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const av = (m, x, y) => { const d = m[0] * m[3] - m[1] * m[2] || 1, a = x - m[4], b = y - m[5]; return [(m[3] * a - m[2] * b) / d, (m[0] * b - m[1] * a) / d]; };
const sentrert = (q, s, x, y) => [s, 0, 0, s, x - (q.x + q.b / 2) * s, y - (q.y + q.d / 2) * s];

const uteplasser = () => liste('uteplasser').filter(u => Array.isArray(u.hjorner) && u.hjorner.length > 2).map(u => ({ plan: { hjorner: u.hjorner } }));
/** Hvor hver etasje skal ligge nå */
const maalFor = () => {
    const n = F.length, valgt = F.findIndex(f => f.navn === v.e), w = sc.b, d = sc.h;
    if (valgt < 0) { // hele huset, etasje over etasje, sett på skrå
        const R = ramme([...F.flatMap(f => f.rom), ...(F[0]?.navn === 'Ute' ? uteplasser() : [])]), ax = [.9, .24], ay = [-.5, .46], luft = pc ? 60 : 14, topp = pc ? 24 : 26;
        const bredt = ax[0] * R.b - ay[0] * R.d, hoyt = ax[1] * R.b + ay[1] * R.d;
        const s = Math.min((w - luft * 2) / bredt, (d - topp - 16) / (hoyt * (1 + .74 * (n - 1))), 44), steg = n > 1 ? Math.min((d - topp - 16 - hoyt * s) / (n - 1), hoyt * s * 1.02) : 0;
        const fri = d - topp - 16 - hoyt * s - steg * (n - 1), x0 = (w - bredt * s) / 2 - ay[0] * R.d * s;
        return F.map((f, i) => ({ a: 1, m: [ax[0] * s, ax[1] * s, ay[0] * s, ay[1] * s, x0 - (ax[0] * R.x + ay[0] * R.y) * s, topp + fri / 2 + steg * (n - 1 - i) - (ax[1] * R.x + ay[1] * R.y) * s] }));
    }
    const r = v.r && F[valgt].rom.find(x => x.id === v.r), q = r ? ramme([r]) : ramme([...F[valgt].rom, ...(v.e === 'Ute' ? uteplasser() : [])]);
    const px = r ? (pc ? 90 : 46) : pc ? 40 : 20, py = r ? 44 : 24, s = Math.min((w - 2 * px) / q.b, (d - 2 * py) / q.d, r ? 150 : 90), m = sentrert(q, s, w / 2, pc ? d / 2 : Math.max(d * .44, q.d * s / 2 + py));
    return F.map((f, i) => (i === valgt ? { a: 1, m } : { a: 0, m: [m[0], m[1], m[2], m[3], m[4], m[5] + (valgt - i) * d * .5] }));
};

/* ---------- Sikringsskapet ---------- */
const lagSkap = () => {
    K = kurser(); skap.replaceChildren();
    let forrige = null;
    for (const k of K) {
        if (k.skapId !== forrige) { if (forrige !== null) skap.append(h('div', { class: 'skille' })); const s = S.skap[k.skapId]; skap.append(h('h2', { text: s ? s.navn || 'Skap' : 'Uten skap' })); forrige = k.skapId; }
        k.last = last(k.id);
        skap.append(k.el = h('button', { type: 'button', class: 'sikring' + (k.status === 'planlagt' ? ' planlagt' : '') + (k.last.niva === 'over' ? ' over' : ''), 'aria-label': `Kurs ${nr(k)}, ${kursNavn(k)}` }, h('i'), h('b', { text: nr(k) || '–' }), h('span', { text: kursNavn(k) }), h('em', { text: k.ampere ? sikring(k) : '' })));
        k.el.kurs = k;
        k.el.addEventListener('click', e => { if (!e.detail) trykkKurs(k.id); }); // tastatur; pekeren går egne veier under
    }
    skap.classList.toggle('tett', K.length > 13);
};
const trykkKurs = id => {
    if (v.p && S.punkter[v.p] && !S.punkter[v.p].kursId && EL.has(S.punkter[v.p].type)) { fest(v.p, id); return; }
    velg({ k: v.k === id ? null : id, p: null });
};
const fest = (p, k) => { endrePunkt(p, { kursId: k, bekreftet: false }); velg({ p, k, sagt: `Festet til kurs ${nr(S.kurser[k])}.` }); };

/* ---------- Trådene: hvert punkt får like mange ---------- */
let P = [], per = 4, tynn = 1, grupper = [];
const huskP = new Map();
/** Punkter uten plass på tegningen står i en ring midt i rommet, så hver tråd kan følges */
const spredt = (r, id) => {
    const l = punkterI(r.id).filter(p => !sted(p)), n = l.length, i = l.findIndex(p => p.id === id), q = ramme([r]), a = i / n * 2 * Math.PI - Math.PI / 2; if (n < 2) return r.midt;
    const R = Math.min(.18 + n * .09, .9); for (const k of [1, .7, .45, .2]) { const x = r.midt[0] + Math.cos(a) * Math.min(R, q.b * .32) * k, y = r.midt[1] + Math.sin(a) * Math.min(R, q.d * .32) * k; if (inni(r.plan, x, y)) return [x, y]; } return r.midt;
};
const lagTraader = () => {
    const alle = liste('punkter').filter(p => EL.has(p.type) || p.kursId).map(p => ({ ...p, f: F.find(f => f.rom.some(r => r.id === p.romId)) })).filter(p => p.f);
    const i = id => { const n = K.findIndex(k => k.id === id); return n < 0 ? 999 : n; };
    P = alle.map(p => { const s = sted(p), r = p.f.rom.find(r => r.id === p.romId); return { ...p, sted: s || spredt(r, p.id), uten: !s, kurs: K.find(k => k.id === p.kursId) }; }).sort((a, b) => i(a.kursId) - i(b.kursId) || F.indexOf(b.f) - F.indexOf(a.f) || a.sted[0] - b.sted[0]);
    per = Math.max(1, Math.min(12, Math.floor((N - DRA) / Math.max(1, P.length)))); P.length = Math.min(P.length, N - DRA); tynn = klem(Math.sqrt(45 / Math.max(1, P.length)), .55, 1); // mange punkter: lettere tråder
    grupper = []; knoper.replaceChildren(); scene.querySelectorAll('.merke').forEach(x => x.remove());
    P.forEach((p, n) => {
        const g = grupper[grupper.length - 1], id = p.kurs ? p.kursId : '';
        if (g && g.id === id) g.til = (n + 1) * per; else grupper.push({ id, kurs: p.kurs, fra: n * per, til: (n + 1) * per, p0: n, samlet: 0 });
        p.gruppe = grupper[grupper.length - 1]; p.synlig = huskP.get(p.id) || 0; p.hl = 0;
        p.knop = p.uten ? null : h('circle', { r: 4, class: 'knop' + (p.bekreftet ? '' : ' aapen') });
        if (p.knop) knoper.append(p.knop);
        scene.append(p.el = h('button', { type: 'button', class: 'merke borte', onclick: () => velgPunkt(p) }));
    });
    grupper.forEach(g => { g.p1 = g.til / per; });
    slor = grupper.map(g => [g.fra, g.til]);
};
let slor = [];
const velgPunkt = p => velg({ e: p.f.navn, r: p.romId, p: v.p === p.id ? null : p.id, k: p.kursId && S.kurser[p.kursId] ? p.kursId : null });

/* ---------- Tekstene ---------- */
const kursTekst = k => `kurs ${nr(k)} ${kursNavn(k)}`, lenke = (t, f, kl = 'rad') => h('button', { type: 'button', class: kl, onclick: f }, t);
const tittelen = () => (v.p ? S.punkter[v.p].navn || S.punkter[v.p].type : v.k && !(v.r && sistValgt === 'r') ? kursNavn(S.kurser[v.k]) : v.r ? S.rom[v.r].navn || 'Rom' : v.e ? kortEtasje(v.e) : husNavn());
let sistValgt = '';
const omTekst = () => {
    if (nyModus) return [h('p', {}, h('b', {}, 'Trykk der punktet sitter. '), v.k ? `Det fester seg i ${kursTekst(S.kurser[v.k])}.` : 'Velg en sikring først, eller fest det etterpå.')];
    if (v.p) {
        const p = S.punkter[v.p], k = S.kurser[p.kursId], z = hoyde(p);
        const l = [p.type, p.watt ? nb(p.watt) + ' W' : '', p.pos && z != null ? (typeof p.pos.z === 'number' ? '' : 'vanligvis ') + nb2(z) + ' m over gulvet' : p.pos ? '' : 'plassering ikke satt'].filter(Boolean).join(', ');
        return [h('p', { text: l + '.' }), k ? h('p', { text: `Går på ${kursTekst(k)}${p.bekreftet ? '.' : ', ikke bekreftet.'}` }) : EL.has(p.type) ? h('p', {}, h('b', {}, 'Løs ende. '), 'Dra den til en sikring, eller trykk på sikringen den går på.') : null, p.notat ? h('p', { class: 'svak', text: p.notat }) : null];
    }
    if (v.k && !(v.r && sistValgt === 'r')) {
        const k = S.kurser[v.k], l = last(v.k), her = v.e ? l.punkter.filter(p => (S.rom[p.romId] || {}).etasje === v.e).length : l.n;
        return [h('p', { text: [sikring(k), k.tverrsnitt ? nb(k.tverrsnitt) + ' mm²' : '', jord(k), k.status || 'antatt'].filter(Boolean).join(', ') + '.' }),
            l.w ? h('p', {}, l.niva === 'over' ? h('b', { text: 'For mye på én gang: ' }) : '', `${nb(l.w)} W samlet, ${nb(l.a)} av ${k.ampere} A.`) : h('p', { text: k.status === 'planlagt' ? 'Ikke montert ennå.' : l.n ? 'Ingen effekt er skrevet inn.' : 'Ingen punkter er koblet til.' }),
            v.e && her < l.n ? lenke(`${l.n - her} av ${l.n} punkter er i andre etasjer. Vis hele huset`, () => velg({ e: null, r: null })) : null,
            kabelTynn(k) ? h('p', { class: 'svak', text: 'Sikringen er stor for denne kabelen. Få det sjekket.' }) : null];
    }
    if (v.r) {
        const r = S.rom[v.r], ps = punkterI(v.r), uten = ps.filter(p => !sted(p)), s = sakerI(v.r), o = oppgaver().filter(x => x.romId === v.r && x.niva && x.niva !== 'senere');
        return [h('p', { text: `${r.plan ? nb(areal(r.plan)) + ' m²' + (r.plan.malt ? '' : ' omtrent') + ', ' : ''}${nb2(takhoyde(r))} m under taket. ${ps.length === 1 ? 'Ett punkt' : ps.length ? ps.length + ' punkter' : 'Ingen punkter ennå'}.` }),
            ...s.map(x => h('button', { type: 'button', class: 'sak', 'aria-expanded': 'false', onclick: ev => { const a = ev.currentTarget.classList.toggle('aapen'); ev.currentTarget.setAttribute('aria-expanded', String(a)); dispatchEvent(new Event('resize')); } }, h('b', { text: x.tittel + '. ' }), h('span', { text: x.nesteSteg || x.symptom || '' }))), ...o.map(x => h('p', { text: `${x.tittel}: ${fristTekst(x)}.` })),
            uten.length ? h('p', { class: 'svak' }, 'Uten plass på kartet: ', uten.map(p => String(p.navn || p.type).trim()).join(', ')) : null];
    }
    if (v.e) {
        const f = F.find(x => x.navn === v.e), ps = P.filter(p => p.f === f), l = ps.filter(p => !p.kurs && EL.has(p.type)).length, u = (etasjer().find(x => x.navn === v.e) || { uten: [] }).uten;
        return [h('p', { text: `${f.rom.length} rom og ${ps.length} punkter.` }), l ? h('p', { text: l === 1 ? 'Én løs ende: et punkt vi ikke vet kursen til.' : l + ' løse ender: punkter vi ikke vet kursen til.' }) : null, u.length ? h('p', { class: 'svak', text: 'Ikke målt opp: ' + u.map(r => r.navn).join(', ') + '.' }) : null];
    }
    const over = K.filter(k => k.last.niva === 'over'), los = P.filter(p => !p.kurs && EL.has(p.type)), sak = sakerI(), frist = oppgaver().filter(o => o.niva === 'forfalt' || o.niva === 'snart'), ut = [];
    if (over.length) ut.push(lenke([h('b', { text: `Kurs ${nr(over[0])} ` }), `kan få ${nb(over[0].last.a)} A på en sikring på ${over[0].ampere} A`], () => velg({ k: over[0].id })));
    if (sak.length) ut.push(lenke([h('b', { text: sak.length === 1 ? 'Én sak: ' : sak.length + ' saker: ' }), sak[0].tittel], () => sak[0].romId && S.rom[sak[0].romId] ? (sistValgt = 'r', velg({ r: sak[0].romId, e: S.rom[sak[0].romId].etasje, k: null })) : 0));
    if (los.length) ut.push(lenke([h('b', { text: los.length === 1 ? 'Én løs ende: ' : los.length + ' løse ender: ' }), los[0].navn], () => velgPunkt(los[0])));
    if (pc && frist.length) ut.push(h('p', { class: 'rad' }, h('b', { text: 'Å gjøre: ' }), `${frist[0].tittel.toLowerCase()}, ${fristTekst(frist[0])}`));
    return ut.length ? ut : [h('p', { text: `${K.length} ${K.length === 1 ? 'kurs' : 'kurser'} og ${P.length} ${P.length === 1 ? 'punkt' : 'punkter'}.` })];
};
const hjelp = () => (hus.melding ? hus.melding : !v.e && !v.k ? (pc ? 'Trykk på en sikring, eller dra en tråd ut fra den for å legge inn et punkt.' : 'Dra langs sikringene, eller dra en tråd opp fra en av dem.') : '');

/* ---------- Tittelen: bokstavene som på forsiden ---------- */
let tittel = null, gammel = null;
const settTittel = () => {
    const t = tittelen(), el = $('tittel');
    el.textContent = t; document.title = (v.e || v.k || v.p ? t + ' – ' : '') + 'Trådene';
    const mangler = [...t].filter(c => !Skrift.har(c));
    if (mangler.length && !settTittel.hentet) { settTittel.hentet = true; const s = h('script', { src: '../../../kontakt/bokstaver-latin1.js' }); s.onload = () => { settTittel(); vekk(); }; document.head.append(s); }
    const enkel = !T || mangler.length > 0;
    rot.classList.toggle('enkel', enkel);
    const boks = el.getBoundingClientRect(), x = boks.left + parseFloat(getComputedStyle(el).paddingLeft), B = Math.max(120, W - parseFloat(getComputedStyle(rot).getPropertyValue('--m') || 0) - x - margen());
    if (enkel) { el.style.fontSize = '60px'; const r = document.createRange(); r.selectNodeContents(el); el.style.fontSize = Math.min(boks.height * .8, 60 * B / r.getBoundingClientRect().width) + 'px'; }
    if (enkel) { tittel = null; return; }
    const o = new Skrift.Ord(t), [opp, ned] = o.tegn.reduce(([a, b], c) => { if (c === ' ') return [a, b]; const [d, e] = Skrift.rekker(c); return [Math.max(a, d), Math.max(b, e)]; }, [Skrift.storHoyde, 0]);
    const str = Math.min((boks.height - 12) / (opp + ned), B / o.naturlig(Skrift.navn, pc ? 45 : 30)), L = Math.min(B / str, o.naturlig(Skrift.navn, pc ? 118 : 138));
    o.w.fill(Skrift.navn); o.b.fill(100); o.fyll(L);
    const y = boks.top + (boks.height - (opp + ned) * str) / 2 + opp * str;
    if (tittel && tittel.t === t) { Object.assign(tittel, { o, str, x, y }); return; }
    if (tittel && !rolig.matches) gammel = { ...tittel, v: 1 };
    tittel = { t, o, str, x, y, v: rolig.matches ? 1 : 0 };
};
const margen = () => parseFloat(getComputedStyle($('topp')).paddingRight);

/* ---------- Vise det som er valgt ---------- */
let fraM = [], tilM = [], gang = 1;
const vis = () => {
    if (v.r && v.r !== vis.r) sistValgt = 'r'; else if (v.k !== vis.k && v.k) sistValgt = 'k'; else if (!v.k) sistValgt = 'r';
    vis.r = v.r; vis.k = v.k;
    [...$('etasjer').children].forEach((b, i) => (i ? [...F].reverse()[i - 1].navn : null) === v.e ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
    const iRom = v.r && new Set(punkterI(v.r).map(p => p.kursId));
    for (const k of K) { k.el.setAttribute('aria-pressed', String(k.id === v.k)); k.el.classList.toggle('fores', !!iRom && iRom.has(k.id)); }
    $('ny').setAttribute('aria-pressed', String(nyModus)); $('ny').textContent = nyModus ? 'Avbryt' : 'Nytt punkt';
    om.replaceChildren(...[sagt ? h('p', {}, h('b', { text: sagt + ' ' }), kanAngre() ? h('button', { type: 'button', class: 'lenke', style: { display: 'inline', textDecoration: 'underline' }, onclick: () => { angreSiste(); if (v.p && !S.punkter[v.p]) velg({ p: null }, true); else { sagt = ''; vis(); } } }, 'Angre') : '') : null, ...omTekst(), !nyModus && hjelp() ? h('p', { class: 'svak', text: hjelp() }) : null].filter(Boolean));
    om.scrollTop = 0;
    settTittel(); plasser(); vekk();
};
const plasser = (straks) => {
    const b = scene.getBoundingClientRect(); sc = { x: b.left, y: b.top, b: b.width, h: b.height };
    for (const k of K) { const q = k.el.getBoundingClientRect(); k.b = pc ? [Math.min(q.right, skap.getBoundingClientRect().right), q.top + q.height / 2] : [q.left + q.width / 2, q.top]; }
    const til = maalFor();
    if (tilM.length === til.length && til.every((t, i) => t.a === tilM[i].a && t.m.every((x, j) => Math.abs(x - tilM[i].m[j]) < .01))) { if (gang >= 1) merkelapper(); return; }
    fraM = F.map(f => ({ a: f.a, m: [...f.m] })); tilM = til;
    if (straks || rolig.matches || !plasser.har) { F.forEach((f, i) => { f.m = [...til[i].m]; f.a = til[i].a; }); gang = 1; plasser.har = true; merkelapper(); } else { gang = 0; skjulMerker(); }
};

/* ---------- Navnelappene ---------- */
const skjulMerker = () => { for (const p of P) p.el.classList.add('borte'); };
const innhold = p => {
    const i = v.k && !(v.r && sistValgt === 'r');
    p.el.replaceChildren(...(i ? [p.navn || p.type, p.watt ? ` ${nb(p.watt)} W` : ''] : [p.navn || p.type, p.kurs ? h('b', { text: ' ' + nr(p.kurs) }) : '']).filter(Boolean));
};
const vist = p => { if (v.p) return p.id === v.p; if (v.k && !(v.r && sistValgt === 'r')) return p.kursId === v.k && (!v.r || p.romId === v.r) && (!v.e || p.f.navn === v.e); return !!v.r && p.romId === v.r; };
const merkelapper = () => {
    const opptatt = [], fri = b => b[0] > 2 && b[2] < sc.b - 2 && b[1] > -8 && b[3] < sc.h + 6 && !opptatt.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    if (!v.e) for (const f of F) { const [x, y] = f.sted || [0, 0]; opptatt.push([x, y - 17, x + f.el.offsetWidth, y + 17]); }
    const vis_ = P.filter(p => vist(p) && !p.uten); for (const p of P) if (!vis_.includes(p)) p.el.classList.add('borte');
    for (const p of vis_) { const [x, y] = paa(p.f.m, p.sted); opptatt.push([x - 6, y - 6, x + 6, y + 6]); }
    for (const p of vis_.sort((a, b) => (b.id === v.p) - (a.id === v.p))) {
        innhold(p);
        const [x, y] = paa(p.f.m, p.sted), w = p.el.offsetWidth, t = p.el.offsetHeight;
        const muligheter = [[x + 7, y - t / 2], [x - w - 7, y - t / 2], [x - w / 2, y - t - 6], [x - w / 2, y + 6], [x + 5, y - t - 2], [x + 5, y + 2], [x - w - 5, y - t - 2], [x - w - 5, y + 2], [klem(x - w / 2, 4, sc.b - w - 4), y - t - 8], [klem(x - w / 2, 4, sc.b - w - 4), y + 8]];
        const q = muligheter.find(([a, b]) => fri([a, b, a + w, b + t]));
        p.el.classList.toggle('borte', !q);
        if (q) { p.el.style.transform = `translate(${Math.round(q[0])}px,${Math.round(q[1])}px)`; opptatt.push([q[0], q[1], q[0] + w, q[1] + t]); }
    }
    // Romnavnene viker for punktene og navnene på dem
    if (v.e) for (const p of P) if (p.f.navn === v.e && !p.uten && !vis_.includes(p)) { const [x, y] = paa(p.f.m, p.sted); opptatt.push([x - 5, y - 5, x + 5, y + 5]); }
    for (const f of F) for (const r of f.rom) {
        const paaVei = f.navn === v.e && !v.r; let synlig = paaVei;
        if (paaVei) {
            const [x, y] = paa(f.m, r.midt), s = f.m[0], w = r.el.offsetWidth, q = ramme([r]), staar = w - 8 > q.b * s && q.d * s > q.b * s;
            r.staar = staar; const W2 = staar ? 26 : w, H2 = staar ? w : 26, mulig = [0, -24, 24, -46, 46, 70].map(d => [x - W2 / 2, y - H2 / 2 + d]).filter(([a, b]) => inni(r.plan, ...av(f.m, a + W2 / 2, b + H2 / 2)));
            const g = mulig.find(([a, b]) => fri([a, b + 4, a + W2, b + H2 - 4])) || (vis_.length ? null : mulig[0]);
            if (g) { r.dx = g[0] + W2 / 2 - x; r.dy = g[1] + H2 / 2 - y; } else synlig = false;
            if (!staar && w - 14 > q.b * s) synlig = synlig && w < q.b * s + 30;
        }
        r.el.classList.toggle('borte', !synlig);
    }
};

/* ---------- Tegning ---------- */
const A = new Float32Array(N * M * 5), X = new Float32Array(N * M), Y = new Float32Array(N * M), skjul = new Float32Array(N * M);
for (let i = 3; i < A.length; i += 5) A[i] = 1;
let pekt = null, tid = 20, tett = 1, nf = 0, dra = null, hinne = 0;
const jevn = Float32Array.from({ length: M }, (_, k) => k / (M - 1));
/** Et knippe tråder fra a til d, med styringspunktene b og c */
const knippe = (n0, ant, a, b, c, d, spredt, styrke, tykk, fase, start) => {
    const lx = d[0] - a[0], ly = d[1] - a[1], l = Math.hypot(lx, ly) || 1, nx = -ly / l, ny = lx / l;
    for (let s = 0; s < ant; s++) {
        const q = ant > 1 ? s / (ant - 1) - .5 : 0, sving = Math.sin(fase * 1.7 + q * 5);
        for (let k = 0, n = (n0 + s) * M, o = n * 5; k < M; k++, n++, o += 5) {
            const u = jevn[k], r = 1 - u, A0 = r * r * r, B0 = 3 * r * r * u, C0 = 3 * r * u * u, D0 = u * u * u;
            const buk = Math.sin(Math.PI * Math.min(1, u * 1.04)), av_ = buk * (q * spredt * (1 + .5 * Math.sin(u * 7 + fase)) + sving * spredt * .16 + Math.sin(tid * .45 + u * 5 + fase + q * 2) * spredt * .1) + q * start * r * r * r;
            X[n] = (A0 * a[0] + B0 * b[0] + C0 * c[0] + D0 * d[0] + nx * av_) * tett; Y[n] = (A0 * a[1] + B0 * b[1] + C0 * c[1] + D0 * d[1] + ny * av_) * tett;
            A[o + 3] = tykk; A[o + 4] = styrke;
        }
    }
};
const tegnTittel = (t, h_, gang_) => {
    t.o.tegn.forEach((c, i) => {
        if (c === ' ' || nf > 180000) return;
        const u = klem(gang_ * (1 + t.o.n * .05) - i * .05), k = h_ ? 1 - Math.pow(1 - u, 3) : u, fra = nf, y = t.y * tett; if (k < .01) return;
        nf = Skrift.tegnTil(T.flater, nf, c, t.o.w[i], t.o.b[i], (t.x + t.o.x[i] * t.str) * tett, y, t.str * tett);
        if (k < 1) for (let j = fra + 1; j < nf; j += 2) T.flater[j] = y + (T.flater[j] - y) * k;
    });
};
const ramma = dt => {
    let ro = true;
    if (gang < 1) {
        gang = Math.min(1, gang + dt / .75); const t = jamn(jamn(gang));
        F.forEach((f, i) => { f.a = bland(fraM[i].a, tilM[i].a, klem(tilM[i].a ? gang * 1.6 : gang * 2.2)); for (let j = 0; j < 6; j++) f.m[j] = bland(fraM[i].m[j], tilM[i].m[j], t); });
        if (gang >= 1) merkelapper(); else ro = false;
    }
    const hele = !v.e;
    for (const f of F) {
        f.g.setAttribute('transform', `matrix(${f.m.join(' ')})`); f.g.style.opacity = f.a * (v.r ? 1 : 1); f.g.style.display = f.a < .01 ? 'none' : '';
        f.rom.forEach((r, i) => { const [x, y] = paa(f.m, r.midt); r.el.style.transform = `translate(${x + (r.dx || 0)}px,${y + (r.dy || 0)}px) ${r.staar ? 'rotate(-90deg)' : ''} translate(-50%,0)`; f.flate[i].style.opacity = v.r && r.id !== v.r ? .28 : 1; });
        const q = ramme(f.rom), [x, y] = paa(f.m, [q.x, q.y + q.d]); // navnet står ved hjørnet til venstre
        f.sted = [klem(x - (pc ? 90 : 6), pc ? 0 : 8, sc.b), y + (pc ? 8 : 14)]; f.el.style.transform = `translate(${f.sted[0]}px,${f.sted[1]}px)`;
        f.el.classList.toggle('borte', !hele || gang < 1);
    }
    if (!T) { knopene(); return ro; }
    const fart = dt ? 1 - Math.exp(-dt * 7) : 1, kursValgt = v.k && !(v.r && sistValgt === 'r') ? v.k : null;
    for (const g of grupper) {
        const paa_ = !!g.id && g.id === kursValgt; g.samlet += ((paa_ ? 1 : 0) - g.samlet) * fart; if (Math.abs((paa_ ? 1 : 0) - g.samlet) > .01) ro = false;
        let cx = 0, cy = 0, n = 0; const ps = P.slice(g.p0, g.p1);
        for (const p of ps) { p.s = paa(p.f.m, p.sted); p.s[0] += sc.x; p.s[1] += sc.y; const w = p.f.a + .001; cx += p.s[0] * w; cy += p.s[1] * w; n += w; }
        cx /= n; cy /= n;
        ps.forEach((p, i) => {
            const egen = v.p === p.id, iRom = v.r && p.romId === v.r;
            const vil = p.f.a < .5 ? 0 : v.p ? (egen ? 1 : 0) : kursValgt ? (paa_ ? (v.r && !iRom ? .2 : .95) : .05) : pekt ? (g.id === pekt ? .95 : .12) : v.r ? (iRom ? .85 : .035) : (p.uten ? .22 : .42) * tynn;
            p.synlig += (vil * p.f.a - p.synlig) * fart; huskP.set(p.id, p.synlig); if (Math.abs(vil * p.f.a - p.synlig) > .01) ro = false;
            const n0 = (g.p0 + i) * per, e = p.s;
            if (!p.kurs) { // løs ende: henger fra punktet og krøller seg
                const l = (hele ? 20 : v.r ? 62 : 38), b = Math.sin(tid * .6 + i) * l * .08, inn = p.f.rom.find(r => r.id === p.romId).midt[0] < p.sted[0] ? -1 : 1;
                if (EL.has(p.type) && !(dra && dra.p === p.id)) knippe(n0, per, e, [e[0] + inn * 2, e[1] + l * .5], [e[0] + inn * l * .7 + b, e[1] + l * .95], [e[0] + inn * l * .34 + b, e[1] + l * .42], 3, v.r && !iRom ? p.synlig : Math.max(p.synlig, p.synlig && .3), 1.1, i, 0); else knippe(n0, per, e, e, e, e, 0, 0, 1, 0, 0);
                return;
            }
            const a = p.kurs.b, s = g.samlet, L = pc ? (e[0] - a[0]) : (a[1] - e[1]), t = bland(.12, .72, s), k = klem(L * .5, 30, 420);
            const m = [bland(e[0], cx, t), bland(e[1], cy, t)], b = pc ? [a[0] + k, a[1]] : [a[0], a[1] - k], c = [bland(m[0], a[0], pc ? .2 : .1), bland(m[1], a[1], pc ? .1 : .2)];
            const styrke = p.synlig, sprer = bland(hele ? 16 : 26, 7, s);
            if (egen) { b[0] = pc ? a[0] + k : a[0]; c[0] = bland(e[0], a[0], .15); c[1] = bland(e[1], a[1], .25); }
            knippe(n0, per, a, b, c, e, egen ? 9 : sprer, styrke, bland(1, 1.5, s), g.p0 + i, pc ? 7 : 10);
        });
    }
    // Den man drar i, og den nye som ikke er lagt inn ennå
    const d = dra && dra.til ? dra : utkast;
    if (d && d.fra) { const a = d.fra, e = d.til, k = Math.hypot(e[0] - a[0], e[1] - a[1]) * .45, ut = d.p ? [0, 1] : pc ? [1, 0] : [0, -1]; knippe(N - DRA, DRA, a, [a[0] + ut[0] * k, a[1] + ut[1] * k], [bland(e[0], a[0], .2), bland(e[1], a[1], .1) + 20], e, 12, 1, 1.6, 2, 10); }
    else knippe(N - DRA, DRA, [0, 0], [0, 0], [0, 0], [0, 0], 0, 0, 1, 0, 0);
    for (let i = P.length * per; i < N - DRA; i++) for (let k = 0, n = i * M; k < M; k++, n++) { X[n] = Y[n] = 0; A[n * 5 + 4] = 0; }
    nf = 0;
    if (gammel) { gammel.v -= dt / .22; if (gammel.v <= 0) gammel = null; else { tegnTittel(gammel, 0, gammel.v); ro = false; } }
    if (tittel) { if (!gammel) tittel.v = Math.min(1, tittel.v + dt / .55); if (!dt) tittel.v = 1; if (tittel.v < 1) ro = false; tegnTittel(tittel, 1, tittel.v); }
    T.streker(X, Y, A, tett, null, skjul, null, null);
    const lag = [], sterk = grupper.filter(g => g.samlet > .02);
    let fra = 0; for (const g of sterk) { if (g.fra > fra) lag.push([fra, g.fra, 0, .95]); fra = g.til; } if (P.length * per > fra) lag.push([fra, P.length * per, 0, .95]);
    for (const g of sterk) lag.push([g.fra, g.til, 0, 1]);
    lag.push([N - DRA, N, 0, 1]);
    T.bilde({ W, H, tid, kvalitet: 1, nf, front: 1e4, lys: { x: 0, y: 0, paa: 0 }, slor, lag, hinne: 0 });
    knopene();
    return ro;
};
const knopene = () => { for (const p of P) if (p.knop) { const [x, y] = paa(p.f.m, p.sted), s = T ? p.synlig : 1; p.knop.setAttribute('cx', x); p.knop.setAttribute('cy', y); p.knop.setAttribute('r', v.e ? 4.5 : 2.6); p.knop.style.opacity = p.f.a < .5 ? 0 : s < .15 ? (v.r ? 0 : .25) : 1; p.knop.classList.toggle('valgt', p.id === v.p); } };

let gaar = false, forrige = 0, liv = 0;
const slag = naa => {
    gaar = false; if ((T && T.tapt) || document.hidden) return;
    const dt = rolig.matches ? 0 : forrige ? Math.min(.04, (naa - forrige) / 1000) : .016; forrige = naa;
    // Når ingenting skjer, blir trådene hengende stille
    const stille = klem((naa - liv - 6000) / 2500); tid += dt * (1 - stille);
    const ro = ramma(dt);
    if (rolig.matches ? true : ro && stille >= 1 && !dra) { forrige = 0; return; }
    gaar = true; requestAnimationFrame(slag);
};
const vekk = () => { liv = performance.now(); if (!gaar) { gaar = true; requestAnimationFrame(slag); } };
if (T) T.vekk = vekk;

/* ---------- Peker: trykk i huset ---------- */
const treff = (x, y) => { // x, y på skjermen
    const u = x - sc.x, w = y - sc.y, rekke = v.e ? F.filter(f => f.navn === v.e) : [...F].reverse();
    for (const f of rekke) { const q = av(f.m, u, w), r = f.rom.find(r => inni(r.plan, ...q)); if (r) return { f, r, x: q[0], y: q[1] }; }
    return null;
};
const punktVed = (x, y, rekkevidde) => { let b = null, bd = rekkevidde; for (const p of P) { if (p.uten || p.f.navn !== v.e || (v.r && p.romId !== v.r)) continue; const [a, c] = paa(p.f.m, p.sted), d = Math.hypot(a + sc.x - x, c + sc.y - y); if (d < bd) { bd = d; b = p; } } return b; };
/** Stikk og brytere legger seg inntil veggen når man slipper dem nær den */
const legg = t => {
    if (!t) return null;
    const g = vegg(t.r.plan, t.x, t.y), ved = g.d < Math.max(.35, 16 / t.f.m[0]);
    return { r: t.r, f: t.f, ved, x: ved ? g.x : t.x, y: ved ? g.y : t.y, hjorne: g.hjorne };
};
const paaSkjerm = l => { const [x, y] = paa(l.f.m, [l.x, l.y]); return [x + sc.x, y + sc.y]; };
const stedTekst = l => (l.ved ? `inntil veggen, ${nb2(l.hjorne)} m fra hjørnet` : 'ute på gulvet eller i taket');

scene.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button')) return;
    const p = v.e && punktVed(e.clientX, e.clientY, 26);
    if (p && !p.kurs && EL.has(p.type)) { const [x, y] = paa(p.f.m, p.sted); dra = { p: p.id, fra: [x + sc.x, y + sc.y], x0: e.clientX, y0: e.clientY, id: e.pointerId, punkt: p }; scene.setPointerCapture(e.pointerId); vekk(); return; }
    dra = { trykk: true, x0: e.clientX, y0: e.clientY, id: e.pointerId };
});
/* Sikringene: dra langs dem for å bla, eller vekk fra dem for å trekke ut en tråd */
const sikringVed = (x, y) => { let b = null, bd = 1e9; for (const k of K) { const q = k.el.getBoundingClientRect(), d = pc ? Math.abs(y - q.top - q.height / 2) : Math.abs(x - q.left - q.width / 2); if (d < bd) { bd = d; b = k; } } return b; };
skap.addEventListener('pointerdown', e => {
    if (e.button || !K.length) return; const el = e.target.closest('.sikring'); if (pc && !el) return;
    const k = el ? el.kurs : sikringVed(e.clientX, e.clientY); dra = { k: k.id, kurs: k, sik: true, x0: e.clientX, y0: e.clientY, id: e.pointerId, var: v.k }; skap.setPointerCapture(e.pointerId);
});
skap.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('.sikring'); pekt = el ? el.kurs.id : null; vekk(); });
skap.addEventListener('scroll', () => { plasser(); vekk(); }, { passive: true });
skap.addEventListener('pointerleave', () => { pekt = null; vekk(); });
let aapneOm = 0, aapneHva = null;
const flytt = e => {
    if (!dra || e.pointerId !== dra.id) return;
    const dx = e.clientX - dra.x0, dy = e.clientY - dra.y0;
    if (dra.sik && !dra.til) {
        if (pc ? dx > 14 && dx > Math.abs(dy) : dy < -16 && -dy > Math.abs(dx) * .8) { dra.fra = dra.kurs.b; if (v.k !== dra.k) velg({ k: dra.k, p: null }, true); }
        else { if (!pc && Math.abs(dx) > 7) dra.blar = true; if (dra.blar) { const k = sikringVed(e.clientX, e.clientY); if (k.id !== v.k) { dra.k = k.id; dra.kurs = k; velg({ k: k.id, p: null }, true); } } return; }
    }
    if (dra.trykk || (dra.p && !dra.til && Math.hypot(dx, dy) < 8)) return;
    const loft = e.pointerType === 'mouse' || dra.p ? 0 : 46, x = e.clientX, y = e.clientY - loft; // tuppen er over fingeren, så man ser den
    dra.til = [x, y]; dra.sted = null;
    if (dra.p) { const over = y > skap.getBoundingClientRect().top || (pc && x < skap.getBoundingClientRect().right) ? sikringVed(x, y) : null; dra.over = over; for (const k of K) k.el.classList.toggle('fores', k === over); if (over) dra.til = over.b; }
    else {
        const t = treff(x, y);
        if (!v.e) { // over en etasje i hele huset: vent litt, så åpner den seg
            const f = t && t.f.navn; if (f !== aapneHva) { clearTimeout(aapneOm); aapneHva = f; if (f) aapneOm = setTimeout(() => { if (dra && dra.til) velg({ e: f, r: null }, true); aapneHva = null; }, 380); }
            si(t ? kortEtasje(t.f.navn) : 'Dra tråden inn i huset', dra.til);
        } else { const l = legg(t); dra.sted = l; if (l) dra.til = paaSkjerm(l); si(l ? `${l.r.navn}: ${l.ved ? nb2(l.hjorne) + ' m fra hjørnet' : 'midt i rommet'}` : 'Slipp i et rom', dra.til); }
    }
    vekk();
};
const slipp = e => {
    if (!dra || e.pointerId !== dra.id) return;
    const d = dra; dra = null; clearTimeout(aapneOm); aapneHva = null; si(null);
    if (e.type === 'pointercancel') { vekk(); return; }
    if (d.p) { for (const k of K) k.el.classList.remove('fores'); if (d.til) { if (d.over) fest(d.p, d.over.id); else vekk(); } else velgPunkt(d.punkt); return; }
    if (d.sik) { if (d.til) { if (d.sted) { utkast = { fra: d.fra, til: d.til }; aapneArk(d.sted, d.k); } vekk(); } else if (!d.blar) trykkKurs(d.k); return; }
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 12) return;
    const t = treff(e.clientX, e.clientY);
    if (nyModus) {
        if (!t) return; if (!v.e) { velg({ e: t.f.navn, r: null }); return; }
        const l = legg(t), k = K.find(x => x.id === v.k); utkast = { fra: k ? k.b : null, til: paaSkjerm(l) }; aapneArk(l, v.k); vekk(); return;
    }
    const p = v.e && punktVed(e.clientX, e.clientY, 24); if (p) { velgPunkt(p); return; }
    if (!t) { velg(v.p ? { p: null } : v.r ? { r: null } : v.k ? { k: null } : { e: null }); return; }
    if (!v.e) velg({ e: t.f.navn, r: null, p: null }); else { sistValgt = 'r'; velg({ r: v.r === t.r.id ? null : t.r.id, p: null, k: v.r === t.r.id ? v.k : null }); }
};
for (const el of [scene, skap]) { el.addEventListener('pointermove', flytt); el.addEventListener('pointerup', slipp); el.addEventListener('pointercancel', slipp); }
const lapp = h('div', { class: 'merke borte', style: { position: 'fixed', zIndex: 5, fontWeight: 700 } }); document.body.append(lapp);
const si = (t, p) => { lapp.classList.toggle('borte', !t); if (!t) return; lapp.textContent = t; const b = lapp.offsetWidth; lapp.style.transform = `translate(${klem(p[0] - b / 2, 6, W - b - 6)}px,${p[1] - 44}px)`; };

/* ---------- Arket der man sier hva det er ---------- */
let sisteType = 'Stikkontakt';
const aapneArk = (l, kid) => {
    const k = S.kurser[kid]; let type = sisteType;
    const navn = h('input', { id: 'pnavn', autocomplete: 'off', enterkeyhint: 'done', placeholder: '' }), valg = h('div', { class: 'valg' }, TYPER.slice(0, 5).map(t => h('button', { type: 'button', 'aria-pressed': String(t === type), onclick: e => { type = t; for (const b of valg.children) b.setAttribute('aria-pressed', String(b === e.target)); } }, t)));
    const lukk = () => { ark.hidden = true; utkast = null; vekk(); };
    const ferdig = () => {
        sisteType = type; const z = HOYDE[type], id = leggInn({ navn: navn.value.trim() || (type === 'Stikkontakt' ? 'Stikk' : type), romId: l.r.id, type, kursId: kid || '', pos: posI(l.r.plan, l.x, l.y, z) });
        nyModus = false; lukk(); velg({ e: l.f.navn, r: l.r.id, p: id, k: kid || null, sagt: 'Lagt inn.' });
    };
    ark.replaceChildren(h('form', { onsubmit: e => { e.preventDefault(); ferdig(); } }, h('h2', { text: l.r.navn }), h('p', { text: stedTekst(l).replace(/^./, c => c.toUpperCase()) + (k ? `. Kurs ${nr(k)} ${kursNavn(k)}.` : '. Ingen kurs ennå.') }), valg, h('label', { for: 'pnavn' }, 'Navn, hvis du vil'), navn,
        h('div', { class: 'ferdig' }, h('button', { type: 'submit', class: 'hoved' }, 'Legg inn'), h('button', { type: 'button', onclick: lukk }, 'Avbryt')), h('p', { class: 'svak', style: { paddingTop: '10px' }, text: LAGRES_IKKE })));
    ark.hidden = false; ark.lukk = lukk; if (matchMedia('(pointer: fine)').matches) navn.focus();
};
$('ny').addEventListener('click', () => { nyModus = !nyModus; if (!ark.hidden) ark.lukk(); if (nyModus && v.p) v.p = null; vis(); });
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!ark.hidden) ark.lukk(); else if (nyModus) { nyModus = false; vis(); } else velg(v.p ? { p: null } : v.r ? { r: null } : v.k ? { k: null } : { e: null }); });

/* ---------- Start ---------- */
const maal = straks => {
    W = rot.clientWidth; H = innerHeight; pc = matchMedia('(min-width: 900px)').matches; tett = Math.min(devicePixelRatio || 1, 2);
    const b = Math.round(W * tett), t = Math.round(H * tett); if (lerret.width !== b || lerret.height !== t) { lerret.width = b; lerret.height = t; }
    rot.style.setProperty('--tittel', Math.round(pc ? klem(H * .17, 96, 190) : klem(H * .115, 62, 108)) + 'px');
    rot.style.setProperty('--rad', klem((H - 60 - parseFloat(rot.style.getPropertyValue('--tittel')) - 28 - 34 * new Set(K.map(k => k.skapId)).size) / Math.max(1, K.length), 24, 40) + 'px');
    if (F.length) { settTittel(); plasser(straks); vekk(); }
};
vedEndring(() => { lagSkap(); lagTraader(); });
lagEtasjer(); lesAdresse(); lagSkap(); lagTraader(); maal(); vis();
let sistH = 0; new ResizeObserver(() => { maal(true); }).observe(document.body);
new ResizeObserver(() => { if (scene.offsetHeight !== sistH) { sistH = scene.offsetHeight; plasser(); vekk(); } }).observe(scene);
document.addEventListener('visibilitychange', vekk);
