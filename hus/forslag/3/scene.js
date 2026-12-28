// Rom for rom: tegner huset ovenfra i perspektiv, som om taket er løftet av. Alt er i meter på arket, z er høyde over gulvet.
// Kameraet henger rett over (x, y) i høyden h. s er hvor mange piksler en meter på gulvet blir.
import { S, hjorner, inni, midten, areal, sted, hoyde, ramme, apningerI, omriss, punkterI, takhoyde, etasjer } from '../felles.js';

const KREM = '#fdf4e3', BRUN = '#3a2921', TAK = '#6b4637', LAMPE = '#ffc65a', KLEDNING = '#7f9aa6', TOPP = '#f3e6cd';
const MORKT = [98, 112, 146];
const klem = (x, a, b) => Math.max(a, Math.min(b, x));
/** Lysere eller mørkere utgave av en farge */
const tone = (f, m) => { const n = parseInt(f.slice(1), 16), t = m > 0 ? 255 : 0, a = Math.abs(m), k = x => Math.round(x + (t - x) * a); return `rgb(${k(n >> 16)},${k(n >> 8 & 255)},${k(n & 255)})`; };

/* ---------- Rommene: farge, gulv og møbler etter hva rommet heter ---------- */
const SLAG = [
    [/walk|garderobe/i, 'garderobe', '#b98a6a', 'tre'], [/vask/i, 'vaskerom', '#a8bfc0', 'flis'], [/kjøkken/i, 'kjokken', '#d9a04e', 'tre'], [/bad|dusj/i, 'bad', '#8fb0b3', 'flis'], [/\bwc\b|toalett/i, 'wc', '#8fb0b3', 'flis'],
    [/hybel|leilighet/i, 'hybel', '#c98a63', 'tre'], [/stue|stove/i, 'stue', '#86a0a8', 'tre'], [/soverom|gjest|barne/i, 'soverom', '#c08268', 'tre'], [/kontor|arbeid/i, 'kontor', '#9a9d72', 'tre'],
    [/bod|loft|garasje|kjeller(?!gang)|teknisk|lager|verksted/i, 'bod', '#c2ad8c', 'betong'], [/gang|entr|trapp|hall/i, 'gang', '#e0c490', 'tre'], [/terrasse|balkong|platting|ute|hage|carport/i, 'ute', '#8a6a52', 'dekk']
];
export const slag = r => { const s = SLAG.find(x => x[0].test(r.navn || '')); return s ? { slag: s[1], vegg: s[2], gulv: s[3] } : { slag: '', vegg: '#d8c3a0', gulv: 'tre' }; };

const MONSTER = {}, P = 128;
function monster(c, type) {
    if (MONSTER[type]) return MONSTER[type];
    const l = document.createElement('canvas'), k = l.getContext('2d'), B = 2.4; l.width = l.height = B * P; let fro = 7; const r = () => (fro = (fro * 16807) % 2147483647) / 2147483647;
    if (type === 'tre' || type === 'dekk') {
        const b = type === 'tre' ? .12 : .15, g = type === 'tre' ? '#c98f58' : '#94705a';
        for (let i = 0; i * b < B - .001; i++) { let x = -r() * 1.2; while (x < B) { const n = 1 + r() * .7; k.fillStyle = tone(g, (r() - .5) * .2); for (const f of [0, B, -B]) k.fillRect((x + f) * P, i * b * P, n * P + 1, b * P); k.fillStyle = 'rgba(70,35,15,.3)'; if (type === 'tre') k.fillRect((x + n) * P, i * b * P, 1.6, b * P); x += n; } k.fillStyle = `rgba(70,35,15,${type === 'tre' ? .3 : .6})`; k.fillRect(0, i * b * P, B * P, type === 'tre' ? 1.6 : 3); }
    } else if (type === 'flis') {
        const b = .3; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { k.fillStyle = tone('#d6ddd6', (r() - .6) * .1); k.fillRect(i * b * P, j * b * P, b * P, b * P); } k.fillStyle = '#b3beb8'; for (let i = 0; i < 8; i++) { k.fillRect(i * b * P, 0, 2.4, B * P); k.fillRect(0, i * b * P, B * P, 2.4); }
    } else { k.fillStyle = '#b8aea0'; k.fillRect(0, 0, B * P, B * P); for (let i = 0; i < 260; i++) { k.fillStyle = `rgba(60,50,40,${r() * .1})`; k.fillRect(r() * B * P, r() * B * P, 2 + r() * 3, 2 + r() * 3); } }
    return (MONSTER[type] = c.createPattern(l, 'repeat'));
}

