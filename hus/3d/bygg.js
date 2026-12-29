/* Fra geometrien i modell.js til flater three.js kan tegne. Arkets x og y blir x og z, og høyden blir y. */
import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, MeshBasicMaterial, RepeatWrapping, ShapeUtils, SRGBColorSpace, Vector2, DoubleSide } from './vendor/three.js';
import { areal, gulvtype, inni, klipp, naermest, takHoyde, utvid } from './modell.js';
import { bjelke, byggUteplass, lagTerreng, rekkverk, trapp, trappehull } from './ute.js';
import { lagMonstre } from './flater.js';
import { tegnMobler } from './mobler.js';

/* Mønsteret på en vegg måles fra origo langs retningen på veggen, så det går i ett over skjøter og etasjer. */
const langs = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L; return [a[0] * dx + a[1] * dy, b[0] * dx + b[1] * dy]; };
/* Samler flater til én geometri. Retningen på flata bestemmes av normalen som oppgis, så rekkefølgen på hjørnene er fri. */
class Samler {
  constructor() { this.p = []; this.n = []; this.uv = []; }
  tri(a, b, c, n) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-8) return;
    if (nx * n[0] + ny * n[1] + nz * n[2] < 0) { [b, c] = [c, b]; nx = -nx; ny = -ny; nz = -nz; }
    for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx / l, ny / l, nz / l); if (q.length > 3) this.uv.push(q[3], q[4]); else this.uv.push(q[0], q[2]); }
  }
  flate(a, b, c, d, n) { this.tri(a, b, c, n); this.tri(a, c, d, n); }
  /* Flatt mangekantet felt. y er et tall eller en funksjon av (x, z). uv gir plassen i mønsteret. */
  felt(poly, y, opp = 1, uv = null) {
    const h = typeof y === 'function' ? y : () => y, v = poly.map(q => new Vector2(q[0], q[1]));
    for (const t of ShapeUtils.triangulateShape(v, [])) this.tri(...t.map(i => [poly[i][0], h(poly[i][0], poly[i][1]), poly[i][1], ...(uv ? uv(poly[i][0], poly[i][1]) : [])]), [0, opp, 0]);
  }
  /* Samme felt med rette, mangekantede hull i. */
  feltMedHull(poly, y, opp, hull, uv) {
    if (!hull.length) { this.felt(poly, y, opp, uv); return; }
    for (const t of ShapeUtils.triangulateShape(poly.map(q => new Vector2(q[0], q[1])), [])) {
      let biter = [t.map(i => poly[i])];
      for (const h of hull) biter = biter.flatMap(b => { const ut = []; let rest = b; h.forEach((a, i) => { if (rest.length < 3) return; const c = h[(i + 1) % h.length], f = q => (q[0] - a[0]) * (c[1] - a[1]) - (q[1] - a[1]) * (c[0] - a[0]); ut.push(klipp(rest, f)); rest = klipp(rest, q => -f(q)); }); return rest.length < 3 || Math.abs(areal(rest)) < 1e-6 ? [b] : ut.filter(q => q.length > 2 && Math.abs(areal(q)) > 1e-6); });
      for (const b of biter) for (let i = 2; i < b.length; i++) this.tri(...[b[0], b[i - 1], b[i]].map(q => [q[0], y, q[1], ...(uv ? uv(...q) : [])]), [0, opp, 0]);
    }
  }
  kant(poly, y0, y1) { poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], [u, v] = langs(a, b); this.flate([a[0], y0, a[1], u, y0], [b[0], y0, b[1], v, y0], [b[0], y1, b[1], v, y1], [a[0], y1, a[1], u, y1], [b[1] - a[1], 0, a[0] - b[0]]); }); }
  /* Legger til en annen samling i sin egen farge. Fargene ligger i hjørnene, så alt tegnes i ett kall. */
  med(S, farge) { const c = farge.isColor ? farge : new Color(farge); this.c ||= []; for (const k of ['p', 'n', 'uv']) for (const v of S[k]) this[k].push(v); for (let i = 0; i < S.p.length; i += 3) this.c.push(c.r, c.g, c.b); return this; }
  geometri(ramme, monster) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new Float32BufferAttribute(this.n, 3));
    if (this.c) g.setAttribute('color', new Float32BufferAttribute(this.c, 3));
    if (ramme) { const u = this.uv.slice(), b = ramme.x1 - ramme.x0, d = ramme.y1 - ramme.y0; for (let i = 0; i < u.length; i += 2) { u[i] = (u[i] - ramme.x0) / b; u[i + 1] = 1 - (u[i + 1] - ramme.y0) / d; } g.setAttribute('uv', new Float32BufferAttribute(u, 2)); }
    else if (monster) g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

/* Plassen i bildet over hele etasjen, ut fra hvor punktet ligger på arket. */
const planUv = (g, r) => { const p = g.getAttribute('position'), u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { u[i * 2] = (p.getX(i) - r.x0) / (r.x1 - r.x0); u[i * 2 + 1] = 1 - (p.getZ(i) - r.y0) / (r.y1 - r.y0); } return new Float32BufferAttribute(u, 2); };

/* Deler strekningen a–b der taket skifter fra ett skråplan til et annet, eller krysser høyden h. */
function knekk(tak, a, b, h) {
  const f = tak.plan.map(p => [p.c + p.gx * a[0] + p.gy * a[1], p.gx * (b[0] - a[0]) + p.gy * (b[1] - a[1])]);
  if (h != null) f.push([h, 0]);
  const t = [];
  for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) { const n = f[i][1] - f[j][1]; if (Math.abs(n) > 1e-9) { const x = (f[j][0] - f[i][0]) / n; if (x > 0.001 && x < 0.999) t.push(x); } }
  return t.sort((p, q) => p - q);
}

