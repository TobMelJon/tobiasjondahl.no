/* Et stillbilde av huset, tegnet av den samme modellen som 3D-visningen. Modellen lages, tar ett bilde og ryddes bort.
   const url = await husbilde(data, { bredde: 1040, hoyde: 420, kveld: false, aarstid: 'naa', lys: { stue: 0.8 } });
   Med bakke: true ses huset i øyehøyde fra bakken, og bakken går helt ut til horisonten.
   Himmelen er gjennomsiktig. Svaret er en blob-adresse, og den samme gis igjen så lenge data og valg er like. null betyr at det ikke gikk. */
import { lagHus3d } from './hus3d.js';

export const BAKKE = true;
let sist = { nokkel: '', url: null }, ko = Promise.resolve();
export function husbilde(data, valg = {}) { const p = ko.then(() => lag(data, valg)); ko = p.catch(() => {}); return p; }
async function lag(data, { bredde = 1040, hoyde = 420, kveld = false, aarstid = '', lys = null, bakke = false } = {}) {
  const d = data || {}, nokkel = JSON.stringify([bredde, hoyde, kveld, bakke, aarstid, lys, kveld && Object.values(d.punkter || {}).map(p => [p.type, p.romId, p.pos]), d.rom, d.apninger, d.uteplasser, d.meta && [d.meta.bygg, d.meta.sol]]);
  if (nokkel === sist.nokkel) return sist.url;
  const vert = document.createElement('div'); vert.setAttribute('aria-hidden', 'true'); vert.inert = true; vert.style.cssText = `position:fixed;left:-20000px;top:0;width:${bredde}px;height:${hoyde}px;visibility:hidden;pointer-events:none`; document.body.append(vert);
  let hus = null;
  try {
    hus = lagHus3d(vert, { data: d, utseende: kveld ? 'kveld' : 'naturtro', rein: true, vinkel: bakke ? 'bakke' : 'oppe' }); if (aarstid) hus.settAarstid(aarstid); if (lys) hus.settLys(lys);
    /* størrelsen måles rett etter at elementet er satt inn */
    await new Promise(ja => { const v = new ResizeObserver(() => { v.disconnect(); setTimeout(ja, 0); }); v.observe(vert); });
    const b = await hus.bilde(); if (sist.url) URL.revokeObjectURL(sist.url); sist = { nokkel, url: URL.createObjectURL(b) }; return sist.url;
  } catch (e) { console.warn('Fikk ikke laget bilde av huset:', e); return null; } finally { if (hus) hus.stopp(); vert.remove(); }
}
