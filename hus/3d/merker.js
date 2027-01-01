/* Merkene for punkter, nettutstyr og saker. Alle ligger i ett bilde og tegnes med to kall: ett for det som er synlig,
   og ett svakere for det som står bak en vegg. Størrelsen er i skjermpunkter, så de kan leses og treffes fra alle avstander.
   Formen sier hva det er, fargen hvilken kurs. Ligger flere oppå hverandre, vises de som en klynge med antallet i. */
import { CanvasTexture, GreaterDepth, InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, LessEqualDepth, Mesh, ShaderMaterial, Vector2 } from './vendor/three.js';
import { tallTekst } from './tall.js';

const N = 14, C = 96;  /* 14 × 14 ruter à 96 px */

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
/* Det elektriske får fargen til kursen sin. Det andre er hvitt med farge i kanten, så de to ikke kan forveksles. */
const TYPEFARGE = { Vann: '#14788a', Avløp: '#4d6f6b', Ventilasjon: '#3f7a5c', Smarthus: '#3f7a5c' }, GRAA = '#5d6673';
export const KURSFARGER = ['#1f62b5', '#b4481a', '#2e7d46', '#8a3fa0', '#8f6100', '#b52b55', '#0f7683', '#5b55c4', '#6a6a12', '#8a4b2f'];
const NETTFARGE = '#0d6b63', SAKFARGE = { kritisk: '#a3160f', høy: '#b8371f', middels: '#96600a', lav: '#5b6777' };

const kant = (g, n, r, v = 0) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = v + i / n * Math.PI * 2; g[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); };
/* Formen sier hva det er før man ser ikonet: rund er stikk, høy er bryter, sekskant er lys, firkant er apparat, åttekant er varme, dråpe er vann. */
const FORM = {
  Bryter: (g, r) => rund(g, -r * 0.74, -r, r * 1.48, r * 2, r * 0.3), Lys: (g, r) => kant(g, 6, r * 1.1), Apparat: (g, r) => rund(g, -r * 0.93, -r * 0.93, r * 1.86, r * 1.86, r * 0.2), Varme: (g, r) => kant(g, 8, r * 1.06, Math.PI / 8),
  Vann: (g, r) => { g.beginPath(); g.moveTo(0, -r * 1.25); g.bezierCurveTo(r * 0.5, -r * 0.8, r * 0.98, -r * 0.35, r * 0.98, r * 0.12); g.arc(0, r * 0.12, r * 0.98, 0, Math.PI); g.bezierCurveTo(-r * 0.98, -r * 0.35, -r * 0.5, -r * 0.8, 0, -r * 1.25); g.closePath(); },
  Smarthus: (g, r) => { g.beginPath(); g.moveTo(0, -r * 1.12); g.lineTo(r, -r * 0.25); g.lineTo(r * 0.86, r * 0.92); g.lineTo(-r * 0.86, r * 0.92); g.lineTo(-r, -r * 0.25); g.closePath(); },
  nett: (g, r) => rund(g, -r * 1.12, -r * 0.86, r * 2.24, r * 1.72, r * 0.36), sak: (g, r) => kant(g, 4, r * 1.12)
};
const sirkel = (g, r) => { g.beginPath(); g.arc(0, 0, r, 0, 7); };

