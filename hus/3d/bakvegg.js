/* Bilder tatt før veggen ble lukket, samlet etter rom og flate, med stedet midt på flaten de viser.
   Flatene heter det samme som i appen og er sett på plantegningen. Bare lesing. */
import { inni } from './modell.js';
const RETNING = { 'Mot forsiden': [0, 1], 'Mot baksiden': [0, -1], 'Venstre vegg': [-1, 0], 'Høyre vegg': [1, 0] };

/* Midten av den lengste veggen i rommet som vender den veien, trukket litt inn i rommet */
export function veggmidt(form, [dx, dy]) {
  let best = null, mest = 0;
  form.forEach((a, i) => {
    const b = form[(i + 1) % form.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) return;
    let nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (inni(form, m[0] + nx * 0.03, m[1] + ny * 0.03)) { nx = -nx; ny = -ny; }
    const rett = nx * dx + ny * dy; if (rett > 0.7 && l * rett > mest) { mest = l * rett; best = [m[0] - nx * 0.05, m[1] - ny * 0.05]; }
  });
  return best;
}
/* bilder: [{ id, romId, flate }]. Svaret er ett merke per flate: { rom, flate, ider, x, z, over }, der over er høyden over gulvet. */
export function bakVeggene(bilder, rommene) {
  const ut = new Map(), rom = new Map(rommene.map(r => [r.id, r]));
  for (const b of bilder || []) {
    const r = b && rom.get(b.romId); if (!r || !r.form || !r.midt) continue;
    const kjent = RETNING[b.flate] || ['Gulv', 'Tak'].includes(b.flate), flate = kjent ? b.flate : '', n = r.id + '|' + flate; let m = ut.get(n);
    if (!m) { const v = RETNING[flate] && veggmidt(r.form, RETNING[flate]), h = r.h || 2.4; ut.set(n, m = { rom: r, flate, ider: [], x: v ? v[0] : r.midt.x, z: v ? v[1] : r.midt.y, over: flate === 'Tak' ? h - 0.05 : flate === 'Gulv' ? 0.05 : v ? Math.min(1.5, h * 0.62) : 1 }); }
    m.ider.push(b.id);
  }
  return [...ut.values()];
}
