/* Fra data til geometri, uten noe som tegner. Leser samlingene i DATAMODELL.md og regner ut etasjer, rom, vegger,
   åpninger og takflater. Alt er i meter på arket: x mot høyre, y nedover (mot forsiden). Høyder er fra nederste gulv.
   Data som mangler eller er ødelagt, blir hoppet over og havner i en av manglistene. Ingenting gjettes inn i huset. */

export const ETASJER = ['Kjeller / sokkel', '1. etasje', '2. etasje', 'Loft'];
export const UTE = 'Ute';
const IKKE = 'Ikke plassert';

const STD = { hoyde: 2.4, dekke: 0.3, yttervegg: 0.2, innervegg: 0.1, vinkel: 27, utstikk: 0.5, takflat: 0.2 };
const GAP = 0.4;        /* to rom med mindre avstand enn dette deler vegg */
const OVERLAPP = 0.25;  /* så mye kan to rom overlappe uten at det regnes som feil */
const HAKK = 0.16;      /* mindre sprang i ytterveggen er unøyaktige mål, ikke arkitektur */

export const tall = v => typeof v === 'number' && Number.isFinite(v);
const mellom = (v, a, b) => tall(v) && v >= a && v <= b;
const klem = (v, a, b) => Math.max(a, Math.min(b, v));
export const liste = o => (o && typeof o === 'object' ? Object.entries(o).filter(([, r]) => r && typeof r === 'object').map(([id, r]) => ({ ...r, id })) : []);
const navnSort = (a, b) => String(a.navn || '').localeCompare(String(b.navn || ''), 'nb', { numeric: true });

