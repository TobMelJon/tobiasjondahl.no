// Felles for forslagene: henter huset og regner på det. Ingenting herfra skrives noe sted.
//
// Er noen logget inn i husappen på denne enheten, leses huset deres (bare lesing). Ellers, og med ?demo, brukes eksempelhuset.
// Det som legges inn i et forslag, ligger bare i minnet og er borte når siden lukkes.
import { demoData } from '../js/demo-data.js';
import { SUPABASE_URL } from '../../slektstre/config.js';

const SAMLINGER = ['meta', 'skap', 'kurser', 'rom', 'punkter', 'apninger', 'uteplasser', 'saker', 'vedlikehold', 'nett', 'nettmal', 'dokumenter'];
export const TYPER = ['Stikkontakt', 'Lys', 'Bryter', 'Apparat', 'Varme', 'Vann', 'Avløp', 'Ventilasjon', 'Smarthus', 'Annet'];
export const EL = new Set(TYPER.slice(0, 5));
export const HOYDE = { Stikkontakt: .3, Bryter: 1.1 };
const ETASJER = ['Kjeller / sokkel', '1. etasje', '2. etasje', 'Loft', 'Ute', 'Ikke plassert'];
const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];

export const S = Object.fromEntries(SAMLINGER.map(c => [c, {}]));
export const hus = { demo: true, melding: '', bruker: null, styr: false }; // bruker og styr: hvem som er logget inn, og om de kan endre. Homey-nøkkelen brukes bare for dem (se hvem() i smart.js)
export const LAGRES_IKKE = 'Dette er et forslag. Det du legger inn, blir ikke lagret.';

/* ---------- Henting ---------- */
const innlogget = () => { try { return !!SUPABASE_URL && Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)); } catch { return false; } };
/* Bare kjente samlinger, og ingen rad med et navn alle objekter har fra før (__proto__, constructor …) */
const fyll = rader => { for (const c of SAMLINGER) S[c] = {}; for (const r of rader) if (SAMLINGER.includes(r.samling) && r.data && typeof r.id === 'string' && !(r.id in Object.prototype)) S[r.samling][r.id] = r.data; };

export async function hentHuset() {
    if (!new URLSearchParams(location.search).has('demo') && innlogget()) {
        try {
            const { lagApi } = await import('../js/api.js'), api = await lagApi();
            let bruker = null, rader = null, rolle = null;
            try { bruker = await api.hentBruker(); if (bruker) { rader = (await api.hent(0)).rader; rolle = ((await api.start().catch(() => null)) || {}).rolle || null; } } catch (e) {
                // Uten nett: kopien husappen har på enheten
                const lokal = api.lokalBruker(), { lesKopi } = await import('../js/kopi.js'), k = lokal && await lesKopi(lokal.id);
                if (!k) throw e;
                bruker = lokal; rader = k.rader; rolle = k.rolle || null; hus.melding = 'Uten nett. Du ser huset slik det var sist.';
            }
            if (rader && rader.length) { fyll(rader); Object.assign(hus, { demo: false, bruker: bruker.id, styr: !!rolle && rolle !== 'leser' }); return hus; }
        } catch { hus.melding = 'Fikk ikke hentet huset ditt, så dette er eksempelhuset.'; }
    }
    const d = demoData();
    for (const c of SAMLINGER) S[c] = d[c] || {};
    hus.demo = true;
    return hus;
}

