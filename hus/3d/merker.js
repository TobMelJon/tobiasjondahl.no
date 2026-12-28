/* Merkene for punkter, nettutstyr og saker. Alle ligger i ett bilde og tegnes med to kall: ett for det som er synlig,
   og ett svakere for det som står bak en vegg. Størrelsen er i skjermpunkter, så de kan leses og treffes fra alle avstander. */
import { CanvasTexture, GreaterDepth, InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, LessEqualDepth, Mesh, ShaderMaterial, Vector2 } from './vendor/three.js';

const N = 12, C = 96;  /* 12 × 12 ruter à 96 px */

const rund = (g, x, y, b, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + b, y, x + b, y + h, r); g.arcTo(x + b, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + b, y, r); g.closePath(); };
const strek = (g, ...l) => { g.beginPath(); for (const p of l) p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); g.stroke(); };
const prikk = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const bue = (g, x, y, r, a, b) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
/* Ikonene er tegnet rundt origo, omtrent 40 enheter brede. */
const IKON = {
  Stikkontakt: g => { bue(g, 0, 0, 17, 0, 7); prikk(g, -6.5, 0, 3.4); prikk(g, 6.5, 0, 3.4); },
  Bryter: g => { rund(g, -13, -17, 26, 34, 5); g.stroke(); strek(g, [[-13, 2], [13, -4]]); },
  Lys: g => { g.beginPath(); g.arc(0, -4, 13, 2.35, 0.8); g.lineTo(6, 11); g.lineTo(-6, 11); g.closePath(); g.stroke(); strek(g, [[-5, 17], [5, 17]]); },
  Apparat: g => { rund(g, -15, -17, 30, 34, 4); g.stroke(); bue(g, 0, 4, 8, 0, 7); strek(g, [[-9, -10], [-3, -10]]); },
  Varme: g => { for (const x of [-11, 0, 11]) { g.beginPath(); g.moveTo(x, 16); g.bezierCurveTo(x - 9, 6, x + 9, -4, x, -16); g.stroke(); } },
  Vann: g => { g.beginPath(); g.moveTo(0, -18); g.bezierCurveTo(8, -7, 13, -1, 13, 6); g.arc(0, 6, 13, 0, Math.PI); g.bezierCurveTo(-13, -1, -8, -7, 0, -18); g.stroke(); },
  Avløp: g => { bue(g, 0, 0, 16, 0, 7); for (const y of [-6, 0, 6]) strek(g, [[-9, y], [9, y]]); },
  Ventilasjon: g => { for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * 2.094); g.beginPath(); g.ellipse(0, -10, 5.5, 8.5, 0.4, 0, 7); g.stroke(); g.restore(); } prikk(g, 0, 0, 3); },
  Smarthus: g => { strek(g, [[-17, 0], [0, -15], [17, 0]], [[-12, -3], [-12, 15], [12, 15], [12, -3]]); prikk(g, 0, 5, 4); },
  Annet: g => { for (const x of [-10, 0, 10]) prikk(g, x, 0, 3.6); },
  wifi: g => { for (const r of [9, 17, 25]) bue(g, 0, 13, r, -2.3, -0.84); prikk(g, 0, 12, 4); },
  Internett: g => { bue(g, 0, 0, 17, 0, 7); g.beginPath(); g.ellipse(0, 0, 7.5, 17, 0, 0, 7); g.stroke(); strek(g, [[-17, 0], [17, 0]]); },
  boks: g => { rund(g, -18, -9, 36, 18, 4); g.stroke(); for (const x of [-9, 0, 9]) prikk(g, x, 0, 2.6); },
  skjerm: g => { rund(g, -18, -15, 36, 24, 3); g.stroke(); strek(g, [[-8, 16], [8, 16]]); },
  kamera: g => { rund(g, -17, -11, 24, 22, 4); g.stroke(); strek(g, [[7, -3], [17, -9], [17, 9], [7, 3]]); }
};
const NETTIKON = { Ruter: 'wifi', 'Wifi-node': 'wifi', Internett: 'Internett', Fiberboks: 'boks', Switch: 'boks', PC: 'skjerm', 'TV og media': 'skjerm', Smarthus: 'Smarthus', Kamera: 'kamera' };
const TYPEFARGE = { Stikkontakt: '#2a64ad', Bryter: '#536377', Lys: '#a87708', Apparat: '#6a4c9c', Varme: '#ad3f55', Vann: '#14788a', Avløp: '#4d6f6b', Ventilasjon: '#3f7a5c', Smarthus: '#3f7a5c', Annet: '#626a75' };
const NETTFARGE = '#0d6b63', SAKFARGE = { kritisk: '#a3160f', høy: '#b8371f', middels: '#96600a', lav: '#5b6777' };

