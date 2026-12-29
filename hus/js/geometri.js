/* Rommenes form på arket. x går mot høyre, y nedover mot forsiden, alt i meter (se DATAMODELL.md). Rene funksjoner. */
(() => {
'use strict';
const cm = v => Math.round(v * 100) / 100;
const harPlan = r => !!r.plan && ['x', 'y', 'b', 'd'].every(k => typeof r.plan[k] === 'number');
const harPos = p => !!p.pos && typeof p.pos.x === 'number' && typeof p.pos.y === 'number';
const hjorner = q => (Array.isArray(q.hjorner) && q.hjorner.length > 2 ? q.hjorner : [[q.x, q.y], [q.x + q.b, q.y], [q.x + q.b, q.y + q.d], [q.x, q.y + q.d]]);
const areal = q => { const p = hjorner(q); return Math.abs(p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * y; }, 0)) / 2; };
function inni(q, x, y) { const p = hjorner(q); let ut = false; p.forEach(([a, b], i) => { const [c, d] = p[(i + 1) % p.length]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) ut = !ut; }); return ut; }
/* Veggene i et rom med retningen de vender ut: (0, 1) er mot forsiden. */
function vegger(q) {
  const p = hjorner(q);
  return p.map(([x1, y1], i) => {
    const [x2, y2] = p[(i + 1) % p.length], l = Math.hypot(x2 - x1, y2 - y1) || 1;
    let nx = (y2 - y1) / l, ny = -(x2 - x1) / l;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    if (inni(q, mx + nx * 0.02, my + ny * 0.02)) { nx = -nx; ny = -ny; }
    /* fra venstre mot høyre, eller ovenfra og ned */
    const snu = Math.abs(x2 - x1) > 1e-6 ? x2 < x1 : y2 < y1;
    return { x1: snu ? x2 : x1, y1: snu ? y2 : y1, x2: snu ? x1 : x2, y2: snu ? y1 : y2, l, mx, my, nx, ny };
  });
}
const sideNavn = v => (Math.abs(v.ny) >= Math.abs(v.nx) ? (v.ny > 0 ? 'veggen mot forsiden' : 'veggen mot baksiden') : v.nx < 0 ? 'venstre vegg' : 'høyre vegg');
/* Samme rom på nytt sted eller med ny størrelse. Hjørnene følger med, og takhøyden beholdes. */
function medMal(gml, ny) {
  const ut = { ...gml, ...ny };
  if (gml && Array.isArray(gml.hjorner)) ut.hjorner = gml.hjorner.map(([x, y]) => [cm(ny.x + (x - gml.x) / gml.b * ny.b), cm(ny.y + (y - gml.y) / gml.d * ny.d)]);
  return ut;
}
/* Rommets mål er innvendig, men åpninger ligger midt i veggen, altså en halv veggtykkelse utenfor. */
function paaVegg(a, v) {
  const m = (window.SV.S.meta || {}).bygg || {}, tykk = Math.max(m.yttervegg || 0, m.innervegg || 0) || 0.25, ut = Math.max(0.06, tykk / 2 + 0.04);
  return [[a.x1, a.y1], [a.x2, a.y2]].every(([x, y]) => {
    const u = (x - v.x1) * v.nx + (y - v.y1) * v.ny, langs = ((x - v.x1) * (v.x2 - v.x1) + (y - v.y1) * (v.y2 - v.y1)) / v.l;
    return u > -0.06 && u < ut && langs > -0.06 && langs < v.l + 0.06;
  });
}
/* Vegger som vender mot hverandre i to rom i samme etasje, med en vegg imellom eller ingenting */
function naboer(rom) {
  const ut = [];
  for (let i = 0; i < rom.length; i++) for (let j = i + 1; j < rom.length; j++) {
    if (rom[i].etasje !== rom[j].etasje) continue;
    vegger(rom[i].plan).forEach((v, vi) => vegger(rom[j].plan).forEach((w, wi) => { const a = avstand(v, w); if (a != null && a > -0.3) ut.push({ i, j, vi, wi }); }));
  }
  return ut;
}
/* Avstanden fra v til w når de vender mot hverandre og går langs hverandre i minst 30 cm. Ellers null. */
function avstand(v, w) {
  if (v.nx * w.nx + v.ny * w.ny > -0.99) return null;
  const t = q => [[q.x1, q.y1], [q.x2, q.y2]].map(([x, y]) => x * -v.ny + y * v.nx).sort((a, b) => a - b), a = t(v), b = t(w), m = (w.mx - v.mx) * v.nx + (w.my - v.my) * v.ny;
  return Math.min(a[1], b[1]) - Math.max(a[0], b[0]) >= 0.3 && m < 0.5 ? m : null;
}
const mellom = (a, b, n) => { const v = vegger(a)[n.vi], w = vegger(b)[n.wi]; return (w.mx - v.mx) * v.nx + (w.my - v.my) * v.ny; };
/* Ytterkanten av etasjen. Er ett eneste hjørne ugyldig, regnes den som ikke lagt inn, så kartet tegnes likevel. */
function omrisset(etasje) {
  const o = (((window.SV.S.meta || {}).bygg || {}).omriss || {})[etasje];
  return Array.isArray(o) && o.length > 2 && o.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) ? o : null;
}
/* Er rommene i etasjen tegnet med innvendige mål? Da er det luft til veggene mellom dem, eller til omrisset. */
function innvendig(etasje) {
  const S = window.SV.S, rom = Object.values(S.rom || {}).filter(r => r.etasje === etasje && harPlan(r));
  if (naboer(rom).some(n => mellom(rom[n.i].plan, rom[n.j].plan, n) > 0.03)) return true;
  const om = omrisset(etasje); if (!om || !rom.length) return false;
  /* minst to sider der rommene ligger en veggtykkelse innenfor omrisset */
  const p = rom.flatMap(r => hjorner(r.plan)), inn = [0, 1].flatMap(i => [Math.min(...p.map(q => q[i])) - Math.min(...om.map(q => q[i])), Math.max(...om.map(q => q[i])) - Math.max(...p.map(q => q[i]))]);
  return inn.filter(m => m > 0.05 && m < 0.6).length >= 2;
}
/* Hvor langt utenfor rommets innside midten av veggen ligger */
function halvVegg(v, etasje) {
  const S = window.SV.S, l = Object.values(S.rom || {}).filter(r => r.etasje === etasje && harPlan(r)).flatMap(r => vegger(r.plan)).map(w => avstand(v, w)).filter(m => m != null && m > -0.01);
  if (l.length) return Math.max(0, Math.min(...l)) / 2;
  return innvendig(etasje) ? (((S.meta || {}).bygg || {}).yttervegg || 0.2) / 2 : 0;
}
/* Flytter én vegg i et rom m meter i retningen den vender (ut er pluss), og alt som henger sammen med den:
   veggen på den andre siden i naborommene, dørene og vinduene i den, og punktene som sitter på den. Andre punkter står stille.
   Rommet på den andre siden kan strekke seg videre langs flere rom. Da følger hele vegglinjen med, slik en vegg er i et hus.
   Gir { m, rom, apninger, punkter, nett } med radene slik de blir. m kan bli mindre enn du ba om, så ingen rom blir borte. */
