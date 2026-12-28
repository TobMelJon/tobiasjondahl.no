/* Det som står utenfor veggene: terreng, terrasser, carport, rekkverk, trapper og pipe. Regner og lager flater til Samler. */
import { inni, utvid } from './modell.js';

/* Bakken ved husets fire hjørner gir høyden overalt. Utenfor huset flater den ut. */
export function lagTerreng(T) {
  if (!T) return () => -0.14;
  const { r, h } = T, myk = t => (t < 0 ? -0.35 * (1 - Math.exp(t * 2.2)) : t > 1 ? 1 + 0.35 * (1 - Math.exp((1 - t) * 2.2)) : t);
  return (x, y) => { const a = myk((x - r.x0) / Math.max(r.x1 - r.x0, 1)), b = myk((y - r.y0) / Math.max(r.y1 - r.y0, 1)); return (h[0] * (1 - a) + h[1] * a) * (1 - b) + (h[3] * (1 - a) + h[2] * a) * b; };
}

/* Boks langs strekningen a–b på arket. n0–n1 er på tvers, z0–z1 er høyder i hver ende (et tall eller [start, slutt]). */
export function bjelke(S, a, b, n0, n1, z0, z1, uv = 1) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-4) return;
  const dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, nx = dy, ny = -dx, [p0, q0] = Array.isArray(z0) ? z0 : [z0, z0], [p1, q1] = Array.isArray(z1) ? z1 : [z1, z1];
  const P = (e, n, z) => { const o = e ? b : a; return [o[0] + nx * n, z, o[1] + ny * n, (e ? L : 0) * uv, z]; };
  S.flate(P(0, n1, p0), P(1, n1, q0), P(1, n1, q1), P(0, n1, p1), [nx, 0, ny]); S.flate(P(0, n0, p0), P(1, n0, q0), P(1, n0, q1), P(0, n0, p1), [-nx, 0, -ny]);
  S.flate(P(0, n0, p1), P(1, n0, q1), P(1, n1, q1), P(0, n1, p1), [0, 1, 0]); S.flate(P(0, n0, p0), P(1, n0, q0), P(1, n1, q0), P(0, n1, p0), [0, -1, 0]);
  const E = (e, n, z) => { const q = P(e, n, z); q[3] = n * uv; return q; };
  S.flate(E(0, n0, p0), E(0, n1, p0), E(0, n1, p1), E(0, n0, p1), [-dx, 0, -dy]); S.flate(E(1, n0, q0), E(1, n1, q0), E(1, n1, q1), E(1, n0, q1), [dx, 0, dy]);
}
const stolpe = (S, x, y, v, z0, z1) => bjelke(S, [x - v, y], [x + v, y], -v, v, z0, z1);