/* ---------- plan ---------- */
export function areal(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
export function inni(p, x, y) {
  let inne = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inne = !inne;
  }
  return inne;
}
/* Nærmeste punkt på kanten av p, med avstand og retning ut av figuren. */
export function naermest(p, x, y) {
  let best = { d: Infinity };
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    if (!l) continue;
    const t = klem(((x - a[0]) * dx + (y - a[1]) * dy) / l, 0, 1), px = a[0] + t * dx, py = a[1] + t * dy, d = Math.hypot(x - px, y - py);
    if (d < best.d) { const L = Math.sqrt(l); best = { d, x: px, y: py, nx: dy / L, ny: -dx / L }; }
  }
  return best;
}
const ramme = pkt => { const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const [x, y] of pkt) { r.x0 = Math.min(r.x0, x); r.y0 = Math.min(r.y0, y); r.x1 = Math.max(r.x1, x); r.y1 = Math.max(r.y1, y); } return r; };
/* Midten av rommet der det er best plass til et navn. I et rektangel er det midtpunktet, i en L ligger det i den største delen. */
function midte(p) {
  const r = ramme(p), N = 24;
  let best = null;
  const prov = (x, y, pluss) => { if (!inni(p, x, y)) return; const d = Math.min(naermest(p, x, y).d, 3) + pluss; if (!best || d > best.d + 1e-6) best = { x, y, d }; };
  prov((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0.05);
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) prov(r.x0 + (r.x1 - r.x0) * i / N, r.y0 + (r.y1 - r.y0) * j / N, 0);
  return best || { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
}
/* Hjørnene i rommet, eller null når målene ikke kan brukes. Alltid samme omløpsretning, så (dy, -dx) peker ut. */
export function romForm(plan) {
  if (!plan || !['x', 'y', 'b', 'd'].every(k => tall(plan[k]))) return null;
  if (!mellom(plan.b, 0.3, 80) || !mellom(plan.d, 0.3, 80) || Math.abs(plan.x) > 500 || Math.abs(plan.y) > 500) return null;
  let p = null;
  if (Array.isArray(plan.hjorner)) {
    const h = plan.hjorner.map(q => (Array.isArray(q) ? [q[0], q[1]] : q && typeof q === 'object' ? [q.x, q.y] : [])).filter(q => tall(q[0]) && tall(q[1]));
    const ren = h.filter((q, i) => { const f = h[(i + h.length - 1) % h.length]; return Math.hypot(q[0] - f[0], q[1] - f[1]) > 0.01; });
    if (ren.length >= 3 && h.length === plan.hjorner.length && Math.abs(areal(ren)) > 0.2) p = ren;
  }
  if (!p) p = [[plan.x, plan.y], [plan.x + plan.b, plan.y], [plan.x + plan.b, plan.y + plan.d], [plan.x, plan.y + plan.d]];
  if (areal(p) < 0) p.reverse();
  return p;
}

/* ---------- vegger ---------- */
const kanter = p => p.map((a, i) => { const b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L; return { a, b, L, dx, dy, nx: dy, ny: -dx }; });
const kryss = (a, d, b, e) => { const n = d[0] * e[1] - d[1] * e[0]; if (Math.abs(n) < 1e-6) return null; return ((b[0] - a[0]) * e[1] - (b[1] - a[1]) * e[0]) / n; };

/* Deler hver romkant i biter som enten er mot et annet rom (én felles vegg) eller mot det fri. */
function delKanter(rom, tInner) {
  const alle = rom.map(r => kanter(r.form)), ute = [], inne = [];
  alle.forEach((ks, ri) => ks.forEach(k => {
    const kutt = [0, k.L], naboer = [];
    alle.forEach((ls, rj) => {
      if (rj === ri) return;
      for (const l of ls) {
        const p = k.dx * l.dx + k.dy * l.dy, s = q => (q[0] - k.a[0]) * k.dx + (q[1] - k.a[1]) * k.dy;
        if (Math.abs(p) > 0.998) {
          const av = (l.a[0] - k.a[0]) * k.nx + (l.a[1] - k.a[1]) * k.ny, s0 = Math.max(0, Math.min(s(l.a), s(l.b))), s1 = Math.min(k.L, Math.max(s(l.a), s(l.b)));
          if (s1 - s0 < 0.02) continue;
          if (p < 0 && av <= GAP && av >= -OVERLAPP) { naboer.push({ s0, s1, av, rom: rj }); kutt.push(s0, s1); }
          else if (p > 0 && Math.abs(av) < 0.02 && rj < ri) { naboer.push({ s0, s1, av: 0, lik: true }); kutt.push(s0, s1); }
        } else {
          const t = kryss(k.a, [k.dx, k.dy], l.a, [l.dx, l.dy]);
          if (t != null && t > 0 && t < k.L) { const u = kryss(l.a, [l.dx, l.dy], k.a, [k.dx, k.dy]); if (u > -0.01 && u < l.L + 0.01) kutt.push(t); }
        }
      }
    });
    kutt.sort((a, b) => a - b);
    const biter = [];
    for (let i = 1; i < kutt.length; i++) {
      const s0 = kutt[i - 1], s1 = kutt[i], m = (s0 + s1) / 2;
      if (s1 - s0 < 0.005) continue;
      const nb = naboer.filter(n => n.s0 <= m && n.s1 >= m).sort((a, b) => Math.abs(a.av) - Math.abs(b.av))[0];
      const mx = k.a[0] + k.dx * m + k.nx * 0.03, my = k.a[1] + k.dy * m + k.ny * 0.03;
      let b;
      if (nb && nb.lik) continue;
      if (nb) b = { type: 'felles', s0, s1, av: nb.av, rom: [ri, nb.rom] };
      else { const j = rom.findIndex((r, q) => q !== ri && inni(r.form, mx, my)); b = j >= 0 ? { type: 'felles', s0, s1, av: 0, rom: [ri, j] } : { type: 'ute', s0, s1, rom: [ri] }; }
      const f = biter[biter.length - 1];
      if (f && f.type === b.type && Math.abs(f.s1 - b.s0) < 0.01 && Math.abs((f.av || 0) - (b.av || 0)) < 0.005 && f.rom[1] === b.rom[1]) f.s1 = s1; else biter.push(b);
    }
    for (const b of biter) {
      const pkt = (s, o) => [k.a[0] + k.dx * s + k.nx * o, k.a[1] + k.dy * s + k.ny * o];
      if (b.type === 'ute') ute.push({ a: pkt(b.s0, 0), b: pkt(b.s1, 0), rom: ri });
      else inne.push({ a: pkt(b.s0, b.av / 2), b: pkt(b.s1, b.av / 2), dx: k.dx, dy: k.dy, L: b.s1 - b.s0, t: Math.max(tInner, b.av), rom: b.rom });
    }
  }));
  /* Den samme veggen er funnet fra begge sider. Behold én, og bare den delen som ikke er dekket fra før. */
  const vegger = [];
  for (const v of inne.sort((a, b) => b.L - a.L)) {
    let biter = [[0, v.L]];
    for (const w of vegger) {
      if (Math.abs(v.dx * w.dx + v.dy * w.dy) < 0.998) continue;
      if (Math.abs((w.a[0] - v.a[0]) * v.dy - (w.a[1] - v.a[1]) * v.dx) > 0.06) continue;
      const s = q => (q[0] - v.a[0]) * v.dx + (q[1] - v.a[1]) * v.dy, w0 = Math.min(s(w.a), s(w.b)), w1 = Math.max(s(w.a), s(w.b));
      biter = biter.flatMap(([a, b]) => [[a, Math.min(b, w0)], [Math.max(a, w1), b]].filter(q => q[1] - q[0] > 0.03));
    }
    for (const [a, b] of biter) vegger.push({ ...v, a: [v.a[0] + v.dx * a, v.a[1] + v.dy * a], b: [v.a[0] + v.dx * b, v.a[1] + v.dy * b], L: b - a });
  }
  return { ute, inne: vegger };
}

/* Setter bitene mot det fri sammen til lukkede omriss. Små hull mellom rommene (veggtykkelser) blir tettet. */
function kjed(biter) {
  const igjen = new Set(biter), sloyfer = [];
  while (igjen.size) {
    const start = igjen.values().next().value; igjen.delete(start);
    const l = [start]; let naa = start;
    for (;;) {
      let best = null, bd = 0.62;
      for (const p of igjen) { const d = Math.hypot(p.a[0] - naa.b[0], p.a[1] - naa.b[1]); if (d < bd - 1e-6) { bd = d; best = p; } }
      const lukk = Math.hypot(start.a[0] - naa.b[0], start.a[1] - naa.b[1]);
      if (l.length > 1 && lukk <= bd + 1e-6 && lukk < 0.62) break;
      if (!best) break;
      igjen.delete(best); l.push(best); naa = best;
    }
    sloyfer.push(l);
  }
  return sloyfer.map(l => {
    let pkt = [];
    l.forEach((p, i) => { const n = l[(i + 1) % l.length]; pkt.push({ p: p.a, bro: false }, { p: p.b, bro: Math.hypot(n.a[0] - p.b[0], n.a[1] - p.b[1]) > 0.01 }); });
    pkt = pkt.filter((q, i) => { const n = pkt[(i + 1) % pkt.length]; return Math.hypot(n.p[0] - q.p[0], n.p[1] - q.p[1]) > 0.01; });
    return forenkle(pkt);
  }).filter(p => p.length >= 3 && Math.abs(areal(p)) > 0.05);
}
function forenkle(pkt) {
  for (let runde = 0; runde < 200 && pkt.length > 3; runde++) {
    let endret = false;
    const n = pkt.length, P = i => pkt[(i + n) % n].p, ret = i => { const a = P(i), b = P(i + 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L, L]; };
    for (let i = 0; i < n; i++) {
      const f = ret(i - 1), k = ret(i), e = ret(i + 1);
      /* rett fram: hjørnet er ikke noe hjørne */
      if (Math.abs(f[0] * k[1] - f[1] * k[0]) < 0.004 && f[0] * k[0] + f[1] * k[1] > 0) { pkt[(i - 1 + n) % n].bro = pkt[(i - 1 + n) % n].bro && pkt[i].bro; pkt.splice(i, 1); endret = true; break; }
      const kort = pkt[i].bro || k[2] < HAKK;
      if (!kort || n < 5) continue;
      const lik = f[0] * e[0] + f[1] * e[1];
      if (lik > 0.995) {
        const of = P(i)[0] * f[1] - P(i)[1] * f[0], oe = P(i + 1)[0] * f[1] - P(i + 1)[1] * f[0];
        if (Math.abs(of - oe) > (pkt[i].bro ? 0.22 : HAKK)) { if (pkt[i].bro) { pkt[i].bro = false; } continue; }
        /* Den innerste kanten flyttes ut på linje med den ytterste. Er kanten selv bare et hakk, flyttes hakket videre. */
        const o = Math.max(of, oe), ut = (j, fra) => { const q = pkt[(j + n) % n]; return { p: [q.p[0] + f[1] * (o - fra), q.p[1] - f[0] * (o - fra)], bro: false }; };
        const smaa = j => pkt[(j + n) % n].bro || ret(j)[2] < 0.7, a = (i - 1 + n) % n, b = (i + 2) % n, fjern = [i, (i + 1) % n], ny = [];
        const fa = of < oe ? ut(i - 1, of) : null, eb = oe < of ? ut(i + 2, oe) : null, ba = smaa(i - 1), bb = smaa(i + 1);
        pkt.forEach((q, j) => {
          if (fjern.includes(j)) return;
          if (j === a && fa) { if (ba) ny.push({ p: q.p, bro: false }, fa); else ny.push(fa); return; }
          if (j === b && eb) { if (bb) ny.push({ p: eb.p, bro: false }, q); else ny.push({ p: eb.p, bro: q.bro }); return; }
          ny.push(q);
        });
        pkt = ny; endret = true; break;
      }
      if (Math.abs(lik) < 0.9) {
        const t = kryss(P(i), f, P(i + 1), e);
        if (t != null && Math.abs(t) < 0.7) { pkt[i] = { p: [P(i)[0] + f[0] * t, P(i)[1] + f[1] * t], bro: false }; pkt.splice((i + 1) % n, 1); endret = true; break; }
      }
      pkt[i].bro = false;
    }
    if (!endret) break;
  }
  return pkt.map(q => q.p);
}
/* Flytter hele omrisset t meter utover, med gjæring i hjørnene. */
export function utvid(p, t) {
  const n = p.length, ks = kanter(p);
  return p.map((q, i) => {
    const f = ks[(i + n - 1) % n], k = ks[i], c = f.nx * k.nx + f.ny * k.ny;
    const g = Math.min(1 / Math.max(1 + c, 0.12), 4);
    return [q[0] + (f.nx + k.nx) * t * g, q[1] + (f.ny + k.ny) * t * g];
  });
}

/* Biter av romkanter mot det fri når omrisset av etasjen er oppgitt: det som ligger inntil ytterveggen, er dekket av den.
   Resten er vegg mot et areal ingen har målt, og får en vanlig innervegg. */
function motUmaalt(biter, ytre, mal) {
  const ut = [];
  for (const p of biter) {
    const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]), dx = (p.b[0] - p.a[0]) / L, dy = (p.b[1] - p.a[1]) / L, n = Math.max(1, Math.round(L / 0.1)); let start = null;
    const fri = s => { const x = p.a[0] + dx * s, y = p.a[1] + dy * s; return inni(ytre, x, y) && naermest(ytre, x, y).d > mal.yttervegg + 0.3; };
    for (let i = 0; i <= n; i++) {
      const f = i < n && fri((i + 0.5) * L / n); if (f && start == null) start = i * L / n;
      if (!f && start != null) { const s1 = i * L / n, t = mal.innervegg, q = s => [p.a[0] + dx * s + dy * t / 2, p.a[1] + dy * s - dx * t / 2]; if (s1 - start > 0.15) ut.push({ a: q(start), b: q(s1), dx, dy, L: s1 - start, t, rom: [p.rom] }); start = null; }
    }
  }
  return ut;
}
function lagVegger(rom, mal, gitt) {
  const { ute, inne } = delKanter(rom, mal.innervegg);
  if (gitt) inne.push(...motUmaalt(ute, gitt, mal));
  const vegger = [], omriss = [], hull = [], massiv = [];
  if (gitt) omriss.push({ indre: utvid(gitt, -mal.yttervegg), ytre: gitt });
  else for (const l of kjed(ute)) {
    if (areal(l) > 0) omriss.push({ indre: l, ytre: utvid(l, mal.yttervegg) });
    else if (Math.abs(areal(l)) < 0.7) massiv.push(l.slice().reverse());
    else hull.push(l);
  }
  const fraKant = (l, t, slag) => { const y = utvid(l, t), n = l.length; l.forEach((a, i) => { const b = l[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > 0.02) vegger.push({ slag, a, b, ya: y[i], yb: y[(i + 1) % n], dx: (b[0] - a[0]) / L, dy: (b[1] - a[1]) / L, L, t, apn: [] }); }); };
  omriss.forEach(o => fraKant(o.indre, mal.yttervegg, 'ytter'));
  hull.forEach(l => fraKant(l, Math.min(mal.innervegg, 0.2), 'indre'));
  const faste = vegger.slice();
  /* Innerveggene går fram til veggen de møter, så hjørnene blir tette. */
  const forleng = (v, ende) => {
    const s = ende ? 1 : -1, P = ende ? v.b : v.a; let best = 0;
    for (const w of [...inne, ...faste]) {
      if (w === v || Math.abs(v.dx * w.dx + v.dy * w.dy) > 0.95) continue;
      const u = kryss(P, [v.dx * s, v.dy * s], w.a, [w.dx, w.dy]); if (u == null || u < -0.3 || u > 0.5) continue;
      const q = kryss(w.a, [w.dx, w.dy], P, [v.dx, v.dy]); if (q < -0.3 || q > w.L + 0.3) continue;
      const sin = Math.abs(v.dx * w.dy - v.dy * w.dx);
      best = Math.max(best, w.slag ? u + 0.03 : u + (w.t / 2) / sin - 0.002);
    }
    return best;
  };
  const nye = inne.map(v => {
    const f = forleng(v, 0), e = forleng(v, 1), a = [v.a[0] - v.dx * f, v.a[1] - v.dy * f], b = [v.b[0] + v.dx * e, v.b[1] + v.dy * e], nx = v.dy * v.t / 2, ny = -v.dx * v.t / 2;
    return { slag: 'inner', a: [a[0] - nx, a[1] - ny], b: [b[0] - nx, b[1] - ny], ya: [a[0] + nx, a[1] + ny], yb: [b[0] + nx, b[1] + ny], dx: v.dx, dy: v.dy, L: v.L + f + e, t: v.t, apn: [], rom: v.rom.map(i => rom[i]) };
  });
  return { vegger: vegger.concat(nye), omriss, hull, massiv };
}