/* Ytterkanten av huset følger med når en yttervegg flyttes. Flyttes bare en del av veggen, får kanten et hopp der. */
function flyttOmriss(om, vegg, dx, dy, ytter, inner) {
  const n = om.length, q = { hjorner: om }, kanter = vegger(q), skift = new Set(), deler = new Map();
  kanter.forEach((e, i) => {
    const ux = (e.x2 - e.x1) / e.l, uy = (e.y2 - e.y1) / e.l, l = [];
    for (const w of vegg) {
      const ut = (e.mx - w.mx) * w.nx + (e.my - w.my) * w.ny; if (e.nx * w.nx + e.ny * w.ny < 0.99 || ut < -0.05 || ut > 0.6) continue;
      const s = [[w.x1, w.y1], [w.x2, w.y2]].map(([x, y]) => (x - e.x1) * ux + (y - e.y1) * uy).sort((a, b) => a - b); if (Math.min(e.l, s[1]) - Math.max(0, s[0]) > 0.3) l.push(s);
    }
    if (!l.length) return;
    const utover = dx * e.nx + dy * e.ny > 0, k = utover ? ytter : inner - ytter, s0 = Math.min(...l.map(s => s[0])), s1 = Math.max(...l.map(s => s[1])), a = s0 < 0.6 ? 0 : s0 - k, b = e.l - s1 < 0.6 ? e.l : s1 + k, pkt = s => [e.x1 + ux * s, e.y1 + uy * s], med = ([x, y]) => [x + dx, y + dy];
    if (a === 0) skift.add(i); if (b === e.l) skift.add((i + 1) % n);
    deler.set(i, [...(a ? [pkt(a), med(pkt(a))] : []), ...(b < e.l ? [med(pkt(b)), pkt(b)] : [])]);
  });
  if (!deler.size) return null;
  let ut = om.flatMap((p, i) => [skift.has(i) ? [p[0] + dx, p[1] + dy] : [p[0], p[1]], ...(deler.get(i) || [])]).map(p => p.map(cm));
  /* punkter som ligger oppå hverandre eller midt på en rett kant, fjernes */
  for (let igjen = true; igjen && ut.length > 3;) { igjen = false; for (let i = 0; i < ut.length; i++) { const a = ut[(i + ut.length - 1) % ut.length], b = ut[i], c = ut[(i + 1) % ut.length]; if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 0.005) { ut = ut.filter((_, j) => j !== i); igjen = true; break; } } }
  return ut;
}
function flyttVegg(romId, i, m, hakk) {
  const S = window.SV.S, etasje = S.rom[romId].etasje, alle = Object.entries(S.rom).filter(([, r]) => r.etasje === etasje && harPlan(r)).map(([id, r]) => ({ id, p: r.plan, pk: hjorner(r.plan).map(q => [...q]), v: vegger(r.plan) }));
  const v0 = alle.find(q => q.id === romId).v[i], n = [v0.nx, v0.ny], tatt = [[romId, i]], nok = (id, j) => `${id}#${j}`, sett = new Set([nok(romId, i)]);
  for (let k = 0; k < tatt.length; k++) {
    const [id, j] = tatt[k], v = alle.find(q => q.id === id).v[j];
    for (const q of alle) q.v.forEach((w, wj) => { if (q.id === id || sett.has(nok(q.id, wj))) return; const a = avstand(v, w); if (a != null && a > -0.05 && a < 0.45) { sett.add(nok(q.id, wj)); tatt.push([q.id, wj]); } });
  }
  /* minst 40 cm igjen av hvert rom */
  let lo = -40, hi = 40;
  for (const [id, j] of tatt) {
    const q = alle.find(x => x.id === id), w = q.v[j], c = w.mx * w.nx + w.my * w.ny, bak = q.pk.map(([x, y]) => c - (x * w.nx + y * w.ny)).filter(d => d > 0.05), plass = Math.max(0, (bak.length ? Math.min(...bak) : 0.4) - 0.4);
    if (w.nx * n[0] + w.ny * n[1] > 0) lo = Math.max(lo, -plass); else hi = Math.min(hi, plass);
  }
  m = Math.max(lo, Math.min(hi, m));
  /* Dører og vinduer i veggene på tvers. De skal ikke bli stående på hver sin side av veggen som flyttes:
     veggen stopper litt ved kanten når den dras (hakk), og går den videre, skyves åpningen foran den og kortes når det ikke er mer vegg. */
  const langs = (x, y) => x * n[0] + y * n[1], tvers = (x, y) => -x * n[1] + y * n[0], paaTvers = [], MINST = 0.3;
  for (const [id, a] of Object.entries(S.apninger || {})) {
    if (a.etasje !== etasje || ![a.x1, a.y1, a.x2, a.y2].every(Number.isFinite)) continue;
    const l = Math.hypot(a.x2 - a.x1, a.y2 - a.y1); if (l < 0.05 || Math.abs(langs(a.x2 - a.x1, a.y2 - a.y1)) < 0.98 * l) continue;
    const s0 = Math.min(langs(a.x1, a.y1), langs(a.x2, a.y2)), s1 = Math.max(langs(a.x1, a.y1), langs(a.x2, a.y2)), t0 = tvers(a.x1, a.y1);
    for (const [rid, j] of tatt) {
      const q = alle.find(x => x.id === rid), w = q.v[j]; if (![[w.x1, w.y1], [w.x2, w.y2]].some(k => Math.abs(tvers(...k) - t0) < 0.35)) continue;
      const c = langs(w.mx, w.my), f = s0 >= c - 0.03 ? 1 : s1 <= c + 0.03 ? -1 : 0, side = q.v.find((v, k) => k !== j && paaVegg(a, v)); if (!f || !side) continue;
      const e = [langs(side.x1, side.y1), langs(side.x2, side.y2)], ende = f > 0 ? Math.max(...e) : Math.min(...e); paaTvers.push({ id, a, s0, s1, c, f, ende }); break;
    }
  }
  for (const o of paaTvers) { const til = o.f * (o.ende - o.c) - MINST; if (o.f > 0) m = Math.min(m, Math.max(0, til)); else m = Math.max(m, -Math.max(0, til)); }
  if (hakk) for (const o of paaTvers) { const kant = o.f > 0 ? o.s0 - o.c : o.s1 - o.c, over = (m - kant) * o.f; if (over > 0 && over < hakk) m = kant; }
  m = cm(m);
  const ut = { m, rom: {}, apninger: {}, punkter: {}, nett: {} }, dx = n[0] * m, dy = n[1] * m, flyttet = tatt.map(([id, j]) => alle.find(q => q.id === id).v[j]);
  for (const q of alle) {
    const js = tatt.filter(t => t[0] === q.id).map(t => t[1]); if (!js.length) continue;
    const hj = new Set(js.flatMap(j => [j, (j + 1) % q.pk.length])), pk = q.pk.map(([x, y], k) => (hj.has(k) ? [cm(x + dx), cm(y + dy)] : [x, y])), xs = pk.map(k => k[0]), ys = pk.map(k => k[1]), x = Math.min(...xs), y = Math.min(...ys);
    const p = { ...q.p, x: cm(x), y: cm(y), b: cm(Math.max(...xs) - x), d: cm(Math.max(...ys) - y), malt: false }; if (Array.isArray(q.p.hjorner)) p.hjorner = pk;
    ut.rom[q.id] = { ...S.rom[q.id], plan: p };
    /* møblene noen har flyttet, blir stående der de står i huset */
    const andel = (v, a, l0, b, l) => Math.round(Math.max(0, Math.min(1, (a + v * l0 - b) / l)) * 1e4) / 1e4, egne = S.rom[q.id].mobler;
    if (Array.isArray(egne)) ut.rom[q.id].mobler = egne.map(o => (o && typeof o.x === 'number' && typeof o.y === 'number' ? { ...o, x: andel(o.x, q.p.x, q.p.b, p.x, p.b), y: andel(o.y, q.p.y, q.p.d, p.y, p.d) } : o));
    /* stedene det er målt, blir liggende der de er i huset */
    for (const [id, t] of Object.entries(S.nettmal || {})) if (t.romId === q.id && harPos(t)) (ut.nettmal = ut.nettmal || {})[id] = { ...t, pos: { ...t.pos, x: andel(t.pos.x, q.p.x, q.p.b, p.x, p.b), y: andel(t.pos.y, q.p.y, q.p.d, p.y, p.d) } };
    for (const c of ['punkter', 'nett']) for (const [id, t] of Object.entries(S[c] || {})) if (t.romId === q.id && harPos(t)) {
      let X = q.p.x + t.pos.x * q.p.b, Y = q.p.y + t.pos.y * q.p.d;
      if (js.some(j => { const w = q.v[j], u = (X - w.x1) * w.nx + (Y - w.y1) * w.ny, l = ((X - w.x1) * (w.x2 - w.x1) + (Y - w.y1) * (w.y2 - w.y1)) / w.l; return u > -0.2 && l > -0.05 && l < w.l + 0.05; })) { X += dx; Y += dy; }
      const r3 = a => Math.round(Math.max(0, Math.min(1, a)) * 1000) / 1000; ut[c][id] = { ...t, pos: { ...t.pos, x: r3((X - p.x) / p.b), y: r3((Y - p.y) / p.d) } };
    }
  }
  for (const [id, a] of Object.entries(S.apninger || {})) if (a.etasje === etasje && flyttet.some(w => paaVegg(a, w))) ut.apninger[id] = { ...a, x1: cm(a.x1 + dx), y1: cm(a.y1 + dy), x2: cm(a.x2 + dx), y2: cm(a.y2 + dy) };
  for (const o of paaTvers) {
    const vegg = o.c + m, over = o.f > 0 ? vegg - o.s0 : o.s1 - vegg; if (over <= 0.005) continue;
    let s0 = o.s0 + o.f * over, s1 = o.s1 + o.f * over; if (o.f > 0) s1 = Math.min(s1, Math.max(o.ende, o.s1)); else s0 = Math.max(s0, Math.min(o.ende, o.s0));
    const t0 = tvers(o.a.x1, o.a.y1), t1 = tvers(o.a.x2, o.a.y2), snudd = langs(o.a.x1, o.a.y1) > langs(o.a.x2, o.a.y2), pkt = (l, t) => [cm(l * n[0] - t * n[1]), cm(l * n[1] + t * n[0])], [x1, y1] = pkt(snudd ? s1 : s0, t0), [x2, y2] = pkt(snudd ? s0 : s1, t1);
    ut.apninger[o.id] = { ...S.apninger[o.id], x1, y1, x2, y2 }; ut.fulgte = [...(ut.fulgte || []), { type: o.a.type, kortet: s1 - s0 < o.s1 - o.s0 - 0.01 }];
  }
  const bygg = (S.meta || {}).bygg || {}, om = omrisset(etasje), ny = m && om ? flyttOmriss(om, flyttet, dx, dy, bygg.yttervegg || 0.2, bygg.innervegg || 0.1) : null;
  if (ny) ut.meta = { bygg: { ...bygg, omriss: { ...bygg.omriss, [etasje]: ny } } };
  return ut;
}
window.SV.geo = { flyttVegg, flyttOmriss, avstand, cm, harPlan, harPos, hjorner, areal, inni, vegger, sideNavn, medMal, paaVegg, naboer, mellom, innvendig, halvVegg };
})();
