// Hele huset på ett ark: etasjene, snittet og kursfortegnelsen. Man zoomer i stedet for å bytte side.
import { S, hus, hentHuset, LAGRES_IKKE, EL, etasjerMedPlan, liste, kurser, last, nr, kursNavn, sikring, jord, kabelTynn, punkterI, sakerI, oppgaver, fristTekst, hjorner, areal, inni, midten, vegg, sted, posI, ramme, apningerI, omriss, takhoyde, hoyde, HOYDE, husNavn, kortEtasje, nb, nb2, leggInn, vedEndring, angreSiste, h } from '../felles.js';

const $ = id => document.getElementById(id), klem = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), bland = (a, b, t) => a + (b - a) * t;
const PAPIR = '#f3f4f0', STREK = '#18222c', SVAK = '#5a6670', ROD = '#c92f17', LYS = '#c3cac9';
const rolig = matchMedia('(prefers-reduced-motion: reduce)');
await hentHuset();
await document.fonts.load('400 16px "National Park"'); await document.fonts.load('700 16px "National Park"');
const lerret = $('ark'), c = lerret.getContext('2d'), lag = $('merknader'), blyant = $('blyant');
let W, H, T, pc, D; // T er høyden på tittelfeltet, D er skjermens tetthet

/* ---------- Arket: ruter side om side, i meter ---------- */
const bygg = S.meta.bygg || {}, YV = bygg.yttervegg || .2, IV = bygg.innervegg || .1;
const F = etasjerMedPlan(), ute = liste('uteplasser').filter(u => Array.isArray(u.hjorner) && u.hjorner.length > 2);
const R = ramme([...F.flatMap(f => f.rom), ...F.filter(f => omriss(f.navn)).map(f => ({ plan: { hjorner: omriss(f.navn) } })), ...(F.some(f => f.navn === 'Ute') ? ute.map(u => ({ plan: { hjorner: u.hjorner } })) : [])]);
F.reverse().sort((a, b) => (a.navn === 'Ute') - (b.navn === 'Ute')); // øverst først, og ute til slutt
const MARG = { v: 2.5, h: 1.3, o: 2.3, n: 3 }, RB = R.b + MARG.v + MARG.h, RH = R.d + MARG.o + MARG.n;
const hoyder = (bygg.etasjer || []).filter(e => typeof e.gulv === 'number' && e.hoyde > 0);
const ruter = [...F.map(f => ({ slag: 'etasje', navn: f.navn, kort: f.kort, f })), ...(hoyder.length && F.some(f => f.navn !== 'Ute') ? [{ slag: 'snitt', navn: 'Snitt', kort: 'Snitt' }] : []), { slag: 'kurser', navn: 'Kurser', kort: 'Kurser' }];
/* Romnavnet flyttes litt når det sitter et punkt midt i rommet */
const flyttNavn = () => { for (const f of F) for (const r of f.rom) { const ps = punkterI(r.id).map(sted).filter(Boolean), fri = d => inni(r.plan, r.midt[0], r.midt[1] + d) && inni(r.plan, r.midt[0], r.midt[1] + d + .5) && !ps.some(([x, y]) => Math.abs(x - r.midt[0]) < 1.1 && y - r.midt[1] - d > -.75 && y - r.midt[1] - d < .95); r.ned = [0, .8, -1, 1.2, -1.5].find(fri) || 0; } };
let K = [], ARK = { b: 1, h: 1 }, KOL = null;
const leggUt = () => {
    const finn = (n, ekstra) => { let best = null; for (let k = 1; k <= n; k++) { const r = Math.ceil(n / k), s = Math.min(W / ((k + ekstra) * RB), (H - T) / (r * RH)); if (!best || s > best.s) best = { s, k, r }; } return best; };
    let best = finn(ruter.length, 0); const linjer = K.length + new Set(K.map(k => k.skapId)).size, trengs = linjer * .92 + 1.1 + 2, siste = ruter[ruter.length - 1];
    // Er det mange kurser, får fortegnelsen en egen kolonne på PC, og går lenger ned på telefon
    const egen = pc && trengs > RH && (RH - 1.1 - MARG.n) / linjer * best.s < 16; if (egen) best = finn(ruter.length - 1, 1);
    // På telefon står etasjene under hverandre i full bredde. Uteplanen, snittet og kursene ligger ved siden av, på samme ark.
    const inne = ruter.filter(r => r.f && r.navn !== 'Ute'); KOL = null; if (!pc && inne.length) {
        const q = inne.map(r => ramme(r.f.rom)), b = Math.max(...q.map(a => a.b)) + 1.3; let y = 0; inne.forEach((r, i) => { r.x = 0; r.y = y; r.b = b; r.h = q[i].d + 2; r.ox = .65 - Math.min(...q.map(a => a.x)); r.oy = y + .5 - q[i].y; r.ty = y + .5 + q[i].d + .78; y += r.h; }); KOL = { b, d: y };
        let z = 0; for (const r of ruter) if (!inne.includes(r)) { r.b = RB; r.x = b + 1; r.y = z; r.h = r === siste ? Math.max(RH, linjer * .74 + 3) : RH; r.ty = null; r.ox = r.x + MARG.v - R.x; r.oy = r.y + MARG.o - R.y; z += r.h; }
        ARK = { x: 0, y: 0, b: b + 1 + RB, d: Math.max(y, z) }; return;
    }
    ruter.forEach((r, i) => { r.b = RB; r.ty = null; r.x = i % best.k * RB; r.y = Math.floor(i / best.k) * RH; r.h = RH; r.ox = r.x + MARG.v - R.x; r.oy = r.y + MARG.o - R.y; });
    if (egen) { siste.x = best.k * RB; siste.y = 0; siste.h = best.r * RH; } else if (!pc) siste.h = Math.max(RH, linjer * .74 + 3);
    ARK = { x: 0, y: 0, b: (best.k + (egen ? 1 : 0)) * RB, d: Math.max(best.r * RH, siste.y + siste.h) };
};
const ruteFor = e => ruter.find(r => r.navn === e), ruteMed = id => ruter.find(r => r.f && r.f.rom.some(x => x.id === id));
const F0 = F.filter(f => f.navn !== 'Ute').pop(); // nederste etasje, som skygge på uteplanen
for (const f of F) for (const r of f.rom) r.midt = midten(r.plan);

/* ---------- Kamera ---------- */
let kam = { x: 0, y: 0, s: 1 }, ferd = null; // x, y er midten av den ledige flaten
const tilS = (x, y) => [(x - kam.x) * kam.s + W / 2, (y - kam.y) * kam.s + (H - T) / 2], fraS = (x, y) => [(x - W / 2) / kam.s + kam.x, (y - (H - T) / 2) / kam.s + kam.y];
const pass = (q, i) => { const s = Math.min((W - i.v - i.h) / q.b, (H - T - i.o - i.n) / q.d, 210); return { s, x: q.x + q.b / 2 + (i.h - i.v) / 2 / s, y: q.y + q.d / 2 + (i.n - i.o) / 2 / s }; };
/** Jevn ferd over arket (van Wijk): løfter seg litt når det er langt å gå */
const reis = (til, straks) => {
    if (straks || rolig.matches) { kam = til; ferd = null; tegn(); etterFerd(); return; }
    const a = { ...kam }, w0 = W / a.s, w1 = W / til.s, dx = til.x - a.x, dy = til.y - a.y, d = Math.hypot(dx, dy), rho = 1.35, r2 = rho * rho;
    let L, i;
    if (d < 1e-3) { const k = w1 < w0 ? -1 : 1; L = Math.abs(Math.log(w1 / w0)) / rho; i = s => [0, w0 * Math.exp(k * rho * s)]; }
    else {
        const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d * d) / (2 * w0 * r2 * d), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d * d) / (2 * w1 * r2 * d), q = b => Math.log(-b + Math.sqrt(b * b + 1)), p0 = q(b0), p1 = q(b1);
        L = (p1 - p0) / rho; i = s => [w0 * (Math.cosh(p0) * Math.tanh(rho * s + p0) - Math.sinh(p0)) / r2 / d, w0 * Math.cosh(p0) / Math.cosh(rho * s + p0)];
    }
    if (L < .004) { kam = til; tegn(); etterFerd(); return; }
    lag.classList.add('borte');
    ferd = { a, til, dx, dy, i, L, t: 0, varer: klem(.34 + L * .26, .4, 1.15), naa: performance.now() }; requestAnimationFrame(gaa);
};
const gaa = naa => {
    if (!ferd) return; const f = ferd; f.t = Math.min(1, f.t + Math.min(.05, (naa - f.naa) / 1000) / f.varer); f.naa = naa;
    const e = f.t < .5 ? 4 * f.t ** 3 : 1 - (2 - 2 * f.t) ** 3 / 2, [u, w] = f.i(e * f.L);
    kam = f.t >= 1 ? f.til : { x: f.a.x + f.dx * u, y: f.a.y + f.dy * u, s: W / w }; tegn();
    if (f.t >= 1) { ferd = null; etterFerd(); } else requestAnimationFrame(gaa);
};

