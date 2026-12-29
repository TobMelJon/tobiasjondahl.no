// På telefon: når noen leser, går toppfeltet og «Tilbake til treet» bort når de ruller nedover, og kommer fram når de ruller litt opp.
// Utseendet og bevegelsen står i style.css (.topp-over og .topp-borte).
import { stedetHoldes } from './hopp.js';

const LESER = '.modus-les, .historier, .magasin, .fort';
const NED = 28;
const OPP = 14;

export function folgToppfelt(side, topp) {
  const smal = window.matchMedia('(max-width: 760px)');
  const kropp = document.body.classList;
  let vende = 0; // der leseren sist snudde
  let hoyde = 0;
  let sist = 0;
  const vis = () => { kropp.remove('topp-borte'); vende = side.scrollTop; };
  const sett = () => {
    kropp.toggle('topp-over', smal.matches && !side.hidden && !!side.querySelector(LESER));
    vis();
    hoyde = side.scrollHeight;
    sist = side.scrollTop;
  };

  side.addEventListener('scroll', () => {
    if (!kropp.contains('topp-over')) return;
    const naa = Math.max(0, Math.min(side.scrollTop, side.scrollHeight - side.clientHeight)); // uten spretten øverst og nederst på iPhone
    // Et bilde som får plass over der man er, flytter teksten uten at noen ruller
    const vokst = side.scrollHeight - hoyde;
    if (stedetHoldes() || (vokst && Math.abs(naa - sist - vokst) < 2)) vende = naa;
    hoyde = side.scrollHeight;
    sist = naa;
    const borte = kropp.contains('topp-borte');
    if (naa < topp.offsetHeight) vis();
    else if (!borte && naa - vende > NED && !topp.contains(document.activeElement)) { kropp.add('topp-borte'); vende = naa; }
    else if (borte && vende - naa > OPP) vis();
    else if (borte ? naa > vende : naa < vende) vende = naa;
  }, { passive: true });
  for (const el of [topp, side]) el.addEventListener('focusin', (e) => { if (e.target.closest('.topp, .wiki-stripe')) vis(); });
  smal.addEventListener('change', sett);
  new MutationObserver(sett).observe(side, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  sett();
}