export function rekkverk(B, q, z) {
  const { fra: a, til: b } = q, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.1) return;
  const p = t => [a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L], h = q.hoyde, felt = Math.max(1, Math.round(L / 1.6));
  for (let i = 0; i <= felt; i++) { const s = p(L * i / felt); stolpe(B.tre, s[0], s[1], 0.035, z - 0.12, z + h); }
  if (q.tett) { bjelke(B.levegg, a, b, -0.018, 0.018, z + 0.04, z + h - 0.03); bjelke(B.tre, a, b, -0.05, 0.05, z + h - 0.03, z + h + 0.01); return; }
  bjelke(B.tre, a, b, -0.05, 0.05, z + h - 0.02, z + h + 0.02); bjelke(B.tre, a, b, -0.02, 0.02, z + 0.08, z + 0.12);
  const n = Math.max(1, Math.round(L / 0.125)); for (let i = 1; i < n; i++) { const t = L * i / n; bjelke(B.tre, p(t - 0.012), p(t + 0.012), -0.012, 0.012, z + 0.12, z + h - 0.02); }
}
/* fat(stoff, farge) gir Samler-en for den fargen. alle: alle uteplassene, for å finne hva carportstolpene skal bære. */
export function byggUteplass(fat, u, alle, terreng) {
  const rekk = f => ({ tre: fat('tre', f), levegg: fat('levegg', f) }), rf = u.rekkverkFarge || u.farge;
  if (u.type === 'trapp') { trapp({ tre: fat('tre', u.farge), rekk: fat('tre', rf) }, u, true); return; }
  const B = { tre: fat('tre', u.farge), dekk: fat('dekk', u.farge), betong: fat('betong', u.farge), stolpe: fat('tre', u.stolpeFarge || u.farge) };
  const z = u.hoyde, terr = u.type === 'terrasse', bunnI = (x, y) => terreng(x, y) - 0.05;
  const w = Math.max(...u.form.map(q => q[0])) - Math.min(...u.form.map(q => q[0])), d = Math.max(...u.form.map(q => q[1])) - Math.min(...u.form.map(q => q[1]));
  const topp = u.type === 'carport' ? B.betong : B.dekk, kant = u.type === 'carport' ? B.betong : B.tre;
  topp.felt(u.form, z, 1, (x, y) => (w >= d ? [y, x] : [x, y]));
  const lav = Math.min(...u.form.map(q => bunnI(...q)));
  if (terr && z - lav > 0.5) {
    kant.kant(u.form, z - 0.2, z - 0.001); kant.felt(utvid(u.form, -0.01), z - 0.05, -1);
    for (const [x, y] of u.stolper) stolpe(B.stolpe, x, y, 0.06, bunnI(x, y), z - 0.05);
  } else {
    kant.kant(u.form, Math.min(lav, z - 0.05), z - 0.001);
    for (const [x, y] of u.stolper) { const over = alle.filter(o => o !== u && o.type === 'terrasse' && o.hoyde > z + 1.5 && (inni(o.form, x, y) || inni(utvid(o.form, 0.15), x, y))).map(o => o.hoyde - 0.05); stolpe(B.stolpe, x, y, 0.06, Math.min(z, bunnI(x, y)), over.length ? Math.min(...over) : z + 2.3); }
  }
  for (const q of u.rekkverk) rekkverk(rekk(q.farge || rf), q, z);
}
/* Trappa sett ovenfra, med litt klaring: fire hjørner fra foten og opp, og retningen. */
export function trappehull(u) {
  const [a, b] = u.fra[2] <= u.til[2] ? [u.fra, u.til] : [u.til, u.fra], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, h = u.bredde / 2 + 0.04;
  return [[a[0] + dy * h, a[1] - dx * h], [b[0] + dy * h, b[1] - dx * h], [b[0] - dy * h, b[1] + dx * h], [a[0] - dy * h, a[1] + dx * h]];
}
export function trapp(B, u, aapen) {
  const [a, b] = u.fra[2] <= u.til[2] ? [u.fra, u.til] : [u.til, u.fra], dz = b[2] - a[2], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(dz / 0.18)), h = u.bredde / 2;
  const p = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (let i = 0; i < n; i++) { const z = a[2] + dz * (i + 1) / n; bjelke(B.tre, p(Math.max(0, i / n - 0.03 / L)), p((i + 1) / n), -h, h, z - 0.045, z - (i === n - 1 ? 0.002 : 0)); if (!aapen) bjelke(B.tre, p((i + 0.1) / n), p((i + 0.2) / n), -h + 0.02, h - 0.02, z - dz / n, z - 0.045); }
  for (const s of [-1, 1]) bjelke(B.tre, p(0), p(1), s * h - 0.025, s * h + 0.025, [a[2] - 0.02, b[2] - 0.28], [a[2] + dz / n + 0.02, b[2]]);
  if (aapen && dz > 0.6) for (const s of [-1, 1]) {
    const R = B.rekk || B.tre, e = u.aapen && u.aapen.side === s ? Math.max(0.2, 1 - u.aapen.n / L) : 1, zi = (t, o0, o1) => a[2] + dz * t + o0 + (o1 - o0) * t;
    bjelke(R, p(0), p(e), s * h - 0.03, s * h + 0.03, [zi(0, 0.95, 0.88), zi(e, 0.95, 0.88)], [zi(0, 0.99, 0.92), zi(e, 0.99, 0.92)]);
    const m = Math.max(1, Math.round(L * e / 0.14)); for (let i = 0; i <= m; i++) { const t = e * i / m, q = p(t), v = i % 8 && i !== m ? 0.012 : 0.03, x = q[0] + (b[1] - a[1]) / L * s * h, y = q[1] - (b[0] - a[0]) / L * s * h; stolpe(R, x, y, v, a[2] + dz * t, zi(t, 0.95, 0.88) + 0.01); }
  }
}