/* m: { slag: 'punkt' | 'nett' | 'sak' | 'samling', type, ukjent, uplassert, antall, alvor } */
function tegnMerke(g, m, F) {
  const farge = m.slag === 'nett' ? NETTFARGE : m.slag === 'sak' ? SAKFARGE[m.alvor] || SAKFARGE.lav : TYPEFARGE[m.type] || TYPEFARGE.Annet;
  g.save(); g.translate(C / 2, C / 2); g.lineJoin = g.lineCap = 'round';
  const form = r => { if (m.slag === 'nett') rund(g, -r, -r * 0.92, r * 2, r * 1.84, r * 0.36); else if (m.slag === 'sak') { const q = r * 1.12; g.beginPath(); g.moveTo(0, -q); g.lineTo(q, 0); g.lineTo(0, q); g.lineTo(-q, 0); g.closePath(); } else { g.beginPath(); g.arc(0, 0, r, 0, 7); } };
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.fillStyle = m.uplassert ? F.merkeTom : farge; form(35); g.fill(); g.shadowColor = 'transparent';
  if (m.uplassert) { g.strokeStyle = farge; g.lineWidth = 5; g.setLineDash([9, 8]); form(33); g.stroke(); g.setLineDash([]); }
  else { g.strokeStyle = '#fff'; g.lineWidth = 4; form(35); g.stroke(); }
  g.strokeStyle = g.fillStyle = m.uplassert ? farge : '#fff'; g.lineWidth = 4.2;
  if (m.slag === 'samling') { g.font = '700 38px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(Math.min(m.antall, 99)), 0, 2); }
  else if (m.slag === 'sak') { g.font = '700 40px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m.antall > 1 ? String(Math.min(m.antall, 99)) : '!', 0, 2); }
  else (IKON[m.slag === 'nett' ? NETTIKON[m.type] : m.type] || IKON.Annet)(g);
  if (m.ukjent) { g.fillStyle = '#f2b134'; g.strokeStyle = m.uplassert ? F.merkeTom : '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(28, -28, 16, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#2a1c00'; g.font = '800 25px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 28, -26.5); }
  g.restore();
}
const nokkel = m => [m.slag, m.type, m.ukjent ? 1 : 0, m.uplassert ? 1 : 0, m.antall > 1 ? m.antall : 1, m.alvor].join('|');

export class Merker {
  constructor(scene, F) {
    this.scene = scene; this.F = F; this.liste = []; this.plass = new Map();
    this.c = document.createElement('canvas'); this.c.width = this.c.height = N * C; this.g = this.c.getContext('2d');
    this.bilde = new CanvasTexture(this.c); this.bilde.generateMipmaps = true;
    this.flate = new Vector2(1, 1);
    const lag = (depthFunc, svak) => new ShaderMaterial({
      transparent: true, depthWrite: false, depthFunc, uniforms: { kart: { value: this.bilde }, flate: { value: this.flate }, svak },
      vertexShader: `attribute vec3 sted; attribute vec2 rute; attribute vec2 vis; attribute vec2 flytt; uniform vec2 flate; varying vec2 u; varying float a;
        void main(){ a = vis.y; u = (rute + vec2(position.x + .5, .5 - position.y)) / ${N}.; u.y = 1. - u.y;
          vec4 p = modelViewMatrix * vec4(sted, 1.); p.xyz *= 1. - min(.12 / -p.z, .1);
          gl_Position = projectionMatrix * p; gl_Position.xy += (position.xy * vis.x + flytt) / flate * 2. * gl_Position.w; if (a < .01) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: 'uniform sampler2D kart; uniform float svak; varying vec2 u; varying float a; void main(){ vec4 f = texture2D(kart, u); gl_FragColor = vec4(f.rgb, f.a * a * svak); if (gl_FragColor.a < .01) discard; }'
    });
    this.svak = { value: 0.35 };
    this.mat = [lag(LessEqualDepth, { value: 1 }), lag(GreaterDepth, this.svak)];
    this.mesh = [];
  }
  rute(m) {
    const k = nokkel(m); let i = this.plass.get(k);
    if (i == null) { i = Math.min(this.plass.size, N * N - 1); this.plass.set(k, i); this.g.save(); this.g.translate((i % N) * C, Math.floor(i / N) * C); this.g.clearRect(0, 0, C, C); tegnMerke(this.g, m, this.F); this.g.restore(); this.bilde.needsUpdate = true; }
    return [i % N, Math.floor(i / N)];
  }
  /* liste: { slag, type, …, x, y, z (verden), alfa, skala, rad (merkebredder til siden), dy (skjermpunkter ned) } */
  sett(liste, F) {
    if (F !== this.F) { this.F = F; this.plass.clear(); this.g.clearRect(0, 0, N * C, N * C); }
    this.fjernMesh(); this.liste = liste; if (!liste.length) return;
    const g = this.geo = new InstancedBufferGeometry(); g.instanceCount = liste.length;
    g.setAttribute('position', new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.sted = new InstancedBufferAttribute(new Float32Array(liste.length * 3), 3); this.vis = new InstancedBufferAttribute(new Float32Array(liste.length * 2), 2); this.flytt = new InstancedBufferAttribute(new Float32Array(liste.length * 2), 2);
    const r = new Float32Array(liste.length * 2); liste.forEach((m, i) => { const [a, b] = this.rute(m); r[i * 2] = a; r[i * 2 + 1] = b; });
    g.setAttribute('sted', this.sted); g.setAttribute('vis', this.vis); g.setAttribute('flytt', this.flytt); g.setAttribute('rute', new InstancedBufferAttribute(r, 2));
    this.mesh = this.mat.map((m, i) => { const x = new Mesh(g, m); x.frustumCulled = false; x.renderOrder = 20 - i; this.scene.add(x); return x; });
  }
  /* Kalles før hver tegning. px: størrelse i skjermpunkter. */
  oppdater(b, h, px) {
    this.flate.set(b, h);
    this.liste.forEach((m, i) => { this.sted.setXYZ(i, m.x, m.y + (m.loft || 0), m.z); this.flytt.setXY(i, (m.rad || 0) * px, -(m.dy || 0)); this.vis.setXY(i, px * (m.skala || 1), m.alfa == null ? 1 : m.alfa); });
    if (this.liste.length) { this.sted.needsUpdate = true; this.vis.needsUpdate = true; this.flytt.needsUpdate = true; }
  }
  fjernMesh() { for (const m of this.mesh) this.scene.remove(m); if (this.geo) this.geo.dispose(); this.mesh = []; this.geo = null; }
  rydd() { this.fjernMesh(); this.mat.forEach(m => m.dispose()); this.bilde.dispose(); this.c.width = this.c.height = 0; this.liste = []; }
}