/* ---------- Oppslag ---------- */
export const liste = c => Object.entries(S[c]).map(([id, d]) => ({ id, ...d }));
const navnSort = (a, b) => String(a.navn || '').localeCompare(String(b.navn || ''), 'nb');
const nbf = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 1 }), nbf2 = new Intl.NumberFormat('nb-NO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const nb = x => nbf.format(x), nb2 = x => nbf2.format(x);
export const kortEtasje = e => { const d = String(e || '').split('/').pop().trim(); return d.charAt(0).toUpperCase() + d.slice(1); };
export const husNavn = () => ((S.meta.hus || {}).navn || 'Huset');

export const nr = k => String(k.nr == null ? '' : k.nr).trim();
export const kursNavn = k => k.navn || (nr(k) ? 'Kurs ' + nr(k) : 'Kurs uten navn');
export const sikring = k => (!k.ampere ? 'ukjent sikring' : /^[BCD]$/.test(k.kar) ? k.kar + k.ampere : k.ampere + ' A');
export const jord = k => (k.jord === 'ja' ? 'jordet' : k.jord === 'nei' ? 'uten jord' : 'jord ukjent');
/** Alle kursene, skap for skap, i den rekkefølgen de står */
export function kurser() {
    const tall = k => { const m = /^\d+/.exec(nr(k)); return m ? +m[0] : 1e9; };
    const skap = liste('skap').sort((a, b) => (a.sort || 0) - (b.sort || 0) || navnSort(a, b)).map(s => s.id), i = k => { const n = skap.indexOf(k.skapId); return n < 0 ? 99 : n; };
    return liste('kurser').sort((a, b) => i(a) - i(b) || (a.status === 'planlagt') - (b.status === 'planlagt') || tall(a) - tall(b) || navnSort(a, b));
}
export function last(id) {
    const p = liste('punkter').filter(x => x.kursId === id), w = p.reduce((a, x) => a + (x.watt > 0 ? +x.watt : 0), 0), k = S.kurser[id] || {}, a = w / 230;
    return { w, a, n: p.length, punkter: p, del: k.ampere ? a / k.ampere : 0, niva: !k.ampere || !w ? '' : a > k.ampere ? 'over' : a > .8 * k.ampere ? 'nær' : 'ok' };
}
const KABEL_MAKS = { 1.5: 13, 2.5: 16, 4: 25, 6: 32, 10: 50, 16: 63 };
export const kabelTynn = k => !!(k.ampere && KABEL_MAKS[k.tverrsnitt] && k.ampere > KABEL_MAKS[k.tverrsnitt]);

export const rom = id => (S.rom[id] ? { id, ...S.rom[id] } : null);
export const punkterI = id => liste('punkter').filter(p => p.romId === id).sort((a, b) => TYPER.indexOf(a.type) - TYPER.indexOf(b.type) || navnSort(a, b));
export const sakerI = id => liste('saker').filter(s => s.status !== 'løst' && (id === undefined || s.romId === id)).sort((a, b) => ['kritisk', 'høy', 'middels', 'lav'].indexOf(a.alvor) - ['kritisk', 'høy', 'middels', 'lav'].indexOf(b.alvor));
export const harPlan = r => !!r.plan && ['x', 'y', 'b', 'd'].every(k => typeof r.plan[k] === 'number' && isFinite(r.plan[k])) && r.plan.b > 0 && r.plan.d > 0;

/** Etasjene som har rom, nedenfra og opp */
export function etasjer() {
    const navn = [...new Set(liste('rom').map(r => r.etasje || 'Ikke plassert'))], i = e => { const n = ETASJER.indexOf(e); return n < 0 ? 4.5 : n; };
    return navn.sort((a, b) => i(a) - i(b)).map(e => {
        const alle = liste('rom').filter(r => (r.etasje || 'Ikke plassert') === e).sort(navnSort);
        return { navn: e, kort: kortEtasje(e), rom: alle.filter(harPlan), uten: alle.filter(r => !harPlan(r)) };
    });
}
export const etasjerMedPlan = () => etasjer().filter(e => e.rom.length);

/* ---------- Geometri, i meter på arket ---------- */
export const hjorner = q => (Array.isArray(q.hjorner) && q.hjorner.length > 2 ? q.hjorner : [[q.x, q.y], [q.x + q.b, q.y], [q.x + q.b, q.y + q.d], [q.x, q.y + q.d]]);
export const areal = q => { const p = hjorner(q); return Math.abs(p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0)) / 2; };
export function inni(q, x, y) { const p = hjorner(q); let ut = false; p.forEach(([a, b], i) => { const [c, d] = p[(i + 1) % p.length]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) ut = !ut; }); return ut; }
/** Et sted godt inne i rommet, også når det har hakk */
export function midten(q) {
    const c = [q.x + q.b / 2, q.y + q.d / 2]; let best = c, b = -1;
    for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
        const x = q.x + q.b * i / 12, y = q.y + q.d * j / 12; if (!inni(q, x, y)) continue;
        const v = Math.min(...hjorner(q).map((_, k) => { const [d] = tilVegg(q, k, x, y); return d; })) - .05 * Math.hypot(x - c[0], y - c[1]);
        if (v > b) { b = v; best = [x, y]; }
    }
    return best;
}
const tilVegg = (q, i, x, y) => { const p = hjorner(q), [a, b] = p[i], [c, d] = p[(i + 1) % p.length], l2 = (c - a) ** 2 + (d - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l2)), u = a + t * (c - a), v = b + t * (d - b); return [Math.hypot(x - u, y - v), u, v, t * Math.sqrt(l2), Math.sqrt(l2)]; };
/** Nærmeste vegg: hvor langt unna, stedet på veggen, og avstanden til det nærmeste hjørnet */
export function vegg(q, x, y) {
    let best = null;
    hjorner(q).forEach((_, i) => { const [d, u, v, langs, l] = tilVegg(q, i, x, y); if (!best || d < best.d) best = { i, d, x: u, y: v, langs, l, hjorne: Math.min(langs, l - langs) }; });
    return best;
}
export const romVed = (e, x, y) => e.rom.find(r => inni(r.plan, x, y)) || null;
/** Punktets sted på arket, eller null når det ikke er satt */
export function sted(p) {
    if (!p.pos || typeof p.pos.x !== 'number' || typeof p.pos.y !== 'number') return null;
    const u = p.uteplassId && S.uteplasser[p.uteplassId]; let q = null;
    if (u && Array.isArray(u.hjorner) && u.hjorner.length) { const X = u.hjorner.map(h => h[0]), Y = u.hjorner.map(h => h[1]); q = { x: Math.min(...X), y: Math.min(...Y), b: Math.max(...X) - Math.min(...X), d: Math.max(...Y) - Math.min(...Y) }; }
    else { const r = S.rom[p.romId]; if (r && harPlan(r)) q = r.plan; }
    return q ? [q.x + p.pos.x * q.b, q.y + p.pos.y * q.d] : null;
}
export const hoyde = p => (p.pos && typeof p.pos.z === 'number' ? p.pos.z : p.type === 'Lys' ? null : HOYDE[p.type] ?? .8);
export const posI = (q, x, y, z) => ({ x: Math.round((x - q.x) / q.b * 1000) / 1000, y: Math.round((y - q.y) / q.d * 1000) / 1000, ...(z == null ? {} : { z }) });
export const ramme = l => { const p = l.flatMap(r => hjorner(r.plan || r)), x = p.map(q => q[0]), y = p.map(q => q[1]); return { x: Math.min(...x), y: Math.min(...y), b: Math.max(...x) - Math.min(...x), d: Math.max(...y) - Math.min(...y) }; };
export const apningerI = e => liste('apninger').filter(a => a.etasje === e && ['x1', 'y1', 'x2', 'y2'].every(k => typeof a[k] === 'number'));
/** Yttersiden av etasjen, når den er kjent */
export const omriss = e => { const o = (((S.meta.bygg || {}).omriss) || {})[e]; return Array.isArray(o) && o.length > 2 ? o : null; };
export const takhoyde = r => (r.plan && r.plan.hoyde) || ((((S.meta.bygg || {}).etasjer) || []).find(e => e.navn === r.etasje) || {}).hoyde || 2.4;