/* ---------- Hva som er valgt ---------- */
let v = { e: null, r: null, k: null, p: null }, tegner = false, utkast = null, sagt = '';
const les = () => { const a = new URLSearchParams(location.hash.slice(1)), g = n => a.get(n) || null; v = { e: g('e'), r: S.rom[g('r')] ? g('r') : null, k: S.kurser[g('k')] ? g('k') : null, p: S.punkter[g('p')] ? g('p') : null }; if (v.r) v.e = (ruteMed(v.r) || {}).navn || null; if (!ruteFor(v.e)) v.e = v.r = null; };
const skrivAdresse = erstatt => { const a = new URLSearchParams(); for (const n in v) if (v[n]) a.set(n, v[n]); const til = '#' + a; if (til !== (location.hash || '#')) history[erstatt ? 'replaceState' : 'pushState'](null, '', til); };
const flest = k => { const n = {}; for (const p of last(k).punkter) if (sted(p) && ruteMed(p.romId)) { const e = ruteMed(p.romId).navn; n[e] = (n[e] || 0) + 1; } return n; };
const velg = (nytt, { bli = false } = {}) => { aapen = null; sagt = nytt.sagt || ''; delete nytt.sagt; if (nytt.k && !nytt.e) { const n = flest(nytt.k); nytt.e = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 'Kurser'; } v = { ...v, ...nytt }; skrivAdresse(bli); vis(); if (bli) { tegn(); etterFerd(); } else reis(maalet()); };
addEventListener('popstate', () => { sagt = ''; if (utkast) avbryt(); les(); vis(); reis(maalet()); });

const erMed = p => EL.has(p.type) || p.kursId;
const iBilde = () => { // punktene som får merknad
    if (v.k && !v.r) return last(v.k).punkter.filter(p => sted(p) && (!v.e || (S.rom[p.romId] || {}).etasje === v.e) && ruteMed(p.romId));
    if (v.r) return punkterI(v.r).filter(p => sted(p));
    return [];
};
/** Kameraet til det som er valgt. Setter av plass til merknadene rundt. */
const maalet = () => {
    const ps = iBilde(), side = pc ? 268 : 14;
    if (v.r) {
        const u = ruteMed(v.r), q = ramme([u.f.rom.find(x => x.id === v.r)]), m = q.y + q.d / 2, n = pc ? 0 : ps.filter(p => sted(p)[1] < m).length, uten = punkterI(v.r).length - ps.length;
        const o = pc ? 50 : 34 + Math.min(n, 8) * 25 + sakerI(v.r).length * 30, b = pc ? 50 : 26 + Math.min(ps.length - n, 9) * 25 + (uten ? 44 : 0);
        return pass({ x: q.x + u.ox, y: q.y + u.oy, b: q.b, d: q.d }, { v: side + 10, h: side + 10, o: Math.min(o, (H - T) * .4), n: Math.min(b, (H - T) * .45) });
    }
    if (v.k && ps.length && v.e) {
        const u = ruteFor(v.e), q = ramme(u.f.rom), m = q.y + q.d / 2, n = ps.filter(p => sted(p)[1] < m).length;
        return pass({ x: q.x + u.ox, y: q.y + u.oy, b: q.b, d: q.d }, pc ? { v: 230, h: 230, o: 50, n: 60 } : { v: 16, h: 16, o: 36 + Math.min(n, 9) * 25, n: 60 + Math.min(ps.length - n, 9) * 25 });
    }
    const u = ruteFor(v.e);
    if (u && u.f && v.e !== 'Ute') { const q = ramme(u.f.rom), n = sakerI().filter(x => u.f.rom.some(r => r.id === x.romId)).length; return pass({ x: q.x + u.ox - 1.9, y: q.y + u.oy - 1.9, b: q.b + 2.3, d: q.d + 3.4 }, pc ? { v: 40, h: 40, o: 10, n: 10 + n * 25 } : { v: 2, h: 8, o: 6, n: 40 + n * 25 }); }
    if (u) return pass({ x: u.x, y: u.y, b: RB, d: u.slag === 'kurser' ? 1.6 + radH() * (K.length + new Set(K.map(k => k.skapId)).size) + .8 : RH }, pc ? { v: 40, h: 40, o: 10, n: 4 } : { v: 0, h: 0, o: 4, n: 4 });
    if (KOL) { const hh = H - T, liste = merkPaaArket().length * 26 + 14, s = klem((hh - liste - 8) / KOL.d, W / KOL.b * .74, W / KOL.b), hoy = KOL.d * s + liste, topp = Math.max(8, (hh - hoy) / 2); return { s, x: KOL.b / 2, y: (hh / 2 - topp) / s }; }
    return pass(ARK, pc ? { v: 10, h: 10, o: 0, n: 0 } : { v: 4, h: 4, o: 0, n: merkPaaArket().length * 26 });
};

