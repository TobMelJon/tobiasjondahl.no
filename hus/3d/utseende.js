/* Utseendene. Alle bruker den samme modellen fra bygg.js. Her byttes farger, lys og bakgrunn, og streker legges på kantene.
   F: farger som erstatter dem i hus3d.js. flate: én farge på alt. strek: farge på kantene. mønster: behold kledning og takstein.
   lys: sol og himmellys når laget «Sol» er av. */
import { BufferGeometry, Color, Float32BufferAttribute, LineBasicMaterial, LineSegments } from './vendor/three.js';

export const UTSEENDER = {
  naturtro: { navn: 'Naturtro' },
  papp: { navn: 'Hvit modell', flate: '#f1eee8', snitt: '#8e8a83', glass: '#dfe6e8', bakgrunn: 'radial-gradient(120% 90% at 50% 30%,#f4f2ee 0,#dedbd5 60%,#c9c5be 100%)', lys: { sol: 1.75, himmel: 2.05, farge: '#fff6ea', hFarge: '#eef2f8' },
    F: { tomtBilde: '#e6e2da', rute: 'rgba(90,84,74,.10)', skrift: 'rgba(80,74,66,.6)', tomtKant: '#d8d2c6', bordskygge: 0.42, fastTomt: true, valgtGulv: '#a9c4e8' } },
  strek: { navn: 'Strektegning', flate: '#fdfcf9', snitt: '#3b4048', glass: '#e8eef0', strek: '#2a2f36', mønster: true, glød: 0.6, bakgrunn: '#fbfaf6', lys: { sol: 0.85, himmel: 0.95, farge: '#ffffff', hFarge: '#ffffff' },
    F: { tomtBilde: '#fbfaf6', rute: 'rgba(60,70,84,.30)', skrift: 'rgba(42,47,54,.8)', tomtKant: '#e9e6de', bordskygge: 0.12, fastTomt: true, valgtGulv: '#b7cdec' } },
  blakopi: { navn: 'Blåkopi', flate: '#1d4f8f', snitt: '#dbe9fa', glass: '#7fb0e6', strek: '#e4eefb', glød: 0.62, natt: true, bakgrunn: 'linear-gradient(#174479,#12386a)', lys: { sol: 0.8, himmel: 0.85, farge: '#ffffff', hFarge: '#ffffff' },
    F: { tomtBilde: '#1a4a87', rute: 'rgba(214,230,250,.55)', skrift: 'rgba(228,238,251,.9)', tomtKant: '#163f74', bordskygge: 0.25, fastTomt: true, valgtGulv: '#5b9be8', valgt: '#ffffff', kurs: '#f2b134' } },
  kveld: { navn: 'Kveld', natt: true, lamper: true, bakgrunn: 'linear-gradient(#0e1730 0,#2b3865 32%,#7d6380 58%,#2a2c40 100%)', lys: { sol: 0.95, himmel: 1.15, farge: '#b4c6ea', hFarge: '#9fb0dc' },
    F: { rute: 'rgba(255,255,255,.10)', skrift: 'rgba(235,238,250,.5)', bordskygge: 0.6, valgtGulv: '#7fa6de' } }
};

