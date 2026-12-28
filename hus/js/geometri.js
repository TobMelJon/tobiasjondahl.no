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
window.SV.geo = { cm, harPlan, harPos, hjorner, areal, inni, vegger, sideNavn, medMal, paaVegg };
})();