/* ---------- Tegningen ---------- */
const linje = (x1, y1, x2, y2) => { c.beginPath(); c.moveTo(...tilS(x1, y1)); c.lineTo(...tilS(x2, y2)); c.stroke(); };
const sti = (p, ox, oy, start = true) => { if (start) c.beginPath(); p.forEach(([x, y], i) => { const q = tilS(x + ox, y + oy); i ? c.lineTo(...q) : c.moveTo(...q); }); c.closePath(); };
const tekst = (t, x, y, { str = 14, vekt = 400, farge = STREK, just = 'center', snu = false, grunn = true } = {}) => {
    c.save(); c.translate(x, y); if (snu) c.rotate(-Math.PI / 2); c.font = `${vekt} ${str}px "National Park", sans-serif`; c.textAlign = just; c.textBaseline = 'middle';
    if (grunn) { c.strokeStyle = PAPIR; c.lineWidth = 5; c.lineJoin = 'round'; c.strokeText(t, 0, 0); } c.fillStyle = farge; c.fillText(t, 0, 0); c.restore();
};
const romVed = (f, x, y) => f.rom.find(r => inni(r.plan, x, y));
/* Åpningene ligger i veggen: finn om det er ytter- eller innervegg, hvilken vei som er ut, og midten av veggen */
const vind = new Map();
const iVegg = (f, a, id) => {
    if (vind.has(id)) return vind.get(id);
    const l = Math.hypot(a.x2 - a.x1, a.y2 - a.y1) || 1, ux = (a.x2 - a.x1) / l, uy = (a.y2 - a.y1) / l, mx = (a.x1 + a.x2) / 2, my = (a.y1 + a.y2) / 2; let nx = -uy, ny = ux;
    let A = romVed(f, mx + nx * .4, my + ny * .4), B = romVed(f, mx - nx * .4, my - ny * .4); if (A && !B) { nx = -nx; ny = -ny; [A, B] = [B, A]; } // n peker ut
    const ytre = !A || !B, kant = Math.min(...f.rom.map(r => vegg(r.plan, mx, my).d)), t = ytre ? YV : IV, skift = ytre && kant < .04 ? t / 2 : 0;
    const gang = r => !r || /gang|trapp|hall/i.test(r.navn || ''), inn = ytre ? -1 : gang(A) && !gang(B) ? -1 : gang(B) && !gang(A) ? 1 : areal(A.plan) > areal(B.plan) ? 1 : -1; // slår inn i rommet, ikke ut i gangen
    const ut = { ux, uy, nx, ny, l, t: t + (ytre ? IV / 2 : 0), skift, inn }; vind.set(id, ut); return ut;
};
const navnBoks = new Map(); // hvor romnavnene står nå, så tallene kan stå ved siden av
const tegnEtasje = u => {
    const { f, ox, oy } = u, s = kam.s, erUte = f.navn === 'Ute';
    c.lineJoin = 'miter'; c.setLineDash([]);
    if (erUte) {
        if (F0) { c.fillStyle = '#e1e5e1'; c.beginPath(); for (const r of F0.rom) sti(hjorner(r.plan), ox, oy, false); c.fill(); const [x, y] = tilS(R.x + ox, 0), m = ramme(F0.rom), q = tilS(m.x + m.b / 2 + ox, m.y + m.d / 2 + oy); if (s > 11) tekst('Huset', ...q, { farge: SVAK, str: klem(s * .5, 12, 16), grunn: false }); }
        for (const q of [...f.rom.map(r => ({ p: hjorner(r.plan) })), ...ute.map(x => ({ p: x.hjorner, x }))]) {
            const m = ramme([{ plan: { hjorner: q.p } }]);
            if (s > 16 && !(q.x && q.x.type === 'carport')) { c.save(); sti(q.p, ox, oy); c.clip(); c.strokeStyle = LYS; c.lineWidth = .75; c.beginPath(); for (let y = m.y; y < m.y + m.d; y += .3) { c.moveTo(...tilS(m.x + ox, y + oy)); c.lineTo(...tilS(m.x + m.b + ox, y + oy)); } c.stroke(); c.restore(); }
            c.strokeStyle = STREK; c.lineWidth = 1.1; if (q.x && q.x.type === 'carport') c.setLineDash([7, 4]); sti(q.p, ox, oy); c.stroke(); c.setLineDash([]);
            if (q.x) { for (const [a, b] of q.x.stolper || []) { const [x, y] = tilS(a + ox, b + oy), d = Math.max(3, .12 * s); c.fillStyle = STREK; c.fillRect(x - d / 2, y - d / 2, d, d); } }
            if (q.x && s > 11) tekst(q.x.navn || q.x.type, ...tilS(m.x + m.b / 2 + ox, m.y + m.d / 2 + oy), { str: klem(s * .5, 12, 16) });
        }
    } else {
        // Vegger i svart, som i en plantegning
        const om = omriss(f.navn);
        c.fillStyle = c.strokeStyle = STREK; c.lineWidth = Math.max(2 * YV * s, 2.4); c.miterLimit = 6;
        c.beginPath(); for (const r of f.rom) sti(hjorner(r.plan), ox, oy, false);
        if (om) { c.save(); sti(om, ox, oy); c.fill(); c.clip(); c.beginPath(); for (const r of f.rom) sti(hjorner(r.plan), ox, oy, false); c.stroke(); c.restore(); } else c.stroke();
        c.fillStyle = PAPIR; for (const r of f.rom) { sti(hjorner(r.plan), ox, oy); c.fill(); }
        c.lineWidth = Math.max(IV * s, 1.2); for (const r of f.rom) { sti(hjorner(r.plan), ox, oy); if (!r.plan.malt) c.setLineDash([Math.max(4, .3 * s), Math.max(3, .15 * s)]); c.stroke(); c.setLineDash([]); }
        for (const a of apningerI(f.navn)) {
            const i = iVegg(f, a, a.id), X = (k, n) => tilS(a.x1 + i.ux * k + i.nx * (n + i.skift) + ox, a.y1 + i.uy * k + i.ny * (n + i.skift) + oy), t = i.t / 2 + .03, strek = (p, q) => { c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke(); };
            c.fillStyle = PAPIR; c.beginPath(); c.moveTo(...X(0, -t)); c.lineTo(...X(i.l, -t)); c.lineTo(...X(i.l, t)); c.lineTo(...X(0, t)); c.fill();
            c.strokeStyle = STREK; c.lineWidth = klem(s * .025, .75, 1.4); c.lineCap = 'butt';
            if (a.type === 'vindu') { for (const n of [-i.t / 2, 0, i.t / 2]) strek(X(0, n), X(i.l, n)); }
            else if (a.type === 'dør' && s > 9) { // blad og slag
                const n0 = i.inn * i.t / 2, h_ = X(0, n0), ende = X(0, n0 + i.inn * i.l), lukket = X(i.l, n0), v0 = Math.atan2(ende[1] - h_[1], ende[0] - h_[0]), v1 = Math.atan2(lukket[1] - h_[1], lukket[0] - h_[0]); let d = v1 - v0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
                c.lineWidth *= 1.5; strek(h_, ende); c.lineWidth /= 1.8; c.beginPath(); c.arc(...h_, i.l * s, v0, v1, d < 0); c.stroke();
            }
        }
    }
    // Trapper
    for (const t of liste('uteplasser')) if (t.type === 'trapp' && Array.isArray(t.fra) && Array.isArray(t.til) && (t.rom ? f.rom.some(r => r.id === t.rom) : erUte)) {
        const [ax, ay, az] = t.fra, [bx, by, bz] = t.til, l = Math.hypot(bx - ax, by - ay); if (l < .3) continue; const ux = (bx - ax) / l, uy = (by - ay) / l, b = (t.bredde || .9) / 2, n = Math.max(3, Math.min(20, Math.round(Math.abs((bz || 0) - (az || 0)) / .18) || Math.round(l / .27)));
        c.strokeStyle = STREK; c.lineWidth = .9; const P = (k, m) => [ax + ux * k - uy * m + ox, ay + uy * k + ux * m + oy];
        if (s > 9) for (let i = 0; i <= n; i++) linje(...P(l * i / n, -b), ...P(l * i / n, b)); linje(...P(0, -b), ...P(l, -b)); linje(...P(0, b), ...P(l, b)); linje(...P(0, 0), ...P(l, 0));
        const e = tilS(...P(l, 0)); c.fillStyle = STREK; c.beginPath(); c.moveTo(...e); c.lineTo(e[0] - (ux * 8 - uy * 4), e[1] - (uy * 8 + ux * 4)); c.lineTo(e[0] - (ux * 8 + uy * 4), e[1] - (uy * 8 - ux * 4)); c.fill();
    }
    // Navn på rommene, og areal når det er plass
    for (const r of f.rom) {
        const q = ramme([r]), t = r.navn || '', [x, y] = tilS(r.midt[0] + ox, r.midt[1] + (r.ned || 0) + oy), str = klem(s * .34, 0, 19); if (str < (pc ? 8.5 : 7.4)) continue;
        c.font = `400 ${Math.max(11, str)}px "National Park"`; const b = c.measureText(t).width + 6, snu = b > q.b * s && q.d > q.b, plass = snu ? q.d * s : q.b * s; if (b > plass + 4) { if (s < 40) continue; }
        const er = v.r === r.id && !ferd; if (er) continue; // da står navnet i tittelfeltet
        const to = str > 11 && q.d * s > 60 && !snu, hs = Math.max(11, str) * .6, hb = b / 2 * Math.max(1, 11 / Math.max(11, str)); navnBoks.set(r.id, [x, y, snu ? hs : hb, snu ? hb : to ? hs * 2.1 : hs]);
        tekst(t, x, y - (to ? 8 : 0), { str: Math.max(11, str), snu }); if (to) tekst(`${nb(areal(r.plan))} m²`, x, y + str * .72, { str: Math.max(11, str * .82), farge: SVAK });
    }
    if (s > 15 && !erUte && !v.r && !v.k && (pc || v.e === u.navn)) maalkjeder(u);
    const [tx, ty] = tilS(erUte ? u.x + MARG.v : ramme(f.rom).x + ox, u.ty ?? u.y + RH - MARG.n + 1.05 + (F0 && f.navn !== 'Ute' && u.ty == null ? Math.min(0, ramme(f.rom).y + ramme(f.rom).d - R.y - R.d) : 0)); if (s > 7) !v.k && tekst(u.kort, tx, ty, { just: 'left', str: klem(s * .62, 12, 24), vekt: 700 });
};
const maalkjede = (p, ax, ay, dx, dy, farge = SVAK) => { // p: steder langs streken
    c.strokeStyle = farge; c.lineWidth = .8; const s = kam.s; linje(ax + dx * p[0], ay + dy * p[0], ax + dx * p[p.length - 1], ay + dy * p[p.length - 1]);
    p.forEach((k, i) => { const [x, y] = tilS(ax + dx * k, ay + dy * k); c.beginPath(); c.moveTo(x - 4, y + 4); c.lineTo(x + 4, y - 4); c.moveTo(x - dy * 5, y - dx * 5); c.lineTo(x + dy * 5, y + dx * 5); c.stroke(); if (i && (k - p[i - 1]) * s > 30) { const m = tilS(ax + dx * (k + p[i - 1]) / 2, ay + dy * (k + p[i - 1]) / 2); tekst(nb2(k - p[i - 1]), m[0] - (dy ? 9 : 0), m[1] - (dx ? 9 : 0), { str: klem(s * .3, 11, 14), farge, snu: !!dy, grunn: false }); } });
};
const maalkjeder = u => {
    const { f, ox, oy } = u, q = ramme(f.rom), kutt = l => [...new Set(l.map(x => Math.round(x * 100) / 100))].sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > .3);
    const oppe = f.rom.filter(r => r.plan.y - q.y < .5), venstre = f.rom.filter(r => r.plan.x - q.x < .5);
    maalkjede(kutt(oppe.flatMap(r => [r.plan.x, r.plan.x + r.plan.b])).map(x => x + ox), 0, q.y + oy - .75, 1, 0); maalkjede([q.x + ox, q.x + q.b + ox], 0, q.y + oy - 1.45, 1, 0);
    maalkjede(kutt(venstre.flatMap(r => [r.plan.y, r.plan.y + r.plan.d])).map(y => y + oy), q.x + ox - .75, 0, 0, 1); maalkjede([q.y + oy, q.y + q.d + oy], q.x + ox - 1.45, 0, 0, 1);
};
/* Tegnene for punktene, slik de brukes på elektrotegninger */
export const symbol = (g, type, x, y, r, v0) => { // v0: retningen inn i rommet
    g.save(); g.translate(x, y); g.rotate(v0 - Math.PI / 2); g.beginPath();
    const L = (...p) => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); };
    if (type === 'Stikkontakt') { g.arc(0, r, r, Math.PI, 0); L(0, 0, 0, -r * .35); L(-r, 0, r, 0); }
    else if (type === 'Lys') { g.arc(0, 0, r, 0, 7); const k = r * .707; L(-k, -k, k, k); L(k, -k, -k, k); }
    else if (type === 'Bryter') { g.arc(0, r * .5, r * .42, 0, 7); L(r * .3, r * .8, r * 1.1, r * 1.7, r * 1.5, r * 1.35); }
    else if (type === 'Varme') { g.rect(-r * 1.4, 0, r * 2.8, r * .9); for (const k of [-.7, 0, .7]) L(k * r, 0, k * r, r * .9); }
    else if (type === 'Apparat') { g.rect(-r, 0, r * 2, r * 2); L(-r, r * 2, r, 0); }
    else if (type === 'Avløp') { g.rect(-r * .8, -r * .8, r * 1.6, r * 1.6); g.moveTo(r * .5, 0); g.arc(0, 0, r * .5, 0, 7); }
    else if (type === 'Vann') { g.arc(0, 0, r * .8, 0, 7); L(-r * .8, 0, r * .8, 0); L(0, -r * .8, 0, r * .8); }
    else if (type === 'Ventilasjon') { g.rect(-r * .9, -r * .9, r * 1.8, r * 1.8); L(-r * .9, -r * .9, r * .9, r * .9); }
    else { g.moveTo(r * .7, 0); g.arc(0, 0, r * .7, 0, 7); }
    g.stroke(); g.restore();
};
const retning = p => { const r = S.rom[p.romId], s = sted(p); if (!r || !r.plan || !s) return Math.PI / 2; const g = vegg(r.plan, ...s); if (g.d > .45) return Math.PI / 2; const h_ = hjorner(r.plan), a = h_[g.i], b = h_[(g.i + 1) % h_.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; if (!inni(r.plan, g.x + nx * .1, g.y + ny * .1)) { nx = -nx; ny = -ny; } return Math.atan2(ny, nx); };
const tegnPunkter = () => {
    const med = new Set(iBilde().map(p => p.id)), r = klem(kam.s * .13, 0, 11);
    for (const p of liste('punkter')) {
        const s = sted(p), u = s && ruteMed(p.romId); if (!u || skjult(u)) continue; const [x, y] = tilS(s[0] + u.ox, s[1] + u.oy); if (x < -20 || y < -20 || x > W + 20 || y > H) continue;
        const kurs = v.k && p.kursId === v.k, svakt = v.k ? !kurs : v.r ? p.romId !== v.r : false, farge = p.ny ? ROD : svakt ? '#aeb8ba' : STREK;
        if (r < 2.6) { c.fillStyle = farge; c.beginPath(); c.arc(x, y, kurs ? 3.4 : 1.5, 0, 7); c.fill(); continue; }
        const v_ = retning(p); if (kurs && !v.r) { c.strokeStyle = STREK; c.lineWidth = 1.6; c.beginPath(); c.arc(x + (p.type === 'Lys' ? 0 : Math.cos(v_) * r * .6), y + (p.type === 'Lys' ? 0 : Math.sin(v_) * r * .6), r * 2, 0, 7); c.stroke(); }
        c.strokeStyle = farge; c.lineWidth = klem(r * .16, 1, 1.7) * (kurs ? 1.35 : 1); c.lineCap = 'round'; symbol(c, p.type, x, y, r, v_);
        if (v.p === p.id) { c.strokeStyle = p.ny ? ROD : STREK; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, r * 2.4, 0, 7); c.stroke(); }
    }
};
/* Snittet: etasjene over hverandre med høyder, og taket når formen er kjent */
const tegnSnitt = u => {
    const s = kam.s, tak = bygg.tak || {}, langs = tak.mone === 'y' ? 'x' : 'y', q = hoyder.map(e => { const f = F.find(x => x.navn === e.navn), m = f ? ramme(omriss(e.navn) ? [{ plan: { hjorner: omriss(e.navn) } }] : f.rom) : null; return m && { e, a: langs === 'y' ? m.y : m.x, b: langs === 'y' ? m.y + m.d : m.x + m.b }; }).filter(Boolean); if (!q.length) return;
    const lav = Math.min(...q.map(x => x.e.gulv)), oppe = q.reduce((a, b) => (b.e.gulv > a.e.gulv ? b : a)), min = Math.min(...q.map(x => x.a)), maks = Math.max(...q.map(x => x.b)), spenn = oppe.b - oppe.a, stig = tak.form === 'flat' || !tak.vinkel ? .3 : Math.tan(tak.vinkel * Math.PI / 180) * spenn / 2, topp = oppe.e.gulv + oppe.e.hoyde + stig;
    const k = Math.min(1, (RH - MARG.n - 1.2) / (topp - lav + .6)), X = z => u.x + MARG.v + (z - min) * k, Y = z => u.y + RH - MARG.n - (z - lav) * k, L = (a, b, d, e) => linje(X(a), Y(b), X(d), Y(e));
    u.snitt = { X, Y, q, min, maks };
    c.strokeStyle = STREK; c.fillStyle = STREK; const boks = (a, b, d, e) => { const [x, y] = tilS(X(a), Y(b)), [x2, y2] = tilS(X(d), Y(e)); c.fillRect(Math.min(x, x2), Math.min(y, y2), Math.max(1.2, Math.abs(x2 - x)), Math.max(1.2, Math.abs(y2 - y))); };
    for (const { e, a, b } of q) { boks(a - YV, e.gulv, b + YV, e.gulv - .22); boks(a - YV, e.gulv, a, e.gulv + e.hoyde); boks(b, e.gulv, b + YV, e.gulv + e.hoyde); }
    const t0 = oppe.e.gulv + oppe.e.hoyde; boks(oppe.a - YV, t0, oppe.b + YV, t0 + .18);
    if (tak.form !== 'flat' && tak.vinkel) { const ut = tak.utstikk || .4, m = (oppe.a + oppe.b) / 2, v0 = Math.tan(tak.vinkel * Math.PI / 180); c.lineWidth = Math.max(2, .16 * k * s); c.lineJoin = 'miter'; c.beginPath(); c.moveTo(...tilS(X(oppe.a - ut), Y(t0 + .18 - ut * v0))); c.lineTo(...tilS(X(m), Y(t0 + .18 + (m - oppe.a) * v0))); c.lineTo(...tilS(X(oppe.b + ut), Y(t0 + .18 - ut * v0))); c.stroke(); }
    c.lineWidth = .8; c.strokeStyle = SVAK; c.setLineDash([10, 3, 2, 3]); L(min - 1.4, lav, maks + 1.6, lav); c.setLineDash([]);
    if (s > 9) for (const { e, a, b } of q) { // høyden på gulvet, og hvor høyt det er under taket
        const [x, y] = tilS(X(b + YV + .35), Y(e.gulv)); tekst((e.gulv > 0 ? '+' : e.gulv < 0 ? '−' : '±') + nb2(Math.abs(e.gulv)), x, y - 1, { just: 'left', str: klem(s * .32, 11, 15) });
        const m = tilS(X((a + b) / 2), Y(e.gulv + e.hoyde / 2)); tekst(kortEtasje(e.navn), m[0], m[1] - (s > 22 ? 8 : 0), { str: klem(s * .36, 11, 18) }); if (s > 22) tekst(`${nb2(e.hoyde)} m under taket`, m[0], m[1] + 12, { str: klem(s * .3, 11, 14), farge: SVAK });
    }
    const [tx, ty] = tilS(u.x + MARG.v, u.y + RH - .75); if (s > 7) tekst('Snitt', tx, ty, { just: 'left', str: klem(s * .62, 12, 24), vekt: 700 });
};
/* Kursfortegnelsen. Søylen er hvor mye av sikringen som kan være i bruk samtidig. */
const radH = () => Math.min(.92, (ruter[ruter.length - 1].h - 3) / (K.length + new Set(K.map(k => k.skapId)).size));
const tegnKurser = u => {
    const s = kam.s, d = radH(), x0 = u.x + 1, x1 = u.x + RB - 1, str = klem(d * s * .56, 0, 19); let y = u.y + 1.1, forrige = null; u.rader = [];
    c.lineWidth = .8;
    for (const k of K) {
        if (k.skapId !== forrige) { forrige = k.skapId; if (str > 6) { const [x, yy] = tilS(x0, y + d * .6); tekst((S.skap[k.skapId] || {}).navn || 'Uten skap', x, yy, { just: 'left', str: str * .9, farge: SVAK, grunn: false }); } y += d; c.strokeStyle = STREK; c.lineWidth = 1.4; linje(x0, y, x1, y); }
        const a = tilS(x0, y), b = tilS(x1, y + d), m = (a[1] + b[1]) / 2, valgt = v.k === k.id, farge = valgt ? PAPIR : k.status === 'planlagt' ? SVAK : STREK, l = k.last; u.rader.push({ k, y0: y, y1: y + d, x0, x1 });
        if (valgt) { c.fillStyle = STREK; c.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
        const B = b[0] - a[0], skala = kabel => a[0] + B * kabel; c.strokeStyle = LYS; c.lineWidth = .8; linje(x0, y + d, x1, y + d);
        const o = { just: 'left', str, farge, grunn: false }; if (str > 6) {
            tekst(nr(k) || '–', skala(.01), m, { ...o, vekt: 700 }); c.save(); c.beginPath(); c.rect(skala(.09), a[1], B * .43, b[1] - a[1]); c.clip(); tekst(kursNavn(k), skala(.09), m, o); c.restore(); tekst(k.ampere ? sikring(k) : '', skala(.53), m, o); if (k.tverrsnitt) tekst(nb(k.tverrsnitt) + ' mm²', skala(.63), m, o);
        } else { c.fillStyle = farge; c.fillRect(skala(.01), m - .6, B * .05, 1.2); c.fillRect(skala(.09), m - .6, B * klem(kursNavn(k).length * .018, .05, .45), 1.2); }
        if (k.ampere && l.w) { const X = skala(.8), w = B * .15, hh = Math.max(3, (b[1] - a[1]) * .34); c.strokeStyle = farge; c.lineWidth = .8; c.strokeRect(X, m - hh / 2, w * .75, hh); c.fillStyle = l.niva === 'over' ? (valgt ? '#ff9a80' : ROD) : farge; c.fillRect(X, m - hh / 2, w * .75 * Math.min(1, l.del), hh); if (l.niva === 'over' && str > 6) tekst(nb(l.a) + ' A', X + w * .75 + 4, m, { just: 'left', str: str * .86, vekt: 700, farge: valgt ? '#ff9a80' : ROD, grunn: false }); }
        y += d;
    }
    const [tx, ty] = tilS(u.x + 1, y + .9); if (s > 7) tekst('Kurser', tx, ty, { just: 'left', str: klem(s * .62, 12, 24), vekt: 700 });
};
/* Røde skyer rundt rommene det er en sak i, slik arkitekter merker det som må ses på */
const tegnSky = (q, ox, oy) => {
    const p = hjorner(q).map(([x, y]) => { const m = [q.x + q.b / 2, q.y + q.d / 2]; return tilS(x + ox + (m[0] - x) / (q.b / 2 || 1) * .28, y + oy + (m[1] - y) / (q.d / 2 || 1) * .28); }), bue = klem(kam.s * .55, 7, 24);
    const med = p.reduce((a, [x, y], i) => { const [u, w] = p[(i + 1) % p.length]; return a + x * w - u * y; }, 0) > 0;
    c.strokeStyle = ROD; c.lineWidth = klem(kam.s * .045, 1.2, 2); c.beginPath();
    p.forEach(([x, y], i) => { const [u, w] = p[(i + 1) % p.length], l = Math.hypot(u - x, w - y), n = Math.max(1, Math.round(l / bue)), v0 = Math.atan2(w - y, u - x); for (let j = 0; j < n; j++) { const mx = x + (u - x) * (j + .5) / n, my = y + (w - y) * (j + .5) / n; c.moveTo(mx - Math.cos(v0) * l / n / 2, my - Math.sin(v0) * l / n / 2); c.ellipse(mx, my, l / n / 2, l / n / 2.6, v0, Math.PI, 2 * Math.PI, !med); } }); c.stroke();
};
let pekere = [], aapen = null;
/** På telefon er etasjen under i veien for merknadene når man ser på én */
const skjult = u => KOL && v.e && !ferd && u.navn !== v.e && kam.s > W / KOL.b * .8;
const tegn = () => {
    c.setTransform(D, 0, 0, D, 0, 0); c.fillStyle = PAPIR; c.fillRect(0, 0, W, H);
    for (const u of ruter) { const [a, b] = tilS(u.x, u.y), [d, e] = tilS(u.x + u.b, u.y + u.h); if (skjult(u) || d < 0 || e < 0 || a > W || b > H) continue; if (u.f) tegnEtasje(u); else if (u.slag === 'snitt') tegnSnitt(u); else tegnKurser(u); }
    if (kam.s < 60 && !v.k) for (const x of sakerI()) { const u = x.romId && ruteMed(x.romId); if (u && !skjult(u)) tegnSky(u.f.rom.find(r => r.id === x.romId).plan, u.ox, u.oy); }
    if (v.r) { // resten av arket tones ned
        const u = ruteMed(v.r), r = u.f.rom.find(x => x.id === v.r), t = ferd ? klem((ferd.t - .4) * 2) : 1; c.save(); c.globalAlpha = .7 * t; c.fillStyle = PAPIR; c.beginPath(); c.rect(0, 0, W, H); const ut = hjorner(r.plan).map(([x, y]) => { const q = r.plan; return [x + (x > q.x + q.b / 2 ? 1 : -1) * YV * 1.1, y + (y > q.y + q.d / 2 ? 1 : -1) * YV * 1.1]; }); sti(ut, u.ox, u.oy, false); c.fill('evenodd'); c.restore();
        if (!ferd && !utkast) { const q = ramme([r]); maalkjede([q.x + u.ox, q.x + q.b + u.ox], 0, q.y + u.oy + Math.min(.5, q.d * .16), 1, 0); maalkjede([q.y + u.oy, q.y + q.d + u.oy], q.x + u.ox + Math.min(.55, q.b * .16), 0, 0, 1); }
    }
    tegnPunkter();
    if (utkast) tegnUtkast();
    c.lineCap = 'butt'; for (const m of pekere) { c.strokeStyle = m.rod ? ROD : SVAK; c.lineWidth = .9; c.beginPath(); m.p.forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.stroke(); const [x, y] = m.p[m.p.length - 1]; c.fillStyle = m.rod ? ROD : STREK; c.beginPath(); c.arc(x, y, m.nr ? 9 : 2, 0, 7); c.fill(); if (m.nr) tekst(m.nr, x, y + .5, { str: 13, vekt: 700, farge: PAPIR, grunn: false }); }
};

/* ---------- Merknadene ---------- */
const merkPaaArket = () => {
    const ut = [];
    for (const x of sakerI()) { const u = x.romId && ruteMed(x.romId); if (u) { const r = u.f.rom.find(q => q.id === x.romId), q = ramme([r]); ut.push({ t: x.tittel, u: r.navn, rod: true, rom: r, w: [q.x + q.b * (pc ? .82 : .5) + u.ox, q.y + q.d * .5 + u.oy], f: () => velg({ r: x.romId, e: u.navn, k: null, p: null }) }); } }
    const kr = ruter.find(r => r.slag === 'kurser'), d = radH(); let y = kr.y + 1.1, sk = null; for (const k of K) { if (k.skapId !== sk) { sk = k.skapId; y += d; } k.y = y + d / 2; y += d; }
    if (!pc) for (const k of K.filter(k => k.last.niva === 'over').slice(0, 2)) ut.push({ t: `Kurs ${nr(k)} kan få ${nb(k.last.a)} A`, u: `sikringen tåler ${k.ampere} A`, rod: true, w: [kr.x + RB - (pc ? .95 : .4), k.y], f: () => velg({ k: k.id, e: null, r: null, p: null }) });
    for (const o of oppgaver().filter(o => o.niva && o.niva !== 'senere' && o.romId && ruteMed(o.romId)).slice(0, 2)) { const u = ruteMed(o.romId), r = u.f.rom.find(q => q.id === o.romId); ut.push({ t: o.tittel, u: fristTekst(o), rom: r, w: [r.midt[0] + u.ox, r.midt[1] + u.oy + .8], f: () => velg({ r: o.romId, e: u.navn, k: null, p: null }) }); }
    return ut.slice(0, pc ? 7 : 5);
};
const punktTekst = p => { const k = S.kurser[p.kursId], z = p.pos && typeof p.pos.z === 'number' ? nb2(p.pos.z) + ' m opp' : ''; return [k ? `kurs ${nr(k)}${p.bekreftet ? '' : '?'}` : EL.has(p.type) ? 'kurs ukjent' : '', z].filter(Boolean).join(', '); };
const lagMerknader = () => {
    if (utkast) return [];
    if (v.r || (v.k && v.e !== 'Kurser')) {
        const l = iBilde().map(p => { const s = sted(p), u = ruteMed(p.romId); return { t: p.navn || p.type, u: v.r ? punktTekst(p) : S.rom[p.romId].navn, rod: p.ny, w: [s[0] + u.ox, s[1] + u.oy], p: p.id, f: () => velg({ p: v.p === p.id ? null : p.id }, { bli: true }) }; });
        if (!v.r) { const andre = last(v.k).punkter.filter(p => !l.some(m => m.p === p.id)); const f = {}; for (const p of andre) { const e = sted(p) && ruteMed(p.romId) ? kortEtasje(S.rom[p.romId].etasje) : 'uten plass'; f[e] = (f[e] || 0) + 1; } if (andre.length) l.push({ fri: true, t: 'Ellers på kursen', u: Object.keys(f).map(e => `${e} ${f[e]}`).join(', ') }); }
        if (v.r) { const u = ruteMed(v.r), r = u.f.rom.find(x => x.id === v.r); for (const x of sakerI(v.r)) l.push({ t: x.tittel, u: x.nesteSteg || x.symptom, rod: true, bred: true, sak: x, f: () => { aapen = aapen === x.id ? null : x.id; merk(); }, w: [r.midt[0] + u.ox, r.midt[1] + u.oy] }); const uten = punkterI(v.r).filter(p => !sted(p)); if (uten.length) l.push({ fri: true, t: 'Plassering ikke satt', u: uten.map(p => p.navn || p.type).join(', ') }); }
        return l;
    }
    if (v.e) { const u = ruteFor(v.e); if (!u.f) return []; return sakerI().filter(x => u.f.rom.some(r => r.id === x.romId)).map(x => { const r = u.f.rom.find(q => q.id === x.romId), q = ramme([r]); return { t: x.tittel, u: '', rod: true, rom: r, w: [q.x + q.b * .8 + u.ox, q.y + q.d * .6 + u.oy], f: () => velg({ r: x.romId, p: null }) }; }); }
    return merkPaaArket();
};
/* På telefon merkes rommet med et tall. Det står der det er ledig, ikke oppå navnet, symbolene, dørene eller et annet tall. */
const ledig = (r, u, brukt) => {
    const q = ramme([r]), n = navnBoks.get(r.id), s = kam.s, punkter = [...punkterI(r.id).map(sted).filter(Boolean).map(p => [...tilS(p[0] + u.ox, p[1] + u.oy), 8]), ...apningerI(u.navn).filter(a => a.type === 'dør').map(a => [...tilS((a.x1 + a.x2) / 2 + u.ox, (a.y1 + a.y2) / 2 + u.oy), Math.hypot(a.x2 - a.x1, a.y2 - a.y1) * s * .8]), ...brukt.map(b => [...b, 9])];
    let best = null; const N = 12;
    for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
        const X = q.x + q.b * i / N, Y = q.y + q.d * j / N; if (!inni(r.plan, X, Y)) continue; const [x, y] = tilS(X + u.ox, Y + u.oy); let fri = vegg(r.plan, X, Y).d * s;
        if (n) fri = Math.min(fri, Math.hypot(Math.max(0, Math.abs(x - n[0]) - n[2]), Math.max(0, Math.abs(y - n[1]) - n[3]))); for (const p of punkter) fri = Math.min(fri, Math.hypot(x - p[0], y - p[1]) - p[2]);
        const verdi = Math.min(fri, 17) + i / N - j / N; if (!best || verdi > best.verdi) best = { verdi, x, y };
    }
    return best && [best.x, best.y];
};
const merk = () => {
    pekere = []; const l = lagMerknader(), HT = H - T; lag.replaceChildren();
    if (!l.length) { tegn(); return; }
    for (const m of l) { m.s = m.w ? tilS(...m.w) : null; m.el = h(m.f ? 'button' : 'div', { class: (m.rod ? 'rod ' : '') + (m.fri ? 'fri' : ''), ...(m.f ? { type: 'button', onclick: m.f } : {}) }, h('b', { text: m.t }), m.u ? h('span', { text: m.u }) : null); if ((!pc || !v.r && !v.k) && !m.bred && !m.fri) { m.el.style.whiteSpace = 'nowrap'; m.el.style.maxWidth = 'none'; for (const k of m.el.children) { k.style.display = 'inline'; } if (m.u) m.el.children[1].before(' '); } if (!pc && (m.bred || m.fri)) m.el.style.maxWidth = W - 28 + 'px'; lag.append(m.el); }
    // Merknaden begynner ved streken sin og bryter på flere linjer. Er det for smalt der, flyttes den mot venstre.
    if (pc && !v.r && !v.k) { l.sort((a, b) => b.s[0] - a.s[0]); for (const m of l) { m.el.style.whiteSpace = 'normal'; m.el.style.maxWidth = Math.max(210, tilS(hvor(...m.s)?.u.x + RB - .4, 0)[0] - m.s[0] - 8 || 0) + 'px'; } }
    for (const m of l) if (m.sak) { const a = aapen === m.sak.id; m.el.classList.add(a ? 'aapen' : pc ? 'kort' : 'tittel'); m.el.setAttribute('aria-expanded', String(a)); if (!pc) m.el.style.width = W - 28 + 'px'; }
    for (const m of l) { m.b = m.el.offsetWidth; m.h = m.el.offsetHeight; }
    const synlig = l.filter(m => !m.s || (!pc && !v.r && !v.k && !v.e) || (m.s[0] > 0 && m.s[0] < W && m.s[1] > 0 && m.s[1] < HT)); for (const m of l) if (!synlig.includes(m)) m.el.remove();
    if (!v.r && !v.k) { // arket og etasjene: på PC står merknaden rett under tegningen den gjelder, på telefon viser tallet hvor
        // På hele arket er det plass til noen få per etasje. De viktigste først, og resten med antall.
        const rest = []; if (pc && !v.e) { const per = new Map(); for (const m of lagMerknader()) { const n = synlig.find(x => x.t === m.t && x.u === m.u), u = n && hvor(...n.s)?.u; if (u) per.set(u, [...(per.get(u) || []), n]); } for (const [u, ms] of per) { const q = ramme(u.f.rom), plass = (u.y + RH + (u.y + RH < ARK.d - 1 ? 1.6 : .3) - q.y - q.d - u.oy - YV) * kam.s - 17 - klem(kam.s * .62, 12, 24); let brukt = 0, igjen = ms.length; for (const [i, m] of ms.entries()) { if (brukt + m.h + 5 + (i < ms.length - 1 ? 24 : 0) > plass) break; brukt += m.h + 5; igjen--; } if (!igjen) continue; for (const m of ms.slice(ms.length - igjen)) { m.el.remove(); synlig.splice(synlig.indexOf(m), 1); } const el = h('button', { type: 'button', class: 'rod', onclick: () => velg({ e: u.navn, r: null, k: null, p: null }) }, h('b', { text: igjen === ms.length ? igjen + ' merknader' : `Og ${igjen} til` })); lag.append(el); rest.push([el, u, tilS(0, q.y + q.d + u.oy + YV)[1] + 17 + klem(kam.s * .62, 12, 24)]); } }
        const under = new Map(); let y = !pc ? tilS(0, v.e ? ruteFor(v.e).oy + ramme(ruteFor(v.e).f.rom).y + ramme(ruteFor(v.e).f.rom).d + 1.7 : KOL ? KOL.d : ARK.d)[1] + 4 : 0;
        synlig.forEach((m, i) => {
            if (!pc) { const u = m.rom && ruteMed(m.rom.id), fri = u && ledig(m.rom, u, pekere.filter(p => p.nr).map(p => p.p[0])); if (fri) m.s = fri; m.el.prepend(h('i', { text: i + 1 })); m.el.classList.add('nummer'); m.x = 14; m.el.style.transform = `translate(14px,${Math.round(y)}px)`; y += 26; pekere.push({ rod: m.rod, nr: i + 1, p: [m.s] }); return; }
            const u = hvor(...m.s).u, n = under.get(u) || 0, tak = v.e ? HT : tilS(0, u.y + RH + (u.y + RH < ARK.d - 1 ? 1.6 : .3))[1], foran = tilS(u.x + MARG.v, 0)[0], q = u.f ? ramme(u.f.rom) : null, bunn = q ? tilS(0, q.y + q.d + u.oy + YV)[1] + 9 : 0; 
            const kant = tilS(u.x + RB - .6, 0)[0], x = Math.min(m.s[0] + 8, Math.max(foran, kant - m.b)), yy = bunn + klem(kam.s * .62, 12, 24) + 8 + n; if (yy + m.h > tak + 4) { m.el.remove(); return; } under.set(u, n + m.h + 5); m.el.style.transform = `translate(${Math.round(x)}px,${Math.round(yy)}px)`;
            pekere.push({ rod: m.rod, p: [[Math.max(x + m.b, m.s[0]), yy + m.h], [Math.min(x, m.s[0]), yy + m.h], [m.s[0], yy + m.h], m.s] });
        });
        for (const [el, u, y] of rest) el.style.transform = `translate(${Math.round(tilS(u.x + MARG.v, 0)[0])}px,${Math.round(y + (under.get(u) || 0))}px)`;
        tegn(); return;
    }
    // Feltet merknadene skal stå utenfor
    let q; if (v.r) { const u = ruteMed(v.r), r = ramme([u.f.rom.find(x => x.id === v.r)]), a = tilS(r.x + u.ox, r.y + u.oy), b = tilS(r.x + r.b + u.ox, r.y + r.d + u.oy); q = [...a, ...b]; } else if (v.k) { const u = ruteFor(v.e), r = u && u.f ? ramme(u.f.rom) : ARK, a = tilS(r.x + (u && u.ox || 0), r.y + (u && u.oy || 0)), b = tilS(r.x + r.b + (u && u.ox || 0), r.y + r.d + (u && u.oy || 0)); q = [...a, ...b]; } else if (v.e) q = [0, 0, W, tilS(0, ruteFor(v.e).y + RH)[1]]; else { const b = tilS(ARK.b, ARK.d); q = [0, 0, b[0] - (pc ? 20 : 0), b[1] - 6]; }
    const sett = (m, x, y) => { m.x = x; m.y = y; m.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; };
    const punkt = synlig.filter(m => m.s), fri = synlig.filter(m => !m.s);
    if (pc && (v.r || v.k || !v.e)) {
        const kol = { v: [], h: [] }, midt = (q[0] + q[2]) / 2; for (const m of punkt) kol[!v.r && !v.k ? 'h' : m.s[0] < midt ? 'v' : 'h'].push(m);
        for (const m of fri) (kol.v.length < kol.h.length ? kol.v : kol.h).push(m);
        for (const s of ['v', 'h']) {
            const L = kol[s].sort((a, b) => (a.s ? a.s[1] : 1e5) - (b.s ? b.s[1] : 1e5)); let y = 14;
            for (const m of L) { m.y = Math.max(y, m.s ? m.s[1] - m.h : y + 12); y = m.y + m.h + 9; }
            let bunn = HT - 12; for (const m of [...L].reverse()) { m.y = Math.min(m.y, bunn - m.h); bunn = m.y - 9; }
            for (const m of L) { const x = s === 'v' ? Math.max(14, Math.min(q[0] - 30, W - 14) - m.b) : Math.min(W - 14 - m.b, Math.max(q[2] + 30, 0)); sett(m, x, m.y); if (m.s) { const yy = m.y + m.h, kant = s === 'v' ? m.x + m.b : m.x; pekere.push({ rod: m.rod, p: [[s === 'v' ? m.x : m.x + m.b, yy], [kant, yy], [kant + (s === 'v' ? 12 : -12), yy], m.s] }); } }
        }
    } else {
        const midt = v.e || v.k ? (v.r || v.k ? (q[1] + q[3]) / 2 : -1) : -1, over = punkt.filter(m => m.s[1] < midt && !m.bred), under = punkt.filter(m => !over.includes(m) && !m.bred), bred = punkt.filter(m => m.bred);
        let y = q[3] + 16; for (const m of under.sort((a, b) => b.s[0] - a.s[0])) { if (y + m.h > HT) { m.el.remove(); continue; } const x = klem(m.s[0] + 7, 12, Math.max(12, W - 12 - m.b)); sett(m, x, y); pekere.push({ rod: m.rod, p: [[Math.max(x + m.b, m.s[0]), y + m.h], [Math.min(m.s[0], x), y + m.h], [m.s[0], y + m.h], m.s] }); y += m.h + 3; }
        for (const m of fri) { if (y + 8 + m.h < HT) { sett(m, 14, y + 8); y += m.h + 8; } else m.el.remove(); }
        y = q[1] - 14; for (const m of over.sort((a, b) => b.s[0] - a.s[0])) { if (y - m.h < 0) { m.el.remove(); continue; } const x = klem(m.s[0] + 7, 12, Math.max(12, W - 12 - m.b)); sett(m, x, y - m.h); pekere.push({ rod: m.rod, p: [[Math.max(x + m.b, m.s[0]), y], [Math.min(m.s[0], x), y], [m.s[0], y], m.s] }); y -= m.h + 3; }
        for (const m of [...bred].reverse()) { if (aapen === m.sak.id) { sett(m, 14, Math.max(8, HT - m.h - 12)); continue; } if (y - m.h - 4 < 4) { m.el.remove(); continue; } sett(m, 14, y - m.h - 4); y -= m.h + 6; }
    }
    tegn();
};
const etterFerd = () => { merk(); lag.classList.remove('borte'); };