function vegg(B, v, gulv, tak) {
  const nx = v.dy, ny = -v.dx, inn = s => [v.a[0] + v.dx * s, v.a[1] + v.dy * s];
  const ut = s => (s <= 0 ? v.ya : s >= v.L ? v.yb : [v.a[0] + v.dx * s + nx * v.t, v.a[1] + v.dy * s + ny * v.t]);
  const hoy = p => (tak ? Math.max(0, Math.min(v.H, takHoyde(tak, p[0], p[1]) - gulv)) : v.H), topp = s => Math.min(hoy(inn(s)), hoy(ut(s)));
  const kutt = [0, v.L, ...v.apn.flatMap(o => [o.s0, o.s1])];
  if (tak) kutt.push(...knekk(tak, inn(0), inn(v.L), gulv + v.H).map(t => t * v.L));
  kutt.sort((a, b) => a - b);
  const P = (q, z) => [q[0], gulv + z, q[1]], uteS = v.slag === 'ytter' ? B.ytter : B.indre, 
    /* kledningen går 2 mm forbi hjørnene, så det ikke blir sprekker mellom to vegger */
    over = (q, s) => { const d = s <= 0 ? -0.002 : s >= v.L ? 0.002 : 0; return [q[0] + v.dx * d, q[1] + v.dy * d]; }, U = (q, z) => [q[0], gulv + z, q[1], q[0] * v.dx + q[1] * v.dy, gulv + z];
  for (let i = 1; i < kutt.length; i++) {
    const s0 = kutt[i - 1], s1 = kutt[i]; if (s1 - s0 < 1e-4) continue;
    const m = (s0 + s1) / 2, i0 = inn(s0), i1 = inn(s1), u0 = ut(s0), u1 = ut(s1), t0 = hoy(i0), t1 = hoy(i1), v0 = hoy(u0), v1 = hoy(u1), lav = Math.min(t0, t1, v0, v1);
    if (t0 + t1 < 0.02) continue;
    const hull = v.apn.filter(o => o.s0 <= m && o.s1 >= m && o.bunn < lav - 0.05).sort((a, b) => a.bunn - b.bunn);
    let z = 0;
    const del = (a, b0, b1, c0 = b0, c1 = b1) => { if (Math.max(b0, b1, c0, c1) - a < 1e-4) return; B.indre.flate(P(i0, a), P(i1, a), P(i1, b1), P(i0, b0), [-nx, 0, -ny]); uteS.flate(U(w0, a), U(w1, a), U(w1, c1), U(w0, c0), [nx, 0, ny]); }, w0 = over(u0, s0), w1 = over(u1, s1);
    let helt = true;
    for (const o of hull) {
      const ot = Math.min(o.topp, lav); del(z, o.bunn, o.bunn); z = ot;
      if (o.bunn > 0) B.indre.flate(P(i0, o.bunn), P(i1, o.bunn), P(u1, o.bunn), P(u0, o.bunn), [0, 1, 0]);
      if (ot < lav - 1e-3) B.indre.flate(P(i0, ot), P(i1, ot), P(u1, ot), P(u0, ot), [0, -1, 0]); else helt = false;
    }
    if (helt) { del(z, t0, t1, v0, v1); B.snitt.flate(P(i0, t0), P(i1, t1), P(u1, v1), P(u0, v0), [0, 1, 0]); }
  }
  for (const o of v.apn) {
    const ot = Math.min(o.topp, topp(o.s0), topp(o.s1)); if (ot - o.bunn < 0.1) continue;
    const a = inn(o.s0), b = inn(o.s1), c = ut(o.s0), d = ut(o.s1);
    B.indre.flate(P(a, o.bunn), P(c, o.bunn), P(c, ot), P(a, ot), [v.dx, 0, v.dy]); B.indre.flate(P(b, o.bunn), P(d, o.bunn), P(d, ot), P(b, ot), [-v.dx, 0, -v.dy]);
    fyll(B, v, o, gulv, ot);
  }
  /* gjæringen i hjørnene lukkes inni veggen, ellers slipper sola inn der */
  if (v.slag !== 'inner') for (const s of [0, v.L]) for (const n of [1, -1]) { const I = inn(s), Y = ut(s).map((q, i) => I[i] + (q - I[i]) * 0.96); B.indre.flate(P(I, 0), P(Y, 0), P(Y, topp(s) - 0.004), P(inn(s), topp(s) - 0.004), [v.dx * n, 0, v.dy * n]); }
  if (v.slag === 'inner') { B.indre.flate(P(inn(0), 0), P(ut(0), 0), P(ut(0), topp(0)), P(inn(0), topp(0)), [-v.dx, 0, -v.dy]); B.indre.flate(P(inn(v.L), 0), P(ut(v.L), 0), P(ut(v.L), topp(v.L)), P(inn(v.L), topp(v.L)), [v.dx, 0, v.dy]); }
}
const dorfat = (B, f) => { if (!B.dorer.has(f)) B.dorer.set(f, new Samler()); return B.dorer.get(f); };
/* Karm, glass og dørblad i en åpning. */
function fyll(B, v, o, gulv, ot) {
  const list = v.slag === 'ytter';
  if (o.type === 'åpning' && !list) return;
  const nx = v.dy, ny = -v.dx, midt = v.slag === 'ytter' ? v.t * 0.62 : v.t / 2, w = o.s1 - o.s0;
  const pkt = (s, n, z) => [v.a[0] + v.dx * s + nx * n, gulv + z, v.a[1] + v.dy * s + ny * n];
  const boks = (S, s0, s1, z0, z1, dybde, m = midt) => {
    const n0 = m - dybde / 2, n1 = m + dybde / 2, q = (s, n, z) => pkt(s, n, z);
    S.flate(q(s0, n1, z0), q(s1, n1, z0), q(s1, n1, z1), q(s0, n1, z1), [nx, 0, ny]); S.flate(q(s0, n0, z0), q(s1, n0, z0), q(s1, n0, z1), q(s0, n0, z1), [-nx, 0, -ny]);
    S.flate(q(s0, n0, z0), q(s0, n1, z0), q(s0, n1, z1), q(s0, n0, z1), [-v.dx, 0, -v.dy]); S.flate(q(s1, n0, z0), q(s1, n1, z0), q(s1, n1, z1), q(s1, n0, z1), [v.dx, 0, v.dy]);
    S.flate(q(s0, n0, z1), q(s1, n0, z1), q(s1, n1, z1), q(s0, n1, z1), [0, 1, 0]); S.flate(q(s0, n0, z0), q(s1, n0, z0), q(s1, n1, z0), q(s0, n1, z0), [0, -1, 0]);
  };
  if (list) {
    /* listverk utenpå veggen, med vannbrett under vinduene */
    const b = 0.1, f = v.t + 0.012, dor = o.bunn < 0.12;
    boks(B.list, o.s0 - b, o.s0 + 0.01, dor ? 0 : o.bunn, ot, 0.05, f); boks(B.list, o.s1 - 0.01, o.s1 + b, dor ? 0 : o.bunn, ot, 0.05, f); boks(B.list, o.s0 - b - 0.02, o.s1 + b + 0.02, ot - 0.005, ot + b + 0.02, 0.064, f);
    if (!dor) boks(B.list, o.s0 - b - 0.02, o.s1 + b + 0.02, o.bunn - 0.09, o.bunn + 0.005, 0.1, f);
    if (o.type === 'åpning') return;
  }
  /* smalt listverk på begge sider av dører inne */
  if (!list && o.type === 'dør') for (const [m, r] of [[v.t + 0.008, 1], [-0.008, -1]]) { const b = 0.07, l = [o.s0 - b, o.s0 + 0.01, o.s1 - 0.01, o.s1 + b]; boks(B.list, Math.max(0, l[0]), l[1], 0, ot, 0.022, m); boks(B.list, l[2], Math.min(v.L, l[3]), 0, ot, 0.022, m); boks(B.list, Math.max(0, l[0]), Math.min(v.L, l[3]), ot, Math.min(ot + b, v.H - 0.01), 0.022, m); }
  const K = o.type === 'dør' && o.farge ? dorfat(B, o.farge) : B.ramme, k = Math.min(0.06, w / 6), glassdor = o.type === 'dør' && w > 1.35, dyp = Math.min(0.09, v.t * 0.9);
  boks(K, o.s0, o.s0 + k, o.bunn, ot, dyp); boks(K, o.s1 - k, o.s1, o.bunn, ot, dyp); boks(K, o.s0 + k, o.s1 - k, ot - k, ot, dyp);
  if (o.type === 'dør' && !glassdor && B.aapneDorer) {
    /* Når man går inne, er dørbladet en egen del som svinger om hengslene. Det bygges rundt hengselet og settes på plass etterpå. */
    const l = w - 2 * k, h = pkt(o.s0 + k, midt, 0), S = new Samler(), V = new Samler(), p = s => [v.dx * s, v.dy * s]; bjelke(S, p(0), p(l), -0.022, 0.022, o.bunn + 0.01, ot - k); bjelke(V, p(l - 0.17), p(l - 0.05), -0.065, 0.065, o.bunn + 1, o.bunn + 1.03);
    B.blad.push({ id: o.id || `${v.slag} ${h.map(q => q.toFixed(2))}`, ute: list, farge: o.farge || (list ? 'ytter' : 'inne'), S, V, h: [h[0], gulv, h[2]], midt: pkt((o.s0 + o.s1) / 2, midt, 0) }); return;
  }
  if (o.type === 'dør' && !glassdor) {
    boks(dorfat(B, o.farge || (list ? 'ytter' : 'inne')), o.s0 + k, o.s1 - k, o.bunn + 0.01, ot - k, 0.045);
    boks(dorfat(B, 'vrider'), o.s1 - k - 0.17, o.s1 - k - 0.05, o.bunn + 1.0, o.bunn + 1.03, 0.13); return;
  }
  boks(K, o.s0 + k, o.s1 - k, o.bunn, o.bunn + k, dyp);
  const felt = Math.max(1, Math.round(w / 1.05));
  for (let i = 1; i < felt; i++) { const s = o.s0 + w * i / felt; boks(K, s - k / 2, s + k / 2, o.bunn + k, ot - k, dyp * (felt > 3 ? 1.1 : 0.8)); }
  const G = o.lys ? B.glassLys : B.glass, g0 = G.p.length / 3; if (o.lys) (G.vinduer ||= []).push({ rom: o.lys, fra: g0, til: g0 + 6 });
  G.flate(pkt(o.s0 + k, midt, o.bunn + k), pkt(o.s1 - k, midt, o.bunn + k), pkt(o.s1 - k, midt, ot - k), pkt(o.s0 + k, midt, ot - k), [nx, 0, ny]);
}