/* ---------- Vedlikehold ---------- */
const dato = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
export const visDato = s => { const d = dato(s); return d ? `${d.getDate()}. ${MND[d.getMonth()].slice(0, 3)} ${d.getFullYear()}` : ''; };
/** Faste oppgaver med dager igjen til fristen, de som haster først. Samme regler som i husappen, litt forenklet. */
export function oppgaver() {
    const naa = new Date(); naa.setHours(0, 0, 0, 0);
    return liste('vedlikehold').filter(t => !t.engang && !t.forslag).map(t => {
        const n = Math.round(+t.antall) || 0, sist = (t.historikk || []).map(x => dato(x.dato)).filter(Boolean).sort((a, b) => b - a)[0];
        let f = null;
        if (n && sist) {
            f = new Date(sist);
            if (t.enhet === 'uker') f.setDate(f.getDate() + 7 * n); else if (t.enhet === 'måneder') f.setMonth(f.getMonth() + n); else f.setFullYear(f.getFullYear() + n);
            if (t.maaned && (t.enhet || 'år') === 'år') { if (f.getMonth() + 1 - t.maaned > 6) f.setFullYear(f.getFullYear() + 1); else if (t.maaned - f.getMonth() - 1 > 6) f.setFullYear(f.getFullYear() - 1); f.setMonth(t.maaned, 0); }
        } else if (n === 1 && t.maaned) { f = new Date(naa.getFullYear(), t.maaned, 0); if (f < naa) f.setFullYear(f.getFullYear() + 1); }
        const d = f ? Math.round((f - naa) / 864e5) : null, vindu = Math.max(7, Math.min(90, (t.enhet === 'uker' ? 7 : t.enhet === 'måneder' ? 30 : 365) * n * .15));
        return { ...t, d, niva: d == null ? '' : d < 0 ? 'forfalt' : d <= vindu ? 'snart' : 'senere' };
    }).sort((a, b) => (a.d ?? 1e6) - (b.d ?? 1e6));
}
const tid = n => (n === 1 ? '1 dag' : n < 14 ? n + ' dager' : n < 60 ? Math.round(n / 7) + ' uker' : n < 730 ? Math.round(n / 30.44) + ' måneder' : Math.round(n / 365.25) + ' år');
export const fristTekst = o => (o.d == null ? 'ingen frist' : o.d < 0 ? tid(-o.d) + ' over fristen' : o.d === 0 ? 'i dag' : 'om ' + tid(o.d));