/* Et møbel er en liste med klosser: [u0, v0, u1, v1, z0, z1, farge]. u går langs veggen, v ut i rommet. En rund kloss er { u, v, r, z0, z1, f }. */
const TRE = '#7a472b', STOFF = '#35505c', HVIT = '#f7f1e6';
const MOBLER = {
    sofa: (b = 2.2) => ({ b, d: .95, hoy: .8, k: [[0, 0, b, .95, .05, .4, STOFF], [0, 0, b, .22, .4, .8, tone(STOFF, .12)], [0, .2, .2, .95, .4, .58, tone(STOFF, .12)], [b - .2, .2, b, .95, .4, .58, tone(STOFF, .12)], [.22, .24, b / 2 - .02, .92, .4, .5, tone(STOFF, .22)], [b / 2 + .02, .24, b - .22, .92, .4, .5, tone(STOFF, .22)], [.3, .22, .68, .42, .5, .82, '#d9a04e']] }),
    tvbenk: (b = 1.8) => ({ b, d: .42, hoy: .5, k: [[0, 0, b, .42, .08, .5, TRE], [b / 2 - .55, .12, b / 2 + .55, .17, .55, 1.2, '#22282b']] }),
    hylle: (b = 1.1) => ({ b, d: .32, hoy: 1.9, k: [[0, 0, b, .32, 0, 1.9, TRE], ...Array.from({ length: Math.floor(b / .22) }, (_, i) => [.04 + i * .22, .05, .21 + i * .22, .28, 1.9, 1.94, ['#c4492a', '#35505c', '#d9a04e', HVIT, '#7d8f5c'][i % 5]])] }),
    reol: (b = 1.4) => ({ b, d: .45, hoy: 1.7, k: [[0, 0, b, .45, 0, 1.7, '#9a8b78'], [.08, .06, .5, .4, 1.7, 1.95, '#c9995f'], [.62, .06, 1.05, .4, 1.7, 1.9, '#7f9aa6']] }),
    benk: (b = 2.4) => ({ b, d: .62, hoy: .9, k: [[0, 0, b, .6, 0, .86, KREM], [0, 0, b, .64, .86, .9, '#8c5a38'], [b * .55, .12, b * .55 + .5, .52, .9, .905, '#c5cccb'], [b * .55 + .06, .17, b * .55 + .44, .48, .905, .907, '#8d9998']] }),
    seng: (b = 1.6) => ({ b, d: 2.08, hoy: .9, k: [[0, 0, b, .08, 0, .95, TRE], [0, .08, b, 2.08, .08, .5, HVIT], [0, .72, b, 2.08, .5, .58, '#7f9aa6'], [0, .72, b, .98, .58, .6, '#b6c7cd'], ...(b > 1.2 ? [[.1, .14, b / 2 - .05, .58, .5, .62, '#ffffff'], [b / 2 + .05, .14, b - .1, .58, .5, .62, '#ffffff']] : [[.12, .14, b - .12, .58, .5, .62, '#ffffff']])] }),
    nattbord: () => ({ b: .45, d: .4, hoy: .5, k: [[0, 0, .45, .4, 0, .5, TRE]] }),
    skap: (b = 1.6) => ({ b, d: .6, hoy: 2.1, k: [[0, 0, b, .6, 0, 2.1, '#e6d3b0']] }),
    pult: (b = 1.4) => ({ b, d: 1.15, hoy: .74, k: [[.05, .05, .1, .65, 0, .7, BRUN], [b - .1, .05, b - .05, .65, 0, .7, BRUN], [0, 0, b, .7, .7, .74, TRE], [b / 2 - .3, .14, b / 2 + .3, .19, .8, 1.15, '#22282b'], [b / 2 - .2, .38, b / 2 + .2, .52, .74, .76, KREM], { u: b / 2, v: .88, r: .24, z0: .1, z1: .46, f: STOFF }] }),
    do: () => ({ b: .4, d: .66, hoy: .8, k: [[0, 0, .4, .18, .3, .8, '#ffffff'], { u: .2, v: .42, r: .2, z0: 0, z1: .42, f: '#ffffff' }, { u: .2, v: .42, r: .12, z0: .42, z1: .421, f: '#c9d6d6' }] }),
    vask: (b = .8) => ({ b, d: .46, hoy: .88, k: [[0, 0, b, .46, .3, .84, TRE], [0, 0, b, .46, .84, .88, '#ffffff'], { u: b / 2, v: .24, r: .15, z0: .88, z1: .881, f: '#c9d6d6' }] }),
    badekar: () => ({ b: 1.65, d: .75, hoy: .58, k: [[0, 0, 1.65, .75, 0, .56, '#ffffff'], [.09, .09, 1.56, .66, .56, .562, '#a9c6cc']] }),
    krakk: () => ({ b: 1, d: .36, hoy: .45, k: [[0, 0, 1, .36, .38, .45, TRE], [.05, .04, .12, .32, 0, .38, BRUN], [.88, .04, .95, .32, 0, .38, BRUN]] }),
    spisebord: (b = 1.6) => ({ b, d: .9, hoy: .75, midt: true, k: [...[.35, b - .35].flatMap(u => [{ u, v: -.2, r: .2, z0: 0, z1: .46, f: STOFF }, { u, v: 1.1, r: .2, z0: 0, z1: .46, f: STOFF }]), [0, 0, b, .9, .71, .75, TRE]] }),
    salongbord: () => ({ b: 1, d: 1, hoy: .4, midt: true, k: [{ u: .5, v: .5, r: 1.05, z0: 0, z1: .01, f: '#e3cda4' }, { u: .5, v: .5, r: .93, z0: .01, z1: .012, f: '#ead9b7' }, { u: .5, v: .5, r: .42, z0: .02, z1: .4, f: TRE }] }),
    // Ting som finnes i dataene
    maskin: () => ({ b: .6, d: .6, hoy: .86, k: [[0, 0, .6, .6, 0, .86, '#f6f6f2'], [.06, .5, .54, .58, .86, .865, '#c3cccd'], { u: .3, v: .28, r: .17, z0: .86, z1: .861, f: '#dfe5e4' }] }),
    komfyr: () => ({ b: .6, d: .62, hoy: .92, k: [[0, 0, .6, .62, 0, .92, '#dfe2df'], [.02, .02, .58, .58, .92, .922, '#23292b'], ...[[.17, .16], [.43, .16], [.17, .42], [.43, .42]].map(([u, v]) => ({ u, v, r: .09, z0: .922, z1: .923, f: '#50595c' }))] }),
    kjoleskap: () => ({ b: .6, d: .65, hoy: 1.9, k: [[0, 0, .6, .65, 0, 1.9, '#eceeea']] }),
    bereder: () => ({ b: .56, d: .56, hoy: 1.5, k: [{ u: .28, v: .28, r: .28, z0: 0, z1: 1.5, f: '#f6f6f2' }, { u: .28, v: .28, r: .07, z0: 1.5, z1: 1.52, f: '#c4492a' }] }),
    varmepumpe: () => ({ b: .85, d: .22, hoy: 0, k: [[0, 0, .85, .22, 1.95, 2.25, '#ffffff'], [.06, .16, .79, .2, 1.94, 1.95, '#aab4b5']] }),
    panelovn: () => ({ b: .9, d: .09, hoy: 0, k: [[0, .02, .9, .09, .15, .5, '#ffffff']] }),
    boks: () => ({ b: .4, d: .4, hoy: 0, k: [[0, 0, .4, .4, 0, .6, '#dcd6c8']] })
};
const INNREDNING = {
    stue: [['sofa', 'lang'], ['tvbenk', 'mot'], ['salongbord'], ['hylle', 'hjorne'], ['spisebord', '', 26]], kjokken: [['benk', 'lang'], ['spisebord', '', 11]], soverom: [['seng', 'midt'], ['skap', 'hjorne'], ['nattbord', 'ved']], bad: [['badekar', 'hjorne'], ['vask', 'midt'], ['do', 'midt']], wc: [['do', 'midt'], ['vask', 'hjorne']],
    kontor: [['pult', 'midt'], ['hylle', 'hjorne']], gang: [['krakk', 'midt']], vaskerom: [['benk', 'hjorne', 0, 1.2]], bod: [['reol', 'hjorne'], ['reol', 'hjorne']], garderobe: [['skap', 'lang'], ['skap', 'lang']], hybel: [['seng', 'hjorne', 0, .95], ['benk', 'lang', 0, 1.8], ['spisebord', '', 14, 1.2], ['sofa', 'midt', 18, 1.6]]
};
const TING = [[/vaskemask|oppvask|tørketrom|tørke/i, 'maskin'], [/komfyr|ovn(?!.*panel)|kokeplate|platetopp/i, 'komfyr'], [/kjøl|frys/i, 'kjoleskap'], [/bereder|varmtvann/i, 'bereder'], [/varmepumpe/i, 'varmepumpe']];
const ting = p => { const n = p.navn || ''; if (/panelovn/i.test(n)) return 'panelovn'; const t = TING.find(x => x[0].test(n)); if (t && ['Apparat', 'Varme', 'Vann'].includes(p.type)) return t[1]; return p.type === 'Varme' ? (/gulv/i.test(n) ? 'gulvvarme' : 'panelovn') : p.type === 'Apparat' ? 'boks' : ''; };

