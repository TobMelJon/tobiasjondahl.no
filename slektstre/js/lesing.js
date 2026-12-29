// Hører til de nye stilene (?stil=…): nederst på personsiden ligger de nærmeste, så man kan lese videre.
// Bruker bare det som alt er tegnet.
import { h } from './hjelp.js';

const VIDERE = /^(Forelder|Foreldre|Partner|Partnere|Barn)/;

function puss(side) {
  const artikkel = side.querySelector('.modus-les');
  if (!artikkel) return;
  if (artikkel.querySelector('.les-videre')) return;
  const naere = [...artikkel.querySelectorAll('.familie-gruppe')].filter((g) => VIDERE.test(g.querySelector('h3').textContent))
    .flatMap((g) => [...g.querySelectorAll('.brikke:not(.ukjent-person)')]);
  if (naere.length) {
    artikkel.append(h('nav', { class: 'les-videre familie-gruppe', 'aria-labelledby': 'lesVidere' }, h('h2', { id: 'lesVidere' }, 'Les videre om'),
      h('div', { class: 'brikker' }, naere.slice(0, 8).map((b) => b.cloneNode(true)))));
  }
}

const side = document.getElementById('side');
if (side) {
  puss(side);
  new MutationObserver(() => puss(side)).observe(side, { childList: true, subtree: true });
}