/* Myk mørkning langs veggene, tegnet én gang til et bilde. Gir modellen tyngde uten at telefonen må regne på det. */
function skyggebilde(ramme, tegn, maks) {
  const b = ramme.x1 - ramme.x0, d = ramme.y1 - ramme.y0, k = Math.min(maks / Math.max(b, d), 110);
  const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(b * k)); c.height = Math.max(2, Math.round(d * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  tegn({ g, k, X: x => (x - ramme.x0) * k, Y: y => (y - ramme.y0) * k,
    /* Bare skyggen av figuren havner i bildet. Figuren selv tegnes langt utenfor kanten. */
    uskarp(poly, radius, styrke) { g.save(); g.shadowColor = `rgba(40,34,28,${styrke})`; g.shadowBlur = radius * k; g.shadowOffsetX = 20000; g.fillStyle = '#000'; g.beginPath(); poly.forEach((q, i) => g[i ? 'lineTo' : 'moveTo']((q[0] - ramme.x0) * k - 20000, (q[1] - ramme.y0) * k)); g.closePath(); g.fill(); g.restore(); } });
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
}

/* Bygger alt. Gir en liste med grupper nedenfra og opp, taket, og flatene for hvert rom. */
export function byggHus(hus, F, mobil) {
  const rot = new Group(), rydd = [], ta = x => { rydd.push(x); return x; };
  const matr = (farge, mer) => ta(new MeshLambertMaterial({ color: farge, ...mer }));
  const legg = (gruppe, S, m, { ramme, skygge = true, mottar = true, navn } = {}) => {
    if (!S.p.length) return null;
    const x = new Mesh(ta(S.geometri(ramme, m.map)), m); x.castShadow = skygge; x.receiveShadow = mottar; x.userData.navn = navn; gruppe.add(x); return x;
  };
  const terreng = lagTerreng(hus.terreng), monster = lagMonstre(rydd), 
    /* Fargen er valgt slik at en flate i sol ligger nær fargen i dataene: E er lyset som treffer en vegg (0,86) eller en flate som vender opp (1,05). */
    kalib = (m, E) => { m.color.multiplyScalar(1 / (E * (m.map ? m.map.userData.lys : 1))); return m; }, stoff = (navn, f, E = 0.86) => kalib(matr(f, { map: monster(navn) }), E), hjorner = hus.etasjer.flatMap(e => e.omriss.flatMap(o => o.ytre));
  const med = hus.etasjer.filter(e => e.omriss.length), bakke = Math.min(...(hjorner.length ? hjorner : [[0, 0]]).map(q => terreng(...q))), romflater = new Map(), etasjer = [];

  const uteting = (g, l, mats) => {
    const S = new Map(), fat = (type, f) => { const k = type + (f || ''); if (!S.has(k)) S.set(k, { type, f, S: new Samler() }); return S.get(k).S; };
    for (const u of l) byggUteplass(fat, u, hus.uteplasser, terreng);
    const lag = { tre: f => kalib(matr(f || F.tre), 0.9), levegg: f => stoff('panel', f || F.tre), dekk: f => stoff('dekk', f || F.ute, 1.05), betong: f => kalib(matr(f || F.betong), 1.05) };
    for (const q of S.values()) if (q.S.p.length) { const m = lag[q.type](q.f); mats.push(m); legg(g, q.S, m); }
  };
  /* pipa deles ved hver etasje, så den kan skilles sammen med huset */
  const pipedel = (g, y0, y1, mats, topp) => {
    const p = hus.pipe; if (!p || y1 - y0 < 0.02) return; const S = new Samler(), T = new Samler(), a = [p.x, p.y + p.d], b = [p.x + p.b, p.y + p.d], m = stoff('mur', p.farge || F.ytter), m2 = matr(topp ? F.pipetopp : F.snitt); if (!topp) m2.userData.slag = 'snitt'; mats.push(m, m2);
    bjelke(S, a, b, 0, p.d, y0, y1 - (topp ? 0.1 : 0)); if (topp) { bjelke(T, [a[0] - 0.05, a[1]], [b[0] + 0.05, b[1]], -0.05, p.d + 0.05, y1 - 0.1, y1); } else T.felt(utvid([[p.x, p.y], [b[0], p.y], b, a], -0.012), y1 + 0.004);
    legg(g, S, m); legg(g, T, m2);
  };
  const lop = nedlop(hus);
  hus.etasjer.forEach((e, i) => {
    const g = new Group(); rot.add(g);
    const ut = { navn: e.navn, gruppe: g, data: e, ytter: null, lokk: null, mats: [] }; etasjer.push(ut);
    if (!e.omriss.length) return;
    const B = { aapneDorer: hus.aapneDorer, blad: [], ytter: new Samler(), indre: new Samler(), snitt: new Samler(), ramme: new Samler(), dorer: new Map(), glass: new Samler(), glassLys: new Samler(), list: new Samler(), plate: new Samler(), dekke: new Samler() };
    if (hus.tak && hus.tak.over === e) ut.topp = hus.tak.loft ? null : Math.min(hus.tak.raft, e.gulv + e.H);
    const under = hus.etasjer[i - 1], loft = hus.tak && hus.tak.over === e && hus.tak.loft ? hus.tak : null;
    /* vinduene i ytterveggen får vite hvilket rom de hører til, så de kan lyse om kvelden */
    for (const v of e.vegger) for (const o of v.apn) { o.lys = null; if (!hus.lysvinduer || v.slag !== 'ytter') continue; const m = (o.s0 + o.s1) / 2, p = [v.a[0] + v.dx * m - v.dy * 0.4, v.a[1] + v.dy * m + v.dx * 0.4], r = e.rom.find(q => inni(q.form, ...p)); o.lys = r ? r.id : 'vindu ' + p.map(q => q.toFixed(1)).join(); }
    for (const v of e.vegger) vegg(B, v, e.gulv, loft);
    /* gulvlister når man går inne, med brudd ved dørene */
    if (hus.aapneDorer) for (const v of e.vegger) for (const [p, m] of v.slag === 'ytter' ? [[v.a, v.ya]] : [[v.a, v.ya], [v.ya, v.a]]) {
      const nx = (p[0] - m[0]) / v.t, ny = (p[1] - m[1]) / v.t, pt = (s, n) => [p[0] + v.dx * s + nx * n, p[1] + v.dy * s + ny * n]; let s0 = 0;
      for (const o of [...v.apn.filter(o => o.bunn < 0.12).sort((a, b) => a.s0 - b.s0), { s0: v.L, s1: v.L }]) { const fra = s0, til = o.s0 - (o.s0 < v.L ? (o.type === 'åpning' ? 0 : 0.07) : 0); s0 = o.s1 + (o.type === 'åpning' ? 0 : 0.07); if (til - fra < 0.05) continue; const a = pt(fra, 0.014), b = pt(til, 0.014), c = pt(til, 0), d = pt(fra, 0), g0 = e.gulv, h = e.gulv + 0.085; B.list.flate([a[0], g0, a[1]], [b[0], g0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], [nx, 0, ny]); B.list.flate([a[0], h, a[1]], [b[0], h, b[1]], [c[0], h, c[1]], [d[0], h, d[1]], [0, 1, 0]); }
    }
    for (const m of e.massiv) { B.indre.kant(m, e.gulv, e.gulv + e.H); B.snitt.felt(m, e.gulv + e.H); }
    /* Dekket mellom etasjene følger med den øverste, og har samme kledning. Den ligger så vidt utenpå, så skjøten ikke synes.
       Bare en smal kant ligger på toppen. Gulvet i umålte rom skal synes innenfor.
       Under nederste etasje går grunnmuren ned til bakken. */
    const bunn = under ? Math.min(under.gulv + under.H, e.gulv - 0.08) : bakke - 0.1, hel = !under || under.omriss.length;
    /* Trapp inne: den står i etasjen den starter i, og går opp gjennom et hull i dekket. Rekkverk der hullet er åpent mot rommet. */
    const T = { tre: new Samler(), levegg: new Samler() }, hull = [];
    for (const u of hus.uteplasser) if (u.inne) {
      const z0 = Math.min(u.fra[2], u.til[2]); if (Math.abs(z0 - e.gulv) < 1) trapp(T, u, false);
      else if (under && under.omriss.length && Math.abs(u.hoyde - e.gulv) < 0.6) {
        const h = trappehull(u); if (areal(h) < 0) h.reverse(); hull.push(h); const [a, b, c, d] = trappehull(u);
        for (const [p, q] of [[a, b], [c, d], [d, a]]) { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (e.rom.some(r => inni(r.form, ...m) && naermest(r.form, ...m).d > 0.2)) rekkverk(T, { fra: p, til: q, hoyde: 0.9 }, e.gulv); }
      }
    }
    const belte = (p, S, y0, y1) => { const u = under ? utvid(p, 0.018) : p; S.kant(u, y0, y1); if (under) p.forEach((q, i) => { const j = (i + 1) % p.length, y = y1 - 0.003; S.flate([q[0], y, q[1], 0, 0], [p[j][0], y, p[j][1], 0, 0], [u[j][0], y, u[j][1], 0, 0], [u[i][0], y, u[i][1], 0, 0], [0, 1, 0]); }); if (under) B.dekke.feltMedHull(u, y0, -1, hull); };
    for (const o of e.omriss) { B.plate.feltMedHull(o.ytre, e.gulv, 1, hull); belte(o.ytre, B.ytter, hel ? bunn - (under ? 0.04 : 0) : e.gulv - 0.3, e.gulv + (under ? 0.004 : 0)); }
    if (under) ut.himling = bunn - (hel ? 0.04 : 0);
    if (under) for (const o of under.omriss) { B.plate.feltMedHull(o.ytre, e.gulv - 0.012, 1, hull); B.dekke.kant(o.ytre, bunn, e.gulv - 0.012); B.dekke.feltMedHull(o.ytre, bunn, -1, hull); }
    for (const h of hull) B.dekke.kant([...h].reverse(), bunn - 0.04, e.gulv + 0.006);
    const flater = [...e.omriss, ...(under ? under.omriss : [])].flatMap(o => o.ytre), r = { x0: Math.min(...flater.map(q => q[0])), y0: Math.min(...flater.map(q => q[1])), x1: Math.max(...flater.map(q => q[0])), y1: Math.max(...flater.map(q => q[1])) };
    ut.uvRamme = r; const ao = ta(skyggebilde(r, t => { for (const v of e.vegger) { const f = [v.a, v.b, v.yb, v.ya]; t.uskarp(f, 1.1, 0.34); t.uskarp(f, 0.3, 0.22); } }, mobil ? 640 : 1024));
    const ao1 = ta(ao.clone()); ao1.channel = 1;
    const fa = e.fasade, M = { ytter: stoff(fa.type, fa.farge || F.ytter), smaa: matr('#ffffff', { vertexColors: true }), indre: matr(F.indre), snitt: matr(F.snitt, { userData: { slag: 'snitt' } }), plate: matr(F.plate, { map: ao }), dekke: matr(F.dekke), glass: matr(F.glass, { transparent: true, opacity: 0.42, side: DoubleSide, depthWrite: false }) };
    ut.ytter = legg(g, B.ytter, M.ytter, { navn: 'vegg' }); legg(g, B.indre, M.indre, { navn: 'vegg' }); legg(g, B.snitt, M.snitt, { mottar: false }); 
    /* karmer, lister, dører som står stille, trappa, møblene og nedløpene tegnes i ett */
    const smaa = new Samler().med(B.ramme, F.ramme).med(B.list, F.ramme).med(T.tre, F.dor); for (const [f, S] of B.dorer) smaa.med(S, { ytter: F.ytterdor, inne: F.dor, vrider: '#4a4f57' }[f] || f);
    if (e.mobler) { const S = new Map(); tegnMobler(e.mobler, f => { if (!S.has(f)) S.set(f, new Samler()); return S.get(f); }); for (const [f, q] of S) smaa.med(q, f); }
    ut.blad = B.blad.map(q => { const G = new Group(); G.position.set(...q.h); legg(G, new Samler().med(q.S, { ytter: F.ytterdor, inne: F.dor }[q.farge] || q.farge).med(q.V, '#4a4f57'), M.smaa, { navn: 'dør' }); g.add(G); return { id: q.id, ute: q.ute, gruppe: G, midt: q.midt }; });
    uteting(g, hus.uteplasser.filter(u => u.etasje === e.navn), ut.mats2 = []); ut.uteMesh = g.children.filter(x => ut.mats2.includes(x.material));
    legg(g, B.plate, M.plate, { ramme: r }); legg(g, B.dekke, M.dekke, { navn: 'vegg' }); ut.glass = legg(g, B.glass, M.glass, { skygge: false, mottar: false }); if (B.glassLys.p.length) { ut.lysMat = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, side: DoubleSide, depthWrite: false }); rydd.push(ut.lysMat); ut.mats.push(ut.lysMat); ut.glassMat = M.glass; ut.glassLys = legg(g, B.glassLys, M.glass, { skygge: false, mottar: false }); ut.vinduer = B.glassLys.vinduer; }
    ut.mats = Object.values(M).concat(ut.mats2);
    /* nedløp og hjørnebord følger etasjen de står på */
    const N = new Samler(), H = new Samler(), topp = e.gulv + e.H;
    for (const q of lop) { const x = [q.p[0] + q.n[0] * 0.075, q.p[1] + q.n[1] * 0.075], y0 = under ? bunn - 0.02 : terreng(...x) + 0.08, siste = hus.tak.over === e, y1 = siste ? Math.min(topp, hus.tak.raft) - 0.16 : topp; ror(N, [x[0], y0, x[1]], [x[0], y1, x[1]], 0.038); if (!under) ror(N, [x[0], y0 + 0.02, x[1]], [x[0] + q.n[0] * 0.16, y0 - 0.03, x[1] + q.n[1] * 0.16], 0.038); }
    if (!loft && ['panel', 'kledning'].includes(e.fasade.type)) for (const o of e.omriss) o.ytre.forEach((q, j, l) => {
      const f = l[(j + l.length - 1) % l.length], k = l[(j + 1) % l.length], L0 = Math.hypot(q[0] - f[0], q[1] - f[1]), L1 = Math.hypot(k[0] - q[0], k[1] - q[1]), a = [(q[0] - f[0]) / L0, (q[1] - f[1]) / L0], b = [(k[0] - q[0]) / L1, (k[1] - q[1]) / L1], ut2 = a[1] * b[0] - a[0] * b[1];
      if (L0 < 0.35 || L1 < 0.35 || ut2 > -0.5) return; const t = 0.04, B1 = 0.11, y0 = under ? bunn - 0.05 : bunn;
      bjelke(H, [q[0] - a[0] * B1, q[1] - a[1] * B1], [q[0] + a[0] * t, q[1] + a[1] * t], 0.001, t, y0, topp - 0.004); bjelke(H, [q[0], q[1]], [q[0] + b[0] * B1, q[1] + b[1] * B1], 0.001, t, y0, topp - 0.004);
    });
    smaa.med(N, F.takkant).med(H, new Color(e.fasade.farge || F.ytter).multiplyScalar(1 / 0.86)); legg(g, smaa, M.smaa);
    pipedel(g, bunn, e.gulv + e.H, ut.mats);
    for (const rom of e.rom) {
      const S = new Samler(), slag = gulvtype(rom.navn), utleie = rom.del === 'Utleiedel', bord = slag === 'gulv' || slag === 'lyst';
      /* bordene går langs den lengste veggen */
      S.feltMedHull(rom.form, e.gulv + 0.006, 1, hull, bord && rom.plan.d > rom.plan.b * 1.15 ? (x, y) => [y, x] : (x, y) => [x, y]);
      const m = matr(utleie ? F[slag === 'flis' ? 'flisUtleie' : 'gulvUtleie'] : F[slag], { map: monster(slag === 'lyst' ? 'gulv' : slag), aoMap: ao1, aoMapIntensity: 1.5 }); m.userData.slag = 'gulv'; ut.mats.push(m); const flate = legg(g, S, m, { skygge: false });
      /* mørkningen langs veggene ligger i et eget bilde over hele etasjen */
      if (flate) flate.geometry.setAttribute('uv1', planUv(flate.geometry, r));
      romflater.set(rom.id, { mesh: flate, farge: m.color.clone(), rom, y: e.gulv });
    }
    const L = new Samler(); for (const o of e.omriss) { L.felt(o.ytre, e.gulv + e.H + 0.03); L.felt(o.ytre, e.gulv + e.H + 0.03, -1); }
    ut.lokk = legg(g, L, ta(new MeshBasicMaterial({ colorWrite: false, depthWrite: false })), { mottar: false }); ut.lokk.visible = false; ut.lokk.renderOrder = -1;
  });

  /* En etasje uten mål under en som er målt: et tomt, gjennomsiktig volum, så huset ikke svever og ingen rom blir funnet opp. */
  hus.etasjer.forEach((e, i) => {
    const over = hus.etasjer.slice(i + 1).find(x => x.omriss.length); if (e.omriss.length || !over) return;
    const S = new Samler(), m = matr(F.glass, { transparent: true, opacity: 0.38, depthWrite: false }), y1 = hus.etasjer[i + 1].gulv - 0.3;
    for (const o of over.omriss) S.kant(utvid(o.ytre, -0.02), i ? e.gulv : bakke, y1);
    legg(etasjer[i].gruppe, S, m, { skygge: false, mottar: false }); etasjer[i].mats.push(m); etasjer[i].tom = true;
  });

  /* taket, med gavlene */
  let tak = null;
  if (hus.tak) {
    const T = hus.tak, g = new Group(); rot.add(g);
    const flate = new Samler(), kant = new Samler(), gavl = new Samler(), rygg = new Samler(), lokk = new Samler(), renne = new Samler(), y = (p, x, z) => p.c + p.gx * x + p.gy * z;
    for (const o of T.skall) {
      const ytre = utvid(o, T.utstikk);
      T.plan.forEach((p, i) => {
        let f = ytre;
        for (const q of T.plan) if (q !== p) f = klipp(f, x => y(q, ...x) - y(p, ...x));
        if (f.length < 3 || Math.abs(areal(f)) < 0.01) return;
        /* radene med takstein følger fallet på flata */
        const G = Math.hypot(p.gx, p.gy) || 1, sk = Math.hypot(1, Math.hypot(p.gx, p.gy)), ux = p.gx / G, uy = p.gy / G;
        flate.felt(f, (x, z) => y(p, x, z) + T.tykk, 1, (x, z) => [-x * uy + z * ux, (x * ux + z * uy) * sk]); kant.felt(f, (x, z) => y(p, x, z), -1);
        /* mønepanner der to flater møtes */
        T.plan.forEach((q, j) => { if (j > i) f.forEach((a, k) => { const b = f[(k + 1) % f.length], lik = v => Math.abs(y(p, ...v) - y(q, ...v)) < 1e-4; if (lik(a) && lik(b) && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.3) { const z = [y(p, ...a) + T.tykk, y(p, ...b) + T.tykk]; bjelke(rygg, a, b, -0.12, 0.12, z.map(v => v - 0.06), z.map(v => v + 0.045)); } }); });
      });
      ytre.forEach((a, i) => { const b = ytre[(i + 1) % ytre.length]; strimmel(a, b, knekk(T, a, b), (p, q) => { const y0 = takHoyde(T, ...p), y1 = takHoyde(T, ...q); kant.flate([p[0], y0, p[1]], [q[0], y1, q[1]], [q[0], y1 + T.tykk, q[1]], [p[0], y0 + T.tykk, p[1]], [b[1] - a[1], 0, a[0] - b[0]]); }); });
      /* Vannrette kanter nederst på skråtak får takrenne. De som følger fallet, får vindski med beslag i takets farge. */
      if (T.skra) ytre.forEach((a, i) => {
        const b = ytre[(i + 1) % ytre.length], kn = knekk(T, a, b), h0 = takHoyde(T, ...a), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / L, (a[0] - b[0]) / L], inn = takHoyde(T, (a[0] + b[0]) / 2 - n[0] * 0.2, (a[1] + b[1]) / 2 - n[1] * 0.2), midt = takHoyde(T, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        if (L < 0.3) return;
        if (vannrett(T, a, b)) { if (inn > midt + 0.005) takrenne(renne, a, b, n, h0 + T.tykk - 0.015); return; }
        strimmel(a, b, kn, (p, q) => { const z = [takHoyde(T, ...p), takHoyde(T, ...q)]; bjelke(kant, p, q, 0.002, 0.034, z.map(v => v - 0.03), z.map(v => v + T.tykk + 0.012)); bjelke(rygg, p, q, -0.07, 0.05, z.map(v => v + T.tykk + 0.008), z.map(v => v + T.tykk + 0.032)); });
      });
      const fot = T.loft ? Math.min(T.raft, T.over.gulv) : T.raft;
      if (!T.loft && T.skra) { lokk.felt(o, fot + 0.002, -1); }
      o.forEach((ya, i) => {
        const yb = o[(i + 1) % o.length], nn = [yb[1] - ya[1], 0, ya[0] - yb[0]], L = Math.hypot(nn[0], nn[2]) || 1, mx = (ya[0] + yb[0]) / 2 - nn[0] / L * T.vegg, my = (ya[1] + yb[1]) / 2 - nn[2] / L * T.vegg;
        if (T.loft && T.over.vegger.some(v => v.slag === 'ytter' && Math.abs((mx - v.a[0]) * v.dy - (my - v.a[1]) * v.dx) < 0.1 && (mx - v.a[0]) * v.dx + (my - v.a[1]) * v.dy > 0 && (mx - v.a[0]) * v.dx + (my - v.a[1]) * v.dy < v.L)) return;
        /* så vidt utenpå og nedover veggen, så skjøten ikke synes */
        const ox = nn[0] / L * 0.018, oz = nn[2] / L * 0.018, ned = T.loft ? fot : fot - 0.04, u = p => (p[0] * (yb[0] - ya[0]) + p[1] * (yb[1] - ya[1])) / L;
        strimmel(ya, yb, knekk(T, ya, yb, fot), (p, q) => { const y0 = Math.max(fot, takHoyde(T, ...p)), y1 = Math.max(fot, takHoyde(T, ...q)); if (Math.max(y0, y1) - fot < 0.01) return; const P = (r, z) => [r[0] + ox, z, r[1] + oz, u(r), z]; gavl.flate(P(p, ned), P(q, ned), P(q, y1), P(p, y0), nn); });
      });
    }
    /* flatt lokk over utbygg som stikker utenfor hovedtaket */
    if (T.skra && !T.loft) T.lokk.forEach((o, i) => { const R = T.skall[i]; if (R.length !== 4) return;
      R.forEach((a, k) => { const b = R[(k + 1) % R.length], n = [b[1] - a[1], a[0] - b[0]], u = klipp(o, q => (q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1]); if (u.length > 2 && Math.abs(areal(u)) > 0.05) { const v = utvid(u, 0.1); lokk.kant(v, T.raft - 0.02, T.raft + 0.1); lokk.felt(v, T.raft + 0.1); } }); });
    /* svanehalsen fra renna inn til nedløpet hører til taket, så den ikke står igjen når taket løftes av */
    for (const q of lop) { const x = [q.p[0] + q.n[0] * 0.075, q.p[1] + q.n[1] * 0.075], y1 = Math.min(T.over.gulv + T.over.H, T.raft) - 0.16; ror(renne, [x[0], y1 - 0.02, x[1]], [q.p[0] + q.n[0] * q.ut, q.y, q.p[1] + q.n[1] * q.ut], 0.036); }
    const M = [T.skra ? stoff('tak', T.farge || F.tak, 1.05) : matr(T.farge || F.tak), matr('#ffffff', { vertexColors: true }), stoff(T.gavl.type, T.gavl.farge || F.ytter), matr(F.takkant, { side: DoubleSide })];
    legg(g, flate, M[0], { navn: 'tak' }); legg(g, new Samler().med(kant, F.takkant).med(rygg, T.farge || F.tak).med(lokk, F.takkant), M[1], { navn: 'tak' }); { const x = legg(g, gavl, M[2], { navn: 'tak' }); if (x) x.userData.tynn = true; } legg(g, renne, M[3], { navn: 'tak', mottar: false });
    /* et lag snø over takflatene */
    if (F.aar === 'vinter') { const sno = matr('#d6dee8', { side: DoubleSide }); M.push(sno); for (const q of [flate, kant, rygg]) if (q.p.length) legg(g, q, sno, { navn: 'tak' }).position.y = 0.11; }
    pipedel(g, T.over.gulv + T.over.H, hus.pipe ? hus.pipe.topp : 0, M, true);
    tak = { gruppe: g, mats: M, data: T };
  }

  /* rom og flater ute. Ligger rommet på en terrasse, følger det med den. */
  const uteG = new Group(), uteM = []; rot.add(uteG); uteting(uteG, hus.uteplasser.filter(u => !u.inne && !u.etasje), uteM);
  for (const r of hus.ute) {
    const e = r.paa && etasjer.find(q => q.navn === r.paa), S = new Samler(), y = r.flate != null ? r.flate + 0.008 : Math.max(...r.form.map(q => terreng(...q))) + 0.09; S.felt(r.form, y, 1, (x, z) => [z, x]);
    const m = r.flate != null ? stoff('dekk', F.ute, 1.05) : matr(F.ute); if (e) e.mats.push(m); const g = e ? e.gruppe : uteG; romflater.set(r.id, { mesh: legg(g, S, m), farge: m.color.clone(), rom: r, y, bareMerket: r.flate != null });
    if (r.flate == null) { const k = new Samler(); k.kant(r.form, Math.min(...r.form.map(q => terreng(...q))) - 0.05, y); legg(g, k, matr(F.uteKant)); }
  }
  if (hus.aapneDorer && hus.hjorneskygge) etasjer.forEach((q, i) => { const o = etasjer[i + 1], h = o && o.himling != null ? o.himling : q.topp, x = h != null && hjorneskygge(q.data, h); if (!x) return; ta(x.geometry); ta(x.material); q.gruppe.add(x); });
  return { rot, etasjer, tak, ute: uteG, romflater, bakke, terreng, rydd };
}
/* Myk skygge der vegger møter tak, gulv og hverandre. Lagt utenpå flatene som gjennomsiktige felt, så den koster ett kall per etasje. */
function hjorneskygge(e, topp) {
  const p = [], c = [], y0 = e.gulv + 0.09, y1 = topp - 0.004; if (y1 - y0 < 1.2) return null;
  const felt = (q, s) => { for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...q[i]); c.push(0.09, 0.08, 0.07, s[i]); } };
  for (const r of e.rom) {
    const f = r.form, n = f.length, K = f.map((a, i) => { const b = f[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L; let nx = -dy, ny = dx; if (!inni(f, (a[0] + b[0]) / 2 + nx * 0.03, (a[1] + b[1]) / 2 + ny * 0.03)) { nx = -nx; ny = -ny; } 
      /* Veggflata kan ligge noen centimeter foran eller bak romkanten. spenn sier hvor langt inn den er, bit for bit. */
      const l = []; for (const v of e.vegger) if (Math.abs(v.dx * dy - v.dy * dx) < 0.05) { const inn = q => (q[0] - a[0]) * nx + (q[1] - a[1]) * ny, m = v.slag === 'ytter' ? inn(v.a) : Math.max(inn(v.a), inn(v.ya)); if (Math.abs(m) > 0.2) continue; const s = [v.a, v.b].map(q => (q[0] - a[0]) * dx + (q[1] - a[1]) * dy).sort((x, y) => x - y); if (s[1] > 0.02 && s[0] < L - 0.02) l.push([s[0], s[1], m]); }
      const kutt = [...new Set([0, L, ...l.flatMap(q => [q[0], q[1]]).filter(s => s > 0.02 && s < L - 0.02)])].sort((x, y) => x - y), spenn = kutt.slice(1).map((s, j) => { const w = (s + kutt[j]) / 2; return [kutt[j], s, Math.max(-1, ...l.filter(q => q[0] <= w && q[1] >= w).map(q => q[2]))]; }).map(q => [q[0], q[1], q[2] === -1 ? 0 : q[2]]);
      return { a, L, dx, dy, nx, ny, spenn }; });
    K.forEach((k, i) => {
      if (k.L < 0.12) return; const P = (s, y, d = 0.008) => [k.a[0] + k.dx * s + k.nx * d, y, k.a[1] + k.dy * s + k.ny * d];
      /* åpningene i veggen bak denne kanten */
      const hull = []; for (const v of e.vegger) if (Math.abs(v.dx * k.dy - v.dy * k.dx) < 0.05) for (const o of v.apn) { const q = [o.s0, o.s1].map(s => [v.a[0] + v.dx * s - k.a[0], v.a[1] + v.dy * s - k.a[1]]); if (Math.abs(q[0][0] * k.nx + q[0][1] * k.ny) > v.t + 0.06) continue; const s = q.map(w => w[0] * k.dx + w[1] * k.dy).sort((a, b) => a - b); if (s[1] > 0 && s[0] < k.L) hull.push({ s0: s[0] - 0.08, s1: s[1] + 0.08, lav: o.bunn, hoy: e.gulv + o.topp + 0.1 }); }
      const biter = l => { const ut = []; let s = 0; for (const h of [...l].sort((a, b) => a.s0 - b.s0)) { if (h.s0 > s + 0.02) ut.push([s, h.s0]); s = Math.max(s, h.s1); } if (k.L > s + 0.02) ut.push([s, k.L]); return ut.flatMap(([a, b]) => k.spenn.map(q => [Math.max(a, q[0]), Math.min(b, q[1]), q[2] + 0.008])).filter(q => q[1] - q[0] > 0.02); };
      /* over vinduer og dører er det bare plass til en smal stripe, og da er den like smal langs hele veggen */
      const D = Math.max(0.14, Math.min(0.4, ...hull.map(h => y1 - h.hoy + 0.02)));
      for (const [a, b, d] of biter(hull.filter(h => h.hoy > y1 - 0.12))) felt([P(a, y1, d), P(b, y1, d), P(b, y1 - D, d), P(a, y1 - D, d)], [0.2, 0.2, 0, 0]);
      for (const [a, b, d] of biter(hull.filter(h => h.lav < 0.4))) felt([P(a, y0, d), P(b, y0, d), P(b, y0 + 0.28, d), P(a, y0 + 0.28, d)], [0.16, 0.16, 0, 0]);
      const m = Math.min(0.45, k.L / 2); felt([P(m, y1, 0.45), P(k.L - m, y1, 0.45), P(k.L, y1, 0), P(0, y1, 0)], [0, 0, 0.15, 0.15]);
      /* innvendige hjørner, ikke de som stikker ut */
      for (const [j, t, r2] of [[(i + n - 1) % n, 0, 1], [(i + 1) % n, k.L, -1]]) {
        const q = K[j]; if (Math.abs(q.dx * k.dx + q.dy * k.dy) > 0.9) continue; const inn = r2 > 0 ? -(q.dx * k.nx + q.dy * k.ny) : q.dx * k.nx + q.dy * k.ny; if (inn < 0.1) continue;
        const d = (r2 > 0 ? k.spenn[0] : k.spenn.at(-1))[2] + 0.008, s = t + r2 * (r2 > 0 ? q.spenn.at(-1) : q.spenn[0])[2], ledig = Math.min(...hull.map(h => (r2 > 0 ? h.s0 - s : s - h.s1)).filter(w => w > 0), r2 > 0 ? k.spenn[0][1] - s : s - k.spenn.at(-1)[0]), b = Math.min(0.55, k.L / 2, ledig); if (b < 0.08) continue; felt([P(s, y0, d), P(s, y1, d), P(s + r2 * b, y1, d), P(s + r2 * b, y0, d)], [0.15, 0.15, 0, 0]);
      }
    });
  }
  if (!p.length) return null; const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('color', new Float32BufferAttribute(c, 4));
  const x = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.89, side: DoubleSide, depthWrite: false })); x.raycast = () => {}; x.renderOrder = 1; return x;
}
/* Har taket samme høyde langs hele kanten? */
const vannrett = (T, a, b) => { const h = [0, 0.25, 0.5, 0.75, 1].map(t => takHoyde(T, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); return Math.max(...h) - Math.min(...h) < 0.02; };
/* Halvrund renne utenfor kanten a–b, med lukkede ender. y er høyden på leppa. */
function takrenne(S, a, b, n, y) {
  const r = 0.062, N = 7, P = (q, i) => { const v = Math.PI * i / N; return [q[0] + n[0] * (0.012 + r - Math.cos(v) * r), y - Math.sin(v) * r, q[1] + n[1] * (0.012 + r - Math.cos(v) * r)]; };
  for (let i = 0; i < N; i++) { const v = Math.PI * (i + 0.5) / N, m = [-Math.cos(v) * n[0], -Math.sin(v), -Math.cos(v) * n[1]]; S.flate(P(a, i), P(b, i), P(b, i + 1), P(a, i + 1), m); }
  for (const [q, s] of [[a, 1], [b, -1]]) for (let i = 1; i < N; i++) S.tri(P(q, 0), P(q, i), P(q, i + 1), [n[1] * s, 0, -n[0] * s]);
}
/* Nedløpene: ett for hver takrenne, ved et hjørne som finnes i alle etasjene. */
function nedlop(hus) {
  const T = hus.tak, ut = []; if (!T || !T.skra) return ut; const med = hus.etasjer.filter(e => e.omriss.length);
  for (const o of T.skall) { const ytre = utvid(o, T.utstikk); o.forEach((a, i) => {
    const b = o[(i + 1) % o.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), A = ytre[i], C = ytre[(i + 1) % o.length]; if (L < 3 || !vannrett(T, A, C)) return;
    const n = [(b[1] - a[1]) / L, (a[0] - b[0]) / L], d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], hi = takHoyde(T, a[0] - n[0] * 0.2, a[1] - n[1] * 0.2) > takHoyde(T, ...a); if (!hi) return;
    for (const p of [[b[0] - d[0] * 0.16, b[1] - d[1] * 0.16], [a[0] + d[0] * 0.16, a[1] + d[1] * 0.16]]) {
      const fritt = med.every(e => e.omriss.some(q => naermest(q.ytre, ...p).d < 0.03) && !e.vegger.some(v => { const s = (p[0] - v.a[0]) * v.dx + (p[1] - v.a[1]) * v.dy, t = Math.abs((p[0] - v.a[0]) * v.dy - (p[1] - v.a[1]) * v.dx); return t < 0.6 && v.apn.some(q => s > q.s0 - 0.16 && s < q.s1 + 0.16); }));
      if (fritt) { ut.push({ p, n, y: takHoyde(T, ...A) + T.tykk - 0.07, ut: T.utstikk + 0.07 }); break; }
    }
  }); }
  return ut;
}
/* Rundt rør mellom to punkter i rommet. */
function ror(S, a, b, r) {
  const d = b.map((v, i) => v - a[i]), L = Math.hypot(...d); if (L < 0.02) return; const w = d.map(v => v / L), h = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], kr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  let u = kr(w, h); const ul = Math.hypot(...u); u = u.map(v => v / ul); const v = kr(w, u), P = (q, t) => q.map((c, i) => c + (u[i] * Math.cos(t) + v[i] * Math.sin(t)) * r);
  for (let i = 0; i < 8; i++) { const t0 = i / 8 * Math.PI * 2, t1 = (i + 1) / 8 * Math.PI * 2, m = (t0 + t1) / 2; S.flate(P(a, t0), P(b, t0), P(b, t1), P(a, t1), u.map((c, j) => c * Math.cos(m) + v[j] * Math.sin(m))); }
}
function strimmel(a, b, kutt, f) { const p = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], l = [0, ...kutt, 1]; for (let i = 1; i < l.length; i++) f(p(l[i - 1]), p(l[i])); }