/* Kantene i et sett trekanter. Kanter mellom flater som ligger i samme plan, tegnes ikke, heller ikke når flatene er delt opp ulikt. */
export function kanter(p, ut) {
  /* tynne spiler får én strek, ikke én for hver kant */
  const spiler = new Set(), tynn = [];
  const linjer = new Map(), r = v => Math.round(v * 400);
  for (let i = 0; i < p.length; i += 9) {
    const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nl = Math.hypot(nx, ny, nz); if (nl < 1e-7) continue; nx /= nl; ny /= nl; nz /= nl;
    const le = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2) ** 0.5; if (nl / le < 0.045) { for (let k = 0; k < 3; k++) { const a = i + k * 3, b = i + (k + 1) % 3 * 3, L = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]); if (L > 0.3 && L < le - 1e-6 ) { const n = [0, 1, 2].map(j => Math.round((p[a + j] + p[b + j]) / 0.16)).join(); if (!spiler.has(n)) { spiler.add(n); tynn.push(p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2]); } } } continue; }
    for (let k = 0; k < 3; k++) {
      const a = i + k * 3, b = i + (k + 1) % 3 * 3; let dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2]; const L = Math.hypot(dx, dy, dz); if (L < 0.004) continue; const s = (Math.abs(dx) > 1e-5 * L ? dx : Math.abs(dy) > 1e-5 * L ? dy : dz) < 0 ? -L : L; dx /= s; dy /= s; dz /= s;
      const t = p[a] * dx + p[a + 1] * dy + p[a + 2] * dz, t2 = t + s, cx = p[a] - t * dx, cy = p[a + 1] - t * dy, cz = p[a + 2] - t * dz, n = r(dx) + ',' + r(dy) + ',' + r(dz) + ',' + r(cx) + ',' + r(cy) + ',' + r(cz);
      let l = linjer.get(n); if (!l) linjer.set(n, l = { d: [dx, dy, dz], c: [cx, cy, cz], s: [] }); l.s.push([Math.min(t, t2), Math.max(t, t2), nx, ny, nz]);
    }
  }
  for (const { d, c, s } of linjer.values()) {
    const t = [...new Set(s.flatMap(q => [Math.round(q[0] * 1e3), Math.round(q[1] * 1e3)]))].sort((a, b) => a - b); let fra = null, til = 0; const legg = () => { if (fra != null && til - fra > 0.03) ut.push(c[0] + d[0] * fra, c[1] + d[1] * fra, c[2] + d[2] * fra, c[0] + d[0] * til, c[1] + d[1] * til, c[2] + d[2] * til); fra = null; };
    for (let i = 1; i < t.length; i++) { const a = t[i - 1] / 1e3, b = t[i] / 1e3, m = (a + b) / 2, l = s.filter(q => q[0] < m && q[1] > m), jevn = l.length > 1 && l.every(q => q[2] * l[0][2] + q[3] * l[0][3] + q[4] * l[0][4] > 0.82); if (!l.length || jevn) legg(); else { if (fra == null) fra = a; til = b; } }
    legg();
  }
  for (const v of tynn) ut.push(v);
}

/* Lange streker som går forbi kameraet, kan falle helt bort når de tegnes. Inne deles de derfor i biter på høyst 0,6 m. */
function delOpp(l) { const ut = []; for (let i = 0; i < l.length; i += 6) { const a = l.slice(i, i + 3), b = l.slice(i + 3, i + 6), n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.6)), p = t => a.map((q, j) => q + (b[j] - q) * t); for (let k = 0; k < n; k++) ut.push(...p(k / n), ...p((k + 1) / n)); } return ut; }

