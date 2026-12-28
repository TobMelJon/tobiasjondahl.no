/* Kamera som går i bane rundt et punkt. Én finger eller venstre museknapp snur, to fingre eller hjul zoomer mot stedet under dem,
   dobbelttrykk går nærmere det man trykket på, to fingre
   eller høyre museknapp flytter. Piltaster snur, Shift + piltaster flytter, + og − zoomer, 0 nullstiller, Esc velger bort. */
const klem = (v, a, b) => Math.max(a, Math.min(b, v));
export const POL = [0.04, 1.62];

export function lagStyring(el, kam, { grense, start, endret, trykk, dobbel, punkt, ferd = () => null, nullstill, avbryt, rolig }) {
  const av = new AbortController(), paa = (t, f, o) => el.addEventListener(t, f, { signal: av.signal, ...o });
  const pek = new Map(); let ned = null, forrige = null, fart = null, raf = 0;

  const snu = (dx, dy) => { const f = ferd(); if (f && f.snu) { f.snu(dx, dy, el.clientHeight); return; } kam.az -= dx; kam.pol = klem(kam.pol - dy, ...POL); };
  const zoom = k => { const a = ferd(); if (a && a.zoom) return a.zoom(k); const g = grense(), f = kam.dist; kam.dist = klem(kam.dist * k, g.min, g.maks); return Math.abs(kam.dist - f) > 1e-3; };
  const flytt = (dx, dy) => {
    const f = ferd(); if (f && f.flytt) { f.flytt(dx, dy, el.clientHeight); return; }
    const k = kam.dist * 0.4251 / Math.max(el.clientHeight, 1), c = Math.cos(kam.az), s = Math.sin(kam.az), op = 1 / Math.max(Math.cos(kam.pol), 0.45), g = grense();
    kam.x = klem(kam.x - (c * dx + s * dy * op) * k, g.x0, g.x1); kam.z = klem(kam.z - (-s * dx + c * dy * op) * k, g.z0, g.z1);
  };
  /* Zoomer mot stedet i modellen som er under fingrene eller pekeren, så det blir liggende der. Stedet finnes én gang for hver bevegelse. */
  let maal = null, maalTid = 0;
  const zoomMot = (k, x, y) => {
    const t = performance.now(), f = kam.dist, g = grense(); if (t - maalTid > 250) { const r = el.getBoundingClientRect(); maal = punkt(x - r.left, y - r.top); } maalTid = t;
    if (!zoom(k)) return false; const q = kam.dist / f;
    if (ferd() && ferd().snu) return true;
    if (maal) { kam.x = klem(maal.x + (kam.x - maal.x) * q, g.x0, g.x1); kam.y = klem(maal.y + (kam.y - maal.y) * q, g.y0, g.y1); kam.z = klem(maal.z + (kam.z - maal.z) * q, g.z0, g.z1); } return true;
  };
  let sist = null;
  const stans = () => { cancelAnimationFrame(raf); raf = 0; fart = null; };
  const tilstand = () => { const p = [...pek.values()]; if (p.length < 2) return p[0] ? { x: p[0].x, y: p[0].y } : null; const [a, b] = p; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, l: Math.hypot(a.x - b.x, a.y - b.y), v: Math.atan2(b.y - a.y, b.x - a.x) }; };

  /* rammen rundt lerretet vises bare når tastaturet er i bruk */
  paa('keyup', e => { el.classList.add('tast'); const f = ferd(); if (f && f.tast) f.tast(e.key, false); });
  paa('blur', () => { const f = ferd(); if (f && f.tast) f.tast(null, false); });
  paa('pointerdown', e => {
    stans(); el.classList.remove('tast'); el.focus({ preventScroll: true }); try { el.setPointerCapture(e.pointerId); } catch { /* pekeren er alt borte */ }
    pek.set(e.pointerId, { x: e.clientX, y: e.clientY }); forrige = tilstand();
    ned = pek.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now(), knapp: e.button, dratt: false } : null; if (pek.size > 1) start();
  });
  paa('pointermove', e => {
    const p = pek.get(e.pointerId); if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (ned && !ned.dratt) { if (Math.hypot(p.x - ned.x, p.y - ned.y) < 6) return; ned.dratt = true; forrige = tilstand(); start(); return; }
    const n = tilstand(), dx = n.x - forrige.x, dy = n.y - forrige.y;
    if (pek.size >= 2) { zoomMot(forrige.l / Math.max(n.l, 1), n.x, n.y); let dv = n.v - forrige.v; dv = Math.atan2(Math.sin(dv), Math.cos(dv)); if (!ferd()) kam.az += dv; flytt(dx, dy); fart = null; }
    else if ((ned && ned.knapp === 2) || e.shiftKey) flytt(dx, dy);
    else if (ferd() && ferd().dra === 'flytt') flytt(dx, dy);
    else { snu(dx * 0.0065, dy * 0.0055); fart = { x: dx * 0.0065, y: dy * 0.0055, t: performance.now() }; }
    forrige = n; endret();
  });
  const slipp = e => {
    if (!pek.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && ned && !ned.dratt && !pek.size && ned.knapp !== 2) { 
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, t = performance.now();
      if (sist && t - sist.t < 320 && Math.hypot(x - sist.x, y - sist.y) < 32) { sist = null; dobbel(); } else { sist = { x, y, t }; trykk(x, y, e.pointerType); }
    }
    if (!pek.size && fart && performance.now() - fart.t < 60 && !rolig()) {
      const f = fart; const gli = () => { f.x *= 0.91; f.y *= 0.91; if (Math.hypot(f.x, f.y) < 0.0006) { raf = 0; return; } snu(f.x, f.y); endret(); raf = requestAnimationFrame(gli); }; raf = requestAnimationFrame(gli);
    }
    if (!pek.size) { ned = null; fart = null; } forrige = tilstand();
  };
  paa('pointerup', slipp); paa('pointercancel', slipp);
  paa('contextmenu', e => e.preventDefault());
  /* Når det ikke går an å zoome mer, får siden rulle videre. */
  paa('wheel', e => { stans(); start(); const d = e.deltaY * (e.deltaMode === 1 ? 24 : 1); if (zoomMot(Math.exp(klem(d, -120, 120) * (e.ctrlKey ? 0.008 : 0.0014)), e.clientX, e.clientY)) { e.preventDefault(); endret(); } }, { passive: false });
  paa('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const pil = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; let gjort = true;
    if (e.key === 'Escape') { avbryt(); return; }
    if (e.key === '0' || e.key === 'Home') { e.preventDefault(); sist = null; nullstill(); return; }
    const f = ferd(); if (f && f.tast) { if (f.tast(e.key, true)) e.preventDefault(); return; }
    stans(); start();
    if (pil && f && f.dra === 'flytt') flytt(pil[0] * 60, pil[1] * 60); else if (pil && e.shiftKey) flytt(pil[0] * 40, pil[1] * 40);
    else if (pil) snu(pil[0] * -0.13, pil[1] * -0.09);
    else if (e.key === '+' || e.key === '=') zoom(0.87); else if (e.key === '-' || e.key === '_') zoom(1.15); else gjort = false;
    if (gjort) { e.preventDefault(); endret(); }
  });
  return { stans, stopp() { stans(); av.abort(); pek.clear(); } };
}