/* ---------- åpninger ---------- */
const APN = { 'dør': [0, 2.05], 'vindu': [0.9, 2.1], 'åpning': [0, 2.1] };
function settApninger(vegger, apn, H) {
  const uten = [];
  for (const q of apn) {
    const type = String(q.type || '').toLowerCase() === 'dor' ? 'dør' : String(q.type || '').toLowerCase();
    const std = APN[type], L = Math.hypot(q.x2 - q.x1, q.y2 - q.y1);
    if (!std || !['x1', 'y1', 'x2', 'y2'].every(k => tall(q[k])) || L < 0.15) { uten.push(q); continue; }
    let bunn = mellom(q.bunn, 0, 8) ? q.bunn : std[0], topp = mellom(q.topp, 0, 9) ? q.topp : std[1];
    if (topp - bunn < 0.1) [bunn, topp] = std;
    const treff = [];
    for (const v of vegger) {
      const c = Math.abs((q.x2 - q.x1) * v.dx + (q.y2 - q.y1) * v.dy) / L; if (c < 0.96) continue;
      const nx = v.dy, ny = -v.dx, mx = (q.x1 + q.x2) / 2, my = (q.y1 + q.y2) / 2;
      const av = Math.abs((mx - v.a[0]) * nx + (my - v.a[1]) * ny - v.t / 2); if (av > v.t / 2 + 0.35) continue;
      const s = (x, y) => (x - v.a[0]) * v.dx + (y - v.a[1]) * v.dy, a = s(q.x1, q.y1), b = s(q.x2, q.y2);
      const s0 = Math.max(0.02, s(...v.ya) + 0.02, Math.min(a, b)), s1 = Math.min(v.L - 0.02, s(...v.yb) - 0.02, Math.max(a, b)); if (s1 - s0 < 0.1) continue;
      treff.push({ v, av, s0, s1 });
    }
    if (!treff.length) { uten.push(q); continue; }
    const min = Math.min(...treff.map(t => t.av));
    for (const t of treff) if (t.av <= min + 0.03) t.v.apn.push({ id: q.id, type, s0: t.s0, s1: t.s1, farge: farge(q.farge), bunn: Math.min(bunn, H - 0.3), topp: Math.min(topp, H - 0.02) });
  }
  /* Overlapper to åpninger, vinner den første. */
  for (const v of vegger) { v.apn.sort((a, b) => a.s0 - b.s0); v.apn = v.apn.filter((o, i, l) => !l.slice(0, i).some(p => o.s0 < p.s1 && o.s1 > p.s0 && o.bunn < p.topp && o.topp > p.bunn)); }
  return uten;
}

