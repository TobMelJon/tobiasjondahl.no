// Varmekartet på gulvene. Cellene kommer ferdig regnet ut (js/varmekart.js), så 3D og Plan viser det samme.
// Hver etasje får ett bilde, og gulvene som finnes fra før, viser det. Da blir det ingen nye tegnekall.
import { CanvasTexture, MeshBasicMaterial, SRGBColorSpace } from './vendor/three.js';

const MORK = '#0f1315';
/* etasjer: { '1. etasje': { celler: [{ x, y, rom, verdi }], r, form } }, farge(verdi) → CSS-farge */
export function lagVarmegulv(B, { etasjer, farge }, mobil) {
  const kart = new Map(), rydd = [];
  for (const u of B.etasjer) {
    const v = etasjer[u.navn], q = u.uvRamme; if (!v || !v.celler.length || !q) continue;
    const b = q.x1 - q.x0, d = q.y1 - q.y0, P = Math.min(mobil ? 72 : 96, Math.sqrt((mobil ? 1.2e6 : 2.4e6) / (b * d))), lerret = document.createElement('canvas'); lerret.width = Math.ceil(b * P); lerret.height = Math.ceil(d * P);
    const c = lerret.getContext('2d'); c.fillStyle = MORK; c.fillRect(0, 0, lerret.width, lerret.height); c.setTransform(lerret.width / b, 0, 0, lerret.height / d, -q.x0 * lerret.width / b, -q.y0 * lerret.height / d);
    const perRom = new Map(); for (const x of v.celler) { if (!perRom.has(x.rom)) perRom.set(x.rom, []); perRom.get(x.rom).push(x); }
    for (const rom of u.data.rom) {
      const l = perRom.get(rom.id); if (!l || !rom.form) continue; c.save(); c.beginPath(); rom.form.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); c.clip();
      for (const x of l) { c.fillStyle = farge(x.verdi); c.beginPath(); if (v.form === 'ruter') c.rect(x.x - v.r, x.y - v.r, 2 * v.r, 2 * v.r); else for (let a = 0; a < 6; a++) c[a ? 'lineTo' : 'moveTo'](x.x + v.r * Math.sin(a * Math.PI / 3), x.y + v.r * Math.cos(a * Math.PI / 3)); c.fill(); }
      c.restore();
    }
    /* gløden: et lite, uskarpt bilde lagt lyst oppå */
    const g = document.createElement('canvas'); g.width = Math.max(1, Math.round(b * 5)); g.height = Math.max(1, Math.round(d * 5)); const gc = g.getContext('2d'); gc.imageSmoothingQuality = 'high'; gc.drawImage(lerret, 0, 0, g.width, g.height);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.28; c.drawImage(g, 0, 0, lerret.width, lerret.height);
    const t = new CanvasTexture(lerret); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; t.channel = 1; const m = new MeshBasicMaterial({ map: t, toneMapped: false }); m.userData.slag = 'gulv'; rydd.push(t, m); kart.set(u.navn, m);
  }
  return { mat: navn => kart.get(navn) || null, rydd };
}