/* ---------- Det man legger inn, bare i minnet ---------- */
const lyttere = new Set(), angre = [];
export const vedEndring = f => { lyttere.add(f); };
const meld = () => lyttere.forEach(f => f());
let teller = 0;
/** Nytt punkt. Gir id-en. */
export function leggInn({ navn, romId, type, kursId = '', pos = null }) {
    const id = 'ny' + ++teller;
    S.punkter = { ...S.punkter, [id]: { navn: navn || type, romId, type, kursId, bekreftet: false, watt: null, notat: '', ...(pos ? { pos } : {}), ny: true } };
    angre.push(() => { const { [id]: _, ...resten } = S.punkter; S.punkter = resten; });
    meld();
    return id;
}
export function endrePunkt(id, felt) {
    const f = S.punkter[id]; if (!f) return;
    S.punkter = { ...S.punkter, [id]: { ...f, ...felt } }; angre.push(() => { S.punkter = { ...S.punkter, [id]: f }; }); meld();
}
export const kanAngre = () => angre.length;
export function angreSiste() { const f = angre.pop(); if (f) { f(); meld(); } }

/* ---------- Små hjelpere ---------- */
/** Lager et element. Tekst settes alltid som tekst, aldri som HTML. */
export function h(tag, felt, ...barn) {
    const SVG = /^(svg|g|path|line|circle|rect|text|tspan|polyline|polygon|defs|pattern|clipPath|use|ellipse|title|marker|linearGradient|radialGradient|stop|mask)$/.test(tag);
    const el = SVG ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(felt || {})) {
        if (v == null || v === false) continue;
        if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'text') el.textContent = v; else if (k === 'value') el.value = v; else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : el.style[a] = b; else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...barn.flat(Infinity).filter(x => x != null && x !== false));
    return el;
}
export const demoLenke = new URLSearchParams(location.search).has('demo') ? '?demo' : '';