/* ---------- Tittelfeltet ---------- */
const FANER = [[null, 'Hele arket'], ...ruter.map(u => [u.navn, u.kort])];
const vis = () => {
    const k = S.kurser[v.k], r = S.rom[v.r], p = S.punkter[v.p]; let a = husNavn(), b = hus.melding || (hus.demo ? 'Oppdiktet hus' : `${liste('rom').length} rom, ${K.length} kurser`);
    if (p) { a = p.navn || p.type; b = [p.type === a ? '' : p.type, p.watt ? nb(p.watt) + ' W' : '', S.kurser[p.kursId] ? `kurs ${nr(S.kurser[p.kursId])} ${kursNavn(S.kurser[p.kursId])}` : 'ingen kurs', p.notat].filter(Boolean).join(', '); }
    else if (r) { a = r.navn; b = `${nb(areal(r.plan))} m²${r.plan.malt ? '' : ' omtrent'}, ${nb2(takhoyde(r))} m under taket`; }
    else if (k) { const l = last(v.k); a = `Kurs ${nr(k)} ${kursNavn(k)}`; b = [sikring(k), jord(k), l.w ? `${nb(l.a)} av ${k.ampere} A` : '', kabelTynn(k) ? 'tynn kabel' : '', k.status].filter(Boolean).join(', '); }
    else if (v.e) { const u = ruteFor(v.e); a = u.kort; b = u.f ? `${u.f.rom.length} rom, ${nb(u.f.rom.reduce((x, q) => x + areal(q.plan), 0))} m²` : u.slag === 'snitt' ? 'Høyder fra gulv til tak' : 'Søylen er lasten mot sikringen'; }
    if (sagt) b = sagt; if (tegner && !utkast) { a = 'Hvor sitter det?'; b = 'Trykk på veggen eller i rommet'; }
    const f = $('sted'); f.children[0].textContent = a; f.children[1].replaceChildren(b, sagt ? h('button', { type: 'button', style: { color: ROD, fontWeight: 700, paddingLeft: '8px', minHeight: '24px' }, onclick: () => { angreSiste(); velg({ p: null }, { bli: true }); } }, 'Angre') : '');
    document.body.classList.toggle('inne', !!v.e); $('tittel').textContent = a; document.title = (v.e || v.k ? a + ' – ' : '') + 'Arkitektens ark';
    const n = v.k ? flest(v.k) : {};
    $('faner').replaceChildren(...FANER.map(([e, t]) => h('button', { type: 'button', 'aria-current': v.e === e ? 'true' : null, onclick: () => velg({ e, r: null, k: e && n[e] ? v.k : null, p: null }) }, t, n[e] ? h('b', { text: ' ' + n[e] }) : '')));
    const paa = $('faner').querySelector('[aria-current]'); if (paa) $('faner').scrollLeft = paa.offsetLeft - 60;
    $('tegn').textContent = tegner ? 'Avbryt' : 'Tegn punkt'; $('tegn').setAttribute('aria-pressed', String(tegner)); lerret.classList.toggle('tegner', tegner);
};
const maalestokk = () => { const m = $('maal'), x = 1000 / (kam.s * .26458), rund = x < 100 ? Math.round(x) : Math.round(x / 5) * 5, l = [.5, 1, 2, 5, 10].find(k => k * kam.s > 60) || 10; m.children[0].textContent = `1:${rund}, streken er ${nb(l)} m`; m.children[1].style.width = l * kam.s + 'px'; };