/* ---------- tak ---------- */
/* Et tak er det laveste av et sett skråplan y = c + gx·x + gy·y. Det gir sal, valm, pult og flatt tak med samme regnestykke. */
export const takHoyde = (tak, x, y) => Math.min(...tak.plan.map(p => p.c + p.gx * x + p.gy * y));
/* Hovedrektangelet i et omriss. Små innhuk regnes med, for taket går rett over dem. Små utbygg holdes utenfor og får eget lokk.
   Gir null når bygget er så vinklet at taket må følge omrisset. */
/* Innhuk i fasaden som er grunnere enn dette, ligger under takutstikket. Takfoten går rett forbi. */
const INNHUK = 1.5;
/* Retter ut trappetrinn i omrisset ved å flytte den innerste kanten ut til den ytterste. De grunneste først.
   Et smalt utbygg skal ikke dra med seg hele fasaden, så det står igjen og får eget lokk. */
function rettUt(p) {
  let l = p.map(q => [...q]);
  for (let runde = 0; runde < 60 && l.length > 4; runde++) {
    const ks = kanter(l), n = l.length, trinn = [];
    ks.forEach((k, i) => {
      const f = ks[(i + n - 1) % n], e = ks[(i + 1) % n]; if (k.L > INNHUK || f.dx * e.dx + f.dy * e.dy < 0.999) return;
      const d = (e.a[0] - f.a[0]) * f.nx + (e.a[1] - f.a[1]) * f.ny, [ytre, indre] = d > 0 ? [e, f] : [f, e];
      if (Math.abs(d) > 0.6 && ytre.L < indre.L * 0.6) return;
      trinn.push({ i, d, dyp: Math.abs(d), nx: f.nx, ny: f.ny });
    });
    if (!trinn.length) break;
    const t = trinn.sort((a, b) => a.dyp - b.dyp)[0], flytt = j => { const q = l[(j + n) % n]; q[0] += t.nx * t.dyp; q[1] += t.ny * t.dyp; };
    if (t.d > 0) { flytt(t.i - 1); flytt(t.i); } else { flytt(t.i + 1); flytt(t.i + 2); }
    /* hjørner som falt sammen eller ligger på linje, er ikke hjørner lenger */
    for (let i = 0; i < l.length && l.length > 3;) { const a = l[(i + l.length - 1) % l.length], b = l[i], c = l[(i + 1) % l.length], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], U = Math.hypot(...u), W = Math.hypot(...v); if (U < 0.01 || W < 0.01 || Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.004 * U * W) { l.splice(i, 1); i = Math.max(0, i - 1); } else i++; }
  }
  return l.length > 3 && areal(l) > areal(p) * 0.98 ? l : p;
}
function hovedrekt(p) {
  const r = ramme(p), ks = kanter(p), side = (nx, ny, bredde) => {
    const l = ks.filter(k => k.nx * nx + k.ny * ny > 0.999).map(k => ({ o: k.a[0] * nx + k.a[1] * ny, L: k.L })).sort((a, b) => b.o - a.o); let s = 0;
    for (const k of l) { s += k.L; if (s >= bredde * 0.35) return k.o; } return null;
  };
  const v = side(-1, 0, r.y1 - r.y0), h = side(1, 0, r.y1 - r.y0), b = side(0, -1, r.x1 - r.x0), f = side(0, 1, r.x1 - r.x0);
  if ([v, h, b, f].includes(null)) return null;
  const R = [[-v, -b], [h, -b], [h, f], [-v, f]], A = areal(R); if (h + v < 1 || f + b < 1) return null;
  let q = p; for (const g of [x => x[0] + v, x => h - x[0], x => x[1] + b, x => f - x[1]]) q = klipp(q, g);
  return (A - Math.abs(areal(q))) / A > 0.1 ? null : R;
}
export function klipp(poly, f) {
  const ut = [];
  poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b); if (fa >= -1e-9) ut.push(a); if ((fa > 1e-9 && fb < -1e-9) || (fa < -1e-9 && fb > 1e-9)) { const t = fa / (fa - fb); ut.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
  return ut;
}
function lagTak(bygg, r, etasje, erLoft, anslag) {
  const t = bygg.tak && typeof bygg.tak === 'object' ? bygg.tak : {}, form = ['sal', 'valm', 'pult', 'flat'].includes(t.form) ? t.form : 'ukjent';
  if (form === 'ukjent') anslag.push('Takformen er ikke kjent. Huset har et flatt lokk til den er lagt inn.');
  const b = r.x1 - r.x0, d = r.y1 - r.y0, skra = form === 'sal' || form === 'valm' || form === 'pult';
  let mone = t.mone === 'x' || t.mone === 'y' ? t.mone : null, vinkel = mellom(t.vinkel, 1, 65) ? t.vinkel : null;
  if (skra && !mone) { mone = b >= d ? 'x' : 'y'; anslag.push('Møneretningen er anslått.'); }
  if (skra && vinkel == null) { vinkel = form === 'pult' ? 8 : STD.vinkel; anslag.push(`Takvinkelen er anslått til ${vinkel}°.`); }
  if (form === 'pult') anslag.push('Pulttaket er tegnet med den høye siden ' + (mone === 'x' ? 'bak.' : 'til høyre.'));
  const k = skra ? Math.tan(vinkel * Math.PI / 180) : 0, bredde = mone === 'x' ? d : b, stig = form === 'pult' ? bredde * k : bredde / 2 * k;
  let raft = etasje.gulv + etasje.H;
  if (erLoft && skra) raft = Math.max(etasje.gulv, etasje.gulv + etasje.hoyde - stig);
  const plan = [];
  const fra = { v: { c: raft - r.x0 * k, gx: k, gy: 0 }, h: { c: raft + r.x1 * k, gx: -k, gy: 0 }, b: { c: raft - r.y0 * k, gx: 0, gy: k }, f: { c: raft + r.y1 * k, gx: 0, gy: -k } };
  if (!skra) plan.push({ c: raft, gx: 0, gy: 0 });
  else if (form === 'pult') plan.push(mone === 'x' ? fra.f : fra.v);
  else if (form === 'valm') plan.push(fra.b, fra.f, fra.v, fra.h);
  else plan.push(...(mone === 'x' ? [fra.b, fra.f] : [fra.v, fra.h]));
  return { form, plan, raft, topp: raft + stig, utstikk: mellom(t.utstikk, 0, 2) ? t.utstikk : skra ? STD.utstikk : 0.25, tykk: STD.takflat, skra, farge: farge(t.farge) };
}