/* m: { slag: 'punkt' | 'nett' | 'sak' | 'klynge' | 'glod', type, farge, el, ukjent, uplassert, antall, alvor } */
function tegnMerke(g, m, F) {
  const farge = m.slag === 'nett' ? NETTFARGE : m.slag === 'sak' ? SAKFARGE[m.alvor] || SAKFARGE.lav : m.farge || TYPEFARGE[m.type] || GRAA;
  g.save(); g.translate(C / 2, C / 2); g.lineJoin = g.lineCap = 'round';
  if (m.slag === 'glod') { const l = g.createRadialGradient(0, 0, 6, 0, 0, 47); l.addColorStop(0, '#ffe9a8'); l.addColorStop(0.35, '#ffd45ecc'); l.addColorStop(1, '#ffc23a00'); g.fillStyle = l; g.fillRect(-48, -48, 96, 96); g.restore(); return; }
  const tall = m.slag === 'klynge', form = tall ? sirkel : FORM[m.slag === 'punkt' ? m.type : m.slag] || sirkel, lys = m.uplassert || (m.slag === 'punkt' && !m.el);
  if (m.slag === 'klynge') { g.fillStyle = farge; g.globalAlpha = 0.32; sirkel(g, 44); g.fill(); g.globalAlpha = 1; }
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.fillStyle = lys ? F.merkeTom : farge; form(g, 34); g.fill(); g.shadowColor = 'transparent';
  if (m.uplassert) { g.strokeStyle = farge; g.lineWidth = 5; g.setLineDash([9, 8]); form(g, 32); g.stroke(); g.setLineDash([]); }
  else { g.strokeStyle = lys ? farge : '#fff'; g.lineWidth = lys ? 5 : 4; form(g, lys ? 32 : 34); g.stroke(); }
  g.strokeStyle = g.fillStyle = lys ? farge : '#fff'; g.lineWidth = 4.2;
  if (tall || m.slag === 'sak') { g.font = `700 ${m.antall > 9 && tall ? 34 : 40}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; tallTekst(g, tall || m.antall > 1 ? String(Math.min(m.antall, 99)) : '!', 0, 2); }
  else { if (m.type === 'Vann' && m.slag === 'punkt') { g.translate(0, 5); g.scale(0.8, 0.8); } (IKON[m.slag === 'nett' ? NETTIKON[m.type] : m.type] || IKON.Annet)(g); }
  if (m.ukjent) { g.fillStyle = '#f2b134'; g.strokeStyle = m.uplassert ? F.merkeTom : '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(28, -28, 16, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#2a1c00'; g.font = '800 25px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 28, -26.5); }
  g.restore();
}
const nokkel = m => [m.slag, m.type, m.farge, m.ukjent ? 1 : 0, m.uplassert ? 1 : 0, m.antall > 1 ? Math.min(m.antall, 99) : 1, m.alvor].join('|');

export class Merker {
  constructor(scene, F) {
    this.scene = scene; this.F = F; this.liste = []; this.klynger = []; this.plasser = 0; this.plass = new Map();
    this.c = document.createElement('canvas'); this.c.width = this.c.height = N * C; this.g = this.c.getContext('2d');
    this.bilde = new CanvasTexture(this.c); this.bilde.generateMipmaps = true;
    this.flate = new Vector2(1, 1);
    const lag = (depthFunc, svak) => new ShaderMaterial({
      transparent: true, depthWrite: false, depthFunc, uniforms: { kart: { value: this.bilde }, flate: { value: this.flate }, svak },
      vertexShader: `attribute vec3 sted; attribute vec2 rute; attribute vec2 vis; attribute vec2 flytt; uniform vec2 flate; varying vec2 u; varying float a;
        void main(){ a = vis.y > 1.5 ? vis.y - 2. : vis.y; u = (rute + vec2(position.x + .5, .5 - position.y)) / ${N}.; u.y = 1. - u.y;
          vec4 p = modelViewMatrix * vec4(sted, 1.); p.xyz *= 1. - min(.12 / -p.z, .1);
          gl_Position = projectionMatrix * p; gl_Position.xy += (position.xy * vis.x + flytt) / flate * 2. * gl_Position.w; if (vis.y > 1.5) gl_Position.z = -.99 * gl_Position.w; if (a < .01) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: 'uniform sampler2D kart; uniform float svak; varying vec2 u; varying float a; void main(){ vec4 f = texture2D(kart, u); gl_FragColor = vec4(f.rgb, f.a * a * svak); if (gl_FragColor.a < .01) discard; }'
    });
    this.svak = { value: 0.35 };
    this.mat = [lag(LessEqualDepth, { value: 1 }), lag(GreaterDepth, this.svak)];
    this.mesh = [];
  }
  rute(m) {
    const k = nokkel(m); let i = this.plass.get(k);
    if (i == null) {
      /* fullt: begynn på nytt, så fylles det med dem som vises nå */
      if (this.plass.size >= N * N) { this.plass.clear(); this.fullt = true; }
      i = this.plass.size; this.plass.set(k, i); this.g.save(); this.g.translate((i % N) * C, Math.floor(i / N) * C); this.g.clearRect(0, 0, C, C); this.g.beginPath(); this.g.rect(0, 0, C, C); this.g.clip(); tegnMerke(this.g, m, this.F); this.g.restore(); this.bilde.needsUpdate = true;
    }
    return i;
  }
  /* liste: { slag, type, …, x, y, z (verden), alfa, skala, glod, rad (merkebredder til siden), dy (skjermpunkter ned), foran (dekkes ikke av vegger) } */
  sett(liste, F) {
    if (F !== this.F) { this.F = F; this.plass.clear(); this.g.clearRect(0, 0, N * C, N * C); }
    this.liste = liste; this.klynger = []; const n = Math.ceil(liste.length * 2.5);
    if (!this.geo || this.plasser < n) {
      this.fjernMesh(); if (!n) return; this.plasser = n + 16;
      const g = this.geo = new InstancedBufferGeometry(), felt = k => { const a = new InstancedBufferAttribute(new Float32Array(this.plasser * k), k); a.usage = 35048; /* DYNAMIC_DRAW */ return a; };
      g.setAttribute('position', new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      for (const [k, l] of [['sted', 3], ['vis', 2], ['flytt', 2], ['rute', 2]]) { this[k + 'A'] = felt(l); g.setAttribute(k, this[k + 'A']); }
      this.mesh = this.mat.map((m, i) => { const x = new Mesh(g, m); x.frustumCulled = false; x.renderOrder = 20 - i; this.scene.add(x); return x; });
    }
  }
  /* Kalles før hver tegning. px: størrelse i skjermpunkter. Merker med iKlynge er byttet ut med klyngen de er i. */
  oppdater(b, h, px, klynger = []) {
    this.flate.set(b, h); this.klynger = klynger; if (!this.geo) return;
    let j = 0; const legg = (m, y, rute, skala, alfa) => { this.stedA.setXYZ(j, m.x + (m.lx || 0), y, m.z + (m.lz || 0)); this.flyttA.setXY(j, (m.rad || 0) * px, -(m.dy || 0)); this.visA.setXY(j, px * skala, alfa); this.ruteA.setXY(j, rute % N, Math.floor(rute / N)); j++; };
    const alt = () => {
      j = 0; this.fullt = false; const synlig = this.liste.filter(m => !m.iKlynge && m.alfa !== 0);
      for (const m of [...synlig, ...klynger]) if (m.glod) legg(m, m.y + (m.loft || 0), this.rute({ slag: 'glod' }), 3, 0.95);
      for (const m of [...synlig, ...klynger]) legg(m, m.y + (m.loft || 0), this.rute(m), m.skala || 1, (m.alfa == null ? 1 : m.alfa) + (m.foran ? 2 : 0));
    };
    alt(); if (this.fullt) alt();
    this.geo.instanceCount = j; for (const m of this.mesh) m.visible = j > 0;
    for (const a of [this.stedA, this.flyttA, this.visA, this.ruteA]) { a.clearUpdateRanges(); a.addUpdateRange(0, j * a.itemSize); a.needsUpdate = true; }
  }
  fjernMesh() { for (const m of this.mesh) this.scene.remove(m); if (this.geo) this.geo.dispose(); this.mesh = []; this.geo = null; this.plasser = 0; }
  rydd() { this.fjernMesh(); this.mat.forEach(m => m.dispose()); this.bilde.dispose(); this.c.width = this.c.height = 0; this.liste = []; }
}