/* ---------- Blyanten: mål først, så legges det inn ---------- */
let sisteType = 'Stikkontakt', sisteKurs = '';
const veggAv = (r, i) => { const p = hjorner(r.plan), a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; if (!inni(r.plan, (a[0] + b[0]) / 2 + nx * .05, (a[1] + b[1]) / 2 + ny * .05)) { nx = -nx; ny = -ny; } return { a, b, l, ux: (b[0] - a[0]) / l, uy: (b[1] - a[1]) / l, nx, ny }; };
const settUtkast = (u, r, x, y) => {
    const g = vegg(r.plan, x, y), ny = !utkast; utkast = { type: sisteType, z: HOYDE[sisteType] ?? .8, ...(utkast || {}), u, r };
    if (g.d < Math.max(.4, 20 / kam.s)) { const w = veggAv(r, g.i), k = Math.round(((g.x - w.a[0]) * w.ux + (g.y - w.a[1]) * w.uy) * 20) / 20, snu = utkast.i === g.i && utkast.w ? utkast.snu : k > w.l / 2; Object.assign(utkast, { w, i: g.i, snu, a: Math.round((snu ? w.l - k : k) * 100) / 100 }); }
    else { const q = ramme([r]); Object.assign(utkast, { w: null, i: -1, a: Math.round((x - q.x) * 20) / 20, b: Math.round((y - q.y) * 20) / 20 }); }
    if (ny) { v = { ...v, e: u.navn, r: r.id, k: null, p: null }; skrivAdresse(true); sagt = ''; } skjema(); vis(); if (ny) { const til = maalet(); lag.replaceChildren(); pekere = []; const bl = blyant.offsetHeight + (pc ? 40 : 0) - (pc ? 0 : T), q = ramme([r]); reis(pass({ x: q.x + u.ox, y: q.y + u.oy, b: q.b, d: q.d }, { v: 46, h: 46, o: 44, n: Math.max(30, bl + 30) })); } else tegn();
};
const utkastSted = () => { const { w, r, a, b, snu } = utkast; if (w) { const k = klem(snu ? w.l - a : a, 0, w.l); return [w.a[0] + w.ux * k, w.a[1] + w.uy * k]; } const q = ramme([r]); return [q.x + a, q.y + b]; };
const tegnUtkast = () => {
    const { u, w, r, type, snu } = utkast, [x, y] = utkastSted(), [sx, sy] = tilS(x + u.ox, y + u.oy);
    c.strokeStyle = ROD; c.lineWidth = 2; c.lineCap = 'round'; symbol(c, type, sx, sy, 13, w ? Math.atan2(w.ny, w.nx) : Math.PI / 2);
    if (w) { const o = .34, k = (x - w.a[0]) * w.ux + (y - w.a[1]) * w.uy, L = (s0, s1, sterk) => { const P = s => [w.a[0] + w.ux * s + w.nx * o + u.ox, w.a[1] + w.uy * s + w.ny * o + u.oy], a = tilS(...P(s0)), b = tilS(...P(s1)); c.strokeStyle = ROD; c.lineWidth = sterk ? 1.6 : .9; c.beginPath(); c.moveTo(...a); c.lineTo(...b); for (const [m, n] of [a, b]) { c.moveTo(m - 5, n + 5); c.lineTo(m + 5, n - 5); } c.stroke(); if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 34) tekst(nb2(Math.abs(s1 - s0)), (a[0] + b[0]) / 2 + w.nx * 14, (a[1] + b[1]) / 2 + w.ny * 14, { farge: ROD, str: sterk ? 18 : 14, vekt: sterk ? 700 : 400, snu: Math.abs(w.uy) > .7 }); }; L(0, k, !snu); L(k, w.l, snu); }
    else { const q = ramme([r]); maalkjede([q.x + u.ox, x + u.ox], 0, y + u.oy, 1, 0, ROD); maalkjede([q.y + u.oy, y + u.oy], x + u.ox, 0, 0, 1, ROD); }
};
const tall = (id, verdi, sett) => h('input', { id, class: 'tall', inputmode: 'decimal', autocomplete: 'off', value: nb2(verdi), onfocus: e => e.target.select(), oninput: e => { const n = parseFloat(e.target.value.replace(',', '.')); if (isFinite(n) && n >= 0) { sett(n); tegn(); } } });
const ikon = t => { const e = h('canvas', { width: 52, height: 52, style: { width: '26px', height: '26px' } }); return e; };
const malIkoner = () => blyant.querySelectorAll('.typer button').forEach(b => { const g = b.querySelector('canvas').getContext('2d'); g.clearRect(0, 0, 52, 52); g.strokeStyle = b.getAttribute('aria-pressed') === 'true' ? PAPIR : STREK; g.lineWidth = 3; g.lineCap = 'round'; const t = b.dataset.t; symbol(g, t, 26, t === 'Lys' ? 26 : t === 'Bryter' ? 10 : 14, 13, Math.PI / 2); });
const skjema = () => {
    const { w, a, b, z, type } = utkast, aktiv = blyant.contains(document.activeElement) && document.activeElement.id;
    const gammeltNavn = blyant.querySelector('.navn'), navn = h('input', { class: 'navn', 'aria-label': 'Navn', placeholder: 'Navn, hvis du vil', autocomplete: 'off', value: gammeltNavn ? gammeltNavn.value : '' });
    const kurs = h('select', { 'aria-label': 'Kurs', onchange: e => { sisteKurs = e.target.value; } }, h('option', { value: '' }, 'Kurs ukjent'), K.map(k => h('option', { value: k.id }, `${nr(k)} ${kursNavn(k)}`))); kurs.value = S.kurser[sisteKurs] ? sisteKurs : '';
    blyant.replaceChildren(h('div', { class: 'linje' }, h('label', {}, tall('m1', a, n => { utkast.a = utkast.w ? Math.min(n, utkast.w.l) : n; }), w ? 'm fra hjørnet' : 'm fra venstre'), w ? h('label', {}, tall('m2', z, n => { utkast.z = n; }), 'm over gulvet') : h('label', {}, tall('m2', b, n => { utkast.b = n; }), 'm fra veggen bak')),
        h('div', { class: 'typer' }, ['Stikkontakt', 'Lys', 'Bryter', 'Apparat', 'Varme'].map(t => h('button', { type: 'button', 'data-t': t, 'aria-pressed': String(t === type), onclick: () => { utkast.type = sisteType = t; utkast.z = HOYDE[t] ?? .8; skjema(); tegn(); } }, ikon(t), t === 'Stikkontakt' ? 'Stikk' : t))),
        h('div', { class: 'linje' }, kurs, navn), h('div', { class: 'ferdig' }, h('button', { type: 'submit' }, 'Legg inn'), h('button', { type: 'button', onclick: () => avbryt() }, 'Avbryt'), h('p', { text: LAGRES_IKKE })));
    blyant.hidden = false; malIkoner(); if (aktiv && $(aktiv)) $(aktiv).focus({ preventScroll: true });
};
const avbryt = () => { utkast = null; tegner = false; blyant.hidden = true; blyant.replaceChildren(); vis(); reis(maalet()); };
blyant.addEventListener('submit', e => {
    e.preventDefault(); const { r, u, type, w, z } = utkast, [x, y] = utkastSted(), navn = blyant.querySelector('.navn').value.trim();
    const id = leggInn({ navn: navn || (type === 'Stikkontakt' ? 'Stikk' : type), romId: r.id, type, kursId: sisteKurs, pos: posI(r.plan, x, y, w ? z : undefined) });
    utkast = null; tegner = false; blyant.hidden = true; blyant.replaceChildren(); velg({ e: u.navn, r: r.id, p: id, k: null, sagt: 'Tegnet inn med rødt.' });
});
$('tegn').addEventListener('click', () => { if (utkast) { avbryt(); return; } tegner = !tegner; sagt = ''; vis(); });