/* ---------- hele huset ---------- */
const farge = v => (typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim()) ? v.trim() : null);
/* En flate gitt med hjørner, eller null. */
const flateForm = l => { const p = Array.isArray(l) && l.length >= 3 ? l.map(q => (Array.isArray(q) ? q.slice(0, 2) : q && typeof q === 'object' ? [q.x, q.y] : [])) : []; if (p.length < 3 || !p.every(q => tall(q[0]) && tall(q[1]) && Math.abs(q[0]) < 500 && Math.abs(q[1]) < 500)) return null;
  const f = p.filter((q, i) => { const n = p[(i + p.length - 1) % p.length]; return Math.hypot(q[0] - n[0], q[1] - n[1]) > 0.01; }); if (f.length < 3 || Math.abs(areal(f)) < 0.2) return null; if (areal(f) < 0) f.reverse(); return f; };
const punkt3 = q => (Array.isArray(q) && q.length >= 3 && q.slice(0, 3).every(tall) ? q.slice(0, 3) : null), punkt2 = q => (Array.isArray(q) && tall(q[0]) && tall(q[1]) ? [q[0], q[1]] : null);
function lesUteplasser(D) {
  const ut = [];
  for (const u of liste(D.uteplasser)) {
    const type = String(u.type || '').toLowerCase(), m = { id: u.id, navn: u.navn || '', type, farge: farge(u.farge), rekkverkFarge: farge(u.rekkverkFarge), stolpeFarge: farge(u.stolpeFarge), rom: u.rom || null };
    if (type === 'trapp') { const a = punkt3(u.fra), b = punkt3(u.til); if (a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.2 && Math.abs(a[2] - b[2]) > 0.05) ut.push({ ...m, fra: a, til: b, bredde: mellom(u.bredde, 0.3, 10) ? u.bredde : 0.9, hoyde: Math.max(a[2], b[2]) }); continue; }
    const form = flateForm(u.hjorner); if (!form || !['terrasse', 'carport', 'platting'].includes(type)) continue;
    ut.push({ ...m, form, hoyde: mellom(u.hoyde, -10, 30) ? u.hoyde : 0, stolper: (Array.isArray(u.stolper) ? u.stolper : []).map(punkt2).filter(Boolean),
      rekkverk: (Array.isArray(u.rekkverk) ? u.rekkverk : []).filter(q => q && punkt2(q.fra) && punkt2(q.til)).map(q => ({ fra: punkt2(q.fra), til: punkt2(q.til), tett: q.tett === true, farge: farge(q.farge), hoyde: mellom(q.hoyde, 0.2, 4) ? q.hoyde : q.tett === true ? 1.8 : 1 })) });
  }
  for (const u of ut) if (u.form) for (const t of ut) if (t.type === 'trapp' && !t.rom) u.rekkverk = aapneFor(t, u);
  return ut;
}
/* Rekkverket har en åpning der ei trapp går ned. Går trappa rett ut, er åpningen like bred som trappa.
   Går den langs kanten, er det siste stykket øverst åpent, og da mangler trappa rekkverk på den siden. */
