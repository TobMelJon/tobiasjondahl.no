/* Å gå inne i øyehøyde. Gulvet i en etasje deles i små ruter. En rute er ledig når det er plass til en kropp der,
   eller når den ligger i en døråpning. Veien til dit man trykker, finnes gjennom de ledige rutene. */
import { inni, naermest } from './modell.js';
import { trappehull } from './ute.js';

const R = 0.12, KROPP = 0.24;
export const OYE = 1.6;

export function lagGange(H, e) {
  const l = e.rom.flatMap(r => r.form); if (!l.length) return null;
  const x0 = Math.min(...l.map(q => q[0])) - 0.3, y0 = Math.min(...l.map(q => q[1])) - 0.3, B = Math.ceil((Math.max(...l.map(q => q[0])) + 0.3 - x0) / R), D = Math.ceil((Math.max(...l.map(q => q[1])) + 0.3 - y0) / R), fri = new Uint8Array(B * D);
  const trapper = H.uteplasser.filter(u => u.inne && (Math.abs(Math.min(u.fra[2], u.til[2]) - e.gulv) < 1 || Math.abs(u.hoyde - e.gulv) < 0.6)).map(trappehull);
  const dorer = []; for (const v of e.vegger) if (v.slag !== 'ytter') for (const o of v.apn) if (o.type !== 'vindu' && o.bunn < 0.25) dorer.push({ v, o, n0: ((v.a[0] + v.ya[0]) / 2 - v.a[0]) * v.dy - ((v.a[1] + v.ya[1]) / 2 - v.a[1]) * v.dx });
  for (let j = 0; j < D; j++) for (let i = 0; i < B; i++) {
    const p = [x0 + (i + 0.5) * R, y0 + (j + 0.5) * R]; let ok = e.rom.some(r => inni(r.form, ...p) && naermest(r.form, ...p).d > KROPP) && !trapper.some(t => inni(t, ...p) || naermest(t, ...p).d < 0.12);
    for (const { v, o, n0 } of ok ? [] : dorer) { const dx = p[0] - v.a[0], dy = p[1] - v.a[1], s = dx * v.dx + dy * v.dy, n = dx * v.dy - dy * v.dx, k = Math.min(0.2, (o.s1 - o.s0) / 3); if (s > o.s0 + k && s < o.s1 - k && Math.abs(n - n0) < v.t / 2 + KROPP + R) { ok = true; break; } }
    /* rundt eksempelmøblene trengs litt mindre plass enn mot en vegg */
    if (ok && e.mobler && e.mobler.some(t => inni(t.flate, ...p) || naermest(t.flate, ...p).d < 0.14)) ok = false;
    fri[j * B + i] = ok ? 1 : 0;
  }
  const rute = (x, y) => [Math.floor((x - x0) / R), Math.floor((y - y0) / R)], midt = k => [x0 + (k % B + 0.5) * R, y0 + (Math.floor(k / B) + 0.5) * R], ledig = (x, y) => { const [i, j] = rute(x, y); return i >= 0 && j >= 0 && i < B && j < D && !!fri[j * B + i]; };
  const rett = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (R / 2)); for (let i = 1; i <= n; i++) if (!ledig(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };
  const naer = (x, y, blant) => { let best = -1, bd = Infinity; for (let k = 0; k < fri.length; k++) if (blant ? blant[k] >= 0 : fri[k]) { const q = midt(k), d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < bd) { bd = d; best = k; } } return best; };
  /* Veien fra a til så nær b som det går an å komme, som en kort liste med punkter. */
  const vei = (a, b) => {
    const s = naer(...a); if (s < 0) return []; const fra = new Int32Array(fri.length).fill(-1), ko = [s]; fra[s] = s;
    for (let h = 0; h < ko.length; h++) { const k = ko[h], i = k % B, j = Math.floor(k / B); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = i + dx, y = j + dy, n = y * B + x; if (x < 0 || y < 0 || x >= B || y >= D || !fri[n] || fra[n] >= 0 || (dx && dy && (!fri[j * B + x] || !fri[y * B + i]))) continue; fra[n] = k; ko.push(n); } }
    const rekke = []; for (let k = naer(...b, fra); k !== s; k = fra[k]) rekke.push(midt(k)); rekke.push(midt(s)); rekke.reverse();
    const ut = []; let i = 0; while (i < rekke.length - 1) { let j = rekke.length - 1; while (j > i + 1 && !rett(rekke[i], rekke[j])) j--; ut.push(rekke[j]); i = j; } return ut;
  };
  const rom = (x, y) => e.rom.find(r => inni(r.form, x, y)) || e.rom.map(r => [naermest(r.form, x, y).d, r]).sort((a, b) => a[0] - b[0])[0][1];
  /* dørene ut av et rom, med rommet på den andre siden */
  const ut = r => dorer.flatMap(({ v, o, n0 }) => { const m = (o.s0 + o.s1) / 2, p = n => [v.a[0] + v.dx * m + v.dy * n, v.a[1] + v.dy * m - v.dx * n], a = e.rom.find(q => inni(q.form, ...p(n0 - 0.35))), b = e.rom.find(q => inni(q.form, ...p(n0 + 0.35))); if (!a || !b || a === b || (a !== r && b !== r)) return []; const [x, y] = p(n0); return [{ til: a === r ? b : a, x, y, h: Math.min(o.topp, e.H) }]; });
  /* innetrappene fra denne etasjen: hvor man stiller seg, hvor man kommer ut, og hvilken etasje det er */
  const trapp = H.uteplasser.filter(u => u.inne && u.fra && u.til).flatMap(u => {
    const [lav, hoy] = u.fra[2] <= u.til[2] ? [u.fra, u.til] : [u.til, u.fra], opp = Math.abs(lav[2] - e.gulv) < 0.8, ned = !opp && Math.abs(hoy[2] - e.gulv) < 0.8; if (!opp && !ned) return [];
    const [a, b] = opp ? [lav, hoy] : [hoy, lav], til = H.etasjer.filter(q => q !== e && q.rom.length).sort((p, q) => Math.abs(p.gulv - b[2]) - Math.abs(q.gulv - b[2]))[0]; if (!til || Math.abs(til.gulv - b[2]) > 0.8) return [];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L; return [{ opp, til, fra: [a[0] - dx * 0.45, a[1] - dy * 0.45], a, b }];
  });
  /* Det største glasset i ytterveggen til et rom, og et sted å stå et stykke fra det. Vinduer side om side teller sammen. */
  const utsikt = (r, smal) => {
    let best = null; for (const v of e.vegger) if (v.slag === 'ytter') {
      let l = v.apn.filter(o => o.type === 'vindu' || o.type === 'åpning' || o.s1 - o.s0 > 1.35).filter(o => { const m = (o.s0 + o.s1) / 2; return inni(r.form, v.a[0] + v.dx * m - v.dy * 0.4, v.a[1] + v.dy * m + v.dx * 0.4); }); if (!l.length) continue; if (smal) l = [l.sort((a, b) => (b.s1 - b.s0) * (b.topp - b.bunn) - (a.s1 - a.s0) * (a.topp - a.bunn))[0]];
      const fl = l.map(o => (o.s1 - o.s0) * (o.topp - o.bunn)), sum = fl.reduce((a, b) => a + b, 0), m = l.reduce((a, o, i) => a + (o.s0 + o.s1) / 2 * fl[i], 0) / sum; if (!best || sum > best.sum) best = { sum, x: v.a[0] + v.dx * m, z: v.a[1] + v.dy * m, nx: -v.dy, nz: v.dx };
    }
    if (!best || best.sum < 0.8) return null; let sted = null, bv = -Infinity;
    for (let k = 0; k < fri.length; k++) if (fri[k]) { const q = midt(k); if (!inni(r.form, ...q)) continue; const dx = q[0] - best.x, dz = q[1] - best.z, inn = dx * best.nx + dz * best.nz, side = Math.abs(dx * best.nz - dz * best.nx), v = Math.min(inn, 4.2) - Math.abs(side - 0.7) * 0.6 - Math.max(0, inn - 4.2) * 0.5; if (v > bv) { bv = v; sted = q; } }
    return sted && { sted, mot: [best.x, best.z] };
  };
  /* Et rom uten vindu ses best fra kanten og inn mot midten */
  const oversikt = r => { const c = r.form.reduce((a, q) => [a[0] + q[0] / r.form.length, a[1] + q[1] / r.form.length], [0, 0]); let sted = null, bv = 0.5; for (let k = 0; k < fri.length; k++) if (fri[k]) { const q = midt(k), v = Math.hypot(q[0] - c[0], q[1] - c[1]); if (v > bv && inni(r.form, ...q)) { bv = v; sted = q; } } return sted && { sted, mot: c }; };
  /* Et utsnitt på skrå gjennom rommet, med mest mulig gulv, glass og møbler innenfor synsfeltet (vid, i radianer) */
  const skraatt = (r, vid) => {
    const m = r.midt, x = r.form.map(q => q[0]), y = r.form.map(q => q[1]), ax = Math.min(...x), bx = Math.max(...x), ay = Math.min(...y), by = Math.max(...y), mal = [], st = Math.max(0.5, Math.sqrt((r.areal || 10) / 18));
    for (let i = ax + st / 2; i < bx; i += st) for (let j = ay + st / 2; j < by; j += st) if (inni(r.form, i, j)) mal.push([i, j, 1]); const gulv = mal.length || 1; for (const q of mal) q[2] = 1 / gulv;
    const glass = []; for (const v of e.vegger) if (v.slag === 'ytter') for (const o of v.apn) if (o.type === 'vindu' || o.s1 - o.s0 > 1.35) { const s = (o.s0 + o.s1) / 2, q = [v.a[0] + v.dx * s - v.dy * 0.3, v.a[1] + v.dy * s + v.dx * 0.3]; if (inni(r.form, ...q)) glass.push([...q, (o.s1 - o.s0) * (o.topp - o.bunn)]); }
    const gs = glass.reduce((a, q) => a + q[2], 0); for (const q of glass) mal.push([q[0], q[1], 0.9 * q[2] / gs]);
    const mob = (e.mobler || []).filter(t => t.rom === r).map(t => [t.flate.reduce((a, q) => a + q[0] / 4, 0), t.flate.reduce((a, q) => a + q[1] / 4, 0), t]); const vekt = t => (/benk/.test(t.navn) && t.navn !== 'tv-benk' ? 4 : t.navn === 'sofa' ? 2 : 1), vs = mob.reduce((a, q) => a + vekt(q[2]), 0);
    /* flere punkter langs hvert møbel, så en lang benk teller etter hvor mye av den man ser */
    for (const q of mob) { const [a, c, d, h] = q[2].flate; for (const u of [0.12, 0.37, 0.63, 0.88]) mal.push([((a[0] + h[0]) * (1 - u) + (c[0] + d[0]) * u) / 2, ((a[1] + h[1]) * (1 - u) + (c[1] + d[1]) * u) / 2, 1.5 * vekt(q[2]) / vs / 4, 1]); }
    /* omtrent 45 steder å stå er nok, også i et stort rom */
    let steder = []; for (let k = 0; k < fri.length; k++) if (fri[k]) { const q = midt(k); if (inni(r.form, ...q)) steder.push([q, k % B, Math.floor(k / B)]); } const hopp = Math.max(1, Math.round(Math.sqrt(steder.length / 45))), f = steder.filter(q => q[1] % hopp === 0 && q[2] % hopp === 0); if (f.length > 8) steder = f;
    let best = null; for (const [q] of steder) {
      const se = mal.map(p => { const dx = p[0] - q[0], dz = p[1] - q[1], d = Math.hypot(dx, dz); if (d < 0.8) return p[3] ? [0, -0.5, p] : null; for (let t = 0.3; t < d - 0.35; t += 0.45) if (!inni(r.form, q[0] + dx / d * t, q[1] + dz / d * t)) return null; return [Math.atan2(-dx, -dz), p[2] * (p[3] && d < 1.3 ? 0.5 : 1) * Math.min(1, 0.55 + d / 7), p, d]; }).filter(Boolean), minus = se.filter(v => v[1] < 0).length * 0.12;
      for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16; let v = -minus; for (const p of se) if (p[1] > 0) { const d = Math.abs(Math.atan2(Math.sin(p[0] - a), Math.cos(p[0] - a))); if (d < vid * 0.46) v += p[1]; else if (d < vid * 0.6) v += p[1] * 0.3; } if (!best || v > best.v) best = { v, sted: q, az: a }; } }
    return best;
  };
  const start = r => { const k = naer(r.midt.x, r.midt.y); return k < 0 ? null : midt(k); };
  return { ledig, vei, rom, ut, start, utsikt, oversikt, skraatt, trapp, naer: (x, y) => { const k = naer(x, y); return k < 0 ? null : midt(k); }, gulv: e.gulv };
}
