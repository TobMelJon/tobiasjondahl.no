// Bildene i teksten hentes når de nærmer seg skjermen. Plassen er satt av fra første stund, så teksten ligger i ro.
// Størrelsen på bilder som er vist før, huskes i nettleseren (bare tall, ingenting om bildet).
import { nokkel } from './lager.js';

const LAGER = nokkel('slekt.bildemaal');
const HUSK = 800;
const UKJENT = [1200, 900];
const FORAN = '1400px';

let maal = null;
function hentMaal() {
  if (!maal) {
    try { maal = new Map(JSON.parse(localStorage.getItem(LAGER) || '[]')); } catch { maal = new Map(); }
  }
  return maal;
}
function husk(id, b, h) {
  const m = hentMaal();
  if (!b || !h || String(m.get(id)) === `${b},${h}`) return;
  m.delete(id);
  m.set(id, [b, h]);
  try { localStorage.setItem(LAGER, JSON.stringify([...m].slice(-HUSK))); } catch { /* fullt eller sperret: da settes plassen av på nytt neste gang */ }
}

/** Et tomt bilde med samme mål som det ekte, så alle reglene for bilder gjelder det også */
export function plassFor(id) {
  const [b, h] = hentMaal().get(id) || UKJENT;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${b}" height="${h}"><rect width="100%" height="100%" opacity=".07"/></svg>`)}`;
}

const venter = new Map(); // bildet på siden → { id, url }
let vokt = null;

function settInn(img) {
  const { id, url } = venter.get(img) || {};
  if (!url) return;
  venter.delete(img);
  vokt?.unobserve(img);
  const nytt = new Image();
  nytt.decoding = 'async';
  nytt.src = url;
  nytt.decode().catch(() => {}).then(() => {
    husk(id, nytt.naturalWidth, nytt.naturalHeight);
    const rull = img.closest('.side');
    const over = rull && !CSS.supports('overflow-anchor', 'auto') && img.getBoundingClientRect().bottom < rull.getBoundingClientRect().top;
    const foer = img.offsetHeight;
    img.src = url;
    // Nettlesere som ikke holder teksten i ro selv når noe over skjermen endrer høyde
    if (over) requestAnimationFrame(() => { rull.scrollTop += img.offsetHeight - foer; });
  });
}

/** Viser bildet fra `url` i `img` når det nærmer seg skjermen */
export function visNaarNaer(img, id, url) {
  vokt ||= new IntersectionObserver((alle) => { for (const x of alle) if (x.isIntersecting) settInn(x.target); },
    { root: document.querySelector('#side'), rootMargin: FORAN });
  for (const gammel of venter.keys()) if (!gammel.isConnected) { vokt.unobserve(gammel); venter.delete(gammel); }
  venter.set(img, { id, url });
  vokt.observe(img);
}

// Utskriften skal ha alle bildene
globalThis.addEventListener?.('beforeprint', () => {
  for (const [img, { url }] of venter) img.src = url;
});