/* ---------- Trykk, dra og zoom ---------- */
const hvor = (sx, sy) => { const [x, y] = fraS(sx, sy), u = ruter.find(q => x >= q.x && x < q.x + q.b && y >= q.y && y < q.y + q.h); return u ? { u, x: x - u.ox, y: y - u.oy, ax: x, ay: y } : null; };
const trykk = (sx, sy) => {
    const t = hvor(sx, sy); if (!t) { velg({ e: null, r: null, k: null, p: null }); return; }
    if (t.u.slag === 'kurser') { const rad = (t.u.rader || []).find(q => t.ay >= q.y0 && t.ay < q.y1); if (kam.s * radH() < 13) velg({ e: 'Kurser', r: null, k: null, p: null }); else if (rad) velg(v.k === rad.k.id ? { k: null, p: null } : { k: rad.k.id, e: null, r: null, p: null }); return; }
    if (t.u.slag === 'snitt') { const q = t.u.snitt && t.u.snitt.q.find(q => { const a = t.u.snitt.Y(q.e.gulv), b = t.u.snitt.Y(q.e.gulv + q.e.hoyde); return t.ay < a && t.ay > b; }); velg({ e: v.e === 'Snitt' && q ? q.e.navn : 'Snitt', r: null, k: null, p: null }); return; }
    let b = null, bd = 22; if (kam.s > 26) for (const p of liste('punkter')) { const s = sted(p); if (!s || ruteMed(p.romId) !== t.u) continue; const [x, y] = tilS(s[0] + t.u.ox, s[1] + t.u.oy), d = Math.hypot(x - sx, y - sy); if (d < bd) { bd = d; b = p; } }
    const r = t.u.f.rom.find(q => inni(q.plan, t.x, t.y)) || t.u.f.rom.find(q => vegg(q.plan, t.x, t.y).d < Math.max(.3, 14 / kam.s));
    if (tegner) { if (!r) return; if (kam.s < (pc ? 24 : 18)) velg({ e: t.u.navn, r: null, k: null, p: null }); else settUtkast(t.u, r, t.x, t.y); return; }
    if (b) { velg({ p: v.p === b.id ? null : b.id, r: b.romId, e: t.u.navn, k: null }, { bli: v.r === b.romId }); return; }
    if (!pc && !v.e && !v.r && !v.k && kam.s < 18) { velg({ e: t.u.navn, r: null, k: null, p: null }); return; } // på telefon: først etasjen, så rommet
    if (r && r.id !== v.r) velg({ r: r.id, e: t.u.navn, k: null, p: null }); else velg({ e: v.r || !v.e ? t.u.navn : null, r: null, k: null, p: null });
};
const fingre = new Map(); let start = null, rort = 0;
const klemKam = () => { const min = maksUt(); kam.s = klem(kam.s, min, 320); kam.x = klem(kam.x, 0, ARK.b); kam.y = klem(kam.y, 0, ARK.d); };
const maksUt = () => Math.min(W / ARK.b, (H - T) / ARK.d) * .8;
const flyttet = () => { ferd = null; pekere = []; lag.classList.add('borte'); tegn(); maalestokk(); clearTimeout(rort); rort = setTimeout(hvil, 260); };
/** Når man har zoomet selv, finner arket ut hva man ser på */
const hvil = () => {
    if (utkast || fingre.size) return; const t = hvor(W / 2, (H - T) / 2), n = { e: null, r: null, p: null };
    if (t && kam.s > maksUt() * 1.9) { n.e = t.u.navn; const r = t.u.f && t.u.f.rom.find(q => inni(q.plan, t.x, t.y)); if (r) { const q = ramme([r]); if (q.b * kam.s > W * (pc ? .3 : .55) || q.d * kam.s > (H - T) * .5) { n.r = r.id; if (v.r === r.id) n.p = v.p; } } }
    if (v.k && !n.r) n.e = v.e; if (n.r) n.k = null; v = { ...v, ...n }; skrivAdresse(true); sagt = ''; vis(); tegn(); etterFerd();
};
lerret.addEventListener('pointerdown', e => { if (e.button) return; lerret.setPointerCapture(e.pointerId); fingre.set(e.pointerId, [e.clientX, e.clientY]); start = fingre.size === 1 ? { x: e.clientX, y: e.clientY, flytt: false, blyant: utkast && naerUtkast(e.clientX, e.clientY) } : { ...start, flytt: true, blyant: false }; });
const naerUtkast = (x, y) => { const [a, b] = utkastSted(), q = tilS(a + utkast.u.ox, b + utkast.u.oy); return Math.hypot(q[0] - x, q[1] - y) < 44; };
lerret.addEventListener('pointermove', e => {
    if (!fingre.has(e.pointerId)) return; const f = [...fingre.values()], foer = f.length > 1 ? [(f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2, Math.hypot(f[0][0] - f[1][0], f[0][1] - f[1][1])] : [...f[0], 1];
    if (!start.flytt && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 7) return; start.flytt = true; fingre.set(e.pointerId, [e.clientX, e.clientY]);
    if (start.blyant) { const [x, y] = fraS(e.clientX, e.clientY); settUtkast(utkast.u, utkast.r, klem(x - utkast.u.ox, utkast.r.plan.x, utkast.r.plan.x + utkast.r.plan.b), klem(y - utkast.u.oy, utkast.r.plan.y, utkast.r.plan.y + utkast.r.plan.d)); return; }
    const g = [...fingre.values()], etter = g.length > 1 ? [(g[0][0] + g[1][0]) / 2, (g[0][1] + g[1][1]) / 2, Math.hypot(g[0][0] - g[1][0], g[0][1] - g[1][1])] : [...g[0], 1], w = fraS(foer[0], foer[1]);
    lerret.classList.add('drar'); kam = { ...kam, s: klem(kam.s * etter[2] / foer[2], maksUt(), 320) }; kam.x = w[0] - (etter[0] - W / 2) / kam.s; kam.y = w[1] - (etter[1] - (H - T) / 2) / kam.s; klemKam(); flyttet();
});
const opp = e => { if (!fingre.delete(e.pointerId)) return; lerret.classList.remove('drar'); if (e.type === 'pointerup' && start && !start.flytt && !fingre.size) { if (utkast) { const t = hvor(e.clientX, e.clientY); if (t && t.u.f) { const r = t.u.f.rom.find(q => inni(q.plan, t.x, t.y)); if (r === utkast.r) settUtkast(t.u, r, t.x, t.y); } } else trykk(e.clientX, e.clientY); } };
lerret.addEventListener('pointerup', opp); lerret.addEventListener('pointercancel', opp);
lerret.addEventListener('wheel', e => { e.preventDefault(); const w = fraS(e.clientX, e.clientY), f = Math.exp(-klem(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * (e.ctrlKey ? .012 : .0022)); kam = { ...kam, s: klem(kam.s * f, maksUt(), 320) }; kam.x = w[0] - (e.clientX - W / 2) / kam.s; kam.y = w[1] - (e.clientY - (H - T) / 2) / kam.s; klemKam(); flyttet(); }, { passive: false });
addEventListener('keydown', e => {
    if (e.target.matches('input, select')) { if (e.key === 'Escape') avbryt(); return; }
    if (e.key === 'Escape') { if (utkast || tegner) avbryt(); else velg(v.p ? { p: null } : v.r ? { r: null } : { e: null, k: null }, { bli: !!v.p }); }
    if (e.key === '+' || e.key === '-') { kam = { ...kam, s: kam.s * (e.key === '+' ? 1.3 : 1 / 1.3) }; klemKam(); flyttet(); }
});

/* ---------- Start ---------- */
const lagKurser = () => { flyttNavn(); K = kurser(); for (const k of K) k.last = last(k.id); };
const maal = () => {
    W = innerWidth; H = innerHeight; pc = matchMedia('(min-width: 900px)').matches; D = Math.min(devicePixelRatio || 1, 3); T = $('felt').offsetHeight;
    lagKurser(); lerret.width = Math.round(W * D); lerret.height = Math.round(H * D); leggUt(); vis(); reis(maalet(), true); maalestokk();
};
vedEndring(lagKurser); lagKurser(); les(); new ResizeObserver(maal).observe(document.body);
const gammelEtter = etterFerd; addEventListener('transitionend', () => {}); setInterval(() => { if (!ferd) maalestokk(); }, 400);
