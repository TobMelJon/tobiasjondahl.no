/* Fra geometrien i modell.js til flater three.js kan tegne. Arkets x og y blir x og z, og høyden blir y. */
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, MeshBasicMaterial, ShapeUtils, SRGBColorSpace, Vector2, DoubleSide } from './vendor/three.js';
import { areal, takHoyde, utvid } from './modell.js';

/* Samler flater til én geometri. Retningen på flata bestemmes av normalen som oppgis, så rekkefølgen på hjørnene er fri. */
class Samler {
  constructor() { this.p = []; this.n = []; this.uv = []; }
  tri(a, b, c, n) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-8) return;
    if (nx * n[0] + ny * n[1] + nz * n[2] < 0) { [b, c] = [c, b]; nx = -nx; ny = -ny; nz = -nz; }
    for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx / l, ny / l, nz / l); this.uv.push(q[0], q[2]); }
  }
  flate(a, b, c, d, n) { this.tri(a, b, c, n); this.tri(a, c, d, n); }
  /* Flatt mangekantet felt. y er et tall eller en funksjon av (x, z). */
  felt(poly, y, opp = 1) {
    const h = typeof y === 'function' ? y : () => y, v = poly.map(q => new Vector2(q[0], q[1]));
    for (const t of ShapeUtils.triangulateShape(v, [])) this.tri(...t.map(i => [poly[i][0], h(poly[i][0], poly[i][1]), poly[i][1]]), [0, opp, 0]);
  }
  kant(poly, y0, y1) { poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; this.flate([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [b[1] - a[1], 0, a[0] - b[0]]); }); }
  geometri(ramme) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new Float32BufferAttribute(this.n, 3));
    if (ramme) { const u = this.uv.slice(), b = ramme.x1 - ramme.x0, d = ramme.y1 - ramme.y0; for (let i = 0; i < u.length; i += 2) { u[i] = (u[i] - ramme.x0) / b; u[i + 1] = 1 - (u[i + 1] - ramme.y0) / d; } g.setAttribute('uv', new Float32BufferAttribute(u, 2)); }
    return g;
  }
}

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
  const P = (q, z) => [q[0], gulv + z, q[1]], uteS = v.slag === 'ytter' ? B.ytter : B.indre;
  for (let i = 1; i < kutt.length; i++) {
    const s0 = kutt[i - 1], s1 = kutt[i]; if (s1 - s0 < 1e-4) continue;
    const m = (s0 + s1) / 2, i0 = inn(s0), i1 = inn(s1), u0 = ut(s0), u1 = ut(s1), t0 = hoy(i0), t1 = hoy(i1), v0 = hoy(u0), v1 = hoy(u1), lav = Math.min(t0, t1, v0, v1);
    if (t0 + t1 < 0.02) continue;
    const hull = v.apn.filter(o => o.s0 <= m && o.s1 >= m && o.bunn < lav - 0.05).sort((a, b) => a.bunn - b.bunn);
    let z = 0;
    const del = (a, b0, b1, c0 = b0, c1 = b1) => { if (Math.max(b0, b1, c0, c1) - a < 1e-4) return; B.indre.flate(P(i0, a), P(i1, a), P(i1, b1), P(i0, b0), [-nx, 0, -ny]); uteS.flate(P(u0, a), P(u1, a), P(u1, c1), P(u0, c0), [nx, 0, ny]); };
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
  if (v.slag !== 'inner') for (const s of [0, v.L]) for (const n of [1, -1]) B.indre.flate(P(inn(s), 0), P(ut(s), 0), P(ut(s), topp(s) - 0.004), P(inn(s), topp(s) - 0.004), [v.dx * n, 0, v.dy * n]);
  if (v.slag === 'inner') { B.indre.flate(P(inn(0), 0), P(ut(0), 0), P(ut(0), topp(0)), P(inn(0), topp(0)), [-v.dx, 0, -v.dy]); B.indre.flate(P(inn(v.L), 0), P(ut(v.L), 0), P(ut(v.L), topp(v.L)), P(inn(v.L), topp(v.L)), [v.dx, 0, v.dy]); }
}
/* Karm, glass og dørblad i en åpning. */
function fyll(B, v, o, gulv, ot) {
  if (o.type === 'åpning') return;
  const nx = v.dy, ny = -v.dx, midt = v.slag === 'ytter' ? v.t * 0.62 : v.t / 2, w = o.s1 - o.s0;
  const pkt = (s, n, z) => [v.a[0] + v.dx * s + nx * n, gulv + z, v.a[1] + v.dy * s + ny * n];
  const boks = (S, s0, s1, z0, z1, dybde) => {
    const n0 = midt - dybde / 2, n1 = midt + dybde / 2, q = (s, n, z) => pkt(s, n, z);
    S.flate(q(s0, n1, z0), q(s1, n1, z0), q(s1, n1, z1), q(s0, n1, z1), [nx, 0, ny]); S.flate(q(s0, n0, z0), q(s1, n0, z0), q(s1, n0, z1), q(s0, n0, z1), [-nx, 0, -ny]);
    S.flate(q(s0, n0, z0), q(s0, n1, z0), q(s0, n1, z1), q(s0, n0, z1), [-v.dx, 0, -v.dy]); S.flate(q(s1, n0, z0), q(s1, n1, z0), q(s1, n1, z1), q(s1, n0, z1), [v.dx, 0, v.dy]);
    S.flate(q(s0, n0, z1), q(s1, n0, z1), q(s1, n1, z1), q(s0, n1, z1), [0, 1, 0]); S.flate(q(s0, n0, z0), q(s1, n0, z0), q(s1, n1, z0), q(s0, n1, z0), [0, -1, 0]);
  };
  const k = Math.min(0.06, w / 6), glassdor = o.type === 'dør' && w > 1.35, dyp = Math.min(0.09, v.t * 0.9);
  boks(B.ramme, o.s0, o.s0 + k, o.bunn, ot, dyp); boks(B.ramme, o.s1 - k, o.s1, o.bunn, ot, dyp); boks(B.ramme, o.s0 + k, o.s1 - k, ot - k, ot, dyp);
  if (o.type === 'dør' && !glassdor) { boks(B.dor, o.s0 + k, o.s1 - k, o.bunn + 0.01, ot - k, 0.045); return; }
  boks(B.ramme, o.s0 + k, o.s1 - k, o.bunn, o.bunn + k, dyp);
  const felt = Math.max(1, Math.round(w / 1.05));
  for (let i = 1; i < felt; i++) { const s = o.s0 + w * i / felt; boks(B.ramme, s - k / 2, s + k / 2, o.bunn + k, ot - k, dyp * 0.8); }
  B.glass.flate(pkt(o.s0 + k, midt, o.bunn + k), pkt(o.s1 - k, midt, o.bunn + k), pkt(o.s1 - k, midt, ot - k), pkt(o.s0 + k, midt, ot - k), [nx, 0, ny]);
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
    const x = new Mesh(ta(S.geometri(ramme)), m); x.castShadow = skygge; x.receiveShadow = mottar; x.userData.navn = navn; gruppe.add(x); return x;
  };
  const med = hus.etasjer.filter(e => e.omriss.length), bakke = (med.length ? hus.etasjer[0].gulv : 0) - 0.14, romflater = new Map(), etasjer = [];

  hus.etasjer.forEach((e, i) => {
    const g = new Group(); rot.add(g);
    const ut = { navn: e.navn, gruppe: g, data: e, ytter: null, lokk: null, mats: [] }; etasjer.push(ut);
    if (!e.omriss.length) return;
    const B = { ytter: new Samler(), indre: new Samler(), snitt: new Samler(), ramme: new Samler(), dor: new Samler(), glass: new Samler(), plate: new Samler(), dekke: new Samler() };
    const under = hus.etasjer[i - 1], loft = hus.tak && hus.tak.over === e && hus.tak.loft ? hus.tak : null;
    for (const v of e.vegger) vegg(B, v, e.gulv, loft);
    for (const m of e.massiv) { B.indre.kant(m, e.gulv, e.gulv + e.H); B.snitt.felt(m, e.gulv + e.H); }
    /* dekket mellom etasjene følger med den øverste */
    const bunn = under ? Math.min(under.gulv + under.H, e.gulv - 0.08) : bakke;
    /* Dekket stikker så vidt ut, som et belte rundt huset. Da synes skjøten mot veggene ikke. */
    const belte = (p, y0, y1) => { const u = utvid(p, 0.025); B.dekke.kant(u, y0, y1); if (under) B.dekke.felt(u, y1 - 0.004); };
    for (const o of e.omriss) { B.plate.felt(o.ytre, e.gulv); belte(o.ytre, under && under.omriss.length ? bunn : Math.max(bunn, e.gulv - 0.3), e.gulv); if (under) B.dekke.felt(o.ytre, under.omriss.length ? bunn : e.gulv - 0.3, -1); }
    if (under) for (const o of under.omriss) { B.plate.felt(o.ytre, e.gulv - 0.012); belte(o.ytre, bunn, e.gulv - 0.012); B.dekke.felt(o.ytre, bunn, -1); }

    const flater = [...e.omriss, ...(under ? under.omriss : [])].flatMap(o => o.ytre), r = { x0: Math.min(...flater.map(q => q[0])), y0: Math.min(...flater.map(q => q[1])), x1: Math.max(...flater.map(q => q[0])), y1: Math.max(...flater.map(q => q[1])) };
    const ao = ta(skyggebilde(r, t => { for (const v of e.vegger) { const f = [v.a, v.b, v.yb, v.ya]; t.uskarp(f, 1.1, 0.34); t.uskarp(f, 0.3, 0.22); } }, mobil ? 640 : 1024));
    const M = { ytter: matr(F.ytter), indre: matr(F.indre), snitt: matr(F.snitt), ramme: matr(F.ramme), dor: matr(F.dor), plate: matr(F.plate, { map: ao }), dekke: matr(F.dekke), glass: matr(F.glass, { transparent: true, opacity: 0.42, side: DoubleSide, depthWrite: false }) };
    ut.ytter = legg(g, B.ytter, M.ytter, { navn: 'vegg' }); legg(g, B.indre, M.indre, { navn: 'vegg' }); legg(g, B.snitt, M.snitt, { mottar: false }); legg(g, B.ramme, M.ramme); legg(g, B.dor, M.dor);
    legg(g, B.plate, M.plate, { ramme: r }); legg(g, B.dekke, M.dekke, { navn: 'vegg' }); ut.glass = legg(g, B.glass, M.glass, { skygge: false, mottar: false });
    ut.mats = Object.values(M);
    for (const rom of e.rom) {
      const S = new Samler(); S.felt(rom.form, e.gulv + 0.006);
      const m = matr(rom.del === 'Utleiedel' ? F.gulvUtleie : F.gulv, { map: ao }); ut.mats.push(m);
      romflater.set(rom.id, { mesh: legg(g, S, m, { ramme: r, skygge: false }), farge: m.color.clone(), rom, y: e.gulv });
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
    const flate = new Samler(), kant = new Samler(), gavl = new Samler();
    for (const o of T.flater) {
      const ytre = utvid(o.ytre, T.utstikk);
      for (const p of T.plan) {
        let f = ytre;
        for (const q of T.plan) if (q !== p) f = klipp(f, x => (q.c + q.gx * x[0] + q.gy * x[1]) - (p.c + p.gx * x[0] + p.gy * x[1]));
        if (f.length < 3 || Math.abs(areal(f)) < 0.01) continue;
        const y = (x, z) => p.c + p.gx * x + p.gy * z;
        flate.felt(f, (x, z) => y(x, z) + T.tykk); kant.felt(f, y, -1);
      }
      ytre.forEach((a, i) => { const b = ytre[(i + 1) % ytre.length]; strimmel(a, b, knekk(T, a, b), (p, q) => { const y0 = takHoyde(T, ...p), y1 = takHoyde(T, ...q); kant.flate([p[0], y0, p[1]], [q[0], y1, q[1]], [q[0], y1 + T.tykk, q[1]], [p[0], y0 + T.tykk, p[1]], [b[1] - a[1], 0, a[0] - b[0]]); }); });
      const fot = T.loft ? Math.min(T.raft, T.over.gulv) : T.raft;
      o.indre.forEach((a, i) => {
        const n = o.indre.length, b = o.indre[(i + 1) % n], ya = o.ytre[i], yb = o.ytre[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        if (T.loft && T.over.vegger.some(v => v.slag === 'ytter' && Math.abs((mx - v.a[0]) * v.dy - (my - v.a[1]) * v.dx) < 0.1 && (mx - v.a[0]) * v.dx + (my - v.a[1]) * v.dy > 0 && (mx - v.a[0]) * v.dx + (my - v.a[1]) * v.dy < v.L)) return;
        /* så vidt utenpå og nedover veggen, så skjøten ikke synes */
        const ny = [b[1] - a[1], 0, a[0] - b[0]], L = Math.hypot(ny[0], ny[2]) || 1, ox = ny[0] / L * 0.018, oz = ny[2] / L * 0.018, ned = T.loft ? fot : fot - 0.04;
        strimmel(ya, yb, knekk(T, ya, yb, fot), (p, q) => { const y0 = Math.max(fot, takHoyde(T, ...p)), y1 = Math.max(fot, takHoyde(T, ...q)); if (Math.max(y0, y1) - fot < 0.01) return; gavl.flate([p[0] + ox, ned, p[1] + oz], [q[0] + ox, ned, q[1] + oz], [q[0] + ox, y1, q[1] + oz], [p[0] + ox, y0, p[1] + oz], ny); });
      });
    }
    const M = [matr(F.tak), matr(F.takkant), matr(F.ytter)];
    legg(g, flate, M[0], { navn: 'tak' }); legg(g, kant, M[1], { navn: 'tak' }); legg(g, gavl, M[2], { navn: 'tak' });
    tak = { gruppe: g, mats: M, data: T };
  }

  /* terrasser og annet ute */
  if (hus.ute.length) {
    const g = new Group(); rot.add(g); const kant = new Samler(), y = bakke + 0.1;
    for (const r of hus.ute) {
      const S = new Samler(); S.felt(r.form, y); kant.kant(r.form, bakke, y);
      const m = matr(F.ute); romflater.set(r.id, { mesh: legg(g, S, m), farge: m.color.clone(), rom: r, y });
    }
    legg(g, kant, matr(F.uteKant));
  }
  return { rot, etasjer, tak, romflater, bakke, rydd };
}
function klipp(poly, f) {
  const ut = [];
  poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b); if (fa >= -1e-9) ut.push(a); if ((fa > 1e-9 && fb < -1e-9) || (fa < -1e-9 && fb > 1e-9)) { const t = fa / (fa - fb); ut.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
  return ut;
}
function strimmel(a, b, kutt, f) { const p = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], l = [0, ...kutt, 1]; for (let i = 1; i < l.length; i++) f(p(l[i - 1]), p(l[i])); }

/* Tomta: en plate modellen står på, med rutenett på én meter, og husets avtrykk som en myk skygge. */
export function byggTomt(hus, bakke, F, { forside, nord, mobil }) {
  const rydd = [], ta = x => { rydd.push(x); return x; }, g = new Group();
  const r = hus.ramme || { x0: 0, y0: 0, x1: 11, y1: 8 }, b = Math.max(r.x1 - r.x0 + 6, 12), d = Math.max(r.y1 - r.y0 + 6.4, 11), cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2 + 0.2;
  const R = { x0: cx - b / 2, x1: cx + b / 2, y0: cy - d / 2, y1: cy + d / 2 }, c = 0.5, poly = [];
  for (const [x, y, a] of [[R.x1 - c, R.y0 + c, -90], [R.x1 - c, R.y1 - c, 0], [R.x0 + c, R.y1 - c, 90], [R.x0 + c, R.y0 + c, 180]]) for (let i = 0; i <= 6; i++) { const v = (a + i * 15) * Math.PI / 180; poly.push([x + Math.cos(v) * c, y + Math.sin(v) * c]); }
  const bilde = ta(skyggebilde(R, ({ g: t, X, Y, k, uskarp }) => {
    t.fillStyle = F.tomtBilde; t.fillRect(0, 0, 1e4, 1e4);
    t.strokeStyle = F.rute; t.lineWidth = Math.max(1, k * 0.014); t.beginPath();
    for (let x = Math.ceil(R.x0); x < R.x1; x++) { t.moveTo(X(x), 0); t.lineTo(X(x), 1e4); } for (let y = Math.ceil(R.y0); y < R.y1; y++) { t.moveTo(0, Y(y)); t.lineTo(1e4, Y(y)); } t.stroke();
    const lav = hus.etasjer.find(e => e.omriss.length);
    if (lav) for (const o of lav.omriss) { uskarp(o.ytre, 2.4, 0.4); uskarp(o.ytre, 0.6, 0.35); }
    t.fillStyle = F.skrift; t.textAlign = 'center'; t.textBaseline = 'alphabetic';
    if (forside) { t.font = `600 ${0.42 * k}px "Barlow Semi Condensed","Arial Narrow",system-ui,sans-serif`; if ('letterSpacing' in t) t.letterSpacing = `${0.12 * k}px`; t.fillText('FORSIDE', X(cx), Y(R.y1 - 0.55)); }
    if (nord != null) {
      /* nord: retningen på arket, i grader med klokka fra rett opp */
      t.save(); t.translate(X(R.x1 - 1.35), Y(R.y0 + 1.35)); t.rotate(nord * Math.PI / 180);
      t.strokeStyle = F.skrift; t.lineWidth = 0.04 * k; t.beginPath(); t.arc(0, 0, 0.62 * k, 0, 7); t.stroke();
      t.beginPath(); t.moveTo(0, -0.5 * k); t.lineTo(0.2 * k, 0.3 * k); t.lineTo(0, 0.16 * k); t.lineTo(-0.2 * k, 0.3 * k); t.closePath(); t.fill();
      t.font = `700 ${0.4 * k}px "Barlow Semi Condensed","Arial Narrow",system-ui,sans-serif`; t.fillText('N', 0, -0.74 * k); t.restore();
    }
  }, mobil ? 1024 : 2048));
  const topp = new Samler(), kant = new Samler(); topp.felt(poly, bakke); kant.kant(poly, bakke - 0.32, bakke);
  const mt = new Mesh(ta(topp.geometri(R)), ta(new MeshLambertMaterial({ map: bilde }))), mk = new Mesh(ta(kant.geometri()), ta(new MeshLambertMaterial({ color: F.tomtKant })));
  mt.receiveShadow = true; g.add(mt, mk);
  /* skygge på bordet under plata */
  const Q = { x0: R.x0 - 4, x1: R.x1 + 4, y0: R.y0 - 4, y1: R.y1 + 4 }, bord = new Samler(); bord.felt([[Q.x0, Q.y0], [Q.x1, Q.y0], [Q.x1, Q.y1], [Q.x0, Q.y1]], bakke - 0.33);
  const a = document.createElement('canvas'), n = 256; a.width = a.height = n; const t = a.getContext('2d');
  t.shadowColor = `rgba(0,0,0,${F.bordskygge})`; t.shadowBlur = 26; t.shadowOffsetX = 9999; const qx = x => (x - Q.x0) / (Q.x1 - Q.x0) * n, qy = y => (y - Q.y0) / (Q.y1 - Q.y0) * n; t.fillRect(qx(R.x0) - 9999, qy(R.y0) + 4, qx(R.x1) - qx(R.x0), qy(R.y1) - qy(R.y0));
  g.add(new Mesh(ta(bord.geometri(Q)), ta(new MeshBasicMaterial({ map: ta(new CanvasTexture(a)), transparent: true, depthWrite: false }))));
  /* stikker i hjørnene med snor når tomta er tom */
  if (!hus.ramme) {
    const s = new Samler(), snor = new Samler(), hj = [[R.x0 + 1.4, R.y0 + 1.4], [R.x1 - 1.4, R.y0 + 1.4], [R.x1 - 1.4, R.y1 - 1.4], [R.x0 + 1.4, R.y1 - 1.4]], w = 0.05;
    for (const [x, y] of hj) { const f = [[x - w, y - w], [x + w, y - w], [x + w, y + w], [x - w, y + w]]; s.kant(f, bakke, bakke + 0.75); s.felt(f, bakke + 0.75); }
    hj.forEach((p, i) => { const q = hj[(i + 1) % 4], v = 0.012, dx = Math.sign(q[1] - p[1]) * v, dy = Math.sign(q[0] - p[0]) * v, f = [[p[0] - dx, p[1] - dy], [q[0] - dx, q[1] - dy], [q[0] + dx, q[1] + dy], [p[0] + dx, p[1] + dy]]; if (areal(f) < 0) f.reverse(); snor.kant(f, bakke + 0.6, bakke + 0.625); snor.felt(f, bakke + 0.625); });
    const m1 = new Mesh(ta(s.geometri()), ta(new MeshLambertMaterial({ color: F.stikke }))), m2 = new Mesh(ta(snor.geometri()), ta(new MeshLambertMaterial({ color: F.snor }))); m1.castShadow = true; m2.castShadow = true; g.add(m1, m2);
  }
  return { gruppe: g, ramme: R, rydd };
}
