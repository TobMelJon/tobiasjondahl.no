/* Eksempelmøbler. De er ikke fra dataene, og er bare der for å gi rommene målestokk. Av til noen slår dem på.
   Hvert rom møbleres etter navnet. Møblene legges langs veggene der det er plass, klar av dører, trapper og hverandre. */
import { inni, naermest } from './modell.js';
import { trappehull } from './ute.js';

const TRE = '#b48d5e', HVIT = '#eceae4', MORK = '#4a4f58', STOFF = '#8796a5', LYS = '#d9cdb9', GRONN = '#6d8b66';
/* En kloss: [langs veggen fra, til, ut fra veggen fra, til, bunn, topp, farge] */
const SENG = (b, l = 2.05) => [[0, b, 0, 0.06, 0, 0.95, TRE], [0, b, 0.06, l, 0.08, 0.34, TRE], [0.03, b - 0.03, 0.08, l - 0.03, 0.34, 0.55, HVIT], [0.03, b - 0.03, 0.75, l - 0.02, 0.5, 0.6, STOFF], ...(b > 1.3 ? [[0.12, b / 2 - 0.08, 0.14, 0.55, 0.55, 0.67, LYS], [b / 2 + 0.08, b - 0.12, 0.14, 0.55, 0.55, 0.67, LYS]] : [[0.15, b - 0.15, 0.14, 0.55, 0.55, 0.67, LYS]])];
const SOFA = b => [[0, b, 0, 0.9, 0.08, 0.42, STOFF], [0, b, 0, 0.22, 0.42, 0.82, STOFF], [0, 0.2, 0.22, 0.9, 0.42, 0.62, STOFF], [b - 0.2, b, 0.22, 0.9, 0.42, 0.62, STOFF], [0.28, 0.72, 0.24, 0.42, 0.42, 0.78, LYS]];
const bein = (a, b, c, d, h, f) => [[a, c], [b - 0.05, c], [a, d - 0.05], [b - 0.05, d - 0.05]].map(([u, n]) => [u, u + 0.05, n, n + 0.05, 0, h, f]);
const BORD = (a, b, c, d, h, f) => [[a, b, c, d, h - 0.035, h, f], ...bein(a + 0.03, b - 0.03, c + 0.03, d - 0.03, h - 0.035, f)];
const STOL = (u, n, rygg) => [[u, u + 0.44, n, n + 0.44, 0.42, 0.46, TRE], ...bein(u, u + 0.44, n, n + 0.44, 0.42, MORK), rygg > 0 ? [u, u + 0.44, n + 0.41, n + 0.44, 0.46, 0.88, TRE] : [u, u + 0.44, n, n + 0.03, 0.46, 0.88, TRE]];
const SPIS = (b, plasser) => { const l = BORD(0, b, 0.55, 1.4, 0.74, TRE); for (let i = 0; i < plasser; i++) { const u = b * (i + 0.5) / plasser - 0.22; l.push(...STOL(u, 0.22, -1), ...STOL(u, 1.29, 1)); } return l; };
const PLANTE = [[0.1, 0.4, 0.1, 0.4, 0, 0.32, HVIT], [0.05, 0.45, 0.05, 0.45, 0.42, 0.95, GRONN], [0.14, 0.36, 0.14, 0.36, 0.32, 1.2, GRONN]];
/* navn, bredde langs veggen, dybde, plass som må være fri foran, klosser og om det kan stå foran et vindu */
const m = (navn, b, d, foran, deler, lav = true, mer = {}) => ({ navn, b, d, foran, deler, lav, ...mer });
const SLAG = [
  [/^wc|toalett/i, () => [m('toalett', 0.4, 0.66, 0.4, TOALETT), m('servant', 0.5, 0.36, 0.4, SERVANT(0.5, 0.36))]],
  [/vaskerom/i, () => [m('vaskemaskiner', 1.24, 0.62, 0.5, [0, 0.62].flatMap(u => [[u + 0.01, u + 0.61, 0, 0.6, 0, 0.85, HVIT], [u + 0.14, u + 0.48, 0.6, 0.615, 0.3, 0.64, MORK]])), m('benk', 1.2, 0.6, 0.5, SERVANT(1.2, 0.6))]],
  [/bad|dusj/i, () => [m('dusj', 0.9, 0.9, 0.3, [[0, 0.9, 0, 0.9, 0, 0.05, HVIT], [0.42, 0.48, 0, 0.05, 0.9, 2.05, MORK], [0.36, 0.54, 0.05, 0.3, 2.02, 2.05, MORK]], false, { hjorne: 1 }), m('servant', 0.9, 0.46, 0.5, SERVANT(0.9, 0.46)), m('toalett', 0.4, 0.66, 0.4, TOALETT)]],
  [/kjøkken/i, a => [m('kjøkkenbenk', a > 9 ? 3 : 2.4, 0.62, 0.8, BENK(a > 9 ? 3 : 2.4), false, { hjorne: 1 }), m('kjøkkenbenk', 1.8, 0.62, 0.8, BENK(1.8), false, { ellers: 1 }), ...(a > 11 ? [m('spisebord', 1.4, 1.95, 0, SPIS(1.4, 2), true, { fritt: 1 })] : [])]],
  [/soverom|gjesterom|barnerom|hybel(?!bad)/i, a => [m('seng', a > 9 ? 1.6 : 0.95, 2.05, 0.5, SENG(a > 9 ? 1.6 : 0.95), true, { midt: 1 }), m('klesskap', a > 9 ? 1.8 : 1, 0.6, 0.6, SKAP(a > 9 ? 1.8 : 1), false, { hjorne: 1 }), ...(a > 11 ? [m('kommode', 1, 0.45, 0.6, SKUFFER(1, 0.45, 0.8))] : [])]],
  [/walk|garderobe/i, () => [m('klesskap', 1.6, 0.6, 0.6, SKAP(1.6), false, { hjorne: 1 }), m('klesskap', 1, 0.45, 0.5, SKAP(1, 0.45), false, { ellers: 1 })]],
  [/kontor/i, () => [m('pult', 1.4, 1.2, 0.1, [...BORD(0, 1.4, 0, 0.7, 0.74, TRE), [0.42, 0.98, 0.14, 0.18, 0.86, 1.2, MORK], [0.66, 0.74, 0.12, 0.2, 0.74, 0.88, MORK], ...STOL(0.48, 0.72, 1)]), m('pult', 1, 1.05, 0, [...BORD(0, 1, 0, 0.6, 0.74, TRE), [0.25, 0.75, 0.12, 0.16, 0.8, 1.12, MORK], ...STOL(0.28, 0.58, 1)], true, { ellers: 1 }), m('hylle', 0.9, 0.32, 0.6, HYLLE(0.9, 0.32), false, { hjorne: 1 })]],
  [/stue|opphold|allrom/i, a => [m('sofa', a > 14 ? 2.3 : 1.8, 2.1, 0.5, [...SOFA(a > 14 ? 2.3 : 1.8), ...BORD((a > 14 ? 2.3 : 1.8) / 2 - 0.5, (a > 14 ? 2.3 : 1.8) / 2 + 0.5, 1.35, 1.9, 0.42, TRE)], true, { midt: 1 }), m('tv-benk', 1.6, 0.42, 0.7, [[0, 1.6, 0, 0.42, 0.12, 0.48, TRE], [0.18, 1.42, 0.16, 0.2, 0.56, 1.26, MORK], [0.7, 0.9, 0.1, 0.28, 0.48, 0.57, MORK]], false, { mot: 'sofa' }), ...(a > 20 ? [m('spisebord', 1.9, 1.95, 0, SPIS(1.9, 3), true, { fritt: 1 }), m('spisebord', 1.3, 1.95, 0, SPIS(1.3, 2), true, { fritt: 1, ellers: 1 })] : []), m('plante', 0.5, 0.5, 0, PLANTE, true, { hjorne: 1 })]],
  [/bod|lager|teknisk/i, () => [m('hylle', 1.2, 0.4, 0.5, HYLLE(1.2, 0.4), false, { hjorne: 1 })]],
  [/gang|entr|inngang|hall/i, () => [m('skoskap', 0.9, 0.28, 0.8, SKUFFER(0.9, 0.28, 0.9))]]
];
function SKUFFER(b, d, h) { return [[0, b, 0, d, 0.06, h, HVIT], [0.02, b - 0.02, d, d + 0.012, h * 0.36, h * 0.37, MORK], [0.02, b - 0.02, d, d + 0.012, h * 0.66, h * 0.67, MORK]]; }
function SKAP(b, d = 0.6) { const l = [[0, b, 0, d, 0, 2.05, HVIT]], n = Math.round(b / 0.55); for (let i = 1; i < n; i++) l.push([b * i / n - 0.006, b * i / n + 0.006, d, d + 0.01, 0.04, 2, MORK]); return l; }
function HYLLE(b, d) { return [[0, 0.03, 0, d, 0, 1.9, TRE], [b - 0.03, b, 0, d, 0, 1.9, TRE], ...[0.08, 0.5, 0.95, 1.4, 1.87].map(y => [0.03, b - 0.03, 0, d, y, y + 0.03, TRE]), [0.08, b * 0.6, 0.04, d - 0.06, 0.53, 0.78, STOFF], [b * 0.3, b - 0.08, 0.04, d - 0.06, 0.98, 1.22, LYS]]; }
function SERVANT(b, d) { return [[0, b, 0, d, 0.25, 0.82, HVIT], [-0.01, b + 0.01, 0, d + 0.01, 0.82, 0.87, LYS], [b / 2 - 0.02, b / 2 + 0.02, 0.03, 0.16, 0.87, 1.02, MORK]]; }
function BENK(b) {
  const c = b - 0.62, p = 0.62 + c * 0.62, v = 0.62 + c * 0.12;
  return [[0, 0.62, 0, 0.62, 0, 2.05, HVIT], [0.62, b, 0.02, 0.58, 0.1, 0.87, HVIT], [0.62, b, 0, 0.62, 0.87, 0.91, TRE], [0.62, b, 0, 0.33, 1.45, 2.05, HVIT], [p, p + 0.46, 0.12, 0.5, 0.91, 0.914, MORK], [v, v + 0.4, 0.13, 0.49, 0.91, 0.914, '#b9bec4'], [v + 0.18, v + 0.21, 0.06, 0.09, 0.91, 1.17, '#8b929b'], [v + 0.18, v + 0.21, 0.06, 0.24, 1.15, 1.18, '#8b929b'],
    ...[1, 2, 3].flatMap(i => { const u = 0.62 + c * i / 4; return [[u - 0.005, u + 0.005, 0.58, 0.588, 0.14, 0.84, MORK], [u - 0.004, u + 0.004, 0.33, 0.336, 1.47, 2.03, MORK]]; })];
}
const TOALETT = [[0.02, 0.38, 0, 0.18, 0, 0.85, HVIT], [0.05, 0.35, 0.18, 0.62, 0, 0.36, HVIT], [0.02, 0.38, 0.18, 0.66, 0.36, 0.42, HVIT]];