function aapneFor(t, u) {
  const [a, b] = t.fra[2] <= t.til[2] ? [t.fra, t.til] : [t.til, t.fra]; if (Math.abs(b[2] - u.hoyde) > 0.45) return u.rekkverk;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L;
  return u.rekkverk.flatMap(q => {
    const l = Math.hypot(q.til[0] - q.fra[0], q.til[1] - q.fra[1]); if (l < 0.1) return [];
    const dx = (q.til[0] - q.fra[0]) / l, dy = (q.til[1] - q.fra[1]) / l, s = (b[0] - q.fra[0]) * dx + (b[1] - q.fra[1]) * dy, av = (b[0] - q.fra[0]) * dy - (b[1] - q.fra[1]) * dx, langs = tx * dx + ty * dy, h = t.bredde / 2;
    let s0, s1;
    if (Math.abs(langs) < 0.8) { if (Math.abs(av) > 0.5) return [q]; const v = h / Math.sqrt(1 - langs * langs); s0 = s - v; s1 = s + v; }
    else { if (Math.abs(av) > h + 0.35 || s < -0.1 || s > l + 0.1) return [q]; const n = Math.min(1, L); s0 = langs > 0 ? s - n : s; s1 = langs > 0 ? s : s + n; t.aapen = { side: Math.sign(av * langs) * -1 || 1, n }; }
    if (s1 < 0.02 || s0 > l - 0.02) return [q];
    const p = v => [q.fra[0] + dx * v, q.fra[1] + dy * v];
    return [[0, s0], [s1, l]].filter(([m, n]) => n - m > 0.12).map(([m, n]) => ({ ...q, fra: p(m), til: p(n) }));
  });
}
export function lesHus(data) {
  const D = data && typeof data === 'object' ? data : {}, meta = D.meta || {}, bygg = meta.bygg && typeof meta.bygg === 'object' ? meta.bygg : {}, anslag = [];
  const alleRom = liste(D.rom).sort(navnSort), harUte = lesUteplasser(D).some(u => !u.rom);
  const mal = { yttervegg: mellom(bygg.yttervegg, 0.05, 1) ? bygg.yttervegg : STD.yttervegg, innervegg: mellom(bygg.innervegg, 0.03, 0.6) ? bygg.innervegg : STD.innervegg };
  const byggEt = (Array.isArray(bygg.etasjer) ? bygg.etasjer : []).filter(e => e && typeof e.navn === 'string' && e.navn && e.navn !== UTE && e.navn !== IKKE);

  /* Hvilke etasjer finnes, nedenfra og opp */
  const rang = {}; ETASJER.forEach((n, i) => { rang[n] = i; });
  byggEt.forEach((e, i) => { if (rang[e.navn] == null) rang[e.navn] = (i ? rang[byggEt[i - 1].navn] : -1) + 0.5; });
  const navn = Object.keys(rang).filter(n => byggEt.some(e => e.navn === n) || alleRom.some(r => r.etasje === n) || flateForm((bygg.omriss || {})[n])).sort((a, b) => rang[a] - rang[b]);

  const plassert = [], uplassert = [];
  for (const r of alleRom) {
    const form = romForm(r.plan), kjent = r.etasje === UTE || navn.includes(r.etasje);
    /* uteplassene viser det som er ute, så et rom som heter Ute, mangler ikke */
    if (!form && r.etasje === UTE && harUte) continue;
    if (!form || !kjent) { uplassert.push({ id: r.id, navn: r.navn || 'Rom uten navn', etasje: r.etasje || '' }); continue; }
    plassert.push({ id: r.id, navn: r.navn || 'Rom uten navn', etasje: r.etasje, del: r.del || '', form, plan: r.plan, mobler: r.mobler, malt: r.plan.malt === true, hoyde: mellom(r.plan.hoyde, 1, 9) ? r.plan.hoyde : null, areal: Math.abs(areal(form)), midt: midte(form) });
  }

  const etasjer = []; let anslattHoyde = false, anslattGulv = false;
  for (const n of navn) {
    const e = byggEt.find(q => q.navn === n) || {}, rom = plassert.filter(r => r.etasje === n), f = etasjer[etasjer.length - 1];
    const hr = rom.map(r => r.hoyde).filter(tall);
    let hoyde = mellom(e.hoyde, 1.2, 9) ? e.hoyde : null;
    if (hoyde == null) { hoyde = hr.length ? Math.max(...hr) : STD.hoyde; if (!hr.length && rom.length) anslattHoyde = true; }
    let gulv = tall(e.gulv) && Math.abs(e.gulv) < 60 && (!f || e.gulv > f.gulv + 0.5) ? e.gulv : null;
    if (gulv == null) { gulv = f ? f.gulv + f.hoyde + STD.dekke : 0; if (f && rom.length) anslattGulv = true; }
    etasjer.push({ navn: n, gulv, hoyde, rom });
  }
  if (anslattHoyde) anslag.push(`Takhøyden er anslått til ${String(STD.hoyde).replace('.', ',')} m der den mangler.`);
  if (anslattGulv) anslag.push('Høyden mellom etasjene er anslått.');
  if (!mellom(bygg.yttervegg, 0.05, 1) || !mellom(bygg.innervegg, 0.03, 0.6)) anslag.push('Tykkelsen på veggene er anslått.');

  const apn = liste(D.apninger), utenVegg = [];
  etasjer.forEach((e, i) => {
    const over = etasjer[i + 1], maks = over ? over.gulv - e.gulv - 0.08 : 9;
    e.hoyde = Math.min(e.hoyde, Math.max(1, maks));
    e.H = Math.min(Math.max(e.hoyde, ...e.rom.map(r => r.hoyde || 0)), Math.max(1, maks));
    for (const r of e.rom) r.h = Math.min(r.hoyde || e.hoyde, e.H);
    const gitt = flateForm((bygg.omriss || {})[e.navn]), fa = (bygg.fasade || {})[e.navn] || {};
    const kle = f => ({ type: ['mur', 'panel', 'kledning'].includes(f.type) ? f.type : 'ukjent', farge: farge(f.farge) });
    e.fasade = kle(fa); e.gavl = fa.gavl && typeof fa.gavl === 'object' ? kle({ ...fa, ...fa.gavl }) : null;
    Object.assign(e, lagVegger(e.rom, mal, gitt));
    for (const v of e.vegger) v.H = v.slag === 'inner' ? Math.max(...v.rom.map(r => r.h)) : e.H;
    utenVegg.push(...settApninger(e.vegger, apn.filter(a => a.etasje === e.navn), e.H));
  });
  utenVegg.push(...apn.filter(a => !etasjer.some(e => e.navn === a.etasje)));

  const med = etasjer.filter(e => e.omriss.length), ute = plassert.filter(r => r.etasje === UTE);
  for (const r of ute) r.h = 2.4;
  let tak = null;
  const topp = med[med.length - 1];
  if (topp) {
    const erLoft = topp.navn === 'Loft', under = erLoft && med.length > 1 ? med[med.length - 2] : null;
    const under2 = under && ['sal', 'valm', 'pult'].includes((bygg.tak || {}).form) ? under : topp, skall = under2.omriss.map(o => { const r = rettUt(o.ytre); return hovedrekt(r) || r; });
    tak = lagTak(bygg, ramme(skall.flat()), topp, erLoft, anslag);
    tak.over = topp; tak.loft = erLoft && tak.skra; tak.skall = skall; tak.lokk = under2.omriss.map(o => o.ytre); tak.vegg = mal.yttervegg;
    /* gavlen kan ha en annen kledning enn veggen under */
    tak.gavl = topp.gavl || (erLoft && under && topp.fasade.type === 'ukjent' && under.gavl) || topp.fasade;
  }
  const cirka = plassert.filter(r => !r.malt).length;
  if (cirka) anslag.unshift(cirka === plassert.length ? 'Målene på rommene er omtrentlige.' : `${cirka} av ${plassert.length} rom har omtrentlige mål.`);
  else if (plassert.length && bygg.malt === false && !anslag.length) anslag.push('Høyder og vegger er ikke målt på stedet.');

  const uteplasser = lesUteplasser(D).filter(u => !u.rom || plassert.some(r => r.id === u.rom));
  /* Det som ligger i høyde med en etasje over bakken, hører til den og løftes sammen med den. */
  for (const u of uteplasser) { u.inne = !!u.rom; const l = med.filter(e => Math.abs(e.gulv - u.hoyde) < 1.3).sort((a, b) => Math.abs(a.gulv - u.hoyde) - Math.abs(b.gulv - u.hoyde))[0]; u.etasje = u.inne ? null : l && l !== etasjer[0] ? l.navn : null; if (u.type === 'carport') u.etasje = null; }
  for (const r of ute) { const lik = u => (/carport/i.test(r.navn) === (u.type === 'carport') ? 1 : 0), u = uteplasser.filter(q => q.form && inni(q.form, r.midt.x, r.midt.y)).sort((a, b) => lik(b) - lik(a) || b.hoyde - a.hoyde)[0]; /* carporten står under dekket, ikke oppå */ if (u) { r.flate = u.hoyde; r.paa = u.etasje; } }
  const husramme = med.length ? ramme(med.flatMap(e => e.omriss.flatMap(o => o.ytre))) : null, th = (bygg.terreng || {}).hoyder;
  const terreng = husramme && Array.isArray(th) && th.length === 4 && th.every(v => mellom(v, -15, 15)) ? { r: husramme, h: th } : null;
  const pb = bygg.pipe, pipe = husramme && pb && tall(pb.x) && tall(pb.y) && mellom(pb.topp, 0.5, 40) ? { x: pb.x, y: pb.y, b: mellom(pb.b, 0.1, 4) ? pb.b : 0.6, d: mellom(pb.d, 0.1, 4) ? pb.d : 0.6, topp: pb.topp, farge: farge(pb.farge) } : null;
  if (med.some(e => e.fasade.type === 'ukjent')) anslag.push('Kledningen er ikke lagt inn for hele huset.');
  if (med.length && !terreng) anslag.push('Bakken er tegnet flat.');

  const ekstra = uteplasser.filter(u => !u.inne).flatMap(u => u.form || [u.fra, u.til]).concat(pipe ? [[pipe.x, pipe.y], [pipe.x + pipe.b, pipe.y + pipe.d]] : []);
  const rammer = [...(med.length ? ekstra : []), ...med.flatMap(e => e.omriss.flatMap(o => o.ytre)), ...ute.flatMap(r => r.form)];
  return {
    etasjer, ute, rom: plassert, uplassert, antallRom: alleRom.length, utenVegg, tak, anslag, uteplasser: med.length ? uteplasser : [], terreng, pipe, terrengFarge: farge((bygg.terreng || {}).farge),
    husramme, ramme: rammer.length ? ramme(rammer) : null, topp: Math.max(tak ? tak.topp + tak.tykk : ute.length ? 1 : 0, pipe ? pipe.topp : 0)
  };
}

