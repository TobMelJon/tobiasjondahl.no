/* Stikkontakter, brytere og taklys slik de ser ut på veggen, i riktig størrelse. Bare for det som er lagt inn i dataene
   og har et sted. Tegnes i ett kall, og bare når vi går inne. */
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial } from './vendor/three.js';
import { naermest } from './modell.js';

const HVIT = '#f7f6f2', KANT = '#dcd9d1', MORK = '#4a4d50', LYS = '#fff3d6';
/* punkter: [{ type, x, y, z, rom, tent }] i husets egne mål. tegnet sier hvor på veggen hvert av dem havnet. */
export function lagStikk(punkter) {
  const p = [], n = [], c = [], tegnet = new Map();
  const flate = (O, U, V, N, u0, u1, v0, v1, d, f) => { const q = (u, v) => [0, 1, 2].map(i => O[i] + U[i] * u + V[i] * v + N[i] * d), a = q(u0, v0), b = q(u1, v0), e = q(u1, v1), g = q(u0, v1); for (const x of [a, b, e, a, e, g]) { p.push(...x); n.push(...N); c.push(f.r, f.g, f.b); } };
  const skive = (O, U, V, N, cu, cv, r, d, f, k = 14) => { for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2, b = (i + 1) / k * Math.PI * 2; for (const [u, v] of [[cu, cv], [cu + Math.cos(a) * r, cv + Math.sin(a) * r], [cu + Math.cos(b) * r, cv + Math.sin(b) * r]]) { p.push(...[0, 1, 2].map(j => O[j] + U[j] * u + V[j] * v + N[j] * d)); n.push(...N); c.push(f.r, f.g, f.b); } } };
  const F = Object.fromEntries(Object.entries({ HVIT, KANT, MORK, LYS }).map(([k, v]) => [k, new Color(v)]));
  for (const m of punkter) {
    if (m.type === 'Lys') {
      /* i taket når det står der, ellers på veggen */
      if (m.over < m.rom.h - 0.4) continue; const O = [m.x, m.y + 0.02, m.z], N = [0, -1, 0], U = [1, 0, 0], V = [0, 0, 1];
      skive(O, U, V, N, 0, 0, 0.19, 0.05, F.KANT, 28); skive(O, U, V, N, 0, 0, 0.165, 0.055, m.tent ? F.LYS : F.HVIT, 28); tegnet.set(m.id, [m.x, m.z]); continue;
    }
    if (!['Stikkontakt', 'Bryter'].includes(m.type) || !m.rom.form) continue;
    /* på planen kan de stå litt ut fra veggen. Er det lenger, vet vi ikke hvilken vegg det er */
    const w = naermest(m.rom.form, m.x, m.z); if (w.d > 0.75) continue; const N = [-w.nx, 0, -w.ny], O = [w.x, m.y, w.y], U = [N[2], 0, -N[0]], V = [0, 1, 0];
    /* rammen med dybde, så den kaster et lite lys- og skyggespill på siden */
    const R = 0.043, D = 0.011; flate(O, U, V, N, -R, R, -R, R, D, F.HVIT);
    for (const [A, s] of [[U, 1], [U, -1], [V, 1], [V, -1]]) { const B = A === U ? V : U, S = A.map(q => q * s), P = O.map((q, i) => q + S[i] * R); flate(P, N, B, S, 0, D, -R, R, 0, F.KANT); }
    if (m.type === 'Stikkontakt') { skive(O, U, V, N, 0, 0, 0.0225, D + 0.001, F.KANT, 20); skive(O, U, V, N, 0, 0, 0.0195, D + 0.0015, F.HVIT, 20); for (const s of [-1, 1]) skive(O, U, V, N, s * 0.0095, 0, 0.0032, D + 0.002, F.MORK, 10); }
    else { flate(O, U, V, N, -0.0295, 0.0295, -0.0295, 0.0295, D + 0.001, F.KANT); flate(O, U, V, N, -0.028, 0.028, -0.028, 0.028, D + 0.003, F.HVIT); flate(O, U, V, N, -0.028, 0.028, -0.0008, 0.0008, D + 0.0035, F.KANT); }
    tegnet.set(m.id, [w.x + N[0] * 0.02, w.y + N[2] * 0.02]);
  }
  if (!p.length) return null; const g = new BufferGeometry(); for (const [k, l] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(k, new Float32BufferAttribute(l, 3));
  const mat = new MeshLambertMaterial({ vertexColors: true, side: 2 }), mesh = new Mesh(g, mat); mesh.raycast = () => {}; mesh.receiveShadow = true; return { mesh, tegnet, rydd: [g, mat] };
}
