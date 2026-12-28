/* Mønstre til fasader, tak og terrassebord. Gråtoner som legges oppå fargen fra dataene, så ett mønster passer til alle farger. */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from './vendor/three.js';
const lerret = (b, h) => { const c = document.createElement('canvas'); c.width = b; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, b, h); return [c, g]; };
const sort = a => `rgba(20,16,12,${a})`, tilf = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5; return x - Math.floor(x); };
const TEGN = {
  /* tømmermannspanel: brede bord med smalere bord utenpå */
  panel: [1.2, 1.2, 512, 64, (g, b, h) => { for (let i = 0; i < 8; i++) { const x = i * 64; g.fillStyle = sort(0.1 + tilf(i) * 0.05); g.fillRect(x, 0, 36, h); g.fillStyle = sort(0.34); g.fillRect(x, 0, 5, h); g.fillStyle = sort(0.2); g.fillRect(x + 33, 0, 3, h); g.fillStyle = sort(tilf(i + 20) * 0.05); g.fillRect(x + 36, 0, 28, h); } }],
  /* liggende kledning: hvert bord kaster en skygge på det under */
  kledning: [1.2, 1.2, 64, 512, (g, b, h) => { for (let i = 0; i < 8; i++) { const y = i * 64, v = g.createLinearGradient(0, y, 0, y + 64); v.addColorStop(0, sort(0.4)); v.addColorStop(0.1, sort(0.3)); v.addColorStop(0.16, sort(0.09)); v.addColorStop(1, sort(tilf(i) * 0.04)); g.fillStyle = v; g.fillRect(0, y, b, 64); } }],
  mur: [2, 2, 256, 256, (g, b, h) => { for (let i = 0; i < 2600; i++) { g.fillStyle = sort(0.02 + tilf(i + 0.3) * 0.055); const r = 1 + tilf(i + 0.7) * 2.6; g.fillRect(tilf(i) * b, tilf(i + 0.5) * h, r, r); } }],
  /* takstein: bølge på tvers, skygge under hver rad */
  tak: [0.9, 1.05, 384, 384, (g, b, h) => { for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) { const x = k * 128, y = r * 128, v = g.createLinearGradient(x, 0, x + 128, 0); v.addColorStop(0, sort(0.42)); v.addColorStop(0.16, sort(0.14)); v.addColorStop(0.42, 'rgba(255,255,255,0)'); v.addColorStop(0.75, sort(0.12)); v.addColorStop(1, sort(0.38)); g.fillStyle = v; g.fillRect(x, y, 128, 128); g.fillStyle = sort(tilf(r * 3 + k) * 0.09); g.fillRect(x, y, 128, 128); const s = g.createLinearGradient(0, y, 0, y + 30); s.addColorStop(0, sort(0.5)); s.addColorStop(1, sort(0)); g.fillStyle = s; g.fillRect(x, y, 128, 30); } }],
  /* gulv: lange bord med skjøter forskjøvet for hver rad */
  gulv: [3.2, 1.12, 768, 256, (g, b, h) => { for (let i = 0; i < 8; i++) { const y = i * 32, s = tilf(i + 41) * b; for (let k = 0; k < 2; k++) { const x = (s + k * b / 2) % b; for (const o of [0, -b]) { g.fillStyle = sort(tilf(i * 2 + k + 60) * 0.1); g.fillRect(x + o, y, b / 2, 32); g.fillStyle = sort(0.2); g.fillRect(x + o, y, 2, 32); } } g.fillStyle = sort(0.17); g.fillRect(0, y, b, 1.6); } }],
  flis: [1.2, 1.2, 256, 256, (g, b, h) => { for (let i = 0; i < 16; i++) { g.fillStyle = sort(tilf(i + 80) * 0.06); g.fillRect((i % 4) * 64, Math.floor(i / 4) * 64, 64, 64); } g.fillStyle = sort(0.24); for (let i = 0; i < 4; i++) { g.fillRect(i * 64, 0, 2.6, h); g.fillRect(0, i * 64, b, 2.6); } }],
  skifer: [1.2, 1.2, 256, 256, (g, b, h) => { for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) { const x = (k * 128 + (r % 2) * 64) % b, a = tilf(r * 2 + k + 120) * 0.16; for (const o of [0, -b]) { g.fillStyle = sort(a); g.fillRect(x + o, r * 64, 128, 64); g.fillStyle = sort(0.34); g.fillRect(x + o, r * 64, 2.4, 64); } } g.fillStyle = sort(0.34); for (let r = 0; r < 4; r++) g.fillRect(0, r * 64, b, 2.4); }],
  betong: [2.4, 2.4, 256, 256, (g, b, h) => { for (let i = 0; i < 900; i++) { g.fillStyle = sort(0.004 + tilf(i + 0.1) * 0.007); const r = 3 + tilf(i + 0.9) * 13; g.beginPath(); g.arc(tilf(i + 0.4) * b, tilf(i + 0.6) * h, r, 0, 7); g.fill(); } }],
  dekk: [0.98, 2, 392, 32, (g, b, h) => { for (let i = 0; i < 7; i++) { g.fillStyle = sort(tilf(i + 3) * 0.12); g.fillRect(i * 56, 0, 56, h); g.fillStyle = sort(0.5); g.fillRect(i * 56, 0, 4, h); } }]
};
/* Hvor lyst mønsteret er i snitt, lineært. Fargen gjøres tilsvarende lysere, så flata ser ut som den fargen dataene sier. */
const snitt = (g, b, h) => { const d = g.getImageData(0, 0, b, h).data; let s = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 37) { s += Math.pow((d[i] + d[i + 1] + d[i + 2]) / 765, 2.2); n++; } return s / n; };
export function lagMonstre(rydd) {
  const ferdig = {};
  return navn => {
    if (!TEGN[navn]) return null; if (ferdig[navn]) return ferdig[navn];
    const [bm, hm, b, h, tegn] = TEGN[navn], [c, g] = lerret(b, h); tegn(g, b, h);
    const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(1 / bm, 1 / hm); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; rydd.push(t); t.userData.lys = snitt(g, b, h); return (ferdig[navn] = t);
  };
}