/* Overlapper to konvekse firkanter? */
const akser = q => q.map((a, i) => { const b = q[(i + 1) % q.length]; return [b[1] - a[1], a[0] - b[0]]; });
const treffer = (p, q) => ![...akser(p), ...akser(q)].some(([x, y]) => { const f = l => l.map(a => a[0] * x + a[1] * y), a = f(p), b = f(q); return Math.max(...a) <= Math.min(...b) + 1e-6 || Math.max(...b) <= Math.min(...a) + 1e-6; });
/* Firkant fra et sted med retning langs (dx, dy) og ut (nx, ny) */
const firkant = (o, u0, u1, n0, n1) => [[u0, n0], [u1, n0], [u1, n1], [u0, n1]].map(([u, n]) => [o.x + o.dx * u + o.nx * n, o.y + o.dy * u + o.ny * n]);

/* Møblene i en etasje: [{ navn, rom, gulv, flate, sted, deler }] */
export function moblerEtasje(H, e) {
  const sperr = [], glass = [];
  for (const v of e.vegger) for (const o of v.apn) {
    const s = { x: v.a[0], y: v.a[1], dx: v.dx, dy: v.dy, nx: v.dy, ny: -v.dx };
    if (o.type === 'vindu') glass.push(firkant(s, o.s0 - 0.05, o.s1 + 0.05, -0.7, v.t + 0.7)); else if (o.bunn < 0.3) { const d = Math.min(1, o.s1 - o.s0 + 0.1); sperr.push(firkant(s, o.s0 - 0.12, o.s1 + 0.12, -d, v.t + d)); }
  }
  for (const u of H.uteplasser) if (u.inne && u.fra && u.til) { const t = trappehull(u); sperr.push(t); const L = Math.hypot(u.til[0] - u.fra[0], u.til[1] - u.fra[1]) || 1, dx = (u.til[0] - u.fra[0]) / L, dy = (u.til[1] - u.fra[1]) / L; for (const [p, f] of [[u.fra, -1], [u.til, 1]]) sperr.push([[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].map(([s, n]) => [p[0] - dy * s + dx * f * n, p[1] + dx * s + dy * f * n])); }
  const ut = [];
  for (const r of e.rom) {
    const slag = SLAG.find(q => q[0].test(r.navn || '')); if (!slag) continue; const tatt = [], lagt = {}, form = r.form, areal = r.areal || 0; let senter = form.reduce((a, q) => [a[0] + q[0] / form.length, a[1] + q[1] / form.length], [0, 0]);
    const inne = f => f.every((a, i) => { const b = f[(i + 1) % f.length]; for (let k = 0; k < 6; k++) { const p = [a[0] + (b[0] - a[0]) * k / 6, a[1] + (b[1] - a[1]) * k / 6]; if (!inni(form, ...p) && naermest(form, ...p).d > 0.03) return false; } return true; });
    for (const t of slag[1](areal)) {
      if (t.ellers && lagt[t.navn]) continue; let best = null, bv = -Infinity;
      const prov = (o, poeng, fri) => { const f = firkant(o, 0, t.b, 0, t.d); if (poeng <= bv) return; const g = fri ? firkant(o, -fri, t.b + fri, -fri, t.d + fri) : firkant(o, 0, t.b, 0, t.d + t.foran); if (!inne(fri ? g : f) || sperr.some(q => treffer(q, f)) || tatt.some(q => treffer(q, g)) || (!t.lav && glass.some(q => treffer(q, f)))) return; if (t.fritt && lagt.sofa && lagt['tv-benk'] && treffer(f, firkant(lagt.sofa.o, 0.3, lagt.sofa.b - 0.3, 0, 5))) { poeng -= 4; if (poeng <= bv) return; } bv = poeng; best = { o, f }; };
      form.forEach((a, i) => {
        const b = form[(i + 1) % form.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) return; const dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L; let nx = -dy, ny = dx; if (!inni(form, (a[0] + b[0]) / 2 + nx * 0.05, (a[1] + b[1]) / 2 + ny * 0.05)) { nx = -nx; ny = -ny; }
        if (t.fritt) { for (let u = 0.6; u < L - t.b - 0.5; u += 0.25) for (let n = 0.45; n < 6; n += 0.25) prov({ x: a[0] + dx * u + nx * n, y: a[1] + dy * u + ny * n, dx, dy, nx, ny }, -n * 0.3 - Math.abs(u + t.b / 2 - L / 2) * 0.1, 0.35); return; }
        if (L < t.b + 0.02) return; const n = Math.max(1, Math.ceil((L - t.b - 0.04) / 0.15));
        for (let k = 0; k <= n; k++) { const u = 0.02 + (L - t.b - 0.04) * k / n, kant = Math.min(u, L - t.b - u), o = { x: a[0] + dx * u + nx * 0.015, y: a[1] + dy * u + ny * 0.015, dx, dy, nx, ny }; let p = t.hjorne ? -kant * 2 : t.midt ? L * 0.15 - Math.abs(u + t.b / 2 - L / 2) * 0.6 : -kant * 0.4;
          const s = t.mot && lagt[t.mot]; if (s) { const c = [o.x + dx * t.b / 2, o.y + dy * t.b / 2], q = [c[0] - s.o.x, c[1] - s.o.y], side = q[0] * s.o.dx + q[1] * s.o.dy - s.b / 2, fram = q[0] * s.o.nx + q[1] * s.o.ny; p = -Math.abs(side) * 2 + (nx * s.o.nx + ny * s.o.ny < -0.7 && fram > 2 ? 5 : 0) - Math.abs(fram - 3.4) * 0.2; }
          prov(o, p); }
      });
      if (!best) continue; tatt.push(t.foran ? firkant(best.o, 0, t.b, 0, t.d + t.foran * 0.8) : best.f); lagt[t.navn] = { o: best.o, b: t.b }; ut.push({ navn: t.navn, rom: r, gulv: e.gulv, flate: best.f, sted: best.o, deler: t.deler });
    }
  }
  return ut;
}
/* Legger klossene i én samler per farge */
export function tegnMobler(l, samler) {
  for (const t of l) for (const [u0, u1, n0, n1, h0, h1, farge] of t.deler) {
    const S = samler(farge), o = t.sted, f = firkant(o, u0, u1, n0, n1), y0 = t.gulv + h0 + 0.004, y1 = t.gulv + h1 + 0.004, p = (q, y) => [q[0], y, q[1]], [a, b, c, d] = f;
    S.flate(p(a, y1), p(b, y1), p(c, y1), p(d, y1), [0, 1, 0]); if (h0 > 0.3) S.flate(p(a, y0), p(b, y0), p(c, y0), p(d, y0), [0, -1, 0]);
    for (const [q, r, x, z] of [[a, b, -o.nx, -o.ny], [b, c, o.dx, o.dy], [c, d, o.nx, o.ny], [d, a, -o.dx, -o.dy]]) S.flate(p(q, y0), p(r, y0), p(r, y1), p(q, y1), [x, 0, z]);
  }
}