/* Kler modellen i utseendet. Kalles én gang etter at den er bygget. */
export function kle(U, B, T, inne) {
  if (!U.flate) return;
  const f = new Color(U.flate), sett = new Set(), glod = (m, c) => { if (U.glød) { m.emissive.copy(c).multiplyScalar(U.glød); m.color.copy(c).multiplyScalar(1 - U.glød * 0.55); } else m.color.copy(c); };
  const en = m => { if (!m.emissive || sett.has(m)) return; sett.add(m); if (m.transparent && m.opacity < 0.9) { m.color.set(U.glass); m.opacity = U.strek ? 0.3 : 0.5; return; } const s = m.userData.slag; m.vertexColors = false; glod(m, s === 'snitt' ? new Color(U.snitt) : f); if (m.map && m.map.userData.lys && !(U.mønster && s !== 'gulv')) { m.map = null; } if (U.strek) { m.aoMapIntensity = 0; if (m.map && !m.map.userData.lys) m.map = null; m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1; } m.needsUpdate = true; };
  B.rot.traverse(x => { if (x.isMesh && x.material.colorWrite !== false) en(x.material); });
  for (const q of B.romflater.values()) { q.farge = q.mesh.material.color.clone(); q.glod = q.mesh.material.emissive.clone(); }
  if (U.glød) T.gruppe.traverse(x => { const m = x.material; if (!m || !m.emissive) return; const c = m.map ? new Color('#ffffff') : m.color.clone(); if (x.userData.farge) { /* fargen ligger i hjørnene */ m.emissive.copy(x.userData.farge).multiplyScalar(U.glød); m.color.multiplyScalar(1 - U.glød * 0.55); return; } glod(m, c); if (m.map) m.emissiveMap = m.map; m.needsUpdate = true; });
  if (!U.strek) return;
  const skjult = new Set([...B.romflater.values()].filter(q => q.bareMerket).map(q => q.mesh)), tegn = (g, meshes, mats, op = 0.85) => { const ut = []; for (const x of meshes) if (!skjult.has(x)) kanter(x.geometry.getAttribute('position').array, ut); if (!ut.length) return; const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(inne ? delOpp(ut) : ut, 3)); const m = new LineBasicMaterial({ color: U.strek, transparent: true, opacity: op }), l = new LineSegments(geo, m); l.raycast = () => {}; l.userData.strek = true; B.rydd.push(geo, m); if (mats) mats.push(m); g.add(l); };
  const vanlig = x => x.isMesh && x.material.colorWrite !== false && !(x.material.transparent && x.material.opacity < 0.9);
  for (const e of [...B.etasjer, B.tak]) if (e) { const l = e.gruppe.children.filter(vanlig), ute = new Set(e.uteMesh || []); tegn(e.gruppe, l.filter(x => !ute.has(x)), e.mats); if (ute.size) tegn(e.gruppe, l.filter(x => ute.has(x)), e.mats2, 0.4); }
  for (const e of B.etasjer) for (const d of e.blad || []) tegn(d.gruppe, d.gruppe.children.filter(vanlig), e.mats);
  /* inne: streken der veggen møter taket */
  if (inne) B.etasjer.forEach((e, i) => { const over = B.etasjer[i + 1]; const h = over && over.himling != null ? over.himling : e.topp; if (h == null || !e.data.rom.length) return; const ut = [], y = h - 0.006; for (const v of e.data.vegger) for (const [a, b, c] of [[v.a, v.b, v.ya], [v.ya, v.yb, v.a]]) { const x = (a[0] - c[0]) / v.t * 0.006, z = (a[1] - c[1]) / v.t * 0.006; ut.push(a[0] + x, y, a[1] + z, b[0] + x, y, b[1] + z); } const geo = new BufferGeometry(), m = new LineBasicMaterial({ color: U.strek }); geo.setAttribute('position', new Float32BufferAttribute(inne ? delOpp(ut) : ut, 3)); const l = new LineSegments(geo, m); l.raycast = () => {}; B.rydd.push(geo, m); e.gruppe.add(l); });
  if (B.ute) tegn(B.ute, B.ute.children.filter(vanlig), null, 0.4);
}

/* Årstider på tomta: farge på bakken og små prikker av det som hører til. Bare i utseendene med ekte farger. */
export const AARSTIDER = {
  vaar: { aar: 'vaar', tomtBilde: '#93b25f', prikker: ['#f6d84a', '#ffffff', '#c6d98a', '#a9c86f'], antall: 1500 },
  sommer: { aar: 'sommer', tomtBilde: '#6e9a49', prikker: ['#ffffff', '#83ad5a', '#5c8840', '#d9e6b0'], antall: 900 },
  host: { aar: 'host', tomtBilde: '#8f9158', prikker: ['#d2702a', '#b8492a', '#e0a534', '#8a5a2c'], antall: 2200 },
  vinter: { aar: 'vinter', tomtBilde: '#dfe7ef', prikker: ['#ffffff', '#dfe8f1'], antall: 1400, skrift: 'rgba(70,86,108,.6)', tomtKant: '#e3eaf1' }
};
export const aarstidNaa = d => ['vinter', 'vinter', 'vinter', 'vaar', 'vaar', 'sommer', 'sommer', 'sommer', 'host', 'host', 'vinter', 'vinter'][d.getMonth()];