/* Fliser i våtrom, ellers bord. */
export const erVaatrom = navn => /bad|dusj|vask|toalett|(^|[^a-zæøå])(wc|do)([^a-zæøå]|$)/i.test(String(navn || ''));

/* ---------- det som ligger i rommene ---------- */
const HOYDE = { Stikkontakt: 0.3, Bryter: 1.1 };
/* Hva slags gulv rommet får, ut fra navnet. Bare for å skille romtypene, det sier ikke hva som ligger der. */
export const gulvtype = navn => { const n = String(navn || ''); return erVaatrom(n) ? 'flis' : /inngang|entr[eé]|vindfang/i.test(n) ? 'skifer' : /(^|[^a-zæøå])(bod|garasje|lager|verksted)|bod($|[^a-zæøå])|teknisk|fyrrom|krypkjeller/i.test(n) ? 'betong' : /soverom|gjesterom|barnerom/i.test(n) ? 'lyst' : 'gulv'; };

/* Hvor et punkt står i sitt rom, i meter på arket og over gulvet. Trekkes så vidt inn fra veggen, så det ikke havner inni den. */
/* En uteplass brukt som et rom, så punkter og nettutstyr kan stå på den. pos gjelder da rammen rundt uteplassen. */
export function uteSomRom(H, id) {
  const u = H.uteplasser.find(q => q.id === id && q.form); if (!u) return null;
  const r = ramme(u.form), lav = H.etasjer.find(e => e.omriss.length);
  return { id: 'uteplass:' + id, navn: u.navn, etasje: UTE, paa: u.etasje || (lav && lav.navn) || null, form: u.form, plan: { x: r.x0, y: r.y0, b: r.x1 - r.x0, d: r.y1 - r.y0 }, midt: midte(u.form), h: 2.4, flate: u.hoyde, uteplass: true, fast: !u.etasje };
}
export function plasser(r, p) {
  const q = p.pos;
  if (!q || !tall(q.x) || !tall(q.y)) return null;
  let x = r.plan.x + klem(q.x, 0, 1) * r.plan.b, y = r.plan.y + klem(q.y, 0, 1) * r.plan.d;
  const n = naermest(r.form, x, y), inne = inni(r.form, x, y);
  /* Stikk og brytere sitter på veggen, også når de er satt litt ut fra den på planen. */
  if (!inne || n.d < (/^(Stikkontakt|Bryter)$/.test(p.type) && !r.uteplass ? 0.3 : 0.09)) { x = n.x - n.nx * 0.09; y = n.y - n.ny * 0.09; }
  const z = mellom(q.z, 0, 9) ? (r.uteplass ? q.z : Math.min(q.z, Math.max(r.h - 0.03, 0.1))) : p.type === 'Lys' ? r.h - 0.05 : HOYDE[p.type] || 0.8;
  return { x, y, z, vegg: n.d < 0.35 && !r.uteplass ? [-n.nx, -n.ny] : null };
}