/* Tomta: en plate modellen står på, med rutenett på én meter, og husets avtrykk som en myk skygge. */
export function byggTomt(hus, bakke, terreng, F, { forside, nord, mobil, natt }) {
  const rydd = [], ta = x => { rydd.push(x); return x; }, g = new Group();
  const r = hus.ramme || { x0: 0, y0: 0, x1: 11, y1: 8 }, b = Math.max(r.x1 - r.x0 + 6, 12), d = Math.max(r.y1 - r.y0 + 6.4, 11), cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2 + 0.2;
  const R = { x0: cx - b / 2, x1: cx + b / 2, y0: cy - d / 2, y1: cy + d / 2 }, c = 0.5, poly = [];
  for (const [x, y, a] of [[R.x1 - c, R.y0 + c, -90], [R.x1 - c, R.y1 - c, 0], [R.x0 + c, R.y1 - c, 90], [R.x0 + c, R.y0 + c, 180]]) for (let i = 0; i <= 6; i++) { const v = (a + i * 15) * Math.PI / 180; poly.push([x + Math.cos(v) * c, y + Math.sin(v) * c]); }
  const bilde = ta(skyggebilde(R, ({ g: t, X, Y, k, uskarp }) => {
    const b2 = t.canvas.width, d2 = t.canvas.height;
    const egen = hus.terrengFarge && !F.fastTomt && !F.aar; t.fillStyle = egen ? hus.terrengFarge : F.tomtBilde; t.fillRect(0, 0, 1e4, 1e4); if (((egen || F.aar) && F.mork) || (natt && !F.mork && !F.fastTomt)) { t.fillStyle = 'rgba(12,18,20,.42)'; t.fillRect(0, 0, 1e4, 1e4); }
    for (let i = 0; i < 2600; i++) { const a = Math.sin(i * 91.7) * 9999, b = Math.sin(i * 47.3) * 7777, s = (0.03 + (i % 7) * 0.03) * k; t.fillStyle = i % 2 ? 'rgba(255,255,235,.02)' : 'rgba(20,40,20,.022)'; t.beginPath(); t.arc((a - Math.floor(a)) * b2, (b - Math.floor(b)) * d2, s, 0, 7); t.fill(); }
    /* blomster, løv eller ujevn snø, alltid på samme sted */
    if (F.aar) for (let i = 0; i < F.antall; i++) { const a = Math.sin(i * 12.99 + 4) * 43758.5, b = Math.sin(i * 78.23 + 2) * 23421.6, x = (a - Math.floor(a)) * b2, y = (b - Math.floor(b)) * d2, s = F.aar === 'vinter' ? (0.2 + (i % 5) * 0.16) * k : (0.022 + (i % 4) * 0.011) * (F.aar === 'host' ? 1.8 : 1) * k; t.fillStyle = F.prikker[i % F.prikker.length]; t.globalAlpha = F.aar === 'vinter' ? 0.16 : 0.85; t.beginPath(); t.ellipse(x, y, s, s * (F.aar === 'host' ? 0.55 : 0.85), i, 0, 7); t.fill(); }
    t.strokeStyle = F.rute; t.globalAlpha = F.aar ? 0 : hus.ramme ? 0.35 : 1; t.lineWidth = Math.max(1, k * 0.014); t.beginPath();
    for (let x = Math.ceil(R.x0); x < R.x1; x++) { t.moveTo(X(x), 0); t.lineTo(X(x), 1e4); } for (let y = Math.ceil(R.y0); y < R.y1; y++) { t.moveTo(0, Y(y)); t.lineTo(1e4, Y(y)); } t.stroke(); t.globalAlpha = 1;
    const lav = hus.etasjer.find(e => e.omriss.length);
    if (lav) for (const o of lav.omriss) { uskarp(o.ytre, 2.4, 0.4); uskarp(o.ytre, 0.6, 0.35); }
    for (const u of hus.uteplasser) if (u.form && !u.inne) uskarp(u.form, u.hoyde - bakke > 1 ? 1.6 : 0.5, 0.3);
    t.fillStyle = F.skrift; t.textAlign = 'center'; t.textBaseline = 'alphabetic';
    if (forside) { t.font = `600 ${0.42 * k}px "Barlow Semi Condensed","Arial Narrow",system-ui,sans-serif`; if ('letterSpacing' in t) t.letterSpacing = `${0.12 * k}px`; t.fillText('FORSIDE', X(cx), Y(R.y1 - 0.55)); }
    if (nord != null) {
      /* nord: retningen på arket, i grader med klokka fra rett opp */
      t.save(); t.translate(X(R.x1 - 1.35), Y(R.y0 + 1.35)); t.rotate(nord * Math.PI / 180);
      t.strokeStyle = F.skrift; t.lineWidth = 0.04 * k; t.beginPath(); t.arc(0, 0, 0.62 * k, 0, 7); t.stroke();
      t.beginPath(); t.moveTo(0, -0.5 * k); t.lineTo(0.2 * k, 0.3 * k); t.lineTo(0, 0.16 * k); t.lineTo(-0.2 * k, 0.3 * k); t.closePath(); t.fill();
      t.font = `700 ${0.4 * k}px "Barlow Semi Condensed","Arial Narrow",system-ui,sans-serif`; t.fillText('N', 0, -0.74 * k); t.restore();
    }
    /* hull der huset står, så en kjeller kan ligge lavere enn bakken */
    if (lav) { t.globalCompositeOperation = 'destination-out'; for (const o of lav.omriss) { const h = utvid(o.ytre, -0.07); t.beginPath(); h.forEach((q, i) => t[i ? 'lineTo' : 'moveTo'](X(q[0]), Y(q[1]))); t.closePath(); t.fill(); } t.globalCompositeOperation = 'source-over'; }
  }, mobil ? 1024 : 2048));
  const topp = new Samler(), kant = new Samler(), N = hus.terreng ? 44 : 1, bunn = Math.min(bakke, ...poly.map(q => terreng(...q))) - 0.32;
  /* Bakken er et rutenett med høyder. Kanten på plata følger bakken. */
  const inn = (x, y) => { const q = [x, y]; for (const [hx, hy, sx, sy] of [[R.x0 + c, R.y0 + c, -1, -1], [R.x1 - c, R.y0 + c, 1, -1], [R.x1 - c, R.y1 - c, 1, 1], [R.x0 + c, R.y1 - c, -1, 1]]) { const dx = (x - hx) * sx, dy = (y - hy) * sy, l = Math.hypot(dx, dy); if (dx > 0 && dy > 0 && l > c) { q[0] = hx + (x - hx) * c / l; q[1] = hy + (y - hy) * c / l; } } return q; };
  if (N === 1) topp.felt(poly, bakke);
  else for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, e]) => { const q = inn(R.x0 + b * a / N, R.y0 + d * e / N); return [q[0], terreng(...q), q[1]]; }); topp.flate(...p, [0, 1, 0]); }
  poly.forEach((a, i) => { const e = poly[(i + 1) % poly.length], n = N === 1 ? 1 : 24, p = t => [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t], z = q => (N === 1 ? bakke : terreng(...q)); for (let k = 0; k < n; k++) { const u = p(k / n), v = p((k + 1) / n); kant.flate([u[0], bunn, u[1]], [v[0], bunn, v[1]], [v[0], z(v), v[1]], [u[0], z(u), u[1]], [e[1] - a[1], 0, a[0] - e[0]]); } });
  const mt = new Mesh(ta(topp.geometri(R)), ta(new MeshLambertMaterial({ map: bilde, alphaTest: 0.5 }))), mk = new Mesh(ta(kant.geometri()), ta(new MeshLambertMaterial({ color: F.tomtKant })));
  mt.receiveShadow = true; g.add(mt, mk);
  /* Der huset står, er det hull i bakken. I snittet synes hullet, og da ligger det jord i det. */
  let grop = null; { const l = hus.etasjer.find(e => e.omriss.length); if (l) { const S = new Samler(), y0 = Math.min(bakke, l.gulv) - 0.14; for (const o of l.omriss) { S.felt(o.ytre, y0); S.kant([...o.ytre].reverse(), y0, Math.max(bakke, y0 + 0.1)); } grop = new Mesh(ta(S.geometri()), ta(new MeshLambertMaterial({ color: new Color(hus.terrengFarge && !F.fastTomt && !F.aar ? hus.terrengFarge : F.tomtBilde).multiplyScalar(natt || F.mork ? 0.36 : 0.74) }))); grop.receiveShadow = true; grop.visible = false; grop.raycast = () => {}; g.add(grop); } }
  /* skygge på bordet under plata */
  const Q = { x0: R.x0 - 4, x1: R.x1 + 4, y0: R.y0 - 4, y1: R.y1 + 4 }, bord = new Samler(); bord.felt([[Q.x0, Q.y0], [Q.x1, Q.y0], [Q.x1, Q.y1], [Q.x0, Q.y1]], bunn - 0.01);
  const a = document.createElement('canvas'), n = 256; a.width = a.height = n; const t = a.getContext('2d');
  t.shadowColor = `rgba(0,0,0,${F.bordskygge})`; t.shadowBlur = 26; t.shadowOffsetX = 9999; const qx = x => (x - Q.x0) / (Q.x1 - Q.x0) * n, qy = y => (y - Q.y0) / (Q.y1 - Q.y0) * n; t.fillRect(qx(R.x0) - 9999, qy(R.y0) + 4, qx(R.x1) - qx(R.x0), qy(R.y1) - qy(R.y0));
  g.add(new Mesh(ta(bord.geometri(Q)), ta(new MeshBasicMaterial({ map: ta(new CanvasTexture(a)), transparent: true, depthWrite: false }))));
  /* Bakken rundt tomta, helt ut til horisonten. Vises bare når man ser huset fra bakken eller innenfra. Utenfor kanten jevnes høyden ut. */
  const kantH = poly.map(q => terreng(...q)), snitt = N === 1 ? bakke : kantH.reduce((a, q) => a + q, 0) / kantH.length, mark = (x, y) => { const dx = x - cx, dy = y - cy, t = Math.max(Math.abs(dx) / (b / 2), Math.abs(dy) / (d / 2)); if (t <= 1) return N === 1 ? bakke : terreng(x, y); if (N === 1) return bakke; const l = Math.hypot(dx, dy) * (1 - 1 / t), u = Math.min(1, l / 22), h = terreng(cx + dx / t, cy + dy / t); return h + (snitt - h) * u * u * (3 - 2 * u); };
  const rundt = []; poly.forEach((a, i) => { const e = poly[(i + 1) % poly.length], n = Math.max(1, Math.round(Math.hypot(e[0] - a[0], e[1] - a[1]) / 1.2)); for (let k = 0; k < n; k++) rundt.push([a[0] + (e[0] - a[0]) * k / n, a[1] + (e[1] - a[1]) * k / n]); });
  const egen = hus.terrengFarge && !F.fastTomt && !F.aar, gress = new Color(egen ? hus.terrengFarge : F.tomtBilde); if (((egen || F.aar) && F.mork) || (natt && !F.mork && !F.fastTomt)) gress.convertLinearToSRGB().lerp(new Color('#0c1214').convertLinearToSRGB(), 0.42).convertSRGBToLinear(); const dis = F.fastTomt ? gress.clone() : gress.clone().lerp(new Color(F.mork ? '#2a3440' : '#cfdbe0'), 0.5);
  const mp = [], mf = [], mi = [], ut = [-0.2, 0, 0.6, 1.6, 3.2, 6, 10, 16, 26, 45, 90, 200, 480]; for (const l of ut) for (const [x, y] of rundt) { const v = Math.hypot(x - cx, y - cy), k = (v + l) / v, q = [cx + (x - cx) * k, cy + (y - cy) * k], c = gress.clone().lerp(dis, Math.min(1, Math.max(0, l - 40) / 400) ** 0.5).multiplyScalar(0.97 + 0.06 * (((Math.sin(x * 12.9 + y * 78.2 + l) * 43758.5) % 1 + 1) % 1)); mp.push(q[0], mark(...q) + (l < 0 ? -0.03 : l ? 0.004 : 0.014), q[1]); mf.push(c.r, c.g, c.b); }
  for (let j = 0; j + 1 < ut.length; j++) for (let i = 0; i < rundt.length; i++) { const a = j * rundt.length + i, e = j * rundt.length + (i + 1) % rundt.length; mi.push(a, e, a + rundt.length, e, e + rundt.length, a + rundt.length); }
  /* To dempede åser i horisonten og lette skyer. Ikke noe bestemt sted, bare dybde. De er ikke med i stillbildet, der himmelen er gjennomsiktig. */
  const kveld = !!natt; if (forside && !F.fastTomt) for (const [r0, h0, h1, f, s] of [[478, 13, 9, 0.8, 1.3], [452, 6, 6, 0.55, 4.1]]) {
    const n = 180, start = mp.length / 3, c = gress.clone().lerp(new Color(kveld ? '#3b3a58' : F.mork ? '#39435a' : '#c3d3de'), kveld ? f + 0.15 : f); for (let i = 0; i <= n; i++) { const v = i / n * Math.PI * 2, t = h0 + h1 * (0.55 * Math.sin(v * 3 + s) + 0.3 * Math.sin(v * 7 + s * 2.3) + 0.15 * Math.sin(v * 17 + s * 5)); for (const y of [-6, t]) { mp.push(cx + Math.cos(v) * r0, snitt + y, cy + Math.sin(v) * r0); mf.push(c.r, c.g, c.b); } }
    for (let i = 0; i < n; i++) { const a = start + i * 2; mi.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
  }
  let skyer = null; if (forside && !F.fastTomt) {
    const c = document.createElement('canvas'), t = c.getContext('2d'); c.width = 1024; c.height = 256; let fro = 7; const tilf = () => (fro = (fro * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 15; k++) { const x = (k + tilf() * 0.7) / 15 * 1024, y = 45 + tilf() * 165, L = 50 + tilf() * 95, tett = 0.35 + tilf() * 0.5; for (let i = 0; i < 26; i++) { const u = tilf() * 2 - 1, r = (9 + tilf() * 17) * (1 - Math.abs(u) * 0.65), px = x + u * L, py = y - (1 - u * u) * tilf() * 17; for (const q of [px - 1024, px, px + 1024]) { if (q < -r || q > 1024 + r) continue; const g2 = t.createRadialGradient(q, py, 0, q, py, r); g2.addColorStop(0, `rgba(255,255,255,${tett * 0.3})`); g2.addColorStop(1, 'rgba(255,255,255,0)'); t.fillStyle = g2; t.fillRect(q - r, py - r, r * 2, r * 2); } } }
    const sp = [], su = [], si = [], n = 48; for (let i = 0; i <= n; i++) { const v = i / n * Math.PI * 2; for (const [y, w] of [[22, 0], [250, 1]]) { sp.push(cx + Math.cos(v) * 540, snitt + y, cy + Math.sin(v) * 540); su.push(i / 16, w); } } for (let i = 0; i < n; i++) { const a = i * 2; si.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const sg = ta(new BufferGeometry()), kart = ta(new CanvasTexture(c)); kart.wrapS = RepeatWrapping; kart.colorSpace = SRGBColorSpace; sg.setAttribute('position', new Float32BufferAttribute(sp, 3)); sg.setAttribute('uv', new Float32BufferAttribute(su, 2)); sg.setIndex(si);
    skyer = new Mesh(sg, ta(new MeshBasicMaterial({ map: kart, color: kveld ? '#8a7fa8' : '#ffffff', transparent: true, depthWrite: false, side: DoubleSide }))); skyer.frustumCulled = false; skyer.raycast = () => {}; skyer.visible = false; skyer.renderOrder = -2; g.add(skyer);
  }
  const mg = ta(new BufferGeometry()); mg.setAttribute('position', new Float32BufferAttribute(mp, 3)); mg.setAttribute('normal', new Float32BufferAttribute(mp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); mg.setAttribute('color', new Float32BufferAttribute(mf, 3)); mg.setIndex(mi);
  const vidde = new Mesh(mg, ta(new MeshLambertMaterial({ vertexColors: true, transparent: true, side: DoubleSide }))); vidde.receiveShadow = true; vidde.frustumCulled = false; vidde.raycast = () => {}; vidde.visible = false; vidde.renderOrder = -1; vidde.userData.farge = gress; g.add(vidde);
  /* stikker i hjørnene med snor når tomta er tom */
  if (!hus.ramme) {
    const s = new Samler(), snor = new Samler(), hj = [[R.x0 + 1.4, R.y0 + 1.4], [R.x1 - 1.4, R.y0 + 1.4], [R.x1 - 1.4, R.y1 - 1.4], [R.x0 + 1.4, R.y1 - 1.4]], w = 0.05;
    for (const [x, y] of hj) { const f = [[x - w, y - w], [x + w, y - w], [x + w, y + w], [x - w, y + w]]; s.kant(f, bakke, bakke + 0.75); s.felt(f, bakke + 0.75); }
    hj.forEach((p, i) => { const q = hj[(i + 1) % 4], v = 0.012, dx = Math.sign(q[1] - p[1]) * v, dy = Math.sign(q[0] - p[0]) * v, f = [[p[0] - dx, p[1] - dy], [q[0] - dx, q[1] - dy], [q[0] + dx, q[1] + dy], [p[0] + dx, p[1] + dy]]; if (areal(f) < 0) f.reverse(); snor.kant(f, bakke + 0.6, bakke + 0.625); snor.felt(f, bakke + 0.625); });
    const m1 = new Mesh(ta(s.geometri()), ta(new MeshLambertMaterial({ color: F.stikke }))), m2 = new Mesh(ta(snor.geometri()), ta(new MeshLambertMaterial({ color: F.snor }))); m1.castShadow = true; m2.castShadow = true; g.add(m1, m2);
  }
  return { bakken: mt, grop, gruppe: g, ramme: R, rydd, vidde, skyer, mark, side: mk };
}