const LAGER = new Map();
export const tomLager = () => LAGER.clear();
const sted3 = (w, u, v) => [w.a[0] + w.d[0] * u + w.n[0] * v, w.a[1] + w.d[1] * u + w.n[1] * v];
/** Alt som står stille i en etasje: vegger med hull, gulv og møbler */
export function etasje(e) {
    if (LAGER.has(e.navn)) return LAGER.get(e.navn);
    const ute = e.navn === 'Ute', H = ute ? 0 : Math.max(2, Math.min(3, takhoyde(e.rom[0]))), apn = apningerI(e.navn), vegger = [], mobler = [], dorer = [];
    for (const r of e.rom) {
        const p = hjorner(r.plan), sn = p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0) > 0 ? 1 : -1, st = slag(r), mine = [];
        if (!ute) p.forEach((a, i) => {
            const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .02) return;
            const d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-d[1] * sn, d[0] * sn], w = { a, b, d, n, l, farge: r.plan.farge || st.vegg, rom: r.id, hull: [] };
            for (const o of apn) {
                const f = [[o.x1, o.y1], [o.x2, o.y2]].map(([x, y]) => ({ t: (x - a[0]) * d[0] + (y - a[1]) * d[1], v: Math.abs((x - a[0]) * n[0] + (y - a[1]) * n[1]) }));
                if (f[0].v > .32 || f[1].v > .32) continue; const t0 = Math.max(0, Math.min(f[0].t, f[1].t)), t1 = Math.min(l, Math.max(f[0].t, f[1].t)); if (t1 - t0 < .3) continue;
                const m = sted3(w, (t0 + t1) / 2, -.4), til = e.rom.find(x => x.id !== r.id && inni(x.plan, m[0], m[1])), z0 = o.type === 'vindu' ? o.bunn ?? .9 : o.bunn ?? 0;
                const hull = { t0, t1, z0, z1: Math.min(H - .06, o.topp ?? 2.05), type: o.type, til: til ? til.id : null, farge: o.farge, m: sted3(w, (t0 + t1) / 2, 0) }; w.hull.push(hull);
                if (z0 < .4 && o.type !== 'vindu') dorer.push({ fra: r.id, til: hull.til, m: hull.m, n, o });
            }
            vegger.push(w); mine.push(w);
        });
        if (!ute) innred(r, st, mine, mobler);
    }
    // Romnavnet står der det er best plass mellom møblene
    const navn = new Map(e.rom.map(r => { const q = r.plan, mi = midten(q), lys = punkterI(r.id).map(sted).filter(Boolean); let best = [mi, -9]; for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const x = q.x + q.b * i / 16, y = q.y + q.d * j / 16; if (!inni(q, x, y)) continue; let v = Math.min(...hjorner(q).map((a, k, l) => { const b = l[(k + 1) % l.length], t = klem(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1), 0, 1); return Math.hypot((x - a[0] - t * (b[0] - a[0])) * .6, y - a[1] - t * (b[1] - a[1])); }), 1.1) * 1.3; for (const m of mobler) if (m.rom === r.id) { const dx = Math.max(m.b[0] - x, 0, x - m.b[2]) * .6, dy = Math.max(m.b[1] - y, 0, y - m.b[3]); v = Math.min(v, Math.hypot(dx, dy) * 1.5); } for (const s of lys) v = Math.min(v, Math.hypot((s[0] - x) * .6, s[1] - y) * 1.3); v -= .06 * Math.hypot(x - mi[0], y - mi[1]); if (v > best[1]) best = [[x, y], v]; } return [r.id, best[0]]; }));
    const ut = { e, H, ute, navn, vegger, mobler, dorer, omriss: omriss(e.navn), ramme: ramme(e.rom), trapper: Object.values(S.uteplasser).filter(u => u.type === 'trapp' && u.rom && e.rom.some(r => r.id === u.rom) && u.fra && u.til) };
    LAGER.set(e.navn, ut); return ut;
}
/** Setter tingene fra dataene der de står, og møbler der det er plass til dem */
function innred(r, st, vegger, ut) {
    const opptatt = [], boks = (w, u, m, t = 0) => { const a = sted3(w, u, t), b = sted3(w, u + m.b, m.d + t); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
    const kryss = (a, b, g = .02) => a[0] < b[2] - g && a[2] > b[0] + g && a[1] < b[3] - g && a[3] > b[1] + g, rette = vegger.filter(w => Math.abs(w.d[0]) < .02 || Math.abs(w.d[1]) < .02);
    for (const w of rette) for (const o of w.hull) if (o.z0 < .4) opptatt.push(boks(w, o.t0 - .05, { b: o.t1 - o.t0 + .1, d: .95 }));
    for (const u of Object.values(S.uteplasser)) if (u.type === 'trapp' && u.rom === r.id && u.fra && u.til) { const b = (u.bredde || .9) / 2 + .1; opptatt.push([Math.min(u.fra[0], u.til[0]) - b, Math.min(u.fra[1], u.til[1]) - b, Math.max(u.fra[0], u.til[0]) + b, Math.max(u.fra[1], u.til[1]) + b]); }
    const legg = (w, u, m, felt) => { const b = boks(w, u, m); if (m.hoy) opptatt.push(b); ut.push({ w, u, m, b, rom: r.id, ...felt }); };
    for (const p of punkterI(r.id)) {
        const t = ting(p), s = sted(p); if (!t || t === 'gulvvarme' || !s) continue; const m = MOBLER[t]();
        const w = rette.map(w => ({ w, v: (s[0] - w.a[0]) * w.n[0] + (s[1] - w.a[1]) * w.n[1], u: (s[0] - w.a[0]) * w.d[0] + (s[1] - w.a[1]) * w.d[1] })).filter(x => x.v > -.05 && x.v < .9 && x.u > -.05 && x.u < x.w.l + .05).sort((a, b) => a.v - b.v)[0];
        if (w) legg(w.w, klem(w.u - m.b / 2, 0, Math.max(0, w.w.l - m.b)), m, { p: p.id }); else if (rette[0]) { const w = rette[0], u = (s[0] - w.a[0]) * w.d[0] + (s[1] - w.a[1]) * w.d[1], v = (s[0] - w.a[0]) * w.n[0] + (s[1] - w.a[1]) * w.n[1]; if (t !== 'panelovn') ut.push({ w: { ...w, a: sted3(w, 0, v - m.d / 2) }, u: u - m.b / 2, m, b: [s[0] - .3, s[1] - .3, s[0] + .3, s[1] + .3], rom: r.id, p: p.id }); }
    }
    if (!rette.length) return;
    const A = areal(r.plan), sist = {}, inne = b => [[b[0] + .03, b[1] + .03], [b[2] - .03, b[1] + .03], [b[2] - .03, b[3] - .03], [b[0] + .03, b[3] - .03], [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]].every(([x, y]) => inni(r.plan, x, y)) && !opptatt.some(o => kryss(b, o));
    for (const [navn, hvor = '', min = 0, str] of INNREDNING[st.slag] || []) {
        if (A < min) continue;
        const forsok = navn === 'seng' && !str ? (A > 9 ? [1.6, 1.2, .9] : [.9]) : navn === 'benk' && !str ? [3, 2.4, 1.8, 1.2] : navn === 'skap' ? [2, 1.6, 1.2, .8] : [str, ...(['sofa', 'hylle', 'spisebord', 'vask', 'reol', 'tvbenk'].includes(navn) ? [navn === 'sofa' || navn === 'tvbenk' || navn === 'spisebord' ? 1.4 : .6] : [])];
        for (const b of forsok) {
            const m = MOBLER[navn](b); let best = null;
            if (m.midt) {
                const s = sist.sofa, mi = navn === 'salongbord' && s ? sted3(s.w, s.u + s.m.b / 2, 1.75) : midten(r.plan), k = rette[0];
                for (const [dx, dy] of navn === 'salongbord' ? [[0, 0]] : [[0, 0], [1.2, 0], [-1.2, 0], [0, 1], [0, -1], [2.4, 0], [-2.4, 0], [3.4, 0], [-3.4, 0]]) { const c = [mi[0] + dx, mi[1] + dy], q = [c[0] - m.b / 2, c[1] - m.d / 2, c[0] + m.b / 2, c[1] + m.d / 2], g = navn === 'spisebord' ? .35 : 0; if (inne([q[0] - g / 2, q[1] - g, q[2] + g / 2, q[3] + g])) { best = { w: { a: [q[0], q[1]], d: [1, 0], n: [0, 1], l: m.b }, u: 0, v: 0 }; break; } }
            } else for (const w of rette) for (let u = 0; u <= w.l - m.b + .001; u += .1) {
                const q = boks(w, u, m); if (!inne(q) || w.hull.some(o => o.t0 < u + m.b && o.t1 > u && m.hoy > o.z0 + .02 && o.z0 >= .4)) continue;
                const hj = Math.min(u, w.l - m.b - u), s = sist[navn === 'nattbord' ? 'seng' : 'sofa']; let v = hvor === 'hjorne' ? -hj * 2 + w.l * .05 : hvor === 'lang' ? w.l - hj * (navn === 'sofa' ? -.4 : 1) : -Math.abs(u + m.b / 2 - w.l / 2) + w.l * .05;
                if (hvor === 'mot' && s) v = (w.n[0] * s.w.n[0] + w.n[1] * s.w.n[1] < -.9 ? 20 : 0) - Math.hypot((q[0] + q[2] - s.b[0] - s.b[2]) / 2, (q[1] + q[3] - s.b[1] - s.b[3]) / 2);
                if (hvor === 'ved') { if (!s || w !== s.w) continue; v = -Math.abs(u + m.b / 2 - s.u - s.m.b / 2); }
                if (!best || v > best.v) best = { w, u, v };
            }
            if (best) { legg(best.w, best.u, m); sist[navn] = ut[ut.length - 1]; if (navn === 'spisebord') { const o = opptatt[opptatt.length - 1]; o[1] -= .4; o[3] += .4; } break; }
        }
    }
}

/* ---------- Tegneren ---------- */
export class Scene {
    constructor(lerret) { this.l = lerret; this.c = lerret.getContext('2d'); this.kam = { x: 0, y: 0, s: 30, h: 30 }; this.natt = 0; this.styrke = () => (this.natt > .5 ? 1 : 0); this.lysl = document.createElement('canvas'); }
    storrelse(W, H, cx, cy) { const D = this.D = Math.min(2, devicePixelRatio || 1); Object.assign(this, { W, HT: H, cx, cy }); if (this.l.width !== Math.round(W * D) || this.l.height !== Math.round(H * D)) { this.l.width = Math.round(W * D); this.l.height = Math.round(H * D); } this.lysl.width = Math.ceil(W / 3); this.lysl.height = Math.ceil(H / 3); }
    pr(x, y, z = 0) { const k = this.kam, f = k.s * k.h / (k.h - z); return [this.cx + (x - k.x) * f, this.cy + (y - k.y) * f]; }
    fot(X, Y, z = 0) { const k = this.kam, f = (k.h - z) / k.h / k.s; return [k.x + (X - this.cx) * f, k.y + (Y - this.cy) * f]; }
    /** Hva fingeren peker på i rommet: gulvet, eller en vegg i en høyde */
    peker(X, Y, r, H) {
        const [x, y] = this.fot(X, Y, 0); if (inni(r.plan, x, y)) return { x, y, z: 0, gulv: true };
        const p = hjorner(r.plan); let z = H; for (let i = 60; i >= 0; i--) { const q = this.fot(X, Y, H * i / 60); if (!inni(r.plan, q[0], q[1])) break; z = H * i / 60; }
        const q = this.fot(X, Y, z); let best = null; p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], t = klem((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1], .06, l - .06), u = [a[0] + d[0] * t, a[1] + d[1] * t], v = Math.hypot(q[0] - u[0], q[1] - u[1]); if (!best || v < best.v) best = { v, x: u[0], y: u[1] }; });
        // Ikke midt i en dør: da flyttes den ut til karmen
        for (const w of etasje(etasjer().find(e => e.navn === r.etasje)).vegger) if (w.rom === r.id) { const v = Math.abs((best.x - w.a[0]) * w.n[0] + (best.y - w.a[1]) * w.n[1]), u = (best.x - w.a[0]) * w.d[0] + (best.y - w.a[1]) * w.d[1]; if (v < .02 && u > 0 && u < w.l) for (const o of w.hull) if (u > o.t0 - .16 && u < o.t1 + .16 && z > o.z0 - .1 && z < o.z1 + .1) { const t = (u < (o.t0 + o.t1) / 2 && o.t0 > .3) || o.t1 > w.l - .3 ? o.t0 - .17 : o.t1 + .17; [best.x, best.y] = sted3(w, t, 0); } }
        return { x: best.x, y: best.y, z: Math.round(klem(z, .05, H - .1) * 20) / 20, vegg: true };
    }
    poly(p, z = 0) { const c = this.c; p.forEach(([x, y], i) => { const q = this.pr(x, y, z); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); }
    /** Et felt på en vegg fra u0 til u1 og z0 til z1, eventuelt litt ut fra veggen */
    felt(w, u0, u1, z0, z1, v = 0) { const c = this.c; [[u0, z0], [u1, z0], [u1, z1], [u0, z1]].forEach(([u, z], i) => { const s = sted3(w, u, v), q = this.pr(s[0], s[1], z); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); }
    fyll(farge, lag) { this.c.beginPath(); lag(); this.c.fillStyle = farge; this.c.fill(); }

    gulv(p, type, tint) {
        const c = this.c, [ox, oy] = this.pr(0, 0), m = monster(c, type), s = this.kam.s; c.save(); c.beginPath(); this.poly(p); c.clip();
        const D = this.D; c.setTransform(s / P * D, 0, 0, s / P * D, ox * D, oy * D); const f = ramme([{ plan: { hjorner: p } }]); c.fillStyle = m; c.fillRect(f.x * P, f.y * P, f.b * P, f.d * P); c.setTransform(D, 0, 0, D, 0, 0);
        if (tint) { c.fillStyle = tint; c.fillRect(0, 0, this.W, this.HT); } c.restore();
    }
    vegg(w, H) {
        const k = this.kam, v = (k.x - w.a[0]) * w.n[0] + (k.y - w.a[1]) * w.n[1]; if (v < .02) return; const c = this.c, lys = w.n[1] < -.5 ? -.06 : w.n[1] > .5 ? .1 : w.n[0] > .5 ? .04 : -.02;
        const a = this.pr(...sted3(w, w.l / 2, 0), 0), b = this.pr(...sted3(w, w.l / 2, 0), H), g = c.createLinearGradient(a[0], a[1], a[0] + w.n[0] * ((b[0] - a[0]) * w.n[0] + (b[1] - a[1]) * w.n[1]), a[1] + w.n[1] * ((b[0] - a[0]) * w.n[0] + (b[1] - a[1]) * w.n[1])); g.addColorStop(0, tone(w.farge, lys - .16)); g.addColorStop(1, tone(w.farge, lys + .1));
        c.beginPath(); this.felt(w, 0, w.l, 0, H); for (const o of w.hull) this.felt(w, o.t0, o.t1, o.z0, o.z1); c.fillStyle = g; c.fill('evenodd');
        // Gulvlist mellom dørene
        let t = 0; const dorer = w.hull.filter(o => o.z0 < .1).sort((x, y) => x.t0 - y.t0); for (const o of [...dorer, { t0: w.l, t1: w.l }]) { if (o.t0 - t > .05) this.fyll(TOPP, () => this.felt(w, t, o.t0, 0, .09)); t = o.t1; }
        for (const o of w.hull) {
            const glass = o.type === 'vindu' || (o.type === 'dør' && !o.til && o.t1 - o.t0 > 1.4), himmel = this.natt > .5 ? '#22384a' : '#bfdce0';
            if (o.type === 'dør' && !o.til && !glass) { this.fyll(o.farge || '#8c3b2a', () => this.felt(w, o.t0, o.t1, o.z0, o.z1)); this.fyll(tone(o.farge || '#8c3b2a', .16), () => { this.felt(w, o.t0 + .12, o.t1 - .12, 1.15, o.z1 - .15); this.felt(w, o.t0 + .12, o.t1 - .12, .2, 1); }); }
            if (glass) this.fyll(himmel, () => this.felt(w, o.t0, o.t1, o.z0, o.z1));
            if (o.type === 'åpning') continue;
            const f = .07; this.fyll(KREM, () => { this.felt(w, o.t0 - f, o.t0, o.z0, o.z1 + f); this.felt(w, o.t1, o.t1 + f, o.z0, o.z1 + f); this.felt(w, o.t0, o.t1, o.z1, o.z1 + f); if (glass) { this.felt(w, o.t0 - f, o.t1 + f, o.z0 - .08, o.z0, .05); if (o.t1 - o.t0 > 1.1) this.felt(w, (o.t0 + o.t1) / 2 - .03, (o.t0 + o.t1) / 2 + .03, o.z0, o.z1); } });
        }
    }
    kloss(w, u, k) {
        const c = this.c;
        if (!Array.isArray(k)) { const s = sted3(w, u + k.u, k.v), f = z => this.kam.s * this.kam.h / (this.kam.h - z) * k.r; if (k.z1 - k.z0 > .02) { c.fillStyle = tone(k.f[0] === '#' ? k.f : '#888888', -.22); for (let i = 0; i < 9; i++) { const z = k.z0 + (k.z1 - k.z0) * i / 9, q = this.pr(...s, z); c.beginPath(); c.arc(q[0], q[1], f(z), 0, 7); c.fill(); } } const q = this.pr(...s, k.z1); c.beginPath(); c.arc(q[0], q[1], f(k.z1), 0, 7); c.fillStyle = k.f; c.fill(); return; }
        const [u0, v0, u1, v1, z0, z1, farge] = k, a = sted3(w, u + u0, v0), b = sted3(w, u + u1, v1), x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), K = this.kam, m = d => (farge[0] === '#' ? tone(farge, d) : farge);
        const side = (p, q, d) => { const A = this.pr(...p, z0), B = this.pr(...q, z0), C = this.pr(...q, z1), E = this.pr(...p, z1); c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.lineTo(...C); c.lineTo(...E); c.closePath(); c.fillStyle = m(d); c.fill(); };
        if (z1 - z0 > .015) { if (K.x > x1) side([x1, y0], [x1, y1], -.2); if (K.x < x0) side([x0, y0], [x0, y1], -.26); if (K.y > y1) side([x0, y1], [x1, y1], -.14); if (K.y < y0) side([x0, y0], [x1, y0], -.32); }
        this.fyll(farge, () => this.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z1));
    }
    mobel(o) {
        const c = this.c, [x0, y0, x1, y1] = o.b, m = this.kam.s * .06; // skyggen på gulvet
        if (o.m.hoy) { const a = this.pr(x0, y0), b = this.pr(x1, y1); c.fillStyle = 'rgba(50,25,10,.2)'; c.beginPath(); c.roundRect(a[0] - m, a[1] - m * .4, b[0] - a[0] + 2 * m, b[1] - a[1] + m * 1.8, m); c.fill(); }
        for (const k of o.m.k) this.kloss(o.w, o.u, k);
    }
    /** Fra lengst unna til nærmest: en ting tegnes etter alt den kan stå foran */
    rekkefolge(ting) {
        const K = this.kam, pkt = t => (t.m ? [[t.b[0], t.b[1]], [t.b[2], t.b[1]], [t.b[2], t.b[3]], [t.b[0], t.b[3]]] : [t.a, t.b]);
        const t = ting.map(o => ({ o, p: pkt(o), d: o.m ? Math.hypot((o.b[0] + o.b[2]) / 2 - K.x, (o.b[1] + o.b[3]) / 2 - K.y) : Math.hypot((o.a[0] + o.b[0]) / 2 - K.x, (o.a[1] + o.b[1]) / 2 - K.y) }));
        const side = (w, [x, y]) => (x - w.a[0]) * w.n[0] + (y - w.a[1]) * w.n[1];
        const bak = (a, b) => { // er a bak b?
            if (b.o.m && a.o.m) return a.d > b.d + .01;
            if (!b.o.m) { const v = b.p && a.p.map(p => side(b.o, p)); if (v.every(x => x < .03)) return !v.every(x => x > -.03); if (v.every(x => x > -.03)) return false; }
            if (!a.o.m) { const v = b.p.map(p => side(a.o, p)); if (v.every(x => x > -.03)) return true; }
            return false;
        };
        const ut = [], sett = new Set(), gaa = i => { if (sett.has(i)) return; sett.add(i); for (let j = 0; j < t.length; j++) if (j !== i && !sett.has(j) && bak(t[j], t[i])) gaa(j); ut.push(t[i].o); };
        t.map((x, i) => i).sort((a, b) => t[b].d - t[a].d).forEach(gaa); return ut;
    }
    /** Punktene: stikk og brytere på veggen, lys i taket, resten som det er */
    punkt(p, E, valgt, av) {
        const s = p._s || sted(p); if (!s) return null; const c = this.c, r = S.rom[p.romId], z = Math.min(E.H - .1, hoyde(p) ?? E.H - .5), st = this.kam.s, stor = klem(st / 60, .35, 1.4), t = ting(p);
        let w = null; for (const x of E.vegger) if (x.rom === p.romId) { const v = Math.abs((s[0] - x.a[0]) * x.n[0] + (s[1] - x.a[1]) * x.n[1]), u = (s[0] - x.a[0]) * x.d[0] + (s[1] - x.a[1]) * x.d[1]; if (v < (['Stikkontakt', 'Bryter'].includes(p.type) ? .8 : .3) && u > -.1 && u < x.l + .1 && (!w || v < w.v)) w = { x, v, u: klem(u, .1, x.l - .1) }; }
        let q;
        if (p.type === 'Lys') {
            q = this.pr(s[0], s[1], z); const R = Math.max(5, .17 * st * this.kam.h / (this.kam.h - z)), paa = !av && (p.ny ? this.natt : this.styrke(p.id)) > .5, topp = this.pr(s[0], s[1], E.H || 2.4); c.strokeStyle = BRUN; c.lineWidth = 1.5; c.beginPath(); c.moveTo(...q); if (!E.ute) c.lineTo(...topp); c.stroke();
            if (paa && this.natt < .5) { const g = c.createRadialGradient(...q, R, ...q, R * 5); g.addColorStop(0, 'rgba(255,214,120,.55)'); g.addColorStop(1, 'rgba(255,214,120,0)'); c.fillStyle = g; c.beginPath(); c.arc(...q, R * 5, 0, 7); c.fill(); }
            c.beginPath(); c.arc(q[0], q[1], R, 0, 7); const mork = !paa && !av && !p.ny && this.natt > .5; c.fillStyle = paa ? LAMPE : av ? '#8d8577' : mork ? '#7d8094' : KREM; c.fill(); c.strokeStyle = paa ? '#e59a2d' : mork ? '#565a70' : '#c9995f'; c.lineWidth = Math.max(1.2, R * .16); c.stroke(); c.beginPath(); c.arc(q[0], q[1], R * .34, 0, 7); c.fillStyle = paa ? '#fff6d8' : av ? '#5e574d' : mork ? '#5f6379' : '#f3dca6'; c.fill();
        } else if (t === 'gulvvarme') {
            const rr = { ...r, id: p.romId }, f = ramme([{ plan: r.plan }]); c.save(); c.beginPath(); this.poly(hjorner(rr.plan)); c.clip(); c.strokeStyle = av ? 'rgba(90,80,70,.5)' : 'rgba(196,73,42,.55)'; c.lineWidth = Math.max(1, st * .025); c.lineJoin = 'round'; c.beginPath(); let v = 1; for (let y = f.y + .4; y < f.y + f.d - .3; y += .28) { const a = this.pr(f.x + .35, y), b = this.pr(f.x + f.b - .35, y); if (v > 0) { c.lineTo(...a); c.lineTo(...b); } else { c.lineTo(...b); c.lineTo(...a); } v = -v; } c.stroke(); c.restore(); q = this.pr(s[0], s[1]);
        } else if (w && !E.ute && ['Stikkontakt', 'Bryter', 'Smarthus', 'Annet', 'Ventilasjon'].includes(p.type)) {
            const m = sted3(w.x, w.u, 0), a = .13 * Math.max(1, 46 / st), d = p.type === 'Bryter' ? .75 : 1; q = this.pr(m[0], m[1], z); if (valgt) this.ring(q, 1);
            this.fyll(p.ny ? LAMPE : '#ffffff', () => this.felt(w.x, w.u - a * d, w.u + a * d, z - a, z + a, .02)); c.strokeStyle = 'rgba(40,25,15,.55)'; c.lineWidth = 1; c.stroke();
            if (p.type === 'Stikkontakt') { c.fillStyle = BRUN; for (const g of [-.35, .35]) { const e = sted3(w.x, w.u + a * g, .02), h = this.pr(e[0], e[1], z); c.beginPath(); c.arc(h[0], h[1], Math.max(1.1, a * st * .16), 0, 7); c.fill(); } } else if (p.type === 'Bryter') this.fyll(av ? '#9d8a79' : '#d8cbb5', () => this.felt(w.x, w.u - a * .4, w.u + a * .4, z - a * .6, z + a * .1, .03));
        } else {
            const o = t && E.mobler.find(o => o.p === p.id); q = o ? this.pr(...sted3(o.w, o.u + o.m.b / 2, o.m.d / 2), o.m.k[0][5] || o.m.k[0].z1 || .3) : this.pr(s[0], s[1], t ? .3 : E.ute ? 0 : Math.min(z, 1));
            if (!t || t === 'panelovn' && !w) { const R = 6 * stor + 2; if (p.type === 'Avløp') { c.fillStyle = '#7b8787'; c.beginPath(); c.arc(...q, R, 0, 7); c.fill(); c.strokeStyle = KREM; c.lineWidth = 1.4; c.beginPath(); c.arc(...q, R * .55, 0, 7); c.stroke(); } else { c.fillStyle = p.type === 'Vann' ? '#4f8fa6' : '#ffffff'; c.beginPath(); c.arc(...q, R, 0, 7); c.fill(); c.strokeStyle = BRUN; c.lineWidth = 1.4; c.stroke(); } }
        }
        if (valgt && !(w && ['Stikkontakt', 'Bryter'].includes(p.type) && !E.ute)) this.ring(q); return q;
    }
    ring(q, over) { const c = this.c; c.strokeStyle = LAMPE; c.lineWidth = 4; c.beginPath(); c.arc(q[0], q[1], over ? 23 : 25, 0, 7); c.stroke(); }

    /** Lyset om kvelden: alt mørkt, og et varmt skinn i rommene der en lampe er på */
    mork(E, lamper, styrke = 1, uvisst = []) {
        if (this.natt < .02) return; const l = this.lysl, k = l.getContext('2d'), f = 1 / 3, n = this.natt * styrke, rgb = a => a.map(x => Math.round(255 - (255 - x) * n)); k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = 'source-over'; k.fillStyle = `rgb(${rgb([98, 112, 146])})`; k.fillRect(0, 0, l.width, l.height); k.setTransform(f, 0, 0, f, 0, 0); k.globalCompositeOperation = 'lighten';
        for (const L of lamper) { const q = this.pr(L.x, L.y, 1.1), R = Math.max(3.4, L.r) * this.kam.s * 1.15, g = k.createRadialGradient(q[0], q[1], 0, q[0], q[1], R), ute = E.ute, m = a => `rgb(${rgb(a.map((x, i) => MORKT[i] + (x - MORKT[i]) * L.k))})`; g.addColorStop(0, m([255, 246, 218])); g.addColorStop(.45, m([255, 222, 168])); g.addColorStop(1, m(ute ? MORKT : [112, 104, 118])); k.save(); k.beginPath(); if (ute) k.rect(0, 0, this.W, this.HT); else L.p.forEach(([x, y], i) => { const a = this.pr(x, y, E.H); i ? k.lineTo(...a) : k.moveTo(...a); }); k.closePath(); k.clip(); k.fillStyle = g; k.fillRect(0, 0, this.W, this.HT); k.restore(); }
        // Er det ikke lagt inn noe lys i rommet, vet vi ikke hvordan det er der om kvelden: mykt og varmt, ikke mørkt
        const u = this.styrke('mykt'); k.fillStyle = `rgb(${rgb([240, 205, 168].map((x, i) => MORKT[i] + (x - MORKT[i]) * u))})`; for (const p of uvisst) { k.beginPath(); p.forEach(([x, y], i) => { const a = this.pr(x, y, E.H); i ? k.lineTo(...a) : k.moveTo(...a); }); k.closePath(); k.fill(); }
        const c = this.c; c.save(); c.globalCompositeOperation = 'multiply'; c.imageSmoothingEnabled = true; c.drawImage(l, 0, 0, l.width * 3, l.height * 3); c.restore();
    }
    /** Hele etasjen. rom er rommet man står i, eller null når man ser alt ovenfra. */
    tegn(E, { rom = null, valgt = null, av = null, utkast = null, dempet = null } = {}) {
        const c = this.c; c.setTransform(this.D, 0, 0, this.D, 0, 0); c.fillStyle = E.ute ? '#4f6349' : '#35505c'; c.fillRect(0, 0, this.W, this.HT); if (E.ute) this.uteomrade(E);
        const naer = r => rom === null || rom === r, erAv = p => !!(av && p.kursId === av);
        for (const r of E.e.rom) { const s = slag(r); if (E.ute) { this.gulv(hjorner(r.plan), s.gulv === 'dekk' ? 'dekk' : 'betong'); continue; } this.gulv(hjorner(r.plan), s.gulv); }
        // Dagslys inn på gulvet fra vinduene
        if (this.natt < .95 && !E.ute) for (const w of E.vegger) for (const o of w.hull) if (!o.til && (o.type === 'vindu' || o.t1 - o.t0 > 1.4)) { const r = E.e.rom.find(r => r.id === w.rom), a = this.pr(...sted3(w, (o.t0 + o.t1) / 2, 0)), b = this.pr(...sted3(w, (o.t0 + o.t1) / 2, 2.1)), g = c.createLinearGradient(...a, ...b); g.addColorStop(0, `rgba(255,246,214,${.42 * (1 - this.natt)})`); g.addColorStop(1, 'rgba(255,246,214,0)'); c.save(); c.beginPath(); this.poly(hjorner(r.plan)); c.clip(); c.beginPath(); this.poly([sted3(w, o.t0, 0), sted3(w, o.t1, 0), sted3(w, o.t1 + .35, 2.1), sted3(w, o.t0 - .35, 2.1)]); c.fillStyle = g; c.fill(); c.restore(); }
        for (const u of E.trapper) this.trapp(u, E.H - .1);
        const flate = [], punkter = []; for (const r of E.e.rom) for (const p of punkterI(r.id)) (ting(p) === 'gulvvarme' ? flate : punkter).push(p); for (const p of flate) if (sted(p)) this.punkt(p, E, false, erAv(p));
        for (const o of this.rekkefolge([...E.vegger.filter(w => (this.kam.x - w.a[0]) * w.n[0] + (this.kam.y - w.a[1]) * w.n[1] > .02), ...E.mobler])) o.m ? this.mobel(o) : this.vegg(o, E.H);
        if (!E.ute) this.topper(E, rom);
        const treff = [], tegnP = p => { const a = erAv(p), q = this.punkt(p, E, valgt === p.id, a); if (q) treff.push({ id: p.id, x: q[0], y: q[1] }); };
        const lamper = []; for (const r of E.e.rom) for (const p of punkterI(r.id)) if (p.type === 'Lys' && !erAv(p)) { const s = sted(p); const styrke = this.styrke(p.id); if (s && styrke > 0) lamper.push({ k: styrke, x: s[0], y: s[1], p: hjorner(r.plan), r: Math.sqrt(areal(r.plan)) * .95 }); }
        const mine = punkter.filter(p => naer(p.romId)); mine.filter(p => p.type !== 'Lys').forEach(tegnP); if (this.natt > 0) this.mork(E, lamper, E.ute ? .55 : 1, E.ute ? [] : E.e.rom.filter(r => !punkterI(r.id).some(p => p.type === 'Lys' && (sted(p) || erAv(p)))).map(r => hjorner(r.plan))); mine.filter(p => p.type === 'Lys').forEach(tegnP);
        if (av) for (const p of mine) if (p.kursId === av) { if (p.type !== 'Lys') tegnP(p); const q = treff.findLast(t => t.id === p.id); if (q && valgt !== p.id) { c.strokeStyle = LAMPE; c.lineWidth = 2.5; c.beginPath(); c.arc(q.x, q.y, 13, 0, 7); c.stroke(); } }
        if (utkast) { const q = this.punkt({ ...utkast, _s: [utkast.x, utkast.y], pos: { z: utkast.type === 'Lys' ? undefined : utkast.z }, ny: true }, E, false, false); if (q) { this.ring(q); treff.utkast = q; } }
        return treff;
    }
    topper(E, rom) {
        const c = this.c, f = this.kam.s * this.kam.h / (this.kam.h - E.H); c.lineJoin = 'miter'; c.save(); c.beginPath(); c.rect(-9e3, -9e3, 2e4, 2e4); for (const r of E.e.rom) this.poly(hjorner(r.plan), E.H); c.clip('evenodd');
        c.strokeStyle = TOPP; c.lineWidth = f * .5; c.beginPath(); for (const r of E.e.rom) this.poly(hjorner(r.plan), E.H); c.stroke(); c.restore();
        c.strokeStyle = TOPP; c.lineWidth = Math.max(2, f * .11); c.beginPath(); for (const r of E.e.rom) this.poly(hjorner(r.plan), E.H); c.stroke();
        if (rom) { const r = E.e.rom.find(x => x.id === rom); if (r) { c.save(); c.beginPath(); c.rect(-9e3, -9e3, 2e4, 2e4); this.poly(hjorner(r.plan), E.H); c.clip('evenodd'); c.fillStyle = 'rgba(38,60,70,.72)'; c.globalAlpha = this.demp ?? 1; c.fillRect(0, 0, this.W, this.HT); c.restore(); } }
    }
    trapp(u, H = 0) {
        const c = this.c, [x0, y0, a0 = 0] = u.fra, [x1, y1, a1 = 0] = u.til, l = Math.hypot(x1 - x0, y1 - y0) || 1, d = [(x1 - x0) / l, (y1 - y0) / l], n = [-d[1], d[0]], b = (u.bredde || .9) / 2, N = Math.max(4, Math.round(l / .26)), opp = a1 >= a0, w = { a: [x0 - n[0] * b, y0 - n[1] * b], d, n }, trinn = [];
        for (let i = 0; i < N; i++) { const t = (opp ? i + 1 : N - i) / N, z = Math.min(H, Math.abs(a1 - a0) * t); trinn.push([l * i / N, 0, l * (i + 1) / N, 2 * b, 0, Math.max(.01, z), i % 2 ? '#b98050' : '#a87043']); }
        const naer = k => { const m = sted3(w, (k[0] + k[2]) / 2, b); return Math.hypot(m[0] - this.kam.x, m[1] - this.kam.y); }; for (const k of trinn.sort((a, b) => naer(b) - naer(a))) this.kloss(w, 0, k); c.lineWidth = 1;
    }
    uteomrade(E) {
        const c = this.c; for (const [id, u] of Object.entries(S.uteplasser).sort((a, b) => (a[1].hoyde || 0) - (b[1].hoyde || 0))) { if (u.type === 'trapp') { if (!u.rom && u.fra && u.til) this.trapp(u); continue; } if (!Array.isArray(u.hjorner) || u.hjorner.length < 3) continue; this.gulv(u.hjorner, u.type === 'carport' ? 'betong' : 'dekk'); }
        const hus = etasjer().filter(e => e.navn !== 'Ute' && e.rom.length); if (!hus.length) return; const e = hus[hus.length - 1], q = ramme([{ plan: { hjorner: omriss(e.navn) || (r => [[r.x, r.y], [r.x + r.b, r.y], [r.x + r.b, r.y + r.d], [r.x, r.y + r.d]])(ramme(e.rom)) } }]), t = (S.meta.bygg || {}).tak || {}, u = t.utstikk || .4, a = [q.x - u, q.y - u], b = [q.x + q.b + u, q.y + q.d + u], farge = /^#[0-9a-f]{6}$/i.test(t.farge || '') ? t.farge : TAK;
        if (t.mone === 'y') { const m = (a[0] + b[0]) / 2; this.fyll(tone(farge, .06), () => this.poly([a, [m, a[1]], [m, b[1]], [a[0], b[1]]])); this.fyll(tone(farge, -.14), () => this.poly([[m, a[1]], [b[0], a[1]], b, [m, b[1]]])); } else { const m = (a[1] + b[1]) / 2; this.fyll(tone(farge, -.14), () => this.poly([a, [b[0], a[1]], [b[0], m], [a[0], m]])); this.fyll(tone(farge, .06), () => this.poly([[a[0], m], [b[0], m], b, [a[0], b[1]]])); }
        c.strokeStyle = 'rgba(30,15,8,.28)'; c.lineWidth = 1; c.beginPath(); const langs = t.mone === 'y'; for (let v = (langs ? a[0] : a[1]) + .35; v < (langs ? b[0] : b[1]); v += .35) { const p = this.pr(...(langs ? [v, a[1]] : [a[0], v])), r = this.pr(...(langs ? [v, b[1]] : [b[0], v])); c.moveTo(...p); c.lineTo(...r); } c.stroke();
    }

    /** Huset forfra, etter målene i dataene. Gir hvor hver etasje står på skjermen. */
    fasade(FL, tent) {
        const c = this.c, D = this.D, B = S.meta.bygg || {}, natt = this.natt; c.setTransform(D, 0, 0, D, 0, 0);
        const hus = FL.filter(e => e.navn !== 'Ute'); if (!hus.length) return []; let z = 0;
        const L = hus.map(e => { const b = (B.etasjer || []).find(x => x.navn === e.navn) || {}, g = b.gulv ?? z, hh = b.hoyde ?? 2.4, q = ramme(omriss(e.navn) ? [{ plan: { hjorner: omriss(e.navn) } }] : e.rom); z = g + hh + .3; return { e, g, t: g + hh + .3, q }; });
        const x0 = Math.min(...L.map(l => l.q.x)), x1 = Math.max(...L.map(l => l.q.x + l.q.b)), y1 = Math.max(...L.map(l => l.q.y + l.q.d)), topp = L[L.length - 1], tk = B.tak || {}, dyb = topp.q.d, rh = ['flat'].includes(tk.form) ? .3 : (tk.mone === 'y' ? topp.q.b : dyb) / 2 * Math.tan((tk.vinkel || 25) * Math.PI / 180), Z = topp.t + rh, bunn = Math.min(0, L[0].g);
        const pc = this.W >= 900, venstre = pc ? 136 : 16, hoyre = pc ? 520 : 58, plass = [this.W - venstre - hoyre, this.cyh * 2 - (pc ? 40 : 60)], s = Math.min(plass[0] / (x1 - x0 + 1), plass[1] / (Z - bunn + .6)), X0 = venstre + (plass[0] - s * (x1 - x0)) / 2, Y0 = this.cy + this.cyh - (pc ? 26 : 44), X = x => X0 + (x - x0) * s, Y = y => Y0 - (y - bunn) * s;
        const him = c.createLinearGradient(0, 0, 0, Y(0)); natt > .5 ? (him.addColorStop(0, '#172735'), him.addColorStop(.62, '#3b5568'), him.addColorStop(1, '#a5796a')) : (him.addColorStop(0, '#35505c'), him.addColorStop(1, '#8fb0b6')); c.fillStyle = him; c.fillRect(0, 0, this.W, this.HT); this.landskap(Y(0), s, natt); const R = (a, b, d, e, f) => { c.fillStyle = f; c.fillRect(X(a), Y(e), (d - a) * s, (e - b) * s); };
        const m = f => (natt > .5 ? tone(f, -.36) : f); c.fillStyle = m('#5b6b4b'); c.fillRect(0, Y(0), this.W, this.HT);
        for (const u of Object.values(S.uteplasser)) if (Array.isArray(u.hjorner) && u.type !== 'trapp') { const a = u.hjorner.map(h => h[0]), y = Math.max(...u.hjorner.map(h => h[1])), over = Object.values(S.uteplasser).some(o => o !== u && o.type === 'terrasse' && (o.hoyde || 0) > (u.hoyde || 0) + 1.5); u._ = { a: Math.min(...a), b: Math.max(...a), foran: y > y1 + .3, over }; if (u.type === 'carport' && !over) { R(u._.a, 2.25, u._.b, 2.5, m(TAK)); for (const [x] of u.stolper || []) R(x - .07, 0, x + .07, 2.25, m(TRE)); } }
        const felt = [], skinn = []; if (B.pipe && B.pipe.topp && B.pipe.y < y1) { const p = B.pipe; R(p.x, 0, p.x + p.b, p.topp, m(/^#[0-9a-f]{6}$/i.test(p.farge || '') ? p.farge : '#cfc8bb')); R(p.x - .06, p.topp, p.x + p.b + .06, p.topp + .14, m('#5b6068')); }
        for (const l of L) {
            const fa = (B.fasade || {})[l.e.navn] || {}, mur = fa.type === 'mur' || (!fa.type && /kjeller|sokkel/i.test(l.e.navn)), f = /^#[0-9a-f]{6}$/i.test(fa.farge || '') ? fa.farge : mur ? '#ddd3c1' : KLEDNING; R(l.q.x, l.g - (l === L[0] ? 0 : .02), l.q.x + l.q.b, l.t, m(f));
            c.strokeStyle = 'rgba(25,35,45,.17)'; c.lineWidth = 1; c.beginPath(); if (!mur) { if (fa.type === 'panel') for (let x = l.q.x + .2; x < l.q.x + l.q.b; x += .2) { c.moveTo(X(x), Y(l.g)); c.lineTo(X(x), Y(l.t)); } else for (let y = l.g + .2; y < l.t; y += .2) { c.moveTo(X(l.q.x), Y(y)); c.lineTo(X(l.q.x + l.q.b), Y(y)); } } c.stroke();
            for (const w of etasje(l.e).vegger) if (w.n[1] < -.9) for (const o of w.hull) if (!o.til && o.type !== 'åpning') {
                const a = Math.min(sted3(w, o.t0, 0)[0], sted3(w, o.t1, 0)[0]), b = a + o.t1 - o.t0, z0 = l.g + o.z0, z1 = l.g + o.z1, dor = o.type === 'dør' && b - a < 1.4, lys = natt > .5 && tent(w.rom); R(a - .09, z0 - .09, b + .09, z1 + .09, m(KREM)); R(a, z0, b, z1, dor ? m(/^#[0-9a-f]{6}$/i.test(o.farge || '') ? o.farge : '#8c3b2a') : lys ? lys : natt > .5 ? '#22333f' : '#3d5c69'); if (!dor && b - a > 1.1) R((a + b) / 2 - .04, z0, (a + b) / 2 + .04, z1, m(KREM)); if (dor && lys) R(a + .2, z1 - .7, b - .2, z1 - .2, lys); if (lys && !dor) skinn.push([(a + b) / 2, (z0 + z1) / 2, b - a, l === L[0]]);
            }
            felt.push({ e: l.e.navn, x0: X(l.q.x), x1: X(l.q.x + l.q.b), y0: Y(l.t), y1: Y(l.g) });
        }
        const u = tk.utstikk || .4, tf = m(/^#[0-9a-f]{6}$/i.test(tk.farge || '') ? tk.farge : TAK), q = topp.q; c.fillStyle = tf; c.beginPath();
        if (tk.mone === 'y') { c.fillStyle = m(KLEDNING); c.moveTo(X(q.x), Y(topp.t)); c.lineTo(X(q.x + q.b / 2), Y(Z)); c.lineTo(X(q.x + q.b), Y(topp.t)); c.fill(); c.strokeStyle = tf; c.lineWidth = s * .28; c.beginPath(); c.moveTo(X(q.x - u), Y(topp.t - .15)); c.lineTo(X(q.x + q.b / 2), Y(Z + .1)); c.lineTo(X(q.x + q.b + u), Y(topp.t - .15)); c.stroke(); }
        else { c.rect(X(q.x - u), Y(Z), (q.b + 2 * u) * s, (Z - topp.t + .2) * s); c.fill(); c.strokeStyle = 'rgba(20,10,5,.25)'; c.lineWidth = 1; c.beginPath(); for (let y = topp.t + .1; y < Z; y += .3) { c.moveTo(X(q.x - u), Y(y)); c.lineTo(X(q.x + q.b + u), Y(y)); } c.stroke(); c.fillStyle = 'rgba(20,10,5,.28)'; c.fillRect(X(q.x - u), Y(topp.t - .05), (q.b + 2 * u) * s, .15 * s); }
        for (const t of Object.values(S.uteplasser)) if (t._) { const h = t.hoyde || 0; if (t.type === 'terrasse' && t._.foran && h > .4) { R(t._.a, h - .22, t._.b, h, m('#8a6a52')); for (let x = t._.a; x <= t._.b + .01; x += Math.max(1, (t._.b - t._.a) / 5)) { R(x - .06, h, x + .06, h + .95, m('#8a6a52')); R(x - .07, 0, x + .07, h, m('#75563f')); } R(t._.a, h + .88, t._.b, h + .97, m('#8a6a52')); } delete t._; }
        // Skinnet fra vinduene: rundt ruta, og ut på bakken foran sokkelen
        if (skinn.length) { c.save(); c.globalCompositeOperation = 'lighter'; for (const [x, z, b, nede] of skinn) { const r = (b * .7 + 1.1) * s, g = c.createRadialGradient(X(x), Y(z), 0, X(x), Y(z), r); g.addColorStop(0, 'rgba(255,170,70,.2)'); g.addColorStop(1, 'rgba(255,150,60,0)'); c.fillStyle = g; c.fillRect(X(x) - r, Y(z) - r, r * 2, Math.min(r * 2, Y(0) - Y(z) + r)); if (nede) { c.save(); c.translate(X(x), Y(0)); c.scale(1, .3); const q = c.createRadialGradient(0, 0, 0, 0, 0, r * 1.2); q.addColorStop(0, 'rgba(255,170,80,.3)'); q.addColorStop(1, 'rgba(255,150,60,0)'); c.fillStyle = q; c.fillRect(-r * 1.2, 0, r * 2.4, r * 1.2); c.restore(); } } c.restore(); }
        return felt;
    }
    /** Åsen og trærne bak huset. Oppdiktet, som møblene. */
    landskap(Y, s, natt) {
        const c = this.c, W = this.W, kv = natt > .5; if (kv) { c.fillStyle = '#fdf4e3'; for (let i = 0; i < 46; i++) { const x = (i * 379.3) % 1 * W + (i * 137.51) % W, y = (i * i * 53.7) % (Y * .55); c.globalAlpha = .18 + (i * 7 % 10) / 22; c.fillRect(x % W, y, i % 7 ? 1.5 : 2.5, i % 7 ? 1.5 : 2.5); } c.globalAlpha = 1; }
        c.fillStyle = kv ? '#33495a' : '#7c9da5'; c.beginPath(); c.moveTo(0, Y); for (let x = 0; x <= W; x += 12) c.lineTo(x, Y - s * (1.5 + .9 * Math.sin(x / s / 7 + 1) + .4 * Math.sin(x / s / 2.7))); c.lineTo(W, Y); c.fill();
        c.fillStyle = kv ? '#223544' : '#56757a'; c.beginPath(); for (let i = 0, x = -s; x < W + s; i++) { const h = s * (1.5 + (i * 37 % 10) / 5), b = h * .21; c.moveTo(x - b, Y); c.lineTo(x, Y - h); c.lineTo(x + b, Y); x += b * (1.3 + (i * 13 % 7) / 5); } c.fill();
    }
}
/** Bildet av en ting i skuffen */
export function ikon(l, type) {
    const c = l.getContext('2d'); l.width = l.height = 132; c.translate(66, 66); c.lineWidth = 6; c.strokeStyle = BRUN; c.fillStyle = '#fff';
    const R = (x, y, b, h, r = 10) => { c.beginPath(); c.roundRect(x, y, b, h, r); c.fill(); c.stroke(); };
    if (type === 'Stikkontakt') { R(-48, -48, 96, 96, 16); c.fillStyle = BRUN; for (const x of [-17, 17]) { c.beginPath(); c.arc(x, 0, 9, 0, 7); c.fill(); } } else if (type === 'Lys') { c.beginPath(); c.moveTo(0, -56); c.lineTo(0, -20); c.stroke(); c.fillStyle = LAMPE; c.beginPath(); c.moveTo(-46, 30); c.arc(0, 26, 46, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); } else if (type === 'Bryter') { R(-36, -50, 72, 100, 14); c.fillStyle = '#d8cbb5'; R(-16, -30, 32, 34, 5); } else if (type === 'Apparat') { R(-44, -52, 88, 104, 8); c.beginPath(); c.arc(0, 12, 24, 0, 7); c.stroke(); c.beginPath(); c.moveTo(-30, -34); c.lineTo(8, -34); c.stroke(); } else { R(-56, -32, 112, 64, 8); c.beginPath(); for (let x = -34; x < 40; x += 22) { c.moveTo(x, -14); c.lineTo(x, 14); } c.stroke(); }
}
